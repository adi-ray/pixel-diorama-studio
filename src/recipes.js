// Recipes: small programs that build a whole prop from a few settings, in real time, with the Voxels API.
// Settings: color, color2 (roof, cap, awning…), size (0.6–1.6), tall, round, material ('stone' | 'wood' | 'brick' | 'metal' | 'glass'),
// autumn, snowy, glow, floors, seed. Every recipe makes original art.
import { Voxels, toRgb, COLORS } from './voxels.js';
import { rng } from './util.js';

const R = (x) => Math.max(1, Math.round(x));
const dim = (c, k) => toRgb(c).map((v) => Math.max(0, Math.min(255, v * k)));
const WARM = '#FFE7AE';

function house(p) {
  const s = p.size, W = R(24 * s), L = R(18 * s), floors = p.floors || 1, wallH = R(12 * s) + (floors - 1) * R(10 * s), roofH = Math.ceil(L / 2) + 2;
  const v = new Voxels(W + 4, L + 4, wallH + roofH + 6), x0 = 2, x1 = x0 + W - 1, y0 = 2, y1 = y0 + L - 1;
  const wall = p.color || (p.material === 'brick' ? 'brick' : p.material === 'wood' ? 'wood' : p.material === 'stone' ? 'stone' : 'cream');
  const roof = p.color2 || (p.snowy ? 'snow' : 'red');
  v.box(x0, y0, 0, x1, y1, wallH - 1, wall);
  if (p.material === 'brick' || p.material === 'stone') v.paint((x, y, z) => (z % 3 === 0) || ((x + (Math.floor(z / 3) % 2) * 2) % 5 === 0 && (y === y0 || y === y1)), dim(wall, 0.86));
  if (p.material === 'wood') v.paint((x, y, z) => z % 2 === 0, dim(wall, 0.88));
  v.box(x0, y0, 0, x1, y1, 0, dim(wall, 0.75));
  const mid = Math.floor((x0 + x1) / 2);
  v.box(mid - 1, y1, 1, mid + 1, y1, Math.min(7, wallH - 2), 'chocolate');
  for (let f = 0; f < floors; f++) {
    const zb = 4 + f * R(10 * s), zt = zb + 2;
    for (const wx of [x0 + 2, x1 - 4]) { if (f === 0 && Math.abs(wx + 1 - mid) < 3) continue; v.box(wx - 1, y1, zb - 1, wx + 3, y1, zt + 1, 'white'); v.box(wx, y1, zb, wx + 2, y1, zt, WARM, { glow: true }); }
    for (const sx of [x0, x1]) { const cy = Math.floor((y0 + y1) / 2); v.box(sx, cy - 1, zb, sx, cy + 1, zt, WARM, { glow: true }); }
  }
  v.gableRoof(x0, y0, x1, y1, wallH, roofH, roof, { overhang: 1 });
  for (let k = 0; k < roofH; k++) { const half = ((y1 - y0) / 2) * (1 - k / roofH) - 1; if (half < 0.5) break; const cy = (y0 + y1) / 2; v.box(x0, cy - half, wallH + k, x0, cy + half, wallH + k, wall); v.box(x1, cy - half, wallH + k, x1, cy + half, wallH + k, wall); }
  v.box(x1 - 5, y0 + 3, wallH + 2, x1 - 4, y0 + 4, wallH + roofH + 1, p.material === 'brick' ? 'charcoal' : 'brick');
  return v;
}

function tower(p) {
  const s = p.size, r = R(7 * s), H = R((p.tall ? 46 : 34) * s), round = p.round !== false;
  const v = new Voxels(r * 2 + 6, r * 2 + 6, H + R(14 * s)), c = r + 3;
  const wall = p.color || (p.material === 'brick' ? 'brick' : p.material === 'wood' ? 'wood' : 'stone');
  if (round) v.cylinder(c, c, 0, H - 1, r, wall); else v.box(c - r, c - r, 0, c + r, c + r, H - 1, wall);
  v.paint((x, y, z) => z % 4 === 0, dim(wall, 0.85));
  v.box(c - 1, c + r - (round ? 0 : 0), 1, c + 1, c + r, 6, 'chocolate');
  for (let z = 12; z < H - 4; z += 9) { v.box(c - 1, c + r, z, c, c + r, z + 2, WARM, { glow: true }); v.box(c + r, c, z + 4, c + r, c + 1, z + 6, WARM, { glow: true }); }
  if (p.material === 'stone' && !p.color2) {
    v.cylinder(c, c, H, H + 1, r + 1, wall);
    for (let a = 0; a < 16; a += 2) { const ang = (a / 16) * Math.PI * 2; v.box(c + Math.cos(ang) * r - 1, c + Math.sin(ang) * r - 1, H + 2, c + Math.cos(ang) * r, c + Math.sin(ang) * r, H + 3, wall); }
  } else if (round) v.cone(c, c, H, H + R(12 * s), r + 2, 0.5, p.color2 || 'navy');
  else v.hipRoof(c - r, c - r, c + r, c + r, H, R(10 * s), p.color2 || 'navy');
  return v;
}

