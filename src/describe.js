// "Describe your scene": turns plain words into a scene, with no AI. It knows the library's props, the recipes
// (which build new props in real time from colours, sizes and materials in the words), places, time and weather.
import { LIB, recipeProp } from './library.js';
import { RECIPES, readSettings } from './recipes.js';
import { PLACES, presetState } from './content.js';

export const DESC_PROPS = [
  ['stall', /\b(ramen|noodles?|food stall|yatai|stall)\b/g],
  ['vending', /\b(vending( machines?)?|drink machines?|soda machines?|cats?|kitty|kitten)\b/g],
  ['konbini', /\b(konbini|convenience store|corner shop|shop|store|mart)\b/g],
  ['busstop', /\b(bus ?stops?|bus shelter|bus)\b/g],
  ['crossing', /\b(level crossing|railway crossing|railroad crossing|crossing( signal)?|railway|railroad)\b/g],
  ['tree', /\b(cherry( blossom)? trees?|sakura trees?|trees?)\b/g],
  ['lamp', /\b(street ?lamps?|lamp ?posts?|lamps?|street ?lights?)\b/g],
  ['bench', /\b(benches|bench)\b/g],
  ['postbox', /\b(post ?box(es)?|mail ?box(es)?|letter ?box(es)?)\b/g],
  ['gacha', /\b(gacha|capsule( toy)?( machines?)?|toy machines?)\b/g],
  ['cone', /\b(traffic )?cones?\b/g],
  ['scooter', /\b(scooters?|mopeds?|motorbikes?|vespa)\b/g],
  ['bicycle', /\b(bicycles?|bikes?|cyclists?|cycling)\b/g],
];
const NUMBERS = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, '2': 2, '3': 3, '4': 4 };
const DESC_PLACE = [['ramen', /\b(ramen|noodles?|yatai)\b/], ['busstop', /\bbus\b/], ['konbini', /\b(konbini|convenience store|corner shop|shop|store|mart)\b/], ['park', /\b(park|garden|grass|meadow)\b/]];
const URBAN = new Set(['stall', 'vending', 'konbini', 'busstop', 'crossing', 'lamp', 'postbox', 'gacha', 'cone', 'scooter', 'car', 'train', 'sign', 'cafe', 'market']);
const QUIET = new Set(['lamp', 'cone', 'pond', 'fence', 'flowers', 'sign', 'rock', 'bush']);
const RECIPE_BEATS = {
  castle: ['Every finale happens at this castle.', 'close'], house: ['The main character always lives in this house.', 'close'],
  tower: ['Someone always waits at the top of this tower.', 'close'], robot: ['The robot only wakes up in the final episode.', 'lights'],
  snowman: ['The snowman sees everything.', 'close'], campfire: ['Every backstory gets told by this fire.', 'lights'],
  pond: ['Someone always throws a stone into this pond.', 'close'], bridge: ['Every reunion happens on this bridge.', 'close'],
  well: ['Nobody ever checks what’s in the well.', 'close'], lanterns: ['The lanterns light up right on cue.', 'lights'],
  train: ['Someone always waves as the train leaves.', 'drive'], car: ['Someone always pulls up at the perfect moment.', 'drive'],
  market: ['The market always has one mysterious seller.', 'close'], mushroom: ['Something magic always glows here.', 'lights'],
  crystal: ['Something magic always glows here.', 'lights'], cafe: ['Every important talk happens at this table.', 'close'],
  flowers: ['Someone always picks just one flower.', 'close'], pine: ['The wind picks up right on cue.', 'close'], leafy: ['The wind picks up right on cue.', 'close'],
};
function earliest(t, map) { let best = null, at = 1e9; for (const [k, re] of map) { const m = t.search(re); if (m >= 0 && m < at) { at = m; best = k; } } return best; }

