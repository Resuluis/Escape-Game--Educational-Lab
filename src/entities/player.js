import * as THREE from 'three';
import { PLAYER, WORLD } from '../config.js';
import { getRoadCenterX, getTerrainHeight } from '../world/terrain.js';
import { testCircleVsVehicleOBB } from './vehicle.js';

export class PlayerCharacter {
  constructor(scene, env = null) {
    this.scene = scene;
    this.env = env; // Optional environment override for Workshop/Lab arenas
    this.group = new THREE.Group();
    this.position = new THREE.Vector3();
    this.yaw = 0;
    this.health = PLAYER.MAX_HEALTH;
    this.stamina = PLAYER.MAX_STAMINA;
    this.shoveTimer = 0;
    this.walkCycle = 0;
    this.isMoving = false;
    this.isSprinting = false;
    this.hitFlashTimer = 0;
    this.repairAnimActive = false;
    this.pushAnimActive = false;
    this.repairAnimClock = 0;
    this.carriedPartMesh = null;

    this._buildMesh();
    this.carryPivot = new THREE.Group();
    this.carryPivot.position.set(0, 1.08, -0.58);
    this.group.add(this.carryPivot);
    this.group.visible = false; // Starts inside the vehicle
    scene.add(this.group);
  }

  _getTerrainHeight(x, z) {
    return this.env && this.env.getTerrainHeight ? this.env.getTerrainHeight(x, z) : getTerrainHeight(x, z);
  }

  _clampPosition() {
    if (this.env && this.env.clampBounds) {
      this.env.clampBounds(this.position);
      return;
    }
    const roadX = getRoadCenterX(this.position.z);
    this.position.x = THREE.MathUtils.clamp(
      this.position.x,
      roadX - WORLD.MAX_X_OFFSET,
      roadX + WORLD.MAX_X_OFFSET
    );
    this.position.z = THREE.MathUtils.clamp(this.position.z, WORLD.GOAL_Z - 26, 22);
  }

