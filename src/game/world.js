import * as THREE from 'three';
import govardhanMap from '../data/govardhanMap.json';
import govardhanPlaces from '../data/govardhanPlaces.json';
import govardhanBuildings from '../data/govardhanBuildings.json';

export const CITY_BOUND = govardhanMap.bound || 1450;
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

  const nx = bestCx + ((x - bestCx) / dist) * bestHalfW;
  const nz = bestCz + ((z - bestCz) / dist) * bestHalfW;
  return { x: nx, z: nz, hitEdge: true };
}

const facadeTextureCache = new Map();

function getFacadeTexture(baseColor = '#fef3c7', style = 'house') {
  const key = `${baseColor}_${style}`;
  if (facadeTextureCache.has(key)) return facadeTextureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Wall base
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal floor lines
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 64; y < 256; y += 64) {
    ctx.fillRect(0, y, 256, 4);
  }

  // Windows on upper floors
  for (let row = 0; row < 3; row++) {
    const wy = 18 + row * 64;
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 60;
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx - 2, wy - 2, 34, 34);
      ctx.fillStyle = (row + col) % 2 === 0 ? '#fef08a' : '#bae6fd';
      ctx.fillRect(wx, wy, 30, 30);
      ctx.fillStyle = '#475569';
      ctx.fillRect(wx + 14, wy, 2, 30);
      ctx.fillRect(wx, wy + 14, 30, 2);
    }
  }

  // Ground floor: shop shutters or house door
  if (style === 'shop') {
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 192, 256, 14);
    for (let sx = 12; sx < 240; sx += 78) {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(sx, 208, 64, 48);
      ctx.fillStyle = '#475569';
      for (let ly = 214; ly < 254; ly += 6) {
        ctx.fillRect(sx + 2, ly, 60, 2);
      }
    }
  } else {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(108, 206, 40, 50);
    ctx.fillStyle = '#334155';
    ctx.fillRect(30, 210, 40, 28);
    ctx.fillRect(186, 210, 40, 28);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  facadeTextureCache.set(key, tex);
  return tex;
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

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, y, 8),
    new THREE.MeshLambertMaterial({ color: 0x334155 })
  );
  post.position.set(x, y / 2, z);
  scene.add(post);
}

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

function makeSandstoneParkingTexture(style = 'bay') {
  const key = `sandstone_parking_${style}`;
  if (facadeTextureCache.has(key)) return facadeTextureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Warm dusty terracotta/red sandstone base matching Govardhan Bus Stand
  ctx.fillStyle = '#b45a4a';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle stone block texture
  ctx.strokeStyle = 'rgba(80, 25, 18, 0.14)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Cream/off-white horizontal cornice bands for 3 stories
  const bandYs = [4, 86, 168, 246];
  for (const by of bandYs) {
    ctx.fillStyle = '#f5e6d3';
    ctx.fillRect(0, by, 256, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(0, by + 7, 256, 3);
  }

  // Framed windows across 3 floors
  const cols = style === 'recessed' ? 6 : 4;
  const stepX = 256 / cols;
  for (let row = 0; row < 3; row++) {
    const wy = 24 + row * 82;
    const winW = style === 'recessed' ? 22 : 34;
    const winH = style === 'recessed' ? 30 : 38;
    for (let col = 0; col < cols; col++) {
      const wx = col * stepX + (stepX - winW) / 2;
      // Outer cream sandstone frame
      ctx.fillStyle = '#f5e6d3';
      ctx.fillRect(wx - 4, wy - 4, winW + 8, winH + 8);
      // Dark window recess
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx, wy, winW, winH);
      // Inner white mullion
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(wx + winW / 2 - 1, wy, 2, winH);
      ctx.fillRect(wx, wy + winH / 2 - 1, winW, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  facadeTextureCache.set(key, tex);
  return tex;
}

function buildParkedEvBus(x, z, rotY) {
  const bus = new THREE.Group();
  bus.position.set(x, 0, z);
  bus.rotation.y = rotY;

  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b }); // Bright orange-yellow EV bus
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const bumperMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.3, 9.2), bodyMat);
  body.position.y = 1.65;
  body.castShadow = true;
  bus.add(body);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 8.9), roofMat);
  roof.position.y = 2.9;
  bus.add(roof);

  // Front & rear windshields
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.15, 0.12), glassMat);
  frontGlass.position.set(0, 2.05, 4.61);
  bus.add(frontGlass);

  // Side windows strip
  [-1.31, 1.31].forEach((sx) => {
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 7.6), glassMat);
    sideGlass.position.set(sx, 2.05, -0.1);
    bus.add(sideGlass);
  });

  // LED route board
  const routeBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.28, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  routeBoard.position.set(0, 2.7, 4.62);
  bus.add(routeBoard);

  // Bumpers & 4 wheels
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.35, 0.25), bumperMat);
  frontBumper.position.set(0, 0.65, 4.65);
  bus.add(frontBumper);

  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.32, 12);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  [
    [-1.25, 0.48, 2.7],
    [1.25, 0.48, 2.7],
    [-1.25, 0.48, -2.7],
    [1.25, 0.48, -2.7],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    bus.add(w);
  });

  return bus;
}

