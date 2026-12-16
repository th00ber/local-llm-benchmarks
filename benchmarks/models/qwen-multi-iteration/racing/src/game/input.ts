/**
 * Keyboard input. ZQSD + arrow keys (AZERTY / QWERTY friendly), R to restart.
 */

export interface DriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1 (positive = left)
}

export class Input {
  private keys = new Set<string>();
  /** Called once per restart key press. */
  onRestart: (() => void) | null = null;
  /** Called on any key press (used to unlock audio). */
  onAnyKey: (() => void) | null = null;

  private handleDown = (e: KeyboardEvent) => {
    if (this.isGameKey(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    this.onAnyKey?.();
    if (e.code === 'KeyR') this.onRestart?.();
  };

  private handleUp = (e: KeyboardEvent) => {
    if (this.isGameKey(e.code)) e.preventDefault();
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
  };

  private isGameKey(code: string): boolean {
    return (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyW' ||
      code === 'KeyS' ||
      code === 'KeyA' ||
      code === 'KeyD' ||
      code === 'KeyZ' ||
      code === 'KeyQ' ||
      code === 'KeyR'
    );
  }

  attach(target: Window): void {
    target.addEventListener('keydown', this.handleDown);
    target.addEventListener('keyup', this.handleUp);
    target.addEventListener('blur', this.handleBlur);
  }

  detach(target: Window): void {
    target.removeEventListener('keydown', this.handleDown);
    target.removeEventListener('keyup', this.handleUp);
    target.removeEventListener('blur', this.handleBlur);
  }

  /** Read the current drive input. */
  read(): DriveInput {
    const up = this.keys.has('KeyZ') || this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyQ') || this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? 1 : 0) - (right ? 1 : 0),
    };
  }
}
