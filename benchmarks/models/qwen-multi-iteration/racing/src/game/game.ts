import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createTrackCurve, TOTAL_LAPS, SHOULDER_OFFSET } from './trackLayout';
import { buildTrack } from './track';
import { buildEnvironment } from './environment';
import { buildCar, CarVisual } from './car';
import { buildObstacleVisuals, ObstacleVisuals } from './obstacleMeshes';
import {
  createObstacles,
  updateObstacles,
  resolveObstacleCollision,
  applyHitEffect,
  CAR_RADIUS,
} from './obstacles';
import { createCarState, stepCar, forwardSpeed, speedMagnitude, forwardVector, DEFAULT_CAR_PARAMS, CarState } from './carPhysics';
import { resolveBarrierContact } from './wallSlide';
import { RaceController } from './race';
import { ChaseCamera } from './camera';
import { Input } from './input';
import { Hud } from './hud';
import { Sound } from './audio';
import { SparkSystem } from './sparks';
import { formatRaceTime } from './format';

/** Reused temp vectors for wall FX (avoid per-frame allocations). */
const _fxPos = new THREE.Vector3();
const _fxDir = new THREE.Vector3();

export type GamePhase = 'intro' | 'countdown' | 'racing' | 'complete';

const COUNTDOWN_SECONDS = 3;
const GO_MESSAGE_SECONDS = 0.9;
/** Duration of the cinematic camera orbit at start / restart. */
const INTRO_SECONDS = 3;

