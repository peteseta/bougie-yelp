import { clamp, rng } from "../math";
import { noHover } from "../motion";
import { css, mixRgb, type Palette } from "../palette";
import type { FrameState } from "../types";
import { CanvasMaterial } from "./canvas-material";

/*
 * The word is a MIDI clip. Its notes fade in at random, and once they are all
 * there the playhead appears under the pointer and follows it on every frame.
 * With no pointer there is no playhead, except on touch screens, where the clip
 * plays by itself in a loop. The notes themselves step at the low rate.
 */
const SCATTER = 0.28; // seconds over which the notes start
const FADE = 0.15; // seconds for each note to fade in
const FILLED = SCATTER + FADE;
/** How fast it plays by itself, in em per second. */
const TEMPO = 2.6;
const VELOCITY_STEPS = 7;
const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);
const isBlackRow = (row: number) => BLACK_KEYS.has((row + 4) % 12);

interface Note {
  start: number;
  end: number;
  row: number;
  velocity: number;
  fadeAt: number;
}

export class PianoRoll extends CanvasMaterial {
  readonly everyFrame = true;
  private notes: Note[] = [];
  private rowHeight = 0;
  private rows = 0;
  private top = 0;
  private left = 0;
  private right = 0;
  /** The playhead: where it is, and where it was on the last low-rate step. */
  private playhead = 0;
  private steppedPlayhead = 0;
  private velocity = 0;
  private visibility = 0;
  private steppedTime = 0;

  protected prepare() {
    const { g, field } = this;
    const e = g.em;
    const h = (this.rowHeight = e * 0.0625);
    const random = rng(3);
    const notes: Omit<Note, "fadeAt">[] = [];
    this.top = g.base - h * 14;
    this.rows = 17 + Math.round(((g.lines.length - 1) * g.lh) / h);

    for (let row = 0; row < this.rows; row++) {
      const y = this.top + (row + 0.5) * h;
      let from: number | null = null;
      for (let x = g.pad - e * 0.1; x < g.w - g.pad + e * 0.1; x += h * 0.5) {
        const on = field.at(x, y) < h * 0.04;
        if (on && from === null) from = x;
        if (on || from === null) continue;
        let start = from;
        // Long runs are played as several notes.
        while (x - start > e * 0.3) {
          const end = start + e * (0.12 + 0.1 * random());
          notes.push({ start, end, row, velocity: random() });
          start = end;
        }
        notes.push({ start, end: x, row, velocity: random() });
        from = null;
      }
    }

    const order = rng(11);
    this.notes = notes
      .filter((note) => note.end - note.start > h * 0.9)
      .map((note) => ({ ...note, fadeAt: order() * SCATTER }));
    this.left = g.pad - e * 0.16;
    this.right = g.w - g.pad + e * 0.22;
    this.playhead = this.steppedPlayhead = this.left;
    this.velocity = 0;
    this.visibility = 0;
  }

  private movePlayhead(s: FrameState) {
    const { left, right } = this;
    const target = clamp(s.px, left, right);
    const filled = s.t >= FILLED;
    const follow = s.moved && filled;
    const play = !s.moved && filled && noHover.matches;
    if (s.t === 0 || s.rate < 0.05) this.visibility = 0;
    if ((follow || play) && !this.visibility) {
      this.playhead = follow ? target : left;
      this.velocity = 0;
    }
    this.visibility = clamp(
      this.visibility + (follow || play ? s.dt : -s.dt) / 0.15,
    );
    if (play) {
      this.playhead += this.g.em * TEMPO * s.dt;
      if (this.playhead > right) this.playhead = left;
    }
    if (follow) {
      // A tight spring with no bounce, in steps small enough to stay stable.
      const k = 40;
      const steps = Math.ceil(s.dt / 0.004) || 1;
      const dt = s.dt / steps;
      for (let i = 0; i < steps; i++) {
        this.velocity +=
          (k * k * (target - this.playhead) - 2 * k * this.velocity) * dt;
        this.playhead += this.velocity * dt;
      }
      if (this.playhead > right || this.playhead < left) {
        this.playhead = clamp(this.playhead, left, right);
        this.velocity = 0;
      }
    }
    if (s.step) {
      this.steppedPlayhead = this.playhead;
      this.steppedTime = s.t;
    }
  }

