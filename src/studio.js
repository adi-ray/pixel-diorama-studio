// The full studio, mountable anywhere: mountStudio(element, options). It lives in a shadow root, so its styles stay inside.
import { clamp, rad, mkCanvas, loadImage, download, stamp, hexRgb } from './util.js';
import { LIB, BUFS, drawStack, addCustomDef, recipeProp, listProps, listGrounds, emissiveAtlas, ready } from './library.js';
import { PLACES, FX_LABEL, rollIdea } from './content.js';
import { RECIPES, buildRecipe, recipeLabel } from './recipes.js';
import { COLORS } from './voxels.js';
import { carveSegments, carveVolume, viewThumb, sampleSheet, templateSheet } from './carve.js';
import { createDiorama } from './engine.js';
import { STUDIO_HTML, STUDIO_CSS } from './studio-markup.js';

const FONT_LINK = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Pixelify+Sans:wght@500;600;700&display=swap';
/** Add the two web fonts the captions and studio use (once per page). Pass false to the components' fonts option to skip. */
export function loadFonts() {
  if (typeof document === 'undefined' || document.querySelector('link[data-pixel-diorama-fonts]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_LINK; l.setAttribute('data-pixel-diorama-fonts', ''); document.head.appendChild(l);
}
function scopedCss(css) {
  return css.replace(':root {', ':host, .pds-root {').replace('html, body { margin: 0; }', '').replace(/\nbody \{/, '\n.pds-root {')
    .replace('* { box-sizing: border-box; }', '.pds-root, .pds-root * { box-sizing: border-box; }').replace('min-height: 100vh;', 'min-height: 100%;');
}

/**
 * Mount the whole studio into an element.
 * @param {HTMLElement} host
 * @param {{ storageKey?: string | false, header?: boolean, scene?: object | string, describe?: string, fonts?: boolean }} [opts]
 */
export async function mountStudio(host, opts = {}) {
  if (opts.fonts !== false) loadFonts();
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${scopedCss(STUDIO_CSS)}${opts.header === false ? 'header.bar{display:none}' : ''}</style><div class="pds-root">${STUDIO_HTML}</div>`;
  const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => Array.from(r.querySelectorAll(s));
  const storageKey = opts.storageKey === false ? null : opts.storageKey || 'pds-project';
  await ready();
  const cv = $('#stage');
  const D = createDiorama(cv, {});
  let idea = null;

  // ---------------------------------------------------------------- slice painter: draw a prop one layer at a time
  const SWATCHES = ['#221E45', '#4A4F68', '#8F8A99', '#D9D4E4', '#FFFFFF', '#5E3E33', '#8E5C3E', '#C99062', '#F4E3C9', '#D9483B', '#FF7A59',
    '#FFB27A', '#FFE27A', '#9BE27F', '#4BAE5B', '#6FD6C1', '#7FD3FF', '#3E6FD0', '#33378A', '#FFB7D5', '#C46C98'];
  const Paint = { w: 24, l: 24, n: 24, z: 0, rgba: null, glow: null, tool: 'pencil', color: '#FF7A59', mirror: false, glowOn: false, undo: [], dirty: true, stroke: null };
  const pIdx = (x, y, z) => (z * Paint.l + y) * Paint.w + x;
  function paintNew(w, l, n) {
    Object.assign(Paint, { w, l, n, z: 0, rgba: new Uint8ClampedArray(w * l * n * 4), glow: new Uint8Array(w * l * n), undo: [] });
    paintSync();
  }
  // Load slices from any strip (a library prop, a carved prop) into the painter.
  function paintLoad(src, sx, sy, w, l, n, mask, mx, my) {
    w = Math.min(64, w); l = Math.min(64, l); n = Math.min(64, n);
    paintNew(w, l, n);
    const c = mkCanvas(w * n, l), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, sx, sy, w * n, l, 0, 0, w * n, l);
    const d = x.getImageData(0, 0, w * n, l).data;
    let m = null;
    if (mask) { const mc = mkCanvas(w * n, l), mxx = mc.getContext('2d', { willReadFrequently: true }); mxx.drawImage(mask, mx || 0, my || 0, w * n, l, 0, 0, w * n, l); m = mxx.getImageData(0, 0, w * n, l).data; }
    for (let z = 0; z < n; z++) for (let y = 0; y < l; y++) for (let xx = 0; xx < w; xx++) {
      const k = (y * w * n + z * w + xx) * 4, o = pIdx(xx, y, z);
      if (d[k + 3] < 128) continue;
      Paint.rgba.set([d[k], d[k + 1], d[k + 2], 255], o * 4);
      if (m && m[k + 3] > 128) Paint.glow[o] = 1;
    }
    Paint.z = 0; paintSync();
  }
  function paintSync() {
    const r = $('#pLayer'); if (!r) return;
    r.max = String(Paint.n); r.value = String(Paint.z + 1);
    $('#pLayerLbl').textContent = `Layer ${Paint.z + 1} of ${Paint.n}`;
    Paint.dirty = true; paintDraw();
    if (makeMode === 'paint') $('#addPropBtn').disabled = !Paint.rgba.some((v, i) => i % 4 === 3 && v);
  }
  function paintDraw() {
    const c = $('#pGrid'); if (!c || !Paint.rgba) return;
    const W = Paint.w, L = Paint.l, cell = Math.max(6, Math.floor(480 / Math.max(W, L)));
    if (c.width !== W * cell || c.height !== L * cell) { c.width = W * cell; c.height = L * cell; }
    const x = c.getContext('2d');
    for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) { x.fillStyle = (i + j) % 2 ? '#F4F2F9' : '#E9E6F1'; x.fillRect(i * cell, j * cell, cell, cell); }
    const layer = (z, alpha) => {
      x.globalAlpha = alpha;
      for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) { const o = pIdx(i, j, z) * 4; if (!Paint.rgba[o + 3]) continue; x.fillStyle = `rgb(${Paint.rgba[o]},${Paint.rgba[o + 1]},${Paint.rgba[o + 2]})`; x.fillRect(i * cell, j * cell, cell, cell); }
      x.globalAlpha = 1;
    };
    if (Paint.z > 0) layer(Paint.z - 1, 0.28);
    layer(Paint.z, 1);
    x.fillStyle = '#FFE27A';
    for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) if (Paint.glow[pIdx(i, j, Paint.z)] && Paint.rgba[pIdx(i, j, Paint.z) * 4 + 3]) { const s = Math.max(2, cell / 4); x.fillRect(i * cell + 1, j * cell + 1, s, s); }
    if (cell >= 8) {
      x.strokeStyle = 'rgba(34,30,69,0.13)'; x.lineWidth = 1; x.beginPath();
      for (let i = 1; i < W; i++) { x.moveTo(i * cell + 0.5, 0); x.lineTo(i * cell + 0.5, L * cell); }
      for (let j = 1; j < L; j++) { x.moveTo(0, j * cell + 0.5); x.lineTo(W * cell, j * cell + 0.5); }
      x.stroke();
    }
    x.strokeStyle = 'rgba(255,122,89,0.8)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, L * cell - 1); x.lineTo(W * cell, L * cell - 1); x.stroke();   // the front edge
    if (Paint.mirror) { x.setLineDash([6, 6]); x.beginPath(); x.moveTo((W * cell) / 2, 0); x.lineTo((W * cell) / 2, L * cell); x.stroke(); x.setLineDash([]); }
  }
  function paintSnapshot() {
    const n = Paint.w * Paint.l, z = Paint.z;
    Paint.undo.push({ z, rgba: Paint.rgba.slice(z * n * 4, (z + 1) * n * 4), glow: Paint.glow.slice(z * n, (z + 1) * n) });
    if (Paint.undo.length > 60) Paint.undo.shift();
  }
  function paintUndo() {
    const u = Paint.undo.pop(); if (!u) return;
    const n = Paint.w * Paint.l; Paint.rgba.set(u.rgba, u.z * n * 4); Paint.glow.set(u.glow, u.z * n); Paint.z = u.z; paintSync();
  }
  function paintSet(i, j) {
    const pts = [[i, j]]; if (Paint.mirror) pts.push([Paint.w - 1 - i, j]);
    const [r, g, b] = hexRgb(Paint.color);
    for (const [a, c] of pts) {
      if (a < 0 || c < 0 || a >= Paint.w || c >= Paint.l) continue;
      const o = pIdx(a, c, Paint.z);
      if (Paint.tool === 'eraser') { Paint.rgba[o * 4 + 3] = 0; Paint.glow[o] = 0; }
      else { Paint.rgba.set([r, g, b, 255], o * 4); Paint.glow[o] = Paint.glowOn ? 1 : 0; }
    }
  }
  function paintFill(i, j) {
    const W = Paint.w, L = Paint.l, z = Paint.z, key = (a, c) => { const o = pIdx(a, c, z) * 4; return Paint.rgba[o + 3] ? (Paint.rgba[o] << 16) | (Paint.rgba[o + 1] << 8) | Paint.rgba[o + 2] : -1; };
    const target = key(i, j), [r, g, b] = hexRgb(Paint.color), want = (r << 16) | (g << 8) | b;
    if (target === want && !Paint.glowOn) return;
    const seen = new Uint8Array(W * L), st = [[i, j]];
    while (st.length) {
      const [a, c] = st.pop(); if (a < 0 || c < 0 || a >= W || c >= L || seen[c * W + a] || key(a, c) !== target) continue;
      seen[c * W + a] = 1; const o = pIdx(a, c, z); Paint.rgba.set([r, g, b, 255], o * 4); Paint.glow[o] = Paint.glowOn ? 1 : 0;
      st.push([a + 1, c], [a - 1, c], [a, c + 1], [a, c - 1]);
    }
  }
  // The painted volume as a trimmed slice strip, a glow mask and light points.
  function paintStrip() {
    const { w, l, n, rgba, glow } = Paint;
    let x0 = w, x1 = -1, y0 = l, y1 = -1, z0 = n, z1 = -1;
    for (let z = 0; z < n; z++) for (let y = 0; y < l; y++) for (let x = 0; x < w; x++) if (rgba[pIdx(x, y, z) * 4 + 3]) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    if (x1 < 0) return null;
    z0 = 0;   // keep empty layers at the bottom out: the prop stands where layer 1 is
    const W2 = x1 - x0 + 1, L2 = y1 - y0 + 1, H2 = z1 - z0 + 1;
    const strip = mkCanvas(W2 * H2, L2), mask = mkCanvas(W2 * H2, L2), si = strip.getContext('2d').createImageData(W2 * H2, L2), mi = mask.getContext('2d').createImageData(W2 * H2, L2);
    const pts = [];
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const o = pIdx(x, y, z); if (!rgba[o * 4 + 3]) continue;
      const k = ((y - y0) * W2 * H2 + (z - z0) * W2 + (x - x0)) * 4;
      si.data.set(rgba.subarray(o * 4, o * 4 + 4), k);
      if (glow[o]) { mi.data.set([255, 255, 255, 255], k); pts.push([x - x0, y - y0, z - z0, rgba[o * 4], rgba[o * 4 + 1], rgba[o * 4 + 2]]); }
    }
    strip.getContext('2d').putImageData(si, 0, 0); mask.getContext('2d').putImageData(mi, 0, 0);
    const clusters = [];
    for (const p of pts) { const c = clusters.find((q) => Math.hypot(q.sx / q.k - p[0], q.sy / q.k - p[1]) < 6); if (c) { c.sx += p[0]; c.sy += p[1]; c.sz += p[2]; c.r += p[3]; c.g += p[4]; c.b += p[5]; c.k++; } else clusters.push({ sx: p[0], sy: p[1], sz: p[2], r: p[3], g: p[4], b: p[5], k: 1 }); }
    clusters.sort((a, b) => b.k - a.k);
    const top = clusters.slice(0, 3);
    const lights = top.map((c) => [+(c.sx / c.k - (W2 - 1) / 2).toFixed(2), +(c.sy / c.k - (L2 - 1) / 2).toFixed(2), +(c.sz / c.k).toFixed(2)]);
    const looks = top.map((c) => ['#' + [c.r, c.g, c.b].map((v) => Math.round(v / c.k).toString(16).padStart(2, '0')).join(''), Math.round(clamp(6 + Math.sqrt(c.k) * 2, 8, 22))]);
    return { canvas: strip, mask: pts.length ? mask : null, w: W2, l: L2, n: H2, lights, looks };
  }

  // ---------------------------------------------------------------- shelf, lists, controls
  function thumb(def) { const p = drawStack(def, rad(-36), 'day', {}), c = mkCanvas(p.bw, p.bh); c.getContext('2d').drawImage(p.u, 0, 0); return c; }
  function renderShelf() {
    const shelf = $('#shelf'); shelf.innerHTML = '';
    listProps().forEach((d) => {
      const b = document.createElement('button'); b.type = 'button'; b.title = `Add ${d.label}`;
      b.append(thumb(d)); const s = document.createElement('span'); s.textContent = d.label; b.append(s);
      b.onclick = () => addProp(d.id); shelf.append(b);
    });
    const pf = $('#pFrom'); pf.innerHTML = '<option value="">Choose a prop to remix</option>';
    listProps().forEach((d) => { const o = document.createElement('option'); o.value = d.id; o.textContent = d.label; pf.append(o); });
    const sel2 = $('#sprSel'); sel2.innerHTML = '';
    listProps().forEach((d) => { const o = document.createElement('option'); o.value = d.id; o.textContent = d.label; sel2.append(o); });
  }
  function renderPlaced() {
    const ul = $('#placedList'); ul.innerHTML = '';
    D.S.props.forEach((p, i) => {
      const d = LIB[p.id]; if (!d) return;
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
      b.textContent = d.label + (i === D.S.hero ? ' ★ star' : ''); b.setAttribute('aria-pressed', String(i === D.sel)); b.onclick = () => select(i);
      li.append(b); ul.append(li);
    });
    $('#selBar').hidden = D.sel < 0;
  }
  function select(i) { D.sel = i; renderPlaced(); }
  function addProp(id) { const i = D.addProp(id); D.sel = i; showTab('scene'); renderPlaced(); }
  function changed() { D.changed(); }
  function syncControls() {
    $$('#timeSeg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === D.S.time)));
    $$('[data-amb]').forEach((b) => b.setAttribute('aria-pressed', String(!!D.S.amb[b.dataset.amb])));
    $('#baseSel').value = D.S.base; $('#viewAngle').value = D.S.view; $('#aspectSel').value = D.S.aspect;
  }
  function renderWords() {
    const w = D.S.words;
    $('#wHook').value = w.hook; $('#wTag').value = w.tag; $('#wAsk').value = w.ask; $('#wCta').value = w.cta; $('#wHandle').value = w.handle || '';
    const box = $('#beats'); box.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const b = w.beats[i] || (w.beats[i] = { line: '', fx: 'close' });
      const wrapEl = document.createElement('div');
      wrapEl.innerHTML = `<label class="field">Beat ${i + 1}<textarea rows="2" data-beat="${i}"></textarea></label><label class="field"><span class="note">What happens in this shot</span><select data-beatfx="${i}">${Object.entries(FX_LABEL).map(([k, v]) => `<option value="${k}">${v[0].toUpperCase() + v.slice(1)}</option>`).join('')}</select></label>`;
      box.append(wrapEl);
      $('textarea', wrapEl).value = b.line; $('select', wrapEl).value = b.fx || 'close';
    }
    $$('[data-beat]').forEach((el) => { el.oninput = () => { const b = D.S.words.beats[+el.dataset.beat]; b.line = el.value; delete b.focus; changed(); }; });
    $$('[data-beatfx]').forEach((el) => { el.onchange = () => { D.S.words.beats[+el.dataset.beatfx].fx = el.value; changed(); }; });
  }
  function renderIdea() {
    const c = $('#ideaCard'); c.innerHTML = '';
    if (!idea) return;
    const h = document.createElement('p'); h.className = 'hook'; h.textContent = idea.hook; c.append(h);
    const ol = document.createElement('ol');
    const tags = idea.tag === 'ep' ? ['Ep. 1', 'Ep. 6', 'Ep. 12', 'Final ep.'] : null;
    idea.beats.forEach((b, i) => { const li = document.createElement('li'); li.textContent = (tags ? tags[i] + ': ' : '') + b.line; const s = document.createElement('span'); s.className = 'fx'; s.textContent = FX_LABEL[b.fx]; li.append(s); ol.append(li); });
    c.append(ol);
    const a = document.createElement('p'); a.className = 'ask'; a.textContent = idea.ask + ' ' + idea.cta; c.append(a);
  }
  function showTab(name) {
    $$('.tabs [role="tab"]').forEach((t) => t.setAttribute('aria-selected', String(t.id === 't-' + name)));
    $$('.tabpane').forEach((p) => p.classList.toggle('on', p.id === 'p-' + name));
    D.mode = name === 'scene' ? 'arrange' : 'play';
    $('#modeChip').hidden = D.mode !== 'arrange';
    cv.classList.toggle('arrange', D.mode === 'arrange');
  }
  function fmt(t) { const s = Math.max(0, Math.floor(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

  // pointer: select and drag props while arranging
  let drag = null;
  function canvasPt(e) { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height]; }
  cv.addEventListener('pointerdown', (e) => {
    const la = D.lastArrange; if (D.mode !== 'arrange' || !la) return;
    const [x, y] = canvasPt(e), f = la.f;
    let best = -1, bd = 1e9;
    la.items.forEach((it) => {
      const d = it.def, [px, py] = D.project(f, D.S.props[it.i].x, D.S.props[it.i].y, d.n * 0.4), r = (Math.max(d.w, d.l) * 0.55 + 4) * f.scale;
      const dist = Math.hypot((x - px) / r, (y - py) / Math.max(r, d.n * 0.6 * f.scale));
      if (dist < 1 && dist < bd) { bd = dist; best = it.i; }
    });
    select(best);
    if (best >= 0) { const [wx, wy] = D.unproject(f, x, y); drag = { i: best, dx: D.S.props[best].x - wx, dy: D.S.props[best].y - wy }; cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); }
  });
  cv.addEventListener('pointermove', (e) => {
    const la = D.lastArrange; if (!drag || !la) return;
    const [x, y] = canvasPt(e), [wx, wy] = D.unproject(la.f, x, y), p = D.S.props[drag.i];
    p.x = Math.round(clamp(wx + drag.dx, 3, 97)); p.y = Math.round(clamp(wy + drag.dy, 3, 97));
  });
  const endDrag = () => { if (drag) { drag = null; cv.classList.remove('drag'); changed(); } };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  // ---------------------------------------------------------------- saving (in this browser) and the transport
  function save() { if (!storageKey) return; try { localStorage.setItem(storageKey, D.serialize()); } catch (e) { /* storage full or blocked: the project file still works */ } }
  async function loadState(obj) { await D.load(obj); renderShelf(); renderWords(); renderPlaced(); syncControls(); }
  D.on('change', () => { renderPlaced(); syncControls(); save(); });
  D.on('frame', (t) => {
    if (D.mode !== 'arrange' && !drag) $('#scrub').value = String(Math.round((1000 * t) / D.duration));
    $('#timeLbl').textContent = `${fmt(t)} / ${fmt(D.duration)}`;
    if ($('#p-make').classList.contains('on')) drawMakePreview(performance.now() / 1000);
  });
  D.on('progress', (p) => { $('#recBar').style.width = (100 * p).toFixed(1) + '%'; });
  function record() {
    showTab('export');
    $('#recRow').classList.add('recording'); $('#recBtn').disabled = true; $('#recStatus').textContent = 'Recording… keep this tab open.';
    D.record().then(({ blob, ext }) => {
      download(blob, `pixel-short-${stamp()}.${ext}`);
      $('#recStatus').textContent = `Saved as ${ext.toUpperCase()}.` + (ext === 'webm' ? ' YouTube accepts WebM as it is.' : '');
    }).catch((err) => { $('#recStatus').textContent = err.message; })
      .finally(() => { $('#recRow').classList.remove('recording'); $('#recBtn').disabled = false; $('#recBar').style.width = '0'; });
  }

  // ---------------------------------------------------------------- make a prop: preview, carving, recipes
  let makeMode = 'paint';
  const Carve = { img: null, segs: null, opts: { slices: 24, round: false, sideRight: false, outline: true }, out: null };
  const Rec = { recipe: 'house', color: '', color2: '', material: '', size: 1, tall: false, round: false, snowy: false, autumn: false, glow: false, seed: 1, out: null, dirty: true };
  function recipeSettings() { const s = { size: Rec.size, seed: Rec.seed }; for (const k of ['color', 'color2', 'material']) if (Rec[k]) s[k] = Rec[k]; for (const k of ['tall', 'round', 'snowy', 'autumn', 'glow']) if (Rec[k]) s[k] = true; return s; }
  function drawMakePreview(t) {
    const c = $('#carvePrev'), x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#12163A'; x.fillRect(0, 0, c.width, c.height);
    let def = null;
    if (makeMode === 'paint') {
      if (Paint.dirty && Paint.rgba) { const r = paintStrip(); Paint.dirty = false; if (r) { LIB.__paint = { id: '__paint', label: 'preview', w: r.w, l: r.l, n: r.n, sx: 0, sy: 0, lights: [], src: { day: r.canvas } }; delete BUFS.__paint; } else delete LIB.__paint; }
      def = LIB.__paint;
    } else if (makeMode === 'recipe') {
      if (Rec.dirty) { Rec.dirty = false; try { const r = buildRecipe(Rec.recipe, recipeSettings()).toStrip(); Rec.out = r; LIB.__recipe = { id: '__recipe', label: 'preview', w: r.w, l: r.l, n: r.n, sx: 0, sy: 0, lights: [], src: { day: r.canvas }, sway: RECIPES[Rec.recipe].sway }; delete BUFS.__recipe; } catch (e) { Rec.out = null; delete LIB.__recipe; } }
      def = LIB.__recipe;
    } else def = Carve.out ? LIB.__carve : null;
    if (!def) return;
    const p = drawStack(def, t * 0.8, 'day', {}), s = Math.max(1, Math.floor(Math.min(c.width / p.bw, c.height / p.bh)));
    x.imageSmoothingEnabled = false; x.drawImage(p.u, Math.round((c.width - p.bw * s) / 2), Math.round((c.height - p.bh * s) / 2), p.bw * s, p.bh * s);
  }
  function runCarve(fresh) {
    const msg = $('#carveMsg'); msg.textContent = '';
    try {
      if (fresh) { Carve.segs = carveSegments(Carve.img); const auto = clamp(Math.round(Carve.segs.segs[1].h / Carve.segs.px), 6, 64); Carve.opts.slices = auto; $('#slices').value = auto; }
      Carve.out = carveVolume(Carve.segs, Carve.opts);
      const vs = $('#views'); vs.innerHTML = '';
      ['Top', 'Side', 'Front', 'Back'].forEach((n, i) => { const fig = document.createElement('figure'), c = document.createElement('canvas'); viewThumb(Carve.out.views[i], c); fig.append(c); const cap = document.createElement('figcaption'); cap.textContent = n; fig.append(cap); vs.append(fig); });
      LIB.__carve = { id: '__carve', label: 'preview', w: Carve.out.w, l: Carve.out.l, n: Carve.out.n, sx: 0, sy: 0, lights: [], src: { day: Carve.out.canvas }, isBase: false };
      delete BUFS.__carve;
      msg.textContent = `Carved ${Carve.out.w} × ${Carve.out.l} pixels, ${Carve.out.n} slices tall. If it looks inside out, check that the views are in the order top, side, front, back.`;
      $('#addPropBtn').disabled = false; $('#toPaintBtn').disabled = false;
    } catch (err) { Carve.out = null; delete LIB.__carve; msg.textContent = err.message; $('#addPropBtn').disabled = true; $('#toPaintBtn').disabled = true; }
  }
  async function takeImage(file) { const url = URL.createObjectURL(file); try { Carve.img = await loadImage(url); runCarve(true); } finally { URL.revokeObjectURL(url); } }
  function setMake(m) {
    makeMode = m;
    $$('#makeMode button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === m)));
    $('#paintPane').hidden = m !== 'paint'; $('#carvePane').hidden = m !== 'carve'; $('#recipePane').hidden = m !== 'recipe';
    $('#addPropBtn').disabled = m === 'paint' ? !Paint.rgba.some((v, i) => i % 4 === 3 && v) : m === 'recipe' ? false : !Carve.out;
    if (m === 'recipe') { Rec.dirty = true; $('#propName').value = recipeLabel(Rec.recipe, recipeSettings()); }
  }

  // ---------------------------------------------------------------- wiring
  function wire() {
    $$('.tabs [role="tab"]').forEach((t) => { t.onclick = () => showTab(t.id.slice(2)); });
    const placeSel = $('#ideaPlace'); Object.entries(PLACES).forEach(([k, p]) => { const o = document.createElement('option'); o.value = k; o.textContent = p.label; placeSel.append(o); });
    let seed = Date.now() % 100000;
    $('#rollBtn').onclick = () => { seed = (seed * 31 + 7) % 1000003; idea = rollIdea(placeSel.value, seed); renderIdea(); };
    $('#useIdeaBtn').onclick = () => {
      if (!idea) { seed = (seed * 31 + 7) % 1000003; idea = rollIdea(placeSel.value, seed); renderIdea(); }
      D.applyIdea(idea); renderWords(); setPlayLabel();
    };
    const bs = $('#baseSel'); listGrounds().forEach((d) => { const o = document.createElement('option'); o.value = d.id; o.textContent = d.label; bs.append(o); });
    bs.onchange = () => { D.S.base = bs.value; changed(); };
    $$('#timeSeg button').forEach((b) => { b.onclick = () => { D.S.time = b.dataset.v; changed(); }; });
    $$('[data-amb]').forEach((b) => { b.onclick = () => { D.S.amb[b.dataset.amb] = !D.S.amb[b.dataset.amb]; changed(); }; });
    $('#viewAngle').oninput = (e) => { D.S.view = +e.target.value; changed(); };
    $('#rotL').onclick = () => { if (D.sel >= 0) { D.S.props[D.sel].rot -= 45; changed(); } };
    $('#rotR').onclick = () => { if (D.sel >= 0) { D.S.props[D.sel].rot += 45; changed(); } };
    $('#heroBtn').onclick = () => { if (D.sel >= 0) { D.S.hero = D.sel; changed(); } };
    $('#delBtn').onclick = () => { const s = D.sel; if (s >= 0) { D.S.props.splice(s, 1); if (D.S.hero >= D.S.props.length) D.S.hero = 0; else if (D.S.hero > s) D.S.hero--; D.sel = -1; changed(); } };
    // words
    $('#wHook').oninput = (e) => { D.S.words.hook = e.target.value; changed(); };
    $('#wTag').onchange = (e) => { D.S.words.tag = e.target.value; changed(); };
    $('#wAsk').oninput = (e) => { D.S.words.ask = e.target.value; changed(); };
    $('#wCta').oninput = (e) => { D.S.words.cta = e.target.value; changed(); };
    $('#wHandle').oninput = (e) => { D.S.words.handle = e.target.value; changed(); };
    // transport
    const setPlayLabel = () => { $('#playBtn').textContent = D.playing ? 'Pause' : 'Play'; $('#playBtn').setAttribute('aria-label', D.playing ? 'Pause' : 'Play'); };
    $('#playBtn').onclick = () => { D.playing = !D.playing; setPlayLabel(); if (D.mode === 'arrange') showTab('idea'); };
    $('#scrub').oninput = (e) => { if (D.mode === 'arrange') showTab('idea'); D.T = (+e.target.value / 1000) * D.duration; D.playing = false; setPlayLabel(); };
    $('#aspectSel').onchange = (e) => { D.setAspect(e.target.value); changed(); };
    // make a prop
    $$('#makeMode button').forEach((b) => { b.onclick = () => setMake(b.dataset.v); });
    const drop = $('#drop'), fileIn = $('#fileIn');
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } });
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) takeImage(f); });
    fileIn.onchange = () => { const f = fileIn.files[0]; if (f) takeImage(f); fileIn.value = ''; };
    $('#sampleBtn').onclick = async () => { Carve.img = await loadImage(sampleSheet().toDataURL('image/png')); $('#propName').value = 'Little shop'; runCarve(true); };
    $('#templateBtn').onclick = () => templateSheet().toBlob((b) => download(b, 'four-view-template.png'), 'image/png');
    $('#slices').oninput = (e) => { Carve.opts.slices = +e.target.value; if (Carve.segs) runCarve(false); };
    const toggle = (id, key) => { $(id).onclick = () => { Carve.opts[key] = !Carve.opts[key]; $(id).setAttribute('aria-pressed', String(Carve.opts[key])); if (Carve.segs) runCarve(false); }; };
    toggle('#roundBtn', 'round'); toggle('#sideBtn', 'sideRight'); toggle('#outlineBtn', 'outline');
    $('#toPaintBtn').onclick = () => { if (!Carve.out) return; paintLoad(Carve.out.canvas, 0, 0, Carve.out.w, Carve.out.l, Carve.out.n, null); setMake('paint'); };
    // recipes
    const rr = $('#rRecipe'); Object.entries(RECIPES).forEach(([k, r]) => { const o = document.createElement('option'); o.value = k; o.textContent = r.label.charAt(0).toUpperCase() + r.label.slice(1); rr.append(o); });
    const colourOpts = '<option value="">Recipe’s own</option>' + Object.keys(COLORS).filter((k) => !['wood', 'wooden', 'brick', 'metal', 'steel', 'glass', 'stone', 'leaf', 'snow', 'golden', 'coral', 'violet', 'gray', 'sky'].includes(k)).map((k) => `<option value="${k}">${k.charAt(0).toUpperCase() + k.slice(1)}</option>`).join('');
    $('#rColor').innerHTML = colourOpts; $('#rColor2').innerHTML = colourOpts;
    const recChanged = () => { Rec.dirty = true; $('#propName').value = recipeLabel(Rec.recipe, recipeSettings()); };
    rr.onchange = () => { Rec.recipe = rr.value; recChanged(); };
    $('#rColor').onchange = (e) => { Rec.color = e.target.value; recChanged(); };
    $('#rColor2').onchange = (e) => { Rec.color2 = e.target.value; recChanged(); };
    $('#rMaterial').onchange = (e) => { Rec.material = e.target.value; recChanged(); };
    $('#rSize').oninput = (e) => { Rec.size = +e.target.value; recChanged(); };
    $$('[data-rflag]').forEach((b) => { b.onclick = () => { const k = b.dataset.rflag; Rec[k] = !Rec[k]; b.setAttribute('aria-pressed', String(Rec[k])); recChanged(); }; });
    $('#rSeed').onclick = () => { Rec.seed = (Rec.seed % 97) + 1; recChanged(); };
    $('#addPropBtn').onclick = () => {
      const label = ($('#propName').value || 'My prop').trim().slice(0, 40);
      if (makeMode === 'recipe') { const id = recipeProp(Rec.recipe, recipeSettings()); LIB[id].label = label; renderShelf(); addProp(id); return; }
      const r = makeMode === 'paint' ? paintStrip() : Carve.out;
      if (!r) return;
      const id = 'custom_' + Date.now().toString(36);
      const c = { id, label, w: r.w, l: r.l, n: r.n, canvas: r.canvas, mask: r.mask || null, lights: r.lights || [], looks: r.looks || null };
      addCustomDef(c);
      D.S.custom.push({ id, label, w: c.w, l: c.l, n: c.n, strip: c.canvas.toDataURL('image/png'), glow: c.mask ? c.mask.toDataURL('image/png') : null, lights: c.lights, looks: c.looks });
      renderShelf(); addProp(id);
    };
    // painter controls
    const sw = $('#pSwatches');
    SWATCHES.forEach((col) => { const b = document.createElement('button'); b.type = 'button'; b.style.background = col; b.setAttribute('aria-label', 'Colour ' + col); b.setAttribute('aria-pressed', String(col === Paint.color)); b.onclick = () => { Paint.color = col; if (Paint.tool === 'eraser') setTool('pencil'); $$('#pSwatches button').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); }; sw.append(b); });
    const pick = document.createElement('label'); pick.title = 'Any colour'; pick.innerHTML = '<input type="color" value="#FF7A59" aria-label="Pick any colour">'; sw.append(pick);
    $('input', pick).oninput = (e) => { Paint.color = e.target.value; $$('#pSwatches button').forEach((q) => q.setAttribute('aria-pressed', 'false')); if (Paint.tool === 'eraser') setTool('pencil'); };
    const setTool = (t) => { Paint.tool = t; $$('#pTool button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === t))); };
    $$('#pTool button').forEach((b) => { b.onclick = () => setTool(b.dataset.v); });
    $('#pSize').onchange = (e) => { const [w, l, n] = e.target.value.split('x').map(Number); paintNew(w, l, n); };
    $('#pFrom').onchange = (e) => { const d = LIB[e.target.value]; if (!d) return; paintLoad(d.custom ? d.strip : d.src.day, d.sx, d.sy, d.w, d.l, d.n, d.custom ? d.mask : emissiveAtlas(), d.sx, d.sy); $('#propName').value = d.label + ' remix'; e.target.value = ''; };
    $('#pLayer').oninput = (e) => { Paint.z = +e.target.value - 1; paintSync(); };
    $('#pUp').onclick = () => { Paint.z = Math.min(Paint.n - 1, Paint.z + 1); paintSync(); };
    $('#pDown').onclick = () => { Paint.z = Math.max(0, Paint.z - 1); paintSync(); };
    $('#pMirror').onclick = () => { Paint.mirror = !Paint.mirror; $('#pMirror').setAttribute('aria-pressed', String(Paint.mirror)); paintDraw(); };
    $('#pGlow').onclick = () => { Paint.glowOn = !Paint.glowOn; $('#pGlow').setAttribute('aria-pressed', String(Paint.glowOn)); };
    $('#pUndo').onclick = paintUndo;
    $('#pClear').onclick = () => { paintSnapshot(); const n = Paint.w * Paint.l; Paint.rgba.fill(0, Paint.z * n * 4, (Paint.z + 1) * n * 4); Paint.glow.fill(0, Paint.z * n, (Paint.z + 1) * n); paintSync(); };
    $('#pCopyUp').onclick = () => {
      if (Paint.z >= Paint.n - 1) return;
      const n = Paint.w * Paint.l, z = Paint.z; Paint.z = z + 1; paintSnapshot();
      Paint.rgba.copyWithin((z + 1) * n * 4, z * n * 4, (z + 1) * n * 4); Paint.glow.copyWithin((z + 1) * n, z * n, (z + 1) * n); paintSync();
    };
    const grid = $('#pGrid');
    const cellAt = (e) => { const r = grid.getBoundingClientRect(); return [Math.floor(((e.clientX - r.left) / r.width) * Paint.w), Math.floor(((e.clientY - r.top) / r.height) * Paint.l)]; };
    grid.addEventListener('pointerdown', (e) => {
      e.preventDefault(); const [i, j] = cellAt(e); paintSnapshot();
      if (Paint.tool === 'fill') { paintFill(i, j); paintSync(); return; }
      Paint.stroke = true; grid.setPointerCapture(e.pointerId); paintSet(i, j); paintSync();
    });
    grid.addEventListener('pointermove', (e) => { if (!Paint.stroke) return; const [i, j] = cellAt(e); paintSet(i, j); paintSync(); });
    const endStroke = () => { Paint.stroke = null; };
    grid.addEventListener('pointerup', endStroke); grid.addEventListener('pointercancel', endStroke);
    host.addEventListener('keydown', (e) => {
      const tgt = (e.composedPath && e.composedPath()[0]) || e.target;
      if (!$('#p-make').classList.contains('on') || makeMode !== 'paint' || /input|textarea|select/i.test(tgt.tagName || '')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); paintUndo(); }
      else if (e.key === 'PageUp' || e.key === ']') { e.preventDefault(); $('#pUp').click(); }
      else if (e.key === 'PageDown' || e.key === '[') { e.preventDefault(); $('#pDown').click(); }
    });
    // describe your scene
    $('#descBtn').onclick = () => {
      const r = D.describe($('#descIn').value), msg = $('#descMsg');
      const tips = 'Try words like ramen stall, bus stop, red house, castle, pine tree, yellow car, snowman, robot, night, sunset, rain or snow.';
      if (!r.ok) {
        msg.textContent = r.time || r.rain || r.snow || r.petals
          ? `I couldn’t find any props I can draw in that, so I kept your scene and set the ${[r.time, r.rain && 'rain', r.snow && 'snow', r.petals && 'petals'].filter(Boolean).join(', ')}. ${tips}`
          : `I couldn’t find anything I can draw in that yet. ${tips}`;
        return;
      }
      renderShelf(); renderWords(); setPlayLabel();
      msg.textContent = `Built it with ${r.used.join(', ')}, on ${r.extras.join(', ')}.` + (r.made.length ? ` Made new: ${r.made.join(', ')}.` : '') + (r.quoted ? ' Your quote is the hook.' : '') + ' Anything else you mentioned isn’t something I can draw yet. Change anything on the Scene and Words tabs, then record it on Export.';
    };
    // export
    $('#recBtn').onclick = record;
    $('#pngBtn').onclick = () => D.png().then((b) => download(b, `pixel-frame-${stamp()}.png`));
    $('#stripBtn').onclick = () => {
      const d = LIB[$('#sprSel').value]; if (!d) return;
      const c = mkCanvas(d.w * d.n, d.l); c.getContext('2d').drawImage(d.src.day, d.sx, d.sy, d.w * d.n, d.l, 0, 0, d.w * d.n, d.l);
      c.toBlob((b) => download(b, `${d.label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-slices-${d.n}.png`), 'image/png');
    };
    $('#sheetBtn').onclick = () => {
      const d = LIB[$('#sprSel').value]; if (!d) return;
      const frames = []; for (let k = 0; k < 8; k++) { const p = drawStack(d, rad(k * 45), 'day', {}), c = mkCanvas(p.bw, p.bh); c.getContext('2d').drawImage(p.u, 0, 0); frames.push(c); }
      const s = 4, fw = frames[0].width, fh = frames[0].height, out = mkCanvas(fw * 8 * s, fh * s), x = out.getContext('2d'); x.imageSmoothingEnabled = false;
      frames.forEach((c, k) => x.drawImage(c, k * fw * s, 0, fw * s, fh * s));
      out.toBlob((b) => download(b, `${d.label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-8-directions.png`), 'image/png');
    };
    $('#saveProj').onclick = () => download(new Blob([D.serialize()], { type: 'application/json' }), `pixel-diorama-${stamp()}.json`);
    $('#loadProj').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { await loadState(JSON.parse(await f.text())); } catch (err) { $('#recStatus').textContent = 'That file isn’t a Pixel Diorama Studio project.'; } e.target.value = ''; };
    $('#resetProj').onclick = () => { D.usePreset('ramen'); D.setAspect('9:16'); renderWords(); changed(); };
  }
  function drawLogo() {
    const c = $('#logo'); if (!c) return;
    const x = c.getContext('2d'), cols = ['#FF7A59', '#FFB7D5', '#6FD6C1', '#FFE27A'];
    x.imageSmoothingEnabled = false;
    for (let z = 0; z < 4; z++) { x.fillStyle = '#221E45'; x.fillRect(3, 12 - z * 3, 14, 6); x.fillStyle = cols[z]; x.fillRect(4, 12 - z * 3, 12, 4); }
  }

  drawLogo(); wire();
  let restored = false;
  if (opts.scene) { await loadState(opts.scene); restored = true; }
  else if (storageKey) { try { const raw = localStorage.getItem(storageKey); if (raw) { await loadState(JSON.parse(raw)); restored = true; } } catch (e) { restored = false; } }
  if (!restored) { D.setAspect('9:16'); renderShelf(); renderWords(); changed(); }
  idea = rollIdea('any', 4242); renderIdea();
  paintNew(24, 24, 24);
  if (opts.describe) { $('#descIn').value = opts.describe; $('#descBtn').click(); }
  D.start();
  return { diorama: D, root, unmount() { D.stop(); root.innerHTML = ''; } };
}
