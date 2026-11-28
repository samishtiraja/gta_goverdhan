import * as THREE from 'three';
import govardhanMap from '../data/govardhanMap.json';

export const CITY_BOUND = govardhanMap.bound || 2480;
export const ROAD_COORDS = [];

// Precompute road segments for fast Road-Only Driving constraint
const ROAD_SEGMENTS = [];
for (const road of govardhanMap.roads) {
  const halfW = road.width / 2 + 1.5;
  for (let i = 0; i < road.points.length - 1; i++) {
    const a = road.points[i];
    const b = road.points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 0.25) continue;
    ROAD_SEGMENTS.push({
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      dx,
      dz,
      lenSq,
      halfW,
    });
  }
}

export function constrainToRoads(x, z) {
  let bestDistSq = Infinity;
  let bestCx = x;
  let bestCz = z;
  let bestHalfW = 5;

  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;

    const cx = s.ax + t * s.dx;
    const cz = s.az + t * s.dz;
    const ddx = x - cx;
    const ddz = z - cz;
    const d2 = ddx * ddx + ddz * ddz;

    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestCx = cx;
      bestCz = cz;
      bestHalfW = s.halfW;
      if (d2 <= bestHalfW * bestHalfW) {
        return { x, z, hitEdge: false };
      }
    }
  }

  const dist = Math.sqrt(bestDistSq) || 0.001;
  if (dist <= bestHalfW) {
    return { x, z, hitEdge: false };
  }

  // Clamp vehicle back onto the road edge
  const nx = bestCx + ((x - bestCx) / dist) * bestHalfW;
  const nz = bestCz + ((z - bestCz) / dist) * bestHalfW;
  return { x: nx, z: nz, hitEdge: true };
}

function makeSignTexture(text, bgColor = '#fde047', textColor = '#111111') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 26), canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addSignPost(scene, x, z, y, text, bg = '#fde047') {
  const tex = makeSignTexture(text, bg, '#111111');
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(11, 2.8, 0.35),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  sign.position.set(x, y, z);
  scene.add(sign);
}

function addStuntRampToScene(scene, ramps, x, z, width, length, height, rotY = 0) {
  const rampLen = Math.hypot(length, height);
  const angle = Math.atan2(height, length);

  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.3, rampLen),
    new THREE.MeshLambertMaterial({ color: 0xf97316 })
  );
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.85, 0.32, rampLen * 0.85),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  mesh.add(stripe);
  mesh.position.set(0, height / 2, 0);
  mesh.rotation.x = -angle;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const sup = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.7),
    new THREE.MeshLambertMaterial({ color: 0x334155 })
  );
  sup.position.set(0, height / 2, length / 2 - 0.35);
  group.add(sup);

  scene.add(group);
  ramps.push({ x, z, width, length, height, rotY });
}

// Custom 3D Indian Temple (Danghati Mandir)
function buildTemple(scene, colliders, x, z, name) {
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(18, 2, 18),
    new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
  );
  base.position.set(x, 1, z);
  base.castShadow = true;
  base.receiveShadow = true;
  scene.add(base);

  const hall = new THREE.Mesh(
    new THREE.BoxGeometry(14, 7, 14),
    new THREE.MeshLambertMaterial({ color: 0xfdba74 })
  );
  hall.position.set(x, 5.5, z);
  hall.castShadow = true;
  scene.add(hall);

  const shikhara = new THREE.Mesh(
    new THREE.ConeGeometry(6.5, 11, 4),
    new THREE.MeshLambertMaterial({ color: 0xf97316 })
  );
  shikhara.rotation.y = Math.PI / 4;
  shikhara.position.set(x, 14.5, z);
  shikhara.castShadow = true;
  scene.add(shikhara);

  const kalash = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  kalash.position.set(x, 20.5, z);
  scene.add(kalash);

  addSignPost(scene, x, z + 10, 6.5, name, '#fb923c');
  colliders.push({ minX: x - 9, maxX: x + 9, minZ: z - 9, maxZ: z + 9 });
}

