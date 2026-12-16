# Neon Dawn GP

A single-player, third-person **3D arcade racing game** built with
**Vite + TypeScript + Three.js**. All visuals are generated procedurally in
code — no external assets.

## The game

- A closed ~700 m neon circuit with straights, sweepers and an S-chicane,
  surrounded by a futuristic city at dawn (low sun, long shadows, bloom).
- Arcade car handling: acceleration, drag, braking/reverse, speed-dependent
  steering. Perimeter barriers keep you on the road; cones and barrels on
  track slow you down when hit.
- **3-lap race** with a start/finish line, 3 mid-track checkpoint arches and
  strict in-order lap validation (back-and-forth over the finish line never
  counts).
- HUD: title, `Lap X / 3`, live race timer, speed (km/h), driving instructions,
  toasts for checkpoints/collisions, and a Restart button.

## Controls

| Key | Action |
| --- | --- |
| `Z` / `↑` | Accelerate |
| `S` / `↓` | Brake, then reverse when stopped |
| `Q` / `←` | Steer left |
| `D` / `→` | Steer right |
| `R` | Restart the race |

(`W`/`A` also work as aliases.)

## Commands

```bash
npm install        # install dependencies
npm run dev        # start the dev server (http://localhost:5173)
npm test           # unit tests (vitest): physics, track math, lap logic
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build (http://localhost:4173)
```

## Project layout

```
src/
  main.ts            entry point, bootstraps the game
  style.css          HUD styling
  Game.ts            orchestration: loop, input, collisions, camera, race flow
  hud.ts             DOM HUD (panels, toasts, countdown, finish screen)
  game/              pure logic, unit-tested, no Three.js dependency
    track.ts         closed Catmull-Rom circuit sampling & queries
    physics.ts       arcade car step (accel/drag/steering)
    raceLogic.ts     lap/checkpoint state machine
  three/             scene construction
    world.ts         sky, sun, lights, ground, procedural city
    carModel.ts      the car (primitives + neon details)
    trackMeshes.ts   road, neon strips, gates, barriers, obstacles
test/                vitest unit tests + headless e2e scripts
```
