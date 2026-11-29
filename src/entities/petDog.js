import * as THREE from 'three';
import { getRoadCenterX, getTerrainHeight, isInWaterFeature } from '../world/terrain.js';
import { createStylizedDogMesh } from './characterMeshes.js';
import { disposeObject3D } from '../utils/dispose.js';

const DOG_NAMES = ['Pamuk', 'Karabaş', 'Zeytin', 'Pati', 'Rüzgâr', 'Çakıl', 'Fındık', 'Cesur'];

const STRAY_SPOTS = [
  { id: 'stray-l1', level: 1, z: -205, sideOffset: -9.4 },
  { id: 'stray-l2', level: 2, z: -592, sideOffset: 9.8 },
];

export class PetDogManager {
  constructor(scene) {
    this.scene = scene;
    this.strays = [];
    this.activePet = null;
    this._spawnStrays();
  }

  _spawnStrays() {
    this.dispose();

    const pool = [...DOG_NAMES].sort(() => Math.random() - 0.5);

    STRAY_SPOTS.forEach((spot, idx) => {
      let sideOff = spot.sideOffset;
      let x = getRoadCenterX(spot.z) + sideOff;
      if (isInWaterFeature(x, spot.z, 3.0)) {
        sideOff = -sideOff;
        x = getRoadCenterX(spot.z) + sideOff;
      }
      const y = getTerrainHeight(x, spot.z);
      const { dog, head, tail } = createStylizedDogMesh();
      const group = new THREE.Group();
      group.position.set(x, y, spot.z);
      group.add(dog);

      // Yumuşak sıcak kehribar halka — oyuncunun yoldaki dost köpeği fark etmesi için
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.85, 18), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      group.add(ring);

      const dirToRoad = sideOff > 0 ? -1 : 1;
      const yaw = dirToRoad > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      group.rotation.y = yaw;

      this.scene.add(group);
      this.strays.push({
        id: spot.id,
        name: pool[idx % pool.length],
        pos: new THREE.Vector3(x, y, spot.z),
        yaw,
        group,
        dogMesh: dog,
        head,
        tail,
        ring,
        ringMat,
        adopted: false,
        alive: true,
        hp: 100,
        maxHp: 100,
        phase: Math.random() * Math.PI * 2,
        attackCooldown: 0,
        hurtCooldown: 0,
        hurtFlash: 0,
        deathTimer: 0,
        sideOffset: spot.sideOffset,
      });
    });
  }

  reset() {
    this._spawnStrays();
  }

  getNearestAdoptable(pos, maxDist = 8.0) {
    // Oyuncunun zaten yaşayan bir köpeği varsa yeni köpek alma
    if (this.activePet && this.activePet.alive) return null;
    let best = null;
    let bestD = maxDist;
    for (const s of this.strays) {
      if (s.adopted || !s.alive) continue;
      const d = Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  adoptDog(stray) {
    if (!stray || stray.adopted) return null;
    stray.adopted = true;
    stray.alive = true;
    stray.hp = stray.maxHp;
    stray.ring.visible = false;
    this.activePet = stray;
    return stray;
  }

  getFirstPersonInspectPose(stray) {
    const yaw = stray.yaw || 0;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const eye = new THREE.Vector3(
      stray.pos.x + fwdX * 1.9,
      stray.pos.y + 1.05,
      stray.pos.z + fwdZ * 1.9
    );
    const look = new THREE.Vector3(stray.pos.x, stray.pos.y + 0.55, stray.pos.z);
    return { eye, look };
  }

  getSnapshot() {
    if (!this.activePet || !this.activePet.alive) return null;
    return {
      id: this.activePet.id,
      name: this.activePet.name,
      hp: Math.max(35, Math.round(this.activePet.hp)),
    };
  }

  restoreSnapshot(snap, spawnPos) {
    if (!snap) return;
    const found = this.strays.find((s) => s.id === snap.id) || this.strays[0];
    if (!found) return;
    found.name = snap.name;
    found.adopted = true;
    found.alive = true;
    found.hp = snap.hp;
    found.deathTimer = 0;
    found.ring.visible = false;
    found.group.visible = true;
    found.dogMesh.rotation.set(0, 0, 0);
    found.pos.set(spawnPos.x + 2.4, getTerrainHeight(spawnPos.x + 2.4, spawnPos.z), spawnPos.z);
    found.group.position.copy(found.pos);
    this.activePet = found;
  }

  update(dt, time, playerPos, vehiclePos, inVehicle, zombieManager, callbacks = null) {
    // Evlat edinilmemiş sokak köpekleri kuyruk sallar ve oyuncuya bakar
    for (const s of this.strays) {
      if (s.adopted) continue;
      if (s.tail) s.tail.rotation.z = Math.sin(time * 9 + s.phase) * 0.45;
      if (s.ringMat) s.ringMat.opacity = 0.45 + Math.sin(time * 4 + s.phase) * 0.25;
      const distP = Math.hypot(s.pos.x - playerPos.x, s.pos.z - playerPos.z);
      if (distP < 14) {
        const targetYaw = Math.atan2(playerPos.x - s.pos.x, playerPos.z - s.pos.z);
        s.yaw = targetYaw;
        s.group.rotation.y = targetYaw;
      }
    }

    const pet = this.activePet;
    if (!pet) return;

    if (!pet.alive) {
      pet.group.visible = false;
      return;
    }

    if (pet.attackCooldown > 0) pet.attackCooldown = Math.max(0, pet.attackCooldown - dt);
    if (pet.hurtCooldown > 0) pet.hurtCooldown = Math.max(0, pet.hurtCooldown - dt);
    if (pet.hurtFlash > 0) pet.hurtFlash = Math.max(0, pet.hurtFlash - dt);

    const anchor = inVehicle ? vehiclePos : playerPos;
    const distToAnchor = Math.hypot(pet.pos.x - anchor.x, pet.pos.z - anchor.z);

    // Çok geride kaldıysa aracın / oyuncunun yanına ışınlan (köprü/kaya sıkışmalarını önler)
    if (distToAnchor > 34) {
      pet.pos.x = anchor.x + 2.8;
      pet.pos.z = anchor.z + 2.2;
      pet.pos.y = getTerrainHeight(pet.pos.x, pet.pos.z);
    }

    // Hedef zombi seçimi (oyuncuya / araca 16m içindeki en yakın aktif zombi)
    const nearest = zombieManager ? zombieManager.getNearestActiveZombie(anchor, 16.0) : null;
    let moveTargetX = anchor.x + (inVehicle ? 2.8 : 1.7);
    let moveTargetZ = anchor.z + (inVehicle ? 1.8 : 1.4);
    let moveSpeed = inVehicle ? 13.5 : 8.2;
    let attacking = false;

    if (nearest && nearest.zombie) {
      const z = nearest.zombie;
      moveTargetX = z.pos.x;
      moveTargetZ = z.pos.z;
      moveSpeed = 10.6;
      attacking = true;

      const dToZ = Math.hypot(z.pos.x - pet.pos.x, z.pos.z - pet.pos.z);
      if (dToZ <= 1.85 && pet.attackCooldown <= 0) {
        pet.attackCooldown = 1.05;
        const dx = z.pos.x - pet.pos.x;
        const dz = z.pos.z - pet.pos.z;
        const res = zombieManager.damageZombieFromPet(z, 1, dx, dz);
        if (res.hit && callbacks && callbacks.onPetBite) {
          callbacks.onPetBite(pet, z, res.killed);
        }
      }
    }

    // Hareket
    const dx = moveTargetX - pet.pos.x;
    const dz = moveTargetZ - pet.pos.z;
    const dist = Math.hypot(dx, dz);
    const stopRadius = attacking ? 1.35 : inVehicle ? 3.2 : 2.1;

    let isMoving = false;
    if (dist > stopRadius) {
      isMoving = true;
      const spd = Math.min(moveSpeed, dist * 4.5);
      pet.pos.x += (dx / dist) * spd * dt;
      pet.pos.z += (dz / dist) * spd * dt;
      // Dog mesh faces +Z locally!
      pet.yaw = Math.atan2(dx, dz);
    }

    pet.pos.y = getTerrainHeight(pet.pos.x, pet.pos.z);
    const hop = isMoving ? Math.abs(Math.sin(time * 16 + pet.phase)) * 0.16 : 0;
    pet.group.position.set(pet.pos.x, pet.pos.y + hop, pet.pos.z);
    pet.group.rotation.y = pet.yaw;
    if (pet.tail) {
      pet.tail.rotation.z = Math.sin(time * (attacking ? 18 : 10) + pet.phase) * 0.42;
    }

    // Yakın zombilerin köpeğe karşı saldırısı — zamanla canı azalır ve ölebilir!
    if (zombieManager && pet.hurtCooldown <= 0) {
      const zList = zombieManager.zombies;
      for (let i = 0; i < zList.length; i++) {
        const z = zList[i];
        if (z.state === 'dead' || z.state === 'ko' || z.state === 'stunned') continue;
        const maxR = z.radius + 1.15;
        const dx = z.pos.x - pet.pos.x;
        if (Math.abs(dx) > maxR) continue;
        const dz = z.pos.z - pet.pos.z;
        if (Math.abs(dz) > maxR) continue;
        if (dx * dx + dz * dz <= maxR * maxR) {
          const dmg = z.type === 'behemoth' ? 22 : z.type === 'zombie_dog' ? 14 : z.type === 'pyro' ? 15 : 10;
          pet.hp = Math.max(0, pet.hp - dmg);
          pet.hurtCooldown = 1.35;
          pet.hurtFlash = 0.28;
          if (callbacks && callbacks.onPetHurt) {
            callbacks.onPetHurt(pet, dmg);
          }
          if (pet.hp <= 0) {
            pet.alive = false;
            pet.transformedToZombie = true;
            pet.deathTimer = 0;
            pet.group.visible = false;
            if (callbacks && callbacks.onPetDied) {
              callbacks.onPetDied(pet);
            }
          }
          break;
        }
      }
    }

    // Hasar flaşı görsel geri bildirimi
    pet.dogMesh.scale.setScalar(pet.hurtFlash > 0 ? 1.09 : 1.0);
  }

  dispose() {
    for (let i = 0; i < this.strays.length; i++) {
      const s = this.strays[i];
      if (s.group) {
        this.scene.remove(s.group);
        disposeObject3D(s.group);
      }
    }
    if (this.activePet && this.activePet.group) {
      this.scene.remove(this.activePet.group);
      disposeObject3D(this.activePet.group);
    }
    this.strays = [];
    this.activePet = null;
  }
}
