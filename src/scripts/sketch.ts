import { createGeometry, placeDrawing, wordFont } from "./menu/geometry";
import { Chain } from "./menu/materials/chain";
import { Doodle } from "./menu/materials/doodle";
import { Graphite } from "./menu/materials/graphite";
import { FRAME, Motion, reducedMotion } from "./menu/motion";
import { readPalette, type Palette } from "./menu/palette";
import type { Geometry, Material } from "./menu/types";

/*
 * Drawings inside a page, made like the words in the menu: headings that have a
 * [data-sketch-word], and drawings that point at the [data-sketch-mark]s inside
 * them, in the padding above each one. Each one
 * draws itself in when it scrolls into view and then slows to a stop, so that
 * nothing moves beside the text. Pointing at it gets it going again. A mark
 * gets [data-reached] once the drawing has finished pointing at it.
 */
const MATERIALS: Record<string, (palette: Palette) => Material> = {
  graphite: (palette) => new Graphite(palette),
  chain: (palette) => new Chain(palette),
  doodle: (palette) => new Doodle(palette),
};

/** How long a drawing plays before it slows down, in milliseconds. */
const ENTRANCE = 1500;

class Sketch {
  private readonly word: HTMLElement | null;
  private readonly marks: HTMLElement[];
  private readonly material: Material;
  private readonly motion = new Motion();
  private readonly controller = new AbortController();
  private readonly observer: IntersectionObserver;
  private g: Geometry | null = null;
  private size = "";
  private raf = 0;
  private time = 0;
  private lastDraw = 0;
  private playUntil = 0;
  private seen = false;
  private pointer: { x: number; y: number } | null = null;

  constructor(
    private readonly el: HTMLElement,
    create: (palette: Palette) => Material,
  ) {
    this.word = el.querySelector("[data-sketch-word]");
    this.marks = [...el.querySelectorAll<HTMLElement>("[data-sketch-mark]")];
    this.material = create(readPalette(el));
    this.observer = new IntersectionObserver(
      ([entry]) => {
        // A tall drawing may never fit on the screen, so filling half is enough.
        const { intersectionRatio, intersectionRect } = entry;
        if (
          intersectionRatio < 0.6 &&
          intersectionRect.height < innerHeight / 2
        )
          return;
        this.observer.disconnect();
        this.seen = true;
        this.playUntil = performance.now() + ENTRANCE;
        this.wake();
      },
      { threshold: [0.1, 0.2, 0.4, 0.6] },
    );
    void this.start();
  }

  private async start() {
    if (this.word) {
      const { fontFamily, fontSize } = getComputedStyle(this.word);
      await document.fonts.load(
        wordFont(parseFloat(fontSize), fontFamily),
        this.word.textContent ?? "",
      );
    } else await document.fonts.ready;
    if (this.controller.signal.aborted || this.material.failed) return;
    this.material.el.setAttribute("aria-hidden", "true");
    this.el.append(this.material.el);
    this.size = this.measure();
    this.layout();
    this.listen();
    this.observer.observe(this.material.el);
  }

  /** Changes when the drawing has to be laid out again. */
  private measure() {
    return this.word
      ? getComputedStyle(this.word).fontSize
      : `${this.el.clientWidth} ${this.el.clientHeight}`;
  }

  private createGeometry(): Geometry | null {
    const { el, word } = this;
    if (!word) {
      const marks = this.marks.map((mark) => ({
        x: mark.offsetLeft,
        y: mark.offsetTop,
        h: parseFloat(getComputedStyle(mark).paddingTop),
      }));
      const w = el.clientWidth;
      const h = Math.max(0, ...marks.map((mark) => mark.y + mark.h));
      if (!w || !h) return null;
      const text = {
        em: 0,
        lh: 0,
        pad: 0,
        base: 0,
        baselines: [],
        lines: [],
        font: "",
      };
      return { ...text, w, h, marks };
    }
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return null;
    const { fontFamily: family, fontSize } = getComputedStyle(word);
    const text = word.textContent ?? "";
    context.font = wordFont(100, family);
    const widthInEm = context.measureText(text).width / 100;
    const em = parseFloat(fontSize);
    return createGeometry(context, { lines: [text], em, widthInEm, family });
  }

