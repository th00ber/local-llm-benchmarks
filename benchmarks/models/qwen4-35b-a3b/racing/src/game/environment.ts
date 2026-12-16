import * as THREE from 'three';
import { TrackPath } from './track';

/* ------------------------------------------------------------------ */
/* Early-morning sun: low, warm, visible on the horizon                */
/* ------------------------------------------------------------------ */

/** Direction TOWARD the sun (normalized): low elevation, warm morning angle. */
export const SUN_DIRECTION = new THREE.Vector3(0.575, 0.19, -0.805).normalize();

function makeSunTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0.0, 'rgba(255, 255, 245, 1)');
  grad.addColorStop(0.18, 'rgba(255, 240, 200, 1)');
  grad.addColorStop(0.32, 'rgba(255, 190, 110, 0.9)');
  grad.addColorStop(0.55, 'rgba(255, 130, 70, 0.35)');
  grad.addColorStop(1.0, 'rgba(255, 110, 60, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** Gradient sky dome for an early-morning neon dawn. */
function buildSky(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#0c0620'); // zenith: deep violet
  grad.addColorStop(0.45, '#3b1e5e');
  grad.addColorStop(0.72, '#a34a7c'); // rose band
  grad.addColorStop(0.88, '#ff9e5e'); // warm dawn glow at horizon
  grad.addColorStop(1.0, '#ffc98a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), mat);
  return sky;
}

function buildGround(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e0a1c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(120, 70, 200, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(120, 120);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  return ground;
}

/** Distant mountain silhouettes ringing the level (kept low near the sun). */
function buildMountains(): THREE.InstancedMesh {
  const count = 64;
  const geo = new THREE.ConeGeometry(1, 1, 5);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1c1133, roughness: 1, flatShading: true });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const sunAzimuth = Math.atan2(SUN_DIRECTION.z, SUN_DIRECTION.x);
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (Math.sin(i * 7.3) * 0.4);
    const r = 750 + ((i * 137) % 220);
    pos.set(Math.cos(ang) * r, 0, Math.sin(ang) * r - 120);
    let h = 60 + ((i * 61) % 95);
    // Keep mountains low around the sun's azimuth so the sun stays visible.
    let dAng = ang - sunAzimuth;
    while (dAng > Math.PI) dAng -= Math.PI * 2;
    while (dAng < -Math.PI) dAng += Math.PI * 2;
    if (Math.abs(dAng) < 0.45) h *= 0.22;
    scale.set(h * (0.8 + ((i * 29) % 40) / 100), h, h * (0.8 + ((i * 17) % 35) / 100));
    m.compose(pos, q, scale);
    inst.setMatrixAt(i, m);
  }
  inst.instanceMatrix.needsUpdate = true;
  return inst;
}

/** Neon light pylons scattered safely away from the track. */
function buildPylons(path: TrackPath): THREE.Group {
  const group = new THREE.Group();
  const colors = [0x00f0ff, 0xff5fd2, 0x9d5bff];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x181228, roughness: 0.5, metalness: 0.5 });
  const probe = new THREE.Vector3();
  let placed = 0;
  let seed = 1;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let guard = 0;
  while (placed < 42 && guard < 500) {
    guard++;
    const x = (rand() - 0.5) * 1100;
    const z = (rand() - 0.5) * 1100 - 120;
    probe.set(x, 0, z);
    const near = path.nearest(probe);
    if (near.distance < 30) continue;
    const h = 8 + rand() * 16;
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.6, h, 0.6), poleMat);
    pole.position.set(x, h / 2, z);
    group.add(pole);
    const lampMat = new THREE.MeshBasicMaterial({
      color: colors[placed % colors.length],
      toneMapped: false,
    });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), lampMat);
    lamp.position.set(x, h + 0.6, z);
    group.add(lamp);
    placed++;
  }
  return group;
}

/** Floating decorative rings above the track. */
function buildRings(path: TrackPath): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, toneMapped: false, transparent: true, opacity: 0.55 });
  const fractions = [0.06, 0.27, 0.46, 0.63, 0.86, 0.95];
  for (const f of fractions) {
    const i = path.indexAtFraction(f);
    const p = path.positionAt(i);
    const tan = path.tangentAt(i);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(11, 0.35, 8, 40), mat);
    ring.position.set(p.x, 6.5, p.z);
    ring.rotation.y = Math.atan2(tan.x, tan.z);
    group.add(ring);
  }
  return group;
}

export interface Environment {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  rings: THREE.Group;
}

export function buildEnvironment(path: TrackPath): Environment {
  const group = new THREE.Group();

  group.add(buildSky());
  group.add(buildGround());
  group.add(buildMountains());
  group.add(buildPylons(path));
  const rings = buildRings(path);
  group.add(rings);

  // Low, warm morning sun — visible disk on the horizon + long dramatic shadows.
  const sun = new THREE.DirectionalLight(0xffb36b, 2.7);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(900).add(new THREE.Vector3(-20, 0, -120));
  sun.target.position.set(-20, 0, -120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -430;
  sc.right = 430;
  sc.top = 430;
  sc.bottom = -430;
  sc.near = 100;
  sc.far = 2200;
  sun.shadow.bias = -0.0004;
  group.add(sun);
  group.add(sun.target);

  // Visible sun disk just above the horizon (inside the sky dome).
  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSunTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  // Placed slightly above the light direction so the disk clears the horizon.
  // Radius kept under the sky dome (1400) so it is not occluded by it.
  const diskDir = SUN_DIRECTION.clone();
  diskDir.y = 0.18;
  diskDir.normalize();
  sunSprite.position.copy(diskDir).multiplyScalar(1220).add(new THREE.Vector3(-20, 0, -120));
  sunSprite.scale.set(380, 380, 1);
  group.add(sunSprite);

  // Cool violet sky bounce + faint cyan fill from the opposite side.
  // Kept modest so the sun's shadows stay dark and clearly visible.
  const hemi = new THREE.HemisphereLight(0x8a6bd8, 0x1a0f2e, 0.55);
  group.add(hemi);
  const fill = new THREE.DirectionalLight(0x4b7bff, 0.25);
  fill.position.set(-400, 200, 500);
  group.add(fill);

  return { group, sun, rings };
}