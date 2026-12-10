// Types for pixel-diorama.

export type TimeOfDay = 'day' | 'sunset' | 'night';
export type Aspect = '9:16' | '1:1' | '16:9';
export type ShotEffect = 'lights' | 'close' | 'rain' | 'petals' | 'snow' | 'drive';
export type PresetName = 'ramen' | 'busstop' | 'konbini' | 'park' | 'snow';
export type Color = string | [number, number, number];

export interface Beat { line: string; fx: ShotEffect; focus?: string }
export interface Words { hook: string; tag: 'rule' | 'ep' | 'none'; beats: Beat[]; ask: string; cta: string; handle?: string }
export interface PlacedProp { id: string; x: number; y: number; rot: number }
export interface Scene {
  v: 1;
  aspect: Aspect;
  /** Ground: 'base_street' | 'base_park' | 'base_plaza' | 'base_snow' */
  base: string;
  time: TimeOfDay;
  amb: { petals: boolean; snow: boolean; rain: boolean };
  /** Which side faces the camera, in degrees. */
  view: number;
  /** Index of the prop the opening shot is about. */
  hero: number;
  /** Props on a 100 × 100 ground; rot in degrees. */
  props: PlacedProp[];
  words: Words;
  custom: Array<{ id: string; label: string; w: number; l: number; n: number; strip: string; glow?: string | null }>;
  gen?: Array<{ id: string; recipe: string; settings: RecipeSettings }>;
}

export interface Strip { canvas: HTMLCanvasElement; mask: HTMLCanvasElement | null; w: number; l: number; n: number; lights: number[][]; looks: Array<[string, number]> }

/** A tiny 3D pixel canvas. x right, y towards the front, z up; slice 0 sits on the ground. */
export class Voxels {
  constructor(width: number, length: number, height: number);
  readonly w: number; readonly l: number; readonly h: number;
  has(x: number, y: number, z: number): boolean;
  set(x: number, y: number, z: number, color: Color, opts?: { glow?: boolean; erase?: boolean }): this;
  each(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, test: (x: number, y: number, z: number) => boolean, color: Color | ((x: number, y: number, z: number) => Color), opts?: { glow?: boolean }): this;
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: Color | ((x: number, y: number, z: number) => Color), opts?: { glow?: boolean }): this;
  cylinder(cx: number, cy: number, z0: number, z1: number, r: number, color: Color, opts?: { inner?: number; glow?: boolean }): this;
  cylinderX(cy: number, cz: number, x0: number, x1: number, r: number, color: Color, opts?: { inner?: number; glow?: boolean }): this;
  cylinderY(cx: number, cz: number, y0: number, y1: number, r: number, color: Color, opts?: { inner?: number; glow?: boolean }): this;
  cone(cx: number, cy: number, z0: number, z1: number, r0: number, r1: number, color: Color | ((x: number, y: number, z: number) => Color), opts?: { glow?: boolean }): this;
  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: Color, opts?: { glow?: boolean }): this;
  sphere(cx: number, cy: number, cz: number, r: number, color: Color, opts?: { glow?: boolean }): this;
  tube(p0: [number, number, number], p1: [number, number, number], r: number, color: Color, opts?: { glow?: boolean }): this;
  foliage(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: Color, opts?: { seed?: number; jitter?: number }): this;
  gableRoof(x0: number, y0: number, x1: number, y1: number, z0: number, height: number, color: Color, opts?: { overhang?: number; axis?: 'x' | 'y' }): this;
  hipRoof(x0: number, y0: number, x1: number, y1: number, z0: number, height: number, color: Color, opts?: { overhang?: number }): this;
  carve(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this;
  paint(test: (x: number, y: number, z: number) => boolean, color: Color | ((x: number, y: number, z: number) => Color), opts?: { glow?: boolean }): this;
  shade(opts?: { top?: number; right?: number; front?: number; ao?: number }): this;
  toStrip(): Strip | null;
}
export const COLORS: Record<string, string>;

export interface RecipeSettings { size?: number; color?: string; color2?: string; tall?: boolean; round?: boolean; material?: 'stone' | 'brick' | 'wood' | 'metal' | 'glass'; autumn?: boolean; snowy?: boolean; glow?: boolean; floors?: number; mossy?: boolean; flowers?: boolean; big?: boolean; seed?: number }
export interface Recipe { label: string; words: RegExp; build(settings: RecipeSettings): Voxels; vehicle?: boolean; sway?: boolean; one?: boolean; flat?: boolean }
export const RECIPES: Record<string, Recipe>;
export function buildRecipe(recipe: string, settings?: RecipeSettings): Voxels;
export function recipeLabel(recipe: string, settings: RecipeSettings): string;

