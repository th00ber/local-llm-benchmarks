import * as THREE from 'three';
import { GAME_CONFIG } from './config';
import { buildTrackData, nearestSample, type TrackData } from './trackData';
import { buildTrackMeshes, type BuiltTrack } from './trackMeshes';
import { buildCarMesh, type CarMesh } from './carMesh';
import {
  makeSkyDome,
  makeGround,
  makeSun,
  makeMountains,
  makeClouds,
  buildScenery,
  makeTrees,
  makeCity,
} from './scenery';
import {
  placeObstacles,
  buildObstacleMeshes,
  resetCones,
  type ObstacleObjects,
} from './obstacles';
import { RaceManager, type Gate } from './race';
import { stepCar, forwardOf, type CarState } from './physics';
import { Hud, formatTime } from './hud';

export class Game {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId = 0;

  private track: TrackData;
  private builtTrack: BuiltTrack;
  private carMesh: CarMesh;
  private obstacles: ObstacleObjects;
  private race: RaceManager;
  private hud: Hud;

  // car state
  private car: CarState;
  private started = false; // race has begun (first throttle input)
  private slippery = 0; // 0..1 oil-slick slip
  private oilTimer = 0;

  // input
  private keys = new Set<string>();

  // camera smoothing
  private cameraBoost = 0;

  // shadows
  private sunLight: THREE.DirectionalLight;

  // nearest-sample hint
  private bestSample = 0;

  // cone tip animations
  private coneTips = new Map<THREE.Group, { anim: number; axis: THREE.Vector3 }>();

