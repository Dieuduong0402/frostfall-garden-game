// The garden's state and rules: planting, watering, harvesting, days, seasons, frost,
// pests, market orders, hybrid breeding, upgrades and the numbered goals.
// Everything the renderer draws and the input acts on lives here, in plain data.
import {
  BED_COLS, BED_ROWS, CROPS, FROST_DAY, GOALS, HYBRIDS, ORDER_TEMPLATES,
  PESTS, PLOT_COUNT, SEASONS, START_COINS, UPGRADES, cropById,
  daysToFrost, seasonOfDay,
} from './config.js';
import { createRandom } from './random.js';
import { dailyGrowth, frostKills, hybridOf, resolveCrop, stageOf } from './crops.js';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;
export const EVENT_FROST = 2;

const MOISTURE_DECAY = 25;
const MOISTURE_DECAY_COMPOST = 12;

/** A fresh garden: 16 empty plots, starter seeds, 40 coins, Spring day 1. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const state = {
    rng,
    day: 1,
    coins: START_COINS,
    earned: 0,
    seeds: { tomato: 6, carrot: 6, lettuce: 6, potato: 4, pumpkin: 2, chili: 2 },
    harvest: {},
    hybridSeeds: {},
    hybridsFound: [],
    plots: [],
    orders: [],
    marketSwing: 1.0,
    upgrades: {},
    tool: 'plant',
    selectedSeed: 'tomato',
    gardener: { x: 640, y: 430, dir: 1, watering: 0, harvestFlash: 0 },
    message: 'Plant seeds, water them, harvest before the frost!',
    messageTimer: 0,
    goals: { harvest: 0, orders: 0, hybrids: 0, coins: 0, frost: 0 },
    frostLosses: 0,
    frostDone: false,
    over: false,
    overReason: '',
    log: [],
    stats: { planted: 0, watered: 0, harvested: 0, pestsSquashed: 0 },
  };
  for (let i = 0; i < PLOT_COUNT; i += 1) {
    state.plots.push({ crop: null, growth: 0, moisture: 55, pest: null, health: 100, fed: false, wilted: false });
  }
  rollOrders(state);
  return state;
}

export function season(state) {
  return seasonOfDay(state.day);
}

export function frostCountdown(state) {
  const left = daysToFrost(state.day);
  if (state.day >= FROST_DAY) return state.frostDone ? 'FROST HAS COME' : 'FROST TONIGHT';
  return `FROST IN ${left} DAY${left === 1 ? '' : 'S'}`;
}

function say(state, text) {
  state.message = text;
  state.messageTimer = 5;
}

function rollOrders(state) {
  const rng = state.rng;
  const picks = [...ORDER_TEMPLATES];
  state.orders = [];
  for (let i = 0; i < 5; i += 1) {
    const t = picks.splice(Math.floor(rng.next() * picks.length), 1)[0];
    const crop = cropById(t.crop);
    const bonus = 1.2 + rng.next() * 0.5;
    state.orders.push({
      id: `o${state.day}-${i}`, crop: t.crop, qty: t.qty,
      pay: Math.round(t.qty * crop.sell * bonus),
    });
  }
  state.marketSwing = 0.8 + rng.next() * 0.5;
}

/** Plot index from bed row/col; beds are 4x4 in reading order. */
export function plotIndex(row, col) {
  return row * BED_COLS + col;
}

export function plotOf(state, index) {
  return state.plots[index];
}

export function seedCount(state, cropId) {
  return state.seeds[cropId] ?? 0;
}

export function harvestCount(state, cropId) {
  return state.harvest[cropId] ?? 0;
}

export function totalHarvest(state) {
  return Object.values(state.harvest).reduce((a, b) => a + b, 0);
}

export function hasUpgrade(state, id) {
  return !!state.upgrades[id];
}

