import * as THREE from 'three'

export interface TrackSample {
  pos: THREE.Vector3
  tangent: THREE.Vector3
  normal: THREE.Vector3
}

export class Track {
  readonly samples: TrackSample[] = []
  readonly halfWidth: number
  readonly checkpointIndices: number[] = []
  private gateMap = new Map<number, number>()

  constructor(
    controlPoints: [number, number][],
    halfWidth: number,
    sampleCount: number,
    checkpointCount: number,
  ) {
    this.halfWidth = halfWidth
    const n = controlPoints.length
    const pts = controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z))
    for (let i = 0; i < sampleCount; i++) {
      const t = (i / sampleCount) * n
      const seg = Math.floor(t) % n
      const u = t - Math.floor(t)
      const p0 = pts[(seg - 1 + n) % n]
      const p1 = pts[seg]
      const p2 = pts[(seg + 1) % n]
      const p3 = pts[(seg + 2) % n]
      const pos = catmullRom(p0, p1, p2, p3, u)
      const tangent = catmullRomTangent(p0, p1, p2, p3, u)
      tangent.y = 0
      tangent.normalize()
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x)
      this.samples.push({ pos, tangent, normal })
    }
    for (let k = 0; k < checkpointCount; k++) {
      const idx = Math.round((k / checkpointCount) * sampleCount) % sampleCount
      this.checkpointIndices.push(idx)
      this.gateMap.set(idx, k)
    }
  }

  get length(): number {
    return this.samples.length
  }

  gateAt(index: number): number {
    return this.gateMap.get(index) ?? -1
  }

  nearestIndex(x: number, z: number, hint: number, windowSize = 40): number {
    const n = this.samples.length
    let best = -1
    let bestD = Infinity
    for (let o = -windowSize; o <= windowSize; o++) {
      const i = (hint + o + n) % n
      const s = this.samples[i]
      const dx = x - s.pos.x
      const dz = z - s.pos.z
      const d = dx * dx + dz * dz
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  lateralOffset(x: number, z: number, index: number): number {
    const s = this.samples[index]
    return (x - s.pos.x) * s.normal.x + (z - s.pos.z) * s.normal.z
  }
}

function catmullRom(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  t: number,
): THREE.Vector3 {
  const t2 = t * t
  const t3 = t2 * t
  return new THREE.Vector3(
    0.5 *
      (2 * p1.x +
        (p2.x - p0.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (3 * p1.x - p0.x - 3 * p2.x + p3.x) * t3),
    0,
    0.5 *
      (2 * p1.z +
        (p2.z - p0.z) * t +
        (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
        (3 * p1.z - p0.z - 3 * p2.z + p3.z) * t3),
  )
}

function catmullRomTangent(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  t: number,
): THREE.Vector3 {
  const t2 = t * t
  return new THREE.Vector3(
    0.5 *
      ((p2.x - p0.x) +
        2 * (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t +
        3 * (3 * p1.x - p0.x - 3 * p2.x + p3.x) * t2),
    0,
    0.5 *
      ((p2.z - p0.z) +
        2 * (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t +
        3 * (3 * p1.z - p0.z - 3 * p2.z + p3.z) * t2),
  )
}
