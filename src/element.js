// <pixel-diorama> (a player you drive with attributes or code) and <pixel-diorama-studio> (the whole studio).
import { ready } from './library.js';
import { createDiorama } from './engine.js';
import { mountStudio, loadFonts } from './studio.js';

const ASPECT_CSS = { '9:16': '9 / 16', '1:1': '1 / 1', '16:9': '16 / 9' };

/** Register the two custom elements (done for you when the package is imported in a browser). */
export function defineElements() {
  if (typeof window === 'undefined' || typeof customElements === 'undefined') return;
  if (!customElements.get('pixel-diorama')) {
    class PixelDiorama extends HTMLElement {
      static get observedAttributes() { return ['describe', 'preset', 'time', 'weather', 'aspect', 'view', 'hook', 'handle', 'controls', 'paused']; }
      constructor() {
        super();
        const root = this.attachShadow({ mode: 'open' });
        root.innerHTML = `<style>
          :host { display: inline-block; position: relative; width: 270px; aspect-ratio: var(--pd-aspect, 9 / 16); line-height: 0; contain: content; }
          canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; background: #12163A; }
          .ctl { position: absolute; left: 8px; right: 8px; bottom: 8px; display: flex; gap: 6px; line-height: 1; }
          .ctl[hidden] { display: none; }
          .ctl button { font: 600 13px/1 system-ui, sans-serif; padding: 7px 10px; border: 2px solid #221E45; background: #FFF; color: #221E45; cursor: pointer; }
          .ctl button:focus-visible { outline: 3px solid #FF7A59; outline-offset: 1px; }
        </style><canvas part="canvas" role="img" aria-label="Pixel diorama"></canvas><div class="ctl" part="controls" hidden><button type="button" data-a="play">Pause</button><button type="button" data-a="rec">Record video</button></div>`;
        this._canvas = root.querySelector('canvas');
        this._ctl = root.querySelector('.ctl');
        this._ctl.addEventListener('click', (e) => {
          const a = e.target.closest('button'); if (!a || !this._d) return;
          if (a.dataset.a === 'play') { this._d.playing = !this._d.playing; a.textContent = this._d.playing ? 'Pause' : 'Play'; }
          if (a.dataset.a === 'rec') { a.disabled = true; a.textContent = 'Recording…'; this.record().then(({ blob, ext }) => { const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = `pixel-short.${ext}`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 2000); }).catch(() => {}).finally(() => { a.disabled = false; a.textContent = 'Record video'; }); }
        });
        this._ready = new Promise((res) => { this._resolve = res; });
      }
      connectedCallback() {
        if (this._d) { this._d.start(); return; }
        if (this.getAttribute('fonts') !== 'false') loadFonts();
        ready().then(() => {
          if (this._d) return;
          this._d = createDiorama(this._canvas, { preset: this.getAttribute('preset') || 'ramen', autoplay: !this.hasAttribute('paused'), loop: this.getAttribute('loop') !== 'false' });
          ['change', 'described', 'recorded', 'progress', 'ended'].forEach((n) => this._d.on(n, (detail) => this.dispatchEvent(new CustomEvent(n, { detail }))));
          this._apply();
          this._d.start();
          this._resolve(this);
          this.dispatchEvent(new CustomEvent('ready'));
        });
      }
      disconnectedCallback() { if (this._d) this._d.stop(); }
      attributeChangedCallback(name) { if (this._d) this._apply(name); }
      _apply(only) {
        const d = this._d, has = (n) => !only || only === n, A = (n) => this.getAttribute(n);
        if (has('preset') && A('preset') && only === 'preset') d.usePreset(A('preset'));
        if (has('describe') && A('describe')) d.describe(A('describe'));
        if (has('time') && A('time')) d.S.time = A('time');
        if (has('weather') && A('weather') != null) { const w = A('weather').toLowerCase(); d.S.amb = { petals: /petal|sakura/.test(w), snow: /snow/.test(w), rain: /rain/.test(w) }; }
        if (has('view') && A('view') != null) d.S.view = +A('view') || 0;
        if (has('hook') && A('hook')) d.S.words.hook = A('hook');
        if (has('handle') && A('handle') != null) d.S.words.handle = A('handle');
        if (has('aspect')) { const a = ASPECT_CSS[A('aspect')] ? A('aspect') : d.S.aspect || '9:16'; d.setAspect(a); this.style.setProperty('--pd-aspect', ASPECT_CSS[a]); }
        if (has('controls')) this._ctl.hidden = !this.hasAttribute('controls');
        if (has('paused')) d.playing = !this.hasAttribute('paused');
        d.changed();
      }
      /** Resolves when the element can draw. */
      whenReady() { return this._ready; }
      /** The engine behind the element (see createDiorama). */
      get diorama() { return this._d; }
      get scene() { return this._d ? JSON.parse(this._d.serialize()) : null; }
      set scene(v) { this._ready.then(() => this._d.load(v)); }
      async describe(text) { await this._ready; return this._d.describe(text); }
      async record(opts) { await this._ready; return this._d.record(opts); }
      async png() { await this._ready; return this._d.png(); }
      play() { this._ready.then(() => this._d.play()); return this; }
      pause() { this._ready.then(() => this._d.pause()); return this; }
      seek(t) { this._ready.then(() => this._d.seek(t)); return this; }
    }
    customElements.define('pixel-diorama', PixelDiorama);
  }
  if (!customElements.get('pixel-diorama-studio')) {
    class PixelDioramaStudio extends HTMLElement {
      connectedCallback() {
        if (this._m) return;
        if (!this.style.display) this.style.display = 'block';
        const key = this.getAttribute('storage-key');
        this._m = mountStudio(this, { storageKey: key === 'false' ? false : key || undefined, header: this.getAttribute('header') !== 'false', describe: this.getAttribute('describe') || undefined, fonts: this.getAttribute('fonts') !== 'false' })
          .then((m) => { this._studio = m; this.dispatchEvent(new CustomEvent('ready')); return m; });
      }
      whenReady() { return this._m.then(() => this); }
      get diorama() { return this._studio ? this._studio.diorama : null; }
    }
    customElements.define('pixel-diorama-studio', PixelDioramaStudio);
  }
}