function castle(p) {
  const s = p.size, W = R(46 * s), L = R(38 * s), wallH = R(14 * s), tr = R(6 * s), tH = R(26 * s);
  const v = new Voxels(W + 6, L + 6, tH + R(14 * s)), x0 = 3, x1 = x0 + W - 1, y0 = 3, y1 = y0 + L - 1;
  const stone = p.color || 'stone', roof = p.color2 || 'blue', r = rng(p.seed || 7);
  const wallBox = (a, b, c, d) => { v.box(a, b, 0, c, d, wallH - 1, stone); for (let x = a; x <= c; x += 2) for (let y = b; y <= d; y += 2) if (x === a || x === c || y === b || y === d) v.box(x, y, wallH, x, y, wallH + 1, stone); };
  wallBox(x0, y1 - 2, x1, y1); wallBox(x0, y0, x1, y0 + 2); wallBox(x0, y0, x0 + 2, y1); wallBox(x1 - 2, y0, x1, y1);
  v.paint((x, y, z) => r() < 0.18, dim(stone, 0.85));
  const mid = Math.floor((x0 + x1) / 2);
  v.carve(mid - 3, y1 - 2, 0, mid + 3, y1, 8); v.box(mid - 3, y1 - 1, 0, mid + 3, y1 - 1, 7, 'chocolate');
  for (const [cx, cy] of [[x0 + 2, y0 + 2], [x1 - 2, y0 + 2], [x0 + 2, y1 - 2], [x1 - 2, y1 - 2]]) {
    v.cylinder(cx, cy, 0, tH - 1, tr, stone); v.cone(cx, cy, tH, tH + R(10 * s), tr + 2, 0.5, roof);
    v.box(cx, cy + tr, tH - 9, cx, cy + tr, tH - 7, WARM, { glow: true });
  }
  const kx = mid, ky = Math.floor((y0 + y1) / 2) - 2, kr = R(8 * s), kH = tH + R(4 * s);
  v.box(kx - kr, ky - kr, 0, kx + kr, ky + kr, kH - 1, dim(stone, 0.95));
  v.hipRoof(kx - kr, ky - kr, kx + kr, ky + kr, kH, R(9 * s), roof);
  for (let z = 10; z < kH - 3; z += 7) v.box(kx - 1, ky + kr, z, kx + 1, ky + kr, z + 2, WARM, { glow: true });
  v.tube([kx, ky, kH + R(9 * s) - 1], [kx, ky, kH + R(9 * s) + 4], 0.5, 'charcoal'); v.box(kx + 1, ky, kH + R(9 * s) + 2, kx + 4, ky, kH + R(9 * s) + 4, p.color2 ? 'red' : 'coral');
  return v;
}

function fence(p) {
  const s = p.size, W = R(36 * s), stone = p.material === 'stone' || p.material === 'brick';
  const v = new Voxels(W + 2, stone ? 6 : 4, R((stone ? 10 : 9) * s) + 2), r = rng(p.seed || 3);
  if (stone) { const c = p.color || (p.material === 'brick' ? 'brick' : 'stone'); v.box(1, 1, 0, W, 4, R(8 * s), c); v.paint(() => r() < 0.25, dim(c, 0.82)); for (let x = 1; x <= W; x += 4) v.box(x, 1, R(8 * s) + 1, x + 1, 4, R(8 * s) + 2, c); }
  else { const c = p.color || 'white'; for (let x = 1; x <= W; x += 4) v.box(x, 1, 0, x + 1, 2, R(8 * s), c); v.box(1, 1, R(3 * s), W, 1, R(3 * s), dim(c, 0.9)); v.box(1, 1, R(6 * s), W, 1, R(6 * s), dim(c, 0.9)); }
  return v;
}

function pine(p) {
  const s = p.size * (p.tall ? 1.3 : 1), H = R(44 * s), v = new Voxels(R(30 * s) + 4, R(30 * s) + 4, H + 2), c = Math.floor(v.w / 2);
  const leaf = p.color || 'forest';
  v.cylinder(c, c, 0, R(8 * s), 1.6, 'chocolate');
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const z0 = R(6 * s) + t * R(9 * s), z1 = z0 + R(13 * s), r0 = R((14 - t * 3) * s);
    v.cone(c, c, z0, z1, r0, 0.8, (x, y, z) => ((x + y + z) % 5 === 0 ? dim(leaf, 1.2) : leaf));
    if (p.snowy) v.paint((x, y, z) => z >= z0 + 1 && !v.has(x, y, z + 1) && (x + y) % 2 === 0, 'snow');
  }
  return v;
}

