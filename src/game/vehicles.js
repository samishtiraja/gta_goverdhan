import * as THREE from 'three';
import { resolveCircleCollisions, getGroundHeight, constrainToRoads } from './world.js';
import { sound } from './audio.js';

export const PAINT_COLORS = [
  { name: 'केसरिया (Saffron)', hex: '#f97316', num: 0xf97316 },
  { name: 'नीला (Blue)', hex: '#2563eb', num: 0x2563eb },
  { name: 'लाल (Red)', hex: '#dc2626', num: 0xdc2626 },
  { name: 'हरा (Green)', hex: '#16a34a', num: 0x16a34a },
  { name: 'पीला (Yellow)', hex: '#eab308', num: 0xeab308 },
  { name: 'काला (Black)', hex: '#18181b', num: 0x18181b },
];

export const VEHICLE_CATALOG = [
  {
    id: 'auto',
    name: 'ऑटो-रिक्शा',
    subtitle: 'शहर की जान, हर गली में आसान',
    price: 0,
    defaultColor: 0x15803d,
    maxSpeed: 28,
    accel: 18,
    turnSpeed: 1.75,
    radius: 1.4,
    speedStat: 60,
    handlingStat: 90,
  },
  {
    id: 'bike',
    name: 'बुलेट बाइक',
    subtitle: 'तेज़ रफ़्तार और धमाकेदार स्टाइल',
    price: 500,
    defaultColor: 0x18181b,
    maxSpeed: 40,
    accel: 24,
    turnSpeed: 1.85,
    radius: 1.1,
    speedStat: 85,
    handlingStat: 95,
  },
  {
    id: 'suv',
    name: 'देसी थार SUV',
    subtitle: 'दमदार 4x4, स्टंट रैंप के लिए बेस्ट',
    price: 1200,
    defaultColor: 0xb91c1c,
    maxSpeed: 42,
    accel: 22,
    turnSpeed: 1.5,
    radius: 1.8,
    speedStat: 88,
    handlingStat: 75,
  },
  {
    id: 'bus',
    name: 'देसी स्कूल बस',
    subtitle: 'बड़ी पीली बस — सड़क की राजा!',
    price: 1800,
    defaultColor: 0xeab308,
    maxSpeed: 26,
    accel: 13,
    turnSpeed: 1.25,
    radius: 2.2,
    speedStat: 55,
    handlingStat: 55,
  },
  {
    id: 'sports',
    name: 'सुपर स्पोर्ट्स कार',
    subtitle: 'सबसे तेज़ रफ़्तार और रेसिंग स्पॉइलर',
    price: 2500,
    defaultColor: 0x2563eb,
    maxSpeed: 52,
    accel: 28,
    turnSpeed: 1.65,
    radius: 1.7,
    speedStat: 100,
    handlingStat: 85,
  },
];

const EXTRA_SPECS = {
  police: {
    id: 'police',
    name: 'पुलिस जीप (UP Police)',
    maxSpeed: 44,
    accel: 24,
    turnSpeed: 1.6,
    radius: 1.8,
  },
};

let plateTexWhite = null;
let plateTexYellow = null;

function getNumberPlateTexture(isCommercial = false) {
  if (isCommercial && plateTexYellow) return plateTexYellow;
  if (!isCommercial && plateTexWhite) return plateTexWhite;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = isCommercial ? '#facc15' : '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);

  // Blue IND strip
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 26, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('IND', 3, 38);

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isCommercial ? 'UP 85 T 4092' : 'UP 85 G 2026', 140, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (isCommercial) plateTexYellow = tex;
  else plateTexWhite = tex;
  return tex;
}

function addPlatesAndLights(bodyGroup, halfW, frontZ, backZ, plateY, lightY, isCommercial = false) {
  const plateGeo = new THREE.BoxGeometry(0.75, 0.2, 0.05);
  const plateMat = new THREE.MeshBasicMaterial({ map: getNumberPlateTexture(isCommercial) });

  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, plateY, frontZ + 0.03);
  bodyGroup.add(frontPlate);

  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, plateY, backZ - 0.03);
  bodyGroup.add(rearPlate);

  // Headlights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headMat);
  hl.position.set(-halfW + 0.28, lightY, frontZ + 0.02);
  bodyGroup.add(hl);

  const hr = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headMat);
  hr.position.set(halfW - 0.28, lightY, frontZ + 0.02);
  bodyGroup.add(hr);

  // Working Brake / Tail Lights
  const tailMatL = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
  const tailMatR = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });

  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.08), tailMatL);
  tl.position.set(-halfW + 0.28, lightY, backZ - 0.02);
  tl.name = 'tailLightL';
  bodyGroup.add(tl);

  const tr = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.08), tailMatR);
  tr.position.set(halfW - 0.28, lightY, backZ - 0.02);
  tr.name = 'tailLightR';
  bodyGroup.add(tr);
}

