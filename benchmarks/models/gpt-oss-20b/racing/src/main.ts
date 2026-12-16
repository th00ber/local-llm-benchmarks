import * as THREE from 'three';

// ----- Configuration -----
const TRACK_RADIUS = 20;
const TRACK_WIDTH = 2; // half width on each side
const TRACK_INNER_RADIUS = TRACK_RADIUS - TRACK_WIDTH / 2;
const TRACK_OUTER_RADIUS = TRACK_RADIUS + TRACK_WIDTH / 2;
const MAX_SPEED = 30; // units per second
const ACCELERATION = 20; // units per second^2
const BRAKE_DECELERATION = 30;
const REVERSE_ACCEL = 10;
const FRICTION = 5; // per second
const STEER_SPEED = Math.PI; // radians per second
const OBSTACLE_SIZE = 2;
const CHECKPOINT_RADIUS = 1.5;
const FINISH_LINE_ANGLE = 0; // radians
const FINISH_LINE_THRESHOLD = 0.5; // radians
const CHECKPOINT_THRESHOLD = 2;
const NUM_LAPS = 3;

// ----- State -----
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let renderer: THREE.WebGLRenderer;
let car: THREE.Mesh;
let carVelocity = new THREE.Vector3(0, 0, 0);
let carAngle = 0; // heading in radians, 0 points along +Z
let prevAngle = 0;
let obstacles: THREE.Mesh[] = [];
let checkpoints: THREE.Vector3[] = [];
let checkpointIndex = 0;
let lap = 1;
let raceStartTime = performance.now();
let raceElapsed = 0;
let raceComplete = false;
let keys: { [key: string]: boolean } = {};
let hud: HTMLElement;
let carBox = new THREE.Box3();
let obstacleBoxes: THREE.Box3[] = [];
let finishLineCrossed = false;

