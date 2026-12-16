export function formatTime(t: number): string {
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  const d = Math.floor((t * 10) % 10)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`
}

export class Hud {
  private lapEl: HTMLElement
  private timeEl: HTMLElement
  private speedEl: HTMLElement
  private toastEl: HTMLElement
  private completeEl: HTMLElement
  private finalTimeEl: HTMLElement
  private toastTimer: number | null = null

  constructor(private root: HTMLElement) {
    root.innerHTML = `
      <div class="hud-title">NEON DAWN RACER</div>
      <div class="hud-stats">
        <div class="stat"><span class="label">LAP</span><span class="value" id="hud-lap">1 / 3</span></div>
        <div class="stat"><span class="label">TIME</span><span class="value" id="hud-time">00:00.0</span></div>
        <div class="stat"><span class="label">SPEED</span><span class="value" id="hud-speed">0 km/h</span></div>
      </div>
      <div class="hud-help">Z / &uarr; accelerate &middot; S / &darr; brake &middot; Q / &larr; steer &middot; D / &rarr; steer &middot; R restart</div>
      <button class="hud-restart" id="hud-restart">RESTART</button>
      <div class="hud-toast" id="hud-toast"></div>
      <div class="hud-complete hidden" id="hud-complete">
        <div class="complete-panel">
          <div class="complete-title">RACE COMPLETE</div>
          <div class="complete-time" id="hud-final-time">00:00.0</div>
          <button class="hud-restart complete-btn" id="hud-complete-restart">RESTART RACE</button>
        </div>
      </div>
    `
    this.lapEl = root.querySelector('#hud-lap') as HTMLElement
    this.timeEl = root.querySelector('#hud-time') as HTMLElement
    this.speedEl = root.querySelector('#hud-speed') as HTMLElement
    this.toastEl = root.querySelector('#hud-toast') as HTMLElement
    this.completeEl = root.querySelector('#hud-complete') as HTMLElement
    this.finalTimeEl = root.querySelector('#hud-final-time') as HTMLElement
  }

  onRestart(cb: () => void): void {
    ;(this.root.querySelector('#hud-restart') as HTMLButtonElement).addEventListener(
      'click',
      cb,
    )
    ;(this.root.querySelector('#hud-complete-restart') as HTMLButtonElement).addEventListener(
      'click',
      cb,
    )
  }

  setLap(lap: number, total: number): void {
    this.lapEl.textContent = `${lap} / ${total}`
  }

  setTime(t: number): void {
    this.timeEl.textContent = formatTime(t)
  }

  setSpeed(kmh: number): void {
    this.speedEl.textContent = `${Math.round(kmh)} km/h`
  }

  toast(msg: string): void {
    this.toastEl.textContent = msg
    this.toastEl.classList.add('show')
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(
      () => this.toastEl.classList.remove('show'),
      1500,
    )
  }

  showComplete(t: number): void {
    this.finalTimeEl.textContent = formatTime(t)
    this.completeEl.classList.remove('hidden')
  }

  hideComplete(): void {
    this.completeEl.classList.add('hidden')
  }
}
