import { clamp, lerp } from "../math";
import { css, mixRgb, type Palette, type RGB } from "../palette";
import type { TextField } from "../text-field";
import type { FrameState } from "../types";
import {
  FLOOR,
  LimiterSignal,
  type Notes,
  type Sample,
} from "./limiter-signal";

/*
 * Letters as the waveform in a limiter. The sound scrolls in from the right,
 * and the letters bristle where it is loud. Whatever goes over the ceiling is
 * cut off, and the red line shows by how much. The pointer pulls the ceiling
 * down. Its colors are the same in both themes, like the plugin it is based on.
 */

/** Width of the meters, in em. */
export const METERS = 0.72;
/** Where the ceiling rests, in em from the top. Just enough to see the line. */
export const CEILING = 0.02;
/** The lowest the pointer can put it, as a share of the height. */
const LOWEST = 0.56;
/** The most gain reduction that fits on the display, in dB. */
const RANGE = 14;
const LINES = [-3, -6, -12, -18, -24];
/** Where the curves between the meters start and end, down the height. */
const BRIDGES = [
  [0.2, 0.14],
  [0.45, 0.36],
  [0.7, 0.65],
  [0.88, 0.86],
];

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** One upright sliver of the letters. */
interface Column {
  x: number;
  /** Its place as a share of the width. */
  u: number;
  /** The parts of it that are inside a letter. */
  spans: [from: number, to: number][];
}

const toShare = (db: number) => (db - FLOOR) / -FLOOR;
const reductionShare = (db: number) => clamp(db / RANGE) ** 0.82;

export class Limiter {
  private em = 0;
  private box: Box = { left: 0, right: 0, top: 0, bottom: 0 };
  private columns: Column[] = [];
  private columnWidth = 0;
  private signal = new LimiterSignal();
  /** Where the ceiling is, as a share of the height. */
  private ceiling = 0;
  private restingCeiling = 0;
  private inspectX = 0;
  private inspecting = 0;

  /** The meters go to the right of the box. */
  layout(em: number, field: Pick<TextField, "at">, box: Box) {
    this.em = em;
    this.box = box;
    const { left, right, top, bottom } = box;
    const step = Math.max(1.25, em * 0.0175);
    const stepY = Math.max(0.5, em * 0.008);
    this.columnWidth = step + 0.15;
    this.columns = [];
    for (let x = left; x <= right; x += step) {
      const spans: Column["spans"] = [];
      let from: number | null = null;
      for (let y = top; y <= bottom; y += stepY) {
        const inside = field.at(x, y) < 0;
        if (inside && from === null) from = y;
        if (inside || from === null) continue;
        spans.push([from, y]);
        from = null;
      }
      if (from !== null) spans.push([from, bottom]);
      this.columns.push({ x, u: (x - left) / (right - left), spans });
    }
    this.restingCeiling = (em * CEILING) / (bottom - top);
    this.ceiling = this.restingCeiling;
    this.inspecting = 0;
    this.signal = new LimiterSignal();
  }

  move(s: FrameState, pointedAt: boolean, notes: Notes) {
    if (s.still) return;
    const { left, right, top, bottom } = this.box;
    if (pointedAt) this.inspectX = clamp(s.px, left, right);
    this.inspecting = clamp(
      this.inspecting + (pointedAt ? s.dt / 0.14 : -s.dt / 0.22),
    );
    const goal = pointedAt
      ? clamp((s.py - top) / (bottom - top), this.restingCeiling, LOWEST)
      : this.restingCeiling;
    this.ceiling += (goal - this.ceiling) * (1 - Math.exp(-s.dt / 0.065));
    this.signal.play(notes, s.dt);
    const lowered = Math.max(0, this.ceiling - this.restingCeiling);
    this.signal.advance(s.dt, lowered * 18);
  }

  draw(
    x: CanvasRenderingContext2D,
    s: FrameState,
    palette: Palette,
    entrance: number,
  ) {
    const { left, right, top, bottom } = this.box;
    x.save();
    x.beginPath();
    x.rect(left, top, right - left, bottom - top);
    x.clip();
    this.drawGrid(x, palette, entrance);
    // The sound comes in from the right.
    const front = s.still ? 0 : 1 - (1 - (1 - clamp(s.t / 0.52)) ** 3) * 1.14;
    this.drawWave(x, s, palette, entrance, front);
    const reveal = s.still ? 1 : clamp((s.t - 0.08) / 0.34);
    this.drawCurves(x, palette, entrance * reveal, Math.max(0, front));
    this.drawCeiling(x, palette, entrance, this.inspecting * s.rate);
    x.restore();
    x.save();
    x.globalAlpha = entrance;
    this.drawMeters(x, palette);
    x.restore();
  }

