// Screenshot scenes behind ?shot=cover|play|market|frost (with &seed=N).
// Each one plays the real rules forward from a fresh world for a fixed number of days,
// steered by a scripted gardener (plant in waves, water, harvest, sell, buy), so the
// frame is what a real game looks like and the same seed always gives the same frame.
import { CROPS } from './config.js';
import {
  buySeeds, buyUpgrade, endDay, fillOrder, harvestPlot,
  plantSeed, sellHarvest, squashPest, waterPlot,
} from './world.js';
import { SCREEN_PLAY } from './render.js';

function setSeed(world, cropId, n) {
  world.seeds[cropId] = n;
}
function plantAt(world, index, cropId) {
  world.selectedSeed = cropId;
  plantSeed(world, index);
}
function waterAt(world, index) {
  waterPlot(world, index);
}
function waterAll(world) {
  for (let i = 0; i < world.plots.length; i += 1) {
    if (world.plots[i].crop) waterPlot(world, i);
  }
}
function harvestAt(world, index) {
  harvestPlot(world, index);
}
function harvestReady(world, only) {
  for (const i of only) harvestPlot(world, i);
}
function sellAll(world) {
  for (const id of Object.keys(world.harvest)) sellHarvest(world, id);
}
function fillAnyOrder(world) {
  for (const o of [...world.orders]) {
    if (fillOrder(world, o.id)) return true;
  }
  return false;
}
/** The staged gardener tends the garden: squash every pest before the day ends. */
function squashAllPests(world) {
  for (let i = 0; i < world.plots.length; i += 1) {
    if (world.plots[i].pest) squashPest(world, i);
  }
}
/** End the day after tending the garden, so staged beds stay full and growing. */
function nextDay(world) {
  squashAllPests(world);
  endDay(world);
}

/** Stage the cover: Autumn day 11, frost in 2 days, beds full of crops at all 4 stages. */
function stageCover(world) {
  // A player who has been buying seeds, selling and filling orders all season.
  for (const c of CROPS) setSeed(world, c.id, 6);
  buyUpgrade(world, 'gloves');
  // Day 1: slow crops on beds 0-7, quick crops on 8-11.
  plantAt(world, 0, 'tomato'); plantAt(world, 1, 'pumpkin'); plantAt(world, 2, 'corn'); plantAt(world, 3, 'sunflower');
  plantAt(world, 4, 'potato'); plantAt(world, 5, 'cabbage'); plantAt(world, 6, 'blueberry'); plantAt(world, 7, 'strawberry');
  plantAt(world, 8, 'lettuce'); plantAt(world, 9, 'carrot'); plantAt(world, 10, 'chili'); plantAt(world, 11, 'lettuce');
  waterAll(world);
  nextDay(world); // day 2
  // Day 2: harvest the quick wave, replant those beds with slow crops.
  harvestReady(world, [8, 9, 11]);
  plantAt(world, 8, 'tomato'); plantAt(world, 9, 'pumpkin'); plantAt(world, 11, 'corn');
  waterAll(world);
  nextDay(world); // day 3
  // Day 3: chili is ready now; sell the first harvest and fill an order.
  harvestReady(world, [10]);
  plantAt(world, 10, 'sunflower');
  sellAll(world);
  fillAnyOrder(world);
  waterAll(world);
  nextDay(world); // day 4
  // Days 4-7: keep watering (Summer starts day 5).
  for (let d = 0; d < 4; d += 1) { waterAll(world); nextDay(world); }
  // Day 8: harvest two ready beds, replant them; open the last row.
  harvestReady(world, [0, 1]);
  plantAt(world, 0, 'strawberry'); plantAt(world, 1, 'blueberry');
  plantAt(world, 12, 'frostberry');
  sellAll(world);
  waterAll(world);
  nextDay(world); // day 9 — Autumn
  // Day 9-10: last plantings, timed so day 11 shows every stage.
  waterAll(world);
  nextDay(world); // day 10
  harvestReady(world, [4]);
  harvestReady(world, [3, 6]);
  plantAt(world, 4, 'lettuce'); // sprout on day 11
  plantAt(world, 3, 'lettuce'); plantAt(world, 6, 'chili');
  plantAt(world, 13, 'cabbage'); plantAt(world, 14, 'potato'); plantAt(world, 15, 'carrot');
  waterAll(world);
  nextDay(world); // day 11 — Autumn, FROST IN 2 DAYS
  // One last harvest-and-replant on day 11 itself, so a fresh sprout stands beside the ready beds.
  harvestReady(world, [7]);
  plantAt(world, 7, 'lettuce');
  waterAt(world, 0);
  waterAt(world, 8);
  world.gardener.x = 600;
  world.gardener.y = 420;
  world.gardener.dir = 1;
  world.gardener.watering = 0.6;
  world.message = 'FROST IN 2 DAYS — harvest the soft crops before Winter!';
  return { screen: SCREEN_PLAY, best: 214, marketOpen: false, upgradesOpen: false };
}

