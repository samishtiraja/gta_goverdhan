import React, { useEffect, useRef } from 'react';
import { X, MapPin, Navigation, Trash2 } from 'lucide-react';
import govardhanMap from '../data/govardhanMap.json';
import { CITY_BOUND } from '../game/world.js';
import { computeRoadPath } from '../game/gps.js';

export default function MapModal({ isOpen, onClose, snapshot, onSelectWaypoint, onClearWaypoint }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !snapshot || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const pad = 24;
    const drawSize = w - pad * 2;
    const scale = drawSize / (CITY_BOUND * 2);

    const toX = (wx) => pad + (wx + CITY_BOUND) * scale;
    const toY = (wz) => pad + (wz + CITY_BOUND) * scale;

    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, w, h);

    // Google Maps-like light terrain
    ctx.fillStyle = '#f3f1e9';
    ctx.fillRect(pad, pad, drawSize, drawSize);
    ctx.strokeStyle = '#ff9933';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, drawSize, drawSize);

    // Water Kunds (Manasi Ganga light blue)
    ctx.fillStyle = '#93c5fd';
    for (const water of govardhanMap.waters || []) {
      if (water.points.length < 3) continue;
      ctx.beginPath();
      water.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toX(pt.x), toY(pt.z));
        else ctx.lineTo(toX(pt.x), toY(pt.z));
      });
      ctx.closePath();
      ctx.fill();
    }

    // Buildings
    ctx.fillStyle = '#dfd9cc';
    for (const b of govardhanMap.buildings || []) {
      if (b.points.length < 3) continue;
      ctx.beginPath();
      b.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toX(pt.x), toY(pt.z));
        else ctx.lineTo(toX(pt.x), toY(pt.z));
      });
      ctx.closePath();
      ctx.fill();
    }

    // Railways
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    for (const rail of govardhanMap.railways || []) {
      ctx.beginPath();
      rail.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toX(pt.x), toY(pt.z));
        else ctx.lineTo(toX(pt.x), toY(pt.z));
      });
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Real Govardhan Roads (Casing + White Road Fill like Google Maps)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#cbd5e1';
    for (const r of govardhanMap.roads) {
      ctx.lineWidth = Math.max(2.5, r.width * scale * 1.15);
      ctx.beginPath();
      r.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toX(pt.x), toY(pt.z));
        else ctx.lineTo(toX(pt.x), toY(pt.z));
      });
      ctx.stroke();
    }

    ctx.strokeStyle = '#ffffff';
    for (const r of govardhanMap.roads) {
      ctx.lineWidth = Math.max(1.4, r.width * scale * 0.8);
      ctx.beginPath();
      r.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toX(pt.x), toY(pt.z));
        else ctx.lineTo(toX(pt.x), toY(pt.z));
      });
      ctx.stroke();
    }

    // Parked Vehicles
    ctx.fillStyle = '#facc15';
    snapshot.vehicles.forEach((v) => {
      ctx.fillRect(toX(v.x) - 2, toY(v.z) - 2, 4, 4);
    });

    // Police Cars
    ctx.fillStyle = '#3b82f6';
    snapshot.police.forEach((p) => {
      ctx.beginPath();
      ctx.arc(toX(p.x), toY(p.z), 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw GPS Route if customWaypoint is set
    if (snapshot.customWaypoint) {
      const path = computeRoadPath(
        snapshot.playerPos.x,
        snapshot.playerPos.z,
        snapshot.customWaypoint.x,
        snapshot.customWaypoint.z
      );
      ctx.save();
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      path.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toX(pt.x), toY(pt.z));
        else ctx.lineTo(toX(pt.x), toY(pt.z));
      });
      ctx.stroke();
      ctx.restore();

      const wx = toX(snapshot.customWaypoint.x);
      const wy = toY(snapshot.customWaypoint.z);
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(wx, wy, 11, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(wx, wy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Landmarks
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    snapshot.landmarks.forEach((lm) => {
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      const textWidth = ctx.measureText(lm.name).width;
      ctx.fillRect(lx - textWidth / 2 - 4, ly - 18, textWidth + 8, 16);

      ctx.fillStyle = '#fde047';
      ctx.fillText(lm.name, lx, ly - 6);

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Mission Target
    const tx = toX(snapshot.target.x);
    const ty = toY(snapshot.target.z);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tx, ty, 11, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Player Arrow
    const px = toX(snapshot.playerPos.x);
    const py = toY(snapshot.playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-snapshot.playerPos.rotY);
    ctx.fillStyle = '#ff9933';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.lineTo(-6, -6);
    ctx.lineTo(0, -3);
    ctx.lineTo(6, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [isOpen, snapshot]);

  if (!isOpen || !snapshot) return null;

  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;

    const pad = 24;
    const drawSize = canvas.width - pad * 2;
    const worldX = ((cx - pad) / drawSize) * (CITY_BOUND * 2) - CITY_BOUND;
    const worldZ = ((cy - pad) / drawSize) * (CITY_BOUND * 2) - CITY_BOUND;

    const clampedX = Math.max(-CITY_BOUND, Math.min(CITY_BOUND, worldX));
    const clampedZ = Math.max(-CITY_BOUND, Math.min(CITY_BOUND, worldZ));

    onSelectWaypoint({
      x: clampedX,
      z: clampedZ,
      name: 'चुना हुआ स्थान (Custom Pin)',
    });
  };

  const distMeters = Math.round(
    Math.hypot(
      snapshot.target.x - snapshot.playerPos.x,
      snapshot.target.z - snapshot.playerPos.z
    )
  );

  return (
    <div className="garage-overlay">
      <div className="map-modal-card">
        <div className="garage-header">
          <div>
            <h2>
              <MapPin size={22} /> गोवर्धन, मथुरा — पूरा मैप (रास्ता चुनने के लिए क्लिक करें)
            </h2>
            <p>
              <Navigation size={13} className="inline-icon" /> मिशन:{' '}
              <b style={{ color: '#4ade80' }}>{snapshot.target.name}</b> ({distMeters}m दूर)
            </p>
          </div>
          <div className="garage-right-head">
            {snapshot.customWaypoint && (
              <button className="btn-clear-gps" onClick={onClearWaypoint}>
                <Trash2 size={14} /> रास्ता हटाएं
              </button>
            )}
            <button className="close-btn" onClick={onClose} title="बंद करें (M / Esc)">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Quick Destination Pills */}
        <div className="quick-locs">
          <button
            className="loc-pill mission"
            onClick={() =>
              onSelectWaypoint({
                x: snapshot.target.x,
                z: snapshot.target.z,
                name: snapshot.target.name,
              })
            }
          >
            🟢 मिशन पॉइंट
          </button>
          {snapshot.landmarks.map((lm) => (
            <button
              key={lm.name}
              className="loc-pill"
              onClick={() => onSelectWaypoint({ x: lm.x, z: lm.z, name: lm.name })}
            >
              {lm.name}
            </button>
          ))}
        </div>

        <div className="map-canvas-wrap">
          <canvas
            ref={canvasRef}
            width={640}
            height={640}
            className="full-map-canvas clickable"
            onClick={handleCanvasClick}
            title="रास्ता सेट करने के लिए मैप पर कहीं भी क्लिक करें"
          />
        </div>

        <div className="map-legend">
          <span><i className="dot orange" /> आप</span>
          <span><i className="dot cyan" /> चुना हुआ रास्ता (GPS)</span>
          <span><i className="dot green" /> मिशन</span>
          <span><i className="dot yellow" /> गाड़ियाँ</span>
          <span><i className="dot blue" /> पुलिस</span>
          <span className="map-hint">बंद करने के लिए <b>M</b> या <b>Esc</b> दबाएं</span>
        </div>
      </div>
    </div>
  );
}
