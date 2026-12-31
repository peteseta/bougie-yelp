import { rng } from "../math";
import { noHover } from "../motion";
import type { FrameState, Geometry, Material } from "../types";

/*
 * Decoding text. One HTML cell per letter, in the monospace font. The letters
 * scramble again as the pointer passes over them. Touch screens have no pointer
 * to do that, so there a few letters at a time glitch at random. Colors come
 * from CSS: see the `--cipher-*` tokens and SectionNav.astro.
 */
const CELL = 0.556; // em per letter; JetBrains Mono's own is 0.6, which looks loose here
const SPACE = 0.44;
const ACCENTS = 6;
const SYMBOLS = "{}[]<>/\\|=+*&^%$#@!?;:~01";

interface Cell {
  el: HTMLElement;
  letter: string;
  /** When the letter settles. */
  solvedAt: number;
  /** Scrambled again until this time. */
  hotUntil: number;
  x: number;
  y: number;
}

const randomSymbol = () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];

export class Cipher implements Material {
  readonly el = document.createElement("span");
  readonly failed = false;
  readonly everyFrame = false;
  readonly isText = true;
  private g!: Geometry;
  private cells: Cell[] = [];
  /** When the next random glitch comes. */
  private glitchAt = 0;

  constructor() {
    this.el.className = "cipher";
  }

  /** Width of the longest line, in em. */
  static width(lines: string[]) {
    return Math.max(
      ...lines.map((line) =>
        [...line].reduce((sum, ch) => sum + (ch === " " ? SPACE : CELL), 0),
      ),
    );
  }

  layout(g: Geometry) {
    this.g = g;
    this.el.replaceChildren();
    this.cells = [];
    const random = rng(7);
    let previousAccent = -1;

    g.lines.forEach((line, row) => {
      if (row) this.el.append(document.createElement("br"));
      let x = 0;
      for (const letter of line) {
        const width = letter === " " ? SPACE : CELL;
        const el = document.createElement("i");
        el.style.width = `${width}em`;
        let accent: number;
        do accent = Math.floor(random() * ACCENTS);
        while (accent === previousAccent);
        previousAccent = accent;
        el.style.setProperty("--letter", `var(--cipher-${accent + 1})`);
        this.el.append(el);
        this.cells.push({
          el,
          letter,
          solvedAt: 0.16 + this.cells.length * 0.042 + random() * 0.1,
          hotUntil: 0,
          x: (x + width / 2) * g.em,
          y: (row + 0.5) * g.lh,
        });
        x += width;
      }
    });
  }

  /** Scrambles a few letters next to each other, now and then. */
  private glitch(s: FrameState) {
    const { cells } = this;
    if (s.t === 0)
      this.glitchAt = Math.max(...cells.map((cell) => cell.solvedAt)) + 0.5;
    if (!noHover.matches || s.moved || s.still || s.t < this.glitchAt) return;
    this.glitchAt = s.t + 0.35 + Math.random() * 1.1;
    const center = cells[Math.floor(Math.random() * cells.length)];
    const reach = this.g.em * (0.3 + Math.random() * 1.2);
    for (const cell of cells)
      if (cell.y === center.y && Math.abs(cell.x - center.x) < reach)
        cell.hotUntil = s.t + 0.15 + Math.random() * 0.3;
  }

  draw(s: FrameState) {
    const { em, lh, pad } = this.g;
    const x = s.px - pad;
    const y = s.py - pad;
    // Times from an earlier visit mean nothing on a fresh clock.
    if (s.t === 0) for (const cell of this.cells) cell.hotUntil = 0;
    this.glitch(s);
    this.cells.forEach((cell, i) => {
      const near =
        s.moved &&
        s.stir &&
        Math.abs(cell.x - x) < em * 0.5 &&
        Math.abs(cell.y - y) < lh * 0.6;
      if (near) cell.hotUntil = s.t + 0.12 + Math.random() * 0.16;

      const hidden = s.t < i * 0.012;
      if (cell.letter === " " || (hidden && !s.still)) {
        cell.el.textContent = "\u00a0";
        cell.el.className = "";
        return;
      }
      const solved = !s.rate || (s.t >= cell.solvedAt && s.t >= cell.hotUntil);
      cell.el.textContent = solved ? cell.letter : randomSymbol();
      cell.el.className = solved
        ? ""
        : Math.random() < 0.28
          ? "filled"
          : "scrambled";
    });
  }

  textOpacity() {
    return 0;
  }

  setPalette() {}

  dispose() {}
}