  // throttle cooldowns
  private boundaryToastAt = 0;
  private crashToastAt = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x241a3d, 130, 560);

    this.camera = new THREE.PerspectiveCamera(GAME_CONFIG.camera.fov, window.innerWidth / window.innerHeight, 0.5, 900);
    this.camera.position.set(0, 8, -14);

    // ---- track data ----
    const cfg = GAME_CONFIG;
    this.track = buildTrackData(cfg.track.halfWidth, cfg.track.samples, [...cfg.track.gateT]);
    this.race = new RaceManager(
      cfg.totalLaps,
      this.track.gates.map((g) => ({ x: g.x, z: g.z, tx: g.tx, tz: g.tz, radius: cfg.track.gateRadius })),
      { x: this.track.finish.x, z: this.track.finish.z, tx: this.track.finish.tx, tz: this.track.finish.tz },
      this.track.samples.length,
    );

    // ---- lights ----
    const hemi = new THREE.HemisphereLight(0x6a5688, 0x201840, 1.25);
    this.scene.add(hemi);
    const { sprite: sunSprite, azimuth, elevation } = makeSun();
    this.scene.add(sunSprite);
    this.sunLight = new THREE.DirectionalLight(0xffb36b, 2.6);
    const sunDir = new THREE.Vector3(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation),
    );
    this.sunLight.position.copy(sunDir.clone().multiplyScalar(170));
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const sc = 95;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.sunLight.target.position.set(0, 0, 0);
    this.scene.add(this.sunLight.target);

    // teal rim light (opposite the sun) for edge definition
    const rim = new THREE.DirectionalLight(0x35f0d0, 0.75);
    rim.position.set(-60, 40, -60);
    this.scene.add(rim);

    // ---- world geometry ----
    this.scene.add(makeSkyDome());
    this.scene.add(makeGround());
    this.scene.add(makeMountains());
    this.scene.add(makeClouds());

    const scenery = buildScenery(cfg.track.halfWidth, this.track.samples);
    this.scene.add(makeTrees(scenery.trees));
    this.scene.add(makeCity(scenery.city));

    this.builtTrack = buildTrackMeshes(this.track);
    this.scene.add(this.builtTrack.group);

    const gates: Gate[] = this.track.gates.map((g) => ({
      x: g.x,
      z: g.z,
      tx: g.tx,
      tz: g.tz,
      radius: cfg.track.gateRadius,
    }));
    this.obstacles = buildObstacleMeshes(placeObstacles(this.track, gates, cfg.track.halfWidth));
    this.scene.add(this.obstacles.group);

    // ---- car ----
    this.carMesh = buildCarMesh();
    this.scene.add(this.carMesh.group);

    this.car = {
      x: this.track.spawn.x,
      z: this.track.spawn.z,
      heading: this.track.spawn.heading,
      speed: 0,
    };

    this.hud = new Hud();
    this.hud.setRestartHandler(() => this.restart());
    this.snapCamera();

    this.bindInput();
    window.addEventListener('resize', this.handleResize);
  }

  /* ================= input ================= */

  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.code === 'KeyR') {
      this.restart();
      return;
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => this.keys.clear();

  private bindInput(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  /* ================= game flow ================= */

  start(): void {
    this.clock = new THREE.Clock();
    const loop = () => {
      this.rafId = requestAnimationFrame(loop);
      this.frame();
    };
    loop();
  }

  restart(): void {
    this.car = {
      x: this.track.spawn.x,
      z: this.track.spawn.z,
      heading: this.track.spawn.heading,
      speed: 0,
    };
    this.started = false;
    this.slippery = 0;
    this.oilTimer = 0;
    this.bestSample = 0;
    this.race.reset();
    resetCones(this.obstacles);
    this.coneTips.clear();
    // restore gate glow color
    for (const gate of this.builtTrack.gates) {
      for (const m of gate.mats) {
        m.color.setHex(0x35f0d0);
        m.emissive.setHex(0x35f0d0);
      }
    }
    this.hud.reset();
    this.snapCamera();
    this.updateCarMesh(0, 0);
    this.hud.update({
      lap: 1,
      totalLaps: GAME_CONFIG.totalLaps,
      time: 0,
      speedKmph: 0,
      finished: false,
      finalTime: null,
    });
    this.hud.showToast('READY — press Z to GO!', 'info');
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }

  /* ================= per-frame ================= */

  private frame(): void {
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    if (dt <= 0) return;

    // input → steering
    const keys = this.keys;
    const throttle = keys.has('KeyZ') || keys.has('ArrowUp') ? 1 : 0;
    const brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
    const steer = (keys.has('KeyQ') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);

    // race start on first throttle
    if (!this.started && throttle > 0 && !this.race.state.finished) {
      this.started = true;
      this.hud.showToast('GO!', 'good');
    }

    // race progression (timer advances only when started)
    const st = this.car;
    const s = forwardOf(st.heading);
    const vel = { x: s.x * st.speed, z: s.z * st.speed };
    const sampleIdx = nearestSample(this.track.samples, st.x, st.z, this.bestSample);
    this.bestSample = sampleIdx;
    const events = this.race.update(dt, { x: st.x, z: st.z }, vel, sampleIdx, this.started);
    this.handleRaceEvents(events);

    // oil slick slippery state
    this.updateOilSlicks(dt);

    // physics
    const prevPos = { x: this.car.x, z: this.car.z };
    this.car = stepCar(
      this.car,
      { throttle, brake, steer },
      dt,
      {
        maxSpeed: GAME_CONFIG.car.maxSpeed,
        accel: GAME_CONFIG.car.accel,
        reverseAccel: GAME_CONFIG.car.reverseAccel,
        brakeDecel: GAME_CONFIG.car.brakeDecel,
        maxReverseSpeed: GAME_CONFIG.car.maxReverseSpeed,
        drag: GAME_CONFIG.car.drag,
        rollingResistance: GAME_CONFIG.car.rollingResistance,
        baseTurnRate: GAME_CONFIG.car.baseTurnRate,
        speedSteerPenalty: GAME_CONFIG.car.speedSteerPenalty,
      },
      this.slippery,
    );

    // collisions + boundary clamp
    this.clampToTrack(sampleIdx);
    this.collideWithObstacles(prevPos);

    // cone tip animations
    this.updateConeAnims(dt);

    // visuals
    this.updateCarMesh(throttle, steer, dt);
    this.updateGatePulses(dt);

    // camera
    this.updateCamera(dt);

    // light follows the car (shadows stay crisp)
    const sunDirPos = this.sunLight.position.clone().sub(this.sunLight.target.position);
    this.sunLight.target.position.set(this.car.x, 0, this.car.z);
    this.sunLight.position.set(this.car.x + sunDirPos.x, sunDirPos.y, this.car.z + sunDirPos.z);
    this.sunLight.target.updateMatrixWorld();

    // HUD
    const speedKmh = Math.abs(this.car.speed) * GAME_CONFIG.speedMultiplier;
    const rs = this.race.state;
    this.hud.update({
      lap: rs.lap,
      totalLaps: rs.totalLaps,
      time: rs.elapsed,
      speedKmph: speedKmh,
      finished: rs.finished,
      finalTime: rs.finalTime,
    });

    this.renderer.render(this.scene, this.camera);
  }

  private handleRaceEvents(events: Array<{ type: string; gateIndex?: number; lap?: number }>): void {
    for (const ev of events) {
      if (ev.type === 'checkpoint') {
        const i = ev.gateIndex!;
        const gate = this.builtTrack.gates[i];
        for (const m of gate.mats) {
          m.color.setHex(0x3dff8f);
          m.emissive.setHex(0x3dff8f);
        }
        this.hud.showToast(`CHECKPOINT ${i + 1} / ${this.race.state.totalGates}`, 'good');
      } else if (ev.type === 'lap') {
        // restore gate colors for the next lap
        for (const gate of this.builtTrack.gates) {
          for (const m of gate.mats) {
            m.color.setHex(0x35f0d0);
            m.emissive.setHex(0x35f0d0);
          }
        }
        this.hud.showToast(`LAP ${this.race.state.lap}`, 'info');
      } else if (ev.type === 'finish') {
        this.hud.showToast('🏁 RACE COMPLETE', 'good');
      } else if (ev.type === 'wrong-checkpoint') {
        this.hud.showToast('CHECKPOINT OUT OF ORDER', 'bad');
      } else if (ev.type === 'line-cross-ignored') {
        this.hud.showToast('MISSED CHECKPOINTS — LAP NOT COUNTED', 'bad');
      }
    }
  }

  private clampToTrack(idx: number): void {
    const trackCfg = GAME_CONFIG.track;
    const s = this.track.samples[idx];
    const dx = this.car.x - s.x;
    const dz = this.car.z - s.z;
    const offset = dx * s.rx + dz * s.rz;
    const limit = trackCfg.halfWidth - 1.05;
    if (Math.abs(offset) > limit) {
      const clamped = Math.sign(offset) * limit;
      this.car.x = s.x + s.rx * clamped;
      this.car.z = s.z + s.rz * clamped;
      const now = performance.now();
      if (now - this.boundaryToastAt > GAME_CONFIG.hud.boundaryHitCooldownMs) {
        this.boundaryToastAt = now;
        this.hud.flashVignette('orange');
        this.hud.showToast('BARRIER!', 'bad');
      }
      this.car.speed *= 0.78;
    }
  }

  private collideWithObstacles(prevPos: { x: number; z: number }): void {
    const carR = GAME_CONFIG.car.radius;
    for (const o of this.obstacles.defs) {
      const dx = this.car.x - o.x;
      const dz = this.car.z - o.z;
      const d2 = dx * dx + dz * dz;

      if (o.kind === 'oil') {
        if (d2 <= o.radius * o.radius) {
          const wasFresh = this.oilTimer <= 0;
          this.oilTimer = GAME_CONFIG.oilSlickSlipMs / 1000; // seconds
          if (wasFresh) this.hud.showToast('OIL SLICK — SLIPPERY!', 'bad');
        }
        continue;
      }

      if (o.kind === 'cone') {
        if (!o.hit && d2 <= (carR + o.radius) * (carR + o.radius)) {
          o.hit = true;
          this.car.speed *= 0.72;
          this.hud.showToast('CONE DOWN', 'info');
          // tip the cone: find its group by position match
          const group = this.obstacles.coneMeshes.find(
            (g) => Math.abs(g.position.x - o.x) < 0.01 && Math.abs(g.position.z - o.z) < 0.01,
          );
          if (group) this.coneTips.set(group, { anim: 0, axis: new THREE.Vector3(dz > 0 ? -1 : 1, 0, 0) });
          void prevPos;
        }
        continue;
      }

      if (o.kind === 'barrier') {
        // oriented-box collision (barrier is aligned with the track)
        const heading = o.heading ?? 0;
        const hw = o.hw ?? 2.3;
        const hd = o.hd ?? 0.58;
        const fx = Math.sin(heading);
        const fz = Math.cos(heading);
        const rx = -fz;
        const rz = fx;
        const lf = dx * fx + dz * fz; // signed distance along track
        const lr = dx * rx + dz * rz; // signed distance across track

        // closest point on the box in (forward, right) space
        const cx = Math.max(-hd, Math.min(hd, lf));
        const cy = Math.max(-hw, Math.min(hw, lr));
        const worldX = o.x + fx * cx + rx * cy;
        const worldZ = o.z + fz * cx + rz * cy;
        const ndx = this.car.x - worldX;
        const ndz = this.car.z - worldZ;
        const nd = Math.hypot(ndx, ndz);

        if (nd < carR) {
          if (nd > 0.001) {
            // push out along the normal
            const push = carR - nd;
            this.car.x += (ndx / nd) * push;
            this.car.z += (ndz / nd) * push;
          } else {
            // car center is inside the box: push along the nearest face
            const distances = [
              { face: 'front', d: lf + hd, nx: -fx, nz: -fz },
              { face: 'back', d: hd - lf, nx: fx, nz: fz },
              { face: 'left', d: lr + hw, nx: -rx, nz: -rz },
              { face: 'right', d: hw - lr, nx: rx, nz: rz },
            ];
            distances.sort((a, b) => a.d - b.d);
            const face = distances[0];
            const push = face.d + carR;
            this.car.x += face.nx * push;
            this.car.z += face.nz * push;
          }
          this.car.speed *= 0.38;
          const now = performance.now();
          if (now - this.crashToastAt > GAME_CONFIG.hud.boundaryHitCooldownMs) {
            this.crashToastAt = now;
            this.hud.flashVignette('red');
            this.hud.showToast('CRASH!', 'bad');
          }
        }
      }
    }
  }

  private updateOilSlicks(dt: number): void {
    if (this.oilTimer > 0) {
      this.oilTimer -= dt;
      this.slippery = Math.max(0, Math.min(1, this.oilTimer / (GAME_CONFIG.oilSlickSlipMs / 1000)));
    } else {
      this.slippery = 0;
    }
  }

  private updateConeAnims(dt: number): void {
    for (const [group, tip] of this.coneTips) {
      tip.anim += dt / 0.4;
      const a = Math.min(1, tip.anim);
      const ease = 1 - Math.pow(1 - a, 3);
      group.rotation.x = ease * 1.42 * tip.axis.x;
      group.rotation.z = ease * 0.2;
      if (a >= 1) this.coneTips.delete(group);
    }
  }

  private updateGatePulses(dt: number): void {
    const t = performance.now() * 0.003;
    for (let i = 0; i < this.builtTrack.gates.length; i++) {
      const pulse = 0.75 + 0.35 * Math.sin(t + i * 1.3);
      for (const m of this.builtTrack.gates[i].mats) {
        if (m.emissive.getHex() === 0x35f0d0) {
          m.emissiveIntensity = 1.5 + 0.9 * pulse;
        }
      }
    }
    void dt;
  }

  private updateCarMesh(throttle: number, steer: number, dt = 0): void {
    this.carMesh.group.position.set(this.car.x, 0, this.car.z);
    this.carMesh.group.rotation.y = this.car.heading;

    // wheel spin
    const spinSpeed = this.car.speed * 2.2 * (dt || 0);
    for (const spinner of this.carMesh.spinners) spinner.rotation.x += spinSpeed;

    // front wheel steer
    const steerVis = steer * 0.42;
    for (const pivot of this.carMesh.frontPivots) {
      pivot.rotation.y = THREE.MathUtils.lerp(pivot.rotation.y, steerVis, 0.35);
    }

    // body lean with steering and speed
    const lean = THREE.MathUtils.clamp(steer * Math.min(1, Math.abs(this.car.speed) / 18) * 0.09, -0.12, 0.12);
    this.carMesh.group.rotation.z = THREE.MathUtils.lerp(this.carMesh.group.rotation.z, lean, 0.25);
    // subtle bounce when accelerating
    const accelLean = THREE.MathUtils.clamp(throttle * -0.02, -0.03, 0.02);
    this.carMesh.group.rotation.x = THREE.MathUtils.lerp(this.carMesh.group.rotation.x, accelLean, 0.25);
  }

  private updateCamera(dt: number): void {
    const s = forwardOf(this.car.heading);
    const cfg = GAME_CONFIG.camera;
    const desired = new THREE.Vector3(
      this.car.x - s.x * cfg.distance,
      cfg.height,
      this.car.z - s.z * cfg.distance,
    );
    const k = 1 - Math.exp(-dt * 4.5);
    this.camera.position.lerp(desired, k);
    const look = new THREE.Vector3(
      this.car.x + s.x * cfg.lookAhead,
      cfg.lookHeight,
      this.car.z + s.z * cfg.lookAhead,
    );
    this.camera.lookAt(look);

    const speedNorm = Math.min(1, Math.abs(this.car.speed) / GAME_CONFIG.car.maxSpeed);
    const targetFov = cfg.fov + speedNorm * cfg.speedFovBoost;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-dt * 3));
    this.camera.updateProjectionMatrix();
  }

  private snapCamera(): void {
    const s = forwardOf(this.car.heading);
    const cfg = GAME_CONFIG.camera;
    this.camera.position.set(
      this.car.x - s.x * cfg.distance,
      cfg.height,
      this.car.z - s.z * cfg.distance,
    );
    this.camera.lookAt(this.car.x + s.x * cfg.lookAhead, cfg.lookHeight, this.car.z + s.z * cfg.lookAhead);
  }
}
