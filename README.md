# terrace-and-till

[![make.fun · best-farming-game-20261210-0800](https://make.fun/badge/best-farming-game-20261210-0800.svg)](https://make.fun/bounty/best-farming-game-20261210-0800?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)
[![rank](https://make.fun/badge/best-farming-game-20261210-0800/abrar778/terrace-and-till/rank.svg)](https://make.fun/bounty/best-farming-game-20261210-0800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)
[![reward](https://make.fun/badge/best-farming-game-20261210-0800/abrar778/terrace-and-till/reward.svg)](https://make.fun/bounty/best-farming-game-20261210-0800?utm_source=github&utm_medium=readme&utm_campaign=best-farming-game-20261210-0800)

**Terrace & Till** — an original farming game for the browser, built for
[make.fun's "Make the best farming game" bounty](https://make.fun/bounty/best-farming-game-20261210-0800).

A farm that plans around a calendar: four seasons turn, crops grow fast in Summer and
sleep in Winter. Hoe, plant, water, harvest — sell at once, bank the profit, buy new
land rows with what you earn.

## Play

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in desktop Chrome. No build step, no network requests —
the game is plain static files under `game/`.

## How it plays

- **WASD / arrows** walk the farmer between plots; **Q/E** cycle the held tool
  (Hoe, Seed Bag, Watering Can, Harvest Knife); **Space/F/click** act on the plot
  you stand on; **1-4** pick which seed the bag plants; **B** buys the next row of land.
- Crops grow through four visible stages (seed, sprout, bud, ripe). Watered soil
  grows twice as fast; dry soil grows at half speed.
- Four crops trade time against money: Turnips are quick and cheap, Sunfruit takes
  four days and sells for 72. Bramble regrows after each harvest.
- The seasons multiply growth: Summer 1.35x, Winter 0.45x — plan the calendar.
- The farm auto-saves in the browser between visits.

## Handing it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the
vendored make.fun library (`vendor/makefun-game.ts`, unchanged from the kit).

## Structure

- `game/src/config.js` — every tuning number and colour in one place
- `game/src/world.js` — the farm's rules: plots, crops, moisture, money, day/season
- `game/src/render.js` — drawing only: sky, plots, crops by stage, HUD panels
- `game/src/input.js` — keyboard and pointer, queued one-shot presses
- `game/src/shots.js` — deterministic screenshot scenes behind `?shot=`
- `game/src/main.js` — boot and the fixed-step loop

## License

MIT
