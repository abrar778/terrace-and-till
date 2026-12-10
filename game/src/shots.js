// The screenshot scenes behind ?shot=start|farm|late. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (till, plant,
// water, harvest in a loop; buy land and seeds when money allows), so the frame is what real
// play looks like and the same seed always gives the same frame. Movement is in screen space;
// the walkToward helper converts a target tile into iso-diagonal screen steps.

import { CROPS, STEP } from './config.js';
import { ACT_BUY_LAND, ACT_HARVEST, ACT_HOE, ACT_PLANT, ACT_SEED_SELECT, ACT_WATER, STAGE_RIPE, tileCenter } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const FARM_SECONDS = 90;     // a bit over two in-game days
const LATE_SECONDS = 280;    // deep into a season, mid-morning light for the capture

/** The autopilot's per-step decision, driven by the tile the player stands on. */
function autopilot(world) {
  const tile = world.playerTile();
  const state = world.state;
  if (!tile) return null;
  if (tile.kind === 'river' || tile.kind === 'bridge') return null;
  if (!tile.tilled) return ACT_HOE;
  if (tile.crop) {
    if (tile.stage === STAGE_RIPE) return ACT_HARVEST;
    if (tile.moisture < 0.45) return ACT_WATER;
    return null;
  }
  if ((state.seeds[state.selectedSeed] || 0) > 0) return ACT_PLANT;
  return null;
}

/** March the farmer toward a target tile's centre: iso-diagonal screen movement. */
function walkToward(world, tile) {
  const p = world.player;
  const t = tileCenter(tile.row, tile.col);
  const dx = t.x - p.x;
  const dy = (t.y + 8) - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 8) return { x: 0, y: 0 };
  return { x: dx / dist, y: dy / dist };
}

function nextWorkTile(world) {
  // Nearest unlocked tile with pending work: ripe crop, dry tilled soil, untilled soil,
  // or empty tilled soil with seeds in the bag.
  const state = world.state;
  const p = world.player;
  let best = null;
  let bestScore = Infinity;
  for (const tile of world.tiles) {
    if (tile.kind === 'river' || tile.kind === 'bridge') continue;
    if (tile.row >= state.rowsUnlocked) continue;
    let kind = null;
    if (tile.tilled && tile.crop && tile.stage === STAGE_RIPE) kind = 0;
    else if (tile.tilled && tile.moisture < 0.45) kind = 1;
    else if (!tile.tilled) kind = 2;
    else if (tile.tilled && !tile.crop && (state.seeds[state.selectedSeed] || 0) > 0) kind = 3;
    if (kind === null) continue;
    const c = tileCenter(tile.row, tile.col);
    const d = Math.hypot(c.x - p.x, c.y - p.y) + kind * 40;
    if (d < bestScore) { bestScore = d; best = tile; }
  }
  return best;
}

/**
 * Set `world` to the named scene and return the screen to draw.
 * The scenes also queue the actions a real player would press.
 */
export function stageShot(name, world) {
  if (name !== 'farm' && name !== 'late') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, 0, 0, null);
    return { screen: SCREEN_TITLE };
  }
  const limit = name === 'late' ? LATE_SECONDS : FARM_SECONDS;
  // Land the scene mid-morning (a bright, readable hour) instead of the 0:00 day start.
  for (let i = 0; i < 10 / STEP; i += 1) world.step(STEP, 0, 0, null);
  for (let i = 0; i < limit / STEP; i += 1) {
    const tile = nextWorkTile(world);
    let move = { x: 0, y: 0 };
    let act = null;
    if (tile) {
      const standing = world.playerTile();
      if (standing && standing.row === tile.row && standing.col === tile.col) {
        act = autopilot(world);
      } else {
        move = walkToward(world, tile);
      }
    }
    const stepActions = { acted: 0, seed: null };
    if (act !== null) stepActions.acted |= 1 << act;
    world.step(STEP, Math.round(move.x), Math.round(move.y), stepActions);
    // Restock: switch to a seed we hold, else buy turnip seeds at the stand (4 b each, 4 pack).
    const state = world.state;
    if ((state.seeds[state.selectedSeed] || 0) === 0) {
      if ((state.seeds.berry || 0) > 0) world.step(STEP, 0, 0, { acted: 1 << ACT_SEED_SELECT, seed: 'berry' });
      else if ((state.seeds.turnip || 0) > 0) world.step(STEP, 0, 0, { acted: 1 << ACT_SEED_SELECT, seed: 'turnip' });
      else if (state.money >= CROPS.turnip.seed * 4) {
        state.seeds.turnip += 4;
        state.money -= CROPS.turnip.seed * 4;
      }
    }
    // Buy land when the purse can spare it (keep 20 b working capital).
    const priceIdx = state.rowsUnlocked - 3;
    const PRICES = [60, 140, 300, 560];
    if (priceIdx < PRICES.length && state.money >= PRICES[priceIdx] + 20) {
      world.step(STEP, 0, 0, { acted: 1 << ACT_BUY_LAND, seed: null });
    }
  }
  return { screen: SCREEN_PLAY };
}