function leafy(p) {
  const s = p.size * (p.tall ? 1.25 : 1), v = new Voxels(R(36 * s) + 4, R(36 * s) + 4, R(42 * s) + 4), c = Math.floor(v.w / 2);
  const leaf = p.color || (p.autumn ? 'amber' : 'green'), r = rng(p.seed || 11);
  v.cylinder(c, c, 0, R(16 * s), 2.4, 'chocolate');
  v.tube([c, c, R(12 * s)], [c - R(7 * s), c - 2, R(20 * s)], 1, 'chocolate'); v.tube([c, c, R(13 * s)], [c + R(7 * s), c + 2, R(21 * s)], 1, 'chocolate');
  const clumps = [[0, 0, 26, 13, 13, 9], [-8, -3, 21, 9, 8, 7], [8, 3, 22, 9, 9, 7], [1, 7, 23, 8, 7, 6], [-2, -6, 31, 8, 8, 6]];
  clumps.forEach(([dx, dy, z, rx, ry, rz], i) => {
    const col = p.autumn && !p.color ? ['amber', 'orange', 'gold', 'red'][Math.floor(r() * 4)] : leaf;
    v.foliage(c + dx * s, c + dy * s, z * s, rx * s, ry * s, rz * s, col, { seed: (p.seed || 1) + i });
  });
  if (p.snowy) v.paint((x, y, z) => z > 18 * s && !v.has(x, y, z + 1), 'snow');
  return v;
}

function bush(p) {
  const s = p.size, W = R(16 * s), v = new Voxels(W + 4, R(12 * s) + 4, R(10 * s) + 3), r = rng(p.seed || 5);
  v.foliage(v.w / 2, v.l / 2, R(4 * s), W / 2, R(6 * s), R(5 * s), p.color || 'green', { seed: p.seed || 2 });
  if (p.flowers) v.paint((x, y, z) => !v.has(x, y, z + 1) && r() < 0.35, p.color2 || 'pink');
  if (p.snowy) v.paint((x, y, z) => !v.has(x, y, z + 1), 'snow');
  return v;
}

function rock(p) {
  const s = p.size, v = new Voxels(R(18 * s) + 2, R(14 * s) + 2, R(11 * s) + 2), c = p.color || 'stone';
  v.foliage(v.w / 2, v.l / 2, R(3 * s), R(8 * s), R(6 * s), R(8 * s), c, { seed: p.seed || 4, jitter: 0.5 });
  v.foliage(v.w / 2 + 4 * s, v.l / 2 + 1, R(2 * s), R(4 * s), R(4 * s), R(4 * s), dim(c, 0.9), { seed: 9, jitter: 0.5 });
  if (p.mossy) v.paint((x, y, z) => !v.has(x, y, z + 1) && (x + y) % 3 === 0, 'forest');
  if (p.snowy) v.paint((x, y, z) => !v.has(x, y, z + 1), 'snow');
  return v;
}

function car(p) {
  const s = p.size, W = R(12 * s), L = R(22 * s), v = new Voxels(W + 2, L + 2, R(13 * s) + 2), x0 = 1, x1 = x0 + W - 1, y0 = 1, y1 = y0 + L - 1;
  const body = p.color || 'sky', glass = '#BFE3F2';
  v.box(x0, y0, 2, x1, y1, R(6 * s), body);
  v.box(x0 + 1, y0 + 4, R(6 * s) + 1, x1 - 1, y1 - 5, R(11 * s), body);
  v.box(x0 + 1, y1 - 5, R(6 * s) + 1, x1 - 1, y1 - 5, R(10 * s), glass); v.box(x0 + 1, y0 + 4, R(6 * s) + 1, x1 - 1, y0 + 4, R(10 * s), glass);
  v.box(x0, y0 + 6, R(7 * s), x0, y1 - 7, R(10 * s), glass); v.box(x1, y0 + 6, R(7 * s), x1, y1 - 7, R(10 * s), glass);
  v.box(x0 + 1, y0 + 5, R(11 * s), x1 - 1, y1 - 6, R(11 * s), dim(body, 1.12));
  for (const cy of [y0 + 4, y1 - 4]) { v.cylinderX(cy, 3, x0 - 1, x0, 2.6, 'black'); v.cylinderX(cy, 3, x1, x1 + 1, 2.6, 'black'); }
  v.box(x0 + 1, y1, 4, x0 + 2, y1, 5, '#FFF4C0', { glow: true }); v.box(x1 - 2, y1, 4, x1 - 1, y1, 5, '#FFF4C0', { glow: true });
  v.box(x0 + 1, y0, 4, x0 + 2, y0, 5, '#FF5A5A', { glow: true }); v.box(x1 - 2, y0, 4, x1 - 1, y0, 5, '#FF5A5A', { glow: true });
  return v;
}

