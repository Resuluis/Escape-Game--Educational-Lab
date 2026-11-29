import * as THREE from 'three';
import { EscapeVehicle } from '../entities/vehicle.js';
import { PlayerCharacter } from '../entities/player.js';
import { ParticleSystem } from '../systems/particles.js';
import {
  createPineTree,
  createSpruceTree,
  createBoulder,
  createCampfire,
  createWoodenFence,
} from '../world/props.js';
import { clearAndDisposeGroup, disposeObject3D } from '../utils/dispose.js';

const EMPTY_PERKS = new Set();
const IDLE_DRIVE_INPUT = Object.freeze({
  forward: false,
  backward: false,
  left: false,
  right: false,
  sprint: false,
  drift: false,
});

export const BASE_BOUNDS = {
  MIN_X: -22,
  MAX_X: 22,
  MIN_Z: -22.5,
  MAX_Z: 19,
};

export const BASE_BAY_POS = new THREE.Vector3(4.2, 0, -2.2);
export const BASE_GARAGE_BENCH_POS = new THREE.Vector3(-0.6, 0, 0.4);
export const BASE_GARAGE_BENCH_RADIUS = 2.6;
export const BASE_CABIN_POS = new THREE.Vector3(-8.2, 0, -2.2);
export const BASE_CABIN_DOOR_POS = new THREE.Vector3(-4.8, 0, -2.2);
export const BASE_CABIN_DOOR_RADIUS = 2.55;
export const BASE_EXIT_GATE_POS = new THREE.Vector3(0, 0, -20.2);

export const BASE_ENV = {
  startX: BASE_BAY_POS.x,
  startZ: BASE_BAY_POS.z,
  startYaw: 0,
  getRoadCenterX: () => 0,
  getTerrainHeight: () => 0,
  getTerrainNormal: (_x, _z, target = new THREE.Vector3()) => target.set(0, 1, 0),
  getSurfaceInfo: () => ({ surface: 'trail', speedMult: 1, dragMult: 1, gripMult: 1, bumpiness: 0 }),
  clampBounds: (pos) => {
    let hit = false;
    if (pos.x < BASE_BOUNDS.MIN_X) {
      pos.x = BASE_BOUNDS.MIN_X;
      hit = true;
    } else if (pos.x > BASE_BOUNDS.MAX_X) {
      pos.x = BASE_BOUNDS.MAX_X;
      hit = true;
    }
    if (pos.z < BASE_BOUNDS.MIN_Z) {
      pos.z = BASE_BOUNDS.MIN_Z;
      hit = true;
    } else if (pos.z > BASE_BOUNDS.MAX_Z) {
      pos.z = BASE_BOUNDS.MAX_Z;
      hit = true;
    }
    return hit;
  },
};

/**
 * Playable 3D Base / Garage Compound Map (architecturally separated from Zombie Level maps).
 * Includes:
 * - Walkable / drivable forest courtyard with perimeter fence & expedition exit gate
 * - A cozy Base Cabin ("Kulübe & Atölye") whose open doorway opens the Base/Garage management UI
 * - An upgradeable Garage Bay (Lv.1 makeshift shack -> Lv.4 fortified fortress bay) housing the player's vehicle
 */
