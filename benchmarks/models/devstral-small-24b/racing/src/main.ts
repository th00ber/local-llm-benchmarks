import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// Game state
interface GameState {
  car: THREE.Group
  camera: THREE.PerspectiveCamera
  scene: THREE.Scene
  renderer: THREE.WebGLRenderer
  clock: THREE.Clock
  controls: {
    forward: boolean
    backward: boolean
    left: boolean
    right: boolean
  }
  carSpeed: number
  carMaxSpeed: number
  carRotationSpeed: number
  carAcceleration: number
  carBraking: number
  carDrag: number
  currentLap: number
  totalLaps: number
  checkpoints: THREE.Mesh[]
  checkpointIndices: number[]
  nextCheckpointIndex: number
  lapTimer: number
  lapTimes: number[]
  totalTime: number
  isRaceComplete: boolean
  raceStartTime: number | null
  hudElements: {
    lapDisplay: HTMLElement
    timerDisplay: HTMLElement
    speedDisplay: HTMLElement
    raceComplete: HTMLElement
    finalTime: HTMLElement
  }
  restartButton: HTMLElement
}

const state: GameState = {
  car: new THREE.Group(),
  camera: new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000),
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
    lapDisplay: document.getElementById('lap-display') as HTMLElement,
    timerDisplay: document.getElementById('timer-display') as HTMLElement,
    speedDisplay: document.getElementById('speed-display') as HTMLElement,
    raceComplete: document.getElementById('race-complete') as HTMLElement,
    finalTime: document.getElementById('final-time') as HTMLElement,
  },
  restartButton: document.getElementById('restart-btn') as HTMLElement,
}

// Initialize the game
function init() {
  createScene()
  createTrack()
  createCar()
  createCheckpoints()
  createObstacles()
  setupCamera()
  setupControls()
  setupHUD()
  startRace()
  animate()
}

function createScene() {
  state.renderer = new THREE.WebGLRenderer({ antialias: true })
  state.renderer.setSize(window.innerWidth, window.innerHeight)
  state.renderer.shadowMap.enabled = true
  state.renderer.shadowMap.type = THREE.PCFSoftShadowMap
  document.getElementById('app')!.appendChild(state.renderer.domElement)

  // Add lights
  const ambientLight = new THREE.AmbientLight(0x404040, 0.5)
  state.scene.add(ambientLight)

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
  directionalLight.position.set(100, 100, 50)
  directionalLight.castShadow = true
  directionalLight.shadow.mapSize.width = 1024
  directionalLight.shadow.mapSize.height = 1024
  state.scene.add(directionalLight)

  // Add skybox
  const skyboxGeometry = new THREE.BoxGeometry(1000, 1000, 1000)
  const skyboxMaterial = new THREE.MeshBasicMaterial({ color: 0x87CEEB, side: THREE.BackSide })
  const skybox = new THREE.Mesh(skyboxGeometry, skyboxMaterial)
  state.scene.add(skybox)

  // Add ground
  const groundGeometry = new THREE.PlaneGeometry(200, 200)
  const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x3a5f0b, roughness: 0.8, metalness: 0.2 })
  const ground = new THREE.Mesh(groundGeometry, groundMaterial)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  state.scene.add(ground)
}

function createTrack() {
  // Create track path
  const trackPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-50, 0, 0),
    new THREE.Vector3(-50, 0, 20),
    new THREE.Vector3(-30, 0, 40),
    new THREE.Vector3(0, 0, 40),
    new THREE.Vector3(30, 0, 40),
    new THREE.Vector3(50, 0, 20),
    new THREE.Vector3(50, 0, -20),
    new THREE.Vector3(30, 0, -40),
    new THREE.Vector3(0, 0, -40),
    new THREE.Vector3(-30, 0, -40),
    new THREE.Vector3(-50, 0, -20),
    new THREE.Vector3(-50, 0, 0),
  ])

  // Create track mesh
  const trackGeometry = new THREE.TubeGeometry(trackPath, 64, 2, 8, false)
  const trackMaterial = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.7 })
  const track = new THREE.Mesh(trackGeometry, trackMaterial)
  track.receiveShadow = true
  state.scene.add(track)

  // Create track border
  const borderGeometry = new THREE.TubeGeometry(trackPath, 64, 1, 8, false)
  const borderMaterial = new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.7 })
  const border = new THREE.Mesh(borderGeometry, borderMaterial)
  border.position.y = 0.5
  border.receiveShadow = true
  state.scene.add(border)

  // Create start/finish line
  const startFinishGeometry = new THREE.PlaneGeometry(10, 2)
  const startFinishMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff00, transparent: true, opacity: 0.7 })
  const startFinish = new THREE.Mesh(startFinishGeometry, startFinishMaterial)
  startFinish.rotation.x = -Math.PI / 2
  startFinish.position.set(-50, 0.1, 0)
  startFinish.receiveShadow = true
  state.scene.add(startFinish)
}

