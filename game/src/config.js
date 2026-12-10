// Every tuning number and colour in one place, for Harvest Valley — the isometric 3D
// remake of Terrace & Till. The playfield is a fixed 1280x720 logical area; the renderer
// scales it to the window, so no rule below depends on the screen size. The world is a
// grid of diamond tiles painted back-to-front so trees, barn, farmer and animals layer.

export const FIELD = { width: 1280, height: 720, groundY: 96 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Day length in seconds of play; the day counter advances every DAY_SECONDS. */
export const DAY_SECONDS = 45;

/** Seasons in order; each lasts SEASON_DAYS days and multiplies crop growth speed. */
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_DAYS = 4;
export const SEASON_GROWTH = [1.0, 1.35, 0.8, 0.45];

/**
 * World grid: 12 columns x 9 rows of diamond tiles. Column 5 is the river running
 * north-south; row 4 carries the wooden bridge that crosses it. West field (cols 0-4)
 * and east field (cols 6-11) hold the tillable paddies.
 */
export const GRID = {
  cols: 15,
  rows: 9,
  tileW: 74,
  tileH: 38,
  originX: 400,
  originY: 190,
  riverCol: 5,
  fieldCols: 12,  // cols 12-14 are the east yard (barn, animals), not tillable
  bridgeRow: 4,
};

/** The player, who walks the farm between tiles. Speed in world units per second. */
export const PLAYER = {
  width: 30,
  height: 44,
  speed: 118,
};

/** Starting money and the goal line the HUD nudges toward. */
export const START_MONEY = 25;
export const GOAL_MONEY = 500;

/**
 * Crop catalogue. Each crop: seed cost, sell price, days to harvest at Spring speed,
 * regrows (harvest without replant) or not, and its three visible colours (leaf, fruit,
 * and the isometric fruit shade that faces away from the sun).
 */
export const CROPS = {
  turnip: { name: 'Turnip', seed: 4, sell: 12, days: 1, regrow: false, leaf: '#59a83c', fruit: '#f4e2d8', iso: '#d9c8ae' },
  carrot: { name: 'Carrot', seed: 8, sell: 26, days: 2, regrow: false, leaf: '#3f8f30', fruit: '#ef8a2c', iso: '#c26a1e' },
  berry: { name: 'Berry', seed: 22, sell: 15, days: 2, regrow: true, leaf: '#2f6e28', fruit: '#c2377b', iso: '#8e2158' },
  pumpkin: { name: 'Pumpkin', seed: 30, sell: 72, days: 4, regrow: false, leaf: '#2f7d32', fruit: '#e0862c', iso: '#a85c18' },
};

/** Tools the player cycles with Q / E; each acts on the tile the player stands on. */
export const TOOL_ORDER = ['hoe', 'seed', 'water', 'harvest'];
export const TOOL_NAMES = { hoe: 'Hoe', seed: 'Seed Bag', water: 'Watering Can', harvest: 'Harvest Knife' };

/** Tilled soil dries over time; watering speeds growth 2x while moist. */
export const SOIL = {
  dryPerDay: 1.0,
  wateredThreshold: 0.45,
  maxMoisture: 1.0,
  waterFill: 1.0,
};

/** Land upgrades: buy extra field rows with money earned, in this order of prices. */
export const LAND_PRICES = [60, 140, 300, 560];

/** How many rows start tilled (the rest is grass until hoed). */
export const START_TILLED_ROWS = 3;

/** Animal flock: chickens wander the yard, cows graze by the barn. */
export const ANIMALS = {
  chickens: 5,
  cows: 3,
  chickenSpeed: 22,
  cowSpeed: 9,
};

export const PALETTE = {
  backdrop: '#14202e',
  sky: '#a8d8ef',
  skyDusk: '#e8875f',
  grass: '#7cb854',
  grassDark: '#63a344',
  water: '#57a0d4',
  waterDeep: '#3a77a8',
  soilTilled: '#b08a5e',
  soilWet: '#6e4a2c',
  wood: '#a4713d',
  woodDark: '#7c5228',
  barn: '#c04a3a',
  barnRoof: '#8a3a30',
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
export const SAVE_KEY = 'harvest-valley.save.v1';