// Footprint on the ground (half sizes). A tree only needs room for its trunk: its canopy may hang over things.
function footprint(id, rot) {
  const d = LIB[id]; let hw = d.w / 2, hl = d.l / 2;
  if (d.sway) { hw = 7; hl = 7; }
  if (Math.abs(rot % 180) === 90) [hw, hl] = [hl, hw];
  return [hw + 1, hl + 1];
}
/** Find free spots for props on the 100 × 100 ground, around the ones already placed. Vehicles go on the road. */
export function autoPlace(list, base, fixed = []) {
  const road = base === 'base_street';
  const placed = fixed.map((p) => { const [hw, hl] = footprint(p.id, p.rot || 0); return { x: p.x, y: p.y, hw, hl }; });
  const order = list.map((p, i) => ({ p, i, size: LIB[p.id].w * LIB[p.id].l })).sort((a, b) => b.size - a.size);
  const res = new Array(list.length);
  const overlap = (x, y, hw, hl) => placed.reduce((a, q) => a + Math.max(0, hw + q.hw - Math.abs(x - q.x)) * Math.max(0, hl + q.hl - Math.abs(y - q.y)), 0);
  for (const { p, i } of order) {
    const d = LIB[p.id], veh = !!d.vehicle, rot = veh ? -90 : 0, [hw, hl] = footprint(p.id, rot);
    const anchor = veh && road ? [60, 82] : road ? [40, 34] : [50, 50], cands = [];
    for (let y = 6; y <= 94; y += 2) for (let x = 6; x <= 94; x += 2) if (x - hw >= 1 && x + hw <= 99 && y - hl >= 1 && y + hl <= 99) cands.push([x, y]);
    if (!cands.length) cands.push([50, 50]);
    cands.sort((a, b) => Math.hypot(a[0] - anchor[0], a[1] - anchor[1]) - Math.hypot(b[0] - anchor[0], b[1] - anchor[1]));
    const fits = (strict) => cands.find(([x, y]) => (!strict || !road || (veh ? y >= 72 && y <= 92 : y + hl <= 67)) && overlap(x, y, hw, hl) === 0);
    let spot = fits(true) || fits(false);
    if (!spot) { let best = 1e9; for (const c of cands) { const o = overlap(c[0], c[1], hw, hl); if (o < best) { best = o; spot = c; } } }
    placed.push({ x: spot[0], y: spot[1], hw, hl });
    res[i] = { id: p.id, x: spot[0], y: spot[1], rot };
  }
  return res;
}

/**
 * Turn words into a scene. Returns { ok, st, used, made, extras, quoted } when it found something it can draw,
 * or { ok: false, time, rain, snow, petals } when it only found the time or weather (or nothing).
 * @param {string} text
 * @param {object} [current] the scene now (its channel handle is kept)
 */
