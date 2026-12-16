import * as THREE from 'three';
import type { TrackData } from './trackData';
import type { Gate } from './race';

export type ObstacleKind = 'cone' | 'barrier' | 'oil';

export interface ObstacleDef {
  kind: ObstacleKind;
  x: number;
  z: number;
  radius: number;
  /** yaw of the barrier relative to the track (radians) */
  heading?: number;
  /** half-extent across the track (barriers only) */
  hw?: number;
  /** half-extent along the track (barriers only) */
  hd?: number;
  /** current visual state */
  hit?: boolean;
  /** animation clock (cone tipping) */
  anim?: number;
}

export interface ObstacleObjects {
  defs: ObstacleDef[];
  group: THREE.Group;
  coneMeshes: THREE.Group[];
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeChevronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffb020';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#171423';
  ctx.lineWidth = 13;
  for (let x = -32; x < 160; x += 30) {
    ctx.beginPath();
    ctx.moveTo(x, 72);
    ctx.lineTo(x + 32, 0);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Deterministic generation of obstacles placed on the course. */
export function placeObstacles(track: TrackData, gates: Gate[], halfWidth: number): ObstacleDef[] {
  const rnd = mulberry32(1337);
  const defs: ObstacleDef[] = [];
  const N = track.samples.length;
  const half = halfWidth - 1.6;

  // helper: world position for a given t and lateral offset
  const place = (t: number, offset: number) => {
    const idx = ((Math.round(t * N) % N) + N) % N;
    const s = track.samples[idx];
    return { x: s.x + s.rx * offset, z: s.z + s.rz * offset, tangent: s };
  };

  // avoid placing within 9 units of a gate or the finish line
  const tooClose = (x: number, z: number) => {
    if (Math.hypot(x - track.finish.x, z - track.finish.z) < 12) return true;
    for (const g of gates) {
      if (Math.hypot(x - g.x, z - g.z) < 10.5) return true;
    }
    return false;
  };

  // barriers — 4 solid blocks across the track
  const barrierTs = [0.12, 0.31, 0.5, 0.74];
  for (const t of barrierTs) {
    const offset = (rnd() - 0.5) * 2 * (half - 1.2);
    const { x, z, tangent } = place(t, offset);
    if (tooClose(x, z)) continue;
    defs.push({
      kind: 'barrier',
      x,
      z,
      radius: 2.35,
      heading: Math.atan2(tangent.tx, tangent.tz),
      hw: 2.3,
      hd: 0.58,
    });
  }

  // cones — clusters of 3 around corners
  const coneTs = [0.055, 0.21, 0.28, 0.44, 0.53, 0.68, 0.78, 0.93];
  for (const t of coneTs) {
    for (let k = 0; k < 3; k++) {
      const offset = (rnd() - 0.5) * 2 * (half - 0.6);
      const { x, z } = place(t + (k - 1) * 0.012, offset);
      if (tooClose(x, z)) continue;
      defs.push({ kind: 'cone', x, z, radius: 0.75 });
    }
  }

  // oil slicks — low-visibility slippery ellipses in the corners
  const oilTs = [0.085, 0.27, 0.45, 0.64, 0.9];
  for (const t of oilTs) {
    const offset = (rnd() - 0.5) * 2 * (half - 1.0);
    const { x, z } = place(t, offset);
    if (tooClose(x, z)) continue;
    defs.push({ kind: 'oil', x, z, radius: 3.4 });
  }

  return defs;
}

export function buildObstacleMeshes(defs: ObstacleDef[]): ObstacleObjects {
  const group = new THREE.Group();
  const coneMeshes: THREE.Group[] = [];

  const shadow = (m: THREE.Object3D) => {
    m.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  };

  for (const d of defs) {
    if (d.kind === 'cone') {
      const cone = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.62, 1.5, 10),
        new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.55 }),
      );
      body.position.y = 0.75;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.46, 0.34, 10),
        new THREE.MeshStandardMaterial({ color: 0xf4f2f7, roughness: 0.55 }),
      );
      band.position.y = 0.82;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.74, 0.12, 10),
        new THREE.MeshStandardMaterial({ color: 0x171423, roughness: 0.7 }),
      );
      base.position.y = 0.06;
      cone.add(body, band, base);
      cone.position.set(d.x, 0, d.z);
      shadow(cone);
      coneMeshes.push(cone);
      group.add(cone);
    } else if (d.kind === 'barrier') {
      const tex = makeChevronTexture();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 1.25, 1.05),
        new THREE.MeshStandardMaterial({
          map: tex,
          color: 0xffffff,
          roughness: 0.55,
          metalness: 0.15,
          emissive: 0x5c3d00,
          emissiveIntensity: 0.35,
        }),
      );
      box.position.set(0, 0.62, 0);
      box.castShadow = true;
      const post1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 1.5, 0.32),
        new THREE.MeshStandardMaterial({ color: 0x1c1430, roughness: 0.6 }),
      );
      post1.position.set(-1.9, 0.75, 0);
      const post2 = post1.clone();
      post2.position.x = 1.9;
      const wrapper = new THREE.Group();
      wrapper.position.set(d.x, 0, d.z);
      wrapper.rotation.y = d.heading ?? 0;
      wrapper.add(box, post1, post2);
      group.add(wrapper);
    } else {
      // oil slick: dark glossy ellipse
      const slick = new THREE.Mesh(
        new THREE.CircleGeometry(d.radius, 20),
        new THREE.MeshStandardMaterial({
          color: 0x140a24,
          metalness: 0.85,
          roughness: 0.16,
          emissive: 0x2c1a52,
          emissiveIntensity: 0.35,
        }),
      );
      slick.rotation.x = -Math.PI / 2;
      slick.position.set(d.x, 0.045, d.z);
      slick.scale.set(1.25, 0.8, 1);
      group.add(slick);
    }
  }

  return { defs, group, coneMeshes };
}

/** Reset all cones to their upright state (for race restart). */
export function resetCones(objects: ObstacleObjects): void {
  for (const o of objects.coneMeshes) {
    o.rotation.set(0, 0, 0);
    o.position.y = 0;
  }
  for (const d of objects.defs) {
    if (d.kind === 'cone') {
      d.hit = false;
      d.anim = undefined;
    }
  }
}