function train(p) {
  const s = p.size, W = R(14 * s), L = R(40 * s), H = R(16 * s), v = new Voxels(W + 2, L + 2, H + 4), x0 = 1, x1 = x0 + W - 1, y0 = 1, y1 = y0 + L - 1;
  const body = p.color || 'cream', band = p.color2 || 'green';
  v.box(x0, y0, 2, x1, y1, H, body); v.box(x0, y0, 4, x1, y1, 6, band);
  for (let y = y0 + 3; y < y1 - 3; y += 6) { v.box(x0, y, 8, x0, y + 3, 12, WARM, { glow: true }); v.box(x1, y, 8, x1, y + 3, 12, WARM, { glow: true }); }
  v.box(x0 + 2, y1, 8, x1 - 2, y1, 12, '#BFE3F2'); v.box(x0 + 2, y1, 3, x0 + 3, y1, 4, '#FFF4C0', { glow: true }); v.box(x1 - 3, y1, 3, x1 - 2, y1, 4, '#FFF4C0', { glow: true });
  v.box(x0 + 1, y0 + 1, H + 1, x1 - 1, y1 - 1, H + 1, dim(body, 0.9)); v.tube([x0 + W / 2, y0 + L / 2, H + 1], [x0 + W / 2, y0 + L / 2, H + 3], 0.6, 'charcoal');
  for (const cy of [y0 + 5, y0 + 10, y1 - 10, y1 - 5]) { v.cylinderX(cy, 1.5, x0, x0 + 1, 1.8, 'black'); v.cylinderX(cy, 1.5, x1 - 1, x1, 1.8, 'black'); }
  return v;
}

function lanterns(p) {
  const s = p.size, W = R(38 * s), v = new Voxels(W + 4, 6, R(26 * s) + 2), top = R(22 * s), col = p.color || 'coral';
  v.box(1, 2, 0, 2, 3, top + 1, 'wood'); v.box(W + 1, 2, 0, W + 2, 3, top + 1, 'wood');
  for (let x = 3; x <= W; x++) { const sag = Math.round(3 * Math.sin(((x - 3) / (W - 3)) * Math.PI)); v.set(x, 2, top - sag, 'charcoal'); v.set(x, 3, top - sag, 'charcoal'); }
  for (let x = 7; x < W - 2; x += 7) { const sag = Math.round(3 * Math.sin(((x - 3) / (W - 3)) * Math.PI)); v.cylinder(x, 2.5, top - sag - 6, top - sag - 2, 1.9, col, { glow: true }); v.box(x - 1, 2, top - sag - 7, x, 3, top - sag - 7, 'charcoal'); }
  return v;
}

function well(p) {
  const s = p.size, r = R(6 * s), v = new Voxels(r * 2 + 6, r * 2 + 6, R(20 * s)), c = r + 3, st = p.color || 'stone';
  v.cylinder(c, c, 0, R(5 * s), r, st, { inner: r - 2 }); v.cylinder(c, c, 0, 1, r - 2, '#3E6FD0');
  v.paint((x, y, z) => (x + z) % 3 === 0, dim(st, 0.85));
  v.box(c - r, c, R(5 * s), c - r + 1, c + 1, R(14 * s), 'wood'); v.box(c + r - 1, c, R(5 * s), c + r, c + 1, R(14 * s), 'wood');
  v.gableRoof(c - r, c - 3, c + r, c + 4, R(15 * s), 4, p.color2 || 'red', { overhang: 1 });
  v.tube([c - r, c + 0.5, R(12 * s)], [c + r, c + 0.5, R(12 * s)], 0.6, 'chocolate'); v.box(c - 1, c, R(7 * s), c + 1, c + 1, R(9 * s), 'tan');
  return v;
}

function market(p) {
  const s = p.size, W = R(26 * s), L = R(14 * s), v = new Voxels(W + 4, L + 6, R(20 * s)), x0 = 2, x1 = x0 + W - 1, y0 = 2, y1 = y0 + L - 1;
  const aw = p.color || 'red', r = rng(p.seed || 6);
  v.box(x0, y0 + 3, 0, x1, y1, R(7 * s), 'wood'); v.box(x0 - 1, y0 + 3, R(7 * s), x1 + 1, y1 + 1, R(7 * s), 'tan');
  for (const [x, y] of [[x0, y0], [x1 - 1, y0], [x0, y1 + 1], [x1 - 1, y1 + 1]]) v.box(x, y, 0, x + 1, y + 1, R(15 * s), 'wood');
  for (let y = y0; y <= y1 + 3; y++) v.box(x0 - 1, y, R(16 * s) - Math.floor((y - y0) / 4), x1 + 1, y, R(16 * s) - Math.floor((y - y0) / 4), (x) => (Math.floor(x / 3) % 2 ? toRgb(aw) : toRgb('white')));
  for (let x = x0 + 1; x < x1; x += 2) for (let y = y0 + 4; y < y1; y += 2) v.set(x, y, R(8 * s), ['orange', 'yellow', 'lime', 'red', 'pink'][Math.floor(r() * 5)]);
  v.box(x0 + 2, y1 + 1, R(4 * s), x0 + 4, y1 + 1, R(5 * s), WARM, { glow: true });
  return v;
}

