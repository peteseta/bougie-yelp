import { clamp, rng } from "../math";
import { unit, type Palette } from "../palette";
import { Shader } from "../shader";
import {
  createCanvas,
  createTextField,
  letterBoxes,
  type LetterBox,
  type TextField,
} from "../text-field";
import type { FrameState, Geometry, Material } from "../types";

/*
 * Pencil. The scribbles are drawn in 2D, letter by letter, into two textures:
 * how much graphite there is, and which way each stroke runs. The shader adds
 * paper tooth, three unsteady outlines, and a sheen that depends on the
 * direction of the stroke, so the marks flash as the light (the pointer)
 * passes over them.
 */
const FRAGMENT = `
uniform sampler2D uAmt, uDir;
uniform float uGo, uShine;
uniform vec3 uLight, uDark, uSheen;

void main() {
  vec2 q = uv * uRes;
  float e = uEm;
  vec4 A = texture(uAmt, uv);
  vec3 D = texture(uDir, uv).rgb;
  float amt = A.r;
  vec2 dir = D.rg * 2. - 1.;

  // Outlines: the same contour, traced three times by an unsteady hand.
  for (int i = 0; i < 3; i++) {
    float k = float(i) * 7.3 + uSeed * 3.1;
    vec2 w = (vec2(vn(q / e * 3.4 + k), vn(q / e * 3.4 + k + 40.)) - .5) * e * .082
           + (vec2(vn(q / e * 13. + k), vn(q / e * 13. + k + 9.)) - .5) * e * .014;
    float d = sd(q + w), wd = e * (.0035 + .0095 * pow(vn(q / e * 4. + k), 1.6));
    float l = smoothstep(wd + .9, wd - .5, abs(d + e * .006)) * (.5 + .6 * vn(q / e * 7. - k));
    l *= smoothstep(0., .12, uGo * 1.35 - q.x / uRes.x - float(i) * .06);
    vec2 g = vec2(
      sd(q + w + vec2(1.5, 0)) - sd(q + w - vec2(1.5, 0)),
      sd(q + w + vec2(0, 1.5)) - sd(q + w - vec2(0, 1.5)));
    if (l > amt * .7) dir = normalize(vec2(-g.y, g.x) + 1e-4);
    amt = amt + l * (1. - amt * .6);
  }

  // Paper tooth: graphite only catches on the high points.
  float tooth = vn(q * 1.05) * .55 + vn(q * 2.3 + 9.) * .45;
  float cov = smoothstep(tooth - .30, tooth + .30, amt * 1.16) * smoothstep(.03, .2, amt);
  float smudge = smoothstep(e * .16, -e * .05, sd(q)) * fbm(q / e * 5. + uSeed) * .16 * uGo;

  vec3 L = normalize(vec3(uM - q, e * 1.15)), H = normalize(L + vec3(0, 0, 1));
  float th = dot(normalize(vec3(dir, .0001)), H);
  float sheen = pow(max(0., 1. - th * th), 42.) * smoothstep(e * 3.4, e * .2, length(uM - q));
  float flake = .45 + .85 * vn(q * 1.6 + D.b * 50.);

  vec3 c = mix(uLight, uDark, smoothstep(.35, 1.3, amt));
  c += uSheen * sheen * flake * smoothstep(.25, .8, amt) * .95 * uShine;
  float a = max(cov * .97, smudge);
  o = vec4(min(c, 1.) * a, a);
}`;

type Point = readonly [x: number, y: number];

interface Stroke {
  p: Point;
  q: Point;
  width: number;
  alpha: number;
  /** When the stroke is drawn, in seconds. */
  order: number;
  /** Random value per stroke, for the sheen. */
  z: number;
  bend: number;
}

/** The three passes of shading: angle, gap, line width, opacity. */
const PASSES = [
  [-58, 0.038, 0.024, 0.74],
  [-20, 0.075, 0.018, 0.5],
  [-74, 0.16, 0.034, 0.8],
] as const;
const VARIANTS = 4;
const TEXTURE_SCALE = 1.6;

export class Graphite implements Material {
  readonly everyFrame = false;
  readonly isText = false;
  private readonly shader = new Shader(FRAGMENT);
  private readonly amount = createCanvas();
  private readonly direction = createCanvas();
  private g!: Geometry;
  private field!: TextField;
  private variants: Stroke[][] = [];
  private drawn = "";

  constructor(palette: Palette) {
    this.setPalette(palette);
  }

  get el() {
    return this.shader.el;
  }

  get failed() {
    return this.shader.failed;
  }

  setPalette(palette: Palette) {
    if (this.failed) return;
    this.shader.set("uLight", ...unit(palette.graphiteLight));
    this.shader.set("uDark", ...unit(palette.graphiteDark));
    this.shader.set("uSheen", ...unit(palette.graphiteSheen));
  }

  layout(g: Geometry) {
    this.g = g;
    this.field = createTextField(g);
    this.shader.layout(g, this.field);
    const boxes = letterBoxes(g);
    this.variants = Array.from({ length: VARIANTS }, (_, i) =>
      this.scribble(i + 1, boxes),
    );
    for (const { canvas } of [this.amount, this.direction]) {
      canvas.width = Math.round(g.w * TEXTURE_SCALE);
      canvas.height = Math.round(g.h * TEXTURE_SCALE);
    }
    this.drawn = "";
  }

