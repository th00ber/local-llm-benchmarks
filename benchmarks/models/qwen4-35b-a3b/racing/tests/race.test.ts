import { describe, expect, it } from 'vitest';
import { RaceManager } from '../src/game/race';

const N = 1000;
const CPS = [200, 400, 600, 800];

/** Walk the index from `from` to `to` in fixed steps, feeding RaceManager. */
function drive(race: RaceManager, from: number, to: number, step = 5): RaceManagerReturn[] {
  const results: RaceManagerReturn[] = [];
  let prev = from;
  const total = ((to - from) % N + N) % N;
  for (let d = step; d <= total; d += step) {
    const cur = (from + d) % N;
    const events = race.update(prev, cur);
    if (events.length) results.push(...events);
    prev = cur;
  }
  return results;
}

interface RaceManagerReturn {
  type: string;
  checkpointIndex?: number;
  lap?: number;
}

function freshRace(): RaceManager {
  return new RaceManager(CPS, N, 3);
}

describe('RaceManager', () => {
  it('does not award a lap for crossing the finish line without checkpoints', () => {
    const race = freshRace();
    // Start just behind the finish line and cross it.
    const events = drive(race, N - 30, 10);
    expect(events).toHaveLength(0);
    expect(race.lap).toBe(1);
    expect(race.finished).toBe(false);
  });

  it('counts a lap only after all checkpoints in order', () => {
    const race = freshRace();
    drive(race, 0, 210); // pass cp1
    expect(race.checkpointsPassed).toBe(1);
    drive(race, 210, 410); // cp2
    expect(race.checkpointsPassed).toBe(2);
    drive(race, 410, 610); // cp3
    expect(race.checkpointsPassed).toBe(3);
    drive(race, 610, 810); // cp4
    expect(race.checkpointsPassed).toBe(4);
    const events = drive(race, 810, 5); // cross finish
    expect(events.some((e) => e.type === 'lap' && e.lap === 2)).toBe(true);
    expect(race.lap).toBe(2);
  });

  it('requires checkpoints in the correct order', () => {
    const race = freshRace();
    // Start just past cp1 and drive straight past cp2 without cp1: nothing registers.
    drive(race, 210, 410);
    expect(race.checkpointsPassed).toBe(0);
    drive(race, 410, 610);
    expect(race.checkpointsPassed).toBe(0);
    // Crossing the finish without cp1 must not count a lap either.
    const events = drive(race, 610, 5);
    expect(events.some((e) => e.type === 'lap')).toBe(false);
    expect(race.lap).toBe(1);
    // Passing cp1 correctly now registers it.
    drive(race, 5, 250);
    expect(race.checkpointsPassed).toBe(1);
  });

  it('back-and-forth across the finish line never awards extra laps', () => {
    const race = freshRace();
    // Complete a full valid lap.
    drive(race, 0, 210);
    drive(race, 210, 410);
    drive(race, 410, 610);
    drive(race, 610, 810);
    const events = drive(race, 810, 5);
    expect(events.filter((e) => e.type === 'lap')).toHaveLength(1);
    expect(race.lap).toBe(2);
    // Fiddle with the line: forward over, back over, forward over again.
    let prev = 5;
    for (const cur of [20, 15, 10, 5, 0]) {
      const events = race.update(prev, cur); // moving backwards
      expect(events.some((e) => e.type === 'lap')).toBe(false);
      prev = cur;
    }
    const again = race.update(0, 10); // forward over the line again
    expect(again.some((e) => e.type === 'lap')).toBe(false);
    expect(race.lap).toBe(2);
    expect(race.checkpointsPassed).toBe(0);
  });

  it('completes the race after 3 laps and stops awarding progress', () => {
    const race = freshRace();
    for (let lap = 0; lap < 3; lap++) {
      drive(race, 0, 210);
      drive(race, 210, 410);
      drive(race, 410, 610);
      drive(race, 610, 810);
      drive(race, 810, 5);
    }
    expect(race.finished).toBe(true);
    expect(race.lap).toBe(3);
    // Nothing happens after finishing.
    const events = drive(race, 0, 210);
    expect(events).toHaveLength(0);
  });

  it('reset() restores the initial state', () => {
    const race = freshRace();
    drive(race, 0, 210);
    drive(race, 210, 410);
    drive(race, 410, 610);
    drive(race, 610, 810);
    drive(race, 810, 5);
    expect(race.lap).toBe(2);
    race.reset();
    expect(race.lap).toBe(1);
    expect(race.checkpointsPassed).toBe(0);
    expect(race.finished).toBe(false);
  });

  it('ignores stationary updates and huge teleports', () => {
    const race = freshRace();
    expect(race.update(100, 100)).toHaveLength(0);
    // Teleport backwards across the finish: no events.
    expect(race.update(500, 10)).toHaveLength(0);
    expect(race.lap).toBe(1);
  });
});