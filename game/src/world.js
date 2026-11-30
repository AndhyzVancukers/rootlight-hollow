// The game's rules and state, with no drawing and no browser in it: the forager, the
// clearing's trees, rocks and berry bushes, campfires and barricades, the wolves that
// come at night, and the day/night clock that decides when. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react (sounds,
// announcements) without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns.
import {
  BARRICADE, BUSH, COST, DAY, FIELD, FIRE, PLAYER, ROCK, SCORE, STEP, TREE, WOLF, WORLD,
} from './config.js';

export const KIND_TREE = 0;
export const KIND_ROCK = 1;
export const KIND_BUSH = 2;

export const EVENT_CHOP = 1;
export const EVENT_PICK = 2;
export const EVENT_BUILD = 4;
export const EVENT_EAT = 8;
export const EVENT_HURT = 16;
export const EVENT_WOLF_DOWN = 32;
export const EVENT_OVER = 64;
export const EVENT_WON = 128;
export const EVENT_NIGHT = 256;
export const EVENT_DAWN = 512;
export const EVENT_BARRICADE_DOWN = 1024;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2 + 60, angle: -Math.PI / 2,
    axeTimer: 0, swing: 0, hurtTimer: 0,
  };
  const resources = [];
  const fires = [];
  const barricades = [];
  const wolves = [];
  const state = {
    player, resources, fires, barricades, wolves,
    health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    wood: 0, stone: 0, berries: 0,
    day: 1, time: 0, score: 0, daysSurvived: 0,
    wolvesDriven: 0, gathered: 0, built: 0,
    over: false, won: false, message: '', messageTimer: 0,
  };

  function scatter(kind, count, minX, maxX, minY, maxY) {
    for (let n = 0; n < count; n += 1) {
      let x = 0;
      let y = 0;
      let ok = false;
      for (let tries = 0; tries < 24 && !ok; tries += 1) {
        x = minX + random() * (maxX - minX);
        y = minY + random() * (maxY - minY);
        ok = true;
        if (dist(x, y, FIELD.width / 2, FIELD.height / 2) < 120) ok = false;
        for (const r of resources) if (dist(x, y, r.x, r.y) < 90) ok = false;
      }
      const base = kind === KIND_TREE
        ? { hits: TREE.hits, radius: TREE.radius }
        : kind === KIND_ROCK
          ? { hits: ROCK.hits, radius: ROCK.radius }
          : { hits: BUSH.berries, radius: BUSH.radius };
      resources.push({ kind, x, y, hits: base.hits, maxHits: base.hits, radius: base.radius, sway: random() * TAU });
    }
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2 + 60;
    player.angle = -Math.PI / 2;
    player.axeTimer = 0;
    player.swing = 0;
    player.hurtTimer = 0;
    resources.length = 0;
    fires.length = 0;
    barricades.length = 0;
    wolves.length = 0;
    scatter(KIND_TREE, WORLD.trees, 70, FIELD.width - 70, 160, FIELD.height - 70);
    scatter(KIND_ROCK, WORLD.rocks, 70, FIELD.width - 70, 160, FIELD.height - 70);
    scatter(KIND_BUSH, WORLD.bushes, 70, FIELD.width - 70, 160, FIELD.height - 70);
    state.health = PLAYER.maxHealth;
    state.hunger = PLAYER.maxHunger;
    state.wood = 0;
    state.stone = 0;
    state.berries = 0;
    state.day = 1;
    state.time = 0;
    state.score = 0;
    state.daysSurvived = 0;
    state.wolvesDriven = 0;
    state.gathered = 0;
    state.built = 0;
    state.over = false;
    state.won = false;
    state.message = 'Gather wood, stone and berries before dark.';
    state.messageTimer = 5;
  }

  /** 0 = day, 1 = dusk, 2 = night — from the clock alone. */
  function phaseOf(time) {
    if (time < DAY.daylight) return 0;
    if (time < DAY.daylight + 6) return 1;
    return 2;
  }

  function isNight() {
    return phaseOf(state.time) === 2;
  }

  function nearFire(x, y, radius) {
    for (const f of fires) if (dist(x, y, f.x, f.y) < radius) return true;
    return false;
  }

  function say(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function spawnWolves(night) {
    const count = WOLF.perNight[Math.min(night, WOLF.perNight.length - 1)];
    for (let i = 0; i < count; i += 1) {
      const edge = Math.floor(random() * 4);
      const x = edge === 0 ? 30 : edge === 1 ? FIELD.width - 30 : 60 + random() * (FIELD.width - 120);
      const y = edge === 2 ? 160 : edge === 3 ? FIELD.height - 30 : 160 + random() * (FIELD.height - 320);
      wolves.push({
        x, y, hp: WOLF.hp, biteTimer: 0, howl: 0.6 + random() * 0.8, state: 'stalk',
        orbit: Math.atan2(y - player.y, x - player.x),
        orbitSpeed: (0.35 + random() * 0.25) * (random() < 0.5 ? 1 : -1),
      });
    }
    if (count > 0) say(`Night ${night}: ${count} ${count === 1 ? 'wolf' : 'wolves'} in the treeline!`, 4);
  }

  function regrow() {
    scatter(KIND_TREE, WORLD.regrowTrees, 70, FIELD.width - 70, 160, FIELD.height - 70);
    scatter(KIND_ROCK, WORLD.regrowRocks, 70, FIELD.width - 70, 160, FIELD.height - 70);
    scatter(KIND_BUSH, WORLD.regrowBushes, 70, FIELD.width - 70, 160, FIELD.height - 70);
    for (const r of resources) if (r.kind === KIND_BUSH) r.hits = r.maxHits;
  }

  function damagePlayer(amount, cause) {
    if (state.over || state.won) return EVENT_HURT;
    state.health -= amount;
    player.hurtTimer = 0.5;
    if (state.health <= 0) {
      state.health = 0;
      state.over = true;
      say(cause, 999);
      return EVENT_HURT | EVENT_OVER;
    }
    return EVENT_HURT;
  }

  /** The axe swing: chop the nearest tree or rock in range and arc, or hit a wolf. */
  function swingAxe() {
    if (player.axeTimer > 0 || state.over || state.won) return 0;
    player.axeTimer = PLAYER.axeCooldown;
    player.swing = 0.22;
    let events = 0;
    const px = player.x + Math.cos(player.angle) * (PLAYER.radius + 26);
    const py = player.y + Math.sin(player.angle) * (PLAYER.radius + 26);
    for (const w of wolves) {
      if (dist(px, py, w.x, w.y) < PLAYER.axeRange * 0.6 + WOLF.radius) {
        w.hp -= 1;
        w.x += Math.cos(player.angle) * 26;
        w.y += Math.sin(player.angle) * 26;
        if (w.hp <= 0) {
          w.dead = true;
          state.wolvesDriven += 1;
          state.score += SCORE.wolfDriven;
          events |= EVENT_WOLF_DOWN;
          say('Wolf driven off! +15', 2.5);
        }
        return events;
      }
    }
    let best = null;
    let bestD = Infinity;
    for (const r of resources) {
      if (r.hits <= 0) continue;
      const d = dist(px, py, r.x, r.y);
      if (d < PLAYER.axeRange + r.radius && d < bestD) { best = r; bestD = d; }
    }
    if (best !== null) {
      best.hits -= 1;
      state.gathered += 1;
      state.score += SCORE.gathered;
      if (best.kind === KIND_TREE) {
        state.wood += TREE.woodPerHit;
        say(`Chopped +${TREE.woodPerHit} wood`, 2);
      } else if (best.kind === KIND_ROCK) {
        state.stone += ROCK.stonePerHit;
        say(`Mined +${ROCK.stonePerHit} stone`, 2);
      } else {
        state.berries += 1;
        say('Picked +1 berry', 2);
      }
      if (best.hits <= 0 && best.kind !== KIND_BUSH) say(best.kind === KIND_TREE ? 'Tree felled.' : 'Rock broken.', 2);
      return EVENT_CHOP;
    }
    return 0;
  }

  function tryBuild(kind) {
    if (state.over || state.won) return 0;
    const cost = kind === 'fire' ? COST.campfire : COST.barricade;
    if (state.wood < cost.wood || state.stone < cost.stone) {
      say(kind === 'fire' ? `Campfire needs ${cost.wood} wood + ${cost.stone} stone.` : `Barricade needs ${cost.wood} wood.`, 2.5);
      return 0;
    }
    const x = player.x + Math.cos(player.angle) * 52;
    const y = player.y + Math.sin(player.angle) * 52;
    if (x < 50 || x > FIELD.width - 50 || y < 90 || y > FIELD.height - 40) {
      say('No room to build here.', 2);
      return 0;
    }
    for (const f of fires) if (dist(x, y, f.x, f.y) < 90) { say('Too close to the fire.', 2); return 0; }
    for (const b of barricades) if (dist(x, y, b.x, b.y) < 70) { say('Too close to the barricade.', 2); return 0; }
    for (const r of resources) if (dist(x, y, r.x, r.y) < 60) { say('Something is in the way.', 2); return 0; }
    state.wood -= cost.wood;
    state.stone -= cost.stone;
    state.built += 1;
    state.score += SCORE.built;
    if (kind === 'fire') {
      fires.push({ x, y, lit: true });
      say('Campfire built — its light keeps wolves back.', 3);
    } else {
      barricades.push({ x, y, hp: BARRICADE.hp });
      say('Barricade built — it blocks the wolves.', 3);
    }
    return EVENT_BUILD;
  }

  function eatBerry() {
    if (state.over || state.won) return 0;
    if (state.berries <= 0) { say('No berries. Pick some from a bush.', 2); return 0; }
    if (state.hunger >= PLAYER.maxHunger) { say('Already full.', 1.5); return 0; }
    state.berries -= 1;
    state.hunger = Math.min(PLAYER.maxHunger, state.hunger + 30);
    say('Ate a berry. +30 hunger', 2);
    return EVENT_EAT;
  }

  /** One fixed step. `move` is {x, y} normalized; `actions` is a bit mask the caller builds. */
  function step(dt, move, actions) {
    if (state.over || state.won) return 0;
    let events = 0;
    const before = phaseOf(state.time);
    state.time += dt;
    const phase = phaseOf(state.time);

    // Dawn: a new day begins, the world regrows a little, and the night is survived.
    if (state.time >= DAY.seconds) {
      state.time -= DAY.seconds;
      state.day += 1;
      state.daysSurvived += 1;
      state.score += SCORE.daySurvived;
      if (state.day > DAY.total) {
        state.won = true;
        say(`You survived ${DAY.total} nights in Rootlight Hollow!`, 999);
        return EVENT_WON | EVENT_DAWN;
      }
      regrow();
      say(`Dawn of day ${state.day} — you survived the night! +100`, 4);
      events |= EVENT_DAWN;
    }
    if (before !== 2 && phase === 2) {
      spawnWolves(state.day);
      events |= EVENT_NIGHT;
    }

    if (state.messageTimer > 0) state.messageTimer -= dt;

    // Movement, facing the mouse direction the caller passes in `move.angle`.
    const mx = move.x ?? 0;
    const my = move.y ?? 0;
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my) || 1;
      player.x = clamp(player.x + (mx / len) * PLAYER.speed * dt, 24, FIELD.width - 24);
      player.y = clamp(player.y + (my / len) * PLAYER.speed * dt, 150, FIELD.height - 24);
    }
    if (typeof move.angle === 'number') player.angle = move.angle;
    if (player.axeTimer > 0) player.axeTimer -= dt;
    if (player.swing > 0) player.swing -= dt;
    if (player.hurtTimer > 0) player.hurtTimer -= dt;

    if (actions & 1) events |= swingAxe();
    if (actions & 2) events |= tryBuild('fire');
    if (actions & 4) events |= tryBuild('barricade');
    if (actions & 8) events |= eatBerry();

    // Hunger always drains; an empty belly hurts.
    state.hunger -= PLAYER.hungerDrain * dt;
    if (state.hunger <= 0) {
      state.hunger = 0;
      state.health -= PLAYER.starveDamage * dt;
      if (state.health <= 0) {
        state.health = 0;
        state.over = true;
        say('Hunger took you.', 999);
        return events | EVENT_OVER;
      }
    }

    // Night cold bites away from firelight; firelight and daylight heal a little.
    if (phase === 2) {
      if (nearFire(player.x, player.y, FIRE.warmRadius)) state.health = Math.min(PLAYER.maxHealth, state.health + PLAYER.fireHeal * dt);
      else {
        state.health -= PLAYER.coldDamage * dt;
        if (state.health <= 0) {
          state.health = 0;
          state.over = true;
          say('The cold night took you.', 999);
          return events | EVENT_OVER;
        }
      }
    } else if (phase === 0) {
      state.health = Math.min(PLAYER.maxHealth, state.health + PLAYER.dayHeal * dt);
    }

    // Wolves: stalk the player, keep out of firelight, chew barricades, bite.
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const w = wolves[i];
      if (w.dead) { wolves.splice(i, 1); continue; }
      if (w.howl > 0) w.howl -= dt;
      if (w.biteTimer > 0) w.biteTimer -= dt;
      // A player sheltering by a lit fire is ringed, not rushed: the wolves
      // circle at a fixed distance, close enough to see, too far to bite.
      const playerNearFire = nearFire(player.x, player.y, FIRE.warmRadius);
      let tx = player.x;
      let ty = player.y;
      let speed = state.day >= 3 ? WOLF.speedNight3 : WOLF.speed;
      if (playerNearFire) {
        w.orbit += dt * w.orbitSpeed;
        tx = player.x + Math.cos(w.orbit) * WOLF.fireKeepOut;
        ty = player.y + Math.sin(w.orbit) * WOLF.fireKeepOut;
        speed *= 0.7;
      }
      // A barricade in the way gets chewed instead of walked through.
      let blocked = null;
      for (const b of barricades) {
        if (dist(w.x, w.y, b.x, b.y) < BARRICADE.radius + WOLF.radius + 4) { blocked = b; break; }
      }
      if (blocked !== null) {
        if (w.biteTimer <= 0) {
          blocked.hp -= 1;
          w.biteTimer = WOLF.biteCooldown;
          if (blocked.hp <= 0) {
            barricades.splice(barricades.indexOf(blocked), 1);
            say('A wolf tore down your barricade!', 3);
            events |= EVENT_BARRICADE_DOWN;
          }
        }
      } else {
        const dx = tx - w.x;
        const dy = ty - w.y;
        const len = Math.hypot(dx, dy) || 1;
        w.x += (dx / len) * speed * dt;
        w.y += (dy / len) * speed * dt;
        w.x = clamp(w.x, 20, FIELD.width - 20);
        w.y = clamp(w.y, 150, FIELD.height - 20);
      }
      const d2 = dist(w.x, w.y, player.x, player.y);
      if (d2 < WOLF.radius + PLAYER.radius + 2 && w.biteTimer <= 0) {
        w.biteTimer = WOLF.biteCooldown;
        events |= damagePlayer(WOLF.biteDamage, 'A wolf got you.');
        w.x -= ((player.x - w.x) / (d2 || 1)) * 30;
        w.y -= ((player.y - w.y) / (d2 || 1)) * 30;
        if (state.over) return events | EVENT_OVER;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, phaseOf, isNight, swingAxe, tryBuild, eatBerry };
}

export { STEP };
