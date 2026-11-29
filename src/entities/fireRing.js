import * as THREE from 'three';
import { FIRE_RING } from '../config.js';

// -----------------------------------------------------------------------------
// Ateş Çemberi — zombilerin giremediği güvenli bölge
//
//  • Haritaya sabit yerleştirilebilir (permanent) veya oyuncu yakabilir (süreli).
//  • ZombieManager her karede pushOutside() ile zombileri sınırın dışına iter
//    (sert kısıt: hiçbir hareket/itme bir zombiyi içeri sokamaz).
//  • containing(x, z) oyuncunun güvende olup olmadığını söyler → AI 'blocked'
//    ve 'patrol' durumlarına geçer.
// -----------------------------------------------------------------------------

function createRingVisual(radius) {
  const group = new THREE.Group();

  // Zemin parıltısı
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.55, radius + 0.35, 48),
    new THREE.MeshBasicMaterial({
      color: 0xff7a1a,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.05;
  group.add(glow);

  // Taş halka + alevler
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6b6f76, roughness: 0.9, flatShading: true });
  const flameOuter = new THREE.MeshStandardMaterial({
    color: 0xff6a00,
    emissive: 0xff4d00,
    emissiveIntensity: 1.6,
    flatShading: true,
  });
  const flameInner = new THREE.MeshStandardMaterial({
    color: 0xffd23f,
    emissive: 0xffb800,
    emissiveIntensity: 1.8,
    flatShading: true,
  });

  const flames = [];
  const count = Math.max(14, Math.round(radius * 4.2));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;

    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), stoneMat);
    stone.position.set(x, 0.12, z);
    stone.rotation.set(a, a * 2, 0);
    group.add(stone);

    const flame = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.95, 5), flameOuter);
    outer.position.y = 0.48;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.6, 5), flameInner);
    inner.position.y = 0.36;
    flame.add(outer, inner);
    flame.position.set(x, 0.12, z);
    flame.userData.seed = i * 1.37;
    group.add(flame);
    flames.push(flame);
  }

  const light = new THREE.PointLight(0xff8a3d, 2.4, radius * 3.2, 1.6);
  light.position.y = 1.4;
  group.add(light);

  return { group, flames, light, glow };
}

export class FireRingManager {
  constructor(scene) {
    this.scene = scene;
    this.rings = [];
    this.charges = FIRE_RING.CHARGES; // Oyuncunun yakabileceği çember sayısı
    this.cooldown = 0;
  }

  reset() {
    this.rings.forEach((r) => this.scene.remove(r.visual.group));
    this.rings = [];
    this.charges = FIRE_RING.CHARGES;
    this.cooldown = 0;
  }

  /** Oyuncu yeni çember yakabilir mi? */
  canPlace() {
    if (this.charges <= 0) return { ok: false, reason: 'Ateş çemberi hakkın kalmadı.' };
    if (this.cooldown > 0) return { ok: false, reason: `Ateş çemberi ${Math.ceil(this.cooldown)} sn sonra hazır.` };
    const playerRings = this.rings.filter((r) => !r.permanent).length;
    if (playerRings >= FIRE_RING.MAX_ACTIVE) return { ok: false, reason: 'Aynı anda daha fazla çember yakılamaz.' };
    return { ok: true };
  }

  /**
   * @param {number} x
   * @param {number} z
   * @param {{permanent?:boolean, radius?:number, free?:boolean}} opts
   *   permanent: harita çemberi (sönmez), free: hak/bekleme harcamaz
   */
  place(x, z, opts = {}) {
    const radius = opts.radius || FIRE_RING.RADIUS;
    const permanent = !!opts.permanent;
    const visual = createRingVisual(radius);
    visual.group.position.set(x, 0, z);
    this.scene.add(visual.group);

    const ring = {
      x,
      z,
      radius,
      permanent,
      life: permanent || FIRE_RING.DURATION <= 0 ? Infinity : FIRE_RING.DURATION,
      visual,
    };
    this.rings.push(ring);

    if (!opts.free && !permanent) {
      this.charges--;
      this.cooldown = FIRE_RING.COOLDOWN;
    }
    return ring;
  }

  /** (x, z) noktasını içeren çember (yoksa null). */
  containing(x, z) {
    for (const r of this.rings) {
      if ((x - r.x) ** 2 + (z - r.z) ** 2 < r.radius * r.radius) return r;
    }
    return null;
  }

  /** Sert kısıt: pos'u tüm çemberlerin dışına iter. İttiyse true. */
  pushOutside(pos, bodyRadius) {
    let pushed = false;
    for (const r of this.rings) {
      const minD = r.radius + FIRE_RING.EDGE_BUFFER + bodyRadius;
      const dx = pos.x - r.x;
      const dz = pos.z - r.z;
      const dSq = dx * dx + dz * dz;
      if (dSq >= minD * minD) continue;
      const d = Math.sqrt(dSq);
      if (d > 0.0001) {
        pos.x = r.x + (dx / d) * minD;
        pos.z = r.z + (dz / d) * minD;
      } else {
        pos.x = r.x + minD;
      }
      pushed = true;
    }
    return pushed;
  }

  update(dt, elapsed) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;

      // Son 3 saniyede alevler küçülerek söner
      const fade = Number.isFinite(r.life) ? THREE.MathUtils.clamp(r.life / 3, 0, 1) : 1;
      for (const f of r.visual.flames) {
        const s = f.userData.seed;
        const flick = 0.82 + Math.sin(elapsed * 11 + s) * 0.12 + Math.sin(elapsed * 23 + s * 2.1) * 0.06;
        f.scale.set(fade, flick * fade, fade);
      }
      r.visual.light.intensity = (2.1 + Math.sin(elapsed * 17) * 0.35) * fade;
      r.visual.glow.material.opacity = 0.38 * fade;

      if (r.life <= 0) {
        this.scene.remove(r.visual.group);
        this.rings.splice(i, 1);
      }
    }
  }
}
