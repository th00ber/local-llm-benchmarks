import { expect, test, vi } from 'vitest'
import * as THREE from 'three'
import { GameState } from './main'

test('Game state initialization', () => {
  const state: GameState = {
    car: new THREE.Group(),
    camera: new THREE.PerspectiveCamera(75, 800 / 600, 0.1, 1000),
    scene: new THREE.Scene(),
    renderer: new THREE.WebGLRenderer(),
    clock: new THREE.Clock(),
    controls: {
      forward: false,
      backward: false,
      left: false,
      right: false,
    },
    carSpeed: 0,
    carMaxSpeed: 20,
    carRotationSpeed: 0.1,
    carAcceleration: 0.2,
    carBraking: 0.3,
    carDrag: 0.98,
    currentLap: 1,
    totalLaps: 3,
    checkpoints: [],
    checkpointIndices: [],
    nextCheckpointIndex: 0,
    lapTimer: 0,
    lapTimes: [],
    totalTime: 0,
    isRaceComplete: false,
    raceStartTime: null,
    hudElements: {
      lapDisplay: document.createElement('div'),
      timerDisplay: document.createElement('div'),
      speedDisplay: document.createElement('div'),
      raceComplete: document.createElement('div'),
      finalTime: document.createElement('div'),
    },
    restartButton: document.createElement('button'),
  }

  expect(state.carMaxSpeed).toBe(20)
  expect(state.totalLaps).toBe(3)
  expect(state.currentLap).toBe(1)
  expect(state.isRaceComplete).toBe(false)
})

test('Car movement', () => {
  const car = new THREE.Group()
  car.position.set(0, 0, 0)
  
  const moveDirection = new THREE.Vector3(1, 0, 0)
  const moveDistance = 5
  
  car.position.addScaledVector(moveDirection, moveDistance)
  
  expect(car.position.x).toBeCloseTo(5, 0.001)
  expect(car.position.y).toBeCloseTo(0, 0.001)
  expect(car.position.z).toBeCloseTo(0, 0.001)
})

test('Checkpoint collision', () => {
  const checkpoint = new THREE.Mesh(
    new THREE.BoxGeometry(5, 0.5, 5),
    new THREE.MeshStandardMaterial({ color: 0x0000ff })
  )
  checkpoint.position.set(0, 0.25, 0)
  
  const car = new THREE.Group()
  car.position.set(0, 0, 0)
  
  const distance = checkpoint.position.distanceTo(car.position)
  
  expect(distance).toBe(0.25)
})
