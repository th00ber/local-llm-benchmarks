import * as THREE from 'three'
import { Track } from './track'

export interface Obstacle {
  x: number
  z: number
  radius: number
}

export function buildObstacles(scene: THREE.Scene, track: Track): Obstacle[] {
  const n = track.samples.length
  const obstacles: Obstacle[] = []

  const coneGeo = new THREE.ConeGeometry(0.9, 1.9, 18)
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xff6a00,
    emissive: 0xff5500,
    emissiveIntensity: 1.4,
    roughness: 0.4,
  })
  const coneSpots: [number, number][] = [
    [0.12, 3.2],
    [0.38, -3.4],
    [0.62, 2.6],
    [0.85, -2.8],
  ]
  for (const [f, off] of coneSpots) {
    const s = track.samples[Math.floor(f * n)]
    const x = s.pos.x + s.normal.x * off
    const z = s.pos.z + s.normal.z * off
    const m = new THREE.Mesh(coneGeo, coneMat)
    m.position.set(x, 0.95, z)
    scene.add(m)
    obstacles.push({ x, z, radius: 0.9 })
  }

  const blockGeo = new THREE.BoxGeometry(2.6, 2.6, 2.6)
  const blockMat = new THREE.MeshStandardMaterial({
    color: 0x301024,
    emissive: 0xff2d78,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.5,
  })
  const blockSpots: [number, number][] = [
    [0.25, 11],
    [0.7, -11],
  ]
  for (const [f, off] of blockSpots) {
    const s = track.samples[Math.floor(f * n)]
    const x = s.pos.x + s.normal.x * off
    const z = s.pos.z + s.normal.z * off
    const m = new THREE.Mesh(blockGeo, blockMat)
    m.position.set(x, 1.3, z)
    scene.add(m)
    obstacles.push({ x, z, radius: 2.2 })
  }

  return obstacles
}
