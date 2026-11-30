// Rootlight Hollow — every tuning number and colour in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. One in-game day lasts DAY_SECONDS: a bright day for
// gathering and building, then a cold night when wolves come out of the treeline.
export const FIELD = { width: 1280, height: 720, groundY: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds in one full day/night cycle, and how much of it is daylight. */
export const DAY = { seconds: 84, daylight: 48, total: 3 };

export const PLAYER = {
  radius: 16,
  speed: 250,
  axeRange: 64,
  axeArc: 1.1,
  axeCooldown: 0.45,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrain: 100 / 170,
  starveDamage: 2.5,
  coldDamage: 1.6,
  fireHeal: 2.2,
  dayHeal: 0.8,
};

export const WOLF = {
  radius: 15,
  speed: 132,
  speedNight3: 148,
  biteDamage: 11,
  biteCooldown: 0.9,
  hp: 2,
  // Wolves ring a player who shelters by a lit campfire at this distance:
  // close enough to see at the edge of the light, too far to bite.
  fireKeepOut: 130,
  // How many wolves arrive each night.
  perNight: [0, 2, 3, 4],
};

export const TREE = { hits: 3, woodPerHit: 2, radius: 20 };
export const ROCK = { hits: 3, stonePerHit: 2, radius: 18 };
export const BUSH = { berries: 3, radius: 16 };

export const COST = {
  campfire: { wood: 8, stone: 4 },
  barricade: { wood: 6, stone: 0 },
};

export const FIRE = { radius: 150, lightRadius: 210, warmRadius: 165 };
export const BARRICADE = { radius: 26, hp: 3 };

/** How many of each resource the clearing starts with, and how many regrow each dawn. */
export const WORLD = { trees: 9, rocks: 6, bushes: 5, regrowTrees: 2, regrowRocks: 1, regrowBushes: 2 };

export const SCORE = { daySurvived: 100, wolfDriven: 15, gathered: 1, built: 25 };

export const PALETTE = {
  backdrop: '#0c0f14',
  daySky: '#9ecfeb',
  daySkyTop: '#7fb8dd',
  duskSky: '#e8a56b',
  nightSky: '#101a2e',
  grassDay: '#6da352',
  grassDusk: '#7d8f4e',
  grassNight: '#2c4630',
  tree: '#2f6b33',
  treeDark: '#1d4a26',
  trunk: '#6b4a2f',
  rock: '#8d9299',
  rockDark: '#5d636b',
  berry: '#d94f6b',
  bush: '#3f7d3a',
  player: '#e8b34b',
  playerDark: '#8a5a2b',
  wolf: '#5a5f6b',
  wolfEye: '#ff5a4e',
  fire: '#ff9a2e',
  fireCore: '#ffd94a',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f2f0e6',
  muted: '#a9b0bd',
  health: '#e5534b',
  hunger: '#f2a93b',
  barBack: '#171a21',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'rootlight-hollow.best';
