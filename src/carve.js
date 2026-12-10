// Four views to a prop: the visual hull, as in the sprite-stacking skill's method (top, side, front, back in one row).
import { mkCanvas, clamp } from './util.js';

export function carveSegments(img) {
  const c = mkCanvas(img.width, img.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  const W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data;
  const at = (i, j) => (j * W + i) * 4;
  const corners = [at(0, 0), at(W - 1, 0), at(0, H - 1), at(W - 1, H - 1)];
  const transparentBg = corners.some((k) => d[k + 3] < 20);
  const bg = [d[corners[0]], d[corners[0] + 1], d[corners[0] + 2]];
  const fg = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = at(i, j);
    if (d[k + 3] < 40) continue;
    if (!transparentBg && Math.max(Math.abs(d[k] - bg[0]), Math.abs(d[k + 1] - bg[1]), Math.abs(d[k + 2] - bg[2])) <= 28) continue;
    fg[j * W + i] = 1;
  }
  const colHas = new Uint8Array(W);
  for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) if (fg[j * W + i]) { colHas[i] = 1; break; }
  let runs = [];
  for (let i = 0; i < W;) { if (!colHas[i]) { i++; continue; } let e = i; while (e + 1 < W && colHas[e + 1]) e++; runs.push([i, e]); i = e + 1; }
  while (runs.length > 4) { let best = 1, gap = 1e9; for (let k = 1; k < runs.length; k++) { const g = runs[k][0] - runs[k - 1][1]; if (g < gap) { gap = g; best = k; } } runs[best - 1] = [runs[best - 1][0], runs[best][1]]; runs.splice(best, 1); }
  if (runs.length < 4) throw new Error(`Found ${runs.length} drawing${runs.length === 1 ? '' : 's'} side by side. Put all four views in one row with a clear gap between them.`);
  const segs = runs.map(([a, b]) => { let top = H, bot = -1; for (let j = 0; j < H; j++) for (let i = a; i <= b; i++) if (fg[j * W + i]) { if (j < top) top = j; if (j > bot) bot = j; } return { x: a, y: top, w: b - a + 1, h: bot - top + 1 }; });
  // pixel size: the most common horizontal run of one colour
  const hist = {};
  for (const s of segs) for (let j = s.y; j < s.y + s.h; j += Math.max(1, Math.floor(s.h / 24))) {
    let run = 0, prev = -1;
    for (let i = s.x; i <= s.x + s.w; i++) {
      const k = at(Math.min(i, W - 1), j), v = i <= s.x + s.w - 1 && fg[j * W + i] ? (d[k] << 16) | (d[k + 1] << 8) | d[k + 2] : -2;
      if (v === prev) run++; else { if (prev >= 0 && run) hist[run] = (hist[run] || 0) + 1; run = 1; prev = v; }
    }
  }
  let px = 1, best = 0; for (const [k, v] of Object.entries(hist)) if (v > best) { best = v; px = +k; }
  return { src: { d, W, H, fg }, segs, px, transparentBg, bg };
}
export function sampleView(src, s, cols, rows) {
  const out = { w: cols, h: rows, fg: new Uint8Array(cols * rows), rgb: new Uint8Array(cols * rows * 3) };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const sx = Math.min(src.W - 1, Math.floor(s.x + (i + 0.5) * (s.w / cols))), sy = Math.min(src.H - 1, Math.floor(s.y + (j + 0.5) * (s.h / rows)));
    const k = sy * src.W + sx; if (!src.fg[k]) continue;
    out.fg[j * cols + i] = 1; out.rgb.set([src.d[k * 4], src.d[k * 4 + 1], src.d[k * 4 + 2]], (j * cols + i) * 3);
  }
  return out;
}
export function stripOutline(v) {
  const dark = (k) => 0.299 * v.rgb[k * 3] + 0.587 * v.rgb[k * 3 + 1] + 0.114 * v.rgb[k * 3 + 2] < 70;
  const kill = [];
  for (let j = 0; j < v.h; j++) for (let i = 0; i < v.w; i++) {
    const k = j * v.w + i; if (!v.fg[k] || !dark(k)) continue;
    const edge = i === 0 || j === 0 || i === v.w - 1 || j === v.h - 1 || !v.fg[k - 1] || !v.fg[k + 1] || !v.fg[k - v.w] || !v.fg[k + v.w];
    if (edge) kill.push(k);
  }
  kill.forEach((k) => { v.fg[k] = 0; });
  return v;
}
/** Carve the visual hull of four views. o: { slices, round, sideRight, outline }. */
export function carveVolume(segInfo, o) {
  const { src, segs } = segInfo, sideS = segs[1];
  const p = sideS.h / o.slices;
  const nat = (s) => [Math.max(1, Math.round(s.w / p)), Math.max(1, Math.round(s.h / p))];
  let [Wt, Lt] = nat(segs[0]); const H = o.slices;
  if (Wt > 128 || Lt > 128) throw new Error('That drawing is very wide for its height. Lower the width of your drawing or raise the height slider.');
  const top = sampleView(src, segs[0], Wt, Lt), side = sampleView(src, segs[1], Lt, H), front = sampleView(src, segs[2], Wt, H), back = sampleView(src, segs[3], Wt, H);
  if (o.outline) [top, side, front, back].forEach(stripOutline);
  const W = Wt, L = Lt, occ = new Uint8Array(W * L * H), idx = (x, y, z) => (z * L + y) * W + x;
  const scol = (y) => (o.sideRight ? y : L - 1 - y);
  for (let z = 0; z < H; z++) {
    const row = H - 1 - z;
    let fx0 = W, fx1 = -1, sy0 = L, sy1 = -1;
    if (o.round) {
      for (let x = 0; x < W; x++) if (front.fg[row * W + x]) { fx0 = Math.min(fx0, x); fx1 = Math.max(fx1, x); }
      for (let y = 0; y < L; y++) if (side.fg[row * L + scol(y)]) { sy0 = Math.min(sy0, y); sy1 = Math.max(sy1, y); }
    }
    for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) {
      if (!top.fg[y * W + x] || !side.fg[row * L + scol(y)] || !front.fg[row * W + x] || !back.fg[row * W + (W - 1 - x)]) continue;
      if (o.round && fx1 >= fx0 && sy1 >= sy0) {
        const cxr = (fx0 + fx1) / 2, rx = (fx1 - fx0 + 1) / 2, cyr = (sy0 + sy1) / 2, ry = (sy1 - sy0 + 1) / 2;
        if (((x - cxr) / rx) ** 2 + ((y - cyr) / ry) ** 2 > 1.15) continue;
      }
      occ[idx(x, y, z)] = 1;
    }
  }
  // trim empty rows and slices (a stripped outline leaves them) so the prop stands on the ground
  let x0 = W, x1 = -1, y0 = L, y1 = -1, z0 = H, z1 = -1;
  for (let z = 0; z < H; z++) for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) if (occ[idx(x, y, z)]) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  if (x1 < 0) throw new Error('Nothing was left after carving. Check the order: top, side, front, back, and that the side view uses the same height as the front.');
  const W2 = x1 - x0 + 1, L2 = y1 - y0 + 1, H2 = z1 - z0 + 1;
  const strip = mkCanvas(W2 * H2, L2), sx = strip.getContext('2d'), img = sx.createImageData(W2 * H2, L2), q = img.data;
  const has = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < W && y < L && z < H && occ[idx(x, y, z)];
  let count = 0;
  for (let z = 0; z < H; z++) for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) {
    if (!occ[idx(x, y, z)]) continue;
    count++;
    const row = H - 1 - z; let c, k = 1;
    const upOpen = !has(x, y, z + 1);
    if (upOpen) { c = top.rgb.subarray((y * W + x) * 3, (y * W + x) * 3 + 3); k = 1.1; }
    else if (!has(x, y + 1, z)) c = front.rgb.subarray((row * W + x) * 3, (row * W + x) * 3 + 3);
    else if (!has(x, y - 1, z)) { c = back.rgb.subarray((row * W + (W - 1 - x)) * 3, (row * W + (W - 1 - x)) * 3 + 3); k = 0.8; }
    else if (!has(x - 1, y, z) || !has(x + 1, y, z)) { c = side.rgb.subarray((row * L + scol(y)) * 3, (row * L + scol(y)) * 3 + 3); k = !has(x + 1, y, z) ? 0.82 : 1.0; }
    else c = top.rgb.subarray((y * W + x) * 3, (y * W + x) * 3 + 3);
    if (c[0] + c[1] + c[2] === 0 && !upOpen) c = front.rgb.subarray((row * W + x) * 3, (row * W + x) * 3 + 3);
    const o4 = ((y - y0) * W2 * H2 + (z - z0) * W2 + (x - x0)) * 4;
    q[o4] = Math.min(255, c[0] * k); q[o4 + 1] = Math.min(255, c[1] * k); q[o4 + 2] = Math.min(255, c[2] * (k < 1 ? k + 0.08 : k)); q[o4 + 3] = 255;
  }
  if (!count) throw new Error('Nothing was left after carving. Check the order: top, side, front, back, and that the side view uses the same height as the front.');
  sx.putImageData(img, 0, 0);
  return { canvas: strip, w: W2, l: L2, n: H2, views: [top, side, front, back] };
}
export function viewThumb(v, canvas) {
  const s = Math.max(v.w, v.h), c = canvas; c.width = s; c.height = s;
  const x = c.getContext('2d'), im = x.createImageData(s, s), ox = Math.floor((s - v.w) / 2), oy = Math.floor((s - v.h) / 2);
  for (let j = 0; j < v.h; j++) for (let i = 0; i < v.w; i++) { const k = j * v.w + i; if (!v.fg[k]) continue; const o4 = ((j + oy) * s + i + ox) * 4; im.data.set([v.rgb[k * 3], v.rgb[k * 3 + 1], v.rgb[k * 3 + 2], 255], o4); }
  x.putImageData(im, 0, 0);
}
export function sampleSheet() {
  // a little shop with a gable roof, drawn at 1 px per art pixel, outlined, then blown up 8x like a real drawing
  const Wd = 16, Ld = 12, Hd = 16, ink = '#221E45', wall = '#F4E3C9', roof = '#FF7A59', roofD = '#D9573C', door = '#5B3A2E', win = '#FFE27A', trim = '#6FD6C1';
  const views = [];
  const v = (w, h, paint) => { const c = mkCanvas(w + 2, h + 2), x = c.getContext('2d'); x.fillStyle = ink; paint(x, (col, i, j, ww = 1, hh = 1) => { x.fillStyle = col; x.fillRect(i + 1, j + 1, ww, hh); }); return c; };
  views.push(v(Wd, Ld, (x, P) => { P(roof, 0, 0, Wd, Ld); P(roofD, 0, 6, Wd, 6); P('#8E3B2C', 0, 5, Wd, 2); }));
  views.push(v(Ld, Hd, (x, P) => { P(wall, 0, 7, Ld, 9); for (let j = 0; j < 7; j++) { const half = Math.round((j + 1) * (Ld / 2) / 7); P(j > 4 ? roof : roofD, Ld / 2 - half, j, half * 2, 1); } P(win, 4, 9, 4, 3); P(trim, 0, 15, Ld, 1); }));
  views.push(v(Wd, Hd, (x, P) => { P(wall, 0, 7, Wd, 9); P(roof, 0, 0, Wd, 7); P(roofD, 0, 4, Wd, 3); P(door, 6, 10, 4, 6); P(win, 1, 9, 4, 3); P(win, 11, 9, 4, 3); P(trim, 0, 7, Wd, 1); }));
  views.push(v(Wd, Hd, (x, P) => { P(wall, 0, 7, Wd, 9); P(roof, 0, 0, Wd, 7); P(roofD, 0, 4, Wd, 3); P(win, 6, 9, 4, 3); P(trim, 0, 7, Wd, 1); }));
  // outline: paint ink around each view's shape
  views.forEach((c) => { const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height), o = x.createImageData(c.width, c.height);
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const k = (j * c.width + i) * 4; if (d.data[k + 3]) { o.data.set(d.data.subarray(k, k + 4), k); continue; }
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const ii = i + a, jj = j + b; return ii >= 0 && jj >= 0 && ii < c.width && jj < c.height && d.data[(jj * c.width + ii) * 4 + 3]; });
      if (nb) o.data.set([34, 30, 69, 255], k); }
    x.putImageData(o, 0, 0); });
  const S8 = 8, gap = 48, Wtot = views.reduce((a, c) => a + c.width * S8 + gap, gap), Htot = Math.max(...views.map((c) => c.height)) * S8 + gap * 2;
  const out = mkCanvas(Wtot, Htot), x = out.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, Wtot, Htot); x.imageSmoothingEnabled = false;
  let px = gap; views.forEach((c) => { x.drawImage(c, px, Htot - gap - c.height * S8, c.width * S8, c.height * S8); px += c.width * S8 + gap; });
  return out;
}
export function templateSheet() {
  const box = 320, gap = 60, W = box * 4 + gap * 5, H = box + 160, c = mkCanvas(W, H), x = c.getContext('2d');
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#ECECEC'; x.lineWidth = 2; x.fillStyle = '#EFEFEF'; x.font = '28px sans-serif';
  ['Top (front down)', 'Side (front left)', 'Front', 'Back'].forEach((lbl, i) => { const X = gap + i * (box + gap); x.strokeRect(X, 60, box, box); x.fillText(lbl, X, 40); for (let k = 40; k < box; k += 40) { x.beginPath(); x.moveTo(X + k, 60); x.lineTo(X + k, 60 + box); x.moveTo(X, 60 + k); x.lineTo(X + box, 60 + k); x.stroke(); } });
  x.fillText('Draw inside the boxes. These light guides are ignored when carving.', gap, H - 40);
  return c;
}


/** One call: an image of four views in a row becomes a prop strip { canvas, w, l, n, views }. */
export function carveFourViews(img, opts = {}) {
  const seg = carveSegments(img);
  const slices = opts.slices || clamp(Math.round(seg.segs[1].h / seg.px), 6, 64);
  return Object.assign(carveVolume(seg, { slices, round: !!opts.round, sideRight: !!opts.sideRight, outline: opts.outline !== false }), { slices });
}