function makeMuralWallTexture() {
  const key = 'braj_mural_wall';
  if (facadeTextureCache.has(key)) return facadeTextureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Red-brown brick base
  ctx.fillStyle = '#9a4a3a';
  ctx.fillRect(0, 0, 512, 128);

  // 4 colorful Braj/Krishna mural panels with brick pillars between them
  const panelColors = [
    ['#ea580c', '#facc15', '#1d4ed8'],
    ['#db2777', '#fde047', '#16a34a'],
    ['#9333ea', '#fb923c', '#38bdf8'],
    ['#dc2626', '#fef08a', '#0284c7'],
  ];
  for (let i = 0; i < 4; i++) {
    const px = 12 + i * 124;
    // Recessed cream border
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(px, 14, 108, 96);
    // Gradient/artistic mural background
    const [c1, c2, c3] = panelColors[i];
    ctx.fillStyle = c1;
    ctx.fillRect(px + 4, 18, 100, 88);
    // Stylized sun/halo & silhouettes
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.arc(px + 54, 48, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c3;
    ctx.beginPath();
    ctx.arc(px + 44, 72, 14, 0, Math.PI * 2);
    ctx.arc(px + 64, 74, 13, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  facadeTextureCache.set(key, tex);
  return tex;
}

function makeBrickMarketTexture() {
  const key = 'govardhan_brick_market';
  if (facadeTextureCache.has(key)) return facadeTextureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Raw exposed Indian brick wall
  ctx.fillStyle = '#8c4435';
  ctx.fillRect(0, 0, 256, 256);

  // Brick mortar lines & weathered patches
  ctx.fillStyle = 'rgba(40, 15, 10, 0.22)';
  for (let y = 0; y < 256; y += 12) {
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.fillStyle = 'rgba(210, 180, 160, 0.14)';
  ctx.fillRect(20, 24, 90, 60);
  ctx.fillRect(150, 40, 75, 45);

  // Upper floor windows
  for (let col = 0; col < 3; col++) {
    const wx = 24 + col * 82;
    ctx.fillStyle = '#334155';
    ctx.fillRect(wx, 48, 36, 42);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(wx + 4, 52, 28, 34);
  }

  // Ground floor corrugated shop shutters
  for (let sx = 12; sx < 240; sx += 78) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(sx, 148, 66, 108);
    ctx.fillStyle = '#334155';
    for (let ly = 154; ly < 254; ly += 7) {
      ctx.fillRect(sx + 2, ly, 62, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  facadeTextureCache.set(key, tex);
  return tex;
}

function buildPoliceBarricade(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const frameMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  // Side legs
  [-1.35, 1.35].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.25, 0.65), frameMat);
    leg.position.set(lx, 0.62, 0);
    g.add(leg);
  });
  // Sign plate
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.8, 0.08),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('कृपया रुकिए • यातायात पुलिस मथुरा', '#dc2626', '#fef08a') })
  );
  plate.position.set(0, 0.82, 0);
  g.add(plate);
  return g;
}

function buildParkedERickshaw(x, z, rotY = 0, bodyColor = 0xdc2626) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.85, 2.2),
    new THREE.MeshLambertMaterial({ color: bodyColor })
  );
  body.position.y = 0.72;
  body.castShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.1, 2.25),
    new THREE.MeshLambertMaterial({ color: 0xf8fafc })
  );
  roof.position.y = 1.85;
  g.add(roof);

  // 4 thin canopy poles
  [
    [-0.52, 0.95],
    [0.52, 0.95],
    [-0.52, -0.95],
    [0.52, -0.95],
  ].forEach(([px, pz]) => {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    pole.position.set(px, 1.4, pz);
    g.add(pole);
  });

  // 3 wheels
  const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10);
  const wMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  [
    [0, 0.24, 0.95],
    [-0.55, 0.24, -0.75],
    [0.55, 0.24, -0.75],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wGeo, wMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    g.add(w);
  });

  return g;
}

