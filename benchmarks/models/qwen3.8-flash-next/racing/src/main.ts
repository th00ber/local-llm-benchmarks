/**
 * Neon Rush 3D — main game wiring: renderer, scene, lights, game loop,
 * collisions, race events, HUD updates.
 */

import * as THREE from "three";
import { createCenterline, nearestPoint } from "./game/trackGeometry";
import { createCarState, stepCar, speedKmh, clamp } from "./game/physics";
import { createRace, updateRace, resetRace, startRace } from "./game/race";
import { createCarView, updateCarView } from "./game/carView";
import { buildTrackView, setGateState, resetGates, ROAD_HALF, WALL_OFFSET } from "./game/trackView";
import { buildScenery, SKY_COLOR_ZENITH } from "./game/scenery";
import { createChaseCamera, resizeChaseCamera } from "./game/camera";
import { createHud } from "./game/hud";
import { createInput } from "./game/input";

const TOTAL_LAPS = 3;
const MIN_VIEW_W = 390;
const MIN_VIEW_H = 390;

function main(): void {
  const container = document.getElementById("app")!;
  const hud = createHud();

  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);

  // Scene
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x4a3942, 160, 950);

  // Lights
  const hemi = new THREE.HemisphereLight(SKY_COLOR_ZENITH, 0x0a0d12, 1.1);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffc98a, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  const shadowHalf = 90;
  sun.shadow.camera.left = -shadowHalf;
  sun.shadow.camera.right = shadowHalf;
  sun.shadow.camera.top = shadowHalf;
  sun.shadow.camera.bottom = -shadowHalf;
  const sunTarget = new THREE.Object3D();
  scene.add(sunTarget);
  sun.target = sunTarget;
  scene.add(sun);

  // Track + environment
  const cl = createCenterline(50);
  const trackView = buildTrackView(cl);
  scene.add(trackView.group);

  const scenery = buildScenery(cl);
  scene.add(scenery.group);

  // Car
  const startIdx = Math.floor(0.03 * cl.n);
  const sp = cl.pts[startIdx];
  const st = cl.tangents[startIdx];
  const car = createCarState(sp.x, sp.y, Math.atan2(st.y, st.x));
  const carView = createCarView(0x22ccff);
  scene.add(carView.group);

  // Camera
  const chase = createChaseCamera(62, window.innerWidth / window.innerHeight);

  // Race + input + HUD
  const race = createRace(TOTAL_LAPS);
  race.prevS = startIdx / cl.n;
  const input = createInput();

  const collisionToastCooldown = { t: 0 };

  function restart(): void {
    resetRace(race);
    race.prevS = startIdx / cl.n;
    car.x = sp.x;
    car.y = sp.y;
    car.heading = Math.atan2(st.y, st.x);
    car.speed = 0;
    resetGates(trackView.gateCoreMats);
    hud.hideComplete();
    hud.setStartingHint(true);
    hud.toast("Race restarted", "info");
  }

  hud.setRestartHandler(() => restart());

  // Game loop
  let last = performance.now();

  function tick(now: number): void {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    if (input.restart) {
      input.restart = false;
      restart();
    }

    // Race start
    if (!race.started && !race.finished && input.throttle) {
      startRace(race);
      hud.setStartingHint(false);
      hud.toast("GO!", "success");
    }

    // Position on track
    const nearest = nearestPoint(cl, car.x, car.y);
    const limit = WALL_OFFSET - 1.0;
    const onRoad = Math.abs(nearest.lateral) < ROAD_HALF - 0.4;

    // Physics
    stepCar(car, { throttle: input.throttle, brake: input.brake, left: input.left, right: input.right }, dt, onRoad);

    // Barrier walls: clamp car to the corridor; penalty proportional to the
    // velocity component pushing INTO the wall (scraping slides, impacts kill)
    const post = nearestPoint(cl, car.x, car.y);
    if (Math.abs(post.lateral) > limit) {
      const clampedLat = clamp(post.lateral, -limit, limit);
      const n = cl.normals[post.index];
      car.x = post.px + n.x * clampedLat;
      car.y = post.py + n.y * clampedLat;
      const nOut = post.lateral > 0 ? 1 : -1;
      const vn = (Math.cos(car.heading) * n.x + Math.sin(car.heading) * n.y) * nOut * Math.abs(car.speed);
      if (vn > 10) {
        car.speed *= 0.4;
        if (Math.abs(car.speed) > 6 && collisionToastCooldown.t <= 0) {
          hud.toast("CRASH! Barrier", "warn");
          collisionToastCooldown.t = 1.2;
        }
      } else if (vn > 1) {
        car.speed *= 0.85;
      }
      if (Math.abs(car.speed) < 3) car.speed = Math.sign(car.speed || 1) * 3; // crawl away from wall
    }

    // Obstacle collisions
    for (const ob of scenery.obstacles) {
      const dx = car.x - ob.x;
      const dy = car.y - ob.y;
      const d = Math.hypot(dx, dy);
      const minD = ob.radius + 1.6;
      if (d < minD) {
        if (d > 0.001) {
          car.x = ob.x + (dx / d) * minD;
          car.y = ob.y + (dy / d) * minD;
        }
        if (Math.abs(car.speed) > 6 && collisionToastCooldown.t <= 0) {
          hud.toast("Obstacle hit!", "warn");
          collisionToastCooldown.t = 1.2;
        }
        car.speed *= 0.45;
      }
    }
    collisionToastCooldown.t -= dt;

    // Race rules
    const events = updateRace(race, post.s, post.lateral, dt);
    if (events.checkpointHit !== undefined) {
      hud.toast(`Checkpoint ${events.checkpointHit} ✓`, "success");
    }
    if (events.lapCompleted !== undefined) {
      hud.toast(`Lap ${events.lapCompleted} complete!`, "success");
    }
    if (events.raceFinished && race.finishedTime !== null) {
      hud.showComplete(race.finishedTime);
    }

    // Gate visuals follow the checkpoint state
    race.cpPassed.forEach((passed, k) => setGateState(trackView.gateCoreMats, k, passed));

    // Camera + car visuals
    chase.update(car, dt);
    updateCarView(carView, car, input.brake, dt);

    // Sun shadow box follows the car
    sun.position.set(car.x - 160, 150, car.y + 90);
    sunTarget.position.set(car.x, 0, car.y);

    // HUD
    hud.updateSpeed(speedKmh(car.speed));
    hud.updateTime(race.elapsed);
    hud.updateLap(race.lapsDone, race.totalLaps);
    hud.updateCheckpoints(race.nextCP, race.cpFractions.length);

    renderer.render(scene, chase.camera);
    requestAnimationFrame(tick);
  }

  // Responsive resize
  function onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    resizeChaseCamera(chase.camera, w, h);
    if (w < MIN_VIEW_W || h < MIN_VIEW_H) {
      console.warn(`Rendered area ${w}x${h} is below the recommended minimum 390x390.`);
    }
  }
  window.addEventListener("resize", onResize);
  onResize();

  hud.toast("NEON RUSH — 3 laps", "info");
  requestAnimationFrame(tick);
}

main();
