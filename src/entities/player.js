import * as THREE from 'three';
import { BOTTLE, FIRE_RING, PLAYER, TERRAIN_SPEED, WORLD } from '../config.js';
import { getRoadCenterX, getSurfaceInfo, getTerrainHeight } from '../world/terrain.js';
import { SpeedModifierSystem } from '../systems/speedModifier.js';
import {
  createPlayerMeshParts,
  createSpikedBatMesh,
  createFireExtinguisherMesh,
} from './characterMeshes.js';
import { testCircleVsVehicleOBB } from './vehicle.js';
import { disposeObject3D } from '../utils/dispose.js';

// (vx, vz) hızını (tx, tz) hedefine en fazla maxDelta kadar yaklaştırır — yönden bağımsız ivme
function moveTowards2D(vx, vz, tx, tz, maxDelta) {
  const dx = tx - vx;
  const dz = tz - vz;
  const d = Math.hypot(dx, dz);
  if (d <= maxDelta || d < 1e-6) return [tx, tz];
  return [vx + (dx / d) * maxDelta, vz + (dz / d) * maxDelta];
}

/**
 * Yaya Oyuncu Karakteri
 *
 * Desteklenen sistemler:
 * - WASD hareket + Fare (Mouse) ile bakış/nişangâh kontrolü (Top-Down/TPS/FPS)
 * - Space tuşu ile Stamina tüketen Hızlı Kaçınma / Zıplama (Dash/Dodge)
 * - Ortak Hız Hesaplama Sistemi (SpeedModifierSystem): sprint, arazi ve can cezası çarpanları
 * - %0 - %100 Stamina ve %0'da tükenme kilidi
 * - Hareketsizlik / Sessizlik (Stealth) sayacı ve Taunt / Şişe / Ateş / [F] bekleme süreleri
 */
export class PlayerCharacter {
  constructor(scene, env = null) {
    this.scene = scene;
    this.env = env;
    this.group = new THREE.Group();
    this.position = new THREE.Vector3();
    this.yaw = 0;
    this.lookPitch = 0;
    this.aimWorldPos = null;

    this.maxHealth = PLAYER.MAX_HEALTH;
    this.health = this.maxHealth;
    this.stamina = PLAYER.MAX_STAMINA;
    this.staminaExhausted = false;
    this.difficultyDamageMult = 1.0;
    this.staminaRegenMult = 1.0;

    // Kaçınma / Zıplama (Dash/Dodge) durumu
    this.dashTimer = 0;
    this.dashDuration = PLAYER.DASH_DURATION;
    this.dashCooldown = 0;
    this.dashDirX = 0;
    this.dashDirZ = -1;

    // Aksiyon ve gizlilik durumları
    this.shoveTimer = 0;
    this.tauntCooldown = 0;
    this.tauntTimer = 0;
    this.bottleCooldown = 0;
    this.bottleAmmo = BOTTLE.MAX_AMMO;
    this.fireRingCooldown = 0;
    this.fAbilityCooldown = 0;
    this.throwAnimTimer = 0;

    this.stillTimer = 0;
    this.isSilent = false;
    this.noiseRadius = 0;

    this.walkCycle = 0;
    this.isMoving = false;
    this.isSprinting = false;
    this.hitFlashTimer = 0;
    this.repairAnimActive = false;
    this.pushAnimActive = false;
    this.repairAnimClock = 0;
    this.carriedPartMesh = null;

    // Zemin & ortak hız değiştirici durumu
    this.currentSurface = 'trail';
    this.currentTerrainMult = 1.0;
    this.currentHealthMult = 1.0;
    this.currentSpeed = 0;
    this.maxMoveSpeed = PLAYER.WALK_SPEED;
    this.speedSystem = new SpeedModifierSystem(PLAYER.WALK_SPEED, { minSpeed: 0.6, maxSpeed: 30 });

    // İvme (inertia) için anlık hız vektörü & yorgunluk duruşu zamanlayıcısı
    this.velX = 0;
    this.velZ = 0;
    this.currentMud = 0; // 0–1 çamur yoğunluğu (çamurda kayma için)
    this.breathTime = 0;
    this.ambientDarkness = 0;

    this._buildMesh();
    this.carryPivot = new THREE.Group();
    this.carryPivot.position.set(0, 1.08, -0.58);
    this.group.add(this.carryPivot);
    this.group.visible = false; // Starts inside the vehicle
    scene.add(this.group);
  }

