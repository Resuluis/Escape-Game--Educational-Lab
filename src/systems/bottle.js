import * as THREE from 'three';
import { BOTTLE } from '../config.js';
import { getTerrainHeight } from '../world/terrain.js';

/**
 * Şişe Fırlatma, Sesle Dikkat Dağıtma ve Doğrudan İsabet Sersemletme Sistemi
 *
 * - Boş alana atılan şişe kırıldığı noktada ses/uyarı alanı (soundZone) oluşturur;
 *   çevredeki düşmanlar bu alana yönelir.
 * - Doğrudan bir düşmana isabet eden şişe ise düşmana darbe/hasar tepkisi verdirip
 *   belirlenen süre (BOTTLE.STUN_DURATION) boyunca sersemlemesini (stun) sağlar.
 */
export class BottleSystem {
  constructor(scene, env = null) {
    this.scene = scene;
    this.env = env;
    this.projectiles = [];
    this.soundZones = [];

    // Paylaşılan düşük poligonlu şişe geometrileri
    this._bodyGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.34, 7);
    this._neckGeo = new THREE.CylinderGeometry(0.05, 0.09, 0.14, 7);
    this._corkGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.05, 6);
    this._glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.1,
      flatShading: true,
    });
    this._corkMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9, flatShading: true });

    // Nişan alma hedef halkası (Aim Reticle)
    this.aimGroup = new THREE.Group();
    this._aimRingMat = new THREE.MeshBasicMaterial({
      color: 0x38f2ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this._aimFillMat = new THREE.MeshBasicMaterial({
      color: 0x38f2ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
    });
    const ringGeo = new THREE.RingGeometry(0.55, 0.72, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const fillGeo = new THREE.CircleGeometry(0.55, 24);
    fillGeo.rotateX(-Math.PI / 2);
    this._aimRing = new THREE.Mesh(ringGeo, this._aimRingMat);
    this._aimFill = new THREE.Mesh(fillGeo, this._aimFillMat);
    this.aimGroup.add(this._aimRing, this._aimFill);
    this.aimGroup.visible = false;
    this.scene.add(this.aimGroup);

    // Paylaşılan ses/uyarı alanı geometrileri (her kırılmada yeni BufferGeometry oluşturup sızdırmamak için!)
    const sr = BOTTLE.SOUND_RADIUS;
    this._soundOuterGeo = new THREE.RingGeometry(Math.max(0.1, sr - 0.22), sr, 40);
    this._soundOuterGeo.rotateX(-Math.PI / 2);
    this._soundPulseGeo = new THREE.RingGeometry(0.7, 1.0, 32);
    this._soundPulseGeo.rotateX(-Math.PI / 2);
    this._soundCenterGeo = new THREE.CircleGeometry(0.75, 16);
    this._soundCenterGeo.rotateX(-Math.PI / 2);

    this._tmpStart = new THREE.Vector3();
    this._tmpClamped = new THREE.Vector3();
    this._arcScratch = { start: this._tmpStart, horizDist: 0, arcHeight: 0 };

    // Atış yayı önizlemesi (kesikli çizgi) — throwBottle ile birebir aynı parabol
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    this._aimArcMat = new THREE.LineDashedMaterial({
      color: 0xffffff,
      dashSize: 0.35,
      gapSize: 0.25,
      transparent: true,
      opacity: 0.75,
    });
    this.aimArc = new THREE.Line(arcGeo, this._aimArcMat);
    this.aimArc.frustumCulled = false;
    this.aimArc.visible = false;
    this.scene.add(this.aimArc);
  }

  /** Şişenin start → target arasındaki yay parametreleri (uçuş & önizleme ortak). */
  _arcParams(originPos, target) {
    this._tmpStart.set(originPos.x, originPos.y + 1.35, originPos.z);
    const horizDist = Math.hypot(target.x - this._tmpStart.x, target.z - this._tmpStart.z);
    const arcHeight = BOTTLE.THROW_ARC_HEIGHT * THREE.MathUtils.clamp(horizDist / 10, 0.35, 1.25);
    this._arcScratch.horizDist = horizDist;
    this._arcScratch.arcHeight = arcHeight;
    return this._arcScratch;
  }

  _getTerrainHeight(x, z) {
    return this.env && this.env.getTerrainHeight ? this.env.getTerrainHeight(x, z) : getTerrainHeight(x, z);
  }

  _createBottleMesh() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this._bodyGeo, this._glassMat);
    const neck = new THREE.Mesh(this._neckGeo, this._glassMat);
    neck.position.y = 0.23;
    const cork = new THREE.Mesh(this._corkGeo, this._corkMat);
    cork.position.y = 0.31;
    group.add(body, neck, cork);
    return group;
  }

  /**
   * Hedef noktasını menzile (BOTTLE.MAX_THROW_RANGE) göre kırpar ve nişan halkasını günceller.
   */
  computeClampedTarget(originPos, desiredPos) {
    const dx = desiredPos.x - originPos.x;
    const dz = desiredPos.z - originPos.z;
    const dist = Math.hypot(dx, dz);
    const maxR = BOTTLE.MAX_THROW_RANGE;
    let tx = desiredPos.x;
    let tz = desiredPos.z;
    if (dist > maxR && dist > 0.001) {
      tx = originPos.x + (dx / dist) * maxR;
      tz = originPos.z + (dz / dist) * maxR;
    }
    const ty = this._getTerrainHeight(tx, tz);
    return this._tmpClamped.set(tx, ty, tz);
  }

  /**
   * Nişan halkasını zeminde konumlandırır. Düşman üzerindeyse kırmızı (Stun), boş alandaysa turkuaz (Ses) yanar.
   */
  updateAimReticle(targetPos, isDirectTarget, visible, originPos = null) {
    this.aimGroup.visible = !!visible;
    this.aimArc.visible = !!(visible && targetPos && originPos);
    if (!visible || !targetPos) return;
    this.aimGroup.position.set(targetPos.x, targetPos.y + 0.09, targetPos.z);
    const color = isDirectTarget ? 0xef4444 : 0x38f2ff;
    this._aimRingMat.color.setHex(color);
    this._aimFillMat.color.setHex(color);
    const scale = isDirectTarget ? 1.25 : 1.0;
    this.aimGroup.scale.setScalar(scale);

    // Atış yayı: oyuncunun elinden hedefe şişenin izleyeceği yol
    if (this.aimArc.visible) {
      const { start, arcHeight } = this._arcParams(originPos, targetPos);
      const attr = this.aimArc.geometry.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        const t = i / (attr.count - 1);
        const baseY = THREE.MathUtils.lerp(start.y, targetPos.y + 0.15, t);
        attr.setXYZ(
          i,
          THREE.MathUtils.lerp(start.x, targetPos.x, t),
          baseY + Math.sin(t * Math.PI) * arcHeight,
          THREE.MathUtils.lerp(start.z, targetPos.z, t)
        );
      }
      attr.needsUpdate = true;
      this.aimArc.computeLineDistances();
      this._aimArcMat.color.setHex(isDirectTarget ? 0xfca5a5 : 0xffffff);
    }
  }

  /**
   * Belirtilen başlangıç noktasından hedef konuma parabolik şişe fırlatır.
   */
  throwBottle(originPos, targetPos) {
    const clampedTarget = this.computeClampedTarget(originPos, targetPos);
    const { start, horizDist, arcHeight } = this._arcParams(originPos, clampedTarget);
    const duration = THREE.MathUtils.clamp(horizDist / Math.max(4, BOTTLE.THROW_SPEED), 0.22, 0.95);

    const mesh = this._createBottleMesh();
    mesh.position.copy(start);
    this.scene.add(mesh);

    const dirX = horizDist > 0.001 ? (clampedTarget.x - start.x) / horizDist : 0;
    const dirZ = horizDist > 0.001 ? (clampedTarget.z - start.z) / horizDist : -1;

    this.projectiles.push({
      mesh,
      start: start.clone(),
      target: clampedTarget.clone(),
      dirX,
      dirZ,
      elapsed: 0,
      duration,
      arcHeight,
    });
  }

  /**
   * Zeminde görsel ve işitsel bir ses/uyarı alanı (distraction sound zone) oluşturur.
   */
  _spawnSoundZone(pos) {
    const group = new THREE.Group();
    const radius = BOTTLE.SOUND_RADIUS;

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const outerRing = new THREE.Mesh(this._soundOuterGeo, outerMat);

    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    const pulseRing = new THREE.Mesh(this._soundPulseGeo, pulseMat);

    const centerMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    const centerDot = new THREE.Mesh(this._soundCenterGeo, centerMat);

    group.add(outerRing, pulseRing, centerDot);
    group.position.set(pos.x, pos.y + 0.09, pos.z);
    this.scene.add(group);

    const zone = {
      pos: pos.clone(),
      radius,
      timer: BOTTLE.DISTRACT_DURATION,
      maxTimer: BOTTLE.DISTRACT_DURATION,
      group,
      outerRing,
      outerMat,
      pulseRing,
      pulseMat,
      centerMat,
    };
    this.soundZones.push(zone);
    return zone;
  }

  _findHitZombie(pos, zombies, checkRadiusPad = 0) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (z.state === 'dead' || z.state === 'ko') continue;
      const heightDiff = pos.y - z.pos.y;
      if (heightDiff < -0.5 || heightDiff > 2.4 * z.variant.scale) continue;
      const d = Math.hypot(pos.x - z.pos.x, pos.z - z.pos.z);
      const hitThreshold = z.radius + BOTTLE.HIT_RADIUS + checkRadiusPad;
      if (d <= hitThreshold && d < bestDist) {
        best = z;
        bestDist = d;
      }
    }
    return best;
  }

  /**
   * Uçuş halindeki şişeleri ve aktif ses/uyarı halkalarını her karede günceller.
   * @param {number} dt
   * @param {Array} zombies - ZombieManager.zombies listesi
   * @param {{ onDirectHit?: Function, onGroundShatter?: Function }} callbacks
   */
  update(dt, zombies = [], callbacks = {}) {
    // 1. Uçan şişeler
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.elapsed += dt;
      const t = Math.min(1, p.elapsed / p.duration);

      const x = THREE.MathUtils.lerp(p.start.x, p.target.x, t);
      const z = THREE.MathUtils.lerp(p.start.z, p.target.z, t);
      const baseY = THREE.MathUtils.lerp(p.start.y, p.target.y + 0.15, t);
      const y = baseY + Math.sin(t * Math.PI) * p.arcHeight;

      p.mesh.position.set(x, y, z);
      p.mesh.rotation.x += dt * 11.5;
      p.mesh.rotation.z += dt * 7.2;

      // Havada doğrudan düşmana çarpma kontrolü
      let hitZombie = null;
      if (t >= 0.08) {
        hitZombie = this._findHitZombie(p.mesh.position, zombies, 0);
      }
      if (!hitZombie && t >= 1) {
        hitZombie = this._findHitZombie(p.target, zombies, 0.25);
      }

      if (hitZombie) {
        const hitPos = p.mesh.position.clone();
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        if (callbacks.onDirectHit) {
          callbacks.onDirectHit(hitZombie, hitPos, p.dirX, p.dirZ);
        }
        continue;
      }

      if (t >= 1) {
        const landPos = p.target.clone();
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        const zone = this._spawnSoundZone(landPos);
        if (callbacks.onGroundShatter) {
          callbacks.onGroundShatter(landPos, zone);
        }
      }
    }

    // 2. Zemindeki aktif ses/uyarı alanları
    for (let i = this.soundZones.length - 1; i >= 0; i--) {
      const sz = this.soundZones[i];
      sz.timer -= dt;
      if (sz.timer <= 0) {
        this.scene.remove(sz.group);
        sz.outerMat.dispose();
        sz.pulseMat.dispose();
        sz.centerMat.dispose();
        this.soundZones.splice(i, 1);
        continue;
      }

      const lifeRatio = sz.timer / sz.maxTimer;
      const pulsePhase = ((sz.maxTimer - sz.timer) * 1.45) % 1;
      const pulseScale = 1 + pulsePhase * sz.radius;
      sz.pulseRing.scale.set(pulseScale, 1, pulseScale);
      sz.pulseMat.opacity = (1 - pulsePhase) * 0.52 * Math.min(1, lifeRatio * 2);
      sz.outerMat.opacity = 0.65 * Math.min(1, lifeRatio * 1.6);
      sz.centerMat.opacity = 0.45 * lifeRatio;
    }
  }

  getActiveSoundZones() {
    return this.soundZones;
  }

  clearAll() {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];

    for (const sz of this.soundZones) {
      this.scene.remove(sz.group);
      sz.outerMat.dispose();
      sz.pulseMat.dispose();
      sz.centerMat.dispose();
    }
    this.soundZones = [];
    this.aimGroup.visible = false;
    this.aimArc.visible = false;
  }

  dispose() {
    this.clearAll();
    if (this.scene) {
      this.scene.remove(this.aimGroup, this.aimArc);
    }
    this._bodyGeo.dispose();
    this._neckGeo.dispose();
    this._corkGeo.dispose();
    this._glassMat.dispose();
    this._corkMat.dispose();
    this._aimRing.geometry.dispose();
    this._aimFill.geometry.dispose();
    this._aimRingMat.dispose();
    this._aimFillMat.dispose();
    this.aimArc.geometry.dispose();
    this._aimArcMat.dispose();
    this._soundOuterGeo.dispose();
    this._soundPulseGeo.dispose();
    this._soundCenterGeo.dispose();
  }
}
