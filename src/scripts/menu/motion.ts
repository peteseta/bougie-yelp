import type { Geometry } from "./types";

/** Drawings redraw this often, like pencil animation. In milliseconds. */
export const FRAME = 1000 / 16;

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

/** Touch screens have nothing to hover with. */
export const noHover = matchMedia("(hover: none)");

interface Point {
  x: number;
  y: number;
}

/*
 * How a drawing slows to a stop and gets going again. Its clock is pulled along
 * by a spring, so the speed never jumps, even when the pointer comes back
 * halfway through. `frequency` is how hard the spring pulls. With `damping`
 * under 1 it runs slightly past full speed before it settles.
 */
const SPEED_UP = { frequency: 8, damping: 0.62 };
const SLOW_DOWN = { frequency: 2.3, damping: 1 };
const SPRING_STEP = 0.008;
/** Slower than this counts as stopped. */
const STOPPED = 0.012;
/** The speed for finishing a gesture, such as a blink. */
const FINISHING = 0.35;

/** Seconds the light takes to reach the pointer, and to drift off again. */
const ARRIVE = 0.09;
const DEPART = 0.5;

export class Motion {
  /** Speed of the drawing's clock: 1 is full speed, 0 is at rest. */
  rate = 1;
  private velocity = 0;
  /** 1 when the light is on the pointer, 0 when it drifts by itself. */
  private presence = 0;
  private last: Point = { x: 0, y: 0 };

  /** Starts at full speed, with the light already on the pointer. */
  reset(pointer: Point | null) {
    this.rate = 1;
    this.velocity = 0;
    this.presence = pointer ? 1 : 0;
  }

  /** Moves the speed along by `dt` real seconds, and returns it. */
  step(running: boolean, busy: boolean, dt: number): number {
    const target = running ? 1 : busy ? FINISHING : 0;
    const { frequency, damping } = running ? SPEED_UP : SLOW_DOWN;
    const steps = Math.ceil(dt / SPRING_STEP);
    for (let i = 0; i < steps; i++) {
      const pull = frequency * frequency * (target - this.rate);
      const drag = 2 * damping * frequency * this.velocity;
      this.velocity += ((pull - drag) * dt) / steps;
      this.rate += (this.velocity * dt) / steps;
    }
    if (target === 0 && this.rate < STOPPED) this.rate = this.velocity = 0;
    return this.rate;
  }

  /** Where the light is. Without a pointer it drifts slowly over the word. */
  light(pointer: Point | null, g: Geometry, t: number, dt: number): Point {
    if (pointer) this.last = pointer;
    const goal = pointer ? 1 : 0;
    this.presence +=
      (goal - this.presence) * (1 - Math.exp(-dt / (goal ? ARRIVE : DEPART)));
    const x = g.w * (0.5 + 0.38 * Math.sin(t * 0.9 - 1.1));
    const y = g.h * (0.42 + 0.12 * Math.cos(t * 0.7));
    return {
      x: x + (this.last.x - x) * this.presence,
      y: y + (this.last.y - y) * this.presence,
    };
  }
}