function buildBusStand(scene, colliders, x, z, name) {
  // Aligned with MDR94W / Mathura-Govardhan Rd (-0.35 rad)
  const yardGroup = new THREE.Group();
  yardGroup.position.set(x, 0, z);
  yardGroup.rotation.y = -0.35;

  const sandstoneMat = new THREE.MeshLambertMaterial({ color: 0xb45a4a });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xf5e6d3 });
  const bayTex = makeSandstoneParkingTexture('bay');
  const recessedTex = makeSandstoneParkingTexture('recessed');
  const bayMat = new THREE.MeshLambertMaterial({ map: bayTex });
  const recessedMat = new THREE.MeshLambertMaterial({ map: recessedTex });

  // Wide Paved Concrete Plaza covering Bus Stand, Mural Wall & Market Frontage (Zero green grass gap!)
  const plazaFloor = new THREE.Mesh(
    new THREE.BoxGeometry(220, 0.11, 96),
    new THREE.MeshLambertMaterial({ color: 0x64748b })
  );
  plazaFloor.position.set(-55, 0.055, -20);
  plazaFloor.receiveShadow = true;
  yardGroup.add(plazaFloor);

  // Paved Bus Stand Yard Floor
  const yardFloor = new THREE.Mesh(
    new THREE.BoxGeometry(36, 0.14, 54),
    new THREE.MeshLambertMaterial({ color: 0x475569 })
  );
  yardFloor.position.set(0, 0.07, 0);
  yardFloor.receiveShadow = true;
  yardGroup.add(yardFloor);

  // Yellow-Black Striped High-Mast Curb Base + Divider (matches Street View foreground)
  const yellowMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const blackMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.55, 2.2),
      i % 2 === 0 ? yellowMat : blackMat
    );
    seg.position.set(0, 0.28, -14 + i * 2.2);
    seg.castShadow = true;
    yardGroup.add(seg);
  }

  // Yellow-Black Striped MDR94W Road Divider along road frontage
  for (let dx = -148; dx <= 34; dx += 3.0) {
    const divSeg = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.45, 1.1),
      Math.floor((dx + 180) / 3) % 2 === 0 ? yellowMat : blackMat
    );
    divSeg.position.set(dx, 0.23, -44);
    divSeg.castShadow = true;
    yardGroup.add(divSeg);
  }

  const highMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.38, 22, 10),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
  );
  highMast.position.set(0, 11, -13);
  highMast.castShadow = true;
  yardGroup.add(highMast);

  const mastLights = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 0.5, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  mastLights.position.set(0, 22, -13);
  yardGroup.add(mastLights);

  // White Bus Bay Lines
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let bz = -12; bz <= 16; bz += 8) {
    const bayLeft = new THREE.Mesh(new THREE.BoxGeometry(9, 0.16, 0.28), lineMat);
    bayLeft.position.set(-7, 0.08, bz);
    bayLeft.rotation.y = 0.35;
    yardGroup.add(bayLeft);

    const bayRight = new THREE.Mesh(new THREE.BoxGeometry(9, 0.16, 0.28), lineMat);
    bayRight.position.set(7, 0.08, bz);
    bayRight.rotation.y = 0.35;
    yardGroup.add(bayRight);
  }

  // Grand 3-Story Red Sandstone Multilevel Parking / Terminal Building
  // Recessed core block
  const mainBldg = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 46), recessedMat);
  mainBldg.position.set(-23, 8, -8);
  mainBldg.castShadow = true;
  mainBldg.receiveShadow = true;
  yardGroup.add(mainBldg);

  // 3 Projecting Front Bays (gives the stepped Street View silhouette)
  [-24, -10, 6].forEach((bz) => {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(5.5, 16.4, 10.5), bayMat);
    bay.position.set(-13.5, 8.2, bz);
    bay.castShadow = true;
    bay.receiveShadow = true;
    yardGroup.add(bay);
  });

  // Curved / Rounded Road-Facing Corner on the -z, +x edge
  const cornerCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(4.5, 4.5, 16.4, 16),
    bayMat
  );
  cornerCyl.position.set(-15.5, 8.2, -29);
  cornerCyl.castShadow = true;
  yardGroup.add(cornerCyl);

  // Road-facing (-z) High Hindi Signboard on the Parking Wall
  const parkingWallSign = new THREE.Mesh(
    new THREE.BoxGeometry(12, 2.4, 0.3),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('🅿️ मल्टीलेवल कार पार्किंग • गोवर्धन', '#7f1d1d', '#fef3c7') })
  );
  parkingWallSign.position.set(-23, 12.2, -31.1);
  yardGroup.add(parkingWallSign);

  // Rooftop Square Chhatri Towers with White Trim Bands & Framed Windows
  [-24, 6].forEach((tz) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.8, 6.2), bayMat);
    tower.position.set(-14.5, 18.8, tz);
    tower.castShadow = true;
    yardGroup.add(tower);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, 6.8), trimMat);
    trim.position.set(-14.5, 21.4, tz);
    yardGroup.add(trim);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.6, 5.4), sandstoneMat);
    cap.position.set(-14.5, 21.9, tz);
    yardGroup.add(cap);
  });

  // Ground-floor Veranda Porch + Sandstone Jali Parapet + Green Shop Signboard Strip
  const veranda = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.6, 46), sandstoneMat);
  veranda.position.set(-9.5, 4.3, -8);
  veranda.castShadow = true;
  yardGroup.add(veranda);

  // Balcony Jali Parapet on top of Veranda
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.15, 46), trimMat);
  parapet.position.set(-6.5, 5.15, -8);
  yardGroup.add(parapet);

  // Long Green Shop Signboard Strip along Veranda Front (as seen in Street View)
  const shopStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 1.1, 44),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('राधिका मिष्ठान एवं जलपान • गोवर्धन बस स्टैंड', '#15803d', '#fef08a') })
  );
  shopStrip.position.set(-6.2, 4.1, -8);
  yardGroup.add(shopStrip);

  // Shop Awnings & Shutters under Veranda
  for (let sz = -26; sz <= 10; sz += 9) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.22, 7.2),
      new THREE.MeshLambertMaterial({ color: sz % 2 === 0 ? 0xea580c : 0xdc2626 })
    );
    awning.position.set(-7.6, 3.1, sz);
    awning.rotation.z = -0.25;
    yardGroup.add(awning);
  }

  // Two Parked Orange-Yellow EV City Buses in the Bus Stand Bays
  yardGroup.add(buildParkedEvBus(-3.2, -5.5, -0.25));
  yardGroup.add(buildParkedEvBus(8.2, -10.5, -0.35));

  // Low Red Sandstone Arcade + Domed Chhatri Pavilion (Left side in Street View)
  const arcade = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 36), sandstoneMat);
  arcade.position.set(22, 2.5, 4);
  arcade.castShadow = true;
  yardGroup.add(arcade);

  const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 4, 8), sandstoneMat);
  domeBase.position.set(20, 2, -16);
  yardGroup.add(domeBase);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    sandstoneMat
  );
  dome.position.set(20, 4.2, -16);
  yardGroup.add(dome);

  // Enquiry Booth in the yard
  const enquiryBody = new THREE.Mesh(
    new THREE.BoxGeometry(5, 3.4, 4.5),
    new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
  );
  enquiryBody.position.set(-4, 1.7, -18);
  yardGroup.add(enquiryBody);

  // --- Stretch Past the Parking Building (exact Street View match) ---
  // 1. Parking Driveway + Yellow-Black Speed Breaker + Guard/Chai Tarp Stall
  const sideRoad = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.15, 58),
    new THREE.MeshLambertMaterial({ color: 0x334155 })
  );
  sideRoad.position.set(-40, 0.075, -2);
  sideRoad.receiveShadow = true;
  yardGroup.add(sideRoad);

  for (let bx = -44; bx <= -36; bx += 1.2) {
    const bump = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.22, 0.9),
      Math.floor(bx) % 2 === 0 ? yellowMat : blackMat
    );
    bump.position.set(bx, 0.14, -27);
    yardGroup.add(bump);
  }

  const guardStall = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 2.4, 3.2),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  guardStall.position.set(-34.5, 1.2, -26);
  yardGroup.add(guardStall);

  // 2. Braj Mural Boundary Wall + Large Leafy Shade Tree + 2-Story Brick House Behind
  const muralWall = new THREE.Mesh(
    new THREE.BoxGeometry(24, 3.2, 0.7),
    new THREE.MeshLambertMaterial({ map: makeMuralWallTexture() })
  );
  muralWall.position.set(-57, 1.6, -24);
  muralWall.castShadow = true;
  muralWall.receiveShadow = true;
  yardGroup.add(muralWall);

  const treeTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.65, 6.5, 8),
    new THREE.MeshLambertMaterial({ color: 0x5c4033 })
  );
  treeTrunk.position.set(-55, 3.25, -21);
  treeTrunk.castShadow = true;
  yardGroup.add(treeTrunk);

  const foliageMat = new THREE.MeshLambertMaterial({ color: 0x3f6212 });
  [
    [-55, 8.2, -21, 5.2],
    [-59, 7.2, -22, 4.0],
    [-51, 7.4, -20, 4.2],
  ].forEach(([tx, ty, tz, r]) => {
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), foliageMat);
    canopy.position.set(tx, ty, tz);
    canopy.castShadow = true;
    yardGroup.add(canopy);
  });

  const brickMat = new THREE.MeshLambertMaterial({ map: makeBrickMarketTexture() });
  const backBrickHouse = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 11), brickMat);
  backBrickHouse.position.set(-57, 3.75, -14);
  backBrickHouse.castShadow = true;
  yardGroup.add(backBrickHouse);

  // 3. Blue-Tarp Tea Stall + White-Washed Shop + "Prince General Store" 2-Story Brick/Plaster Building
  const blueTarp = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.14, 5.2),
    new THREE.MeshLambertMaterial({ color: 0x2563eb })
  );
  blueTarp.position.set(-69.5, 2.75, -26.5);
  blueTarp.rotation.x = 0.18;
  yardGroup.add(blueTarp);

  // Roadside Electric Pole with Dark-Brown Vertical Signboard (right beside blue tarp)
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const elecPole1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 10.5, 8), poleMat);
  elecPole1.position.set(-72.2, 5.25, -27.5);
  elecPole1.castShadow = true;
  yardGroup.add(elecPole1);

  const poleSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 2.3, 0.18),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('श्री गिरिराज\nधाम →', '#451a03', '#fef3c7') })
  );
  poleSign.position.set(-72.2, 5.4, -27.8);
  yardGroup.add(poleSign);

  // 3a. White-Washed Single-Story Shop with Concrete Chhajja & Brick Parapet
  const whiteShopMat = new THREE.MeshLambertMaterial({ color: 0xe7e5e4 });
  const whiteShop = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.2, 10.5), whiteShopMat);
  whiteShop.position.set(-76.5, 2.1, -21.5);
  whiteShop.castShadow = true;
  yardGroup.add(whiteShop);

  const whiteShopDoor = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 3.0, 0.4),
    new THREE.MeshLambertMaterial({ color: 0x1c1917 })
  );
  whiteShopDoor.position.set(-76.2, 1.5, -26.7);
  yardGroup.add(whiteShopDoor);

  const iceBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 1.0, 0.9),
    new THREE.MeshLambertMaterial({ color: 0xf8fafc })
  );
  iceBox.position.set(-79.2, 0.5, -27.3);
  yardGroup.add(iceBox);

  const whiteChhajja = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.35, 1.8),
    new THREE.MeshLambertMaterial({ color: 0xd6d3d1 })
  );
  whiteChhajja.position.set(-76.5, 4.25, -27.2);
  yardGroup.add(whiteChhajja);

  const whiteBrickParapet = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 1.15, 10.5),
    new THREE.MeshLambertMaterial({ color: 0x8c4435 })
  );
  whiteBrickParapet.position.set(-76.5, 4.85, -21.5);
  yardGroup.add(whiteBrickParapet);

  const yellowSideBanner = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.4, 0.2),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('शीतल पेय', '#facc15', '#b91c1c') })
  );
  yellowSideBanner.position.set(-79.6, 2.8, -26.85);
  yardGroup.add(yellowSideBanner);

  // 3b. "प्रिंस सामान्य स्टोर" (Prince General Store) — 2-Story Brick + Grey-Plaster Building
  const princeBase = new THREE.Mesh(new THREE.BoxGeometry(12.5, 4.2, 11.5), brickMat);
  princeBase.position.set(-87.2, 2.1, -20.5);
  princeBase.castShadow = true;
  yardGroup.add(princeBase);

  // Yellow & Red Ground-Floor Awning Banner
  const princeBanner = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 1.45, 0.35),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('प्रिंस सामान्य स्टोर • कोल्ड ड्रिंक्स', '#facc15', '#dc2626') })
  );
  princeBanner.position.set(-87.2, 3.65, -26.5);
  princeBanner.rotation.x = 0.2;
  yardGroup.add(princeBanner);

  // Upper Floor Left: Exposed Red-Brick Wall + Maroon Signboard
  const princeUpperBrick = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 11.2), brickMat);
  princeUpperBrick.position.set(-84.5, 6.4, -20.5);
  princeUpperBrick.castShadow = true;
  yardGroup.add(princeUpperBrick);

  const upperMaroonSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 1.2, 0.2),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('गोवर्धन धाम', '#7f1d1d', '#fef3c7') })
  );
  upperMaroonSign.position.set(-85.5, 6.2, -26.2);
  yardGroup.add(upperMaroonSign);

  // Upper Floor Right: Light Grey/Pale-Blue Plastered Room + Chhajja Overhang
  const princeUpperGrey = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 4.1, 11.2),
    new THREE.MeshLambertMaterial({ color: 0xcbd5e1 })
  );
  princeUpperGrey.position.set(-90.8, 6.25, -20.5);
  princeUpperGrey.castShadow = true;
  yardGroup.add(princeUpperGrey);

  const greyChhajja = new THREE.Mesh(
    new THREE.BoxGeometry(6.0, 0.32, 1.8),
    new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
  );
  greyChhajja.position.set(-90.8, 8.2, -26.6);
  yardGroup.add(greyChhajja);

  // 3c. Small Green-Awning Shop (between Prince Store & Bajrang Dhaba)
  const smallShop = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.4, 11.5), brickMat);
  smallShop.position.set(-96.8, 2.2, -20.5);
  smallShop.castShadow = true;
  yardGroup.add(smallShop);

  const greenAwning = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.25, 2.2),
    new THREE.MeshLambertMaterial({ color: 0x16a34a })
  );
  greenAwning.position.set(-96.8, 3.2, -27.0);
  greenAwning.rotation.x = 0.22;
  yardGroup.add(greenAwning);

  // 3d. "श्री बजरंग ढाबा" (Bajrang Dhaba) — Prominent 2-Story Restaurant
  const dhabaGround = new THREE.Mesh(
    new THREE.BoxGeometry(20, 4.4, 12),
    new THREE.MeshLambertMaterial({ color: 0x991b1b })
  );
  dhabaGround.position.set(-110.2, 2.2, -20.5);
  dhabaGround.castShadow = true;
  yardGroup.add(dhabaGround);

  const dhabaUpper = new THREE.Mesh(
    new THREE.BoxGeometry(20, 4.0, 11.6),
    new THREE.MeshLambertMaterial({ color: 0xf8fafc })
  );
  dhabaUpper.position.set(-110.2, 6.4, -20.5);
  dhabaUpper.castShadow = true;
  yardGroup.add(dhabaUpper);

  // Two huge Red/Maroon Rooftop Signboards: "बजरंग ढाबा"
  const dhabaTopLeft = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 2.2, 0.3),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('बजरंग ढाबा', '#b91c1c', '#ffffff') })
  );
  dhabaTopLeft.position.set(-105.0, 7.6, -26.4);
  yardGroup.add(dhabaTopLeft);

  const dhabaTopRight = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 2.4, 0.3),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('बजरंग ढाबा • घर जैसा स्वाद', '#b91c1c', '#ffffff') })
  );
  dhabaTopRight.position.set(-114.8, 7.8, -26.4);
  yardGroup.add(dhabaTopRight);

  // Ground-floor Signboards: Left Black ("श्री बजरंग ढाबा") + Right Yellow ("फैमिली रेस्टोरेंट")
  const dhabaSignLeft = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 1.5, 0.3),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('श्री बजरंग ढाबा', '#18181b', '#facc15') })
  );
  dhabaSignLeft.position.set(-104.5, 3.8, -26.7);
  yardGroup.add(dhabaSignLeft);

  const dhabaSignRight = new THREE.Mesh(
    new THREE.BoxGeometry(11.0, 1.6, 0.3),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('बजरंग ढाबा • फैमिली रेस्टोरेंट', '#facc15', '#18181b') })
  );
  dhabaSignRight.position.set(-114.2, 3.7, -26.7);
  yardGroup.add(dhabaSignRight);

  // Red-Cloth Street Food Cart (Thela) + Blue Water Drum in front of Bajrang Dhaba
  const thelaBody = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.9, 1.8),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 })
  );
  thelaBody.position.set(-110.5, 0.95, -29.2);
  yardGroup.add(thelaBody);

  const waterDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.95, 10),
    new THREE.MeshLambertMaterial({ color: 0x2563eb })
  );
  waterDrum.position.set(-116.5, 0.48, -29.2);
  yardGroup.add(waterDrum);

  // 3e. "श्री जी धाम" / Ashirvad Blue-Painted 2-Story Building + Slanted Stall Shade
  const shreeJiBldg = new THREE.Mesh(
    new THREE.BoxGeometry(12.5, 8.2, 11.8),
    new THREE.MeshLambertMaterial({ color: 0x0284c7 })
  );
  shreeJiBldg.position.set(-126.8, 4.1, -20.5);
  shreeJiBldg.castShadow = true;
  yardGroup.add(shreeJiBldg);

  const shreeJiSign = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.5, 0.25),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('श्री जी धाम', '#facc15', '#b91c1c') })
  );
  shreeJiSign.position.set(-128.5, 4.6, -26.5);
  yardGroup.add(shreeJiSign);

  const ashirvadHeader = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 1.4, 0.25),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('ashirvad pipes', '#0369a1', '#fb923c') })
  );
  ashirvadHeader.position.set(-126.8, 7.3, -26.5);
  yardGroup.add(ashirvadHeader);

  const stallCanopy = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 0.14, 5.2),
    new THREE.MeshLambertMaterial({ color: 0x57534e })
  );
  stallCanopy.position.set(-126.8, 2.7, -28.2);
  stallCanopy.rotation.x = 0.22;
  yardGroup.add(stallCanopy);

  // 3f. Rightmost Pale-Mint/Cream Building with "LUX" & "ashirvad" Wall Paintings
  const luxBldg = new THREE.Mesh(
    new THREE.BoxGeometry(13.5, 9.2, 12),
    new THREE.MeshLambertMaterial({ color: 0xd1fae5 })
  );
  luxBldg.position.set(-140.2, 4.6, -20.5);
  luxBldg.castShadow = true;
  yardGroup.add(luxBldg);

  const luxBanner = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 2.8, 0.25),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('LUX गंजी', '#facc15', '#dc2626') })
  );
  luxBanner.position.set(-141.5, 6.8, -26.6);
  yardGroup.add(luxBanner);

  const ashirvadWall = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 3.2, 0.25),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('ashirvad by aliaxis', '#0284c7', '#ffffff') })
  );
  ashirvadWall.position.set(-141.5, 2.4, -26.6);
  yardGroup.add(ashirvadWall);

  const elecPole2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 10.5, 8),
    new THREE.MeshLambertMaterial({ color: 0x64748b })
  );
  elecPole2.position.set(-95, 5.25, -27.5);
  yardGroup.add(elecPole2);

  const overheadWire = new THREE.Mesh(
    new THREE.BoxGeometry(68, 0.05, 0.05),
    new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  overheadWire.position.set(-106, 9.8, -27.5);
  yardGroup.add(overheadWire);

  // 4. Yellow Mathura Traffic Police Barricades + E-Rickshaw (Toto) Stand
  yardGroup.add(buildPoliceBarricade(-52, -32.5, 0.25));
  yardGroup.add(buildPoliceBarricade(-62, -33.5, 0.05));

  yardGroup.add(buildParkedERickshaw(-56, -29.5, 0.1, 0x1d4ed8));
  yardGroup.add(buildParkedERickshaw(-67, -31.5, 1.45, 0x0d9488));
  yardGroup.add(buildParkedERickshaw(-73, -31.5, 1.5, 0xdc2626));
  yardGroup.add(buildParkedERickshaw(-79, -31.5, 1.55, 0xdc2626));

  // 5. Tall Overhead Steel Gantry Frame on MDR94W Divider (Multilevel Car Parking Sign)
  const gantryMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  [-48, -44].forEach((gx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 12.5, 0.45), gantryMat);
    leg.position.set(gx, 6.25, -44);
    leg.castShadow = true;
    yardGroup.add(leg);
  });
  const gantryTruss = new THREE.Mesh(new THREE.BoxGeometry(12, 3.4, 0.4), gantryMat);
  gantryTruss.position.set(-46, 11.2, -44);
  yardGroup.add(gantryTruss);

  const gantryYellowBoard = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.6, 0.3),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('मल्टीलेवल\nकार पार्किंग', '#fef08a', '#b91c1c') })
  );
  gantryYellowBoard.position.set(-46, 7.8, -44);
  yardGroup.add(gantryYellowBoard);

  const gantryArrowBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.4, 0.3),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('← पार्किंग', '#f8fafc', '#dc2626') })
  );
  gantryArrowBoard.position.set(-46, 3.6, -44);
  yardGroup.add(gantryArrowBoard);

  // --- Opposite Side of Mathura-Govardhan Rd (flush with paved plaza, zero green gap) ---
  // 1. Divine Restaurant (Left side across the road)
  const divineBody = new THREE.Mesh(
    new THREE.BoxGeometry(14, 6.5, 12),
    new THREE.MeshLambertMaterial({ color: 0x292524 })
  );
  divineBody.position.set(-14, 3.25, -66);
  divineBody.castShadow = true;
  yardGroup.add(divineBody);

  const divineSign = new THREE.Mesh(
    new THREE.BoxGeometry(13.5, 2.4, 0.4),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('🍽️ Divine Restaurant', '#1c1917', '#fbbf24') })
  );
  divineSign.position.set(-14, 5.2, -59.8);
  yardGroup.add(divineSign);

  const greenTurf = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.08, 3.5),
    new THREE.MeshLambertMaterial({ color: 0x16a34a })
  );
  greenTurf.position.set(-14, 0.08, -58.2);
  yardGroup.add(greenTurf);

  // Tall Roadside Billboard beside Divine Restaurant
  const bbPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.3, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0x475569 })
  );
  bbPole.position.set(-25, 5, -63);
  yardGroup.add(bbPole);

  const bbBoard = new THREE.Mesh(
    new THREE.BoxGeometry(8, 4.5, 0.35),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('श्री गिरिराज जी धाम', '#fef08a', '#b91c1c') })
  );
  bbBoard.position.set(-25, 8.2, -63);
  yardGroup.add(bbBoard);

  // 2. Red-Terracotta 3-Story Building + Boundary Wall + Blue Dolphin Banner
  const terraMat = new THREE.MeshLambertMaterial({ color: 0xb94a3e });
  const terraBldg = new THREE.Mesh(new THREE.BoxGeometry(20, 13, 14), terraMat);
  terraBldg.position.set(12, 6.5, -70);
  terraBldg.castShadow = true;
  yardGroup.add(terraBldg);

  const terraWall = new THREE.Mesh(
    new THREE.BoxGeometry(26, 2.8, 0.6),
    new THREE.MeshLambertMaterial({ color: 0xc2594d })
  );
  terraWall.position.set(12, 1.4, -61.5);
  terraWall.castShadow = true;
  yardGroup.add(terraWall);

  const dolphinBanner = new THREE.Mesh(
    new THREE.BoxGeometry(14, 3.4, 0.3),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('🐬 DOLPHIN WATER PARK', '#0284c7', '#ffffff') })
  );
  dolphinBanner.position.set(14, 4.6, -61);
  yardGroup.add(dolphinBanner);

  // 3. Roadside Fruit Carts (on the far sidewalk edge, off the asphalt)
  [-6, 10].forEach((tx) => {
    const cart = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.1, 2.0),
      new THREE.MeshLambertMaterial({ color: 0xdc2626 })
    );
    cart.position.set(tx, 0.85, -58.5);
    yardGroup.add(cart);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.18, 2.6),
      new THREE.MeshLambertMaterial({ color: 0xfacc15 })
    );
    canopy.position.set(tx, 2.6, -58.5);
    yardGroup.add(canopy);
  });

  scene.add(yardGroup);

  // Signboards
  addSignPost(scene, x + 6, z - 24, 6.2, name, '#fbbf24');
  addSignPost(scene, x - 6, z - 16, 5.2, '🎫 पूछताछ केंद्र (Enquiry)', '#60a5fa');
  addSignPost(scene, x - 26, z - 14, 18.0, '🅿️ मल्टीलेवल कार पार्किंग', '#fde047');

  // Colliders for both sandstone buildings
  colliders.push({ minX: x - 39, maxX: x - 16, minZ: z - 20, maxZ: z + 24 });
  colliders.push({ minX: x + 17, maxX: x + 27, minZ: z - 18, maxZ: z + 22 });
}

