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

function buildBusStand(scene, colliders, x, z, name) {
  // Aligned with MDR94W / Mathura-Govardhan Rd (-0.35 rad)
  const yardGroup = new THREE.Group();
  yardGroup.position.set(x, 0, z);
  yardGroup.rotation.y = -0.35;

  const sandstoneColor = '#b45342';
  const sandstoneMat = new THREE.MeshLambertMaterial({ color: 0xb45342 });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });

  // Wide Paved Concrete Plaza covering Bus Stand & Road Frontage (Zero green grass gap!)
  const plazaFloor = new THREE.Mesh(
    new THREE.BoxGeometry(105, 0.11, 96),
    new THREE.MeshLambertMaterial({ color: 0x64748b })
  );
  plazaFloor.position.set(-4, 0.055, -20);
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

  // Center Yellow-Black Divider + Tall High-Mast Light Pole (exact match to Street View)
  const divider = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.4, 34),
    new THREE.MeshLambertMaterial({ color: 0xfacc15 })
  );
  divider.position.set(0, 0.2, 2);
  divider.castShadow = true;
  yardGroup.add(divider);

  const highMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.35, 22, 10),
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

  // Grand 3-Story Red Sandstone Multilevel Parking / Terminal Building (right on road edge)
  const parkingTex = getFacadeTexture(sandstoneColor, 'house');
  const mainBldg = new THREE.Mesh(
    new THREE.BoxGeometry(22, 16, 48),
    new THREE.MeshLambertMaterial({ map: parkingTex })
  );
  mainBldg.position.set(-22, 8, -8);
  mainBldg.castShadow = true;
  mainBldg.receiveShadow = true;
  yardGroup.add(mainBldg);

  // Two Rooftop Square Chhatri Towers (from Street View photo)
  [-22, 4].forEach((tz) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6, 4.5, 6), sandstoneMat);
    tower.position.set(-18, 18.2, tz);
    tower.castShadow = true;
    yardGroup.add(tower);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.5, 6.4), trimMat);
    trim.position.set(-18, 20.6, tz);
    yardGroup.add(trim);
  });

  // Ground-floor Veranda Awning
  const veranda = new THREE.Mesh(new THREE.BoxGeometry(5, 0.5, 46), sandstoneMat);
  veranda.position.set(-9, 4.2, -8);
  yardGroup.add(veranda);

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

  // Side road along the building
  const sideRoad = new THREE.Mesh(
    new THREE.BoxGeometry(8, 0.15, 58),
    new THREE.MeshLambertMaterial({ color: 0x2b2d42 })
  );
  sideRoad.position.set(-44, 0.075, 2);
  sideRoad.receiveShadow = true;
  yardGroup.add(sideRoad);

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
