import { navigate } from "astro:transitions/client";
import { FeaturedArrow } from "./featured-arrow";
import {
  createGeometry,
  placeDrawing,
  WEIGHT_AWAKE,
  wordFont,
} from "./geometry";
import { Blocks } from "./materials/blocks";
import { Cipher } from "./materials/cipher";
import { Faces } from "./materials/faces";
import { Graphite } from "./materials/graphite";
import { PianoRoll } from "./materials/piano-roll";
import { clamp, easeInOut, easeOutBack, lerp } from "./math";
import { FRAME, Motion, reducedMotion } from "./motion";
import { css, mixRgb, readPalette, type Palette } from "./palette";
import type { FrameState, Geometry, Material } from "./types";
import type { SectionId } from "@data/sections";

const MATERIALS: Record<SectionId, (palette: Palette) => Material> = {
  "ai-safety-fieldbuilding": (palette) => new Blocks(palette),
  "software-engineering": () => new Cipher(),
  music: (palette) => new PianoRoll(palette),
  blog: (palette) => new Graphite(palette),
  about: (palette) => new Faces(palette),
};

/** How much a word grows when it wakes. */
const GROWTH = 2.2;
const WEIGHT_IDLE = 580;
/** Height of a resting row, as a multiple of the resting font size. */
const ROW = 1.26;
/** Below this width, long labels break over several lines. */
const NARROW = 480;

/*
 * On a section page the heading slows to a stop once its entrance is done, so
 * nothing moves beside the text while someone reads. Pointing at it brings it
 * back up to speed: see motion.ts. In milliseconds.
 */
const PLAY = 150;
const ENTRANCE = 1400;

/*
 * Back on the home page, the section that was open stays awake for LINGER: time
 * to slide into its row and be seen there. In milliseconds.
 */
const LINGER = 620;

const LONG_AGO = -1e9;

interface Item {
  id: SectionId;
  href: string;
  label: string;
  narrowLines: string[];
  li: HTMLLIElement;
  link: HTMLAnchorElement;
  text: HTMLElement;
  material: Material;
  g: Geometry;
  /** Extra room below the word while it is awake, for the selected writings. */
  extra: number;

  /** Size: 0 at rest, 1 awake. It moves from `sizeFrom` to `sizeTo`. */
  size: number;
  sizeFrom: number;
  sizeTo: 0 | 1;
  sizeAt: number;

  /** Visibility: 0 hidden, 1 shown. */
  visibility: number;
  visibilityFrom: number;
  visibilityTo: 0 | 1;
  visibilityAt: number;

  /** Position, and the offset it slides away when the order changes. */
  y: number | null;
  slideFrom: number | null;
  slideOffset: number;
  slideAt: number;

  /** The material's own clock, which can run slower than real time. */
  awake: boolean;
  startedAt: number;
  lastDraw: number;
  motion: Motion;
  firstDraw: boolean;
  resting: boolean;
  needsDraw: boolean;
  textOpacity: number;
  lineCount: number;
}

/**
 * The big menu. On the home page it lists every section, and the word under
 * the pointer wakes up. On a section page only that section's word shows, as
 * the page heading.
 *
 * Two clocks run here. Position, size and color follow the screen's own
 * refresh rate. What each material draws steps at a low rate, starting with a
 * drawing on the very first frame after a hover.
 */
export class Menu {
  private readonly items: Item[];
  private readonly list: HTMLUListElement;
  private readonly back: HTMLAnchorElement | null;
  private readonly featured: HTMLElement | null;
  private readonly featuredItem: Item | undefined;
  private readonly arrow: FeaturedArrow | null = null;
  private readonly controller = new AbortController();
  private palette: Palette;

  private em = 0;
  private idle = 0;
  /** The section page that is open, or -1 on the home page. */
  private open = -1;
  private active = -1;
  private order: number[];

