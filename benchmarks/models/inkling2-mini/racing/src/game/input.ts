export interface KeyboardState {
  accelerate: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
}

export class Input {
  private keys = new Set<string>();
  private onRestart: (() => void) | null = null;

  attach(): void {
    window.addEventListener('keydown', this.handleDown);
    window.addEventListener('keyup', this.handleUp);
  }

  detach(): void {
    window.removeEventListener('keydown', this.handleDown);
    window.removeEventListener('keyup', this.handleUp);
  }

  setRestartHandler(fn: () => void): void {
    this.onRestart = fn;
  }

  private handleDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (k === 'r') {
      this.onRestart?.();
      return;
    }
    this.keys.add(k);
  };

  private handleUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  state(): KeyboardState {
    return {
      accelerate: this.keys.has('z') || this.keys.has('arrowup'),
      brake: this.keys.has('s') || this.keys.has('arrowdown'),
      steerLeft: this.keys.has('q') || this.keys.has('arrowleft'),
      steerRight: this.keys.has('d') || this.keys.has('arrowright'),
    };
  }
}
