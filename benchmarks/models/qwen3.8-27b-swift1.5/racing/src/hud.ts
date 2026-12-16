/** Format a race time (seconds) as m:ss.t */
export function formatRaceTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

type ToastKind = 'cp' | 'lap' | 'warn';

/** DOM-based HUD overlay: panels, toasts, countdown and finish screen. */
export class Hud {
  onRestart: () => void = () => {};

  private root: HTMLElement;
  private lapEl: HTMLSpanElement;
  private timeEl: HTMLSpanElement;
  private speedEl: HTMLSpanElement;
  private toastEl: HTMLDivElement;
  private countdownEl: HTMLDivElement;
  private finishPanel: HTMLDivElement;
  private finishTimeEl: HTMLSpanElement;
  private toastTimer = 0;
  private lastLap = '';

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="panel hud-tl">
        <div class="title">NEON DAWN GP</div>
        <div class="stat-row"><span class="lbl">LAP</span><span class="val" id="lapVal">Lap 1 / 3</span></div>
        <div class="stat-row"><span class="lbl">TIME</span><span class="val" id="timeVal">0:00.0</span></div>
        <div class="speedbox"><span id="speedVal">0</span><span class="unit">km/h</span></div>
      </div>

      <button type="button" class="hud-restart" id="restartBtn">&#10227; RESTART&nbsp;<kbd>R</kbd></button>

      <div class="panel hud-bl controls">
        <div><kbd>Z</kbd>/<kbd>&#8593;</kbd> accelerate &nbsp;&middot;&nbsp; <kbd>S</kbd>/<kbd>&#8595;</kbd> brake / reverse</div>
        <div><kbd>Q</kbd>/<kbd>&#8592;</kbd> steer left &nbsp;&middot;&nbsp; <kbd>D</kbd>/<kbd>&#8594;</kbd> steer right</div>
        <div><kbd>R</kbd> restart race</div>
      </div>

      <div class="toast" id="toast"></div>

      <div class="center-overlay hidden" id="countdownWrap"><div class="big" id="countdownEl">3</div></div>

      <div class="finish-panel hidden" id="finishPanel">
        <div class="finish-title">RACE COMPLETE</div>
        <div class="finish-label">FINAL TIME</div>
        <div class="finish-time"><span id="finishTimeVal">&mdash;</span></div>
        <button type="button" class="hud-restart finish-btn" id="finishRestartBtn">&#10227; RESTART RACE&nbsp;<kbd>R</kbd></button>
      </div>
    `;
    container.appendChild(this.root);

    this.lapEl = this.root.querySelector('#lapVal')! as HTMLSpanElement;
    this.timeEl = this.root.querySelector('#timeVal')! as HTMLSpanElement;
    this.speedEl = this.root.querySelector('#speedVal')! as HTMLSpanElement;
    this.toastEl = this.root.querySelector('#toast')! as HTMLDivElement;
    this.countdownEl = this.root.querySelector('#countdownEl')! as HTMLDivElement;
    this.finishPanel = this.root.querySelector('#finishPanel')! as HTMLDivElement;
    this.finishTimeEl = this.root.querySelector('#finishTimeVal')! as HTMLSpanElement;

    const restartBtn = this.root.querySelector('#restartBtn')! as HTMLButtonElement;
    restartBtn.addEventListener('click', () => this.onRestart());
    const finishBtn = this.root.querySelector('#finishRestartBtn')! as HTMLButtonElement;
    finishBtn.addEventListener('click', () => this.onRestart());
  }

  setLap(lap: number, total: number): void {
    const text = `Lap ${Math.min(lap, total)} / ${total}`;
    if (this.lastLap !== text) {
      this.lastLap = text;
      this.lapEl.textContent = text;
    }
  }

  setTime(t: number): void {
    const text = formatRaceTime(t);
    if (this.timeEl.textContent !== text) this.timeEl.textContent = text;
  }

  setSpeed(kmh: number): void {
    const text = String(Math.round(kmh));
    if (this.speedEl.textContent !== text) this.speedEl.textContent = text;
  }

  toast(text: string, kind: ToastKind = 'cp'): void {
    this.toastEl.textContent = text;
    this.toastEl.className = `toast show toast--${kind}`;
    // restart the CSS animation
    void this.toastEl.offsetWidth;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.className = 'toast';
    }, 1500);
  }

  /** Show a countdown digit, "GO", or hide the overlay (null). */
  setCountdown(value: number | 'GO' | null): void {
    const wrap = this.root.querySelector('#countdownWrap')!;
    if (value === null) {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    const text = value === 'GO' ? 'GO!' : String(value);
    if (this.countdownEl.textContent !== text) {
      this.countdownEl.textContent = text;
      this.countdownEl.className = `big${value === 'GO' ? ' go' : ''}`;
    }
  }

  showFinish(timeStr: string): void {
    this.finishTimeEl.textContent = timeStr;
    this.finishPanel.classList.remove('hidden');
  }

  hideFinish(): void {
    this.finishPanel.classList.add('hidden');
  }
}