  /** Distance from the top of the page. */
  private top = 0;
  private topNow: number | null = null;
  private topFrom = 0;
  private topAt = LONG_AGO;

  private pointerX = 0;
  private pointerY = 0;
  private pointerMoved = false;
  private pointerStirred = false;
  private wokeByTouch = false;

  private raf = 0;
  private lastStep = 0;
  private forceStep = false;
  private busyUntil = 0;
  private heldAwakeUntil = 0;
  private tour = 0;
  private lingerTimer = 0;
  private resizeTimer = 0;
  private started = false;

  constructor(readonly nav: HTMLElement) {
    const list = nav.querySelector("ul");
    if (!list) throw new Error("The menu has no list");
    this.list = list;
    this.palette = readPalette(nav);
    this.back = nav.querySelector("[data-menu-back]");
    this.featured = nav.querySelector("[data-menu-featured]");
    this.items = Array.from(list.children, (li) =>
      this.createItem(li as HTMLLIElement),
    );
    this.order = this.items.map((_, i) => i);
    this.featuredItem = this.featured
      ? this.items.find((item) => item.id === "blog")
      : undefined;
    const canvas = this.featured?.querySelector("canvas");
    if (canvas) this.arrow = new FeaturedArrow(canvas, this.palette);
    void this.start();
  }

  private createItem(li: HTMLLIElement): Item {
    const link = li.querySelector("a")!;
    const text = link.querySelector<HTMLElement>(".word")!;
    const id = li.dataset.section as SectionId;
    const material = MATERIALS[id](this.palette);
    if (!material.failed) {
      material.el.setAttribute("aria-hidden", "true");
      link.append(material.el);
    }
    return {
      id,
      href: link.pathname,
      label: link.getAttribute("aria-label") ?? "",
      narrowLines: JSON.parse(li.dataset.lines ?? "[]"),
      li,
      link,
      text,
      material,
      g: { em: 0, lh: 0, pad: 0, base: 0, lines: [], w: 0, h: 0, font: "" },
      extra: 0,
      size: 0,
      sizeFrom: 0,
      sizeTo: 0,
      sizeAt: LONG_AGO,
      visibility: 1,
      visibilityFrom: 1,
      visibilityTo: 1,
      visibilityAt: LONG_AGO,
      y: null,
      slideFrom: null,
      slideOffset: 0,
      slideAt: LONG_AGO,
      awake: false,
      startedAt: 0,
      lastDraw: 0,
      motion: new Motion(),
      firstDraw: false,
      resting: false,
      needsDraw: false,
      textOpacity: 1,
      lineCount: 1,
    };
  }

  private async start() {
    // The materials trace the letters, so the fonts have to be there first.
    const probe = document.createElement("span");
    probe.className = "cipher";
    this.nav.append(probe);
    const mono = getComputedStyle(probe).fontFamily;
    probe.remove();
    const rounded = getComputedStyle(this.nav).fontFamily;
    await Promise.allSettled([
      document.fonts.load(`${WEIGHT_AWAKE} 40px ${rounded}`),
      document.fonts.load(`700 40px ${mono}`),
    ]);
    if (this.controller.signal.aborted) return;

    this.open = this.findOpen();
    this.nav.dataset.ready = "";
    this.layout();
    this.arrange();
    if (this.open >= 0) {
      // Arriving straight on a section page: the heading is already in place.
      this.wake(this.open);
      const item = this.items[this.open];
      item.size = item.sizeFrom = 1;
      this.heldAwakeUntil = performance.now() + PLAY;
    }
    this.items.forEach((item) => {
      item.slideFrom = null;
      item.visibility = item.visibilityFrom = item.visibilityTo;
    });
    this.started = true;
    this.frame(performance.now(), true);
    this.kick(true);
    this.listen();
    // Phones can report a taller window before the first layout.
    requestAnimationFrame(() => {
      this.setTop(true);
      this.kick(true);
    });
    if (
      this.open < 0 &&
      !reducedMotion.matches &&
      matchMedia("(hover: none)").matches
    )
      this.startTour();
  }