/**
 * The game: owns the scene graph, the fixed game loop, physics, race rules
 * and HUD feedback.
 */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  private track = createTrackCurve();
  private trackMeshes: ReturnType<typeof buildTrack>;
  private environment: ReturnType<typeof buildEnvironment>;
  private carVisual: CarVisual;
  private obstacleVisuals: ObstacleVisuals;
  private chase: ChaseCamera;
  private input = new Input();
  private hud: Hud;
  private sound = new Sound();
  private sparks: SparkSystem;

  private car: CarState;
  private obstacles: ReturnType<typeof createObstacles>;
  private race: RaceController;
  private lastNearestIndex = 0;
  private prevProgress = 0;
  /** True on frames where the car was clamped against a barrier (FX gating: fresh impact vs continuous scrape). */
  private wallClamped = false;

  private phase: GamePhase = 'intro';
  private introT = INTRO_SECONDS;
  private countdownT = COUNTDOWN_SECONDS;
  private goT = 0;
  private lastCountdownShown = -1;

  private carWorldPos = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, hud: Hud) {
    this.hud = hud;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Slightly above 1 so the dawn scene reads bright and the car pops.
    this.renderer.toneMappingExposure = 1.35;

    this.scene = new THREE.Scene();
    // Fog tinted to the dawn sky so distant hills/mountains blend in.
    this.scene.fog = new THREE.Fog(0x5a4278, 160, 1050);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 3000);

    // ---------- Post-processing: neon glow ----------
    // RenderPass renders the scene to a linear HDR target, UnrealBloomPass
    // blooms everything above the threshold (the emissive neon zones), and
    // OutputPass applies tone mapping + sRGB conversion at the end (the
    // renderer skips both when rendering into the composer's target).
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.1, // strength: how far the glow spreads
      0.1, // radius: softness of the halo
      0.6, // threshold: bright emissive neon blooms (road/ground stay clean)
    );
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());

    // World.
    this.trackMeshes = buildTrack(this.track);
    this.scene.add(this.trackMeshes.group);
    this.environment = buildEnvironment(this.scene, this.track);
    this.carVisual = buildCar();
    this.scene.add(this.carVisual.group);

    // Race state.
    this.obstacles = createObstacles(this.track);
    this.obstacleVisuals = buildObstacleVisuals(this.obstacles);
    this.scene.add(this.obstacleVisuals.group);
    this.sparks = new SparkSystem();
    this.scene.add(this.sparks.object);
    this.race = new RaceController(this.track.length, TOTAL_LAPS);
    this.car = this.makeStartCarState();
    this.lastNearestIndex = this.track.nearestIndex(this.car.x, this.car.z);
    this.prevProgress = this.track.cumLength[this.lastNearestIndex];

    this.chase = new ChaseCamera(this.camera);

    // Input.
    this.input.onRestart = () => this.restart();
    this.input.onAnyKey = () => this.sound.unlock();
    this.input.attach(window);
    hud.bindRestart(() => this.restart());

    this.applyCarTransform();
  }

  private makeStartCarState(): CarState {
    // Start just behind the start/finish line, facing along the track.
    const s = this.track.length - 10;
    const p = this.track.pointAt(s);
    const t = this.track.tangentAt(s);
    const heading = Math.atan2(t.x, t.z);
    return createCarState(p.x, p.z, heading);
  }

  /**
   * Steering hint (-1..1) that aims the car at a point ahead on the
   * centerline. Used by the automated test bot; positive = steer left.
   */
  steerHint(): number {
    const np = this.track.nearestPoint(this.car.x, this.car.z, this.lastNearestIndex);
    const speed = speedMagnitude(this.car);
    const offset = np.offset;

    // Wall escape: if the car is wedged against a barrier (near the edge and
    // barely moving), the normal hint can net out to zero (the aim term
    // cancels the centering term) and the car stays stuck. Steer hard toward
    // the centerline to break free. Only triggers when slow, so a car taking
    // a wide line at speed is unaffected.
    if (Math.abs(offset) > 5.5 && speed < 10) {
      return THREE.MathUtils.clamp(-offset * 0.35, -1, 1);
    }

    // Speed-dependent lookahead: look further ahead at speed (smoother, less
    // oscillation) and closer when slow (tighter control).
    const look = Math.round(30 + speed * 0.8);
    const aheadIdx = (np.index + look) % this.track.sampleCount;
    const target = this.track.samples[aheadIdx];
    const targetHeading = Math.atan2(target.x - this.car.x, target.z - this.car.z);
    let diff = targetHeading - this.car.heading;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    // Also steer back toward the centerline so the bot never hugs a barrier.
    // A moderate constant gain keeps the car centered without overshooting
    // (a stronger gain creates a limit cycle: swing to one edge, then the
    // other).
    let steer = diff * 0.5 - offset * 0.08;
    if (Math.abs(steer) < 0.05) steer = 0; // deadband to avoid jitter
    return THREE.MathUtils.clamp(steer, -1, 1);
  }

  /**
   * Recommended speed (u/s) for the automated test bot, based on the sharpest
   * curve within the next `look` samples. Returns a speed the car can follow
   * given its speed-dependent turn rate.
   */
  speedHint(look = 100): number {
    const BOT_SPEED_CAP = 24;
    const n = this.track.sampleCount;
    const idx = this.lastNearestIndex;
    const p = DEFAULT_CAR_PARAMS;
    // Find the sharpest local curve (smallest radius) within the window.
    // Using local radius (not total turn) so S-curves don't cancel out.
    let minR = Infinity;
    for (let i = 2; i <= look; i += 2) {
      const j = (idx + i) % n;
      const jm = (idx + i - 2 + n) % n;
      const t1 = this.track.tangents[jm];
      const t2 = this.track.tangents[j];
      let d = Math.atan2(t2.x, t2.z) - Math.atan2(t1.x, t1.z);
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) < 1e-4) continue; // straight
      // Arc length over the 2-sample span.
      const a = this.track.samples[jm];
      const b = this.track.samples[j];
      const arc = Math.hypot(b.x - a.x, b.z - a.z);
      const R = Math.abs(arc / d);
      if (R < minR) minR = R;
    }
    if (!isFinite(minR)) return BOT_SPEED_CAP; // straight ahead
    // Speed at which the car's min turn radius equals R (speed-dependent turn rate).
    const vTurn = (minR * p.turnRate) / (1 + (minR * p.turnRate * p.highSpeedSteerFalloff) / p.maxSpeed);
    // The car is engine-limited on straights, so cap at maxSpeed.
    const vSafe = Math.min(p.maxSpeed, vTurn);
    // Leave a margin so the bot brakes early and has turning headroom.
    return Math.max(8, Math.min(BOT_SPEED_CAP, vSafe * 0.7));
  }

  /** Read-only snapshot of the game state (used by automated tests). */
  debugState(): Record<string, number | string | boolean> {
    return {
      phase: this.phase,
      x: this.car.x,
      z: this.car.z,
      heading: this.car.heading,
      speed: speedMagnitude(this.car),
      lap: this.race.lap,
      nextCheckpoint: this.race.nextCheckpoint,
      elapsed: this.race.elapsed,
      complete: this.race.isComplete,
      progress: this.track.cumLength[this.lastNearestIndex],
      trackLength: this.track.length,
      offset: this.track.nearestPoint(this.car.x, this.car.z, this.lastNearestIndex).offset,
    };
  }

  /** Handle window resizing. */
  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.composer.setSize(w, h);
  }

  start(): void {
    this.clock.start();
    const loop = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      this.frame();
    };
    this.rafId = requestAnimationFrame(loop);
  }

  restart(): void {
    this.car = this.makeStartCarState();
    this.obstacles = createObstacles(this.track);
    this.race.reset();
    this.phase = 'intro';
    this.introT = INTRO_SECONDS;
    this.countdownT = COUNTDOWN_SECONDS;
    this.goT = 0;
    this.lastCountdownShown = -1;
    this.lastNearestIndex = this.track.nearestIndex(this.car.x, this.car.z);
    this.prevProgress = this.track.cumLength[this.lastNearestIndex];
    this.wallClamped = false;
    this.chase = new ChaseCamera(this.camera);
    this.hud.reset();
    this.hud.setLap(1, TOTAL_LAPS);
    this.hud.setTime(0);
    this.hud.setSpeed(0);
    this.applyCarTransform();
  }

  private frame(): void {
    // Clamp dt so a slow frame (or a backgrounded tab returning) can't cause a
    // huge physics step. 50ms keeps the arcade sim stable.
    const dt = Math.min(0.05, this.clock.getDelta());

    // ---------- Phase logic ----------
    if (this.phase === 'intro') {
      // Cinematic camera orbit; the countdown starts when it finishes.
      this.introT -= dt;
      if (this.introT <= 0) {
        this.phase = 'countdown';
        this.countdownT = COUNTDOWN_SECONDS;
        this.lastCountdownShown = -1;
      }
    } else if (this.phase === 'countdown') {
      this.countdownT -= dt;
      const shown = Math.ceil(this.countdownT);
      if (shown !== this.lastCountdownShown && shown > 0) {
        this.lastCountdownShown = shown;
        this.hud.setCountdown(String(shown));
        this.sound.countdownTick();
      }
      if (this.countdownT <= 0) {
        this.phase = 'racing';
        this.race.beginRacing();
        this.hud.setCountdown('GO!');
        this.goT = GO_MESSAGE_SECONDS;
        this.sound.go();
      }
    } else if (this.phase === 'racing') {
      if (this.goT > 0) {
        this.goT -= dt;
        if (this.goT <= 0) this.hud.setCountdown(null);
      }
    }

    // ---------- Drive input ----------
    const drive =
      this.phase === 'intro' || this.phase === 'countdown'
        ? { throttle: 0, brake: 0, steer: 0 }
        : this.input.read();

    // ---------- Track constraints (before physics, using last position) ----------
    const np0 = this.track.nearestPoint(this.car.x, this.car.z, this.lastNearestIndex);
    this.lastNearestIndex = np0.index;
    const offset = np0.offset;
    // No pre-contact slowdown: the car keeps full speed up to the barrier
    // (SHOULDER_OFFSET = CAR_LATERAL_LIMIT), so speed only changes on wall
    // contact, where the wall-slide response takes over.
    const offTrack = Math.abs(offset) > SHOULDER_OFFSET;

    // ---------- Physics ----------
    const prevProgress = this.prevProgress;
    stepCar(this.car, drive, dt, DEFAULT_CAR_PARAMS, offTrack);

    // ---------- Track boundary clamp ----------
    this.clampToTrack(dt, drive.steer);

    // ---------- Obstacles ----------
    updateObstacles(this.obstacles, this.track, dt);
    for (const o of this.obstacles) {
      const res = resolveObstacleCollision(this.car, o, CAR_RADIUS);
      if (res.hit) {
        const nx = (this.car.x - o.x) / Math.max(1e-6, Math.hypot(this.car.x - o.x, this.car.z - o.z));
        const nz = (this.car.z - o.z) / Math.max(1e-6, Math.hypot(this.car.x - o.x, this.car.z - o.z));
        applyHitEffect(o, res.impulse, nx, nz);
        const strength = Math.min(1, res.impulse / 18);
        if (res.impulse > 1.5) {
          this.sound.collision(strength);
          this.hud.flashCollision(0.35 + 0.65 * strength);
          this.chase.addShake(0.25 + 0.75 * strength);
        }
      }
    }

    // ---------- Race progression ----------
    const curProgress = this.track.cumLength[this.lastNearestIndex];
    const events = this.race.update(prevProgress, curProgress, dt);
    // Advance the stored progress so the next frame compares against this
    // frame (not the race start). Without this, checkpoint detection breaks
    // for checkpoints more than half a lap from the starting position.
    this.prevProgress = curProgress;
    if (events.checkpoint >= 0) {
      if (events.complete) {
        this.phase = 'complete';
        this.hud.setCountdown(null);
        this.hud.showMessage(
          `RACE COMPLETE<span class="sub">Final time ${formatRaceTime(this.race.finalTime)} — press R or Restart to race again</span>`,
          Infinity,
          true,
        );
        this.sound.complete();
      } else if (events.lap > 0) {
        this.hud.setLap(this.race.lap, TOTAL_LAPS);
        this.hud.showMessage(`LAP ${this.race.lap} / ${TOTAL_LAPS}`, 1800);
        this.sound.lap();
      } else {
        this.hud.showMessage('CHECKPOINT ✓', 1200);
        this.sound.checkpoint();
      }
    }

    // ---------- Visuals ----------
    this.applyCarTransform();
    this.carVisual.update(dt, this.car, drive.steer);
    this.obstacleVisuals.update(this.obstacles, this.track);

    this.carWorldPos.set(this.car.x, 0, this.car.z);
    if (this.phase === 'intro') {
      this.updateIntroCamera();
    } else {
      this.chase.update(dt, this.carWorldPos, this.car.heading, speedMagnitude(this.car), DEFAULT_CAR_PARAMS.maxSpeed);
    }

    // ---------- Sparks ----------
    this.sparks.update(dt);

    // ---------- HUD ----------
    this.hud.setLap(this.race.lap, TOTAL_LAPS);
    this.hud.setTime(this.race.elapsed);
    this.hud.setSpeed(Math.abs(forwardSpeed(this.car)));
    this.hud.updateVignette(dt);

    this.composer.render();
  }

  private clampToTrack(dt: number, steer = 0): void {
    // Continuous (sub-sample) projection onto the barrier line — see
    // resolveBarrierContact. The car slides along the wall while slowing
    // down; tangential progress is never erased.
    const res = resolveBarrierContact(this.track, this.car, this.lastNearestIndex, dt, steer);
    if (res.clamped && res.wallNormal && res.contactPoint) {
      const wn = res.wallNormal;
      // Point on the visual barrier line (the wall mesh sits ~1.6 units
      // outside the physics clamp) — where sparks should appear.
      const barrierPt = { x: res.contactPoint.x + wn.x * 1.6, z: res.contactPoint.z + wn.z * 1.6 };

      // Impact FX on a fresh hit only (not while already scraping).
      if (!this.wallClamped && res.impactSpeed > 4) {
        const strength = Math.min(1, res.impactSpeed / 25);
        this.sound.collision(strength * 0.9);
        this.chase.addShake(0.2 + 0.6 * strength);
        this.hud.flashCollision(0.2 + 0.45 * strength);
        this.emitImpactBurst(wn, barrierPt, res.impactSpeed);
      }
      // Continuous spark jet while scraping the barrier at speed.
      this.emitWallSparks(wn, barrierPt, dt);

      this.wallClamped = true;
    } else {
      this.wallClamped = false;
    }
  }

  /** One-shot spark burst at the barrier contact point on a fresh impact. */
  private emitImpactBurst(wn: { x: number; z: number }, barrierPt: { x: number; z: number }, impactSpeed: number): void {
    const f = forwardVector(this.car.heading);
    // Spray backward (opposite travel) and outward toward the wall, with an
    // upward kick so the burst reads against the road surface.
    _fxDir.set(-f.x * 0.5 + wn.x * 0.7, 0.45, -f.z * 0.5 + wn.z * 0.7).normalize();
    _fxPos.set(barrierPt.x, 0.5, barrierPt.z);
    const count = Math.min(60, Math.round(14 + impactSpeed * 1.2));
    this.sparks.burst(_fxPos, _fxDir, count, 9 + impactSpeed * 0.45);
  }

  /** Emit the continuous spark jet at the barrier contact point while scraping. */
  private emitWallSparks(wn: { x: number; z: number }, barrierPt: { x: number; z: number }, dt: number): void {
    const speed = speedMagnitude(this.car);
    if (speed < 3) return; // no sparks when barely moving
    _fxPos.set(barrierPt.x, 0.4, barrierPt.z);
    // Jet direction: backward (opposite travel) and outward (toward barrier).
    const f = forwardVector(this.car.heading);
    _fxDir.set(-f.x * 0.7 + wn.x * 0.6, 0.25, -f.z * 0.7 + wn.z * 0.6).normalize();
    // More sparks the faster the scrape.
    this.sparks.addEmission(40 + speed * 8, dt);
    this.sparks.emit(_fxPos, _fxDir, 6 + speed * 0.35);
  }

  private applyCarTransform(): void {
    this.carVisual.group.position.set(this.car.x, 0, this.car.z);
    this.carVisual.group.rotation.y = this.car.heading;
  }

  /**
   * Cinematic intro (start / restart): over INTRO_SECONDS the camera orbits
   * in from the car's right side and settles exactly on the chase camera's
   * initial position and look-at, so the hand-off to the countdown is
   * seamless. The car stays put (no drive input during the intro).
   */
  private updateIntroCamera(): void {
    const p = 1 - Math.max(0, this.introT) / INTRO_SECONDS;
    const e = p * p * (3 - 2 * p); // smoothstep: ease in and out
    const h = this.car.heading;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const rx = Math.cos(h); // car's right
    const rz = -Math.sin(h);
    // Orbit from front-right (45°) to directly behind (180°), measured from
    // the car's forward axis. Radius/height converge on the chase camera's
    // values (10.5 / 4.6) so the final frame matches it exactly.
    const theta = ((45 + 135 * e) * Math.PI) / 180;
    const radius = 13 - 2.5 * e;
    const height = 6.5 - 1.9 * e;
    const ox = rx * radius * Math.sin(theta) + fx * radius * Math.cos(theta);
    const oz = rz * radius * Math.sin(theta) + fz * radius * Math.cos(theta);
    this.camera.position.set(this.car.x + ox, height, this.car.z + oz);
    // Look target blends from the car's centre to the chase camera's initial
    // look-at (6 units ahead, ground level) for a seamless transition.
    this.camera.lookAt(this.car.x + fx * 6 * e, 1.1 * (1 - e), this.car.z + fz * 6 * e);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.input.detach(window);
    this.sound.dispose();
    this.carVisual.dispose();
    this.obstacleVisuals.dispose();
    this.sparks.dispose();
    this.trackMeshes.dispose();
    this.environment.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
