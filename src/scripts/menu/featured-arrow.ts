import { handwrite } from "./handwriting";
import { clamp } from "./math";
import { css, type Palette } from "./palette";
import { addTooth, arrowHead, drawPencil, type Point } from "./pencil";
import { pixelRatio } from "./shader";

const WORD = "featured";
/** When the word is written (once there is room: see menu.ts), and how long for. */
const WRITE_START = 0.35;
const WRITING = 0.5;
/** When the first arrow starts, how far apart they are, and how long each takes. */
const START = WRITE_START + WRITING;
const STAGGER = 0.2;
const DURATION = 0.3;

/**
 * "featured" in handwriting, and arrows from it down to the selected writings:
 * one stem that branches off to each title. All in loose pencil, redrawn at the
 * same slow rate as "blog" itself.
 */
export class FeaturedArrow {
  private readonly context: CanvasRenderingContext2D | null;
  private w = 0;
  private h = 0;
  private size = 0;
  private word: Point[][] = [];
  private fontSize = 0;
  /** The shaft and the head of every arrow. */
  private arrows: [shaft: Point[], head: Point[]][] = [];
  private drawn = "";

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private palette: Palette,
  ) {
    this.context = canvas.getContext("2d");
  }

  setPalette(palette: Palette) {
    this.palette = palette;
    this.drawn = "";
  }

  /**
   * `size` is the height of a resting menu word, `label` is the box of the word
   * that this one is written over, and `targets` where the text that each arrow
   * points at starts.
   */
  layout(
    size: number,
    label: { bottom: number; fontSize: number },
    targets: Point[],
  ) {
    const { fontSize } = label;
    let from = label.bottom;
    this.size = size;
    this.fontSize = fontSize;
    this.word = handwrite(WORD, {
      x: size * 0.05,
      y: from - fontSize * 0.36,
      height: fontSize * 0.56,
      spacing: fontSize * 0.09,
    });
    this.w =
      Math.max(0, ...[...this.word.flat(), ...targets].map(([x]) => x)) +
      size * 0.15;
    this.h = Math.max(0, ...targets.map(([, y]) => y)) + size * 0.4;
    const dpr = pixelRatio();
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    Object.assign(this.canvas.style, {
      width: `${this.w}px`,
      height: `${this.h}px`,
    });

    const x0 = size * 0.16;
    const head = size * 0.21;
    this.arrows = targets.map(([textX, y]) => {
      const x1 = textX - size * 0.19;
      const corner = Math.min(size * 0.34, y - from);
      const bend = y - corner;
      const shaft: Point[] = [];
      for (let i = 0; i <= 5; i++)
        shaft.push([x0, from + ((bend - from) * i) / 5]);
      for (let i = 1; i <= 9; i++) {
        const angle = ((i / 9) * Math.PI) / 2;
        shaft.push([
          x0 + corner - Math.cos(angle) * corner,
          bend + Math.sin(angle) * corner,
        ]);
      }
      const reach = x1 - x0 - corner;
      const steps = Math.max(5, Math.round(reach / (size * 0.08)));
      for (let i = 1; i <= steps; i++)
        shaft.push([x0 + corner + (reach * i) / steps, y]);
      // The next arrow carries on down from where this one turns off.
      from = bend;
      return [shaft, arrowHead(x1, y, head)];
    });
    this.drawn = "";
  }

  /** Returns how many arrows have reached what they point at. */
  draw(t: number, still: boolean): number {
    const { context: x, w, h, size, word, arrows } = this;
    if (!x) return arrows.length;
    const end = START + STAGGER * arrows.length + DURATION;
    const time = still ? end : Math.min(t, end);
    const progress = arrows.map((_, n) =>
      clamp((time - START - STAGGER * n) / DURATION),
    );
    // The first half is the shaft, and the second half the head.
    const reached = progress.filter((k) => k >= 0.5).length;
    const boil = still ? 1 : Math.floor(t * 2.5) % 4;
    const key = `${time}:${boil}`;
    if (key === this.drawn) return reached;
    this.drawn = key;

    const dpr = pixelRatio();
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    x.strokeStyle = css(this.palette.graphiteDark);
    const weight = Math.max(1.2, size * 0.05);

    const total = word.reduce((sum, line) => sum + line.length, 0);
    let left = total * clamp((time - WRITE_START) / WRITING);
    word.forEach((line, i) => {
      if (left > 0)
        drawPencil(x, line, left, {
          weight: this.fontSize * 0.07,
          wobble: size * 0.013,
          boil,
          seed: 40 + i,
        });
      left -= line.length;
    });

    arrows.forEach((parts, n) => {
      parts.forEach((line, i) =>
        drawPencil(x, line, (line.length - 1) * clamp(progress[n] * 2 - i), {
          weight,
          wobble: size * 0.026,
          boil,
          seed: n * 2 + i,
        }),
      );
    });
    addTooth(x, w, h, boil);
    return reached;
  }
}
