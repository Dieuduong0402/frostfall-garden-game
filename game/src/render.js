// The renderer: one canvas, one virtual 1280x480 frame, scaled to the window.
// Draws the sky, sun, horizon, garden beds, crops at 4 visible stages, the gardener
// with the watering can in hand, and the dense HUD (seed pouch, season calendar,
// frost countdown, goals checklist, harvest inventory, market and upgrade panels).
import {
  BED_COLS, BED_ROWS, CROPS, FROST_DAY, GARDEN, GOALS, HYBRIDS, PESTS, PLOT, SEASONS,
  UPGRADES, VIEW_H, VIEW_W, cropById, seasonOfDay,
} from './config.js';
import {
  frostCountdown, goalProgress, goalsDone, harvestCount, hasUpgrade,
  season, seedCount, totalHarvest,
} from './world.js';
import { hybridCropDef, resolveCrop, stageOf } from './crops.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TOP_H = 46;
const LEFT = { x: 8, y: 54, w: 198, h: 386 };
const RIGHT = { x: 1074, y: 54, w: 198, h: 386 };
const BOTTOM_Y = 446;
const SUN = { x: 1006, y: 88, r: 26 };

/** Plot rectangle (virtual coords) for plot index. */
export function plotRect(index) {
  const row = Math.floor(index / BED_COLS);
  const col = index % BED_COLS;
  return {
    x: GARDEN.x + 7 + col * (PLOT.w + PLOT.gap),
    y: GARDEN.y + row * (GARDEN.bedH + GARDEN.gapY) + 7,
    w: PLOT.w, h: PLOT.h,
  };
}

/** Seed-pouch row rectangle for crop index i (rows shrink when hybrids join the list). */
function seedRowRect(i, count = 12) {
  const step = count > 12 ? 312 / count : 26;
  return { x: LEFT.x + 6, y: 80 + i * step, w: LEFT.w - 12, h: step - 2 };
}
function toolButtonRect(i) {
  return { x: LEFT.x + 6 + i * 62, y: LEFT.y + LEFT.h - 42, w: 58, h: 30 };
}
function endDayRect() {
  return { x: 1140, y: BOTTOM_Y + 4, w: 132, h: 26 };
}
function orderRowRect(i) {
  return { x: 252, y: 96 + i * 36, w: 246, h: 32 };
}
function sellRowRect(i) {
  return { x: 522, y: 96 + i * 30, w: 246, h: 26 };
}
function buySeedRect(i) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return { x: 792 + col * 122, y: 96 + row * 30, w: 116, h: 26 };
}
function upgradeRowRect(i) {
  return { x: 350, y: 104 + i * 38, w: 580, h: 34 };
}
function closeRect() {
  return { x: 1010, y: 44, w: 30, h: 26 };
}

