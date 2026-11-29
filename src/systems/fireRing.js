import * as THREE from 'three';
import { FIRE_RING } from '../config.js';
import { getTerrainHeight } from '../world/terrain.js';

/**
 * Güvenli Bölge (Ateş Çemberi) Sistemi
 *
 * - Haritada sabit kamp ateşleri veya oyuncunun anlık oluşturabildiği ateş çemberleri
 *   düşman yapay zekâsı tarafından geçilemeyen güvenli bölge (safe zone) olarak işlenir.
 * - Görsel olarak taş halkası, yanan stilize alev konileri ve zemin sınır halkası oluşturur.
 */
export class FireRingSystem {
  constructor(scene, env = null) {
    this.scene = scene;
    this.env = env;
    this.rings = [];

    this._stoneGeo = new THREE.DodecahedronGeometry(0.24, 0);
    this._flameGeo = new THREE.ConeGeometry(0.26, 0.72, 5);
    this._flameGeo.translate(0, 0.36, 0);
    this._logGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.9, 5);
    this._unitFillGeo = new THREE.CircleGeometry(1, 36);
    this._unitFillGeo.rotateX(-Math.PI / 2);
    this._unitBorderGeo = new THREE.RingGeometry(0.95, 1.0, 40);
    this._unitBorderGeo.rotateX(-Math.PI / 2);
    this._tmpEmberPos = new THREE.Vector3();

