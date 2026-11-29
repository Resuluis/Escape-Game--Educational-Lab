import * as THREE from 'three';
import { PlayerCharacter } from '../entities/player.js';
import { createScientistMeshParts } from '../entities/characterMeshes.js';
import { ParticleSystem } from '../systems/particles.js';
import { clearAndDisposeGroup, disposeObject3D } from '../utils/dispose.js';

const EMPTY_PERKS = new Set();

export const CABIN_BOUNDS = {
  MIN_X: -5.1,
  MAX_X: 5.1,
  MIN_Z: -4.1,
  MAX_Z: 4.7,
};

export const CABIN_EXIT_POS = new THREE.Vector3(0, 0, 4.55);
export const CABIN_EXIT_RADIUS = 1.55;
export const CABIN_SCIENTIST_POS = new THREE.Vector3(0.15, 0, -2.95);
export const CABIN_WORKBENCH_INTERACT_POS = new THREE.Vector3(0, 0, -1.1);

export const CABIN_ENV = {
  startX: 0,
  startZ: 2.35,
  startYaw: 0,
  getRoadCenterX: () => 0,
  getTerrainHeight: () => 0,
  getTerrainNormal: (_x, _z, target = new THREE.Vector3()) => target.set(0, 1, 0),
  getSurfaceInfo: () => ({ surface: 'trail', speedMult: 1, dragMult: 1, gripMult: 1, bumpiness: 0 }),
  clampBounds: (pos) => {
    let hit = false;
    if (pos.x < CABIN_BOUNDS.MIN_X) {
      pos.x = CABIN_BOUNDS.MIN_X;
      hit = true;
    } else if (pos.x > CABIN_BOUNDS.MAX_X) {
      pos.x = CABIN_BOUNDS.MAX_X;
      hit = true;
    }
    if (pos.z < CABIN_BOUNDS.MIN_Z) {
      pos.z = CABIN_BOUNDS.MIN_Z;
      hit = true;
    } else if (pos.z > CABIN_BOUNDS.MAX_Z) {
      pos.z = CABIN_BOUNDS.MAX_Z;
      hit = true;
    }
    return hit;
  },
};

/**
 * 3D Walkable Cabin Workshop & Scientist Interior Scene (`state === 'cabin'`).
 * Houses Dr. Selin Demir, lab workbench, valley expedition map, sample racks, and ceiling lighting
 * that visually evolve alongside the compound's Base Level (Lv.1 - Lv.4).
 */
export class CabinInteriorScene {
  constructor({ baseLevel = 1 } = {}) {
    this.baseLevel = baseLevel;
    this.elapsed = 0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161920);
    this.scene.fog = new THREE.Fog(0x161920, 18, 42);

    this.hemiLight = new THREE.HemisphereLight(0xfde68a, 0x292524, 0.72);
    this.scene.add(this.hemiLight);

    this.roomLight = new THREE.PointLight(0xffcf87, 2.2, 22, 1.3);
    this.roomLight.position.set(0, 3.2, -0.4);
    // Avoid 6 cubemap shadow passes/frame on PointLight inside small static interior!
    this.roomLight.castShadow = false;
    this.scene.add(this.roomLight);

    this.benchLight = new THREE.PointLight(0x38bdf8, 0.6, 12, 1.5);
    this.benchLight.position.set(0.2, 2.45, -2.1);
    this.scene.add(this.benchLight);

    this.roomGroup = new THREE.Group();
    this.roofGroup = new THREE.Group();
    this.southWallGroup = new THREE.Group();
    this.scene.add(this.roomGroup, this.roofGroup, this.southWallGroup);

    this.particles = new ParticleSystem(this.scene);
    this.colliders = [];
    this._flickerBulbs = [];
    this._serverLeds = [];
    this._exitRingMesh = null;
    this._benchRingMesh = null;
    this._vialMeshes = [];

    // 3D Scientist NPC (Dr. Selin Demir) facing +Z toward player
    this.scientist = createScientistMeshParts();
    this.scientist.group.position.copy(CABIN_SCIENTIST_POS);
    this.scene.add(this.scientist.group);

