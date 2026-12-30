import { clamp } from "./menu/math";
import { addTooth, drawPencil, type Point } from "./menu/pencil";
import { pixelRatio } from "./menu/shader";

const FRAME = 1000 / 16;

/** Points around a loose circle that overlaps itself, like one drawn by hand. */
export function ring(w: number, h: number, inset = 2): Point[] {
  const steps = 26;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps;
    const angle = -2.2 + k * 2 * Math.PI * 1.12;
    const reach = 1 - 0.1 * k;
    return [
      w / 2 + Math.cos(angle) * (w / 2 - inset) * reach,
      h / 2 + Math.sin(angle) * (h / 2 - inset) * reach,
    ];
  });
}

/**
 * A few pencil strokes beside the text: an arrow, a ring, an underline. They
 * draw themselves once and then stay still. The color is the canvas's own CSS
 * `color`, so it follows the theme.
 */
export class Scribble {
  readonly el = document.createElement("canvas");
  private readonly context = this.el.getContext("2d");
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");
  private lines: Point[][] = [];
  private w = 0;
  private h = 0;
  private progress = 0;
  private boil = 0;
  private raf = 0;

  constructor(private readonly weight = 1.5) {
    this.el.setAttribute("aria-hidden", "true");
  }

  /** Sets what to draw, in pixels from the top left of the canvas. */
  set(w: number, h: number, lines: Point[][]) {
    const dpr = pixelRatio();
    const width = Math.ceil(w * dpr);
    const height = Math.ceil(h * dpr);
    if (this.el.width !== width || this.el.height !== height) {
      this.el.width = width;
      this.el.height = height;
      this.el.style.width = `${w}px`;
      this.el.style.height = `${h}px`;
    }
    this.w = w;
    this.h = h;
    this.lines = lines;
    this.draw();
  }

  /** Draws the strokes one after the other. */
  play(duration: number) {
    this.run(duration, (k) => (this.progress = k));
  }

  /** Goes over the strokes again a few times, to answer the pointer. */
  stir() {
    this.progress = 1;
    this.run(420, () => {});
  }

  /** Shows the whole drawing. With a new `boil` it's a fresh pass. */
  show(boil = this.boil) {
    cancelAnimationFrame(this.raf);
    this.progress = 1;
    this.boil = boil;
    this.draw();
  }

  private run(duration: number, step: (k: number) => void) {
    cancelAnimationFrame(this.raf);
    if (this.still.matches) return this.show();
    const start = performance.now();
    let last = 0;
    const tick = (now: number) => {
      const k = clamp((now - start) / duration);
      if (k < 1) this.raf = requestAnimationFrame(tick);
      if (k < 1 && now - last < FRAME) return;
      last = now;
      step(k);
      this.boil = Math.floor((now - start) / 140) % 4;
      this.draw();
    };
    this.raf = requestAnimationFrame(tick);
  }

  draw() {
    const { context: x, w, h, lines, boil } = this;
    if (!x || !w || !h) return;
    const dpr = pixelRatio();
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    if (!this.progress) return;
    x.strokeStyle = getComputedStyle(this.el).color;
    const total = lines.reduce((sum, line) => sum + line.length, 0);
    let left = total * this.progress;
    lines.forEach((line, seed) => {
      if (left > 0)
        drawPencil(x, line, left, {
          weight: this.weight,
          wobble: this.weight * 0.45,
          boil,
          seed,
        });
      left -= line.length;
    });
    addTooth(x, w, h, boil);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.el.remove();
  }
}
