import * as THREE from 'three';
import govardhanMap from '../data/govardhanMap.json';
import { createWorld, CITY_BOUND, constrainToRoads, getBusStandSpawn } from './world.js';
import { Player } from './player.js';
import { Vehicle, spawnParkedVehicles } from './vehicles.js';
import { TrafficManager } from './traffic.js';
import { MissionManager } from './missions.js';
import { computeRoadPath } from './gps.js';
import { sound } from './audio.js';

export class GameEngine {
  constructor(container, minimapCanvas, callbacks) {
    this.container = container;
    this.minimapCanvas = minimapCanvas;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.Fog(0x7dd3fc, 250, 850);

    this.camera = new THREE.PerspectiveCamera(
      60,
      container.clientWidth / container.clientHeight,
      0.5,
      1200
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Lighting
    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x3f6212, 0.85);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight(0xfff7ed, 1.35);
    this.sun.position.set(80, 140, 60);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 420;
    const d = 140;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    const { colliders, ramps, landmarks } = createWorld(this.scene);
    this.colliders = colliders;
    this.ramps = ramps;
    this.landmarks = landmarks;

    this.player = new Player(this.scene);
    this.vehicles = spawnParkedVehicles(this.scene);
    const startSpot = getBusStandSpawn();
    this.player.group.position.set(startSpot.x, 0, startSpot.z);
    this.player.group.rotation.y = 2.8; // Face toward Mathura-Govardhan Rd
    this.vehicles.forEach((v, i) => {
      const snapped = constrainToRoads(
        startSpot.x + (i - 2) * 5,
        startSpot.z + (i % 2 === 0 ? 4 : -4)
      );
      v.mesh.position.set(snapped.x, 0, snapped.z);
      v.mesh.rotation.y = 2.8;
    });
    this.traffic = new TrafficManager(this.scene);
    this.missions = new MissionManager(this.scene, this.landmarks);

    // 3D GPS Navigation Highlight Group
    this.gpsGroup = new THREE.Group();
    this.scene.add(this.gpsGroup);
    this.customWaypoint = null;
    this.gpsPath = [];
    this.lastGpsUpdate = 0;

    // State
    this.started = false;
    this.paused = false;
    this.wantedLevel = 0;
    this.wantedCooldown = 0;
    this.hitCooldown = 0;
    this.keys = {};

    // Mouse Orbit Camera State
    this.camYawOffset = 0;
    this.camPitch = 0.38;
    this.camZoom = 1.0;
    this.isDragging = false;
    this.lastMouse = { x: 0, y: 0 };
    this.camPos = new THREE.Vector3(0, 8, -12);
    this.camTarget = new THREE.Vector3();

    this.callbacks.onMissionChange(this.missions.getTarget().name);

    this._bindEvents();
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._animate);
  }

  _bindEvents() {
    this._onKeyDown = (e) => {
      sound.init();
      this.keys[e.code] = true;
      if (!this.started || this.paused) return;

      if (e.code === 'KeyE' || e.code === 'KeyF') {
        this.toggleVehicle();
      } else if (e.code === 'KeyH') {
        sound.playHorn(this.player.inVehicle ? this.player.inVehicle.type : 'car');
      }
    };

    this._onKeyUp = (e) => {
      this.keys[e.code] = false;
    };

    this._onMouseDown = (e) => {
      sound.init();
      if (!this.started || this.paused) return;
      this.isDragging = true;
      this.lastMouse = { x: e.clientX, y: e.clientY };
    };

    this._onMouseMove = (e) => {
      if (!this.isDragging || !this.started || this.paused) return;
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY };

      this.camYawOffset -= dx * 0.006;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.12, 1.15);
    };

    this._onMouseUp = () => {
      this.isDragging = false;
    };

    this._onWheel = (e) => {
      if (!this.started || this.paused) return;
      this.camZoom = THREE.MathUtils.clamp(this.camZoom + e.deltaY * 0.0008, 0.65, 1.8);
    };

    // Single-finger Touch Drag for Mobile Camera Orbit
    this._touchId = null;
    this._onTouchStart = (e) => {
      sound.init();
      if (!this.started || this.paused || e.touches.length === 0) return;
      const t = e.touches[0];
      this._touchId = t.identifier;
      this.isDragging = true;
      this.lastMouse = { x: t.clientX, y: t.clientY };
    };

    this._onTouchMove = (e) => {
      if (!this.isDragging || !this.started || this.paused) return;
      const t = Array.from(e.touches).find((item) => item.identifier === this._touchId) || e.touches[0];
      if (!t) return;
      e.preventDefault();
      const dx = t.clientX - this.lastMouse.x;
      const dy = t.clientY - this.lastMouse.y;
      this.lastMouse = { x: t.clientX, y: t.clientY };

      this.camYawOffset -= dx * 0.007;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.12, 1.15);
    };

    this._onTouchEnd = () => {
      this._touchId = null;
      this.isDragging = false;
    };

    this._onResize = () => {
      if (!this.container) return;
      this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.renderer.domElement.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    this.renderer.domElement.addEventListener('wheel', this._onWheel, { passive: true });
    this.renderer.domElement.addEventListener('touchstart', this._onTouchStart, { passive: true });
    this.renderer.domElement.addEventListener('touchmove', this._onTouchMove, { passive: false });
    this.renderer.domElement.addEventListener('touchend', this._onTouchEnd);
    this.renderer.domElement.addEventListener('touchcancel', this._onTouchEnd);
    window.addEventListener('resize', this._onResize);
  }

  setKey(code, pressed) {
    sound.init();
    this.keys[code] = pressed;
  }

  triggerHorn() {
    sound.init();
    if (!this.started || this.paused) return;
    sound.playHorn(this.player.inVehicle ? this.player.inVehicle.type : 'car');
  }

  start() {
    sound.init();
    this.started = true;
    sound.speak('गोवर्धन मथुरा में आपका स्वागत है');
    this.callbacks.onToast('गोवर्धन, मथुरा में आपका स्वागत है! 🇮🇳');
  }

  setMinimapCanvas(canvas) {
    this.minimapCanvas = canvas;
  }

  setPaused(paused) {
    this.paused = paused;
    this.isDragging = false;
    this.keys = {};
    if (paused) {
      sound.stopEngine();
    } else if (this.player.inVehicle) {
      sound.startEngine(this.player.inVehicle.type);
    }
  }

  getMapSnapshot() {
    const activeObj = this.player.inVehicle ? this.player.inVehicle.mesh : this.player.group;
    return {
      playerPos: {
        x: activeObj.position.x,
        z: activeObj.position.z,
        rotY: activeObj.rotation.y,
      },
      target: this.missions.getTarget(),
      customWaypoint: this.customWaypoint,
      gpsPath: this.gpsPath,
      landmarks: this.landmarks,
      vehicles: this.vehicles.map((v) => ({ x: v.mesh.position.x, z: v.mesh.position.z })),
      police: this.traffic.policeCars.map((p) => ({ x: p.mesh.position.x, z: p.mesh.position.z })),
    };
  }

  setCustomWaypoint(wp) {
    this.customWaypoint = wp;
    if (wp) {
      const activeObj = this.player.inVehicle ? this.player.inVehicle.mesh : this.player.group;
      this._rebuildGpsVisuals(activeObj.position.x, activeObj.position.z);
      sound.speak(`रास्ता सेट हो गया: ${wp.name}`);
      this.callbacks.onToast(`🧭 रास्ता सेट: ${wp.name} — नीली लाइन को फॉलो करें!`);
    } else {
      this.gpsPath = [];
      this._clearGpsGroup();
    }
    this.callbacks.onWaypointChange?.(wp);
  }

  _clearGpsGroup() {
    while (this.gpsGroup.children.length > 0) {
      const child = this.gpsGroup.children[0];
      this.gpsGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
  }

  _rebuildGpsVisuals(px, pz) {
    this._clearGpsGroup();
    if (!this.customWaypoint) return;

    const pts = computeRoadPath(px, pz, this.customWaypoint.x, this.customWaypoint.z);
    this.gpsPath = pts;

    const ribbonMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.78,
    });
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1) continue;

      const angle = Math.atan2(dx, dz);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, len), ribbonMat);
      seg.position.set((a.x + b.x) / 2, 0.25, (a.z + b.z) / 2);
      seg.rotation.y = angle;
      this.gpsGroup.add(seg);

      // Floating directional chevrons along the segment
      const step = 28;
      for (let d = 14; d < len - 6; d += step) {
        const t = d / len;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 4), arrowMat);
        cone.rotation.x = Math.PI / 2;
        cone.rotation.z = -angle;
        cone.position.set(a.x + dx * t, 1.3, a.z + dz * t);
        this.gpsGroup.add(cone);
      }
    }

    // Destination Beacon
    const destRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.2, 24),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, side: THREE.DoubleSide })
    );
    destRing.rotation.x = -Math.PI / 2;
    destRing.position.set(this.customWaypoint.x, 0.26, this.customWaypoint.z);
    this.gpsGroup.add(destRing);

    const destBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 1.8, 45, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
      })
    );
    destBeam.position.set(this.customWaypoint.x, 22.5, this.customWaypoint.z);
    this.gpsGroup.add(destBeam);
  }

  spawnAndEnterVehicle(type, colorNum) {
    // Exit current vehicle if inside
    if (this.player.inVehicle) {
      this.player.inVehicle.driver = null;
      this.player.inVehicle = null;
    }

    const px = this.player.group.position.x;
    const pz = this.player.group.position.z;
    const rot = this.player.group.rotation.y;

    const newVeh = new Vehicle(this.scene, type, px, pz, rot, colorNum);
    this.vehicles.push(newVeh);

    // Enter immediately
    this.player.inVehicle = newVeh;
    newVeh.driver = 'player';
    this.camYawOffset = 0;
    sound.startEngine(newVeh.type);

    this.callbacks.onHudUpdate({
      inVehicle: true,
      vehicleName: newVeh.spec.name,
      speed: 0,
      nearbyVehicle: null,
    });
    this.callbacks.onToast(`🚀 ${newVeh.spec.name} तैयार है! ड्राइव करें!`);
  }

  findNearestVehicle() {
    let nearest = null;
    let minDistSq = 25;
    for (const v of this.vehicles) {
      const dx = v.mesh.position.x - this.player.group.position.x;
      const dz = v.mesh.position.z - this.player.group.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDistSq) {
        minDistSq = distSq;
        nearest = v;
      }
    }
    return nearest;
  }

  toggleVehicle() {
    if (this.player.inVehicle) {
      const v = this.player.inVehicle;
      v.driver = null;
      v.speed *= 0.2;
      this.player.inVehicle = null;
      sound.stopEngine();
      const sideOffset = new THREE.Vector3(-2.3, 0, 0).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        v.mesh.rotation.y
      );
      this.player.group.position.copy(v.mesh.position).add(sideOffset);
      this.player.group.position.y = 0;
    } else {
      const nearest = this.findNearestVehicle();
      if (nearest) {
        this.player.inVehicle = nearest;
        nearest.driver = 'player';
        this.camYawOffset = 0;
        sound.startEngine(nearest.type);
      }
    }
  }

  _drawMinimap(activePos, targetPos) {
    const canvas = this.minimapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const radarRange = 155;
    const scale = (w / 2) / radarRange;
    const cx = w / 2;
    const cy = h / 2;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);

    // Draw Govardhan water kunds on Minimap
    ctx.fillStyle = '#0ea5e9';
    for (const water of govardhanMap.waters || []) {
      if (water.points.length < 3) continue;
      ctx.beginPath();
      water.points.forEach((pt, idx) => {
        const wx = cx + (pt.x - activePos.x) * scale;
        const wy = cy + (pt.z - activePos.z) * scale;
        if (idx === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      });
      ctx.closePath();
      ctx.fill();
    }

    // Draw Govardhan roads relative to player
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    for (const r of govardhanMap.roads) {
      ctx.beginPath();
      r.points.forEach((pt, idx) => {
        const rx = cx + (pt.x - activePos.x) * scale;
        const ry = cy + (pt.z - activePos.z) * scale;
        if (idx === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      });
      ctx.stroke();
    }

    // Draw parked vehicles
    ctx.fillStyle = '#facc15';
    this.vehicles.forEach((v) => {
      const vx = cx + (v.mesh.position.x - activePos.x) * scale;
      const vy = cy + (v.mesh.position.z - activePos.z) * scale;
      ctx.fillRect(vx - 2, vy - 2, 4, 4);
    });

    // Draw GPS Route on Minimap
    if (this.gpsPath.length > 1) {
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      this.gpsPath.forEach((pt, idx) => {
        const mx = cx + (pt.x - activePos.x) * scale;
        const my = cy + (pt.z - activePos.z) * scale;
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.stroke();
    }

    // Draw custom GPS waypoint if set
    if (this.customWaypoint) {
      let wx = (this.customWaypoint.x - activePos.x) * scale;
      let wy = (this.customWaypoint.z - activePos.z) * scale;
      const wDist = Math.hypot(wx, wy);
      const maxR = w / 2 - 8;
      if (wDist > maxR) {
        wx = (wx / wDist) * maxR;
        wy = (wy / wDist) * maxR;
      }
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(cx + wx, cy + wy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Draw mission target (clamped to radar edge if far)
    let dx = (targetPos.x - activePos.x) * scale;
    let dy = (targetPos.z - activePos.z) * scale;
    const dist = Math.hypot(dx, dy);
    const maxR = w / 2 - 8;
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Draw player at center
    ctx.fillStyle = '#ff9933';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  _animate = (now) => {
    this._rafId = requestAnimationFrame(this._animate);
    const dt = Math.min((now - this._lastTime) / 1000, 0.05);
    this._lastTime = now;

    if (this.started && !this.paused) {
      if (this.hitCooldown > 0) this.hitCooldown -= dt;

      if (this.wantedLevel > 0) {
        this.wantedCooldown -= dt;
        if (this.wantedCooldown <= 0) {
          this.wantedLevel = Math.max(0, this.wantedLevel - 1);
          this.wantedCooldown = 12;
          this.callbacks.onWantedChange(this.wantedLevel);
        }
      }

      this.player.update(dt, this.keys, this.colliders, this.ramps);

      for (const v of this.vehicles) {
        if (v.driver === 'player') {
          v.updatePlayerDrive(dt, this.keys, this.colliders, this.ramps, (maxY) => {
            const bonus = Math.round(maxY * 50);
            this.callbacks.onScore(bonus);
            this.callbacks.onToast(`🔥 शानदार स्टंट जंप! +₹${bonus}`);
          });
        } else if (Math.abs(v.speed) > 0.1) {
          v.speed *= Math.pow(0.15, dt);
        }
      }

      const activeObj = this.player.inVehicle ? this.player.inVehicle.mesh : this.player.group;
      const activePos = activeObj.position;

      // Keep sun shadow frustum centered near player
      this.sun.position.set(activePos.x + 80, 140, activePos.z + 60);
      this.sun.target.position.set(activePos.x, 0, activePos.z);

      const nearby = this.player.inVehicle ? null : this.findNearestVehicle();
      this.callbacks.onHudUpdate({
        inVehicle: Boolean(this.player.inVehicle),
        vehicleName: this.player.inVehicle ? this.player.inVehicle.spec.name : '',
        speed: this.player.inVehicle ? Math.round(Math.abs(this.player.inVehicle.speed) * 3.2) : 0,
        nearbyVehicle: nearby ? nearby.spec.name : null,
      });

      this.traffic.update(dt, activePos, this.wantedLevel, this.colliders, () => {
        if (this.hitCooldown <= 0) {
          this.hitCooldown = 1.2;
          sound.playBump();
          if (this.wantedLevel < 3) {
            this.wantedLevel += 1;
            this.wantedCooldown = 14;
            this.callbacks.onWantedChange(this.wantedLevel);
            this.callbacks.onToast('🚨 पुलिस अलर्ट! Wanted Level बढ़ गया!');
          }
        }
      });

      this.missions.update(
        dt,
        activePos,
        (pts) => this.callbacks.onScore(pts),
        (doneName, nextName) => {
          this.callbacks.onToast(`✅ ${doneName} पर डिलीवरी पूरी! +₹500`);
          this.callbacks.onMissionChange(nextName);
        }
      );

      // Update GPS Waypoint path & arrival
      if (this.customWaypoint) {
        const distToWp = Math.hypot(
          this.customWaypoint.x - activePos.x,
          this.customWaypoint.z - activePos.z
        );
        if (distToWp < 16) {
          const reachedName = this.customWaypoint.name;
          this.setCustomWaypoint(null);
          sound.playMissionComplete();
          sound.speak(`आप ${reachedName} पर पहुँच गए हैं`);
          this.callbacks.onToast(`📍 आप ${reachedName} पर पहुँच गए!`);
        } else if (now - this.lastGpsUpdate > 450) {
          this.lastGpsUpdate = now;
          this._rebuildGpsVisuals(activePos.x, activePos.z);
        }
      }

      // Smooth Orbit Camera
      const baseDist = (this.player.inVehicle ? 11.5 : 7.5) * this.camZoom;
      if (!this.isDragging && this.player.inVehicle && Math.abs(this.player.inVehicle.speed) > 3) {
        this.camYawOffset = THREE.MathUtils.lerp(this.camYawOffset, 0, 2.2 * dt);
      }

      const totalYaw = activeObj.rotation.y + this.camYawOffset;
      const horizDist = Math.cos(this.camPitch) * baseDist;
      const vertDist = Math.sin(this.camPitch) * baseDist + 1.5;

      const desiredCamPos = new THREE.Vector3(
        activePos.x - Math.sin(totalYaw) * horizDist,
        activePos.y + vertDist,
        activePos.z - Math.cos(totalYaw) * horizDist
      );
      this.camPos.lerp(desiredCamPos, 1 - Math.pow(0.015, dt));
      this.camera.position.copy(this.camPos);

      this.camTarget.set(activePos.x, activePos.y + 1.6, activePos.z);
      this.camera.lookAt(this.camTarget);

      this._drawMinimap(activePos, this.missions.getTarget());
    } else if (!this.started) {
      const t = now * 0.00025;
      this.camera.position.set(Math.sin(t) * 45, 22, Math.cos(t) * 45);
      this.camera.lookAt(0, 2, 0);
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    sound.stopEngine();
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    this.renderer.domElement.removeEventListener('wheel', this._onWheel);
    this.renderer.domElement.removeEventListener('touchstart', this._onTouchStart);
    this.renderer.domElement.removeEventListener('touchmove', this._onTouchMove);
    this.renderer.domElement.removeEventListener('touchend', this._onTouchEnd);
    this.renderer.domElement.removeEventListener('touchcancel', this._onTouchEnd);
    window.removeEventListener('resize', this._onResize);
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.renderer.dispose();
  }
}
