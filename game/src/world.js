// The farm's rules and state, with no drawing and no browser in it: a 12x9 isometric grid
// (diamond tiles), a river down column 5 crossed by the wooden bridge at row 4, the player
// who walks between tiles (and over the bridge), crops that grow through stages, soil
// moisture, money, inventory, day and season clocks, wandering chickens and cows, and the
// land upgrades. step() advances one fixed step and returns what happened as bit flags, so
// the caller can react without the world knowing about screens or sound.

import {
  ANIMALS, CROPS, DAY_SECONDS, FIELD, GOAL_MONEY, GRID, LAND_PRICES, PLAYER,
  SEASON_DAYS, SEASON_GROWTH, SOIL, START_MONEY, START_TILLED_ROWS, STEP,
} from './config.js';

export const EVENT_DAY = 1;        // a new day began
export const EVENT_SEASON = 2;     // the season turned
export const EVENT_HARVEST = 4;    // a crop was harvested (money added)
export const EVENT_BUY = 8;        // a seed was planted
export const EVENT_LAND = 16;      // a new land row was unlocked
export const EVENT_GOAL = 32;      // the money goal was reached (kept set once reached)
export const EVENT_WATER = 64;     // a tile was watered (for splash fx)

export const STAGE_SEED = 0;       // freshly planted
export const STAGE_SPROUT = 1;
export const STAGE_BUD = 2;
export const STAGE_RIPE = 3;       // ready to harvest
export const STAGES = 4;

/** The six actions the input layer can ask of the world. */
export const ACT_HOE = 0;
export const ACT_PLANT = 1;
export const ACT_WATER = 2;
export const ACT_HARVEST = 3;
export const ACT_BUY_LAND = 4;
export const ACT_SEED_SELECT = 5;  // payload: crop key

/** Isometric projection: world grid cell → screen diamond centre. */
export function tileCenter(row, col) {
  return {
    x: GRID.originX + (col - row) * (GRID.tileW / 2),
    y: GRID.originY + (col + row) * (GRID.tileH / 2),
  };
}

/** Inverse: screen point → grid cell (floats; floor for the cell). */
export function worldAt(x, y) {
  const dx = x - GRID.originX;
  const dy = y - GRID.originY;
  const colF = (dy / (GRID.tileH / 2) + dx / (GRID.tileW / 2)) / 2;
  const rowF = (dy / (GRID.tileH / 2) - dx / (GRID.tileW / 2)) / 2;
  return { row: rowF, col: colF };
}

/** Is the cell walkable? River tiles are not — except the bridge row. */
function walkable(row, col) {
  if (row < 0 || row >= GRID.rows || col < 0 || col >= GRID.cols) return false;
  if (col === GRID.riverCol) return row === GRID.bridgeRow;
  return true;
}