  private get ceilingY() {
    const { top, bottom } = this.box;
    return lerp(top, bottom, this.ceiling);
  }

  private levelY(db: number) {
    const { bottom } = this.box;
    return bottom - clamp(toShare(db), 0, 1.25) * (bottom - this.ceilingY);
  }

  /** The red line hangs from the ceiling. */
  private reductionY(sample: Sample) {
    const { ceilingY } = this;
    const room = (this.box.bottom - ceilingY) * 0.84;
    return ceilingY + reductionShare(sample.reduction) * room;
  }

  private drawGrid(
    x: CanvasRenderingContext2D,
    palette: Palette,
    entrance: number,
  ) {
    const { box, ceilingY, em: e } = this;
    const { left, right, top, bottom } = box;
    const width = right - left;
    x.globalAlpha = entrance;
    const backdrop = x.createLinearGradient(0, top, 0, bottom);
    backdrop.addColorStop(0, css(palette.limiterTop));
    backdrop.addColorStop(1, css(palette.limiterBottom));
    x.fillStyle = backdrop;
    x.fillRect(left, top, width, bottom - top);

    x.fillStyle = css(palette.limiterGrid, 0.85);
    for (const db of LINES) {
      const y = this.levelY(db);
      if (y > ceilingY + 3 && y < bottom - 2)
        x.fillRect(left, Math.round(y) + 0.5, width, 0.8);
    }
    x.fillStyle = css(palette.limiterGrid, 0.45);
    const beat = e * 0.5;
    const scrolled = (this.signal.scrolled * width) % beat;
    for (let at = right - scrolled; at >= left; at -= beat)
      x.fillRect(at, top, 0.75, bottom - top);
  }

  private drawWave(
    x: CanvasRenderingContext2D,
    s: FrameState,
    palette: Palette,
    entrance: number,
    front: number,
  ) {
    const { box, columns, columnWidth, signal, ceilingY, em: e } = this;
    const { top, bottom } = box;
    const fill = (
      color: RGB,
      alpha: number,
      at: number,
      y0: number,
      y1: number,
    ) => {
      x.globalAlpha = alpha;
      x.fillStyle = css(color);
      x.fillRect(at, y0, columnWidth, y1 - y0);
    };
    const fringe = Math.max(1.2, e * 0.02);

    for (const { x: at, u, spans } of columns) {
      if (u < front) continue;
      const alpha = s.still ? 1 : clamp((u - front) * 14);
      const sample = signal.at(u);
      const { played, grain, attack } = sample;
      const loud = clamp(toShare(sample.rms));

      // The sound itself, behind the letters.
      const behind = entrance * alpha;
      const peakY = Math.max(ceilingY, this.levelY(sample.output));
      const rmsY = Math.max(ceilingY + 2, this.levelY(sample.rms));
      const inputY = Math.max(top + 1, this.levelY(sample.input));
      if (bottom - peakY > 0.6)
        fill(
          palette.waveBack,
          behind * (played ? 0.34 : 0.24),
          at,
          peakY,
          bottom,
        );
      if (bottom - rmsY > 0.6)
        fill(
          palette.waveRms,
          behind * (played ? 0.32 : 0.22),
          at,
          rmsY,
          bottom,
        );
      if (inputY < ceilingY - 0.5)
        fill(palette.waveCut, behind * 0.3, at, inputY, ceilingY);
      if (!spans.length) continue;
      const lowest = spans[spans.length - 1][1];
      if (played && bottom - lowest > 0.5)
        fill(palette.waveBack, alpha * loud * 0.22, at, lowest, bottom);

      const reductionY = this.reductionY(sample);
      const surge = attack * e * 0.145;
      const bristle = grain * e * (played ? 0.025 : 0.009);
      const body = mixRgb(
        palette.wavePeak,
        palette.waveBody,
        clamp(0.74 + loud * 0.26 + (played ? grain * 0.08 : 0), 0.62),
      );
      spans.forEach(([from, to], i) => {
        const rise = i ? surge * 0.4 : surge;
        const y0 = Math.max(top + 0.5, from - rise + bristle);
        const y1 = Math.min(bottom - 0.5, to - surge * 0.2 - bristle * 0.35);

        // The part that is cut off stays as a ghost above the ceiling.
        const cut = Math.min(y1, ceilingY);
        if (cut - y0 > 0.4) {
          fill(palette.waveCut, alpha * 0.38, at, y0, cut);
          fill(
            palette.waveCut,
            alpha * 0.72,
            at,
            y0,
            Math.min(cut, y0 + fringe),
          );
        }
        const start = Math.max(y0, ceilingY);
        if (y1 - start <= 0.4) return;
        fill(palette.wavePeak, alpha * 0.92, at, start, y1);
        const edge = Math.min((y1 - start) * 0.2, fringe);
        fill(body, alpha, at, start + edge, y1 - edge);
        if (sample.reduction > 0.2 && reductionY > start + 0.5)
          fill(
            palette.reduction,
            alpha * clamp(sample.reduction / 9, 0.14, 0.46),
            at,
            start,
            Math.min(y1, reductionY),
          );
        const lowered = this.ceiling > this.restingCeiling + 0.03;
        if (y0 < ceilingY - 0.5 && (played || lowered))
          fill(
            palette.reduction,
            alpha * 0.96,
            at,
            ceilingY,
            ceilingY + Math.max(1.4, e * 0.02),
          );
      });
    }
  }

