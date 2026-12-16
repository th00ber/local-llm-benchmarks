import * as THREE from 'three';
export class Track {
    constructor(scene) {
        Object.defineProperty(this, "scene", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "trackMesh", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "barriers", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "checkpoints", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: []
        });
        Object.defineProperty(this, "obstacles", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: []
        });
        Object.defineProperty(this, "startPosition", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new THREE.Vector3(80, 0.5, 0)
        });
        Object.defineProperty(this, "startRotation", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: -Math.PI / 2
        });
        this.scene = scene;
        this.barriers = new THREE.Group();
        this.createTrack();
        this.createEnvironment();
        this.createCheckpoints();
        this.createObstacles();
    }
    createTrack() {
        const trackGroup = new THREE.Group();
        // Create oval track using extruded shape
        const shape = new THREE.Shape();
        const radius = 80;
        const width = 12;
        // Neon glow effect
        const neonMaterial = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.3
        });
        // Outer oval
        shape.absarc(0, 0, radius + width / 2, 0, Math.PI * 2, false);
        // Inner oval (hole)
        const holePath = new THREE.Path();
        holePath.absarc(0, 0, radius - width / 2, 0, Math.PI * 2, true);
        shape.holes.push(holePath);
        const extrudeSettings = {
            steps: 2,
            depth: 0.5,
            bevelEnabled: false
        };
        const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
        const material = new THREE.MeshLambertMaterial({ color: 0x333333 });
        const track = new THREE.Mesh(geometry, material);
        track.rotation.x = -Math.PI / 2;
        track.receiveShadow = true;
        trackGroup.add(track);
        // Track surface
        const surfaceShape = new THREE.Shape();
        surfaceShape.absarc(0, 0, radius, 0, Math.PI * 2, false);
        const innerPath = new THREE.Path();
        innerPath.absarc(0, 0, radius - width, 0, Math.PI * 2, true);
        surfaceShape.holes.push(innerPath);
        const surfaceGeom = new THREE.ExtrudeGeometry(surfaceShape, { steps: 1, depth: 0.3, bevelEnabled: false });
        const surfaceMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
        const surface = new THREE.Mesh(surfaceGeom, surfaceMat);
        surface.rotation.x = -Math.PI / 2;
        surface.position.y = 0.01;
        surface.receiveShadow = true;
        trackGroup.add(surface);
        // Neon edge glow
        const edgeGeom = new THREE.ExtrudeGeometry(surfaceShape, { steps: 1, depth: 0.1, bevelEnabled: false });
        const edgeMesh = new THREE.Mesh(edgeGeom, neonMaterial);
        edgeMesh.rotation.x = -Math.PI / 2;
        edgeMesh.position.y = 0.02;
        trackGroup.add(edgeMesh);
        // Add racing line markings
        this.addRacingLines(trackGroup, radius, width);
        this.scene.add(trackGroup);
        this.trackMesh = track;
    }
    addRacingLines(group, radius, width) {
        const lineMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
        // Center line
        for (let i = 0; i < 20; i++) {
            const angle = (i / 20) * Math.PI * 2;
            const x = Math.cos(angle) * (radius - width / 2);
            const z = Math.sin(angle) * (radius - width / 2);
            const line = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 0.3), lineMaterial);
            line.position.set(x, 0.15, z);
            line.rotation.y = angle + Math.PI / 2;
            group.add(line);
        }
    }
    createEnvironment() {
        // Dark ground
        const grassGeometry = new THREE.CircleGeometry(120, 64);
        const grassMaterial = new THREE.MeshLambertMaterial({ color: 0x1a1a2e });
        const grass = new THREE.Mesh(grassGeometry, grassMaterial);
        grass.rotation.x = -Math.PI / 2;
        grass.position.y = -0.1;
        grass.receiveShadow = true;
        this.scene.add(grass);
        // Barriers around track
        const barrierMaterial = new THREE.MeshLambertMaterial({ color: 0xff00ff });
        const barrierGeometry = new THREE.BoxGeometry(1, 2, 20);
        for (let i = 0; i < 32; i++) {
            const angle = (i / 32) * Math.PI * 2;
            const radius = 96;
            const barrier = new THREE.Mesh(barrierGeometry, barrierMaterial);
            barrier.position.set(Math.cos(angle) * radius, 1, Math.sin(angle) * radius);
            barrier.rotation.y = angle;
            barrier.castShadow = true;
            barrier.receiveShadow = true;
            this.barriers.add(barrier);
        }
        this.scene.add(this.barriers);
        // Decorative elements
        this.addDecorations();
    }
    addDecorations() {
        // Trees
        const trunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 4, 8);
        const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8b4513 });
        const leavesGeo = new THREE.ConeGeometry(3, 6, 8);
        const leavesMat = new THREE.MeshLambertMaterial({ color: 0x228b22 });
        for (let i = 0; i < 20; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 110 + Math.random() * 30;
            const trunk = new THREE.Mesh(trunkGeo, trunkMat);
            trunk.position.set(Math.cos(angle) * radius, 2, Math.sin(angle) * radius);
            trunk.castShadow = true;
            this.scene.add(trunk);
            const leaves = new THREE.Mesh(leavesGeo, leavesMat);
            leaves.position.set(Math.cos(angle) * radius, 6, Math.sin(angle) * radius);
            leaves.castShadow = true;
            this.scene.add(leaves);
        }
        // Signs
        const signGeo = new THREE.BoxGeometry(2, 1, 0.1);
        const signMat = new THREE.MeshLambertMaterial({ color: 0xffff00 });
        for (let i = 0; i < 4; i++) {
            const angle = (i / 4) * Math.PI * 2;
            const radius = 92;
            const sign = new THREE.Mesh(signGeo, signMat);
            sign.position.set(Math.cos(angle) * radius, 2, Math.sin(angle) * radius);
            sign.rotation.y = angle + Math.PI / 2;
            sign.castShadow = true;
            this.scene.add(sign);
        }
    }
    createCheckpoints() {
        const radius = 80;
        const checkpointsData = [
            { angle: 0, offset: 0 }, // Start/Finish
            { angle: Math.PI / 2, offset: 0 }, // 90°
            { angle: Math.PI, offset: 0 }, // 180°
            { angle: 3 * Math.PI / 2, offset: 0 }, // 270°
        ];
        checkpointsData.forEach((data, index) => {
            const pos = new THREE.Vector3(Math.cos(data.angle) * radius, 2, Math.sin(data.angle) * radius);
            const normal = new THREE.Vector3(Math.cos(data.angle), 0, Math.sin(data.angle));
            const geometry = new THREE.BoxGeometry(4, 4, 0.5);
            const material = new THREE.MeshLambertMaterial({
                color: index === 0 ? 0x00ff00 : 0x00ffff,
                transparent: true,
                opacity: 0.6
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.copy(pos);
            mesh.rotation.y = data.angle + Math.PI / 2;
            mesh.castShadow = true;
            this.scene.add(mesh);
            this.checkpoints.push({
                position: pos,
                normal,
                passed: false,
                mesh
            });
        });
    }
    createObstacles() {
        const obstacleMaterial = new THREE.MeshLambertMaterial({ color: 0xff8800 });
        // Three obstacles on track
        const positions = [
            { angle: Math.PI / 4, radius: 80 },
            { angle: Math.PI * 0.75, radius: 80 },
            { angle: Math.PI * 1.5, radius: 80 },
        ];
        positions.forEach(pos => {
            const x = Math.cos(pos.angle) * pos.radius;
            const z = Math.sin(pos.angle) * pos.radius;
            const obstacle = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 3), obstacleMaterial);
            obstacle.position.set(x, 1, z);
            obstacle.rotation.y = pos.angle + Math.PI / 4;
            obstacle.castShadow = true;
            obstacle.receiveShadow = true;
            this.scene.add(obstacle);
            this.obstacles.push(obstacle);
        });
    }
    checkCollision(position) {
        // Simple radial check for track boundaries
        const dist = Math.sqrt(position.x * position.x + position.z * position.z);
        return dist < 68 || dist > 92;
    }
    checkObstacleCollision(position) {
        for (const obstacle of this.obstacles) {
            const dist = position.distanceTo(obstacle.position);
            if (dist < 3)
                return obstacle;
        }
        return null;
    }
}
