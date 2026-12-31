import { dragCueAt, drawHand } from "../drag-cue";
import { clamp, rng } from "../math";
import { noHover } from "../motion";
import { css, mixRgb, type Palette } from "../palette";
import type { TextField } from "../text-field";
import type { FrameState } from "../types";
import type { Notes } from "./limiter-signal";

/*
 * Letters as a MIDI clip. Its notes fade in at random, and once they are all
 * there the playhead appears under the pointer and follows it on every frame.
 * With no pointer there is no playhead, except on touch screens, where the clip
 * plays by itself once. Partway through, a hand comes in, takes the playhead and
 * shows that it can be dragged, and it stays wherever it was left. The notes
 * themselves step at the low rate.
 */
/** Height of a row, in em. */
export const ROW = 0.0625;
const SCATTER = 0.28; // seconds over which the notes start
const FADE = 0.15; // seconds for each note to fade in
const FILLED = SCATTER + FADE;
/** How fast it plays by itself, in em per second. */
const TEMPO = 2.6;
/** How far through the clip the hand comes in. */
const CUE_AT = 0.4;
/** Seconds for the hand to fade in and out. */
const HAND_FADE = 0.25;
/** How far down the clip the fingertip is. */
const HAND_AT = 0.6;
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

interface Box {
  left: number;
  right: number;
  top: number;
  rows: number;
}

const SILENCE: Notes = { struck: 0, held: 0, pan: 0 };

export class PianoRoll {
  private em = 0;
  private notes: Note[] = [];
  /** The ones under the playhead. */
  private sounding = new Set<Note>();
  private rowHeight = 0;
  private rows = 0;
  private top = 0;
  private left = 0;
  private right = 0;
  /**
   * The playhead: where it is, where it was on the last frame, and where it was
   * on the last low-rate step.
   */
  private playhead = 0;
  private lastPlayhead = 0;
  private steppedPlayhead = 0;
  private velocity = 0;
  private visibility = 0;
  private steppedTime = 0;
  /** It has played by itself, or someone has moved the playhead. */
  private played = false;
  /** The hand has come in. It does that once each time the word wakes. */
  private cued = false;
  /** Seconds since then, or null when it isn't dragging. */
  private cueTime: number | null = null;
  /** Where it took hold of the playhead, as a share of the width. */
  private heldFrom = 0;
  private hand = { x: 0, press: 0, opacity: 0 };

  layout(e: number, field: TextField, { left, right, top, rows }: Box) {
    const h = (this.rowHeight = e * ROW);
    const random = rng(3);
    const notes: Omit<Note, "fadeAt">[] = [];
    Object.assign(this, { em: e, left, right, top, rows });

    for (let row = 0; row < rows; row++) {
      const y = top + (row + 0.5) * h;
      let from: number | null = null;
      for (let x = left; x < right; x += h * 0.5) {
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
    this.sounding.clear();
    this.playhead = this.lastPlayhead = this.steppedPlayhead = left;
    this.velocity = 0;
    this.visibility = 0;
    this.cueTime = null;
    this.hand.opacity = 0;
  }

  /**
   * The hand comes in on the playhead while that is still playing, and then takes
   * hold of it and drags it.
   */
  private showCue(s: FrameState, alone: boolean) {
    const { hand, left, right } = this;
    const at = (this.playhead - left) / (right - left);
    if (!s.cue || !alone) this.cueTime = null;
    else if (this.cueTime !== null) this.cueTime += s.dt;
    else if (!this.cued && (this.played || at >= CUE_AT)) {
      this.cued = true;
      this.cueTime = 0;
    }

    const cue =
      this.cueTime === null ? null : dragCueAt(this.cueTime, this.heldFrom);
    if (cue) {
      if (cue.holding) {
        this.played = true;
        this.playhead = left + (right - left) * cue.at;
      } else this.heldFrom = at;
      hand.x = this.playhead;
      hand.press = cue.press;
    } else {
      this.cueTime = null;
      hand.press = 0;
    }
    hand.opacity = clamp(hand.opacity + (cue ? s.dt : -s.dt) / HAND_FADE);
  }

  /** All the notes are there. */
  isFilled(s: FrameState) {
    return s.t >= FILLED;
  }

  /** Moves the playhead. Returns what it plays on the way. */
  move(s: FrameState, pointedAt: boolean): Notes {
    const { left, right } = this;
    const target = clamp(s.px, left, right);
    const filled = this.isFilled(s);
    const follow = pointedAt && filled;
    // A finger lifts, but a mouse is always somewhere.
    const alone = !s.moved && filled && noHover.matches;
    if (s.t === 0) {
      this.played = this.cued = false;
      this.cueTime = null;
      this.hand.opacity = 0;
    }
    if (s.t === 0 || s.rate < 0.05) this.visibility = 0;
    if ((follow || alone) && !this.visibility) {
      if (follow) this.playhead = target;
      else if (!this.played) this.playhead = left;
      this.lastPlayhead = this.playhead;
      this.velocity = 0;
      this.sounding.clear();
    }
    this.visibility = clamp(
      this.visibility + (follow || alone ? s.dt : -s.dt) / 0.15,
    );
    if (alone) {
      this.velocity = 0;
      if (!this.played) {
        this.playhead = Math.min(right, this.playhead + this.em * TEMPO * s.dt);
        this.played = this.playhead === right;
      }
    }
    this.showCue(s, alone);
    if (follow) {
      this.played = true;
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
    const playing = (follow || alone) && this.visibility > 0.25 && !s.still;
    const notes = playing ? this.play() : SILENCE;
    if (!playing) this.sounding.clear();
    this.lastPlayhead = this.playhead;
    return notes;
  }

  /** The notes the playhead went over since the last frame. */
  private play(): Notes {
    const { playhead, lastPlayhead, rows } = this;
    const from = Math.min(lastPlayhead, playhead) - 1;
    const to = Math.max(lastPlayhead, playhead) + 1;
    const sounding = new Set<Note>();
    let struck = 0;
    let held = 0;
    let pan = 0;
    let hits = 0;
    for (const note of this.notes) {
      if (note.end < from || note.start > to) continue;
      sounding.add(note);
      const strength = 0.4 + 0.6 * note.velocity;
      held += strength * 0.14;
      if (this.sounding.has(note)) continue;
      struck += strength * 0.28;
      pan += 1 - (note.row / (rows - 1)) * 2;
      hits++;
    }
    this.sounding = sounding;
    // The faster it goes over them, the harder they hit.
    const speed = Math.abs(playhead - lastPlayhead);
    return {
      struck: struck * clamp(0.85 + speed * 0.04, 0.85, 1.45),
      held,
      pan: hits ? pan / hits : 0,
    };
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

  private shown(s: FrameState) {
    return s.still ? 0 : this.visibility * s.rate;
  }

  draw(
    x: CanvasRenderingContext2D,
    s: FrameState,
    palette: Palette,
    entrance: number,
  ) {
    const { em: e, rowHeight: h, top, rows, left, right } = this;
    const bottom = top + rows * h;
    const width = right - left;
    const shown = this.shown(s);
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

  /** The hand that shows how to drag the playhead. */
  drawCue(x: CanvasRenderingContext2D, s: FrameState, palette: Palette) {
    const { hand, top, rows, rowHeight } = this;
    const opacity = hand.opacity * this.shown(s);
    if (!opacity) return;
    drawHand(x, palette, {
      x: hand.x,
      y: top + rows * rowHeight * HAND_AT,
      size: clamp(this.em * 0.6, 28, 40),
      press: hand.press,
      opacity,
    });
  }
}
