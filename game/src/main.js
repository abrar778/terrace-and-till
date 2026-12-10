// Boot and the one loop for Terrace & Till: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints what
// is there. The game moves between four screens: title, play, paused and help.
//
// ?seed=N fixes the run's random stream. ?shot=start|farm|late (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { SAVE_KEY, STEP, TOOL_ORDER } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL } from './world.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_HELP, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), readSave());
const renderer = createRenderer(canvas);

function readSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSave() {
  try {
    const payload = world.save();
    if (payload) window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Storage can be off (private windows): the farm then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world.plots, world.player, scene.screen, 0, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let tool = 0;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and milestones.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce(`Farming. Day ${world.state.day}. ${world.state.money} b in the purse.`);
  }

  function mapHeldTool(actFlag) {
    // Space/F/click always mean "do the held tool's work on this plot".
    const held = TOOL_ORDER[tool];
    if (held === 'hoe') return ACT_HOE;
    if (held === 'seed') return ACT_PLANT;
    if (held === 'water') return ACT_WATER;
    return ACT_HARVEST;
  }

  function handleActions(actions) {
    // Tool cycling.
    if (actions.toolDelta) {
      tool = (tool + actions.toolDelta + TOOL_ORDER.length * 4) % TOOL_ORDER.length;
      announce(`Held tool: ${TOOL_ORDER[tool]}.`);
    }
    // The generic act press becomes the held tool's action.
    if (actions.acted & (1 << 3)) {  // ACT_HARVEST bit is set by input for a generic act press
      actions.acted &= ~(1 << 3);
      actions.acted |= 1 << mapHeldTool();
    }
    // Seed selection passes straight through; buy-land passes straight through.
    if (actions.acted & (1 << ACT_BUY_LAND)) {
      // keep
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const events = world.step(STEP, 0, 0, actions);
        if (events & EVENT_GOAL) announce(`Goal reached: ${world.state.money} b earned.`);
        actions.acted = 0;  // act once per frame, not once per catch-up step
        accumulator -= STEP;
      }
      // Periodic save, every ~5 s of play.
      if (Math.floor(now / 5000) !== Math.floor((now - 16) / 5000)) writeSave();
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, world.plots, world.player, screen, tool, 0);
  }

  // Leaving the tab pauses a running farm.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      writeSave();
      announce('Paused. The farm is saved.');
    }
  });

  announce('Terrace & Till. Press Space or click to farm.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
