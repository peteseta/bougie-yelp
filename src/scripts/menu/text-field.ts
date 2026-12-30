import type { Geometry } from "./types";

/** Signed distances to the text: negative inside a letter, positive outside. */
export interface TextField {
  w: number;
  h: number;
  data: Float32Array;
  at(x: number, y: number): number;
}

export interface LetterBox {
  x0: number;
  x1: number;
  line: number;
}

const FAR = 1e20;

/**
 * Exact squared distance transform (Felzenszwalb and Huttenlocher), run in
 * place on the columns and then the rows of a `w` by `h` grid.
 */
export function distanceTransform(
  grid: Float64Array,
  w: number,
  h: number,
): void {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const z = new Float64Array(n + 1);
  const v = new Uint16Array(n);
  const pass = (offset: number, step: number, length: number) => {
    v[0] = 0;
    z[0] = -FAR;
    z[1] = FAR;
    f[0] = grid[offset];
    for (let q = 1, k = 0, s = 0; q < length; q++) {
      f[q] = grid[offset + q * step];
      do {
        const r = v[k];
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
      } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = FAR;
    }
    for (let q = 0, k = 0; q < length; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      grid[offset + q * step] = f[r] + (q - r) * (q - r);
    }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
}

function context2d(
  canvas: HTMLCanvasElement,
  options?: CanvasRenderingContext2DSettings,
): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", options);
  if (!context) throw new Error("Canvas 2D is not available");
  return context;
}

export function createCanvas(
  w = 0,
  h = 0,
  options?: CanvasRenderingContext2DSettings,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return { canvas, context: context2d(canvas, options) };
}

export function createTextField(g: Geometry): TextField {
  const scale = Math.min(1.5, 2000 / g.w);
  const w = Math.ceil(g.w * scale);
  const h = Math.ceil(g.h * scale);
  const { context } = createCanvas(w, h, { willReadFrequently: true });
  context.scale(scale, scale);
  context.font = g.font;
  g.lines.forEach((line, i) =>
    context.fillText(line, g.pad, g.base + i * g.lh),
  );

  const pixels = context.getImageData(0, 0, w, h).data;
  const outside = new Float64Array(w * h);
  const inside = new Float64Array(w * h);
  for (let i = 0; i < outside.length; i++) {
    const coverage = pixels[i * 4 + 3] / 255;
    const d = 0.5 - coverage;
    outside[i] = coverage === 0 ? FAR : coverage === 1 ? 0 : d > 0 ? d * d : 0;
    inside[i] = coverage === 1 ? FAR : coverage === 0 ? 0 : d < 0 ? d * d : 0;
  }
  distanceTransform(outside, w, h);
  distanceTransform(inside, w, h);

  const data = new Float32Array(w * h);
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.sqrt(outside[i]) - Math.sqrt(inside[i])) / scale;

  return {
    w,
    h,
    data,
    at(x, y) {
      const i = Math.round(x * scale);
      const j = Math.round(y * scale);
      return i < 0 || j < 0 || i >= w || j >= h ? 99 : data[j * w + i];
    },
  };
}

/** The horizontal extent of every letter, skipping spaces. */
export function letterBoxes(g: Geometry): LetterBox[] {
  const { context } = createCanvas();
  context.font = g.font;
  const boxes: LetterBox[] = [];
  g.lines.forEach((text, line) => {
    for (let i = 0; i < text.length; i++) {
      if (text[i] === " ") continue;
      boxes.push({
        x0: g.pad + context.measureText(text.slice(0, i)).width,
        x1: g.pad + context.measureText(text.slice(0, i + 1)).width,
        line,
      });
    }
  });
  return boxes;
}
