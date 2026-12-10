// Every tuning number and colour in one place, for Terrace & Till.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 96 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Day length in seconds of play; the day counter advances every DAY_SECONDS. */
export const DAY_SECONDS = 45;

/** Seasons in order; each lasts SEASON_DAYS days and multiplies crop growth speed. */
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_DAYS = 4;
export const SEASON_GROWTH = [1.0, 1.35, 0.8, 0.45];

/** Farm grid: plots live in a grid of COLS x ROWS, each plot TILE pixels square. */
export const GRID = { cols: 12, rows: 7, tile: 88, originX: 120, originY: 170 };

/** The player, who walks the farm between plots. */
export const PLAYER = {
  width: 34,
  height: 44,
  speed: 220,
};

/** Starting money and the goal line the HUD nudges toward. */
export const START_MONEY = 25;
export const GOAL_MONEY = 500;

/**
 * Crop catalogue. Each crop: seed cost, sell price, days to harvest at Spring speed,
 * regrows (harvest without replant) or not, and its two visible colours.
 */
export const CROPS = {
  turnip: { name: 'Turnip', seed: 4, sell: 12, days: 1, regrow: false, leaf: '#7cb342', fruit: '#f4e2d8' },
  carrot: { name: 'Carrot', seed: 8, sell: 26, days: 2, regrow: false, leaf: '#4f9d3a', fruit: '#ef8a2c' },
  berry: { name: 'Bramble', seed: 22, sell: 15, days: 2, regrow: true, leaf: '#38702c', fruit: '#c2377b' },
  pumpkin: { name: 'Sunfruit', seed: 30, sell: 72, days: 4, regrow: false, leaf: '#2f7d32', fruit: '#f2a33c' },
};

/** Tools the player cycles with Q / E; each acts on the plot the player stands on. */
export const TOOL_ORDER = ['hoe', 'seed', 'water', 'harvest'];
export const TOOL_NAMES = { hoe: 'Hoe', seed: 'Seed Bag', water: 'Watering Can', harvest: 'Harvest Knife' };

/** Tilled soil dries over time; watering speeds growth 2x while moist. */
export const SOIL = {
  dryPerDay: 1.0,
  wateredThreshold: 0.45,
  maxMoisture: 1.0,
  waterFill: 1.0,
};

/** Land upgrades: buy extra rows of plots with money earned, in this order of prices. */
export const LAND_PRICES = [60, 140, 300, 560];

/** How many plots start tilled (the rest is grass until hoed). */
export const START_TILLED_ROWS = 2;

export const PALETTE = {
  backdrop: '#1d1712',
  sky: '#f7d08a',
  skyDusk: '#e8875f',
  grass: '#8fbf5f',
  grassDark: '#77a84e',
  soil: '#6b4a2f',
  soilTilled: '#8a6239',
  soilWet: '#5d3d24',
  panel: '#3a2c20',
  panelEdge: '#241a12',
  text: '#fff6e5',
  muted: '#c9b38f',
  accent: '#ff9d3c',
  coin: '#ffd257',
  player: '#3e6fb0',
  playerHat: '#e5c95c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where save data lives in this browser. */
export const SAVE_KEY = 'terrace-till.save.v1';
