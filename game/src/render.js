// Drawing only: the farm state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred. The farm is drawn to feel alive: a sky that swings
// through morning, noon, dusk and night with stars and fireflies, drifting clouds, swaying
// crops and trees, a farmer who walks with swinging arms and a bobbing hat, butterflies,
// birds, soil that visibly darkens when watered, ripe crops that bounce, a watering sparkle,
// harvest pop-text, falling leaves in Autumn and snow in Winter.
//
// The render takes an `fx` object (spawned by main.js from world events): floaters, sparkles,
// water splashes. Nothing here reads or writes the world.

import { CROPS, FIELD, FONT, GOAL_MONEY, GRID, LAND_PRICES, PALETTE, SEASONS, TOOL_NAMES, TOOL_ORDER } from './config.js';
import { STAGE_RIPE, STAGE_SPROUT } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HELP = 'help';

const PANEL = { width: 660, top: 130, line: 38, bottom: 74 };

/** Deterministic hash for per-plot/per-tree variation, so decorations stay put between frames. */
function hash2(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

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
  const goalLabel = cachedLabel('');
  const toolLabel = cachedLabel('');
  const clockLabel = cachedLabel('');

  // Static scenery, laid out once: trees around the field, a farmhouse, a pond, rocks,
  // a fence line along the top. Positions derive from a fixed seed so every run matches.
  const trees = [];
  for (let i = 0; i < 7; i += 1) {
    const along = 0.08 + i * 0.135 + hash2(i, 7) * 0.05;
    trees.push({ x: 40 + along * (FIELD.width - 80), y: FIELD.groundY + 58 + hash2(i, 3) * 26, size: 0.8 + hash2(i, 11) * 0.5, sway: hash2(i, 13) * 6.28 });
  }
  const clouds = [
    { x: 120, y: 52, scale: 1.0, speed: 9 },
    { x: 520, y: 34, scale: 0.7, speed: 13 },
    { x: 880, y: 66, scale: 1.2, speed: 7 },
    { x: 1150, y: 44, scale: 0.8, speed: 11 },
  ];
  const rocks = [
    { x: 92, y: 620, r: 9 },
    { x: 1188, y: 560, r: 7 },
    { x: 1104, y: 668, r: 11 },
    { x: 60, y: 480, r: 6 },
  ];
  const butterflies = [
    { x: 200, y: 420, phase: 0, amp: 40, speed: 0.5, tint: '#f6b8d0' },
    { x: 800, y: 520, phase: 2.1, amp: 55, speed: 0.42, tint: '#bcd9f7' },
    { x: 1050, y: 380, phase: 4.0, amp: 34, speed: 0.6, tint: '#f9e2a0' },
  ];
  const birds = [
    { x: 0.2, y: 40, speed: 26, flap: 0.0 },
    { x: 0.55, y: 68, speed: 21, flap: 1.3 },
  ];
  const fireflies = [];
  for (let i = 0; i < 18; i += 1) {
    fireflies.push({ x: hash2(i, 21) * FIELD.width, y: 200 + hash2(i, 23) * 480, phase: hash2(i, 27) * 6.28, drift: 10 + hash2(i, 29) * 22 });
  }
  const stars = [];
  for (let i = 0; i < 60; i += 1) {
    stars.push({ x: hash2(i, 31) * FIELD.width, y: hash2(i, 33) * (FIELD.groundY + 20), size: hash2(i, 37) * 1.6 + 0.5, tw: hash2(i, 39) * 6.28 });
  }
  // Autumn leaves and Winter snow, each a falling particle recycled at the top.
  const leaves = [];
  for (let i = 0; i < 26; i += 1) {
    leaves.push({ x: hash2(i, 41) * FIELD.width, y: hash2(i, 43) * FIELD.height, vy: 26 + hash2(i, 45) * 30, sway: hash2(i, 47) * 6.28, spin: hash2(i, 51) * 6.28, size: 5 + hash2(i, 53) * 6 });
  }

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

  /**
   * Day phase p in [0,1): 0 dawn, 0.25 noon, 0.55 dusk begins, 0.7 night, back to dawn.
   * Returns a tint record: sky top/bottom colours, sun/moon placement, darkness overlay alpha.
   */
  function dayPhase(state) {
    const p = Math.max(0.1, state.dayClock / 45); // shots at 0:00 still get bright morning light
    if (p < 0.22) {
      // dawn -> morning
      const t = p / 0.22;
      return { top: mix('#e8875f', '#8fc7e8', t), bottom: mix('#f4b183', '#cfe9f7', t), night: 1 - t, sun: false, starAlpha: 1 - t, clock: 'dawn' };
    }
    if (p < 0.5) {
      // full day
      return { top: '#8fc7e8', bottom: '#cfe9f7', night: 0, sun: true, starAlpha: 0, clock: 'day' };
    }
    if (p < 0.72) {
      // golden hour -> dusk
      const t = (p - 0.5) / 0.22;
      return { top: mix('#8fc7e8', '#43326b', t), bottom: mix('#cfe9f7', '#e8875f', t), night: t * 0.4, sun: !t || t < 0.5, starAlpha: t * 0.6, clock: 'dusk' };
    }
    // night
    const t = (p - 0.72) / 0.28;
    return { top: mix('#43326b', '#141b2e', Math.min(1, t * 1.4)), bottom: mix('#e8875f', '#1d2540', Math.min(1, t * 1.4)), night: 0.4 + t * 0.6, sun: false, starAlpha: 1, clock: 'night' };
  }

  function mix(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round((((pa >> 16) & 255) * (1 - t)) + (((pb >> 16) & 255) * t));
    const g = Math.round((((pa >> 8) & 255) * (1 - t)) + (((pb >> 8) & 255) * t));
    const bl = Math.round(((pa & 255) * (1 - t)) + ((pb & 255) * t));
    return `rgb(${r},${g},${bl})`;
  }

  /** Sky with drifting clouds, sun or moon, stars at night, season word and a clock chip. */
  function drawSky(state, now) {
    const ph = dayPhase(state);
    const grad = context.createLinearGradient(0, 0, 0, FIELD.groundY + 40);
    grad.addColorStop(0, ph.top);
    grad.addColorStop(1, ph.bottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY + 40);

    // Stars at night.
    if (ph.starAlpha > 0.02) {
      for (const s of stars) {
        const tw = 0.55 + 0.45 * Math.sin(now / 700 + s.tw);
        context.globalAlpha = ph.starAlpha * tw;
        context.fillStyle = '#fdf6d8';
        context.fillRect(s.x, s.y, s.size, s.size);
      }
      context.globalAlpha = 1;
    }

    // Sun by day, moon by night, both on an arc.
    const t = state.dayClock / 45;
    const arcX = 140 + (FIELD.width - 280) * t;
    const arcY = 96 - Math.sin(t * Math.PI) * 62;
    if (ph.sun) {
      context.fillStyle = '#fff1c2';
      context.beginPath();
      context.arc(arcX, arcY, 26, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 0.25;
      context.beginPath();
      context.arc(arcX, arcY, 38, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    } else if (ph.clock === 'night') {
      context.fillStyle = '#f4eede';
      context.beginPath();
      context.arc(arcX, Math.max(40, arcY + 40), 22, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = ph.top;
      context.beginPath();
      context.arc(arcX + 9, Math.max(40, arcY + 36), 18, 0, Math.PI * 2);
      context.fill();
    }

    // Drifting clouds (hidden deep at night).
    context.globalAlpha = Math.max(0.15, 1 - ph.night);
    for (const c of clouds) {
      const cx = ((c.x + now / 1000 * c.speed) % (FIELD.width + 220)) - 110;
      drawCloud(cx, c.y, c.scale);
    }
    context.globalAlpha = 1;

    // Season word and a time-of-day chip.
    text(`${SEASONS[state.season]} — Day ${state.day}`, FIELD.width / 2, 44, 30, '#3c2a14', 'center');
    const chip = clockLabel(`${ph.clock} · ${Math.floor(state.dayClock / 45 * 24)}:00`);
    roundRect(FIELD.width / 2 - 70, 54, 140, 26, 13, 'rgba(60,42,20,0.35)');
    text(chip, FIELD.width / 2, 72, 14, '#fff6e5', 'center');
  }

  function drawCloud(x, y, scale) {
    context.fillStyle = 'rgba(255,255,255,0.85)';
    context.beginPath();
    context.arc(x, y, 18 * scale, 0, Math.PI * 2);
    context.arc(x + 22 * scale, y - 8 * scale, 22 * scale, 0, Math.PI * 2);
    context.arc(x + 46 * scale, y, 17 * scale, 0, Math.PI * 2);
    context.arc(x + 24 * scale, y + 8 * scale, 20 * scale, 0, Math.PI * 2);
    context.fill();
  }

  /** A tree with a trunk and three canopy blobs, swaying gently in the wind. */
  function drawTree(x, y, size, swayPhase, season, now) {
    const sway = Math.sin(now / 1400 + swayPhase) * 4;
    context.fillStyle = '#6d4a2c';
    context.fillRect(x - 5 * size, y - 34 * size, 10 * size, 38 * size);
    const canopy = season === 2 ? '#d88f3c' : season === 3 ? '#b9c6cf' : season === 0 ? '#63a84e' : '#4e9440';
    const canopy2 = season === 2 ? '#c67a2e' : season === 3 ? '#a7b6c2' : season === 0 ? '#7cbf5f' : '#5ea84e';
    context.fillStyle = canopy;
    context.beginPath();
    context.arc(x + sway, y - 46 * size, 22 * size, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = canopy2;
    context.beginPath();
    context.arc(x - 14 * size + sway * 0.8, y - 36 * size, 15 * size, 0, Math.PI * 2);
    context.arc(x + 14 * size + sway * 0.8, y - 36 * size, 15 * size, 0, Math.PI * 2);
    context.fill();
    if (season === 3) {
      // snow caps
      context.fillStyle = 'rgba(255,255,255,0.75)';
      context.beginPath();
      context.arc(x + sway, y - 52 * size, 10 * size, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** The farmhouse: warm walls, roof, window glowing at night, a chimney with smoke puffs. */
  function drawHouse(season, night, now) {
    const x = 1060, y = 132;
    const w = 150, h = 84;
    // smoke puffs
    context.fillStyle = `rgba(240,240,235,${0.5 - night * 0.25})`;
    for (let i = 0; i < 3; i += 1) {
      const t = ((now / 1600 + i * 0.33) % 1);
      const px = x + 118 + t * 10;
      const py = y - 66 - t * 34;
      context.beginPath();
      context.arc(px, py, 6 + t * 8, 0, Math.PI * 2);
      context.fill();
    }
    // walls
    context.fillStyle = '#e8d3ae';
    context.fillRect(x, y, w, h);
    // roof
    context.fillStyle = '#a0522d';
    context.beginPath();
    context.moveTo(x - 12, y);
    context.lineTo(x + w / 2, y - 52);
    context.lineTo(x + w + 12, y);
    context.closePath();
    context.fill();
    // door + window (glows at night)
    context.fillStyle = '#6d4a2c';
    context.fillRect(x + 18, y + 34, 30, 50);
    context.fillStyle = night > 0.35 ? '#ffd97a' : '#9fc4e0';
    context.fillRect(x + 92, y + 22, 34, 28);
    context.strokeStyle = '#6d4a2c';
    context.lineWidth = 3;
    context.strokeRect(x + 92, y + 22, 34, 28);
    // chimney
    context.fillStyle = '#8a5a3c';
    context.fillRect(x + 108, y - 40, 20, 30);
  }

  /** The pond with animated ripples, at the field's bottom-left corner. */
  function drawPond(now, season) {
    const x = 60, y = 636, rx = 86, ry = 30;
    const frozen = season === 3;
    context.fillStyle = frozen ? '#bcd6e8' : '#5e9ec4';
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = frozen ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.45)';
    context.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const rp = ((now / 2200 + i * 0.33) % 1);
      context.globalAlpha = 1 - rp;
      context.beginPath();
      context.ellipse(x, y, rx * (0.25 + rp * 0.7), ry * (0.25 + rp * 0.7), 0, 0, Math.PI * 2);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawFarm(state, plots, player, now, fx) {
    const season = state.season;
    // Grass base with mown stripes; seasons tint it.
    const grass = season === 3 ? '#cfd8de' : season === 2 ? '#b9a04e' : PALETTE.grass;
    const grassDark = season === 3 ? '#bcc7d0' : season === 2 ? '#a68c42' : PALETTE.grassDark;
    context.fillStyle = grass;
    context.fillRect(0, FIELD.groundY + 40, FIELD.width, FIELD.height - FIELD.groundY - 40);
    context.fillStyle = grassDark;
    for (let y = FIELD.groundY + 40; y < FIELD.height; y += 48) {
      context.fillRect(0, y, FIELD.width, 24);
    }
    // Dirt paths between plot rows.
    context.fillStyle = season === 3 ? '#c2b39a' : '#c9b38f';
    for (let row = 1; row < GRID.rows; row += 1) {
      context.fillRect(0, GRID.originY + row * GRID.tile - 6, FIELD.width, 12);
    }

    // Plots.
    for (const plot of plots) {
      const x = GRID.originX + plot.col * GRID.tile;
      const y = GRID.originY + plot.row * GRID.tile;
      const locked = plot.row >= state.rowsUnlocked;
      if (locked) {
        context.fillStyle = grassDark;
        context.fillRect(x + 4, y + 4, GRID.tile - 8, GRID.tile - 8);
        // little fence
        context.strokeStyle = '#7a5c38';
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(x + 12, y + GRID.tile / 2);
        context.lineTo(x + GRID.tile - 12, y + GRID.tile / 2);
        context.stroke();
        for (let px = x + 16; px < x + GRID.tile - 8; px += 22) {
          context.beginPath();
          context.moveTo(px, y + GRID.tile / 2 - 10);
          context.lineTo(px, y + GRID.tile / 2 + 10);
          context.stroke();
        }
        continue;
      }
      if (!plot.tilled) {
        // grass tuft variation, deterministic per plot
        context.fillStyle = grass;
        context.fillRect(x + 4, y + 4, GRID.tile - 8, GRID.tile - 8);
        context.fillStyle = grassDark;
        for (let i = 0; i < 4; i += 1) {
          const gx = x + 14 + hash2(plot.row * 12 + plot.col, i) * (GRID.tile - 28);
          const gy = y + 14 + hash2(plot.col * 12 + plot.row, i + 9) * (GRID.tile - 28);
          context.fillRect(gx, gy, 3, 8);
        }
        continue;
      }
      // Tilled soil: moisture visibly darkens it, and dries toward the pale colour.
      const m = Math.max(0, Math.min(1, plot.moisture));
      context.fillStyle = mix('#a9825c', PALETTE.soilWet, m);
      context.fillRect(x + 6, y + 6, GRID.tile - 12, GRID.tile - 12);
      context.fillStyle = mix('#8a6239', '#4a301c', m);
      for (let fy = y + 16; fy < y + GRID.tile - 12; fy += 14) {
        context.fillRect(x + 10, fy, GRID.tile - 20, 3);
      }

      // Crop: stem sways with wind; stages differ in shape, not just size.
      if (plot.crop) {
        const spec = CROPS[plot.crop];
        const cx = x + GRID.tile / 2;
        const cy = y + GRID.tile / 2 + 12;
        const sway = Math.sin(now / 900 + hash2(plot.row, plot.col) * 6.28) * (2 + plot.stage);
        const ripe = plot.stage === STAGE_RIPE;
        // bounce for ripe crops
        const bounce = ripe ? Math.abs(Math.sin(now / 280 + hash2(plot.col, 5))) * 4 : 0;
        // stem
        context.strokeStyle = spec.leaf;
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(cx, cy);
        context.quadraticCurveTo(cx + sway * 0.5, cy - 12 - plot.stage * 5, cx + sway, cy - 20 - plot.stage * 7 + bounce);
        context.stroke();
        // leaves
        context.fillStyle = spec.leaf;
        const leafY = cy - 10 - plot.stage * 6;
        context.beginPath();
        context.ellipse(cx - 9 + sway * 0.7, leafY, 9, 5, -0.6, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.ellipse(cx + 9 + sway * 0.7, leafY, 9, 5, 0.6, 0, Math.PI * 2);
        context.fill();
        if (plot.stage >= STAGE_SPROUT) {
          const r = 5 + plot.stage * 3;
          context.fillStyle = spec.fruit;
          context.beginPath();
          context.arc(cx + sway, cy - 24 - plot.stage * 5 + bounce, r, 0, Math.PI * 2);
          context.fill();
          // highlight
          context.fillStyle = 'rgba(255,255,255,0.35)';
          context.beginPath();
          context.arc(cx + sway - r * 0.3, cy - 26 - plot.stage * 5 + bounce - r * 0.3, r * 0.32, 0, Math.PI * 2);
          context.fill();
        }
        if (ripe) {
          // gold star marker, gently pulsing
          const rr = 6 + Math.sin(now / 300 + plot.col) * 1.5;
          context.fillStyle = PALETTE.coin;
          star(cx, y + 16, rr, rr * 0.45, 5);
        }
      }
    }

    // Watering sparkles and harvest floaters live above the plots.
    if (fx) drawFx(fx, now);

    // Scenery behind the player: trees, house, pond, rocks, fence top.
    context.strokeStyle = '#8a5a3c';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(0, GRID.originY - 14);
    context.lineTo(FIELD.width, GRID.originY - 14);
    context.stroke();
    for (let px = 10; px < FIELD.width; px += 40) {
      context.beginPath();
      context.moveTo(px, GRID.originY - 24);
      context.lineTo(px, GRID.originY - 4);
      context.stroke();
    }
    drawHouse(state.season, dayPhase(state).night, now);
    for (const t of trees) drawTree(t.x, t.y, t.size, t.sway, season, now);
    drawPond(now, season);
    context.fillStyle = '#8f9aa5';
    for (const r of rocks) {
      context.beginPath();
      context.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#a8b3bd';
      context.beginPath();
      context.arc(r.x - r.r * 0.25, r.y - r.r * 0.25, r.r * 0.6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#8f9aa5';
    }

    // The farmer: shadow, body with a swing, head, straw hat, held tool that follows the swing.
    const walking = player.bob > 0.05;
    const bob = walking ? Math.abs(Math.sin(player.bob)) * 3 : 0;
    const swing = walking ? Math.sin(player.bob) * 5 : 0;
    const px = player.x;
    const py = player.y - bob;
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(px, player.y + 18, 16, 6, 0, 0, Math.PI * 2);
    context.fill();
    // legs alternate while walking
    context.fillStyle = '#33415c';
    context.fillRect(px - 9, py - 4, 7, 16 + (walking ? swing * 0.5 : 0));
    context.fillRect(px + 2, py - 4, 7, 16 - (walking ? swing * 0.5 : 0));
    // body
    context.fillStyle = PALETTE.player;
    context.fillRect(px - 12, py - 28, 24, 26);
    // arms
    context.fillStyle = '#f2c99a';
    context.fillRect(px - 17, py - 24 + swing, 5, 14);
    context.fillRect(px + 12, py - 24 - swing, 5, 14);
    // head
    context.fillRect(px - 8, py - 38, 16, 12);
    // straw hat
    context.fillStyle = PALETTE.playerHat;
    context.fillRect(px - 14, py - 40, 28, 6);
    context.fillRect(px - 9, py - 46, 18, 6);
    // held tool beside the arm
    drawHeldTool(px + 17, py - 14 - swing, TOOL_ORDER[toolOf(fx)], now);
  }

  function star(cx, cy, rOut, rIn, points) {
    context.beginPath();
    for (let i = 0; i < points * 2; i += 1) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
  }

  /** The current tool index rides on the fx object so the render can draw the held tool. */
  function toolOf(fx) {
    return fx && typeof fx.tool === 'number' ? fx.tool : 0;
  }

  function drawHeldTool(x, y, toolName, now) {
    context.save();
    context.translate(x, y);
    if (toolName === 'hoe') {
      context.strokeStyle = '#8a5a3c';
      context.lineWidth = 4;
      context.beginPath(); context.moveTo(0, 0); context.lineTo(4, -26); context.stroke();
      context.fillStyle = '#9aa5b1';
      context.fillRect(0, -30, 12, 5);
    } else if (toolName === 'seed') {
      context.fillStyle = '#c98a4b';
      context.beginPath(); context.arc(0, -8, 8, 0, Math.PI * 2); context.fill();
      context.fillStyle = '#6d4a2c';
      context.fillRect(-3, -20, 6, 8);
    } else if (toolName === 'water') {
      context.fillStyle = '#7fa6c9';
      context.beginPath(); context.arc(0, -8, 8, 0, Math.PI * 2); context.fill();
      context.strokeStyle = '#7fa6c9'; context.lineWidth = 3;
      context.beginPath(); context.moveTo(7, -12); context.lineTo(14, -18); context.stroke();
    } else {
      context.strokeStyle = '#b0b8c1';
      context.lineWidth = 3;
      context.beginPath(); context.moveTo(0, 0); context.lineTo(6, -22); context.stroke();
      context.strokeStyle = '#6d4a2c';
      context.beginPath(); context.moveTo(0, 0); context.lineTo(-2, 8); context.stroke();
    }
    context.restore();
  }

  /** Effects: floaters (+12 b pop-text), water sparkles. Each fx item carries its own age. */
  function drawFx(fx, now) {
    for (const f of fx.floaters) {
      const age = (now - f.t0) / 1100;
      if (age >= 1) continue;
      context.globalAlpha = 1 - age;
      text(f.text, f.x, f.y - age * 44, 22, f.color, 'center');
      context.globalAlpha = 1;
    }
    for (const s of fx.sparkles) {
      const age = (now - s.t0) / 700;
      if (age >= 1) continue;
      context.globalAlpha = 1 - age;
      context.fillStyle = '#bfe6ff';
      const r = 2 + age * 6;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + s.seed;
        context.beginPath();
        context.arc(s.x + Math.cos(a) * r * 2.2, s.y + Math.sin(a) * r * 1.6, 2.2, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }
    // prune finished effects so the arrays stay small
    if (fx.floaters.length > 12) fx.floaters = fx.floaters.filter((f) => now - f.t0 < 1100);
    if (fx.sparkles.length > 16) fx.sparkles = fx.sparkles.filter((s) => now - s.t0 < 700);
  }

  /** Ambient life: butterflies by day, fireflies at night, birds always, leaves/snow by season. */
  function drawAmbient(state, now) {
    const ph = dayPhase(state);
    const season = state.season;

    // Falling leaves in Autumn, snow in Winter.
    if (season === 2 || season === 3) {
      for (const l of leaves) {
        l.y += l.vy / 60;
        l.x += Math.sin(now / 800 + l.sway) * 0.6;
        if (l.y > FIELD.height + 10) { l.y = -10; l.x = hash2(l.x | 0, now | 0) * FIELD.width; }
        if (season === 2) {
          context.fillStyle = '#c67a2e';
          context.save();
          context.translate(l.x, l.y);
          context.rotate(now / 600 + l.spin);
          context.beginPath();
          context.ellipse(0, 0, l.size, l.size * 0.5, 0, 0, Math.PI * 2);
          context.fill();
          context.restore();
        } else {
          context.fillStyle = 'rgba(255,255,255,0.9)';
          context.beginPath();
          context.arc(l.x, l.y, l.size * 0.5, 0, Math.PI * 2);
          context.fill();
        }
      }
    }

    // Butterflies by day, in Spring/Summer.
    if (ph.night < 0.4 && season < 2) {
      for (const b of butterflies) {
        const bx = b.x + Math.sin(now / 1000 * b.speed + b.phase) * b.amp;
        const by = b.y + Math.cos(now / 1300 * b.speed + b.phase) * 24;
        const flap = Math.sin(now / 90 + b.phase) * 0.6;
        context.fillStyle = b.tint;
        context.beginPath();
        context.ellipse(bx - 4, by, 5, 3 + flap * 3, -0.6, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.ellipse(bx + 4, by, 5, 3 - flap * 3, 0.6, 0, Math.PI * 2);
        context.fill();
      }
    }

    // Fireflies at night: drifting glowing dots.
    if (ph.night > 0.5) {
      for (const f of fireflies) {
        const fxp = f.x + Math.sin(now / 1700 + f.phase) * f.drift;
        const fyp = f.y + Math.cos(now / 2100 + f.phase * 2) * 14;
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(now / 500 + f.phase * 3));
        context.globalAlpha = glow * ph.night;
        context.fillStyle = '#f7e26b';
        context.beginPath();
        context.arc(fxp, fyp, 2.4, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = glow * ph.night * 0.25;
        context.beginPath();
        context.arc(fxp, fyp, 6, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = 1;
      }
    }

    // Birds crossing the sky.
    for (const b of birds) {
      const bx = ((now / 1000 * b.speed + b.x * FIELD.width) % (FIELD.width + 80)) - 40;
      const by = b.y + Math.sin(now / 900 + b.flap) * 6;
      const wing = Math.sin(now / 130 + b.flap) * 5;
      context.strokeStyle = 'rgba(40,36,30,0.7)';
      context.lineWidth = 2.4;
      context.beginPath();
      context.moveTo(bx - 8, by - wing);
      context.quadraticCurveTo(bx, by + 3, bx + 8, by - wing);
      context.stroke();
    }
  }

  function drawHud(state, tool, now, fx) {
    // Top-left money panel with a coin icon.
    roundRect(16, 16, 250, 64, 10, PALETTE.panelEdge);
    roundRect(20, 20, 242, 56, 8, PALETTE.panel);
    context.fillStyle = PALETTE.coin;
    context.beginPath();
    context.arc(40, 52, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#a8842c';
    text('b', 40, 58, 14, '#a8842c', 'center');
    text(moneyLabel(`${state.money}`), 62, 60, 26, PALETTE.coin);
    text(goalLabel(`goal ${GOAL_MONEY} b`), 246, 34, 14, PALETTE.muted, 'right');

    // Tool belt (top-centre-right): four slots, the held one raised and lit.
    const slotW = 62;
    const beltX = FIELD.width - TOOL_ORDER.length * slotW - 40;
    for (let i = 0; i < TOOL_ORDER.length; i += 1) {
      const sx = beltX + i * slotW;
      const held = i === tool;
      roundRect(sx, held ? 14 : 22, slotW - 8, 52, 9, held ? '#5d4526' : PALETTE.panelEdge);
      roundRect(sx + 3, held ? 17 : 25, slotW - 14, 46, 7, held ? PALETTE.panel : '#2c211a');
      context.globalAlpha = held ? 1 : 0.55;
      drawHeldTool(sx + slotW / 2 - 8, 58, TOOL_ORDER[i], now);
      context.globalAlpha = 1;
      text(`${i + 1}`, sx + 6, held ? 30 : 38, 12, held ? PALETTE.accent : PALETTE.muted);
    }

    // Seed stand (left column).
    const standX = 16;
    let standY = 100;
    roundRect(standX, standY, 216, 26 + 34 * 4, 10, PALETTE.panelEdge);
    roundRect(standX + 4, standY + 4, 208, 18 + 34 * 4, 8, PALETTE.panel);
    text('Seeds (1-4)', standX + 16, standY + 22, 13, PALETTE.muted);
    standY += 34;
    const keys = Object.keys(CROPS);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const spec = CROPS[key];
      const selected = state.selectedSeed === key;
      if (selected) roundRect(standX + 8, standY - 14, 200, 30, 6, '#4d3b28');
      text(`${i + 1}`, standX + 16, standY + 4, 14, PALETTE.muted);
      context.fillStyle = spec.fruit;
      context.beginPath();
      context.arc(standX + 40, standY, 8, 0, Math.PI * 2);
      context.fill();
      text(`${spec.name}  x${state.seeds[key] || 0}`, standX + 56, standY + 5, 15, selected ? PALETTE.text : PALETTE.muted);
      standY += 34;
    }

    // Harvest basket (right column).
    let basketY = 100;
    roundRect(FIELD.width - 232, basketY, 216, 26 + 30 * 4, 10, PALETTE.panelEdge);
    roundRect(FIELD.width - 228, basketY + 4, 208, 18 + 30 * 4, 8, PALETTE.panel);
    text('Basket (auto-sell)', FIELD.width - 216, basketY + 20, 13, PALETTE.muted);
    basketY += 30;
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const spec = CROPS[key];
      context.fillStyle = spec.fruit;
      context.beginPath();
      context.arc(FIELD.width - 206, basketY + 2, 7, 0, Math.PI * 2);
      context.fill();
      text(`${spec.name} x${state.harvest[key] || 0} · ${spec.sell}b`, FIELD.width - 192, basketY + 6, 13, PALETTE.muted);
      basketY += 30;
    }

    // Land row hint.
    const priceIdx = state.rowsUnlocked - 2;
    if (priceIdx < LAND_PRICES.length) {
      roundRect(FIELD.width / 2 - 150, FIELD.height - 30, 300, 24, 12, 'rgba(58,44,32,0.85)');
      text(`B: buy row ${state.rowsUnlocked + 1} — ${LAND_PRICES[priceIdx]} b`, FIELD.width / 2, FIELD.height - 13, 15, PALETTE.muted, 'center');
    } else {
      text('All land tended', FIELD.width / 2, FIELD.height - 13, 15, PALETTE.muted, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    roundRect(x, y, PANEL.width, height, 14, PALETTE.panelEdge);
    roundRect(x + 6, y + 6, PANEL.width - 12, height - 12, 10, PALETTE.panel);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 44, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.accent, 'center');
  }

  const TITLE_LINES = [
    'A farm that lives around a calendar.',
    'Dawn to dusk: sun and moon cross the sky, fireflies come out at night.',
    'Four seasons: crops race in Summer, rest in Winter. Plan the calendar.',
    'Hoe, plant, water, harvest — sell, bank the profit, buy new land.',
    'WASD walk · Q/E tools · Space acts · 1-4 seeds · B buys land',
    '',
  ];
  const HELP_LINES = TITLE_LINES.slice(1, 5);
  const PAUSED_LINES = ['The crops will wait for you.'];

  function draw(state, plots, player, screen, tool, best, fx) {
    const now = performance.now();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state, now);
    drawFarm(state, plots, player, now, fx);
    drawAmbient(state, now);
    // Night tint over everything below the HUD.
    const night = dayPhase(state).night;
    if (night > 0.02) {
      context.fillStyle = `rgba(18,22,44,${night * 0.45})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = state.totalEarned > 0 ? `Farm worth ${state.totalEarned} b so far.` : 'A fresh plot and a full purse. Make it grow.';
      drawPanel('Terrace & Till', TITLE_LINES, 'Press Space to farm');
      return;
    }
    drawHud(state, tool, now, fx);
    if (state.messageTimer > 0) {
      context.textBaseline = 'alphabetic';
      text(state.message, FIELD.width / 2, FIELD.height - 46, 20, PALETTE.text, 'center');
    }
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_HELP) drawPanel('How to farm', HELP_LINES, 'Press H to return');
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
