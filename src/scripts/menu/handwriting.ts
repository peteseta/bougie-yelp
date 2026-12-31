import { smoothLine, type Point } from "./pencil";

/*
 * Letters written with a pencil, as the lines its tip follows. They are drawn
 * around a baseline at 0, and a small letter is 1 high. Only the letters that
 * are needed are here.
 */
interface Letter {
  width: number;
  strokes: Point[][];
}

const LETTERS: Record<string, Letter> = {
  a: {
    width: 0.95,
    strokes: [
      [
        [0.66, -0.84],
        [0.42, -1],
        [0.14, -0.82],
        [0.04, -0.4],
        [0.18, -0.03],
        [0.42, -0.08],
        [0.62, -0.42],
        [0.69, -0.92],
        [0.66, -0.4],
        [0.71, -0.05],
        [0.84, 0],
      ],
    ],
  },
  d: {
    width: 0.92,
    strokes: [
      [
        [0.62, -0.84],
        [0.38, -1],
        [0.12, -0.78],
        [0.04, -0.38],
        [0.19, -0.02],
        [0.44, -0.08],
        [0.63, -0.46],
        [0.72, -1.74],
        [0.68, -0.6],
        [0.74, 0.02],
      ],
    ],
  },
  e: {
    width: 0.84,
    strokes: [
      [
        [0.08, -0.48],
        [0.4, -0.52],
        [0.65, -0.66],
        [0.56, -0.94],
        [0.32, -1],
        [0.1, -0.76],
        [0.06, -0.36],
        [0.24, -0.04],
        [0.48, 0],
        [0.7, -0.16],
      ],
    ],
  },
  f: {
    width: 0.66,
    strokes: [
      [
        [0.68, -1.56],
        [0.48, -1.72],
        [0.28, -1.5],
        [0.24, -0.9],
        [0.22, 0.04],
      ],
      [
        [0, -0.92],
        [0.28, -0.96],
        [0.56, -1],
      ],
    ],
  },
  r: {
    width: 0.62,
    strokes: [
      [
        [0.08, -0.98],
        [0.11, -0.5],
        [0.1, 0],
        [0.12, -0.55],
        [0.28, -0.9],
        [0.54, -0.96],
      ],
    ],
  },
  t: {
    width: 0.68,
    strokes: [
      [
        [0.28, -1.5],
        [0.25, -0.8],
        [0.25, -0.24],
        [0.38, 0],
        [0.58, -0.08],
      ],
      [
        [0, -0.94],
        [0.28, -0.98],
        [0.56, -1.02],
      ],
    ],
  },
  u: {
    width: 0.9,
    strokes: [
      [
        [0.06, -0.98],
        [0.05, -0.4],
        [0.2, -0.03],
        [0.42, -0.07],
        [0.6, -0.42],
        [0.65, -0.98],
        [0.63, -0.38],
        [0.74, 0],
      ],
    ],
  },
};

/** The lines of a word, in the order they are written. */
export function handwrite(
  word: string,
  { x, y, height, spacing }: Record<"x" | "y" | "height" | "spacing", number>,
): Point[][] {
  const lines: Point[][] = [];
  for (const letter of word) {
    const { width, strokes } = LETTERS[letter];
    for (const stroke of strokes) {
      const placed = stroke.map(([u, v]): Point => [
        x + u * height,
        y + v * height,
      ]);
      lines.push(smoothLine(placed, spacing));
    }
    x += width * height;
  }
  return lines;
}