function createCar() {
  // Create car body
  const carBodyGeometry = new THREE.BoxGeometry(4, 2, 7)
  const carBodyMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000 })
  const carBody = new THREE.Mesh(carBodyGeometry, carBodyMaterial)
  carBody.castShadow = true
  carBody.receiveShadow = true
  state.car.add(carBody)

  // Create car wheels
  const wheelGeometry = new THREE.CylinderGeometry(1, 1, 2, 16)
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 })

  const wheelFL = new THREE.Mesh(wheelGeometry, wheelMaterial)
  wheelFL.position.set(2.5, -1, 4)
  wheelFL.rotation.z = Math.PI / 2
  wheelFL.castShadow = true
  wheelFL.receiveShadow = true
  state.car.add(wheelFL)

  const wheelFR = new THREE.Mesh(wheelGeometry, wheelMaterial)
  wheelFR.position.set(2.5, -1, -4)
  wheelFR.rotation.z = Math.PI / 2
  wheelFR.castShadow = true
  wheelFR.receiveShadow = true
  state.car.add(wheelFR)

  const wheelRL = new THREE.Mesh(wheelGeometry, wheelMaterial)
  wheelRL.position.set(-2.5, -1, 4)
  wheelRL.rotation.z = Math.PI / 2
  wheelRL.castShadow = true
  wheelRL.receiveShadow = true
  state.car.add(wheelRL)

  const wheelRR = new THREE.Mesh(wheelGeometry, wheelMaterial)
  wheelRR.position.set(-2.5, -1, -4)
  wheelRR.rotation.z = Math.PI / 2
  wheelRR.castShadow = true
  wheelRR.receiveShadow = true
  state.car.add(wheelRR)

  state.car.position.set(-50, 1, 0)
  state.car.rotation.y = Math.PI
  state.scene.add(state.car)
}

function createCheckpoints() {
  const checkpointGeometry = new THREE.BoxGeometry(5, 0.5, 5)
  const checkpointMaterial = new THREE.MeshStandardMaterial({ color: 0x0000ff, transparent: true, opacity: 0.5 })

  // Checkpoint 1 (start/finish)
  const checkpoint1 = new THREE.Mesh(checkpointGeometry, checkpointMaterial)
  checkpoint1.position.set(-50, 0.25, 0)
  state.scene.add(checkpoint1)
  state.checkpoints.push(checkpoint1)

  // Checkpoint 2
  const checkpoint2 = new THREE.Mesh(checkpointGeometry, checkpointMaterial)
  checkpoint2.position.set(0, 0.25, 40)
  state.scene.add(checkpoint2)
  state.checkpoints.push(checkpoint2)

  // Checkpoint 3
  const checkpoint3 = new THREE.Mesh(checkpointGeometry, checkpointMaterial)
  checkpoint3.position.set(50, 0.25, 0)
  state.scene.add(checkpoint3)
  state.checkpoints.push(checkpoint3)

  // Checkpoint 4
  const checkpoint4 = new THREE.Mesh(checkpointGeometry, checkpointMaterial)
  checkpoint4.position.set(0, 0.25, -40)
  state.scene.add(checkpoint4)
  state.checkpoints.push(checkpoint4)
}

function createObstacles() {
  // Obstacle 1: Barrel
  const barrelGeometry = new THREE.CylinderGeometry(1, 1, 2, 16)
  const barrelMaterial = new THREE.MeshStandardMaterial({ color: 0xffa500 })
  const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial)
  barrel.position.set(-20, 1, 20)
  barrel.castShadow = true
  barrel.receiveShadow = true
  state.scene.add(barrel)

  // Obstacle 2: Rock
  const rockGeometry = new THREE.SphereGeometry(2, 16, 16)
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x8b4513 })
  const rock = new THREE.Mesh(rockGeometry, rockMaterial)
  rock.position.set(20, 2, -20)
  rock.castShadow = true
  rock.receiveShadow = true
  state.scene.add(rock)

  // Obstacle 3: Cone
  const coneGeometry = new THREE.ConeGeometry(2, 5, 16)
  const coneMaterial = new THREE.MeshStandardMaterial({ color: 0xffff00 })
  const cone = new THREE.Mesh(coneGeometry, coneMaterial)
  cone.position.set(-30, 2.5, -30)
  cone.rotation.x = Math.PI
  cone.castShadow = true
  cone.receiveShadow = true
  state.scene.add(cone)
}

function setupCamera() {
  state.camera.position.set(-50, 15, 20)
  state.camera.lookAt(state.car.position)
}

function setupControls() {
  // Keyboard controls
  document.addEventListener('keydown', (event) => {
    switch (event.code) {
      case 'KeyZ':
      case 'ArrowUp':
        state.controls.forward = true
        break
      case 'KeyS':
      case 'ArrowDown':
        state.controls.backward = true
        break
      case 'KeyQ':
      case 'ArrowLeft':
        state.controls.left = true
        break
      case 'KeyD':
      case 'ArrowRight':
        state.controls.right = true
        break
      case 'KeyR':
        restartRace()
        break
    }
  })

  document.addEventListener('keyup', (event) => {
    switch (event.code) {
      case 'KeyZ':
      case 'ArrowUp':
        state.controls.forward = false
        break
      case 'KeyS':
      case 'ArrowDown':
        state.controls.backward = false
        break
      case 'KeyQ':
      case 'ArrowLeft':
        state.controls.left = false
        break
      case 'KeyD':
      case 'ArrowRight':
        state.controls.right = false
        break
    }
  })

  // Restart button
  state.restartButton.addEventListener('click', restartRace)
}