function campfire(p) {
  const s = p.size, v = new Voxels(R(14 * s) + 2, R(14 * s) + 2, R(10 * s) + 2), c = Math.floor(v.w / 2), r = R(5 * s);
  for (let a = 0; a < 10; a++) { const g = (a / 10) * Math.PI * 2; v.box(c + Math.cos(g) * r - 1, c + Math.sin(g) * r - 1, 0, c + Math.cos(g) * r, c + Math.sin(g) * r, 1, 'stone'); }
  v.tube([c - 3, c - 1, 1], [c + 3, c + 1, 2], 0.8, 'chocolate'); v.tube([c - 1, c + 3, 1], [c + 1, c - 3, 2], 0.8, 'brown');
  v.cone(c, c, 2, R(8 * s), 2.6, 0.4, (x, y, z) => (z > R(5 * s) ? toRgb('yellow') : toRgb('orange')), { glow: true });
  return v;
}

function mushroom(p) {
  const s = p.size * (p.big ? 1.5 : 1), v = new Voxels(R(18 * s) + 2, R(18 * s) + 2, R(16 * s) + 2), c = Math.floor(v.w / 2), cap = p.color || 'red';
  v.cylinder(c, c, 0, R(7 * s), R(2.6 * s), 'cream');
  v.ellipsoid(c, c, R(8 * s), R(8 * s), R(8 * s), R(5 * s), cap); v.carve(0, 0, 0, v.w, v.l, R(7 * s) - 1); v.cylinder(c, c, 0, R(7 * s), R(2.6 * s), 'cream');
  const r = rng(p.seed || 8); v.paint((x, y, z) => z > R(8 * s) && !v.has(x, y, z + 1) && r() < 0.18, p.color2 || 'white');
  if (p.glow) v.paint(() => true, (x, y, z) => Array.from(v.rgb.slice(v.idx(x, y, z) * 3, v.idx(x, y, z) * 3 + 3)), { glow: true });
  return v;
}

function crystal(p) {
  const s = p.size, v = new Voxels(R(16 * s) + 2, R(16 * s) + 2, R(20 * s) + 2), c = Math.floor(v.w / 2), col = p.color || 'cyan';
  v.cone(c, c, 0, R(18 * s), R(3.2 * s), 0.4, col, { glow: true });
  v.tube([c, c, 1], [c + R(5 * s), c + 1, R(10 * s)], R(1.6 * s), dim(col, 0.9), { glow: true });
  v.tube([c, c, 1], [c - R(4 * s), c - 2, R(8 * s)], R(1.4 * s), dim(col, 1.1), { glow: true });
  v.box(c - 3, c - 3, 0, c + 3, c + 3, 0, 'stone');
  return v;
}

function snowman(p) {
  const s = p.size, v = new Voxels(R(16 * s) + 2, R(16 * s) + 2, R(24 * s) + 2), c = Math.floor(v.w / 2);
  v.sphere(c, c, R(5 * s), R(6 * s), 'snow'); v.sphere(c, c, R(12 * s), R(4.5 * s), 'snow'); v.sphere(c, c, R(18 * s), R(3.5 * s), 'snow');
  v.box(c - R(4 * s), c - R(4 * s), R(15 * s), c + R(4 * s), c + R(4 * s), R(15 * s), p.color || 'red');
  v.box(c, c + R(3.5 * s), R(18 * s), c, c + R(5 * s), R(18 * s), 'orange');
  v.set(c - 1, c + R(3.2 * s), R(19 * s), 'black').set(c + 1, c + R(3.2 * s), R(19 * s), 'black');
  for (let z = R(10 * s); z <= R(14 * s); z += 2) v.set(c, c + R(4.4 * s), z, 'black');
  v.tube([c - R(4 * s), c, R(13 * s)], [c - R(8 * s), c, R(16 * s)], 0.6, 'chocolate'); v.tube([c + R(4 * s), c, R(13 * s)], [c + R(8 * s), c, R(16 * s)], 0.6, 'chocolate');
  v.cylinder(c, c, R(21 * s), R(21 * s), R(3.5 * s), 'black'); v.cylinder(c, c, R(22 * s), R(24 * s), R(2.4 * s), 'black');
  return v;
}

