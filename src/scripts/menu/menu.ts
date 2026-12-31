import { navigate } from "astro:transitions/client";
import { FeaturedArrow } from "./featured-arrow";
import {
  createGeometry,
  LINE_HEIGHT,
  placeDrawing,
  textHeight,
  WEIGHT_AWAKE,
  wordFont,
} from "./geometry";
import { Blocks } from "./materials/blocks";
import { Completion } from "./materials/completion";
import { Faces } from "./materials/faces";
import { Graphite } from "./materials/graphite";
import { Music } from "./materials/music";
import {
  clamp,
  easeInOut,
  easeInOutSoft,
  easeOutBack,
  easeSettle,
  lerp,
} from "./math";
import { FRAME, Motion, noHover, reducedMotion } from "./motion";
import { css, mixRgb, readPalette, type Palette } from "./palette";
import type { FrameState, Geometry, Material } from "./types";
import type { SectionId } from "@data/sections";

const MATERIALS: Record<SectionId, (palette: Palette) => Material> = {
  "ai-safety-fieldbuilding": (palette) => new Blocks(palette),
  "software-engineering": () => new Completion(),
  music: (palette) => new Music(palette),
  blog: (palette) => new Graphite(palette),
  about: (palette) => new Faces(palette),
};

/** How much a word grows when it wakes. */
const GROWTH = 2.2;
/** The same on touch screens. */
const TOUCH_GROWTH = 2.8;
const WEIGHT_IDLE = 580;
/** Height of a resting row, as a multiple of the resting font size. */
const ROW = 1.26;
/** The same in the picker, where rows have to be easy to tap. */
const PICKER_ROW = 1.7;
/** Where the picker keeps the chosen word, as a share of the screen. */
const PICKER_MIDDLE = 0.47;
/** How far a finger has to move to count as a swipe, in pixels. */
const SWIPE = 20;
/** The same for a drag to the side. */
const DRAG = 10;
/** How long the picker takes to snap to a word, in milliseconds. */
const SNAP = 340;
/** How far the list gives when there is nothing further to swipe to. */
const GIVE = 22;
/** How far a drawing can reach past the menu on the right, in em. */
const SPILL = 0.25;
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
const LINGER = 500;

/**
 * How long the picker is only plain words before it chooses the first one. They
 * fade in during this: see SectionNav.astro.
 */
const PLAIN = 400;

/**
 * How long the room for the selected writings takes to open and to close, in
 * milliseconds. It opens just ahead of the drawing in it: see featured-arrow.ts.
 */
const OPENING = 1300;
const CLOSING = 360;
/** It starts to open once the words have their new size, so it's one movement. */
const RESIZED = 200;

const LONG_AGO = -1e9;

interface Item {
  id: SectionId;
  href: string;
  label: string;
  narrowLines: string[];
  /** From each narrow line to the next. */
  leading: number[];
  li: HTMLLIElement;
  link: HTMLAnchorElement;
  text: HTMLElement;
  material: Material;
  g: Geometry;
  /** Extra room below the word while it is awake, for the selected writings. */
  extra: number;
  /** How much of that room is open, from 0 to 1. */
  opened: number;
  openedFrom: number;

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
 * On touch screens the home page is a picker instead. The word in the middle is
 * awake, and every swipe snaps to the next one. A tap anywhere opens it, except
 * on another word, which brings that one to the middle. A sideways drag moves
 * the playhead of the piano roll. It starts as a plain list, and the first word
 * wakes after a moment.
 *
 * Two clocks run here. Position, size and color follow the screen's own
 * refresh rate. What each material draws steps at a low rate, starting with a
 * drawing on the very first frame after a hover.
 */
export class Menu {
  private readonly items: Item[];
  private readonly list: HTMLUListElement;
  private readonly back: HTMLAnchorElement | null;
  private readonly stage: HTMLElement;
  private readonly featured: HTMLElement | null;
  private readonly featuredItem: Item | undefined;
  private readonly arrow: FeaturedArrow | null = null;
  /** Where on the screen the words below them start, and where that was at first. */
  private below = 0;
  private belowFrom = 0;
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

