// Drawing only: the farm state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit and centred. Harvest Valley is drawn isometrically: a 12x9
// grid of diamond tiles painted back-to-front, a river running through column 5 with
// animated ripples and a wooden bridge at row 4, a red barn with a hayloft west of the
// east field, trees with swaying canopies, paddies that hold crops drawn as little 3D
// sprites (stem, leaves, fruit with a shaded iso side), the farmer with a swinging tool,
// pecking chickens and ambling cows, butterflies, birds, fireflies at night, autumn
// leaves and winter snow, and a day/night sky that swings dawn→noon→dusk→night.

import { CROPS, FIELD, FONT, GOAL_MONEY, GRID, LAND_PRICES, PALETTE, SEASONS, TOOL_ORDER } from './config.js';
import { STAGE_RIPE, STAGE_SPROUT, tileCenter } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HELP = 'help';

const PANEL = { width: 680, top: 150, line: 40, bottom: 80 };

/** Deterministic hash for per-tile variation. */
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

  // Static scenery placement (screen-space, chosen to sit right in the iso world).
  const trees = [
    { x: 60, y: 380, size: 1.0, sway: 1.1 },
    { x: 330, y: 190, size: 0.85, sway: 2.3 },
    { x: 250, y: 480, size: 1.15, sway: 0.4 },
    { x: 380, y: 600, size: 0.9, sway: 3.6 },
    { x: 880, y: 300, size: 1.0, sway: 1.9 },
    { x: 920, y: 420, size: 0.8, sway: 4.4 },
    { x: 700, y: 610, size: 1.1, sway: 5.2 },
    { x: 560, y: 640, size: 1.0, sway: 2.8 },
    { x: 980, y: 560, size: 0.95, sway: 0.9 },
  ];
  const clouds = [
    { x: 120, y: 40, scale: 1.0, speed: 9 },
    { x: 520, y: 26, scale: 0.7, speed: 13 },
    { x: 900, y: 48, scale: 1.2, speed: 7 },
  ];
  const butterflies = [
    { x: 300, y: 300, phase: 0, amp: 44, speed: 0.5, tint: '#f6b8d0' },
    { x: 800, y: 420, phase: 2.1, amp: 52, speed: 0.42, tint: '#bcd9f7' },
    { x: 1050, y: 300, phase: 4.0, amp: 36, speed: 0.6, tint: '#f9e2a0' },
  ];
  const birds = [
    { x: 0.2, y: 46, speed: 26, flap: 0.0 },
    { x: 0.6, y: 74, speed: 21, flap: 1.3 },
  ];
  const fireflies = [];
  for (let i = 0; i < 16; i += 1) {
    fireflies.push({ x: hash2(i, 21) * FIELD.width, y: 180 + hash2(i, 23) * 460, phase: hash2(i, 27) * 6.28, drift: 10 + hash2(i, 29) * 22 });
  }
  const stars = [];
  for (let i = 0; i < 55; i += 1) {
    stars.push({ x: hash2(i, 31) * FIELD.width, y: hash2(i, 33) * 150, size: hash2(i, 37) * 1.6 + 0.5, tw: hash2(i, 39) * 6.28 });
  }
  const leaves = [];
  for (let i = 0; i < 24; i += 1) {
    leaves.push({ x: hash2(i, 41) * FIELD.width, y: hash2(i, 43) * FIELD.height, vy: 26 + hash2(i, 45) * 30, sway: hash2(i, 47) * 6.28, spin: hash2(i, 51) * 6.28, size: 5 + hash2(i, 53) * 6 });
  }
  const flowers = [];
  for (let i = 0; i < 26; i += 1) {
    flowers.push({ x: 300 + hash2(i, 61) * 500, y: 560 + hash2(i, 63) * 100, tint: ['#f6b8d0', '#f9e2a0', '#e8e8ff'][i % 3], s: 2 + hash2(i, 65) * 2 });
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

  function dayPhase(state) {
    const p = Math.max(0.1, state.dayClock / 45);
    if (p < 0.22) {
      const t = p / 0.22;
      return { top: mix('#e8875f', '#8fc7e8', t), bottom: mix('#f4b183', '#cfe9f7', t), night: 1 - t, sun: false, starAlpha: 1 - t, clock: 'dawn' };
    }
    if (p < 0.5) return { top: '#8fc7e8', bottom: '#cfe9f7', night: 0, sun: true, starAlpha: 0, clock: 'day' };
    if (p < 0.72) {
      const t = (p - 0.5) / 0.22;
      return { top: mix('#8fc7e8', '#43326b', t), bottom: mix('#cfe9f7', '#e8875f', t), night: t * 0.4, sun: t < 0.5, starAlpha: t * 0.6, clock: 'dusk' };
    }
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

  function drawSky(state, now) {
    const ph = dayPhase(state);
    const grad = context.createLinearGradient(0, 0, 0, 190);
    grad.addColorStop(0, ph.top);
    grad.addColorStop(1, ph.bottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, 190);
    // distant mountain range: two layers, tall peaks, above the HUD band
    context.fillStyle = mix('#7fa8b8', '#1c2842', ph.night);
    context.beginPath();
    context.moveTo(0, 190);
    const peaks = [
      [80, 96], [180, 128], [300, 58], [420, 118], [560, 78], [700, 132],
      [840, 66], [980, 120], [1120, 84], [1240, 130],
    ];
    for (const [px, py] of peaks) context.lineTo(px, py);
    for (const [px, py] of peaks.slice().reverse()) context.lineTo(px + 30, py);
    context.lineTo(FIELD.width, 190);
    context.closePath();
    context.fill();
    // snow caps
    context.fillStyle = 'rgba(240,246,255,0.9)';
    for (const [px, py] of peaks) {
      if (py < 110) {
        context.beginPath();
        context.moveTo(px - 14, py + 22);
        context.lineTo(px, py);
        context.lineTo(px + 14, py + 22);
        context.lineTo(px + 7, py + 15);
        context.lineTo(px - 6, py + 24);
        context.closePath();
        context.fill();
      }
    }
    // near hills (green, lower)
    context.fillStyle = mix('#5e8a5e', '#20304a', ph.night);
    context.beginPath();
    context.moveTo(0, 190);
    for (let x = 0; x <= FIELD.width; x += 60) {
      context.lineTo(x, 158 + Math.sin(x / 170 + 2) * 18 + Math.sin(x / 61) * 6);
    }
    context.lineTo(FIELD.width, 190);
    context.closePath();
    context.fill();
    if (ph.starAlpha > 0.02) {
      for (const s of stars) {
        const tw = 0.55 + 0.45 * Math.sin(now / 700 + s.tw);
        context.globalAlpha = ph.starAlpha * tw;
        context.fillStyle = '#fdf6d8';
        context.fillRect(s.x, s.y, s.size, s.size);
      }
      context.globalAlpha = 1;
    }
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
    context.globalAlpha = Math.max(0.15, 1 - ph.night);
    for (const c of clouds) {
      const cx = ((c.x + now / 1000 * c.speed) % (FIELD.width + 220)) - 110;
      drawCloud(cx, c.y, c.scale);
    }
    context.globalAlpha = 1;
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

  /** A diamond tile (isometric). */
  function diamond(cx, cy, w, h) {
    context.beginPath();
    context.moveTo(cx, cy - h / 2);
    context.lineTo(cx + w / 2, cy);
    context.lineTo(cx, cy + h / 2);
    context.lineTo(cx - w / 2, cy);
    context.closePath();
  }

  /** The whole iso world: tiles back-to-front, then the things that stand on them. */
  function drawWorld(state, tiles, player, animals, now, fx) {
    const season = state.season;
    const grassBase = season === 3 ? '#cfd8de' : season === 2 ? '#b9a04e' : PALETTE.grass;
    const grassSide = season === 3 ? '#aeb9c2' : season === 2 ? '#97823e' : PALETTE.grassDark;

    // The meadow: a big iso rhombus around the island so the surroundings are land,
    // not void — trees, flowers and the well stand on grass.
    const cxM = (tileCenter(0, 0).x + tileCenter(GRID.rows - 1, GRID.cols - 1).x) / 2;
    const cyM = (tileCenter(0, 0).y + tileCenter(GRID.rows - 1, GRID.cols - 1).y) / 2 + 40;
    const rxM = GRID.tileW * (GRID.cols + GRID.rows) / 2 * 0.62;
    const ryM = GRID.tileH * (GRID.cols + GRID.rows) / 2 * 0.62;
    const meadow = season === 3 ? '#9fb2bd' : season === 2 ? '#8f7c3e' : '#4f7a3a';
    context.fillStyle = meadow;
    // Iso diamond (same rhombus shape as the island, scaled ~1.8x) so the meadow
    // shares the world's perspective instead of looking like a floating oval.
    context.beginPath();
    context.moveTo(cxM, cyM - ryM);
    context.lineTo(cxM + rxM * 2, cyM);
    context.lineTo(cxM, cyM + ryM);
    context.lineTo(cxM - rxM * 2, cyM);
    context.closePath();
    context.fill();
    // Meadow thickness (matches the island's slab depth).
    context.fillStyle = mix('#3c5c2a', '#152012', 0.35);
    context.beginPath();
    context.moveTo(cxM - rxM * 2, cyM);
    context.lineTo(cxM, cyM + ryM);
    context.lineTo(cxM, cyM + ryM + 26);
    context.lineTo(cxM - rxM * 2, cyM + 26);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(cxM + rxM * 2, cyM);
    context.lineTo(cxM, cyM + ryM);
    context.lineTo(cxM, cyM + ryM + 26);
    context.lineTo(cxM + rxM * 2, cyM + 26);
    context.closePath();
    context.fill();
    // Texture: darker iso-diamond patches aligned to the grid direction.
    context.fillStyle = 'rgba(0,0,0,0.07)';
    for (let i = 0; i < 7; i += 1) {
      const px = cxM + (hash2(i, 11) - 0.5) * rxM * 3;
      const py = cyM + (hash2(i, 17) - 0.5) * ryM * 1.6;
      context.beginPath();
      context.moveTo(px, py - 10);
      context.lineTo(px + 20, py);
      context.lineTo(px, py + 10);
      context.lineTo(px - 20, py);
      context.closePath();
      context.fill();
    }

    // The ground slab edges (the "3D" thickness of the valley floor).
    const left = tileCenter(GRID.rows - 1, 0);
    const bottom = tileCenter(GRID.rows - 1, GRID.cols - 1);
    const right = tileCenter(GRID.rows - 1, GRID.cols - 1);
    const rightEdge = tileCenter(0, GRID.cols - 1);
    const depth = 26;
        context.fillStyle = mix('#7a5a34', '#4a3420', 0.2);
    context.beginPath();
    context.moveTo(left.x - GRID.tileW / 2, left.y);
    context.lineTo(bottom.x - GRID.tileW / 2, bottom.y);
    context.lineTo(bottom.x - GRID.tileW / 2, bottom.y + depth);
    context.lineTo(left.x - GRID.tileW / 2, left.y + depth);
    context.closePath();
    context.fill();
    context.fillStyle = mix('#6a4c2c', '#3d2a18', 0.2);
    context.beginPath();
    context.moveTo(bottom.x + GRID.tileW / 2, bottom.y);
    context.lineTo(rightEdge.x + GRID.tileW / 2, rightEdge.y);
    context.lineTo(rightEdge.x + GRID.tileW / 2, rightEdge.y + depth);
    context.lineTo(bottom.x + GRID.tileW / 2, bottom.y + depth);
    context.closePath();
    context.fill();

    // Tiles in painter order.
    const ordered = tiles.slice().sort((a, b) => (a.row + a.col) - (b.row + b.col));
    for (const tile of ordered) {
      const { x: cx, y: cy } = tileCenter(tile.row, tile.col);
      const w = GRID.tileW, h = GRID.tileH;
      if (tile.kind === 'river') {
        const ripple = Math.sin(now / 500 + (tile.row + tile.col) * 1.3) * 3;
        context.fillStyle = PALETTE.waterDeep;
        diamond(cx, cy + 4, w, h);
        context.fill();
        context.fillStyle = PALETTE.water;
        diamond(cx, cy + ripple * 0.4, w - 8, h - 6);
        context.fill();
        context.strokeStyle = 'rgba(255,255,255,0.35)';
        context.lineWidth = 2;
        const streak = ((now / 300 + tile.row * 97) % 60) - 30;
        context.beginPath();
        context.moveTo(cx + streak - 12, cy + 2);
        context.lineTo(cx + streak + 8, cy + 2);
        context.stroke();
        // Grassy banks: soft green wedges on both river edges.
        context.fillStyle = grassBase;
        context.beginPath();
        context.moveTo(cx - w / 2, cy);
        context.lineTo(cx - w / 2 + 10, cy - h / 2 + 5);
        context.lineTo(cx - w / 2 + 10, cy + h / 2 - 5);
        context.closePath();
        context.fill();
        context.beginPath();
        context.moveTo(cx + w / 2, cy);
        context.lineTo(cx + w / 2 - 10, cy - h / 2 + 5);
        context.lineTo(cx + w / 2 - 10, cy + h / 2 - 5);
        context.closePath();
        context.fill();
        continue;
      }
      let topColor = grassBase;
      if (tile.kind === 'bridge') topColor = PALETTE.wood;
      else if (tile.tilled) {
        const m = Math.max(0, Math.min(1, tile.moisture));
        topColor = mix('#b08a5e', '#6e4a2c', m);
      }
      context.fillStyle = topColor;
      diamond(cx, cy, w, h);
      context.fill();
      // Extruded 3D sides only on untiled ground (tilled soil lies flat).
      const td = tile.tilled ? 0 : 8;
      context.fillStyle = 'rgba(0,0,0,0.22)';
      context.beginPath();
      context.moveTo(cx - w / 2, cy);
      context.lineTo(cx, cy + h / 2);
      context.lineTo(cx, cy + h / 2 + td);
      context.lineTo(cx - w / 2, cy + td);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(0,0,0,0.34)';
      context.beginPath();
      context.moveTo(cx + w / 2, cy);
      context.lineTo(cx, cy + h / 2);
      context.lineTo(cx, cy + h / 2 + td);
      context.lineTo(cx + w / 2, cy + td);
      context.closePath();
      context.fill();
      if ((tile.row + tile.col) % 2 === 0 && tile.kind !== 'bridge') {
        context.fillStyle = 'rgba(0,0,0,0.05)';
        diamond(cx, cy, w, h);
        context.fill();
      }
      if (tile.tilled && tile.kind !== 'bridge') {
        // Furrows run along the tile's row direction (diagonal on screen).
        context.strokeStyle = 'rgba(0,0,0,0.16)';
        context.lineWidth = 1.5;
        for (let k = -1; k <= 1; k += 1) {
          context.beginPath();
          context.moveTo(cx - w / 2 + 8, cy + k * 8);
          context.lineTo(cx, cy + h / 2 - 5 + k * 8);
          context.lineTo(cx + w / 2 - 8, cy + k * 8);
          context.stroke();
        }
      }
      if (tile.kind === 'bridge') {
        context.strokeStyle = PALETTE.woodDark;
        context.lineWidth = 2;
        for (let k = -3; k <= 3; k += 1) {
          context.beginPath();
          context.moveTo(cx + k * 9 - 3, cy - h / 2 + 4);
          context.lineTo(cx + k * 9 + 3, cy + h / 2 - 4);
          context.stroke();
        }
        context.fillStyle = PALETTE.woodDark;
        context.fillRect(cx - w / 2 + 2, cy - 16, 4, 16);
        context.fillRect(cx + w / 2 - 6, cy - 16, 4, 16);
        context.fillRect(cx - w / 2 + 2, cy - 17, w - 4, 3);
      }
    }

    // Second pass: things that stand on tiles.
    for (const tile of ordered) {
      const { x: cx, y: cy } = tileCenter(tile.row, tile.col);
      if (tile.crop && tile.tilled) drawCrop(tile, cx, cy, now, season);
      if ((tile.kind === 'grass' || tile.kind === 'yard') && !tile.tilled) {
        const r1 = hash2(tile.row, tile.col);
        if (r1 < 0.4) {
          context.strokeStyle = grassSide;
          context.lineWidth = 2;
          for (let k = 0; k < 3; k += 1) {
            const gx = cx + (r1 * 40 - 20) + k * 4;
            context.beginPath();
            context.moveTo(gx, cy + 2);
            context.quadraticCurveTo(gx + Math.sin(now / 800 + k) * 2, cy - 5, gx + Math.sin(now / 800 + k) * 3, cy - 10);
            context.stroke();
          }
        }
      }
      if (tile.row >= state.rowsUnlocked && tile.kind === 'grass') {
        context.fillStyle = '#8a5a3c';
        context.fillRect(cx - 26, cy - 14, 3, 14);
        context.fillRect(cx - 18, cy - 10, 3, 10);
        context.fillRect(cx - 27, cy - 13, 11, 2);
      }
    }

    drawBarn(now, season, dayPhase(state).night);
    drawWell(now);
    for (const t of trees) drawTree(t.x, t.y, t.size, t.sway, season, now);
    drawPond(now, season);
    const critters = [
      ...animals.chickens.map((c) => ({ y: c.y, draw: () => drawChicken(c, now) })),
      ...animals.cows.map((c) => ({ y: c.y, draw: () => drawCow(c, now) })),
    ].sort((a, b) => a.y - b.y);
    for (const cr of critters) cr.draw();
    drawFarmer(player, now, fx);
  }

  /** A crop sprite standing on tile centre. */
  function drawCrop(tile, cx, cy, now, season) {
    const spec = CROPS[tile.crop];
    const ripe = tile.stage === STAGE_RIPE;
    const sway = Math.sin(now / 900 + hash2(tile.row, tile.col) * 6.28) * (2 + tile.stage);
    const bounce = ripe ? Math.abs(Math.sin(now / 280 + hash2(tile.col, 5))) * 3 : 0;
    const baseY = cy + 4;
    context.fillStyle = 'rgba(0,0,0,0.18)';
    context.beginPath();
    context.ellipse(cx, baseY, 12, 4, 0, 0, Math.PI * 2);
    context.fill();
    if (tile.stage === STAGE_SPROUT) {
      context.fillStyle = spec.leaf;
      context.beginPath();
      context.ellipse(cx - 4, baseY - 6, 5, 2.5, -0.5, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(cx + 4, baseY - 6, 5, 2.5, 0.5, 0, Math.PI * 2);
      context.fill();
      return;
    }
    const stemH = 10 + tile.stage * 9;
    context.strokeStyle = spec.leaf;
    context.lineWidth = 3.5;
    context.beginPath();
    context.moveTo(cx, baseY);
    context.quadraticCurveTo(cx + sway * 0.5, baseY - stemH * 0.6, cx + sway, baseY - stemH + bounce);
    context.stroke();
    context.fillStyle = spec.leaf;
    context.beginPath();
    context.ellipse(cx - 7 + sway * 0.6, baseY - stemH * 0.55, 7, 3.5, -0.6, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(cx + 7 + sway * 0.6, baseY - stemH * 0.55, 7, 3.5, 0.6, 0, Math.PI * 2);
    context.fill();
    if (tile.stage >= 2 || ripe) {
      const fy = baseY - stemH - 7 + bounce;
      const r = 7 + tile.stage * 1.6;
      context.fillStyle = spec.fruit;
      context.beginPath();
      context.arc(cx + sway, fy, r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = spec.iso;
      context.beginPath();
      context.arc(cx + sway, fy, r, -0.4, 1.8);
      context.lineTo(cx + sway, fy);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.5)';
      context.beginPath();
      context.arc(cx + sway - r * 0.35, fy - r * 0.4, r * 0.22, 0, Math.PI * 2);
      context.fill();
      if (ripe) {
        const rr = 5 + Math.sin(now / 300 + tile.col) * 1.2;
        context.fillStyle = PALETTE.coin;
        star(cx, cy - GRID.tileH / 2 - 6, rr, rr * 0.45, 5);
      }
    }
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

  /** Red barn with hayloft and silo — the valley's landmark. */
  function drawBarn(now, season, night) {
    const x = 930, y = 470, w = 170, h = 100;
    context.fillStyle = 'rgba(0,0,0,0.18)';
    context.beginPath();
    context.ellipse(x, y + 8, w * 0.62, 16, 0, 0, Math.PI * 2);
    context.fill();
    // stone base
    context.fillStyle = '#8d8577';
    context.fillRect(x - w / 2, y - 34, w, 34);
    // walls
    context.fillStyle = night ? '#7c4a3a' : '#a8563f';
    context.fillRect(x - w / 2, y - h * 0.52, w, h * 0.52);
    // plank shading
    context.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 1; k < 5; k += 1) context.fillRect(x - w / 2, y - h * 0.52 + k * 10, w, 2);
    // gable roof: two slopes
    const roofH = 54;
    context.fillStyle = night ? '#8f4632' : '#c04b32';
    context.beginPath();
    context.moveTo(x - w / 2 - 12, y - h * 0.52);
    context.lineTo(x, y - h * 0.52 - roofH);
    context.lineTo(x + 4, y - h * 0.52);
    context.closePath();
    context.fill();
    context.fillStyle = night ? '#743826' : '#9e3d28';
    context.beginPath();
    context.moveTo(x + w / 2 + 12, y - h * 0.52);
    context.lineTo(x, y - h * 0.52 - roofH);
    context.lineTo(x + 4, y - h * 0.52);
    context.closePath();
    context.fill();
    // chimney + smoke handled elsewhere; big door + hay window
    context.fillStyle = '#5a3a22';
    context.fillRect(x - 18, y - 46, 36, 46);
    context.fillStyle = '#3d2814';
    context.fillRect(x - 14, y - 42, 28, 42);
    context.fillStyle = '#e8c95c';
    context.fillRect(x + 30, y - 40, 22, 18);
    // silo beside
    const sx = x + w / 2 + 34;
    context.fillStyle = night ? '#9a948a' : '#d9d2c4';
    context.beginPath();
    context.moveTo(sx - 20, y + 4);
    context.lineTo(sx - 20, y - 52);
    context.lineTo(sx + 20, y - 52);
    context.lineTo(sx + 20, y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = night ? '#6e5a48' : '#b5793c';
    context.beginPath();
    context.moveTo(sx - 24, y - 52);
    context.lineTo(sx, y - 78);
    context.lineTo(sx + 24, y - 52);
    context.closePath();
    context.fill();
  }

  function drawWell(now) {
    const x = 940, y = 560;
    context.fillStyle = 'rgba(0,0,0,0.22)';
    context.beginPath();
    context.ellipse(x, y + 22, 26, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#8f9aa5';
    context.beginPath();
    context.ellipse(x, y, 24, 12, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#2b3a46';
    context.beginPath();
    context.ellipse(x, y - 2, 16, 8, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#a8b3bd';
    context.beginPath();
    context.ellipse(x, y - 3, 22, 9, 0, Math.PI, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#7c5228';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x - 20, y - 4); context.lineTo(x - 20, y - 34);
    context.moveTo(x + 20, y - 4); context.lineTo(x + 20, y - 34);
    context.stroke();
    context.fillStyle = '#a4713d';
    context.beginPath();
    context.moveTo(x - 26, y - 32);
    context.lineTo(x, y - 46);
    context.lineTo(x + 26, y - 32);
    context.closePath();
    context.fill();
    context.strokeStyle = '#d8c9a0';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x, y - 34);
    context.lineTo(x, y - 16 + Math.sin(now / 1400) * 2);
    context.stroke();
    context.fillStyle = '#7c5228';
    context.fillRect(x - 4, y - 14 + Math.sin(now / 1400) * 2, 8, 6);
  }

  function drawTree(x, y, size, swayPhase, season, now) {
    const sway = Math.sin(now / 1400 + swayPhase) * 3 * size;
    context.fillStyle = 'rgba(0,0,0,0.15)';
    context.beginPath();
    context.ellipse(x, y + 4, 22 * size, 7 * size, 0, 0, Math.PI * 2);
    context.fill();
    // trunk
    context.fillStyle = '#6e4a2c';
    context.fillRect(x - 5 * size, y - 26 * size, 10 * size, 26 * size);
    const leaf = season === 2 ? '#c27f2f' : season === 3 ? '#cfd8de' : '#3f8f3f';
    const dark = season === 2 ? '#9a6423' : season === 3 ? '#aeb9c2' : '#2e7030';
    // two stacked low-poly cones
    context.fillStyle = dark;
    context.beginPath();
    context.moveTo(x - 26 * size + sway, y - 20 * size);
    context.lineTo(x + sway, y - 62 * size);
    context.lineTo(x + 26 * size + sway, y - 20 * size);
    context.closePath();
    context.fill();
    context.fillStyle = leaf;
    context.beginPath();
    context.moveTo(x - 20 * size + sway, y - 44 * size);
    context.lineTo(x + sway, y - 78 * size);
    context.lineTo(x + 20 * size + sway, y - 44 * size);
    context.closePath();
    context.fill();
    if (season === 0) {
      // pink blossom dots on spring trees
      context.fillStyle = '#e9a7c1';
      for (let k = 0; k < 4; k += 1) {
        context.beginPath();
        context.arc(x + (hash2(k, 3) - 0.5) * 30 * size + sway, y - (48 + hash2(k, 7) * 20) * size, 3.4 * size, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawPond(now, season) {
    const x = 340, y = 232, rx = 46, ry = 16;
    const frozen = season === 3;
    context.fillStyle = frozen ? '#bcd6e8' : '#57a0d4';
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = frozen ? '#a6c4da' : '#3a77a8';
    context.beginPath();
    context.ellipse(x, y, rx * 0.72, ry * 0.7, 0, 0, Math.PI * 2);
    context.fill();
    if (!frozen) {
      context.strokeStyle = 'rgba(255,255,255,0.5)';
      context.lineWidth = 1.6;
      for (let i = 0; i < 3; i += 1) {
        const rp = ((now / 2100 + i * 0.33) % 1);
        context.globalAlpha = 1 - rp;
        context.beginPath();
        context.ellipse(x, y, rx * (0.2 + rp * 0.75), ry * (0.2 + rp * 0.75), 0, 0, Math.PI * 2);
        context.stroke();
      }
      context.globalAlpha = 1;
    }
    for (let i = 0; i < 4; i += 1) {
      const cx2 = x - rx + 8 + i * 14;
      const sway = Math.sin(now / 1100 + i) * 3;
      context.strokeStyle = '#4e7a3a';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(cx2, y + ry - 2);
      context.quadraticCurveTo(cx2 + sway * 0.5, y + ry - 16, cx2 + sway, y + ry - 26);
      context.stroke();
      context.fillStyle = '#7c5228';
      context.fillRect(cx2 + sway - 2, y + ry - 32, 4, 9);
    }
  }

  function drawChicken(c, now) {
    const peck = c.wait > 0 && c.wait < 0.8 ? Math.abs(Math.sin(now / 120 + c.phase)) * 4 : 0;
    context.fillStyle = 'rgba(0,0,0,0.2)';
    context.beginPath();
    context.ellipse(c.x, c.y + 8, 10, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f5f0e6';
    context.beginPath();
    context.ellipse(c.x, c.y, 10, 8, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(c.x + 7, c.y - 7 - peck, 5.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8a03c';
    context.beginPath();
    context.moveTo(c.x + 12, c.y - 7 - peck);
    context.lineTo(c.x + 17, c.y - 6 - peck);
    context.lineTo(c.x + 12, c.y - 4 - peck);
    context.closePath();
    context.fill();
    context.fillStyle = '#d44a3a';
    context.fillRect(c.x + 5, c.y - 14 - peck, 4, 3);
    context.fillStyle = '#2b2317';
    context.beginPath();
    context.arc(c.x + 9, c.y - 8 - peck, 1.2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e0d8c8';
    context.beginPath();
    context.moveTo(c.x - 9, c.y - 2);
    context.lineTo(c.x - 15, c.y - 8);
    context.lineTo(c.x - 8, c.y - 5);
    context.closePath();
    context.fill();
  }

  function drawCow(c, now) {
    const swish = Math.sin(now / 900 + c.phase) * 6;
    context.fillStyle = 'rgba(0,0,0,0.22)';
    context.beginPath();
    context.ellipse(c.x, c.y + 16, 26, 8, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8e2d6';
    context.fillRect(c.x - 16, c.y + 6, 5, 12);
    context.fillRect(c.x - 6, c.y + 6, 5, 12);
    context.fillRect(c.x + 5, c.y + 6, 5, 12);
    context.fillRect(c.x + 14, c.y + 6, 5, 12);
    context.fillStyle = '#f2ede2';
    context.beginPath();
    context.ellipse(c.x, c.y, 22, 13, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3a3128';
    context.beginPath();
    context.ellipse(c.x - 8, c.y - 3, 7, 5, 0.4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(c.x + 9, c.y + 2, 6, 4, -0.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2ede2';
    context.beginPath();
    context.ellipse(c.x - 24, c.y - 6, 10, 8, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8b8a8';
    context.beginPath();
    context.ellipse(c.x - 30, c.y - 3, 6, 4.5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#d8cfb8';
    context.beginPath();
    context.arc(c.x - 20, c.y - 14, 3, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(c.x - 28, c.y - 13, 3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#2b2317';
    context.beginPath();
    context.arc(c.x - 26, c.y - 8, 1.4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#e8e2d6';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(c.x + 21, c.y - 4);
    context.quadraticCurveTo(c.x + 30, c.y + swish * 0.4, c.x + 27, c.y + 10 + swish * 0.3);
    context.stroke();
  }

  function drawFarmer(player, now, fx) {
    const walking = player.bob > 0.05;
    const bob = walking ? Math.abs(Math.sin(player.bob)) * 3 : 0;
    const swing = walking ? Math.sin(player.bob) * 5 : 0;
    const toolSwing = player.toolSwing > 0 ? Math.sin((0.35 - player.toolSwing) / 0.35 * Math.PI) * 20 : 0;
    const px = player.x, py = player.y - bob;
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(px, player.y + 16, 14, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#33415c';
    context.fillRect(px - 8, py - 4, 6, 15 + (walking ? swing * 0.5 : 0));
    context.fillRect(px + 2, py - 4, 6, 15 - (walking ? swing * 0.5 : 0));
    context.fillStyle = PALETTE.player;
    context.fillRect(px - 11, py - 26, 22, 24);
    context.fillStyle = '#f2c99a';
    context.fillRect(px - 15, py - 22 + swing, 5, 13);
    context.fillRect(px + 10, py - 22 - swing - toolSwing, 5, 13);
    context.fillRect(px - 7, py - 35, 14, 11);
    context.fillStyle = PALETTE.playerHat;
    context.fillRect(px - 13, py - 37, 26, 5);
    context.fillRect(px - 8, py - 43, 16, 6);
    drawHeldTool(px + 14, py - 12 - swing - toolSwing, fx && typeof fx.tool === 'number' ? TOOL_ORDER[fx.tool] : 'hoe');
  }

  function drawHeldTool(x, y, toolName) {
    context.save();
    context.translate(x, y);
    if (toolName === 'hoe') {
      context.strokeStyle = '#8a5a3c';
      context.lineWidth = 3.5;
      context.beginPath(); context.moveTo(0, 0); context.lineTo(5, -22); context.stroke();
      context.fillStyle = '#9aa5b1';
      context.fillRect(2, -26, 11, 4);
    } else if (toolName === 'seed') {
      context.fillStyle = '#c98a4b';
      context.beginPath(); context.arc(0, -7, 7, 0, Math.PI * 2); context.fill();
      context.fillStyle = '#6d4a2c';
      context.fillRect(-3, -17, 6, 8);
    } else if (toolName === 'water') {
      context.fillStyle = '#7fa6c9';
      context.beginPath(); context.arc(0, -7, 7, 0, Math.PI * 2); context.fill();
      context.strokeStyle = '#7fa6c9'; context.lineWidth = 3;
      context.beginPath(); context.moveTo(6, -10); context.lineTo(12, -15); context.stroke();
    } else {
      context.strokeStyle = '#b0b8c1';
      context.lineWidth = 3;
      context.beginPath(); context.moveTo(0, 0); context.lineTo(5, -19); context.stroke();
      context.strokeStyle = '#6d4a2c';
      context.beginPath(); context.moveTo(0, 0); context.lineTo(-2, 7); context.stroke();
    }
    context.restore();
  }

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
    if (fx.floaters.length > 12) fx.floaters = fx.floaters.filter((f) => now - f.t0 < 1100);
    if (fx.sparkles.length > 16) fx.sparkles = fx.sparkles.filter((s) => now - s.t0 < 700);
  }

  function drawAmbient(state, now) {
    const ph = dayPhase(state);
    const season = state.season;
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
    if (season < 3) {
      for (const f of flowers) {
        const sway = Math.sin(now / 1000 + f.x) * 1.5;
        context.strokeStyle = '#4e7a3a';
        context.lineWidth = 1.6;
        context.beginPath();
        context.moveTo(f.x, f.y);
        context.quadraticCurveTo(f.x + sway * 0.5, f.y - 6, f.x + sway, f.y - 11);
        context.stroke();
        context.fillStyle = f.tint;
        context.beginPath();
        context.arc(f.x + sway, f.y - 12, f.s, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawHud(state, tool, now, fx) {
    roundRect(16, 16, 250, 64, 10, PALETTE.panelEdge);
    roundRect(20, 20, 242, 56, 8, PALETTE.panel);
    context.fillStyle = PALETTE.coin;
    context.beginPath();
    context.arc(40, 52, 13, 0, Math.PI * 2);
    context.fill();
    text('b', 40, 58, 14, '#a8842c', 'center');
    text(moneyLabel(`${state.money}`), 62, 60, 26, PALETTE.coin);
    text(goalLabel(`goal ${GOAL_MONEY} b`), 246, 34, 14, PALETTE.muted, 'right');

    roundRect(16, 88, 250, 30, 8, PALETTE.panelEdge);
    roundRect(20, 91, 242, 24, 6, PALETTE.panel);
    text(`${SEASONS[state.season]} · Day ${state.day}`, 30, 108, 15, PALETTE.text, 'left');

    const slotW = 62;
    const beltX = FIELD.width - TOOL_ORDER.length * slotW - 40;
    for (let i = 0; i < TOOL_ORDER.length; i += 1) {
      const sx = beltX + i * slotW;
      const held = i === tool;
      roundRect(sx, held ? 14 : 22, slotW - 8, 52, 9, held ? '#5d4526' : PALETTE.panelEdge);
      roundRect(sx + 3, held ? 17 : 25, slotW - 14, 46, 7, held ? PALETTE.panel : '#2c211a');
      context.globalAlpha = held ? 1 : 0.55;
      drawHeldTool(sx + slotW / 2 - 8, 58, TOOL_ORDER[i]);
      context.globalAlpha = 1;
      text(`${i + 1}`, sx + 6, held ? 30 : 38, 12, held ? PALETTE.accent : PALETTE.muted);
    }

    const standX = 16;
    let standY = 132;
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

    let basketY = 100;
    roundRect(FIELD.width - 232, basketY, 216, 40 + 26 * 4, 10, PALETTE.panelEdge);
    roundRect(FIELD.width - 228, basketY + 4, 208, 32 + 26 * 4, 8, PALETTE.panel);
    text('Basket (auto-sell)', FIELD.width - 216, basketY + 20, 13, PALETTE.muted);
    basketY += 30;
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const spec = CROPS[key];
      context.fillStyle = spec.fruit;
      context.beginPath();
      context.arc(FIELD.width - 206, basketY - 4, 6, 0, Math.PI * 2);
      context.fill();
      text(`${spec.name} x${state.harvest[key] || 0}`, FIELD.width - 192, basketY, 13, PALETTE.muted);
      basketY += 26;
    }
    text(`Eggs ${state.eggs}  Milk ${state.milk}`, FIELD.width - 206, basketY + 8, 15, PALETTE.text);

    const priceIdx = state.rowsUnlocked - 3;
    if (priceIdx < LAND_PRICES.length) {
      roundRect(FIELD.width / 2 - 150, FIELD.height - 30, 300, 24, 12, 'rgba(58,44,32,0.85)');
      text(`B: buy field row ${state.rowsUnlocked + 1} — ${LAND_PRICES[priceIdx]} b`, FIELD.width / 2, FIELD.height - 13, 15, PALETTE.muted, 'center');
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
    text(title, FIELD.width / 2, y + 80, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 22, PALETTE.accent, 'center');
  }

  const TITLE_LINES = [
    'Harvest Valley — an isometric farm by the river.',
    'A river runs through the valley; the wooden bridge crosses it.',
    'Tend paddies west and east: hoe, plant, water, harvest, sell.',
    'Chickens lay eggs, cows give milk. Buy new rows as you grow.',
    'WASD walk · Q/E tools · Space acts · 1-4 seeds · B buys land',
    '',
  ];
  const HELP_LINES = TITLE_LINES.slice(1, 5);
  const PAUSED_LINES = ['The valley will wait for you.'];

  function draw(state, tiles, player, animals, screen, tool, fx) {
    const now = performance.now();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state, now);
    drawWorld(state, tiles, player, animals, now, fx);
    drawAmbient(state, now);
    const night = dayPhase(state).night;
    if (night > 0.02) {
      context.fillStyle = `rgba(18,22,44,${night * 0.45})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = state.totalEarned > 0 ? `Farm worth ${state.totalEarned} b so far.` : 'A fresh valley and a full purse. Make it grow.';
      drawPanel('Harvest Valley', TITLE_LINES, 'Press Space to farm');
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
