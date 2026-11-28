import * as THREE from 'three';

export const CITY_BOUND = 230;
export const ROAD_COORDS = [-180, -120, -60, 0, 60, 120, 180];
export const ROAD_WIDTH = 14;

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
  ctx.font = 'bold 42px "Segoe UI", sans-serif';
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

  const totalSize = CITY_BOUND * 2 + 80;

  // Ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(totalSize + 100, totalSize + 100),
    new THREE.MeshLambertMaterial({ color: 0x4b7f3c })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Boundary walls
  const boundaryMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const wallLen = CITY_BOUND * 2 + 18;
  [
    { x: 0, z: -CITY_BOUND - 6, w: wallLen, d: 4 },
    { x: 0, z: CITY_BOUND + 6, w: wallLen, d: 4 },
    { x: -CITY_BOUND - 6, z: 0, w: 4, d: wallLen },
    { x: CITY_BOUND + 6, z: 0, w: 4, d: wallLen },
  ].forEach((wc) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(wc.w, 5, wc.d), boundaryMat);
    wall.position.set(wc.x, 2.5, wc.z);
    scene.add(wall);
  });

  // Roads & Sidewalks (7x7 Grid)
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x2b2d42 });
  const sidewalkMat = new THREE.MeshLambertMaterial({ color: 0x9ca3af });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const roadSpan = CITY_BOUND * 2 + 12;

  ROAD_COORDS.forEach((coord) => {
    const swH = new THREE.Mesh(new THREE.BoxGeometry(roadSpan, 0.12, ROAD_WIDTH + 4), sidewalkMat);
    swH.position.set(0, 0.06, coord);
    swH.receiveShadow = true;
    scene.add(swH);

    const rH = new THREE.Mesh(new THREE.BoxGeometry(roadSpan, 0.16, ROAD_WIDTH), roadMat);
    rH.position.set(0, 0.08, coord);
    rH.receiveShadow = true;
    scene.add(rH);

    for (let x = -CITY_BOUND + 10; x <= CITY_BOUND - 10; x += 12) {
      if (ROAD_COORDS.some((rc) => Math.abs(x - rc) < 9)) continue;
      const dash = new THREE.Mesh(new THREE.BoxGeometry(5, 0.18, 0.35), lineMat);
      dash.position.set(x, 0.09, coord);
      scene.add(dash);
    }

    const swV = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 4, 0.12, roadSpan), sidewalkMat);
    swV.position.set(coord, 0.06, 0);
    swV.receiveShadow = true;
    scene.add(swV);

    const rV = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH, 0.16, roadSpan), roadMat);
    rV.position.set(coord, 0.08, 0);
    rV.receiveShadow = true;
    scene.add(rV);

    for (let z = -CITY_BOUND + 10; z <= CITY_BOUND - 10; z += 12) {
      if (ROAD_COORDS.some((rc) => Math.abs(z - rc) < 9)) continue;
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 5), lineMat);
      dash.position.set(coord, 0.09, z);
      scene.add(dash);
    }
  });

  // Central Chauk (Roundabout Monument at 0,0)
  const chaukBase = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.6, 0.6, 24),
    new THREE.MeshLambertMaterial({ color: 0xd97706 })
  );
  chaukBase.position.set(0, 0.3, 0);
  chaukBase.castShadow = true;
  chaukBase.receiveShadow = true;
  scene.add(chaukBase);

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.7, 5.5, 12),
    new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
  );
  pillar.position.set(0, 3.2, 0);
  pillar.castShadow = true;
  scene.add(pillar);

  [0xff9933, 0xffffff, 0x138808].forEach((col, i) => {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.45, 0.12),
      new THREE.MeshLambertMaterial({ color: col })
    );
    stripe.position.set(1.2, 5.7 - i * 0.45, 0);
    scene.add(stripe);
  });
  colliders.push({ minX: -4.2, maxX: 4.2, minZ: -4.2, maxZ: 4.2 });

  // --- Stunt Ramps across the big map ---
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
    } else if (dir === 'x+') {
      mesh.geometry = new THREE.BoxGeometry(rampLen, 0.3, width);
      stripe.geometry = new THREE.BoxGeometry(rampLen * 0.85, 0.32, width * 0.85);
      mesh.position.set(x, height / 2, z);
      mesh.rotation.z = angle;
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const sup = new THREE.Mesh(
      new THREE.BoxGeometry(dir === 'z+' ? width : 0.6, height, dir === 'z+' ? 0.6 : width),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    if (dir === 'z+') sup.position.set(x, height / 2, z + length / 2 - 0.3);
    else sup.position.set(x + length / 2 - 0.3, height / 2, z);
    scene.add(sup);

    ramps.push({ x, z, width, length, height, dir });
  }

  // 8 Stunt Ramps
  addStuntRamp(0, 34, 5.5, 9, 2.8, 'z+');
  addStuntRamp(34, 0, 5.5, 9, 2.8, 'x+');
  addStuntRamp(-60, -25, 5.5, 10, 3.2, 'z+');
  addStuntRamp(60, 28, 5.5, 10, 3.2, 'z+');
  addStuntRamp(120, -90, 6.0, 11, 3.6, 'z+');
  addStuntRamp(-120, 90, 6.0, 11, 3.6, 'z+');
  addStuntRamp(-90, 120, 6.0, 11, 3.4, 'x+');
  addStuntRamp(90, -120, 6.0, 11, 3.4, 'x+');

  // Helper to add buildings
  function addBuilding(x, z, w, h, d, color, label = null, labelBg = '#ff9933', addTank = true) {
    const bldg = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color })
    );
    bldg.position.set(x, h / 2, z);
    bldg.castShadow = true;
    bldg.receiveShadow = true;
    scene.add(bldg);

    const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const rows = Math.max(1, Math.floor(h / 4));
    for (let r = 0; r < rows; r++) {
      const wy = 2.5 + r * 3.5;
      if (wy > h - 1.5) break;
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 1.2, d + 0.15), winMat);
      win.position.set(x, wy, z);
      scene.add(win);
    }

    if (addTank) {
      const tankColor = Math.random() > 0.5 ? 0x111827 : 0x2563eb;
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 0.9, 1.6, 12),
        new THREE.MeshLambertMaterial({ color: tankColor })
      );
      tank.position.set(x + w * 0.2, h + 0.8, z + d * 0.2);
      tank.castShadow = true;
      scene.add(tank);
    }

    if (label) {
      const tex = makeSignTexture(label, labelBg, '#111111');
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(w, 12), 2.4, 0.3),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      sign.position.set(x, Math.min(h - 1, 4.4), z + d / 2 + 0.2);
      scene.add(sign);
      landmarks.push({ name: label, x, z: z + d / 2 + 4 });
    }

    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    });
  }

  // Inner Landmarks
  addBuilding(-28, -28, 14, 6, 10, 0xf59e0b, '☕ राजू चाय टपरी', '#fde047', false);
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.25, 4),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 })
  );
  awning.position.set(-28, 3.2, -21);
  scene.add(awning);

  addBuilding(30, -28, 16, 7, 12, 0x10b981, '🍛 अपना देसी ढाबा', '#fb923c', true);
  addBuilding(-30, 28, 15, 7, 12, 0xe2e8f0, '🚓 पुलिस चौकी', '#60a5fa', true);
  addBuilding(30, 30, 14, 6, 10, 0xef4444, '⛽ भारत पेट्रोल पंप', '#facc15', false);

  // New Expanded City Landmarks!
  addBuilding(90, -90, 22, 18, 18, 0x8b5cf6, '🏬 देसी मेगा मॉल', '#f472b6', true);
  addBuilding(-90, 90, 22, 10, 16, 0xfacc15, '🏫 सिटी स्कूल', '#fde047', true);
  addBuilding(-90, -90, 20, 14, 16, 0xf8fafc, '🏥 सिटी हॉस्पिटल', '#f87171', true);
  addBuilding(150, -30, 18, 9, 24, 0xd97706, '🚂 रेलवे स्टेशन', '#fb923c', false);
  addBuilding(90, 90, 18, 8, 16, 0x22c55e, '🌳 नेहरू पार्क', '#86efac', false);

  // Populate city blocks procedurally with varied colorful Indian apartments & shops
  const blockColors = [
    0xfb7185, 0x38bdf8, 0xfbbf24, 0x34d399,
    0xa78bfa, 0xf97316, 0x2dd4bf, 0xf43f5e,
    0x60a5fa, 0x4ade80, 0xe879f9, 0xe07a5f,
  ];
  const blockCenters = [-150, -90, -30, 30, 90, 150];
  let colorIdx = 0;

  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Skip blocks that already have main landmarks
      if (
        (Math.abs(bx) === 30 && Math.abs(bz) === 30) ||
        (Math.abs(bx) === 90 && Math.abs(bz) === 90) ||
        (bx === 150 && bz === -30)
      ) {
        continue;
      }

      const w = 14 + (colorIdx % 3) * 3;
      const d = 14 + ((colorIdx + 1) % 3) * 3;
      const h = 10 + (colorIdx % 5) * 4;
      const col = blockColors[colorIdx % blockColors.length];
      addBuilding(bx, bz, w, h, d, col);
      colorIdx++;
    }
  }

  // Trees along roads
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
  for (let x = -165; x <= 165; x += 60) {
    for (let z = -165; z <= 165; z += 60) {
      const tx = x + 15;
      const tz = z + 15;
      if (ROAD_COORDS.some((rc) => Math.abs(tx - rc) < 10 || Math.abs(tz - rc) < 10)) continue;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.6, 8), trunkMat);
      trunk.position.set(tx, 1.3, tz);
      trunk.castShadow = true;
      scene.add(trunk);

      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1), leafMat);
      crown.position.set(tx, 3.6, tz);
      crown.castShadow = true;
      scene.add(crown);

      colliders.push({ minX: tx - 0.6, maxX: tx + 0.6, minZ: tz - 0.6, maxZ: tz + 0.6 });
    }
  }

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
