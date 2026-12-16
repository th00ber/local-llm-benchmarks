import * as THREE from 'three';
import { buildTrack, HALF_WIDTH, SAMPLE_COUNT } from './track';
import type { TrackData } from './track';
import { buildCar } from './car';
import type { CarRig } from './car';
import { buildEnvironment } from './environment';
import { buildObstacles, collideObstacles } from './obstacles';
import type { Obstacle } from './obstacles';
import { Input } from './input';
import { Hud } from './hud';
import { RaceTracker } from './race';
import { stepCarPhysics, trackSampleInfo, forwardVector, DEFAULT_HANDLING } from './physics';
import type { CarState } from './physics';

const TOTAL_LAPS = 3;
const CHECKPOINT_US = [0.2, 0.4, 0.6, 0.8];
const CAR_RADIUS = 1.35; // approx collision radius

export class Game {
  private environment: ReturnType<typeof buildEnvironment>;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private track: TrackData;
  private car: CarRig;
  private obstacles: Obstacle[];
  private input: Input;
  private hud: Hud;
  private race: RaceTracker;

  private carState: CarState;
  private checkpointsPassed: Set<number>;
  private raceTime = 0;
  private finalTime: number | null = null;

  private lastSampleIndex = 0;
  private prevU = 0.01;
  private oilTimer = 0;
  private lastToastAt = new Map<string, number>();
  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  private wheelSpin = 0;
  private steerVisual = 0;

