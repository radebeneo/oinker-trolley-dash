/**
 * Timed sprint lifecycle + speed curve (docs/project-doc.md: Speed & Difficulty Curve).
 *
 *   t = 0 .............. duration - 10s ........ duration
 *   16 u/s --(linear)--> 24 u/s | 28 u/s Final Frenzy | buzzer
 *
 * Time advances by the loop's clamped dt, so a backgrounded tab pauses the dash instead of
 * skipping it. Actual speed eases towards the curve at SPEED.accel, so the Frenzy kick-in is
 * punchy but never a jarring teleport. (Phase 3 layers Wobble / Braai Boost on top.)
 */

import { SPEED } from '../config/constants';

/** Move `current` towards `target` by at most `maxDelta`. */
export function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  return Math.max(target, current - maxDelta);
}

/** Base speed for a point in the dash. */
export function dashBaseSpeed(elapsedSec: number, durationSec: number): number {
  const remaining = durationSec - elapsedSec;
  if (remaining <= SPEED.frenzyWindowSec) return SPEED.frenzy;
  // remaining > frenzyWindow implies durationSec > frenzyWindow, so rampSec > 0.
  const rampSec = durationSec - SPEED.frenzyWindowSec;
  const t = Math.min(1, Math.max(0, elapsedSec / rampSec));
  return SPEED.start + (SPEED.rampMax - SPEED.start) * t;
}

export class DashTimer {
  private durationSec = 0;
  private elapsed = 0;
  private speed = 0;
  private running = false;

  /** Begin a dash. `initialSpeed` lets the trolley launch smoothly from the attract-mode roll. */
  start(durationSec: number, initialSpeed = 0): void {
    this.durationSec = Math.max(0, durationSec);
    this.elapsed = 0;
    this.speed = initialSpeed;
    this.running = this.durationSec > 0;
  }

  /** Advance the dash. Returns true on the frame the buzzer sounds (timeRemaining hits 0). */
  update(dt: number): boolean {
    if (!this.running) return false;
    this.elapsed = Math.min(this.durationSec, this.elapsed + dt);
    this.speed = approach(this.speed, dashBaseSpeed(this.elapsed, this.durationSec), SPEED.accel * dt);
    if (this.elapsed >= this.durationSec) {
      this.running = false;
      return true;
    }
    return false;
  }

  stop(): void {
    this.running = false;
  }

  get isRunning(): boolean {
    return this.running;
  }

  get elapsedSec(): number {
    return this.elapsed;
  }

  get remainingSec(): number {
    return Math.max(0, this.durationSec - this.elapsed);
  }

  /** Current (eased) world speed in units/sec. */
  get currentSpeed(): number {
    return this.speed;
  }

  /** True during the Final 10s Frenzy. */
  get isFrenzy(): boolean {
    return this.durationSec > 0 && this.remainingSec <= SPEED.frenzyWindowSec;
  }
}