export function goalProgress(state, goalId) {
  switch (goalId) {
    case 'harvest': return state.goals.harvest;
    case 'orders': return state.goals.orders;
    case 'hybrids': return state.goals.hybrids;
    case 'coins': return state.goals.coins;
    case 'frost': return state.goals.frost;
    default: return 0;
  }
}

export function goalsDone(state) {
  return GOALS.filter((g) => goalProgress(state, g.id) >= g.target).length;
}

/** Plant the selected seed on an empty plot. Returns true when planted. */
export function plantSeed(state, index) {
  const plot = state.plots[index];
  if (!plot || plot.crop) return false;
  const id = state.selectedSeed;
  if ((state.seeds[id] ?? 0) <= 0) {
    say(state, `No ${resolveCrop(id).name} seeds left — buy more at the market (M).`);
    return false;
  }
  state.seeds[id] -= 1;
  plot.crop = id;
  plot.growth = 0;
  plot.health = 100;
  plot.wilted = false;
  plot.fed = false;
  state.stats.planted += 1;
  say(state, `Planted ${resolveCrop(id).name}. Water it!`);
  return true;
}

/** Water a plot (or the whole bed with the Big Can). Returns true when watered. */
export function waterPlot(state, index) {
  const plot = state.plots[index];
  if (!plot || !plot.crop) return false;
  const targets = hasUpgrade(state, 'can2')
    ? state.plots.slice(Math.floor(index / BED_COLS) * BED_COLS, Math.floor(index / BED_COLS) * BED_COLS + BED_COLS)
    : [plot];
  for (const p of targets) {
    if (p.crop) p.moisture = 100;
  }
  state.gardener.watering = 0.6;
  state.stats.watered += 1;
  say(state, hasUpgrade(state, 'can2') ? 'Watered the whole bed!' : 'Watered. Soil stays wet into tomorrow.');
  return true;
}

/** Harvest a ready plot. Yields 1, or 2 with Gloves. May discover a hybrid. */
export function harvestPlot(state, index) {
  const plot = state.plots[index];
  if (!plot || !plot.crop || stageOf(plot.growth) < 3 || plot.wilted) return false;
  const crop = resolveCrop(plot.crop);
  let yieldN = hasUpgrade(state, 'gloves') ? 2 : 1;
  state.harvest[plot.crop] = (state.harvest[plot.crop] ?? 0) + yieldN;
  state.goals.harvest += yieldN;
  state.stats.harvested += yieldN;
  state.gardener.harvestFlash = 0.6;
  checkHybrid(state, index);
  plot.crop = null;
  plot.growth = 0;
  plot.health = 100;
  plot.fed = false;
  say(state, `Harvested ${yieldN}x ${crop.name}! Sell it at the market (M).`);
  return true;
}

/** Two mature neighbours of a hybrid pair yield a hybrid seed on harvest. */
function checkHybrid(state, index) {
  const plot = state.plots[index];
  if (!plot.crop) return;
  const row = Math.floor(index / BED_COLS);
  const col = index % BED_COLS;
  const neighbours = [];
  if (col + 1 < BED_COLS) neighbours.push(index + 1);
  if (col - 1 >= 0) neighbours.push(index - 1);
  if (row + 1 < BED_ROWS) neighbours.push(index + BED_COLS);
  if (row - 1 >= 0) neighbours.push(index - BED_COLS);
  for (const n of neighbours) {
    const other = state.plots[n];
    if (!other.crop || stageOf(other.growth) < 2) continue;
    const h = hybridOf(plot.crop, other.crop);
    if (!h) continue;
    if (state.hybridsFound.includes(h.id)) {
      state.hybridSeeds[h.id] = (state.hybridSeeds[h.id] ?? 0) + 1;
      state.seeds[h.id] = (state.seeds[h.id] ?? 0) + 1;
      say(state, `Another ${h.name} seed! Cross-breeding works.`);
      return;
    }
    state.hybridsFound.push(h.id);
    state.hybridSeeds[h.id] = 1;
    state.seeds[h.id] = (state.seeds[h.id] ?? 0) + 1;
    state.goals.hybrids += 1;
    say(state, `NEW HYBRID discovered: ${h.name}! It is in your seed pouch.`);
    return;
  }
}

