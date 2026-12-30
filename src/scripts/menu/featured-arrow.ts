import { clamp } from "./math";
import { css, type Palette } from "./palette";
import { addTooth, drawPencil, type Point } from "./pencil";
import { pixelRatio } from "./shader";

/** When the first arrow starts, how far apart they are, and how long each takes. */
const START = 0.12;
const STAGGER = 0.14;
const DURATION = 0.3;

/**
 * Hand-drawn arrows from "blog" to the selected writings: one stem that
 * branches off to each title, in loose pencil, redrawn at the same slow rate as
 * the word itself.
 */
export class FeaturedArrow {
  private readonly context: CanvasRenderingContext2D | null;
  private w = 0;
  private h = 0;
  private size = 0;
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
   * `size` is the height of a resting menu word, and `targets` where the text
   * that each arrow points at starts.
   */
  layout(size: number, targets: Point[]) {
    const above = size * 0.32;
    this.size = size;
    this.w = Math.max(0, ...targets.map(([x]) => x)) + size * 0.15;
    this.h = above + Math.max(0, ...targets.map(([, y]) => y)) + size * 0.4;
    const dpr = pixelRatio();
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    Object.assign(this.canvas.style, {
      width: `${this.w}px`,
      height: `${this.h}px`,
      top: `${-above}px`,
    });

    const x0 = size * 0.16;
    const head = size * 0.21;
    let from = size * 0.04;
    this.arrows = targets.map(([textX, textY]) => {
      const x1 = textX - size * 0.19;
      const y = above + textY;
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
      return [
        shaft,
        [
          [x1 - head, y - head * 0.95],
          [x1 - head * 0.45, y - head * 0.42],
          [x1, y],
          [x1 - head * 0.5, y + head * 0.4],
          [x1 - head * 1.05, y + head * 0.85],
        ],
      ];
    });
    this.drawn = "";
  }

  draw(t: number, still: boolean) {
    const { context: x, w, h, size, arrows } = this;
    if (!x) return;
    const end = START + STAGGER * arrows.length + DURATION;
    const time = still ? end : Math.min(t, end);
    const boil = still ? 1 : Math.floor(t * 2.5) % 4;
    const key = `${time}:${boil}`;
    if (key === this.drawn) return;
    this.drawn = key;

    const dpr = pixelRatio();
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    x.strokeStyle = css(this.palette.graphiteDark);
    arrows.forEach((parts, n) => {
      const progress = clamp((time - START - STAGGER * n) / DURATION);
      parts.forEach((line, i) =>
        drawPencil(x, line, (line.length - 1) * clamp(progress * 2 - i), {
          weight: Math.max(1.2, size * 0.05),
          wobble: size * 0.026,
          boil,
          seed: n * 2 + i,
        }),
      );
    });
    addTooth(x, w, h, boil);
  }
}
