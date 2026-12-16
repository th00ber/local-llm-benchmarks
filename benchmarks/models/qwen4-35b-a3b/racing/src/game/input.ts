import type { DriveInput } from './driving';

export class Input {
  private keys = new Set<string>();
  private input: DriveInput = { throttle: false, brake: false, steer: 0 };
  /** Consumed by the game loop (set true when the key was just pressed). */
  restartPressed = false;

  constructor() {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (
      code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' ||
      code === 'ArrowRight' || code === 'Space'
    ) {
      e.preventDefault();
    }
    if (down && code === 'KeyR') {
      this.restartPressed = true;
    }
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  /** Recompute and return the current driving input. */
  sample(): DriveInput {
    const k = this.keys;
    const throttle = k.has('KeyW') || k.has('ArrowUp');
    const brake = k.has('KeyS') || k.has('ArrowDown');
    const left = k.has('KeyQ') || k.has('ArrowLeft') || k.has('KeyA');
    const right = k.has('KeyE') || k.has('ArrowRight') || k.has('KeyD');
    this.input.throttle = throttle;
    this.input.brake = brake;
    this.input.steer = (left ? 1 : 0) + (right ? -1 : 0);
    return this.input;
  }

  consumeRestart(): boolean {
    const r = this.restartPressed;
    this.restartPressed = false;
    return r;
  }
}