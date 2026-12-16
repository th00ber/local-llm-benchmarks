/**
 * Third-person chase camera with smoothing.
 */

import * as THREE from "three";
import type { CarState } from "./physics";

export interface ChaseCamera {
  camera: THREE.PerspectiveCamera;
  update: (car: CarState, dt: number) => void;
}

const CAM_DIST = 11;
const CAM_HEIGHT = 4.2;
const LOOK_AHEAD = 14;
const smoothing = 6; // higher = snappier

export function createChaseCamera(fov: number, aspect: number): ChaseCamera {
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.5, 1500);
  const target = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  let first = true;

  function update(car: CarState, dt: number): void {
    const fx = Math.cos(car.heading);
    const fy = Math.sin(car.heading);
    target.set(car.x - fx * CAM_DIST, CAM_HEIGHT, car.y - fy * CAM_DIST);
    if (first) {
      camera.position.copy(target);
      first = false;
    } else {
      const k = 1 - Math.exp(-smoothing * dt);
      camera.position.lerp(target, k);
    }
    lookAt.set(car.x + fx * LOOK_AHEAD, 1.6, car.y + fy * LOOK_AHEAD);
    camera.lookAt(lookAt);
  }

  return { camera, update };
}

export function resizeChaseCamera(camera: THREE.PerspectiveCamera, width: number, height: number): void {
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
