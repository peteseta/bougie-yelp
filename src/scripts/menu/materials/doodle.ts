import { clamp } from "../math";
import { css } from "../palette";
import { addTooth, drawPencil, smoothLine, type Point } from "../pencil";
import type { FrameState, Mark } from "../types";
import { CanvasMaterial } from "./canvas-material";

/*
 * A pencil line across the page that turns into an open book above the first
 * mark and a sound wave above the second, with arrows down to what is under
 * them. Marks that are stacked, as on a phone, each get a line of their own.
 * The wave plays and the arrows bob while the drawing is awake.
 */
const DRAWN_IN = 1.7; // seconds
/** Distance between points on a straight line, in pixels. */
const STEP = 4;
/** How much of the room above a mark is for the line. The rest is arrows. */
const LINE_ZONE = 0.54;

/** Something the line turns into on its way. */
interface Motif {
  from: number;
  to: number;
  strokes: Point[][];
}

const range = (count: number, point: (k: number) => Point) =>
  Array.from({ length: count + 1 }, (_, i) => point(i / count));

const count = (strokes: Point[][]) =>
  strokes.reduce((sum, stroke) => sum + stroke.length, 0);

export class Doodle extends CanvasMaterial {
  marksReached = 0;

  protected prepare() {}

  private along(from: number, to: number, y: number): Point[] {
    return range(Math.max(1, Math.round((to - from) / STEP)), (k) => {
      const x = from + (to - from) * k;
      // Level at both ends, where it meets a drawing
      return [x, y + Math.sin(x / 75) * Math.sin(k * Math.PI) * 2.5];
    });
  }

  private loop(center: number, y: number, h: number): Motif {
    const r = h * 0.25;
    const loop = range(26, (k) => [
      center + r * Math.sin(k * 2 * Math.PI) + (k - 0.5) * r * 2.4,
      y - r + r * Math.cos(k * 2 * Math.PI),
    ]);
    return { from: center - r * 1.2, to: center + r * 1.2, strokes: [loop] };
  }

  private book(left: number, y: number, h: number): Motif {
    const e = h * 0.82;
    const spine = left + e * 0.6;
    const at = ([px, py]: Point): Point => [spine + px * e, y + py * e];
    const page = (side: number) =>
      [
        smoothLine(
          [
            [0, -0.5],
            [side * 0.3, -0.65],
            [side * 0.6, -0.6],
          ],
          0.05,
        ),
        smoothLine(
          [
            [side * 0.6, -0.6],
            [side * 0.6, 0],
          ],
          0.1,
        ),
        smoothLine(
          [
            [side * 0.6, 0],
            [side * 0.3, -0.05],
            [0, 0.1],
          ],
          0.05,
        ),
      ]
        .flat()
        .map(at);
    const text = (side: number, height: number, length: number) =>
      range(6, (k) => {
        const x = 0.13 + length * k;
        return at([side * x, height - 0.12 * Math.sin(x * 4.2)]);
      });
    return {
      from: spine - e * 0.6,
      to: spine + e * 0.6,
      strokes: [
        page(-1),
        page(1),
        range(6, (k) => at([0, -0.5 + 0.6 * k])),
        text(-1, -0.36, 0.34),
        text(-1, -0.22, 0.26),
        text(1, -0.36, 0.34),
        text(1, -0.22, 0.2),
      ],
    };
  }

  /** `t` moves the wave. At rest it settles into an even swell. */
  private wave(from: number, y: number, h: number, s: FrameState): Motif {
    const to = from + h * 2.9;
    const wave = range(Math.round((to - from) / 2), (k) => {
      const x = from + (to - from) * k;
      const swell = Math.sin(k * Math.PI) ** 1.4;
      const beat =
        1 - s.rate * 0.45 * (1 + Math.sin(x / (h * 0.4) - s.t * 2.6));
      const tone = Math.sin(x / (h * 0.055) - s.t * 9);
      return [x, y + tone * swell * beat * h * (0.2 + 0.12 * s.rate)];
    });
    return { from, to, strokes: [wave] };
  }

  /** Three arrows from under a motif, fanning out a little. */
  private arrows({ from, to }: Motif, mark: Mark, s: FrameState): Point[][] {
    const top = mark.y + mark.h * (LINE_ZONE + 0.03);
    const length = mark.h * 0.27;
    const head = mark.h * 0.05;
    return [-1, 0, 1].flatMap((side) => {
      const bob = Math.sin(s.t * 5 - side * 0.9) * mark.h * 0.02 * s.rate;
      const x = (from + to) / 2 + side * (to - from) * 0.3;
      const y = top + bob + (side ? 0 : mark.h * 0.02);
      const tip: Point = [x + side * head * 0.9, y + length];
      const shaft: Point[] = [
        [x, y],
        [x - side * head * 0.1 + head * 0.15, y + length * 0.5],
        tip,
      ];
      const barbs: Point[] = [
        [tip[0] - head * (1 + side * 0.25), tip[1] - head],
        tip,
        tip,
        [tip[0] + head * (1 - side * 0.25), tip[1] - head * 1.1],
      ];
      return [smoothLine(shaft, 3), smoothLine(barbs, 3)];
    });
  }

  /** Every stroke, in the order it is drawn: the lines, then each mark's arrows. */
  private strokes(s: FrameState) {
    const { w, marks = [] } = this.g;
    const lines: Point[][] = [];
    const arrows: Point[][][] = [];
    const placed = marks.map((mark, i) => {
      const h = mark.h * LINE_ZONE;
      const y = mark.y + h * 0.68;
      // Leaves some line before a motif at the edge of the page.
      const left = Math.max(mark.x, h * 0.3);
      const motif = i ? this.wave(left, y, h, s) : this.book(left, y, h);
      arrows.push(this.arrows(motif, mark, s));
      return { motif, y, h };
    });

    for (const y of new Set(placed.map((item) => item.y))) {
      const row = placed.filter((item) => item.y === y);
      const motifs = row.map(({ motif }) => motif);
      if (y === placed[0].y) {
        // The loop goes in the longer stretch of line around the book.
        const [book, next] = motifs;
        const end = next?.from ?? w;
        const before = book.from > end - book.to;
        const center = before ? book.from / 2 : (book.to + end) / 2;
        motifs.splice(before ? 0 : 1, 0, this.loop(center, y, row[0].h));
      }
      let x = 0;
      for (const { from, to, strokes } of motifs) {
        lines.push(this.along(x, from, y), ...strokes);
        x = to;
      }
      lines.push(this.along(x, w, y));
    }
    return { lines, arrows };
  }

  draw(s: FrameState) {
    const x = this.clear();
    const { w, h, marks = [] } = this.g;
    if (!marks.length) return;
    const { lines, arrows } = this.strokes(s);
    const strokes = [...lines, ...arrows.flat()];
    const size = marks[0].h * LINE_ZONE;
    let left = count(strokes) * (s.still ? 1 : clamp(s.t / DRAWN_IN));
    let end = count(lines);
    this.marksReached = arrows.filter(
      (strokes) => (end += count(strokes)) <= left,
    ).length;
    const boil = s.boil % 4;
    x.strokeStyle = css(this.palette.graphiteDark);
    strokes.forEach((stroke, seed) => {
      if (left > 0)
        drawPencil(x, stroke, left, {
          weight: Math.max(1.4, size * 0.026),
          wobble: size * 0.012,
          boil,
          seed,
        });
      left -= stroke.length;
    });
    addTooth(x, w, h, boil);
  }
}
