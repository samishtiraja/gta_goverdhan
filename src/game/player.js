import * as THREE from 'three';
import { resolveCircleCollisions, getGroundHeight } from './world.js';

export class Player {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.position.set(0, 0, 12);

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.95, 0.42),
      new THREE.MeshLambertMaterial({ color: 0xf97316 })
    );
    torso.position.y = 1.35;
    torso.castShadow = true;
    this.group.add(torso);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.5, 0.5),
      new THREE.MeshLambertMaterial({ color: 0xd99b66 })
    );
    head.position.y = 2.12;
    head.castShadow = true;
    this.group.add(head);

    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.18, 0.54),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    hair.position.y = 2.38;
    this.group.add(hair);

    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.12, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x09090b })
    );
    shades.position.set(0, 2.15, 0.25);
    this.group.add(shades);

    const legMat = new THREE.MeshLambertMaterial({ color: 0x1d4ed8 });
    const armMat = new THREE.MeshLambertMaterial({ color: 0xd99b66 });

    this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 0.3), legMat);
    this.leftLeg.position.set(-0.2, 0.45, 0);
    this.leftLeg.castShadow = true;
    this.group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 0.3), legMat);
    this.rightLeg.position.set(0.2, 0.45, 0);
    this.rightLeg.castShadow = true;
    this.group.add(this.rightLeg);

    this.leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.8, 0.22), armMat);
    this.leftArm.position.set(-0.52, 1.35, 0);
    this.leftArm.castShadow = true;
    this.group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.8, 0.22), armMat);
    this.rightArm.position.set(0.52, 1.35, 0);
    this.rightArm.castShadow = true;
    this.group.add(this.rightArm);

    scene.add(this.group);

    this.vy = 0;
    this.onGround = true;
    this.walkPhase = 0;
    this.inVehicle = null;
  }

  update(dt, keys, colliders, ramps) {
    if (this.inVehicle) {
      this.group.visible = false;
      this.group.position.copy(this.inVehicle.mesh.position);
      return;
    }

    this.group.visible = true;

    let moveForward = 0;
    let turn = 0;
    if (keys['KeyW'] || keys['ArrowUp']) moveForward += 1;
    if (keys['KeyS'] || keys['ArrowDown']) moveForward -= 1;
    if (keys['KeyA'] || keys['ArrowLeft']) turn += 1;
    if (keys['KeyD'] || keys['ArrowRight']) turn -= 1;

    this.group.rotation.y += turn * 3.0 * dt;

    const isSprinting = keys['ShiftLeft'] || keys['ShiftRight'];
    const speed = isSprinting ? 14 : 8;

    if (moveForward !== 0) {
      const dirX = Math.sin(this.group.rotation.y);
      const dirZ = Math.cos(this.group.rotation.y);
      const nx = this.group.position.x + dirX * moveForward * speed * dt;
      const nz = this.group.position.z + dirZ * moveForward * speed * dt;

      const res = resolveCircleCollisions(nx, nz, 0.6, colliders);
      this.group.position.x = res.x;
      this.group.position.z = res.z;

      this.walkPhase += dt * (isSprinting ? 14 : 9);
      const swing = Math.sin(this.walkPhase) * 0.65;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.8;
      this.rightArm.rotation.x = swing * 0.8;
    } else {
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
      this.leftArm.rotation.x = 0;
      this.rightArm.rotation.x = 0;
    }

    if (keys['Space'] && this.onGround) {
      this.vy = 8.5;
      this.onGround = false;
    }

    const groundY = getGroundHeight(this.group.position.x, this.group.position.z, ramps);
    this.vy -= 22 * dt;
    this.group.position.y += this.vy * dt;
    if (this.group.position.y <= groundY) {
      this.group.position.y = groundY;
      this.vy = 0;
      this.onGround = true;
    }
  }
}