/** Load the built-in props. Everything that draws waits for this. */
export function ready(): Promise<void>;
/** Add a prop drawn with Voxels. Returns its id. */
export function registerVoxels(id: string, label: string, voxels: Voxels, opts?: { group?: string; vehicle?: boolean; sway?: boolean }): string;
/** Add a prop from a slice strip. */
export function registerStrip(def: { id: string; label: string; canvas: HTMLCanvasElement; mask?: HTMLCanvasElement | null; w: number; l: number; n: number; lights?: number[][]; looks?: Array<[string, number]>; vehicle?: boolean; sway?: boolean; group?: string }): object;
/** Build (or reuse) a prop from a recipe. Returns its id. */
export function recipeProp(recipe: string, settings?: RecipeSettings): string;
export function listProps(): Array<{ id: string; label: string; group: string; w: number; l: number; n: number }>;
export function listGrounds(): Array<{ id: string; label: string }>;

export interface DescribeResult {
  ok: boolean;
  st?: Scene;
  /** Everything placed, in plain words. */
  used?: string[];
  /** New props built from recipes for this description. */
  made?: string[];
  /** Ground, time and weather. */
  extras?: string[];
  quoted?: boolean;
  time?: TimeOfDay | null; rain?: boolean; snow?: boolean; petals?: boolean;
}
export function describeScene(text: string, current?: Scene): DescribeResult;
export function autoPlace(list: Array<{ id: string }>, base: string, fixed?: PlacedProp[]): PlacedProp[];

export interface Idea { place: PresetName; hook: string; tag: 'rule' | 'ep' | 'none'; beats: Beat[]; ask: string; cta: string }
export const PLACES: Record<PresetName, { label: string; name: string; preset: PresetName; rules: Array<[string, ShotEffect]> }>;
export const PRESETS: Record<PresetName, object>;
export function rollIdea(place?: PresetName | 'any', seed?: number): Idea;
export function presetState(key: PresetName, words?: Words): Scene;

export interface Recording { blob: Blob; type: string; ext: 'mp4' | 'webm' }
export interface Diorama {
  readonly canvas: HTMLCanvasElement;
  scene: Scene;
  /** Seconds into the Short. */
  time: number;
  playing: boolean;
  mode: 'play' | 'arrange';
  readonly duration: number;
  readonly recording: boolean;
  on(event: 'change' | 'described' | 'recorded' | 'progress' | 'frame' | 'ended', fn: (detail: any) => void): () => void;
  changed(): void;
  setAspect(aspect: Aspect): void;
  start(): Diorama; stop(): Diorama; play(): Diorama; pause(): Diorama; seek(seconds: number): Diorama;
  render(seconds?: number): Diorama;
  record(opts?: { fps?: number; bitrate?: number }): Promise<Recording>;
  png(): Promise<Blob>;
  serialize(): string;
  load(scene: Scene | string): Promise<Diorama>;
  describe(text: string): DescribeResult;
  usePreset(key: PresetName, words?: Words): Diorama;
  applyIdea(idea: Idea): Diorama;
  addProp(id: string, x?: number, y?: number, rot?: number): number;
}
export function createDiorama(canvas: HTMLCanvasElement, opts?: { preset?: PresetName; scene?: Partial<Scene>; loop?: boolean; autoplay?: boolean; fonts?: { display?: string; body?: string } }): Diorama;

export function carveFourViews(image: CanvasImageSource & { width: number; height: number }, opts?: { slices?: number; round?: boolean; sideRight?: boolean; outline?: boolean }): Strip & { slices: number };

export function mountStudio(host: HTMLElement, opts?: { storageKey?: string | false; header?: boolean; scene?: Scene | string; describe?: string; fonts?: boolean }): Promise<{ diorama: Diorama; root: ShadowRoot; unmount(): void }>;
export function loadFonts(): void;
export function defineElements(): void;
export const TIMES: Record<TimeOfDay, object>;

export interface PixelDioramaElement extends HTMLElement {
  whenReady(): Promise<PixelDioramaElement>;
  readonly diorama: Diorama | undefined;
  scene: Scene | null;
  describe(text: string): Promise<DescribeResult>;
  record(opts?: { fps?: number; bitrate?: number }): Promise<Recording>;
  png(): Promise<Blob>;
  play(): this; pause(): this; seek(seconds: number): this;
}
export interface PixelDioramaStudioElement extends HTMLElement {
  whenReady(): Promise<PixelDioramaStudioElement>;
  readonly diorama: Diorama | null;
}
declare global {
  interface HTMLElementTagNameMap { 'pixel-diorama': PixelDioramaElement; 'pixel-diorama-studio': PixelDioramaStudioElement }
}