  private scribble(seed: number, boxes: LetterBox[]): Stroke[] {
    const { g, field } = this;
    const random = rng(seed * 977);
    const e = g.em;
    const reach = e * 0.72;
    const strokes: Stroke[] = [];

    boxes.forEach((box, n) => {
      const cx = (box.x0 + box.x1) / 2;
      const cy = g.base + box.line * g.lh - e * 0.28;
      for (const [degrees, gap, weight, opacity] of PASSES) {
        const angle = ((degrees + (random() - 0.5) * 26) * Math.PI) / 180;
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const delay = degrees > -40 ? 0.22 : degrees < -70 ? 0.34 : 0;
        let flip = false;
        let previousEnds: Point[] = [];

        for (
          let k = -reach;
          k < reach;
          k += e * gap * (0.6 + 0.85 * random())
        ) {
          const skew = (random() - 0.5) * 0.16;
          const vx = Math.cos(angle + skew);
          const vy = Math.sin(angle + skew);
          const ox = cx - uy * k;
          const oy = cy + ux * k;

          // The parts of this line that fall inside the letter.
          const runs: [number, number][] = [];
          let from: number | null = null;
          for (let s = -reach; s <= reach; s += 1.5) {
            const x = ox + vx * s;
            const y = oy + vy * s;
            const inside =
              x > box.x0 - 1 && x < box.x1 + 1 && field.at(x, y) < 0;
            if (inside && from === null) from = s;
            if (!inside && from !== null) {
              if (s - from > 3) runs.push([from, s]);
              from = null;
            }
          }

          const ends: Point[] = [];
          for (const [s0, s1] of runs) {
            const overshoot = () =>
              e *
              (random() < 0.17
                ? 0.04 + 0.09 * random()
                : -0.01 + 0.035 * random());
            const a = s0 - overshoot();
            let p: Point = [ox + vx * a, oy + vy * a];
            const b = s1 + overshoot();
            let q: Point = [ox + vx * b, oy + vy * b];
            if (flip) [p, q] = [q, p];

            const order = n * 0.05 + ((k + reach) / (2 * reach)) * 0.42 + delay;
            const width = e * weight * (0.65 + 0.8 * random());
            const alpha = opacity * (0.6 + 0.6 * random());

            // Joining to the nearest end of the previous line is what makes it
            // read as one scribble.
            const join = previousEnds.find(
              (end) => Math.hypot(end[0] - p[0], end[1] - p[1]) < e * 0.15,
            );
            if (join)
              strokes.push({
                p: join,
                q: p,
                width: width * 0.8,
                alpha: alpha * 0.8,
                order,
                z: random(),
                bend: 0,
              });
            strokes.push({
              p,
              q,
              width,
              alpha,
              order,
              z: random(),
              bend: (random() - 0.5) * e * 0.03,
            });
            ends.push(q);
          }
          previousEnds = ends;
          flip = !flip;
        }
      }
    });
    return strokes;
  }

  draw(s: FrameState) {
    const progress = s.still ? 9 : s.t * 1.05;
    const strokes = this.variants[s.boil % VARIANTS].filter(
      (stroke) => stroke.order < progress,
    );
    const key = `${s.boil}:${strokes.length}`;
    if (key !== this.drawn) {
      this.drawn = key;
      this.paint(strokes);
    }
    this.shader.set("uM", s.mx, s.my);
    this.shader.set("uSeed", s.boil % VARIANTS);
    this.shader.set("uGo", clamp(progress / 0.8));
    // The shine belongs to the moving light, so at rest it is plain pencil.
    this.shader.set("uShine", s.rate);
    this.shader.draw();
  }

  /** These two canvases are data for the shader, so their colors aren't themed. */
  private paint(strokes: Stroke[]) {
    const amount = this.amount.context;
    const direction = this.direction.context;
    const scale = this.amount.canvas.width / this.g.w;
    const reset = (x: CanvasRenderingContext2D, fill: string) => {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalAlpha = 1;
      x.fillStyle = fill;
      x.fillRect(0, 0, x.canvas.width, x.canvas.height);
      x.setTransform(scale, 0, 0, scale, 0, 0);
      x.lineCap = "round";
    };
    reset(amount, "black");
    reset(direction, "rgb(128 128 128)");
    amount.strokeStyle = "white";

    for (const { p, q, width, alpha, z, bend } of strokes) {
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const length = Math.hypot(dx, dy) || 1;
      const mx = (p[0] + q[0]) / 2 - (dy / length) * bend;
      const my = (p[1] + q[1]) / 2 + (dx / length) * bend;
      const line = (x: CanvasRenderingContext2D) => {
        x.beginPath();
        x.moveTo(p[0], p[1]);
        x.quadraticCurveTo(mx, my, q[0], q[1]);
        x.stroke();
      };
      amount.globalAlpha = Math.min(1, alpha);
      amount.lineWidth = width;
      line(amount);
      const r = Math.floor((dx / length) * 127 + 128);
      const g = Math.floor((dy / length) * 127 + 128);
      direction.strokeStyle = `rgb(${r} ${g} ${Math.floor(z * 255)})`;
      direction.lineWidth = width * 1.15;
      line(direction);
    }
    this.shader.setImage("uAmt", this.amount.canvas);
    this.shader.setImage("uDir", this.direction.canvas);
  }

  textOpacity(s: FrameState) {
    return s.still ? 0 : clamp(1 - s.t / 0.5) * 0.8;
  }

  isBusy() {
    return false;
  }

  dispose() {
    this.shader.dispose();
  }
}
