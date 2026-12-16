import { Car } from './car';

export class HUD {
  private car: Car;
  private lapEl: HTMLElement;
  private timeEl: HTMLElement;
  private speedEl: HTMLElement;
  private completeEl: HTMLElement;
  private finalTimeEl: HTMLElement;
  private restartBtn: HTMLElement;

  constructor(car: Car) {
    this.car = car;
    this.lapEl = document.getElementById('lap')!;
    this.timeEl = document.getElementById('time')!;
    this.speedEl = document.getElementById('speed')!;
    this.completeEl = document.getElementById('complete')!;
    this.finalTimeEl = document.getElementById('finalTime')!;
    this.restartBtn = document.getElementById('restartBtn')!;
    
    this.restartBtn.addEventListener('click', () => this.restart());
  }

  update() {
    const lap = this.car.getLap();
    const time = this.car.getRaceTime();
    const speed = this.car.getSpeed();
    
    this.lapEl.textContent = `Lap ${Math.min(lap, 3)} / 3`;
    this.timeEl.textContent = this.formatTime(time);
    this.speedEl.textContent = `Speed: ${Math.round(speed)}`;

    if (this.car.isRaceComplete()) {
      this.completeEl.style.display = 'block';
      this.finalTimeEl.textContent = `Time: ${this.formatTime(this.car.getFinalTime())}`;
    } else {
      this.completeEl.style.display = 'none';
    }
  }

  private formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0').slice(0, 3)}`;
  }

  private restart() {
    // Trigger restart via key event
    const event = new KeyboardEvent('keydown', { key: 'r' });
    window.dispatchEvent(event);
  }
}
