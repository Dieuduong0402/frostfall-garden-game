// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. The game moves between four screens:
// title, play, paused and game over, with market and upgrade overlays on top of play.
//
// ?seed=N fixes the garden's random stream. ?shot=cover|play|market|frost (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import {
  EVENT_OVER, buySeeds, buyUpgrade, clearPlot, createWorld, endDay,
  fillOrder, finalScore, harvestPlot, plantSeed, sellHarvest, squashPest,
  waterPlot,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_END_DAY, ACTION_MARKET, ACTION_PAUSE,
  ACTION_RESTART, ACTION_UPGRADES, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, plotRect } from './render.js';
import { stageShot } from './shots.js';
import { stageOf } from './crops.js';

const MAX_FRAME = 0.25;
const GARDENER_SPEED = 190;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows, the hosted site): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = { marketOpen: scene.marketOpen, upgradesOpen: scene.upgradesOpen, best: scene.best };
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function nearestPlot(state) {
  const g = state.gardener;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < state.plots.length; i += 1) {
    const r = plotRect(i);
    const d = Math.hypot(g.x - (r.x + r.w / 2), g.y - (r.y + r.h / 2));
    if (d < bestD) { bestD = d; best = i; }
  }
  return bestD < 130 ? best : -1;
}

/** Use the current tool on the plot nearest the gardener. */
function actOnNearest(state) {
  const index = nearestPlot(state);
  if (index < 0) return;
  actOnPlot(state, index);
}

/** Clicks are context-smart: pest first, then wilted, ready, empty, growing. */
function actOnPlot(state, index) {
  const plot = state.plots[index];
  if (!plot) return;
  if (plot.wilted) { clearPlot(state, index); return; }
  if (plot.pest) { squashPest(state, index); return; }
  if (plot.crop && stageOf(plot.growth) >= 3) { harvestPlot(state, index); return; }
  if (!plot.crop) { plantSeed(state, index); return; }
  if (state.tool === 'water') { waterPlot(state, index); return; }
  if (state.tool === 'harvest') return;
  waterPlot(state, index);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let marketOpen = false;
  let upgradesOpen = false;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce('Playing. Plant seeds, water them, harvest before the frost.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = finalScore(world);
    if (score > best) {
      best = score;
      saveBest(best);
    }
    announce(`Season over. Final score ${score}. Best ${best}.`);
  }

  function closeOverlays() {
    marketOpen = false;
    upgradesOpen = false;
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    const v = renderer.toVirtual(click.x, click.y);
    const hit = renderer.hitTest(world, screen, { marketOpen, upgradesOpen, best }, v.x, v.y);
    if (!hit) return;
    if (hit.type === 'confirm') {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      return;
    }
    if (hit.type === 'close') { closeOverlays(); return; }
    if (hit.type === 'plot') { actOnPlot(world, hit.index); return; }
    if (hit.type === 'seed') { world.selectedSeed = hit.crop; world.tool = 'plant'; return; }
    if (hit.type === 'tool') { world.tool = hit.tool; return; }
    if (hit.type === 'endday') { doEndDay(); return; }
    if (hit.type === 'order') { fillOrder(world, hit.id); return; }
    if (hit.type === 'sell') { sellHarvest(world, hit.crop); return; }
    if (hit.type === 'buy') { buySeeds(world, hit.crop, 3); return; }
    if (hit.type === 'upgrade') { buyUpgrade(world, hit.id); return; }
  }

  function doEndDay() {
    if (screen !== SCREEN_PLAY) return;
    const event = endDay(world);
    if (event & EVENT_OVER) endGame();
    else if (world.over) endGame();
  }

  function handleActions() {
    const actions = input.takeActions();
    const seedKey = input.takeSeedKey();
    if (seedKey >= 0) {
      const crops = ['tomato', 'carrot', 'pumpkin', 'lettuce', 'strawberry', 'corn', 'potato', 'sunflower', 'blueberry', 'cabbage', 'chili', 'frostberry'];
      if (seedKey < crops.length) {
        world.selectedSeed = crops[seedKey];
        world.tool = 'plant';
      }
    }
    const toolKey = input.takeToolKey();
    if (toolKey) world.tool = toolKey;
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_OVER) { /* R restarts */ }
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      else if (marketOpen || upgradesOpen) closeOverlays();
      else actOnNearest(world);
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Playing.'); }
      else if (marketOpen || upgradesOpen) closeOverlays();
    }
    if (actions & ACTION_END_DAY) doEndDay();
    if (actions & ACTION_MARKET) {
      if (screen === SCREEN_PLAY) { marketOpen = !marketOpen; upgradesOpen = false; }
    }
    if (actions & ACTION_UPGRADES) {
      if (screen === SCREEN_PLAY) { upgradesOpen = !upgradesOpen; marketOpen = false; }
    }
    if (actions & ACTION_RESTART) {
      const fresh = createWorld(Math.floor(Math.random() * 4294967296));
      Object.assign(world, fresh);
      screen = SCREEN_TITLE;
      closeOverlays();
      announce('New season. Press Space or click to start.');
    }
  }

  function step(dt) {
    const g = world.gardener;
    const dx = input.direction();
    const dy = input.vertical();
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      g.x = Math.min(1050, Math.max(230, g.x + (dx / len) * GARDENER_SPEED * dt));
      g.y = Math.min(420, Math.max(160, g.y + (dy / len) * GARDENER_SPEED * dt));
      if (dx !== 0) g.dir = dx;
    }
    if (g.watering > 0) g.watering = Math.max(0, g.watering - dt);
    if (g.harvestFlash > 0) g.harvestFlash = Math.max(0, g.harvestFlash - dt);
    if (world.messageTimer > 0) world.messageTimer = Math.max(0, world.messageTimer - dt);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleClick();
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, { marketOpen, upgradesOpen, best });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Frostfall Garden. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
