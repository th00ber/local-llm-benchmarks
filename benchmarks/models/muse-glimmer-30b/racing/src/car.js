import * as THREE from 'three';
export class Car {
    constructor(scene, track) {
        Object.defineProperty(this, "scene", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "mesh", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "track", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "velocity", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new THREE.Vector3()
        });
        Object.defineProperty(this, "speed", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "rotation", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: { y: 0 }
        });
        Object.defineProperty(this, "acceleration", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "steering", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "maxSpeed", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 50
        });
        Object.defineProperty(this, "accelerationRate", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 30
        });
        Object.defineProperty(this, "brakeRate", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 40
        });
        Object.defineProperty(this, "drag", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0.95
        });
        Object.defineProperty(this, "turnRate", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 2.5
        });
        Object.defineProperty(this, "keys", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new Set()
        });
        Object.defineProperty(this, "lap", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 1
        });
        Object.defineProperty(this, "totalLaps", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 3
        });
        Object.defineProperty(this, "raceTime", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "raceStarted", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: false
        });
        Object.defineProperty(this, "raceComplete", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: false
        });
        Object.defineProperty(this, "checkpointIndex", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        this.scene = scene;
        this.track = track;
        this.createCar();
        this.setupControls();
        this.reset();
    }
    createCar() {
        const group = new THREE.Group();
        // Car body
        const bodyGeo = new THREE.BoxGeometry(1.8, 0.8, 3.5);
        const bodyMat = new THREE.MeshLambertMaterial({ color: 0x00ffff });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.4;
        body.castShadow = true;
        group.add(body);
        // Cabin
        const cabinGeo = new THREE.BoxGeometry(1.4, 0.6, 1.8);
        const cabinMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
        const cabin = new THREE.Mesh(cabinGeo, cabinMat);
        cabin.position.set(0, 0.8, -0.2);
        cabin.castShadow = true;
        group.add(cabin);
        // Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12);
        const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
        const wheelPositions = [
            [-0.9, 0.2, 1.2],
            [0.9, 0.2, 1.2],
            [-0.9, 0.2, -1.2],
            [0.9, 0.2, -1.2],
        ];
        wheelPositions.forEach(pos => {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.position.set(...pos);
            wheel.rotation.z = Math.PI / 2;
            wheel.castShadow = true;
            group.add(wheel);
        });
        // Lights
        const lightGeo = new THREE.BoxGeometry(0.3, 0.2, 0.4);
        const lightMat = new THREE.MeshLambertMaterial({ color: 0xffff00 });
        const frontLight = new THREE.Mesh(lightGeo, lightMat);
        frontLight.position.set(0, 0.3, 1.8);
        group.add(frontLight);
        group.position.copy(this.track.startPosition);
        group.rotation.y = this.track.startRotation;
        this.mesh = group;
        this.scene.add(group);
    }
    setupControls() {
        window.addEventListener('keydown', (e) => {
            this.keys.add(e.key.toLowerCase());
        });
        window.addEventListener('keyup', (e) => {
            this.keys.delete(e.key.toLowerCase());
        });
    }
    update(delta, track) {
        if (this.raceComplete)
            return;
        this.raceTime += delta;
        if (!this.raceStarted) {
            this.raceStarted = true;
        }
        // Input handling
        const accelerate = this.keys.has('z') || this.keys.has('arrowup');
        const brake = this.keys.has('s') || this.keys.has('arrowdown');
        const steerLeft = this.keys.has('q') || this.keys.has('arrowleft');
        const steerRight = this.keys.has('d') || this.keys.has('arrowright');
        // Acceleration
        if (accelerate) {
            this.acceleration = this.accelerationRate;
        }
        else if (brake) {
            this.acceleration = -this.brakeRate;
        }
        else {
            this.acceleration = 0;
        }
        // Steering
        this.steering = 0;
        if (steerLeft)
            this.steering = -1;
        if (steerRight)
            this.steering = 1;
        // Update speed
        this.speed += this.acceleration * delta;
        this.speed *= this.drag;
        // Reverse when nearly stopped
        if (Math.abs(this.speed) < 0.5 && brake) {
            this.speed = -this.speed * 0.5;
        }
        // Speed limit
        this.speed = Math.max(-this.maxSpeed * 0.5, Math.min(this.maxSpeed, this.speed));
        // Update rotation based on steering and speed
        const turnAmount = this.steering * this.turnRate * delta * (Math.abs(this.speed) / this.maxSpeed + 0.3);
        this.rotation.y += turnAmount;
        this.mesh.rotation.y = this.rotation.y;
        // Move car
        const moveX = -Math.sin(this.rotation.y) * this.speed * delta;
        const moveZ = -Math.cos(this.rotation.y) * this.speed * delta;
        const newPos = new THREE.Vector3(this.mesh.position.x + moveX, this.mesh.position.y, this.mesh.position.z + moveZ);
        // Collision with track boundaries
        if (track.checkCollision(newPos)) {
            this.speed *= 0.7;
            this.raceTime += 0.5; // Penalty
        }
        else {
            this.mesh.position.copy(newPos);
        }
        // Obstacle collision
        const obstacle = track.checkObstacleCollision(this.mesh.position);
        if (obstacle) {
            this.speed *= 0.5;
            this.raceTime += 1.0; // Penalty
        }
        // Checkpoint detection
        this.checkCheckpoints();
        // Update car visual
        this.mesh.position.y = 0.5 + Math.sin(this.raceTime * 20) * 0.02;
    }
    checkCheckpoints() {
        const carPos = this.mesh.position.clone();
        carPos.y = 0;
        for (let i = 0; i < this.track.checkpoints.length; i++) {
            const cp = this.track.checkpoints[i];
            const dist = carPos.distanceTo(cp.position.clone().setY(0));
            if (dist < 5) {
                // Check if approaching from correct direction
                const toCar = carPos.clone().sub(cp.position).normalize();
                const dot = toCar.dot(cp.normal);
                if (dot < 0.3) { // Approaching from correct side
                    if (i === this.checkpointIndex) {
                        cp.passed = true;
                        const mat = cp.mesh.material;
                        if (Array.isArray(mat)) {
                            mat.forEach(m => m.color.set(0x00ff00));
                        }
                        else {
                            mat.color.set(0x00ff00);
                        }
                        this.checkpointIndex = (i + 1) % this.track.checkpoints.length;
                        // Lap completion
                        if (i === 0 && this.checkpointIndex === 0) {
                            this.lap++;
                            if (this.lap > this.totalLaps) {
                                this.raceComplete = true;
                            }
                        }
                    }
                }
            }
        }
    }
    restart(track) {
        this.reset();
        this.mesh.position.copy(track.startPosition);
        this.mesh.rotation.y = track.startRotation;
        this.rotation.y = track.startRotation;
        this.speed = 0;
        this.velocity.set(0, 0, 0);
        // Reset checkpoints
        this.track.checkpoints.forEach((cp, i) => {
            cp.passed = false;
            const color = i === 0 ? 0x00ff00 : 0x00ffff;
            const mat = cp.mesh.material;
            if (Array.isArray(mat)) {
                mat.forEach(m => m.color.set(color));
            }
            else {
                mat.color.set(color);
            }
        });
        this.checkpointIndex = 0;
        this.lap = 1;
        this.raceTime = 0;
        this.raceStarted = false;
        this.raceComplete = false;
    }
    reset() {
        this.speed = 0;
        this.acceleration = 0;
        this.steering = 0;
    }
    getLap() {
        return this.lap;
    }
    getRaceTime() {
        return this.raceTime;
    }
    getSpeed() {
        return Math.abs(this.speed);
    }
    isRaceComplete() {
        return this.raceComplete;
    }
    getFinalTime() {
        return this.raceTime;
    }
}
