import { describe, it, expect } from 'vitest';
import { buildTrackCurve, buildTrackData, nearestSample, TRACK_CONTROL_POINTS } from '../src/game/trackData';
import { RaceManager, type Gate, type FinishLine } from '../src/game/race';
import { GAME_CONFIG } from '../src/game/config';

describe('track data', () => {
  const track = buildTrackData(GAME_CONFIG.track.halfWidth, GAME_CONFIG.track.samples, [...GAME_CONFIG.track.gateT]);

  it('builds a closed-loop curve with a sensible length', () => {
    expect(track.length).toBeGreaterThan(500);
    expect(track.length).toBeLessThan(900);
  });

  it('samples are spaced roughly evenly by arc length', () => {
    let totalDist = 0;
    for (let i = 1; i < track.samples.length; i++) {
      const a = track.samples[i - 1];
      const b = track.samples[i];
      totalDist += Math.hypot(b.x - a.x, b.z - a.z);
    }
    // plus the closing edge (last → first)
    const last = track.samples[track.samples.length - 1];
    totalDist += Math.hypot(track.samples[0].x - last.x, track.samples[0].z - last.z);
    const expected = track.length;
    expect(totalDist).toBeGreaterThan(expected * 0.9);
    expect(totalDist).toBeLessThan(expected * 1.1);
  });

  it('has consistent forward/right frames (no twisting flips)', () => {
    for (const s of track.samples) {
      const forwardLen = Math.hypot(s.tx, s.tz);
      const rightLen = Math.hypot(s.rx, s.rz);
      expect(forwardLen).toBeCloseTo(1, 6);
      expect(rightLen).toBeCloseTo(1, 6);
      // right is perpendicular to forward (dot ≈ 0)
      expect(s.tx * s.rx + s.tz * s.rz).toBeCloseTo(0, 3);
    }
  });

  it('finish line is at t = 0 and the spawn is just behind it', () => {
    const f = track.finish;
    const s = track.samples[0];
    expect(f.x).toBeCloseTo(s.x, 6);
    expect(f.z).toBeCloseTo(s.z, 6);
    // spawn is behind the finish line along the track direction
    const behind = (track.spawn.x - f.x) * f.tx + (track.spawn.z - f.z) * f.tz;
    expect(behind).toBeLessThan(0);
    expect(Math.abs(behind)).toBeLessThan(8);
  });

  it('gates are placed on the track centerline in t-order', () => {
    expect(track.gates).toHaveLength(4);
    for (let i = 0; i < track.gates.length; i++) {
      const g = track.gates[i];
      const nearestIdx = nearestSample(track.samples, g.x, g.z);
      const s = track.samples[nearestIdx];
      // gate is on the centerline
      expect(Math.hypot(g.x - s.x, g.z - s.z)).toBeLessThan(1.0);
      // gates increase along the track (by arc progress)
      if (i > 0) expect(nearestIdx).toBeGreaterThan(nearestSample(track.samples, track.gates[i - 1].x, track.gates[i - 1].z));
    }
  });

  it('nearestSample finds the track point nearest to a world position', () => {
    // a point just off the track center at sample 0
    const s0 = track.samples[0];
    const idx = nearestSample(track.samples, s0.x + s0.rx * 1.5, s0.z + s0.rz * 1.5);
    expect(idx).toBeCloseTo(0, 0);
  });

  it('nearestSample hint-based search matches the full scan', () => {
    for (let i = 0; i < track.samples.length; i += 50) {
      const s = track.samples[i];
      const withHint = nearestSample(track.samples, s.x, s.z, i);
      const full = nearestSample(track.samples, s.x, s.z);
      expect(withHint).toBe(full);
    }
  });

  it('track never self-intersects (distant parts stay well separated)', () => {
    const N = track.samples.length;
    const minArcDist = 40; // samples — pairs closer than this are on the same bend
    const minDist = GAME_CONFIG.track.halfWidth * 2 + 4; // ribbons must not overlap
    let worst = Infinity;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const idxDist = Math.min(Math.abs(j - i), N - Math.abs(j - i));
        if (idxDist < minArcDist) continue;
        const d = Math.hypot(
          track.samples[i].x - track.samples[j].x,
          track.samples[i].z - track.samples[j].z,
        );
        if (d < worst) worst = d;
      }
    }
    expect(worst).toBeGreaterThan(minDist);
  });
});

describe('track — full-lap simulation with the RaceManager', () => {
  const track = buildTrackData(GAME_CONFIG.track.halfWidth, GAME_CONFIG.track.samples, [...GAME_CONFIG.track.gateT]);

  it('a car riding the center line completes the race', () => {
    const gates: Gate[] = track.gates.map((g) => ({
      x: g.x, z: g.z, tx: g.tx, tz: g.tz, radius: GAME_CONFIG.track.gateRadius,
    }));
    const finish: FinishLine = { x: track.finish.x, z: track.finish.z, tx: track.finish.tx, tz: track.finish.tz };
    const race = new RaceManager(GAME_CONFIG.totalLaps, gates, finish, track.samples.length);

    const N = track.samples.length;
    let sawFinish = false;

    // race starts at the spawn (behind the line) — silent first update
    const spawnVel = { x: track.finish.tx * 40, z: track.finish.tz * 40 };
    const spawnIdx = nearestSample(track.samples, track.spawn.x, track.spawn.z);
    const first = race.update(0.1, { x: track.spawn.x, z: track.spawn.z }, spawnVel, spawnIdx, true);
    expect(first).toHaveLength(0); // silent race start

    const stepsPerLap = N / 2;
    // one extra step so the final lap-3 crossing is covered
    for (let k = 0; k < GAME_CONFIG.totalLaps * stepsPerLap + 1; k++) {
      const idx = (k * 2) % N;
      const s = track.samples[idx];
      const vel = { x: s.tx * 40, z: s.tz * 40 };
      const events = race.update(0.1, { x: s.x, z: s.z }, vel, idx, true);
      for (const ev of events) {
        if (ev.type === 'finish') sawFinish = true;
      }
    }

    expect(race.state.lapsCompleted).toBe(GAME_CONFIG.totalLaps);
    expect(race.state.finished).toBe(true);
    expect(sawFinish).toBe(true);
    expect(race.state.finalTime).not.toBeNull();
  });
});
