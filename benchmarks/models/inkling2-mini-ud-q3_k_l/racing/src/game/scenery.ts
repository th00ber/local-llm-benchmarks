import * as THREE from 'three';

/** Procedural sky / environment. No external assets. */

export function makeSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x16102e) },
      midColor: { value: new THREE.Color(0x3d2456) },
      horizonColor: { value: new THREE.Color(0xff7a3c) },
      glowColor: { value: new THREE.Color(0xffb36b) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 glowColor;
      void main() {
        float h = normalize(vWorldPos).y;
        float band = clamp(h, -0.08, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, band));
        col = mix(col, topColor, smoothstep(0.18, 0.62, band));
        float glow = exp(-abs(h - 0.02) * 9.0);
        col = mix(col, glowColor, glow * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function makeSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(700, 32, 18);
  const mat = makeSkyMaterial();
  return new THREE.Mesh(geo, mat);
}

export function makeGround(): THREE.Mesh {
  const geo = new THREE.CircleGeometry(620, 64);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c0a1a';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(53, 240, 208, 0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(30,24,52,0.35)' : 'rgba(20,16,40,0.4)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.06;
  mesh.receiveShadow = true;
  return mesh;
}

export function makeSun(): { sprite: THREE.Sprite; azimuth: number; elevation: number } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, 'rgba(255, 240, 200, 1)');
  g.addColorStop(0.18, 'rgba(255, 190, 120, 0.9)');
  g.addColorStop(0.45, 'rgba(255, 130, 70, 0.38)');
  g.addColorStop(1, 'rgba(255, 110, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const azimuth = Math.PI * 0.9;
  const elevation = THREE.MathUtils.degToRad(9);
  const R = 560;
  sprite.position.set(
    Math.sin(azimuth) * Math.cos(elevation) * R,
    Math.sin(elevation) * R + 8,
    Math.cos(azimuth) * Math.cos(elevation) * R,
  );
  sprite.scale.set(150, 150, 1);
  return { sprite, azimuth, elevation };
}

export function makeMountains(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b1332, roughness: 1, metalness: 0 });
  const mat2 = new THREE.MeshStandardMaterial({ color: 0x241a3d, roughness: 1, metalness: 0 });
  const count = 16;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2 ? 0.13 : -0.08);
    const R = 480 + (i % 3) * 60;
    const h = 34 + Math.sin(i * 2.7) * 22 + (i % 4) * 9;
    const geo = new THREE.ConeGeometry(42 + (i % 3) * 18, h, 5);
    const m = new THREE.Mesh(geo, i % 2 ? mat : mat2);
    m.position.set(Math.sin(angle) * R, h / 2 - 6, Math.cos(angle) * R);
    m.rotation.y = Math.sin(i * 3.1);
    group.add(m);
  }
  return group;
}

export function makeClouds(): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 64, 6, 128, 64, 120);
  g.addColorStop(0, 'rgba(255, 210, 180, 0.85)');
  g.addColorStop(0.55, 'rgba(200, 150, 190, 0.4)');
  g.addColorStop(1, 'rgba(150, 110, 170, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 });
  const placements: Array<[number, number, number, number]> = [
    [-180, 85, -240, 130],
    [140, 95, -190, 110],
    [-60, 105, 220, 150],
    [220, 80, 120, 95],
    [-250, 92, 60, 125],
    [40, 92, -40, 90],
  ];
  for (const [x, y, z, scale] of placements) {
    const s = new THREE.Sprite(mat);
    s.position.set(x, y, z);
    s.scale.set(scale, scale * 0.42, 1);
    group.add(s);
  }
  return group;
}

export interface SceneryLayout {
  trees: Array<{ x: number; z: number; scale: number; kind: number }>;
  city: Array<{ x: number; z: number; w: number; h: number; d: number }>;
}

export function buildScenery(
  halfWidth: number,
  samples: Array<{ x: number; z: number; rx: number; rz: number }>,
): SceneryLayout {
  let seed = 0xC0FFEE;
  const rnd = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const trees: SceneryLayout['trees'] = [];
  const nTrees = 90;
  for (let i = 0; i < nTrees; i++) {
    const s = samples[Math.floor(rnd() * samples.length)];
    const side = rnd() > 0.5 ? 1 : -1;
    const off = halfWidth + 7 + rnd() * 46;
    const x = s.x + s.rx * side * off + (rnd() - 0.5) * 26;
    const z = s.z + s.rz * side * off + (rnd() - 0.5) * 26;
    trees.push({ x, z, scale: 0.7 + rnd() * 0.9, kind: rnd() > 0.45 ? 1 : 2 });
  }

  const city: SceneryLayout['city'] = [];
  const nBuildings = 20;
  for (let i = 0; i < nBuildings; i++) {
    const angle = (i / nBuildings) * Math.PI * 2 + rnd() * 0.2;
    const R = 195 + rnd() * 55;
    const x = Math.sin(angle) * R;
    const z = Math.cos(angle) * R;
    city.push({ x, z, w: 14 + rnd() * 16, h: 18 + rnd() * 42, d: 14 + rnd() * 16 });
  }

  return { trees, city };
}

export function makeTrees(trees: SceneryLayout['trees']): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2a1f3d, roughness: 1 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x173a44, roughness: 0.9 });
  const blobMat = new THREE.MeshStandardMaterial({ color: 0x1d4a44, roughness: 0.9 });

  for (const t of trees) {
    const tree = new THREE.Group();
    if (t.kind === 1) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.6, 7), trunkMat);
      trunk.position.y = 0.8;
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3.0, 8), coneMat);
      cone1.position.y = 2.6;
      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.3, 8), coneMat);
      cone2.position.y = 4.05;
      tree.add(trunk, cone1, cone2);
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.8, 7), trunkMat);
      trunk.position.y = 0.9;
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), blobMat);
      blob.position.y = 3.1;
      const blob2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), blobMat);
      blob2.position.set(0.7, 3.9, 0.3);
      tree.add(trunk, blob, blob2);
    }
    tree.position.set(t.x, 0, t.z);
    tree.scale.setScalar(t.scale);
    tree.rotation.y = t.x * 0.7;
    tree.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    group.add(tree);
  }
  return group;
}

export function makeCity(city: SceneryLayout['city']): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#160f2b';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 248; y += 12) {
    for (let x = 8; x < 120; x += 14) {
      if (Math.random() > 0.5) {
        ctx.fillStyle = Math.random() > 0.75 ? 'rgba(255,190,120,0.95)' : 'rgba(255,220,170,0.75)';
        ctx.fillRect(x, y, 6, 7);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0x9a86c0, roughness: 0.9 });
  for (const b of city) {
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(b.x, b.h / 2 - 1, b.z);
    m.rotation.y = Math.atan2(b.x, b.z);
    group.add(m);
  }
  return group;
}
