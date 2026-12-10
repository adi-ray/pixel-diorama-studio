// Ideas, starter scenes and the words that point a close-up at a prop. All lines are original.
import { rng, pick, shuffle } from './util.js';

// ---------------------------------------------------------------- ideas (original lines, picked by dice)
export const PLACES = {
  ramen: {
    label: 'Ramen stall', name: 'ramen stall', preset: 'ramen',
    rules: [['It’s always open at 2 a.m.', 'lights'], ['The owner knows everyone’s order.', 'close'], ['The rain starts right on cue.', 'rain'],
      ['Someone always parks a scooter right here.', 'drive'], ['Cherry petals fall here. Every single season.', 'petals'], ['The broth has been simmering since episode 1.', 'close']],
    pov: ['POV: you’re the ramen stall in every anime', [['Two rivals sit at opposite ends.', 'close'], ['Someone orders “the usual”.', 'lights'], ['It rains. Nobody leaves.', 'rain'], ['Petals. Goodbyes. Extra noodles.', 'petals']]],
  },
  busstop: {
    label: 'Bus stop', name: 'bus stop', preset: 'busstop',
    rules: [['The bus is late exactly when someone confesses.', 'close'], ['It rains the moment they share one umbrella.', 'rain'], ['The crossing bell rings at the emotional line.', 'lights'],
      ['Someone runs for it and misses the bus.', 'drive'], ['Petals blow past at the perfect frame.', 'petals'], ['Sunset hits right on the last word.', 'lights']],
    pov: ['POV: you’re the bus stop in every anime', [['They both miss the bus.', 'drive'], ['One umbrella. Two people.', 'rain'], ['Someone waits all night.', 'lights'], ['The bus finally comes. Petals everywhere.', 'petals']]],
  },
  konbini: {
    label: 'Corner shop', name: 'corner shop', preset: 'konbini',
    rules: [['A midnight snack run counts as character development.', 'lights'], ['The capsule machine always gives the rare one.', 'close'], ['The cat outside judges every purchase.', 'close'],
      ['Snow starts on the walk home.', 'snow'], ['Someone bikes up for one last drink.', 'drive'], ['The rain waits until you leave.', 'rain']],
    pov: ['POV: you’re the corner shop in every anime', [['A midnight snack run.', 'lights'], ['The capsule machine gives the rare one.', 'close'], ['First snow on the walk home.', 'snow'], ['Someone bikes up for one last drink.', 'drive']]],
  },
  park: {
    label: 'Park bench', name: 'park bench', preset: 'park',
    rules: [['Every important talk happens on this bench.', 'close'], ['Petals fall the second someone says it.', 'petals'], ['The lamp comes on at the exact right moment.', 'lights'],
      ['Someone cycles past at the worst moment.', 'drive'], ['The rain waits for the dramatic pause.', 'rain']],
    pov: ['POV: you’re the park bench in every anime', [['Two strangers sit at opposite ends.', 'close'], ['They share one bento.', 'lights'], ['It rains. Nobody moves.', 'rain'], ['Petals. Confession. Credits.', 'petals']]],
  },
  snow: {
    label: 'Snowy street', name: 'snowy street', preset: 'snow',
    rules: [['The first snow always falls tonight.', 'snow'], ['Ramen tastes better in the cold.', 'lights'], ['Someone brings hot food on a scooter.', 'drive'],
      ['The post box has one very important letter.', 'close'], ['Nobody wears gloves. Ever.', 'close']],
    pov: ['POV: you’re the street lamp on the first snow', [['The first flake lands.', 'snow'], ['Someone waits under me.', 'lights'], ['Hot ramen arrives by scooter.', 'drive'], ['The snow keeps falling.', 'snow']]],
  },
};
export const ASKS = ['Which anime did it first?', 'Which anime is this from? Wrong answers only.', 'Name an anime with this exact scene.', 'Who would you meet here?', 'What should I build next?'];
export const CTAS = ['Tell me in the comments.', 'Comment your pick.', 'Tag a friend who’d sit here.', 'Drop your answer below.'];
// words in a beat that point the close-up at a prop
export const KEYWORDS = {
  stall: ['ramen', 'owner', 'broth', 'noodle', 'order', 'usual', 'rivals'], vending: ['cat', 'drink', 'vending', 'soda', 'can'], konbini: ['shop', 'snack'],
  busstop: ['bus', 'waits'], crossing: ['crossing', 'bell'], tree: ['petal', 'cherry', 'tree'], lamp: ['lamp', 'light', 'under me'], bench: ['bench', 'talk', 'bento', 'strangers sit'],
  postbox: ['post box', 'letter', 'mail'], gacha: ['capsule', 'rare'], cone: ['cone'], scooter: ['scooter'], bicycle: ['bike', 'cycle', 'bicycle'],
};
export const FX_LABEL = { lights: 'lights swell', close: 'close-up', rain: 'rain', petals: 'petals', snow: 'snow', drive: 'vehicle arrives' };

