import * as THREE from 'three';
import govardhanMap from '../data/govardhanMap.json';
import { sound } from './audio.js';

export class MissionManager {
  constructor(scene, landmarks = []) {
    this.scene = scene;
    this.coins = [];
    this.currentIdx = 0;

    if (landmarks.length >= 2) {
      this.spots = landmarks.map((l) => ({ name: l.name, x: l.x, z: l.z }));
    } else {
      this.spots = govardhanMap.roads.slice(0, 10).map((r, i) => ({
        name: r.name && r.name !== r.type ? r.name : `गोवर्धन चौक #${i + 1}`,
        x: r.points[0].x,
        z: r.points[0].z,
      }));
    }

    const coinGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.22, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshLambertMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.45,
    });

    const coinCoords = [];
    const step = Math.max(1, Math.floor(govardhanMap.roads.length / 45));
    for (let i = 0; i < govardhanMap.roads.length && coinCoords.length < 45; i += step) {
      const pt = govardhanMap.roads[i].points[0];
      coinCoords.push([pt.x, pt.z]);
    }

    coinCoords.forEach(([x, z]) => {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.position.set(x, 1.2, z);
      scene.add(mesh);
      this.coins.push({ mesh, active: true, respawnTimer: 0 });
    });

    this.beaconGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.6, 24),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.22;
    this.beaconGroup.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 1.8, 40, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
      })
    );
    beam.position.y = 20;
    this.beaconGroup.add(beam);

    scene.add(this.beaconGroup);
    this.setSpot(0);
  }

  setSpot(idx) {
    this.currentIdx = idx % this.spots.length;
    const spot = this.spots[this.currentIdx];
    this.beaconGroup.position.set(spot.x, 0, spot.z);
  }

  getTarget() {
    return this.spots[this.currentIdx];
  }

  update(dt, playerPos, onScore, onMissionComplete) {
    for (const c of this.coins) {
      if (c.active) {
        c.mesh.rotation.y += 2.8 * dt;
        const dx = c.mesh.position.x - playerPos.x;
        const dz = c.mesh.position.z - playerPos.z;
        if (dx * dx + dz * dz < 5.5) {
          c.active = false;
          c.mesh.visible = false;
          c.respawnTimer = 15;
          sound.playCoin();
          onScore(100);
        }
      } else {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.active = true;
          c.mesh.visible = true;
        }
      }
    }

    this.beaconGroup.rotation.y += 1.2 * dt;
    const target = this.getTarget();
    const dx = target.x - playerPos.x;
    const dz = target.z - playerPos.z;
    if (dx * dx + dz * dz < 14.0) {
      sound.playMissionComplete();
      onScore(500);
      const nextIdx = (this.currentIdx + 1 + Math.floor(Math.random() * 5)) % this.spots.length;
      this.setSpot(nextIdx);
      onMissionComplete(target.name, this.getTarget().name);
    }
  }
}