export function describeScene(text, current) {
  const raw = String(text || '');
  const quoted = (raw.match(/["“”]([^"“”]{3,80})["“”]/) || [])[1];
  const t = ' ' + raw.toLowerCase().replace(/["“”][^"“”]*["“”]/g, ' ').replace(/(ramen|noodle) (shop|bar|place)/g, 'ramen stall')
    .replace(/café/g, 'cafe').replace(/[.;:!?]+/g, ',').replace(/,/g, ' , ').replace(/[^a-z0-9', -]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  const spans = [], claim = (a, b) => { if (spans.some(([x, y]) => a < y && b > x)) return false; spans.push([a, b]); return true; };
  const mentions = [];   // in the order they were said: { kind: 'lib' | 'gen', id | rid, settings, count, at }
  // 1) recipes first: their phrases are the more specific ones ("pine tree", "market stall", "stone wall")
  for (const [rid, R] of Object.entries(RECIPES)) {
    R.words.lastIndex = 0; let m;
    while ((m = R.words.exec(t))) {
      const a = m.index, b = a + m[0].length;
      if (!claim(a, b)) continue;
      const st = readSettings(t, a, b, rid);
      mentions.push({ kind: 'gen', rid, settings: st, count: Math.min(4, st.explicit ? st.count : st.plural && !R.one ? 2 : 1), at: a });
    }
  }
  // 2) the library's own props
  for (const [id, re] of DESC_PROPS) {
    re.lastIndex = 0; let m, count = 0, at = -1;
    while ((m = re.exec(t))) {
      if (!claim(m.index, m.index + m[0].length)) continue;
      const before = t.slice(0, m.index).trim().split(' ').pop();
      count = Math.max(count, NUMBERS[before] || 1); if (at < 0) at = m.index;
    }
    if (count) mentions.push({ kind: 'lib', id, count: Math.min(3, count), at });
  }
  mentions.sort((a, b) => a.at - b.at);
  const want = {}; mentions.filter((m) => m.kind === 'lib').forEach((m) => { want[m.id] = m.count; });
  if (want.bicycle && want.scooter && /delivery bike/.test(t)) delete want.bicycle;
  if (/\b(sakura|cherry)\b/.test(t) && !want.tree) { want.tree = 1; mentions.push({ kind: 'lib', id: 'tree', count: 1, at: 1e9 }); }
  const time = earliest(t, [['night', /\b(night|midnight|late|2 ?a ?m|dark|neon)\b/], ['sunset', /\b(sunset|dusk|evening|golden hour|twilight|sunrise|dawn)\b/], ['day', /\b(day|daytime|morning|noon|afternoon|sunny|bright)\b/]]);
  const rain = /\b(rain|rainy|raining|storm|stormy|drizzle|wet|umbrellas?)\b/.test(t);
  const snow = /\b(snow|snowy|snowing|winter|blizzard|snowflakes?|flakes)\b/.test(t);
  const petals = /\b(petals?|sakura|cherry|blossoms?|spring)\b/.test(t);
  const ground = earliest(t, [['base_park', /\b(park|garden|grass|grassy|meadow|field|forest|woods|hill)\b/], ['base_plaza', /\b(plaza|square|stone ground|courtyard|paved)\b/], ['base_street', /\b(street|road|city|alley|corner|town)\b/]]);
  let place = earliest(t, DESC_PLACE);
  const gens = mentions.filter((m) => m.kind === 'gen');
  if (!place && snow && !Object.keys(want).length && !gens.length) place = 'snow';
  if (!place && !Object.keys(want).length && !gens.length) return { ok: false, time, rain, snow, petals };
  // build any new props the words asked for (real time, from recipes)
  const made = [];
  for (const g of gens) {
    const settings = Object.assign({}, g.settings, snow && /pine|leafy|bush|rock|house/.test(g.rid) && g.settings.snowy == null ? { snowy: true } : null);
    g.id = recipeProp(g.rid, settings); made.push(LIB[g.id].label.toLowerCase());
  }
  // start from the place's ready-made corner, or from an empty one
  let st;
  const extra = [];
  if (place) {
    st = presetState(PLACES[place].preset);
    const have = {}; st.props.forEach((p) => { have[p.id] = (have[p.id] || 0) + 1; });
    for (const [id, k] of Object.entries(want)) for (let i = have[id] || 0; i < k; i++) extra.push({ id });
    if (ground) st.base = ground; else if (snow) st.base = 'base_snow';
  } else {
    st = presetState('ramen'); st.props = []; st.view = 0; st.amb = { petals: false, snow: false, rain: false }; st.time = 'night';
    for (const [id, k] of Object.entries(want)) for (let i = 0; i < k; i++) extra.push({ id });
    const urban = Object.keys(want).some((id) => URBAN.has(id)) || gens.some((g) => URBAN.has(g.rid));
    st.base = ground || (snow ? 'base_snow' : urban ? 'base_street' : 'base_park');
  }
  for (const g of gens) for (let i = 0; i < g.count; i++) extra.push({ id: g.id });
  st.props = st.props.concat(autoPlace(extra, st.base, st.props));
  if (time) st.time = time;
  if (rain) st.amb.rain = true;
  if (snow) st.amb.snow = true;
  if (petals) st.amb.petals = true;
  // the star of the opening shot: the first big thing they named
  if (!place) {
    let hero = -1;
    for (const m of mentions) { const id = m.kind === 'gen' ? m.id : m.id, rid = m.kind === 'gen' ? m.rid : m.id; if (QUIET.has(rid) || (LIB[id] && LIB[id].vehicle)) continue; hero = st.props.findIndex((p) => p.id === id); if (hero >= 0) break; }
    st.hero = Math.max(0, hero);
  }
  // the beats: what they asked for first, then each new thing's own line, then the place's rules
  const veh = st.props.find((p) => LIB[p.id].vehicle);
  const beats = [];
  if (rain) beats.push(['The rain starts right on cue.', 'rain']);
  if (snow) beats.push(['The first snow always falls tonight.', 'snow']);
  if (petals || want.tree) beats.push(['Cherry petals fall here. Every single season.', 'petals']);
  for (const g of gens) if (RECIPE_BEATS[g.rid]) beats.push(RECIPE_BEATS[g.rid].concat([g.id]));
  if (veh && !gens.some((g) => RECIPES[g.rid].vehicle)) beats.push([veh.id === 'scooter' ? 'Someone always parks a scooter right here.' : 'Someone always bikes past at the worst moment.', 'drive']);
  if (want.vending && /\b(cats?|kitty|kitten)\b/.test(t)) beats.push(['The cat on the vending machine judges everyone.', 'close']);
  if (st.time !== 'day') beats.push(['The lights come on at the perfect moment.', 'lights']);
  const pool = place ? PLACES[place].rules : [['Every important moment happens right here.', 'close'], ['Nobody ever leaves before the credits.', 'close'], ['Someone always runs in at the last second.', 'close']];
  for (const b of pool) beats.push(b);
  const seen = new Set(), chosen = [];
  for (const [line, fx, focus] of beats) { if (chosen.length >= 4 || seen.has(line) || (fx === 'drive' && !veh)) continue; seen.add(line); chosen.push(focus ? { line, fx, focus } : { line, fx }); }
  const placeAt = place ? t.search(DESC_PLACE.find(([k]) => k === place)[1]) : 1e9;
  const first = mentions.find((m) => !QUIET.has(m.kind === 'gen' ? m.rid : m.id) && m.at < placeAt && !(LIB[m.id] && LIB[m.id].vehicle && gens.length + Object.keys(want).length > 1));
  if (place && first) { const fi = st.props.findIndex((p) => p.id === first.id); if (fi >= 0 && !LIB[first.id].vehicle) st.hero = fi; }
  const heroDef = LIB[(place && first ? first : st.props[st.hero] || st.props[0]).id];
  const heroName = heroDef.recipe ? RECIPES[heroDef.recipe.recipe].label : heroDef.label.toLowerCase().replace(/ \+.*$/, '');
  const name = place && !first ? PLACES[place].name : heroName;
  st.words = { hook: quoted || `Every anime has this ${name}`, tag: 'rule', beats: chosen, ask: 'Which anime did it first?', cta: 'Tell me in the comments.', handle: (current && current.words && current.words.handle) || '' };
  // what was used, in the visitor's own terms
  const counts = {}; st.props.forEach((p) => { counts[p.id] = (counts[p.id] || 0) + 1; });
  const used = Object.entries(counts).map(([id, k]) => (k > 1 ? k + ' × ' : '') + LIB[id].label.toLowerCase());
  const extras = [LIB[st.base].label.toLowerCase(), st.time, rain && 'rain', snow && 'snow', st.amb.petals && 'petals'].filter(Boolean);
  return { ok: true, st, used, made, extras, quoted: !!quoted };
}
