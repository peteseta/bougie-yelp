import { clamp, easeInOut, lerp } from "./math";
import { css, type Palette } from "./palette";

/*
 * A hand that shows that something can be dragged. It comes in, presses, drags
 * left and then right, and lets go.
 */

/** Seconds from the start at which each part of the gesture is over. */
const ARRIVED = 0.35;
const PRESSED = 0.5;
const AT_LEFT = 1.4;
const TURNED = 1.5;
const AT_RIGHT = 2.3;
const LET_GO = 2.45;
/** Where it drags to, as a share of the width. */
const LEFT = 0.2;
const RIGHT = 0.7;

export interface DragCue {
  /** Where the hand is, as a share of the width. */
  at: number;
  /** 0 with the hand lifted, 1 with it pressed down. */
  press: number;
  /** It has taken hold, so whatever it drags goes where it goes. */
  holding: boolean;
}

/** The gesture after `t` seconds, or null once the hand has let go. */
export function dragCueAt(t: number, from: number): DragCue | null {
  if (t >= LET_GO) return null;
  const part = (start: number, end: number) =>
    clamp((t - start) / (end - start));
  const left = easeInOut(part(PRESSED, AT_LEFT));
  const right = easeInOut(part(TURNED, AT_RIGHT));
  return {
    at: lerp(lerp(from, LEFT, left), RIGHT, right),
    press: part(ARRIVED, PRESSED) - part(AT_RIGHT, LET_GO),
    holding: t >= PRESSED,
  };
}

/** Both are drawn in a box of 24 by 24, with the fingertip at TIP. */
const HAND = new Path2D(
  "M6 15V4a2 2 0 0 1 4 0v5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v3" +
    "a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82z",
);
const KNUCKLES = new Path2D("M10 9v3M14 10v2M18 11v1");
const TIP = [8, 3] as const;

/** Draws the hand with its fingertip at a point. */
export function drawHand(
  x: CanvasRenderingContext2D,
  palette: Palette,
  hand: { x: number; y: number; size: number; press: number; opacity: number },
) {
  const { size, press, opacity } = hand;
  const scale = (size / 24) * lerp(1, 0.9, press);
  const lift = (1 - press) * size * 0.12;
  x.save();
  x.translate(hand.x + lift * 0.5, hand.y + lift);
  x.scale(scale, scale);
  x.translate(-TIP[0], -TIP[1]);
  x.globalAlpha = opacity;
  x.lineCap = x.lineJoin = "round";
  x.lineWidth = 1.5;
  x.fillStyle = css(palette.rollHand);
  x.strokeStyle = css(palette.rollPlayhead);
  x.fill(HAND);
  x.stroke(HAND);
  x.stroke(KNUCKLES);
  x.restore();
}
