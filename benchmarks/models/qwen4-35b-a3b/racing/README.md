# Neon Dawn GP — 3D Arcade Racing

A complete, playable single-player 3D arcade racing game built with **Vite + TypeScript + Three.js**. All visuals are procedural (geometry, materials, canvas-generated textures) — no external assets.

## Run it

```bash
npm install
npm run dev        # development server
npm run build      # type-check + production build
npm run preview    # serve the production build
npm test           # unit tests (vitest)
```

## How to play

- **W / ↑** — accelerate
- **S / ↓** — brake, then reverse when nearly stopped
- **Q / ←** — steer left
- **D / →** — steer right
- **R** (or the RESTART button) — restart the race

Complete **3 laps** of the closed circuit. Pass the four neon checkpoint gates **in order**, then cross the checkered start/finish line. Hazards on track: traffic cones (knocked away, you slow down), solid pylons (hard bounce), and oil slicks (severely reduced grip). Touching the neon barriers costs speed. When lap 3 ends, a Race Complete overlay shows your total time, best lap and per-lap splits.

## Rendering & atmosphere

- Early-morning dawn look: gradient sky dome, **visible sun disk on the horizon** and warm low-angle directional light.
- **Real-time shadows**: the sun casts long, dramatic shadows (PCF soft shadow maps, 2048²) from the car, gates, walls, cones and pylons onto the track.
- **Neon bloom**: `UnrealBloomPass` post-processing (with MSAA render target + `OutputPass` tone mapping) makes the neon strips, gates, rings and sun glow.
- Oil slicks are flat decals hugging the asphalt (pre-rotated geometry, no depth write) with an iridescent sheen and a faint neon rim so the hazard reads clearly.

## Structure

```
src/
  main.ts               entry point
  style.css             HUD / overlay styling (responsive)
  game/
    game.ts             game loop, collisions, camera, wiring
    driving.ts          pure arcade driving physics (unit-tested)
    race.ts             lap/checkpoint state machine (unit-tested)
    track.ts            track centerline sampling & nearest-point queries
    trackVisuals.ts     procedural track, walls, gates, obstacles
    car.ts              procedural car model
    environment.ts      sky, sun, mountains, pylons, decorative rings
    hud.ts              HUD updates & toasts
    input.ts            keyboard handling
    format.ts           time formatting
tests/                  vitest unit tests (physics, race rules, track, format)
scripts/                browser smoke/autoplay/boundary checks (playwright-core, dev-only)
```

## Tests

- `npm test` — 25 unit tests covering driving physics, lap/checkpoint rules (order, direction, back-and-forth protection), track queries and time formatting.
- `node scripts/autoplay.mjs` — launches headless Chrome, drives a bot for 3 full laps, verifies checkpoints, the Race Complete overlay and restart.
- `node scripts/boundary.mjs` — verifies the car can never escape the barrier corridor.
- `node scripts/smoke.mjs` — loads the game, checks HUD, controls, restart and narrow-viewport layout; asserts zero page errors.