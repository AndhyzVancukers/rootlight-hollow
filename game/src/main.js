// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and won.
// ?seed=N fixes the clearing's layout. ?shot=start|play|night|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_CHOP, EVENT_DAWN, EVENT_EAT, EVENT_HURT, EVENT_NIGHT, EVENT_OVER, EVENT_WOLF_DOWN, EVENT_WON } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SWING, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

// Exposed for the live smoke test: the loop's screen and the world's state.
window.__rootlight = { world, screen: SCREEN_TITLE };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  window.__rootlight.screen = screen;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    window.__rootlight.screen = screen;
    announce(`Playing. Day 1. Gather before dark.`);
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_OVER;
    window.__rootlight.screen = screen;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.over();
    announce(won ? `You survived. Score ${world.state.score}.` : `Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_WOLF_DOWN) audio.wolfDown();
    if (events & EVENT_NIGHT) audio.howl();
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_WON) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & (ACTION_CONFIRM | ACTION_SWING) && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      window.__rootlight.screen = screen;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      window.__rootlight.screen = screen;
      announce('Playing.');
    }
    return actions;
  }

  function aimAngle() {
    const pointer = input.pointer();
    if (pointer === null) return undefined;
    const rect = renderer.view;
    const wx = (pointer.x - rect.x) / rect.scale;
    const wy = (pointer.y - rect.y) / rect.scale;
    return Math.atan2(wy - world.state.player.y, wx - world.state.player.x);
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const actions = handleActions();
    if (screen !== SCREEN_PLAY) return;
    const move = input.move();
    const angle = aimAngle();
    const events = world.step(STEP, { x: move.x, y: move.y, angle }, actions);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen !== SCREEN_PLAY) handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now);
  }

  // Leaving the tab pauses a running game rather than letting the night pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      window.__rootlight.screen = screen;
      announce('Paused.');
    }
  });

  announce('Rootlight Hollow. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
