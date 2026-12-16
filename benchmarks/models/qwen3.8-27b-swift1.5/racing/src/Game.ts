import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { Track, Vec2 } from './game/track';
import { CarState, DriveInput, stepCar, PHYS } from './game/physics';
import { RaceTracker } from './game/raceLogic';
import { buildWorld, SUN_DIRECTION } from './three/world';
import { CarModel } from './three/carModel';
import { buildTrackVisuals, TrackVisuals, ObstacleSpec } from './three/trackMeshes';
import { Hud, formatRaceTime } from './hud';

/** Control points of the circuit (XZ plane). The spline closes on itself. */
const TRACK_CONTROL_POINTS: Vec2[] = [
  { x: 0, z: -132 },
  { x: 98, z: -126 },
  { x: 164, z: -72 },
  { x: 178, z: 18 },
  { x: 128, z: 88 },
  { x: 52, z: 98 },
  { x: -12, z: 58 },
  { x: -78, z: 102 },
  { x: -146, z: 78 },
  { x: -170, z: -8 },
  { x: -128, z: -98 },
];

const TOTAL_LAPS = 3;
/** Checkpoint fractions around the loop; the last one is the start/finish line. */
const GATE_FRACS = [0.25, 0.5, 0.75, 0];
const OBSTACLE_SPECS: ObstacleSpec[] = [
  { t: 0.14, lat: -3.2, kind: 'cone' },
  { t: 0.36, lat: 2.6, kind: 'barrel' },
  { t: 0.52, lat: -2.4, kind: 'cone' },
  { t: 0.68, lat: 3.4, kind: 'barrel' },
  { t: 0.85, lat: -1.6, kind: 'cone' },
];

const CAR_RADIUS = 1.15;
const HALF_TRACK_WIDTH = 7;

/** Bloom tuning (UnrealBloomPass) — tweak and reload to compare. */
const BLOOM_STRENGTH = 0.45; // halo intensity (0 = off, ~2 = very strong)
const BLOOM_RADIUS = 0.5;   // glow spread/diffusion
const BLOOM_THRESHOLD = 0.2; // brightness needed before something blooms

type Phase = 'countdown' | 'racing' | 'finished';

interface GateData {
  x: number;
  z: number;
  nx: number; // forward direction (tangent)
  nz: number;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private sunLight: THREE.DirectionalLight;
  private sunTarget: THREE.Object3D;
  private track: Track;
  private visuals: TrackVisuals;
  private carModel: CarModel;
  private tracker = new RaceTracker(TOTAL_LAPS, GATE_FRACS.length);
  private hud: Hud;

  private container: HTMLElement;
  private phase: Phase = 'countdown';
  private countdownT = 3.0;
  private goTimer = 0;
  private raceTime = 0;
  private finalTime = 0;
  private carState: CarState = { x: 0, z: 0, heading: 0, speed: 0 };
  private carIndex = 0;
  private steerVisual = 0;

  private gates: GateData[] = [];
  private prevGateSigned: number[] = [];
  private barrierSegments: { ax: number; az: number; bx: number; bz: number }[] = [];

  private keys = new Set<string>();
  private shake = 0;
  private wallToastCooldown = 0;
  private crashToastCooldown = 0;

  private clock = new THREE.Clock();
  private camPos = new THREE.Vector3();
  private camLookAt = new THREE.Vector3();
  private rafId = 0;
  private disposed = false;

  private onResizeBound = () => this.onResize();
  private onKeyDownBound = (e: KeyboardEvent) => this.onKey(e, true);
  private onKeyUpBound = (e: KeyboardEvent) => this.onKey(e, false);

  constructor(container: HTMLElement) {
    this.container = container;

    // --- Renderer / scene / camera ----------------------------------------
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.className = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const world = buildWorld(this.scene);
    this.sunLight = world.sunLight;
    this.sunTarget = world.sunTarget;

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.1, 1700);

