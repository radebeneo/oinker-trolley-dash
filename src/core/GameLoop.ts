/**
 * requestAnimationFrame loop with a clamped frame delta.
 *
 * dt = Math.min(rawDt, MAX_FRAME_DT) so a backgrounded tab, a GC pause or a slow device never
 * teleports the trolley or the aisle. The first frame after the tab becomes visible again
 * starts from dt = 0.
 */

import { MAX_FRAME_DT } from '../config/constants';

export type UpdateFn = (dt: number) => void;
export type RenderFn = () => void;

export class GameLoop {
  private rafId = 0;
  private lastMs = -1;
  private running = false;

  constructor(
    private readonly update: UpdateFn,
    private readonly render: RenderFn,
    private readonly maxDt: number = MAX_FRAME_DT,
  ) {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastMs = -1;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  dispose(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  /** Bound once: scheduling the next frame never allocates a new closure. */
  private readonly frame = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);

    const rawDt = this.lastMs < 0 ? 0 : (nowMs - this.lastMs) / 1000;
    this.lastMs = nowMs;
    const dt = rawDt <= 0 ? 0 : Math.min(rawDt, this.maxDt);

    this.update(dt);
    this.render();
  };

  private readonly onVisibilityChange = (): void => {
    this.lastMs = -1;
  };
}
