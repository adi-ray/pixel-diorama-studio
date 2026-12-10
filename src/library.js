// The prop library: built-in props from the atlas, props drawn with Voxels, painted or carved props, and recipe props.
// Also the stack renderer itself (sprite stacking): every slice rotated, squashed for the camera pitch, lifted one pixel.
import { SQ, clamp01, mkCanvas, loadImage, hashStr } from './util.js';
import { buildRecipe, recipeLabel, RECIPES } from './recipes.js';
import ASSETS from './assets.js';

// ---------------------------------------------------------------- looks per time of day
export const TIMES = {
  day: { tint: [1, 1, 1], top: '#79C4FF', bot: '#E2F4FF', city: '#A8C4E4', win: '#E4F0FB', ink: '#2B2747', glow: 0, stars: 0, halo: '#FFFFFF', scrim: 0.42 },
  sunset: { tint: [1.0, 0.86, 0.82], top: '#46387A', bot: '#FF9C78', city: '#563C6E', win: '#FFC27A', ink: '#24163A', glow: 0.55, stars: 0.25, halo: '#FF9C78', scrim: 0.36 },
  night: { tint: [0.74, 0.77, 0.98], top: '#0E1233', bot: '#3B3068', city: '#1C2048', win: '#8A4C55', ink: '#0A0C22', glow: 1, stars: 1, halo: '#FF7A59', scrim: 0 },
};
export const TEXT = '#FFF4E6';
export const LIGHTLOOK = {
  stall: [['#FF7A59', 16], ['#FF7A59', 16]], vending: [['#DCEBFF', 15], ['#DCEBFF', 8]], konbini: [['#E4F6FF', 22], ['#E4F6FF', 18], ['#E4F6FF', 18]],
  busstop: [['#FFC9DE', 14], ['#FFE27A', 10]], crossing: [['#FF5A5A', 11], ['#FF5A5A', 11]], lamp: [['#FFE3A8', 24]],
  scooter: [['#FFF4C0', 12], ['#FF5A5A', 6]], bicycle: [['#FFF2C2', 9]],
};

export const LIB = {};
export const BUFS = {};
export let EMIS = null;
export const emissiveAtlas = () => EMIS;
function tinted(src, mask, tint) {
  const c = mkCanvas(src.width, src.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0);
  if (tint[0] === 1 && tint[1] === 1 && tint[2] === 1) return c;
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  let m = null;
  if (mask) { const mc = mkCanvas(src.width, src.height), mx = mc.getContext('2d', { willReadFrequently: true }); mx.drawImage(mask, 0, 0); m = mx.getImageData(0, 0, c.width, c.height).data; }
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3] || (m && m[i + 3])) continue;
    p[i] = Math.min(255, p[i] * tint[0]); p[i + 1] = Math.min(255, p[i + 1] * tint[1]); p[i + 2] = Math.min(255, p[i + 2] * tint[2]);
  }
  x.putImageData(d, 0, 0);
  return c;
}
export function timeSources(src, mask) { return { day: tinted(src, mask, TIMES.day.tint), sunset: tinted(src, mask, TIMES.sunset.tint), night: tinted(src, mask, TIMES.night.tint) }; }

