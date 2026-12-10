// A tiny 3D pixel canvas. Draw shapes into it with code, then turn it into a sprite-stacked prop.
// Axes: x to the right, y towards the front (the camera at heading 0), z up. Slice 0 sits on the ground.
import { hexRgb, mkCanvas, lightsFrom, rng } from './util.js';

export const COLORS = {
  red: '#D9483B', crimson: '#B5372D', scarlet: '#E0403A', orange: '#FF7A59', coral: '#FF7A59', peach: '#FFB27A', amber: '#F2A03D',
  yellow: '#FFE27A', gold: '#E8B84A', golden: '#E8B84A', lime: '#9BE27F', green: '#4BAE5B', forest: '#2F7A45', olive: '#7A8A3A',
  teal: '#3FB8A8', mint: '#6FD6C1', turquoise: '#3FC7C0', cyan: '#7FD3FF', sky: '#8FD0FF', blue: '#3E6FD0', navy: '#33378A',
  indigo: '#3B3F8F', purple: '#8B5CC9', violet: '#8B5CC9', lavender: '#B9A6E8', lilac: '#C6A8E8', pink: '#FFB7D5', rose: '#E8789B',
  magenta: '#C46C98', brown: '#8E5C3E', chocolate: '#6A432F', tan: '#C99062', beige: '#F4E3C9', cream: '#F4E3C9', white: '#F4F2F8',
  silver: '#B8BDCB', grey: '#8F8A99', gray: '#8F8A99', black: '#2A2838', charcoal: '#3B3A48', stone: '#A49FAE', wood: '#8E5C3E',
  wooden: '#8E5C3E', brick: '#B5523F', metal: '#A7AEC0', steel: '#A7AEC0', glass: '#BFE3F2', snow: '#F2F6FC', leaf: '#4BAE5B',
};
export function toRgb(c) {
  if (Array.isArray(c)) return c;
  if (typeof c === 'string') { const k = c.toLowerCase(); if (COLORS[k]) return hexRgb(COLORS[k]); if (/^#[0-9a-f]{6}$/i.test(c)) return hexRgb(c); }
  return [200, 200, 200];
}
const darker = (c, k) => toRgb(c).map((v) => Math.max(0, Math.min(255, v * k)));

export class Voxels {
  /** @param {number} w width (x) @param {number} l length (y) @param {number} h height (z, slices) */
  constructor(w, l, h) {
    this.w = Math.max(1, w | 0); this.l = Math.max(1, l | 0); this.h = Math.max(1, h | 0);
    const n = this.w * this.l * this.h;
    this.rgb = new Uint8Array(n * 3); this.on = new Uint8Array(n); this.glowing = new Uint8Array(n);
  }
  idx(x, y, z) { return (z * this.l + y) * this.w + x; }
  has(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.l && z < this.h && this.on[this.idx(x, y, z)] === 1; }
  /** Set one voxel. opts.glow lights it at night; opts.erase removes it. */
  set(x, y, z, color, opts = {}) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.l || z >= this.h) return this;
    const k = this.idx(x, y, z);
    if (opts.erase) { this.on[k] = 0; this.glowing[k] = 0; return this; }
    this.on[k] = 1; this.rgb.set(toRgb(color), k * 3); this.glowing[k] = opts.glow ? 1 : 0;
    return this;
  }
  /** Fill every voxel in a bounding box for which test(x, y, z) is true. */
  each(x0, y0, z0, x1, y1, z1, test, color, opts) {
    const xa = Math.max(0, Math.floor(Math.min(x0, x1))), xb = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1)));
    const ya = Math.max(0, Math.floor(Math.min(y0, y1))), yb = Math.min(this.l - 1, Math.ceil(Math.max(y0, y1)));
    const za = Math.max(0, Math.floor(Math.min(z0, z1))), zb = Math.min(this.h - 1, Math.ceil(Math.max(z0, z1)));
    for (let z = za; z <= zb; z++) for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (test(x, y, z)) this.set(x, y, z, typeof color === 'function' ? color(x, y, z) : color, opts);
    return this;
  }
  /** Solid box between two corners (inclusive). */
  box(x0, y0, z0, x1, y1, z1, color, opts) { return this.each(x0, y0, z0, x1, y1, z1, () => true, color, opts); }
  /** Upright cylinder; opts.inner makes it a ring. */
  cylinder(cx, cy, z0, z1, r, color, opts = {}) {
    const ri = opts.inner || 0;
    return this.each(cx - r, cy - r, z0, cx + r, cy + r, z1, (x, y) => { const d = (x - cx) ** 2 + (y - cy) ** 2; return d <= r * r && d >= ri * ri; }, color, opts);
  }
  /** Cylinder lying along x (wheels, logs). */
  cylinderX(cy, cz, x0, x1, r, color, opts = {}) {
    const ri = opts.inner || 0;
    return this.each(x0, cy - r, cz - r, x1, cy + r, cz + r, (x, y, z) => { const d = (y - cy) ** 2 + (z - cz) ** 2; return d <= r * r && d >= ri * ri; }, color, opts);
  }
  /** Cylinder lying along y. */
  cylinderY(cx, cz, y0, y1, r, color, opts = {}) {
    const ri = opts.inner || 0;
    return this.each(cx - r, y0, cz - r, cx + r, y1, cz + r, (x, y, z) => { const d = (x - cx) ** 2 + (z - cz) ** 2; return d <= r * r && d >= ri * ri; }, color, opts);
  }
  /** Upright cone or frustum: radius r0 at z0 to r1 at z1. */
  cone(cx, cy, z0, z1, r0, r1, color, opts) {
    const R = Math.max(r0, r1);
    return this.each(cx - R, cy - R, z0, cx + R, cy + R, z1, (x, y, z) => { const r = r0 + (r1 - r0) * ((z - z0) / Math.max(1, z1 - z0)); return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; }, color, opts);
  }
  /** Ellipsoid (a sphere when the radii match). */
  ellipsoid(cx, cy, cz, rx, ry, rz, color, opts) {
    return this.each(cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz, (x, y, z) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1, color, opts);
  }
  sphere(cx, cy, cz, r, color, opts) { return this.ellipsoid(cx, cy, cz, r, r, r, color, opts); }
  /** A thick line between two points (branches, poles, rails). */
  tube(p0, p1, r, color, opts) {
    const steps = Math.max(2, Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) * 2));
    for (let i = 0; i <= steps; i++) { const t = i / steps, x = p0[0] + (p1[0] - p0[0]) * t, y = p0[1] + (p1[1] - p0[1]) * t, z = p0[2] + (p1[2] - p0[2]) * t; this.box(x - r, y - r, z - r, x + r, y + r, z + r, color, opts); }
    return this;
  }
  /** A leafy clump: a notched ellipsoid with a lit top and a shaded underside. */
  foliage(cx, cy, cz, rx, ry, rz, color, opts = {}) {
    const r = rng(opts.seed || 1), base = toRgb(color), hi = base.map((v) => Math.min(255, v * 1.22 + 14)), lo = base.map((v) => v * 0.7);
    const jit = opts.jitter ?? 0.35;
    const noise = new Map(); const n = (x, y, z) => { const k = x + ',' + y + ',' + z; if (!noise.has(k)) noise.set(k, r()); return noise.get(k); };
    return this.each(cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz,
      (x, y, z) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 + (n(x, y, z) - 0.5) * jit <= 0.95,
      (x, y, z) => (z >= cz + rz * 0.45 && y <= cy ? hi : z < cz - rz * 0.2 || y > cy + ry * 0.4 ? lo : base), opts);
  }
  /** A pitched roof over a rectangle, ridge running along x (axis 'x') or y. Ends are left open for gable walls. */
  gableRoof(x0, y0, x1, y1, z0, height, color, opts = {}) {
    const ov = opts.overhang ?? 1, alongX = (opts.axis || 'x') === 'x';
    const c0 = toRgb(color), c1 = darker(color, 0.82);
    for (let k = 0; k < height; k++) {
      const f = 1 - k / height, z = z0 + k;
      if (alongX) { const cy = (y0 + y1) / 2, half = ((y1 - y0) / 2 + ov) * f; if (half < 0.5) break; this.box(x0 - ov, cy - half, z, x1 + ov, cy + half, z, k % 2 ? c1 : c0); }
      else { const cx = (x0 + x1) / 2, half = ((x1 - x0) / 2 + ov) * f; if (half < 0.5) break; this.box(cx - half, y0 - ov, z, cx + half, y1 + ov, z, k % 2 ? c1 : c0); }
    }
    return this;
  }
  /** A four-sided roof that rises to a point or a short ridge. */
  hipRoof(x0, y0, x1, y1, z0, height, color, opts = {}) {
    const ov = opts.overhang ?? 1, c0 = toRgb(color), c1 = darker(color, 0.82);
    for (let k = 0; k < height; k++) { const f = 1 - k / height, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = ((x1 - x0) / 2 + ov) * f, hy = ((y1 - y0) / 2 + ov) * f; if (hx < 0.5 || hy < 0.5) break; this.box(cx - hx, cy - hy, z0 + k, cx + hx, cy + hy, z0 + k, k % 2 ? c1 : c0); }
    return this;
  }
  /** Remove voxels in a box (windows, doorways, hollows). */
  carve(x0, y0, z0, x1, y1, z1) { return this.box(x0, y0, z0, x1, y1, z1, null, { erase: true }); }
  /** Repaint only voxels that already exist, where test(x, y, z) is true. */
  paint(test, color, opts) { for (let z = 0; z < this.h; z++) for (let y = 0; y < this.l; y++) for (let x = 0; x < this.w; x++) if (this.on[this.idx(x, y, z)] && test(x, y, z)) this.set(x, y, z, typeof color === 'function' ? color(x, y, z) : color, opts); return this; }
  /** Bake simple light from above: lit tops, a darker right side and front, a little shade low down. Glowing voxels stay bright. */
  shade(opts = {}) {
    const top = opts.top ?? 1.12, right = opts.right ?? 0.8, front = opts.front ?? 0.92, ao = opts.ao ?? 0.85;
    const out = this.rgb.slice();
    for (let z = 0; z < this.h; z++) for (let y = 0; y < this.l; y++) for (let x = 0; x < this.w; x++) {
      const k = this.idx(x, y, z); if (!this.on[k] || this.glowing[k]) continue;
      let f = ao + (1 - ao) * (z / Math.max(1, this.h - 1)), warm = 0;
      if (!this.has(x, y, z + 1)) { f *= top; warm = 6; } else if (!this.has(x + 1, y, z)) f *= right; else if (!this.has(x, y + 1, z)) f *= front;
      out[k * 3] = Math.min(255, this.rgb[k * 3] * f + warm); out[k * 3 + 1] = Math.min(255, this.rgb[k * 3 + 1] * f + warm * 0.6); out[k * 3 + 2] = Math.min(255, this.rgb[k * 3 + 2] * (f < 1 ? f + 0.06 : f));
    }
    this.rgb = out;
    return this;
  }
  /** Trim to the filled part and pack slices into a strip: { canvas, mask, w, l, n, lights, looks }. */
  toStrip() {
    let x0 = this.w, x1 = -1, y0 = this.l, y1 = -1, z1 = -1;
    for (let z = 0; z < this.h; z++) for (let y = 0; y < this.l; y++) for (let x = 0; x < this.w; x++) if (this.on[this.idx(x, y, z)]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z1 = Math.max(z1, z); }
    if (x1 < 0) return null;
    const W = x1 - x0 + 1, L = y1 - y0 + 1, H = z1 + 1;
    const strip = mkCanvas(W * H, L), mask = mkCanvas(W * H, L), si = strip.getContext('2d').createImageData(W * H, L), mi = mask.getContext('2d').createImageData(W * H, L), pts = [];
    for (let z = 0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = this.idx(x, y, z); if (!this.on[k]) continue;
      const o = ((y - y0) * W * H + z * W + (x - x0)) * 4;
      si.data[o] = this.rgb[k * 3]; si.data[o + 1] = this.rgb[k * 3 + 1]; si.data[o + 2] = this.rgb[k * 3 + 2]; si.data[o + 3] = 255;
      if (this.glowing[k]) { mi.data.set([255, 255, 255, 255], o); pts.push([x - x0, y - y0, z, this.rgb[k * 3], this.rgb[k * 3 + 1], this.rgb[k * 3 + 2]]); }
    }
    strip.getContext('2d').putImageData(si, 0, 0); mask.getContext('2d').putImageData(mi, 0, 0);
    const { lights, looks } = lightsFrom(pts, W, L);
    return { canvas: strip, mask: pts.length ? mask : null, w: W, l: L, n: H, lights, looks };
  }
}