export class GarageBaseScene {
  constructor(options = {}) {
    this.scene = new THREE.Scene();
    this.skyColor = new THREE.Color(0x6c879e);
    this.scene.background = this.skyColor.clone();
    this.scene.fog = new THREE.Fog(0x6c879e, 34, 118);

    this.baseLevel = 1;
    this.elapsed = 0;
    this.isLockedPreview = false;
    this.colliders = [];

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b4432, 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.15);
    this.sunLight.position.set(18, 28, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 88;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Interior Garage Bay lights (placed over BASE_BAY_POS)
    this.shopMainLight = new THREE.PointLight(0xffb86c, 1.6, 24, 1.4);
    this.shopMainLight.position.set(BASE_BAY_POS.x, 5.2, BASE_BAY_POS.z);
    this.scene.add(this.shopMainLight);

    this.shopAccentLight = new THREE.PointLight(0x38bdf8, 0, 22, 1.4);
    this.shopAccentLight.position.set(BASE_BAY_POS.x - 4.5, 3.6, BASE_BAY_POS.z - 4.0);
    this.scene.add(this.shopAccentLight);

    this.cabinPorchLight = new THREE.PointLight(0xffbe55, 1.4, 14, 1.5);
    this.cabinPorchLight.position.set(BASE_CABIN_DOOR_POS.x + 0.5, 2.7, BASE_CABIN_DOOR_POS.z);
    this.scene.add(this.cabinPorchLight);

    // Static valley clearing, perimeter trees, fences, campfire, and north expedition gate
    this.backdropGroup = new THREE.Group();
    this.scene.add(this.backdropGroup);
    this._staticColliders = [];
    this._animatedFlames = [];
    this._chimneySmokePos = new THREE.Vector3(BASE_CABIN_POS.x - 1.2, 5.2, BASE_CABIN_POS.z - 1.0);
    this._smokeTimer = 0;
    this._buildCompoundBackdrop();

    // Dynamic structure group rebuilt when baseLevel changes (Cabin upgrades + Garage Bay Lv.1..4)
    this.structureGroup = new THREE.Group();
    this.scene.add(this.structureGroup);
    this._structureColliders = [];
    this._flickerBulbs = [];
    this._rotatingBeacons = [];
    this._lockRingMat = null;
    this._doorRingMesh = null;
    this._garageBenchRingMesh = null;

    // Playable Vehicle & Player inside the Base Map
    this.vehicle = new EscapeVehicle(this.scene, BASE_ENV, {
      modelId: options.modelId || 'pickup',
      upgrades: options.upgrades || {},
      paintHex: options.paintHex,
    });
    this.resetVehicleToBay();

    this.player = new PlayerCharacter(this.scene, BASE_ENV);
    this.spawnPlayerInYard();

    this.particles = new ParticleSystem(this.scene);

    this.rebuildBaseStage(options.baseLevel || 1);
  }