  private onResize: () => void;

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.1, 2000);

    this.environment = buildEnvironment(this.scene);
    this.track = buildTrack(this.scene);
    this.car = buildCar();
    this.scene.add(this.car.group);

    const obstacleVisuals = buildObstacles(this.scene, this.track);
    this.obstacles = obstacleVisuals.obstacles;

    this.race = new RaceTracker(TOTAL_LAPS, CHECKPOINT_US);
    this.checkpointsPassed = new Set();

    this.carState = this.startState();
    this.lastSampleIndex = Math.floor(0.012 * SAMPLE_COUNT);
    this.prevU = 0.012;

    this.hud = new Hud(() => this.restart());
    this.hud.attach(container);

    this.input = new Input();
    this.input.attach();
    this.input.setRestartHandler(() => this.restart());

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);

    // initial camera snap
    this.updateCamera(0.5);
  }

  private startState(): CarState {
    const s = this.track.startPosition;
    return { x: s.x, z: s.z, heading: s.heading, speed: 0 };
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  restart(): void {
    this.carState = this.startState();
    this.race.reset();
    this.checkpointsPassed = new Set();
    this.raceTime = 0;
    this.finalTime = null;
    this.oilTimer = 0;
    this.lastSampleIndex = Math.floor(0.012 * SAMPLE_COUNT);
    this.prevU = 0.012;
    this.wheelSpin = 0;
    this.steerVisual = 0;
    this.toast('Race restarted', 'restart', 0);
  }

  private toast(message: string, key = 'event', minIntervalMs = 2500): void {
    const now = performance.now();
    const last = this.lastToastAt.get(key) ?? 0;
    if (now - last < minIntervalMs) return;
    this.lastToastAt.set(key, now);
    this.hud.toast(message);
  }

  start(): void {
    this.clock.start();
    const loop = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      this.tick();
    };
    loop();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.input.detach();
    this.renderer.dispose();
    this.container.innerHTML = '';
  }

  private tick(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.race.phase === 'running') {
      this.raceTime += dt * 1000;
    }

    const input = this.input.state();
    const grip = this.oilTimer > 0 ? 0.35 : 1;
    const wasOil = this.oilTimer > 0;
    this.oilTimer = Math.max(0, this.oilTimer - dt);

    const beforeSpeed = this.carState.speed;
    let next = stepCarPhysics(this.carState, input, dt, DEFAULT_HANDLING, grip);

    // --- track bounds via nearest sample ---
    const info = trackSampleInfo(this.track.samples, next.x, next.z, this.lastSampleIndex);
    this.lastSampleIndex = info.index;
    const u = info.index / SAMPLE_COUNT;
    const sample = this.track.samples[info.index];
    const rx = -sample.fz;
    const rz = sample.fx;

    const maxLateral = HALF_WIDTH - CAR_RADIUS;
    if (Math.abs(info.lateral) > maxLateral) {
      // push back inside the barrier
      const clampedL = Math.sign(info.lateral) * maxLateral;
      next.x = sample.x + rx * clampedL + sample.fx * info.longitudinal;
      next.z = sample.z + rz * clampedL + sample.fz * info.longitudinal;
      next.speed *= 0.55;
      if (Math.abs(beforeSpeed) > 14) this.toast('Barrier!', 'barrier', 1500);
    }

    // --- obstacles ---
    const collision = collideObstacles(this.obstacles, next.x, next.z);
    if (collision.hitPillars > 0) {
      // bounce: push out of pillar radius along the normal
      for (const o of this.obstacles) {
        if (o.kind !== 'pillar') continue;
        const dx = next.x - o.x;
        const dz = next.z - o.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < o.radius * o.radius && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          next.x = o.x + (dx / d) * (o.radius + 0.05);
          next.z = o.z + (dz / d) * (o.radius + 0.05);
          next.speed *= 0.35;
          this.toast('💥 Hit a pillar!', 'pillar', 1500);
        }
      }
    }
    if (collision.oil && !wasOil) {
      this.oilTimer = 1.0;
      this.toast('⚠ Oil slick — low grip!', 'oil', 2000);
    }
    if (collision.oil) {
      this.oilTimer = Math.max(this.oilTimer, 0.35);
    }
    if (collision.bump && beforeSpeed > 18) {
      next.speed *= 0.6;
      this.toast('⚡ Speed bump!', 'bump', 1200);
    }

    this.carState = next;

    // --- race logic ---
    if (this.race.phase === 'running') {
      this.handleRaceLogic(u);
    }

    // --- visuals ---
    this.updateCarVisuals(dt, input);
    this.updateCamera(dt);
    this.hud.set({
      title: 'NEON RUSH',
      lap: this.race.lap,
      totalLaps: TOTAL_LAPS,
      timeMs: this.raceTime,
      speedKmh: Math.abs(next.speed) * 3.2,
      phase: this.race.phase,
      finalTimeMs: this.finalTime,
    });
    this.hud.update(performance.now());
    this.environment.update(dt);

    this.renderer.render(this.scene, this.camera);
  }

  private handleRaceLogic(u: number): void {
    const forward = forwardVector(this.carState.heading);
    const sample = this.track.samples[this.lastSampleIndex];
    const worldSpeedX = forward.fx * this.carState.speed;
    const worldSpeedZ = forward.fz * this.carState.speed;
    const along = worldSpeedX * sample.fx + worldSpeedZ * sample.fz;
    const movingForward = along > 0;

    // checkpoints
    for (const cu of CHECKPOINT_US) {
      const du = Math.min(Math.abs(u - cu), 1 - Math.abs(u - cu));
      if (du < 0.028 && !this.checkpointsPassed.has(cu)) {
        const event = this.race.passCheckpoint(cu);
        if (event.type === 'checkpoint') {
          this.checkpointsPassed.add(cu);
          this.toast(event.message, 'checkpoint', 300);
        } else {
          this.toast(event.message, 'checkpoint', 1500);
        }
      }
    }

    // finish line crossing
    const prevNearLine = this.prevU > 0.85;
    const currNearLine = u < 0.15;
    if (prevNearLine && currNearLine && movingForward) {
      const event = this.race.crossFinishLine(true);
      if (event.type === 'lap' || event.type === 'complete') {
        this.checkpointsPassed = new Set();
        this.toast(event.message, 'lap', 200);
        if (event.type === 'complete') {
          this.finalTime = this.raceTime;
        }
      } else if (event.message !== 'Wrong direction') {
        this.toast(event.message, 'lap', 600);
      }
    }

    // reverse direction crossing also tracked to avoid false "lap"
    this.prevU = u;
  }

  private updateCarVisuals(dt: number, input: ReturnType<Input['state']>): void {
    const s = this.carState;
    this.car.group.position.set(s.x, 0, s.z);
    this.car.group.rotation.y = s.heading;

    // wheel spin
    this.wheelSpin += (s.speed * dt) / 0.48;
    for (const w of this.car.wheels) w.rotation.x = this.wheelSpin;

    // steering visual
    const targetSteer = (input.steerLeft ? 1 : 0) - (input.steerRight ? 1 : 0);
    this.steerVisual += (targetSteer * 0.38 - this.steerVisual) * Math.min(1, dt * 8);
    for (const p of this.car.steerPivots) p.rotation.y = this.steerVisual;

    // body roll/lean
    const roll = this.steerVisual * Math.min(1, Math.abs(s.speed) / 40) * 0.35;
    this.car.group.rotation.z = roll;
    this.car.group.rotation.x = 0;

    // headlight flicker polish
    for (const l of this.car.headlights) l.intensity = 50 + Math.sin(performance.now() * 0.004) * 4;
  }

  private updateCamera(dt: number): void {
    const s = this.carState;
    const { fx, fz } = forwardVector(s.heading);
    const standOffset = 10.2;
    const height = 6.1;
    const targetX = s.x - fx * standOffset;
    const targetZ = s.z - fz * standOffset;
    const lookX = s.x + fx * 7;
    const lookZ = s.z + fz * 7;

    const k = dt > 0 ? 1 - Math.exp(-dt * 5.5) : 1;
    this.camera.position.x += (targetX - this.camera.position.x) * k;
    this.camera.position.y += (height - this.camera.position.y) * k;
    this.camera.position.z += (targetZ - this.camera.position.z) * k;
    this.camera.lookAt(lookX, 1.9, lookZ);

    // subtle speed-based FOV
    const speed = Math.abs(s.speed);
    const targetFov = 62 + Math.min(14, speed * 0.22);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3);
      this.camera.updateProjectionMatrix();
    }
  }
}
