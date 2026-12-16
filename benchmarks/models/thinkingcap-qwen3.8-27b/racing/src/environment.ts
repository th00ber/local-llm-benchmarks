import * as THREE from 'three'
import { Track } from './track'
import { makeGridTexture, makeWindowTexture } from './textures'

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function buildEnvironment(scene: THREE.Scene, track: Track): void {
  const sunDir = new THREE.Vector3(0.55, 0.16, -0.82).normalize()

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        sunDir: { value: sunDir.clone() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 sunDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 horizon = vec3(0.98, 0.52, 0.30);
          vec3 mid = vec3(0.45, 0.28, 0.45);
          vec3 zenith = vec3(0.05, 0.07, 0.20);
          vec3 col = mix(horizon, mid, smoothstep(0.0, 0.25, h));
          col = mix(col, zenith, smoothstep(0.2, 0.7, h));
          float sun = pow(max(dot(vDir, sunDir), 0.0), 48.0);
          col += vec3(1.0, 0.75, 0.45) * sun * 1.2;
          float glow = pow(max(dot(vDir, sunDir), 0.0), 6.0);
          col += vec3(1.0, 0.5, 0.3) * glow * 0.25;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  )
  scene.add(sky)

  const sun = new THREE.DirectionalLight(0xffb37a, 2.2)
  sun.position.copy(sunDir).multiplyScalar(300)
  scene.add(sun)
  scene.add(new THREE.HemisphereLight(0x5a6aa0, 0x241a33, 0.7))

  scene.fog = new THREE.FogExp2(0x241a33, 0.0032)

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(900, 48),
    new THREE.MeshStandardMaterial({
      map: makeGridTexture(),
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.1,
    }),
  )
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)

  const rand = mulberry32(1337)
  const winTex = makeWindowTexture()
  const bMat = new THREE.MeshStandardMaterial({
    color: 0x10131f,
    roughness: 0.7,
    metalness: 0.4,
    emissive: 0x88aaff,
    emissiveMap: winTex,
    emissiveIntensity: 0.55,
  })
  const n = track.samples.length
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2
    const r = 170 + rand() * 320
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    let best = Infinity
    for (let s = 0; s < n; s += 8) {
      const dx = x - track.samples[s].pos.x
      const dz = z - track.samples[s].pos.z
      const d = dx * dx + dz * dz
      if (d < best) best = d
    }
    if (Math.sqrt(best) < 55) continue
    const w = 14 + rand() * 26
    const h = 16 + rand() * 60
    const d = 14 + rand() * 26
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat)
    b.position.set(x, h / 2, z)
    b.rotation.y = rand() * Math.PI
    scene.add(b)
  }

  const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 6, 8)
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f42,
    roughness: 0.5,
    metalness: 0.7,
  })
  const headGeo = new THREE.SphereGeometry(0.45, 12, 8)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffc98a })
  for (let i = 0; i < n; i += 30) {
    const s = track.samples[i]
    const side = (i / 30) % 2 === 0 ? 1 : -1
    const px = s.pos.x + s.normal.x * (track.halfWidth + 3) * side
    const pz = s.pos.z + s.normal.z * (track.halfWidth + 3) * side
    const pole = new THREE.Mesh(poleGeo, poleMat)
    pole.position.set(px, 3, pz)
    scene.add(pole)
    const head = new THREE.Mesh(headGeo, headMat)
    head.position.set(px, 6.1, pz)
    scene.add(head)
  }

  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.4, 1.4) })
  const ringGeo = new THREE.TorusGeometry(9, 0.35, 10, 40)
  for (const f of [0.2, 0.5, 0.8]) {
    const s = track.samples[Math.floor(f * n)]
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.position.set(s.pos.x, 7, s.pos.z)
    ring.rotation.y = Math.atan2(s.tangent.x, s.tangent.z)
    scene.add(ring)
  }
}
