import { ROAD_COORDS } from './world.js';

function nearestRoadCoord(val) {
  let best = ROAD_COORDS[0];
  let minDist = Math.abs(val - best);
  for (const rc of ROAD_COORDS) {
    const d = Math.abs(val - rc);
    if (d < minDist) {
      minDist = d;
      best = rc;
    }
  }
  return best;
}

export function computeRoadPath(px, pz, tx, tz) {
  const startRoadX = nearestRoadCoord(px);
  const startRoadZ = nearestRoadCoord(pz);
  const endRoadX = nearestRoadCoord(tx);
  const endRoadZ = nearestRoadCoord(tz);

  const rawPoints = [{ x: px, z: pz }];

  // Snap onto nearest road
  if (Math.abs(px - startRoadX) < Math.abs(pz - startRoadZ)) {
    rawPoints.push({ x: startRoadX, z: pz });
    rawPoints.push({ x: startRoadX, z: endRoadZ });
    rawPoints.push({ x: endRoadX, z: endRoadZ });
  } else {
    rawPoints.push({ x: px, z: startRoadZ });
    rawPoints.push({ x: endRoadX, z: startRoadZ });
    rawPoints.push({ x: endRoadX, z: endRoadZ });
  }

  rawPoints.push({ x: tx, z: tz });

  // Deduplicate points that are very close
  const clean = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length; i++) {
    const prev = clean[clean.length - 1];
    const curr = rawPoints[i];
    if (Math.hypot(curr.x - prev.x, curr.z - prev.z) > 2.5) {
      clean.push(curr);
    }
  }
  if (clean.length === 1) clean.push({ x: tx, z: tz });
  return clean;
}
