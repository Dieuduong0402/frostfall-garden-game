// Frostfall Garden — static configuration: crops, seasons, pests, upgrades, orders, hybrids.
// Every number here is a real, countable game fact: 12 crops, 4 stages, 4 seasons,
// 6 pests, 8 upgrades, 10 market-order templates, 4 hybrid discoveries.

export const VIEW_W = 1280;
export const VIEW_H = 480;
export const STEP = 1 / 60;
export const BEST_KEY = 'frostfall-garden-best';

export const SEASON_LENGTH_DAYS = 4;
export const YEAR_DAYS = 16;
export const FROST_DAY = 13; // first day of Winter: unprotected, non-hardy crops die
export const START_COINS = 40;

export const SEASONS = [
  { id: 'spring', name: 'SPRING', short: 'SPR', color: '#7ed957', growth: 1.2, sky: ['#8fd4ff', '#dff3ff'], note: 'Fast sprouts' },
  { id: 'summer', name: 'SUMMER', short: 'SUM', color: '#ffb703', growth: 1.3, sky: ['#5fb7f5', '#ffe9a8'], note: 'Fastest growth' },
  { id: 'autumn', name: 'AUTUMN', short: 'AUT', color: '#fb8500', growth: 1.0, sky: ['#f7b733', '#ffe0a3'], note: 'Frost is coming' },
  { id: 'winter', name: 'WINTER', short: 'WIN', color: '#90e0ef', growth: 0.5, sky: ['#a8c6e8', '#eaf3ff'], note: 'Frost kills soft crops' },
];

/** 12 crops. stageCount is always 4: sprout -> young -> mature -> ready. */
export const CROPS = [
  { id: 'tomato', name: 'Tomato', leaf: '#2f9e44', fruit: '#e03131', growDays: 3, seedCost: 3, sell: 6, best: 'summer', hardy: false, family: 'nightshade', shape: 'round' },
  { id: 'carrot', name: 'Carrot', leaf: '#40c057', fruit: '#fd7e14', growDays: 2, seedCost: 2, sell: 4, best: 'spring', hardy: false, family: 'root', shape: 'cone' },
  { id: 'pumpkin', name: 'Pumpkin', leaf: '#2b8a3e', fruit: '#f76707', growDays: 4, seedCost: 4, sell: 9, best: 'autumn', hardy: false, family: 'vine', shape: 'round' },
  { id: 'lettuce', name: 'Lettuce', leaf: '#69db7c', fruit: '#94d82d', growDays: 1, seedCost: 1, sell: 3, best: 'spring', hardy: false, family: 'leaf', shape: 'leaf' },
  { id: 'strawberry', name: 'Strawberry', leaf: '#37b24d', fruit: '#f783ac', growDays: 3, seedCost: 4, sell: 8, best: 'summer', hardy: false, family: 'berry', shape: 'round' },
  { id: 'corn', name: 'Corn', leaf: '#74c69d', fruit: '#ffd43b', growDays: 4, seedCost: 4, sell: 7, best: 'summer', hardy: false, family: 'grain', shape: 'tall' },
  { id: 'potato', name: 'Potato', leaf: '#51cf66', fruit: '#d4a373', growDays: 3, seedCost: 2, sell: 5, best: 'autumn', hardy: true, family: 'root', shape: 'round' },
  { id: 'sunflower', name: 'Sunflower', leaf: '#40c057', fruit: '#fab005', growDays: 3, seedCost: 3, sell: 6, best: 'summer', hardy: false, family: 'flower', shape: 'tall' },
  { id: 'blueberry', name: 'Blueberry', leaf: '#2f9e44', fruit: '#4263eb', growDays: 4, seedCost: 5, sell: 10, best: 'summer', hardy: false, family: 'berry', shape: 'round' },
  { id: 'cabbage', name: 'Cabbage', leaf: '#8ce99a', fruit: '#b2f2bb', growDays: 3, seedCost: 3, sell: 5, best: 'winter', hardy: true, family: 'leaf', shape: 'round' },
  { id: 'chili', name: 'Chili', leaf: '#2b8a3e', fruit: '#c2255c', growDays: 2, seedCost: 2, sell: 5, best: 'summer', hardy: false, family: 'nightshade', shape: 'cone' },
  { id: 'frostberry', name: 'Frostberry', leaf: '#66d9e8', fruit: '#99e9f2', growDays: 4, seedCost: 6, sell: 12, best: 'winter', hardy: true, family: 'berry', shape: 'round' },
];
export const STAGE_COUNT = 4;
export const STAGE_NAMES = ['Sprout', 'Young', 'Mature', 'READY'];

