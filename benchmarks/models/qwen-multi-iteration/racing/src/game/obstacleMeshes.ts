import * as THREE from 'three';
import { TrackCurve } from './trackMath';
import { Obstacle } from './obstacles';
import { buildCar, CarVisual, PATROL_THEME } from './car';

/**
 * Three.js meshes for the obstacles, kept in sync with the pure Obstacle
 * state each frame.
 */

export interface ObstacleVisuals {
  group: THREE.Group;
  /** Sync mesh transforms with obstacle state. */
  update(obstacles: Obstacle[], curve: TrackCurve): void;
  dispose(): void;
}

export function buildObstacleVisuals(obstacles: Obstacle[]): ObstacleVisuals {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const meshes = new Map<number, THREE.Object3D>();

  // ---------- Cone ----------
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xff6a1a,
    emissive: 0xff3300,
    emissiveIntensity: 0.55,
    roughness: 0.5,
  });
  const coneStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf5f5f5,
    emissive: 0xffffff,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0xcc4400, roughness: 0.7 });
  disposables.push(coneMat, coneStripeMat, coneBaseMat);

  const coneGeo = new THREE.ConeGeometry(0.42, 0.95, 14);
  const stripeGeo = new THREE.CylinderGeometry(0.26, 0.34, 0.18, 14, 1, true);
  const baseGeo = new THREE.BoxGeometry(0.75, 0.09, 0.75);
  disposables.push(coneGeo, stripeGeo, baseGeo);

  // ---------- Barrier ----------
  const barrierTex = makeBarrierTexture();
  const barrierMat = new THREE.MeshStandardMaterial({
    map: barrierTex,
    emissiveMap: barrierTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.5,
    roughness: 0.55,
    metalness: 0.2,
  });
  const barrierGeo = new THREE.BoxGeometry(4.4, 1.25, 1.1);
  disposables.push(barrierMat, barrierGeo, barrierTex);

  // ---------- Patrol vehicles ----------
  // Same detailed model as the player car, in a neon-green theme. The
  // headlight SpotLight is skipped (only the emissive lenses remain) to keep
  // the light count low with several cars on screen.
  const patrolCars: CarVisual[] = [];

  for (const o of obstacles) {
    let obj: THREE.Object3D;
    if (o.kind === 'cone') {
      const g = new THREE.Group();
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.y = 0.55;
      cone.castShadow = true;
      const stripe = new THREE.Mesh(stripeGeo, coneStripeMat);
      stripe.position.y = 0.42;
      const base = new THREE.Mesh(baseGeo, coneBaseMat);
      base.position.y = 0.05;
      g.add(cone, stripe, base);
      obj = g;
    } else if (o.kind === 'barrier') {
      const m = new THREE.Mesh(barrierGeo, barrierMat);
      m.position.y = 0.62;
      m.castShadow = true;
      m.receiveShadow = true;
      obj = m;
    } else {
      const car = buildCar({ theme: PATROL_THEME, headlights: true });
      patrolCars.push(car);
      obj = car.group;
    }
    obj.position.set(o.x, 0, o.z);
    group.add(obj);
    meshes.set(o.id, obj);
  }

  return {
    group,
    update(obstacles: Obstacle[], curve: TrackCurve) {
      for (const o of obstacles) {
        const obj = meshes.get(o.id);
        if (!obj) continue;
        obj.position.set(o.x, 0, o.z);
        if (o.kind === 'patrol') {
          const t = curve.tangentAt(o.progress);
          obj.rotation.y = Math.atan2(t.x, t.z);
          obj.rotation.x = 0;
        } else if (o.kind === 'cone') {
          if (o.knocked) {
            // Tip over around a random-ish axis (use slide direction).
            const fall = Math.min(1, o.knockTime * 3.2);
            const angle = fall * (Math.PI / 2) * 0.92;
            const slide = Math.hypot(o.vx, o.vz);
            if (slide > 0.01) {
              obj.rotation.y = Math.atan2(o.vx, o.vz);
            }
            obj.rotation.x = angle;
            obj.position.y = 0.05 * (1 - fall) + 0.12 * fall;
          } else {
            obj.rotation.set(0, 0, 0);
            obj.position.y = 0;
          }
        } else if (o.kind === 'barrier') {
          // Face the track direction at its position.
          const idx = curve.nearestIndex(o.x, o.z);
          const t = curve.tangents[idx];
          obj.rotation.y = Math.atan2(t.x, t.z);
        }
      }
    },
    dispose() {
      for (const c of patrolCars) c.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

function makeBarrierTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#181430';
  ctx.fillRect(0, 0, w, h);
  // Diagonal neon stripes.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  for (let x = -h; x < w + h; x += 44) {
    ctx.fillStyle = 'rgba(53, 240, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 20, h);
    ctx.lineTo(x + 20 + h, 0);
    ctx.lineTo(x + h, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
