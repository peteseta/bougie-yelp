import { clamp, easeInOut } from "../math";
import { css } from "../palette";
import { smoothLine, type Point } from "../pencil";
import type { FrameState } from "../types";
import { CanvasMaterial } from "./canvas-material";

/*
 * Letters made of chain. Each letter is a few lines down the middle of its
 * strokes, hung with links that alternate between facing us and edge on. They
 * sit on springs, so they swing when the pointer brushes past.
 */

interface Letter {
  /** From the middle of the first stroke to the middle of the last, in ems. */
  width: number;
  /**
   * Room to the left and right, in ems. Straight sides need the most, and open
   * or round ones less, because their shape already leaves some.
   */
  space?: readonly [left: number, right: number];
  lines: Point[][];
}

/**
 * In ems, from the left stroke and up from the baseline. Links stick out past
 * these lines: furthest where a line ends upright, less where it lies flat. So
 * the numbers differ slightly to make the letters look level.
 */
const LETTERS: Record<string, Letter> = {
  l: {
    width: 0.09,
    space: [0.036, 0.03],
    lines: [
      [
        [0, 0.677],
        [0, 0.5],
        [0, 0.32],
        [0.002, 0.2],
        [0.025, 0.105],
        [0.09, 0.06],
      ],
    ],
  },
  i: {
    width: 0,
    lines: [
      [
        [0, 0.457],
        [0, 0.083],
      ],
      [[0, 0.7]],
    ],
  },
  n: {
    width: 0.31,
    lines: [
      [
        [0, 0.457],
        [0, 0.083],
      ],
      [
        [0.06, 0.38],
        [0.13, 0.465],
        [0.22, 0.475],
        [0.3, 0.4],
        [0.31, 0.27],
        [0.31, 0.083],
      ],
    ],
  },
  k: {
    width: 0.26,
    space: [0.036, 0.018],
    lines: [
      [
        [0, 0.677],
        [0, 0.083],
      ],
      [
        [0.25, 0.46],
        [0.08, 0.275],
        [0.08, 0.275],
        [0.27, 0.08],
      ],
    ],
  },
  // Rounds dip past the lines that straight letters stand on, or they look as if
  // they float. The lower curve is the larger one, so that the letter sits.
  s: {
    width: 0.285,
    space: [0.018, 0.05],
    lines: [
      [
        [0.255, 0.42],
        [0.2, 0.472],
        [0.13, 0.488],
        [0.06, 0.462],
        [0.025, 0.395],
        [0.06, 0.325],
        [0.14, 0.28],
        [0.23, 0.235],
        [0.285, 0.16],
        [0.25, 0.075],
        [0.16, 0.035],
        [0.095, 0.04],
        [0.04, 0.085],
      ],
    ],
  },
};

/** Chain letters are thin, so they are larger than the typeface. */
const SCALE = 1.18;
/** Sizes in ems. */
const PITCH = 0.082;
const LINK_LENGTH = 0.135;
const LINK_WIDTH = 0.098;
const WIRE = 0.031;
const REACH = 0.5;
/** Room beside a straight stroke, not counting the links themselves. */
const STRAIGHT = [0.036, 0.036] as const;

interface Link {
  homeX: number;
  homeY: number;
  /** Distance from home, and speed. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** When the link drops into place, in seconds. */
  order: number;
}

/** Evenly spaced points along a line, including both ends. */
function along(line: Point[], pitch: number): Point[] {
  const lengths = line
    .slice(1)
    .map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  // An odd number, so that both ends are links that face us.
  const count = Math.max(1, 2 * Math.round(total / pitch / 2));
  const points: Point[] = [];
  if (total < pitch) return [line[0]];
  for (let n = 0; n <= count; n++) {
    let left = (total * n) / count;
    let i = 0;
    while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
    const k = clamp(left / lengths[i]);
    points.push([
      line[i][0] + (line[i + 1][0] - line[i][0]) * k,
      line[i][1] + (line[i + 1][1] - line[i][1]) * k,
    ]);
  }
  return points;
}

export class Chain extends CanvasMaterial {
  private chains: Link[][] = [];
  private em = 0;

