export interface HudSnapshot {
  title: string;
  lap: number;
  totalLaps: number;
  timeMs: number;
  speedKmh: number;
  phase: 'running' | 'complete';
  finalTimeMs: number | null;
}

export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  return `${m}:${s.toString().padStart(2, '0')}.${tenths}`;
}

export class Hud {
  private root: HTMLDivElement;
  private lapEl: HTMLElement;
  private timeEl: HTMLElement;
  private speedEl: HTMLElement;
  private toastEl: HTMLDivElement;
  private overlayEl: HTMLDivElement;
  private finalEl: HTMLElement;
  private toastUntil = 0;

  constructor(onRestart: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'hud';

    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-title">
          <span class="hud-logo">◆</span>
          <span class="hud-title-text">NEON RUSH</span>
        </div>
        <div class="hud-stats">
          <div class="hud-stat"><span class="hud-label">LAP</span><span class="hud-value lap">1 / 3</span></div>
          <div class="hud-stat"><span class="hud-label">TIME</span><span class="hud-value time">0:00.0</span></div>
          <div class="hud-stat"><span class="hud-label">SPEED</span><span class="hud-value speed">0 km/h</span></div>
        </div>
      </div>
      <div class="hud-bottom">
        <div class="hud-hint">
          <span><kbd>Z</kbd>/<kbd>↑</kbd> accelerate</span>
          <span><kbd>S</kbd>/<kbd>↓</kbd> brake</span>
          <span><kbd>Q</kbd><kbd>D</kbd> steer</span>
          <span><kbd>R</kbd> restart</span>
        </div>
        <button class="hud-restart" type="button">⟳ Restart</button>
      </div>
      <div class="hud-toast" aria-live="polite"></div>
      <div class="hud-overlay">
        <div class="hud-overlay-card">
          <div class="hud-overlay-title">RACE COMPLETE</div>
          <div class="hud-overlay-time"></div>
          <button class="hud-restart hud-overlay-restart" type="button">⟳ Race Again</button>
        </div>
      </div>
    `;

    this.lapEl = this.root.querySelector('.hud-value.lap')!;
    this.timeEl = this.root.querySelector('.hud-value.time')!;
    this.speedEl = this.root.querySelector('.hud-value.speed')!;
    this.toastEl = this.root.querySelector('.hud-toast')!;
    this.overlayEl = this.root.querySelector('.hud-overlay')!;
    this.finalEl = this.overlayEl.querySelector('.hud-overlay-time')!;

    const restartButtons = this.root.querySelectorAll<HTMLButtonElement>('.hud-restart');
    restartButtons.forEach((b) => b.addEventListener('click', onRestart));
  }

  attach(parent: HTMLElement): void {
    parent.appendChild(this.root);
  }

  set(snap: HudSnapshot): void {
    this.lapEl.textContent = `${snap.lap} / ${snap.totalLaps}`;
    this.timeEl.textContent = formatTime(snap.phase === 'complete' && snap.finalTimeMs !== null ? snap.finalTimeMs : snap.timeMs);
    this.speedEl.textContent = `${Math.round(snap.speedKmh)} km/h`;
    if (snap.phase === 'complete') {
      this.overlayEl.classList.add('visible');
      this.finalEl.textContent = `Final time — ${formatTime(snap.finalTimeMs ?? snap.timeMs)}`;
    } else {
      this.overlayEl.classList.remove('visible');
    }
  }

  toast(message: string, durationMs = 2200): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    this.toastUntil = performance.now() + durationMs;
  }

  update(now: number): void {
    if (this.toastEl.classList.contains('visible') && now >= this.toastUntil) {
      this.toastEl.classList.remove('visible');
    }
  }
}