function setupHUD() {
  // HUD is already set up in HTML
}

function startRace() {
  state.currentLap = 1
  state.nextCheckpointIndex = 0
  state.lapTimer = 0
  state.lapTimes = []
  state.totalTime = 0
  state.isRaceComplete = false
  state.raceStartTime = Date.now()
  state.car.position.set(-50, 1, 0)
  state.car.rotation.y = Math.PI
  state.carSpeed = 0

  state.hudElements.lapDisplay.textContent = `Lap ${state.currentLap} / ${state.totalLaps}`
  state.hudElements.timerDisplay.textContent = '00:00.000'
  state.hudElements.speedDisplay.textContent = 'Speed: 0 km/h'
  state.hudElements.raceComplete.style.display = 'none'
}

function restartRace() {
  startRace()
}

function update() {
  const delta = state.clock.getDelta()

  if (state.isRaceComplete) {
    return
  }

  // Update car movement
  if (state.controls.forward) {
    state.carSpeed += state.carAcceleration
  }

  if (state.controls.backward) {
    state.carSpeed -= state.carAcceleration
  }

  // Apply drag
  state.carSpeed *= state.carDrag

  // Limit speed
  if (state.carSpeed > state.carMaxSpeed) {
    state.carSpeed = state.carMaxpeed
  }

  if (state.carSpeed < -state.carMaxSpeed / 2) {
    state.carSpeed = -state.carMaxSpeed / 2
  }

  // Apply steering
  if (state.controls.left || state.controls.right) {
    const turnDirection = state.controls.left ? 1 : -1
    const turnSpeed = state.carRotationSpeed * (1 - Math.abs(state.carSpeed) / state.carMaxSpeed)
    state.car.rotation.y += turnDirection * turnSpeed * delta * 10
  }

  // Move car
  if (Math.abs(state.carSpeed) > 0.1) {
    const moveDistance = state.carSpeed * delta * 10
    const moveDirection = new THREE.Vector3()
    state.car.getWorldDirection(moveDirection)
    moveDirection.y = 0
    moveDirection.normalize()
    state.car.position.addScaledVector(moveDirection, moveDistance)
  }

  // Update camera
  const cameraOffset = new THREE.Vector3(0, 10, -15)
  cameraOffset.applyQuaternion(state.car.quaternion)
  state.camera.position.copy(state.car.position).add(cameraOffset)
  state.camera.lookAt(state.car.position)

  // Update HUD
  state.hudElements.speedDisplay.textContent = `Speed: ${Math.round(Math.abs(state.carSpeed) * 10)} km/h`

  // Update timer
  if (state.raceStartTime) {
    const currentTime = Date.now()
    state.totalTime = currentTime - state.raceStartTime
    const minutes = Math.floor(state.totalTime / 60000)
    const seconds = Math.floor((state.totalTime % 60000) / 1000)
    const milliseconds = state.totalTime % 1000
    state.hudElements.timerDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(3, '0')}`
  }

  // Check for checkpoint collisions
  for (let i = 0; i < state.checkpoints.length; i++) {
    const checkpoint = state.checkpoints[i]
    if (checkpoint.position.distanceTo(state.car.position) < 5) {
      if (i === state.nextCheckpointIndex) {
        state.checkpointIndices.push(i)
        state.nextCheckpointIndex = (i + 1) % state.checkpoints.length

        if (i === state.checkpoints.length - 1) {
          // Completed a lap
          state.currentLap++
          state.hudElements.lapDisplay.textContent = `Lap ${state.currentLap} / ${state.totalLaps}`

          if (state.currentLap > state.totalLaps) {
            // Race complete
            state.isRaceComplete = true
            state.hudElements.raceComplete.style.display = 'block'
            state.hudElements.finalTime.textContent = state.hudElements.timerDisplay.textContent
          }
        }
      }
    }
  }

  // Check for obstacle collisions
  const obstacles = state.scene.children.filter((child) => 
    child instanceof THREE.Mesh && 
    child !== state.car && 
    child !== state.car.children[0] &&
    child !== state.car.children[1] &&
    child !== state.car.children[2] &&
    child !== state.car.children[3]
  )

  obstacles.forEach((obstacle) => {
    if (obstacle.position.distanceTo(state.car.position) < 5) {
      // Slow down on collision
      state.carSpeed *= 0.5
    }
  })
}

function animate() {
  requestAnimationFrame(animate)
  update()
  state.renderer.render(state.scene, state.camera)
}

// Handle window resize
window.addEventListener('resize', () => {
  state.camera.aspect = window.innerWidth / window.innerHeight
  state.camera.updateProjectionMatrix()
  state.renderer.setSize(window.innerWidth, window.innerHeight)
})

// Start the game
init()