/** Stage a spring play scene: day 2, beds just planted and watered. */
function stagePlay(world) {
  for (const c of CROPS) setSeed(world, c.id, 4);
  plantAt(world, 0, 'tomato'); plantAt(world, 1, 'carrot'); plantAt(world, 2, 'lettuce'); plantAt(world, 3, 'chili');
  plantAt(world, 4, 'corn'); plantAt(world, 5, 'sunflower'); plantAt(world, 6, 'potato'); plantAt(world, 7, 'pumpkin');
  waterAll(world);
  nextDay(world); // day 2
  plantAt(world, 8, 'strawberry'); plantAt(world, 9, 'blueberry');
  waterAt(world, 8);
  world.gardener.x = 430;
  world.gardener.y = 300;
  world.gardener.dir = 1;
  world.gardener.watering = 0.6;
  world.message = 'Spring day 2 — watered beds grow faster. Press N to end the day.';
  return { screen: SCREEN_PLAY, best: 0, marketOpen: false, upgradesOpen: false };
}

/** Stage the market: day 6 with a full harvest basket and live orders. */
function stageMarket(world) {
  for (const c of CROPS) setSeed(world, c.id, 8);
  plantAt(world, 0, 'lettuce'); plantAt(world, 1, 'carrot'); plantAt(world, 2, 'chili'); plantAt(world, 3, 'tomato');
  plantAt(world, 4, 'lettuce'); plantAt(world, 5, 'carrot'); plantAt(world, 6, 'strawberry'); plantAt(world, 7, 'corn');
  waterAll(world);
  nextDay(world);
  nextDay(world);
  harvestReady(world, [0, 1, 2, 3, 4, 5, 6, 7]);
  plantAt(world, 0, 'pumpkin'); plantAt(world, 1, 'sunflower'); plantAt(world, 2, 'blueberry'); plantAt(world, 3, 'cabbage');
  waterAll(world);
  nextDay(world);
  nextDay(world);
  harvestReady(world, [0, 1, 2, 3]);
  plantAt(world, 4, 'tomato'); plantAt(world, 5, 'potato');
  waterAll(world);
  nextDay(world); // day 6
  world.gardener.x = 640;
  world.gardener.y = 420;
  world.message = 'Market day — sell the harvest, fill orders for bonus coins.';
  return { screen: SCREEN_PLAY, best: 96, marketOpen: true, upgradesOpen: false };
}

/** Stage the frost: Winter day 13, the frost has just killed the soft crops. */
function stageFrost(world) {
  for (const c of CROPS) setSeed(world, c.id, 6);
  buyUpgrade(world, 'frostcloth');
  plantAt(world, 0, 'tomato'); plantAt(world, 1, 'pumpkin'); plantAt(world, 2, 'corn'); plantAt(world, 3, 'sunflower');
  plantAt(world, 4, 'potato'); plantAt(world, 5, 'cabbage'); plantAt(world, 6, 'frostberry'); plantAt(world, 7, 'carrot');
  plantAt(world, 8, 'strawberry'); plantAt(world, 9, 'blueberry'); plantAt(world, 10, 'chili'); plantAt(world, 11, 'lettuce');
  plantAt(world, 12, 'potato'); plantAt(world, 13, 'cabbage'); plantAt(world, 14, 'frostberry'); plantAt(world, 15, 'cabbage');
  waterAll(world);
  // Grow to day 12, harvesting nothing: everything soft is still standing.
  for (let d = 0; d < 11; d += 1) { waterAll(world); nextDay(world); }
  // Day 13: the frost arrives (endDay applies it).
  nextDay(world);
  world.gardener.x = 520;
  world.gardener.y = 420;
  world.message = 'FROST CAME — soft crops froze. Hardy crops survived.';
  return { screen: SCREEN_PLAY, best: 150, marketOpen: false, upgradesOpen: false };
}

/**
 * Set `world` to the named scene and return the screen and overlay flags to draw.
 * Any unknown name stages the cover.
 */
export function stageShot(name, world) {
  const staged = stageShotInner(name, world);
  world.gardener.harvestFlash = 0;
  return staged;
}

function stageShotInner(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'market') return stageMarket(world);
  if (name === 'frost') return stageFrost(world);
  return stageCover(world);
}
