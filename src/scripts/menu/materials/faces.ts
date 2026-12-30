import { noise1 } from "../math";
import { css } from "../palette";
import { letterBoxes, type LetterBox, type TextField } from "../text-field";
import type { FrameState } from "../types";
import { CanvasMaterial } from "./canvas-material";

/*
 * Marker letters where the ink line and the color don't quite line up. The
 * holes in a, b and o are eyes that follow the pointer, the u is a smile with
 * two eyes above it, and the t waves. This one is drawn for the word "about".
 */
const SMILE = 3; // index of the "u"
const WAVER = 4; // index of the "t"
const POP = [0, 0.55, 1.16, 0.95, 1];
const WAVE = [-0.1, 0.07, 0.16, 0.05];

type Point = readonly [x: number, y: number];
type Loop = Point[];

const isBlink = (t: number) => Math.floor(t * 12) % 40 < 2;

const signedArea = (loop: Loop) =>
  loop.reduce((sum, [x, y], i) => {
    const [nx, ny] = loop[(i + 1) % loop.length];
    return sum + x * ny - nx * y;
  }, 0) / 2;

/** Traces the edge of the text into closed loops, using marching squares. */
function traceOutlines(field: TextField, width: number): Loop[] {
  type Edge = "top" | "right" | "bottom" | "left";
  interface Crossing {
    point: Point;
    key: string;
  }
  // Which edges the outline enters and leaves by, for every corner pattern.
  const CASES: Record<number, [Edge, Edge][]> = {
    1: [["left", "top"]],
    2: [["top", "right"]],
    3: [["left", "right"]],
    4: [["right", "bottom"]],
    5: [
      ["left", "top"],
      ["right", "bottom"],
    ],
    6: [["top", "bottom"]],
    7: [["left", "bottom"]],
    8: [["bottom", "left"]],
    9: [["bottom", "top"]],
    10: [
      ["top", "right"],
      ["bottom", "left"],
    ],
    11: [["bottom", "right"]],
    12: [["right", "left"]],
    13: [["right", "top"]],
    14: [["top", "left"]],
  };
  const STEP = 2;
  const scale = field.w / width;
  const value = (i: number, j: number) => field.data[j * field.w + i];
  const segments = new Map<string, [from: Crossing, to: Crossing]>();

  for (let j = 0; j + STEP < field.h; j += STEP) {
    for (let i = 0; i + STEP < field.w; i += STEP) {
      const a = value(i, j);
      const b = value(i + STEP, j);
      const c = value(i + STEP, j + STEP);
      const d = value(i, j + STEP);
      const pattern =
        (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0);
      const cross = (edge: Edge): Crossing => {
        const horizontal = edge === "top" || edge === "bottom";
        const x0 = edge === "right" ? i + STEP : i;
        const y0 = edge === "bottom" ? j + STEP : j;
        const [p, q] = {
          top: [a, b],
          right: [b, c],
          bottom: [d, c],
          left: [a, d],
        }[edge];
        const along = (p / (p - q)) * STEP;
        return {
          point: horizontal
            ? [(x0 + along) / scale, y0 / scale]
            : [x0 / scale, (y0 + along) / scale],
          key: `${horizontal ? "h" : "v"}${x0},${y0}`,
        };
      };
      for (const [from, to] of CASES[pattern] ?? []) {
        const start = cross(from);
        segments.set(start.key, [start, cross(to)]);
      }
    }
  }

  const loops: Loop[] = [];
  while (segments.size) {
    const [firstKey, [start, second]] = segments.entries().next().value!;
    segments.delete(firstKey);
    const loop = [start.point];
    let end = second;
    for (;;) {
      loop.push(end.point);
      const next = segments.get(end.key);
      if (!next) break;
      segments.delete(end.key);
      end = next[1];
    }
    if (loop.length > 8) loops.push(loop.filter((_, i) => i % 2 === 0));
  }
  return loops;
}

export class Faces extends CanvasMaterial {
  private boxes: LetterBox[] = [];
  private loops: Loop[] = [];
  private holes: { x: number; y: number; letter: number }[] = [];

  protected prepare() {
    this.boxes = letterBoxes(this.g);
    this.loops = traceOutlines(this.field, this.g.w);
    const areas = this.loops.map(signedArea);
    const largest = areas.reduce(
      (max, area) => (Math.abs(area) > Math.abs(max) ? area : max),
      0,
    );
    // Holes run the opposite way round to the outer edge of a letter.
    this.holes = this.loops
      .filter((_, i) => Math.sign(areas[i]) !== Math.sign(largest))
      .map((loop) => {
        const x = loop.reduce((sum, p) => sum + p[0], 0) / loop.length;
        const y = loop.reduce((sum, p) => sum + p[1], 0) / loop.length;
        return { x, y, letter: this.letterAt(x) };
      });
  }

  /** Never come to rest in the middle of a blink. */
  isBusy(t: number) {
    return isBlink(t);
  }

