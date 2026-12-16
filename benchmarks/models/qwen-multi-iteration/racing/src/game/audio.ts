/**
 * Tiny procedural sound effects via WebAudio (no external assets).
 * The AudioContext is created lazily on the first user gesture to satisfy
 * browser autoplay policies.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  /** Call on a user gesture (keydown / click) to unlock audio. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.28;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slideTo?: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, gain: number, lowpass = 900): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  countdownTick(): void {
    this.tone(440, 0.12, 'square', 0.5);
  }

  go(): void {
    this.tone(880, 0.3, 'square', 0.55);
    this.tone(1320, 0.4, 'square', 0.35, 0.08);
  }

  checkpoint(): void {
    this.tone(660, 0.09, 'sine', 0.5);
    this.tone(990, 0.14, 'sine', 0.5, 0.09);
  }

  lap(): void {
    this.tone(523, 0.1, 'triangle', 0.55);
    this.tone(659, 0.1, 'triangle', 0.55, 0.1);
    this.tone(784, 0.18, 'triangle', 0.55, 0.2);
  }

  complete(): void {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((n, i) => this.tone(n, 0.22, 'triangle', 0.5, i * 0.13));
  }

  collision(strength: number): void {
    const s = Math.min(1, strength);
    this.noise(0.18 + 0.12 * s, 0.5 + 0.5 * s, 700 + 500 * s);
    this.tone(90 + 40 * s, 0.16, 'sine', 0.5 * s, 0, 45);
  }

  dispose(): void {
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
    this.master = null;
  }
}
