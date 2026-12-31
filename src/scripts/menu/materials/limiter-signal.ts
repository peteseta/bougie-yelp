import { clamp } from "../math";

/*
 * What the limiter is fed, and what it does to it. A quiet bed with a sharp tap
 * now and then plays all the time, and the notes of the piano roll go on top.
 * Nothing makes a sound: these are only levels, worked out 90 times a second
 * and kept for as long as they take to cross the display. All levels are in dB.
 */
const RATE = 90;
const LENGTH = 360;
export const FLOOR = -32;
const CEILING = -0.3;
/** How hard it is driven, with notes and without. */
const NOTE_DRIVE = 3.6;
const BED_DRIVE = 3.9;

export interface Sample {
  /** The peak on its way in, and after limiting. */
  input: number;
  output: number;
  rms: number;
  loudness: number;
  /** How much the limiter took off, as a positive number. */
  reduction: number;
  /** Random, from -1 to 1. */
  grain: number;
  /** How sudden it is, from 0 to 1. */
  attack: number;
  /** Notes were playing. */
  played: boolean;
}

/** What the piano roll plays during a frame. */
export interface Notes {
  /** Energy of the notes that start, and of all that sound. */
  struck: number;
  held: number;
  /** From -1 to 1, for the lowest and highest rows. */
  pan: number;
}

/** A meter for one channel: its level, and a peak that hangs before it falls. */
class Meter {
  hold: number;
  private wait = 0;

  constructor(
    public level: number,
    private readonly fall: number,
    private readonly hang: number,
  ) {
    this.hold = level;
  }

  step(value: number, dt: number) {
    const time = value > this.level ? 0.01 : 0.14;
    this.level += (value - this.level) * (1 - Math.exp(-dt / time));
    if (value >= this.hold) {
      this.hold = value;
      this.wait = this.hang;
      return;
    }
    this.wait -= dt;
    if (this.wait <= 0) this.hold = Math.max(value, this.hold - this.fall * dt);
  }
}

const noise = (n: number, salt: number) => {
  const v = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const toDb = (amplitude: number) => 20 * Math.log10(amplitude);

export class LimiterSignal {
  /** Oldest first. */
  readonly samples: Sample[] = [];
  /** Left and right. */
  readonly output = [new Meter(-24, 18, 0.85), new Meter(-24, 18, 0.85)];
  readonly reduction = [new Meter(0, 14, 0.9), new Meter(0, 14, 0.9)];
  loudness = -21;
  time = 0;
  private count = 0;
  private owed = 0;
  private limiting = 0;
  /** The notes: how hard they hit, how much still sounds, and where. */
  private attack = 0;
  private sustain = 0;
  private pan = 0;
  private fade = 0;

  constructor() {
    for (let i = 0; i < LENGTH; i++) this.step(1 / RATE, 0);
  }

  /** How many displays' worth have gone by. */
  get scrolled() {
    return (this.time * RATE) / LENGTH;
  }

  /** The sample at a share of the width: 0 is the oldest, 1 is now. */
  at(u: number) {
    const last = this.samples.length - 1;
    return this.samples[clamp(Math.floor(u * last), 0, last)];
  }

  play({ struck, held, pan }: Notes, dt: number) {
    if (struck > 0) {
      this.attack = Math.min(1.9, this.attack + struck);
      this.sustain = Math.max(this.sustain, Math.min(1.05, held));
      this.pan = clamp(this.pan * 0.5 + pan * 0.65, -1, 1);
      this.fade = 1;
    } else if (held > 0) {
      this.fade *= Math.exp(-dt / 0.28);
      this.sustain = Math.max(this.sustain, Math.min(0.85, held * this.fade));
    }
  }

  /** `drive` is how much harder than usual to push it. */
  advance(dt: number, drive: number) {
    // After a long gap it carries on from where it was.
    this.owed = Math.min(this.owed + dt, 0.12);
    for (; this.owed >= 1 / RATE; this.owed -= 1 / RATE)
      this.step(1 / RATE, drive);
  }

  private source() {
    const { time: t, count, attack, sustain } = this;
    const bed =
      0.16 +
      0.06 * Math.sin(t * 1.15 + 0.4) +
      0.045 * Math.sin(t * 2.7 - 1.1) +
      noise(count, 3) * 0.13;
    const tap =
      Math.exp(-((t * 0.72) % 1) * 42) * (0.82 + 0.2 * Math.sin(t * 1.9)) +
      Math.exp(-((t * 0.43 + 0.37) % 1) * 48) * 0.68;
    const rough = noise(count, 2);
    const bristle = rough ** 2.2 * (0.3 + tap * 0.4);

    const notes = attack + sustain * 0.74;
    const noteBristle = notes > 0.015 ? (rough * 0.38 - 0.08) * notes : 0;
    const peak = bed + tap + bristle + notes + noteBristle;
    const rms = bed * 0.78 + tap * 0.12 + sustain * 0.62 + attack * 0.44;
    return {
      peak: toDb(clamp(peak, 0.03, 2.4)) - 3.6,
      rms: toDb(clamp(rms, 0.025, 1.55)) - 6,
      grain: (noise(count, 1) - 0.5) * 2,
      attack: clamp(attack * 0.96 + tap * 0.18),
      played: notes > 0.025,
    };
  }

  private step(dt: number, extra: number) {
    this.time += dt;
    this.count += 1;
    this.attack *= Math.exp(-dt / 0.028);
    this.sustain *= Math.exp(-dt / 0.11);
    this.pan *= Math.exp(-dt / 0.2);

    const { peak, rms: body, grain, attack, played } = this.source();
    const drive = played ? NOTE_DRIVE + extra : BED_DRIVE + extra * 0.55;
    const input = peak + drive;

    // It clamps down at once and lets go fast, which makes the red line spiky.
    const excess = Math.max(0, input - CEILING);
    const release = 0.042 + Math.min(0.035, this.limiting * 0.004);
    const time = excess > this.limiting ? 0.0018 : release;
    this.limiting += (excess - this.limiting) * (1 - Math.exp(-dt / time));
    if (this.limiting < 0.02) this.limiting = 0;

    const { limiting } = this;
    const output = Math.min(CEILING, input - limiting * 0.94);
    const rms = Math.min(output - 1.1, body + drive * 0.78 - limiting * 0.68);
    const loud = clamp(rms - 1.5, FLOOR + 2, -3.5);
    this.loudness += (loud - this.loudness) * (1 - Math.exp(-dt / 0.36));

    const wander = (noise(this.count, 7) - 0.5) * 1.6;
    const tilt = this.pan * 1.8 - wander;
    this.output[0].step(Math.min(CEILING, output - tilt), dt);
    this.output[1].step(Math.min(CEILING, output + tilt), dt);
    const lean = wander > 0 ? [1.15, 0.9] : [0.9, 1.15];
    this.reduction.forEach((meter, i) => meter.step(limiting * lean[i], dt));

    this.samples.push({
      input,
      output,
      rms,
      loudness: this.loudness,
      reduction: limiting,
      grain,
      attack,
      played,
    });
    if (this.samples.length > LENGTH) this.samples.shift();
  }
}