  get isDashing() {
    return this.dashTimer > 0;
  }

  _getTerrainHeight(x, z) {
    return this.env && this.env.getTerrainHeight ? this.env.getTerrainHeight(x, z) : getTerrainHeight(x, z);
  }

  _getSurfaceInfo(x, z) {
    return this.env && this.env.getSurfaceInfo ? this.env.getSurfaceInfo(x, z) : getSurfaceInfo(x, z);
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
    this.position.z = THREE.MathUtils.clamp(this.position.z, WORLD.GOAL_Z - 31, 22);
  }

  _buildMesh() {
    const parts = createPlayerMeshParts();
    while (parts.group.children.length > 0) {
      this.group.add(parts.group.children[0]);
    }
    this.legL = parts.legL;
    this.legR = parts.legR;
    this.armL = parts.armL;
    this.armR = parts.armR;
    this.torso = parts.torso;
    this.headGroup = parts.headGroup;
    this.jacketMat = parts.jacketMat;
    this.packLightMat = parts.packLightMat;

    // Duruş & tamir animasyonları tüm uzuvları modelin kendi dinlenme konumuna göre kaydırır
    this._headBaseY = this.headGroup.position.y;
    this._headBaseZ = this.headGroup.position.z;
    this._torsoBaseY = this.torso.position.y;
    this._legBaseY = this.legL.position.y;
    this._armBaseY = this.armL.position.y;

    // 3D Cross Lug Wrench (Bijon Anahtarı) held in right hand during tire/part repair
    this.wrenchGroup = new THREE.Group();
    this.wrenchGroup.position.set(0, -0.49, -0.06);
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

    // 3D Spiked Bat (Çivili Sopa — 10s Lucky Helper reward!)
    this.spikedBatGroup = createSpikedBatMesh();
    this.spikedBatGroup.position.set(0, -0.48, -0.05);
    this.spikedBatGroup.visible = false;
    this.armR.add(this.spikedBatGroup);

    // 3D Fire Extinguisher (Yangın Söndürme Tüpü)
    this.extinguisherGroup = createFireExtinguisherMesh();
    this.extinguisherGroup.position.set(0, -0.46, -0.06);
    this.extinguisherGroup.visible = false;
    this.armR.add(this.extinguisherGroup);

    this.spikedBatTimer = 0;
    this.batSwingTimer = 0;
    this.batSwingCooldown = 0;
    this.extinguishAnimActive = false;

    // Headlamp SpotLight + soft local fill light for night / midnight levels
    this.headlampLight = new THREE.SpotLight(0xfff1cc, 0, 34, 0.56, 0.55, 1.3);
    this.headlampLight.position.set(0, 1.65, -0.15);
    this.headlampTarget = new THREE.Object3D();
    this.headlampTarget.position.set(0, 0.3, -15);
    this.group.add(this.headlampLight, this.headlampTarget);
    this.headlampLight.target = this.headlampTarget;

    this.footLanternLight = new THREE.PointLight(0xffdfb0, 0, 13, 1.5);
    this.footLanternLight.position.set(0, 1.5, 0.2);
    this.group.add(this.footLanternLight);
  }

  setEnvironmentTime(darkness = 0) {
    this.ambientDarkness = THREE.MathUtils.clamp(darkness, 0, 1);
    const on = this.group.visible && this.ambientDarkness > 0.18;
    const power = on ? (this.ambientDarkness - 0.18) / 0.82 : 0;
    if (this.headlampLight) this.headlampLight.intensity = power * 26;
    if (this.footLanternLight) this.footLanternLight.intensity = power * 5.5;
  }

