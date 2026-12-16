import * as THREE from 'three'
import { Track } from './track'
import { makeCheckerTexture, makeRoadTexture, makeStartBannerTexture } from './textures'

function makeRibbon(
  track: Track,
  offset: number,
  y: number,
  width: number,
): THREE.BufferGeometry {
  const n = track.samples.length
  const positions = new Float32Array(n * 2 * 3)
  const uvs = new Float32Array(n * 2 * 2)
  const indices: number[] = []
  let prevArc = 0
  for (let i = 0; i < n; i++) {
    const s = track.samples[i]
    const cx = s.pos.x + s.normal.x * offset
    const cz = s.pos.z + s.normal.z * offset
    const lx = cx + s.normal.x * (width / 2)
    const lz = cz + s.normal.z * (width / 2)
    const rx = cx - s.normal.x * (width / 2)
    const rz = cz - s.normal.z * (width / 2)
    positions[i * 6 + 0] = lx
    positions[i * 6 + 1] = y
    positions[i * 6 + 2] = lz
    positions[i * 6 + 3] = rx
    positions[i * 6 + 4] = y
    positions[i * 6 + 5] = rz
    const arc = i === 0 ? 0 : prevArc + track.samples[i - 1].pos.distanceTo(s.pos)
    prevArc = arc
    uvs[i * 4 + 0] = 0
    uvs[i * 4 + 1] = arc / 10
    uvs[i * 4 + 2] = 1
    uvs[i * 4 + 3] = arc / 10
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2
    const b = i * 2 + 1
    const c = ((i + 1) % n) * 2
    const d = ((i + 1) % n) * 2 + 1
    indices.push(a, c, b, b, c, d)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function makeWall(
  track: Track,
  offset: number,
  height: number,
  thickness: number,
): THREE.BufferGeometry {
  const n = track.samples.length
  const positions = new Float32Array(n * 4 * 3)
  const indices: number[] = []
  for (let i = 0; i < n; i++) {
    const s = track.samples[i]
    const cx = s.pos.x + s.normal.x * offset
    const cz = s.pos.z + s.normal.z * offset
    const ix = cx + s.normal.x * (thickness / 2)
    const iz = cz + s.normal.z * (thickness / 2)
    const ox = cx - s.normal.x * (thickness / 2)
    const oz = cz - s.normal.z * (thickness / 2)
    const v = i * 12
    positions[v + 0] = ix
    positions[v + 1] = 0
    positions[v + 2] = iz
    positions[v + 3] = ox
    positions[v + 4] = 0
    positions[v + 5] = oz
    positions[v + 6] = ix
    positions[v + 7] = height
    positions[v + 8] = iz
    positions[v + 9] = ox
    positions[v + 10] = height
    positions[v + 11] = oz
  }
  for (let i = 0; i < n; i++) {
    const a = i * 4
    const b = a + 1
    const c = a + 2
    const d = a + 3
    const e = ((i + 1) % n) * 4
    const f = e + 1
    const g = e + 2
    const h = e + 3
    indices.push(a, c, e, e, c, f)
    indices.push(b, f, d, d, f, h)
    indices.push(c, d, h, h, d, g)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function buildGate(
  scene: THREE.Scene,
  track: Track,
  index: number,
  isStart: boolean,
): void {
  const s = track.samples[index]
  const hw = track.halfWidth
  const span = hw + 1.2
  const theta = Math.atan2(s.tangent.x, s.tangent.z)

  const pillarGeo = new THREE.BoxGeometry(0.5, 3.4, 0.5)
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x1c2233,
    roughness: 0.4,
    metalness: 0.7,
  })
  for (const side of [1, -1]) {
    const p = new THREE.Mesh(pillarGeo, pillarMat)
    p.position.set(
      s.pos.x + s.normal.x * span * side,
      1.7,
      s.pos.z + s.normal.z * span * side,
    )
    scene.add(p)
  }
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(span * 2 + 0.5, 0.45, 0.45),
    new THREE.MeshBasicMaterial({
      color: isStart ? new THREE.Color(3.2, 2.4, 0.8) : new THREE.Color(0, 2.4, 2.8),
    }),
  )
  bar.position.set(s.pos.x, 3.4, s.pos.z)
  bar.rotation.y = theta
  scene.add(bar)
  if (isStart) {
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(span * 2, 1.1),
      new THREE.MeshBasicMaterial({
        map: makeStartBannerTexture(),
        side: THREE.DoubleSide,
      }),
    )
    banner.position.set(s.pos.x, 2.55, s.pos.z)
    banner.rotation.y = theta
    scene.add(banner)
  }
}

export function buildTrackMeshes(scene: THREE.Scene, track: Track): void {
  const hw = track.halfWidth

  const road = new THREE.Mesh(
    makeRibbon(track, 0, 0, hw * 2),
    new THREE.MeshStandardMaterial({
      map: makeRoadTexture(),
      roughness: 0.85,
      metalness: 0.15,
      side: THREE.DoubleSide,
    }),
  )
  scene.add(road)

  const edgeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0, 2.4, 2.8),
    side: THREE.DoubleSide,
  })
  scene.add(new THREE.Mesh(makeRibbon(track, hw - 0.35, 0.03, 0.5), edgeMat))
  scene.add(new THREE.Mesh(makeRibbon(track, -(hw - 0.35), 0.03, 0.5), edgeMat))

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1a2033,
    roughness: 0.4,
    metalness: 0.6,
    side: THREE.DoubleSide,
  })
  scene.add(new THREE.Mesh(makeWall(track, hw + 0.35, 1.1, 0.35), wallMat))
  scene.add(new THREE.Mesh(makeWall(track, -(hw + 0.35), 1.1, 0.35), wallMat))

  const topMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.8, 0.4, 1.4),
    side: THREE.DoubleSide,
  })
  scene.add(new THREE.Mesh(makeRibbon(track, hw + 0.35, 1.12, 0.3), topMat))
  scene.add(new THREE.Mesh(makeRibbon(track, -(hw + 0.35), 1.12, 0.3), topMat))

  const s0 = track.samples[0]
  const up = new THREE.Vector3(0, 1, 0)
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(hw * 2, 3),
    new THREE.MeshBasicMaterial({
      map: makeCheckerTexture(),
      side: THREE.DoubleSide,
    }),
  )
  line.position.set(s0.pos.x, 0.025, s0.pos.z)
  line.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(s0.normal, s0.tangent, up),
  )
  scene.add(line)

  for (let k = 0; k < track.checkpointIndices.length; k++) {
    buildGate(scene, track, track.checkpointIndices[k], k === 0)
  }
}
