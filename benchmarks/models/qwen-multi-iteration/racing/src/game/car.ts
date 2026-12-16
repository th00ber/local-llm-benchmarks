import * as THREE from 'three';
import { CarState, forwardSpeed, speedMagnitude } from './carPhysics';

/**
 * A recognizable low-poly neon sports car built from primitives.
 * The car faces local +z; set group.rotation.y = heading.
 *
 * The same model is used for the player and for the patrol (obstacle) cars —
 * only the colour theme differs (see CarTheme).
 */

export interface CarTheme {
  /** Main body colour. */
  body: number;
  /** Self-emission so the car reads in shadow. */
  bodyEmissive: number;
  bodyEmissiveIntensity: number;
  /** Neon accent: centre stripes, wheel rims. */
  accent: number;
  /** Underglow pool + point light colour. */
  underglow: number;
  /** Headlight emissive colour. */
  head: number;
  /** Taillight emissive colour. */
  tail: number;
  /** Roof (cabin) and rear wing colour. */
  roof: number;
  /** Hood racing number. */
  number: string;
}

export interface CarOptions {
  theme?: CarTheme;
  /** Include the headlight SpotLight (skip for many obstacle cars). */
  headlights?: boolean;
  /** Include the underglow pool + point light. */
  underglow?: boolean;
}

export interface CarVisual {
  group: THREE.Group;
  /** Update wheel spin, body roll/pitch and underglow. */
  update(dt: number, state: CarState, steer: number): void;
  dispose(): void;
}

/** Player car: hot pink body with cyan neon. */
export const PLAYER_THEME: CarTheme = {
  body: 0xe8256a,
  bodyEmissive: 0x5a0f2a,
  bodyEmissiveIntensity: 0.1,
  accent: 0x35f0ff,
  underglow: 0x35f0ff,
  head: 0xfff2cc,
  tail: 0xff2244,
  roof: 0xff00bb,
  number: '7',
};

/** Patrol / traffic cars: neon green theme. */
export const PATROL_THEME: CarTheme = {
  body: 0x4fd0f0,
  bodyEmissive: 0x5796de,
  bodyEmissiveIntensity: 0.1,
  accent: 0x5affb0,
  underglow: 0x39ff8e,
  head: 0xeafff2,
  tail: 0xf21000,
  roof: 0xe5ff00,
  number: '911',
};