  /** A note's color is its velocity, in a few steps from soft to hard. */
  private noteColor(
    { noteSoft, noteMid, noteHard }: Palette,
    velocity: number,
  ) {
    const v = Math.round(velocity * VELOCITY_STEPS) / VELOCITY_STEPS;
    return css(
      v < 0.5
        ? mixRgb(noteSoft, noteMid, v * 2)
        : mixRgb(noteMid, noteHard, v * 2 - 1),
    );
  }

  draw(s: FrameState) {
    this.movePlayhead(s);
    const x = this.clear();
    const { g, rowHeight: h, top, rows, left, right, palette } = this;
    const e = g.em;
    const bottom = top + rows * h;
    const width = right - left;
    const shown = s.still ? 0 : this.visibility * s.rate;
    const entrance = s.still ? 1 : clamp((s.t + 0.08) / 0.28);
    const hardLine = Math.max(1, h * 0.16);

    x.globalAlpha = entrance;
    for (let row = 0; row < rows; row++) {
      x.fillStyle = css(
        isBlackRow(row) ? palette.rollBlackRow : palette.rollWhiteRow,
      );
      x.fillRect(left, top + row * h, width, h - 0.6);
    }
    x.fillStyle = css(palette.rollGrid);
    const beat = e * 0.25;
    for (let i = 0; i * beat < width; i++)
      x.fillRect(left + i * beat, top, i % 4 ? 0.6 : 1.4, bottom - top);

    const litRows = new Set<number>();
    const playing = shown > 0.3;
    const at = this.steppedPlayhead;
    for (const note of this.notes) {
      const alpha = s.still
        ? 1
        : clamp((this.steppedTime - note.fadeAt) / FADE);
      if (!alpha) continue;
      const length = note.end - note.start;
      const hit = playing && at >= note.start - 1 && at <= note.end + 1;
      const y = top + note.row * h - (hit ? h * 0.28 : 0);
      if (playing && at >= note.start && at <= note.end) litRows.add(note.row);

      x.globalAlpha = alpha;
      x.fillStyle = hit
        ? css(palette.rollPlayhead)
        : this.noteColor(palette, note.velocity);
      x.beginPath();
      x.roundRect(
        note.start + 0.5,
        y + 0.5,
        Math.max(1.5, length - 1.2),
        h - 1.4,
        Math.min(2.2, h * 0.3),
      );
      x.fill();
      if (h > 4.5 && length > h) {
        x.fillStyle = hit
          ? css(palette.rollLit)
          : css(palette.noteVelocity, 0.38);
        x.fillRect(
          note.start + 2,
          y + h * 0.36,
          (length - 5) * (0.35 + 0.6 * note.velocity),
          hardLine,
        );
      }
    }

    // A strip of keys, lit by whatever is playing.
    x.globalAlpha = entrance;
    x.strokeStyle = css(palette.rollKeyEdge);
    x.lineWidth = 0.7;
    const keys = left - e * 0.24;
    for (let row = 0; row < rows; row++) {
      const black = isBlackRow(row);
      const y = top + row * h;
      x.fillStyle = css(
        litRows.has(row)
          ? palette.rollLit
          : black
            ? palette.rollKeyBlack
            : palette.rollKeyWhite,
      );
      x.fillRect(keys, y, e * (black ? 0.14 : 0.2), h - 0.6);
      if (!black) x.strokeRect(keys, y, e * 0.2, h - 0.6);
    }

    const p = this.playhead;
    x.globalAlpha = shown;
    x.fillStyle = css(palette.rollPlayhead);
    x.fillRect(p - 0.8, top - h * 0.8, 1.7, bottom - top + h * 0.8);
    x.beginPath();
    x.moveTo(p - h * 0.75, top - h * 1.5);
    x.lineTo(p + h * 0.75, top - h * 1.5);
    x.lineTo(p, top - h * 0.3);
    x.fill();
    x.globalAlpha = 1;
  }
}
