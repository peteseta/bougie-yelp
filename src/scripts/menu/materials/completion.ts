import { clamp } from "../math";
import type { FrameState, Geometry, Material } from "../types";

/*
 * Code completion, like Copilot in VS Code. The first letters are typed, the
 * rest shows up as a gray suggestion, and the Tab key accepts it. After that the
 * pointer moves the caret: whatever comes after it is only a suggestion again,
 * until the pointer stops and Tab is pressed once more. Someone can press the real
 * Tab key too, and then the line stays complete. When the label breaks, a line
 * only gets its number once it is more than a suggestion.
 *
 * One HTML cell per letter, in the monospace font. Colors come from CSS: see the
 * `--code-*` tokens and SectionNav.astro.
 */
const CELL = 0.556; // em per letter; JetBrains Mono's own is 0.6, which looks loose here
const SPACE = 0.44;

/** How many letters are typed, and the seconds for each. */
const TYPED = 4;
const KEYSTROKE = 0.07;
/** When the suggestion shows up, and when Tab accepts it. */
const SUGGESTED = 0.42;
const ACCEPTED = 0.83;
/** Seconds from the pointer's last move until Tab accepts the suggestion. */
const PAUSE = 0.3;
/** How long the key is down before that. */
const PRESS = 0.16;
/** How late the real key can be, in milliseconds, as the suggestion is quick. */
const LATE = 1000;
/** Seconds that the caret is on, and then off. */
const BLINK = 0.53;
/** The number of the first line. */
const FIRST_LINE = 16;

/** A place for the caret. Where a line breaks, both sides of it count. */
interface Stop {
  /** How many letters come before it. */
  count: number;
  row: number;
  /** In pixels from the start of the line. */
  x: number;
}

const cellWidth = (letter: string) => (letter === " " ? SPACE : CELL);

function createPart(tag: string, className: string, text = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

export class Completion implements Material {
  readonly el = createPart("span", "completion");
  readonly failed = false;
  readonly everyFrame = false;
  readonly isText = true;
  private readonly caretEl = createPart("span", "caret");
  private readonly toolbar = createPart("span", "toolbar", "Accept");
  private readonly key = createPart("kbd", "", "Tab");
  private g!: Geometry;
  private letters: HTMLElement[] = [];
  private lineNumbers: HTMLElement[] = [];
  private stops: Stop[] = [];
  private caret!: Stop;
  /** When the caret last moved. It only blinks while it stays put. */
  private movedAt = 0;
  private acceptAt = 0;
  /** When there was last something to accept, on the clock of the page. */
  private offeredAt = -Infinity;
  /** Someone pressed Tab, so it stays complete. */
  private kept = false;
  /** The furthest right that the toolbar fits, in pixels. */
  private toolbarEnd = 0;

  constructor() {
    this.toolbar.append(this.key);
  }

  /** Width of the longest line, in em. Its number is in the margin. */
  static width(lines: string[]) {
    return Math.max(
      ...lines.map((line) =>
        [...line].reduce((sum, letter) => sum + cellWidth(letter), 0),
      ),
    );
  }

  layout(g: Geometry) {
    this.g = g;
    this.el.replaceChildren();
    this.letters = [];
    this.lineNumbers = [];
    this.stops = [];
    let word = 1;

    g.lines.forEach((line, row) => {
      if (row) {
        this.el.append(document.createElement("br"));
        word++;
      }
      const number = createPart("span", "line-number");
      number.append(createPart("span", "", `${FIRST_LINE + row}`));
      number.style.translate = `0 ${row * g.lh}px`;
      this.lineNumbers.push(number);
      let x = 0;
      for (const letter of line) {
        this.stops.push({ count: this.letters.length, row, x: x * g.em });
        const width = cellWidth(letter);
        const el = document.createElement("i");
        el.textContent = letter === " " ? "\u00a0" : letter;
        el.style.width = `${width}em`;
        if (letter === " ") word++;
        el.style.setProperty("--token", `var(--code-word-${word})`);
        this.el.append(el);
        this.letters.push(el);
        x += width;
      }
      this.stops.push({ count: this.letters.length, row, x: x * g.em });
    });
    this.el.append(...this.lineNumbers, this.caretEl, this.toolbar);
    this.toolbarEnd = g.w - 2 * g.pad - this.toolbar.offsetWidth;
    this.accept(0);
  }

  private get end() {
    return this.stops[this.stops.length - 1];
  }

  private moveTo(stop: Stop, t: number) {
    if (stop === this.caret) return;
    this.caret = stop;
    this.movedAt = t;
  }

  private accept(t: number) {
    this.moveTo(this.end, t);
    this.acceptAt = t;
  }

  /** The place for the caret that is nearest to the pointer. */
  private stopAt(s: FrameState) {
    const { pad, lh, lines } = this.g;
    const row = clamp(Math.floor((s.py - pad) / lh), 0, lines.length - 1);
    const distance = (stop: Stop) => Math.abs(stop.x - (s.px - pad));
    // Copilot has nothing to go on until there is a letter.
    return this.stops
      .filter((stop) => stop.row === row && stop.count > 0)
      .reduce((a, b) => (distance(b) < distance(a) ? b : a));
  }

  private advance(s: FrameState) {
    const { t } = s;
    if (t === 0) {
      this.caret = this.stops[0];
      this.movedAt = 0;
      this.acceptAt = ACCEPTED;
    }
    if (!s.rate || this.kept) {
      if (this.isBusy()) this.accept(t);
    } else if (t < SUGGESTED) {
      const typed = Math.min(TYPED, Math.floor(t / KEYSTROKE));
      this.moveTo(this.stops[typed], t);
    } else if (t >= ACCEPTED && s.moved && s.stir) {
      this.moveTo(this.stopAt(s), t);
      this.acceptAt = t + PAUSE;
    } else if (this.isBusy() && t >= this.acceptAt) this.accept(t);
  }

  draw(s: FrameState) {
    this.advance(s);
    const { caret, caretEl, toolbar, g } = this;
    const suggesting = this.isBusy() && s.t >= SUGGESTED;
    if (suggesting) this.offeredAt = performance.now();
    this.letters.forEach((el, i) => {
      const typed = i < caret.count;
      el.className = typed ? "" : suggesting ? "ghost" : "untyped";
    });

    this.lineNumbers.forEach((el, row) =>
      el.classList.toggle("untyped", row > caret.row),
    );

    const y = caret.row * g.lh;
    const on = Math.floor((s.t - this.movedAt) / BLINK) % 2 === 0;
    caretEl.style.translate = `${caret.x}px ${y}px`;
    // It would look odd if it froze, so it goes as the drawing slows down.
    caretEl.style.opacity = String(on || suggesting ? s.rate : 0);

    toolbar.toggleAttribute("data-shown", suggesting);
    this.key.toggleAttribute(
      "data-pressed",
      suggesting && s.t >= this.acceptAt - PRESS,
    );
    if (!suggesting) return;
    const left = Math.min(caret.x, this.toolbarEnd);
    toolbar.style.translate = `${left}px calc(${y}px - 100%)`;
  }

  pressTab() {
    if (this.kept || performance.now() - this.offeredAt > LATE) return false;
    this.kept = true;
    return true;
  }

  /** Something is still only a suggestion. */
  isBusy() {
    return this.caret.count < this.letters.length;
  }

  textOpacity() {
    return 0;
  }

  setPalette() {}

  dispose() {}
}