  /** Loudness in gold, and gain reduction in red. */
  private drawCurves(
    x: CanvasRenderingContext2D,
    palette: Palette,
    alpha: number,
    front: number,
  ) {
    if (alpha < 0.01) return;
    const { box, signal, ceilingY, em: e } = this;
    const { left, right, bottom } = box;
    const width = right - left;
    const trace = (step: number, y: (sample: Sample) => number) => {
      for (let at = left + front * width; at < right + step; at += step) {
        const to = Math.min(at, right);
        x.lineTo(to, y(signal.at((to - left) / width)));
      }
    };
    x.lineJoin = "round";

    x.globalAlpha = alpha * 0.88;
    x.strokeStyle = css(palette.loudness);
    x.lineWidth = Math.max(1.15, e * 0.017);
    x.beginPath();
    trace(Math.max(2, width / 140), ({ loudness }) =>
      clamp(this.levelY(loudness), ceilingY + 4, bottom - 3),
    );
    x.stroke();

    const step = Math.max(1.4, width / 220);
    const line = (sample: Sample) => this.reductionY(sample);
    x.globalAlpha = alpha * 0.26;
    x.fillStyle = css(palette.reduction);
    x.beginPath();
    x.moveTo(left + front * width, ceilingY);
    trace(step, line);
    x.lineTo(right, ceilingY);
    x.fill();
    x.globalAlpha = alpha * 0.98;
    x.strokeStyle = css(palette.reduction);
    x.lineWidth = Math.max(1.45, e * 0.022);
    x.beginPath();
    trace(step, line);
    x.stroke();
  }

  private drawCeiling(
    x: CanvasRenderingContext2D,
    palette: Palette,
    entrance: number,
    inspecting: number,
  ) {
    const { box, ceilingY, inspectX, em: e } = this;
    const { left, right, top, bottom } = box;
    x.globalAlpha = entrance * 0.72;
    x.strokeStyle = css(palette.limiterCeiling);
    x.lineWidth = 0.9;
    x.setLineDash([3, 3]);
    x.beginPath();
    x.moveTo(left, Math.round(ceilingY) + 0.5);
    x.lineTo(right, Math.round(ceilingY) + 0.5);
    x.stroke();
    x.setLineDash([]);

    const handle = Math.max(3.2, e * 0.05);
    x.fillStyle = css(
      inspecting > 0.2 ? palette.reduction : palette.limiterCeiling,
    );
    x.beginPath();
    x.moveTo(right, ceilingY - handle);
    x.lineTo(right, ceilingY + handle);
    x.lineTo(right - handle * 1.15, ceilingY);
    x.fill();

    if (inspecting > 0.02) {
      const sample = this.signal.at((inspectX - left) / (right - left));
      x.globalAlpha = inspecting * 0.5;
      x.fillStyle = css(palette.limiterCeiling);
      x.fillRect(inspectX - 0.5, top, 1, bottom - top);
      x.globalAlpha = inspecting;
      x.fillStyle = css(palette.reduction);
      x.beginPath();
      x.arc(
        inspectX,
        this.reductionY(sample),
        Math.max(2.4, e * 0.035),
        0,
        Math.PI * 2,
      );
      x.fill();
    }

    x.globalAlpha = entrance * 0.85;
    x.strokeStyle = css(palette.limiterGrid);
    x.lineWidth = 1;
    x.strokeRect(left + 0.5, top + 0.5, right - left - 1, bottom - top - 1);
  }