  dispose() {
    this.controller.abort();
    cancelAnimationFrame(this.raf);
    clearTimeout(this.tour);
    clearTimeout(this.lingerTimer);
    clearTimeout(this.resizeTimer);
    this.items.forEach((item) => item.material.dispose());
  }

  /**
   * Call after a navigation. The menu itself stays on the page. Returns
   * whether a different section opened.
   */
  route(): boolean {
    if (!this.started) return false;
    const next = this.findOpen();
    if (next === this.open) return false;
    const previous = this.open;
    this.open = next;
    this.heldAwakeUntil = performance.now() + PLAY;
    this.setTop();
    this.arrange();
    if (next >= 0) this.wake(next);
    else {
      // Wherever the pointer was, the rows have moved from under it.
      this.pointerMoved = false;
      this.linger();
      if (document.activeElement === this.back)
        this.items[previous]?.link.focus({ preventScroll: true });
    }
    this.settle();
    return true;
  }

  refreshPalette() {
    this.palette = readPalette(this.nav);
    this.arrow?.setPalette(this.palette);
    for (const item of this.items) {
      item.material.setPalette(this.palette);
      item.needsDraw = true;
    }
    this.kick(true);
  }

  private findOpen() {
    return this.items.findIndex((item) =>
      location.pathname.startsWith(item.href),
    );
  }

  /* ---------- layout ---------- */

  private wordHeight(item: Item, awake: boolean) {
    return awake
      ? item.g.lh * item.g.lines.length + this.em * 0.34
      : this.idle * ROW;
  }

  private rowHeight(item: Item, awake: boolean) {
    const extra = awake && this.open < 0 ? item.extra : 0;
    return this.wordHeight(item, awake) + extra;
  }

  /** The widths and the largest size are set in SectionNav.astro. */
  private layout() {
    const { nav, featured } = this;
    const width = nav.clientWidth;
    const style = getComputedStyle(nav);
    const narrow = width < NARROW;
    this.em = parseFloat(style.fontSize);
    this.idle = Math.max(20, this.em / GROWTH);

    if (featured && this.featuredItem) {
      const fontSize = Math.max(15, this.idle * 0.46);
      featured.style.fontSize = `${fontSize}px`;
      featured.style.paddingLeft = `${this.idle * 0.95}px`;
      this.featuredItem.extra = featured.offsetHeight + this.idle * 0.5;
      const titles = [...featured.querySelectorAll("p")];
      this.arrow?.layout(
        this.idle,
        // The first arrow points at "featured:", and the rest reach further in,
        // to the middle of the first line of their title.
        titles.map((title, i) => [
          i ? title.offsetLeft : this.idle * 0.95,
          title.offsetTop + fontSize * 0.7,
        ]),
      );
    }

    const context = document.createElement("canvas").getContext("2d")!;
    const family = style.fontFamily;
    for (const item of this.items) {
      const lines = narrow ? item.narrowLines : [item.label];
      context.font = wordFont(100, family);
      const widthInEm = item.material.isText
        ? Cipher.width(lines)
        : Math.max(...lines.map((l) => context.measureText(l).width / 100));
      // Most words share one size. The ones that would be too wide shrink.
      const em = Math.min(this.em, width / widthInEm);
      item.g = createGeometry(context, { lines, em, widthInEm, family });
      item.link.style.fontSize = `${em}px`;
      item.needsDraw = true;
      if (item.material.failed) continue;
      item.material.layout(item.g);
      if (!item.material.isText) placeDrawing(item.material.el, item.g);
    }
    this.setTop(true);
  }

  /** The room between the back link and an open word. */
  private spaceAbove() {
    if (!this.back) return 0;
    return parseFloat(getComputedStyle(this.back).marginBottom) || 0;
  }