function robot(p) {
  const s = p.size * (p.big || p.giant ? 1.4 : 1), v = new Voxels(R(22 * s) + 2, R(14 * s) + 2, R(40 * s) + 2), c = Math.floor(v.w / 2), cy = Math.floor(v.l / 2);
  const a = p.color || 'mint', b = p.color2 || 'grey', eye = '#7FD3FF';
  for (const sx of [-1, 1]) { const x = c + sx * R(4 * s); v.box(x - R(2 * s), cy - R(2 * s), 0, x + R(2 * s), cy + R(3 * s), R(3 * s), b); v.box(x - R(1.5 * s), cy - R(1.5 * s), R(3 * s), x + R(1.5 * s), cy + R(1.5 * s), R(14 * s), a); }
  v.box(c - R(6 * s), cy - R(4 * s), R(14 * s), c + R(6 * s), cy + R(4 * s), R(27 * s), a);
  v.box(c - R(3 * s), cy + R(4 * s), R(18 * s), c + R(3 * s), cy + R(4 * s), R(23 * s), b);
  v.box(c - 1, cy + R(4 * s), R(20 * s), c + 1, cy + R(4 * s), R(21 * s), '#FFE27A', { glow: true });
  for (const sx of [-1, 1]) { const x = c + sx * R(8.5 * s); v.box(x - R(2 * s), cy - R(2 * s), R(23 * s), x + R(2 * s), cy + R(2 * s), R(28 * s), b); v.box(x - R(1.5 * s), cy - R(1.5 * s), R(13 * s), x + R(1.5 * s), cy + R(1.5 * s), R(23 * s), a); }
  v.box(c - R(3.5 * s), cy - R(3 * s), R(28 * s), c + R(3.5 * s), cy + R(3.5 * s), R(34 * s), a);
  v.box(c - R(2.5 * s), cy + R(3.5 * s), R(30 * s), c + R(2.5 * s), cy + R(3.5 * s), R(31 * s), eye, { glow: true });
  v.tube([c + R(2 * s), cy, R(34 * s)], [c + R(3 * s), cy, R(38 * s)], 0.5, b); v.set(c + R(3 * s), cy, R(38 * s), 'coral', { glow: true });
  return v;
}

function pond(p) {
  const s = p.size, rx = R(14 * s), ry = R(10 * s), v = new Voxels(rx * 2 + 4, ry * 2 + 4, 3), cx = rx + 2, cy = ry + 2, r = rng(p.seed || 12);
  v.ellipsoid(cx, cy, 0, rx + 1.5, ry + 1.5, 1.6, 'stone'); v.paint(() => r() < 0.3, dim('stone', 0.85));
  v.ellipsoid(cx, cy, 0, rx, ry, 1.2, p.color || '#3E6FD0');
  v.paint((x, y, z) => z === 1 && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 0.8 && r() < 0.07, '#9FD8FF');
  for (const [dx, dy] of [[-5, -2], [4, 3], [6, -4]]) v.cylinder(cx + dx * s, cy + dy * s, 1, 1, 1.6, 'green');
  return v;
}

function bridge(p) {
  const s = p.size, L = R(36 * s), W = R(10 * s), v = new Voxels(W + 2, L + 2, R(12 * s) + 3), col = p.color || 'red';
  for (let y = 1; y <= L; y++) {
    const h = Math.round(Math.sin(((y - 1) / (L - 1)) * Math.PI) * R(8 * s));
    v.box(1, y, h, W, y, h + 1, y % 3 ? 'wood' : 'brown');
    v.box(1, y, h + 2, 1, y, h + 2, col); v.box(W, y, h + 2, W, y, h + 2, col);
    if ((y - 1) % 6 === 0) { v.box(1, y, h + 2, 1, y, h + 5, col); v.box(W, y, h + 2, W, y, h + 5, col); }
    v.box(1, y, h + 5, 1, y, h + 5, col); v.box(W, y, h + 5, W, y, h + 5, col);
  }
  return v;
}

function sign(p) {
  const s = p.size, v = new Voxels(R(16 * s) + 2, 4, R(20 * s) + 2), c = Math.floor(v.w / 2), col = p.color || 'yellow';
  v.box(c - 1, 1, 0, c, 2, R(12 * s), 'charcoal');
  v.box(1, 1, R(12 * s), v.w - 2, 2, R(19 * s), col); v.box(2, 2, R(13 * s), v.w - 3, 2, R(18 * s), dim(col, 1.1), p.glow ? { glow: true } : undefined);
  v.box(1, 1, R(12 * s), v.w - 2, 1, R(12 * s), 'charcoal');
  return v;
}

