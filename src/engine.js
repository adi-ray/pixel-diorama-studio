// The engine: one diorama on one canvas. Scenes, cameras, the Short's shots and captions, weather, recording.
import { SQ, clamp, clamp01, lerp, seg, eo, eob, rad, rng, mkCanvas, rgba, mixHex, loadImage, canvasBlob } from './util.js';
import { LIB, BUFS, TIMES, TEXT, LIGHTLOOK, drawStack, addCustomDef, recipeProp, ready } from './library.js';
import { KEYWORDS, PLACES, PRESETS, presetState } from './content.js';
import { describeScene } from './describe.js';
import { RECIPES } from './recipes.js';

const FONT_D_DEFAULT = '"Pixelify Sans", "Trebuchet MS", system-ui, sans-serif';
const FONT_B_DEFAULT = '"Atkinson Hyperlegible", system-ui, sans-serif';
const ASPECTS = { '9:16': [1080, 1920], '1:1': [1080, 1080], '16:9': [1920, 1080] };

/**
 * Create a diorama on a canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {{ preset?: string, scene?: object, loop?: boolean, autoplay?: boolean, fonts?: { display?: string, body?: string } }} [opts]
 */
export function createDiorama(canvas, opts = {}) {
  let S = opts.scene ? Object.assign(presetState('ramen'), opts.scene) : presetState(opts.preset && PRESETS[opts.preset] ? opts.preset : 'ramen');
  let sel = -1, mode = 'play', playing = opts.autoplay !== false, T = 0, lastNow = 0, recording = null, running = false, raf = 0, lastArrange = null;
  const cv = canvas, cx = canvas.getContext('2d');
  const FONT_D = (opts.fonts && opts.fonts.display) || FONT_D_DEFAULT, FONT_B = (opts.fonts && opts.fonts.body) || FONT_B_DEFAULT;
  const listeners = {};
  const emit = (name, data) => (listeners[name] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });

  const baseN = () => (LIB[S.base] ? LIB[S.base].n : 8);
  function cam(f, focus, tx, ty) {
    const c = Math.cos(f.theta), s = Math.sin(f.theta), dx = focus[0] - 50, dy = focus[1] - 50;
    f.ox = tx - (dx * c - dy * s) * f.scale;
    f.oy = ty - ((dx * s + dy * c) * SQ - baseN() - focus[2]) * f.scale;
    return f;
  }
  function project(f, wx, wy, wz) {
    const c = Math.cos(f.theta), s = Math.sin(f.theta), dx = wx - 50, dy = wy - 50, rx = dx * c - dy * s, ry = dx * s + dy * c;
    return [f.ox + rx * f.scale, f.oy + (ry * SQ - baseN() - wz) * f.scale, ry];
  }
  function unproject(f, sx, sy) {
    const rx = (sx - f.ox) / f.scale, ry = ((sy - f.oy) / f.scale + baseN()) / SQ, c = Math.cos(f.theta), s = Math.sin(f.theta);
    return [rx * c + ry * s + 50, -rx * s + ry * c + 50];
  }
  // The whole corner: ground first, light pools, then props sorted by ground point.
  function drawWorld(ctx, f) {
    const items = [];
    S.props.forEach((p, i) => {
      const def = LIB[p.id]; if (!def) return;
      let x = p.x, y = p.y, rot = rad(p.rot), hop = 0;
      if (f.drive && f.drive.i === i) { x = f.drive.x; y = f.drive.y; rot = f.drive.rot; hop = f.drive.hop; }
      const [sx, sy, ry] = project(f, x, y, 0);
      items.push({ i, def, x, y, turn: f.theta + rot, hop, sx, sy, ry });
    });
    items.sort((a, b) => a.ry - b.ry);
    ctx.save(); ctx.imageSmoothingEnabled = false;
    const put = (p, sx, sy) => ctx.drawImage(p.u, Math.round(sx - p.cx * f.scale), Math.round(sy - p.cy * f.scale), p.bw * f.scale, p.bh * f.scale);
    const base = LIB[S.base];
    if (base) put(drawStack(base, f.theta, f.time, f), f.ox, f.oy);
    ctx.globalCompositeOperation = 'lighter';
    eachLight(items, f, (x, y, gx, gy, col, r, g) => pool(ctx, gx, gy, r * 1.6 * f.scale, col, 0.2 * g * (1 + (f.wet || 0) * 0.8)));
    ctx.globalCompositeOperation = 'source-over';
    if (f.onGround) f.onGround(ctx, f, items);
    for (const it of items) put(drawStack(it.def, it.turn, f.time, { bloom: f.bloom, sway: f.sway, t: f.t, hop: it.hop }), it.sx, it.sy);
    ctx.restore();
    return items;
  }
  function eachLight(items, f, fn) {
    if (!(f.glow > 0)) return;
    for (const it of items) {
      const L = it.def.lights; if (!L || !L.length) continue;
      const looks = it.def.looks || LIGHTLOOK[it.def.id] || [], c = Math.cos(it.turn), s = Math.sin(it.turn);
      L.forEach((l, k) => {
        let g = f.glow;
        if (it.def.blink) g *= (Math.floor(f.t * 2) % 2) === k ? 1 : 0.15;
        const look = looks[k] || looks[0] || ['#FFE3A8', 12];
        const px = l[0] * c - l[1] * s, py = l[0] * s + l[1] * c;
        const [gx, gy] = [f.ox + (it.sx - f.ox) + px * f.scale, it.sy + py * SQ * f.scale];
        fn(gx, gy - (l[2] + it.hop) * f.scale, gx, gy, look[0], look[1], g);
      });
    }
  }
  function glow(ctx, x, y, r, col, a) {
    if (a <= 0.002 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.4, rgba(col, a * 0.38)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function pool(ctx, x, y, r, col, a) { ctx.save(); ctx.translate(x, y); ctx.scale(1, SQ * 0.8); glow(ctx, 0, 0, r, col, a); ctx.restore(); }
  function drawLights(ctx, items, f) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    eachLight(items, f, (x, y, gx, gy, col, r, g) => {
      glow(ctx, x, y, r * f.scale, col, 0.4 * g);
      glow(ctx, x, y, r * 0.32 * f.scale, mixHex(col, TEXT, 0.6), 0.3 * g);
      if (f.wet) { ctx.save(); ctx.translate(gx, gy + r * 0.7 * f.scale); ctx.scale(0.26, 1.7); glow(ctx, 0, 0, r * f.scale, col, 0.34 * g * f.wet); ctx.restore(); }
    });
    ctx.restore();
  }

  // ---------------------------------------------------------------- weather and small life
  const FX = {};
  function makeFx(W, H) {
    const key = W + 'x' + H; if (FX.key === key) return FX;
    let r = rng(5);
    FX.petals = Array.from({ length: 70 }, () => ({ x: r() * (W + 100) - 50, y: r(), v: 70 + r() * 90, dx: -20 - r() * 50, f: 1.2 + r() * 2, ph: r() * 6.28, a: 22 + r() * 30, c: r() }));
    r = rng(21); FX.near = Array.from({ length: 9 }, () => ({ x: r() * (W + 100) - 50, y: r(), v: 110 + r() * 90, dx: -40 - r() * 50, f: 1.2 + r() * 2, ph: r() * 6.28, a: 30 + r() * 30, c: r() }));
    r = rng(7); FX.rain = Array.from({ length: 130 }, () => ({ x: r() * (W + 220), y: r(), v: 1500 + r() * 500, len: 3 + Math.floor(r() * 3) }));
    r = rng(11); FX.snow = Array.from({ length: 90 }, () => ({ x: r() * (W + 100) - 50, y: r(), v: 50 + r() * 70, f: 0.6 + r() * 1.2, ph: r() * 6.28, a: 12 + r() * 26, z: r() < 0.25 ? 2 : 1 }));
    r = rng(3); FX.rip = Array.from({ length: 26 }, () => ({ x: 4 + r() * 92, y: 4 + r() * 92, ph: r(), per: 0.55 + r() * 0.5 }));
    r = rng(13); FX.stars = Array.from({ length: 56 }, () => ({ x: r() * W, y: r() * H * 0.75, z: r() < 0.2 ? 2 : 1, ph: r() * 6.28, sp: 0.5 + r() * 0.9 }));
    r = rng(17); FX.city = []; for (let x = -30; x < W + 30;) { const w = 50 + Math.round(r() * 70), h = 110 + Math.round(r() * 220); const wins = []; for (let k = 0; k < 3; k++) if (r() < 0.55) wins.push([x + 10 + Math.round(r() * (w - 26)), 18 + Math.round(r() * (h - 40))]); FX.city.push({ x, w, h, wins }); x += w + 4 + Math.round(r() * 20); }
    r = rng(29); FX.clouds = Array.from({ length: 5 }, () => ({ x: r() * W, y: 120 + r() * H * 0.35, w: 120 + r() * 160, v: 6 + r() * 10 }));
    FX.key = key; return FX;
  }
  function wrapY(y0, v, t, top, span) { return top + (((y0 * span + v * t) % span) + span) % span; }
  function drawPetals(ctx, list, t, clip, amt, size, W) {
    if (amt <= 0) return;
    const span = clip.bot - clip.top, soft = mixHex('#FFB7D5', TEXT, 0.45);
    ctx.save();
    for (const p of list) {
      const y = wrapY(p.y, p.v, t, clip.top, span), x = (((p.x + p.dx * t + Math.sin(t * p.f + p.ph) * p.a) % (W + 100)) + W + 100) % (W + 100) - 50;
      if (x < clip.left) continue;
      const flip = Math.sin(t * p.f * 1.6 + p.ph) > 0;
      ctx.fillStyle = p.c < 0.6 ? '#FFB7D5' : soft;
      ctx.globalAlpha = clamp01(Math.min((y - clip.top) / 60, (clip.bot - y) / 60)) * amt;
      ctx.fillRect(Math.round(x), Math.round(y), flip ? size * 2 : size, flip ? size : size * 2);
    }
    ctx.restore();
  }
  function drawSnow(ctx, list, t, clip, amt, size, W) {
    if (amt <= 0) return;
    const span = clip.bot - clip.top;
    ctx.save(); ctx.fillStyle = '#F4F8FF';
    for (const p of list) {
      const y = wrapY(p.y, p.v, t, clip.top, span), x = (((p.x + Math.sin(t * p.f + p.ph) * p.a) % (W + 100)) + W + 100) % (W + 100) - 50;
      if (x < clip.left) continue;
      ctx.globalAlpha = clamp01(Math.min((y - clip.top) / 60, (clip.bot - y) / 60)) * amt * 0.9;
      ctx.fillRect(Math.round(x), Math.round(y), size * p.z, size * p.z);
    }
    ctx.restore();
  }
  function drawRain(ctx, list, t, clip, amt, sc, W) {
    if (amt <= 0) return;
    const span = clip.bot - clip.top, w = Math.max(3, Math.round(sc * 0.6)), M = W + 220;
    ctx.save(); ctx.fillStyle = rgba(TEXT, 0.42 * amt);
    for (const d of list) {
      const y = wrapY(d.y, d.v, t, clip.top, span), h = d.len * sc, x = (((d.x - 0.22 * d.v * t) % M) + M) % M - 110;
      if (y + h > clip.bot || x < clip.left) continue;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    }
    ctx.restore();
  }
  function drawRipples(ctx, f, t, amt) {
    if (amt <= 0) return;
    const sc = f.scale;
    ctx.save(); ctx.fillStyle = TEXT;
    for (const d of FX.rip) {
      const q = (((t / d.per + d.ph) % 1) + 1) % 1, [x, y] = project(f, d.x, d.y, -0.5), rr = (1 + q * 3) * sc;
      ctx.globalAlpha = (1 - q) * 0.5 * amt;
      ctx.fillRect(Math.round(x - rr - sc), Math.round(y), sc, sc); ctx.fillRect(Math.round(x + rr), Math.round(y), sc, sc);
      ctx.fillRect(Math.round(x), Math.round(y - rr * SQ * 0.7), sc, sc); ctx.fillRect(Math.round(x), Math.round(y + rr * SQ * 0.7), sc, sc);
    }
    ctx.restore();
  }
  function drawSteam(ctx, items, f, t, amt) {
    if (amt <= 0 || S.time === 'day') return;
    for (const it of items) {
      const at = it.def.steamAt; if (!at) continue;
      const c = Math.cos(it.turn), s = Math.sin(it.turn), sc = f.scale;
      const bx = it.sx + (at[0] * c - at[1] * s) * sc, by = it.sy + ((at[0] * s + at[1] * c) * SQ - at[2]) * sc;
      ctx.save(); ctx.fillStyle = TEXT;
      for (let i = 0; i < 9; i++) {
        const q = ((t / 2.4 + i / 9) % 1 + 1) % 1, z = q < 0.45 ? 2 : 1;
        ctx.globalAlpha = Math.sin(q * Math.PI) * 0.5 * amt;
        ctx.fillRect(Math.round(bx + (Math.sin(q * 5 + i * 1.7) * 2.2 + (i % 3) - 1) * sc), Math.round(by - q * 17 * sc), z * sc, z * sc);
      }
      ctx.restore();
    }
  }
  function drawSky(ctx, W, H, t, wet) {
    const L = TIMES[S.time], fx = makeFx(W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, L.top); g.addColorStop(0.3, L.top); g.addColorStop(1, L.bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (L.stars > 0) {
      ctx.fillStyle = TEXT;
      for (const s of fx.stars) {
        ctx.globalAlpha = L.stars * (0.3 + 0.45 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph))) * (1 - (wet || 0) * 0.8);
        ctx.fillRect(Math.round((((s.x - 5 * t) % W) + W) % W), Math.round(s.y), 4 * s.z, 4 * s.z);
      }
      ctx.globalAlpha = 1;
    }
    if (S.time === 'day') {
      ctx.fillStyle = rgba('#FFFFFF', 0.85);
      for (const c of fx.clouds) {
        const x = (((c.x + c.v * t) % (W + c.w)) + W + c.w) % (W + c.w) - c.w;
        ctx.fillRect(Math.round(x), Math.round(c.y), Math.round(c.w), 28); ctx.fillRect(Math.round(x + c.w * 0.2), Math.round(c.y - 22), Math.round(c.w * 0.45), 24); ctx.fillRect(Math.round(x + c.w * 0.5), Math.round(c.y - 12), Math.round(c.w * 0.3), 14);
      }
    }
    const halo = ctx.createRadialGradient(W / 2, H * 0.58, 0, W / 2, H * 0.58, Math.max(W, H) * 0.45);
    halo.addColorStop(0, rgba(L.halo, S.time === 'day' ? 0.25 : 0.16)); halo.addColorStop(1, rgba(L.halo, 0));
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    const cityTop = H * 0.79;
    for (const b of fx.city) {
      ctx.fillStyle = L.city; ctx.fillRect(b.x, cityTop - b.h * (H / 1920), b.w, H);
      ctx.fillStyle = L.win; for (const [wx, wy] of b.wins) ctx.fillRect(wx, cityTop - b.h * (H / 1920) + wy * (H / 1920), 10, 10);
    }
    const mist = ctx.createLinearGradient(0, H * 0.6, 0, H);
    mist.addColorStop(0, rgba(L.top, 0)); mist.addColorStop(1, rgba(L.top, 0.72));
    ctx.fillStyle = mist; ctx.fillRect(0, H * 0.6, W, H * 0.4);
    if (wet) { ctx.fillStyle = rgba(L.ink, 0.35 * wet); ctx.fillRect(0, 0, W, H); }
  }

  // ---------------------------------------------------------------- the Short: shots, cameras, words
  function layoutFor(W, H) {
    if (H > W) return { tx: 80, ty: 280, tw: W - 220, line: 80, hook: 100, sub: 44, focus: [W / 2, H * 0.58], clip: { top: 660, bot: H, left: -100 }, wide: 6 };
    if (W === H) return { tx: 64, ty: 64, tw: W - 128, line: 60, hook: 72, sub: 32, focus: [W / 2, H * 0.66], clip: { top: 330, bot: H, left: -100 }, wide: 4 };
    return { tx: 80, ty: 96, tw: Math.round(W * 0.38), line: 66, hook: 80, sub: 34, focus: [W * 0.66, H * 0.6], clip: { top: 0, bot: H, left: W * 0.46 }, wide: 4 };
  }
  // For close shots: the view angle, near the one asked for, where nothing taller stands in front of the subject and it faces the camera.
  function clearAngle(ti, prefer) {
    const t = S.props[ti], dt = t && LIB[t.id]; if (!dt) return prefer;
    let best = prefer, bestScore = 1e9;
    for (const d of [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180]) {
      const th = rad(prefer + d), c = Math.cos(th), s = Math.sin(th);
      const r = rad(t.rot), fy = -Math.sin(r) * s + Math.cos(r) * c;
      let score = (1 - fy) * 6 + Math.abs(d) * 0.01;
      S.props.forEach((q, i) => {
        const dq = LIB[q.id]; if (i === ti || !dq) return;
        const dx = q.x - t.x, dy = q.y - t.y, rx = dx * c - dy * s, ry = dx * s + dy * c;
        if (ry <= 0) return;
        const reach = (Math.max(dq.w, dq.l) + Math.max(dt.w, dt.l)) * 0.45;
        if (Math.abs(rx) > reach) return;
        const cover = dq.n - ry * SQ;
        if (cover > 0) score += cover * (1 - Math.abs(rx) / reach);
      });
      if (score < bestScore - 0.01) { bestScore = score; best = prefer + d; }
    }
    return best;
  }
  function focusIndex(sh) {
    if (sh.fx === 'hook') return S.props[S.hero] ? S.hero : 0;
    if (sh.fx === 'petals') { const ti = S.props.findIndex((p) => LIB[p.id] && LIB[p.id].sway); return ti >= 0 ? ti : S.hero; }
    if (sh.focusId) { const fi = S.props.findIndex((p) => p.id === sh.focusId); if (fi >= 0) return fi; }
    if (sh.fx === 'close') {
      const words = (sh.cap.line || '').toLowerCase();
      const kw = (q) => KEYWORDS[q.id] || (LIB[q.id] && LIB[q.id].recipe ? [LIB[q.id].recipe.recipe].concat(RECIPES[LIB[q.id].recipe.recipe].label.split(' ')) : [(LIB[q.id] || {}).label || '']);
      const named = S.props.findIndex((q) => kw(q).some((k) => k && k.length > 2 && words.includes(k.toLowerCase())));
      const others = S.props.map((q, i) => i).filter((i) => i !== S.hero);
      return named >= 0 ? named : others.length ? others[(sh.k || 0) % others.length] : S.hero;
    }
    return -1;
  }
  function buildShots() {
    const w = S.words, shots = [];
    let t = 0;
    const push = (o) => { o.start = t; shots.push(o); t += o.dur; };
    push({ fx: 'hook', dur: 4.5, cap: { line: w.hook } });
    const tags = w.tag === 'ep' ? ['Ep. 1', 'Ep. 6', 'Ep. 12', 'Final ep.'] : ['Rule 1', 'Rule 2', 'Rule 3', 'Rule 4'];
    let k = 0;
    w.beats.forEach((b) => { if (b.line && b.line.trim()) { push({ fx: b.fx || 'close', dur: 5, cap: { tag: w.tag === 'none' ? '' : tags[k], line: b.line.trim() }, k, focusId: b.focus || null }); k++; } });
    push({ fx: 'end', dur: 5, cap: { line: w.ask, sub: w.cta, sub2: w.handle ? w.handle : '' } });
    shots.forEach((sh) => {
      sh.fi = focusIndex(sh);
      const prefer = S.view + (sh.fx === 'petals' ? 48 : sh.fx === 'close' ? (sh.k || 0) * 40 : 0);
      sh.th0 = sh.fi >= 0 ? clearAngle(sh.fi, prefer) : prefer;
    });
    return { shots, total: t };
  }
  let SHOTS = buildShots();
  function firstIdx(pred) { return S.props.findIndex((p) => LIB[p.id] && pred(LIB[p.id])); }
  function drivePath(i, lt, dur) {
    const p = S.props[i], rot = rad(p.rot), dir = [-Math.sin(rot), Math.cos(rot)], perp = [dir[1], -dir[0]];
    let D = 50;
    while (D > 10) { const sx = p.x - dir[0] * D, sy = p.y - dir[1] * D; if (sx > 6 && sx < 94 && sy > 6 && sy < 94) break; D -= 2; }
    const at = (tt) => { const e = eo(seg(tt, -0.4, dur * 0.68)), off = 8 * (1 - e) * (1 - e); return [p.x - dir[0] * D * (1 - e) + perp[0] * off, p.y - dir[1] * D * (1 - e) + perp[1] * off]; };
    const [x, y] = at(lt), [x2, y2] = at(lt + 0.02), moving = Math.hypot(x2 - x, y2 - y) > 1e-4;
    const a = lt - dur * 0.68, hop = a > 0 ? 1.3 * Math.max(0, Math.sin(a * 14)) * Math.exp(-a * 4) : 0;
    return { i, x, y, rot: moving ? Math.atan2(y2 - y, x2 - x) - Math.PI / 2 : rot, hop, mid: [p.x - dir[0] * D * 0.4, p.y - dir[1] * D * 0.4], dir };
  }
  function frameFor(sh, lt, W, H, L) {
    const A = TIMES[S.time], base = rad(S.view), wide = L.wide;
    const f = { time: S.time, t: lt, glow: A.glow, bloom: null, sway: 0.5, wet: S.amb.rain ? 0.6 : 0, scale: wide, theta: base + rad(lerp(-28, 0, lt / sh.dur)) };
    const amt = { petals: S.amb.petals ? 0.35 : 0, near: 0, snow: S.amb.snow ? 0.5 : 0, rain: S.amb.rain ? 0.6 : 0, steam: 1, arrow: 0 };
    let focus = [50, 50, 14], tx = L.focus[0], ty = L.focus[1];
    let fx = sh.fx;
    const vi = firstIdx((d) => d.vehicle);
    if (fx === 'drive' && vi < 0) fx = 'close';
    const hero = S.props[S.hero] || S.props[0];
    if (fx === 'hook') {
      const hp = S.props[sh.fi] || hero;
      if (hp && LIB[hp.id]) focus = [hp.x, hp.y, LIB[hp.id].n * 0.45];
      f.scale = wide + 3; f.theta = rad((sh.th0 ?? S.view) + lerp(-8, 6, lt / sh.dur)); ty += H > W ? 90 : 30;
      f.bloom = eo(seg(lt, 0, 1.9)); f.glow *= 0.12 + 0.88 * eo(seg(lt, 1.5, 2.3)) * f.bloom; amt.steam = seg(lt, 2.2, 3);
    } else if (fx === 'lights') {
      f.glow *= 1 + Math.sin(Math.PI * seg(lt, 1.6, 2.6)) * 0.35;
    } else if (fx === 'petals') {
      const p = S.props[sh.fi] || hero;
      if (p && LIB[p.id]) focus = [p.x, p.y, LIB[p.id].n * 0.55];
      f.scale = wide + 2; f.theta = rad((sh.th0 ?? S.view + 48) + lerp(-9, 9, lt / sh.dur)); ty += H > W ? 90 : 10;
      const gust = eo(seg(lt, 0.2, 1.2)); f.sway = (0.5 + 1.4 * gust) * (1 + 0.35 * Math.sin(lt * 0.9));
      amt.petals = 0.45 + 0.55 * gust; amt.near = 0.9 * gust;
    } else if (fx === 'rain') {
      f.theta = base + rad(lerp(118, 146, lt / sh.dur)); const wet = eo(seg(lt, 1.7, 2.4)); f.wet = Math.max(f.wet, wet); amt.rain = Math.max(amt.rain, wet);
    } else if (fx === 'snow') {
      f.theta = base + rad(lerp(50, 80, lt / sh.dur)); amt.snow = Math.max(amt.snow, eo(seg(lt, 0.6, 1.6)));
    } else if (fx === 'drive') {
      const d = drivePath(vi, lt, sh.dur); f.drive = d; focus = [d.mid[0], d.mid[1], 4];
      f.scale = wide + 1; f.theta = -Math.atan2(d.dir[1], d.dir[0]) + rad(lerp(18, 26, lt / sh.dur)); ty += H > W ? 60 : 20;
      amt.arrow = eo(seg(lt, sh.dur * 0.68 + 0.3, sh.dur * 0.68 + 0.7)); amt.at = [S.props[vi].x, S.props[vi].y, LIB[S.props[vi].id].n + 6];
    } else if (fx === 'close') {
      const p = S.props[sh.fi];
      if (p && LIB[p.id]) focus = [p.x, p.y, LIB[p.id].n * 0.5];
      f.scale = wide + 2; f.theta = rad((sh.th0 ?? S.view) + lerp(-10, 10, lt / sh.dur)); ty += H > W ? 130 : 10;
    } else if (fx === 'end') {
      f.theta = base + rad(lerp(-20, 10, lt / sh.dur));
    }
    cam(f, focus, tx, ty);
    return { f, amt };
  }

  // words on the canvas, word by word
      function wrap(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
    let cur = [], cw = 0; const sp = ctx.measureText(' ').width;
    for (const w of words) {
      const ww = ctx.measureText(w).width;
      if (cur.length && cw + sp + ww > maxW) { lines.push(cur); cur = []; cw = 0; }
      cur.push({ w, ww, x: cur.length ? cw + sp : 0 }); cw = cur.length === 1 ? ww : cw + sp + ww;
    }
    if (cur.length) lines.push(cur);
    return lines;
  }
  function fitLines(ctx, text, font, size, maxW, maxLines) {
    let s = size, lines;
    for (let i = 0; i < 8; i++) { ctx.font = `700 ${s}px ${font}`; lines = wrap(ctx, text, maxW); if (lines.length <= maxLines) break; s = Math.round(s * 0.9); }
    return { lines, size: s };
  }
  function drawWords(ctx, lines, x, y, lh, t, t0, ink) {
    let i = 0;
    for (let r = 0; r < lines.length; r++) for (const w of lines[r]) {
      const p = eo(seg(t, t0 + i * 0.11, t0 + i * 0.11 + 0.5)); i++;
      if (p <= 0) continue;
      ctx.globalAlpha = p;
      const xx = x + w.x + (1 - p) * 30, yy = y + r * lh;
      ctx.fillStyle = ink; ctx.fillText(w.w, xx, yy + Math.round(lh * 0.07));
      ctx.fillStyle = TEXT; ctx.fillText(w.w, xx, yy);
    }
    ctx.globalAlpha = 1;
  }
  function drawCaption(ctx, sh, lt, L, W, H) {
    const cap = sh.cap, A = TIMES[S.time];
    ctx.save(); ctx.textBaseline = 'top';
    let y = L.ty;
    const blocks = [];
    // measure first, so the scrim fits
    let tag = null;
    if (cap.tag) { ctx.font = `700 ${Math.round(L.sub * 1.05)}px ${FONT_D}`; tag = { w: ctx.measureText(cap.tag).width + 44, h: Math.round(L.sub * 1.05) + 26 }; }
    const big = fitLines(ctx, cap.line, FONT_D, sh.fx === 'hook' ? L.hook : sh.fx === 'end' ? Math.round(L.line * 1.1) : L.line, L.tw, sh.fx === 'hook' ? 4 : 3);
    const lh = Math.round(big.size * 1.06);
    let h = (tag ? tag.h + 22 : 0) + big.lines.length * lh;
    ctx.font = `700 ${L.sub}px ${FONT_B}`;
    const subs = [cap.sub, cap.sub2].filter(Boolean).map((s) => wrap(ctx, s, L.tw));
    subs.forEach((s) => { h += 18 + s.length * Math.round(L.sub * 1.25); });
    if (A.scrim > 0) {
      const maxw = Math.max(tag ? tag.w : 0, ...big.lines.map((ln) => { const last = ln[ln.length - 1]; return last.x + last.ww; }));
      ctx.fillStyle = rgba(A.ink, A.scrim); ctx.fillRect(L.tx - 26, L.ty - 24, Math.min(L.tw, maxw) + 52, h + 48);
    }
    if (tag) {
      const p = eob(seg(lt, 0.15, 0.6), 1.6), a = seg(lt, 0.15, 0.35);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(L.tx, y + tag.h); ctx.scale(0.6 + 0.4 * p, 0.6 + 0.4 * p);
      ctx.fillStyle = mixHex('#FF7A59', A.ink, 0.45); ctx.fillRect(6, -tag.h + 6, tag.w, tag.h);
      ctx.fillStyle = '#FF7A59'; ctx.fillRect(0, -tag.h, tag.w, tag.h);
      ctx.fillStyle = A.ink; ctx.font = `700 ${Math.round(L.sub * 1.05)}px ${FONT_D}`; ctx.fillText(cap.tag, 22, -tag.h + 11);
      ctx.restore();
      y += tag.h + 22;
    }
    ctx.font = `700 ${big.size}px ${FONT_D}`;
    drawWords(ctx, big.lines, L.tx, y, lh, lt, sh.fx === 'hook' ? -0.9 : sh.fx === 'end' ? 0.2 : 0.45, A.ink);
    y += big.lines.length * lh;
    ctx.font = `700 ${L.sub}px ${FONT_B}`;
    subs.forEach((s, j) => {
      y += 18;
      const a = eo(seg(lt, (sh.fx === 'end' ? 1.3 : 2.0) + j * 0.7, (sh.fx === 'end' ? 1.8 : 2.5) + j * 0.7));
      ctx.globalAlpha = a;
      s.forEach((ln, r) => { const txt = ln.map((w) => w.w).join(' '); ctx.fillStyle = A.ink; ctx.fillText(txt, L.tx + (1 - a) * 30, y + r * Math.round(L.sub * 1.25) + 4); ctx.fillStyle = j ? '#FFB7D5' : TEXT; ctx.fillText(txt, L.tx + (1 - a) * 30, y + r * Math.round(L.sub * 1.25)); });
      ctx.globalAlpha = 1;
      y += s.length * Math.round(L.sub * 1.25);
    });
    ctx.restore();
  }
  function drawArrow(ctx, f, at, a, t) {
    if (a <= 0) return;
    const [x, y0] = project(f, at[0], at[1], at[2]), u = f.scale, y = y0 - 8 * Math.abs(Math.sin(t * 3)) - (1 - a) * 30;
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#FFB7D5';
    [[-3, 0], [-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1], [3, 0], [-2, 0], [-1, 1], [0, 2], [1, 1], [2, 0], [-1, 0], [0, 1], [1, 0], [0, 0], [0, -1], [0, -2], [0, -3]]
      .forEach(([i, j]) => ctx.fillRect(Math.round(x + (i - 0.5) * u), Math.round(y + j * u), u, u));
    ctx.restore();
  }

  // ---------------------------------------------------------------- one frame
  function renderShort(t) {
    const W = cv.width, H = cv.height, L = layoutFor(W, H);
    t = clamp(t, 0, SHOTS.total - 0.001);
    const sh = SHOTS.shots.find((s) => t >= s.start && t < s.start + s.dur) || SHOTS.shots[SHOTS.shots.length - 1];
    const lt = t - sh.start, { f, amt } = frameFor(sh, lt, W, H, L);
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    drawSky(cx, W, H, t, f.wet);
    makeFx(W, H);
    f.onGround = (c) => drawRipples(c, f, lt, amt.rain);
    const items = drawWorld(cx, f);
    drawLights(cx, items, f);
    drawSteam(cx, items, f, lt, amt.steam);
    const px = Math.max(4, f.scale);
    drawSnow(cx, FX.snow, t, L.clip, amt.snow, px, W);
    drawPetals(cx, FX.petals, t, L.clip, amt.petals, px, W);
    drawPetals(cx, FX.near, t * 1.5, L.clip, amt.near, px * 2, W);
    drawRain(cx, FX.rain, t, L.clip, amt.rain, f.scale, W);
    if (amt.arrow) drawArrow(cx, f, amt.at, amt.arrow, lt);
    drawCaption(cx, sh, lt, L, W, H);
  }
  function renderArrange(t) {
    const W = cv.width, H = cv.height, L = layoutFor(W, H);
    const f = { time: S.time, t, glow: TIMES[S.time].glow, bloom: null, sway: 0.5, wet: S.amb.rain ? 0.6 : 0, scale: L.wide, theta: rad(S.view) };
    cam(f, [50, 50, 14], W / 2, H > W ? H * 0.56 : H * 0.6);
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    drawSky(cx, W, H, t, f.wet);
    makeFx(W, H);
    f.onGround = (c) => {
      c.save(); c.strokeStyle = rgba(TEXT, 0.22); c.lineWidth = 2;
      for (let k = 0; k <= 100; k += 10) {
        let a = project(f, k, 0, 0), b = project(f, k, 100, 0); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
        a = project(f, 0, k, 0); b = project(f, 100, k, 0); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      }
      const p = S.props[sel];
      if (p && LIB[p.id]) {
        const d = LIB[p.id], r = rad(p.rot), cs = Math.cos(r), sn = Math.sin(r), hw = d.w / 2 + 2, hl = d.l / 2 + 2;
        const pts = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(([u, v]) => project(f, p.x + u * cs - v * sn, p.y + u * sn + v * cs, 0));
        c.strokeStyle = '#FFE27A'; c.lineWidth = 6; c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.stroke();
      }
      c.restore();
    };
    const items = drawWorld(cx, f);
    drawLights(cx, items, f);
    drawSteam(cx, items, f, t, 1);
    const px = Math.max(4, f.scale), clip = { top: 0, bot: H, left: -100 };
    drawSnow(cx, FX.snow, t, clip, S.amb.snow ? 0.5 : 0, px, W);
    drawPetals(cx, FX.petals, t, clip, S.amb.petals ? 0.35 : 0, px, W);
    drawRain(cx, FX.rain, t, clip, S.amb.rain ? 0.6 : 0, f.scale, W);
    lastArrange = { f, items };
  }


  // ---------------------------------------------------------------- the public face of one diorama
  function setAspect(a) {
    const [w, h] = ASPECTS[a] || ASPECTS['9:16'];
    S.aspect = ASPECTS[a] ? a : '9:16';
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  }
  function changed() { if (S.props.length && !S.props[S.hero]) S.hero = 0; SHOTS = buildShots(); emit('change', S); }
  function frame(now) {
    if (!running) return;
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0; lastNow = now;
    if (recording) {
      T = (now - recording.start) / 1000;
      if (T >= SHOTS.total) { renderShort(SHOTS.total - 0.001); if (!recording.stopping) { recording.stopping = true; recording.rec.stop(); } }
      else renderShort(T);
      emit('progress', clamp01(T / SHOTS.total));
    } else if (mode === 'arrange') renderArrange(now / 1000);
    else {
      if (playing) { T += dt; if (T >= SHOTS.total) { if (opts.loop === false) { T = SHOTS.total - 0.001; playing = false; emit('ended'); } else T = 0; } }
      renderShort(T);
    }
    emit('frame', T);
    raf = requestAnimationFrame(frame);
  }
  function pickMime() {
    const list = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    return list.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
  }
  /** Record the whole Short in real time. Resolves with { blob, type, ext }. */
  function record(o = {}) {
    if (recording) return Promise.reject(new Error('Already recording.'));
    if (typeof MediaRecorder === 'undefined' || !cv.captureStream) return Promise.reject(new Error('This browser can\u2019t record video. Try Chrome, Edge or Safari.'));
    return new Promise((resolve, reject) => {
      const mime = pickMime(), stream = cv.captureStream(o.fps || 30);
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: o.bitrate || 9e6 } : undefined), chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onerror = (e) => { recording = null; reject(e.error || new Error('Recording failed.')); };
      rec.onstop = () => {
        const type = rec.mimeType || mime || 'video/webm', ext = type.includes('mp4') ? 'mp4' : 'webm';
        recording = null; stream.getTracks().forEach((t) => t.stop());
        const out = { blob: new Blob(chunks, { type }), type, ext };
        emit('recorded', out); resolve(out);
      };
      mode = 'play'; T = 0; playing = true; renderShort(0);
      recording = { rec, start: performance.now() };
      if (!running) start();
      rec.start(250);
    });
  }
  function start() { if (running) return api; running = true; lastNow = 0; raf = requestAnimationFrame(frame); return api; }
  function stop() { running = false; cancelAnimationFrame(raf); return api; }
  /** Everything needed to rebuild this scene later, as a JSON string. */
  function serialize() {
    const gen = [];
    for (const p of S.props) { const d = LIB[p.id]; if (d && d.recipe && !gen.find((g) => g.id === p.id)) gen.push(Object.assign({ id: p.id }, d.recipe)); }
    return JSON.stringify(Object.assign({}, S, { gen, custom: (S.custom || []).map((c) => ({ id: c.id, label: c.label, w: c.w, l: c.l, n: c.n, strip: c.strip, glow: c.glow || null, lights: c.lights || [], looks: c.looks || null })) }));
  }
  /** Load a scene saved with serialize() (an object or the JSON string). */
  async function load(obj) {
    if (typeof obj === 'string') obj = JSON.parse(obj);
    await ready();
    const s = Object.assign(presetState('ramen'), obj);
    s.amb = Object.assign({ petals: false, snow: false, rain: false }, obj.amb || {});
    for (const g of s.gen || []) recipeProp(g.recipe, g.settings);
    for (const c of s.custom || []) {
      if (LIB[c.id]) continue;
      const im = await loadImage(c.strip), can = mkCanvas(im.width, im.height); can.getContext('2d').drawImage(im, 0, 0);
      let mask = null; if (c.glow) { const gm = await loadImage(c.glow); mask = mkCanvas(gm.width, gm.height); mask.getContext('2d').drawImage(gm, 0, 0); }
      addCustomDef({ id: c.id, label: c.label, w: c.w, l: c.l, n: c.n, canvas: can, mask, lights: c.lights, looks: c.looks });
    }
    s.props = (s.props || []).filter((p) => LIB[p.id]);
    S = s; sel = -1; T = 0; setAspect(S.aspect || '9:16'); changed();
    return api;
  }
  /** Build a scene from plain words. Returns what was used; see describeScene(). */
  function describe(text) {
    const r = describeScene(text, S);
    if (r.ok) { const keep = S.custom || [], aspect = S.aspect; S = r.st; S.custom = keep; S.aspect = aspect; sel = -1; T = 0; playing = true; changed(); }
    else if (r.time || r.rain || r.snow || r.petals) { if (r.time) S.time = r.time; if (r.rain) S.amb.rain = true; if (r.snow) S.amb.snow = true; if (r.petals) S.amb.petals = true; changed(); }
    emit('described', r);
    return r;
  }
  /** Start from one of the ready-made corners ('ramen', 'busstop', 'konbini', 'park', 'snow'), optionally with your words. */
  function usePreset(key, words) { const keep = S.custom || [], aspect = S.aspect, handle = S.words && S.words.handle; S = presetState(key, words); S.custom = keep; S.aspect = aspect; if (handle && !S.words.handle) S.words.handle = handle; sel = -1; T = 0; playing = true; changed(); return api; }
  function applyIdea(idea) { return usePreset(PLACES[idea.place].preset, { hook: idea.hook, tag: idea.tag, beats: idea.beats, ask: idea.ask, cta: idea.cta, handle: (S.words && S.words.handle) || '' }); }
  /** Put a prop in the scene. Returns its index. */
  function addProp(id, x, y, rot = 0) {
    if (!LIB[id]) throw new Error(`No prop called "${id}". Register it first.`);
    if (x == null || y == null) {
      const spots = [[50, 50], [30, 30], [70, 30], [30, 70], [70, 70], [50, 20], [20, 50], [80, 50], [50, 82]];
      const free = spots.find(([a, b]) => S.props.every((p) => Math.hypot(p.x - a, p.y - b) > 14)) || [50, 50];
      [x, y] = free;
    }
    S.props.push({ id, x, y, rot }); changed();
    return S.props.length - 1;
  }
  function png() { return canvasBlob(cv, 'image/png'); }

  setAspect(S.aspect || opts.aspect || '9:16');
  const api = {
    canvas: cv,
    get scene() { return S; }, set scene(v) { S = v; changed(); },
    get S() { return S; }, set S(v) { S = v; },
    get time() { return T; }, set time(v) { T = clamp(v, 0, SHOTS.total - 0.001); },
    get T() { return T; }, set T(v) { T = v; },
    get playing() { return playing; }, set playing(v) { playing = !!v; },
    get mode() { return mode; }, set mode(v) { mode = v === 'arrange' ? 'arrange' : 'play'; },
    get sel() { return sel; }, set sel(v) { sel = v; },
    get shots() { return SHOTS; }, get duration() { return SHOTS.total; }, get lastArrange() { return lastArrange; }, get recording() { return !!recording; },
    on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return () => { listeners[name] = listeners[name].filter((f) => f !== fn); }; },
    changed, setAspect, start, stop, record, png, serialize, load, describe, usePreset, applyIdea, addProp,
    play() { playing = true; mode = 'play'; start(); return api; }, pause() { playing = false; return api; },
    seek(t) { T = clamp(t, 0, SHOTS.total - 0.001); return api; },
    render(t) { if (t != null) T = t; if (mode === 'arrange') renderArrange(performance.now() / 1000); else renderShort(T); return api; },
    project: (f, x, y, z) => project(f, x, y, z), unproject: (f, sx, sy) => unproject(f, sx, sy),
  };
  return api;
}
