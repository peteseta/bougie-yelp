import type { Geometry } from "./types";

/** Also set in CSS, on the elements that hold the words. */
export const LINE_HEIGHT = 1.1;
export const WEIGHT_AWAKE = 760;
/** Room around a word, in em. */
const PAD = 0.55;

export const wordFont = (size: number, family: string) =>
  `${WEIGHT_AWAKE} ${size}px ${family}`;

/** Works out the box for a word, with room around it for the drawing. */
export function createGeometry(
  context: CanvasRenderingContext2D,
  options: {
    lines: string[];
    em: number;
    widthInEm: number;
    family: string;
    /** From each line to the next. The last one repeats. */
    leading?: number[];
    overhang?: number;
  },
): Geometry {
  const { lines, em, widthInEm, family, overhang = 0 } = options;
  const { leading = [LINE_HEIGHT] } = options;
  const lh = em * leading[0];
  const font = wordFont(em, family);
  context.font = font;
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } =
    context.measureText("x");
  const pad = Math.round(em * Math.max(PAD, overhang + 0.08));
  const base = pad + (lh - ascent - descent) / 2 + ascent;
  const baselines = [base];
  for (let i = 1; i < lines.length; i++)
    baselines.push(
      baselines[i - 1] + em * leading[Math.min(i, leading.length) - 1],
    );
  return {
    em,
    lh,
    pad,
    base,
    baselines,
    lines,
    w: Math.ceil(widthInEm * em + 2 * pad),
    h: Math.ceil(textHeight({ lh, baselines }) + 2 * pad),
    font,
  };
}

/** The height of all lines together. */
export const textHeight = (g: Pick<Geometry, "lh" | "baselines">) =>
  g.lh + g.baselines[g.baselines.length - 1] - g.baselines[0];

/** Lays a drawing over its word, spilling out by the padding on every side. */
export function placeDrawing(el: HTMLElement, g: Geometry) {
  Object.assign(el.style, {
    left: `${-g.pad}px`,
    top: `${-g.pad}px`,
    width: `${g.w}px`,
    height: `${g.h}px`,
  });
}
