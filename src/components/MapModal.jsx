import React, { useEffect, useRef } from 'react';
import { X, MapPin, Navigation } from 'lucide-react';
import { CITY_BOUND, ROAD_COORDS } from '../game/world.js';

export default function MapModal({ isOpen, onClose, snapshot }) {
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

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // City Terrain
    ctx.fillStyle = '#1e3a2f';
    ctx.fillRect(pad, pad, drawSize, drawSize);
    ctx.strokeStyle = '#ff9933';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, drawSize, drawSize);

    // Roads (11x11 Grid)
    ctx.fillStyle = '#334155';
    ROAD_COORDS.forEach((rc) => {
      const rx = toX(rc);
      const ry = toY(rc);
      ctx.fillRect(pad, ry - 3, drawSize, 6);
      ctx.fillRect(rx - 3, pad, 6, drawSize);
    });

    // Center Chauk
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(toX(0), toY(0), 6, 0, Math.PI * 2);
    ctx.fill();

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

    // Landmarks with Hindi Labels
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    snapshot.landmarks.forEach((lm) => {
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      const textWidth = ctx.measureText(lm.name).width;
      ctx.fillRect(lx - textWidth / 2 - 4, ly - 18, textWidth + 8, 16);

      ctx.fillStyle = '#fde047';
      ctx.fillText(lm.name, lx, ly - 6);

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Mission Target Beacon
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

    // Player Position + Direction Arrow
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
              <MapPin size={22} /> देसी नगर — पूरा मैप (2.1 km × 2.1 km)
            </h2>
            <p>
              <Navigation size={13} className="inline-icon" /> अगला मिशन:{' '}
              <b style={{ color: '#4ade80' }}>{snapshot.target.name}</b> ({distMeters}m दूर)
            </p>
          </div>
          <button className="close-btn" onClick={onClose} title="बंद करें (M / Esc)">
            <X size={20} />
          </button>
        </div>

        <div className="map-canvas-wrap">
          <canvas ref={canvasRef} width={640} height={640} className="full-map-canvas" />
        </div>

        <div className="map-legend">
          <span><i className="dot orange" /> आप (Player)</span>
          <span><i className="dot green" /> मिशन पॉइंट</span>
          <span><i className="dot yellow" /> गाड़ियाँ</span>
          <span><i className="dot blue" /> पुलिस</span>
          <span className="map-hint">बंद करने के लिए <b>M</b> या <b>Esc</b> दबाएं</span>
        </div>
      </div>
    </div>
  );
}
