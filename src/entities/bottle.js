import * as THREE from 'three';
import { BOTTLE } from '../config.js';

// -----------------------------------------------------------------------------
// Fırlatılabilir şişe
//
//  • Boş bir noktaya düşerse  → onShatter(pos)   (çağıran ses olayı yayınlar)
//  • Uçarken zombiye çarparsa → onHit(zombie, pos, dirX, dirZ) (çağıran sersemletir)
//
// Yörünge, başlangıç ve hedef arasında sabit yatay hızla giden bir parabol:
// nişan alınan noktaya her zaman tam düşer, öngörülebilir ve test edilebilir.
// -----------------------------------------------------------------------------

function createBottleMesh() {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({
    color: 0x3f9b5a,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88,
    flatShading: true,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.38, 7), glass);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.16, 7), glass);
  neck.position.y = 0.27;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.05, 7),
    new THREE.MeshStandardMaterial({ color: 0xd9a441, flatShading: true })
  );
  cap.position.y = 0.37;
  g.add(body, neck, cap);
  g.traverse((m) => (m.castShadow = true));
  return g;
}

export class BottleManager {
  /**
   * @param {THREE.Scene} scene
   * @param {(x:number, z:number) => number} getGroundHeight
   */
  constructor(scene, getGroundHeight = () => 0) {
    this.scene = scene;
    this.getGroundHeight = getGroundHeight;
    this.flying = [];
    this.count = BOTTLE.START_COUNT; // Envanter
    this.cooldown = 0;
  }

  reset() {
    this.flying.forEach((b) => this.scene.remove(b.mesh));
    this.flying = [];
    this.count = BOTTLE.START_COUNT;
    this.cooldown = 0;
  }

  /** Nişan noktasını menzile sıkıştırır (aim göstergesi de bunu kullanır). */
  clampTarget(from, target, out = new THREE.Vector3()) {
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const d = Math.hypot(dx, dz);
    const clamped = THREE.MathUtils.clamp(d, BOTTLE.MIN_RANGE, BOTTLE.MAX_RANGE);
    const nx = d > 0.001 ? dx / d : 0;
    const nz = d > 0.001 ? dz / d : -1;
    out.set(from.x + nx * clamped, 0, from.z + nz * clamped);
    out.y = this.getGroundHeight(out.x, out.z);
    return out;
  }

  /** @returns {{ok:boolean, reason?:string}} */
  canThrow() {
    if (this.count <= 0) return { ok: false, reason: 'Şişe kalmadı.' };
    if (this.cooldown > 0) return { ok: false, reason: 'Şişe hazır değil.' };
    return { ok: true };
  }

  throw(from, target) {
    if (!this.canThrow().ok) return false;
    const end = this.clampTarget(from, target);
    const start = new THREE.Vector3(from.x, from.y + 1.45, from.z);
    const horiz = Math.hypot(end.x - start.x, end.z - start.z);

    const mesh = createBottleMesh();
    mesh.position.copy(start);
    this.scene.add(mesh);

    this.flying.push({
      mesh,
      start,
      end,
      t: 0,
      duration: Math.max(0.25, horiz / BOTTLE.FLIGHT_SPEED),
      dirX: (end.x - start.x) / (horiz || 1),
      dirZ: (end.z - start.z) / (horiz || 1),
    });
    this.count--;
    this.cooldown = BOTTLE.COOLDOWN;
    return true;
  }

  /**
   * @param {number} dt
   * @param {Array} zombies  ZombieManager.zombies
   * @param {{onHit?:Function, onShatter?:Function}} cb
   */
  update(dt, zombies, cb = {}) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    for (let i = this.flying.length - 1; i >= 0; i--) {
      const b = this.flying[i];
      b.t = Math.min(1, b.t + dt / b.duration);

      // Parabol: düz çizgi + 4h·t(1−t) yay
      const p = b.mesh.position;
      p.lerpVectors(b.start, b.end, b.t);
      p.y += 4 * BOTTLE.ARC_HEIGHT * b.t * (1 - b.t);
      b.mesh.rotation.x += dt * 14;
      b.mesh.rotation.z += dt * 6;

      // Uçarken zombiye isabet
      const hitZombie = this._findHit(p, zombies);
      if (hitZombie) {
        this._remove(i);
        if (cb.onHit) cb.onHit(hitZombie, p.clone(), b.dirX, b.dirZ);
        continue;
      }

      // Yere düştü → kırıl, ses çıkar
      if (b.t >= 1) {
        this._remove(i);
        if (cb.onShatter) cb.onShatter(b.end.clone());
      }
    }
  }

  _findHit(p, zombies) {
    if (!zombies) return null;
    const ground = this.getGroundHeight(p.x, p.z);
    if (p.y - ground > BOTTLE.HIT_MAX_HEIGHT) return null;
    for (const z of zombies) {
      if (z.state === 'dead' || z.state === 'ko') continue;
      const r = BOTTLE.HIT_RADIUS + z.radius;
      if ((p.x - z.pos.x) ** 2 + (p.z - z.pos.z) ** 2 < r * r) return z;
    }
    return null;
  }

  _remove(i) {
    this.scene.remove(this.flying[i].mesh);
    this.flying.splice(i, 1);
  }
}