  private setTop(immediate = false) {
    const rest = this.items.length * this.idle * ROW;
    const next =
      this.open < 0
        ? Math.max(28, (innerHeight - rest) * 0.47)
        : Math.max(64, innerHeight * 0.085) + this.spaceAbove();
    if (next === this.top && !immediate) return;
    this.topFrom = this.topNow ?? next;
    this.top = next;
    this.topAt = immediate ? LONG_AGO : performance.now();
  }

  private isShown(i: number) {
    return this.open < 0 || i === this.open;
  }

  private arrange() {
    const now = performance.now();
    const all = this.items.map((_, i) => i);
    const home = this.open < 0;
    this.order = home
      ? all
      : [this.open, ...all.filter((i) => i !== this.open)];
    this.items.forEach((item, i) => {
      const shown = this.isShown(i);
      item.slideFrom = item.y;
      item.slideAt = now;
      const to = shown ? 1 : 0;
      if (item.visibilityTo !== to) {
        item.visibilityFrom = item.visibility;
        item.visibilityTo = to;
        item.visibilityAt = now;
      }
      item.link.tabIndex = home ? 0 : -1;
      item.li.toggleAttribute("inert", !shown);
      if (i === this.open) item.link.setAttribute("aria-current", "page");
      else item.link.removeAttribute("aria-current");
    });
    this.nav.toggleAttribute("data-open", !home);
    if (this.back) this.back.tabIndex = home ? -1 : 0;
    this.busyUntil = now + 520;
    this.kick(true);
  }

  /** Uses where rows are heading, not where they are, so it can't flicker. */
  private rowAt(y: number) {
    if (this.open >= 0) return this.open;
    let bottom = this.top - (this.topNow ?? this.top);
    for (const i of this.order) {
      bottom += this.rowHeight(this.items[i], i === this.active);
      if (y < bottom) return i;
    }
    return this.order[this.order.length - 1];
  }

  /* ---------- waking and sleeping ---------- */

  private wake(i: number) {
    clearTimeout(this.lingerTimer);
    if (i === this.active) return;
    this.active = i;
    this.settle();
  }

  /** Puts the awake word to sleep after a moment, unless something else does. */
  private linger() {
    if (reducedMotion.matches) {
      this.wake(-1);
      return;
    }
    clearTimeout(this.lingerTimer);
    this.lingerTimer = window.setTimeout(() => this.wake(-1), LINGER);
  }

  private settle() {
    const now = performance.now();
    this.items.forEach((item, i) => {
      const to = i === this.active ? 1 : 0;
      if (item.sizeTo === to) return;
      item.sizeFrom = item.size;
      item.sizeTo = to;
      item.sizeAt = now;
      if (!to) return;
      item.startedAt = item.lastDraw = now;
      item.awake = true;
      item.firstDraw = true;
      item.resting = false;
    });
    this.kick(true);
  }

  /** On a section page, the heading rests when nobody points at it. */
  private isRunning(item: Item, now: number, box: DOMRect) {
    const x = this.pointerX - box.left;
    const y = this.pointerY - box.top;
    const pointedAt =
      this.pointerMoved &&
      x >= 0 &&
      x < item.g.w - item.g.pad &&
      y >= 0 &&
      y < this.rowHeight(item, true);
    if (pointedAt) this.heldAwakeUntil = Math.max(this.heldAwakeUntil, now);
    return (
      this.open < 0 ||
      reducedMotion.matches ||
      now <= this.heldAwakeUntil ||
      now - item.startedAt < ENTRANCE
    );
  }

  private kick(step = false) {
    if (step) this.forceStep = true;
    if (!this.raf && this.started)
      this.raf = requestAnimationFrame(() => this.loop());
  }

  private loop() {
    this.raf = 0;
    const now = performance.now();
    const step = this.forceStep || now - this.lastStep >= FRAME - 3;
    if (step) {
      this.forceStep = false;
      this.lastStep = now;
    }
    this.frame(now, step);
    const moving = this.items.some(
      (item) =>
        item.size !== item.sizeTo ||
        (item.awake && !reducedMotion.matches && !item.resting),
    );
    if (moving || this.topNow !== this.top || now < this.busyUntil) this.kick();
  }

