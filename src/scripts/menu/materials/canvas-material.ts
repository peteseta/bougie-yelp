import { clamp } from "../math";
import type { Palette } from "../palette";
import { pixelRatio } from "../shader";
import { createCanvas, createTextField, type TextField } from "../text-field";
import type { FrameState, Geometry, Material } from "../types";

/** Shared setup for the materials that draw on a 2D canvas. */
export abstract class CanvasMaterial implements Material {
  readonly el: HTMLCanvasElement;
  readonly failed: boolean = false;
  readonly everyFrame: boolean = false;
  readonly isText = false;
  protected readonly context: CanvasRenderingContext2D;
  protected g!: Geometry;
  protected field!: TextField;
  private dpr = 1;

  constructor(protected palette: Palette) {
    const { canvas, context } = createCanvas();
    this.el = canvas;
    this.context = context;
  }

  layout(g: Geometry) {
    this.g = g;
    this.dpr = pixelRatio();
    this.el.width = Math.round(g.w * this.dpr);
    this.el.height = Math.round(g.h * this.dpr);
    if (g.lines.length) this.field = createTextField(g);
    this.prepare();
  }

  /** Works out everything that only depends on the size. */
  protected abstract prepare(): void;
  abstract draw(s: FrameState): void;

  protected clear(): CanvasRenderingContext2D {
    const { context, dpr, g } = this;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.globalAlpha = 1;
    context.clearRect(0, 0, g.w, g.h);
    return context;
  }

  textOpacity(s: FrameState) {
    return s.still ? 0 : clamp(1 - s.t / 0.2) * 0.3;
  }

  setPalette(palette: Palette) {
    this.palette = palette;
  }

  dispose() {}
}
