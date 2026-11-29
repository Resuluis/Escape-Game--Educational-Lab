import * as THREE from 'three';
import { WORLD, ENCOUNTERS, STEALTH, FIRE_RING } from '../config.js';
import { NOISE_TYPES } from '../systems/noiseSystem.js';

// Yürüyüş animasyonu oynatılan durumlar (eski: idle/chase, yeni: akıllı AI durumları)
const WALKING_STATES = new Set(['idle', 'chase', 'search', 'investigate', 'blocked', 'patrol']);
const SIGHT_COS_HALF_FOV = () => Math.cos(THREE.MathUtils.degToRad(STEALTH.SIGHT_FOV_DEG) * 0.5);
import { getRoadCenterX, getTrailHalfWidth, getTerrainHeight } from '../world/terrain.js';
import { testCircleVsVehicleOBB } from './vehicle.js';

// Stylized, non-gory "ithappy ZOMBIES MINI" inspired cartoon zombies!
export const ZOMBIE_VARIANTS = [
  {
    id: 'casual',
    skin: 0x3ec858,
    shirt: 0x0ea5e9,
    pants: 0x475569,
    eye: 0xfacc15,
    speed: 4.5,
    scale: 1.0,
    hp: 1,
    accessory: 'hair',
  },
  {
    id: 'worker',
    skin: 0x49c964,
    shirt: 0xf97316,
    pants: 0x374151,
    eye: 0xffffff,
    speed: 4.2,
    scale: 1.04,
    hp: 1,
    accessory: 'hardhat',
  },
  {
    id: 'office',
    skin: 0x8be04e,
    shirt: 0xe2e8f0,
    pants: 0x334155,
    eye: 0xffffff,
    speed: 4.4,
    scale: 1.0,
    hp: 1,
    accessory: 'glasses_tie',
  },
  {
    id: 'runner',
    skin: 0x2ec4a0,
    shirt: 0xef4444,
    pants: 0x1e293b,
    eye: 0xfde047,
    speed: 6.4,
    scale: 0.94,
    hp: 1,
    accessory: 'cap',
  },
  {
    id: 'bruiser',
    skin: 0x52a866,
    shirt: 0xe11d48,
    pants: 0xf1f5f9,
    eye: 0xff6b6b,
    speed: 3.9,
    scale: 1.28,
    hp: 2,
    accessory: 'helmet',
  },
];

// Shared simple geometries for great performance
const GEO = {
  leg: new THREE.BoxGeometry(0.24, 0.62, 0.24),
  torso: new THREE.BoxGeometry(0.62, 0.72, 0.36),
  arm: new THREE.BoxGeometry(0.2, 0.6, 0.2),
  head: new THREE.BoxGeometry(0.56, 0.56, 0.52),
  eye: new THREE.BoxGeometry(0.16, 0.16, 0.08),
  pupil: new THREE.BoxGeometry(0.07, 0.07, 0.09),
  mouth: new THREE.BoxGeometry(0.18, 0.16, 0.08),
};

const MAT_PUPIL = new THREE.MeshBasicMaterial({ color: 0x111827 });
const MAT_MOUTH = new THREE.MeshBasicMaterial({ color: 0x1e293b });

const STAND_PIVOT_Y = 0.9; // Center-of-mass pivot height (unscaled)
const LYING_PIVOT_Y = 0.28; // Clean ground-top resting height when knocked flat (never clips underground!)

function createZombieMesh(variant) {
  // Root group sits on terrain surface (y = floorY) with yaw rotation
  const group = new THREE.Group();
  // Inner bodyPivot sits at center of mass so tilts/falls rotate around torso instead of plunging into the ground!
  const pivot = new THREE.Group();
  pivot.position.y = STAND_PIVOT_Y;
  group.add(pivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: variant.skin, roughness: 0.75, flatShading: true });
  const shirtMat = new THREE.MeshStandardMaterial({ color: variant.shirt, roughness: 0.8, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: variant.pants, roughness: 0.85, flatShading: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: variant.eye });

  const legL = new THREE.Mesh(GEO.leg, pantsMat);
  legL.position.set(-0.15, 0.31 - STAND_PIVOT_Y, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(GEO.leg, pantsMat);
  legR.position.set(0.15, 0.31 - STAND_PIVOT_Y, 0);
  legR.castShadow = true;

  const torso = new THREE.Mesh(GEO.torso, shirtMat);
  torso.position.y = 0.96 - STAND_PIVOT_Y;
  torso.castShadow = true;

  // Classic goofy outstretched cartoon zombie arms
  const armL = new THREE.Mesh(GEO.arm, skinMat);
  armL.position.set(-0.42, 1.12 - STAND_PIVOT_Y, -0.26);
  armL.rotation.x = Math.PI * 0.44;
  armL.castShadow = true;

  const armR = new THREE.Mesh(GEO.arm, skinMat);
  armR.position.set(0.42, 1.12 - STAND_PIVOT_Y, -0.26);
  armR.rotation.x = Math.PI * 0.44;
  armR.castShadow = true;

  // Slightly oversized expressive cartoon head
  const head = new THREE.Group();
  head.position.set(0, 1.58 - STAND_PIVOT_Y, -0.04);
  const skull = new THREE.Mesh(GEO.head, skinMat);
  skull.castShadow = true;
  head.add(skull);

  const eyeL = new THREE.Mesh(GEO.eye, eyeMat);
  eyeL.position.set(-0.13, 0.08, -0.25);
  const eyeR = new THREE.Mesh(GEO.eye, eyeMat);
  eyeR.position.set(0.14, 0.06, -0.25);
  eyeR.scale.setScalar(1.12);

  const pupL = new THREE.Mesh(GEO.pupil, MAT_PUPIL);
  pupL.position.set(-0.13, 0.08, -0.27);
  const pupR = new THREE.Mesh(GEO.pupil, MAT_PUPIL);
  pupR.position.set(0.15, 0.07, -0.27);

  const mouth = new THREE.Mesh(GEO.mouth, MAT_MOUTH);
  mouth.position.set(0, -0.14, -0.25);
  head.add(eyeL, eyeR, pupL, pupR, mouth);

  // Moodboard outfits & accessories
  if (variant.accessory === 'hardhat') {
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.24, 7),
      new THREE.MeshStandardMaterial({ color: 0xf97316, flatShading: true })
    );
    hat.position.y = 0.34;
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.12, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lamp.position.set(0, 0.34, -0.32);
    head.add(hat, lamp);
  } else if (variant.accessory === 'glasses_tie') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true });
    const gL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.08), frameMat);
    gL.position.set(-0.14, 0.08, -0.28);
    const gR = gL.clone();
    gR.position.x = 0.14;
    head.add(gL, gR);
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.44, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, flatShading: true })
    );
    tie.position.set(0, 0.98 - STAND_PIVOT_Y, -0.2);
    pivot.add(tie);
  } else if (variant.accessory === 'helmet') {
    const helmet = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.48, 0.64),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, flatShading: true })
    );
    helmet.position.y = 0.14;
    head.add(helmet);
  } else if (variant.accessory === 'cap') {
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.18, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x334155, flatShading: true })
    );
    cap.position.set(0, 0.3, -0.05);
    head.add(cap);
  } else {
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.14, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true })
    );
    hair.position.y = 0.3;
    head.add(hair);
  }

  pivot.add(legL, legR, torso, armL, armR, head);
  group.scale.setScalar(variant.scale);

  return { group, pivot, legL, legR, armL, armR, head };
}

