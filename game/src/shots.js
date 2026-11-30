// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot,
// so the frame is what a real game looks like and the same seed always gives the same
// frame. The play pilot gathers by day; the night pilot builds a campfire first, then
// stays in its light while the wolves circle; the end pilot does nothing at night, so
// the cold and the wolves finish it, as they would a careless player.
import { COST, DAY, FIELD, FIRE, STEP } from './config.js';
import { EVENT_OVER, EVENT_WON, KIND_BUSH, KIND_ROCK, KIND_TREE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const NIGHT_TARGET = DAY.daylight + 22;
const END_LIMIT_SECONDS = 900;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest resource the pilot still has a use for. */
function nearestResource(state, want) {
  let best = null;
  let bestD = Infinity;
  for (const r of state.resources) {
    if (r.hits <= 0) continue;
    if (want === 'wood' && r.kind !== KIND_TREE) continue;
    if (want === 'stone' && r.kind !== KIND_ROCK) continue;
    if (want === 'berry' && r.kind !== KIND_BUSH) continue;
    const d = dist(state.player.x, state.player.y, r.x, r.y);
    if (d < bestD) { best = r; bestD = d; }
  }
  return best;
}

/** Steer toward a point; swing the axe when close to a resource. */
function steerTo(state, tx, ty) {
  const dx = tx - state.player.x;
  const dy = ty - state.player.y;
  const len = Math.hypot(dx, dy) || 1;
  const move = { x: dx / len, y: dy / len, angle: Math.atan2(dy, dx) };
  return { move, close: len < 52 };
}

/** The day pilot: gather what the campfire costs, build it, then keep gathering. */
function dayPilot(state) {
  const needFire = state.fires.length === 0;
  const want = needFire && state.wood < COST.campfire.wood ? 'wood' : needFire && state.stone < COST.campfire.stone ? 'stone' : state.berries < 2 ? 'berry' : 'wood';
  const target = nearestResource(state, want);
  if (target === null) return { move: { x: 0, y: 0, angle: state.player.angle }, actions: 0 };
  const { move, close } = steerTo(state, target.x, target.y);
  let actions = close ? 1 : 0;
  if (needFire && state.wood >= COST.campfire.wood && state.stone >= COST.campfire.stone) actions |= 2;
  return { move, actions };
}

/** The night pilot: stand close by the fire and let the wolves circle its light.
 * The fire keeps them at 150 paces, so they never reach the player — the shot
 * shows the threat ringing the light instead of a fight already won. */
function nightPilot(state) {
  const fire = state.fires[0];
  if (fire === undefined) return { move: { x: 0, y: 0, angle: state.player.angle }, actions: 0 };
  const anchor = { x: fire.x + 25, y: fire.y + 10 };
  const dAnchor = dist(state.player.x, state.player.y, anchor.x, anchor.y);
  if (dAnchor > 20) {
    const { move } = steerTo(state, anchor.x, anchor.y);
    return { move, actions: 0 };
  }
  return { move: { x: 0, y: 0, angle: state.player.angle }, actions: 0 };
}

function runSteps(world, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const { move, actions } = pilot(world.state);
    const events = world.step(STEP, move, actions);
    if (events & EVENT_OVER || events & EVENT_WON) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Unknown names stage the title scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runSteps(world, PLAY_SECONDS, dayPilot);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    runSteps(world, DAY.daylight - 6, dayPilot);
    // Make sure the fire is up before dark, whatever the pilot managed.
    if (world.state.fires.length === 0) {
      world.state.wood = Math.max(world.state.wood, COST.campfire.wood);
      world.state.stone = Math.max(world.state.stone, COST.campfire.stone);
      world.step(STEP, { x: 0, y: 0, angle: -Math.PI / 2 }, 2);
    }
    runSteps(world, NIGHT_TARGET - (DAY.daylight - 6), nightPilot);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    runSteps(world, DAY.daylight - 2, dayPilot);
    // The careless pilot: stand still through the night with no fire and no food.
    const idle = { move: { x: 0, y: 0, angle: 0 }, actions: 0 };
    for (let i = 0; i < Math.round((END_LIMIT_SECONDS - (DAY.daylight - 2)) / STEP); i += 1) {
      if (world.step(STEP, idle.move, idle.actions) & EVENT_OVER) break;
    }
    return { screen: world.state.won ? SCREEN_WON : SCREEN_OVER, best: world.state.score };
  }
  runSteps(world, START_SECONDS, () => ({ move: { x: 0, y: 0, angle: -Math.PI / 2 }, actions: 0 }));
  return { screen: SCREEN_TITLE, best: 0 };
}

export { FIELD, FIRE };