  private letterAt(x: number) {
    const i = this.boxes.findIndex((box) => x < box.x1);
    return i < 0 ? this.boxes.length - 1 : i;
  }

  draw(s: FrameState) {
    const x = this.clear();
    const { g, boxes, palette } = this;
    const e = g.em;
    const ground = g.base;
    const seed = Math.floor(s.t * 4) % 6;
    const line = css(palette.faceLine);
    const centers = boxes.map((box) => (box.x0 + box.x1) / 2);

    const scales = boxes.map((_, i) => {
      if (s.still) return 1;
      const frame = Math.floor((s.t - i * 0.055) * 12 + 1);
      return POP[Math.min(POP.length - 1, Math.max(0, frame))];
    });
    const jump = (i: number) =>
      s.moved && s.mx > boxes[i].x0 && s.mx < boxes[i].x1
        ? -e * 0.06 * Math.abs(Math.sin(s.t * 9))
        : 0;
    const wave = s.still ? 0 : WAVE[Math.floor(s.t * 6) % WAVE.length];

    const wobble = ([px, py]: Point, amount: number, n: number): Point => [
      px + (noise1((px / e) * 5 + (py / e) * 3.1, n) - 0.5) * amount,
      py + (noise1((py / e) * 5 - (px / e) * 2.7, n + 9) - 0.5) * amount,
    ];
    const place = (p: Point, amount: number, n: number): Point => {
      const i = this.letterAt(p[0]);
      const [wx, wy] = wobble(p, amount, n);
      let dx = (wx - centers[i]) * scales[i];
      let dy = (wy - ground) * scales[i];
      if (i === WAVER)
        [dx, dy] = [
          dx * Math.cos(wave) - dy * Math.sin(wave),
          dx * Math.sin(wave) + dy * Math.cos(wave),
        ];
      return [centers[i] + dx, ground + dy + jump(i)];
    };
    const outline = (amount: number, n: number, ox = 0, oy = 0) => {
      x.beginPath();
      for (const loop of this.loops) {
        loop.forEach((p, i) => {
          const [px, py] = place(p, amount, n);
          if (i) x.lineTo(px + ox, py + oy);
          else x.moveTo(px + ox, py + oy);
        });
        x.closePath();
      }
    };

    // The color, printed slightly off from the line.
    x.lineJoin = x.lineCap = "round";
    outline(e * 0.05, seed + 20, e * 0.03, e * 0.026);
    x.fillStyle = css(palette.faceFill);
    x.fill("evenodd");
    x.save();
    x.clip("evenodd");
    x.strokeStyle = css(palette.faceStripe);
    x.lineWidth = e * 0.03;
    x.globalAlpha = 0.55;
    for (let i = -4; i < (g.w / e) * 9; i++) {
      x.beginPath();
      x.moveTo(i * e * 0.13 + noise1(i, seed) * 4, g.h);
      x.lineTo(i * e * 0.13 + e * 0.55, 0);
      x.stroke();
    }
    x.restore();

    const lookX = s.moved ? s.mx : g.w * (0.5 + 0.45 * Math.sin(s.t * 1.1));
    const lookY = s.moved ? s.my : g.h * 0.35;
    const blink = !s.still && isBlink(s.t);
    const eye = (cx: number, cy: number, r: number, letter: number) => {
      if (scales[letter] < 0.9) return;
      cy += jump(letter);
      x.strokeStyle = line;
      x.lineWidth = e * 0.02;
      if (blink) {
        x.beginPath();
        x.moveTo(cx - r, cy);
        x.lineTo(cx + r, cy);
        x.stroke();
        return;
      }
      const [ex, ey] = wobble([cx, cy], e * 0.012, seed);
      const distance = Math.hypot(lookX - cx, lookY - cy) || 1;
      const shift = Math.min(r * 0.42, distance * 0.2) / distance;
      x.beginPath();
      x.ellipse(ex, ey, r, r * 1.12, 0, 0, Math.PI * 2);
      x.fillStyle = css(palette.faceEye);
      x.fill();
      x.stroke();
      x.beginPath();
      x.arc(
        ex + (lookX - cx) * shift,
        ey + (lookY - cy) * shift,
        r * 0.55,
        0,
        Math.PI * 2,
      );
      x.fillStyle = css(palette.facePupil);
      x.fill();
    };

    x.strokeStyle = line;
    x.lineWidth = e * 0.024;
    outline(e * 0.045, seed);
    x.stroke();
    x.lineWidth = e * 0.01;
    outline(e * 0.075, seed + 50);
    x.stroke();
    for (const hole of this.holes) eye(hole.x, hole.y, e * 0.118, hole.letter);
    for (const side of [-1, 1])
      eye(
        centers[SMILE] + side * e * 0.17,
        ground - e * 0.66,
        e * 0.066,
        SMILE,
      );
  }
}
