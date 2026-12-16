export class HUD {
    constructor(car) {
        Object.defineProperty(this, "car", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "lapEl", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "timeEl", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "speedEl", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "completeEl", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "finalTimeEl", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "restartBtn", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this.car = car;
        this.lapEl = document.getElementById('lap');
        this.timeEl = document.getElementById('time');
        this.speedEl = document.getElementById('speed');
        this.completeEl = document.getElementById('complete');
        this.finalTimeEl = document.getElementById('finalTime');
        this.restartBtn = document.getElementById('restartBtn');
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
        }
        else {
            this.completeEl.style.display = 'none';
        }
    }
    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        const ms = Math.floor((seconds % 1) * 1000);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0').slice(0, 3)}`;
    }
    restart() {
        // Trigger restart via key event
        const event = new KeyboardEvent('keydown', { key: 'r' });
        window.dispatchEvent(event);
    }
}
