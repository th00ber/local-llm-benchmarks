import { describe, expect, test } from "vitest";
import { createRace, formatTime, resetRace, startRace, updateRace, CP_FRACTIONS, RaceState } from "../src/game/race";
import { createCenterline, nearestPoint } from "../src/game/trackGeometry";

/** Drive a virtual car along the centerline from `fromS` to `toS` in `steps`. */
function driveAlongLoop(race: RaceState, cl: ReturnType<typeof createCenterline>, fromS: number, toS: number, steps: number, lateral = 0, dt = 0.1) {
  const events: string[] = [];
  for (let i = 1; i <= steps; i++) {
    const s = fromS + ((toS - fromS) * i) / steps;
    const sMod = ((s % 1) + 1) % 1;
    // map arc fraction -> sample index via cumulative arc length (nearest sample)
    const target = sMod * cl.total;
    let lo = 0;
    let hi = cl.n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cl.cumS[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(cl.cumS[lo - 1] - target) < Math.abs(cl.cumS[lo] - target)) lo -= 1;
    const idx = lo % cl.n;
    const p = cl.pts[idx];
    const n = cl.normals[idx];
    const x = p.x + n.x * lateral;
    const y = p.y + n.y * lateral;
    const info = nearestPoint(cl, x, y);
    const ev = updateRace(race, info.s, info.lateral, dt);
    if (ev.checkpointHit !== undefined) events.push(`cp${ev.checkpointHit}`);
    if (ev.lapCompleted !== undefined) events.push(`lap${ev.lapCompleted}`);
    if (ev.raceFinished) events.push("finish");
  }
  return events;
}

describe("race rules", () => {
  test("initial state", () => {
    const race = createRace(3);
    expect(race.lapsDone).toBe(0);
    expect(race.nextCP).toBe(0);
    expect(race.cpPassed.length).toBe(CP_FRACTIONS.length);
    expect(race.cpPassed.every((p) => !p));
    expect(race.finished).toBe(false);
    expect(race.elapsed).toBe(0);
    expect(race.started).toBe(false);
  });

  test("formatTime formats M:SS.mm", () => {
    expect(formatTime(0)).toBe("0:00.00");
    expect(formatTime(1234)).toBe("0:01.23");
    expect(formatTime(65230)).toBe("1:05.23");
    expect(formatTime(600000)).toBe("10:00.00");
  });

  test("timer runs only after start and stops at finish", () => {
    const race = createRace(1);
    // not started: elapsed stays 0
    updateRace(race, 0.01, 0, 1);
    expect(race.elapsed).toBe(0);
    startRace(race);
    updateRace(race, 0.02, 0, 1);
    expect(race.elapsed).toBeCloseTo(1000, 6);
    // drive one full lap
    driveAlongLoop(race, createCenterline(30), 0.02, 1.02, 100, 0, 1);
    expect(race.finished).toBe(true);
    expect(race.lapsDone).toBe(1);
    const elapsedAtFinish = race.elapsed;
    updateRace(race, 0.05, 0, 1);
    expect(race.elapsed).toBe(elapsedAtFinish); // frozen
  });

  test("checkpoints must be passed in order", () => {
    const race = createRace(1);
    const cl = createCenterline(30);
    startRace(race);
    // drive past CP1..CP3 OFF-road (outside the gate): nothing registered
    driveAlongLoop(race, cl, 0.0, 1.0, 4, 20, 0.1);
    expect(race.nextCP).toBe(0);
    expect(race.lapsDone).toBe(0); // finish crossed off-road: no lap
    // then do the lap properly on-road starting from the finish line
    const evs = driveAlongLoop(race, cl, 1.0, 2.0, 40, 0, 0.1);
    expect(evs).toEqual(["cp1", "cp2", "cp3", "cp4", "lap1", "finish"]);
    expect(race.lapsDone).toBe(1);
  });

  test("crossing finish line without all checkpoints does not count a lap", () => {
    const race = createRace(1);
    const cl = createCenterline(30);
    startRace(race);
    // pass CP1 on-road, do the rest of the lap off-road (outside the gates),
    // cross the finish line off-road: no lap awarded
    driveAlongLoop(race, cl, 0.0, 0.3, 30, 0, 0.1);
    expect(race.nextCP).toBe(1);
    driveAlongLoop(race, cl, 0.3, 1.0, 20, 20, 0.1);
    expect(race.lapsDone).toBe(0);
    expect(race.finished).toBe(false);
  });

  test("backwards driving does not count checkpoints or laps", () => {
    const race = createRace(1);
    const cl = createCenterline(30);
    startRace(race);
    // forward to 0.25 (CP1 passed)
    driveAlongLoop(race, cl, 0.0, 0.25, 25, 0, 0.1);
    expect(race.nextCP).toBe(1);
    expect(race.progress).toBeCloseTo(0.25, 2);
    // reverse back through the start line (s decreasing): progress tracks net
    driveAlongLoop(race, cl, 0.25, -0.05, 30, 0, 0.1);
    expect(race.progress).toBeCloseTo(-0.05, 2);
    expect(race.lapsDone).toBe(0);
    expect(race.finished).toBe(false);
    expect(race.nextCP).toBe(1); // CP1 not re-counted
    // drive forward again past CP1 area: no double-count
    const evs = driveAlongLoop(race, cl, -0.05, 0.35, 40, 0, 0.1);
    expect(evs.filter((e) => e.startsWith("cp")).length).toBe(0);
    expect(race.nextCP).toBe(1);
    expect(race.lapsDone).toBe(0);
  });

  test("full 3-lap race completes with all checkpoints each lap", () => {
    const race = createRace(3);
    const cl = createCenterline(30);
    startRace(race);
    const evs = driveAlongLoop(race, cl, 0.0, 3.0, 300, 0, 1);
    expect(race.lapsDone).toBe(3);
    expect(race.finished).toBe(true);
    expect(race.finishedTime).toBe(300000); // 300 steps * 1s
    expect(evs.filter((e) => e.startsWith("cp")).length).toBe(12);
    expect(evs.filter((e) => e.startsWith("lap")).length).toBe(3);
    expect(evs[evs.length - 1]).toBe("finish");
  });

  test("checkpoint state resets between laps", () => {
    const race = createRace(2);
    const cl = createCenterline(30);
    startRace(race);
    driveAlongLoop(race, cl, 0.0, 1.0, 100, 0, 1);
    expect(race.lapsDone).toBe(1);
    expect(race.cpPassed.every((p) => !p)); // reset after lap
    expect(race.nextCP).toBe(0);
    driveAlongLoop(race, cl, 1.0, 2.0, 100, 0, 1);
    expect(race.lapsDone).toBe(2);
    expect(race.finished).toBe(true);
  });

  test("resetRace restores a fresh race", () => {
    const race = createRace(3);
    startRace(race);
    driveAlongLoop(race, createCenterline(30), 0.0, 1.2, 120, 0, 1);
    expect(race.lapsDone).toBe(1);
    resetRace(race);
    expect(race.lapsDone).toBe(0);
    expect(race.finished).toBe(false);
    expect(race.elapsed).toBe(0);
    expect(race.started).toBe(false);
    expect(race.nextCP).toBe(0);
  });
});