  resetState() {
    this.health = this.maxHealth || PLAYER.MAX_HEALTH;
    this.stamina = PLAYER.MAX_STAMINA;
    this.staminaExhausted = false;
    this.lookPitch = 0;
    this.aimWorldPos = null;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.shoveTimer = 0;
    this.tauntCooldown = 0;
    this.tauntTimer = 0;
    this.bottleCooldown = 0;
    this.bottleAmmo = BOTTLE.MAX_AMMO;
    this.fireRingCooldown = 0;
    this.fAbilityCooldown = 0;
    this.throwAnimTimer = 0;
    this.spikedBatTimer = 0;
    this.batSwingTimer = 0;
    this.batSwingCooldown = 0;
    this.extinguishAnimActive = false;
    if (this.spikedBatGroup) this.spikedBatGroup.visible = false;
    if (this.extinguisherGroup) this.extinguisherGroup.visible = false;
    this.stillTimer = 0;
    this.isSilent = false;
    this.noiseRadius = 0;
    this.walkCycle = 0;
    this.isMoving = false;
    this.isSprinting = false;
    this.hitFlashTimer = 0;
    this.currentSurface = 'trail';
    this.currentTerrainMult = 1.0;
    this.currentHealthMult = 1.0;
    this.currentSpeed = 0;
    this.velX = 0;
    this.velZ = 0;
    this.speedSystem.clear();
  }

  spawnAt(pos, yaw) {
    this.position.copy(pos);
    this.yaw = yaw;
    this.lookPitch = 0;
    this.stillTimer = 0;
    this.isSilent = false;
    this.dashTimer = 0;
    this.velX = 0;
    this.velZ = 0;
    this.currentSpeed = 0;
    this.group.position.copy(pos);
    this.group.rotation.y = yaw;
    this.group.visible = true;
  }

  hideInVehicle() {
    this.group.visible = false;
    this.isMoving = false;
    this.isSprinting = false;
    this.setRepairAnim(false);
    this.setExtinguishAnim(false);
    this.setPushAnim(false);
    this.dashTimer = 0;
    this.stillTimer = 0;
    this.isSilent = false;
    this.noiseRadius = 0;
    this.currentSpeed = 0;
    this.velX = 0;
    this.velZ = 0;
  }