export function buildCar(options: CarOptions = {}): CarVisual {
  const theme = options.theme ?? PLAYER_THEME;
  const withHeadlights = options.headlights ?? true;
  const withUnderglow = options.underglow ?? true;

  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // ---------- Materials ----------
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.body,
      roughness: 0.3,
      metalness: 0.7,
      emissive: theme.bodyEmissive,
      emissiveIntensity: theme.bodyEmissiveIntensity,
    }),
  );
  const darkMat = track(new THREE.MeshStandardMaterial({ color: 0x14121f, roughness: 0.5, metalness: 0.6 }));
  // Roof (cabin) + rear wing: theme-driven so the top of the car can be
  // brightened independently of the body (see CarTheme.roof).
  const roofMat = track(
    new THREE.MeshStandardMaterial({ color: theme.roof, roughness: 0.1, metalness: 0.1 }),
  );
  const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x0a0a0e, roughness: 0.9 }));
  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x06222a,
      emissive: theme.accent,
      emissiveIntensity: 0.1,
      roughness: 0.4,
    }),
  );
  const headMat = track(
    new THREE.MeshStandardMaterial({ color: 0x222222, emissive: theme.head, emissiveIntensity: 1 }),
  );
  const tailMat = track(
    new THREE.MeshStandardMaterial({ color: 0x06222b, emissive: 0x19e6ff, emissiveIntensity: 1 }),
  );
  const stripeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x06222a,
      emissive: theme.accent,
      emissiveIntensity: 0.5,
      roughness: 0.4,
    }),
  );

  // ---------- Body ----------
  const body = new THREE.Group();

  const chassisGeo = track(new THREE.BoxGeometry(2.0, 0.5, 4.5));
  const chassis = new THREE.Mesh(chassisGeo, bodyMat);
  chassis.position.y = 0.55;
  chassis.castShadow = true;
  body.add(chassis);

  // Lower skirt.
  const skirtGeo = track(new THREE.BoxGeometry(2.05, 0.28, 4.2));
  const skirt = new THREE.Mesh(skirtGeo, darkMat);
  skirt.position.y = 0.3;
  body.add(skirt);

  // Cabin.
  const cabinGeo = track(new THREE.BoxGeometry(1.55, 0.52, 2.1));
  const cabin = new THREE.Mesh(cabinGeo, roofMat);
  cabin.position.set(0, 1.02, -0.25);
  cabin.castShadow = true;
  body.add(cabin);

  // Front nose wedge (tapered look via a scaled box).
  const noseGeo = track(new THREE.BoxGeometry(1.8, 0.34, 0.9));
  const nose = new THREE.Mesh(noseGeo, bodyMat);
  nose.position.set(0, 0.48, 2.35);
  nose.castShadow = true;
  body.add(nose);

  // Rear engine cover.
  const rearGeo = track(new THREE.BoxGeometry(1.9, 0.4, 0.8));
  const rear = new THREE.Mesh(rearGeo, darkMat);
  rear.position.set(0, 0.72, -2.15);
  rear.castShadow = true;
  body.add(rear);

  // Spoiler.
  const wingGeo = track(new THREE.BoxGeometry(2.05, 0.09, 0.55));
  const wing = new THREE.Mesh(wingGeo, roofMat);
  wing.position.set(0, 1.22, -2.2);
  wing.castShadow = true;
  body.add(wing);
  const strutGeo = track(new THREE.BoxGeometry(0.12, 0.3, 0.12));
  const strutL = new THREE.Mesh(strutGeo, darkMat);
  strutL.position.set(-0.7, 1.05, -2.2);
  const strutR = new THREE.Mesh(strutGeo, darkMat);
  strutR.position.set(0.7, 1.05, -2.2);
  body.add(strutL, strutR);

  // Headlights.
  const lightGeo = track(new THREE.BoxGeometry(0.42, 0.14, 0.1));
  const hlL = new THREE.Mesh(lightGeo, headMat);
  hlL.position.set(-0.62, 0.62, 2.81);
  const hlR = new THREE.Mesh(lightGeo, headMat);
  hlR.position.set(0.62, 0.62, 2.81);
  body.add(hlL, hlR);

  // Tail light bar.
  const tailGeo = track(new THREE.BoxGeometry(1.7, 0.14, 0.08));
  const tail = new THREE.Mesh(tailGeo, tailMat);
  tail.position.set(0, 0.78, -2.56);
  body.add(tail);

  // ---------- Extra detail ----------
  // Hood racing number decal.
  const decalTex = track(makeNumberTexture(theme.number, theme.accent));
  const decalGeo = track(new THREE.PlaneGeometry(0.85, 1.0));
  decalGeo.rotateX(-Math.PI / 2);
  const decalMat = track(new THREE.MeshBasicMaterial({ map: decalTex, transparent: true }));
  const decal = new THREE.Mesh(decalGeo, decalMat);
  decal.position.set(0, 0.815, 1.15);
  body.add(decal);

  // Neon center stripe over hood + roof.
  const stripeHood = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.02, 1.9)), stripeMat);
  stripeHood.position.set(0, 0.815, 1.25);
  body.add(stripeHood);
  const stripeRoof = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.02, 1.5)), stripeMat);
  stripeRoof.position.set(0, 1.29, -0.25);
  body.add(stripeRoof);

  // Side mirrors.
  const mirrorGeo = track(new THREE.BoxGeometry(0.24, 0.15, 0.32));
  const stemGeo = track(new THREE.BoxGeometry(0.06, 0.06, 0.22));
  const mirrorL = new THREE.Mesh(mirrorGeo, darkMat);
  mirrorL.position.set(-0.98, 1.06, 0.72);
  const stemL = new THREE.Mesh(stemGeo, darkMat);
  stemL.position.set(-0.86, 1.0, 0.6);
  const mirrorR = new THREE.Mesh(mirrorGeo, darkMat);
  mirrorR.position.set(0.98, 1.06, 0.72);
  const stemR = new THREE.Mesh(stemGeo, darkMat);
  stemR.position.set(0.86, 1.0, 0.6);
  body.add(mirrorL, stemL, mirrorR, stemR);

  // Front splitter (aero lip).
  const splitter = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 0.1, 0.6)), darkMat);
  splitter.position.set(0, 0.33, 2.5);
  body.add(splitter);

  // Rear diffuser with fins.
  const diffuser = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.14, 0.5)), darkMat);
  diffuser.position.set(0, 0.35, -2.45);
  body.add(diffuser);
  const finGeo = track(new THREE.BoxGeometry(0.05, 0.13, 0.42));
  for (let i = -2; i <= 2; i++) {
    const fin = new THREE.Mesh(finGeo, darkMat);
    fin.position.set(i * 0.38, 0.35, -2.45);
    body.add(fin);
  }

  // Twin exhaust pipes (faint heat glow).
  const exhaustMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3a3a48,
      emissive: 0xff6633,
      emissiveIntensity: 0.5,
      roughness: 0.35,
      metalness: 0.85,
    }),
  );
  const exhaustGeo = track(new THREE.CylinderGeometry(0.09, 0.11, 0.32, 10));
  exhaustGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exhaustGeo, exhaustMat);
  exL.position.set(-0.45, 0.42, -2.56);
  const exR = new THREE.Mesh(exhaustGeo, exhaustMat);
  exR.position.set(0.45, 0.42, -2.56);
  body.add(exL, exR);

  // Rear side intakes.
  const intakeGeo = track(new THREE.BoxGeometry(0.1, 0.32, 0.72));
  const intakeL = new THREE.Mesh(intakeGeo, darkMat);
  intakeL.position.set(-1.0, 0.62, -1.4);
  const intakeR = new THREE.Mesh(intakeGeo, darkMat);
  intakeR.position.set(1.0, 0.62, -1.4);
  body.add(intakeL, intakeR);

  // Shark-fin antenna.
  const antenna = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.2, 0.42)), darkMat);
  antenna.position.set(0, 1.37, -1.2);
  body.add(antenna);

  group.add(body);

  // ---------- Wheels ----------
  const wheelGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 18));
  wheelGeo.rotateZ(Math.PI / 2); // axle along local X
  const rimGeo = track(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 12));
  rimGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Mesh[] = [];
  const wheelPositions: Array<[number, number]> = [
    [-0.98, 1.5],
    [0.98, 1.5],
    [-0.98, -1.5],
    [0.98, -1.5],
  ];
  for (const [x, z] of wheelPositions) {
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.position.set(x, 0.42, z);
    wheel.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wheel.add(rim);
    group.add(wheel);
    wheels.push(wheel);
  }

  // ---------- Underglow ----------
  let underglow: THREE.PointLight | null = null;
  let glowMat: THREE.MeshBasicMaterial | null = null;
  if (withUnderglow) {
    // A real point light so the neon spills onto the road and barriers around
    // the car (the main "I can see my car" cue at dawn).
    underglow = track(new THREE.PointLight(theme.underglow, 8, 12, 1.8));
    underglow.position.set(0, 0.35, 0);
    group.add(underglow);

    // Soft radial glow texture (square, fades to fully transparent at the
    // edges) so the underglow reads as a smooth neon pool of light, not a
    // hard-edged rectangle.
    const glowTex = track(makeGlowTexture());
    const glowGeo = track(new THREE.PlaneGeometry(4, 8));
    glowGeo.rotateX(-Math.PI / 2);
    glowMat = track(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.y = 0.08;
    group.add(glow);
  }

  // ---------- Headlight spotlight ----------
  if (withHeadlights) {
    const spot = new THREE.SpotLight(0xffe9c4, 55, 60, Math.PI / 5, 0.5, 1.2);
    spot.position.set(0, 0.9, 2.4);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, 0.2, 20);
    group.add(spotTarget);
    spot.target = spotTarget;
    group.add(spot);
  }

  // ---------- Animation state ----------
  let wheelSpin = 0;
  let roll = 0;
  let pitch = 0;

  return {
    group,
    update(dt: number, state: CarState, steer: number) {
      const vFwd = forwardSpeed(state);
      const vMag = speedMagnitude(state);
      wheelSpin += (vFwd / 0.42) * dt;
      for (const w of wheels) w.rotation.x = wheelSpin;

      // Body roll (steering) and pitch (acceleration) — subtle arcade feel.
      const speedFactor = Math.min(1, vMag / 20);
      const targetRoll = -steer * 0.07 * speedFactor;
      const targetPitch = THREE.MathUtils.clamp(vFwd * 0.004, -0.05, 0.05);
      const k = 1 - Math.exp(-8 * dt);
      roll += (targetRoll - roll) * k;
      pitch += (targetPitch - pitch) * k;
      body.rotation.z = roll;
      body.rotation.x = pitch;

      // Underglow pulses slightly with speed (plane + light stay in sync).
      if (glowMat && underglow) {
        const glowAmt = 0.35 + 0.25 * Math.min(1, vMag / 40);
        glowMat.opacity = glowAmt;
        underglow.intensity = 6 + 6 * Math.min(1, vMag / 40);
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// ---------------------------------------------------------------------------

/**
 * Soft neon glow: a square canvas with a radial gradient that fades to fully
 * transparent at the edges. Mapped onto an elongated plane it becomes a smooth
 * elliptical pool of light with no hard side edges.
 */
function makeGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(200, 255, 255, 0.95)');
  g.addColorStop(0.25, 'rgba(120, 245, 255, 0.55)');
  g.addColorStop(0.55, 'rgba(70, 235, 255, 0.22)');
  g.addColorStop(0.8, 'rgba(50, 220, 255, 0.07)');
  g.addColorStop(1, 'rgba(40, 210, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Glowing racing number decal (colour matches the car's neon accent). */
function makeNumberTexture(num: string, accent: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const col = '#' + accent.toString(16).padStart(6, '0');
  ctx.font = 'bold 96px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = col;
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#f2fffb';
  ctx.fillText(num, size / 2, size / 2 + 6);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
