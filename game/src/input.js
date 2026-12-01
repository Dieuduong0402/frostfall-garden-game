// Keyboard and mouse input: the gardener walks with arrows/WASD, acts with Space,
// picks seeds with 1-0, switches tools with keys, ends the day with N, pauses with P.
import { CROPS } from './config.js';

export const ACTION_NONE = 0;
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_END_DAY = 4;
export const ACTION_MARKET = 8;
export const ACTION_UPGRADES = 16;
export const ACTION_RESTART = 32;

const SEED_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouse = { x: -1, y: -1, clicked: false, clickX: -1, clickY: -1 };
  let seedKey = -1;
  let toolKey = '';

  function onKeyDown(e) {
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    if (e.key === ' ' || e.key === 'Enter') { actions |= ACTION_CONFIRM; e.preventDefault(); }
    if (e.key.toLowerCase() === 'p' || e.key === 'Escape') actions |= ACTION_PAUSE;
    if (e.key.toLowerCase() === 'n') actions |= ACTION_END_DAY;
    if (e.key.toLowerCase() === 'm') actions |= ACTION_MARKET;
    if (e.key.toLowerCase() === 'u') actions |= ACTION_UPGRADES;
    if (e.key.toLowerCase() === 'r') actions |= ACTION_RESTART;
    if (e.key.toLowerCase() === 'w') toolKey = 'water';
    if (e.key.toLowerCase() === 'h') toolKey = 'harvest';
    if (e.key.toLowerCase() === 'e') toolKey = 'plant';
    const si = SEED_KEYS.indexOf(e.key);
    if (si >= 0 && si < CROPS.length) seedKey = si;
  }
  function onKeyUp(e) {
    keys.delete(e.key.toLowerCase());
  }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  }
  function onClick(e) {
    const r = canvas.getBoundingClientRect();
    mouse.clickX = e.clientX - r.left;
    mouse.clickY = e.clientY - r.top;
    mouse.clicked = true;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  return {
    /** -1/0/1 horizontal walk direction from arrows or A/D. */
    direction() {
      let d = 0;
      if (keys.has('arrowleft') || keys.has('a')) d -= 1;
      if (keys.has('arrowright') || keys.has('d')) d += 1;
      return d;
    },
    /** -1/0/1 vertical walk direction from up/down arrows (W is the water tool). */
    vertical() {
      let d = 0;
      if (keys.has('arrowup')) d -= 1;
      if (keys.has('arrowdown')) d += 1;
      return d;
    },
    takeActions() {
      const a = actions;
      actions = ACTION_NONE;
      return a;
    },
    takeSeedKey() {
      const s = seedKey;
      seedKey = -1;
      return s;
    },
    takeToolKey() {
      const t = toolKey;
      toolKey = '';
      return t;
    },
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.clickX, y: mouse.clickY };
    },
    mouse() {
      return { x: mouse.x, y: mouse.y };
    },
  };
}
