import { noise1, rng } from "./math";

export type Point = readonly [x: number, y: number];

/** The head of an arrow that points right, with its tip at `x`, `y`. */
export const arrowHead = (x: number, y: number, size: number): Point[] => [
  [x - size, y - size * 0.93],
  [x - size * 0.45, y - size * 0.42],
  [x, y],
  [x - size * 0.5, y + size * 0.4],
  [x - size * 1.05, y + size * 0.82],
];

/** A smooth line through every point (Catmull-Rom), with even spacing. */
export function smoothLine(points: Point[], spacing: number): Point[] {
  const line: Point[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i];
    const c = points[i + 1];
    const a = points[i - 1] ?? b;
    const d = points[i + 2] ?? c;
    const length = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (!length) continue;
    const count = Math.ceil(length / spacing);
    const at = (axis: 0 | 1, k: number) =>
      0.5 *
      (2 * b[axis] +
        (c[axis] - a[axis]) * k +
        (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * k * k +
        (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * k ** 3);
    for (let n = 1; n <= count; n++)
      line.push([at(0, n / count), at(1, n / count)]);
  }
  return line;
}

interface Pencil {
  /** Width of the line, and how far it strays, in pixels. */
  weight: number;
  wobble: number;
  /** Changes when the line is drawn again. */
  boil: number;
  /** Tells lines in one drawing apart. */
  seed: number;
}

/** Draws the first `count` pieces of a line in three loose passes. */
export function drawPencil(
  x: CanvasRenderingContext2D,
  line: Point[],
  count: number,
  { weight, wobble, boil, seed }: Pencil,
) {
  x.lineCap = "round";
  for (let pass = 0; pass < 3; pass++) {
    const n = boil * 7 + pass * 3 + seed;
    const at = (i: number): Point => [
      line[i][0] + (noise1(i * 0.55, n) - 0.5) * 2 * wobble,
      line[i][1] + (noise1(i * 0.55 + 20, n) - 0.5) * 2 * wobble,
    ];
    for (let i = 0; i < Math.min(count, line.length - 1); i++) {
      x.globalAlpha = 0.45 + 0.4 * noise1(i * 0.8, pass + boil);
      x.lineWidth = weight * (0.6 + 0.7 * noise1(i * 0.5 + 5, pass + boil));
      x.beginPath();
      x.moveTo(...at(i));
      x.lineTo(...at(i + 1));
      x.stroke();
    }
  }
  x.globalAlpha = 1;
}

const TILE = 128;
let specks: HTMLCanvasElement | null = null;

function getSpecks() {
  if (specks) return specks;
  specks = document.createElement("canvas");
  specks.width = specks.height = TILE * 2;
  const x = specks.getContext("2d");
  const random = rng(5);
  for (let i = 0; x && i < TILE * TILE * 0.32; i++)
    x.fillRect(random() * TILE * 2, random() * TILE * 2, 1.4, 1.4);
  return specks;
}

/** Paper tooth: small gaps in whatever has been drawn. */
export function addTooth(
  x: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
) {
  const pattern = x.createPattern(getSpecks(), "repeat");
  if (!pattern) return;
  pattern.setTransform(
    new DOMMatrix().translate(seed * 31, seed * 17).scale(0.5),
  );
  x.save();
  x.globalCompositeOperation = "destination-out";
  x.globalAlpha = 0.5;
  x.fillStyle = pattern;
  x.fillRect(0, 0, w, h);
  x.restore();
}