export const PRESETS = {
  ramen: { base: 'base_street', time: 'night', amb: { petals: true }, hero: 0, view: 0, props: [['stall', 34, 34, 0], ['vending', 70, 40, 0], ['tree', 78, 16, 0], ['lamp', 90, 63, 0], ['scooter', 64, 76, -90]] },
  busstop: { base: 'base_street', time: 'sunset', amb: { petals: true }, hero: 0, view: 10, props: [['busstop', 40, 40, 0], ['crossing', 80, 56, 0], ['tree', 78, 16, 0], ['lamp', 12, 60, 0], ['bicycle', 60, 78, -90], ['cone', 92, 92, 0]] },
  konbini: { base: 'base_plaza', time: 'night', amb: {}, hero: 0, view: -10, props: [['konbini', 40, 32, 0], ['vending', 76, 40, 0], ['gacha', 76, 58, 0], ['postbox', 14, 66, 0], ['bicycle', 60, 80, -90], ['lamp', 90, 72, 0]] },
  park: { base: 'base_park', time: 'day', amb: { petals: true }, hero: 1, view: 0, props: [['tree', 26, 24, 0], ['bench', 72, 30, 0], ['lamp', 64, 50, 0], ['tree', 76, 78, 0], ['bicycle', 38, 70, 0]] },
  snow: { base: 'base_snow', time: 'night', amb: { snow: true }, hero: 0, view: 0, props: [['stall', 34, 34, 0], ['vending', 70, 40, 0], ['lamp', 88, 60, 0], ['postbox', 16, 70, 0], ['scooter', 64, 76, -90]] },
};

export function rollIdea(placeKey, seed) {
  const r = rng(seed);
  const key = placeKey && placeKey !== 'any' ? placeKey : pick(r, Object.keys(PLACES));
  const P = PLACES[key];
  const fmt = pick(r, ['every', 'every', 'rules', 'pov', 'rate']);
  let hook, tag = 'rule', beats;
  if (fmt === 'pov') { hook = P.pov[0]; tag = 'ep'; beats = P.pov[1].map(([line, fx]) => ({ line, fx })); }
  else {
    beats = shuffle(r, P.rules).slice(0, 4).map(([line, fx]) => ({ line, fx }));
    hook = fmt === 'rules' ? `Anime rules nobody explains: the ${P.name}` : fmt === 'rate' ? `Rate this pixel ${P.name} from 1 to 10` : `Every anime has this ${P.name}`;
    if (fmt === 'rate') tag = 'none';
  }
  return { place: key, hook, tag, beats, ask: fmt === 'rate' ? 'What should I build next?' : pick(r, ASKS), cta: pick(r, CTAS) };
}

// ---------------------------------------------------------------- state
export const DEFAULT_WORDS = {
  hook: 'Every anime has this ramen stall', tag: 'rule',
  beats: [{ line: 'It’s always open at 2 a.m.', fx: 'lights' }, { line: 'Cherry petals fall here. Every single season.', fx: 'petals' }, { line: 'The rain starts right on cue.', fx: 'rain' }, { line: 'Someone always parks a scooter right here.', fx: 'drive' }],
  ask: 'Which anime did it first?', cta: 'Tell me in the comments.', handle: '',
};
/** Ready-made words for a starter corner. */
export function wordsFor(key) {
  if (key === 'ramen' || !PLACES[key]) return DEFAULT_WORDS;
  const P = PLACES[key];
  return { hook: `Every anime has this ${P.name}`, tag: 'rule', beats: P.rules.slice(0, 4).map(([line, fx]) => ({ line, fx })), ask: 'Which anime did it first?', cta: 'Tell me in the comments.', handle: '' };
}
export function presetState(key, words) {
  const P = PRESETS[key];
  return {
    v: 1, aspect: '9:16', base: P.base, time: P.time, amb: Object.assign({ petals: false, snow: false, rain: false }, P.amb), view: P.view, hero: P.hero,
    props: P.props.map(([id, x, y, rot]) => ({ id, x, y, rot })), words: JSON.parse(JSON.stringify(words || wordsFor(key))), custom: [], gen: [],
  };
}