  /** Output, gain reduction and loudness, each with a left and a right. */
  private drawMeters(x: CanvasRenderingContext2D, palette: Palette) {
    const { signal, em: e } = this;
    const { right: left, top, bottom } = this.box;
    const width = e * METERS;
    const height = bottom - top;
    x.fillStyle = css(palette.limiterHousing);
    x.fillRect(left, top, width, height);
    x.strokeStyle = css(palette.limiterGrid, 0.85);
    x.lineWidth = 1;
    x.strokeRect(left + 0.5, top + 0.5, width - 1, height - 1);

    const margin = Math.max(3, width * 0.06);
    const inner = width - margin * 2;
    const gap = 1.2;
    const step = Math.max(2.6, e * 0.044);
    const light = Math.max(1.4, step - Math.max(0.85, step * 0.3));
    const count = Math.max(8, Math.floor((height - 4) / step));
    const first = top + (height - count * step) / 2;

    /** A column of lights. `level` and `hold` go from 0 to 1. */
    const lights = (
      at: number,
      w: number,
      level: number,
      hold: number,
      off: RGB,
      color: (share: number) => RGB,
      hanging = false,
    ) => {
      const lit = Math.round(clamp(level) * count);
      const held =
        hold > 0.03 ? Math.min(count - 1, Math.floor(clamp(hold) * count)) : -1;
      for (let i = 0; i < count; i++) {
        const row = hanging ? i : count - 1 - i;
        const on = i < lit || i === held;
        x.fillStyle = css(on ? color((i + 0.5) / count) : off);
        x.fillRect(at, first + row * step, w, light);
      }
    };

    const outputWidth = (inner * 0.25 - gap) / 2;
    const outputLeft = left + margin;
    signal.output.forEach(({ level, hold }, i) =>
      lights(
        outputLeft + i * (outputWidth + gap),
        outputWidth,
        toShare(level),
        toShare(hold),
        palette.ledOutputOff,
        (share) =>
          mixRgb(palette.ledOutputLow, palette.ledOutputHigh, share ** 1.35),
      ),
    );

    const reductionWidth = (inner * 0.23 - gap) / 2;
    const reductionLeft = outputLeft + inner * 0.25 + 2;
    signal.reduction.forEach(({ level, hold }, i) =>
      lights(
        reductionLeft + i * (reductionWidth + gap),
        reductionWidth,
        reductionShare(level),
        reductionShare(hold),
        palette.ledReductionOff,
        () => palette.reduction,
        true,
      ),
    );

    // Its scale is stretched, so curves lead across to it.
    const loudWidth = (inner * 0.24 - gap) / 2;
    const loudLeft = left + width - margin - inner * 0.24;
    const loud = clamp((signal.loudness - FLOOR) / (-4 - FLOOR));
    const from = reductionLeft + inner * 0.23 + 1;
    const to = loudLeft - 1.5;
    const middle = (from + to) / 2;
    const bridge = (y0: number, y1: number) => {
      x.beginPath();
      x.moveTo(from, y0);
      x.bezierCurveTo(middle, y0, middle, y1, to, y1);
      x.stroke();
    };
    x.strokeStyle = css(palette.limiterGrid, 0.9);
    x.lineWidth = 0.8;
    for (const [start, end] of BRIDGES)
      bridge(top + height * start, top + height * end);
    x.strokeStyle = css(palette.loudness, 0.92);
    x.lineWidth = 1.25;
    bridge(
      bottom - clamp(toShare(signal.loudness)) * (height - 4),
      bottom - loud * (height - 4),
    );

    const { ledLoudness1, ledLoudness2, ledLoudness3, ledLoudness4 } = palette;
    const loudColor = (share: number) => {
      if (share < 0.35) return mixRgb(ledLoudness1, ledLoudness2, share / 0.35);
      if (share < 0.72)
        return mixRgb(ledLoudness2, ledLoudness3, (share - 0.35) / 0.37);
      return mixRgb(ledLoudness3, ledLoudness4, (share - 0.72) / 0.28);
    };
    [1, 0.96].forEach((balance, i) =>
      lights(
        loudLeft + i * (loudWidth + gap),
        loudWidth,
        loud * balance,
        loud,
        palette.ledLoudnessOff,
        loudColor,
      ),
    );
  }
}
