/**
 * Minimal Phase 2 HUD: live dash timer, Final Frenzy badge, GO! burst and controls hint.
 * (Points counter, power-up bars and the Till Slip arrive in Phase 4.)
 *
 * setTime() runs every frame but only touches the DOM when the displayed tenth of a second or
 * the frenzy flag changes.
 */

export interface HudElements {
  root: HTMLElement;
  tier: HTMLElement;
  timer: HTMLElement;
}

export class HudController {
  private shownTenths = -1;
  private frenzy = false;

  constructor(private readonly el: HudElements) {}

  beginRun(tierLabel: string, durationSec: number): void {
    this.el.tier.textContent = tierLabel.toUpperCase();
    this.shownTenths = -1;
    this.setFrenzy(false);
    this.setTime(durationSec, false);

    // Restart the GO! + hint CSS animations
    this.el.root.classList.remove('is-go');
    void this.el.root.offsetWidth;
    this.el.root.classList.add('is-go');
  }

  /** Counts down in tenths, rounding up so 0.0 only shows once time has truly run out. */
  setTime(remainingSec: number, isFrenzy: boolean): void {
    const tenths = Math.max(0, Math.ceil(remainingSec * 10 - 1e-6));
    if (tenths !== this.shownTenths) {
      this.shownTenths = tenths;
      this.el.timer.textContent = (tenths / 10).toFixed(1);
    }
    if (isFrenzy !== this.frenzy) this.setFrenzy(isFrenzy);
  }

  endRun(): void {
    this.setTime(0, false);
    this.el.root.classList.remove('is-go');
  }

  private setFrenzy(on: boolean): void {
    this.frenzy = on;
    this.el.root.classList.toggle('is-frenzy', on);
  }
}