/** 6 seasonal pests. A pest stalls growth and eats health until squashed. */
export const PESTS = [
  { id: 'aphid', name: 'Aphid', color: '#95d5b2', seasons: ['spring'], damage: 15 },
  { id: 'snail', name: 'Snail', color: '#b08968', seasons: ['spring', 'autumn'], damage: 20 },
  { id: 'caterpillar', name: 'Caterpillar', color: '#80b918', seasons: ['summer'], damage: 20 },
  { id: 'beetle', name: 'Beetle', color: '#5c3d2e', seasons: ['summer'], damage: 25 },
  { id: 'slug', name: 'Slug', color: '#6c757d', seasons: ['autumn'], damage: 20 },
  { id: 'frostmite', name: 'Frost Mite', color: '#caf0f8', seasons: ['winter'], damage: 30 },
];

/** 8 tools / upgrades, bought with coins. */
export const UPGRADES = [
  { id: 'gloves', name: 'Gloves', cost: 10, desc: 'Harvest +1 yield' },
  { id: 'can2', name: 'Big Can', cost: 30, desc: 'Water fills a whole bed' },
  { id: 'fertilizer', name: 'Fertilizer', cost: 15, desc: 'Growth +25% on fed plots' },
  { id: 'compost', name: 'Compost', cost: 20, desc: 'Soil stays wet 2x longer' },
  { id: 'scarecrow', name: 'Scarecrow', cost: 25, desc: 'Half as many pests' },
  { id: 'sprinkler', name: 'Sprinkler', cost: 60, desc: 'Auto-waters 1 bed a day' },
  { id: 'frostcloth', name: 'Frost Cloth', cost: 40, desc: 'Protects 4 plots from frost' },
  { id: 'greenhouse', name: 'Greenhouse', cost: 100, desc: 'Winter growth normal, no frost deaths' },
];

/** 10 market-order templates; the market rolls 5 live ones each day with a price swing. */
export const ORDER_TEMPLATES = [
  { crop: 'tomato', qty: 5 }, { crop: 'carrot', qty: 6 }, { crop: 'pumpkin', qty: 3 },
  { crop: 'lettuce', qty: 8 }, { crop: 'strawberry', qty: 4 }, { crop: 'corn', qty: 4 },
  { crop: 'potato', qty: 6 }, { crop: 'sunflower', qty: 4 }, { crop: 'blueberry', qty: 3 },
  { crop: 'chili', qty: 5 },
];

/** 4 hybrid discoveries: plant both parents side by side, harvest the pair when mature. */
export const HYBRIDS = [
  { parents: ['tomato', 'chili'], id: 'firetomato', name: 'Fire Tomato', fruit: '#ff4d00' },
  { parents: ['strawberry', 'blueberry'], id: 'berryburst', name: 'Berryburst', fruit: '#b197fc' },
  { parents: ['carrot', 'potato'], id: 'goldenroot', name: 'Golden Root', fruit: '#ffd43b' },
  { parents: ['sunflower', 'corn'], id: 'sunmaize', name: 'Sunmaize', fruit: '#ffe066' },
];

/** 5 numbered goals shown as a checklist with X/Y. */
export const GOALS = [
  { id: 'harvest', label: 'Harvest crops', target: 20 },
  { id: 'orders', label: 'Fill market orders', target: 5 },
  { id: 'hybrids', label: 'Discover hybrids', target: 2 },
  { id: 'coins', label: 'Earn coins', target: 300 },
  { id: 'frost', label: 'Survive the frost', target: 1 },
];

export const BED_ROWS = 4;
export const BED_COLS = 4;
export const PLOT_COUNT = BED_ROWS * BED_COLS;

/** Garden geometry in the 1280x480 view: 4 full-width beds, 4 plots a bed. */
export const GARDEN = {
  x: 214, y: 140, bedW: 854, bedH: 66, gapX: 10, gapY: 12,
};
export const PLOT = { w: 200, h: 52, gap: 14 };

export function cropById(id) {
  return CROPS.find((c) => c.id === id);
}
export function seasonOfDay(day) {
  return SEASONS[Math.min(3, Math.floor((day - 1) / SEASON_LENGTH_DAYS))];
}
export function daysToFrost(day) {
  return FROST_DAY - day;
}