export function createWorld(random, saved) {
  let lastHarvestCrop = null;
  // The farmer starts on the bridge's west end.
  const start = tileCenter(GRID.bridgeRow, 4);
  const player = { x: start.x, y: start.y - 10, dirX: 0, dirY: 1, bob: 0, toolSwing: 0 };

  // The tile grid. Each tile: kind ('grass' | 'paddy' | 'river' | 'bridge'), tilled,
  // moisture, crop, growth, stage. Rows unlock top-down: paddies below START_TILLED_ROWS
  // are grass until bought.
  const tiles = [];
  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.cols; col += 1) {
      const river = col === GRID.riverCol;
      const yard = col >= GRID.fieldCols;
      const kind = river ? (row === GRID.bridgeRow ? 'bridge' : 'river')
                         : yard ? 'yard'
                         : (row < START_TILLED_ROWS ? 'paddy' : 'grass');
      tiles.push({
        row, col, kind,
        tilled: kind === 'paddy',
        moisture: kind === 'paddy' ? SOIL.maxMoisture : 0,
        crop: null,
        growth: 0,
        stage: STAGE_SEED,
      });
    }
  }

  // Animals: chickens peck around the yard east of the river, cows graze near the barn.
  const chickens = [];
  for (let i = 0; i < ANIMALS.chickens; i += 1) {
    chickens.push({
      x: 780 + random() * 90, y: 420 + random() * 60,
      vx: 0, vy: 0, phase: random() * 6.28, peck: 0,
      targetX: 0, targetY: 0, wait: random() * 2,
    });
  }
  const cows = [];
  for (let i = 0; i < ANIMALS.cows; i += 1) {
    cows.push({
      x: 760 + random() * 80, y: 480 + random() * 40,
      vx: 0, vy: 0, phase: random() * 6.28,
      targetX: 0, targetY: 0, wait: random() * 3,
    });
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
    message: 'Welcome to Harvest Valley. Hoe, plant, water, harvest.',
    messageTimer: 0,
    eggs: 0,           // chickens lay an egg some mornings — small delight, small income
    milk: 0,           // cows give milk some mornings
  };

  if (saved) applySave(saved, { tiles, state, player });

  function tileAt(row, col) {
    if (row < 0 || row >= GRID.rows || col < 0 || col >= GRID.cols) return null;
    return tiles[row * GRID.cols + col];
  }

  /** The tile the player's feet stand on. */
  function playerTile() {
    const { row, col } = worldAt(player.x, player.y + 10);
    return tileAt(Math.floor(row), Math.floor(col));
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
      if (typeof save.eggs === 'number') ctx.state.eggs = save.eggs;
      if (typeof save.milk === 'number') ctx.state.milk = save.milk;
      if (Array.isArray(save.tiles)) {
        for (let i = 0; i < save.tiles.length && i < ctx.tiles.length; i += 1) {
          const p = save.tiles[i];
          const target = ctx.tiles[i];
          if (target.kind === 'river' || target.kind === 'bridge') continue;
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
        eggs: state.eggs, milk: state.milk,
        px: Math.round(player.x), py: Math.round(player.y),
        tiles: tiles.map((t) => ({ t: t.tilled ? 1 : 0, m: +t.moisture.toFixed(2), c: t.crop, g: +t.growth.toFixed(2), s: t.stage })),
      };
      return payload;
    } catch {
      return null;
    }
  }

  /** Growth speed multiplier for the tile right now: season, moisture. */
  function growthSpeed(tile) {
    const seasonMul = SEASON_GROWTH[state.season];
    const wet = tile.moisture >= SOIL.wateredThreshold ? 2.0 : 0.5;
    return seasonMul * wet;
  }

  function advanceCrop(tile, daysDelta) {
    if (!tile.crop) return;
    tile.growth += daysDelta * growthSpeed(tile);
    const spec = CROPS[tile.crop];
    const stage = Math.min(STAGE_RIPE, Math.floor((tile.growth / spec.days) * STAGE_RIPE));
    tile.stage = stage;
  }

  /** Wander AI: pick a nearby target, amble to it, wait, repeat. */
  function wanderAnimal(a, speed, dt, homeX, homeY, rangeX, rangeY) {
    if (a.wait > 0) {
      a.wait -= dt;
      a.vx = 0; a.vy = 0;
      return;
    }
    if (!a.targetX || (Math.hypot(a.targetX - a.x, a.targetY - a.y) < 6)) {
      a.targetX = homeX + (random() * 2 - 1) * rangeX;
      a.targetY = homeY + (random() * 2 - 1) * rangeY;
      a.wait = 0.6 + random() * 2.4;
      return;
    }
    const dx = a.targetX - a.x, dy = a.targetY - a.y;
    const d = Math.hypot(dx, dy) || 1;
    a.vx = (dx / d) * speed;
    a.vy = (dy / d) * speed;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
  }

  /** One fixed step. moveX/moveY in {-1,0,1}; the world also takes queued actions. */
  function step(dt, moveX, moveY, actions) {
    let events = 0;

    // The farmer walks in screen space; isometric axes are handled by the input mapping.
    const len = Math.hypot(moveX, moveY) || 1;
    const vx = (moveX / len) * PLAYER.speed * dt;
    const vy = (moveY / len) * PLAYER.speed * dt;
    const nx = player.x + vx;
    const ny = player.y + vy;
    // Block walking into the river (not on the bridge row).
    const there = worldAt(nx, ny + 10);
    const tRow = Math.floor(there.row), tCol = Math.floor(there.col);
    if (walkable(tRow, tCol) || Math.hypot(vx, vy) === 0) {
      player.x = Math.max(60, Math.min(FIELD.width - 60, nx));
      player.y = Math.max(60, Math.min(FIELD.height - 40, ny));
    } else {
      // slide along the bank
      player.x = Math.max(60, Math.min(FIELD.width - 60, nx));
    }
    if (moveX || moveY) {
      player.dirX = moveX || player.dirX;
      player.dirY = moveY || 0;
      if (!moveY && moveX) player.dirY = 0;
      player.bob += dt * 10;
    } else {
      player.bob = 0;
    }
    if (player.toolSwing > 0) player.toolSwing -= dt;

    // Day clock.
    state.dayClock += dt;
    if (state.dayClock >= DAY_SECONDS) {
      state.dayClock -= DAY_SECONDS;
      state.day += 1;
      events |= EVENT_DAY;
      // Overnight: soil dries.
      for (const tile of tiles) {
        if (!tile.tilled) continue;
        tile.moisture = Math.max(0, tile.moisture - SOIL.dryPerDay);
      }
      // Animals bring morning goods: some eggs, some milk.
      const newEggs = Math.floor(random() * 3);
      if (newEggs > 0) state.eggs += newEggs;
      if (random() < 0.7) state.milk += 1;
      // Season turn every SEASON_DAYS days.
      if ((state.day - 1) % SEASON_DAYS === 0) {
        state.season = (state.season + 1) % 4;
        events |= EVENT_SEASON;
      }
    }

    // Continuous growth, at the fixed step's slice of a day.
    const daysDelta = (dt / DAY_SECONDS);
    for (const tile of tiles) advanceCrop(tile, daysDelta);

    // Animals wander around their home yards.
    for (const c of chickens) wanderAnimal(c, ANIMALS.chickenSpeed, dt, 820, 450, 60, 35);
    for (const cow of cows) wanderAnimal(cow, ANIMALS.cowSpeed, dt, 800, 495, 55, 30);

    // Actions queued by the loop (bitmask + payload in the actions object).
    if (actions) {
      const tile = playerTile();
      if (actions.acted & (1 << ACT_HOE) && tile) {
        if (tile.kind === 'river') setSaveMessage('The river is not for hoeing.');
        else if (tile.kind === 'yard') setSaveMessage('The yard stays grass for the animals.');
        else if (tile.kind === 'bridge') setSaveMessage('The bridge stays a bridge.');
        else if (!tile.tilled && tile.row < state.rowsUnlocked) {
          tile.tilled = true;
          player.toolSwing = 0.35;
          setSaveMessage('Tilled a paddy.');
        } else if (tile.row >= state.rowsUnlocked) {
          setSaveMessage('Buy this land first (B).');
        }
      }
      if (actions.acted & (1 << ACT_PLANT) && tile && tile.tilled && !tile.crop) {
        const key = state.selectedSeed;
        if ((state.seeds[key] || 0) > 0) {
          state.seeds[key] -= 1;
          tile.crop = key;
          tile.growth = 0;
          tile.stage = STAGE_SEED;
          events |= EVENT_BUY;
          player.toolSwing = 0.3;
          setSaveMessage(`Planted ${CROPS[key].name}.`);
        } else {
          setSaveMessage(`No ${CROPS[key].name} seeds. Buy at the stand (1-4).`);
        }
      }
      if (actions.acted & (1 << ACT_WATER) && tile && tile.tilled) {
        tile.moisture = Math.min(SOIL.maxMoisture, tile.moisture + SOIL.waterFill);
        player.toolSwing = 0.35;
        events |= EVENT_WATER;
        setSaveMessage('Watered.');
      }
      if (actions.acted & (1 << ACT_HARVEST) && tile && tile.crop && tile.stage === STAGE_RIPE) {
        const key = tile.crop;
        state.harvest[key] += 1;
        state.money += CROPS[key].sell;
        state.totalEarned += CROPS[key].sell;
        if (CROPS[key].regrow) {
          tile.growth = 0;
          tile.stage = STAGE_BUD;   // regrow from mid-stage
        } else {
          tile.crop = null;
          tile.growth = 0;
          tile.stage = STAGE_SEED;
        }
        events |= EVENT_HARVEST;
        lastHarvestCrop = key;
        player.toolSwing = 0.3;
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
          setSaveMessage(`Bought a new field row for ${LAND_PRICES[priceIdx]}.`);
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

  return {
    state, tiles, player, chickens, cows, step, tileAt, playerTile, save, setSaveMessage,
    get lastHarvestCrop() { return lastHarvestCrop; },
  };
}