function cafe(p) {
  const s = p.size, v = new Voxels(R(22 * s) + 2, R(22 * s) + 2, R(22 * s) + 2), c = Math.floor(v.w / 2), um = p.color || 'coral';
  v.cylinder(c, c, R(7 * s), R(7 * s), R(4 * s), 'white'); v.box(c, c, 0, c, c, R(7 * s), 'charcoal');
  for (const [dx, dy] of [[-7, 0], [7, 0]]) { v.box(c + dx * s - 2, c + dy - 2, R(4 * s), c + dx * s + 2, c + dy + 2, R(4 * s), 'wood'); v.box(c + dx * s - 2, c + dy - 2, 0, c + dx * s - 2, c + dy - 2, R(4 * s), 'charcoal'); v.box(c + dx * s + 2, c + dy + 2, 0, c + dx * s + 2, c + dy + 2, R(4 * s), 'charcoal'); v.box(c + dx * s + (dx > 0 ? 2 : -2), c - 2, R(4 * s), c + dx * s + (dx > 0 ? 2 : -2), c + 2, R(8 * s), 'wood'); }
  v.tube([c, c, R(7 * s)], [c, c, R(18 * s)], 0.5, 'charcoal');
  v.cone(c, c, R(16 * s), R(20 * s), R(9 * s), 1, (x, y) => (Math.floor(Math.atan2(y - c, x - c) * 3) % 2 ? toRgb(um) : toRgb('white')));
  return v;
}

function flowers(p) {
  const s = p.size, W = R(20 * s), L = R(8 * s), v = new Voxels(W + 2, L + 2, R(9 * s)), r = rng(p.seed || 13);
  v.box(1, 1, 0, W, L, R(3 * s), p.material === 'stone' ? 'stone' : 'wood'); v.box(2, 2, R(3 * s), W - 1, L - 1, R(3 * s), 'chocolate');
  const cols = p.color ? [p.color, p.color2 || 'yellow'] : ['pink', 'yellow', 'red', 'lavender', 'white'];
  for (let x = 2; x < W; x += 2) for (let y = 2; y < L; y += 2) { const h = R(3 * s) + 1 + Math.floor(r() * 3); v.box(x, y, R(3 * s) + 1, x, y, h, 'green'); v.set(x, y, h + 1, cols[Math.floor(r() * cols.length)]); }
  return v;
}

/** The recipe book. Each entry: words that call it, a label, how to build it, and how it behaves in a scene. */
export const RECIPES = {
  house: { label: 'house', words: /\b(houses?|cottages?|cabins?)\b/g, build: house },
  tower: { label: 'tower', words: /\b(towers?|lighthouses?)\b/g, build: tower },
  castle: { label: 'castle', words: /\b(castles?|fortress(es)?|palaces?)\b/g, build: castle },
  fence: { label: 'fence', words: /\b(fences?|stone walls?|brick walls?|garden walls?|railings?)\b|\b(?:an?|the) walls?\b/g, build: fence },
  pine: { label: 'pine tree', words: /\b(pine|fir|evergreen|christmas)( trees?)?\b|\bpines\b/g, build: pine, sway: true },
  leafy: { label: 'tree', words: /\b(oak|maple|autumn|fall|green|leafy|orange|red|yellow|golden|purple|blue|white|round) trees?\b/g, build: leafy, sway: true },
  bush: { label: 'bush', words: /\b(bush(es)?|hedges?|shrubs?)\b/g, build: bush },
  rock: { label: 'rock', words: /\b(rocks?|boulders?|stones)\b/g, build: rock },
  car: { label: 'car', words: /\b(cars?|taxis?|vans?)\b/g, build: car, vehicle: true },
  train: { label: 'train', words: /\b(trains?|tram|trams|carriages?)\b/g, build: train, vehicle: true },
  lanterns: { label: 'lantern string', words: /\b(paper lanterns?|lanterns?)\b/g, build: lanterns, one: true },
  well: { label: 'well', words: /\b(?:an?|the|old|stone|wishing) well\b/g, build: well },
  market: { label: 'market stall', words: /\b(market stalls?|market stands?|stalls? with an awning|booths?|tents?|fruit stands?)\b/g, build: market },
  campfire: { label: 'campfire', words: /\b(camp ?fires?|bonfires?|fire pits?|fires?)\b/g, build: campfire },
  mushroom: { label: 'mushroom', words: /\b(mushrooms?|toadstools?)\b/g, build: mushroom },
  crystal: { label: 'crystal', words: /\b(crystals?|gems?)\b/g, build: crystal, one: true },
  snowman: { label: 'snowman', words: /\bsnow ?m[ae]n\b/g, build: snowman },
  robot: { label: 'robot', words: /\b(robots?|mechas?|mechs?|androids?)\b/g, build: robot },
  pond: { label: 'pond', words: /\b(ponds?|lakes?|pools?|fountains?)\b/g, build: pond, flat: true },
  bridge: { label: 'bridge', words: /\b(bridges?)\b/g, build: bridge },
  sign: { label: 'sign', words: /\b(signs?|signposts?|billboards?|noticeboards?)\b/g, build: sign },
  cafe: { label: 'cafe table', words: /\b(cafe tables?|café tables?|cafe|café|tables?|parasols?)\b/g, build: cafe },
  flowers: { label: 'flower bed', words: /\b(flower beds?|flowerbeds?|planters?|flowers?)\b/g, build: flowers, one: true },
};

