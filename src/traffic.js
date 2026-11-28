import * as THREE from 'three';
import { buildVehicleMesh } from './vehicles.js';
import { CITY_BOUND, ROAD_COORDS, resolveCircleCollisions } from './world.js';
import { sound } from './audio.js';

export class TrafficManager {
  constructor(scene) {
    this.scene = scene;
    this.cars = [];
    this.policeCars = [];
    this.sirenFlash = 0;

    // Spawn 8 ambient traffic cars/autos on roads
    const configs = [
      { type: 'auto', axis: 'x', road: 0, dir: 1, pos: -45, col: null },
      { type: 'car', axis: 'x', road: 0, dir: -1, pos: 45, col: 0x10b981 },
      { type: 'auto', axis: 'z', road: 0, dir: 1, pos: -50, col: null },
      { type: 'suv', axis: 'z', road: 0, dir: -1, pos: 50, col: 0xf59e0b },
      { type: 'car', axis: 'x', road: -60, dir: 1, pos: -20, col: 0xec4899 },
      { type: 'auto', axis: 'x', road: 60, dir: -1, pos: 25, col: null },
      { type: 'car', axis: 'z', road: -60, dir: 1, pos: 15, col: 0x8b5cf6 },
      { type: 'suv', axis: 'z', road: 60, dir: -1, pos: -35, col: 0x06b6d4 },
    ];

    configs.forEach((cfg) => {
      const mesh = buildVehicleMesh(cfg.type, cfg.col);
      const laneOffset = cfg.dir * 3.2;
      if (cfg.axis === 'x') {
        mesh.position.set(cfg.pos, 0, cfg.road + laneOffset);
        mesh.rotation.y = cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        mesh.position.set(cfg.road - laneOffset, 0, cfg.pos);
        mesh.rotation.y = cfg.dir > 0 ? 0 : Math.PI;
      }
      scene.add(mesh);
      this.cars.push({
        mesh,
        axis: cfg.axis,
        dir: cfg.dir,
        speed: cfg.type === 'auto' ? 9 : 13,
      });
    });

    // Spawn 2 Police Patrol / Chase Cars
    for (let i = 0; i < 2; i++) {
      const pMesh = buildVehicleMesh('police');
      pMesh.position.set(i === 0 ? -60 : 60, 0, i === 0 ? -60 : 60);
      scene.add(pMesh);
      this.policeCars.push({
        mesh: pMesh,
        speed: 24,
      });
    }
  }

  update(dt, playerPos, wantedLevel, colliders, onHitTraffic) {
    this.sirenFlash += dt * 10;

    // Update ambient traffic
    for (const c of this.cars) {
      if (c.axis === 'x') {
        c.mesh.position.x += c.dir * c.speed * dt;
        if (c.mesh.position.x > CITY_BOUND) c.mesh.position.x = -CITY_BOUND;
        if (c.mesh.position.x < -CITY_BOUND) c.mesh.position.x = CITY_BOUND;
      } else {
        c.mesh.position.z += c.dir * c.speed * dt;
        if (c.mesh.position.z > CITY_BOUND) c.mesh.position.z = -CITY_BOUND;
        if (c.mesh.position.z < -CITY_BOUND) c.mesh.position.z = CITY_BOUND;
      }

      // Check collision with player
      const dx = c.mesh.position.x - playerPos.x;
      const dz = c.mesh.position.z - playerPos.z;
      if (dx * dx + dz * dz < 6.5) {
        onHitTraffic();
        // Push traffic car slightly aside
        c.mesh.position.x += dx * 0.4;
        c.mesh.position.z += dz * 0.4;
      }
    }

    // Update Police Cars
    for (const p of this.policeCars) {
      // Flash siren lights when wantedLevel > 0
      const red = p.mesh.getObjectByName('sirenRed');
      const blue = p.mesh.getObjectByName('sirenBlue');
      if (red && blue) {
        const toggle = Math.sin(this.sirenFlash) > 0;
        red.visible = wantedLevel === 0 || toggle;
        blue.visible = wantedLevel === 0 || !toggle;
      }

      if (wantedLevel > 0) {
        sound.playSirenTick();
        const dx = playerPos.x - p.mesh.position.x;
        const dz = playerPos.z - p.mesh.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz) || 1;
        const targetAngle = Math.atan2(dx, dz);
        p.mesh.rotation.y = targetAngle;

        if (dist > 4.5) {
          const chaseSpeed = 16 + wantedLevel * 4;
          const nx = p.mesh.position.x + (dx / dist) * chaseSpeed * dt;
          const nz = p.mesh.position.z + (dz / dist) * chaseSpeed * dt;
          const res = resolveCircleCollisions(nx, nz, 1.7, colliders);
          p.mesh.position.x = res.x;
          p.mesh.position.z = res.z;
        }
      } else {
        // Gentle patrol around outer road
        p.mesh.position.z += 8 * dt;
        p.mesh.rotation.y = 0;
        if (p.mesh.position.z > CITY_BOUND) p.mesh.position.z = -CITY_BOUND;
      }
    }
  }
}
