// The farm's rules and state, with no drawing and no browser in it: the grid of plots, the
// player who walks between them, crops that grow through stages, soil moisture, money,
// inventory, day and season clocks, and the land upgrades. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns (crops live in the plot
// records themselves).

import {
  CROPS, DAY_SECONDS, FIELD, GOAL_MONEY, GRID, LAND_PRICES, PLAYER,
  SEASON_DAYS, SEASON_GROWTH, SOIL, START_MONEY, START_TILLED_ROWS, STEP,
} from './config.js';

export const EVENT_DAY = 1;        // a new day began
export const EVENT_SEASON = 2;     // the season turned
export const EVENT_HARVEST = 4;    // a crop was harvested (money added)
export const EVENT_BUY = 8;        // a seed was bought
export const EVENT_LAND = 16;      // a new land row was unlocked
export const EVENT_GOAL = 32;      // the money goal was reached (kept set once reached)

export const STAGE_SEED = 0;       // freshly planted
export const STAGE_SPROUT = 1;
export const STAGE_BUD = 2;
export const STAGE_RIPE = 3;       // ready to harvest
export const STAGES = 4;

/** The four mouse+keyboard actions the input layer can ask of the world. */
export const ACT_HOE = 0;
export const ACT_PLANT = 1;
export const ACT_WATER = 2;
export const ACT_HARVEST = 3;
export const ACT_BUY_LAND = 4;
export const ACT_SEED_SELECT = 5;  // payload: crop key

