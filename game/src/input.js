// Keyboard and pointer input for Terrace & Till. WASD/arrows walk; Space or click acts with the
// held tool; Q/E cycle tools; 1-4 pick the seed; B buys land. One-shot presses are queued as bit
// flags and taken once by the loop, so a press between two frames is never lost or double-counted.

import { ACT_BUY_LAND, ACT_HARVEST, ACT_HOE, ACT_PLANT, ACT_SEED_SELECT, ACT_WATER } from './world.js';
import { TOOL_ORDER } from './config.js';

// Re-export the world's action ids for the loop's convenience (they are the same numbers).
export { ACT_BUY_LAND, ACT_HARVEST, ACT_HOE, ACT_PLANT, ACT_SEED_SELECT, ACT_WATER };

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const ACT = new Set(['Space', 'Enter', 'KeyF']);
const TOOL_PREV = new Set(['KeyQ']);
const TOOL_NEXT = new Set(['KeyE']);
const BUY_LAND = new Set(['KeyB']);
const SEED_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];

/** The crop each number key selects, matching the seed stand's order. */
export const SEED_CHOICES = ['turnip', 'carrot', 'berry', 'pumpkin'];

export function createInput(target) {
  let up = false, down = false, left = false, right = false;
  const queued = { acted: 0, seed: null };
  let toolDelta = 0;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (ACT.has(event.code)) {
      if (!event.repeat) queued.acted |= 1 << ACT_HARVEST; // the held tool's action; the loop maps it
      queued.acted |= 1 << ACT_HARVEST; // placeholder replaced below by the loop's tool mapping
    } else if (TOOL_PREV.has(event.code) && !event.repeat) {
      toolDelta -= 1;
    } else if (TOOL_NEXT.has(event.code) && !event.repeat) {
      toolDelta += 1;
    } else if (BUY_LAND.has(event.code) && !event.repeat) {
      queued.acted |= 1 << ACT_BUY_LAND;
    } else {
      const seedIndex = SEED_KEYS.indexOf(event.code);
      if (seedIndex !== -1 && !event.repeat) {
        queued.acted |= 1 << ACT_SEED_SELECT;
        queued.seed = SEED_CHOICES[seedIndex];
      } else return;
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });

  window.addEventListener('blur', () => {
    up = down = left = right = false;
  });

  // A click acts with the held tool at the clicked plot, handled by the loop through takeActions.
  target.addEventListener('pointerdown', (event) => {
    queued.acted |= 1 << ACT_HARVEST; // the loop maps the held tool
    queued.pointer = { x: event.clientX, y: event.clientY };
  });

  return {
    /** Movement vector, each axis -1..1. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** One-shot presses since the last call, plus tool-cycling delta and pointer target. */
    takeActions() {
      const out = { acted: queued.acted, seed: queued.seed, pointer: queued.pointer, toolDelta };
      queued.acted = 0;
      queued.seed = null;
      queued.pointer = null;
      toolDelta = 0;
      return out;
    },
  };
}