const SIZE_WORDS = { tiny: 0.6, little: 0.8, small: 0.8, mini: 0.7, big: 1.25, large: 1.25, huge: 1.5, giant: 1.5, massive: 1.6, enormous: 1.6 };
const MATERIALS = { stone: 'stone', brick: 'brick', wooden: 'wood', wood: 'wood', log: 'wood', metal: 'metal', steel: 'metal', glass: 'glass' };
const NUMS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, '2': 2, '3': 3, '4': 4, '5': 5 };
const PART_WORDS = /^(roofs?|tops?|caps?|awnings?|umbrellas?|stripes?|scarf|scarves|bands?|trims?|doors?|flowers?)$/;

/** Read the settings for a recipe from the words just before it, and a "with a blue roof" just after it. */
export function readSettings(text, start, end, recipeId) {
  const before = text.slice(Math.max(0, start - 60), start).split(/\s+/).filter(Boolean);
  const stop = before.map((w) => /^(and|with|next|beside|near|by|on|in|at|under|behind|of|to|the|a|an|,)$/.test(w)).lastIndexOf(true);
  const words = before.slice(stop + 1).slice(-5).concat(text.slice(start, end).split(/\s+/));
  const p = { size: 1, count: 1 };
  for (const w of words) {
    if (COLORS[w] && !MATERIALS[w] && w !== 'snow') p.color = p.color || w;
    if (SIZE_WORDS[w]) p.size = SIZE_WORDS[w];
    if (MATERIALS[w]) p.material = MATERIALS[w];
    if (w === 'tall' || w === 'high') p.tall = true;
    if (w === 'round' || w === 'circular') p.round = true;
    if (w === 'square') p.round = false;
    if (w === 'autumn' || w === 'fall') p.autumn = true;
    if (w === 'snowy' || w === 'frosty') p.snowy = true;
    if (w === 'glowing' || w === 'neon' || w === 'lit') p.glow = true;
    if (w === 'mossy') p.mossy = true;
    if (w === 'flowering' || w === 'blooming') p.flowers = true;
    if (/^(two|2)[- ]?(story|storey|floor)/.test(w) || w === 'two-story') p.floors = 2;
    if (NUMS[w]) p.count = NUMS[w];
  }
  if (/\b(two|2)[- ](story|storey|floor)/.test(before.slice(-4).join(' '))) p.floors = 2;
  if (p.color && MATERIALS[p.color]) delete p.color;
  if (p.material === 'stone' && p.color === 'stone') delete p.color;
  if (recipeId === 'leafy') { const m = text.slice(start, end).split(' ')[0]; if (COLORS[m]) p.color = m; if (m === 'autumn' || m === 'fall') p.autumn = true; }
  const after = text.slice(end, end + 40).trim().split(/\s+/);
  if (/^(with|and)$/.test(after[0])) { const i = after.slice(1, 5).findIndex((w) => PART_WORDS.test(w)); if (i >= 0) { const col = after.slice(1, 1 + i).find((w) => COLORS[w]); if (col) p.color2 = col; } }
  p.plural = /s$/.test(text.slice(start, end).trim()) && !/\b(a|an|one)\s*$/.test(text.slice(Math.max(0, start - 4), start));
  p.explicit = words.some((w) => NUMS[w] && !/^(a|an)$/.test(w));
  p.count = Math.min(4, p.count);
  return p;
}
/** A short name for a built prop, from its settings: "red house with a blue roof". */
export function recipeLabel(id, p) {
  const bits = [];
  if (p.size < 1) bits.push(p.size <= 0.6 ? 'tiny' : 'small'); else if (p.size > 1.3) bits.push('huge'); else if (p.size > 1) bits.push('big');
  if (p.tall) bits.push('tall');
  if (p.autumn) bits.push('autumn');
  if (p.snowy) bits.push('snowy');
  if (p.material && !p.color) bits.push(p.material === 'wood' ? 'wooden' : p.material);
  if (p.color) bits.push(p.color);
  let s = bits.concat([RECIPES[id].label]).join(' ');
  if (p.color2) s += ` with ${p.color2} ${id === 'house' || id === 'tower' || id === 'castle' || id === 'well' ? 'roof' : id === 'market' || id === 'cafe' ? 'stripes' : 'trim'}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/** Build a recipe into voxels, shaded and ready to strip. */
export function buildRecipe(id, settings = {}) {
  const r = RECIPES[id]; if (!r) throw new Error(`No recipe called "${id}"`);
  const p = Object.assign({ size: 1 }, settings);
  return r.build(p).shade();
}
