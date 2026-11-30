import React, { useEffect, useRef, useState } from 'react';
import { X, MapPin, Navigation, Trash2, ZoomIn, ZoomOut, Crosshair, RotateCcw, Layers } from 'lucide-react';
import govardhanTiles from '../data/govardhanTiles.json';
import { computeRoadPath } from '../game/gps.js';

export default function MapModal({ isOpen, onClose, snapshot, onSelectWaypoint, onClearWaypoint }) {
  const canvasRef = useRef(null);
  const [tilesReady, setTilesReady] = useState(false);
  const [mapStyle, setMapStyle] = useState('roadmap'); // 'roadmap' | 'satellite'
  const roadImagesRef = useRef([]);
  const satImagesRef = useRef([]);

  const [zoom, setZoom] = useState(2.4);
  const [center, setCenter] = useState({ x: 0, z: 0 });
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0 });

  // Preload both Roadmap & Satellite cached tiles ONCE (zero API calls)
  useEffect(() => {
    if (roadImagesRef.current.length > 0) return;
    let loaded = 0;
    const total = govardhanTiles.tiles.length * 2;
    const onDone = () => {
      loaded++;
      if (loaded >= govardhanTiles.tiles.length) setTilesReady(true);
    };

    const base = import.meta.env.BASE_URL || './';
    const resolveTile = (relPath) => `${base}${relPath.replace(/^\//, '')}`;

    roadImagesRef.current = govardhanTiles.tiles.map((t) => {
      const img = new Image();
      img.src = resolveTile(t.file.replace('/map-tiles/', '/map-tiles-road/'));
      img.onload = onDone;
      return { img, ...t };
    });

    satImagesRef.current = govardhanTiles.tiles.map((t) => {
      const img = new Image();
      img.src = resolveTile(t.file);
      img.onload = onDone;
      return { img, ...t };
    });
    void total;
  }, []);

  // Center on player when opening map
  useEffect(() => {
    if (isOpen && snapshot) {
      setCenter({ x: snapshot.playerPos.x, z: snapshot.playerPos.z });
      setZoom(2.4);
    }
  }, [isOpen]);

  const halfSpan = govardhanTiles.totalMeters / 2;

  useEffect(() => {
    if (!isOpen || !snapshot || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    const viewMeters = (halfSpan * 2) / zoom;
    const scale = w / viewMeters;

    const toX = (wx) => w / 2 + (wx - center.x) * scale;
    const toY = (wz) => h / 2 + (wz - center.z) * scale;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Draw the 3x3 Cached Google Map Tiles (Roadmap or Satellite)
    const activeTiles = mapStyle === 'roadmap' ? roadImagesRef.current : satImagesRef.current;
    const tilePxSize = govardhanTiles.tileMeters * scale;
    for (const t of activeTiles) {
      if (t.img.complete && t.img.naturalWidth > 0) {
        const dx = toX(t.centerX - govardhanTiles.tileMeters / 2);
        const dy = toY(t.centerZ - govardhanTiles.tileMeters / 2);
        ctx.drawImage(t.img, dx, dy, tilePxSize + 0.8, tilePxSize + 0.8);
      }
    }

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
      if (lx < -80 || lx > w + 80 || ly < -40 || ly > h + 40) return;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      const textWidth = ctx.measureText(lm.name).width;
      ctx.fillRect(lx - textWidth / 2 - 5, ly - 21, textWidth + 10, 17);

      ctx.fillStyle = '#fde047';
      ctx.fillText(lm.name, lx, ly - 8);

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Mission Target
    const tx = toX(snapshot.target.x);
    const ty = toY(snapshot.target.z);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tx, ty, 12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(tx, ty, 6, 0, Math.PI * 2);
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
    ctx.moveTo(0, 10);
    ctx.lineTo(-7, -7);
    ctx.lineTo(0, -3);
    ctx.lineTo(7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [isOpen, snapshot, tilesReady, halfSpan, zoom, center, mapStyle]);

  if (!isOpen || !snapshot) return null;

  const handleWheel = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.2 : 0.83;
    setZoom((z) => Math.max(0.85, Math.min(8, Number((z * factor).toFixed(2)))));
  };

  const handleMouseDown = (e) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
    };
  };

  const handleMouseMove = (e) => {
    if (!dragRef.current.active || !canvasRef.current) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY) > 5) {
      dragRef.current.moved = true;
    }
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;

    const rect = canvasRef.current.getBoundingClientRect();
    const viewMeters = (halfSpan * 2) / zoom;
    const metersPerCssPx = viewMeters / rect.width;

    setCenter((prev) => ({
      x: Math.max(-halfSpan, Math.min(halfSpan, prev.x - dx * metersPerCssPx)),
      z: Math.max(-halfSpan, Math.min(halfSpan, prev.z - dy * metersPerCssPx)),
    }));
  };

  const handleMouseUp = (e) => {
    if (!dragRef.current.active) return;
    const wasClick = !dragRef.current.moved;
    dragRef.current.active = false;

    if (wasClick && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const viewMeters = (halfSpan * 2) / zoom;
      const worldX = center.x + ((e.clientX - rect.left) / rect.width - 0.5) * viewMeters;
      const worldZ = center.z + ((e.clientY - rect.top) / rect.height - 0.5) * viewMeters;
      onSelectWaypoint({
        x: Math.max(-halfSpan, Math.min(halfSpan, worldX)),
        z: Math.max(-halfSpan, Math.min(halfSpan, worldZ)),
        name: 'चुना हुआ स्थान (Custom Pin)',
      });
    }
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
              <MapPin size={22} /> गोवर्धन, मथुरा — Google Satellite मैप
            </h2>
            <p>
              <Navigation size={13} className="inline-icon" /> मिशन:{' '}
              <b style={{ color: '#4ade80' }}>{snapshot.target.name}</b> ({distMeters}m दूर)
            </p>
          </div>
          <div className="garage-right-head">
            <button
              className="btn-small"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px' }}
              onClick={() => setMapStyle((s) => (s === 'roadmap' ? 'satellite' : 'roadmap'))}
              title="Roadmap / Satellite बदलें"
            >
              <Layers size={14} /> {mapStyle === 'roadmap' ? 'Satellite' : 'Roadmap'}
            </button>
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
            onClick={() => {
              onSelectWaypoint({
                x: snapshot.target.x,
                z: snapshot.target.z,
                name: snapshot.target.name,
              });
              setCenter({ x: snapshot.target.x, z: snapshot.target.z });
            }}
          >
            🟢 मिशन पॉइंट
          </button>
          {snapshot.landmarks.map((lm) => (
            <button
              key={lm.name}
              className="loc-pill"
              onClick={() => {
                onSelectWaypoint({ x: lm.x, z: lm.z, name: lm.name });
                setCenter({ x: lm.rawX ?? lm.x, z: lm.rawZ ?? lm.z });
              }}
            >
              {lm.name}
            </button>
          ))}
        </div>

        <div className="map-canvas-wrap">
          <canvas
            ref={canvasRef}
            width={720}
            height={720}
            className="full-map-canvas clickable"
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => (dragRef.current.active = false)}
            onTouchStart={(e) => {
              if (e.touches[0]) handleMouseDown(e.touches[0]);
            }}
            onTouchMove={(e) => {
              if (e.touches[0]) handleMouseMove(e.touches[0]);
            }}
            onTouchEnd={(e) => {
              if (e.changedTouches[0]) handleMouseUp(e.changedTouches[0]);
            }}
            title="Scroll से Zoom करें, Drag से घुमाएं, Click से रास्ता सेट करें"
          />

          {/* Zoom & Pan Controls */}
          <div className="map-zoom-controls">
            <button onClick={() => setZoom((z) => Math.min(8, Number((z * 1.35).toFixed(2))))} title="Zoom In">
              <ZoomIn size={16} />
            </button>
            <span className="zoom-badge">{zoom.toFixed(1)}x</span>
            <button onClick={() => setZoom((z) => Math.max(0.85, Number((z * 0.74).toFixed(2))))} title="Zoom Out">
              <ZoomOut size={16} />
            </button>
            <button
              onClick={() => setCenter({ x: snapshot.playerPos.x, z: snapshot.playerPos.z })}
              title="मेरी लोकेशन पर केंद्रित करें"
            >
              <Crosshair size={16} />
            </button>
            <button
              onClick={() => {
                setCenter({ x: 0, z: 0 });
                setZoom(1.0);
              }}
              title="पूरा मैप देखें (Reset)"
            >
              <RotateCcw size={15} />
            </button>
          </div>
        </div>

        <div className="map-legend">
          <span><i className="dot orange" /> आप</span>
          <span><i className="dot cyan" /> GPS रास्ता</span>
          <span><i className="dot green" /> मिशन</span>
          <span className="map-hint">Scroll: Zoom • Drag: घुमाएं • Click: रास्ता सेट</span>
        </div>
      </div>
    </div>
  );
}