// Custom 3D School (Vatsalya Public School)
function buildSchool(scene, colliders, x, z, name) {
  const main = new THREE.Mesh(
    new THREE.BoxGeometry(28, 10, 14),
    new THREE.MeshLambertMaterial({ color: 0xfef08a })
  );
  main.position.set(x, 5, z);
  main.castShadow = true;
  main.receiveShadow = true;
  scene.add(main);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(29, 1, 15),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 })
  );
  roof.position.set(x, 10.5, z);
  scene.add(roof);

  const winStrip = new THREE.Mesh(
    new THREE.BoxGeometry(22, 2.2, 14.2),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  winStrip.position.set(x, 6.5, z);
  scene.add(winStrip);

  addSignPost(scene, x, z + 8, 5.5, name, '#fde047');
  colliders.push({ minX: x - 14, maxX: x + 14, minZ: z - 7, maxZ: z + 7 });
}

// Custom 3D Hotel (Hotel View)
function buildHotel(scene, colliders, x, z, name) {
  const bldg = new THREE.Mesh(
    new THREE.BoxGeometry(20, 22, 16),
    new THREE.MeshLambertMaterial({ color: 0xf1f5f9 })
  );
  bldg.position.set(x, 11, z);
  bldg.castShadow = true;
  bldg.receiveShadow = true;
  scene.add(bldg);

  const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let floor = 0; floor < 4; floor++) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(16, 1.8, 16.2), winMat);
    w.position.set(x, 4.5 + floor * 4.5, z);
    scene.add(w);
  }

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.5, 5),
    new THREE.MeshLambertMaterial({ color: 0x2563eb })
  );
  canopy.position.set(x, 3.8, z + 10.5);
  scene.add(canopy);

  addSignPost(scene, x, z + 9, 7.5, name, '#60a5fa');
  colliders.push({ minX: x - 10, maxX: x + 10, minZ: z - 8, maxZ: z + 8 });
}

// Custom 3D Parikrama Welcome Gate
function buildParikramaGate(scene, x, z, name, color = 0xff9933) {
  const pillarMat = new THREE.MeshLambertMaterial({ color });
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9, 1.5), pillarMat);
  p1.position.set(x - 6, 4.5, z);
  p1.castShadow = true;
  scene.add(p1);

  const p2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9, 1.5), pillarMat);
  p2.position.set(x + 6, 4.5, z);
  p2.castShadow = true;
  scene.add(p2);

  const top = new THREE.Mesh(new THREE.BoxGeometry(14.5, 2.2, 2), pillarMat);
  top.position.set(x, 9.5, z);
  top.castShadow = true;
  scene.add(top);

  addSignPost(scene, x, z + 1.2, 9.5, name, '#fde047');
}

// Iconic Sacred Govardhan Hill (Giriraj Parvat) Ridge
function buildGovardhanHill(scene) {
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x78716c });
  const greenMat = new THREE.MeshLambertMaterial({ color: 0x3f6212 });

  const hillPoints = [
    [-750, 720, 48, 28],
    [-550, 560, 55, 32],
    [-350, 410, 52, 30],
    [-160, 290, 46, 26],
    [180, -340, 50, 28],
    [420, -580, 58, 34],
    [680, -820, 54, 30],
    [950, -1060, 52, 28],
  ];

  hillPoints.forEach(([hx, hz, rad, height], i) => {
    const mound = new THREE.Mesh(
      new THREE.ConeGeometry(rad, height, 7),
      i % 2 === 0 ? rockMat : greenMat
    );
    mound.position.set(hx, height / 2 - 2, hz);
    mound.rotation.y = i * 0.7;
    mound.castShadow = true;
    mound.receiveShadow = true;
    scene.add(mound);
  });
}