  private layout() {
    this.g = this.createGeometry();
    if (!this.g) return;
    this.material.layout(this.g);
    placeDrawing(this.material.el, this.g);
  }

  private listen() {
    const { signal } = this.controller;
    const { el } = this;
    el.addEventListener(
      "pointermove",
      (event) => {
        const over = this.isOverDrawing(event.clientY);
        this.pointer = over ? { x: event.clientX, y: event.clientY } : null;
        if (over) this.wake();
      },
      { signal },
    );
    for (const type of ["pointerleave", "pointercancel"] as const)
      el.addEventListener(type, () => (this.pointer = null), { signal });
    document.addEventListener(
      "theme:change",
      () => {
        this.material.setPalette(readPalette(el));
        this.redraw();
      },
      { signal },
    );
    window.addEventListener(
      "resize",
      () => {
        const size = this.measure();
        if (size === this.size) return;
        this.size = size;
        this.layout();
        this.redraw();
      },
      { signal },
    );
    reducedMotion.addEventListener("change", () => this.redraw(), { signal });
  }

  /** Pointing at the text under a drawing doesn't count. */
  private isOverDrawing(clientY: number) {
    const marks = this.g?.marks;
    if (!marks) return true;
    const y = clientY - this.el.getBoundingClientRect().top;
    return marks.some((mark) => y >= mark.y && y < mark.y + mark.h);
  }

  /** Paints the same moment again. */
  private redraw() {
    if (this.seen) this.draw(0, 0);
  }

  private wake() {
    if (reducedMotion.matches) {
      this.redraw();
      return;
    }
    if (this.raf || !this.seen) return;
    // Time spent at rest doesn't count.
    this.lastDraw = performance.now() - FRAME;
    this.raf = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    const { material, motion } = this;
    this.raf = requestAnimationFrame(this.tick);
    const gap = now - this.lastDraw;
    if (gap < FRAME - 3) return;
    const dt = Math.min(gap, 2 * FRAME) / 1000;
    this.lastDraw = now;
    const running = !!this.pointer || now < this.playUntil;
    const busy = material.isBusy?.(this.time) ?? false;
    const rate = motion.step(running, busy, dt);
    const resting = rate === 0 && !material.isMoving?.();
    this.draw(dt * rate, dt);
    if (resting || material.failed || reducedMotion.matches) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  };

  /** `dt` is on the drawing's own clock, `real` on the wall's. */
  private draw(dt: number, real: number) {
    const { g, material, motion } = this;
    if (!g) return;
    if (material.failed) {
      this.el.removeAttribute("data-drawn");
      material.el.remove();
      return;
    }
    const still = reducedMotion.matches;
    const t = (this.time += dt);
    const box = (this.word ?? this.el).getBoundingClientRect();
    const pointer = this.pointer && {
      x: this.pointer.x - box.left + g.pad,
      y: this.pointer.y - box.top + g.pad,
    };
    const light = motion.light(pointer, g, t, real);
    material.draw({
      t,
      dt,
      real,
      mx: light.x,
      my: light.y,
      px: pointer?.x ?? light.x,
      py: pointer?.y ?? light.y,
      moved: !!pointer,
      stir: !!pointer,
      still,
      step: true,
      rate: still ? 0 : Math.min(1, motion.rate),
      boil: still ? 0 : Math.floor(t * 2.5),
    });
    this.el.setAttribute("data-drawn", "");
    for (const mark of this.marks.slice(0, material.marksReached ?? 0))
      mark.setAttribute("data-reached", "");
  }

  dispose() {
    this.controller.abort();
    this.observer.disconnect();
    cancelAnimationFrame(this.raf);
    this.material.dispose();
  }
}

let sketches: Sketch[] = [];

function sync() {
  for (const sketch of sketches) sketch.dispose();
  sketches = [];
  for (const el of document.querySelectorAll<HTMLElement>("[data-sketch]")) {
    const create = MATERIALS[el.dataset.sketch ?? ""];
    if (create) sketches.push(new Sketch(el, create));
  }
}

document.addEventListener("astro:after-swap", sync);
sync();
