import * as THREE from 'three';

// 2100m x 2100m (~20.8x area of previous 460m x 460m map)
export const CITY_BOUND = 1050;
export const ROAD_COORDS = [-900, -720, -540, -360, -180, 0, 180, 360, 540, 720, 900];
export const ROAD_WIDTH = 16;

function makeSignTexture(text, bgColor = '#ff9933', textColor = '#111111') {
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
  ctx.font = 'bold 40px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorld(scene) {
  const colliders = [];
  const ramps = [];
  const landmarks = [];

  const totalSize = CITY_BOUND * 2 + 200;

  // Ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(totalSize + 300, totalSize + 300),
    new THREE.MeshLambertMaterial({ color: 0x4b7f3c })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Boundary walls
  const boundaryMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  const wallLen = CITY_BOUND * 2 + 24;
  [
    { x: 0, z: -CITY_BOUND - 8, w: wallLen, d: 6 },
    { x: 0, z: CITY_BOUND + 8, w: wallLen, d: 6 },
    { x: -CITY_BOUND - 8, z: 0, w: 6, d: wallLen },
    { x: CITY_BOUND + 8, z: 0, w: 6, d: wallLen },
  ].forEach((wc) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(wc.w, 8, wc.d), boundaryMat);
    wall.position.set(wc.x, 4, wc.z);
    scene.add(wall);
  });

  // Roads & Sidewalks (11x11 Highway & City Grid)
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x2b2d42 });
  const sidewalkMat = new THREE.MeshLambertMaterial({ color: 0x9ca3af });
  const roadSpan = CITY_BOUND * 2 + 16;

  ROAD_COORDS.forEach((coord) => {
    const swH = new THREE.Mesh(new THREE.BoxGeometry(roadSpan, 0.12, ROAD_WIDTH + 5), sidewalkMat);
    swH.position.set(0, 0.06, coord);
    swH.receiveShadow = true;
    scene.add(swH);

    const rH = new THREE.Mesh(new THREE.BoxGeometry(roadSpan, 0.16, ROAD_WIDTH), roadMat);
    rH.position.set(0, 0.08, coord);
    rH.receiveShadow = true;
    scene.add(rH);

    const swV = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 5, 0.12, roadSpan), sidewalkMat);
    swV.position.set(coord, 0.06, 0);
    swV.receiveShadow = true;
    scene.add(swV);

    const rV = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH, 0.16, roadSpan), roadMat);
    rV.position.set(coord, 0.08, 0);
    rV.receiveShadow = true;
    scene.add(rV);
  });

  // Instanced dashed center lines for high FPS
  const dashPositions = [];
  ROAD_COORDS.forEach((coord) => {
    for (let p = -CITY_BOUND + 15; p <= CITY_BOUND - 15; p += 18) {
      if (ROAD_COORDS.some((rc) => Math.abs(p - rc) < 12)) continue;
      dashPositions.push({ x: p, z: coord, rotY: 0 });
      dashPositions.push({ x: coord, z: p, rotY: Math.PI / 2 });
    }
  });
  const dashInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(7, 0.19, 0.4),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    dashPositions.length
  );
  const dummy = new THREE.Object3D();
  dashPositions.forEach((d, idx) => {
    dummy.position.set(d.x, 0.09, d.z);
    dummy.rotation.set(0, d.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(dashInst);

  // Central Chauk (Roundabout Monument at 0,0)
  const chaukBase = new THREE.Mesh(
    new THREE.CylinderGeometry(4.5, 5.0, 0.7, 24),
    new THREE.MeshLambertMaterial({ color: 0xd97706 })
  );
  chaukBase.position.set(0, 0.35, 0);
  chaukBase.castShadow = true;
  chaukBase.receiveShadow = true;
  scene.add(chaukBase);

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.75, 6.0, 12),
    new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
  );
  pillar.position.set(0, 3.4, 0);
  pillar.castShadow = true;
  scene.add(pillar);

  [0xff9933, 0xffffff, 0x138808].forEach((col, i) => {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.5, 0.12),
      new THREE.MeshLambertMaterial({ color: col })
    );
    stripe.position.set(1.3, 6.0 - i * 0.5, 0);
    scene.add(stripe);
  });
  colliders.push({ minX: -4.5, maxX: 4.5, minZ: -4.5, maxZ: 4.5 });

  // --- Stunt Ramps across the 20x City ---
  function addStuntRamp(x, z, width, length, height, dir = 'z+') {
    const rampLen = Math.hypot(length, height);
    const angle = Math.atan2(height, length);

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.3, rampLen),
      new THREE.MeshLambertMaterial({ color: 0xf97316 })
    );
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.85, 0.32, rampLen * 0.85),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    mesh.add(stripe);

    if (dir === 'z+') {
      mesh.position.set(x, height / 2, z);
      mesh.rotation.x = -angle;
    } else {
      mesh.geometry = new THREE.BoxGeometry(rampLen, 0.3, width);
      stripe.geometry = new THREE.BoxGeometry(rampLen * 0.85, 0.32, width * 0.85);
      mesh.position.set(x, height / 2, z);
      mesh.rotation.z = angle;
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const sup = new THREE.Mesh(
      new THREE.BoxGeometry(dir === 'z+' ? width : 0.7, height, dir === 'z+' ? 0.7 : width),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    if (dir === 'z+') sup.position.set(x, height / 2, z + length / 2 - 0.35);
    else sup.position.set(x + length / 2 - 0.35, height / 2, z);
    scene.add(sup);

    ramps.push({ x, z, width, length, height, dir });
  }

  [
    [0, 45, 6, 10, 3.0, 'z+'],
    [45, 0, 6, 10, 3.0, 'x+'],
    [-180, -90, 6, 11, 3.5, 'z+'],
    [180, 90, 6, 11, 3.5, 'z+'],
    [360, -270, 6.5, 12, 4.0, 'z+'],
    [-360, 270, 6.5, 12, 4.0, 'z+'],
    [-270, 360, 6.5, 12, 3.8, 'x+'],
    [270, -360, 6.5, 12, 3.8, 'x+'],
    [540, 90, 6.5, 12, 4.2, 'z+'],
    [-540, -90, 6.5, 12, 4.2, 'z+'],
    [720, -450, 7, 13, 4.5, 'z+'],
    [-720, 450, 7, 13, 4.5, 'z+'],
    [0, 630, 7, 13, 4.5, 'z+'],
    [630, 0, 7, 13, 4.5, 'x+'],
  ].forEach(([x, z, w, l, h, dir]) => addStuntRamp(x, z, w, l, h, dir));

  // Helper for Hero Landmarks
  function addLandmark(x, z, w, h, d, color, label, labelBg = '#ff9933', addTank = true) {
    const bldg = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color })
    );
    bldg.position.set(x, h / 2, z);
    bldg.castShadow = true;
    bldg.receiveShadow = true;
    scene.add(bldg);

    const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const rows = Math.max(1, Math.floor(h / 4.5));
    for (let r = 0; r < rows; r++) {
      const wy = 2.8 + r * 4;
      if (wy > h - 1.5) break;
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 1.3, d + 0.2), winMat);
      win.position.set(x, wy, z);
      scene.add(win);
    }

    if (addTank) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.1, 1.8, 12),
        new THREE.MeshLambertMaterial({ color: 0x111827 })
      );
      tank.position.set(x + w * 0.2, h + 0.9, z + d * 0.2);
      scene.add(tank);
    }

    const tex = makeSignTexture(label, labelBg, '#111111');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(w, 16), 3.0, 0.35),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    sign.position.set(x, Math.min(h - 1, 5.2), z + d / 2 + 0.25);
    scene.add(sign);
    landmarks.push({ name: label, x, z: z + d / 2 + 6 });

    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  // 12 Major Indian Landmarks spread across the 2.1km x 2.1km city
  addLandmark(-45, -45, 18, 7, 14, 0xf59e0b, '☕ राजू चाय टपरी', '#fde047', false);
  addLandmark(45, -45, 20, 8, 14, 0x10b981, '🍛 अपना देसी ढाबा', '#fb923c', true);
  addLandmark(-45, 45, 18, 8, 14, 0xe2e8f0, '🚓 पुलिस चौकी', '#60a5fa', true);
  addLandmark(45, 45, 18, 7, 14, 0xef4444, '⛽ भारत पेट्रोल पंप', '#facc15', false);

  addLandmark(270, -270, 32, 24, 24, 0x8b5cf6, '🏬 देसी मेगा मॉल', '#f472b6', true);
  addLandmark(-270, 270, 30, 12, 22, 0xfacc15, '🏫 सिटी स्कूल', '#fde047', true);
  addLandmark(-270, -270, 28, 18, 22, 0xf8fafc, '🏥 सिटी हॉस्पिटल', '#f87171', true);
  addLandmark(450, -90, 28, 11, 36, 0xd97706, '🚂 रेलवे स्टेशन', '#fb923c', false);
  addLandmark(270, 270, 26, 9, 22, 0x22c55e, '🌳 नेहरू पार्क', '#86efac', false);
  addLandmark(-630, 90, 40, 16, 40, 0x0284c7, '🏏 क्रिकेट स्टेडियम', '#38bdf8', false);
  addLandmark(630, 630, 44, 14, 34, 0x64748b, '✈️ देसी एयरपोर्ट', '#e2e8f0', false);
  addLandmark(-630, -630, 36, 20, 30, 0xb91c1c, '🏰 लाल किला पैलेस', '#fca5a5', false);

  // Procedural City Blocks using InstancedMesh for smooth 60fps
  const blockCenters = [-810, -630, -450, -270, -90, 90, 270, 450, 630, 810];
  const bldgConfigs = [];
  const palette = [
    new THREE.Color(0xfb7185),
    new THREE.Color(0x38bdf8),
    new THREE.Color(0xfbbf24),
    new THREE.Color(0x34d399),
    new THREE.Color(0xa78bfa),
    new THREE.Color(0xf97316),
    new THREE.Color(0x2dd4bf),
    new THREE.Color(0x60a5fa),
    new THREE.Color(0xe07a5f),
  ];

  let idx = 0;
  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Skip blocks occupied by main landmarks
      if (landmarks.some((lm) => Math.abs(lm.x - bx) < 60 && Math.abs(lm.z - bz) < 60)) {
        continue;
      }
      // Put 2 buildings per block for dense city feel
      for (let sub = 0; sub < 2; sub++) {
        const ox = sub === 0 ? -36 : 36;
        const oz = sub === 0 ? -32 : 32;
        const x = bx + ox;
        const z = bz + oz;
        const w = 22 + (idx % 4) * 5;
        const d = 22 + ((idx + 2) % 4) * 5;
        const h = 14 + (idx % 6) * 6;
        bldgConfigs.push({ x, z, w, h, d, color: palette[idx % palette.length] });
        colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
        idx++;
      }
    }
  }

  const bldgInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    bldgConfigs.length
  );
  bldgInst.castShadow = true;
  bldgInst.receiveShadow = true;

  bldgConfigs.forEach((b, i) => {
    dummy.position.set(b.x, b.h / 2, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(i, dummy.matrix);
    bldgInst.setColorAt(i, b.color);
  });
  scene.add(bldgInst);

  // Instanced Trees across blocks
  const treeCoords = [];
  for (let x = -870; x <= 870; x += 180) {
    for (let z = -870; z <= 870; z += 180) {
      const tx = x + 32;
      const tz = z - 32;
      treeCoords.push([tx, tz]);
      colliders.push({ minX: tx - 0.8, maxX: tx + 0.8, minZ: tz - 0.8, maxZ: tz + 0.8 });
    }
  }

  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.4, 0.5, 3, 7),
    new THREE.MeshLambertMaterial({ color: 0x78350f }),
    treeCoords.length
  );
  const crownInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(2.5),
    new THREE.MeshLambertMaterial({ color: 0x15803d }),
    treeCoords.length
  );
  treeCoords.forEach(([tx, tz], i) => {
    dummy.position.set(tx, 1.5, tz);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 4.2, tz);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunkInst);
  scene.add(crownInst);

  return { colliders, ramps, landmarks };
}

export function getGroundHeight(x, z, ramps) {
  let maxY = 0;
  for (const r of ramps) {
    if (r.dir === 'z+') {
      if (Math.abs(x - r.x) <= r.width / 2 && Math.abs(z - r.z) <= r.length / 2) {
        const t = (z - (r.z - r.length / 2)) / r.length;
        maxY = Math.max(maxY, t * r.height);
      }
    } else if (r.dir === 'x+') {
      if (Math.abs(z - r.z) <= r.width / 2 && Math.abs(x - r.x) <= r.length / 2) {
        const t = (x - (r.x - r.length / 2)) / r.length;
        maxY = Math.max(maxY, t * r.height);
      }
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
