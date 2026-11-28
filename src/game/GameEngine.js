import * as THREE from 'three';
import { createWorld, CITY_BOUND, ROAD_COORDS } from './world.js';
import { Player } from './player.js';
import { Vehicle, spawnParkedVehicles } from './vehicles.js';
import { TrafficManager } from './traffic.js';
import { MissionManager } from './missions.js';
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
    this.traffic = new TrafficManager(this.scene);
    this.missions = new MissionManager(this.scene);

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
    window.addEventListener('resize', this._onResize);
  }

  start() {
    sound.init();
    this.started = true;
    this.callbacks.onToast('देसी नगर में आपका स्वागत है! 🇮🇳');
  }

  setPaused(paused) {
    this.paused = paused;
    this.isDragging = false;
    this.keys = {};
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
      landmarks: this.landmarks,
      vehicles: this.vehicles.map((v) => ({ x: v.mesh.position.x, z: v.mesh.position.z })),
      police: this.traffic.policeCars.map((p) => ({ x: p.mesh.position.x, z: p.mesh.position.z })),
    };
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

    // Draw roads relative to player
    ctx.fillStyle = '#475569';
    ROAD_COORDS.forEach((rc) => {
      const rx = cx + (rc - activePos.x) * scale;
      const ry = cy + (rc - activePos.z) * scale;
      ctx.fillRect(0, ry - 4, w, 8);
      ctx.fillRect(rx - 4, 0, 8, h);
    });

    // Draw parked vehicles
    ctx.fillStyle = '#facc15';
    this.vehicles.forEach((v) => {
      const vx = cx + (v.mesh.position.x - activePos.x) * scale;
      const vy = cy + (v.mesh.position.z - activePos.z) * scale;
      ctx.fillRect(vx - 2, vy - 2, 4, 4);
    });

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
      this.camPos.lerp(desiredCamPos, 1 - Math.pow(0.002, dt));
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
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    this.renderer.domElement.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('resize', this._onResize);
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.renderer.dispose();
  }
}