let readyPromise = null;
/** Load the built-in props once. Resolves when the library can draw. */
export function ready(data) {
  if (!readyPromise) readyPromise = loadLibrary(data || ASSETS);
  return readyPromise;
}
async function loadLibrary(D) {
  const [atlas, emis] = await Promise.all([loadImage(D.atlas), loadImage(D.emissive)]);
  const src = timeSources(atlas, emis);
  EMIS = emis;
  for (const [id, m] of Object.entries(D.props)) {
    LIB[id] = Object.assign({ id, sx: m.ax, sy: m.ay, src, isBase: id.startsWith('base_') }, m);
  }
}
/** Add a prop from a slice strip: { id, label, canvas, mask?, w, l, n, lights?, looks?, vehicle?, sway? }. */
export function addCustomDef(c) {
  const strip = c.canvas;
  LIB[c.id] = { id: c.id, label: c.label, group: c.group || 'Your props', w: c.w, l: c.l, n: c.n, sx: 0, sy: 0, lights: c.lights || [], looks: c.looks || null,
    src: timeSources(strip, c.mask || null), strip, mask: c.mask || null, custom: true, vehicle: !!c.vehicle, sway: !!c.sway };
  delete BUFS[c.id];
  return LIB[c.id];
}
/** Add a prop drawn with the Voxels API. Returns its id. */
export function registerVoxels(id, label, voxels, opts = {}) {
  const r = voxels.toStrip();
  if (!r) throw new Error('Nothing to draw: the voxels are empty.');
  addCustomDef(Object.assign({ id, label, group: opts.group || 'Your props', vehicle: opts.vehicle, sway: opts.sway }, r));
  return id;
}
const SETTING_KEYS = ['size', 'color', 'color2', 'tall', 'round', 'material', 'autumn', 'snowy', 'glow', 'floors', 'mossy', 'flowers', 'big', 'seed'];
/** Build a prop from a recipe and its settings (cached, so the same settings give the same prop). Returns its id. */
export function recipeProp(recipe, settings = {}) {
  if (!RECIPES[recipe]) throw new Error(`No recipe called "${recipe}"`);
  const clean = {}; for (const k of SETTING_KEYS) if (settings[k] != null && settings[k] !== false) clean[k] = settings[k];
  if (!clean.size) clean.size = 1;
  const id = 'gen_' + recipe + '_' + hashStr(JSON.stringify(clean));
  if (!LIB[id]) {
    const r = buildRecipe(recipe, clean).toStrip();
    addCustomDef(Object.assign({ id, label: recipeLabel(recipe, clean), group: 'Built from words', vehicle: RECIPES[recipe].vehicle, sway: RECIPES[recipe].sway }, r));
    LIB[id].recipe = { recipe, settings: clean };
  }
  return id;
}
/** Every prop that can be placed (bases and internal previews left out). */
export function listProps() { return Object.values(LIB).filter((d) => !d.isBase && !d.id.startsWith('__')); }
export function listGrounds() { return Object.values(LIB).filter((d) => d.isBase); }

// ---------------------------------------------------------------- the stack renderer (sprite stacking)
export function bufFor(def) {
  if (!BUFS[def.id]) {
    const d = Math.ceil(Math.hypot(def.w, def.l)) + 8, bw = d + 10, bh = Math.ceil(d * SQ) + def.n + 14;
    const b = mkCanvas(bw, bh), u = mkCanvas(bw, bh);
    BUFS[def.id] = { bw, bh, cx: Math.floor(bw / 2), cy: bh - Math.ceil((d * SQ) / 2) - 4, b, u, bx: b.getContext('2d'), ux: u.getContext('2d') };
  }
  return BUFS[def.id];
}
// Bottom slice to top: rotate, squash for the camera pitch, lift one pixel per slice. Outline once, around the whole stack.
export function drawStack(def, turn, time, o) {
  const p = bufFor(def), b = p.bx, u = p.ux, src = def.src[time];
  b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, p.bw, p.bh); b.imageSmoothingEnabled = false;
  const wd = 5, grow = !def.isBase && o.bloom != null && o.bloom < 1;
  const front = grow ? def.n * 0.35 + (def.n * 0.65 + wd) * Math.max(0, o.bloom) : 1e9;
  const sway = def.sway ? o.sway || 0 : 0, hop = o.hop || 0;
  let lift = 0;
  for (let z = 0; z < def.n; z++) {
    if (z > 0) { const s = clamp01((front - z) / wd); lift += grow ? s * s * (3 - 2 * s) : 1; }
    const q = z / Math.max(1, def.n - 1), xo = sway ? Math.sin((o.t || 0) * 1.9 - z * 0.11) * sway * q * q : 0;
    b.setTransform(1, 0, 0, 1, p.cx + xo, p.cy - lift - hop);
    b.scale(1, SQ); b.rotate(turn);
    b.drawImage(src, def.sx + z * def.w, def.sy, def.w, def.l, -(def.w - 1) / 2, -(def.l - 1) / 2, def.w, def.l);
  }
  u.setTransform(1, 0, 0, 1, 0, 0); u.globalCompositeOperation = 'source-over'; u.globalAlpha = 1; u.clearRect(0, 0, p.bw, p.bh); u.imageSmoothingEnabled = false;
  u.drawImage(p.b, -1, 0); u.drawImage(p.b, 1, 0); u.drawImage(p.b, 0, -1); u.drawImage(p.b, 0, 1);
  u.globalCompositeOperation = 'source-in'; u.fillStyle = TIMES[time].ink; u.fillRect(0, 0, p.bw, p.bh);
  u.globalCompositeOperation = 'source-over'; u.drawImage(p.b, 0, 0);
  return p;
}