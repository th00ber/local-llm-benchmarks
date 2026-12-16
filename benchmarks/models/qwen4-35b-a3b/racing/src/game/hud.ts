import { formatTime } from './format';

export type ToastKind = 'info' | 'warn' | 'success';

export class Hud {
  private lapEl: HTMLElement;
  private timeEl: HTMLElement;
  private speedEl: HTMLElement;
  private checkpointsEl: HTMLElement;
  private lapTimesEl: HTMLElement;
  private toastContainer: HTMLElement;
  private finishOverlay: HTMLElement;
  private finishTotal: HTMLElement;
  private finishBest: HTMLElement;
  private finishLaps: HTMLElement;
  private lastCollisionToast = -Infinity;

  constructor() {
    this.lapEl = document.getElementById('hud-lap')!;
    this.timeEl = document.getElementById('hud-time')!;
    this.speedEl = document.getElementById('hud-speed')!;
    this.checkpointsEl = document.getElementById('hud-checkpoints')!;
    this.lapTimesEl = document.getElementById('hud-lap-times')!;
    this.toastContainer = document.getElementById('toast-container')!;
    this.finishOverlay = document.getElementById('finish-overlay')!;
    this.finishTotal = document.getElementById('finish-total')!;
    this.finishBest = document.getElementById('finish-best')!;
    this.finishLaps = document.getElementById('finish-laps')!;
  }

  update(lap: number, totalLaps: number, time: number, speedKmh: number, checkpointsPassed: number, totalCheckpoints: number): void {
    this.lapEl.textContent = `${lap} / ${totalLaps}`;
    this.timeEl.textContent = formatTime(time);
    this.speedEl.textContent = `${Math.round(speedKmh)}`;
    this.checkpointsEl.textContent = `${checkpointsPassed} / ${totalCheckpoints}`;
  }

  setLapTimes(times: number[]): void {
    this.lapTimesEl.textContent = times.length
      ? times.map((t, i) => `L${i + 1}: ${formatTime(t)}`).join('   ')
      : '—';
  }

  toast(message: string, kind: ToastKind = 'info'): void {
    const el = document.createElement('div');
    el.className = `toast${kind === 'info' ? '' : ` ${kind}`}`;
    el.textContent = message;
    this.toastContainer.appendChild(el);
    // Avoid piling up toasts.
    while (this.toastContainer.children.length > 4) {
      this.toastContainer.removeChild(this.toastContainer.firstChild!);
    }
    window.setTimeout(() => el.remove(), 2400);
  }

  collisionToast(now: number): void {
    if (now - this.lastCollisionToast < 1.0) return;
    this.lastCollisionToast = now;
    this.toast('COLLISION!', 'warn');
  }

  showFinish(totalTime: number, lapTimes: number[]): void {
    this.finishTotal.textContent = formatTime(totalTime);
    const best = lapTimes.length ? Math.min(...lapTimes) : 0;
    this.finishBest.textContent = lapTimes.length ? `Best lap: ${formatTime(best)}` : '';
    this.finishLaps.textContent = lapTimes.map((t, i) => `Lap ${i + 1}: ${formatTime(t)}`).join('   ');
    this.finishOverlay.classList.remove('hidden');
  }

  hideFinish(): void {
    this.finishOverlay.classList.add('hidden');
  }

  reset(): void {
    this.lastCollisionToast = -Infinity;
    this.toastContainer.replaceChildren();
    this.setLapTimes([]);
    this.hideFinish();
  }
}