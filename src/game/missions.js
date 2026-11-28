import * as THREE from 'three';
import { sound } from './audio.js';

const MISSION_SPOTS = [
  { name: 'राजू चाय टपरी (Chai Tapri)', x: -45, z: -30 },
  { name: 'अपना देसी ढाबा (Desi Dhaba)', x: 45, z: -30 },
  { name: 'पुलिस चौकी (Police Chowki)', x: -45, z: 60 },
  { name: 'भारत पेट्रोल पंप (Petrol Pump)', x: 45, z: 60 },
  { name: 'देसी चौक (Central Chauk)', x: 0, z: 12 },
  { name: 'देसी मेगा मॉल (Mega Mall)', x: 270, z: -250 },
  { name: 'सिटी स्कूल (City School)', x: -270, z: 290 },
  { name: 'सिटी हॉस्पिटल (Hospital)', x: -270, z: -250 },
  { name: 'रेलवे स्टेशन (Railway Station)', x: 450, z: -65 },
  { name: 'नेहरू पार्क (Nehru Park)', x: 270, z: 290 },
  { name: 'क्रिकेट स्टेडियम (Stadium)', x: -630, z: 118 },
  { name: 'देसी एयरपोर्ट (Airport)', x: 630, z: 655 },
  { name: 'लाल किला पैलेस (Red Fort)', x: -630, z: -608 },
];

export class MissionManager {
  constructor(scene) {
    this.scene = scene;
    this.coins = [];
    this.currentIdx = 0;

    const coinGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.22, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshLambertMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.45,
    });

    // Spread 60 coins across the 2.1km x 2.1km road grid
    const coinCoords = [];
    const roadMarks = [-720, -540, -360, -180, 0, 180, 360, 540, 720];
    roadMarks.forEach((r, i) => {
      coinCoords.push([r, (i % 2 === 0 ? 90 : -90)]);
      coinCoords.push([(i % 2 === 0 ? -90 : 90), r]);
      coinCoords.push([r, (i % 3 === 0 ? 450 : -450)]);
      coinCoords.push([(i % 3 === 0 ? -450 : 450), r]);
    });
    // Extra coins near center
    coinCoords.push([0, 30], [0, -30], [30, 0], [-30, 0], [90, 0], [-90, 0]);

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
    this.currentIdx = idx % MISSION_SPOTS.length;
    const spot = MISSION_SPOTS[this.currentIdx];
    this.beaconGroup.position.set(spot.x, 0, spot.z);
  }

  getTarget() {
    return MISSION_SPOTS[this.currentIdx];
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
      const nextIdx = (this.currentIdx + 1 + Math.floor(Math.random() * 5)) % MISSION_SPOTS.length;
      this.setSpot(nextIdx);
      onMissionComplete(target.name, this.getTarget().name);
    }
  }
}
