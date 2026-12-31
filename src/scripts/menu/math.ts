export const clamp = (x: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, x));

export const lerp = (from: number, to: number, k: number) =>
  from + (to - from) * k;

/** Overshoots slightly before settling. */
export const easeOutBack = (x: number) =>
  1 + 2.1 * (x - 1) ** 3 + 1.1 * (x - 1) ** 2;

export const easeInOut = (x: number) =>
  x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;

/** The same with softer turns. */
export const easeInOutSoft = (x: number) =>
  x < 0.5 ? 2 * x ** 2 : 1 - (-2 * x + 2) ** 2 / 2;

/** Sets off softly, and then takes most of the time to settle, like a spring. */
export const easeSettle = (x: number) => {
  const spring = (k: number) => 1 - (1 + 7.5 * k) * Math.exp(-7.5 * k);
  return spring(x) / spring(1);
};

/** Seeded random numbers (mulberry32), so every visit draws the same marks. */
export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth one-dimensional value noise in the range 0 to 1. */
export function noise1(x: number, seed = 0): number {
  const hash = (n: number) => {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
}

export const pick = <T>(list: readonly T[], r: number): T =>
  list[Math.floor(r * list.length) % list.length];
