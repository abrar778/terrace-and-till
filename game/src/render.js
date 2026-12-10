// Drawing only: the farm state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred. Everything is flat-shape canvas work in a warm
// palette: sky band, grass, grid of plots with crops that visibly differ by stage, the player
// with a hat and the held tool, HUD panels for money, day/season, seeds, harvest and tools.

import { CROPS, FIELD, FONT, GOAL_MONEY, GRID, LAND_PRICES, PALETTE, SEASON_DAYS, SEASONS, TOOL_NAMES, TOOL_ORDER } from './config.js';
import { STAGE_RIPE, STAGE_SPROUT } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HELP = 'help';

const PANEL = { width: 640, top: 120, line: 36, bottom: 70 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    const key = String(next);
    if (key !== value) {
      value = key;
      text = prefix + key;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const moneyLabel = cachedLabel('');
  const dayLabel = cachedLabel('');
  const goalLabel = cachedLabel('');
  const toolLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align = 'left') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
    context.fill();
  }

  /** Sky band that drifts toward dusk as the day clock advances (t 0..1). */
  function drawSky(state) {
    const t = state.dayClock / 45;
    const grad = context.createLinearGradient(0, 0, 0, FIELD.groundY + 40);
    grad.addColorStop(0, t < 0.75 ? PALETTE.sky : PALETTE.skyDusk);
    grad.addColorStop(1, t < 0.75 ? '#fbe3ae' : '#f4b183');
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY + 40);
    // Sun arc
    const sunX = 140 + (FIELD.width - 280) * t;
    const sunY = 90 - Math.sin(t * Math.PI) * 55;
    context.fillStyle = '#fff1c2';
    context.beginPath();
    context.arc(sunX, sunY, 26, 0, Math.PI * 2);
    context.fill();
    // Season word in the sky
    text(`${SEASONS[state.season]} — Day ${state.day}`, FIELD.width / 2, 56, 30, '#5a3d1e', 'center');
  }

  function drawFarm(state, plots, player) {
    // Grass base
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, FIELD.groundY + 40, FIELD.width, FIELD.height - FIELD.groundY - 40);
    // Mowed stripes
    context.fillStyle = PALETTE.grassDark;
    for (let y = FIELD.groundY + 40; y < FIELD.height; y += 48) {
      context.fillRect(0, y, FIELD.width, 24);
    }
    // Paths between plot rows
    context.fillStyle = '#c9b38f';
    for (let row = 1; row < GRID.rows; row += 1) {
      context.fillRect(0, GRID.originY + row * GRID.tile - 6, FIELD.width, 12);
    }

    // Plots
    for (const plot of plots) {
      const x = GRID.originX + plot.col * GRID.tile;
      const y = GRID.originY + plot.row * GRID.tile;
      const locked = plot.row >= state.rowsUnlocked;
      if (locked) {
        // Locked land: darker grass with a small fence tick.
        context.fillStyle = PALETTE.grassDark;
        context.fillRect(x + 4, y + 4, GRID.tile - 8, GRID.tile - 8);
        context.fillStyle = '#5e4526';
        context.fillRect(x + 8, y + GRID.tile / 2 - 3, GRID.tile - 16, 6);
        context.fillRect(x + GRID.tile / 2 - 3, y + 8, 6, GRID.tile - 16);
        continue;
      }
      if (!plot.tilled) {
        context.fillStyle = PALETTE.grass;
        context.fillRect(x + 4, y + 4, GRID.tile - 8, GRID.tile - 8);
        continue;
      }
      // Tilled soil: wetter soil is darker.
      const wet = plot.moisture >= 0.45;
      context.fillStyle = wet ? PALETTE.soilWet : PALETTE.soilTilled;
      context.fillRect(x + 6, y + 6, GRID.tile - 12, GRID.tile - 12);
      // Furrow lines
      context.fillStyle = wet ? '#4a301c' : '#7a5533';
      for (let fy = y + 16; fy < y + GRID.tile - 12; fy += 14) {
        context.fillRect(x + 10, fy, GRID.tile - 20, 3);
      }

      // Crop, drawn by stage: seed speck, sprout, bud, ripe fruit.
      if (plot.crop) {
        const spec = CROPS[plot.crop];
        const cx = x + GRID.tile / 2;
        const cy = y + GRID.tile / 2 + 10;
        // Stem
        context.strokeStyle = spec.leaf;
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(cx, cy);
        context.lineTo(cx, cy - 18 - plot.stage * 6);
        context.stroke();
        // Leaves
        context.fillStyle = spec.leaf;
        const leafY = cy - 10 - plot.stage * 6;
        context.beginPath();
        context.ellipse(cx - 9, leafY, 9, 5, -0.6, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.ellipse(cx + 9, leafY, 9, 5, 0.6, 0, Math.PI * 2);
        context.fill();
        if (plot.stage >= STAGE_SPROUT) {
          // Fruit dot grows with stage; ripe fruit pulses gently.
          const pulse = plot.stage === STAGE_RIPE ? 3 * Math.sin(performance.now() / 300) : 0;
          const r = 5 + plot.stage * 3 + (pulse > 0 ? pulse : 0);
          context.fillStyle = spec.fruit;
          context.beginPath();
          context.arc(cx, cy - 22 - plot.stage * 5, r, 0, Math.PI * 2);
          context.fill();
        }
        if (plot.stage === STAGE_RIPE) {
          // Ripe marker: small gold star above.
          context.fillStyle = PALETTE.coin;
          context.beginPath();
          context.arc(cx, y + 18, 6, 0, Math.PI * 2);
          context.fill();
        }
      }
    }

    // The player: a little farmer with a straw hat, drawn over their plot.
    const bob = Math.abs(Math.sin(player.bob)) * 3;
    const px = player.x;
    const py = player.y - bob;
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(px, player.y + 18, 16, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.player;
    context.fillRect(px - 12, py - 26, 24, 34);
    context.fillStyle = '#f2c99a';
    context.fillRect(px - 8, py - 36, 16, 12);
    context.fillStyle = PALETTE.playerHat;
    context.fillRect(px - 14, py - 38, 28, 6);
    context.fillRect(px - 9, py - 44, 18, 6);
  }

  function drawHud(state, tool) {
    // Top-left money panel
    roundRect(16, 16, 250, 64, 10, PALETTE.panelEdge);
    roundRect(20, 20, 242, 56, 8, PALETTE.panel);
    text('Money', 36, 34, 16, PALETTE.muted);
    text(moneyLabel(`${state.money} b`), 36, 60, 26, PALETTE.coin);
    text(goalLabel(`goal ${GOAL_MONEY}`), 240, 34, 14, PALETTE.muted, 'right');

    // Tool panel (top-right)
    roundRect(FIELD.width - 306, 16, 290, 64, 10, PALETTE.panelEdge);
    roundRect(FIELD.width - 302, 20, 282, 56, 8, PALETTE.panel);
    const toolName = toolLabel(TOOL_NAMES[TOOL_ORDER[tool]]);
    text('Tool (Q/E)', FIELD.width - 286, 34, 14, PALETTE.muted);
    text(toolName, FIELD.width - 286, 60, 24, PALETTE.accent);

    // Seed stand (left column): the four seeds with counts; the selected one highlighted.
    const standX = 16;
    let standY = 100;
    roundRect(standX, standY, 210, 24 + 34 * 4, 10, PALETTE.panelEdge);
    roundRect(standX + 4, standY + 4, 202, 16 + 34 * 4, 8, PALETTE.panel);
    text('Seeds (1-4)', standX + 16, standY + 22, 13, PALETTE.muted);
    standY += 34;
    const keys = Object.keys(CROPS);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const spec = CROPS[key];
      const selected = state.selectedSeed === key;
      if (selected) {
        roundRect(standX + 8, standY - 14, 194, 30, 6, '#4d3b28');
      }
      text(`${i + 1}`, standX + 16, standY + 4, 14, PALETTE.muted);
      context.fillStyle = spec.fruit;
      context.beginPath();
      context.arc(standX + 38, standY, 7, 0, Math.PI * 2);
      context.fill();
      text(`${spec.name}  x${state.seeds[key] || 0}`, standX + 54, standY + 5, 15, selected ? PALETTE.text : PALETTE.muted);
      standY += 34;
    }

    // Harvest basket (right column, under tool panel)
    let basketY = 100;
    roundRect(FIELD.width - 226, basketY, 210, 24 + 30 * 4, 10, PALETTE.panelEdge);
    roundRect(FIELD.width - 222, basketY + 4, 202, 16 + 30 * 4, 8, PALETTE.panel);
    text('Basket', FIELD.width - 210, basketY + 20, 13, PALETTE.muted);
    basketY += 30;
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const spec = CROPS[key];
      context.fillStyle = spec.fruit;
      context.beginPath();
      context.arc(FIELD.width - 200, basketY + 2, 6, 0, Math.PI * 2);
      context.fill();
      text(`${spec.name} x${state.harvest[key] || 0} (sell ${spec.sell})`, FIELD.width - 186, basketY + 6, 13, PALETTE.muted);
      basketY += 30;
    }

    // Land row: buy hint
    const priceIdx = state.rowsUnlocked - 2;
    if (priceIdx < LAND_PRICES.length) {
      text(`B: buy row ${state.rowsUnlocked + 1} — ${LAND_PRICES[priceIdx]} b`, FIELD.width / 2, FIELD.height - 18, 16, PALETTE.muted, 'center');
    } else {
      text('All land tended', FIELD.width / 2, FIELD.height - 18, 16, PALETTE.muted, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    roundRect(x, y, PANEL.width, height, 14, PALETTE.panelEdge);
    roundRect(x + 6, y + 6, PANEL.width - 12, height - 12, 10, PALETTE.panel);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 70, 42, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 22, PALETTE.accent, 'center');
  }

  const TITLE_LINES = [
    'A farm that plans around a calendar.',
    'Four seasons turn: crops grow fast in Summer, sleep in Winter.',
    'Hoe, plant, water, harvest — sell at once, bank the profit, buy land.',
    'WASD or arrows walk. Q/E change tool. Space acts. 1-4 pick seed.',
    '',
  ];
  const HELP_LINES = TITLE_LINES.slice(0, 4);
  const PAUSED_LINES = ['The crops will wait.'];

  function draw(state, plots, player, screen, tool, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state);
    drawFarm(state, plots, player);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = `Farm worth ${state.totalEarned} b so far.`;
      drawPanel('Terrace & Till', TITLE_LINES, 'Press Space to farm');
      return;
    }
    drawHud(state, tool);
    // Floating message, bottom-centre above the land row.
    if (state.messageTimer > 0) {
      context.textBaseline = 'alphabetic';
      text(state.message, FIELD.width / 2, FIELD.height - 48, 20, PALETTE.text, 'center');
    }
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_HELP) drawPanel('How to farm', HELP_LINES, 'Press H to return');
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
