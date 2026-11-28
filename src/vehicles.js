import * as THREE from 'three';
import { resolveCircleCollisions } from './world.js';
import { sound } from './audio.js';

function createWheel(radius = 0.42, width = 0.3) {
  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 14),
    new THREE.MeshLambertMaterial({ color: 0x111827 })
  );
  wheel.rotation.z = Math.PI / 2;
  wheel.castShadow = true;
  return wheel;
}

export function buildVehicleMesh(type, customColor = null) {
  const group = new THREE.Group();

  if (type === 'auto') {
    // Classic Indian Auto-Rickshaw (Green & Yellow)
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.8, 2.7),
      new THREE.MeshLambertMaterial({ color: 0x15803d })
    );
    lower.position.y = 0.7;
    lower.castShadow = true;
    group.add(lower);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.9, 2.3),
      new THREE.MeshLambertMaterial({ color: 0xfacc15 })
    );
    canopy.position.set(0, 1.55, -0.15);
    canopy.castShadow = true;
    group.add(canopy);

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.65, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd })
    );
    windshield.position.set(0, 1.45, 1.02);
    group.add(windshield);

    // 3 Wheels
    const fw = createWheel(0.36, 0.25);
    fw.position.set(0, 0.36, 1.05);
    group.add(fw);

    const bl = createWheel(0.38, 0.25);
    bl.position.set(-0.85, 0.38, -0.85);
    group.add(bl);

    const br = createWheel(0.38, 0.25);
    br.position.set(0.85, 0.38, -0.85);
    group.add(br);
  } else if (type === 'suv') {
    // Desi SUV (Thar / Scorpio style)
    const bodyColor = customColor || 0xb91c1c;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.95, 4.1),
      new THREE.MeshLambertMaterial({ color: bodyColor })
    );
    body.position.y = 0.85;
    body.castShadow = true;
    group.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.85, 2.6),
      new THREE.MeshLambertMaterial({ color: 0x1f2937 })
    );
    cabin.position.set(0, 1.7, -0.35);
    cabin.castShadow = true;
    group.add(cabin);

    // Spare wheel on back
    const spare = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12),
      new THREE.MeshLambertMaterial({ color: 0x111827 })
    );
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.15, -2.15);
    group.add(spare);

    [
      [-1.05, 0.48, 1.3],
      [1.05, 0.48, 1.3],
      [-1.05, 0.48, -1.3],
      [1.05, 0.48, -1.3],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.48, 0.34);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else if (type === 'police') {
    // Indian Police Jeep
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.9, 4.0),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    body.position.y = 0.82;
    body.castShadow = true;
    group.add(body);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.08, 0.28, 3.95),
      new THREE.MeshLambertMaterial({ color: 0x1d4ed8 })
    );
    stripe.position.y = 0.85;
    group.add(stripe);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.8, 2.3),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    cabin.position.set(0, 1.62, -0.25);
    cabin.castShadow = true;
    group.add(cabin);

    // Siren lightbar
    const redLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.3),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    redLight.position.set(-0.3, 2.12, -0.1);
    redLight.name = 'sirenRed';
    group.add(redLight);

    const blueLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.3),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
    );
    blueLight.position.set(0.3, 2.12, -0.1);
    blueLight.name = 'sirenBlue';
    group.add(blueLight);

    [
      [-1.02, 0.45, 1.25],
      [1.02, 0.45, 1.25],
      [-1.02, 0.45, -1.25],
      [1.02, 0.45, -1.25],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.45, 0.32);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else {
    // City Sedan Car
    const bodyColor = customColor || 0x2563eb;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.72, 3.9),
      new THREE.MeshLambertMaterial({ color: bodyColor })
    );
    body.position.y = 0.7;
    body.castShadow = true;
    group.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.65, 2.1),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
    );
    cabin.position.set(0, 1.35, -0.15);
    cabin.castShadow = true;
    group.add(cabin);

    [
      [-0.98, 0.4, 1.2],
      [0.98, 0.4, 1.2],
      [-0.98, 0.4, -1.2],
      [0.98, 0.4, -1.2],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.4, 0.28);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  }

  return group;
}

const VEHICLE_SPECS = {
  auto: { label: 'ऑटो-रिक्शा (Auto)', maxSpeed: 28, accel: 22, turnSpeed: 2.6, radius: 1.4 },
  car: { label: 'सिटी सेडान (Car)', maxSpeed: 38, accel: 26, turnSpeed: 2.3, radius: 1.7 },
  suv: { label: 'देसी थार SUV', maxSpeed: 42, accel: 28, turnSpeed: 2.1, radius: 1.8 },
  police: { label: 'पुलिस जीप (Police)', maxSpeed: 44, accel: 30, turnSpeed: 2.3, radius: 1.8 },
};

export class Vehicle {
  constructor(scene, type, x, z, rotY = 0, customColor = null) {
    this.type = type;
    this.spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.car;
    this.mesh = buildVehicleMesh(type, customColor);
    this.mesh.position.set(x, 0, z);
    this.mesh.rotation.y = rotY;
    scene.add(this.mesh);

    this.speed = 0;
    this.driver = null; // 'player' or null
  }

  updatePlayerDrive(dt, keys, colliders) {
    let throttle = 0;
    let steer = 0;
    if (keys['KeyW'] || keys['ArrowUp']) throttle += 1;
    if (keys['KeyS'] || keys['ArrowDown']) throttle -= 1;
    if (keys['KeyA'] || keys['ArrowLeft']) steer += 1;
    if (keys['KeyD'] || keys['ArrowRight']) steer -= 1;

    const boost = keys['ShiftLeft'] || keys['ShiftRight'] ? 1.35 : 1.0;
    const handbrake = keys['Space'];

    if (handbrake) {
      this.speed *= Math.pow(0.05, dt);
    } else if (throttle !== 0) {
      this.speed += throttle * this.spec.accel * boost * dt;
    } else {
      // Natural friction
      this.speed *= Math.pow(0.25, dt);
      if (Math.abs(this.speed) < 0.1) this.speed = 0;
    }

    const maxSpd = this.spec.maxSpeed * boost;
    this.speed = THREE.MathUtils.clamp(this.speed, -14, maxSpd);

    // Steering scales with movement
    if (Math.abs(this.speed) > 0.5) {
      const dirSign = this.speed >= 0 ? 1 : -1;
      const steerFactor = Math.min(1, Math.abs(this.speed) / 10);
      this.mesh.rotation.y += steer * this.spec.turnSpeed * steerFactor * dirSign * dt;
    }

    const dirX = Math.sin(this.mesh.rotation.y);
    const dirZ = Math.cos(this.mesh.rotation.y);
    const nx = this.mesh.position.x + dirX * this.speed * dt;
    const nz = this.mesh.position.z + dirZ * this.speed * dt;

    const res = resolveCircleCollisions(nx, nz, this.spec.radius, colliders);
    this.mesh.position.x = res.x;
    this.mesh.position.z = res.z;

    if (res.hit && Math.abs(this.speed) > 8) {
      this.speed *= -0.35;
      sound.playBump();
    }
  }
}

export function spawnParkedVehicles(scene) {
  return [
    new Vehicle(scene, 'auto', -6, 18, 0),
    new Vehicle(scene, 'suv', 8, 18, Math.PI / 2, 0xb91c1c),
    new Vehicle(scene, 'car', -24, -14, Math.PI, 0x2563eb),
    new Vehicle(scene, 'auto', 26, -14, -Math.PI / 2),
    new Vehicle(scene, 'police', -28, 14, 0),
    new Vehicle(scene, 'suv', 32, 14, Math.PI, 0x111827),
  ];
}
