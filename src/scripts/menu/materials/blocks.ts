import { clamp, noise1, pick, rng } from "../math";
import { css, unit, type Palette } from "../palette";
import { Shader } from "../shader";
import { distanceTransform } from "../text-field";
import type { FrameState } from "../types";
import { CanvasMaterial } from "./canvas-material";

/*
 * The word is stacked from squares, from the ground up, starting under the
 * pointer, and a skyline rises near the pointer. Pen lines keep spreading out
 * from whatever has been built so far, like contours on a map.
 */
const CONTOURS = `
uniform vec2 uFrom;
uniform float uGo;
uniform vec3 uInk;

void main() {
  vec2 q = uv * uRes;
  float e = uEm, pen = max(.5, e * .0066);
  vec2 b = (vec2(vn(q / e * 3. + uSeed * 5.), vn(q / e * 3. + uSeed * 5. + 40.)) - .5) * e * .034
         + (vec2(vn(q / e * 11. + uSeed * 3.), vn(q / e * 11. + uSeed * 3. + 9.)) - .5) * e * .010;
  float raw = sd(q + b);
  float dd = raw + (fbm(q / e * 1.7 + 20.) - .5) * e * .19 * smoothstep(e * .03, e * .22, raw);
  float on = smoothstep(uGo, uGo - e * .4,
    length((q - uFrom) * vec2(1., 1.3)) + (fbm(q / e * 2.) - .5) * e * .7);

  // One line hugs the blocks. The rest are always on their way out.
  float ink = smoothstep(pen + .5, pen - .5, abs(raw - e * .034)) * (.70 + .3 * vn(q / e * 9.));
  float ph = uT * .42, k0 = floor(ph), fr = ph - k0;
  for (int i = 0; i < 5; i++) {
    float f = float(i) + fr, id = float(i) - k0, r = e * (.040 + .060 * f + .0055 * f * f);
    float br = smoothstep(.32, .45, vn(q / e * 1.9 + mod(id, 37.) * 13.7));
    float al = smoothstep(.15, .9, f) * smoothstep(5., 2.6, f) * .62;
    ink = max(ink, smoothstep(pen * .72 + .5, pen * .72 - .5, abs(dd - r)) * br * al);
  }
  float a = ink * on;
  o = vec4(uInk * a, a);
}`;

/** Resolution of the distance grid, in samples per block. */
const SAMPLES = 3;
const FAR = 1e20;

interface Block {
  x: number;
  y: number;
  /** Random value per block, for its color. */
  k: number;
}

interface WordBlock extends Block {
  row: number;
}

interface SkylineBlock extends Block {
  /** Height above the word, in blocks. */
  up: number;
  height: number;
}

export class Blocks extends CanvasMaterial {
  private readonly contours = new Shader(CONTOURS);
  private size = 0;
  private word: WordBlock[] = [];
  private skyline: SkylineBlock[] = [];
  private from: [x: number, y: number] | null = null;
  private gridW = 0;
  private gridH = 0;
  private gridKey = "";
  private colors!: { word: string[]; skyline: string[] };

  constructor(palette: Palette) {
    super(palette);
    this.setPalette(palette);
  }

  setPalette(palette: Palette) {
    super.setPalette(palette);
    this.contours.set("uInk", ...unit(palette.contour));
    this.colors = {
      word: [
        palette.block1,
        palette.block2,
        palette.block3,
        palette.block4,
        palette.block5,
      ].map((color) => css(color)),
      skyline: [palette.skyline1, palette.skyline2, palette.skyline3].map(
        (color) => css(color),
      ),
    };
  }

  protected prepare() {
    const { g, field } = this;
    const size = (this.size = g.em * 0.0585);
    const random = rng(9);
    this.word = [];
    this.skyline = [];
    this.gridKey = "";
    this.from = null;

    // The grid runs past the canvas on every side.
    const left = g.pad - size * Math.ceil(g.pad / size);
    const first = Math.ceil(g.pad / size) - 5;
    const columns = Math.ceil((g.w - 2 * g.pad) / size) + 10;
    g.lines.forEach((_, line) => {
      const ground = g.base + line * g.lh;
      for (let i = first; i < first + columns; i++) {
        const x = left + (i + 0.5) * size;
        let top: number | null = null;
        for (let row = -4; row < 14; row++) {
          const y = ground - (row + 0.5) * size;
          if (field.at(x, y) >= size * 0.06) continue;
          this.word.push({ row, x, y, k: random() });
          top = row;
        }
        if (top === null) continue;
        for (let row = top + 1; row < top + 5; row++)
          this.skyline.push({
            x,
            y: ground - (row + 0.5) * size,
            up: row - top,
            k: random(),
            height: noise1(i * 0.55, 3),
          });
      }
    });

    if (this.contours.failed) return;
    this.contours.layout(g, field);
    this.gridW = Math.ceil((g.w / size) * SAMPLES);
    this.gridH = Math.ceil((g.h / size) * SAMPLES);
  }