  _buildCompoundBackdrop() {
    const meadowGeo = new THREE.CircleGeometry(78, 32);
    meadowGeo.rotateX(-Math.PI / 2);
    const meadowMat = new THREE.MeshStandardMaterial({ color: 0x4b6334, roughness: 0.96, flatShading: true });
    const meadow = new THREE.Mesh(meadowGeo, meadowMat);
    meadow.position.y = -0.08;
    meadow.receiveShadow = true;
    this.backdropGroup.add(meadow);

    // Warm dirt courtyard connecting Cabin, Garage Bay, and Expedition Gate
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x7b674c, roughness: 0.98, flatShading: true });
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(24, 20), dirtMat);
    yard.rotation.x = -Math.PI / 2;
    yard.position.set(-1.5, -0.04, -1.0);
    yard.receiveShadow = true;
    this.backdropGroup.add(yard);

    const exitRoad = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 32), dirtMat);
    exitRoad.rotation.x = -Math.PI / 2;
    exitRoad.position.set(0, -0.045, -18);
    exitRoad.receiveShadow = true;
    this.backdropGroup.add(exitRoad);

    // Cozy courtyard campfire
    const fire = createCampfire();
    fire.position.set(-1.6, 0, 4.8);
    this.backdropGroup.add(fire);
    fire.traverse((child) => {
      if (child.isMesh && child.geometry?.type === 'ConeGeometry') {
        this._animatedFlames.push(child);
      }
    });
    this._staticColliders.push({ x: -1.6, z: 4.8, radius: 1.05 });

    // Wooden perimeter fences framing the Base compound (leaving North Expedition Gate open!)
    const fenceSegments = [
      [-16, -20.5, 0],
      [-10.5, -20.5, 0],
      [10.5, -20.5, 0],
      [16, -20.5, 0],
      [-20, -14, Math.PI / 2],
      [-20, -6, Math.PI / 2],
      [-20, 2, Math.PI / 2],
      [-20, 10, Math.PI / 2],
      [20, -14, Math.PI / 2],
      [20, -6, Math.PI / 2],
      [20, 2, Math.PI / 2],
      [20, 10, Math.PI / 2],
      [-12, 16.5, 0],
      [-4, 16.5, 0],
      [4, 16.5, 0],
      [12, 16.5, 0],
    ];
    fenceSegments.forEach(([fx, fz, ry]) => {
      const f = createWoodenFence(5.8);
      f.position.set(fx, 0, fz);
      f.rotation.y = ry;
      this.backdropGroup.add(f);
      this._staticColliders.push({ x: fx, z: fz, radius: 1.5 });
    });

    // North Expedition Exit Gate ("VADİ SEFER KAPISI")
    const gate = new THREE.Group();
    gate.position.copy(BASE_EXIT_GATE_POS);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4652, roughness: 0.7, flatShading: true });
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0xe08d22, roughness: 0.55, flatShading: true });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 1.4,
      flatShading: true,
    });
    [-4.8, 4.8].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.2, 1.1), postMat);
      pillar.position.set(px, 2.6, 0);
      pillar.castShadow = true;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), beaconMat);
      orb.position.set(px, 5.55, 0);
      gate.add(pillar, orb);
      this._staticColliders.push({ x: BASE_EXIT_GATE_POS.x + px, z: BASE_EXIT_GATE_POS.z, radius: 0.85 });
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.95, 1.2), postMat);
    beam.position.set(0, 5.1, 0);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.45, 1.28), gantryMat);
    banner.position.set(0, 5.1, 0);
    const exitPad = new THREE.Mesh(
      new THREE.PlaneGeometry(8.4, 4.2),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    );
    exitPad.rotation.x = -Math.PI / 2;
    exitPad.position.set(0, 0.02, 0.5);
    gate.add(beam, banner, exitPad);
    this.backdropGroup.add(gate);

    // Surrounding valley pine forest outside the compound fence
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      if (Math.sin(a) < -0.78 && Math.abs(Math.cos(a)) < 0.35) continue; // Keep north road clear
      const dist = 25 + (i % 4) * 5.5;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const tree = i % 3 === 0 ? createSpruceTree(0.95 + (i % 3) * 0.2, 0) : createPineTree(0.9 + (i % 4) * 0.18, 0);
      tree.position.set(x, -0.1, z);
      tree.rotation.y = i * 1.1;
      this.backdropGroup.add(tree);
    }

    [
      [-15, 11, 1.3],
      [15.5, 11, 1.1],
      [-16, -13, 1.4],
      [16, -13, 1.3],
    ].forEach(([bx, bz, r]) => {
      const rock = createBoulder(r, bx < 0);
      rock.position.set(bx, -0.15, bz);
      this.backdropGroup.add(rock);
      this._staticColliders.push({ x: bx, z: bz, radius: r * 0.85 });
    });
  }

  _clearStructure() {
    clearAndDisposeGroup(this.structureGroup);
    this._structureColliders = [];
    this._flickerBulbs = [];
    this._rotatingBeacons = [];
    this._lockRingMat = null;
    this._doorRingMesh = null;
    this._garageBenchRingMesh = null;
  }

  _syncColliders() {
    this.colliders = [...this._staticColliders, ...this._structureColliders];
  }

  rebuildBaseStage(level = 1) {
    const targetLv = Math.max(1, Math.min(4, Math.floor(level)));
    if (this._builtLevel === targetLv && this.structureGroup.children.length > 0) return;
    this.baseLevel = targetLv;
    this._builtLevel = targetLv;
    this._clearStructure();

    const g = this.structureGroup;
    const lv = this.baseLevel;

    // Shared stylized low-poly materials
    const mDirt = new THREE.MeshStandardMaterial({ color: 0x5c5346, roughness: 0.98, flatShading: true });
    const mConcreteOld = new THREE.MeshStandardMaterial({ color: 0x6f7368, roughness: 0.95, flatShading: true });
    const mConcreteClean = new THREE.MeshStandardMaterial({ color: 0x868c82, roughness: 0.88, flatShading: true });
    const mWoodOld = new THREE.MeshStandardMaterial({ color: 0x5e422c, roughness: 0.95, flatShading: true });
    const mWoodNew = new THREE.MeshStandardMaterial({ color: 0x8d5e37, roughness: 0.88, flatShading: true });
    const mRust = new THREE.MeshStandardMaterial({ color: 0x794226, roughness: 0.88, metalness: 0.25, flatShading: true });
    const mSteel = new THREE.MeshStandardMaterial({ color: 0x3b4652, roughness: 0.65, metalness: 0.45, flatShading: true });
    const mDarkSteel = new THREE.MeshStandardMaterial({ color: 0x242a31, roughness: 0.72, metalness: 0.4, flatShading: true });
    const mTarp = new THREE.MeshStandardMaterial({ color: 0x68725a, roughness: 0.92, side: THREE.DoubleSide, flatShading: true });
    const mYellow = new THREE.MeshStandardMaterial({ color: 0xe09622, roughness: 0.55, flatShading: true });
    const mRed = new THREE.MeshStandardMaterial({ color: 0xc23b2b, roughness: 0.6, flatShading: true });
    const mCyanGlow = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5, flatShading: true });
    const mWarmGlow = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.6, flatShading: true });
    const mLedWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 1.4, flatShading: true });
    const mTire = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.92, flatShading: true });
    const mSolar = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.35, metalness: 0.4, flatShading: true });
    const mSandbag = new THREE.MeshStandardMaterial({ color: 0xb89f6d, roughness: 0.95, flatShading: true });

    const stageAtmos = {
      1: { sky: 0x5c6e7e, hemi: 0.56, sun: 0.92, mainI: 1.45, mainCol: 0xffa94d, accentI: 0 },
      2: { sky: 0x7694ae, hemi: 0.74, sun: 1.2, mainI: 1.85, mainCol: 0xffd180, accentI: 0.85 },
      3: { sky: 0x87accb, hemi: 0.88, sun: 1.4, mainI: 2.2, mainCol: 0xf8fafc, accentI: 1.4 },
      4: { sky: 0x99bfe0, hemi: 0.98, sun: 1.55, mainI: 2.6, mainCol: 0xffffff, accentI: 2.0 },
    }[lv];

    this.skyColor.setHex(stageAtmos.sky);
    this.scene.background.copy(this.skyColor);
    this.scene.fog.color.copy(this.skyColor);
    this.hemiLight.intensity = stageAtmos.hemi;
    this.sunLight.intensity = stageAtmos.sun;
    this.shopMainLight.intensity = stageAtmos.mainI;
    this.shopMainLight.color.setHex(stageAtmos.mainCol);
    this.shopAccentLight.intensity = stageAtmos.accentI;

    // ------------------------------------------------------------------
    // A. ANA ÜS KULÜBESİ (Base Cabin at BASE_CABIN_POS facing +X courtyard)
    // ------------------------------------------------------------------
    const cabin = new THREE.Group();
    cabin.position.copy(BASE_CABIN_POS);
    cabin.rotation.y = Math.PI / 2; // Local +Z faces +X courtyard!

    const cabinWallMat = lv === 1 ? mWoodOld : lv === 2 ? mWoodNew : mSteel;
    const cabinRoofMat = lv >= 3 ? mDarkSteel : mRust;

    const cBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.1, 4.4), cabinWallMat);
    cBody.position.set(0, 1.55, -0.4);
    cBody.castShadow = true;
    cBody.receiveShadow = true;
    cabin.add(cBody);

    const cRoof = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.55, 5.6, 3), cabinRoofMat);
    cRoof.rotateZ(Math.PI / 2);
    cRoof.scale.set(0.75, 1.0, 1.0);
    cRoof.position.set(0, 3.75, -0.2);
    cRoof.castShadow = true;
    cabin.add(cRoof);

    // Chimney (emits cozy smoke)
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.0, 0.7), mConcreteOld);
    chimney.position.set(-1.3, 4.4, -1.0);
    chimney.castShadow = true;
    cabin.add(chimney);

    // Front wooden porch & open doorway facing courtyard (+X in world)
    const porch = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 2.0), mWoodNew);
    porch.position.set(0, 0.12, 2.4);
    porch.receiveShadow = true;
    cabin.add(porch);

    [-2.1, 2.1].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.8, 0.22), mWoodOld);
      post.position.set(px, 1.5, 3.1);
      post.castShadow = true;
      cabin.add(post);
    });

    // Warm glowing interior doorway & open door panel
    const doorway = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.25, 0.22), mWarmGlow);
    doorway.position.set(0, 1.25, 1.82);
    cabin.add(doorway);

    const openDoor = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.15, 0.12), mWoodNew);
    openDoor.position.set(-1.05, 1.22, 2.18);
    openDoor.rotation.y = -0.78;
    cabin.add(openDoor);

    // Windows on cabin front
    [-1.65, 1.65].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.14), mWarmGlow);
      win.position.set(wx, 1.75, 1.82);
      cabin.add(win);
    });

    // Overhead porch sign + warm lantern
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.16), mDarkSteel);
    signBoard.position.set(0, 2.95, 3.15);
    const signAccent = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.18), lv >= 3 ? mCyanGlow : mWarmGlow);
    signAccent.position.set(0, 2.95, 3.18);
    cabin.add(signBoard, signAccent);

    if (lv >= 2) {
      const cabinSolar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 1.8), mSolar);
      cabinSolar.position.set(0.8, 4.45, 0.2);
      cabinSolar.rotation.x = 0.28;
      cabin.add(cabinSolar);
    }

    if (lv >= 4) {
      const radioMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 6), mSteel);
      radioMast.position.set(1.9, 5.2, -1.2);
      const radioOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mCyanGlow);
      radioOrb.position.set(1.9, 7.1, -1.2);
      cabin.add(radioMast, radioOrb);
    }

    g.add(cabin);

    // Cabin collision body (behind porch doorway so player walks right up to BASE_CABIN_DOOR_POS!)
    this._structureColliders.push({ x: BASE_CABIN_POS.x - 0.6, z: BASE_CABIN_POS.z, radius: 2.5 });

    // Glowing Cabin Entry Trigger Ring on the porch step!
    this._doorRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 1.95, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    this._doorRingMesh.rotation.x = -Math.PI / 2;
    this._doorRingMesh.position.set(BASE_CABIN_DOOR_POS.x, 0.03, BASE_CABIN_DOOR_POS.z);
    g.add(this._doorRingMesh);

    // ------------------------------------------------------------------
    // B. ARAÇ GARAJI / ATÖLYE HANGARI (centered at BASE_BAY_POS, open +Z)
    // ------------------------------------------------------------------
    const bay = new THREE.Group();
    bay.position.copy(BASE_BAY_POS);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.22, 12.0),
      lv === 1 ? mDirt : lv === 2 ? mConcreteOld : mConcreteClean
    );
    pad.position.set(0, -0.11, -0.5);
    pad.receiveShadow = true;
    bay.add(pad);

    if (lv === 1) {
      [
        [-1.4, 0.01, -1.0, 3.6, 2.8, 0.06],
        [1.5, 0.01, 0.8, 3.2, 3.4, -0.09],
      ].forEach(([x, y, z, w, d, ry]) => {
        const patch = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mConcreteOld);
        patch.position.set(x, y, z);
        patch.rotation.y = ry;
        patch.receiveShadow = true;
        bay.add(patch);
      });
    } else {
      [-2.8, 2.8].forEach((sx) => {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 7.2), mYellow);
        stripe.position.set(sx, 0.01, 0);
        bay.add(stripe);
      });
    }

    // Vehicle bay ring
    const ringGeo = new THREE.RingGeometry(3.2, 3.42, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this._lockRingMat = new THREE.MeshBasicMaterial({
      color: this.isLockedPreview ? 0xd64c3b : lv >= 4 ? 0x38bdf8 : 0xe08d22,
      transparent: true,
      opacity: this.isLockedPreview ? 0.85 : lv >= 4 ? 0.72 : 0.28,
      side: THREE.DoubleSide,
    });
    const bayRing = new THREE.Mesh(ringGeo, this._lockRingMat);
    bayRing.position.set(0, 0.025, 0);
    bay.add(bayRing);

    const wallZ = -6.2;
    const sideX = 5.6;

    if (lv === 1) {
      // Derme çatma sundurma / baraka
      [
        [-5.4, wallZ, 0.05],
        [0, wallZ, -0.04],
        [5.4, wallZ, -0.05],
        [-sideX, 1.5, 0.03],
        [sideX, 1.5, -0.04],
      ].forEach(([px, pz, tilt]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.4, 0.28), mWoodOld);
        post.position.set(px, 2.2, pz);
        post.rotation.z = tilt;
        post.castShadow = true;
        bay.add(post);
        this._structureColliders.push({ x: BASE_BAY_POS.x + px, z: BASE_BAY_POS.z + pz, radius: 0.45 });
      });

      const backSheet = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 0.14), mRust);
      backSheet.position.set(-1.6, 1.3, wallZ);
      backSheet.rotation.z = 0.02;
      backSheet.castShadow = true;
      bay.add(backSheet);

      const tarp = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 8.2, 4, 2), mTarp);
      tarp.rotation.x = Math.PI / 2 + 0.12;
      tarp.position.set(0, 4.45, -1.6);
      tarp.castShadow = true;
      bay.add(tarp);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 5), mDarkSteel);
      cord.position.set(0, 4.2, -0.8);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), mWarmGlow.clone());
      bulb.position.set(0, 3.62, -0.8);
      bay.add(cord, bulb);
      this._flickerBulbs.push(bulb);

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.05, 8), mRust);
      drum.position.set(-4.3, 0.52, -4.6);
      const strayTire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 12), mTire);
      strayTire.position.set(4.3, 0.17, -4.4);
      bay.add(drum, strayTire);
    } else {
      const wallH = lv === 2 ? 4.9 : lv === 3 ? 5.6 : 6.2;
      const wallMat = lv === 2 ? mRust : mSteel;
      const pillarMat = lv >= 3 ? mDarkSteel : mWoodNew;

      [
        [-sideX, wallZ],
        [0, wallZ],
        [sideX, wallZ],
        [-sideX, 3.6],
        [sideX, 3.6],
      ].forEach(([px, pz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.38, wallH, 0.38), pillarMat);
        post.position.set(px, wallH * 0.5, pz);
        post.castShadow = true;
        bay.add(post);
        this._structureColliders.push({ x: BASE_BAY_POS.x + px, z: BASE_BAY_POS.z + pz, radius: 0.48 });
      });

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.6, wallH - 0.3, 0.24), wallMat);
      backWall.position.set(0, wallH * 0.5, wallZ);
      backWall.castShadow = true;
      bay.add(backWall);
      this._structureColliders.push({ x: BASE_BAY_POS.x - 2.6, z: BASE_BAY_POS.z + wallZ, radius: 1.8 });
      this._structureColliders.push({ x: BASE_BAY_POS.x + 2.6, z: BASE_BAY_POS.z + wallZ, radius: 1.8 });

      [-sideX, sideX].forEach((sx) => {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH - 0.3, 9.8), wallMat);
        sideWall.position.set(sx, wallH * 0.5, -1.2);
        sideWall.castShadow = true;
        bay.add(sideWall);
        this._structureColliders.push({ x: BASE_BAY_POS.x + sx, z: BASE_BAY_POS.z - 1.5, radius: 1.4 });
      });

      const roof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.26, 10.6), lv >= 3 ? mDarkSteel : mSteel);
      roof.position.set(0, wallH + 0.12, -1.1);
      roof.castShadow = true;
      bay.add(roof);

      const header = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.7, 0.42), lv >= 4 ? mYellow : mDarkSteel);
      header.position.set(0, wallH - 0.32, 3.8);
      bay.add(header);

      [-2.4, 2.4].forEach((lx) => {
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(lv >= 3 ? 2.6 : 1.0, 0.14, 0.4),
          lv >= 3 ? mLedWhite : mWarmGlow
        );
        lamp.position.set(lx, wallH - 0.1, -0.8);
        bay.add(lamp);
      });

      // Workbench & Tire Rack at back wall
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.95, 1.05), mWoodNew);
      bench.position.set(2.8, 0.48, -5.2);
      const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.42, 0.5), mRed);
      toolbox.position.set(2.2, 1.15, -5.2);
      const charger = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.35, 0.68), mSteel);
      charger.position.set(-4.3, 0.68, -4.6);
      const chargerScreen = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.08), mCyanGlow);
      chargerScreen.position.set(-4.3, 1.0, -4.23);
      bay.add(bench, toolbox, charger, chargerScreen);

      for (let t = 0; t < 3; t++) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12), mTire);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(-2.5 + t * 0.55, 1.25, -5.4);
        bay.add(tire);
      }
    }

    if (lv >= 3) {
      [-1.06, 1.06].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 6.0), mYellow);
        rail.position.set(rx, 0.03, 0);
        bay.add(rail);
      });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.45, 10), mCyanGlow);
      cyl.position.set(4.5, 0.72, -3.5);
      bay.add(cyl);

      for (let s = -1; s <= 1; s++) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 2.2), mSolar);
        panel.position.set(s * 3.6, (lv === 3 ? 5.6 : 6.2) + 0.4, -1.6);
        panel.rotation.x = 0.22;
        bay.add(panel);
      }
    }

    if (lv >= 4) {
      const gantry = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.42, 0.5), mYellow);
      gantry.position.set(0, 5.4, -0.8);
      const hoist = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.48, 0.7), mDarkSteel);
      hoist.position.set(0, 5.1, -0.8);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.38, 8), mWarmGlow);
      beacon.position.set(0, 6.55, 3.6);
      bay.add(gantry, hoist, beacon);
      this._rotatingBeacons.push(beacon);

      [-4.6, 4.6].forEach((bx) => {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.75), mSandbag);
        bag.position.set(bx, 0.25, 4.4);
        bay.add(bag);
      });
    }

    g.add(bay);

    // ------------------------------------------------------------------
    // C. ARAÇ GARAJI MODİFİYE & KİLİT TERMİNALİ (Sadece Araçlar İçin!)
    // ------------------------------------------------------------------
    const gTerm = new THREE.Group();
    gTerm.position.copy(BASE_GARAGE_BENCH_POS);
    const termPedestal = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.96, 0.72), mDarkSteel);
    termPedestal.position.y = 0.48;
    termPedestal.castShadow = true;
    const termTop = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.8), mSteel);
    termTop.position.y = 0.98;
    const termScreen = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.08), mCyanGlow);
    termScreen.position.set(0, 1.24, -0.1);
    termScreen.rotation.x = -0.35;
    const termBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.3), mRed);
    termBox.position.set(0.35, 1.12, 0.12);
    gTerm.add(termPedestal, termTop, termScreen, termBox);
    g.add(gTerm);
    this._structureColliders.push({ x: BASE_GARAGE_BENCH_POS.x, z: BASE_GARAGE_BENCH_POS.z, radius: 0.75 });

    this._garageBenchRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.35, 1.65, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    this._garageBenchRingMesh.rotation.x = -Math.PI / 2;
    this._garageBenchRingMesh.position.set(BASE_GARAGE_BENCH_POS.x, 0.03, BASE_GARAGE_BENCH_POS.z + 1.0);
    g.add(this._garageBenchRingMesh);

    this._syncColliders();
  }

  resetVehicleToBay() {
    this.vehicle.speed = 0;
    this.vehicle.velocity.set(0, 0, 0);
    this.vehicle.airY = 0;
    this.vehicle.velY = 0;
    this.vehicle.rollAngle = 0;
    this.vehicle.pitchAngle = 0;
    this.vehicle.isFlipped = false;
    this.vehicle.setPose(BASE_BAY_POS.x, BASE_BAY_POS.z, 0);
  }

  spawnPlayerInYard() {
    this.player.resetState();
    // Spawn in courtyard facing North toward Cabin (left), Garage Bay (right), and Expedition Gate (ahead)
    this.player.spawnAt(new THREE.Vector3(-1.4, 0, 3.0), 0);
  }

  placePlayerOutsideCabinDoor() {
    // Spawn clearly outside BASE_CABIN_DOOR_RADIUS (2.55m) facing +X toward courtyard & garage bay
    this.player.spawnAt(new THREE.Vector3(BASE_CABIN_DOOR_POS.x + 3.3, 0, BASE_CABIN_DOOR_POS.z), -Math.PI / 2);
  }

  isPlayerNearCabinDoor(pos) {
    const d = Math.hypot(pos.x - BASE_CABIN_DOOR_POS.x, pos.z - BASE_CABIN_DOOR_POS.z);
    return d <= BASE_CABIN_DOOR_RADIUS;
  }

  isNearCabinDoorPrompt(pos) {
    const d = Math.hypot(pos.x - BASE_CABIN_DOOR_POS.x, pos.z - BASE_CABIN_DOOR_POS.z);
    return d <= 5.2;
  }

  isNearGarageBenchPrompt(pos) {
    const d = Math.hypot(pos.x - BASE_GARAGE_BENCH_POS.x, pos.z - (BASE_GARAGE_BENCH_POS.z + 0.8));
    return d <= BASE_GARAGE_BENCH_RADIUS;
  }

  isInExitGate(pos) {
    return pos.z <= BASE_EXIT_GATE_POS.z + 1.5 && Math.abs(pos.x - BASE_EXIT_GATE_POS.x) <= 5.0;
  }

  isNearExitGatePrompt(pos) {
    const d = Math.hypot(pos.x - BASE_EXIT_GATE_POS.x, pos.z - BASE_EXIT_GATE_POS.z);
    return d <= 6.2;
  }

  setPreviewVehicle({ modelId, upgrades, paintHex, locked = false }) {
    this.isLockedPreview = Boolean(locked);
    if (modelId && this.vehicle.modelId !== modelId) {
      this.vehicle.setVehicleModel(modelId, false);
    }
    if (upgrades) {
      this.vehicle.setUpgrades(upgrades);
    }
    if (paintHex !== undefined && paintHex !== null) {
      this.vehicle.setPaintColor(paintHex);
    }
    this.resetVehicleToBay();

    if (this._lockRingMat) {
      this._lockRingMat.color.setHex(this.isLockedPreview ? 0xd64c3b : this.baseLevel >= 4 ? 0x38bdf8 : 0xe08d22);
      this._lockRingMat.opacity = this.isLockedPreview ? 0.88 : this.baseLevel >= 4 ? 0.72 : 0.28;
    }
  }

  spawnUpgradeCelebration() {
    const origin = new THREE.Vector3(BASE_BAY_POS.x, 1.6, BASE_BAY_POS.z);
    this.particles.spawnBurst(origin, 0xfacc15, 18);
    this.particles.spawnBurst(origin.clone().add(new THREE.Vector3(0, 0.8, 0)), 0x38bdf8, 14);
  }

  _tickAmbient(dt) {
    this.elapsed += dt;
    for (let i = 0; i < this._animatedFlames.length; i++) {
      this._animatedFlames[i].scale.y = 0.85 + Math.sin(this.elapsed * 11 + i) * 0.22;
      this._animatedFlames[i].rotation.y += dt * 2.5;
    }
    this._smokeTimer -= dt;
    if (this._smokeTimer <= 0) {
      this._smokeTimer = 0.55;
      this.particles.spawnSmoke(this._chimneySmokePos, false);
    }
    if (this._doorRingMesh) {
      const pulse = 1 + Math.sin(this.elapsed * 3.4) * 0.06;
      this._doorRingMesh.scale.set(pulse, pulse, 1);
    }
    if (this._garageBenchRingMesh) {
      const pulse = 1 + Math.cos(this.elapsed * 3.2) * 0.06;
      this._garageBenchRingMesh.scale.set(pulse, pulse, 1);
    }
    for (let i = 0; i < this._flickerBulbs.length; i++) {
      const flick = 0.78 + Math.sin(this.elapsed * 19) * 0.25 + (Math.sin(this.elapsed * 53) > 0.85 ? -0.45 : 0);
      this._flickerBulbs[i].material.emissiveIntensity = Math.max(0.2, flick * 1.4);
      this.shopMainLight.intensity = Math.max(0.75, 1.35 * flick);
    }
    for (let i = 0; i < this._rotatingBeacons.length; i++) {
      this._rotatingBeacons[i].rotation.y += dt * 4.5;
    }
    this.particles.update(dt);
  }

  /**
   * Free movement update when exploring the Base Compound Map (`state === 'base'`).
   */
  updatePlayable(dt, camera, cameraRig, input, inVehicle) {
    this._tickAmbient(dt);

    const driveInput = inVehicle ? input : IDLE_DRIVE_INPUT;

    this.vehicle.update(dt, driveInput, inVehicle, this.colliders, EMPTY_PERKS, 0, this.elapsed, null);
    // Keep battery topped off in safe home base yard
    this.vehicle.battery = this.vehicle.maxBattery;
    this.vehicle.hull = this.vehicle.maxHull;

    if (!inVehicle) {
      this.player.group.visible = true;
      if (this.player.headGroup) this.player.headGroup.visible = cameraRig.mode !== 'fp';
      this.player.update(dt, input, cameraRig.mode, this.colliders, this.vehicle, EMPTY_PERKS);
      if (cameraRig.mode === 'fp') {
        cameraRig.updateHeadLookFromInput(dt, input);
      }
    } else if (cameraRig.mode === 'fp') {
      cameraRig.updateHeadLookFromInput(dt, input);
    }

    cameraRig.update(dt, {
      inVehicle,
      vehicle: this.vehicle,
      player: this.player,
    });

    const focus = inVehicle ? this.vehicle.position : this.player.position;
    this.sunLight.position.set(focus.x + 18, 28, focus.z + 22);
    this.sunLight.target.position.copy(focus);
    this.sunLight.target.updateMatrixWorld();
  }

  /**
   * Menu preview camera update when inside the Kulübe Base Management Panel (`state === 'garage'`).
   */
  update(dt, camera, cameraRig, input, viewState) {
    this._tickAmbient(dt);

    const vx = this.vehicle.position.x;
    const vy = this.vehicle.position.y;
    const vz = this.vehicle.position.z;

    if (viewState.cockpitPreview) {
      cameraRig.updateHeadLookFromInput(dt, input);
      const pose = this.vehicle.getCockpitPose(cameraRig.headYaw, cameraRig.headPitch);
      if (camera.fov !== 64) {
        camera.fov = 64;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(pose.eye);
      camera.lookAt(pose.look);
    } else if (viewState.wideOverview) {
      if (camera.fov !== 52) {
        camera.fov = 52;
        camera.updateProjectionMatrix();
      }
      const sway = Math.sin(this.elapsed * 0.35) * 1.4;
      camera.position.set(8.5 + sway, 6.2, 13.5);
      camera.lookAt(-1.2, 1.8, -2.2);
    } else {
      if (viewState.turntable && !viewState.dragging) {
        viewState.orbitYaw += dt * 0.42;
      }
      if (camera.fov !== 50) {
        camera.fov = 50;
        camera.updateProjectionMatrix();
      }
      const horiz = Math.cos(viewState.orbitPitch) * viewState.orbitDist;
      const vert = Math.sin(viewState.orbitPitch) * viewState.orbitDist;
      const yaw = this.vehicle.yaw + viewState.orbitYaw;
      camera.position.set(
        vx + Math.sin(yaw) * horiz,
        vy + 1.15 + vert,
        vz + Math.cos(yaw) * horiz
      );
      camera.lookAt(vx, vy + 1.15, vz);
    }

    this.sunLight.position.set(vx + 18, 28, vz + 22);
    this.sunLight.target.position.set(vx, 0.8, vz);
    this.sunLight.target.updateMatrixWorld();
  }

  dispose() {
    this.particles?.dispose?.();
    this.player?.dispose?.();
    this.vehicle?.dispose?.();
    disposeObject3D(this.scene);
  }
}