export function getBusStandSpawn() {
  const bs = govardhanPlaces.find((p) => p.name.includes('बस स्टैंड'));
  if (bs) {
    return constrainToRoads(bs.x, bs.z);
  }
  return govardhanMap.spawn || { x: 0, z: 0 };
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

export function createWorld(scene) {
  const colliders = [];
  const ramps = [];
  const landmarks = [];

  // 1. Crisp Green Grass Ground (High contrast, never blurry!)
  const totalSize = CITY_BOUND * 2 + 1200;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(totalSize, totalSize),
    new THREE.MeshLambertMaterial({ color: 0x4d7c3f })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 2. Crisp Blue Water Kunds (Manasi Ganga, Radha Kund, Kusum Sarovar)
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

  // 3. Solid Crisp Asphalt Roads, Sidewalks & Yellow Centerlines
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
        new THREE.BoxGeometry(road.width + 2.4, 0.1, len + road.width * 0.55),
        sidewalkMat
      );
      swMesh.position.set(mx, 0.05, mz);
      swMesh.rotation.y = angle;
      swMesh.receiveShadow = true;
      scene.add(swMesh);

      const rMesh = new THREE.Mesh(
        new THREE.BoxGeometry(road.width, 0.16, len + road.width * 0.45),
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

  // 4. Manageable Govardhan Buildings (from src/data/govardhanBuildings.json)
  govardhanBuildings.forEach((b) => {
    const facadeTex = getFacadeTexture(b.color || '#fef3c7', b.style || 'house');
    const wallMat = new THREE.MeshLambertMaterial({ map: facadeTex });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });

    if (b.points && b.points.length >= 3) {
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
      const mesh = new THREE.Mesh(geo, [roofMat, wallMat]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      colliders.push({ minX, maxX, minZ, maxZ });
    } else {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(b.width || 12, b.height || 8, b.depth || 12),
        [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]
      );
      mesh.position.set(b.x, (b.height || 8) / 2, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      const hw = (b.width || 12) / 2;
      const hd = (b.depth || 12) / 2;
      colliders.push({ minX: b.x - hw, maxX: b.x + hw, minZ: b.z - hd, maxZ: b.z + hd });
    }
  });

  // 5. Roadside Trees (InstancedMesh for crisp 60fps scenery)
  const treeCoords = [];
  for (let i = 0; i < govardhanMap.roads.length; i += 4) {
    const r = govardhanMap.roads[i];
    if (r.points.length < 2) continue;
    const a = r.points[0];
    const b = r.points[1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const side = i % 2 === 0 ? 1 : -1;
    const tx = a.x + nx * (r.width / 2 + 4.5) * side;
    const tz = a.z + nz * (r.width / 2 + 4.5) * side;
    if (Math.abs(tx) <= CITY_BOUND && Math.abs(tz) <= CITY_BOUND) {
      treeCoords.push([tx, tz]);
    }
  }
  if (treeCoords.length > 0) {
    const dummy = new THREE.Object3D();
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.35, 0.45, 2.8, 7),
      new THREE.MeshLambertMaterial({ color: 0x78350f }),
      treeCoords.length
    );
    const crownInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(2.2),
      new THREE.MeshLambertMaterial({ color: 0x15803d }),
      treeCoords.length
    );
    treeCoords.forEach(([tx, tz], i) => {
      dummy.position.set(tx, 1.4, tz);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 3.8, tz);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
    });
    scene.add(trunkInst);
    scene.add(crownInst);
  }

  // 6. Exact Google Places Landmarks with Custom 3D Models
  for (const place of govardhanPlaces) {
    if (Math.abs(place.x) > CITY_BOUND && Math.abs(place.z) > CITY_BOUND) {
      continue;
    }

    if (place.name.includes('दानघाटी')) {
      buildTemple(scene, colliders, place.x, place.z, place.name);
    } else if (place.name.includes('वात्सल्य')) {
      buildSchool(scene, colliders, place.x, place.z, place.name);
    } else if (place.name.includes('होटल व्यू')) {
      buildHotel(scene, colliders, place.x, place.z, place.name);
    } else if (place.name.includes('बस स्टैंड')) {
      buildBusStand(scene, colliders, place.x, place.z, place.name);
    } else {
      addSignPost(scene, place.x, place.z, 6.0, place.name, '#fde047');
    }

    const roadGate = constrainToRoads(place.x, place.z);
    landmarks.push({
      name: place.name,
      x: roadGate.x,
      z: roadGate.z,
      rawX: place.x,
      rawZ: place.z,
    });
  }

  // 7. Add 6 Stunt Ramps on wide straight roads in Govardhan
  let rampsAdded = 0;
  for (const road of govardhanMap.roads) {
    if (rampsAdded >= 6) break;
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
