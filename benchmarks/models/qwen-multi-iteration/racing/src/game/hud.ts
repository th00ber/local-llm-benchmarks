import { formatRaceTime, toKmh } from './format';

/**
 * DOM HUD: lap, time, speed, messages, countdown, collision flash, restart.
 */
export class Hud {
  private lapEl: HTMLElement;
  private timeEl: HTMLElement;
  private speedEl: HTMLElement;
  private countdownEl: HTMLElement;
  private messageEl: HTMLElement;
  private vignetteEl: HTMLElement;
  private restartBtn: HTMLButtonElement;
  private messageTimer: number | null = null;
  private lastLap = -1;
  private lastTime = -1;
  private lastSpeed = -1;

  constructor(root: HTMLElement) {
    this.lapEl = root.querySelector('#lap-display')!;
    this.timeEl = root.querySelector('#time-display')!;
    this.speedEl = root.querySelector('#speed-value')!;
    this.countdownEl = root.querySelector('#countdown')!;
    this.messageEl = root.querySelector('#event-message')!;
    this.vignetteEl = root.querySelector('#vignette')!;
    this.restartBtn = root.querySelector('#restart-btn')!;
  }

  bindRestart(cb: () => void): void {
    this.restartBtn.addEventListener('click', () => {
      cb();
      this.restartBtn.blur();
    });
  }

  setLap(lap: number, total: number): void {
    if (lap === this.lastLap) return;
    this.lastLap = lap;
    this.lapEl.textContent = `Lap ${lap} / ${total}`;
  }

  setTime(seconds: number): void {
    const t = Math.floor(seconds * 10);
    if (t === this.lastTime) return;
    this.lastTime = t;
    this.timeEl.textContent = formatRaceTime(seconds);
  }

  setSpeed(unitsPerSecond: number): void {
    const kmh = toKmh(unitsPerSecond);
    if (kmh === this.lastSpeed) return;
    this.lastSpeed = kmh;
    this.speedEl.textContent = String(kmh);
  }

  setCountdown(text: string | null): void {
    if (text === null) {
      this.countdownEl.classList.add('hidden');
      this.countdownEl.textContent = '';
    } else {
      this.countdownEl.classList.remove('hidden');
      // Restart the pop animation.
      this.countdownEl.style.animation = 'none';
      void this.countdownEl.offsetWidth;
      this.countdownEl.style.animation = '';
      this.countdownEl.textContent = text;
    }
  }

  /**
   * Show a transient event message. `complete` messages persist until
   * cleared (pass duration = Infinity).
   */
  showMessage(html: string, duration = 2200, complete = false): void {
    if (this.messageTimer !== null) {
      window.clearTimeout(this.messageTimer);
      this.messageTimer = null;
    }
    this.messageEl.innerHTML = html;
    this.messageEl.classList.toggle('complete', complete);
    this.messageEl.classList.add('show');
    if (Number.isFinite(duration)) {
      this.messageTimer = window.setTimeout(() => {
        this.messageEl.classList.remove('show');
        this.messageTimer = null;
      }, duration);
    }
  }

  clearMessage(): void {
    if (this.messageTimer !== null) {
      window.clearTimeout(this.messageTimer);
      this.messageTimer = null;
    }
    this.messageEl.classList.remove('show');
  }

  /** Red collision flash; intensity 0..1. */
  flashCollision(intensity: number): void {
    this.vignetteEl.style.opacity = String(Math.min(1, intensity));
  }

  /** Called each frame to decay the vignette. */
  updateVignette(dt: number): void {
    const cur = parseFloat(this.vignetteEl.style.opacity || '0');
    if (cur > 0) {
      const next = Math.max(0, cur - dt * 1.8);
      this.vignetteEl.style.opacity = String(next);
    }
  }

  reset(): void {
    this.lastLap = -1;
    this.lastTime = -1;
    this.lastSpeed = -1;
    this.clearMessage();
    this.vignetteEl.style.opacity = '0';
  }
}
