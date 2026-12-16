export type RaceEvent =
  | { type: 'checkpoint'; index: number }
  | { type: 'lap'; lap: number }
  | { type: 'finished'; totalLaps: number }

export class RaceState {
  lap = 1
  completed = false
  private nextExpected: number

  constructor(
    private totalLaps: number,
    private checkpointCount: number,
    private gateAt: (index: number) => number,
  ) {
    this.nextExpected = 1 % checkpointCount
  }

  update(prevIdx: number, curIdx: number, n: number): RaceEvent[] {
    if (this.completed) return []
    const d = (curIdx - prevIdx + n) % n
    if (d === 0 || d >= n / 2) return []
    const events: RaceEvent[] = []
    for (let k = 1; k <= d; k++) {
      const idx = (prevIdx + k) % n
      const gate = this.gateAt(idx)
      if (gate !== this.nextExpected) continue
      if (gate === 0) {
        if (this.lap >= this.totalLaps) {
          this.completed = true
          events.push({ type: 'finished', totalLaps: this.totalLaps })
        } else {
          this.lap += 1
          events.push({ type: 'lap', lap: this.lap })
        }
        this.nextExpected = 1 % this.checkpointCount
      } else {
        events.push({ type: 'checkpoint', index: gate })
        this.nextExpected = (gate + 1) % this.checkpointCount
      }
    }
    return events
  }
}
