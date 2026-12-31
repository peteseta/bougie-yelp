import { clamp } from "../math";
import { noHover } from "../motion";
import { createTextField } from "../text-field";
import type { FrameState } from "../types";
import { CanvasMaterial } from "./canvas-material";
import { CEILING, Limiter, METERS } from "./limiter";
import { PianoRoll, ROW } from "./piano-roll";

/*
 * "music &" is a piano roll, and "audio engineering" is a limiter that its notes
 * run through. On one line they are side by side. When the label breaks, the
 * roll is on top, and one tall limiter holds the other lines. The pointer moves
 * the playhead over the roll and the ceiling over the limiter. A finger only
 * moves the playhead, wherever it is, because up and down is for scrolling.
 */
const PLAYED = "music &";
/** From the baseline to the bottom of the limiter, in rows of the roll. */
const BELOW = 3.5;
/** The roll when it is on top: its height, and how much is under the baseline. */
const ROWS = 16;
const BELOW_ROLL = 1.5;
/** The limiter reaches past the text by this much before its meters, in em. */
const MARGIN = 0.1;
/** Space kept clear around the lower line in the limiter, in em. */
const CLEARANCE = 0.05;

export class Music extends CanvasMaterial {
  readonly everyFrame = true;
  readonly isDraggable = true;
  readonly overhang = MARGIN + METERS;
  private readonly roll = new PianoRoll();
  private readonly limiter = new Limiter();
  private stacked = false;
  /** Where the roll ends and the limiter starts: across, or down if stacked. */
  private border = 0;

  protected prepare() {
    const { g, field, context } = this;
    const e = g.em;
    const row = e * ROW;
    const left = g.pad - e * 0.16;
    const right = g.w - g.pad + e * MARGIN;
    const last = g.baselines[g.baselines.length - 1];
    const bottom = last + BELOW * row;
    this.stacked = g.lines.length > 1;
    context.font = g.font;
    const wordEnd = context.measureText(PLAYED).width;
    const nextStart = context.measureText(`${PLAYED} `).width;
    const middle = g.pad + (wordEnd + nextStart) / 2;
    const half = e * 0.05;
    // The bottom edge cuts into the g, and the ceiling cuts as much off the i.
    const cut = context.measureText("g").actualBoundingBoxDescent - BELOW * row;
    const dot = context.measureText("i").actualBoundingBoxAscent;
    const above = dot - cut + e * CEILING;

    if (this.stacked) {
      const rollBottom = g.base + BELOW_ROLL * row;
      const top = g.baselines[1] - above;
      this.border = (rollBottom + top) / 2;
      // It ends where the meters start.
      const roll = { left, right, top: rollBottom - ROWS * row, rows: ROWS };
      this.roll.layout(e, field, roll);
      this.limiter.layout(e, this.tightLines(), { left, right, top, bottom });
      return;
    }
    this.border = middle;
    // Whole rows, so the roll can be a fraction of a pixel off the limiter.
    const rows = Math.round((above + BELOW * row) / row);
    const top = bottom - rows * row;
    this.roll.layout(e, field, { left, right: middle - half, top, rows });
    this.limiter.layout(e, field, { left: middle + half, right, top, bottom });
  }

  /**
   * The lines in the limiter are so close that the dot of an i lands on the
   * letter above it. That letter gives way, so that both can still be read.
   */
  private tightLines() {
    const { g } = this;
    const [upper, lower] = [1, 2].map((i) =>
      createTextField({
        ...g,
        lines: [g.lines[i]],
        baselines: [g.baselines[i]],
      }),
    );
    const clearance = g.em * CLEARANCE;
    return {
      at(x: number, y: number) {
        const below = lower.at(x, y);
        return Math.min(below, Math.max(upper.at(x, y), clearance - below));
      },
    };
  }

  draw(s: FrameState) {
    const { roll, limiter, palette } = this;
    const beforeBorder = (this.stacked ? s.py : s.px) < this.border;
    const onRoll = s.moved && (noHover.matches || beforeBorder);
    const notes = roll.move(s, onRoll);
    limiter.move(s, s.moved && !onRoll && roll.isFilled(s), notes);

    const x = this.clear();
    const entrance = s.still ? 1 : clamp((s.t + 0.08) / 0.28);
    roll.draw(x, s, palette, entrance);
    limiter.draw(x, s, palette, entrance);
    // The hand can reach over the limiter.
    roll.drawCue(x, s, palette);
  }
}
