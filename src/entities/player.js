import * as THREE from 'three';
import { PLAYER, WORLD, STEALTH } from '../config.js';
import { getRoadCenterX, getTerrainHeight, getSurfaceInfo } from '../world/terrain.js';
import { SpeedModifierStack } from '../systems/speedModifiers.js';
import { testCircleVsVehicleOBB } from './vehicle.js';

// Moves (vx, vz) toward (tx, tz) by at most maxDelta — keeps acceleration direction-independent
function moveTowards2D(vx, vz, tx, tz, maxDelta) {
  const dx = tx - vx;
  const dz = tz - vz;
  const d = Math.hypot(dx, dz);
  if (d <= maxDelta || d < 1e-6) return [tx, tz];
  return [vx + (dx / d) * maxDelta, vz + (dz / d) * maxDelta];
}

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

    // Yaya hareket durumu (HUD & Lab tarafından okunur)
    this.velX = 0;
    this.velZ = 0;
    this.currentSpeed = 0;     // Anlık yatay hız (m/s)
    this.exhausted = false;    // Kondisyon bitti → koşu kilitli, yavaş yürüyüş
    this.surface = 'trail';    // 'trail' | 'offroad' | 'mud' | 'rocky'
    this.terrainMult = 1;      // Zeminden gelen hız çarpanı
    this.mud = 0;              // 0–1 zemin yoğunlukları
    this.rocky = 0;
    this.tallGrass = 0;
    this.speedMods = new SpeedModifierStack(); // Ortak hız çarpanı yığını

    // Gizlilik
    this.stillTime = 0;        // Kaç saniyedir hareketsiz
    this.isSilent = false;     // SILENCE_DELAY doldu → hiç ses çıkarmıyor
    this.noiseRadius = 0;      // Zombilerin oyuncuyu duyabildiği yarıçap (m)

    this.breathTime = 0;

    this._buildMesh();
    this.group.visible = false; // Starts inside the vehicle
    scene.add(this.group);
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
    this.velX = 0;
    this.velZ = 0;
    this.currentSpeed = 0;
    this.stillTime = 0; // Araçtan inmek / doğmak ses çıkarır
    this.isSilent = false;
  }

  hideInVehicle() {
    this.group.visible = false;
    this.isMoving = false;
    this.isSprinting = false;
    this.velX = 0;
    this.velZ = 0;
    this.currentSpeed = 0;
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

  // ---------------------------------------------------------------------------
  // Hareket alt sistemleri — her biri tek bir işi yapar, update() sırayla çağırır
  // ---------------------------------------------------------------------------

  /** Zemini okur, zemin hız çarpanını hesaplar. Dönüş: stamina tüketim çarpanı. */
  _updateTerrain() {
    const surf = this._getSurfaceInfo(this.position.x, this.position.z);
    this.surface = surf ? surf.surface : 'trail';
    this.mud = 0;
    this.rocky = 0;
    this.tallGrass = 0;
    this.terrainMult = 1;
    if (!PLAYER.USE_TERRAIN || !surf) return 1;

    const lerp = THREE.MathUtils.lerp;
    this.mud = surf.mud || 0;
    this.rocky = surf.rocky || 0;
    this.tallGrass = surf.tallGrass || 0;

    const offroad = this.surface === 'offroad' ? PLAYER.OFFROAD_SPEED_MULT : 1;
    // Aynı noktada birden fazla zemin olabilir → en yavaşlatan kazanır (üst üste çarpılıp aşırı yavaşlamaz)
    this.terrainMult = Math.min(
      offroad,
      lerp(1, PLAYER.MUD_SPEED_MULT, this.mud),
      lerp(1, PLAYER.TALLGRASS_SPEED_MULT, this.tallGrass),
      lerp(1, PLAYER.ROCKY_SPEED_MULT, this.rocky)
    );
    return lerp(1, PLAYER.MUD_STAMINA_MULT, this.mud) * lerp(1, PLAYER.ROCKY_STAMINA_MULT, this.rocky);
  }

  /** Stamina tüketimi/yenilenmesi ve %0 kilidi. Dönüş: bu kare koşuyor mu. */
  _updateStamina(dt, sprintPressed, hasInput, drainMult, perks) {
    if (!PLAYER.USE_EXHAUSTION) this.exhausted = false;
    const minSprintStamina = PLAYER.USE_EXHAUSTION ? 0 : 4;
    const sprinting = sprintPressed && !this.exhausted && this.stamina > minSprintStamina;
    this.isSprinting = sprinting;

    if (sprinting) {
      const base = perks.has('medic') ? PLAYER.STAMINA_DRAIN * 0.72 : PLAYER.STAMINA_DRAIN;
      this.stamina = Math.max(0, this.stamina - base * drainMult * dt);
      if (PLAYER.USE_EXHAUSTION && this.stamina <= 0) this.exhausted = true;
    } else {
      let regen = perks.has('medic') ? PLAYER.STAMINA_REGEN * 1.45 : PLAYER.STAMINA_REGEN;
      if (!hasInput) regen *= PLAYER.STAMINA_REGEN_IDLE_MULT; // Dururken daha hızlı toparlan
      this.stamina = Math.min(PLAYER.MAX_STAMINA, this.stamina + regen * dt);
      if (this.exhausted && this.stamina >= PLAYER.SPRINT_RESUME_STAMINA) this.exhausted = false;
    }
    return sprinting;
  }

  /** Ortak hız yığınına tüm etkenleri yazar (koşu taban hızda, burada değil). */
  _updateSpeedModifiers() {
    this.speedMods.set('terrain', this.terrainMult, 'Zemin');
    this.speedMods.set(
      'exhaust',
      PLAYER.USE_EXHAUSTION && this.exhausted ? PLAYER.EXHAUST_SPEED_MULT : 1,
      'Yorgunluk'
    );

    let healthMult = 1;
    if (PLAYER.USE_HEALTH_PENALTY) {
      const ratio = THREE.MathUtils.clamp(this.health / PLAYER.MAX_HEALTH, 0, 1);
      const start = PLAYER.HEALTH_PENALTY_START;
      if (ratio < start) {
        // ratio = start → 1.0, ratio = 0 → HEALTH_MIN_SPEED_MULT (doğrusal)
        healthMult = THREE.MathUtils.lerp(PLAYER.HEALTH_MIN_SPEED_MULT, 1, ratio / start);
      }
    }
    this.speedMods.set('health', healthMult, 'Yara');
  }

  /** Oyuncunun o anki gürültü yarıçapını hesaplar; uzun süre hareketsiz → sessiz. */
  _updateNoise(dt) {
    if (this.isMoving) this.stillTime = 0;
    else this.stillTime += dt;

    this.isSilent = !this.isMoving && this.stillTime >= STEALTH.SILENCE_DELAY;
    if (this.isSilent) this.noiseRadius = 0;
    else if (this.isSprinting) this.noiseRadius = STEALTH.NOISE_SPRINT;
    else if (this.isMoving) this.noiseRadius = STEALTH.NOISE_WALK;
    else this.noiseRadius = STEALTH.NOISE_IDLE;
  }

  update(dt, input, cameraMode, colliders, vehicle, perks) {
    if (this.shoveTimer > 0) this.shoveTimer = Math.max(0, this.shoveTimer - dt);

    // Medic passive regeneration!
    if (perks.has('medic') && this.health < PLAYER.MAX_HEALTH && this.health > 0) {
      this.health = Math.min(PLAYER.MAX_HEALTH, this.health + 2.5 * dt);
    }

    if (!this.group.visible) {
      this.stamina = Math.min(PLAYER.MAX_STAMINA, this.stamina + PLAYER.STAMINA_REGEN * dt);
      if (this.stamina >= PLAYER.SPRINT_RESUME_STAMINA) this.exhausted = false;
      this.noiseRadius = 0; // Araçtayken yaya gürültüsü yok (araç kendi gürültüsünü üretir)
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
    const hasInput = len > 0.01;
    if (hasInput) {
      moveX /= len;
      moveZ /= len;
    }

    // 1) Zemin → hız & stamina çarpanları
    const terrainDrainMult = this._updateTerrain();

    // 2) Stamina & koşu kilidi
    const wantsSprint = this._updateStamina(dt, input.sprint && hasInput, hasInput, terrainDrainMult, perks);

    // 3) Ortak hız yığınını güncelle → hedef hız
    this._updateSpeedModifiers();
    const baseSpeed = wantsSprint ? PLAYER.SPRINT_SPEED : PLAYER.WALK_SPEED;
    const targetSpeed = hasInput ? this.speedMods.apply(baseSpeed) : 0;
    const targetVX = moveX * targetSpeed;
    const targetVZ = moveZ * targetSpeed;

    // 4) İvme (inertia)
    if (PLAYER.USE_INERTIA) {
      // Çamurda zemin kaygan: hem hızlanma hem durma daha geç olur
      const grip = THREE.MathUtils.lerp(1, 0.55, this.mud);
      const rate = (hasInput ? PLAYER.ACCEL : PLAYER.DECEL) * grip;
      [this.velX, this.velZ] = moveTowards2D(this.velX, this.velZ, targetVX, targetVZ, rate * dt);
    } else {
      this.velX = targetVX;
      this.velZ = targetVZ;
    }

    this.position.x += this.velX * dt;
    this.position.z += this.velZ * dt;
    this.currentSpeed = Math.hypot(this.velX, this.velZ);
    this.isMoving = hasInput || this.currentSpeed > 0.4;

    // 5) Gürültü / sessizlik (zombi algısı bunu okur)
    this._updateNoise(dt);

    if (hasInput && cameraMode !== 'fp') {
      const targetYaw = Math.atan2(-moveX, -moveZ);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 12);
    }

    if (this.isMoving) {
      // Adım temposu gerçek hıza bağlı (7.4 m/s ≈ eski yürüyüş temposu)
      this.walkCycle += dt * Math.max(4, this.currentSpeed * 1.35);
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
        0.04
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

    // Cartoon swing animation
    const swing = this.isMoving ? Math.sin(this.walkCycle) * 0.62 : 0;
    const armAmp = this.exhausted ? 0.35 : 0.85; // Yorgunken kollar sarkık
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * armAmp;
    this.armR.rotation.x = swing * armAmp;

    // Duruş: koşarken öne eğil, yorgunken kambur & nefes nefese
    this.breathTime += dt;
    let leanTarget = 0;
    if (this.exhausted) leanTarget = -0.32 + Math.sin(this.breathTime * 9) * 0.04;
    else if (this.isSprinting) leanTarget = -0.16;
    this.torso.rotation.x += (leanTarget - this.torso.rotation.x) * Math.min(1, dt * 10);
    this.headGroup.position.z = this.torso.rotation.x * 0.35;
    this.headGroup.position.y = 1.54 + this.torso.rotation.x * 0.12;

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
