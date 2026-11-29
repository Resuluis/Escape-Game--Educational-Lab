import * as THREE from 'three';
import { CHECKPOINT_GATES, CHECKPOINT_RESTRICTIONS_ENABLED } from '../config.js';
import { getRoadCenterX, getRoadYaw, getTerrainHeight } from './terrain.js';
import { disposeObject3D } from '../utils/dispose.js';

function createBarrierStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#dc2626';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 22, 64);
    ctx.lineTo(x + 54, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGateSignTexture(title, subtitle, unlocked = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = unlocked ? '#064e3b' : '#450a0a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = unlocked ? '#34d399' : '#f87171';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 46);

  ctx.fillStyle = unlocked ? '#a7f3d0' : '#fde047';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(subtitle, 256, 90);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CheckpointGateManager {
  constructor(scene, colliders) {
    this.scene = scene;
    this.colliders = colliders;
    this.gates = [];
    this._stripeTex = createBarrierStripeTexture();
    this._buildGates();
  }

  _buildGates() {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x7b838c, roughness: 0.9, flatShading: true });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x2c3540, roughness: 0.65, metalness: 0.35, flatShading: true });
    const hazardMat = new THREE.MeshStandardMaterial({ map: this._stripeTex, roughness: 0.55, flatShading: true });
    const boothMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, flatShading: true });

    const baseGeo = new THREE.BoxGeometry(1.5, 1.3, 1.8);
    const pillarGeo = new THREE.BoxGeometry(0.55, 5.4, 0.55);
    const beamGeo = new THREE.BoxGeometry(13.2, 0.52, 0.55);
    const signGeo = new THREE.PlaneGeometry(7.2, 1.7);
    const lampGeo = new THREE.OctahedronGeometry(0.32, 0);
    const boothGeo = new THREE.BoxGeometry(2.4, 2.6, 2.2);
    const roofGeo = new THREE.BoxGeometry(2.8, 0.22, 2.6);
    const armGeo = new THREE.BoxGeometry(11.4, 0.24, 0.2);
    const blockGeo = new THREE.BoxGeometry(2.6, 1.15, 0.9);
    this._sharedMats = [concreteMat, steelMat, hazardMat, boothMat];
    this._sharedGeos = [baseGeo, pillarGeo, beamGeo, signGeo, lampGeo, boothGeo, roofGeo, armGeo, blockGeo];

    CHECKPOINT_GATES.forEach((cfg) => {
      const roadX = getRoadCenterX(cfg.z);
      const roadY = getTerrainHeight(roadX, cfg.z);
      const yaw = getRoadYaw(cfg.z);

      const group = new THREE.Group();
      group.position.set(roadX, roadY, cfg.z);
      group.rotation.y = yaw;

      // Sağ ve sol ağır beton/çelik kapı kuleleri
      [-6.2, 6.2].forEach((px) => {
        const base = new THREE.Mesh(baseGeo, concreteMat);
        base.position.set(px, 0.65, 0);
        base.castShadow = true;
        base.receiveShadow = true;
        const pillar = new THREE.Mesh(pillarGeo, steelMat);
        pillar.position.set(px, 2.7, 0);
        pillar.castShadow = true;
        group.add(base, pillar);
      });

      // Üst köprü kirişi
      const beam = new THREE.Mesh(beamGeo, steelMat);
      beam.position.set(0, 5.25, 0);
      beam.castShadow = true;
      group.add(beam);

      // Dinamik tabela (her iki yönden okunur)
      const signTexLocked = createGateSignTexture(
        `KONTROL NOKTASI ${cfg.level}`,
        `GECIS ICIN EN AZ ${cfg.requiredCleanNpcs} TEMIZ NPC GEREKLI`,
        false
      );
      const signTexOpen = createGateSignTexture(
        `KONTROL NOKTASI ${cfg.level} ACIK`,
        cfg.nextLevelName.toUpperCase(),
        true
      );
      const restrictionsEnabled = CHECKPOINT_RESTRICTIONS_ENABLED;
      const signMat = new THREE.MeshStandardMaterial({
        map: restrictionsEnabled ? signTexLocked : signTexOpen,
        roughness: 0.6,
        flatShading: true,
      });
      const signFront = new THREE.Mesh(signGeo, signMat);
      signFront.position.set(0, 5.25, 0.32);
      const signBack = new THREE.Mesh(signGeo, signMat);
      signBack.position.set(0, 5.25, -0.32);
      signBack.rotation.y = Math.PI;
      group.add(signFront, signBack);

      // İki adet tepe durum ışığı (kırmızı kilitli / yeşil açık)
      const beaconMat = new THREE.MeshStandardMaterial({
        color: restrictionsEnabled ? 0xef4444 : 0x22c55e,
        emissive: restrictionsEnabled ? 0xdc2626 : 0x16a34a,
        emissiveIntensity: 2.2,
        flatShading: true,
      });
      [-4.6, 4.6].forEach((bx) => {
        const lamp = new THREE.Mesh(lampGeo, beaconMat);
        lamp.position.set(bx, 5.75, 0);
        group.add(lamp);
      });

      // Sağ tarafta küçük kontrol kulübesi
      const booth = new THREE.Mesh(boothGeo, boothMat);
      booth.position.set(8.4, 1.3, 0.2);
      booth.castShadow = true;
      const roof = new THREE.Mesh(roofGeo, steelMat);
      roof.position.set(8.4, 2.7, 0.2);
      group.add(booth, roof);

      let armPivot = null;
      const flankColliders = [];
      const roadColliders = [];

      if (restrictionsEnabled) {
        // Kaldırılabilir kırmızı-beyaz şeritli bariyer kolu (sol direkten döner)
        armPivot = new THREE.Group();
        armPivot.position.set(-5.7, 1.25, 0);
        const armBar = new THREE.Mesh(armGeo, hazardMat);
        armBar.position.set(5.7, 0, 0);
        armBar.castShadow = true;
        armPivot.add(armBar);
        group.add(armPivot);

        // Yan beton engeller (yolun iki yanını daraltarak barikat hissi verir)
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        [-12.5, -9.2, 11.4, 14.8].forEach((lx) => {
          const block = new THREE.Mesh(blockGeo, concreteMat);
          block.position.set(lx, 0.58, 0);
          block.castShadow = true;
          group.add(block);
          const wx = roadX + lx * cosY;
          const wz = cfg.z - lx * sinY;
          const col = { x: wx, z: wz, radius: 1.45, blocksSight: false };
          this.colliders.push(col);
          flankColliders.push(col);
        });

        // Yol içi kilitli bariyer collider'ları (kapı açılınca radius = 0 yapılır)
        [-4.2, -1.4, 1.4, 4.2].forEach((lx) => {
          const wx = roadX + lx * cosY;
          const wz = cfg.z - lx * sinY;
          const col = { x: wx, z: wz, radius: 1.55, blocksSight: false, isCheckpointBarrier: true };
          this.colliders.push(col);
          roadColliders.push(col);
        });
      }

      this.scene.add(group);
      this.gates.push({
        cfg,
        group,
        roadX,
        roadY,
        z: cfg.z,
        armPivot,
        beaconMat,
        signMat,
        signTexLocked,
        signTexOpen,
        roadColliders,
        flankColliders,
        unlocked: !restrictionsEnabled,
        saved: false,
        blockNotifyCooldown: 0,
      });
    });
  }

  reset() {
    const restrictionsEnabled = CHECKPOINT_RESTRICTIONS_ENABLED;
    this.gates.forEach((g) => {
      g.unlocked = !restrictionsEnabled;
      g.saved = false;
      g.blockNotifyCooldown = 0;
      if (g.armPivot) g.armPivot.rotation.z = restrictionsEnabled ? 0 : 1.32;
      g.signMat.map = restrictionsEnabled ? g.signTexLocked : g.signTexOpen;
      g.signMat.needsUpdate = true;
      g.beaconMat.color.setHex(restrictionsEnabled ? 0xef4444 : 0x22c55e);
      g.beaconMat.emissive.setHex(restrictionsEnabled ? 0xdc2626 : 0x16a34a);
      g.roadColliders.forEach((c) => {
        c.radius = restrictionsEnabled ? 1.55 : 0;
      });
    });
  }

  /**
   * Mevcut temiz NPC sayısına göre kapı durumlarını günceller, bariyeri kaldırır ve checkpoint kaydeder.
   */
  update(dt, time, activePos, cleanNpcCount, callbacks = null) {
    for (const g of this.gates) {
      if (g.blockNotifyCooldown > 0) g.blockNotifyCooldown = Math.max(0, g.blockNotifyCooldown - dt);

      const meetsReq = !CHECKPOINT_RESTRICTIONS_ENABLED || cleanNpcCount >= g.cfg.requiredCleanNpcs;
      if (meetsReq && !g.unlocked) {
        g.unlocked = true;
        g.signMat.map = g.signTexOpen;
        g.signMat.needsUpdate = true;
        g.beaconMat.color.setHex(0x22c55e);
        g.beaconMat.emissive.setHex(0x16a34a);
        g.roadColliders.forEach((c) => {
          c.radius = 0;
        });
        if (callbacks && callbacks.onGateUnlocked) {
          callbacks.onGateUnlocked(g.cfg);
        }
      }

      // Bariyer kolu animasyonu
      if (g.armPivot) {
        const targetAngle = g.unlocked ? 1.32 : 0;
        if (Math.abs(g.armPivot.rotation.z - targetAngle) > 0.002) {
          g.armPivot.rotation.z = THREE.MathUtils.lerp(g.armPivot.rotation.z, targetAngle, Math.min(1, dt * 4.5));
        } else {
          g.armPivot.rotation.z = targetAngle;
        }
      }
      if (g.group.visible && Math.abs(activePos.z - g.z) < 140) {
        g.beaconMat.emissiveIntensity = g.unlocked
          ? 1.8 + Math.sin(time * 4) * 0.4
          : 1.5 + Math.abs(Math.sin(time * 7)) * 1.4;
      }

      // Oyuncu kilidi açık kapıyı geçtiğinde gerçek Checkpoint kaydı al!
      if (g.unlocked && !g.saved && activePos.z <= g.z - 2.0) {
        g.saved = true;
        if (callbacks && callbacks.onCheckpointSaved) {
          callbacks.onCheckpointSaved(g.cfg);
        }
      }
    }
  }

  dispose() {
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      if (g.group && g.group.parent) {
        g.group.parent.remove(g.group);
      }
      if (g.signTexLocked) g.signTexLocked.dispose();
      if (g.signTexOpen) g.signTexOpen.dispose();
      if (g.signMat) g.signMat.dispose();
      if (g.beaconMat) g.beaconMat.dispose();
    }
    if (this._sharedGeos) {
      for (let i = 0; i < this._sharedGeos.length; i++) this._sharedGeos[i].dispose();
      this._sharedGeos = [];
    }
    if (this._sharedMats) {
      for (let i = 0; i < this._sharedMats.length; i++) this._sharedMats[i].dispose();
      this._sharedMats = [];
    }
    if (this._stripeTex) {
      this._stripeTex.dispose();
      this._stripeTex = null;
    }
    this.gates = [];
  }

  /**
   * Kilitli kapıdan yan yoldan/yüksek hızla sızmayı engeller ve kullanıcıyı uyarır.
   */
  enforceLockedGate(pos, vehicle = null, cleanNpcCount = 0) {
    if (!CHECKPOINT_RESTRICTIONS_ENABLED) {
      return { blocked: false, shouldNotify: false, gate: null };
    }
    for (const g of this.gates) {
      if (g.unlocked || cleanNpcCount >= g.cfg.requiredCleanNpcs) continue;
      // Oyuncu kilitli kapı çizgisini (-Z yönünde) geçmeye çalışıyorsa nazikçe durdur
      if (pos.z < g.z + 3.2 && pos.z > g.z - 14.0) {
        pos.z = g.z + 3.4;
        if (vehicle) {
          vehicle.position.z = g.z + 3.4;
          if (vehicle.speed > 0) vehicle.speed = -2.2;
        }
        const shouldNotify = g.blockNotifyCooldown <= 0;
        if (shouldNotify) g.blockNotifyCooldown = 3.2;
        return { blocked: true, shouldNotify, gate: g.cfg };
      }
    }
    return { blocked: false, shouldNotify: false, gate: null };
  }

  getNextGateInfo(currentZ) {
    for (const g of this.gates) {
      if (currentZ > g.z - 2) {
        return {
          level: g.cfg.level,
          z: g.z,
          requiredCleanNpcs: g.cfg.requiredCleanNpcs,
          unlocked: g.unlocked,
          label: `Kontrol ${g.cfg.level}`,
        };
      }
    }
    return null;
  }
}
