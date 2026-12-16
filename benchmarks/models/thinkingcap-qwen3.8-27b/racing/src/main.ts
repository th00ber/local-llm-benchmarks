import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { CAR, RACE, TRACK, TRACK_CONTROL_POINTS } from './config'
import { Track } from './track'
import { CarPhysics } from './car'
import { RaceState, type RaceEvent } from './race'
import { ChaseCamera } from './camera'
import { Hud } from './hud'
import { buildEnvironment } from './environment'
import { buildTrackMeshes } from './trackMeshes'
import { buildObstacles, type Obstacle } from './obstacles'
import { buildCarMesh } from './carMesh'
import './style.css'

const track = new Track(
  TRACK_CONTROL_POINTS,
  TRACK.halfWidth,
  TRACK.sampleCount,
  TRACK.checkpointCount,
)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(
  62,
  window.innerWidth / window.innerHeight,
  0.1,
  2000,
)

const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.05,
  0.55,
  0.5,
)
composer.addPass(bloom)
composer.addPass(new OutputPass())

buildEnvironment(scene, track)
buildTrackMeshes(scene, track)
const obstacles: Obstacle[] = buildObstacles(scene, track)
const carModel = buildCarMesh()
scene.add(carModel.group)

const car = new CarPhysics()
const chaseCam = new ChaseCamera(camera)

const hudRoot = document.createElement('div')
hudRoot.id = 'hud'
document.body.appendChild(hudRoot)
const hud = new Hud(hudRoot)

function newRace(): RaceState {
  return new RaceState(RACE.totalLaps, track.checkpointIndices.length, (i) =>
    track.gateAt(i),
  )
}

let race = newRace()
let raceTime = 0
let prevIdx = 0
let lastCrash = 0

const spawnParam = new URLSearchParams(window.location.search).get('spawn')
let spawnIndex = 0
if (spawnParam !== null) {
  const v = Number(spawnParam)
  if (Number.isFinite(v) && v > 0 && v < 1) {
    spawnIndex = Math.floor(v * track.length) % track.length
  }
}

function restart(): void {
  const s0 = track.samples[spawnIndex]
  car.reset(s0.pos.x, s0.pos.z, Math.atan2(s0.tangent.x, -s0.tangent.z))
  race = newRace()
  raceTime = 0
  prevIdx = spawnIndex
  hud.setLap(1, RACE.totalLaps)
  hud.setTime(0)
  hud.setSpeed(0)
  hud.hideComplete()
  chaseCam.snap(car.x, car.z, car.heading)
  carModel.group.position.set(car.x, 0, car.z)
  carModel.group.rotation.y = -car.heading
}

hud.onRestart(restart)

const keys = new Set<string>()
window.addEventListener('keydown', (e) => {
  if (
    e.code === 'ArrowUp' ||
    e.code === 'ArrowDown' ||
    e.code === 'ArrowLeft' ||
    e.code === 'ArrowRight' ||
    e.code === 'Space'
  ) {
    e.preventDefault()
  }
  keys.add(e.code)
  if (e.code === 'KeyR') restart()
})
window.addEventListener('keyup', (e) => keys.delete(e.code))

const input = { throttle: 0, brake: 0, steer: 0 }
function readInput() {
  input.throttle = keys.has('ArrowUp') || keys.has('KeyW') || keys.has('KeyZ') ? 1 : 0
  input.brake = keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0
  input.steer =
    (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) -
    (keys.has('ArrowLeft') || keys.has('KeyQ') || keys.has('KeyA') ? 1 : 0)
  return input
}

function crashFeedback(): void {
  const now = performance.now()
  if (now - lastCrash < 800) return
  lastCrash = now
  hud.toast('CRASH!')
  carModel.bodyMat.emissive.set(0xff3344)
  carModel.bodyMat.emissiveIntensity = 1
  window.setTimeout(() => {
    carModel.bodyMat.emissive.set(0x000000)
    carModel.bodyMat.emissiveIntensity = 0
  }, 180)
}

function handleCollisions(): void {
  const idx = track.nearestIndex(car.x, car.z, prevIdx)
  const off = track.lateralOffset(car.x, car.z, idx)
  const maxOff = track.halfWidth - CAR.radius
  if (Math.abs(off) > maxOff) {
    const s = track.samples[idx]
    const sign = Math.sign(off)
    car.x = s.pos.x + s.normal.x * maxOff * sign
    car.z = s.pos.z + s.normal.z * maxOff * sign
    if (Math.abs(car.speed) > 10) {
      car.speed *= 0.9
      crashFeedback()
    } else {
      car.speed *= 0.98
    }
  }
  for (const ob of obstacles) {
    const dx = car.x - ob.x
    const dz = car.z - ob.z
    const r = ob.radius + CAR.radius
    const d2 = dx * dx + dz * dz
    if (d2 < r * r) {
      const d = Math.sqrt(d2) || 0.001
      car.x = ob.x + (dx / d) * r
      car.z = ob.z + (dz / d) * r
      car.speed *= 0.45
      crashFeedback()
    }
  }
}

function onRaceEvent(e: RaceEvent): void {
  if (e.type === 'checkpoint') {
    hud.toast(`CHECKPOINT ${e.index + 1} / ${track.checkpointIndices.length - 1}`)
  } else if (e.type === 'lap') {
    hud.setLap(e.lap, RACE.totalLaps)
    hud.toast(`LAP ${e.lap} / ${RACE.totalLaps}`)
  } else {
    hud.setLap(RACE.totalLaps, RACE.totalLaps)
    hud.showComplete(raceTime)
  }
}

const clock = new THREE.Clock()
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05)
  if (!race.completed) {
    car.update(dt, readInput())
    handleCollisions()
    const idx = track.nearestIndex(car.x, car.z, prevIdx)
    for (const e of race.update(prevIdx, idx, track.length)) {
      onRaceEvent(e)
    }
    prevIdx = idx
    raceTime += dt
  }
  carModel.group.position.set(car.x, 0, car.z)
  carModel.group.rotation.y = -car.heading
  chaseCam.update(car.x, car.z, car.heading, dt)
  hud.setTime(raceTime)
  hud.setSpeed(Math.abs(car.speed) * 3.6)
  composer.render()
})

window.addEventListener('resize', () => {
  const w = window.innerWidth
  const h = window.innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h)
  composer.setSize(w, h)
})

restart()
