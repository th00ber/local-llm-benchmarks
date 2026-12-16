import * as THREE from 'three';
import { Car } from './car';
import { Track } from './track';
import { HUD } from './hud';
export class Game {
    constructor() {
        Object.defineProperty(this, "scene", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "camera", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "renderer", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "clock", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new THREE.Clock()
        });
        Object.defineProperty(this, "track", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "car", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "hud", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "animationId", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "lastTime", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "animate", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: () => {
                this.animationId = requestAnimationFrame(this.animate);
                const delta = Math.min(this.clock.getDelta(), 0.1);
                this.car.update(delta, this.track);
                this.hud.update();
                const time = performance.now();
                if (time - this.lastTime > 16) {
                    this.lastTime = time;
                }
                this.camera.position.lerp(new THREE.Vector3(this.car.mesh.position.x - Math.sin(this.car.rotation.y) * 12, this.car.mesh.position.y + 8, this.car.mesh.position.z - Math.cos(this.car.rotation.y) * 12), 0.1);
                this.camera.lookAt(this.car.mesh.position.x, this.car.mesh.position.y + 2, this.car.mesh.position.z);
                this.renderer.render(this.scene, this.camera);
            }
        });
    }
    init() {
        this.setupScene();
        this.setupLights();
        this.track = new Track(this.scene);
        this.car = new Car(this.scene, this.track);
        this.hud = new HUD(this.car);
        this.animate();
        window.addEventListener('keydown', (e) => this.handleKey(e));
    }
    setupScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0a1a);
        this.scene.fog = new THREE.Fog(0x0a0a1a, 100, 500);
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        document.body.appendChild(this.renderer.domElement);
    }
    setupLights() {
        const ambient = new THREE.AmbientLight(0x404080, 0.3);
        this.scene.add(ambient);
        const sun = new THREE.DirectionalLight(0xffaa66, 0.8);
        sun.position.set(50, 100, 50);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 2048;
        sun.shadow.mapSize.height = 2048;
        sun.shadow.camera.near = 0.5;
        sun.shadow.camera.far = 500;
        this.scene.add(sun);
        const neon1 = new THREE.PointLight(0x00ffff, 2, 200);
        neon1.position.set(0, 20, 0);
        this.scene.add(neon1);
        const neon2 = new THREE.PointLight(0xff00ff, 2, 200);
        neon2.position.set(50, 20, 50);
        this.scene.add(neon2);
        const neon3 = new THREE.PointLight(0x00ff00, 2, 200);
        neon3.position.set(-50, 20, -50);
        this.scene.add(neon3);
    }
    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    handleKey(e) {
        if (e.key.toLowerCase() === 'r') {
            this.car.restart(this.track);
        }
    }
    destroy() {
        if (this.animationId)
            cancelAnimationFrame(this.animationId);
    }
}