  setCarriedPart(meshOrNull) {
    if (this.carriedPartMesh) {
      this.carryPivot.remove(this.carriedPartMesh);
      if (this.carriedPartMesh !== meshOrNull) {
        disposeObject3D(this.carriedPartMesh);
      }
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
      this.torso.position.y = this._torsoBaseY;
      this.torso.rotation.x = 0;
      this.headGroup.position.y = this._headBaseY;
      this.headGroup.position.z = this._headBaseZ;
      this.headGroup.rotation.x = 0;
      this.legL.position.y = this._legBaseY;
      this.legR.position.y = this._legBaseY;
      this.armL.position.y = this._armBaseY;
      this.armR.position.y = this._armBaseY;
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

  setExtinguishAnim(active) {
    this.extinguishAnimActive = active;
    if (this.extinguisherGroup) this.extinguisherGroup.visible = active;
    if (!active) {
      this.armL.rotation.x = 0;
      this.armR.rotation.x = 0;
      this.armR.rotation.z = 0;
    }
  }

  grantSpikedBat(duration = 10.0) {
    this.spikedBatTimer = duration;
    this.batSwingCooldown = 0;
    if (this.spikedBatGroup) this.spikedBatGroup.visible = true;
  }

  triggerBatSwing() {
    if (this.spikedBatTimer <= 0 || this.batSwingCooldown > 0) return false;
    this.batSwingTimer = 0.28;
    this.batSwingCooldown = 0.42;
    return true;
  }
  takeDamage(amount) {
    const scaled = Math.max(1, Math.round(amount * (this.difficultyDamageMult ?? 1.0)));
    this.health = Math.max(0, this.health - scaled);
    this.hitFlashTimer = 0.24;
    return scaled;
  }

  setAimWorldPos(pos) {
    if (!pos) {
      this.aimWorldPos = null;
      return;
    }
    if (!this.aimWorldPos) this.aimWorldPos = new THREE.Vector3();
    this.aimWorldPos.copy(pos);
  }

  applyLookDelta(deltaX, deltaY = 0) {
    this.yaw -= deltaX * 0.0042;
    this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - deltaY * 0.0025, -0.45, 0.45);
  }

  breakStealth() {
    this.stillTimer = 0;
    this.isSilent = false;
  }

  /**
   * Space tuşu ile Stamina tüketen Hızlı Kaçınma / Zıplama (Dash/Dodge) tetikler.
   */
  triggerDash(input = null, cameraMode = 'top3p') {
    if (!this.group.visible) return { ok: false, reason: 'hidden' };
    if (this.dashTimer > 0 || this.dashCooldown > 0) return { ok: false, reason: 'cooldown' };
    const cost = Math.max(0, PLAYER.DASH_STAMINA_COST);
    if (this.staminaExhausted || this.stamina < cost) {
      return { ok: false, reason: 'no_stamina' };
    }

    const { moveX, moveZ, len } = this._computeMoveVector(input, cameraMode);
    if (len > 0.01) {
      this.dashDirX = moveX / len;
      this.dashDirZ = moveZ / len;
    } else {
      this.dashDirX = -Math.sin(this.yaw);
      this.dashDirZ = -Math.cos(this.yaw);
    }

    this.stamina = Math.max(0, this.stamina - cost);
    if (this.stamina <= 0) {
      this.stamina = 0;
      this.staminaExhausted = true;
    }

    this.dashDuration = Math.max(0.08, PLAYER.DASH_DURATION);
    this.dashTimer = this.dashDuration;
    this.dashCooldown = PLAYER.DASH_COOLDOWN;
    this.breakStealth();
    return { ok: true };
  }

  /**
   * [F] Özel yetenek bekleme süresini tüketir.
   */
  consumeFAbilityCooldown(cooldown = PLAYER.F_ABILITY_COOLDOWN) {
    if (!this.group.visible || this.fAbilityCooldown > 0) return false;
    this.fAbilityCooldown = Math.max(0.1, cooldown);
    return true;
  }

  triggerTaunt() {
    if (!this.group.visible || this.tauntCooldown > 0) return false;
    this.tauntCooldown = PLAYER.TAUNT_COOLDOWN;
    this.tauntTimer = PLAYER.TAUNT_DURATION;
    this.breakStealth();
    return true;
  }

  consumeBottle(unlimited = false) {
    if (!this.group.visible || this.bottleCooldown > 0) return false;
    if (!unlimited && this.bottleAmmo <= 0) return false;
    if (!unlimited) this.bottleAmmo = Math.max(0, this.bottleAmmo - 1);
    this.bottleCooldown = BOTTLE.THROW_COOLDOWN;
    this.throwAnimTimer = 0.26;
    return true;
  }

  consumeFireRingCooldown() {
    if (!this.group.visible || this.fireRingCooldown > 0) return false;
    this.fireRingCooldown = FIRE_RING.COOLDOWN;
    return true;
  }

  _computeMoveVector(input, cameraMode) {
    let moveX = 0;
    let moveZ = 0;
    if (!input) return { moveX: 0, moveZ: 0, len: 0 };

    if (cameraMode === 'fp') {
      // FPS modunda W/S ileri-geri, A/D sağa-sola yan adım (strafe)
      let fwd = 0;
      let strafe = 0;
      if (input.forward) fwd += 1;
      if (input.backward) fwd -= 1;
      if (input.right) strafe += 1;
      if (input.left) strafe -= 1;
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      moveX = fwdX * fwd + rightX * strafe;
      moveZ = fwdZ * fwd + rightZ * strafe;
    } else {
      // Top-Down / TPS modunda dünya/ekran ekseninde WASD
      if (input.forward) moveZ -= 1;
      if (input.backward) moveZ += 1;
      if (input.left) moveX -= 1;
      if (input.right) moveX += 1;
    }

    return { moveX, moveZ, len: Math.hypot(moveX, moveZ) };
  }

  _syncSpeedModifiers(isSprinting) {
    this.speedSystem.setBaseSpeed(PLAYER.WALK_SPEED);

    const sprintMult =
      isSprinting && PLAYER.WALK_SPEED > 0 ? PLAYER.SPRINT_SPEED / PLAYER.WALK_SPEED : 1.0;
    this.speedSystem.setModifier('sprint', {
      label: isSprinting ? 'Koşma (Sprint)' : 'Yürüme',
      type: 'mul',
      value: sprintMult,
      order: 1,
    });

    const surf = this._getSurfaceInfo(this.position.x, this.position.z);
    const surfaceKey = surf && surf.surface ? surf.surface : 'trail';
    let terrainMult =
      TERRAIN_SPEED[surfaceKey] !== undefined
        ? TERRAIN_SPEED[surfaceKey]
        : surf && surf.speedMult !== undefined
          ? surf.speedMult
          : 1.0;
    this.currentMud = surf && surf.mud ? THREE.MathUtils.clamp(surf.mud, 0, 1) : 0;
    if (PLAYER.SMOOTH_TERRAIN && surf) {
      // Yumuşak geçiş: çamur/kayalık yoğunluğu (0–1) biliniyorsa kenarlarda kademeli yavaşla.
      // Zeminin kendi türü (yol dışı, yüksek ot, bataklık) ile yoğunluk çarpanlarından en yavaşı kazanır.
      const lerp = THREE.MathUtils.lerp;
      const mudMult = lerp(1, TERRAIN_SPEED.mud, this.currentMud);
      const rockyMult = lerp(1, TERRAIN_SPEED.rocky, THREE.MathUtils.clamp(surf.rocky || 0, 0, 1));
      const groundMult =
        surfaceKey === 'mud' || surfaceKey === 'rocky' ? 1 : TERRAIN_SPEED[surfaceKey] ?? terrainMult;
      terrainMult = Math.min(groundMult, mudMult, rockyMult);
    }
    this.currentSurface = surfaceKey;
    this.currentTerrainMult = terrainMult;
    this.speedSystem.setModifier('terrain', {
      label: `Zemin (${surfaceKey})`,
      type: 'mul',
      value: terrainMult,
      order: 2,
    });

    const hpRatio = THREE.MathUtils.clamp(this.health / Math.max(1, this.maxHealth || PLAYER.MAX_HEALTH), 0, 1);
    const minHpMult = THREE.MathUtils.clamp(PLAYER.MIN_HEALTH_SPEED_MULT, 0.2, 1.0);
    const healthMult = THREE.MathUtils.lerp(minHpMult, 1.0, hpRatio);
    this.currentHealthMult = healthMult;
    this.speedSystem.setModifier('health', {
      label: `Can (%${Math.round(hpRatio * 100)})`,
      type: 'mul',
      value: healthMult,
      order: 3,
    });

    // Stamina tükenmişken (koşu kilitliyken) yorgun yürüyüş
    this.speedSystem.setModifier('exhaust', {
      label: 'Yorgunluk',
      type: 'mul',
      value: this.staminaExhausted ? PLAYER.EXHAUST_SPEED_MULT : 1.0,
      order: 4,
    });

    this.maxMoveSpeed = this.speedSystem.computeSpeed();
  }

  getSpeedBreakdown() {
    return this.speedSystem.getBreakdown();
  }

  getFirstPersonPose() {
    if (!this._fpEye) {
      this._fpEye = new THREE.Vector3();
      this._fpLook = new THREE.Vector3();
      this._fpPose = { eye: this._fpEye, look: this._fpLook };
    }
    this._fpEye.set(this.position.x, this.position.y + 1.62, this.position.z);
    this._fpLook.set(
      this.position.x - Math.sin(this.yaw) * 12,
      this.position.y + 1.56 + Math.sin(this.lookPitch) * 6,
      this.position.z - Math.cos(this.yaw) * 12
    );
    return this._fpPose;
  }

  update(dt, input, cameraMode, colliders, vehicle, perks) {
    if (this.shoveTimer > 0) this.shoveTimer = Math.max(0, this.shoveTimer - dt);
    if (this.tauntCooldown > 0) this.tauntCooldown = Math.max(0, this.tauntCooldown - dt);
    if (this.tauntTimer > 0) this.tauntTimer = Math.max(0, this.tauntTimer - dt);
    if (this.bottleCooldown > 0) this.bottleCooldown = Math.max(0, this.bottleCooldown - dt);
    if (this.fireRingCooldown > 0) this.fireRingCooldown = Math.max(0, this.fireRingCooldown - dt);
    if (this.fAbilityCooldown > 0) this.fAbilityCooldown = Math.max(0, this.fAbilityCooldown - dt);
    if (this.throwAnimTimer > 0) this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);
    if (this.batSwingTimer > 0) this.batSwingTimer = Math.max(0, this.batSwingTimer - dt);
    if (this.batSwingCooldown > 0) this.batSwingCooldown = Math.max(0, this.batSwingCooldown - dt);
    if (this.spikedBatTimer > 0) {
      this.spikedBatTimer = Math.max(0, this.spikedBatTimer - dt);
      if (this.spikedBatGroup) {
        this.spikedBatGroup.visible = this.spikedBatTimer > 0 && !this.repairAnimActive && !this.extinguishAnimActive;
      }
    }
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);

