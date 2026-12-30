import { clamp, noise1, rng } from "./math";
import { css, type Palette } from "./palette";
import { pixelRatio } from "./shader";

type Point = readonly [x: number, y: number];

/**
 * The hand-drawn arrow from "blog" to the featured title: loose pencil passes,
 * redrawn at the same slow rate as the word itself.
 */
export class FeaturedArrow {
  private readonly context: CanvasRenderingContext2D | null;
  private w = 0;
  private h = 0;
  private size = 0;
  private lines: Point[][] = [];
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

  /** `size` is the height of a resting menu word, `fontSize` the title's. */
  layout(size: number, fontSize: number) {
    this.size = size;
    this.w = size * 1.1;
    this.h = size * 0.95;
    const dpr = pixelRatio();
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    Object.assign(this.canvas.style, {
      width: `${this.w}px`,
      height: `${this.h}px`,
      top: `${-size * 0.32}px`,
    });

    const x0 = size * 0.16;
    const y0 = size * 0.04;
    const x1 = size * 0.76;
    const y1 = size * 0.32 + fontSize * 0.7;
    const corner = Math.min(size * 0.34, y1 - y0);
    const head = size * 0.21;
    const shaft: Point[] = [];
    for (let i = 0; i <= 5; i++)
      shaft.push([x0, y0 + ((y1 - corner - y0) * i) / 5]);
    for (let i = 1; i <= 9; i++) {
      const angle = ((i / 9) * Math.PI) / 2;
      shaft.push([
        x0 + corner - Math.cos(angle) * corner,
        y1 - corner + Math.sin(angle) * corner,
      ]);
    }
    for (let i = 1; i <= 5; i++)
      shaft.push([x0 + corner + ((x1 - x0 - corner) * i) / 5, y1]);
    this.lines = [
      shaft,
      [
        [x1 - head, y1 - head * 0.95],
        [x1 - head * 0.45, y1 - head * 0.42],
        [x1, y1],
        [x1 - head * 0.5, y1 + head * 0.4],
        [x1 - head * 1.05, y1 + head * 0.85],
      ],
    ];
    this.drawn = "";
  }

  draw(t: number, still: boolean) {
    const { context: x, w, h, size } = this;
    if (!x) return;
    const progress = still ? 1 : clamp((t - 0.12) / 0.3);
    const boil = still ? 1 : Math.floor(t * 2.5) % 4;
    const key = `${progress}:${boil}`;
    if (key === this.drawn) return;
    this.drawn = key;

    const wobble = size * 0.026;
    const weight = Math.max(1.2, size * 0.05);
    const random = rng(boil + 3);
    const dpr = pixelRatio();
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    x.lineCap = "round";
    x.strokeStyle = css(this.palette.graphiteDark);

    this.lines.forEach((line, n) => {
      const count = (line.length - 1) * clamp(progress * 2 - n);
      for (let pass = 0; pass < 3; pass++) {
        const seed = boil * 7 + pass * 3 + n;
        const at = (i: number): Point => [
          line[i][0] + (noise1(i * 0.55, seed) - 0.5) * 2 * wobble,
          line[i][1] + (noise1(i * 0.55 + 20, seed) - 0.5) * 2 * wobble,
        ];
        for (let i = 0; i < count; i++) {
          x.globalAlpha = 0.45 + 0.4 * noise1(i * 0.8, pass + boil);
          x.lineWidth = weight * (0.6 + 0.7 * noise1(i * 0.5 + 5, pass + boil));
          x.beginPath();
          x.moveTo(...at(i));
          x.lineTo(...at(i + 1));
          x.stroke();
        }
      }
    });

    // Paper tooth: small gaps in the pencil.
    x.globalCompositeOperation = "destination-out";
    x.globalAlpha = 0.5;
    for (let i = 0; i < w * h * 0.32; i++)
      x.fillRect(random() * w, random() * h, 0.7, 0.7);
    x.globalCompositeOperation = "source-over";
    x.globalAlpha = 1;
  }
}