    this.player = new PlayerCharacter(this.scene, CABIN_ENV);
    this.spawnPlayerAtEntrance();

    this.rebuildStage(this.baseLevel);
  }

  _clearGroup(grp) {
    clearAndDisposeGroup(grp);
  }

  rebuildStage(level = 1) {
    const targetLv = Math.max(1, Math.min(4, Math.floor(level)));
    if (this._builtLevel === targetLv && this.roomGroup.children.length > 0) return;
    this.baseLevel = targetLv;
    this._builtLevel = targetLv;
    const lv = this.baseLevel;

    this._clearGroup(this.roomGroup);
    this._clearGroup(this.roofGroup);
    this._clearGroup(this.southWallGroup);
    this.colliders = [];
    this._flickerBulbs = [];
    this._serverLeds = [];
    this._exitRingMesh = null;
    this._benchRingMesh = null;
    this._vialMeshes = [];

    // Interior atmosphere evolves from dim warm shack to crisp bright laboratory
    const atmos = {
      1: { bg: 0x161412, hemi: 0.62, roomI: 2.0, roomCol: 0xffb35c, benchI: 0.45 },
      2: { bg: 0x1a1e24, hemi: 0.78, roomI: 2.5, roomCol: 0xffd599, benchI: 0.85 },
      3: { bg: 0x1b2530, hemi: 0.92, roomI: 3.1, roomCol: 0xf1f5f9, benchI: 1.25 },
      4: { bg: 0x1e2c3a, hemi: 1.05, roomI: 3.6, roomCol: 0xffffff, benchI: 1.65 },
    }[lv];
    this.scene.background.setHex(atmos.bg);
    this.scene.fog.color.setHex(atmos.bg);
    this.hemiLight.intensity = atmos.hemi;
    this.roomLight.intensity = atmos.roomI;
    this.roomLight.color.setHex(atmos.roomCol);
    this.benchLight.intensity = atmos.benchI;

    const mFloorWood = new THREE.MeshStandardMaterial({ color: lv === 1 ? 0x4b3626 : 0x6c4c33, roughness: 0.92, flatShading: true });
    const mFloorLab = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, flatShading: true });
    const mWall = new THREE.MeshStandardMaterial({
      color: lv === 1 ? 0x573d2a : lv === 2 ? 0x715137 : lv === 3 ? 0x4b5563 : 0x64748b,
      roughness: 0.88,
      flatShading: true,
    });
    const mBeam = new THREE.MeshStandardMaterial({ color: lv >= 3 ? 0x1e293b : 0x3b2616, roughness: 0.85, flatShading: true });
    const mDeskWood = new THREE.MeshStandardMaterial({ color: lv >= 3 ? 0x334155 : 0x7c5333, roughness: 0.78, flatShading: true });
    const mSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.5, flatShading: true });
    const mDarkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.35, flatShading: true });
    const mPaper = new THREE.MeshStandardMaterial({ color: 0xf4efe3, roughness: 0.9, flatShading: true });
    const mCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.35, flatShading: true });
    const mEmerald = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 1.25, flatShading: true });
    const mAmber = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.35, flatShading: true });
    const mRed = new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xdc2626, emissiveIntensity: 1.1, flatShading: true });
    const mRug = new THREE.MeshStandardMaterial({ color: lv >= 3 ? 0x1e3a5f : 0x7c2d12, roughness: 0.95, flatShading: true });
    const mWoodCrate = new THREE.MeshStandardMaterial({ color: 0x9c6e3d, roughness: 0.9, flatShading: true });
    const mLed = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 1.5, flatShading: true });

    // 1. Floorboards + Lab rug/tile upgrade
    const floor = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.24, 10.6), lv >= 3 ? mFloorLab : mFloorWood);
    floor.position.set(0, -0.12, 0.2);
    floor.receiveShadow = true;
    this.roomGroup.add(floor);

    for (let x = -5; x <= 5; x += 1.25) {
      const plankSeam = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 10.4), mBeam);
      plankSeam.position.set(x, 0.008, 0.2);
      this.roomGroup.add(plankSeam);
    }

    const centerRug = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.025, 3.2), mRug);
    centerRug.position.set(0, 0.012, 0.65);
    centerRug.receiveShadow = true;
    this.roomGroup.add(centerRug);

    // 2. North, West & East Structural Walls (h = 3.55m) + Interior Posts
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.8, 3.6, 0.28), mWall);
    backWall.position.set(0, 1.8, -4.9);
    backWall.receiveShadow = true;
    this.roomGroup.add(backWall);

    [-5.75, 5.75].forEach((wx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 10.4), mWall);
      sideWall.position.set(wx, 1.8, 0.2);
      sideWall.receiveShadow = true;
      this.roomGroup.add(sideWall);
    });

    [
      [-5.4, -4.6],
      [5.4, -4.6],
      [-5.4, 0.2],
      [5.4, 0.2],
      [-5.4, 5.0],
      [5.4, 5.0],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.65, 0.32), mBeam);
      post.position.set(px, 1.82, pz);
      this.roomGroup.add(post);
    });

    // South wall + doorway (placed in southWallGroup so 3rd-person cutaway opens view cleanly)
    const southLeft = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.6, 0.28), mWall);
    southLeft.position.set(-3.45, 1.8, 5.25);
    const southRight = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.6, 0.28), mWall);
    southRight.position.set(3.45, 1.8, 5.25);
    const southHeader = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 0.3), mWall);
    southHeader.position.set(0, 2.98, 5.25);
    this.southWallGroup.add(southLeft, southRight, southHeader);

    // Door frame + outdoor exit light threshold (visible in BOTH 1P and 3P)
    const doorFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.35, 0.34), mBeam);
    doorFrameL.position.set(-1.12, 1.18, 5.15);
    const doorFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.35, 0.34), mBeam);
    doorFrameR.position.set(1.12, 1.18, 5.15);
    const exitThreshold = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.04, 0.7),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    exitThreshold.position.set(0, 0.02, 4.95);
    this.roomGroup.add(doorFrameL, doorFrameR, exitThreshold);

    this._exitRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.28, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    this._exitRingMesh.rotation.x = -Math.PI / 2;
    this._exitRingMesh.position.set(CABIN_EXIT_POS.x, 0.03, CABIN_EXIT_POS.z);
    this.roomGroup.add(this._exitRingMesh);

    // 3. Ceiling Beams & Lighting (hidden automatically in top-down 3P cutaway, shown in 1P!)
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.22, 10.6), mBeam);
    ceiling.position.set(0, 3.65, 0.2);
    this.roofGroup.add(ceiling);

    for (let z = -3.6; z <= 3.6; z += 2.4) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.24, 0.22), mBeam);
      rafter.position.set(0, 3.45, z);
      this.roofGroup.add(rafter);
    }

    if (lv <= 2) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), mDarkSteel);
      cord.position.set(0, 3.22, -0.4);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mAmber);
      bulb.position.set(0, 2.86, -0.4);
      this.roofGroup.add(cord, bulb);
      if (lv === 1) this._flickerBulbs.push(bulb);
    } else {
      [-2.2, 2.2].forEach((lx) => {
        const ledPanel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.48), mLed);
        ledPanel.position.set(lx, 3.48, -0.4);
        this.roofGroup.add(ledPanel);
      });
    }

    // 4. Scientist Research Workbench & Valley Expedition Wall Map (Back Center)
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.96, 1.15), mDeskWood);
    desk.position.set(0, 0.48, -2.05);
    desk.castShadow = true;
    desk.receiveShadow = true;
    this.roomGroup.add(desk);
    this.colliders.push({ x: -1.1, z: -2.05, radius: 0.95 });
    this.colliders.push({ x: 0, z: -2.05, radius: 0.95 });
    this.colliders.push({ x: 1.1, z: -2.05, radius: 0.95 });
    this.colliders.push({ x: CABIN_SCIENTIST_POS.x, z: CABIN_SCIENTIST_POS.z, radius: 0.65 });

    // Glowing green/cyan interaction pad in front of Dr. Selin's desk
    this._benchRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.22, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    this._benchRingMesh.rotation.x = -Math.PI / 2;
    this._benchRingMesh.position.set(CABIN_WORKBENCH_INTERACT_POS.x, 0.03, CABIN_WORKBENCH_INTERACT_POS.z);
    this.roomGroup.add(this._benchRingMesh);

    // Desk Lab Props: Blueprint Map + Microscope + Glowing Sample Tubes + Monitor
    const blueprint = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 0.74), mPaper);
    blueprint.position.set(-0.85, 0.97, -2.0);
    blueprint.rotation.y = 0.08;
    const blueprintGrid = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.025, 0.5), mCyan);
    blueprintGrid.position.set(-0.85, 0.975, -2.0);
    blueprintGrid.rotation.y = 0.08;

    const microGroup = new THREE.Group();
    microGroup.position.set(0.35, 0.96, -1.9);
    const mBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.34), mDarkSteel);
    const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), mSteel);
    mArm.position.set(0, 0.2, 0.09);
    const mTube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.28, 8), mSteel);
    mTube.rotation.x = -0.32;
    mTube.position.set(0, 0.35, -0.02);
    microGroup.add(mBase, mArm, mTube);

    // Glowing Sample Vial Rack
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.18), mDarkSteel);
    rack.position.set(1.22, 1.0, -2.18);
    const vialMats = [mCyan, mEmerald, mAmber, mRed];
    vialMats.forEach((vm, idx) => {
      const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.24, 8), vm);
      vial.position.set(1.0 + idx * 0.145, 1.15, -2.18);
      this.roomGroup.add(vial);
      this._vialMeshes.push(vial);
    });

    // Desk Monitor (upgrades from old radio box to wide telemetry monitor at Lv.2+)
    const monBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.14), mDarkSteel);
    monBase.position.set(-1.35, 1.18, -2.35);
    monBase.rotation.y = 0.24;
    const monScreen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.04), lv >= 2 ? mCyan : mAmber);
    monScreen.position.set(-1.33, 1.19, -2.29);
    monScreen.rotation.y = 0.24;
    this.roomGroup.add(blueprint, blueprintGrid, microGroup, rack, monBase, monScreen);

    // Wall Map Board behind Dr. Selin (Valley Sectors & Extraction Pins)
    const wallMapFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.75, 0.12), mDarkSteel);
    wallMapFrame.position.set(-1.3, 2.05, -4.7);
    const wallMapPaper = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.48, 0.05), mPaper);
    wallMapPaper.position.set(-1.3, 2.05, -4.63);
    const routeLine = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.07, 0.04), mRed);
    routeLine.position.set(-1.3, 2.05, -4.59);
    routeLine.rotation.z = 0.26;
    [-0.9, 0, 0.85].forEach((px, pi) => {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 8), pi === 2 ? mEmerald : mAmber);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(-1.3 + px, 1.85 + pi * 0.22, -4.58);
      this.roomGroup.add(pin);
    });

    // Chalkboard / Research Telemetry Board on back-right wall
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.65, 0.12), mBeam);
    boardFrame.position.set(2.1, 2.05, -4.7);
    const boardSurface = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 1.42, 0.05),
      lv >= 3 ? mDarkSteel : new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.9, flatShading: true })
    );
    boardSurface.position.set(2.1, 2.05, -4.63);
    this.roomGroup.add(wallMapFrame, wallMapPaper, routeLine, boardFrame, boardSurface);
    if (lv >= 3) {
      const holoWave = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.04), mCyan);
      holoWave.position.set(2.1, 2.18, -4.59);
      const holoBar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.04), mEmerald);
      holoBar.position.set(1.8, 1.82, -4.59);
      this.roomGroup.add(holoWave, holoBar);
    }

    // 5. Left Wall: Supply Racks & Salvage Crates + Wood Stove / Climate Core
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.1, 3.0), mDeskWood);
    shelf.position.set(-4.9, 1.05, -1.6);
    shelf.castShadow = true;
    this.roomGroup.add(shelf);
    this.colliders.push({ x: -4.85, z: -2.3, radius: 0.85 });
    this.colliders.push({ x: -4.85, z: -0.9, radius: 0.85 });

    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), mWoodCrate);
    c1.position.set(-4.65, 0.3, 0.65);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.62), mAmber);
    c2.position.set(-4.65, 0.28, 1.55);
    this.roomGroup.add(c1, c2);
    this.colliders.push({ x: -4.65, z: 1.1, radius: 0.85 });

    if (lv >= 2) {
      const bioTank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.95, 12), mCyan);
      bioTank.position.set(-4.65, 1.05, -3.7);
      const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.22, 12), mDarkSteel);
      tankCap.position.set(-4.65, 2.08, -3.7);
      this.roomGroup.add(bioTank, tankCap);
      this.colliders.push({ x: -4.65, z: -3.7, radius: 0.72 });
    }

    // 6. Right Wall: Cot / Field Bed + Energy Rack / Server Unit (scales with Base Lv)
    const cotFrame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 2.5), mDarkSteel);
    cotFrame.position.set(4.65, 0.24, 1.65);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 2.3), mRug);
    mattress.position.set(4.65, 0.48, 1.65);
    this.roomGroup.add(cotFrame, mattress);
    this.colliders.push({ x: 4.65, z: 1.0, radius: 0.85 });
    this.colliders.push({ x: 4.65, z: 2.3, radius: 0.85 });

    const labBenchR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.92, 2.4), mDarkSteel);
    labBenchR.position.set(4.75, 0.46, -2.0);
    this.roomGroup.add(labBenchR);
    this.colliders.push({ x: 4.75, z: -2.6, radius: 0.8 });
    this.colliders.push({ x: 4.75, z: -1.4, radius: 0.8 });

    if (lv >= 3) {
      const server = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.25, 1.05), mDarkSteel);
      server.position.set(4.75, 1.12, -3.75);
      this.roomGroup.add(server);
      this.colliders.push({ x: 4.75, z: -3.75, radius: 0.82 });
      for (let li = 0; li < 4; li++) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.48), li % 2 === 0 ? mEmerald : mCyan);
        led.position.set(4.27, 0.7 + li * 0.42, -3.75);
        this.roomGroup.add(led);
        this._serverLeds.push(led);
      }
    }
  }

  spawnPlayerAtEntrance() {
    this.player.resetState();
    // Spawn 2.2m inside north of exit door threshold so re-exit cooldown starts cleanly clear
    this.player.spawnAt(new THREE.Vector3(0, 0, 2.35), 0);
  }

  isNearWorkbenchPrompt(pos) {
    const d = Math.hypot(pos.x - CABIN_WORKBENCH_INTERACT_POS.x, pos.z - CABIN_WORKBENCH_INTERACT_POS.z);
    return d <= 3.1;
  }

  isAtExitDoor(pos) {
    const d = Math.hypot(pos.x - CABIN_EXIT_POS.x, pos.z - CABIN_EXIT_POS.z);
    return d <= CABIN_EXIT_RADIUS;
  }

  isNearExitDoorPrompt(pos) {
    const d = Math.hypot(pos.x - CABIN_EXIT_POS.x, pos.z - CABIN_EXIT_POS.z);
    return d <= 2.6;
  }

  _tickInterior(dt, lookTargetPos = null) {
    this.elapsed += dt;

    for (let i = 0; i < this._flickerBulbs.length; i++) {
      const flick = 0.78 + Math.sin(this.elapsed * 21) * 0.2 + (Math.sin(this.elapsed * 49) > 0.84 ? -0.42 : 0);
      this._flickerBulbs[i].material.emissiveIntensity = Math.max(0.25, flick * 1.4);
      this.roomLight.intensity = Math.max(0.95, 2.0 * flick);
    }

    for (let i = 0; i < this._serverLeds.length; i++) {
      this._serverLeds[i].material.emissiveIntensity = 0.7 + Math.max(0, Math.sin(this.elapsed * 6 + i * 1.9)) * 1.1;
    }

    for (let i = 0; i < this._vialMeshes.length; i++) {
      this._vialMeshes[i].material.emissiveIntensity = 0.9 + Math.sin(this.elapsed * 3.2 + i * 1.1) * 0.4;
    }

    if (this._exitRingMesh) {
      const p = 1 + Math.sin(this.elapsed * 3.6) * 0.06;
      this._exitRingMesh.scale.set(p, p, 1);
    }
    if (this._benchRingMesh) {
      const p = 1 + Math.cos(this.elapsed * 3.0) * 0.05;
      this._benchRingMesh.scale.set(p, p, 1);
    }

    // Gentle Scientist NPC idle animation & eye contact tracking
    if (this.scientist) {
      this.scientist.torso.position.y = 0.94 + Math.sin(this.elapsed * 2.1) * 0.014;
      this.scientist.armL.rotation.x = -0.65 + Math.sin(this.elapsed * 1.8) * 0.04;
      this.scientist.armR.rotation.x = -0.35 + Math.sin(this.elapsed * 2.4) * 0.08;
      if (lookTargetPos) {
        const dx = lookTargetPos.x - CABIN_SCIENTIST_POS.x;
        const dz = lookTargetPos.z - CABIN_SCIENTIST_POS.z;
        const desiredYaw = THREE.MathUtils.clamp(Math.atan2(dx, Math.max(0.4, dz)), -0.65, 0.65);
        this.scientist.headGroup.rotation.y = THREE.MathUtils.lerp(this.scientist.headGroup.rotation.y, desiredYaw, Math.min(1, dt * 6));
      } else {
        this.scientist.headGroup.rotation.y = Math.sin(this.elapsed * 0.8) * 0.14;
      }
    }

    this.particles.update(dt);
  }

  /**
   * Free indoor walking & camera update when exploring the Cabin (`state === 'cabin'`).
   */
  updatePlayable(dt, camera, cameraRig, input) {
    this._tickInterior(dt, this.player.position);
    this.player.update(dt, input, cameraRig.mode, this.colliders, null, EMPTY_PERKS);

    const isFp = cameraRig.mode === 'fp';
    // Toggle ceiling & south-wall cutaway cleanly so 3P never collides behind ceiling
    this.roofGroup.visible = isFp;
    this.southWallGroup.visible = isFp;
    this.player.group.visible = true;
    if (this.player.headGroup) this.player.headGroup.visible = !isFp;

    if (isFp) {
      cameraRig.update(dt, {
        inVehicle: false,
        vehicle: null,
        player: this.player,
      });
    } else {
      const px = this.player.position.x;
      const pz = this.player.position.z;
      if (!this._camEye) {
        this._camEye = new THREE.Vector3();
        this._camLook = new THREE.Vector3();
      }
      this._camEye.set(px * 0.55, 6.75, Math.min(8.6, pz + 6.45));
      this._camLook.set(px * 0.72, 1.05, Math.max(-3.0, pz - 1.55));
      if (camera.fov !== 52 || camera.near !== 0.2) {
        camera.fov = 52;
        camera.near = 0.2;
        camera.updateProjectionMatrix();
      }
      camera.position.lerp(this._camEye, Math.min(1, dt * 7.5));
      camera.lookAt(this._camLook);
    }
  }

  /**
   * Focused shot on Dr. Selin & Research Workbench when Workshop Panel is open (`state === 'cabin_ui'`).
   */
  updateWorkshopMenu(dt, camera) {
    this._tickInterior(dt, null);
    this.roofGroup.visible = true;
    this.southWallGroup.visible = false;
    this.player.group.visible = false;

    const sway = Math.sin(this.elapsed * 0.45) * 0.28;
    if (!this._camEye) {
      this._camEye = new THREE.Vector3();
      this._camLook = new THREE.Vector3();
    }
    this._camEye.set(1.65 + sway, 2.25, 1.25);
    this._camLook.set(0.05, 1.38, -2.55);
    if (camera.fov !== 48 || camera.near !== 0.2) {
      camera.fov = 48;
      camera.near = 0.2;
      camera.updateProjectionMatrix();
    }
    camera.position.lerp(this._camEye, Math.min(1, dt * 6));
    camera.lookAt(this._camLook);
  }

  spawnUpgradeCelebration() {
    const origin = new THREE.Vector3(0, 1.4, -1.8);
    this.particles.spawnBurst(origin, 0x38bdf8, 16);
    this.particles.spawnBurst(origin.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xfacc15, 14);
  }

  dispose() {
    this.particles?.dispose?.();
    this.player?.dispose?.();
    disposeObject3D(this.scene);
  }
}
