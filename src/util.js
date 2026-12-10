// Small shared helpers.
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const clamp01 = (x) => clamp(x, 0, 1);
export const lerp = (a, b, p) => a + (b - a) * p;
export const seg = (t, a, b) => clamp01((t - a) / (b - a));
export const eo = (x) => 1 - Math.pow(1 - clamp01(x), 3);
export const eob = (x, s = 1.6) => { x = clamp01(x); const c = s + 1; return 1 + c * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
export const rad = (d) => (d * Math.PI) / 180;
export const SQ = 0.75;
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
export function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
export function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function rgbHex(c) { return '#' + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
export function rgba(h, a) { const c = hexRgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, a).toFixed(3)})`; }
export function mixHex(a, b, p) { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * p)); }
export function shadeHex(h, k) { return rgbHex(hexRgb(h).map((v) => v * k)); }
export function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
export function shuffle(r, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
export async function loadImage(src) { const im = new Image(); im.src = src; await im.decode(); return im; }
export function canvasBlob(c, type = 'image/png') { return new Promise((res) => c.toBlob(res, type)); }
export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
export const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
// Light points from glowing voxels: up to three clusters, each with a centre, a colour and a radius.
export function lightsFrom(points, W, L) {
  const clusters = [];
  for (const p of points) {
    const c = clusters.find((q) => Math.hypot(q.sx / q.k - p[0], q.sy / q.k - p[1]) < 6);
    if (c) { c.sx += p[0]; c.sy += p[1]; c.sz += p[2]; c.r += p[3]; c.g += p[4]; c.b += p[5]; c.k++; }
    else clusters.push({ sx: p[0], sy: p[1], sz: p[2], r: p[3], g: p[4], b: p[5], k: 1 });
  }
  clusters.sort((a, b) => b.k - a.k);
  const top = clusters.slice(0, 3);
  return {
    lights: top.map((c) => [+(c.sx / c.k - (W - 1) / 2).toFixed(2), +(c.sy / c.k - (L - 1) / 2).toFixed(2), +(c.sz / c.k).toFixed(2)]),
    looks: top.map((c) => [rgbHex([c.r / c.k, c.g / c.k, c.b / c.k]), Math.round(clamp(6 + Math.sqrt(c.k) * 2, 8, 22))]),
  };
}
