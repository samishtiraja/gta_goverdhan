import React from 'react';
import { X, Check, Lock, Palette, Car } from 'lucide-react';
import { VEHICLE_CATALOG, PAINT_COLORS } from '../game/vehicles.js';

export default function GarageModal({
  isOpen,
  onClose,
  money,
  unlockedIds,
  selectedColor,
  onSelectColor,
  onBuyVehicle,
  onSpawnVehicle,
}) {
  if (!isOpen) return null;

  return (
    <div className="garage-overlay">
      <div className="garage-card">
        <div className="garage-header">
          <div>
            <h2>
              <Car size={24} className="inline-icon" /> देसी गैरेज (Desi Garage)
            </h2>
            <p>कमाए हुए पैसों से नई गाड़ियाँ खरीदें, रंग बदलें और सड़क पर उतारें!</p>
          </div>
          <div className="garage-right-head">
            <span className="garage-money">₹ {money}</span>
            <button className="close-btn" onClick={onClose} title="बंद करें (G / Esc)">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Paint Color Picker */}
        <div className="color-bar">
          <span className="color-label">
            <Palette size={16} /> गाड़ी का रंग चुनें:
          </span>
          <div className="color-swatches">
            {PAINT_COLORS.map((c) => (
              <button
                key={c.hex}
                className={`swatch ${selectedColor.hex === c.hex ? 'active' : ''}`}
                style={{ backgroundColor: c.hex }}
                title={c.name}
                onClick={() => onSelectColor(c)}
              />
            ))}
          </div>
        </div>

        {/* Vehicle Cards */}
        <div className="vehicle-grid">
          {VEHICLE_CATALOG.map((v) => {
            const unlocked = unlockedIds.includes(v.id);
            const canAfford = money >= v.price;

            return (
              <div key={v.id} className={`veh-card ${unlocked ? 'unlocked' : ''}`}>
                <div className="veh-card-top">
                  <h3>{v.name}</h3>
                  <span className="veh-price">
                    {v.price === 0 ? 'FREE' : `₹ ${v.price}`}
                  </span>
                </div>
                <p className="veh-sub">{v.subtitle}</p>

                <div className="stat-bars">
                  <div className="stat-row">
                    <span>रफ़्तार</span>
                    <div className="bar-bg">
                      <div className="bar-fill" style={{ width: `${v.speedStat}%` }} />
                    </div>
                  </div>
                  <div className="stat-row">
                    <span>कंट्रोल</span>
                    <div className="bar-bg">
                      <div className="bar-fill green" style={{ width: `${v.handlingStat}%` }} />
                    </div>
                  </div>
                </div>

                {unlocked ? (
                  <button
                    className="btn-spawn"
                    onClick={() => onSpawnVehicle(v)}
                  >
                    <Check size={16} /> चलाएं (Spawn)
                  </button>
                ) : (
                  <button
                    className={`btn-buy ${canAfford ? '' : 'disabled'}`}
                    disabled={!canAfford}
                    onClick={() => onBuyVehicle(v)}
                  >
                    <Lock size={15} />{' '}
                    {canAfford ? `खरीदें (₹${v.price})` : `₹${v.price - money} और कमाएं`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
