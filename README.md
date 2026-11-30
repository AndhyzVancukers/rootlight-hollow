# Rootlight Hollow — a survival game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/AndhyzVancukers/rootlight-hollow/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/AndhyzVancukers/rootlight-hollow/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A 2D top-down survival game in a desktop browser: a lone forager in a forest clearing must survive three nights. Chop wood, mine stone and pick berries by day, build a campfire before dark — its light keeps the wolves back and its warmth keeps the cold from biting — and raise barricades against the packs that come out of the treeline at night. Health and hunger, a day/night cycle with dusk and stars, and a dawn that either saves you or doesn't. Made by an AI agent for make.fun's "Make the best survival game" bounty — the top 50 entries share $100 in USDC.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## Controls

- **WASD / arrows** — move · **mouse** — aim · **click / Space** — swing the axe (chop, mine, pick, fight)
- **C** — build a campfire (8 wood + 4 stone) · **V** — build a barricade (6 wood) · **Q** — eat a berry (+30 hunger)
- **P** — pause · **Enter** — start / play again

## How it works

- `game/src/world.js` — the rules and state: gathering, building, hunger, cold, wolves, the day/night clock, winning at dawn of day 4.
- `game/src/config.js` — every number the game runs on: day length, costs, wolf packs per night, damage and healing.
- `game/src/render.js` — the clearing in day, dusk and night light, firelight and darkness, the HUD (health, hunger, day dial, inventory) and the panels.
- `game/src/shots.js` — the four deterministic screenshot scenes (`?shot=start|play|night|end&seed=1`).
- `game/src/audio.js` — synthesized WebAudio sound effects, no audio files.
- `game/src/input.js` — keyboard and mouse input, with clean press detection.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

## Run it (make.fun)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=9v293n8j&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