// Push a zombie position cleanly outside any overlapping static world obstacle (trees, boulders, logs, tents)
function pushOutOfWorldColliders(pos, radius, colliders) {
  if (!colliders || colliders.length === 0) return false;
  let hitAny = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const dz = pos.z - c.z;
    if (Math.abs(dz) > 8) continue;
    const dx = pos.x - c.x;
    if (Math.abs(dx) > 8) continue;
    const minD = radius + c.radius;
    const dSq = dx * dx + dz * dz;
    if (dSq < minD * minD) {
      hitAny = true;
      if (dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        pos.x += (dx / d) * (minD - d);
        pos.z += (dz / d) * (minD - d);
      } else {
        pos.x += minD;
      }
    }
  }
  return hitAny;
}

export class ZombieManager {
  constructor(scene, worldColliders = [], options = {}) {
    this.scene = scene;
    this.env = options.env || null; // Optional environment override for Workshop/Lab arenas
    this.zombies = [];
    if (options.autoSpawn !== false) {
      this.spawnValleyZombies(worldColliders);
    }
  }

  _getTerrainHeight(x, z) {
    return this.env && this.env.getTerrainHeight ? this.env.getTerrainHeight(x, z) : getTerrainHeight(x, z);
  }

  _getRoadCenterX(z) {
    return this.env && this.env.getRoadCenterX ? this.env.getRoadCenterX(z) : getRoadCenterX(z);
  }

  clearAll() {
    this.zombies.forEach((z) => this.scene.remove(z.mesh));
    this.zombies = [];
  }

  spawnZombieAt(x, z, variantId = 'casual', isHordePack = false, worldColliders = []) {
    const variant = ZOMBIE_VARIANTS.find((v) => v.id === variantId) || ZOMBIE_VARIANTS[0];
    this._addZombie(x, z, variant, isHordePack, Math.random() * Math.PI * 2, worldColliders);
    return this.zombies[this.zombies.length - 1];
  }

  knockoutAll(origin) {
    let count = 0;
    for (const z of this.zombies) {
      if (z.state === 'dead' || z.state === 'ko') continue;
      const dx = z.pos.x - origin.x;
      const dz = z.pos.z - origin.z;
      const len = Math.hypot(dx, dz) || 1;
      z.hp = 0;
      this._launchVehicleKnockout(z, dx / len, dz / len, 13.5, true);
      count++;
    }
    return count;
  }

  spawnValleyZombies(worldColliders = []) {
    // Clear previous zombies on restart
    this.clearAll();

    let seed = 918273;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const nearEncounter = (x, z) => {
      for (const enc of ENCOUNTERS) {
        const ex = this._getRoadCenterX(enc.z) + enc.sideOffset;
        if ((x - ex) ** 2 + (z - enc.z) ** 2 < 9.5 * 9.5) return true;
      }
      return false;
    };

    // 1. Valley clusters along the 1200m escape trail
    for (let z = -56; z > WORLD.GOAL_Z + 44; z -= 18) {
      const progress = Math.min(1, Math.abs(z) / Math.abs(WORLD.GOAL_Z));
      const count = progress < 0.33 ? 1 : progress < 0.7 ? (rand() < 0.65 ? 2 : 1) : 2 + (rand() < 0.5 ? 1 : 0);

      for (let i = 0; i < count; i++) {
        const zz = z + (rand() - 0.5) * 14;
        const roadX = this._getRoadCenterX(zz);
        const halfW = getTrailHalfWidth(zz);
        const onRoadChance = 0.28 + progress * 0.22;
        let x;
        if (rand() < onRoadChance) {
          x = roadX + (rand() - 0.5) * (halfW * 1.5);
        } else {
          const side = rand() < 0.5 ? -1 : 1;
          x = roadX + side * (halfW + 3.2 + rand() * 17);
        }

        if (nearEncounter(x, zz)) continue;

        let variantIdx = Math.floor(rand() * 3); // casual, worker, office
        if (progress > 0.28 && rand() < 0.32) variantIdx = 3; // runner
        if (progress > 0.55 && rand() < 0.24) variantIdx = 4; // bruiser

        this._addZombie(x, zz, ZOMBIE_VARIANTS[variantIdx], false, rand() * Math.PI * 2, worldColliders);
      }
    }

    // 2. Zombies lurking outside survivor hiding spots (circling Kerem's tree, cave mouth & watchtower!)
    ENCOUNTERS.forEach((enc, idx) => {
      const ex = this._getRoadCenterX(enc.z) + enc.sideOffset;
      const dirToRoad = enc.sideOffset > 0 ? -1 : 1;
      const guards = enc.shelterType === 'tree' || enc.shelterType === 'watchtower' ? 3 : 2;
      for (let g = 0; g < guards; g++) {
        const angle = (g / guards) * Math.PI * 1.4 - 0.7;
        const gx = ex + dirToRoad * (3.6 + Math.cos(angle) * 2.1);
        const gz = enc.z + Math.sin(angle) * 3.3;
        const vIdx = (idx + g) % 3;
        this._addZombie(gx, gz, ZOMBIE_VARIANTS[vIdx], false, rand() * Math.PI * 2, worldColliders);
      }
    });

    // 3. Trailing Pursuing Horde pack starting behind the player out of the start clearing
    for (let i = 0; i < 10; i++) {
      const zz = 32 + (i % 4) * 5.2;
      const x = this._getRoadCenterX(zz) + (i - 4.5) * 2.8;
      const vIdx = i % 5 === 0 ? 3 : i % 3;
      this._addZombie(x, zz, ZOMBIE_VARIANTS[vIdx], true, rand() * Math.PI * 2, worldColliders);
    }
  }

