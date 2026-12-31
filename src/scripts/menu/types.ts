import type { Palette } from "./palette";

/** The room a page leaves for a drawing, above something it points at. */
export interface Mark {
  x: number;
  y: number;
  h: number;
}

/** The box a word is drawn in, in CSS pixels. */
export interface Geometry {
  /** Font size of the word at full size. */
  em: number;
  /** Line height of the first line. */
  lh: number;
  /** Space around the text, so a drawing can spill past the letters. */
  pad: number;
  /** Baseline of the first line, measured from the top of the box. */
  base: number;
  /** The baselines of every line. Some lines are closer than others. */
  baselines: number[];
  lines: string[];
  w: number;
  h: number;
  /** CSS `font` shorthand for drawing the word on a canvas. */
  font: string;
  marks?: Mark[];
}

export interface FrameState {
  /** Seconds since the word woke up. */
  t: number;
  /** Seconds since the previous frame. */
  dt: number;
  /** Real seconds since the previous frame, however fast the clock runs. */
  real: number;
  /** The light: it glides to the pointer, and drifts when there is none. */
  mx: number;
  my: number;
  /** The pointer itself, within the box. Only means something if `moved`. */
  px: number;
  py: number;
  /** A real pointer is present. */
  moved: boolean;
  /** The pointer moved since the last step. */
  stir: boolean;
  /** It may show how it can be dragged. Goes false to cut that short. */
  cue?: boolean;
  /** The visitor prefers reduced motion. */
  still: boolean;
  /** This frame falls on the low-rate drawing clock. */
  step: boolean;
  /**
   * Playback speed: 1 is full speed, 0 is at rest. Always 0 with reduced motion.
   * Fade out whatever would look odd when frozen with it.
   */
  rate: number;
  /** Counter that ticks 2.5 times a second, for hand-drawn wobble. */
  boil: number;
}

/** How a menu word looks while it is awake. */
export interface Material {
  readonly el: HTMLElement;
  /** True when it can't draw, for example without WebGL. The plain word shows. */
  readonly failed: boolean;
  /** Draw on every frame rather than on the low-rate clock. */
  readonly everyFrame: boolean;
  /** Replaces the word with its own text instead of drawing on a canvas. */
  readonly isText: boolean;
  /** How far it reaches past the text on the right, in em. */
  readonly overhang?: number;
  layout(g: Geometry): void;
  draw(s: FrameState): void;
  /** Opacity of the plain word underneath the drawing. */
  textOpacity(s: FrameState): number;
  /** True in the middle of a gesture that shouldn't be frozen. */
  isBusy?(t: number): boolean;
  /** In the picker, a sideways drag moves something in it. */
  readonly isDraggable?: boolean;
  /** The Tab key was pressed over it. Returns whether it had a use for that. */
  pressTab?(): boolean;
  /** True while something still swings in real time. */
  isMoving?(): boolean;
  /** How many of the marks it has finished pointing at, in order. */
  readonly marksReached?: number;
  setPalette(palette: Palette): void;
  dispose(): void;
}
