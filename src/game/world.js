import * as THREE from 'three';
import govardhanMap from '../data/govardhanMap.json';

export const CITY_BOUND = govardhanMap.bound || 1180;
export const ROAD_COORDS = [];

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
  ctx.fillText(text.slice(0, 24), canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

  const totalSize = CITY_BOUND * 2 + 400;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(totalSize, totalSize),
    new THREE.MeshLambertMaterial({ color: 0x557e46 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Water Bodies (Kunds / Mansi Ganga in Govardhan)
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

    if (w.name) {
      landmarks.push({ name: `💧 ${w.name}`, x: w.points[0].x, z: w.points[0].z });
    }
  }

  // Parks
  const parkMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });
  for (const park of govardhanMap.parks || []) {
    if (park.points.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(park.points[0].x, -park.points[0].z);
    for (let i = 1; i < park.points.length; i++) {
      shape.lineTo(park.points[i].x, -park.points[i].z);
    }
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, parkMat);
    mesh.position.y = 0.04;
    scene.add(mesh);
  }

  // Real Govardhan Roads (496 roads)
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

  // Real Govardhan Buildings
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

  // POIs from OSM
  (govardhanMap.pois || []).forEach((poi) => {
    const label = `📍 ${poi.name}`;
    landmarks.push({ name: label, x: poi.x, z: poi.z });
  });

  // Extract unique named roads as additional Govardhan Landmarks for Missions & Map
  const seenRoadNames = new Set();
  for (const r of govardhanMap.roads) {
    if (landmarks.length >= 14) break;
    const rawName = r.name || '';
    if (
      !rawName ||
      ['residential', 'unclassified', 'service', 'tertiary', 'secondary', 'primary', 'trunk'].includes(
        rawName
      ) ||
      seenRoadNames.has(rawName)
    ) {
      continue;
    }
    seenRoadNames.add(rawName);
    const pt = r.points[Math.floor(r.points.length / 2)];
    landmarks.push({ name: `🛣️ ${rawName}`, x: pt.x, z: pt.z });
  }

  // Create 3D signboards for landmarks
  landmarks.forEach((lm) => {
    const tex = makeSignTexture(lm.name, '#fde047', '#111111');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(8, 2.2, 0.3),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    sign.position.set(lm.x, 4.5, lm.z);
    scene.add(sign);

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 4.5, 8),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    post.position.set(lm.x, 2.25, lm.z);
    scene.add(post);
  });

  // Add 6 Stunt Ramps on wide straight roads in Govardhan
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
