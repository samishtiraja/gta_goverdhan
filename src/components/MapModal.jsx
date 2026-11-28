import React, { useEffect, useRef, useState } from 'react';
import { X, MapPin, Navigation, Trash2 } from 'lucide-react';
import govardhanTiles from '../data/govardhanTiles.json';
import { computeRoadPath } from '../game/gps.js';

export default function MapModal({ isOpen, onClose, snapshot, onSelectWaypoint, onClearWaypoint }) {
  const canvasRef = useRef(null);
  const [tilesReady, setTilesReady] = useState(false);
  const tileImagesRef = useRef([]);

  // Preload the 9 cached Google Hybrid tiles ONCE (zero API calls)
  useEffect(() => {
    if (tileImagesRef.current.length > 0) return;
    let loaded = 0;
    const total = govardhanTiles.tiles.length;
    tileImagesRef.current = govardhanTiles.tiles.map((t) => {
      const img = new Image();
      img.src = t.file;
      img.onload = () => {
        loaded++;
        if (loaded === total) setTilesReady(true);
      };
      return { img, ...t };
    });
  }, []);

  const halfSpan = govardhanTiles.totalMeters / 2;

  useEffect(() => {
    if (!isOpen || !snapshot || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const pad = 16;
    const drawSize = w - pad * 2;
    const scale = drawSize / (halfSpan * 2);

    const toX = (wx) => pad + (wx + halfSpan) * scale;
    const toY = (wz) => pad + (wz + halfSpan) * scale;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Draw the 3x3 Cached Google Hybrid Map Tiles
    const tilePxSize = govardhanTiles.tileMeters * scale;
    for (const t of tileImagesRef.current) {
      if (t.img.complete && t.img.naturalWidth > 0) {
        const dx = toX(t.centerX - govardhanTiles.tileMeters / 2);
        const dy = toY(t.centerZ - govardhanTiles.tileMeters / 2);
        ctx.drawImage(t.img, dx, dy, tilePxSize + 0.5, tilePxSize + 0.5);
      }
    }

    ctx.strokeStyle = '#ff9933';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, drawSize, drawSize);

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
      ctx.lineWidth = 4.5;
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
      const lx = toX(lm.rawX ?? lm.x);
      const ly = toY(lm.rawZ ?? lm.z);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      const textWidth = ctx.measureText(lm.name).width;
      ctx.fillRect(lx - textWidth / 2 - 4, ly - 19, textWidth + 8, 16);

      ctx.fillStyle = '#fde047';
      ctx.fillText(lm.name, lx, ly - 7);

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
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
  }, [isOpen, snapshot, tilesReady, halfSpan]);

  if (!isOpen || !snapshot) return null;

  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;

    const pad = 16;
    const drawSize = canvas.width - pad * 2;
    const worldX = ((cx - pad) / drawSize) * (halfSpan * 2) - halfSpan;
    const worldZ = ((cy - pad) / drawSize) * (halfSpan * 2) - halfSpan;

    const clampedX = Math.max(-halfSpan, Math.min(halfSpan, worldX));
    const clampedZ = Math.max(-halfSpan, Math.min(halfSpan, worldZ));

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
              <MapPin size={22} /> गोवर्धन, मथुरा — असली Google Satellite मैप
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
          <span><i className="dot cyan" /> GPS रास्ता</span>
          <span><i className="dot green" /> मिशन</span>
          <span className="map-hint">बंद करने के लिए <b>M</b> या <b>Esc</b> दबाएं</span>
        </div>
      </div>
    </div>
  );
}
