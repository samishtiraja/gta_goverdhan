import govardhanMap from '../data/govardhanMap.json';
import { buildVehicleMesh } from './vehicles.js';
import { resolveCircleCollisions } from './world.js';
import { sound } from './audio.js';

export class TrafficManager {
  constructor(scene) {
    this.scene = scene;
    this.osmCars = [];
    this.policeCars = [];
    this.sirenFlash = 0;

    const types = ['auto', 'sports', 'suv', 'bike', 'bus'];
    const colors = [0x10b981, 0xf59e0b, 0xec4899, 0xef4444, 0x3b82f6, 0x06b6d4, 0xeab308];

    const longRoads = govardhanMap.roads.filter((r) => r.points.length >= 2);
    const step = Math.max(1, Math.floor(longRoads.length / 20));
    for (let i = 0; i < longRoads.length && this.osmCars.length < 20; i += step) {
      const road = longRoads[i];
      const type = types[i % types.length];
      const col = colors[i % colors.length];
      const mesh = buildVehicleMesh(type, col);
      mesh.position.set(road.points[0].x, 0, road.points[0].z);
      scene.add(mesh);
      this.osmCars.push({
        mesh,
        points: road.points,
        segIdx: 0,
        dir: 1,
        speed: type === 'auto' || type === 'bus' ? 9 : 13,
      });
    }

    for (let i = 0; i < 3 && i < longRoads.length; i++) {
      const r = longRoads[(i * 15) % longRoads.length];
      const pMesh = buildVehicleMesh('police');
      pMesh.position.set(r.points[0].x, 0, r.points[0].z);
      scene.add(pMesh);
      this.policeCars.push({ mesh: pMesh });
    }
  }

  update(dt, playerPos, wantedLevel, colliders, onHitTraffic) {
    this.sirenFlash += dt * 10;

    for (const c of this.osmCars) {
      const targetIdx = c.segIdx + c.dir;
      const targetPt = c.points[targetIdx];
      if (!targetPt) {
        c.dir *= -1;
        continue;
      }
      const dx = targetPt.x - c.mesh.position.x;
      const dz = targetPt.z - c.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.5) {
        c.segIdx = targetIdx;
        if (c.segIdx <= 0) c.dir = 1;
        if (c.segIdx >= c.points.length - 1) c.dir = -1;
      } else {
        c.mesh.rotation.y = Math.atan2(dx, dz);
        c.mesh.position.x += (dx / dist) * c.speed * dt;
        c.mesh.position.z += (dz / dist) * c.speed * dt;
      }

      const pdx = c.mesh.position.x - playerPos.x;
      const pdz = c.mesh.position.z - playerPos.z;
      if (pdx * pdx + pdz * pdz < 6.5) {
        onHitTraffic();
        c.mesh.position.x += pdx * 0.4;
        c.mesh.position.z += pdz * 0.4;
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
      }
    }
  }
}
