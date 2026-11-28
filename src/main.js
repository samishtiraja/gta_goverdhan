import * as THREE from 'three';
import { createWorld, CITY_BOUND, ROAD_COORDS } from './world.js';
import { Player } from './player.js';
import { spawnParkedVehicles } from './vehicles.js';
import { TrafficManager } from './traffic.js';
import { MissionManager } from './missions.js';
import { sound } from './audio.js';

// DOM Elements
const container = document.getElementById('game-container');
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const scoreEl = document.getElementById('score-val');
const missionTextEl = document.getElementById('mission-text');
const interactPrompt = document.getElementById('interact-prompt');
const interactText = document.getElementById('interact-text');
const toastEl = document.getElementById('toast');
const vehicleHud = document.getElementById('vehicle-hud');
const footHud = document.getElementById('foot-hud');
const vehicleNameEl = document.getElementById('vehicle-name');
const speedNumEl = document.getElementById('speed-num');
const muteBtn = document.getElementById('mute-btn');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');
const starEls = [
  document.getElementById('star-1'),
  document.getElementById('star-2'),
  document.getElementById('star-3'),
];

// Scene Setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7dd3fc);
scene.fog = new THREE.Fog(0x7dd3fc, 85, 220);

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.5,
  300
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Lighting (Warm Indian Afternoon Sun)
const hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x3f6212, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
sunLight.position.set(60, 95, 50);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 250;
const d = 110;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

// World & Entities
const { colliders } = createWorld(scene);
const player = new Player(scene);
const vehicles = spawnParkedVehicles(scene);
const traffic = new TrafficManager(scene);
const missions = new MissionManager(scene);

// Game State
let gameStarted = false;
let score = 0;
let wantedLevel = 0;
let wantedCooldown = 0;
let hitCooldown = 0;
let toastTimer = 0;
const keys = {};
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3(0, 8, -12);

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  toastTimer = 3.0;
}

function addScore(amount) {
  score += amount;
  scoreEl.textContent = score;
}

function updateWantedUI() {
  starEls.forEach((el, idx) => {
    el.classList.toggle('active', idx < wantedLevel);
  });
}

function updateMissionText() {
  const target = missions.getTarget();
  missionTextEl.textContent = `मिशन: हरी रोशनी तक जाएं — ${target.name}`;
}

updateMissionText();

// Input Handling
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (!gameStarted) return;

  if (e.code === 'KeyE' || e.code === 'KeyF') {
    handleVehicleToggle();
  } else if (e.code === 'KeyH') {
    if (player.inVehicle) {
      sound.playHorn(player.inVehicle.type === 'auto');
    } else {
      sound.playHorn(false);
    }
  } else if (e.code === 'KeyM') {
    toggleMute();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function toggleMute() {
  const muted = sound.toggleMute();
  muteBtn.textContent = muted ? '🔇 Muted' : '🔊 Sound ON';
}

muteBtn.addEventListener('click', toggleMute);

startBtn.addEventListener('click', () => {
  sound.init();
  gameStarted = true;
  startScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  showToast('देसी नगर में आपका स्वागत है! 🇮🇳');
});

function findNearestVehicle() {
  let nearest = null;
  let minDistSq = 25; // 5 meters
  for (const v of vehicles) {
    const dx = v.mesh.position.x - player.group.position.x;
    const dz = v.mesh.position.z - player.group.position.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      nearest = v;
    }
  }
  return nearest;
}

function handleVehicleToggle() {
  if (player.inVehicle) {
    // Exit vehicle
    const v = player.inVehicle;
    v.driver = null;
    v.speed *= 0.2;
    player.inVehicle = null;
    const sideOffset = new THREE.Vector3(-2.3, 0, 0).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      v.mesh.rotation.y
    );
    player.group.position.copy(v.mesh.position).add(sideOffset);
    player.group.position.y = 0;
    vehicleHud.classList.add('hidden');
    footHud.classList.remove('hidden');
  } else {
    const nearest = findNearestVehicle();
    if (nearest) {
      player.inVehicle = nearest;
      nearest.driver = 'player';
      vehicleNameEl.textContent = nearest.spec.label;
      vehicleHud.classList.remove('hidden');
      footHud.classList.add('hidden');
      interactPrompt.classList.add('hidden');
    }
  }
}

