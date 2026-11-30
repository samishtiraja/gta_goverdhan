import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Volume2, VolumeX, Wrench, Map as MapIcon } from 'lucide-react';
import { GameEngine } from './game/GameEngine.js';
import { PAINT_COLORS } from './game/vehicles.js';
import { sound } from './game/audio.js';
import GarageModal from './components/GarageModal.jsx';
import MapModal from './components/MapModal.jsx';

const SAVE_KEY = 'gta_india_save_v2';

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { money: 500, unlockedIds: ['auto'] };
}

export default function App() {
  const containerRef = useRef(null);
  const minimapRef = useRef(null);
  const engineRef = useRef(null);
  const toastTimeoutRef = useRef(null);

  const initialSave = useRef(loadSave());
  const [started, setStarted] = useState(false);
  const [garageOpen, setGarageOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapSnapshot, setMapSnapshot] = useState(null);
  const [money, setMoney] = useState(initialSave.current.money);
  const [unlockedIds, setUnlockedIds] = useState(initialSave.current.unlockedIds);
  const [selectedColor, setSelectedColor] = useState(PAINT_COLORS[0]);
  const [wantedLevel, setWantedLevel] = useState(0);
  const [missionName, setMissionName] = useState('');
  const [activeWaypoint, setActiveWaypoint] = useState(null);
  const [toast, setToast] = useState('');
  const [muted, setMuted] = useState(false);
  const [hudState, setHudState] = useState({
    inVehicle: false,
    vehicleName: '',
    speed: 0,
    nearbyVehicle: null,
  });

  // Save progress to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ money, unlockedIds }));
    } catch {
      // ignore
    }
  }, [money, unlockedIds]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => setToast(''), 3000);
  }, []);

  // Initialize Three.js Engine
  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new GameEngine(containerRef.current, minimapRef.current, {
      onScore: (pts) => setMoney((prev) => prev + pts),
      onWantedChange: (lvl) => setWantedLevel(lvl),
      onMissionChange: (name) => setMissionName(name),
      onWaypointChange: (wp) => setActiveWaypoint(wp),
      onToast: (msg) => showToast(msg),
      onHudUpdate: (next) => {
        setHudState((prev) => {
          if (
            prev.inVehicle === next.inVehicle &&
            prev.vehicleName === next.vehicleName &&
            prev.speed === next.speed &&
            prev.nearbyVehicle === next.nearbyVehicle
          ) {
            return prev;
          }
          return next;
        });
      },
    });
    engineRef.current = engine;

    const bindHoldKey = useCallback((code) => {
    const press = (e) => {
      e.preventDefault();
      engineRef.current?.setKey(code, true);
    };
    const release = (e) => {
      e.preventDefault();
      engineRef.current?.setKey(code, false);
    };
    return {
      onPointerDown: press,
      onPointerUp: release,
      onPointerLeave: release,
      onPointerCancel: release,
    };
  }, []);

  const handleEnterExit = () => {
    engineRef.current?.toggleVehicle();
  };

  const handleHorn = () => {
    engineRef.current?.triggerHorn();
  };

  return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  // Attach minimap canvas once HUD mounts after Start
  useEffect(() => {
    if (started && minimapRef.current && engineRef.current) {
      engineRef.current.setMinimapCanvas(minimapRef.current);
    }
  }, [started]);

  // Pause engine when Garage or Full Map is open
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setPaused(garageOpen || mapOpen);
    }
  }, [garageOpen, mapOpen]);

  const toggleMap = useCallback(() => {
    setMapOpen((prev) => {
      const next = !prev;
      if (next && engineRef.current) {
        setMapSnapshot(engineRef.current.getMapSnapshot());
      }
      if (next) setGarageOpen(false);
      return next;
    });
  }, []);

  // Global shortcuts (G for Garage, M for Full Map, N for Mute, Escape to close)
  useEffect(() => {
    const onKey = (e) => {
      if (!started) return;
      if (e.code === 'KeyG') {
        setMapOpen(false);
        setGarageOpen((prev) => !prev);
      } else if (e.code === 'KeyM') {
        toggleMap();
      } else if (e.code === 'Escape') {
        setGarageOpen(false);
        setMapOpen(false);
      } else if (e.code === 'KeyN' && !garageOpen && !mapOpen) {
        setMuted((prev) => {
          const next = !prev;
          sound.setMuted(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    const bindHoldKey = useCallback((code) => {
    const press = (e) => {
      e.preventDefault();
      engineRef.current?.setKey(code, true);
    };
    const release = (e) => {
      e.preventDefault();
      engineRef.current?.setKey(code, false);
    };
    return {
      onPointerDown: press,
      onPointerUp: release,
      onPointerLeave: release,
      onPointerCancel: release,
    };
  }, []);

  const handleEnterExit = () => {
    engineRef.current?.toggleVehicle();
  };

  const handleHorn = () => {
    engineRef.current?.triggerHorn();
  };

  return () => window.removeEventListener('keydown', onKey);
  }, [started, garageOpen, mapOpen, toggleMap]);

  const handleStart = () => {
    setStarted(true);
    engineRef.current?.start();
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    sound.setMuted(next);
  };

  const handleBuyVehicle = (veh) => {
    if (money < veh.price || unlockedIds.includes(veh.id)) return;
    sound.playPurchase();
    setMoney((prev) => prev - veh.price);
    setUnlockedIds((prev) => [...prev, veh.id]);
    showToast(`🎉 बधाई हो! ${veh.name} अनलॉक हो गई!`);
  };

  const handleSpawnVehicle = (veh) => {
    setGarageOpen(false);
    engineRef.current?.spawnAndEnterVehicle(veh.id, selectedColor.num);
  };

  const handleSelectWaypoint = (wp) => {
    engineRef.current?.setCustomWaypoint(wp);
    if (engineRef.current) {
      setMapSnapshot(engineRef.current.getMapSnapshot());
    }
  };

  const handleClearWaypoint = () => {
    engineRef.current?.setCustomWaypoint(null);
    if (engineRef.current) {
      setMapSnapshot(engineRef.current.getMapSnapshot());
    }
  };

  const bindHoldKey = useCallback((code) => {
    const press = (e) => {
      e.preventDefault();
      engineRef.current?.setKey(code, true);
    };
    const release = (e) => {
      e.preventDefault();
      engineRef.current?.setKey(code, false);
    };
    return {
      onPointerDown: press,
      onPointerUp: release,
      onPointerLeave: release,
      onPointerCancel: release,
    };
  }, []);

  const handleEnterExit = () => {
    engineRef.current?.toggleVehicle();
  };

  const handleHorn = () => {
    engineRef.current?.triggerHorn();
  };

  return (
    <div className="app-root">
      <div ref={containerRef} className="game-container" />

      {/* Start Screen */}
      {!started && (
        <div className="overlay">
          <div className="start-card">
            <div className="badge">🇮🇳 GOVARDHAN EDITION • MATHURA</div>
            <h1>
              GTA <span>INDIA</span>
            </h1>
            <p className="subtitle">
              गोवर्धन, मथुरा की असली सड़कों पर ऑटो, बुलेट और थार चलाएं!
            </p>

            <div className="controls-grid">
              <div className="ctrl-item">
                <kbd>W A S D</kbd> / <kbd>↑ ↓ ← →</kbd>
                <span>चलना / गाड़ी चलाना</span>
              </div>
              <div className="ctrl-item">
                <kbd>Mouse Drag + Scroll</kbd>
                <span>कैमरा घुमाना और ज़ूम</span>
              </div>
              <div className="ctrl-item">
                <kbd>E</kbd> या <kbd>F</kbd>
                <span>गाड़ी में बैठना / उतरना</span>
              </div>
              <div className="ctrl-item">
                <kbd>G</kbd>
                <span>देसी गैरेज (खरीदें व रंग बदलें)</span>
              </div>
              <div className="ctrl-item">
                <kbd>M</kbd>
                <span>पूरा शहर मैप खोलना / बंद करना</span>
              </div>
              <div className="ctrl-item">
                <kbd>H</kbd> / <kbd>N</kbd>
                <span>देसी हॉर्न / आवाज़ बंद-चालू</span>
              </div>
            </div>

            <button className="btn-primary" onClick={handleStart}>
              खेल शुरू करें (PLAY) ▶
            </button>
          </div>
        </div>
      )}

      {/* In-Game HUD */}
      {started && (
        <div className="hud">
          <div className="hud-top-left">
            <div className="panel location-panel">
              <div className="loc-title">📍 गोवर्धन, मथुरा (Govardhan)</div>
              <div className="mission-box">मिशन: हरी रोशनी तक जाएं — {missionName}</div>
              {activeWaypoint && (
                <div className="gps-hud-line">
                  🧭 GPS रास्ता: <b>{activeWaypoint.name}</b>
                </div>
              )}
            </div>
          </div>

          <div className="hud-top-right">
            <div className="panel stats-panel">
              <div className="money">₹ {money}</div>
              <div className="wanted-row" title="Wanted Level">
                {[1, 2, 3].map((s) => (
                  <span key={s} className={`star ${s <= wantedLevel ? 'active' : ''}`}>
                    ★
                  </span>
                ))}
              </div>
              <div className="hud-actions">
                <button className="btn-map" onClick={toggleMap}>
                  <MapIcon size={14} /> मैप (M)
                </button>
                <button className="btn-garage" onClick={() => setGarageOpen(true)}>
                  <Wrench size={14} /> गैरेज (G)
                </button>
                <button className="btn-small" onClick={handleToggleMute} title="Mute (N)">
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
              </div>
            </div>
          </div>

          {!hudState.inVehicle && hudState.nearbyVehicle && !garageOpen && (
            <button type="button" className="interact-prompt" onClick={handleEnterExit}>
              <kbd>E</kbd> <span>{hudState.nearbyVehicle} में बैठें</span>
            </button>
          )}

          {toast && <div className="toast">{toast}</div>}

          <div className="hud-bottom-left">
            <canvas ref={minimapRef} id="minimap" width="160" height="160" />
          </div>

          <div className="hud-bottom-right">
            {hudState.inVehicle ? (
              <div className="panel speed-panel">
                <div className="veh-name">{hudState.vehicleName}</div>
                <div className="speed-val">
                  {hudState.speed} <small>km/h</small>
                </div>
              </div>
            ) : (
              <div className="panel speed-panel">
                <div className="veh-name">पैदल (On Foot)</div>
                <div className="speed-val-small">
                  गाड़ी के पास <b>E</b> दबाएं या <b>G</b> से गैरेज खोलें
                </div>
              </div>
            )}
          </div>

          {/* Mobile On-Screen Touch Controls */}
          {!garageOpen && !mapOpen && (
            <div className="mobile-controls" aria-label="Mobile Game Controls">
              <div className="mobile-steer-group">
                <button
                  type="button"
                  className="touch-btn steer-btn"
                  aria-label="Turn Left"
                  {...bindHoldKey('KeyA')}
                >
                  ◀
                </button>
                <button
                  type="button"
                  className="touch-btn steer-btn"
                  aria-label="Turn Right"
                  {...bindHoldKey('KeyD')}
                >
                  ▶
                </button>
              </div>

              <div className="mobile-right-group">
                <div className="mobile-action-row">
                  {(hudState.inVehicle || hudState.nearbyVehicle) && (
                    <button
                      type="button"
                      className="touch-btn action-btn enter-btn"
                      onClick={handleEnterExit}
                      aria-label="Enter or Exit Vehicle"
                    >
                      {hudState.inVehicle ? 'उतरें' : 'बैठें'} 🚗
                    </button>
                  )}
                  <button
                    type="button"
                    className="touch-btn action-btn horn-btn"
                    onClick={handleHorn}
                    aria-label="Horn"
                  >
                    📢
                  </button>
                </div>
                <div className="mobile-pedal-row">
                  <button
                    type="button"
                    className="touch-btn pedal-btn brake-btn"
                    aria-label="Brake or Reverse"
                    {...bindHoldKey('KeyS')}
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    className="touch-btn pedal-btn gas-btn"
                    aria-label="Forward or Accelerate"
                    {...bindHoldKey('KeyW')}
                  >
                    ▲
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Garage / Shop Modal */}
      <GarageModal
        isOpen={garageOpen}
        onClose={() => setGarageOpen(false)}
        money={money}
        unlockedIds={unlockedIds}
        selectedColor={selectedColor}
        onSelectColor={setSelectedColor}
        onBuyVehicle={handleBuyVehicle}
        onSpawnVehicle={handleSpawnVehicle}
      />

      {/* Full City Map Modal (M key) */}
      <MapModal
        isOpen={mapOpen}
        onClose={() => setMapOpen(false)}
        snapshot={mapSnapshot}
        onSelectWaypoint={handleSelectWaypoint}
        onClearWaypoint={handleClearWaypoint}
      />
    </div>
  );
}