// ----- Utility Functions -----
function createTrack(): THREE.Mesh {
  const geometry = new THREE.RingGeometry(TRACK_INNER_RADIUS, TRACK_OUTER_RADIUS, 64, 1, 0, Math.PI * 2);
  const material = new THREE.MeshStandardMaterial({ color: 0x444444 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

function createGround(): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(200, 200, 1, 1);
  const material = new THREE.MeshStandardMaterial({ color: 0x222222 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function createCar(): THREE.Mesh {
  const bodyGeom = new THREE.BoxGeometry(2, 1, 4);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xff0000 });
  const body = new THREE.Mesh(bodyGeom, bodyMat);

  const wheelGeom = new THREE.CylinderGeometry(0.4, 0.4, 0.5, 16);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
  const wheelPositions = [
    [-0.8, -0.5, -1.5],
    [0.8, -0.5, -1.5],
    [-0.8, -0.5, 1.5],
    [0.8, -0.5, 1.5],
  ];
  wheelPositions.forEach((pos) => {
    const wheel = new THREE.Mesh(wheelGeom, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(...pos);
    body.add(wheel);
  });

  const car = new THREE.Mesh(body.geometry, body.material);
  car.add(body);
  return car;
}

function createObstacles(): THREE.Mesh[] {
  const obs: THREE.Mesh[] = [];
  const positions = [45, 135, 225, 315];
  positions.forEach((angleDeg) => {
    const angleRad = (angleDeg * Math.PI) / 180;
    const x = TRACK_RADIUS * Math.cos(angleRad);
    const z = TRACK_RADIUS * Math.sin(angleRad);
    const geom = new THREE.BoxGeometry(OBSTACLE_SIZE, OBSTACLE_SIZE, OBSTACLE_SIZE);
    const mat = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, OBSTACLE_SIZE / 2, z);
    obs.push(mesh);
  });
  return obs;
}

function createCheckpoints(): THREE.Vector3[] {
  const cp: THREE.Vector3[] = [];
  const angles = [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2];
  angles.forEach((angle) => {
    const x = TRACK_RADIUS * Math.cos(angle);
    const z = TRACK_RADIUS * Math.sin(angle);
    cp.push(new THREE.Vector3(x, 0.1, z));
  });
  return cp;
}

function init() {
  // Scene
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb); // sky blue

  // Camera
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);

  // Renderer
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.body.appendChild(renderer.domElement);

  // Lights
  const ambient = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
  dirLight.position.set(10, 20, 10);
  scene.add(dirLight);

  // Ground
  const ground = createGround();
  scene.add(ground);

  // Track
  const track = createTrack();
  scene.add(track);

  // Car
  car = createCar();
  car.position.set(0, 0.5, TRACK_RADIUS - 1);
  scene.add(car);

  // Obstacles
  obstacles = createObstacles();
  obstacles.forEach((o) => scene.add(o));

  // Checkpoints
  checkpoints = createCheckpoints();

  // HUD
  hud = document.getElementById('hud') as HTMLElement;
  updateHUD();

  // Event Listeners
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', onResize);

  // Initial camera position
  updateCamera();

  // Start loop
  requestAnimationFrame(animate);
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function onKeyDown(e: KeyboardEvent) {
  keys[e.key.toLowerCase()] = true;
  if (e.key.toLowerCase() === 'r') {
    resetRace();
  }
}

function onKeyUp(e: KeyboardEvent) {
  keys[e.key.toLowerCase()] = false;
}

function resetRace() {
  // Reset car
  car.position.set(0, 0.5, TRACK_RADIUS - 1);
  carVelocity.set(0, 0, 0);
  carAngle = 0;
  prevAngle = 0;
  // Reset checkpoints
  checkpointIndex = 0;
  // Reset lap
  lap = 1;
  raceStartTime = performance.now();
  raceElapsed = 0;
  raceComplete = false;
  finishLineCrossed = false;
  updateHUD();
}

function updateCamera() {
  const offsetBehind = 5;
  const offsetAbove = 3;
  const camX = car.position.x - Math.sin(carAngle) * offsetBehind;
  const camZ = car.position.z - Math.cos(carAngle) * offsetBehind;
  camera.position.set(camX, car.position.y + offsetAbove, camZ);
  camera.lookAt(car.position.x, car.position.y, car.position.z);
}

function updateHUD() {
  const speed = carVelocity.length().toFixed(1);
  const time = (performance.now() - raceStartTime) / 1000;
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  const ms = Math.floor((time - Math.floor(time)) * 1000);
  const timeStr = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
  const instructions = `Controls: ↑/↓ accelerate/brake, ←/→ steer, R restart`;
  hud.innerHTML = `<div>3D Arcade Racing</div>
  <div>Lap: ${lap} / ${NUM_LAPS}</div>
  <div>Time: ${timeStr}</div>
  <div>Speed: ${speed} u/s</div>
  <div>${instructions}</div>
  ${raceComplete ? `<div>Race Complete! Final Time: ${timeStr}</div>` : ''}
  <button id="restartBtn">Restart</button>`;
  const restartBtn = document.getElementById('restartBtn');
  restartBtn?.addEventListener('click', resetRace);
}

function animate() {
  const now = performance.now();
  const delta = (now - (now - 16)) / 1000; // approximate 60fps

  if (!raceComplete) {
    // Update car physics
    const dir = new THREE.Vector3(Math.sin(carAngle), 0, Math.cos(carAngle));
    if (keys['arrowup'] || keys['w']) {
      carVelocity.add(dir.clone().multiplyScalar(ACCELERATION * delta));
    }
    if (keys['arrowdown'] || keys['s']) {
      carVelocity.add(dir.clone().multiplyScalar(-BRAKE_DECELERATION * delta));
    }
    // Reverse when nearly stopped
    if (keys['arrowdown'] || keys['s']) {
      if (carVelocity.length() < 0.1) {
        carVelocity.add(dir.clone().multiplyScalar(REVERSE_ACCEL * delta));
      }
    }
    // Steering
    if (keys['arrowleft'] || keys['a']) {
      carAngle -= STEER_SPEED * delta;
    }
    if (keys['arrowright'] || keys['d']) {
      carAngle += STEER_SPEED * delta;
    }
    // Friction
    const speed = carVelocity.length();
    if (speed > 0) {
      const frictionForce = Math.min(speed, FRICTION * delta);
      carVelocity.addScaledVector(carVelocity.clone().normalize(), -frictionForce);
    }
    // Clamp speed
    if (carVelocity.length() > MAX_SPEED) {
      carVelocity.setLength(MAX_SPEED);
    }
    // Update position
    car.position.add(carVelocity.clone().multiplyScalar(delta));
    // Update car rotation
    car.rotation.y = carAngle;

    // Collision with track boundaries
    const distFromCenter = Math.sqrt(car.position.x ** 2 + car.position.z ** 2);
    if (distFromCenter < TRACK_INNER_RADIUS || distFromCenter > TRACK_OUTER_RADIUS) {
      // Simple penalty: reduce speed
      carVelocity.multiplyScalar(0.5);
    }

    // Collision with obstacles
    carBox.setFromObject(car);
    obstacles.forEach((obs, idx) => {
      if (carBox.intersectsBox(obstacleBoxes[idx])) {
        carVelocity.multiplyScalar(0.5);
      }
    });

    // Checkpoint logic
    const currentCheckpoint = checkpoints[checkpointIndex];
    if (currentCheckpoint) {
      const distToCheckpoint = car.position.distanceTo(currentCheckpoint);
      if (distToCheckpoint < CHECKPOINT_THRESHOLD) {
        checkpointIndex++;
        if (checkpointIndex >= checkpoints.length) {
          // Completed all checkpoints, now check finish line
          if (!finishLineCrossed) {
            finishLineCrossed = true;
          }
        }
      }
    }

    // Finish line crossing detection
    const angle = Math.atan2(car.position.x, car.position.z);
    if (!finishLineCrossed && angle < 0.1 && prevAngle > Math.PI * 1.5) {
      // Crossed finish line
      if (checkpointIndex >= checkpoints.length) {
        lap++;
        if (lap > NUM_LAPS) {
          raceComplete = true;
        }
        checkpointIndex = 0;
        finishLineCrossed = false;
      }
    }
    prevAngle = angle;

    // Update camera
    updateCamera();

    // Update HUD
    updateHUD();
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

// Initialize obstacle boxes
obstacleBoxes = obstacles.map((o) => {
  const box = new THREE.Box3();
  box.setFromObject(o);
  return box;
});

// Start
init();