  _buildMesh() {
    const jacketMat = new THREE.MeshStandardMaterial({
      color: 0xe84a43, // Vibrant coral-red explorer jacket so player pops against green forest!
      roughness: 0.72,
      flatShading: true,
    });
    this.jacketMat = jacketMat;
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, flatShading: true });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7c59f, roughness: 0.8, flatShading: true });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.9, flatShading: true });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, flatShading: true });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x38f2ff,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.4,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, flatShading: true });

    // Legs
    this.legL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.64, 0.26), pantsMat);
    this.legL.position.set(-0.15, 0.32, 0);
    this.legL.castShadow = true;
    this.group.add(this.legL);

    this.legR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.64, 0.26), pantsMat);
    this.legR.position.set(0.15, 0.32, 0);
    this.legR.castShadow = true;
    this.group.add(this.legR);

    // Torso
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.38), jacketMat);
    this.torso.position.y = 0.96;
    this.torso.castShadow = true;
    this.group.add(this.torso);

    // 2035 Explorer Backpack with glowing battery strip
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.26), packMat);
    pack.position.set(0, 1.0, 0.28);
    pack.castShadow = true;
    this.group.add(pack);

    const packLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.08), glowMat);
    packLight.position.set(0, 1.12, 0.42);
    this.group.add(packLight);

    // Arms
    this.armL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.58, 0.22), jacketMat);
    this.armL.position.set(-0.42, 0.94, 0);
    this.armL.castShadow = true;
    this.group.add(this.armL);

    this.armR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.58, 0.22), jacketMat);
    this.armR.position.set(0.42, 0.94, 0);
    this.armR.castShadow = true;

    // 3D Cross Lug Wrench (Bijon Anahtarı) held in right hand during tire/part repair
    this.wrenchGroup = new THREE.Group();
    this.wrenchGroup.position.set(0, -0.28, -0.18);
    const wrenchMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.72, flatShading: true });
    const wrenchGrip = new THREE.MeshStandardMaterial({ color: 0xd64c3b, roughness: 0.65, flatShading: true });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.44), wrenchMat);
    shaft.position.z = -0.14;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.05), wrenchMat);
    crossBar.position.z = -0.02;
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 8), wrenchGrip);
    socket.rotation.x = Math.PI / 2;
    socket.position.z = -0.36;
    this.wrenchGroup.add(shaft, crossBar, socket);
    this.wrenchGroup.visible = false;
    this.armR.add(this.wrenchGroup);
    this.group.add(this.armR);
    // Stylized chunky head
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.54;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.48), skinMat);
    head.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.54), hairMat);
    cap.position.y = 0.22;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), eyeMat);
    eyeL.position.set(-0.12, 0.04, -0.24);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.12;
    this.headGroup.add(head, cap, eyeL, eyeR);
    this.group.add(this.headGroup);
  }

  spawnAt(pos, yaw) {
    this.position.copy(pos);
    this.yaw = yaw;
    this.group.position.copy(pos);
    this.group.rotation.y = yaw;
    this.group.visible = true;
  }

  hideInVehicle() {
    this.group.visible = false;
    this.isMoving = false;
    this.isSprinting = false;
    this.setRepairAnim(false);
    this.setPushAnim(false);
  }

  setCarriedPart(meshOrNull) {
    if (this.carriedPartMesh) {
      this.carryPivot.remove(this.carriedPartMesh);
      this.carriedPartMesh = null;
    }
    if (meshOrNull) {
      meshOrNull.position.set(0, 0, 0);
      meshOrNull.rotation.set(0, 0, 0);
      meshOrNull.scale.setScalar(0.55);
      this.carryPivot.add(meshOrNull);
      this.carriedPartMesh = meshOrNull;
    }
  }

  setRepairAnim(active) {
    this.repairAnimActive = active;
    if (this.wrenchGroup) this.wrenchGroup.visible = active;
    if (!active) {
      this.repairAnimClock = 0;
      this.torso.position.y = 0.96;
      this.torso.rotation.x = 0;
      this.headGroup.position.y = 1.54;
      this.headGroup.rotation.x = 0;
      this.legL.position.y = 0.32;
      this.legR.position.y = 0.32;
      this.armL.position.y = 0.94;
      this.armR.position.y = 0.94;
      this.armR.rotation.z = 0;
    }
  }

  setPushAnim(active) {
    this.pushAnimActive = active;
    if (!active) {
      this.repairAnimClock = 0;
      this.torso.rotation.x = 0;
      this.armL.rotation.x = 0;
      this.armR.rotation.x = 0;
    }
  }
  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
    this.hitFlashTimer = 0.24;
  }

  getFirstPersonPose() {
    const eye = new THREE.Vector3(this.position.x, this.position.y + 1.62, this.position.z);
    const look = new THREE.Vector3(
      this.position.x - Math.sin(this.yaw) * 12,
      this.position.y + 1.5,
      this.position.z - Math.cos(this.yaw) * 12
    );
    return { eye, look };
  }

  update(dt, input, cameraMode, colliders, vehicle, perks) {
    if (this.shoveTimer > 0) this.shoveTimer = Math.max(0, this.shoveTimer - dt);

    // Medic passive regeneration!
    if (perks.has('medic') && this.health < PLAYER.MAX_HEALTH && this.health > 0) {
      this.health = Math.min(PLAYER.MAX_HEALTH, this.health + 2.5 * dt);
    }

    if (!this.group.visible) {
      this.stamina = Math.min(PLAYER.MAX_STAMINA, this.stamina + PLAYER.STAMINA_REGEN * dt);
      return;
    }

    let moveX = 0;
    let moveZ = 0;

    if (cameraMode === 'fp') {
      // Intuitive tank/FP steering when in 1st-person mode on foot
      if (input.left) this.yaw += 2.35 * dt;
      if (input.right) this.yaw -= 2.35 * dt;
      let fwd = 0;
      if (input.forward) fwd += 1;
      if (input.backward) fwd -= 1;
      moveX = -Math.sin(this.yaw) * fwd;
      moveZ = -Math.cos(this.yaw) * fwd;
    } else {
      // Crisp 3rd-person world-aligned movement (W goes up valley toward -Z)
      if (input.forward) moveZ -= 1;
      if (input.backward) moveZ += 1;
      if (input.left) moveX -= 1;
      if (input.right) moveX += 1;
    }

    const len = Math.hypot(moveX, moveZ);
    this.isMoving = len > 0.01;

    const wantsSprint = input.sprint && this.isMoving && this.stamina > 4;
    this.isSprinting = wantsSprint;
    if (wantsSprint) {
      const drain = perks.has('medic') ? PLAYER.STAMINA_DRAIN * 0.72 : PLAYER.STAMINA_DRAIN;
      this.stamina = Math.max(0, this.stamina - drain * dt);
    } else {
      const regen = perks.has('medic') ? PLAYER.STAMINA_REGEN * 1.45 : PLAYER.STAMINA_REGEN;
      this.stamina = Math.min(PLAYER.MAX_STAMINA, this.stamina + regen * dt);
    }

    if (this.isMoving) {
      moveX /= len;
      moveZ /= len;
      const speed = wantsSprint ? PLAYER.SPRINT_SPEED : PLAYER.WALK_SPEED;
      this.position.x += moveX * speed * dt;
      this.position.z += moveZ * speed * dt;

      if (cameraMode !== 'fp') {
        const targetYaw = Math.atan2(-moveX, -moveZ);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 12);
      }

      this.walkCycle += dt * (wantsSprint ? 15 : 10);
    } else {
      this.walkCycle = 0;
    }

    // Clamp to valley or lab arena bounds
    this._clampPosition();

    // Collisions with props & parked vehicle
    const pRadius = 0.58;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dz = this.position.z - c.z;
      if (Math.abs(dz) > 8) continue;
      const dx = this.position.x - c.x;
      if (Math.abs(dx) > 8) continue;
      const minD = pRadius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        this.position.x += (dx / d) * (minD - d);
        this.position.z += (dz / d) * (minD - d);
      }
    }

    // Exact OBB collision against parked vehicle (snug around doors, hood & tailgate — zero clipping!)
    if (vehicle) {
      const carHit = testCircleVsVehicleOBB(
        this.position.x,
        this.position.z,
        pRadius,
        vehicle.position,
        vehicle.yaw,
        0.04,
        vehicle.halfW || 1.18,
        vehicle.halfL || 2.68
      );
      if (carHit) {
        this.position.x += carHit.nx * carHit.penetration;
        this.position.z += carHit.nz * carHit.penetration;
      }
    }

    this.position.y = this._getTerrainHeight(this.position.x, this.position.z);
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    // Hide own head/body in 1st person so camera doesn't clip inside head
    this.headGroup.visible = cameraMode !== 'fp';
    this.torso.visible = cameraMode !== 'fp';

    // Cartoon swing animation + carrying / repair animation
    const swing = this.isMoving ? Math.sin(this.walkCycle) * 0.62 : 0;
    if (this.repairAnimActive) {
      this.repairAnimClock += 0.18;
      // Deep kneel / crouch down toward wheel & tighten lug nuts with bijon anahtarı!
      this.legL.position.y = 0.22;
      this.legR.position.y = 0.25;
      this.legL.rotation.x = -0.82;
      this.legR.rotation.x = -0.58;
      this.torso.position.y = 0.68;
      this.torso.rotation.x = 0.56;
      this.headGroup.position.y = 1.16;
      this.headGroup.rotation.x = 0.32;
      this.armL.position.y = 0.72;
      this.armR.position.y = 0.72;
      this.armL.rotation.x = 0.85;
      this.armR.rotation.x = 1.05 + Math.sin(this.repairAnimClock * 2.4) * 0.38;
      this.armR.rotation.z = Math.sin(this.repairAnimClock * 2.4) * 0.42;
      if (this.wrenchGroup) {
        this.wrenchGroup.rotation.z = this.repairAnimClock * 2.6;
      }
    } else if (this.pushAnimActive) {
      this.repairAnimClock += 0.2;
      this.legL.rotation.x = -0.35;
      this.legR.rotation.x = 0.35;
      this.torso.rotation.x = 0.52;
      this.armL.rotation.x = 1.38 + Math.sin(this.repairAnimClock) * 0.22;
      this.armR.rotation.x = 1.38 + Math.sin(this.repairAnimClock) * 0.22;
    } else if (this.carriedPartMesh) {
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.torso.rotation.x = 0.08;
      this.headGroup.rotation.x = 0;
      this.armL.rotation.x = 1.15;
      this.armR.rotation.x = 1.15;
    } else {
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.torso.rotation.x = 0;
      this.headGroup.rotation.x = 0;
      this.armL.rotation.x = -swing * 0.85;
      this.armR.rotation.x = swing * 0.85;
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.jacketMat.emissive.setHex(0xff3333);
      this.jacketMat.emissiveIntensity = 0.6;
    } else {
      this.jacketMat.emissive.setHex(0x000000);
      this.jacketMat.emissiveIntensity = 0;
    }
  }
}