  _addZombie(x, z, variant, isHordePack, phase, worldColliders) {
    const parts = createZombieMesh(variant);
    const radius = 0.48 * variant.scale;
    const pos = new THREE.Vector3(x, 0, z);
    pushOutOfWorldColliders(pos, radius + 0.15, worldColliders);
    pos.y = this._getTerrainHeight(pos.x, pos.z);

    parts.group.position.copy(pos);
    this.scene.add(parts.group);

    this.zombies.push({
      mesh: parts.group,
      parts,
      variant,
      radius,
      isHordePack,
      pos,
      homeX: pos.x,
      homeZ: pos.z,
      yaw: Math.PI,
      phase,
      hp: variant.hp,
      // States: idle | chase | stagger | stunned | ko | dead
      state: 'idle',
      vel: new THREE.Vector3(),
      airY: 0,
      landed: false,
      koFallDir: -1,
      koRestTimer: 0,
      timer: 0,
      respawnCooldown: 0,
      attackCooldown: 0,
      hitGrace: 0,

      // Akıllı AI (gizlilik / şişe / ateş çemberi) — yalnızca perception verilirse kullanılır
      pendingStun: 0,      // Stagger bitince uygulanacak sersemleme süresi
      aggroTimer: 0,       // Taunt sonrası zorunlu takip süresi
      loseTimer: 0,        // Algı bittikten sonra kalan takip süresi
      distractTimer: 0,    // Şişe sesi sonrası oyuncunun adım sesini duymama süresi
      lingerTimer: 0,      // Arama / ses noktasında oyalanma
      waitTimer: 0,        // Ateş çemberi sınırında bekleme
      patrolDir: 1,
      goalX: 0,
      goalZ: 0,
      lastKnownX: 0,
      lastKnownZ: 0,
      arrived: false,
      seesPlayer: false,
    });
  }

  // Şişe isabeti: kısa geri sekme (hasar tepkisi) → ardından uzun sersemleme
  stunZombie(z, duration, dirX = 0, dirZ = 0) {
    if (z.state === 'dead' || z.state === 'ko') return false;
    z.state = 'stagger';
    z.timer = 0.3;
    z.airY = 0;
    z.vel.set(dirX * 3.5, 1.6, dirZ * 3.5);
    z.pendingStun = duration;
    z.aggroTimer = 0;
    z.seesPlayer = false;
    return true;
  }