/** Squash the pest on a plot. */
export function squashPest(state, index) {
  const plot = state.plots[index];
  if (!plot || !plot.pest) return false;
  const pest = PESTS.find((p) => p.id === plot.pest);
  plot.pest = null;
  plot.health = Math.min(100, plot.health + 10);
  state.stats.pestsSquashed += 1;
  say(state, `Squashed a ${pest.name}. The ${plot.crop ? resolveCrop(plot.crop).name : 'bed'} is safe.`);
  return true;
}

/** Buy seeds at the market price. */
export function buySeeds(state, cropId, qty = 1) {
  const crop = resolveCrop(cropId);
  if (!crop || crop.seedCost <= 0 || !Number.isInteger(qty) || qty <= 0) return false;
  const cost = crop.seedCost * qty;
  if (state.coins < cost) {
    say(state, `Need ${cost} coins for ${qty}x ${crop.name} seeds.`);
    return false;
  }
  state.coins -= cost;
  state.seeds[cropId] = (state.seeds[cropId] ?? 0) + qty;
  say(state, `Bought ${qty}x ${crop.name} seeds for ${cost} coins.`);
  return true;
}

/** Sell harvested crops at today's market swing. */
export function sellHarvest(state, cropId) {
  const n = state.harvest[cropId] ?? 0;
  if (n <= 0) return false;
  const crop = resolveCrop(cropId);
  const pay = n * Math.max(1, Math.round(crop.sell * state.marketSwing));
  state.harvest[cropId] = 0;
  state.coins += pay;
  state.earned += pay;
  state.goals.coins = state.earned;
  say(state, `Sold ${n}x ${crop.name} for ${pay} coins.`);
  return true;
}

/** Deliver a market order from the harvest inventory. */
export function fillOrder(state, orderId) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return false;
  if ((state.harvest[order.crop] ?? 0) < order.qty) {
    say(state, `Order needs ${order.qty}x ${resolveCrop(order.crop).name} — you have ${state.harvest[order.crop] ?? 0}.`);
    return false;
  }
  state.harvest[order.crop] -= order.qty;
  state.coins += order.pay;
  state.earned += order.pay;
  state.goals.coins = state.earned;
  state.goals.orders += 1;
  state.orders = state.orders.filter((o) => o.id !== orderId);
  say(state, `Order filled! +${order.pay} coins.`);
  return true;
}

/** Buy an upgrade once. */
export function buyUpgrade(state, id) {
  const up = UPGRADES.find((u) => u.id === id);
  if (!up || state.upgrades[id]) return false;
  if (state.coins < up.cost) {
    say(state, `Need ${up.cost} coins for ${up.name}.`);
    return false;
  }
  state.coins -= up.cost;
  state.upgrades[id] = true;
  say(state, `Bought ${up.name}: ${up.desc}.`);
  return true;
}

/** Feed a plot with fertilizer: +25% growth tomorrow. */
export function feedPlot(state, index) {
  const plot = state.plots[index];
  if (!plot || !plot.crop || plot.fed) return false;
  if (!hasUpgrade(state, 'fertilizer')) return false;
  plot.fed = true;
  say(state, 'Fertilized — this crop grows 25% faster.');
  return true;
}

function spawnPests(state) {
  const season = seasonOfDay(state.day);
  const pool = PESTS.filter((p) => p.seasons.includes(season.id));
  if (pool.length === 0) return;
  let chance = 0.35;
  if (hasUpgrade(state, 'scarecrow')) chance *= 0.5;
  for (const plot of state.plots) {
    if (plot.crop && !plot.pest && state.rng.chance(chance / 4)) {
      plot.pest = state.rng.pick(pool).id;
    }
  }
}

