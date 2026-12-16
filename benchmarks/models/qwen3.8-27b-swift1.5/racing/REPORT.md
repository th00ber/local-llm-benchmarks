# Final Report — Neon Dawn GP

## What was implemented

The repository started empty (only the challenge brief), so the whole project
was scaffolded from scratch with `npm` and then fully implemented:

- **Stack**: Vite 6 + TypeScript (strict) + Three.js r175, unit tests with Vitest.
  No runtime dependencies beyond `three`; no external assets — every visual is
  procedural (geometry, materials, canvas-generated textures, GLSL sky shader).
- **World**: closed ~700 m Catmull-Rom circuit (11 control points: long start
  straight, right sweeper, S-chicane, left hairpin), dark asphalt surface with
  neon edge strips and center dashes, dawn environment — gradient sky dome with
  a low sun disc/halo, warm low-angle directional light with real-time soft
  shadows following the car, fog, grid ground, ~54 procedural city buildings
  with lit windows, landmark towers, floating neon rings, pylons and rocks.
- **Car**: recognizable futuristic sports car from primitives (body, cabin
  glass, spoiler, splitter, glowing side strips/underglow/headlights), wheels
  spin with speed, front wheels steer visually, underglow scales with speed.
  The car always faces its travel direction (`rotation.y = heading`).
- **Handling**: arcade model with acceleration (24 m/s²), brake + reverse,
  proportional drag, rolling friction, top-speed clamp (46 m/s ≈ 165 km/h) and
  low/high-speed steering scaling. All movement is delta-time based (dt clamped).
- **Collisions**: car-vs-segment collision against instanced perimeter barriers
  on both track edges (push-out + speed loss + camera shake + toast), so the
  course cannot be bypassed; plus 5 on-track hazards (3 cones, 2 barrels) that
  push the car out, cut speed ~65 % and tumble when hit.
- **Race rules**: 3 laps; start/finish gantry with checkered line + banner; 3
  checkpoint arches at 25 % / 50 % / 75 % of the loop. A lap only counts when
  all gates are crossed forward, in order (validated by sign-change detection
  with a proximity guard). Back-and-forth over the finish line does not award
  laps. Countdown start (3-2-1-GO), live timer, `Race Complete` overlay with
  final time; `R` key + on-screen button restarts car, timer, checkpoints, lap
  counter and obstacles consistently.
- **Camera**: smooth third-person chase camera (exponential smoothing) that
  keeps the road ahead visible; impact shake feedback.
- **HUD** (DOM/CSS, neon themed): title `NEON DAWN GP`, `Lap X / 3`, elapsed
  time, speed in km/h, control instructions, toasts for checkpoints/laps/
  collisions/walls, persistent Restart button, countdown overlay and finish
  panel. Scales with `clamp()`; verified usable at 1280×720 and 390×844.
- **Post-processing**: UnrealBloom (part of the installed `three` package, no
  new dependency) for the glowy neon look, ACES tone mapping.

## Commands run and outcomes

| Command | Outcome |
| --- | --- |
| `npm install` | OK (three, vite 6, typescript, vitest; puppeteer-core installed with `--no-save` only for testing) |
| `npx tsc --noEmit` | clean |
| `npx vitest run` | **28/28 tests pass** (physics: accel/top-speed cap, brake/reverse, coast-down, steering direction & speed scaling; track: sampling, closure, tangents, nearest-index local search + wrap, lateral sign; race logic: in-order laps, no back-and-forth counting, finish lock, reset) |
| `npm run build` | **succeeds** (tsc + vite → `dist/`, ~523 kB JS / 134 kB gzip) |
| `npx vite preview` + headless Chrome (`test/e2e.mjs`) | full autonomous race: countdown → 3 laps completed in **147.0 s** with zero uncaught JS errors; R-key restart verified (phase→countdown, lap 1, time 0, finish panel hidden); HUD visible at 390×844 |
| `test/metrics.mjs` | car lateral offset stayed ≤ 6.27 m (< track half-width 7 m) — barriers contain the car; wall contact verified (throttle-only run ends pinned to a barrier) |
| `test/pixels.mjs` | screenshots are not black: mean luminance 64–102, 3–8 % bright (neon) pixels |

## Known limitations

- Visual aesthetics were validated programmatically (rendering works, neon
  highlights present, no black frames, shadows enabled) and by code review; a
  human should glance at `shots/*.png` for final art-direction sign-off.
- The autopilot test bot takes ~50 s/lap; a skilled player will be faster.
- Obstacles are static (they tumble but do not respawn mid-race); restart
  restores them.
- Headless runs use software GL, so measured fps there is not representative of
  real hardware; the scene is light (~60 draw calls) and uses one instanced
  mesh batch for barriers/buildings/rocks to stay cheap on typical desktop GPUs.