  /** Distance to the nearest of the blocks that are standing right now. */
  private measure(standing: Block[], key: string) {
    if (key === this.gridKey) return;
    this.gridKey = key;
    const { gridW, gridH, size } = this;
    const scale = SAMPLES / size;
    const grid = new Float64Array(gridW * gridH).fill(FAR);
    for (const block of standing) {
      const x0 = Math.round((block.x - size / 2) * scale);
      const y0 = Math.round((block.y - size / 2) * scale);
      for (let y = Math.max(0, y0); y < Math.min(gridH, y0 + SAMPLES); y++)
        for (let x = Math.max(0, x0); x < Math.min(gridW, x0 + SAMPLES); x++)
          grid[y * gridW + x] = 0;
    }
    distanceTransform(grid, gridW, gridH);
    const field = Float32Array.from(grid, (d) =>
      d > 1e9 ? 999 : (Math.sqrt(d) - 0.5) / scale,
    );
    this.contours.setField(field, gridW, gridH);
  }

  draw(s: FrameState) {
    const x = this.clear();
    const { g, size, contours, colors } = this;
    const e = g.em;
    const beat = Math.floor(s.t * 6);
    const standing: Block[] = [];
    const squares: [x: number, y: number, scale: number, color: string][] = [];
    if (s.t === 0 || !this.from)
      this.from = [s.mx, clamp(s.my, g.pad, g.h - g.pad)];
    const [fromX, fromY] = this.from;

    for (const block of this.word) {
      const wait =
        (Math.abs(block.x - fromX) / g.w) * 0.55 + (block.row + 4) * 0.032;
      const age = s.still ? 9 : (s.t - wait) * 12;
      if (age < 0) continue;
      const landed = age >= 1;
      if (landed) standing.push(block);
      const near =
        s.moved && Math.hypot(block.x - s.px, block.y - s.py) < e * 0.42;
      squares.push([
        block.x,
        block.y - (landed ? 0 : size * 1.4),
        landed ? (age < 2 ? 1.18 : 1) : 0.7,
        pick(colors.word, near ? noise1(beat * 1.7 + block.k * 90) : block.k),
      ]);
    }

    let skylineKey = 0;
    if (!s.still && s.t > 0.9) {
      const peak = s.mx;
      this.skyline.forEach((block, i) => {
        const spread = Math.exp(-(((block.x - peak) / (e * 0.62)) ** 2));
        // It sinks back into the ground as the drawing comes to rest.
        const height = 3.6 * s.rate * spread * (0.45 + 0.75 * block.height);
        if (block.up > height) return;
        standing.push(block);
        skylineKey = (skylineKey * 31 + i) % 1e9;
        squares.push([
          block.x,
          block.y,
          block.up + 1 > height ? 0.8 : 1,
          pick(colors.skyline, block.k),
        ]);
      });
    }

    if (!contours.failed && standing.length) {
      this.measure(standing, `${standing.length}:${skylineKey}`);
      contours.set("uFrom", fromX, fromY);
      contours.set("uGo", s.still ? 1e5 : Math.max(0, s.t - 0.12) * g.w * 1.25);
      contours.set("uT", s.still ? 0.4 : s.t);
      contours.set("uSeed", s.boil % 5);
      contours.draw();
      x.drawImage(contours.el, 0, 0, g.w, g.h);
    }

    const width = size - Math.max(1, size * 0.16);
    for (const [cx, cy, scale, color] of squares) {
      const w = width * scale;
      x.fillStyle = color;
      x.fillRect(cx - w / 2, cy - w / 2, w, w);
    }
  }

  textOpacity(s: FrameState) {
    return s.still ? 0 : clamp(1 - s.t / 0.3) * 0.35;
  }

  dispose() {
    this.contours.dispose();
  }
}