function addMirrors(bodyGroup, halfW, y, z) {
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.5, roughness: 0.3 });
  const ml = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), mirrorMat);
  ml.position.set(-halfW - 0.1, y, z);
  bodyGroup.add(ml);

  const mr = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), mirrorMat);
  mr.position.set(halfW + 0.1, y, z);
  bodyGroup.add(mr);
}

function createWheel(radius = 0.42, width = 0.3) {
  const wheelGroup = new THREE.Group();

  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 16),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheelGroup.add(tire);

  // Alloy Rim
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 12),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.2 })
  );
  rim.rotation.z = Math.PI / 2;
  wheelGroup.add(rim);

  return wheelGroup;
}

export function buildVehicleMesh(type, customColor = null) {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bodyGroup';
  group.add(bodyGroup);

  const catalogEntry = VEHICLE_CATALOG.find((v) => v.id === type);
  const paintColor = customColor ?? (catalogEntry ? catalogEntry.defaultColor : 0x2563eb);

  const paintMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    metalness: 0.45,
    roughness: 0.26,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.9,
    roughness: 0.1,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.9,
    roughness: 0.15,
  });

  if (type === 'auto') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 2.7), paintMat);
    lower.position.y = 0.7;
    lower.castShadow = true;
    bodyGroup.add(lower);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.9, 2.3),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    canopy.position.set(0, 1.55, -0.15);
    canopy.castShadow = true;
    bodyGroup.add(canopy);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 0.1), glassMat);
    windshield.position.set(0, 1.45, 1.02);
    bodyGroup.add(windshield);

    addPlatesAndLights(bodyGroup, 0.85, 1.35, -1.35, 0.45, 0.75, true);

    const fw = createWheel(0.36, 0.25);
    fw.position.set(0, 0.36, 1.05);
    group.add(fw);
    const bl = createWheel(0.38, 0.25);
    bl.position.set(-0.85, 0.38, -0.85);
    group.add(bl);
    const br = createWheel(0.38, 0.25);
    br.position.set(0.85, 0.38, -0.85);
    group.add(br);
  } else if (type === 'bike') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 1.85), paintMat);
    frame.position.set(0, 0.72, 0);
    frame.castShadow = true;
    bodyGroup.add(frame);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 0.75), paintMat);
    tank.position.set(0, 1.06, 0.25);
    bodyGroup.add(tank);

    // Chrome Exhaust
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 10), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.28, 0.45, -0.25);
    bodyGroup.add(exhaust);

    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.2, 0.85),
      new THREE.MeshLambertMaterial({ color: 0x451a03 })
    );
    seat.position.set(0, 0.98, -0.45);
    bodyGroup.add(seat);

    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.09, 0.09), chromeMat);
    handlebar.position.set(0, 1.25, 0.65);
    bodyGroup.add(handlebar);

    const headlight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.18, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
    );
    headlight.rotation.x = Math.PI / 2;
    headlight.position.set(0, 1.12, 0.95);
    bodyGroup.add(headlight);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x7f1d1d })
    );
    tail.position.set(0, 0.92, -0.96);
    tail.name = 'tailLightL';
    bodyGroup.add(tail);

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.15, 0.04),
      new THREE.MeshBasicMaterial({ map: getNumberPlateTexture(false) })
    );
    plate.position.set(0, 0.72, -0.96);
    bodyGroup.add(plate);

    const fw = createWheel(0.42, 0.18);
    fw.position.set(0, 0.42, 0.82);
    group.add(fw);
    const bw = createWheel(0.42, 0.22);
    bw.position.set(0, 0.42, -0.82);
    group.add(bw);
  } else if (type === 'suv') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 4.1), paintMat);
    body.position.y = 0.85;
    body.castShadow = true;
    bodyGroup.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.85, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4 })
    );
    cabin.position.set(0, 1.7, -0.35);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.65, 0.08), glassMat);
    windshield.position.set(0, 1.68, 0.96);
    bodyGroup.add(windshield);

    // Front Chrome Grille
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.42, 0.08), chromeMat);
    grille.position.set(0, 0.95, 2.06);
    bodyGroup.add(grille);

    const spare = createWheel(0.42, 0.28);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.15, -2.18);
    bodyGroup.add(spare);

    addMirrors(bodyGroup, 1.05, 1.4, 0.75);
    addPlatesAndLights(bodyGroup, 1.05, 2.05, -2.05, 0.55, 0.95, false);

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
  } else if (type === 'sports') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.58, 4.3), paintMat);
    body.position.y = 0.58;
    body.castShadow = true;
    bodyGroup.add(body);

    // Dual Racing Stripes
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-0.22, 0.22].forEach((sx) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 4.28), stripeMat);
      stripe.position.set(sx, 0.88, 0);
      bodyGroup.add(stripe);
    });

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 2.0), glassMat);
    cabin.position.set(0, 1.1, -0.15);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const spoiler = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.12, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.6, roughness: 0.3 })
    );
    spoiler.position.set(0, 1.18, -1.95);
    bodyGroup.add(spoiler);

    addMirrors(bodyGroup, 1.02, 0.95, 0.7);
    addPlatesAndLights(bodyGroup, 1.02, 2.15, -2.15, 0.42, 0.68, false);

    [
      [-1.02, 0.38, 1.35],
      [1.02, 0.38, 1.35],
      [-1.02, 0.38, -1.35],
      [1.02, 0.38, -1.35],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.38, 0.3);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else if (type === 'bus') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.1, 6.2), paintMat);
    body.position.y = 1.45;
    body.castShadow = true;
    bodyGroup.add(body);

    const winStrip = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.7, 5.2), glassMat);
    winStrip.position.set(0, 1.85, 0.1);
    bodyGroup.add(winStrip);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.25, 6.22),
      new THREE.MeshLambertMaterial({ color: 0x111827 })
    );
    stripe.position.y = 1.15;
    bodyGroup.add(stripe);

    addMirrors(bodyGroup, 1.25, 1.75, 2.7);
    addPlatesAndLights(bodyGroup, 1.25, 3.1, -3.1, 0.65, 0.95, true);

    [
      [-1.25, 0.52, 1.9],
      [1.25, 0.52, 1.9],
      [-1.25, 0.52, -1.9],
      [1.25, 0.52, -1.9],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.52, 0.36);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else if (type === 'police') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.9, 4.0),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.25 })
    );
    body.position.y = 0.82;
    body.castShadow = true;
    bodyGroup.add(body);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.08, 0.28, 3.95),
      new THREE.MeshLambertMaterial({ color: 0x1d4ed8 })
    );
    stripe.position.y = 0.85;
    bodyGroup.add(stripe);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.8, 2.3),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
    );
    cabin.position.set(0, 1.62, -0.25);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 0.08), glassMat);
    windshield.position.set(0, 1.6, 0.92);
    bodyGroup.add(windshield);

    const redLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.3),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    redLight.position.set(-0.3, 2.12, -0.1);
    redLight.name = 'sirenRed';
    bodyGroup.add(redLight);

    const blueLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.3),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
    );
    blueLight.position.set(0.3, 2.12, -0.1);
    blueLight.name = 'sirenBlue';
    bodyGroup.add(blueLight);

    addMirrors(bodyGroup, 1.02, 1.38, 0.7);
    addPlatesAndLights(bodyGroup, 1.02, 2.0, -2.0, 0.55, 0.9, false);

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
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.72, 3.9), paintMat);
    body.position.y = 0.7;
    body.castShadow = true;
    bodyGroup.add(body);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.65, 2.1), glassMat);
    cabin.position.set(0, 1.35, -0.15);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    addPlatesAndLights(bodyGroup, 0.98, 1.95, -1.95, 0.48, 0.78, false);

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