  protected prepare() {
    const { g } = this;
    const em = (this.em = g.em * SCALE);
    const edge = (LINK_WIDTH + WIRE) / 2;
    let left = edge;
    this.chains = [...g.lines.join("")].flatMap((character, n) => {
      const letter = LETTERS[character];
      if (!letter) return [];
      const [before, after] = letter.space ?? STRAIGHT;
      const start = n ? left + before : left;
      left = start + letter.width + 2 * edge + after;
      return letter.lines.map((line) =>
        along(smoothLine(line, 0.01), PITCH).map(([x, y], i) => ({
          homeX: g.pad + (start + x) * em,
          homeY: g.base - y * em,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          order: n * 0.09 + i * 0.022,
        })),
      );
    });
  }

  draw(s: FrameState) {
    if (!s.still) {
      const steps = Math.max(1, Math.round(s.real / 0.012));
      for (let i = 0; i < steps; i++) this.swing(s, s.real / steps);
    }
    const context = this.clear();
    context.lineCap = "round";
    for (const chain of this.chains) this.drawChain(context, chain, s);
  }

  /** The links swing in real time, so they always settle. */
  isMoving() {
    return this.chains.some((chain) =>
      chain.some(
        ({ x, y, vx, vy }) => Math.hypot(x, y) > 0.2 || Math.hypot(vx, vy) > 2,
      ),
    );
  }

  private swing(s: FrameState, dt: number) {
    const { em } = this;
    const reach = em * REACH;
    for (const chain of this.chains)
      chain.forEach((link, i) => {
        const before = chain[i - 1] ?? link;
        const after = chain[i + 1] ?? link;
        let ax = -70 * link.x - 5 * link.vx;
        let ay = -70 * link.y - 5 * link.vy;
        ax += 260 * ((before.x + after.x) / 2 - link.x);
        ay += 260 * ((before.y + after.y) / 2 - link.y);
        if (s.moved) {
          const dx = link.homeX + link.x - s.px;
          const dy = link.homeY + link.y - s.py;
          const distance = Math.hypot(dx, dy) || 1;
          const push = clamp(1 - distance / reach) ** 2 * em * 60;
          ax += (dx / distance) * push;
          ay += (dy / distance) * push;
        }
        link.vx += ax * dt;
        link.vy += ay * dt;
      });
    for (const chain of this.chains)
      for (const link of chain) {
        link.x += link.vx * dt;
        link.y += link.vy * dt;
      }
  }

  private drawChain(
    context: CanvasRenderingContext2D,
    chain: Link[],
    s: FrameState,
  ) {
    const { em } = this;
    const at = (link: Link): Point => {
      const landed = s.still ? 1 : clamp((s.t - link.order) / 0.3);
      const drop = (1 - easeInOut(landed)) * em * 0.35;
      return [link.homeX + link.x, link.homeY + link.y - drop];
    };
    const wire = Math.max(1.2, em * WIRE);
    const shown = (link: Link) =>
      s.still ? 1 : clamp((s.t - link.order) / 0.12);

    const drawLink = (i: number) => {
      const link = chain[i];
      const [x, y] = at(link);
      const [x0, y0] = at(chain[i - 1] ?? link);
      const [x1, y1] = at(chain[i + 1] ?? link);
      const angle = chain.length > 1 ? Math.atan2(y1 - y0, x1 - x0) : 0;
      const facing = i % 2 === 0;
      const length = em * (facing ? LINK_LENGTH : LINK_LENGTH * 0.82);
      const width = chain.length > 1 ? em * LINK_WIDTH : length;
      context.save();
      context.globalAlpha = shown(link);
      context.translate(x, y);
      context.rotate(angle);
      context.beginPath();
      if (facing) context.roundRect(-length / 2, -width / 2, length, width, em);
      else {
        context.moveTo(-length / 2 + wire, 0);
        context.lineTo(length / 2 - wire, 0);
      }
      // A gap around the links on top keeps them apart from the ones below.
      if (!facing) {
        context.globalCompositeOperation = "destination-out";
        context.lineWidth = wire * 2.6;
        context.stroke();
        context.globalCompositeOperation = "source-over";
      }
      context.lineWidth = facing ? wire : wire * 1.35;
      context.strokeStyle = css(
        facing ? this.palette.chain : this.palette.chainEdge,
      );
      context.stroke();
      context.restore();
    };
    for (let i = 0; i < chain.length; i += 2) drawLink(i);
    for (let i = 1; i < chain.length; i += 2) drawLink(i);
  }
}