  /** The word in the middle of the picker, or -1 while they are all plain. */
  private chosen = -1;
  private snapping = false;
  /** Where a finger landed, until it has swiped or lifted. */
  private touch: { x: number; y: number } | null = null;
  private swiped = false;
  /** A finger is dragging something in the awake word, such as the playhead. */
  private dragging = false;
  /** Someone has done that, so they don't have to be shown how. */
  private hasDragged = false;
  /** A swipe past either end: which way the list gives, and since when. */
  private giveBy = 0;
  private giveAt = LONG_AGO;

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
  private lingerTimer = 0;
  private plainTimer = 0;
  private resizeTimer = 0;
  private started = false;

  constructor(readonly nav: HTMLElement) {
    const list = nav.querySelector("ul");
    const stage = nav.querySelector<HTMLElement>("[data-menu-stage]");
    if (!list || !stage) throw new Error("The menu is missing a part");
    this.list = list;
    this.stage = stage;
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
    li.toggleAttribute("data-draggable", !!material.isDraggable);
    if (!material.failed) {
      material.el.setAttribute("aria-hidden", "true");
      link.append(material.el);
    }
    return {
      id,
      href: link.pathname,
      label: link.getAttribute("aria-label") ?? "",
      narrowLines: JSON.parse(li.dataset.lines ?? "[]"),
      leading: JSON.parse(li.dataset.leading ?? `[${LINE_HEIGHT}]`),
      li,
      link,
      text,
      material,
      g: {
        em: 0,
        lh: 0,
        pad: 0,
        base: 0,
        baselines: [],
        lines: [],
        w: 0,
        h: 0,
        font: "",
      },
      extra: 0,
      opened: 0,
      openedFrom: 0,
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
    probe.className = "completion";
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
      item.opened = item.openedFrom = 1;
      this.heldAwakeUntil = performance.now() + PLAY;
    } else this.wake(this.atRest());
    this.items.forEach((item) => {
      item.slideFrom = null;
      item.visibility = item.visibilityFrom = item.visibilityTo;
    });
    this.started = true;
    // Left on, the words would fade in again whenever the menu changes page.
    void Promise.allSettled(
      this.list
        .getAnimations({ subtree: true })
        .map(({ finished }) => finished),
    ).then(() => this.nav.removeAttribute("data-arriving"));
    if (this.isPicker)
      this.plainTimer = window.setTimeout(() => {
        if (this.isPicker) this.snapTo(0);
      }, PLAIN);
    this.frame(performance.now(), true);
    this.kick(true);
    this.listen();
    // Phones can report a taller window before the first layout.
    requestAnimationFrame(() => {
      this.setTop(true);
      this.kick(true);
    });
  }

