import govardhanMap from '../data/govardhanMap.json';

const graphNodes = govardhanMap.graphNodes || {};

function findNearestGraphNode(x, z) {
  let best = null;
  let minDistSq = Infinity;
  for (const key in graphNodes) {
    const node = graphNodes[key];
    const dx = node.x - x;
    const dz = node.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minDistSq) {
      minDistSq = d2;
      best = node;
    }
  }
  return best;
}

function dijkstraPath(startNode, endNode) {
  const dist = new Map();
  const prev = new Map();
  const visited = new Set();
  const queue = [{ id: startNode.id, d: 0 }];
  dist.set(startNode.id, 0);

  while (queue.length > 0) {
    queue.sort((a, b) => a.d - b.d);
    const curr = queue.shift();
    if (visited.has(curr.id)) continue;
    visited.add(curr.id);

    if (curr.id === endNode.id) break;

    const node = graphNodes[curr.id];
    if (!node) continue;

    for (const [toId, edgeDist] of node.n) {
      if (visited.has(toId)) continue;
      const alt = curr.d + edgeDist;
      if (alt < (dist.get(toId) ?? Infinity)) {
        dist.set(toId, alt);
        prev.set(toId, curr.id);
        queue.push({ id: toId, d: alt });
      }
    }
  }

  if (!prev.has(endNode.id) && startNode.id !== endNode.id) {
    return null;
  }

  const path = [];
  let trace = endNode.id;
  while (trace !== undefined) {
    const n = graphNodes[trace];
    if (n) path.push({ x: n.x, z: n.z });
    trace = prev.get(trace);
  }
  path.reverse();
  return path;
}

export function computeRoadPath(px, pz, tx, tz) {
  const startNode = findNearestGraphNode(px, pz);
  const endNode = findNearestGraphNode(tx, tz);
  if (startNode && endNode) {
    const roadPts = dijkstraPath(startNode, endNode);
    if (roadPts && roadPts.length > 0) {
      return [{ x: px, z: pz }, ...roadPts, { x: tx, z: tz }];
    }
  }
  return [{ x: px, z: pz }, { x: tx, z: tz }];
}
