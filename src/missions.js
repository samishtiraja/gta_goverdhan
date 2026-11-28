import * as THREE from 'three';
import { sound } from './audio.js';

const MISSION_SPOTS = [
  { name: 'राजू चाय टपरी (Chai Tapri)', x: -28, z: -16 },
  { name: 'अपना देसी ढाबा (Desi Dhaba)', x: 30, z: -16 },
  { name: 'पुलिस चौकी (Police Chowki)', x: -30, z: 16 },
  { name: 'भारत पेट्रोल पंप (Petrol Pump)', x: 30, z: 16 },
  { name: 'देसी चौक (Central Chauk)', x: 0, z: 9 },
];

export class MissionManager {
  constructor(scene) {
    this.scene = scene;
    this.coins = [];
    this.currentIdx = 0;

    // Spawn 15 spinning golden coins around the roads
    const coinGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.18, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshLambertMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.4,
    });

    const coinCoords = [
      [0, 25], [0, -25], [25, 0], [-25, 0],
      [60, 25], [60, -25], [-60, 25], [-60, -25],
      [25, 60], [-25, 60], [25, -60], [-25, -60],
      [45, 0], [-45, 0], [0, 48],
    ];

    coinCoords.forEach(([x, z]) => {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.position.set(x, 1.1, z);
      scene.add(mesh);
      this.coins.push({ mesh, active: true, respawnTimer: 0 });
    });

    // Glowing Green Delivery Mission Beacon
    this.beaconGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.8, 24),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.22;
    this.beaconGroup.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 14, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    beam.position.y = 7;
    this.beaconGroup.add(beam);

    scene.add(this.beaconGroup);
    this.setSpot(0);
  }

  setSpot(idx) {
    this.currentIdx = idx % MISSION_SPOTS.length;
    const spot = MISSION_SPOTS[this.currentIdx];
    this.beaconGroup.position.set(spot.x, 0, spot.z);
  }

  getTarget() {
    return MISSION_SPOTS[this.currentIdx];
  }

  update(dt, playerPos, onScore, onMissionComplete) {
    // Rotate & collect coins
    for (const c of this.coins) {
      if (c.active) {
        c.mesh.rotation.y += 2.8 * dt;
        const dx = c.mesh.position.x - playerPos.x;
        const dz = c.mesh.position.z - playerPos.z;
        if (dx * dx + dz * dz < 4.5) {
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

    // Pulse beacon & check arrival
    this.beaconGroup.rotation.y += 1.2 * dt;
    const target = this.getTarget();
    const dx = target.x - playerPos.x;
    const dz = target.z - playerPos.z;
    if (dx * dx + dz * dz < 10.0) {
      sound.playMissionComplete();
      onScore(500);
      const nextIdx = (this.currentIdx + 1 + Math.floor(Math.random() * 2)) % MISSION_SPOTS.length;
      this.setSpot(nextIdx);
      onMissionComplete(target.name, this.getTarget().name);
    }
  }
}
