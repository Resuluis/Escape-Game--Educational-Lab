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
    const beanieMat = new THREE.MeshStandardMaterial({ color: 0xe2a032, roughness: 0.86, flatShading: true });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.86, flatShading: true });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0x24787d, roughness: 0.85, flatShading: true });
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

    // Torso (winter coat + cozy wrapped scarf matching opening cinematic!)
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.38), jacketMat);
    this.torso.position.y = 0.96;
    this.torso.castShadow = true;
    this.group.add(this.torso);

    const scarfWrap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.44), scarfMat);
    scarfWrap.position.y = 0.36;
    this.torso.add(scarfWrap);
    const scarfStripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.05, 0.46), creamMat);
    scarfStripe.position.y = 0.36;
    this.torso.add(scarfStripe);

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
    this.group.add(this.armR);

    // Stylized chunky head with knitted beanie matching opening cinematic
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.54;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.48), skinMat);
    head.castShadow = true;
    const beanieCuff = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.55), beanieMat);
    beanieCuff.position.y = 0.21;
    const beanieStripe = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.07, 0.52), creamMat);
    beanieStripe.position.y = 0.3;
    const beanieTop = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.18, 7), beanieMat);
    beanieTop.position.y = 0.4;
    const beaniePom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), creamMat);
    beaniePom.position.y = 0.53;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), eyeMat);
    eyeL.position.set(-0.12, 0.04, -0.24);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.12;
    this.headGroup.add(head, beanieCuff, beanieStripe, beanieTop, beaniePom, eyeL, eyeR);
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
    this.repairAnimActive = false;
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
    if (!active) {
      this.repairAnimClock = 0;
      this.torso.rotation.x = 0;
      this.headGroup.rotation.x = 0;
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
      if (c.radius <= 0) continue;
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
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    if (this.repairAnimActive) {
      this.repairAnimClock += 0.16;
      this.torso.rotation.x = 0.36;
      this.headGroup.rotation.x = 0.22;
      this.armL.rotation.x = 0.72 + Math.sin(this.repairAnimClock * 1.4) * 0.18;
      this.armR.rotation.x = 0.85 + Math.sin(this.repairAnimClock * 2.5) * 0.55;
    } else if (this.carriedPartMesh) {
      this.torso.rotation.x = 0.08;
      this.headGroup.rotation.x = 0;
      this.armL.rotation.x = 1.15;
      this.armR.rotation.x = 1.15;
    } else {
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