    const hasDoctor = !!(perks && (perks.has('medic') || perks.has('doctor')));
    const hasChef = !!(perks && perks.has('chef'));
    const conflictPenalty = !!(perks && perks.has('conflict_penalty'));
    const buffMult = conflictPenalty ? 0.55 : 1.0;

    const maxHp = this.maxHealth || PLAYER.MAX_HEALTH;
    if (hasDoctor && this.health < maxHp && this.health > 0) {
      this.health = Math.min(maxHp, this.health + 2.4 * buffMult * dt);
    }

    if (!this.group.visible) {
      const idleRegen = PLAYER.STAMINA_REGEN_IDLE * (hasChef ? 1 + 0.85 * buffMult : 1) * (this.staminaRegenMult ?? 1.0);
      this.stamina = Math.min(PLAYER.MAX_STAMINA, this.stamina + idleRegen * dt);
      if (this.staminaExhausted && this.stamina >= PLAYER.STAMINA_EXHAUST_RECOVER_THRESHOLD) {
        this.staminaExhausted = false;
      }
      this.currentSpeed = 0;
      if (this.headlampLight) this.headlampLight.intensity = 0;
      if (this.footLanternLight) this.footLanternLight.intensity = 0;
      return;
    }
    if (this.headlampLight && this.footLanternLight) {
      const power = this.ambientDarkness > 0.18 ? (this.ambientDarkness - 0.18) / 0.82 : 0;
      this.headlampLight.intensity = power * 26;
      this.footLanternLight.intensity = power * 5.5;
    }

