import type { Palette } from "./palette";

/** The box a word is drawn in, in CSS pixels. */
export interface Geometry {
  /** Font size of the word at full size. */
  em: number;
  /** Line height. */
  lh: number;
  /** Space around the text, so a drawing can spill past the letters. */
  pad: number;
  /** Baseline of the first line, measured from the top of the box. */
  base: number;
  lines: string[];
  w: number;
  h: number;
  /** CSS `font` shorthand for drawing the word on a canvas. */
  font: string;
}

export interface FrameState {
  /** Seconds since the word woke up. */
  t: number;
  /** Seconds since the previous frame. */
  dt: number;
  /** Pointer position within the box. */
  mx: number;
  my: number;
  /** A real pointer is present. Otherwise `mx` and `my` drift on their own. */
  moved: boolean;
  /** The pointer moved since the last step. */
  stir: boolean;
  /** The visitor prefers reduced motion. */
  still: boolean;
  /** This frame falls on the low-rate drawing clock. */
  step: boolean;
  /** Playback speed: 1 is full speed, 0 is at rest. */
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
  layout(g: Geometry): void;
  draw(s: FrameState): void;
  /** Opacity of the plain word underneath the drawing. */
  textOpacity(s: FrameState): number;
  /** True in the middle of a gesture that shouldn't be frozen. */
  isBusy?(t: number): boolean;
  setPalette(palette: Palette): void;
  dispose(): void;
}