function applyFrost(state) {
  const clothPlots = hasUpgrade(state, 'frostcloth') ? 4 : 0;
  let protectedLeft = clothPlots;
  let losses = 0;
  for (const plot of state.plots) {
    if (!plot.crop || plot.wilted) continue;
    const crop = resolveCrop(plot.crop);
    const prot = protectedLeft > 0;
    if (prot) protectedLeft -= 1;
    if (frostKills(crop, prot, hasUpgrade(state, 'greenhouse'))) {
      plot.wilted = true;
      plot.crop = null;
      plot.growth = 0;
      losses += 1;
    }
  }
  state.frostLosses += losses;
  state.frostDone = true;
  if (losses === 0) {
    state.goals.frost = 1;
    say(state, 'FROST CAME — and nothing died! Every crop survived.');
  } else {
    say(state, `FROST CAME — ${losses} crops froze. Hardy crops survived.`);
  }
  return losses;
}

/**
 * End the day: crops grow, soil dries, pests bite, the market moves, the season may
 * turn, and on day 13 the frost arrives. Returns EVENT_FROST when the frost hit.
 */
export function endDay(state) {
  if (state.over) return EVENT_NONE;
  const season = seasonOfDay(state.day);
  let event = EVENT_NONE;
  for (const plot of state.plots) {
    if (!plot.crop || plot.wilted) {
      plot.moisture = Math.max(0, plot.moisture - (hasUpgrade(state, 'compost') ? MOISTURE_DECAY_COMPOST : MOISTURE_DECAY));
      continue;
    }
    const crop = resolveCrop(plot.crop);
    if (plot.pest) {
      const pest = PESTS.find((p) => p.id === plot.pest);
      plot.health -= pest.damage;
      if (plot.health <= 0) {
        plot.wilted = true;
        plot.crop = null;
        plot.growth = 0;
        plot.pest = null;
        continue;
      }
    } else {
      plot.growth = Math.min(1, plot.growth + dailyGrowth(crop, season, plot.moisture, plot.fed));
    }
    plot.moisture = Math.max(0, plot.moisture - (hasUpgrade(state, 'compost') ? MOISTURE_DECAY_COMPOST : MOISTURE_DECAY));
    plot.fed = false;
  }
  // Sprinkler waters one bed each morning.
  if (hasUpgrade(state, 'sprinkler')) {
    const bed = (state.day - 1) % BED_ROWS;
    for (let c = 0; c < BED_COLS; c += 1) {
      const plot = state.plots[plotIndex(bed, c)];
      if (plot.crop) plot.moisture = 100;
    }
  }
  state.day += 1;
  if (state.day === FROST_DAY) {
    applyFrost(state);
    event = EVENT_FROST;
  }
  if (state.day > 16) {
    state.over = true;
    state.overReason = `Winter ends. You earned ${state.earned} coins, harvested ${state.goals.harvest} crops, filled ${state.goals.orders} orders and found ${state.goals.hybrids} hybrids.`;
    return EVENT_OVER;
  }
  const nextSeason = seasonOfDay(state.day);
  if (event === EVENT_FROST) {
    // Keep the frost message: the season-change note must not overwrite it.
  } else if (nextSeason.id !== season.id) {
    say(state, `${nextSeason.name} begins — ${nextSeason.note}. Growth x${nextSeason.growth}.`);
  } else {
    say(state, `Day ${state.day} — ${nextSeason.name}. ${frostCountdown(state)}.`);
  }
  spawnPests(state);
  rollOrders(state);
  return event;
}

/** Clear a wilted plot so it can be planted again. */
export function clearPlot(state, index) {
  const plot = state.plots[index];
  if (!plot) return false;
  plot.wilted = false;
  plot.crop = null;
  plot.growth = 0;
  plot.pest = null;
  plot.health = 100;
  return true;
}

/** Final score shown on the game-over screen. */
export function finalScore(state) {
  return state.earned + state.goals.harvest * 2 + state.goals.orders * 10 + state.goals.hybrids * 25 + goalsDone(state) * 15;
}

export { SEASONS };