  dispose() {
    this.controller.abort();
    cancelAnimationFrame(this.raf);
    clearTimeout(this.lingerTimer);
    clearTimeout(this.plainTimer);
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
    this.arrange();
    if (this.isPicker) this.chosen = previous;
    this.setTop();
    if (next >= 0) this.wake(next);
    else {
      // Wherever the pointer was, the rows have moved from under it.
      this.pointerMoved = false;
      if (!this.isPicker) this.linger();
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

  /* ---------- the picker ---------- */

  private get isPicker() {
    return this.open < 0 && noHover.matches;
  }

  /** The word that is awake when nothing points at one. */
  private atRest() {
    return this.isPicker ? this.chosen : this.open;
  }

  /** Where the list has to start for the chosen word to be in the middle. */
  private pickerTop() {
    if (this.chosen < 0) return this.plainTop();
    let middle = this.wordHeightNow(this.items[this.chosen]) / 2;
    for (const item of this.items.slice(0, this.chosen))
      middle += this.rowHeightNow(item);
    return innerHeight * PICKER_MIDDLE - middle;
  }

  /** Someone chose a word. */
  private choose(i: number) {
    if (i === this.chosen) return;
    // The hint moves on once someone has found out how to choose a word.
    this.nav.dataset.chosen = "";
    this.snapTo(i);
  }

  /** Snaps a word to the middle. */
  private snapTo(i: number) {
    this.chosen = i;
    this.topFrom = this.topNow ?? this.top;
    this.topAt = performance.now();
    this.snapping = true;
    this.wake(i);
  }

  /** One swipe is one word, as soon as the finger has clearly moved. */
  private swipe(event: PointerEvent) {
    if (!this.touch || !event.isPrimary) return;
    const x = event.clientX - this.touch.x;
    const y = event.clientY - this.touch.y;
    if (
      this.items[this.active]?.material.isDraggable &&
      Math.abs(x) >= DRAG &&
      Math.abs(x) > Math.abs(y) * 1.5
    ) {
      this.touch = null;
      this.swiped = this.dragging = this.hasDragged = true;
      this.press(null);
      this.pointAt(event);
      return;
    }
    if (Math.abs(y) < SWIPE || Math.abs(y) < Math.abs(x)) return;
    this.touch = null;
    this.swiped = true;
    this.press(null);
    const next = this.chosen - Math.sign(y);
    if (this.items[next]) this.choose(next);
    else {
      this.giveBy = Math.sign(y) * GIVE;
      this.giveAt = performance.now();
      this.busyUntil = this.giveAt + SNAP + 50;
      this.kick();
    }
  }

  /** Lets go of what a finger was dragging. */
  private drop() {
    if (!this.dragging) return;
    this.dragging = false;
    this.pointerMoved = false;
  }

  /** At either end the list gives a little and springs back. */
  private give(now: number) {
    const t = (now - this.giveAt) / SNAP;
    if (!this.isPicker || t >= 1 || reducedMotion.matches) return 0;
    return this.giveBy * Math.sin(Math.PI * Math.sqrt(t)) * (1 - t);
  }

  /** Marks what a finger is on, or nothing. */
  private press(target: HTMLElement | null) {
    for (const { li } of this.items)
      li.toggleAttribute("data-pressed", li === target);
  }

  /* ---------- layout ---------- */

  private wordHeight(item: Item, awake: boolean) {
    // Tight leading only brings lines closer to each other, not to other words.
    const { em, lh } = item.g;
    const loose = em * LINE_HEIGHT - lh;
    return awake
      ? textHeight(item.g) + loose + this.em * 0.34
      : this.idle * (this.isPicker ? PICKER_ROW : ROW);
  }

  /** The room below a word, as far as it is open. */
  private roomBelow(item: Item) {
    return this.open < 0 ? item.extra * item.opened : 0;
  }

  private rowHeight(item: Item, awake: boolean) {
    return this.wordHeight(item, awake) + (awake ? this.roomBelow(item) : 0);
  }

  /** The height of a word on its way between asleep and awake. */
  private wordHeightNow(item: Item) {
    const asleep = this.wordHeight(item, false);
    const awake = this.wordHeight(item, true);
    // The words below don't bounce along if they are about to slide.
    const size = item.extra ? clamp(item.size) : item.size;
    return lerp(asleep, awake, size) * item.visibility;
  }

  private rowHeightNow(item: Item) {
    return this.wordHeightNow(item) + this.roomBelow(item) * item.visibility;
  }

  /** The widths and the largest size are set in SectionNav.astro. */
  private layout() {
    const { nav, featured } = this;
    const width = nav.clientWidth;
    const style = getComputedStyle(nav);
    const narrow = width < NARROW;
    this.em = parseFloat(style.fontSize);
    this.idle = noHover.matches
      ? Math.max(18, this.em / TOUCH_GROWTH)
      : Math.max(20, this.em / GROWTH);

    if (featured && this.featuredItem) {
      const fontSize = Math.max(15, this.idle * 0.46);
      featured.style.fontSize = `${fontSize}px`;
      this.featuredItem.extra = featured.offsetHeight + this.idle * 0.5;
      const titles = [...featured.querySelectorAll("p")];
      const label = featured.querySelector("span")!;
      this.arrow?.layout(
        this.idle,
        { bottom: label.offsetTop + label.offsetHeight, fontSize },
        // The middle of the first line of each title.
        titles.map((title) => [
          title.offsetLeft,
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
        ? Completion.width(lines)
        : Math.max(...lines.map((l) => context.measureText(l).width / 100));
      // Most words share one size. The ones that would be too wide shrink.
      const { overhang = 0 } = item.material;
      const spill = Math.max(0, overhang - SPILL);
      const em = Math.min(this.em, width / (widthInEm + spill));
      const leading = lines.length > 1 ? item.leading : [LINE_HEIGHT];
      item.g = createGeometry(context, {
        lines,
        em,
        widthInEm,
        family,
        leading,
        overhang,
      });
      item.link.style.fontSize = `${em}px`;
      item.link.style.lineHeight = String(leading[0]);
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

  /** Where the list starts when no word is awake. SectionNav.astro has it too. */
  private plainTop() {
    const row = this.isPicker ? PICKER_ROW : ROW;
    const height = this.items.length * this.idle * row;
    return Math.max(28, (innerHeight - height) * 0.47);
  }

  private setTop(immediate = false) {
    const next = this.isPicker
      ? this.pickerTop()
      : this.open < 0
        ? this.plainTop()
        : Math.max(64, innerHeight * 0.085) + this.spaceAbove();
    if (next === this.top && !immediate) return;
    this.snapping = false;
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
    this.nav.toggleAttribute("data-picker", this.isPicker);
    if (this.back) this.back.tabIndex = home ? -1 : 0;
    this.busyUntil = now + 520;
    this.kick(true);
  }

  /**
   * Uses the size that words are heading for, not the one they have, so it can't
   * flicker. The room below a word opens slowly, so that counts as it is now.
   */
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
    if (i >= 0) {
      // Shows the hint and the theme toggle on touch screens.
      clearTimeout(this.plainTimer);
      this.nav.removeAttribute("data-plain");
    }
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
      item.openedFrom = item.opened;
      if (item === this.featuredItem) this.belowFrom = this.below;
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
        item.opened !== item.sizeTo ||
        (item.awake && !reducedMotion.matches && !item.resting),
    );
    if (moving || this.topNow !== this.top || now < this.busyUntil) this.kick();
  }

  private frame(now: number, step: boolean) {
    const still = reducedMotion.matches;
    const picking = this.isPicker && !still;
    for (const item of this.items) this.resize(item, now, still);
    // The words around the chosen one change size, so this moves with them.
    if (this.isPicker) this.top = this.pickerTop();
    const topT = clamp((now - this.topAt) / (this.snapping ? SNAP : 460));
    const ease = this.snapping ? easeOutBack : easeInOut;
    const topNow = (this.topNow =
      (still || topT >= 1
        ? this.top
        : lerp(this.topFrom, this.top, ease(topT))) + this.give(now));
    const box = this.nav.getBoundingClientRect();
    const oldTop = parseFloat(this.nav.style.marginTop) || topNow;
    let y = 0;

    for (const i of this.order) {
      const item = this.items[i];
      const { g } = item;
      const awake = item.sizeTo === 1;

      const size = clamp(item.size);
      const scale = lerp(this.idle / g.em, 1, item.size);
      // In the picker a word breaks over lines once its drawing covers it.
      const drawn = picking ? clamp((item.size - 0.08) / 0.27) : 1;
      const broken = picking ? item.awake : awake;
      const lines = broken && drawn === 1 ? g.lines : [item.label];
      const room = broken ? textHeight(g) : g.lh;
      const wordHeight = this.wordHeightNow(item);
      if (item === this.featuredItem) {
        const end = topNow + y + wordHeight;
        if (picking && awake) this.glide(item, end, now);
        this.below = end + this.roomBelow(item);
      }
      const rowHeight = this.rowHeightNow(item);

      // When the order changes, every word slides from where it was.
      if (item.slideFrom !== null) {
        item.slideOffset = item.slideFrom - y;
        item.slideFrom = null;
      }
      const slideT = still ? 1 : clamp((now - item.slideAt) / 420);
      const rowTop = (item.y = y + item.slideOffset * (1 - easeInOut(slideT)));
      const wordTop = rowTop + (wordHeight - room * scale) / 2;

      if (item === this.featuredItem)
        this.placeFeatured(
          item,
          rowTop + wordHeight,
          // Coming back from the blog, they wait for the word to get there.
          // When it goes to sleep, they are gone before the room closes.
          (awake ? clamp(size * 2 - 1) : clamp(size * 4 - 3)) *
            easeInOut(slideT),
          now,
          step,
        );

      if (item.lineCount !== lines.length) {
        item.lineCount = lines.length;
        this.setLines(item, lines);
      }
      const height = lines.length > 1 ? textHeight(g) : g.lh;
      item.text.style.translate = `0 ${(room - height) / 2}px`;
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
        picking,
      });
      // Before it breaks, the label has to be gone, or it would jump.
      const underlay =
        picking && (g.lines.length > 1 || !awake)
          ? clamp(item.size * 3 - 1.05)
          : 1;
      const covered = drawn * (1 - item.textOpacity * underlay);
      if (picking && item.awake) item.material.el.style.opacity = String(drawn);
      item.text.style.opacity = String(
        (1 - covered) * clamp(item.visibility * 1.6 - 0.6),
      );
      y += rowHeight;
    }

    if (step) this.pointerStirred = false;
    const height =
      this.open < 0 ? y : this.rowHeight(this.items[this.open], true);
    this.list.style.height = `${y}px`;
    this.nav.style.height = `${height}px`;
    this.nav.style.marginTop = `${topNow}px`;
    this.stage.style.transform = `translateY(${topNow.toFixed(2)}px)`;
  }

  private setLines({ text, leading }: Item, lines: string[]) {
    text.replaceChildren(
      ...lines.map((line, i) => {
        const el = document.createElement("span");
        el.style.display = "block";
        el.textContent = line;
        const gap = leading[Math.min(i, leading.length) - 1] ?? leading[0];
        el.style.marginTop = `${gap - leading[0]}em`;
        return el;
      }),
    );
  }

  private resize(item: Item, now: number, still: boolean) {
    const awake = item.sizeTo === 1;
    const visibleT = still
      ? 1
      : clamp((now - item.visibilityAt) / (item.visibilityTo ? 280 : 200));
    item.visibility =
      visibleT >= 1
        ? item.visibilityTo
        : lerp(item.visibilityFrom, item.visibilityTo, easeInOut(visibleT));

    const [grow, usual] = this.isPicker ? [SNAP, 200] : [420, 260];
    // A word with room below it shrinks and closes that room in one movement.
    const [shrink, easeShrink] =
      item.extra && !this.isPicker
        ? [CLOSING, easeInOutSoft]
        : [usual, easeInOut];
    const sizeT = still
      ? 1
      : clamp((now - item.sizeAt) / (awake ? grow : shrink));
    item.size =
      sizeT >= 1
        ? item.sizeTo
        : lerp(
            item.sizeFrom,
            item.sizeTo,
            awake ? easeOutBack(sizeT) : easeShrink(sizeT),
          );

    const openT = still
      ? 1
      : awake
        ? clamp((now - item.sizeAt - RESIZED) / OPENING)
        : sizeT;
    item.opened =
      openT >= 1
        ? item.sizeTo
        : lerp(
            item.openedFrom,
            item.sizeTo,
            awake ? easeSettle(openT) : easeShrink(openT),
          );
  }

  /**
   * In the picker the list moves to put the chosen word in the middle, which can
   * make the room by itself. So the words below go straight to their new place,
   * and don't follow the list up only to come down again. `end` is where the
   * word above them ends.
   */
  private glide(item: Item, end: number, now: number) {
    if (!item.extra) return;
    const height = this.wordHeight(item, true) + 2 * item.extra;
    const to = innerHeight * PICKER_MIDDLE + height / 2;
    const t = clamp((now - item.sizeAt) / OPENING);
    const room = lerp(this.belowFrom, to, easeSettle(t)) - end;
    item.opened = clamp(Math.max(item.opened, room / item.extra));
  }

  private drawMaterial(
    item: Item,
    now: number,
    step: boolean,
    box: DOMRect,
    at: { scale: number; top: number; size: number; picking: boolean },
  ) {
    const { material, g } = item;
    const { picking } = at;
    if (!item.awake || material.failed) {
      item.textOpacity = 1;
      return;
    }
    const { style } = material.el;

    if (item.sizeTo === 0) {
      // In the picker, drawings made of letters shrink like the others do.
      const swaps = material.isText && !picking;
      item.textOpacity = swaps ? 1 : 1 - at.size;
      style.opacity = String(at.size);
      if (swaps || item.size === 0) style.visibility = "hidden";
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
      cue: picking && !this.touch && !this.hasDragged,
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
      const reached = this.arrow?.draw(t, reducedMotion.matches) ?? Infinity;
      featured
        .querySelectorAll("p")
        .forEach((title, i) =>
          title.toggleAttribute("data-reached", i < reached),
        );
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

    noHover.addEventListener(
      "change",
      () => {
        this.dragging = this.pointerMoved = false;
        if (this.isPicker) this.chosen = Math.max(0, this.chosen);
        this.arrange();
        this.layout();
        this.wake(this.atRest());
        this.kick(true);
      },
      { signal },
    );

    on("pointermove", (event) => {
      if (this.isPicker) {
        if (!this.dragging) this.swipe(event);
        else if (event.isPrimary) this.pointAt(event);
        return;
      }
      if (this.isBack(event) || (isTouch(event) && !event.buttons)) return;
      if (!isTouch(event) && this.isOutside(event)) {
        this.leave();
        return;
      }
      this.wake(this.pointAt(event));
      this.kick();
    });
    on("pointerdown", (event) => {
      if (this.isPicker) {
        this.drop();
        // A second finger is for zooming.
        this.touch = event.isPrimary
          ? { x: event.clientX, y: event.clientY }
          : null;
        this.swiped = false;
        this.pressAt(event);
        return;
      }
      if (this.isBack(event) || this.isFeatured(event)) return;
      const i = this.pointAt(event);
      this.wokeByTouch = isTouch(event) && i !== this.active;
      this.wake(i);
    });
    const release = () => {
      this.drop();
      this.touch = null;
      this.press(null);
    };
    on("pointerup", release);
    on("pointercancel", release);
    on("pointerleave", (event) => {
      if (!isTouch(event) && this.isOutside(event)) this.leave();
    });
    on("focusin", (event) => {
      const target = event.target as HTMLElement;
      if (!target.matches(":focus-visible") || this.isBack(event)) return;
      this.pointerMoved = false;
      const item = this.isFeatured(event)
        ? this.featuredItem
        : this.items.find((item) => item.link === target);
      if (!item) return;
      const i = this.items.indexOf(item);
      if (this.isPicker) this.choose(i);
      else this.wake(i);
    });
    on("focusout", (event) => {
      if (this.isBack(event)) return;
      if (!this.pointerMoved && !nav.contains(event.relatedTarget as Node))
        this.wake(this.atRest());
    });
    on("click", (event) => this.click(event));
    // A finger that rests before it drags would lift the link or open its menu.
    for (const type of ["contextmenu", "dragstart"] as const)
      on(type, (event) => {
        const target = event.target as Element;
        if (this.isPicker && target.closest("[data-draggable]"))
          event.preventDefault();
      });

    document.addEventListener(
      "keydown",
      (event) => {
        if (event.defaultPrevented) return;
        if (event.key === "Escape" && this.open >= 0) this.goHome();
        const { shiftKey, ctrlKey, altKey, metaKey } = event;
        if (event.key !== "Tab" || shiftKey || ctrlKey || altKey || metaKey)
          return;
        // Without a pointer on the word, Tab is for getting around the page.
        const material = this.items[this.active]?.material;
        if (!this.pointerMoved || !material?.pressTab?.()) return;
        event.preventDefault();
        this.kick(true);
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

  /** In the picker, the word a finger is on. Anywhere else is the chosen one. */
  private wordAt(event: MouseEvent) {
    if (this.isOutside(event)) return this.active;
    const i = this.rowAt(event.clientY - this.nav.getBoundingClientRect().top);
    const { right } = this.items[i].link.getBoundingClientRect();
    return event.clientX < right + 24 ? i : this.active;
  }

  /** In the picker, a word reacts as soon as a finger lands. */
  private pressAt(event: PointerEvent) {
    if (this.isFeatured(event)) return;
    this.press(this.items[this.wordAt(event)]?.li ?? null);
  }

  private click(event: MouseEvent) {
    // The back link and the selected writings are ordinary links, and so is
    // anything opened in a new tab.
    if (this.isBack(event) || this.isFeatured(event)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    // Lifting the finger after a swipe is not a tap.
    if (this.isPicker && this.swiped && event.detail) return;
    // Stops Astro's own link handling, which would navigate a second time.
    event.stopPropagation();
    if (this.isPicker && event.detail) {
      const i = this.wordAt(event);
      if (i !== this.active) {
        this.choose(i);
        return;
      }
    }
    // On a touch screen that comes with a mouse, the first tap wakes a word and
    // the second opens it.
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
    this.wake(this.atRest());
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
  private isOutside(event: MouseEvent) {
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
}
