// Crop growth rules: how a planted seed moves through its 4 stages, what a season does
// to it, and when two neighbours cross into a named hybrid.
import { CROPS, HYBRIDS, STAGE_COUNT, cropById } from './config.js';

/** Stage index (0..3) from growth progress 0..1. Stage 3 is harvest-ready. */
export function stageOf(growth) {
  if (growth >= 1) return 3;
  return Math.min(3, Math.floor(growth * STAGE_COUNT));
}

/** One day of growth for a plot, as a fraction of the full cycle. */
export function dailyGrowth(crop, season, moisture, hasFertilizer) {
  let rate = 1 / crop.growDays;
  rate *= season.growth;
  if (crop.best === season.id) rate *= 1.25;
  if (moisture < 30) rate *= 0.4;
  else if (moisture >= 70) rate *= 1.15;
  if (hasFertilizer) rate *= 1.25;
  return rate;
}

/** Coins a crop sells for today, after the market swing. */
export function sellPrice(crop, marketSwing) {
  return Math.max(1, Math.round(crop.sell * marketSwing));
}

/** The hybrid two adjacent mature crops make, or null. */
export function hybridOf(cropA, cropB) {
  for (const h of HYBRIDS) {
    const [a, b] = h.parents;
    if ((cropA === a && cropB === b) || (cropA === b && cropB === a)) return h;
  }
  return null;
}

/** A hybrid's seed behaves like a crop: same 3-day cycle, high sell price. */
export function hybridCropDef(hybrid) {
  return {
    id: hybrid.id, name: hybrid.name, leaf: '#2f9e44', fruit: hybrid.fruit,
    growDays: 3, seedCost: 0, sell: 15, best: 'summer', hardy: false,
    family: 'hybrid', shape: 'round',
  };
}

/** Every plantable thing: the 12 crops plus any hybrid already discovered. */
export function plantableList(discoveredHybridIds) {
  const list = [...CROPS];
  for (const h of HYBRIDS) {
    if (discoveredHybridIds.includes(h.id)) list.push(hybridCropDef(h));
  }
  return list;
}

/** Resolve an id to a crop definition, hybrids included. */
export function resolveCrop(id) {
  const base = cropById(id);
  if (base) return base;
  const h = HYBRIDS.find((x) => x.id === id);
  return h ? hybridCropDef(h) : null;
}

/** Frost kills a planted crop unless it is hardy or protected (cloth / greenhouse). */
export function frostKills(crop, protectedPlot, hasGreenhouse) {
  if (hasGreenhouse) return false;
  if (crop.hardy) return false;
  return !protectedPlot;
}