export function createWorld(scene) {
  const colliders = [];
  const ramps = [];
  const landmarks = [];

  const totalSize = CITY_BOUND * 2 + 400;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(totalSize, totalSize),
    new THREE.MeshLambertMaterial({ color: 0x5c8347 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Sacred Govardhan Hill
  buildGovardhanHill(scene);

  // Water Bodies (20 Kunds: Manasi Ganga, Radha Kund, Kusum Sarovar, Uddhava Kund)
  const waterMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9 });
  for (const w of govardhanMap.waters || []) {
    if (w.points.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(w.points[0].x, -w.points[0].z);
    for (let i = 1; i < w.points.length; i++) {
      shape.lineTo(w.points[i].x, -w.points[i].z);
    }
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMat);
    mesh.position.y = 0.03;
    scene.add(mesh);
  }

  // Railways
  const railMat = new THREE.MeshLambertMaterial({ color: 0x57534e });
  for (const rail of govardhanMap.railways || []) {
    for (let i = 0; i < rail.points.length - 1; i++) {
      const a = rail.points[i];
      const b = rail.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1) continue;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.22, len), railMat);
      mesh.position.set((a.x + b.x) / 2, 0.11, (a.z + b.z) / 2);
      mesh.rotation.y = Math.atan2(dx, dz);
      scene.add(mesh);
    }
  }

  // Real Govardhan Roads (988 roads)
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x2b2d42 });
  const sidewalkMat = new THREE.MeshLambertMaterial({ color: 0x9ca3af });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  for (const road of govardhanMap.roads) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;

      const angle = Math.atan2(dx, dz);
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;

      const swMesh = new THREE.Mesh(
        new THREE.BoxGeometry(road.width + 2.6, 0.1, len + road.width * 0.6),
        sidewalkMat
      );
      swMesh.position.set(mx, 0.05, mz);
      swMesh.rotation.y = angle;
      swMesh.receiveShadow = true;
      scene.add(swMesh);

      const rMesh = new THREE.Mesh(
        new THREE.BoxGeometry(road.width, 0.16, len + road.width * 0.5),
        roadMat
      );
      rMesh.position.set(mx, 0.08, mz);
      rMesh.rotation.y = angle;
      rMesh.receiveShadow = true;
      scene.add(rMesh);

      if (road.width >= 9 && len > 10) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, len * 0.65), lineMat);
        dash.position.set(mx, 0.09, mz);
        dash.rotation.y = angle;
        scene.add(dash);
      }
    }
  }

  // Real Govardhan Buildings (194 buildings)
  const bldgColors = [0xfef3c7, 0xe2e8f0, 0xfde68a, 0xdbeafe, 0xfecdd3, 0xfed7aa, 0xd1fae5];
  (govardhanMap.buildings || []).forEach((b, idx) => {
    if (b.points.length < 3) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const shape = new THREE.Shape();

    b.points.forEach((p, i) => {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
      if (i === 0) shape.moveTo(p.x, -p.z);
      else shape.lineTo(p.x, -p.z);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: bldgColors[idx % bldgColors.length] });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    colliders.push({ minX, maxX, minZ, maxZ });
  });

  // --- Accurate Famous Govardhan Landmarks ---
  // 1. Danghati Mandir (27.4954 N, 77.4629 E => x: 169, z: 217)
  buildTemple(scene, colliders, 169, 217, '🛕 दानघाटी मंदिर (Danghati)');
  landmarks.push({ name: '🛕 दानघाटी मंदिर', x: 169, z: 235 });

  // 2. Mansi Ganga Kund (real polygon in govardhanMap)
  addSignPost(scene, 220, -140, 5.0, '💧 मानसी गंगा कुंड', '#38bdf8');
  landmarks.push({ name: '💧 मानसी गंगा कुंड', x: 220, z: -140 });

  // 3. Choti Parikrama Marg (South-East of Manasi Ganga, per Google Maps)
  buildParikramaGate(scene, 380, 280, '🚩 छोटी परिक्रमा मार्ग', 0xf97316);
  const chotiGate = constrainToRoads(380, 280);
  landmarks.push({ name: '🚩 छोटी परिक्रमा मार्ग', x: chotiGate.x, z: chotiGate.z });

  // 4. Badi Parikrama Marg (Govardhan Parikrama Marg South-West of Danghati)
  buildParikramaGate(scene, -180, 620, '🚩 बड़ी परिक्रमा मार्ग', 0xdc2626);
  const badiGate = constrainToRoads(-180, 620);
  landmarks.push({ name: '🚩 बड़ी परिक्रमा मार्ग', x: badiGate.x, z: badiGate.z });

  // 5. Vatsalya Public School (Exact Google Maps Pin: 27.5020646, 77.4517367 => x: -933.18, z: -524.94)
  buildSchool(scene, colliders, -933.18, -524.94, '🏫 वात्सल्य पब्लिक स्कूल');
  const schoolGate = constrainToRoads(-933.18, -524.94);
  landmarks.push({ name: '🏫 वात्सल्य पब्लिक स्कूल', x: schoolGate.x, z: schoolGate.z });

  // 6. Hotel View (Exact Google Maps Pin: 27.5008256, 77.4583432 => x: -280.83, z: -387.02)
  buildHotel(scene, colliders, -280.83, -387.02, '🏨 होटल व्यू (Hotel View)');
  const hotelGate = constrainToRoads(-280.83, -387.02);
  landmarks.push({ name: '🏨 होटल व्यू (Hotel View)', x: hotelGate.x, z: hotelGate.z });

  // 7. Kusum Sarovar & Radha Kund (from real OSM waters)
  addSignPost(scene, 1421, -1447, 5.5, '💧 राधा कुंड (Radha Kund)', '#38bdf8');
  landmarks.push({ name: '💧 राधा कुंड', x: 1421, z: -1447 });

  // 8. Govardhan Railway Station (on real rail track)
  if (govardhanMap.railways && govardhanMap.railways.length > 0) {
    const rPt = govardhanMap.railways[0].points[0];
    addSignPost(scene, rPt.x, rPt.z, 5.0, '🚂 गोवर्धन रेलवे स्टेशन', '#fb923c');
    landmarks.push({ name: '🚂 गोवर्धन रेलवे स्टेशन', x: rPt.x, z: rPt.z });
  }

  // Add 8 Stunt Ramps on wide straight roads in Govardhan
  let rampsAdded = 0;
  for (const road of govardhanMap.roads) {
    if (rampsAdded >= 8) break;
    if (road.width >= 9 && road.points.length >= 2) {
      const a = road.points[0];
      const b = road.points[1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len > 30) {
        const angle = Math.atan2(b.x - a.x, b.z - a.z);
        addStuntRampToScene(scene, ramps, (a.x + b.x) / 2, (a.z + b.z) / 2, 5.5, 10, 3.0, angle);
        rampsAdded++;
      }
    }
  }

  return { colliders, ramps, landmarks };
}

export function getGroundHeight(x, z, ramps) {
  let maxY = 0;
  for (const r of ramps) {
    const dx = x - r.x;
    const dz = z - r.z;
    const cos = Math.cos(-r.rotY);
    const sin = Math.sin(-r.rotY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    if (Math.abs(lx) <= r.width / 2 && Math.abs(lz) <= r.length / 2) {
      const t = (lz + r.length / 2) / r.length;
      maxY = Math.max(maxY, t * r.height);
    }
  }
  return maxY;
}

export function resolveCircleCollisions(x, z, radius, colliders) {
  let nx = THREE.MathUtils.clamp(x, -CITY_BOUND, CITY_BOUND);
  let nz = THREE.MathUtils.clamp(z, -CITY_BOUND, CITY_BOUND);
  let hit = false;

  for (const c of colliders) {
    const closestX = THREE.MathUtils.clamp(nx, c.minX, c.maxX);
    const closestZ = THREE.MathUtils.clamp(nz, c.minZ, c.maxZ);
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      hit = true;
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = radius - dist;
      nx += (dx / dist) * overlap;
      nz += (dz / dist) * overlap;
    }
  }
  return { x: nx, z: nz, hit };
}