    const { moveX, moveZ, len } = this._computeMoveVector(input, cameraMode);
    this.isMoving = len > 0.01 || this.dashTimer > 0;

    // --- STAMINA (%0 - %100 ve Tükenme Kilidi) ---
    const canSprint = !this.staminaExhausted && this.stamina > 0;
    const wantsSprint = !!(input && input.sprint && len > 0.01 && canSprint && this.dashTimer <= 0);
    this.isSprinting = wantsSprint;

    if (wantsSprint) {
      const drainMult = hasChef ? 1 - 0.25 * buffMult : hasDoctor ? 0.82 : 1.0;
      const drain = PLAYER.STAMINA_DRAIN * drainMult;
      this.stamina = Math.max(0, this.stamina - drain * dt);
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.staminaExhausted = true;
        this.isSprinting = false;
      }
    } else if (this.dashTimer <= 0) {
      const baseRegen = len > 0.01 ? PLAYER.STAMINA_REGEN_WALK : PLAYER.STAMINA_REGEN_IDLE;
      const regenMult = (hasChef ? 1 + 0.85 * buffMult : hasDoctor ? 1.25 : 1.0) * (this.staminaRegenMult ?? 1.0);
      const regen = baseRegen * regenMult;
      this.stamina = Math.min(PLAYER.MAX_STAMINA, this.stamina + regen * dt);
      if (this.staminaExhausted && this.stamina >= PLAYER.STAMINA_EXHAUST_RECOVER_THRESHOLD) {
        this.staminaExhausted = false;
      }
    }

    // --- ORTAK HIZ HESAPLAMA SİSTEMİ ---
    this._syncSpeedModifiers(this.isSprinting);

    let dashLift = 0;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const progress = 1 - this.dashTimer / Math.max(0.01, this.dashDuration);
      dashLift = Math.sin(progress * Math.PI) * PLAYER.DASH_JUMP_HEIGHT;
      this.currentSpeed = PLAYER.DASH_SPEED;
      this.position.x += this.dashDirX * PLAYER.DASH_SPEED * dt;
      this.position.z += this.dashDirZ * PLAYER.DASH_SPEED * dt;
      // Kaçınma bitince hamle yönünde normal hızla devam etsin (ani durma olmasın)
      this.velX = this.dashDirX * this.maxMoveSpeed;
      this.velZ = this.dashDirZ * this.maxMoveSpeed;
    } else {
      // Hedef hız: ortak hız sisteminden gelen maxMoveSpeed × giriş yönü
      const targetVX = len > 0.01 ? (moveX / len) * this.maxMoveSpeed : 0;
      const targetVZ = len > 0.01 ? (moveZ / len) * this.maxMoveSpeed : 0;
      if (PLAYER.USE_INERTIA) {
        // İvme: çamurda zemin kaygan → hem hızlanma hem durma gecikir
        const grip = THREE.MathUtils.lerp(1, 0.55, this.currentMud);
        const rate = (len > 0.01 ? PLAYER.ACCEL : PLAYER.DECEL) * grip;
        [this.velX, this.velZ] = moveTowards2D(this.velX, this.velZ, targetVX, targetVZ, rate * dt);
      } else {
        this.velX = targetVX;
        this.velZ = targetVZ;
      }
      this.position.x += this.velX * dt;
      this.position.z += this.velZ * dt;
      this.currentSpeed = Math.hypot(this.velX, this.velZ);

      if (this.currentSpeed > 0.4) {
        this.isMoving = true; // Kayarak dururken de adım sesi var
        const animSpeedScale = THREE.MathUtils.clamp(this.currentSpeed / Math.max(1, PLAYER.WALK_SPEED), 0.45, 1.8);
        this.walkCycle += dt * 10 * animSpeedScale;
      } else {
        this.walkCycle = 0;
      }
    }

    // --- FARE (MOUSE) İLE BAKIŞ YÖNÜ / NİŞANGÂH KONTROLÜ ---
    if (cameraMode !== 'fp') {
      if (this.aimWorldPos) {
        const adx = this.aimWorldPos.x - this.position.x;
        const adz = this.aimWorldPos.z - this.position.z;
        if (Math.hypot(adx, adz) > 0.2) {
          const targetYaw = Math.atan2(-adx, -adz);
          let diff = targetYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 22);
        }
      } else if (len > 0.01) {
        const targetYaw = Math.atan2(-(moveX / len), -(moveZ / len));
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 12);
      }
    }

    // --- SESSİZLİK / İZ KAYBETTİRME ---
    if (this.isMoving || this.tauntTimer > 0) {
      this.stillTimer = 0;
      this.isSilent = false;
    } else {
      this.stillTimer += dt;
      this.isSilent = this.stillTimer >= PLAYER.STILLNESS_SILENCE_DELAY;
    }

    if (this.tauntTimer > 0) {
      this.noiseRadius = PLAYER.TAUNT_RADIUS;
    } else if (this.isSilent) {
      this.noiseRadius = 0;
    } else if (this.dashTimer > 0) {
      this.noiseRadius = PLAYER.WALK_NOISE_RADIUS * 1.15;
    } else if (this.isSprinting) {
      this.noiseRadius = PLAYER.SPRINT_NOISE_RADIUS;
    } else if (len > 0.01) {
      this.noiseRadius = PLAYER.WALK_NOISE_RADIUS;
    } else {
      this.noiseRadius = PLAYER.IDLE_NOISE_RADIUS;
    }

    this._clampPosition();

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
    this.group.position.set(this.position.x, this.position.y + dashLift, this.position.z);
    this.group.rotation.y = this.yaw;

    this.headGroup.visible = cameraMode !== 'fp';
    this.torso.visible = cameraMode !== 'fp';

    if (this.tauntTimer > 0) {
      this.packLightMat.color.setHex(0xf97316);
      this.packLightMat.emissive.setHex(0xea580c);
      this.packLightMat.emissiveIntensity = 1.8;
    } else if (this.isSilent) {
      this.packLightMat.color.setHex(0x4ade80);
      this.packLightMat.emissive.setHex(0x16a34a);
      this.packLightMat.emissiveIntensity = 0.45;
    } else {
      this.packLightMat.color.setHex(0x38f2ff);
      this.packLightMat.emissive.setHex(0x22d3ee);
      this.packLightMat.emissiveIntensity = 1.4;
    }

    if (this.repairAnimActive) {
      this.repairAnimClock += 0.18;
      // Deep kneel / crouch down toward wheel & tighten lug nuts with bijon anahtarı!
      this.legL.position.y = this._legBaseY - 0.16;
      this.legR.position.y = this._legBaseY - 0.14;
      this.legL.rotation.x = 0.85;
      this.legR.rotation.x = -0.58;
      this.torso.position.y = this._torsoBaseY - 0.22;
      this.torso.rotation.x = -0.42;
      this.headGroup.position.y = this._headBaseY - 0.28;
      this.headGroup.position.z = this._headBaseZ - 0.16;
      this.headGroup.rotation.x = -0.25;
      this.armL.position.y = this._armBaseY - 0.24;
      this.armR.position.y = this._armBaseY - 0.24;
      this.armL.rotation.x = 0.88;
      this.armR.rotation.x = 1.08 + Math.sin(this.repairAnimClock * 2.4) * 0.34;
      this.armR.rotation.z = Math.sin(this.repairAnimClock * 2.4) * 0.36;
      if (this.wrenchGroup) {
        this.wrenchGroup.rotation.z = this.repairAnimClock * 2.6;
      }
    } else if (this.pushAnimActive) {
      this.repairAnimClock += 0.2;
      this.headGroup.rotation.x = 0;
      this.legL.rotation.x = -0.35;
      this.legR.rotation.x = 0.35;
      this.torso.rotation.x = -0.36;
      this.armL.rotation.x = 1.38 + Math.sin(this.repairAnimClock) * 0.22;
      this.armR.rotation.x = 1.38 + Math.sin(this.repairAnimClock) * 0.22;
    } else if (this.dashTimer > 0) {
      this.headGroup.rotation.x = 0;
      this.torso.rotation.x = -0.32;
      this.legL.rotation.x = 0.55;
      this.legR.rotation.x = -0.65;
      this.armL.rotation.x = -0.55;
      this.armR.rotation.x = -0.55;
    } else {
      this.headGroup.rotation.x = 0;
      // Duruş: koşarken öne eğil, stamina tükenince kambur & nefes nefese
      this.breathTime += dt;
      let leanTarget = this.carriedPartMesh ? 0.08 : 0;
      if (this.staminaExhausted) leanTarget = -0.3 + Math.sin(this.breathTime * 9) * 0.04;
      else if (this.isSprinting && !this.carriedPartMesh) leanTarget = -0.15;
      this.torso.rotation.x += (leanTarget - this.torso.rotation.x) * Math.min(1, dt * 10);

      const swing = this.currentSpeed > 0.4 ? Math.sin(this.walkCycle) * 0.62 : 0;
      const armAmp = this.staminaExhausted ? 0.35 : 0.85; // Yorgunken kollar sarkık
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      if (this.carriedPartMesh) {
        this.armL.rotation.x = 1.15;
        this.armR.rotation.x = 1.15;
      } else {
        this.armL.rotation.x = -swing * armAmp;
        this.armR.rotation.x = swing * armAmp;
      }
    }
    if (!this.repairAnimActive) {
      this.headGroup.position.z = this._headBaseZ + this.torso.rotation.x * 0.35;
      this.headGroup.position.y = this._headBaseY + this.torso.rotation.x * 0.12;
    }

    if (!this.repairAnimActive && !this.pushAnimActive && !this.carriedPartMesh) {
      if (this.extinguishAnimActive) {
        this.repairAnimClock += 0.24;
        this.torso.rotation.x = -0.14;
        this.armL.rotation.x = 1.05;
        this.armR.rotation.x = 1.25 + Math.sin(this.repairAnimClock * 2.2) * 0.12;
        this.armR.rotation.z = Math.sin(this.repairAnimClock * 3.0) * 0.28;
      } else if (this.batSwingTimer > 0) {
        const u = 1 - this.batSwingTimer / 0.28;
        this.armR.rotation.x = 1.35;
        this.armR.rotation.z = THREE.MathUtils.lerp(-1.25, 1.45, u);
        this.torso.rotation.y = THREE.MathUtils.lerp(-0.28, 0.34, u);
      } else if (this.spikedBatTimer > 0) {
        this.armR.rotation.x = 0.72;
        this.armR.rotation.z = -0.25;
        this.torso.rotation.y = 0;
      } else if (this.throwAnimTimer > 0) {
        this.armR.rotation.x = Math.PI * 0.72 * (this.throwAnimTimer / 0.26);
        this.torso.rotation.y = 0;
      } else if (this.tauntTimer > PLAYER.TAUNT_DURATION - 0.55) {
        this.armL.rotation.x = 2.2;
        this.armR.rotation.x = 2.2;
        this.torso.rotation.y = 0;
      } else {
        this.torso.rotation.y = 0;
      }
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.jacketMat.emissive.setHex(0xff3333);
      this.jacketMat.emissiveIntensity = 0.6;
      this._hitFlashing = true;
    } else if (this._hitFlashing) {
      this.jacketMat.emissive.setHex(0x000000);
      this.jacketMat.emissiveIntensity = 0;
      this._hitFlashing = false;
    }
  }

  dispose() {
    this.setCarriedPart(null);
    if (this.group) {
      if (this.scene) this.scene.remove(this.group);
      disposeObject3D(this.group);
    }
  }
}
