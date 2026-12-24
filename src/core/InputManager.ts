/**
 * Unified input: mobile swipes + desktop keyboard -> LEFT / RIGHT / UP / DOWN actions.
 *
 * - Swipes fire on pointermove as soon as the finger travels INPUT.swipeThresholdPx (28px), without
 *   waiting for the finger to lift, for crisp Subway Surfers-style response. One action per touch.
 *   Pointer Events cover touch, pen and mouse-drag (handy for desktop testing). The surface must
 *   have `touch-action: none` (see game.css).
 * - Keyboard: ArrowLeft/A, ArrowRight/D, ArrowUp/W/Space, ArrowDown/S. Auto-repeat is ignored.
 * - Actions go into a fixed-size ring buffer and are drained once per frame by the game loop, so
 *   gameplay state only ever changes inside update(dt). No per-event allocations.
 */

import { INPUT } from '../config/constants';

export type InputAction = 'LEFT' | 'RIGHT' | 'UP' | 'DOWN';
export type InputHandler = (action: InputAction) => void;

const QUEUE_CAPACITY = 8;

const KEY_ACTIONS: Readonly<Partial<Record<string, InputAction>>> = {
  ArrowLeft: 'LEFT',
  KeyA: 'LEFT',
  ArrowRight: 'RIGHT',
  KeyD: 'RIGHT',
  ArrowUp: 'UP',
  KeyW: 'UP',
  Space: 'UP',
  ArrowDown: 'DOWN',
  KeyS: 'DOWN',
};

export class InputManager {
  private readonly queue: InputAction[] = new Array<InputAction>(QUEUE_CAPACITY).fill('LEFT');
  private head = 0;
  private size = 0;
  private enabled = false;

  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private swiped = false;

  constructor(
    private readonly surface: HTMLElement,
    private readonly thresholdPx: number = INPUT.swipeThresholdPx,
    private readonly keyTarget: Window = window,
  ) {
    this.keyTarget.addEventListener('keydown', this.onKeyDown);
    this.surface.addEventListener('pointerdown', this.onPointerDown);
    this.surface.addEventListener('pointermove', this.onPointerMove);
    this.surface.addEventListener('pointerup', this.onPointerEnd);
    this.surface.addEventListener('pointercancel', this.onPointerEnd);
    this.surface.addEventListener('lostpointercapture', this.onPointerEnd);
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Start accepting input (clears anything buffered while disabled). */
  enable(): void {
    this.enabled = true;
    this.clear();
  }

  /** Stop accepting input and drop pending actions. */
  disable(): void {
    this.enabled = false;
    this.clear();
  }

  /** Deliver queued actions in order. Call once per frame with a pre-bound handler. */
  drain(handler: InputHandler): void {
    while (this.size > 0) {
      const action = this.queue[this.head] as InputAction;
      this.head = (this.head + 1) % QUEUE_CAPACITY;
      this.size -= 1;
      handler(action);
    }
  }

  dispose(): void {
    this.disable();
    this.keyTarget.removeEventListener('keydown', this.onKeyDown);
    this.surface.removeEventListener('pointerdown', this.onPointerDown);
    this.surface.removeEventListener('pointermove', this.onPointerMove);
    this.surface.removeEventListener('pointerup', this.onPointerEnd);
    this.surface.removeEventListener('pointercancel', this.onPointerEnd);
    this.surface.removeEventListener('lostpointercapture', this.onPointerEnd);
  }

  private clear(): void {
    this.head = 0;
    this.size = 0;
    this.pointerId = null;
    this.swiped = false;
  }

  private push(action: InputAction): void {
    if (this.size === QUEUE_CAPACITY) {
      // Drop the oldest action rather than the newest: the latest intent wins.
      this.head = (this.head + 1) % QUEUE_CAPACITY;
      this.size -= 1;
    }
    this.queue[(this.head + this.size) % QUEUE_CAPACITY] = action;
    this.size += 1;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled || event.altKey || event.ctrlKey || event.metaKey) return;
    const action = KEY_ACTIONS[event.code] ?? KEY_ACTIONS[event.key];
    if (!action) return;
    event.preventDefault(); // Space / arrows must never scroll the host page
    if (event.repeat) return;
    this.push(action);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.pointerId = event.pointerId;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.swiped = false;
    try {
      this.surface.setPointerCapture(event.pointerId);
    } catch {
      // Capture is best-effort (synthetic events can't be captured).
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.enabled || this.swiped || event.pointerId !== this.pointerId) return;
    const dx = event.clientX - this.startX;
    const dy = event.clientY - this.startY;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax < this.thresholdPx && ay < this.thresholdPx) return;

    this.swiped = true;
    if (ax >= ay) this.push(dx < 0 ? 'LEFT' : 'RIGHT');
    else this.push(dy < 0 ? 'UP' : 'DOWN');
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId === this.pointerId) this.pointerId = null;
  };
}
