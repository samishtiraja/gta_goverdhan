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

    const types = ['auto', 'sports', 'suv', 'bike', 'bus'];
    const colors = [0x10b981, 0xf59e0b, 0xec4899, 0xef4444, 0x3b82f6, 0x06b6d4, 0xeab308];

    // Spawn 24 AI traffic vehicles across the 11x11 road grid
    ROAD_COORDS.forEach((road, idx) => {
      for (let k = 0; k < 2; k++) {
        const axis = k === 0 ? 'x' : 'z';
        const dir = (idx + k) % 2 === 0 ? 1 : -1;
        const type = types[(idx + k) % types.length];
        const col = colors[(idx * 2 + k) % colors.length];
        const pos = ((idx * 170) % 1600) - 800;

        const mesh = buildVehicleMesh(type, col);
        const laneOffset = dir * 3.8;
        if (axis === 'x') {
          mesh.position.set(pos, 0, road + laneOffset);
          mesh.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          mesh.position.set(road - laneOffset, 0, pos);
          mesh.rotation.y = dir > 0 ? 0 : Math.PI;
        }
        scene.add(mesh);
        this.cars.push({
          mesh,
          axis,
          dir,
          speed: type === 'auto' || type === 'bus' ? 11 : 16,
        });
      }
    });

    // 4 Police Patrol Cars
    [
      [-180, -180],
      [180, 180],
      [540, -540],
      [-540, 540],
    ].forEach(([px, pz]) => {
      const pMesh = buildVehicleMesh('police');
      pMesh.position.set(px, 0, pz);
      scene.add(pMesh);
      this.policeCars.push({ mesh: pMesh });
    });
  }

  update(dt, playerPos, wantedLevel, colliders, onHitTraffic) {
    this.sirenFlash += dt * 10;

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

      const dx = c.mesh.position.x - playerPos.x;
      const dz = c.mesh.position.z - playerPos.z;
      if (dx * dx + dz * dz < 6.5) {
        onHitTraffic();
        c.mesh.position.x += dx * 0.4;
        c.mesh.position.z += dz * 0.4;
      }
    }

    for (const p of this.policeCars) {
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
        p.mesh.rotation.y = Math.atan2(dx, dz);

        if (dist > 4.5) {
          const chaseSpeed = 19 + wantedLevel * 4;
          const nx = p.mesh.position.x + (dx / dist) * chaseSpeed * dt;
          const nz = p.mesh.position.z + (dz / dist) * chaseSpeed * dt;
          const res = resolveCircleCollisions(nx, nz, 1.7, colliders);
          p.mesh.position.x = res.x;
          p.mesh.position.z = res.z;
        }
      } else {
        p.mesh.position.z += 11 * dt;
        p.mesh.rotation.y = 0;
        if (p.mesh.position.z > CITY_BOUND) p.mesh.position.z = -CITY_BOUND;
      }
    }
  }
}