    this._stoneMat = new THREE.MeshStandardMaterial({ color: 0x6b6472, roughness: 0.92, flatShading: true });
    this._woodMat = new THREE.MeshStandardMaterial({ color: 0x6c4326, roughness: 0.9, flatShading: true });
    this._flameMatOuter = new THREE.MeshStandardMaterial({
      color: 0xff7b1c,
      emissive: 0xf97316,
      emissiveIntensity: 1.5,
      roughness: 0.4,
      flatShading: true,
    });
    this._flameMatInner = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xfacc15,
      emissiveIntensity: 1.4,
      roughness: 0.35,
      flatShading: true,
    });
  }

  _getTerrainHeight(x, z) {
    return this.env && this.env.getTerrainHeight ? this.env.getTerrainHeight(x, z) : getTerrainHeight(x, z);
  }

  /**
   * Yeni bir Ateş Çemberi güvenli bölgesi oluşturur.
   * @param {object} options
   * @param {number} options.x
   * @param {number} options.z
   * @param {number} [options.radius=FIRE_RING.RADIUS]
   * @param {number} [options.duration=FIRE_RING.DURATION]
   * @param {boolean} [options.permanent=false] - True ise sönmez (harita sabit güvenli bölgesi)
   * @param {boolean} [options.isMapZone=false]
   */
  createRing({ x, z, radius = FIRE_RING.RADIUS, duration = FIRE_RING.DURATION, permanent = false, isMapZone = false }) {
    const group = new THREE.Group();
    const y = this._getTerrainHeight(x, z);
    group.position.set(x, y, z);

    // Zemin güvenli alan dolgusu (paylaşılan birim geometri)
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });
    const fillMesh = new THREE.Mesh(this._unitFillGeo, fillMat);
    fillMesh.scale.set(radius, 1, radius);
    fillMesh.position.y = 0.04;
    group.add(fillMesh);

    // Keskin güvenli sınır çemberi (paylaşılan birim geometri)
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    const borderMesh = new THREE.Mesh(this._unitBorderGeo, borderMat);
    borderMesh.scale.set(radius, 1, radius);
    borderMesh.position.y = 0.07;
    group.add(borderMesh);

    // Çember çevresinde alevler ve taşlar
    const flameCount = Math.max(8, Math.round(radius * 2.1));
    const flames = [];
    for (let i = 0; i < flameCount; i++) {
      const a = (i / flameCount) * Math.PI * 2;
      const fx = Math.cos(a) * radius;
      const fz = Math.sin(a) * radius;
      const localY = this._getTerrainHeight(x + fx, z + fz) - y;

      const stone = new THREE.Mesh(this._stoneGeo, this._stoneMat);
      stone.position.set(fx, localY + 0.08, fz);
      stone.scale.set(1.1, 0.6, 1.1);
      group.add(stone);

      const flame = new THREE.Mesh(this._flameGeo, i % 2 === 0 ? this._flameMatOuter : this._flameMatInner);
      flame.position.set(fx, localY + 0.1, fz);
      flame.rotation.y = a;
      group.add(flame);
      flames.push({ mesh: flame, phase: i * 0.85, baseScale: 0.85 + (i % 3) * 0.14 });
    }

    // Harita sabit güvenli bölgesi ise merkeze sıcak kamp ateşi ekle
    if (isMapZone) {
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(this._logGeo, this._woodMat);
        log.rotation.z = Math.PI / 2 - 0.35;
        log.rotation.y = (i / 3) * Math.PI * 2;
        log.position.y = 0.22;
        group.add(log);
      }
      const centerFlame = new THREE.Mesh(this._flameGeo, this._flameMatOuter);
      centerFlame.scale.set(1.5, 1.5, 1.5);
      centerFlame.position.y = 0.16;
      group.add(centerFlame);
      flames.push({ mesh: centerFlame, phase: 0.2, baseScale: 1.45 });
    }

    this.scene.add(group);

    const ring = {
      x,
      z,
      y,
      radius,
      permanent,
      isMapZone,
      remaining: permanent ? Infinity : duration,
      maxDuration: permanent ? Infinity : duration,
      emberTimer: 0,
      group,
      fillMesh,
      fillMat,
      borderMesh,
      borderMat,
      flames,
    };
    this.rings.push(ring);
    return ring;
  }

  /**
   * Aktif ateş çemberlerinin alev animasyonlarını, kıvılcımlarını ve sürelerini günceller.
   */
  update(dt, elapsed, particles = null) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (!r.permanent) {
        r.remaining -= dt;
        if (r.remaining <= 0) {
          this._disposeRing(r);
          this.rings.splice(i, 1);
          continue;
        }
      }

      const fade = r.permanent ? 1.0 : THREE.MathUtils.clamp(r.remaining / 2.2, 0.15, 1.0);
      r.borderMat.opacity = (0.76 + Math.sin(elapsed * 5.2 + i) * 0.14) * fade;
      r.fillMat.opacity = 0.13 * fade;

      for (let f = 0; f < r.flames.length; f++) {
        const fl = r.flames[f];
        const flicker = 0.8 + Math.sin(elapsed * 13 + fl.phase) * 0.26;
        const s = fl.baseScale * fade;
        fl.mesh.scale.set(s, s * flicker, s);
        fl.mesh.rotation.y += dt * 1.9;
      }

      if (particles && particles.spawnEmber) {
        r.emberTimer -= dt;
        if (r.emberTimer <= 0) {
          r.emberTimer = 0.22;
          const a = Math.random() * Math.PI * 2;
          const ex = r.x + Math.cos(a) * r.radius;
          const ez = r.z + Math.sin(a) * r.radius;
          this._tmpEmberPos.set(ex, r.y + 0.4, ez);
          particles.spawnEmber(this._tmpEmberPos);
        }
      }
    }
  }

  /**
   * Verilen konumun herhangi bir aktif ateş çemberi içinde olup olmadığını kontrol eder.
   */
  isPointInside(x, z, margin = 0) {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const effR = Math.max(0, r.radius - margin);
      if ((x - r.x) ** 2 + (z - r.z) ** 2 <= effR * effR) {
        return r;
      }
    }
    return null;
  }

  getActiveZones() {
    return this.rings;
  }

  _disposeRing(r) {
    this.scene.remove(r.group);
    r.fillMat.dispose();
    r.borderMat.dispose();
  }

  clearPlayerRings() {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      if (!this.rings[i].isMapZone) {
        this._disposeRing(this.rings[i]);
        this.rings.splice(i, 1);
      }
    }
  }

  clearAll() {
    for (const r of this.rings) {
      this._disposeRing(r);
    }
    this.rings = [];
  }

  dispose() {
    this.clearAll();
    this._stoneGeo.dispose();
    this._flameGeo.dispose();
    this._logGeo.dispose();
    this._unitFillGeo.dispose();
    this._unitBorderGeo.dispose();
    this._stoneMat.dispose();
    this._woodMat.dispose();
    this._flameMatOuter.dispose();
    this._flameMatInner.dispose();
  }
}