function drawMinimap(activePos, targetPos) {
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const scale = w / (CITY_BOUND * 2.2);
  const cx = w / 2;
  const cy = h / 2;

  minimapCtx.clearRect(0, 0, w, h);
  minimapCtx.fillStyle = '#1e293b';
  minimapCtx.fillRect(0, 0, w, h);

  // Draw roads
  minimapCtx.fillStyle = '#475569';
  ROAD_COORDS.forEach((rc) => {
    const rx = cx + rc * scale;
    const ry = cy + rc * scale;
    minimapCtx.fillRect(0, ry - 4, w, 8);
    minimapCtx.fillRect(rx - 4, 0, 8, h);
  });

  // Draw parked vehicles
  minimapCtx.fillStyle = '#facc15';
  vehicles.forEach((v) => {
    const vx = cx + v.mesh.position.x * scale;
    const vy = cy + v.mesh.position.z * scale;
    minimapCtx.fillRect(vx - 2, vy - 2, 4, 4);
  });

  // Draw mission target
  const tx = cx + targetPos.x * scale;
  const ty = cy + targetPos.z * scale;
  minimapCtx.fillStyle = '#22c55e';
  minimapCtx.beginPath();
  minimapCtx.arc(tx, ty, 5, 0, Math.PI * 2);
  minimapCtx.fill();

  // Draw player dot
  const px = cx + activePos.x * scale;
  const py = cy + activePos.z * scale;
  minimapCtx.fillStyle = '#ff9933';
  minimapCtx.beginPath();
  minimapCtx.arc(px, py, 4.5, 0, Math.PI * 2);
  minimapCtx.fill();
  minimapCtx.strokeStyle = '#ffffff';
  minimapCtx.lineWidth = 1.5;
  minimapCtx.stroke();
}

// Main Loop
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (gameStarted) {
    if (hitCooldown > 0) hitCooldown -= dt;
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toastEl.classList.add('hidden');
    }

    if (wantedLevel > 0) {
      wantedCooldown -= dt;
      if (wantedCooldown <= 0) {
        wantedLevel = Math.max(0, wantedLevel - 1);
        wantedCooldown = 12;
        updateWantedUI();
      }
    }

    // Player & Vehicle Updates
    player.update(dt, keys, colliders);

    for (const v of vehicles) {
      if (v.driver === 'player') {
        v.updatePlayerDrive(dt, keys, colliders);
        speedNumEl.textContent = Math.round(Math.abs(v.speed) * 3.2);
      } else if (Math.abs(v.speed) > 0.1) {
        v.speed *= Math.pow(0.15, dt);
      }
    }

    const activeObj = player.inVehicle ? player.inVehicle.mesh : player.group;
    const activePos = activeObj.position;

    // Proximity prompt when on foot
    if (!player.inVehicle) {
      const nearest = findNearestVehicle();
      if (nearest) {
        interactText.textContent = `${nearest.spec.label} में बैठें`;
        interactPrompt.classList.remove('hidden');
      } else {
        interactPrompt.classList.add('hidden');
      }
    }

    // Traffic & Police
    traffic.update(dt, activePos, wantedLevel, colliders, () => {
      if (hitCooldown <= 0) {
        hitCooldown = 1.2;
        sound.playBump();
        if (wantedLevel < 3) {
          wantedLevel += 1;
          wantedCooldown = 14;
          updateWantedUI();
          showToast('🚨 पुलिस अलर्ट! Wanted Level बढ़ गया!');
        }
      }
    });

    // Missions & Coins
    missions.update(
      dt,
      activePos,
      (pts) => addScore(pts),
      (doneName, nextName) => {
        showToast(`✅ ${doneName} पर डिलीवरी पूरी! +₹500`);
        updateMissionText();
      }
    );

    // Smooth Third-Person Camera
    const distBack = player.inVehicle ? 11.5 : 7.5;
    const heightUp = player.inVehicle ? 5.2 : 4.2;
    const yaw = activeObj.rotation.y;

    const desiredCamPos = new THREE.Vector3(
      activePos.x - Math.sin(yaw) * distBack,
      activePos.y + heightUp,
      activePos.z - Math.cos(yaw) * distBack
    );
    camPos.lerp(desiredCamPos, 1 - Math.pow(0.002, dt));
    camera.position.copy(camPos);

    camTarget.set(activePos.x, activePos.y + 1.6, activePos.z);
    camera.lookAt(camTarget);

    // Minimap
    drawMinimap(activePos, missions.getTarget());
  } else {
    // Idle orbit camera on start screen
    const t = now * 0.00025;
    camera.position.set(Math.sin(t) * 45, 22, Math.cos(t) * 45);
    camera.lookAt(0, 2, 0);
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