  // Triggered by EV Sonic Horn or Player Shove: clean backward stagger slide ABOVE ground (never rolling underground!)
  applyRepulseWave(origin, radius, strength, onBonkCallback) {
    let hitCount = 0;
    for (const z of this.zombies) {
      if (z.state === 'dead' || z.state === 'ko') continue;
      if (z.state === 'stagger' && z.timer > 0.45) continue;

      const dx = z.pos.x - origin.x;
      const dz = z.pos.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius) {
        const nx = dist > 0.01 ? dx / dist : Math.cos(z.phase);
        const nz = dist > 0.01 ? dz / dist : Math.sin(z.phase);
        const push = strength * (1.12 - (dist / radius) * 0.5);

        z.state = 'stagger';
        z.timer = 0.85;
        z.airY = 0;
        z.vel.set(nx * push, 2.2, nz * push);
        // Face toward the blast source so leaning backward looks natural
        z.yaw = Math.atan2(nx, nz);
        hitCount++;
        if (onBonkCallback) onBonkCallback(z.pos);
      }
    }
    return hitCount;
  }

  _launchVehicleKnockout(z, dirX, dirZ, speedBoost, killed) {
    z.hitGrace = 0.35;
    if (killed) {
      z.state = 'ko';
      z.landed = false;
      z.koRestTimer = 0.65;
      z.timer = 0.28; // Final fade/shrink poof duration after lying briefly on top of ground
      z.airY = 0.22;
      z.koFallDir = 1; // +PI/2 around local +X falls cleanly onto back (face looking UP at sky!)
      z.vel.set(dirX * speedBoost, 5.4 + Math.min(2.6, speedBoost * 0.14), dirZ * speedBoost);
      z.yaw = Math.atan2(dirX, dirZ);
    } else {
      // Bruiser took 1st medium hit: crisp upright backward stagger slide (never rolls underground!)
      z.state = 'stagger';
      z.timer = 0.9;
      z.airY = 0.08;
      z.vel.set(dirX * (speedBoost * 0.82), 2.8, dirZ * (speedBoost * 0.82));
      z.yaw = Math.atan2(dirX, dirZ);
    }
  }

  _resolveVehicleOBB(z, vehicle, targetInVehicle, callbacks) {
    if (!vehicle) return false;
    const hit = testCircleVsVehicleOBB(
      z.pos.x,
      z.pos.z,
      z.radius,
      vehicle.position,
      vehicle.yaw,
      0.06
    );
    if (!hit) return false;

    const absCarSpeed = Math.abs(vehicle.speed);
    const fwdX = -Math.sin(vehicle.yaw);
    const fwdZ = -Math.cos(vehicle.yaw);
    const rightX = Math.cos(vehicle.yaw);
    const rightZ = -Math.sin(vehicle.yaw);

    // 1. HARD CONSTRAINT: Immediately eject zombie cleanly OUTSIDE the vehicle OBB!
    // Never allow a zombie to enter the cabin/hood/trunk for even a single frame.
    let pushNX = hit.nx;
    let pushNZ = hit.nz;
    let extraPush = 0.04;

    // Guard fast forward/reverse impacts against accidentally ejecting backward through the cabin
    const movingFwdHitFront = vehicle.speed > 5.8 && hit.localZ < 1.25;
    const movingRevHitRear = vehicle.speed < -5.8 && hit.localZ > -1.25;
    const relImpact = vehicle.velocity.x * hit.nx + vehicle.velocity.z * hit.nz;
    const isRamImpact =
      z.hitGrace <= 0 &&
      z.state !== 'ko' &&
      absCarSpeed > 5.8 &&
      (relImpact > 3.2 || movingFwdHitFront || movingRevHitRear);

    if (isRamImpact) {
      // Compute clean outward + sideways fender deflection so car drives smoothly past without re-trapping zombie
      const sideSign = Math.abs(hit.localX) > 0.14 ? Math.sign(hit.localX) : (Math.sin(z.phase) >= 0 ? 1 : -1);
      const travelSign = Math.sign(vehicle.speed);
      let defX = hit.nx * 0.65 + rightX * sideSign * 0.72 + fwdX * travelSign * 0.45;
      let defZ = hit.nz * 0.65 + rightZ * sideSign * 0.72 + fwdZ * travelSign * 0.45;
      const dLen = Math.hypot(defX, defZ) || 1;
      defX /= dLen;
      defZ /= dLen;

      // Immediately clear the vehicle shell with generous margin
      z.pos.x += pushNX * (hit.penetration + 0.22) + rightX * sideSign * 0.18;
      z.pos.z += pushNZ * (hit.penetration + 0.22) + rightZ * sideSign * 0.18;

      const dmg = absCarSpeed >= 14.5 ? 2 : 1;
      z.hp = Math.max(0, z.hp - dmg);
      const killed = z.hp <= 0;
      const launchSpd = 10.5 + absCarSpeed * 0.48;
      this._launchVehicleKnockout(z, defX, defZ, launchSpd, killed);

      if (callbacks && callbacks.onVehicleBonk) {
        callbacks.onVehicleBonk(z, killed);
      }
      return true;
    }

    // Non-ram contact (stopped, slow driving, parked car while on foot, or already KO/staggering)
    z.pos.x += pushNX * (hit.penetration + extraPush);
    z.pos.z += pushNZ * (hit.penetration + extraPush);

    // Reflect inward sliding velocity if staggered or airborne KO hits the car side
    if (z.state === 'stagger' || z.state === 'ko') {
      const vn = z.vel.x * pushNX + z.vel.z * pushNZ;
      if (vn < 0) {
        z.vel.x -= 1.35 * vn * pushNX;
        z.vel.z -= 1.35 * vn * pushNZ;
      }
      return true;
    }

    // Slow contact while player is inside vehicle: zombie pounds on the OUTSIDE of the car!
    if (targetInVehicle && z.state !== 'stunned' && z.attackCooldown <= 0) {
      z.attackCooldown = 1.35;
      if (callbacks && callbacks.onZombieHit) {
        callbacks.onZombieHit(z, true);
      }
    }
    return true;
  }

  // ===========================================================================
  // AKILLI AI (gizlilik, taunt, şişe, ateş çemberi)
  //
  // Durumlar:
  //   idle        → evinin çevresinde dolanır
  //   chase       → oyuncuyu görüyor/duyuyor (veya taunt aldı) → üstüne yürür
  //   search      → oyuncuyu kaybetti → son görüldüğü yere gidip etrafa bakar
  //   investigate → şişe sesi duydu → sesin geldiği yere gidip oyalanır
  //   blocked     → oyuncu ateş çemberinde → sınırda bekler
  //   patrol      → bekleme bitti → çemberin etrafında devriye gezer
  // (stagger / stunned / ko üst döngüde ayrı işlenir)
  // ===========================================================================

  /** Zombi oyuncuyu doğrudan görüyor mu? (mesafe + görüş konisi + siper) */
  _canSee(z, target, dist, colliders) {
    if (dist < STEALTH.SIGHT_CLOSE) return true;
    if (dist > STEALTH.SIGHT_RANGE) return false;

    // Zombinin bakış yönü: yaw = atan2(-dx, -dz) olduğundan ileri = (-sin, -cos)
    const fx = -Math.sin(z.yaw);
    const fz = -Math.cos(z.yaw);
    const dx = (target.x - z.pos.x) / dist;
    const dz = (target.z - z.pos.z) / dist;
    if (fx * dx + fz * dz < SIGHT_COS_HALF_FOV()) return false;

    if (STEALTH.SIGHT_BLOCKED_BY_COVER && colliders) {
      // Zombi → oyuncu doğru parçası herhangi bir siperi kesiyor mu?
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        const cx = c.x - z.pos.x;
        const cz = c.z - z.pos.z;
        const proj = cx * dx + cz * dz; // Parça üzerindeki izdüşüm
        if (proj <= 0 || proj >= dist) continue;
        const perpSq = cx * cx + cz * cz - proj * proj;
        if (perpSq < c.radius * c.radius * 0.8) return false;
      }
    }
    return true;
  }

  /** Hedefe doğru yürüt; vardıysa true döner. */
  _walkTo(z, tx, tz, speed, dt, stopDist = 0.35) {
    const dx = tx - z.pos.x;
    const dz = tz - z.pos.z;
    const d = Math.hypot(dx, dz);
    if (d <= stopDist) return true;
    const step = Math.min(d, speed * dt);
    z.pos.x += (dx / d) * step;
    z.pos.z += (dz / d) * step;
    z.yaw = Math.atan2(-dx, -dz);
    return false;
  }

  /** Arama / sese yönelme durumunu başlat. */
  _goInvestigate(z, state, x, z2, linger) {
    z.state = state;
    z.goalX = x;
    z.goalZ = z2;
    z.lingerTimer = linger;
    z.arrived = false;
  }

  /** Vazgeçip bulunduğu yerde avareliğe dön (geri yürümesin diye evini buraya taşır). */
  _giveUp(z) {
    z.state = 'idle';
    z.homeX = z.pos.x;
    z.homeZ = z.pos.z;
    z.arrived = false;
  }

  _updateSmartAI(z, dt, targetPos, targetInVehicle, P, playerSafe, chaseSpeed, colliders) {
    const dx = targetPos.x - z.pos.x;
    const dz = targetPos.z - z.pos.z;
    const dist = Math.hypot(dx, dz);

    // 1) Anlık ses olayları (taunt / şişe)
    if (P.noiseEvents) {
      for (const ev of P.noiseEvents) {
        if (Math.hypot(ev.x - z.pos.x, ev.z - z.pos.z) > ev.radius) continue;
        if (ev.type === NOISE_TYPES.TAUNT) {
          z.aggroTimer = STEALTH.TAUNT_AGGRO_TIME; // Oyuncunun yerini "bilir"
        } else if (!z.seesPlayer) {
          // Oyuncuyu görmüyorsa sese yönelir; bir süre oyuncunun adım sesini duymaz
          this._goInvestigate(z, 'investigate', ev.x, ev.z, ev.linger || 0);
          z.distractTimer = 1.5;
          z.aggroTimer = 0;
          z.loseTimer = 0;
        }
      }
    }

    // 2) Algı: görme + duyma + taunt
    const onFoot = !targetInVehicle && P.playerVisible !== false;
    const sees = onFoot && this._canSee(z, targetPos, dist, colliders);
    const hears = z.distractTimer <= 0 && P.playerNoise > 0 && dist < P.playerNoise;
    const aware = sees || hears || z.aggroTimer > 0;
    z.seesPlayer = sees;

    if (aware) {
      z.lastKnownX = targetPos.x;
      z.lastKnownZ = targetPos.z;
      z.loseTimer = STEALTH.LOSE_TRACK_TIME;
      if (playerSafe) {
        if (z.state !== 'blocked' && z.state !== 'patrol') {
          z.state = 'blocked';
          z.waitTimer = FIRE_RING.WAIT_AT_EDGE_TIME;
        }
      } else {
        z.state = 'chase';
        z.arrived = false;
      }
    } else if (z.state === 'chase' || z.state === 'blocked' || z.state === 'patrol') {
      // Sessizlik / görüş dışı: kısa bir süre daha takip et, sonra son görülen yeri ara
      z.loseTimer -= dt;
      if (z.loseTimer <= 0) {
        if (z.state === 'chase') this._goInvestigate(z, 'search', z.lastKnownX, z.lastKnownZ, STEALTH.SEARCH_TIME);
        else this._giveUp(z);
      }
    }
    if ((z.state === 'blocked' || z.state === 'patrol') && !playerSafe && aware) z.state = 'chase';

    // 3) Duruma göre hareket
    const slowSpeed = chaseSpeed * STEALTH.SEARCH_SPEED_MULT;
    switch (z.state) {
      case 'chase': {
        if (dist > 0.35) this._walkTo(z, targetPos.x, targetPos.z, chaseSpeed, dt);
        break;
      }

      case 'search':
      case 'investigate': {
        if (!z.arrived) {
          z.arrived = this._walkTo(z, z.goalX, z.goalZ, slowSpeed, dt, 0.9);
          // Hedef bir ateş çemberinin içindeyse sınıra varmak yeterli
          if (!z.arrived && P.fireRings && P.fireRings.containing(z.goalX, z.goalZ)) {
            const ring = P.fireRings.containing(z.goalX, z.goalZ);
            const edge = ring.radius + FIRE_RING.EDGE_BUFFER + z.radius + 0.3;
            if (Math.hypot(z.pos.x - ring.x, z.pos.z - ring.z) <= edge) z.arrived = true;
          }
        } else {
          // Vardı: etrafa bakın ve oyalan
          z.yaw += Math.sin(z.lingerTimer * 2.2) * dt * 1.8;
          z.lingerTimer -= dt;
          if (z.lingerTimer <= 0) this._giveUp(z);
        }
        break;
      }

      case 'blocked': {
        // Çemberin oyuncuya en yakın kenarına git, orada oyuncuya bakarak bekle
        const ring = P.fireRings && P.fireRings.containing(targetPos.x, targetPos.z);
        let atEdge = true;
        if (ring) {
          const R = ring.radius + FIRE_RING.EDGE_BUFFER + z.radius;
          const ax = z.pos.x - ring.x;
          const az = z.pos.z - ring.z;
          const ad = Math.hypot(ax, az) || 1;
          atEdge = ad - R < 0.8;
          // Sınıra koş (oyuncuya doğru); kalabalıkta tam sınıra ulaşamayan da "vardı" sayılır
          if (!atEdge) this._walkTo(z, targetPos.x, targetPos.z, chaseSpeed, dt);
        }
        z.yaw = Math.atan2(-dx, -dz);
        // Bekleme süresi ancak sınıra varınca işler
        if (atEdge || z.waitTimer < FIRE_RING.WAIT_AT_EDGE_TIME) z.waitTimer -= dt;
        if (z.waitTimer <= 0) {
          z.state = 'patrol';
          z.patrolDir = Math.random() < 0.5 ? -1 : 1;
        }
        break;
      }

      case 'patrol': {
        // Çemberin dışında, sınırdan PATROL_DISTANCE uzakta daire çizerek dolaş
        const ring = P.fireRings && P.fireRings.containing(targetPos.x, targetPos.z);
        if (!ring) {
          this._giveUp(z);
          break;
        }
        const R = ring.radius + FIRE_RING.EDGE_BUFFER + z.radius + FIRE_RING.PATROL_DISTANCE;
        const ang = Math.atan2(z.pos.z - ring.z, z.pos.x - ring.x);
        const offOrbit = Math.abs(Math.hypot(z.pos.x - ring.x, z.pos.z - ring.z) - R) > 1.5;
        // Yörüngeden uzaksa önce normal hızla yörüngeye gel, sonra yavaş devriye
        const pSpeed = chaseSpeed * (offOrbit ? 0.8 : FIRE_RING.PATROL_SPEED_MULT);
        const next = ang + z.patrolDir * (pSpeed / R) * 0.6; // Biraz ilerideki noktayı hedefle
        this._walkTo(z, ring.x + Math.cos(next) * R, ring.z + Math.sin(next) * R, pSpeed, dt, 0.05);
        break;
      }

      default: {
        // idle: evinin çevresinde avare dolaş
        z.phase += dt * 1.1;
        const wx = z.homeX + Math.sin(z.phase * 0.6) * 2.5;
        const wz = z.homeZ + Math.cos(z.phase * 0.5) * 2.5;
        this._walkTo(z, wx, wz, 1.2, dt, 0.2);
      }
    }
  }

  update(dt, targetPos, targetInVehicle, vehicle, worldColliders, hordeFrontZ, zoneSpeedMult, callbacks, labOverrides = null) {
    const baseNoise = targetInVehicle
      ? 22 + Math.min(22, Math.abs(vehicle ? vehicle.speed : 0) * 0.9)
      : 15.5;
    const noiseRadius = labOverrides && labOverrides.noiseRadius != null ? labOverrides.noiseRadius : baseNoise;
    const attackCd = labOverrides && labOverrides.attackCooldown != null ? labOverrides.attackCooldown : 1.35;
    const freezeAI = !!(labOverrides && labOverrides.freezeAI);

    // Akıllı AI bağlamı (gizlilik, ses olayları, ateş çemberleri). Verilmezse eski davranış aynen çalışır.
    //   perception = { playerNoise, playerVisible, noiseEvents: [], fireRings: FireRingManager }
    const perception = labOverrides && labOverrides.perception ? labOverrides.perception : null;
    const fireRings = perception && perception.fireRings ? perception.fireRings : null;
    const playerSafe = !!(fireRings && !targetInVehicle && fireRings.containing(targetPos.x, targetPos.z));

    // Collect indices of active nearby zombies for proper crowd separation
    const activeIndices = [];

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.distractTimer > 0) z.distractTimer -= dt;
      if (z.aggroTimer > 0) z.aggroTimer -= dt;
      if (z.attackCooldown > 0) z.attackCooldown -= dt;
      if (z.hitGrace > 0) z.hitGrace -= dt;

      // Dead / KO'd zombies stay defeated!
      // Only trailing horde pack zombies silently recycle FAR behind the camera (> 48m back) so the pursuing horde persists without ever popping up visibly.
      if (z.state === 'dead') {
        if (z.isHordePack && !this.env) {
          z.respawnCooldown -= dt;
          const farBehindZ = Math.max(hordeFrontZ + 18, targetPos.z + 52);
          if (z.respawnCooldown <= 0 && farBehindZ > targetPos.z + 46) {
            const rx = this._getRoadCenterX(farBehindZ) + ((i % 7) - 3) * 3.1;
            z.pos.set(rx, 0, farBehindZ);
            pushOutOfWorldColliders(z.pos, z.radius + 0.2, worldColliders);
            z.pos.y = this._getTerrainHeight(z.pos.x, z.pos.z);
            z.hp = z.variant.hp;
            z.state = 'chase';
            z.airY = 0;
            z.landed = false;
            z.vel.set(0, 0, 0);
            z.parts.pivot.position.y = STAND_PIVOT_Y;
            z.parts.pivot.rotation.set(0, 0, 0);
            z.mesh.scale.setScalar(z.variant.scale);
            z.mesh.position.copy(z.pos);
            z.mesh.visible = true;
          }
        }
        continue;
      }

      // Silently reposition lagging horde pack zombies ONLY when BOTH current & target positions are far behind the camera frustum!
      if (z.isHordePack && !this.env && z.state !== 'ko' && z.state !== 'stagger') {
        const desiredZ = hordeFrontZ + (i % 4) * 4.5;
        if (z.pos.z > targetPos.z + 44 && desiredZ > targetPos.z + 38 && z.pos.z - desiredZ > 18) {
          z.pos.z = desiredZ;
          z.pos.x = this._getRoadCenterX(desiredZ) + ((i % 7) - 3) * 3.2;
          pushOutOfWorldColliders(z.pos, z.radius + 0.15, worldColliders);
          z.pos.y = this._getTerrainHeight(z.pos.x, z.pos.z);
        }
      }

      // Skip far-away inactive zombies for performance (keep KO/stagger finishing cleanly!)
      const dzToTarget = targetPos.z - z.pos.z;
      if (!z.isHordePack && Math.abs(dzToTarget) > 95 && z.state !== 'ko' && z.state !== 'stagger') continue;

      // --- STATE: KNOCKED OUT (vehicle ram defeat — clean airborne tumble above ground -> flat rest on ground -> cartoon poof vanish!) ---
      if (z.state === 'ko') {
        if (!z.landed) {
          z.pos.x += z.vel.x * dt;
          z.pos.z += z.vel.z * dt;
          z.vel.y -= 20.0 * dt;
          z.airY += z.vel.y * dt;

          // Keep flying/sliding KO zombie outside trees, boulders & vehicle OBB!
          if (pushOutOfWorldColliders(z.pos, z.radius, worldColliders)) {
            z.vel.x *= -0.35;
            z.vel.z *= -0.35;
          }
          this._resolveVehicleOBB(z, vehicle, targetInVehicle, null);

          const floorY = this._getTerrainHeight(z.pos.x, z.pos.z);
          if (z.airY <= 0) {
            z.airY = 0;
            // Small soft skid on landing — NO chaotic underground rolling!
            if (Math.abs(z.vel.y) > 3.2) {
              z.vel.y = Math.abs(z.vel.y) * 0.22;
              z.vel.x *= 0.55;
              z.vel.z *= 0.55;
            } else {
              z.landed = true;
              z.vel.y = 0;
            }
          }

          // Smoothly rotate around center-of-mass pivot toward lying flat on back (-PI/2)
          const targetRotX = z.koFallDir * (Math.PI * 0.5);
          z.parts.pivot.rotation.x = THREE.MathUtils.lerp(z.parts.pivot.rotation.x, targetRotX, Math.min(1, dt * 10));
          z.parts.pivot.rotation.z = THREE.MathUtils.lerp(z.parts.pivot.rotation.z, 0, Math.min(1, dt * 8));
          // Lower center-of-mass smoothly to LYING_PIVOT_Y as it nears ground so body stays strictly ON TOP of dirt!
          const heightBlend = THREE.MathUtils.clamp(z.airY / 0.85, 0, 1);
          z.parts.pivot.position.y = THREE.MathUtils.lerp(LYING_PIVOT_Y, STAND_PIVOT_Y, heightBlend);

          z.pos.y = floorY + z.airY;
          z.mesh.position.copy(z.pos);
          z.mesh.rotation.set(0, z.yaw, 0);
        } else {
          // Sliding gently to a stop on top of the terrain, then poofing cleanly away!
          z.pos.x += z.vel.x * dt;
          z.pos.z += z.vel.z * dt;
          const damp = Math.exp(-8.5 * dt);
          z.vel.x *= damp;
          z.vel.z *= damp;

          pushOutOfWorldColliders(z.pos, z.radius, worldColliders);
          this._resolveVehicleOBB(z, vehicle, targetInVehicle, null);

          z.pos.y = this._getTerrainHeight(z.pos.x, z.pos.z);
          z.parts.pivot.position.y = LYING_PIVOT_Y;
          z.parts.pivot.rotation.set(z.koFallDir * (Math.PI * 0.5), 0, 0);
          z.mesh.position.copy(z.pos);
          z.mesh.rotation.set(0, z.yaw, 0);

          if (z.koRestTimer > 0) {
            z.koRestTimer -= dt;
          } else {
            z.timer -= dt;
            const s = Math.max(0.01, (z.timer / 0.28) * z.variant.scale);
            z.mesh.scale.setScalar(s);
            if (z.timer <= 0) {
              if (callbacks && callbacks.onZombieKoPoof) {
                callbacks.onZombieKoPoof(z.pos);
              }
              z.state = 'dead';
              z.mesh.visible = false;
              z.respawnCooldown = 4.5;
            }
          }
        }
        continue;
      }

      // --- STATE: STAGGER (Sonic Horn / Player Shove / Bruiser 1st hit — upright knockback slide, NEVER underground!) ---
      if (z.state === 'stagger') {
        z.timer -= dt;
        z.pos.x += z.vel.x * dt;
        z.pos.z += z.vel.z * dt;

        const damp = Math.exp(-4.6 * dt);
        z.vel.x *= damp;
        z.vel.z *= damp;

        if (z.airY > 0 || z.vel.y > 0) {
          z.vel.y -= 18 * dt;
          z.airY = Math.max(0, z.airY + z.vel.y * dt);
          if (z.airY === 0) z.vel.y = 0;
        }

        if (pushOutOfWorldColliders(z.pos, z.radius, worldColliders)) {
          z.vel.x *= -0.35;
          z.vel.z *= -0.35;
        }
        if (fireRings && fireRings.pushOutside(z.pos, z.radius)) {
          z.vel.x *= -0.35;
          z.vel.z *= -0.35;
        }
        this._resolveVehicleOBB(z, vehicle, targetInVehicle, callbacks);

        z.pos.y = this._getTerrainHeight(z.pos.x, z.pos.z) + z.airY;
        z.mesh.position.copy(z.pos);
        z.mesh.rotation.set(0, z.yaw, 0);

        // Lean back upright (+X rotation tilts torso toward local +Z back) with flailing arms — feet stay cleanly above ground!
        const slideIntensity = Math.min(1, Math.hypot(z.vel.x, z.vel.z) / 8.0);
        z.parts.pivot.position.y = STAND_PIVOT_Y;
        z.parts.pivot.rotation.x = THREE.MathUtils.lerp(z.parts.pivot.rotation.x, 0.38 * slideIntensity, Math.min(1, dt * 12));
        z.parts.pivot.rotation.z = Math.sin(z.timer * 18) * 0.16;
        z.parts.armL.rotation.x = Math.PI * 0.72;
        z.parts.armR.rotation.x = Math.PI * 0.72;

        if (z.timer <= 0) {
          z.state = 'stunned';
          z.timer = z.pendingStun > 0 ? z.pendingStun : 1.15;
          z.pendingStun = 0;
          z.airY = 0;
        }
        continue;
      }

      // --- STATE: STUNNED (brief upright dizzy wobble after sonic wave/shove) ---
      if (z.state === 'stunned') {
        z.timer -= dt;
        pushOutOfWorldColliders(z.pos, z.radius, worldColliders);
        if (fireRings) fireRings.pushOutside(z.pos, z.radius);
        this._resolveVehicleOBB(z, vehicle, targetInVehicle, callbacks);

        z.pos.y = this._getTerrainHeight(z.pos.x, z.pos.z);
        z.mesh.position.copy(z.pos);
        z.mesh.rotation.set(0, z.yaw, 0);
        z.parts.pivot.position.y = STAND_PIVOT_Y;
        z.parts.pivot.rotation.x = THREE.MathUtils.lerp(z.parts.pivot.rotation.x, 0, Math.min(1, dt * 10));
        z.parts.pivot.rotation.z = Math.sin(z.timer * 14) * 0.18;
        z.parts.armL.rotation.x = Math.PI * 0.44;
        z.parts.armR.rotation.x = Math.PI * 0.44;

        if (z.timer <= 0) {
          z.state = 'idle';
          z.parts.pivot.rotation.set(0, 0, 0);
        }
        continue;
      }

      // --- AKILLI AI: görüş + ses + taunt + şişe + ateş çemberi (yalnızca Lab/perception verilince) ---
      if (!freezeAI && perception && !z.isHordePack) {
        const spd = z.variant.speed * zoneSpeedMult;
        this._updateSmartAI(z, dt, targetPos, targetInVehicle, perception, playerSafe, spd, worldColliders);
      }
      // --- STATES: IDLE & CHASE (orijinal basit AI — ana oyun & sürü) ---
      else if (!freezeAI) {
        const dx = targetPos.x - z.pos.x;
        const dz = targetPos.z - z.pos.z;
        const dist = Math.hypot(dx, dz);

        const alertDist = z.isHordePack ? 145 : noiseRadius;
        if (dist < alertDist) {
          z.state = 'chase';
        } else if (!z.isHordePack && dist > alertDist + 14) {
          z.state = 'idle';
        }

        if (z.state === 'chase') {
          const spd = z.variant.speed * zoneSpeedMult * (z.isHordePack ? 1.12 : 1.0);
          if (dist > 0.35) {
            z.pos.x += (dx / dist) * spd * dt;
            z.pos.z += (dz / dist) * spd * dt;
            z.yaw = Math.atan2(-dx, -dz);
          }
        } else {
          // Silly idle shambling near home spot
          z.phase += dt * 1.1;
          const wx = z.homeX + Math.sin(z.phase * 0.6) * 2.5;
          const wz = z.homeZ + Math.cos(z.phase * 0.5) * 2.5;
          const wdx = wx - z.pos.x;
          const wdz = wz - z.pos.z;
          const wd = Math.hypot(wdx, wdz);
          if (wd > 0.2) {
            z.pos.x += (wdx / wd) * 1.2 * dt;
            z.pos.z += (wdz / wd) * 1.2 * dt;
            z.yaw = Math.atan2(-wdx, -wdz);
          }
        }
      }

      // Resolve against trees, rocks, logs, fences & tents
      pushOutOfWorldColliders(z.pos, z.radius, worldColliders);

      activeIndices.push(i);
    }

    // Proper pairwise separation across ALL active nearby zombies (prevents blobbing/overlap!)
    for (let a = 0; a < activeIndices.length; a++) {
      const za = this.zombies[activeIndices[a]];
      for (let b = a + 1; b < activeIndices.length; b++) {
        const zb = this.zombies[activeIndices[b]];
        const sx = za.pos.x - zb.pos.x;
        if (Math.abs(sx) > 1.5) continue;
        const sz = za.pos.z - zb.pos.z;
        if (Math.abs(sz) > 1.5) continue;
        const minSep = za.radius + zb.radius;
        const sdSq = sx * sx + sz * sz;
        if (sdSq < minSep * minSep && sdSq > 0.0001) {
          const sd = Math.sqrt(sdSq);
          const push = (minSep - sd) * 0.5;
          const nx = sx / sd;
          const nz = sz / sd;
          za.pos.x += nx * push;
          za.pos.z += nz * push;
          zb.pos.x -= nx * push;
          zb.pos.z -= nz * push;
        }
      }
    }

    // Final hard constraint pass: On-foot player collision + ALWAYS Vehicle OBB collision + mesh transform sync!
    for (let a = 0; a < activeIndices.length; a++) {
      const z = this.zombies[activeIndices[a]];

      // On-foot player solid body separation & bite attack
      if (!targetInVehicle) {
        const pdx = z.pos.x - targetPos.x;
        const pdz = z.pos.z - targetPos.z;
        const pMin = z.radius + 0.52;
        const pdSq = pdx * pdx + pdz * pdz;
        if (pdSq < pMin * pMin) {
          if (pdSq > 0.0001) {
            const pd = Math.sqrt(pdSq);
            z.pos.x = targetPos.x + (pdx / pd) * pMin;
            z.pos.z = targetPos.z + (pdz / pd) * pMin;
          } else {
            z.pos.x += pMin;
          }
          // Ateş çemberindeki oyuncu güvende: ısırık yok
          if (!freezeAI && !playerSafe && z.attackCooldown <= 0) {
            z.attackCooldown = attackCd;
            if (callbacks && callbacks.onZombieHit) {
              callbacks.onZombieHit(z, false);
            }
          }
        }
      }

      // HARD CONSTRAINT: Ateş çemberinin içine hiçbir zombi giremez (kalabalık itişi dahil her şeyden sonra)
      if (fireRings) fireRings.pushOutside(z.pos, z.radius);

      // FINAL HARD CONSTRAINT: Vehicle OBB collision (runs AFTER movement & crowd push so NO zombie can EVER enter the vehicle!)
      this._resolveVehicleOBB(z, vehicle, targetInVehicle, callbacks);

      // Optional arena boundary clamp
      if (this.env && this.env.clampBounds) {
        this.env.clampBounds(z.pos);
      }

      // If _resolveVehicleOBB transitioned z into 'ko' or 'stagger', sync immediately
      z.pos.y = this._getTerrainHeight(z.pos.x, z.pos.z) + z.airY;
      z.mesh.position.copy(z.pos);
      z.mesh.rotation.set(0, z.yaw, 0);

      if (WALKING_STATES.has(z.state)) {
        z.parts.pivot.position.y = STAND_PIVOT_Y;
        z.parts.pivot.rotation.set(0, 0, Math.sin(z.phase * 4.5) * 0.08);
        z.parts.armL.rotation.x = Math.PI * 0.44;
        z.parts.armR.rotation.x = Math.PI * 0.44;

        // Goofy zombie waddle animation (takip > arama/ses > bekleme/devriye)
        const busy = z.state === 'chase' ? 1 : z.state === 'search' || z.state === 'investigate' ? 0.6 : 0.3;
        const standing = z.arrived && (z.state === 'search' || z.state === 'investigate');
        if (!freezeAI) {
          z.phase += dt * (0.8 + busy * 1.6);
        }
        const stride = freezeAI || standing ? 0 : Math.sin(z.phase * 4.5) * (0.25 + busy * 0.4);
        z.parts.legL.rotation.x = stride;
        z.parts.legR.rotation.x = -stride;
        z.parts.head.rotation.z = freezeAI ? 0 : Math.sin(z.phase * 3.1) * 0.16;
      }
    }
  }
}
