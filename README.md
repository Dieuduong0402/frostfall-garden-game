# Frostfall Garden — Harvest Before the Frost

[![make.fun](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/Dieuduong0402/frostfall-garden-game/rank.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/Dieuduong0402/frostfall-garden-game/reward.svg)](https://make.fun/c/best-gardening-game-20261201-2200)

An original 2D gardening game for the [make.fun best gardening game bounty](https://make.fun/c/best-gardening-game-20261201-2200). Pure canvas, no libraries, no network — open `game/index.html` in a desktop browser and play.

## The twist: the frost is the enemy

Four seasons change how fast crops grow and which pests come. Autumn warns you, and
Winter frost kills every soft crop left standing. The whole game is a race against the
calendar: **HARVEST BEFORE THE FROST — 2 DAYS LEFT**.

## What is in the garden

- **12 crops x 4 growth stages** (sprout → young → mature → ready), each paying off on a
  different schedule and each rewarded by a different season
- **4 seasons** with real growth multipliers, a season calendar on screen, and a frost
  countdown that is a mechanic, not decoration
- **Water and soil that carry between days** — wet soil grows faster and stays wet overnight
- **10 market orders** with prices that move every day, plus a seed shop and a sell counter
- **6 seasonal pests** that stall growth and eat health until you squash them
- **8 tools and upgrades** — Big Can, Sprinkler, Fertilizer, Compost, Scarecrow, Gloves,
  Frost Cloth, Greenhouse
- **4 hybrid discoveries** — plant two neighbours side by side and breed a named new crop
- **5 numbered goals** with a live checklist (harvest 20, fill 5 orders, find 2 hybrids,
  earn 300 coins, survive the frost)

## How to play

- Click a plot to plant / water / harvest (context-smart), or walk with the arrow keys and
  press Space. Keys 1–0 pick a seed, E plant, W water, H harvest.
- **N** ends the day (crops grow, soil dries, pests bite, the market moves).
- **M** opens the market (orders, selling, seeds). **U** opens tools and upgrades.
- **P** pauses, **R** starts a new season.

## Layout

- `game/index.html` + `game/src/` — the game. One file per job:
  `config.js` (crops, seasons, pests, upgrades, orders), `crops.js` (growth rules),
  `world.js` (state and rules), `input.js` (keyboard + mouse), `render.js` (canvas),
  `shots.js` (deterministic screenshot scenes), `main.js` (boot and loop), `random.js`.
- `main.ts` — the entry program (Node 22, stdlib only): copies `game/` and `screenshots/`
  to `/output` and writes `dossier.json`.
- `screenshots/` — 4 real renders of the game's own code (cover first).

## Run it

```sh
node serve.ts   # http://localhost:8080
```