export class Vehicle {
  constructor(scene, type, x, z, rotY = 0, customColor = null) {
    this.type = type;
    const cat = VEHICLE_CATALOG.find((v) => v.id === type) || EXTRA_SPECS[type] || VEHICLE_CATALOG[0];
    this.spec = cat;
    this.mesh = buildVehicleMesh(type, customColor);
    this.mesh.position.set(x, 0, z);
    this.mesh.rotation.y = rotY;
    scene.add(this.mesh);

    this.speed = 0;
    this.steerAngle = 0;
    this.vy = 0;
    this.inAir = false;
    this.maxAirY = 0;
    this.driver = null;
  }

  updatePlayerDrive(dt, keys, colliders, ramps, onStuntLand) {
    let throttle = 0;
    let targetSteer = 0;
    if (keys['KeyW'] || keys['ArrowUp']) throttle += 1;
    if (keys['KeyS'] || keys['ArrowDown']) throttle -= 1;
    if (keys['KeyA'] || keys['ArrowLeft']) targetSteer += 1;
    if (keys['KeyD'] || keys['ArrowRight']) targetSteer -= 1;

    const isBoosting = keys['ShiftLeft'] || keys['ShiftRight'];
    const boost = isBoosting ? 1.3 : 1.0;
    const handbrake = keys['Space'];

    // Update working Brake Lights
    const isBraking = throttle < 0 || handbrake;
    const tl = this.mesh.getObjectByName('tailLightL');
    const tr = this.mesh.getObjectByName('tailLightR');
    if (tl) tl.material.color.setHex(isBraking ? 0xff1e1e : 0x7f1d1d);
    if (tr) tr.material.color.setHex(isBraking ? 0xff1e1e : 0x7f1d1d);

    const steerLerpRate = targetSteer !== 0 ? 5.0 : 7.5;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, steerLerpRate * dt));

    if (!this.inAir) {
      if (handbrake) {
        this.speed *= Math.pow(0.08, dt);
      } else if (throttle > 0) {
        this.speed += throttle * this.spec.accel * boost * dt;
      } else if (throttle < 0) {
        const decel = this.speed > 1 ? 36 : this.spec.accel * 0.75;
        this.speed -= decel * dt;
      } else {
        this.speed *= Math.pow(0.42, dt);
        if (Math.abs(this.speed) < 0.15) this.speed = 0;
      }
    }

    const maxSpd = this.spec.maxSpeed * boost;
    this.speed = THREE.MathUtils.clamp(this.speed, -12, maxSpd);

    if (Math.abs(this.speed) > 0.6) {
      const dirSign = this.speed >= 0 ? 1 : -1;
      const lowSpeedFactor = Math.min(1, Math.abs(this.speed) / 8);
      const highSpeedDamp = 1 / (1 + (Math.abs(this.speed) / this.spec.maxSpeed) * 0.85);
      this.mesh.rotation.y +=
        this.steerAngle * this.spec.turnSpeed * lowSpeedFactor * highSpeedDamp * dirSign * dt;
    }

    sound.updateEngine(Math.abs(this.speed) / this.spec.maxSpeed, isBoosting);

    const bodyGroup = this.mesh.getObjectByName('bodyGroup');
    if (bodyGroup) {
      const targetRoll =
        this.steerAngle * (Math.abs(this.speed) / maxSpd) * (this.type === 'bike' ? 0.28 : 0.07);
      bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, targetRoll, 8 * dt);
    }

    const prevGroundY = getGroundHeight(this.mesh.position.x, this.mesh.position.z, ramps);
    const dirX = Math.sin(this.mesh.rotation.y);
    const dirZ = Math.cos(this.mesh.rotation.y);
    const nx = this.mesh.position.x + dirX * this.speed * dt;
    const nz = this.mesh.position.z + dirZ * this.speed * dt;

    const res = resolveCircleCollisions(nx, nz, this.spec.radius, colliders);
    const roadRes = constrainToRoads(res.x, res.z);
    this.mesh.position.x = roadRes.x;
    this.mesh.position.z = roadRes.z;

    if (res.hit && Math.abs(this.speed) > 8) {
      this.speed *= -0.35;
      sound.playBump();
    } else if (roadRes.hitEdge) {
      this.speed *= 0.92;
    }

    const groundY = getGroundHeight(this.mesh.position.x, this.mesh.position.z, ramps);
    if (!this.inAir && groundY > prevGroundY + 0.02 && Math.abs(this.speed) > 10) {
      this.vy = Math.max(this.vy, ((groundY - prevGroundY) / Math.max(dt, 0.016)) * 0.55);
    }

    this.vy -= 22 * dt;
    this.mesh.position.y += this.vy * dt;

    if (this.mesh.position.y > groundY + 0.35) {
      this.inAir = true;
      this.maxAirY = Math.max(this.maxAirY, this.mesh.position.y);
    }

    if (this.mesh.position.y <= groundY) {
      if (this.inAir && this.maxAirY > 1.8) {
        sound.playStunt();
        if (onStuntLand) onStuntLand(this.maxAirY);
      }
      this.mesh.position.y = groundY;
      this.vy = 0;
      this.inAir = false;
      this.maxAirY = 0;
    }
  }
}

export function spawnParkedVehicles(scene) {
  return [
    new Vehicle(scene, 'auto', -6, 18, 0),
    new Vehicle(scene, 'bike', 6, 18, 0),
    new Vehicle(scene, 'suv', -24, -14, Math.PI),
    new Vehicle(scene, 'sports', 26, -14, -Math.PI / 2),
    new Vehicle(scene, 'police', -28, 14, 0),
    new Vehicle(scene, 'bus', 34, 14, Math.PI),
  ];
}
