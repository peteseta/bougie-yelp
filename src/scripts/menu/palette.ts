/**
 * Canvas and WebGL can't use CSS variables, so the menu reads its colors from
 * the design tokens in `styles/menu-palette.css` and reads them again whenever
 * the theme changes.
 */
export type RGB = readonly [r: number, g: number, b: number];

const TOKENS = {
  idle: "--ink-idle",
  ink: "--ink",
  graphiteLight: "--graphite-light",
  graphiteDark: "--graphite-dark",
  graphiteSheen: "--graphite-sheen",
  contour: "--contour",
  block1: "--block-1",
  block2: "--block-2",
  block3: "--block-3",
  block4: "--block-4",
  block5: "--block-5",
  skyline1: "--skyline-1",
  skyline2: "--skyline-2",
  skyline3: "--skyline-3",
  rollWhiteRow: "--roll-white-row",
  rollBlackRow: "--roll-black-row",
  rollGrid: "--roll-grid",
  rollKeyWhite: "--roll-key-white",
  rollKeyBlack: "--roll-key-black",
  rollKeyEdge: "--roll-key-edge",
  rollPlayhead: "--roll-playhead",
  rollHand: "--roll-hand",
  rollLit: "--roll-lit",
  noteSoft: "--note-soft",
  noteMid: "--note-mid",
  noteHard: "--note-hard",
  noteVelocity: "--note-velocity",
  limiterTop: "--limiter-top",
  limiterBottom: "--limiter-bottom",
  limiterHousing: "--limiter-housing",
  limiterGrid: "--limiter-grid",
  limiterCeiling: "--limiter-ceiling",
  waveBody: "--wave-body",
  wavePeak: "--wave-peak",
  waveBack: "--wave-back",
  waveRms: "--wave-rms",
  waveCut: "--wave-cut",
  loudness: "--loudness",
  reduction: "--reduction",
  ledOutputOff: "--led-output-off",
  ledOutputLow: "--led-output-low",
  ledOutputHigh: "--led-output-high",
  ledReductionOff: "--led-reduction-off",
  ledLoudnessOff: "--led-loudness-off",
  ledLoudness1: "--led-loudness-1",
  ledLoudness2: "--led-loudness-2",
  ledLoudness3: "--led-loudness-3",
  ledLoudness4: "--led-loudness-4",
  faceLine: "--face-line",
  faceFill: "--face-fill",
  faceStripe: "--face-stripe",
  faceEye: "--face-eye",
  facePupil: "--face-pupil",
  chain: "--chain",
  chainEdge: "--chain-edge",
} as const;

export type Palette = Readonly<Record<keyof typeof TOKENS, RGB>>;

export function readPalette(root: HTMLElement): Palette {
  // Resolving through `color` turns light-dark() into the active theme's value.
  const probe = document.createElement("span");
  probe.hidden = true;
  root.append(probe);
  const style = getComputedStyle(probe);
  const read = (token: string): RGB => {
    probe.style.color = `var(${token})`;
    const [r = 0, g = 0, b = 0] = (style.color.match(/[\d.]+/g) ?? []).map(
      Number,
    );
    return [r, g, b];
  };
  const palette = Object.fromEntries(
    Object.entries(TOKENS).map(([name, token]) => [name, read(token)]),
  ) as Record<keyof typeof TOKENS, RGB>;
  probe.remove();
  return palette;
}

export const mixRgb = (a: RGB, b: RGB, k: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * k),
  Math.round(a[1] + (b[1] - a[1]) * k),
  Math.round(a[2] + (b[2] - a[2]) * k),
];

export const css = ([r, g, b]: RGB, alpha = 1) =>
  alpha === 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${alpha})`;

/** Components from 0 to 1, for shader uniforms. */
export const unit = ([r, g, b]: RGB): RGB => [r / 255, g / 255, b / 255];