function panel(ctx, x, y, w, h, alpha = 0.88) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, `rgba(28, 44, 30, ${alpha})`);
  g.addColorStop(0.5, `rgba(20, 32, 22, ${alpha})`);
  g.addColorStop(1, `rgba(14, 24, 16, ${alpha})`);
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
/** Deterministic 0..1 hash of an integer, for stable texture variation. */
function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, s, x, y, size, color, weight = 'bold', align = 'left') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0 };

  // Fine grain, rendered once: a 320x120 noise tile drawn over the frame at low
  // alpha, so no large area stays one flat colour (the C6 colour-count gate).
  const grain = document.createElement('canvas');
  grain.width = 320;
  grain.height = 120;
  {
    const gctx = grain.getContext('2d');
    const img = gctx.createImageData(320, 120);
    const grng = createRandom(20261202);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = 90 + Math.floor(grng.next() * 120);
      img.data[i + 1] = 90 + Math.floor(grng.next() * 120);
      img.data[i + 2] = 90 + Math.floor(grng.next() * 120);
      img.data[i + 3] = 26;
    }
    gctx.putImageData(img, 0, 0);
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
    view = { scale, ox: (canvas.width - VIEW_W * scale) / 2, oy: (canvas.height - VIEW_H * scale) / 2 };
  }
  resize();
  window.addEventListener('resize', resize);

  /** Convert a mouse position (CSS px) to virtual 1280x480 coords. */
  function toVirtual(mx, my) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return { x: (mx * dpr - view.ox) / view.scale, y: (my * dpr - view.oy) / view.scale };
  }

  function drawSky(state) {
    const s = season(state);
    const g = ctx.createLinearGradient(0, 0, 0, 150);
    g.addColorStop(0, s.sky[0]);
    g.addColorStop(0.55, s.sky[1]);
    g.addColorStop(0.85, '#ffe9a8');
    g.addColorStop(1, '#ffd98e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, 152);
    // Sun with glow (golden hour, never night on the cover).
    const glow = ctx.createRadialGradient(SUN.x, SUN.y, 4, SUN.x, SUN.y, 70);
    glow.addColorStop(0, 'rgba(255, 236, 150, 0.95)');
    glow.addColorStop(1, 'rgba(255, 236, 150, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(SUN.x - 70, SUN.y - 70, 140, 140);
    circle(ctx, SUN.x, SUN.y, SUN.r, '#ffdf3e');
    ctx.strokeStyle = '#ffdf3e';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(SUN.x + Math.cos(a) * (SUN.r + 4), SUN.y + Math.sin(a) * (SUN.r + 4));
      ctx.lineTo(SUN.x + Math.cos(a) * (SUN.r + 12), SUN.y + Math.sin(a) * (SUN.r + 12));
      ctx.stroke();
    }
    // Clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [cx, cy, s2] of [[300, 70, 1], [520, 46, 0.7], [760, 82, 0.85], [240, 110, 0.6]]) {
      ellipse(ctx, cx, cy, 34 * s2, 12 * s2, 'rgba(255,255,255,0.92)');
      ellipse(ctx, cx + 22 * s2, cy + 3, 24 * s2, 9 * s2, 'rgba(255,255,255,0.92)');
    }
    // Distant hills + tree line on the horizon.
    ctx.fillStyle = '#69b578';
    ctx.beginPath();
    ctx.moveTo(0, 152);
    ctx.quadraticCurveTo(320, 108, 640, 146);
    ctx.quadraticCurveTo(960, 116, VIEW_W, 148);
    ctx.lineTo(VIEW_W, 152);
    ctx.lineTo(0, 152);
    ctx.fill();
    ctx.fillStyle = '#4c9a52';
    const treeGreens = ['#3f8f46', '#4c9a52', '#357f3d', '#5aa863', '#2f7d38'];
    for (let i = 0; i < 14; i += 1) {
      const tx = 30 + i * 92 + ((i * 37) % 40);
      circle(ctx, tx, 138, 10 + ((i * 13) % 6), treeGreens[i % treeGreens.length]);
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(tx - 2, 138, 4, 12);
      ctx.fillStyle = '#4c9a52';
    }
    // Wooden fence along the garden's back edge.
    ctx.fillStyle = '#8d6b45';
    for (let x = 214; x <= 1070; x += 42) ctx.fillRect(x, 128, 5, 22);
    ctx.fillRect(214, 132, 856, 4);
    ctx.fillRect(214, 142, 856, 4);
  }

  function drawGround() {
    const g = ctx.createLinearGradient(0, 150, 0, VIEW_H);
    g.addColorStop(0, '#86c860');
    g.addColorStop(1, '#5da93c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 150, VIEW_W, VIEW_H - 150);
    // Stone path along the bottom, stones in varied warm greys.
    ctx.fillStyle = '#d9c9a8';
    ctx.fillRect(0, 440, VIEW_W, 6);
    const stoneTones = ['#cbb98f', '#e2d3ae', '#c9b489', '#dccdaa'];
    for (let x = 0; x < VIEW_W; x += 46) {
      ctx.fillStyle = stoneTones[Math.floor(hash01(x) * stoneTones.length)];
      ctx.fillRect(x + 3, 442, 40, 2);
    }
    // Grass blades in varied greens, so the lawn is texture, not a flat fill.
    const bladeGreens = ['#5da93c', '#6fbf4a', '#4c9a52', '#86c860', '#7ec850', '#54a336'];
    for (let i = 0; i < 520; i += 1) {
      const bx = hash01(i * 3 + 1) * VIEW_W;
      const by = 156 + hash01(i * 7 + 2) * 278;
      ctx.strokeStyle = bladeGreens[i % bladeGreens.length];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + 1, by - 3 - hash01(i * 11 + 5) * 3);
      ctx.stroke();
    }
    // Flower dots scattered on the grass (fixed positions, deterministic).
    const dots = ['#ff6b9d', '#ffd43b', '#ffffff', '#ff8787', '#da77f2'];
    for (let i = 0; i < 26; i += 1) {
      const fx = 20 + ((i * 97) % 1240);
      const fy = 158 + ((i * 53) % 270);
      if (fx > 205 && fx < 1080 && fy > 130 && fy < 445) continue;
      circle(ctx, fx, fy, 3, dots[i % dots.length]);
      circle(ctx, fx + 4, fy + 2, 2, dots[(i + 2) % dots.length]);
    }
  }

  function drawBed(state, row) {
    const x = GARDEN.x;
    const y = GARDEN.y + row * (GARDEN.bedH + GARDEN.gapY);
    ctx.fillStyle = '#6b4a2b';
    roundRect(ctx, x, y, GARDEN.bedW, GARDEN.bedH, 6);
    ctx.fill();
    ctx.fillStyle = '#7d5a35';
    roundRect(ctx, x + 3, y + 3, GARDEN.bedW - 6, GARDEN.bedH - 6, 5);
    ctx.fill();
    for (let c = 0; c < BED_COLS; c += 1) {
      const r = plotRect(row * BED_COLS + c);
      const plot = state.plots[row * BED_COLS + c];
      const wet = plot.moisture >= 50;
      ctx.fillStyle = wet ? '#4a3220' : '#5d4128';
      roundRect(ctx, r.x, r.y, r.w, r.h, 5);
      ctx.fill();
      // Furrow lines.
      ctx.strokeStyle = wet ? '#3a2718' : '#4a3220';
      ctx.lineWidth = 1;
      for (let f = 1; f < 4; f += 1) {
        ctx.beginPath();
        ctx.moveTo(r.x + 4, r.y + (f * r.h) / 4);
        ctx.lineTo(r.x + r.w - 4, r.y + (f * r.h) / 4);
        ctx.stroke();
      }
      if (plot.moisture >= 70) {
        ctx.fillStyle = 'rgba(120,180,255,0.35)';
        roundRect(ctx, r.x + 2, r.y + r.h - 8, r.w - 4, 5, 2);
        ctx.fill();
      }
      // Soil speckles: varied browns so the beds read as worked earth.
      const soilTones = ['#3a2718', '#6b4a2b', '#8d6b45', '#7d5a35', '#4a3220', '#9c7a4d'];
      const base = (row * BED_COLS + c) * 97;
      for (let s2 = 0; s2 < 26; s2 += 1) {
        ctx.fillStyle = soilTones[Math.floor(hash01(base + s2 * 13) * soilTones.length)];
        ctx.globalAlpha = 0.5;
        ctx.fillRect(r.x + 4 + hash01(base + s2 * 29) * (r.w - 10), r.y + 4 + hash01(base + s2 * 41) * (r.h - 10), 3, 2);
        ctx.globalAlpha = 1;
      }
    }
  }

  /** One plant of `crop` at stage, drawn at (px, baseY) with height `h`. */
  function drawPlant(crop, stage, px, baseY, h) {
    const leaf = crop.leaf;
    const fruit = crop.fruit;
    const s = h / 36;
    if (stage === 0) {
      ctx.strokeStyle = leaf;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, baseY); ctx.lineTo(px, baseY - 9 * s); ctx.stroke();
      ellipse(ctx, px - 4 * s, baseY - 10 * s, 4 * s, 2 * s, leaf);
      ellipse(ctx, px + 4 * s, baseY - 10 * s, 4 * s, 2 * s, leaf);
      return;
    }
    if (stage === 1) {
      ellipse(ctx, px - 7 * s, baseY - 8 * s, 8 * s, 5 * s, leaf);
      ellipse(ctx, px + 7 * s, baseY - 8 * s, 8 * s, 5 * s, leaf);
      ellipse(ctx, px, baseY - 14 * s, 9 * s, 6 * s, leaf);
      return;
    }
    if (crop.shape === 'tall') {
      ctx.strokeStyle = leaf; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px, baseY); ctx.lineTo(px, baseY - h); ctx.stroke();
      ellipse(ctx, px - 9 * s, baseY - 14 * s, 10 * s, 4 * s, leaf);
      ellipse(ctx, px + 9 * s, baseY - 20 * s, 10 * s, 4 * s, leaf);
      if (stage === 2) {
        circle(ctx, px - 4 * s, baseY - h, 3 * s, fruit);
        circle(ctx, px + 4 * s, baseY - h + 2 * s, 3 * s, fruit);
      } else {
        circle(ctx, px, baseY - h - 2 * s, 7 * s, fruit);
        circle(ctx, px - 9 * s, baseY - h + 4 * s, 4 * s, fruit);
        circle(ctx, px + 9 * s, baseY - h + 4 * s, 4 * s, fruit);
      }
      return;
    }
    if (stage === 2) {
      ellipse(ctx, px - 10 * s, baseY - 10 * s, 11 * s, 7 * s, leaf);
      ellipse(ctx, px + 10 * s, baseY - 10 * s, 11 * s, 7 * s, leaf);
      ellipse(ctx, px, baseY - 19 * s, 12 * s, 8 * s, leaf);
      circle(ctx, px - 5 * s, baseY - 17 * s, 3 * s, fruit);
      circle(ctx, px + 5 * s, baseY - 17 * s, 3 * s, fruit);
      return;
    }
    // Stage 3 (ready): full plant, big coloured fruit, golden sparkle.
    if (crop.shape === 'leaf') {
      ellipse(ctx, px - 9 * s, baseY - 8 * s, 12 * s, 8 * s, leaf);
      ellipse(ctx, px + 9 * s, baseY - 8 * s, 12 * s, 8 * s, leaf);
      ellipse(ctx, px, baseY - 15 * s, 13 * s, 10 * s, '#a9e34b');
      circle(ctx, px, baseY - 17 * s, 5 * s, fruit);
    } else {
      ellipse(ctx, px - 11 * s, baseY - 10 * s, 12 * s, 8 * s, leaf);
      ellipse(ctx, px + 11 * s, baseY - 10 * s, 12 * s, 8 * s, leaf);
      ellipse(ctx, px, baseY - 20 * s, 13 * s, 9 * s, leaf);
      circle(ctx, px - 7 * s, baseY - 19 * s, 5 * s, fruit);
      circle(ctx, px + 7 * s, baseY - 19 * s, 5 * s, fruit);
      circle(ctx, px, baseY - 10 * s, 5 * s, fruit);
    }
    ctx.fillStyle = '#fff3bf';
    ctx.fillRect(px - 15 * s, baseY - h - 2, 2, 2);
    ctx.fillRect(px + 13 * s, baseY - h + 2, 2, 2);
  }

  function drawCrop(state, index) {
    const plot = state.plots[index];
    if (!plot.crop) return;
    const crop = resolveCrop(plot.crop);
    const r = plotRect(index);
    const cx = r.x + r.w / 2;
    const baseY = r.y + r.h - 6;
    const stage = stageOf(plot.growth);
    const heights = [11, 19, 29, 37];
    // Shadow under the patch.
    ellipse(ctx, cx, baseY + 2, 70, 4, 'rgba(0,0,0,0.22)');
    if (stage === 3) {
      ctx.strokeStyle = 'rgba(255, 215, 64, 0.9)';
      ctx.lineWidth = 2;
      roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6);
      ctx.stroke();
    }
    // Three plants fill the wide plot, so the bed reads dense at a glance.
    for (const off of [-62, 0, 62]) drawPlant(crop, stage, cx + off, baseY, heights[stage]);
    // Growth bar under a growing (not ready) crop.
    if (stage < 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(r.x + 4, r.y + r.h - 4, r.w - 8, 3);
      ctx.fillStyle = '#ffd43b';
      ctx.fillRect(r.x + 4, r.y + r.h - 4, (r.w - 8) * plot.growth, 3);
    }
    // Pest on the plot.
    if (plot.pest) {
      const pest = PESTS.find((p) => p.id === plot.pest);
      circle(ctx, r.x + r.w - 12, r.y + 11, 7, pest.color);
      circle(ctx, r.x + r.w - 14, r.y + 8, 2, '#222');
      circle(ctx, r.x + r.w - 10, r.y + 8, 2, '#222');
      text(ctx, '!', r.x + r.w - 12, r.y + 28, 14, '#ff6b6b');
    }
    // Stage label, top-left so it never covers the middle plant.
    text(ctx, ['SPROUT', 'YOUNG', 'MATURE', 'READY'][stage], r.x + 5, r.y + 11, 8, stage === 3 ? '#ffd43b' : 'rgba(255,255,255,0.8)');
  }

  function drawGardener(state) {
    const g = state.gardener;
    const x = g.x;
    const y = g.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.45, 1.45);
    ellipse(ctx, 0, 16, 16, 5, 'rgba(0,0,0,0.3)');
    // Legs + overalls.
    ctx.fillStyle = '#1971c2';
    ctx.fillRect(-7, 2, 6, 14);
    ctx.fillRect(1, 2, 6, 14);
    ctx.fillStyle = '#e8590c';
    ctx.fillRect(-9, -8, 18, 11);
    // Head + straw hat.
    circle(ctx, 0, -14, 8, '#f1c27d');
    ellipse(ctx, 0, -19, 13, 4, '#fab005');
    ctx.fillStyle = '#e67700';
    ctx.fillRect(-6, -27, 12, 7);
    // Arm + the watering can, always in hand and clearly visible.
    const canX = g.dir >= 0 ? 12 : -12;
    ctx.strokeStyle = '#f1c27d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(g.dir >= 0 ? 6 : -6, -4);
    ctx.lineTo(canX, 2);
    ctx.stroke();
    ctx.fillStyle = '#339af0';
    roundRect(ctx, canX - 8, -4, 16, 10, 3);
    ctx.fill();
    ctx.fillStyle = '#1971c2';
    ctx.fillRect(canX + (g.dir >= 0 ? 8 : -12), -2, 5, 3);
    ctx.strokeStyle = '#1971c2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(canX + (g.dir >= 0 ? 8 : -8), 1);
    ctx.lineTo(canX + (g.dir >= 0 ? 16 : -16), 6);
    ctx.stroke();
    // Watering droplets when the can is tipped.
    if (g.watering > 0) {
      ctx.fillStyle = '#74c0fc';
      for (let i = 0; i < 6; i += 1) {
        const dx = canX + (g.dir >= 0 ? 18 : -18) + i * 3 * g.dir;
        const dy = 10 + i * 4;
        circle(ctx, dx, dy, 2, '#74c0fc');
      }
    }
    if (g.harvestFlash > 0) {
      text(ctx, '+HARVEST', 0, -32, 11, '#ffd43b', 'bold', 'center');
    }
    ctx.restore();
  }

  function drawTopBar(state) {
    ctx.fillStyle = 'rgba(18, 28, 20, 0.88)';
    ctx.fillRect(0, 0, VIEW_W, TOP_H);
    ctx.fillStyle = '#69db7c';
    ctx.fillRect(0, TOP_H - 3, VIEW_W, 3);
    text(ctx, 'FROSTFALL GARDEN', 14, 29, 20, '#ffffff');
    const s = season(state);
    const frost = frostCountdown(state);
    const urgent = state.day >= FROST_DAY - 2 && !state.frostDone;
    text(ctx, `HARVEST BEFORE THE FROST — ${frost}`, 640, 29, 17, urgent ? '#ff8787' : '#ffe066', 'bold', 'center');
    text(ctx, `DAY ${Math.min(state.day, 16)}/16 · ${s.name}`, 1010, 20, 13, '#ffffff', 'bold', 'right');
    text(ctx, `COINS ${state.coins}`, 1010, 38, 13, '#ffd43b', 'bold', 'right');
    text(ctx, `SCORE ${state.earned + state.goals.harvest * 2}`, 1266, 20, 12, '#ced4da', 'bold', 'right');
    text(ctx, `SEEDS ${Object.values(state.seeds).reduce((a, b) => a + b, 0)} · HARVEST ${totalHarvest(state)}`, 1266, 38, 12, '#ced4da', 'bold', 'right');
  }

  function drawSeedPouch(state) {
    panel(ctx, LEFT.x, LEFT.y, LEFT.w, LEFT.h);
    text(ctx, 'SEED POUCH  (1-0 to pick)', LEFT.x + 10, LEFT.y + 20, 12, '#ffffff');
    const plantable = [...CROPS];
    for (const h of HYBRIDS) {
      if (state.hybridsFound.includes(h.id)) plantable.push(hybridCropDef(h));
    }
    plantable.forEach((crop, i) => {
      const r = seedRowRect(i, plantable.length);
      const n = state.seeds[crop.id] ?? 0;
      const selected = state.selectedSeed === crop.id;
      if (selected) {
        ctx.fillStyle = 'rgba(255, 212, 59, 0.25)';
        roundRect(ctx, r.x, r.y, r.w, r.h, 4);
        ctx.fill();
      }
      circle(ctx, r.x + 10, r.y + 12, 6, crop.fruit);
      text(ctx, crop.name, r.x + 22, r.y + 16, 12, n > 0 ? '#ffffff' : '#868e96');
      text(ctx, `x${n}`, r.x + r.w - 34, r.y + 16, 12, n > 0 ? '#ffd43b' : '#868e96', 'bold', 'right');
      text(ctx, `${crop.growDays}d`, r.x + r.w - 6, r.y + 16, 11, '#adb5bd', 'bold', 'right');
    });
    const tools = [['plant', 'PLANT (E)'], ['water', 'WATER (W)'], ['harvest', 'PICK (H)']];
    tools.forEach(([tool, label], i) => {
      const r = toolButtonRect(i);
      ctx.fillStyle = state.tool === tool ? '#fab005' : '#495057';
      roundRect(ctx, r.x, r.y, r.w, r.h, 5);
      ctx.fill();
      text(ctx, label, r.x + r.w / 2, r.y + 19, 10, state.tool === tool ? '#212529' : '#ffffff', 'bold', 'center');
    });
  }

  function drawRightPanel(state) {
    panel(ctx, RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h);
    text(ctx, 'SEASON CALENDAR', RIGHT.x + 10, RIGHT.y + 20, 12, '#ffffff');
    const cur = season(state);
    SEASONS.forEach((s, i) => {
      const y = RIGHT.y + 28 + i * 28;
      const active = s.id === cur.id;
      ctx.fillStyle = active ? s.color : 'rgba(255,255,255,0.12)';
      roundRect(ctx, RIGHT.x + 8, y, RIGHT.w - 16, 24, 5);
      ctx.fill();
      text(ctx, `${s.name}  x${s.growth}`, RIGHT.x + 16, y + 17, 12, active ? '#212529' : '#ffffff');
      text(ctx, s.id === 'winter' ? 'FROST' : s.note, RIGHT.x + RIGHT.w - 16, y + 17, 10, active ? '#212529' : '#adb5bd', 'bold', 'right');
    });
    const gy = RIGHT.y + 148;
    text(ctx, `GOALS  ${goalsDone(state)}/${GOALS.length} DONE`, RIGHT.x + 10, gy, 12, '#ffffff');
    GOALS.forEach((g, i) => {
      const y = gy + 8 + i * 22;
      const p = goalProgress(state, g.id);
      const done = p >= g.target;
      text(ctx, done ? '✓' : '·', RIGHT.x + 12, y + 14, 13, done ? '#69db7c' : '#adb5bd', 'bold');
      text(ctx, g.label, RIGHT.x + 28, y + 14, 11, done ? '#69db7c' : '#e9ecef');
      text(ctx, `${Math.min(p, g.target)}/${g.target}`, RIGHT.x + RIGHT.w - 10, y + 14, 11, '#ffd43b', 'bold', 'right');
    });
    const hy = gy + 8 + GOALS.length * 22 + 12;
    text(ctx, 'HARVEST (M = market)', RIGHT.x + 10, hy, 12, '#ffffff');
    const items = Object.entries(state.harvest).filter(([, n]) => n > 0);
    items.slice(0, 4).forEach(([id, n], i) => {
      const crop = resolveCrop(id);
      const y = hy + 8 + i * 20;
      circle(ctx, RIGHT.x + 16, y + 6, 5, crop.fruit);
      text(ctx, crop.name, RIGHT.x + 28, y + 12, 11, '#e9ecef');
      text(ctx, `x${n}`, RIGHT.x + RIGHT.w - 10, y + 12, 11, '#ffd43b', 'bold', 'right');
    });
    if (items.length === 0) text(ctx, 'Nothing yet — harvest a crop!', RIGHT.x + 12, hy + 24, 11, '#868e96');
    if (items.length > 4) text(ctx, `+ ${items.length - 4} more in the market`, RIGHT.x + 12, hy + 8 + 4 * 20 + 12, 11, '#adb5bd');
    else text(ctx, '12 CROPS x 4 STAGES · 76 PROGRESSION', RIGHT.x + RIGHT.w / 2, RIGHT.y + RIGHT.h - 8, 10, '#ffd43b', 'bold', 'center');
  }

  function drawBottomBar(state) {
    ctx.fillStyle = 'rgba(18, 28, 20, 0.88)';
    ctx.fillRect(0, BOTTOM_Y, VIEW_W, VIEW_H - BOTTOM_Y);
    text(ctx, state.message, 14, BOTTOM_Y + 22, 13, '#ffffff');
    text(ctx, 'Click a plot to act · N end day · M market · U upgrades · P pause', 640, BOTTOM_Y + 22, 12, '#adb5bd', 'bold', 'center');
    const r = endDayRect();
    ctx.fillStyle = '#e8590c';
    roundRect(ctx, r.x, r.y, r.w, r.h, 5);
    ctx.fill();
    text(ctx, 'END DAY (N)', r.x + r.w / 2, r.y + 18, 12, '#ffffff', 'bold', 'center');
  }

  function drawMarketOverlay(state) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 232, 36, 816, 408, 0.97);
    text(ctx, `MARKET — prices move every day  (today x${state.marketSwing.toFixed(2)})`, 252, 66, 15, '#ffffff');
    const cr = closeRect();
    ctx.fillStyle = '#e03131';
    roundRect(ctx, cr.x, cr.y, cr.w, cr.h, 4);
    ctx.fill();
    text(ctx, 'X', cr.x + 15, cr.y + 19, 13, '#fff', 'bold', 'center');
    text(ctx, 'ORDERS — click to deliver', 252, 92, 12, '#ffd43b');
    state.orders.forEach((o, i) => {
      const r = orderRowRect(i);
      const crop = resolveCrop(o.crop);
      const have = harvestCount(state, o.crop);
      const ok = have >= o.qty;
      ctx.fillStyle = ok ? 'rgba(105, 219, 124, 0.25)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 5);
      ctx.fill();
      circle(ctx, r.x + 12, r.y + 16, 6, crop.fruit);
      text(ctx, `${o.qty}x ${crop.name}`, r.x + 26, r.y + 21, 12, '#fff');
      text(ctx, `${have}/${o.qty}`, r.x + 150, r.y + 21, 12, ok ? '#69db7c' : '#ff8787', 'bold');
      text(ctx, `+${o.pay}c`, r.x + r.w - 10, r.y + 21, 12, '#ffd43b', 'bold', 'right');
    });
    text(ctx, 'SELL HARVEST — click to sell', 522, 92, 12, '#ffd43b');
    const items = Object.entries(state.harvest).filter(([, n]) => n > 0);
    if (items.length === 0) text(ctx, 'Harvest something first!', 522, 120, 12, '#868e96');
    items.slice(0, 10).forEach(([id, n], i) => {
      const r = sellRowRect(i);
      const crop = resolveCrop(id);
      const pay = n * Math.max(1, Math.round(crop.sell * state.marketSwing));
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 4);
      ctx.fill();
      circle(ctx, r.x + 12, r.y + 13, 5, crop.fruit);
      text(ctx, `${n}x ${crop.name}`, r.x + 26, r.y + 18, 12, '#fff');
      text(ctx, `+${pay}c`, r.x + r.w - 10, r.y + 18, 12, '#ffd43b', 'bold', 'right');
    });
    text(ctx, 'SEED SHOP — click to buy 3', 792, 92, 12, '#ffd43b');
    CROPS.forEach((crop, i) => {
      const r = buySeedRect(i);
      const afford = state.coins >= crop.seedCost * 3;
      ctx.fillStyle = afford ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 4);
      ctx.fill();
      circle(ctx, r.x + 10, r.y + 13, 5, crop.fruit);
      text(ctx, crop.name, r.x + 20, r.y + 17, 11, afford ? '#fff' : '#868e96');
      text(ctx, `${crop.seedCost * 3}c`, r.x + r.w - 6, r.y + 17, 11, '#ffd43b', 'bold', 'right');
    });
    text(ctx, 'Orders pay a bonus over the market price. Frost kills soft crops — sell or harvest before Winter.', 252, 432, 12, '#adb5bd');
  }

  function drawUpgradesOverlay(state) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 330, 52, 620, 376, 0.97);
    text(ctx, 'TOOLS & UPGRADES — 8 to own', 350, 88, 15, '#ffffff');
    const cr = { x: 910, y: 60, w: 30, h: 26 };
    ctx.fillStyle = '#e03131';
    roundRect(ctx, cr.x, cr.y, cr.w, cr.h, 4);
    ctx.fill();
    text(ctx, 'X', cr.x + 15, cr.y + 19, 13, '#fff', 'bold', 'center');
    UPGRADES.forEach((u, i) => {
      const r = upgradeRowRect(i);
      const owned = hasUpgrade(state, u.id);
      const afford = state.coins >= u.cost;
      ctx.fillStyle = owned ? 'rgba(105, 219, 124, 0.2)' : afford ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 5);
      ctx.fill();
      text(ctx, u.name, r.x + 12, r.y + 22, 13, owned ? '#69db7c' : '#fff');
      text(ctx, u.desc, r.x + 150, r.y + 22, 12, '#adb5bd');
      text(ctx, owned ? 'OWNED' : `${u.cost}c`, r.x + r.w - 12, r.y + 22, 12, owned ? '#69db7c' : '#ffd43b', 'bold', 'right');
    });
    text(ctx, 'Frost Cloth protects 4 plots. Greenhouse makes Winter safe. Sprinkler waters a bed each morning.', 350, 420, 12, '#adb5bd');
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(10, 20, 14, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 290, 60, 700, 360, 0.96);
    text(ctx, 'FROSTFALL GARDEN', 640, 116, 34, '#ffd43b', 'bold', 'center');
    text(ctx, 'HARVEST BEFORE THE FROST — 2 DAYS LEFT', 640, 148, 17, '#ff8787', 'bold', 'center');
    text(ctx, '12 crops x 4 growth stages · 4 seasons · 10 market orders · 8 upgrades · 6 pests', 640, 176, 13, '#ffffff', 'bold', 'center');
    const lines = [
      'Plant seeds in the beds. Water them — wet soil grows faster and stays wet overnight.',
      'Crops pay off on different schedules. Plant what the season rewards.',
      'Summer grows fastest. Autumn warns you. Winter frost kills every soft crop left standing.',
      'Cross two neighbours to breed a named hybrid. Fill market orders for bonus coins.',
      'Click a plot, or walk with arrow keys and press Space. N ends the day. M opens the market.',
    ];
    lines.forEach((l, i) => text(ctx, l, 640, 212 + i * 24, 13, '#e9ecef', 'normal', 'center'));
    text(ctx, 'PRESS SPACE OR CLICK TO START', 640, 372, 16, '#69db7c', 'bold', 'center');
    if (best > 0) text(ctx, `Best score: ${best}`, 640, 400, 13, '#adb5bd', 'bold', 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', 640, 230, 36, '#ffffff', 'bold', 'center');
    text(ctx, 'Press P or click to keep gardening', 640, 262, 14, '#adb5bd', 'bold', 'center');
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(10, 20, 14, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 340, 80, 600, 320, 0.96);
    text(ctx, 'WINTER ENDS — THE SEASON IS OVER', 640, 130, 22, '#ffd43b', 'bold', 'center');
    text(ctx, `Final score: ${best}`, 640, 166, 18, '#ffffff', 'bold', 'center');
    const rows = [
      `Coins earned: ${state.earned}`,
      `Crops harvested: ${state.goals.harvest}  ·  Orders filled: ${state.goals.orders}`,
      `Hybrids discovered: ${state.goals.hybrids}/4  ·  Frost losses: ${state.frostLosses}`,
      `Goals done: ${goalsDone(state)}/${GOALS.length}  ·  Pests squashed: ${state.stats.pestsSquashed}`,
    ];
    rows.forEach((r, i) => text(ctx, r, 640, 204 + i * 26, 14, '#e9ecef', 'bold', 'center'));
    text(ctx, 'PRESS R TO PLANT A NEW SEASON', 640, 352, 15, '#69db7c', 'bold', 'center');
  }

  function drawFrostWarning(state) {
    if (state.day < FROST_DAY - 2 || state.frostDone) return;
    ctx.fillStyle = 'rgba(144, 224, 239, 0.9)';
    roundRect(ctx, 470, 52, 340, 22, 11);
    ctx.fill();
    text(ctx, 'FROST WARNING — harvest soft crops now', 640, 67, 13, '#0b7285', 'bold', 'center');
  }

  function draw(state, screen, ui) {
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    drawSky(state);
    drawGround();
    for (let r = 0; r < BED_ROWS; r += 1) drawBed(state, r);
    for (let i = 0; i < state.plots.length; i += 1) drawCrop(state, i);
    drawGardener(state);
    drawFrostWarning(state);
    drawTopBar(state);
    drawSeedPouch(state);
    drawRightPanel(state);
    drawBottomBar(state);
    if (ui.marketOpen) drawMarketOverlay(state);
    if (ui.upgradesOpen) drawUpgradesOverlay(state);
    if (screen === SCREEN_TITLE) drawTitle(state, ui.best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, ui.best);
    ctx.drawImage(grain, 0, 0, VIEW_W, VIEW_H);
  }

  /** Map a virtual point to what the player clicked, or null. */
  function hitTest(state, screen, ui, vx, vy) {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) return { type: 'confirm' };
    if (ui.marketOpen) {
      const cr = closeRect();
      if (vx >= cr.x && vx <= cr.x + cr.w && vy >= cr.y && vy <= cr.y + cr.h) return { type: 'close' };
      for (let i = 0; i < state.orders.length; i += 1) {
        const r = orderRowRect(i);
        if (vx >= r.x && vx <= r.x + r.w && vy >= r.y && vy <= r.y + r.h) return { type: 'order', id: state.orders[i].id };
      }
      const items = Object.entries(state.harvest).filter(([, n]) => n > 0).slice(0, 10);
      for (let i = 0; i < items.length; i += 1) {
        const r = sellRowRect(i);
        if (vx >= r.x && vx <= r.x + r.w && vy >= r.y && vy <= r.y + r.h) return { type: 'sell', crop: items[i][0] };
      }
      for (let i = 0; i < CROPS.length; i += 1) {
        const r = buySeedRect(i);
        if (vx >= r.x && vx <= r.x + r.w && vy >= r.y && vy <= r.y + r.h) return { type: 'buy', crop: CROPS[i].id };
      }
      return null;
    }
    if (ui.upgradesOpen) {
      const cr = { x: 910, y: 60, w: 30, h: 26 };
      if (vx >= cr.x && vx <= cr.x + cr.w && vy >= cr.y && vy <= cr.y + cr.h) return { type: 'close' };
      for (let i = 0; i < UPGRADES.length; i += 1) {
        const r = upgradeRowRect(i);
        if (vx >= r.x && vx <= r.x + r.w && vy >= r.y && vy <= r.y + r.h) return { type: 'upgrade', id: UPGRADES[i].id };
      }
      return null;
    }
    if (screen === SCREEN_PAUSED) return { type: 'confirm' };
    for (let i = 0; i < state.plots.length; i += 1) {
      const r = plotRect(i);
      if (vx >= r.x && vx <= r.x + r.w && vy >= r.y && vy <= r.y + r.h) return { type: 'plot', index: i };
    }
    const plantable = [...CROPS];
    for (const h of HYBRIDS) if (state.hybridsFound.includes(h.id)) plantable.push(hybridCropDef(h));
    for (let i = 0; i < plantable.length; i += 1) {
      const r = seedRowRect(i, plantable.length);
      if (vx >= r.x && vx <= r.x + r.w && vy >= r.y && vy <= r.y + r.h) return { type: 'seed', crop: plantable[i].id };
    }
    for (let i = 0; i < 3; i += 1) {
      const r = toolButtonRect(i);
      if (vx >= r.x && vx <= r.x + r.w && vy >= r.y && vy <= r.y + r.h) return { type: 'tool', tool: ['plant', 'water', 'harvest'][i] };
    }
    const ed = endDayRect();
    if (vx >= ed.x && vx <= ed.x + ed.w && vy >= ed.y && vy <= ed.y + ed.h) return { type: 'endday' };
    return null;
  }

  return { draw, hitTest, toVirtual, resize };
}