  private frame(now: number, step: boolean) {
    const still = reducedMotion.matches;
    const topT = clamp((now - this.topAt) / 460);
    const topNow = (this.topNow =
      still || topT >= 1
        ? this.top
        : lerp(this.topFrom, this.top, easeInOut(topT)));
    const box = this.nav.getBoundingClientRect();
    const oldTop = parseFloat(this.nav.style.marginTop) || topNow;
    let y = 0;

    for (const i of this.order) {
      const item = this.items[i];
      const { g } = item;
      const awake = item.sizeTo === 1;

      const visibleT = still
        ? 1
        : clamp((now - item.visibilityAt) / (item.visibilityTo ? 280 : 200));
      item.visibility =
        visibleT >= 1
          ? item.visibilityTo
          : lerp(item.visibilityFrom, item.visibilityTo, easeInOut(visibleT));

      const sizeT = still
        ? 1
        : clamp((now - item.sizeAt) / (awake ? 420 : 260));
      item.size =
        sizeT >= 1
          ? item.sizeTo
          : lerp(
              item.sizeFrom,
              item.sizeTo,
              awake ? easeOutBack(sizeT) : easeInOut(sizeT),
            );

      const size = clamp(item.size);
      const scale = lerp(this.idle / g.em, 1, item.size);
      const lines = awake ? g.lines : [item.label];
      const wordHeight =
        lerp(
          this.wordHeight(item, false),
          this.wordHeight(item, true),
          item.size,
        ) * item.visibility;
      const rowHeight =
        lerp(
          this.rowHeight(item, false),
          this.rowHeight(item, true),
          item.size,
        ) * item.visibility;

      // When the order changes, every word slides from where it was.
      if (item.slideFrom !== null) {
        item.slideOffset = item.slideFrom - y;
        item.slideFrom = null;
      }
      const slideT = still ? 1 : clamp((now - item.slideAt) / 420);
      const rowTop = (item.y = y + item.slideOffset * (1 - easeInOut(slideT)));
      const wordTop = rowTop + (wordHeight - g.lh * lines.length * scale) / 2;

      if (item === this.featuredItem)
        this.placeFeatured(
          item,
          rowTop + wordHeight,
          // Coming back from the blog, they wait for the word to get there.
          clamp(size * 2 - 1) * easeInOut(slideT),
          now,
          step,
        );

      if (item.lineCount !== lines.length) {
        item.lineCount = lines.length;
        item.text.innerText = lines.join("\n");
      }
      item.li.style.transform = `translate(0, ${wordTop.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      item.li.style.zIndex = awake ? "2" : "1";
      item.text.style.fontWeight = String(
        Math.round(lerp(WEIGHT_IDLE, WEIGHT_AWAKE, size)),
      );
      item.text.style.color = css(
        mixRgb(this.palette.idle, this.palette.ink, size),
      );

      this.drawMaterial(item, now, step, box, {
        scale,
        top: wordTop - oldTop + topNow,
        size,
      });
      item.text.style.opacity = String(
        item.textOpacity * clamp(item.visibility * 1.6 - 0.6),
      );
      y += rowHeight;
    }

    if (step) this.pointerStirred = false;
    const height =
      this.open < 0 ? y : this.rowHeight(this.items[this.open], true);
    this.list.style.height = `${y}px`;
    this.nav.style.height = `${height}px`;
    this.nav.style.marginTop = `${topNow}px`;
  }

  private drawMaterial(
    item: Item,
    now: number,
    step: boolean,
    box: DOMRect,
    at: { scale: number; top: number; size: number },
  ) {
    const { material, g } = item;
    if (!item.awake || material.failed) {
      item.textOpacity = 1;
      return;
    }
    const { style } = material.el;

    if (item.sizeTo === 0) {
      item.textOpacity = material.isText ? 1 : 1 - at.size;
      style.opacity = String(at.size);
      if (material.isText || item.size === 0) style.visibility = "hidden";
      if (item.size === 0) item.awake = false;
      return;
    }
    if (!step && !material.everyFrame) return;

    const { motion } = item;
    const moved = this.pointerMoved;
    // The pointer in this word's own coordinates.
    const pointer = moved
      ? {
          x: (this.pointerX - box.left) / at.scale + g.pad,
          y: (this.pointerY - box.top - at.top) / at.scale + g.pad,
        }
      : null;
    const gap = now - item.lastDraw;
    // Time spent at rest doesn't count.
    const real = Math.min(gap, item.resting ? 16 : 120) / 1000;
    if (item.firstDraw) motion.reset(pointer);
    else
      motion.step(
        this.isRunning(item, now, box),
        material.isBusy?.((now - item.startedAt) / 1000) ?? false,
        real,
      );
    const { rate } = motion;
    const elapsed = real * rate * 1000;
    item.lastDraw = now;
    item.startedAt += gap - elapsed;
    const wasResting = item.resting;
    item.resting = rate === 0;
    // One last drawing, at rest.
    if (item.resting && !wasResting) item.needsDraw = true;
    if (item.resting && !item.needsDraw) return;
    item.needsDraw = false;

    const t = item.firstDraw ? 0 : (now - item.startedAt) / 1000;
    item.firstDraw = false;
    const light = motion.light(pointer, g, t, real);
    const state: FrameState = {
      t,
      dt: elapsed / 1000,
      real,
      mx: light.x,
      my: light.y,
      px: pointer?.x ?? light.x,
      py: pointer?.y ?? light.y,
      moved,
      stir: this.pointerStirred,
      still: reducedMotion.matches,
      step,
      rate: reducedMotion.matches ? 0 : Math.min(1, rate),
      boil: reducedMotion.matches ? 0 : Math.floor(t * 2.5),
    };
    material.draw(state);
    item.textOpacity = material.textOpacity(state);
    style.opacity = "1";
    style.visibility = "inherit";
  }

  private placeFeatured(
    item: Item,
    y: number,
    opacity: number,
    now: number,
    step: boolean,
  ) {
    const { featured } = this;
    if (!featured) return;
    const live = this.open < 0 && item.sizeTo === 1;
    featured.style.transform = `translate(0, ${(y + this.idle * 0.1).toFixed(2)}px)`;
    featured.style.opacity = String(this.open < 0 ? opacity : 0);
    featured.toggleAttribute("data-live", live);
    if (live && step) {
      const t = item.firstDraw ? 0 : (now - item.startedAt) / 1000;
      this.arrow?.draw(t, reducedMotion.matches);
    }
  }

  /* ---------- input ---------- */

  private listen() {
    const { nav } = this;
    const { signal } = this.controller;
    const on = <K extends keyof HTMLElementEventMap>(
      type: K,
      listener: (event: HTMLElementEventMap[K]) => void,
    ) => nav.addEventListener(type, listener, { signal });
    const isTouch = (event: PointerEvent) => event.pointerType === "touch";

    on("pointermove", (event) => {
      this.stopTour();
      if (this.isBack(event) || (isTouch(event) && !event.buttons)) return;
      if (!isTouch(event) && this.isOutside(event)) {
        this.leave();
        return;
      }
      this.wake(this.pointAt(event));
      this.kick();
    });
    on("pointerdown", (event) => {
      this.stopTour();
      if (this.isBack(event) || this.isFeatured(event)) return;
      const i = this.pointAt(event);
      this.wokeByTouch = isTouch(event) && i !== this.active;
      this.wake(i);
    });
    on("pointerleave", (event) => {
      if (!isTouch(event) && this.isOutside(event)) this.leave();
    });
    on("focusin", (event) => {
      const target = event.target as HTMLElement;
      if (!target.matches(":focus-visible") || this.isBack(event)) return;
      this.stopTour();
      this.pointerMoved = false;
      const item = this.isFeatured(event)
        ? this.featuredItem
        : this.items.find((item) => item.link === target);
      if (item) this.wake(this.items.indexOf(item));
    });
    on("focusout", (event) => {
      if (this.isBack(event)) return;
      if (!this.pointerMoved && !nav.contains(event.relatedTarget as Node))
        this.wake(this.open);
    });
    on("click", (event) => this.click(event));

    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape" && this.open >= 0 && !event.defaultPrevented)
          this.goHome();
      },
      { signal },
    );
    // The mouse left the window.
    document.documentElement.addEventListener(
      "pointerleave",
      (event) => {
        if (!isTouch(event)) this.leave();
      },
      { signal },
    );

    let width = innerWidth;
    window.addEventListener(
      "resize",
      () => {
        clearTimeout(this.resizeTimer);
        this.resizeTimer = window.setTimeout(() => {
          if (innerWidth === width) this.setTop(true);
          else {
            width = innerWidth;
            this.layout();
          }
          this.kick(true);
        }, 120);
      },
      { signal },
    );
    reducedMotion.addEventListener("change", () => this.kick(true), { signal });
  }

  private click(event: MouseEvent) {
    // The back link and the selected writings are ordinary links, and so is
    // anything opened in a new tab.
    if (this.isBack(event) || this.isFeatured(event)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    // Stops Astro's own link handling, which would navigate a second time.
    event.stopPropagation();
    // On touch, the first tap wakes a word and the second opens it.
    if (this.wokeByTouch) {
      this.wokeByTouch = false;
      return;
    }
    if (this.open >= 0) {
      const { g } = this.items[this.open];
      const x = event.clientX - this.nav.getBoundingClientRect().left;
      if (x < g.w - g.pad) this.goHome();
      return;
    }
    const link = (event.target as Element).closest("a");
    const item =
      event.detail === 0
        ? this.items.find((item) => item.link === link)
        : this.items[this.active];
    if (item) void navigate(item.href);
  }

  private goHome() {
    this.pointerMoved = false;
    void navigate("/");
  }

  private leave() {
    // The menu can also move out from under a pointer that woke nothing.
    if (!this.pointerMoved) return;
    this.pointerMoved = false;
    this.wake(this.open);
  }

  private pointAt(event: PointerEvent) {
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    this.pointerMoved = this.pointerStirred = true;
    return this.rowAt(event.clientY - this.nav.getBoundingClientRect().top);
  }

  private isBack(event: Event) {
    return !!this.back?.contains(event.target as Node);
  }

  private isFeatured(event: Event) {
    return !!(event.target as Element).closest("[data-menu-featured] a");
  }

  /**
   * The list's edge moves while words grow and shrink, so the pointer only
   * counts as gone if it's outside where the list will settle.
   */
  private isOutside(event: PointerEvent) {
    const box = this.nav.getBoundingClientRect();
    const y = event.clientY - box.top + (this.topNow ?? this.top) - this.top;
    const height = this.order.reduce(
      (sum, i) =>
        this.isShown(i)
          ? sum + this.rowHeight(this.items[i], i === this.active)
          : sum,
      0,
    );
    return (
      event.clientX <= box.left ||
      event.clientX >= box.right ||
      y < 0 ||
      y >= height - 1
    );
  }

  /** Phones have no hover, so each word wakes once, until the first touch. */
  private startTour(i = 0) {
    if (i > this.items.length) return;
    this.tour = window.setTimeout(
      () => {
        if (this.open >= 0) return;
        this.wake(i < this.items.length ? i : -1);
        this.startTour(i + 1);
      },
      i ? 1500 : 500,
    );
  }

  private stopTour() {
    clearTimeout(this.tour);
  }
}
