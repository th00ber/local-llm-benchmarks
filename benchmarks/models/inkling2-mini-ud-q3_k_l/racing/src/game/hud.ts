/**
 * DOM-based HUD: title, lap counter, timer, speed, instructions, toasts and
 * the race-complete overlay. Pure DOM manipulation — no three.js.
 */
export interface HudElements {
  lap: HTMLElement;
  timer: HTMLElement;
  speed: HTMLElement;
  toast: HTMLElement;
  restartButton: HTMLButtonElement;
  completeOverlay: HTMLElement;
  finalTime: HTMLElement;
  completeRestartButton: HTMLButtonElement;
  vignette: HTMLElement;
  instructions: HTMLElement;
}

export interface HudState {
  lap: number;
  totalLaps: number;
  time: number;
  speedKmph: number;
  finished: boolean;
  finalTime: number | null;
}

export class Hud {
  elements: HudElements;
  private lastText = new Map<string, string>();
  private toastTimer: number | null = null;
  private vignetteTimer: number | null = null;

  constructor() {
    this.elements = {
      lap: document.getElementById('hud-lap')!,
      timer: document.getElementById('hud-timer')!,
      speed: document.getElementById('hud-speed')!,
      toast: document.getElementById('hud-toast')!,
      restartButton: document.getElementById('hud-restart') as HTMLButtonElement,
      completeOverlay: document.getElementById('hud-race-complete')!,
      finalTime: document.getElementById('hud-final-time')!,
      completeRestartButton: document.getElementById('hud-complete-restart') as HTMLButtonElement,
      vignette: document.getElementById('hud-vignette')!,
      instructions: document.getElementById('hud-instructions')!,
    };

  }

  setRestartHandler(fn: () => void): void {
    this.elements.restartButton.addEventListener('click', fn);
    this.elements.completeRestartButton.addEventListener('click', fn);
  }

  update(state: HudState): void {
    const lapText = state.finished ? `FINISHED` : `Lap ${Math.min(state.lap, state.totalLaps)} / ${state.totalLaps}`;
    this.setText('lap', lapText);
    this.setText('timer', formatTime(state.time));
    this.setText('speed', String(Math.max(0, Math.round(state.speedKmph))));
    this.setText('finalTime', state.finalTime != null ? formatTime(state.finalTime) : '--:--.-');

    if (state.finished) {
      this.elements.completeOverlay.classList.remove('hidden');
    } else {
      this.elements.completeOverlay.classList.add('hidden');
    }
  }

  showToast(message: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
    const el = this.elements.toast;
    el.textContent = message;
    el.className = `toast toast-${kind} toast-visible`;
    if (this.toastTimer != null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.className = 'toast';
      this.toastTimer = null;
    }, 1500);
  }

  /** Red vignette flash on collisions / boundary hits. */
  flashVignette(kind: 'red' | 'orange' = 'red'): void {
    const el = this.elements.vignette;
    el.className = `vignette vignette-${kind} vignette-visible`;
    if (this.vignetteTimer != null) window.clearTimeout(this.vignetteTimer);
    this.vignetteTimer = window.setTimeout(() => {
      el.className = 'vignette';
      this.vignetteTimer = null;
    }, 420);
  }

  reset(): void {
    this.elements.toast.className = 'toast';
    this.elements.toast.textContent = '';
    this.elements.vignette.className = 'vignette';
    this.elements.completeOverlay.classList.add('hidden');
    if (this.toastTimer != null) window.clearTimeout(this.toastTimer);
    if (this.vignetteTimer != null) window.clearTimeout(this.vignetteTimer);
    this.lastText.clear();
  }

  private setText(key: string, value: string): void {
    if (this.lastText.get(key) === value) return;
    this.lastText.set(key, value);
    const map: Record<string, HTMLElement> = {
      lap: this.elements.lap,
      timer: this.elements.timer,
      speed: this.elements.speed,
      finalTime: this.elements.finalTime,
    };
    const el = map[key];
    if (el) el.textContent = value;
  }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00.0';
  const total = Math.max(0, seconds);
  const min = Math.floor(total / 60);
  const sec = Math.floor(total % 60);
  const tenths = Math.floor((total % 1) * 10);
  return `${min}:${sec.toString().padStart(2, '0')}.${tenths}`;
}