export function createWorld(random, saved) {
  let lastHarvestCrop = null;
  const player = { x: FIELD.width / 2, y: FIELD.height / 2 + 80, dirX: 0, dirY: 1, bob: 0 };

  // The plot grid. Each plot: tilled, moisture, crop (key or null), growth (days accrued),
  // stage, watered flag for today's visual. Rows unlock top-down: rows below START_TILLED_ROWS
  // are grass until bought.
  const plots = [];
  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.cols; col += 1) {
      plots.push({
        row, col,
        tilled: row < START_TILLED_ROWS,
        moisture: row < START_TILLED_ROWS ? SOIL.maxMoisture : 0,
        crop: null,
        growth: 0,
        stage: STAGE_SEED,
      });
    }
  }
  const state = {
    money: START_MONEY,
    seeds: { turnip: 3, carrot: 0, berry: 0, pumpkin: 0 },
    harvest: { turnip: 0, carrot: 0, berry: 0, pumpkin: 0 },
    selectedSeed: 'turnip',
    rowsUnlocked: START_TILLED_ROWS,
    day: 1,
    season: 0,
    dayClock: 0,
    goalReached: false,
    totalEarned: 0,
    message: 'Welcome to Terrace & Till. Hoe, plant, water, harvest.',
    messageTimer: 0,
  };

  if (saved) applySave(saved, { plots, state, player });

  function plotAt(row, col) {
    if (row < 0 || row >= GRID.rows || col < 0 || col >= GRID.cols) return null;
    return plots[row * GRID.cols + col];
  }

  /** The plot the player's feet stand on (the player's position maps to a grid cell). */
  function playerPlot() {
    const col = Math.floor((player.x - GRID.originX) / GRID.tile);
    const row = Math.floor((player.y - GRID.originY + GRID.tile * 0.5) / GRID.tile);
    return plotAt(row, col);
  }
  function setSaveMessage(text) {
    state.message = text;
    state.messageTimer = 2.5;
  }

  function applySave(save, ctx) {
    try {
      if (typeof save.money === 'number') ctx.state.money = save.money;
      if (save.seeds) ctx.state.seeds = save.seeds;
      if (save.harvest) ctx.state.harvest = save.harvest;
      if (save.selectedSeed) ctx.state.selectedSeed = save.selectedSeed;
      if (typeof save.rowsUnlocked === 'number') ctx.state.rowsUnlocked = save.rowsUnlocked;
      if (typeof save.day === 'number') ctx.state.day = save.day;
      if (typeof save.season === 'number') ctx.state.season = save.season;
      if (typeof save.totalEarned === 'number') ctx.state.totalEarned = save.totalEarned;
      if (Array.isArray(save.plots)) {
        for (let i = 0; i < save.plots.length && i < ctx.plots.length; i += 1) {
          const p = save.plots[i];
          const target = ctx.plots[i];
          target.tilled = !!p.t;
          target.moisture = p.m || 0;
          target.crop = p.c || null;
          target.growth = p.g || 0;
          target.stage = p.s || 0;
        }
      }
      if (typeof save.px === 'number') ctx.player.x = save.px;
      if (typeof save.py === 'number') ctx.player.y = save.py;
    } catch {
      // A malformed save is ignored; a fresh farm starts instead.
    }
  }

  function save() {
    try {
      const payload = {
        money: state.money, seeds: state.seeds, harvest: state.harvest,
        selectedSeed: state.selectedSeed, rowsUnlocked: state.rowsUnlocked,
        day: state.day, season: state.season, totalEarned: state.totalEarned,
        px: Math.round(player.x), py: Math.round(player.y),
        plots: plots.map((p) => ({ t: p.tilled ? 1 : 0, m: +p.moisture.toFixed(2), c: p.crop, g: +p.growth.toFixed(2), s: p.stage })),
      };
      return payload;
    } catch {
      return null;
    }
  }

  /** Growth speed multiplier for the plot right now: season, moisture. */
  function growthSpeed(plot) {
    const seasonMul = SEASON_GROWTH[state.season];
    const wet = plot.moisture >= SOIL.wateredThreshold ? 2.0 : 0.5;
    return seasonMul * wet;
  }

  function advanceCrop(plot, daysDelta) {
    if (!plot.crop) return;
    plot.growth += daysDelta * growthSpeed(plot);
    const spec = CROPS[plot.crop];
    const stage = Math.min(STAGE_RIPE, Math.floor((plot.growth / spec.days) * STAGE_RIPE));
    plot.stage = stage;
  }

  /** One fixed step. moveX/moveY in {-1,0,1}; the world also takes queued actions. */
  function step(dt, moveX, moveY, actions) {
    let events = 0;

    // Player walks; the facing vector follows the last non-zero move.
    const len = Math.hypot(moveX, moveY) || 1;
    const vx = (moveX / len) * PLAYER.speed * dt;
    const vy = (moveY / len) * PLAYER.speed * dt;
    player.x = Math.max(GRID.originX - 60, Math.min(FIELD.width - 40, player.x + vx));
    player.y = Math.max(GRID.originY - 70, Math.min(FIELD.height - 60, player.y + vy));
    if (moveX || moveY) {
      player.dirX = moveX || player.dirX;
      player.dirY = moveY || 0;
      if (!moveY && moveX) player.dirY = 0;
      player.bob += dt * 10;
    } else {
      player.bob = 0;
    }

    // Day clock.
    state.dayClock += dt;
    if (state.dayClock >= DAY_SECONDS) {
      state.dayClock -= DAY_SECONDS;
      state.day += 1;
      events |= EVENT_DAY;
      // Overnight: soil dries; crops creep even unwatered (slow).
      for (const plot of plots) {
        if (!plot.tilled) continue;
        plot.moisture = Math.max(0, plot.moisture - SOIL.dryPerDay);
      }
      // Season turn every SEASON_DAYS days.
      if ((state.day - 1) % SEASON_DAYS === 0) {
        state.season = (state.season + 1) % 4;
        events |= EVENT_SEASON;
      }
    }

    // Continuous growth, at the fixed step's slice of a day.
    const daysDelta = (dt / DAY_SECONDS);
    for (const plot of plots) advanceCrop(plot, daysDelta);

    // Actions queued by the loop (bitmask + payload in the actions object).
    if (actions) {
      const plot = playerPlot();
      if (actions.acted & (1 << ACT_HOE) && plot) {
        if (!plot.tilled && plot.row < state.rowsUnlocked) {
          plot.tilled = true;
          setSaveMessage('Tilled a plot.');
        } else if (plot.row >= state.rowsUnlocked) {
          setSaveMessage('Buy this land first (B).');
        }
      }
      if (actions.acted & (1 << ACT_PLANT) && plot && plot.tilled && !plot.crop) {
        const key = state.selectedSeed;
        if ((state.seeds[key] || 0) > 0) {
          state.seeds[key] -= 1;
          plot.crop = key;
          plot.growth = 0;
          plot.stage = STAGE_SEED;
          events |= EVENT_BUY;
          setSaveMessage(`Planted ${CROPS[key].name}.`);
        } else {
          setSaveMessage(`No ${CROPS[key].name} seeds. Buy at the stand (1-4).`);
        }
      }
      if (actions.acted & (1 << ACT_WATER) && plot && plot.tilled) {
        plot.moisture = Math.min(SOIL.maxMoisture, plot.moisture + SOIL.waterFill);
        setSaveMessage('Watered.');
      }
      if (actions.acted & (1 << ACT_HARVEST) && plot && plot.crop && plot.stage === STAGE_RIPE) {
        const key = plot.crop;
        state.harvest[key] += 1;
        state.money += CROPS[key].sell;
        state.totalEarned += CROPS[key].sell;
        if (CROPS[key].regrow) {
          plot.growth = 0;
          plot.stage = STAGE_BUD;   // regrow from mid-stage
        } else {
          plot.crop = null;
          plot.growth = 0;
          plot.stage = STAGE_SEED;
        }
        events |= EVENT_HARVEST;
        lastHarvestCrop = key;
        if (state.money >= GOAL_MONEY && !state.goalReached) {
          state.goalReached = true;
          events |= EVENT_GOAL;
        }
        setSaveMessage(`Sold 1 ${CROPS[key].name} for ${CROPS[key].sell}.`);
      }
      if (actions.acted & (1 << ACT_BUY_LAND)) {
        const priceIdx = state.rowsUnlocked - START_TILLED_ROWS;
        if (priceIdx < LAND_PRICES.length && state.money >= LAND_PRICES[priceIdx]) {
          state.money -= LAND_PRICES[priceIdx];
          state.rowsUnlocked += 1;
          events |= EVENT_LAND;
          setSaveMessage(`Bought a new row of land for ${LAND_PRICES[priceIdx]}.`);
        } else if (priceIdx < LAND_PRICES.length) {
          setSaveMessage(`Need ${LAND_PRICES[priceIdx]} for the next row.`);
        } else {
          setSaveMessage('All land bought.');
        }
      }
      if (actions.acted & (1 << ACT_SEED_SELECT) && actions.seed && CROPS[actions.seed]) {
        state.selectedSeed = actions.seed;
        setSaveMessage(`Selected ${CROPS[actions.seed].name} seeds.`);
      }
    }

    if (state.messageTimer > 0) state.messageTimer -= dt;
    return events;
  }

  return { state, plots, player, step, playerPlot, save, setSaveMessage, get lastHarvestCrop() { return lastHarvestCrop; } };
}
