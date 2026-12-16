import { expect } from 'vitest'
import * as THREE from 'three'

// Extend expect for Three.js objects
expect.extend({
  toBeCloseToVector3(received: THREE.Vector3, expected: THREE.Vector3, precision: number) {
    const pass = 
      Math.abs(received.x - expected.x) < precision &&
      Math.abs(received.y - expected.y) < precision &&
      Math.abs(received.z - expected.z) < precision

    if (pass) {
      return {
        message: () => `expected ${received} not to be close to ${expected}`,
        pass: true,
      }
    } else {
      return {
        message: () => `expected ${received} to be close to ${expected}`,
        pass: false,
      }
    }
  },
})
