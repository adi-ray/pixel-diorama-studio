# pixel-diorama

Sprite-stacked pixel-art dioramas and 30-second vertical Shorts, made in the browser. You get:

- `<pixel-diorama>`: a web component. Give it a sentence and it builds and plays a scene.
- `<pixel-diorama-studio>`: the full no-code studio (describe, roll ideas, arrange, draw props layer by layer, carve props from four views, edit captions, record video).
- A small **voxel drawing API** for making new 3D pixel props from code, in real time.
- **Recipes** that build whole props (house, castle, pine tree, car, robot…) from colours, sizes and materials.

No server, no AI and no API key. Everything runs on a `<canvas>` in the visitor's browser.

```html
<pixel-diorama describe="a red house with a blue roof and a pine tree on a snowy night" controls></pixel-diorama>
```

## Install

```bash
npm install pixel-diorama
```

```js
import 'pixel-diorama';          // registers <pixel-diorama> and <pixel-diorama-studio>
```

Or with no build step, from a CDN:

```html
<script src="https://cdn.jsdelivr.net/npm/pixel-diorama/dist/pixel-diorama.min.js"></script>
<!-- everything is also on window.PixelDiorama -->
```

## The component

```html
<pixel-diorama
  describe="a yellow car next to a ramen stall on a rainy night"
  aspect="9:16"
  controls
  style="width: 320px"></pixel-diorama>
```

| Attribute | What it does |
| --- | --- |
| `describe` | Builds the scene from plain words (see "Describe" below). |
| `preset` | Starts from a ready-made corner: `ramen`, `busstop`, `konbini`, `park`, `snow`. |
| `time` | `day`, `sunset` or `night`. |
| `weather` | Any of `petals`, `snow`, `rain`, for example `"rain, petals"`. |
| `aspect` | `9:16` (Shorts, Reels, TikTok), `1:1` or `16:9`. The element keeps that shape. |
| `view` | Which side faces the camera, in degrees. |
| `hook` | The title in the first shot. |
| `handle` | Your channel handle on the end card. |
| `controls` | Shows Pause and Record buttons. |
| `paused` | Starts paused. |
| `loop="false"` | Plays once and stops. |
| `fonts="false"` | Doesn't add the Google Fonts link (bring your own). |

Methods: `await el.whenReady()`, `await el.describe(text)`, `await el.record()` (resolves with `{ blob, type, ext }`), `await el.png()`, `el.play()`, `el.pause()`, `el.seek(seconds)`, `el.scene` (get or set the whole scene as JSON), and `el.diorama` (the engine underneath).

Events: `ready`, `change`, `described`, `progress` (recording, 0 to 1), `recorded`, `ended`.

### React

React 19 passes attributes and properties to custom elements as is:

```jsx
import 'pixel-diorama';

export function Scene({ text }) {
  return <pixel-diorama describe={text} aspect="9:16" controls style={{ width: 320 }} />;
}
```

For React 18 and earlier, set properties through a ref (`ref.current.describe(text)`). Vue, Svelte, Angular and plain HTML need nothing special.

### The whole studio

```html
<pixel-diorama-studio storage-key="my-app"></pixel-diorama-studio>
```

Or `mountStudio(element, { storageKey, header, describe, scene })`. It lives in a shadow root, so its styles don't touch your page.

## Describe: words to a scene, with no AI

```js
import { createDiorama } from 'pixel-diorama';

const d = createDiorama(document.querySelector('canvas'));
d.start();
const result = d.describe('two cottages, a wooden bridge, a pond and paper lanterns at night');
// result.used  → ['2 × house', 'wooden bridge', 'pond', 'lantern string']
// result.made  → props built just now from recipes
// result.extras → ['park', 'night']
```

It understands:

- **The prop library:** ramen stall, vending machine (and its cat), corner shop, bus stop, crossing signal, cherry tree, street lamp, park bench, post box, capsule toy machines, traffic cone, scooter, bicycle.
- **Recipes**, which build new props on the spot: house or cottage, tower, castle, fence or stone wall, pine tree, leafy or autumn tree, bush, rock, car, train, paper lanterns, well, market stall or tent, campfire, mushroom, crystal, snowman, robot or mecha, pond, bridge, sign, cafe table, flower bed.
- **Settings in the words:** colours (`red`, `navy`, `mint`…), sizes (`tiny`, `small`, `big`, `huge`, `tall`), materials (`stone`, `brick`, `wooden`, `metal`), shapes (`round`, `square`), `autumn`, `snowy`, `glowing`, `mossy`, `two-story`, counts (`two`, `three`), and parts after the thing (`a red house with a blue roof`).
- **Places:** ramen, bus stop, corner shop, park, plus grounds (street, park, plaza, snow).
- **Time and weather:** night, sunset or dusk, day or morning, rain, snow, petals.
- **A title in quotes** becomes the hook.

Anything it can't draw is left out (a dragon, say), and `result` lists exactly what it used.

## Draw your own prop with code

```js
import { Voxels, registerVoxels } from 'pixel-diorama';

// x to the right, y towards the camera, z up. Slice 0 sits on the ground.
const kiosk = new Voxels(16, 12, 22)
  .box(1, 1, 0, 14, 10, 14, 'teal')                        // body
  .box(2, 10, 3, 13, 10, 11, '#DDF4FF', { glow: true })    // lit window (glows at night)
  .hipRoof(1, 1, 14, 10, 15, 5, 'coral')                   // roof
  .shade();                                                // light from above

registerVoxels('kiosk', 'Ticket kiosk', kiosk);
el.diorama.addProp('kiosk', 50, 50);
```

Shapes: `set`, `box`, `cylinder`, `cylinderX`, `cylinderY`, `cone`, `ellipsoid`, `sphere`, `tube`, `foliage`, `gableRoof`, `hipRoof`, `carve`, `paint`, `each`, `shade`, `toStrip`. Colours can be any `#rrggbb`, a name from `COLORS`, or `[r, g, b]`.

### Recipes from code

```js
import { recipeProp } from 'pixel-diorama';

const id = recipeProp('house', { color: 'pink', color2: 'navy', floors: 2, snowy: true });
el.diorama.addProp(id);
```

Add your own recipe by adding to `RECIPES`: `{ label, words: /regex/g, build(settings) { return new Voxels(...)... } }`. The Describe box picks it up right away.

## Record

```js
const { blob, ext } = await el.record();   // MP4 in Chrome, Edge and Safari; WebM in Firefox
```

Recording runs in real time (about 30 s for a full Short) using the browser's `MediaRecorder`. The video has no sound, so add music in the app you post to.

## How it works

Every prop is a stack of flat top-down slices. To draw it, each slice is rotated, squashed for the camera's pitch, and lifted one pixel above the one below. The whole stack is outlined once and scaled up with nearest-neighbour filtering. That gives crisp pixel art that turns smoothly with no 3D engine. Glowing pixels stay bright at night and cast soft light. The method follows the sprite-stacking skill by danielwh2. All props, recipes and code here are original.

## Browser support

Current Chrome, Edge, Firefox and Safari. Recording needs `MediaRecorder` and `canvas.captureStream`.

## License

MIT
