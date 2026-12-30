import type { Geometry } from "./types";

/** Also set in CSS, on the elements that hold the words. */
export const LINE_HEIGHT = 1.1;
export const WEIGHT_AWAKE = 760;

export const wordFont = (size: number, family: string) =>
  `${WEIGHT_AWAKE} ${size}px ${family}`;

/** Works out the box for a word, with room around it for the drawing. */
export function createGeometry(
  context: CanvasRenderingContext2D,
  options: { lines: string[]; em: number; widthInEm: number; family: string },
): Geometry {
  const { lines, em, widthInEm, family } = options;
  const lh = em * LINE_HEIGHT;
  const font = wordFont(em, family);
  context.font = font;
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } =
    context.measureText("x");
  const pad = Math.round(em * 0.55);
  return {
    em,
    lh,
    pad,
    base: pad + (lh - ascent - descent) / 2 + ascent,
    lines,
    w: Math.ceil(widthInEm * em + 2 * pad),
    h: Math.ceil(lh * lines.length + 2 * pad),
    font,
  };
}

/** Lays a drawing over its word, spilling out by the padding on every side. */
export function placeDrawing(el: HTMLElement, g: Geometry) {
  Object.assign(el.style, {
    left: `${-g.pad}px`,
    top: `${-g.pad}px`,
    width: `${g.w}px`,
    height: `${g.h}px`,
  });
}
