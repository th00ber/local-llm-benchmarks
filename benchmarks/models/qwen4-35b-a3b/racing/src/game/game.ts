import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DEFAULT_DRIVE_CONFIG, stepDriving, type CarState } from './driving';
import { buildCar, type CarVisuals } from './car';
import { buildEnvironment } from './environment';
import { Hud } from './hud';
import { Input } from './input';
import { RaceManager } from './race';
import { TRACK_HALF_WIDTH, TrackPath } from './track';
import {
  buildObstacles,
  buildTrack,
  resetObstacles,
  updateObstacles,
  type Obstacle,
  type TrackVisuals,
} from './trackVisuals';

const TOTAL_LAPS = 3;
const CAR_RADIUS = 1.35;
/** Displayed speed = internal units/s * this factor (km/h). */
const SPEED_TO_KMH = 5;
const MAX_DT = 0.05;

export class Game {
  readonly path = new TrackPath();
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private track: TrackVisuals;
  private obstacles: Obstacle[];
  private car: CarVisuals;
  private rings: THREE.Group;
  private hud: Hud;
  private input = new Input();
  private race: RaceManager;

  private carState: CarState = { x: 0, z: 0, heading: 0, speed: 0 };
  private raceTime = 0;
  private lapTimes: number[] = [];
  private lapStartTime = 0;
  private prevProgressIndex = 0;
  private lastProgressIndex = 0;
  private steerVisual = 0;
  private oilTimer = 0;
  private hitCooldown = new Map<Obstacle, number>();
  private lastTime = 0;
  private cameraPos = new THREE.Vector3();
  private cameraLook = new THREE.Vector3();
  private tmpVec = new THREE.Vector3();
  private rafId = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2000);
    this.scene.fog = new THREE.Fog(0x3a2352, 180, 1100);

    const env = buildEnvironment(this.path);
    this.scene.add(env.group);
    this.rings = env.rings;

    this.track = buildTrack(this.path);
    this.scene.add(this.track.group);

    this.obstacles = buildObstacles(this.path);
    for (const o of this.obstacles) this.scene.add(o.object);

    this.car = buildCar();
    // Cast dramatic long morning shadows (skip transparent glow planes).
    this.car.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.material.transparent) obj.castShadow = true;
    });
    this.scene.add(this.car.group);

    this.hud = new Hud();

    const checkpointIndices = [0.2, 0.4, 0.6, 0.8].map((f) => this.path.indexAtFraction(f));
    this.race = new RaceManager(checkpointIndices, this.path.count, TOTAL_LAPS);

    document.getElementById('restart-btn')!.addEventListener('click', () => this.restart());
    document.getElementById('finish-restart-btn')!.addEventListener('click', () => this.restart());

    // Post-processing: bloom gives the neon signs, gates and sun their glow.
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { samples: 4, type: THREE.HalfFloatType });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(size.clone(), 0.9, 0.5, 0.72));
    this.composer.addPass(new OutputPass());

    window.addEventListener('resize', this.onResize);
    this.onResize();
    this.restart();

    // Debug/testing hook (read-only access for automated smoke tests).
    (window as unknown as { __game?: Game }).__game = this;
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  /** Reset car, timer, checkpoints, laps and completion state. */
  restart(): void {
    const startIndex = this.path.count - 40; // just behind the finish line
    const p = this.path.positionAt(startIndex);
    this.carState.x = p.x;
    this.carState.z = p.z;
    this.carState.heading = this.path.headingAt(startIndex);
    this.carState.speed = 0;
    this.lastProgressIndex = startIndex;

    this.race.reset();
    this.raceTime = 0;
    this.lapTimes = [];
    this.lapStartTime = 0;
    this.oilTimer = 0;
    this.hitCooldown.clear();
    for (const gate of this.track.gates) gate.reset();
    resetObstacles(this.obstacles);
    this.hud.reset();
    this.hud.setLapTimes([]);

    // Snap camera behind the car immediately.
    this.updateCamera(1, true);
  }

  start(): void {
    this.lastTime = performance.now();
    const loop = (now: number): void => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - this.lastTime) / 1000, MAX_DT);
      this.lastTime = now;
      this.update(dt);
      this.composer.render();
    };
    this.rafId = requestAnimationFrame(loop);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }

  private update(dt: number): void {
    if (this.input.consumeRestart()) this.restart();

    if (!this.race.finished) {
      this.raceTime += dt;
      this.stepCar(dt);
      this.handleObstacles();
      this.updateRaceProgress();
    }

    this.updateCarVisuals(dt);
    this.updateCamera(dt, false);
    updateObstacles(this.obstacles, dt);

    // Idle decoration: slowly spin the floating rings.
    this.rings.rotation.y += dt * 0.02;

    this.hud.update(
      this.race.lap,
      TOTAL_LAPS,
      this.raceTime,
      Math.abs(this.carState.speed) * SPEED_TO_KMH,
      this.race.checkpointsPassed,
      this.track.gates.length,
    );
  }

  private stepCar(dt: number): void {
    const input = this.input.sample();
    this.steerVisual += (input.steer - this.steerVisual) * Math.min(1, dt * 8);

    const onOil = this.oilTimer > 0;
    if (onOil) this.oilTimer -= dt;
    const grip = onOil ? 0.12 : 1;

    this.prevProgressIndex = this.lastProgressIndex;
    stepDriving(this.carState, input, dt, DEFAULT_DRIVE_CONFIG, grip);

    // Keep the car inside the barriers.
    this.tmpVec.set(this.carState.x, 0, this.carState.z);
    const near = this.path.nearest(this.tmpVec, this.lastProgressIndex);
    const limit = TRACK_HALF_WIDTH + 0.6 - CAR_RADIUS;
    if (Math.abs(near.lateral) > limit) {
      const s = this.path.sideAt(near.index);
      const sign = Math.sign(near.lateral);
      const push = Math.abs(near.lateral) - limit;
      this.carState.x -= s.x * push * sign;
      this.carState.z -= s.z * push * sign;
      if (Math.abs(this.carState.speed) > 6) {
        this.carState.speed *= 0.55;
        this.hud.collisionToast(now_seconds());
      }
    }
    this.lastProgressIndex = near.index;
  }

  private handleObstacles(): void {
    for (const o of this.obstacles) {
      const dx = this.carState.x - o.position.x;
      const dz = this.carState.z - o.position.z;
      const distSq = dx * dx + dz * dz;
      const touchDist = o.radius + CAR_RADIUS;

      if (o.kind === 'oil') {
        if (distSq < touchDist * touchDist && this.oilTimer <= 0) {
          this.oilTimer = 1.4;
          this.hud.toast('OIL SLICK — LOW GRIP!', 'warn');
        }
        continue;
      }

      if (distSq >= touchDist * touchDist) continue;

      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;

      if (o.kind === 'cone') {
        if (!o.hit) {
          o.hit = true;
          o.velocity.set(nx * 7 + (Math.random() - 0.5) * 2, 6, nz * 7 + (Math.random() - 0.5) * 2);
          o.spin.set((Math.random() - 0.5) * 12, 0, (Math.random() - 0.5) * 12);
          this.carState.speed *= 0.55;
          this.hud.toast('CONE HIT!', 'warn');
        }
      } else {
        // Solid pylon: push the car out and bounce.
        const push = touchDist - dist;
        this.carState.x += nx * push;
        this.carState.z += nz * push;
        this.carState.speed *= -0.3;
        const last = this.hitCooldown.get(o) ?? -Infinity;
        if (now_seconds() - last > 1) {
          this.hitCooldown.set(o, now_seconds());
          this.hud.collisionToast(now_seconds());
        }
      }
    }
  }

  private updateRaceProgress(): void {
    const events = this.race.update(this.prevProgressIndex, this.lastProgressIndex);
    for (const ev of events) {
      if (ev.type === 'checkpoint') {
        const gate = this.track.gates[(ev.checkpointIndex ?? 1) - 1];
        if (gate) gate.barMaterial.color.setHex(0x46ff96);
        this.hud.toast(`CHECKPOINT ${ev.checkpointIndex} / ${this.track.gates.length}`, 'success');
      } else if (ev.type === 'lap') {
        for (const gate of this.track.gates) gate.reset();
        this.lapTimes.push(this.raceTime - this.lapStartTime);
        this.lapStartTime = this.raceTime;
        this.hud.setLapTimes(this.lapTimes);
        this.hud.toast(`LAP ${ev.lap} / ${TOTAL_LAPS}`, 'success');
      } else if (ev.type === 'finish') {
        this.lapTimes.push(this.raceTime - this.lapStartTime);
        this.hud.setLapTimes(this.lapTimes);
        this.hud.showFinish(this.raceTime, this.lapTimes);
      }
    }
  }

  private updateCarVisuals(dt: number): void {
    const g = this.car.group;
    g.position.set(this.carState.x, 0, this.carState.z);
    g.rotation.y = this.carState.heading;

    // Body lean into corners + slight squat under acceleration.
    this.car.body.rotation.z = this.steerVisual * 0.06 * Math.min(1, Math.abs(this.carState.speed) / 20);
    this.car.body.rotation.x = -this.input.sample().throttle * 0.015;

    const spin = (this.carState.speed / 0.42) * dt;
    for (const w of this.car.wheels) w.rotation.x += spin;

    // Brake glow: taillights brighten when braking.
    const braking = this.input.sample().brake;
    this.car.taillightMat.color.setHex(braking ? 0xff5577 : 0xff2255);
  }

  private updateCamera(dt: number, snap: boolean): void {
    const h = this.carState.heading;
    const fx = -Math.sin(h);
    const fz = -Math.cos(h);
    const dist = 11;
    const height = 5.2;
    const desiredX = this.carState.x - fx * dist;
    const desiredZ = this.carState.z - fz * dist;

    if (snap) {
      this.cameraPos.set(desiredX, height, desiredZ);
      this.cameraLook.set(this.carState.x + fx * 8, 1.5, this.carState.z + fz * 8);
    } else {
      const k = 1 - Math.exp(-5 * dt);
      const kl = 1 - Math.exp(-8 * dt);
      this.cameraPos.x += (desiredX - this.cameraPos.x) * k;
      this.cameraPos.y += (height - this.cameraPos.y) * k;
      this.cameraPos.z += (desiredZ - this.cameraPos.z) * k;
      const lookX = this.carState.x + fx * 10;
      const lookZ = this.carState.z + fz * 10;
      this.cameraLook.x += (lookX - this.cameraLook.x) * kl;
      this.cameraLook.y += (1.5 - this.cameraLook.y) * kl;
      this.cameraLook.z += (lookZ - this.cameraLook.z) * kl;
    }
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLook);
  }
}

function now_seconds(): number {
  return performance.now() / 1000;
}