    // --- Post-processing: neon bloom ---------------------------------------
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight),
      BLOOM_STRENGTH,
      BLOOM_RADIUS,
      BLOOM_THRESHOLD
    );
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());

    // --- Track + visuals + car ----------------------------------------------
    this.track = new Track(TRACK_CONTROL_POINTS, 64);
    this.visuals = buildTrackVisuals(this.scene, this.track, GATE_FRACS, OBSTACLE_SPECS);
    this.carModel = new CarModel();
    this.scene.add(this.carModel.root);

    // --- Precomputed game data ------------------------------------------------
    GATE_FRACS.forEach((frac) => {
      const i = this.track.indexAtFrac(frac);
      const p = this.track.pointAt(i);
      const t = this.track.tangentAt(i);
      this.gates.push({ x: p.x, z: p.z, nx: t.x, nz: t.z });
    });

    for (let i = 0; i < this.track.count; i += 4) {
      const e = HALF_TRACK_WIDTH + 0.42; // barrier edge offset
      for (const s of [e, -e]) {
        const p1 = this.track.pointAt(i);
        const t1 = this.track.tangentAt(i);
        const p2 = this.track.pointAt(i + 4);
        const t2 = this.track.tangentAt(i + 4);
        this.barrierSegments.push({
          ax: p1.x + t1.z * s,
          az: p1.z - t1.x * s,
          bx: p2.x + t2.z * s,
          bz: p2.z - t2.x * s,
        });
      }
    }

    // --- HUD + input ----------------------------------------------------------
    this.hud = new Hud(container);
    this.hud.onRestart = () => this.restart();

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);

    this.restart();
    this.rafId = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------------ input

  private onKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
    ) {
      e.preventDefault();
    }
    if (down) {
      this.keys.add(code);
      if (code === 'KeyR' && !e.repeat) this.restart();
    } else {
      this.keys.delete(code);
    }
  }

  private getInput(): DriveInput {
    const k = this.keys;
    return {
      throttle: k.has('KeyZ') || k.has('ArrowUp') || k.has('KeyW'),
      brake: k.has('KeyS') || k.has('ArrowDown'),
      left: k.has('KeyQ') || k.has('ArrowLeft') || k.has('KeyA'),
      right: k.has('KeyD') || k.has('ArrowRight'),
    };
  }

  // --------------------------------------------------------------- lifecycle

  restart(): void {
    const i = this.track.indexAtFrac(0.98); // just before the finish line
    const p = this.track.pointAt(i);
    const t = this.track.tangentAt(i);
    this.carState = { x: p.x, z: p.z, heading: Math.atan2(t.x, t.z), speed: 0 };
    this.carIndex = i;

    this.tracker.reset();
    this.phase = 'countdown';
    this.countdownT = 3.0;
    this.goTimer = 0;
    this.raceTime = 0;
    this.finalTime = 0;
    this.shake = 0;
    this.wallToastCooldown = 0;
    this.crashToastCooldown = 0;
    this.steerVisual = 0;

    this.prevGateSigned = this.gates.map((g) => (this.carState.x - g.x) * g.nx + (this.carState.z - g.z) * g.nz);

    // Restore obstacles.
    for (const o of this.visuals.obstacles) {
      o.hitT = -1;
      o.group.position.set(o.x, 0, o.z);
      o.group.rotation.set(0, 0, 0);
    }

    this.hud.hideFinish();
    this.hud.setCountdown(3);
    this.hud.setLap(this.tracker.lap, TOTAL_LAPS);
    this.hud.setTime(0);
    this.hud.setSpeed(0);

    // Snap the camera to the starting pose.
    const fwd = new THREE.Vector3(Math.sin(this.carState.heading), 0, Math.cos(this.carState.heading));
    this.camPos.set(this.carState.x - fwd.x * 9.5, 4.6, this.carState.z - fwd.z * 9.5);
    this.camera.position.copy(this.camPos);
    this.camLookAt.set(this.carState.x + fwd.x * 7, 1.2, this.carState.z + fwd.z * 7);
    this.camera.lookAt(this.camLookAt);

    // Sync the car mesh immediately.
    this.carModel.root.position.set(this.carState.x, 0, this.carState.z);
    this.carModel.root.rotation.y = this.carState.heading;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.renderer.dispose();
  }

  private onResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  // ------------------------------------------------------------------- loop

  private loop = (): void => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this.update(dt);
    this.composer.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.wallToastCooldown -= dt;
    this.crashToastCooldown -= dt;
    this.shake *= Math.exp(-dt * 6);

    // --- Countdown / phase transitions -------------------------------------
    if (this.phase === 'countdown') {
      this.countdownT -= dt;
      if (this.countdownT <= 0) {
        this.phase = 'racing';
        this.goTimer = 0.9;
      }
      this.hud.setCountdown(this.countdownT > 0 ? Math.ceil(this.countdownT) : 'GO');
    } else if (this.goTimer > 0) {
      this.goTimer -= dt;
      this.hud.setCountdown('GO');
      if (this.goTimer <= 0) this.hud.setCountdown(null);
    }

    // --- Drive -----------------------------------------------------------------
    const input = this.phase === 'countdown' ? null : this.getInput();
    let steerTarget = 0;
    if (input) {
      steerTarget = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      this.carState = stepCar(this.carState, input, dt);
    }
    this.steerVisual += (steerTarget - this.steerVisual) * Math.min(dt * 8, 1);

    // --- Track position ---------------------------------------------------------
    this.carIndex = this.track.nearestIndex(this.carState.x, this.carState.z, this.carIndex, 30);

    // --- Collisions ----------------------------------------------------------------
    if (input) {
      this.collideWithBarriers();
      for (const o of this.visuals.obstacles) this.collideWithObstacle(o);
    }

    // --- Gates / laps ---------------------------------------------------------------
    const crossed: number[] = [];
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      const d = (this.carState.x - g.x) * g.nx + (this.carState.z - g.z) * g.nz;
      if (
        this.prevGateSigned[i] < 0 &&
        d >= 0 &&
        (this.carState.x - g.x) ** 2 + (this.carState.z - g.z) ** 2 < (HALF_TRACK_WIDTH * 2 + 8) ** 2
      ) {
        crossed.push(i);
      }
      this.prevGateSigned[i] = d;
    }

    if (crossed.length > 0) {
      const events = this.tracker.update(crossed);
      for (const ev of events) {
        if (ev.type === 'gate') {
          this.hud.toast(`CHECKPOINT ${ev.gate + 1} / ${this.tracker.gatesCount - 1}`, 'cp');
          const arch = this.visuals.gateArches[ev.gate];
          if (arch) (arch as THREE.Group & { _pulse: number })._pulse = 1;
        } else {
          if (ev.last) {
            this.phase = 'finished';
            this.finalTime = this.raceTime;
            this.hud.showFinish(formatRaceTime(this.finalTime));
            this.hud.toast('RACE COMPLETE!', 'lap');
          } else {
            this.hud.toast(`LAP ${this.tracker.lap} / ${TOTAL_LAPS}`, 'lap');
          }
        }
      }
    }

    // --- Race timer --------------------------------------------------------------------
    if (this.phase === 'racing') this.raceTime += dt;

    // --- Obstacle tumble animation ------------------------------------------------------------
    for (const o of this.visuals.obstacles) {
      if (o.hitT >= 0) {
        o.hitT = Math.min(o.hitT + dt, 2.5);
        const k = Math.min(o.hitT * 4, 1);
        o.group.rotation.z = -k * 1.35;
      }
    }

    // --- Gate arch pulse -------------------------------------------------------------------------
    for (const arch of this.visuals.gateArches) {
      const a = arch as THREE.Group & { _pulse: number };
      if (a._pulse > 0.01) {
        a._pulse *= Math.exp(-dt * 3);
        arch.scale.setScalar(1 + a._pulse * 0.25);
      } else if (arch.scale.x !== 1) {
        arch.scale.setScalar(1);
      }
    }

    // --- Car mesh -----------------------------------------------------------------------------
    this.carModel.root.position.set(this.carState.x, 0, this.carState.z);
    this.carModel.root.rotation.y = this.carState.heading;
    this.carModel.update(dt, this.carState.speed, this.steerVisual);

    // --- Chase camera -------------------------------------------------------------------------------
    const fwdX = Math.sin(this.carState.heading);
    const fwdZ = Math.cos(this.carState.heading);
    const desiredX = this.carState.x - fwdX * 9.5;
    const desiredY = 4.6;
    const desiredZ = this.carState.z - fwdZ * 9.5;
    const kCam = 1 - Math.exp(-dt * 4.5);
    this.camPos.x += (desiredX - this.camPos.x) * kCam;
    this.camPos.y += (desiredY - this.camPos.y) * kCam;
    this.camPos.z += (desiredZ - this.camPos.z) * kCam;

    const lookX = this.carState.x + fwdX * 7;
    const lookY = 1.2;
    const lookZ = this.carState.z + fwdZ * 7;
    this.camLookAt.x += (lookX - this.camLookAt.x) * kCam;
    this.camLookAt.y += (lookY - this.camLookAt.y) * kCam;
    this.camLookAt.z += (lookZ - this.camLookAt.z) * kCam;

    const shakeX = (Math.random() - 0.5) * this.shake * 0.6;
    const shakeY = (Math.random() - 0.5) * this.shake * 0.4;
    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camLookAt);

    // --- Sun / shadow follow ------------------------------------------------------------------------
    this.sunLight.position.set(
      this.carState.x + SUN_DIRECTION.x * 130,
      SUN_DIRECTION.y * 130 + 20,
      this.carState.z + SUN_DIRECTION.z * 130
    );
    this.sunTarget.position.set(this.carState.x, 0, this.carState.z);

    // --- HUD ------------------------------------------------------------------------------------------
    this.hud.setLap(this.tracker.lap, TOTAL_LAPS);
    this.hud.setTime(this.phase === 'finished' ? this.finalTime : this.raceTime);
    this.hud.setSpeed(Math.abs(this.carState.speed) * 3.6);
  }

  // --------------------------------------------------------------- collisions

  private collideWithBarriers(): void {
    const s = this.carState;
    for (const seg of this.barrierSegments) {
      // Closest point on segment to the car center.
      const abx = seg.bx - seg.ax;
      const abz = seg.bz - seg.az;
      const len2 = abx * abx + abz * abz;
      let t = ((s.x - seg.ax) * abx + (s.z - seg.az) * abz) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = seg.ax + abx * t;
      const cz = seg.az + abz * t;
      const dx = s.x - cx;
      const dz = s.z - cz;
      const dist2 = dx * dx + dz * dz;
      if (dist2 >= CAR_RADIUS * CAR_RADIUS || dist2 === 0) continue;

      const dist = Math.sqrt(dist2);
      const nx = dx / dist;
      const nz = dz / dist;
      // Push the car out of the wall.
      s.x = cx + nx * CAR_RADIUS;
      s.z = cz + nz * CAR_RADIUS;

      // Head-on impact: kill most of the speed along the normal.
      const fwdX = Math.sin(s.heading);
      const fwdZ = Math.cos(s.heading);
      const vn = s.speed * (fwdX * nx + fwdZ * nz);
      if (vn < 0) {
        s.speed *= 0.45;
        this.shake = Math.max(this.shake, Math.min(1, -vn / 22));
        if (this.wallToastCooldown <= 0 && -vn > 6) {
          this.hud.toast('WALL! SLOW DOWN', 'warn');
          this.wallToastCooldown = 1.4;
        }
      }
    }
  }

  private collideWithObstacle(o: { x: number; z: number; r: number; hitT: number }): void {
    const s = this.carState;
    const dx = s.x - o.x;
    const dz = s.z - o.z;
    const minDist = CAR_RADIUS + o.r;
    const dist2 = dx * dx + dz * dz;
    if (dist2 >= minDist * minDist || dist2 === 0) return;

    const dist = Math.sqrt(dist2);
    const nx = dx / dist;
    const nz = dz / dist;
    s.x = o.x + nx * minDist;
    s.z = o.z + nz * minDist;

    const fwdX = Math.sin(s.heading);
    const fwdZ = Math.cos(s.heading);
    const vn = s.speed * (fwdX * nx + fwdZ * nz);
    if (vn < 0) {
      s.speed *= 0.35;
      this.shake = Math.max(this.shake, Math.min(1, -vn / 26));
      if (o.hitT < 0) o.hitT = 0;
      if (this.crashToastCooldown <= 0 && -vn > 4) {
        this.hud.toast('CRASH!', 'warn');
        this.crashToastCooldown = 1.2;
      }
    }
  }
}
