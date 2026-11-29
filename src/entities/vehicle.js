import * as THREE from 'three';
import { VEHICLE, VEHICLE_FIRE_ENABLED, VEHICLE_MODELS, WORLD } from '../config.js';
import {
  getRoadCenterX,
  getRoadYaw,
  getTerrainHeight,
  getTerrainNormal,
  getRampSurfaceState,
  getTerrainRampImpulse,
  getSurfaceInfo,
} from '../world/terrain.js';
import { createVehicleDriverHead, createVehiclePassengerFigure } from './characterMeshes.js';
import { disposeObject3D, markShared } from '../utils/dispose.js';

export const VEHICLE_HALF_W = 1.18;
export const VEHICLE_HALF_L = 2.68;

// Exact 2D Oriented Bounding Box vs Circle test in XZ plane
export function testCircleVsVehicleOBB(
  cx,
  cz,
  radius,
  vehiclePos,
  vehicleYaw,
  pad = 0,
  halfW = VEHICLE_HALF_W,
  halfL = VEHICLE_HALF_L
) {
  const dx = cx - vehiclePos.x;
  const dz = cz - vehiclePos.z;
  const cos = Math.cos(vehicleYaw);
  const sin = Math.sin(vehicleYaw);
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;

  const hw = halfW + pad;
  const hl = halfL + pad;

  const clampedX = THREE.MathUtils.clamp(localX, -hw, hw);
  const clampedZ = THREE.MathUtils.clamp(localZ, -hl, hl);
  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) return null;

  let lnx = 0;
  let lnz = 0;
  let penetration = 0;

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    lnx = diffX / dist;
    lnz = diffZ / dist;
    penetration = radius - dist;
  } else {
    const penLeft = localX + hw;
    const penRight = hw - localX;
    const penFront = localZ + hl;
    const penRear = hl - localZ;
    const minPen = Math.min(penLeft, penRight, penFront, penRear);
    penetration = minPen + radius;
    if (minPen === penLeft) lnx = -1;
    else if (minPen === penRight) lnx = 1;
    else if (minPen === penFront) lnz = -1;
    else lnz = 1;
  }

  const nx = lnx * cos + lnz * sin;
  const nz = -lnx * sin + lnz * cos;

  return { nx, nz, penetration, localX, localZ };
}

let _SHARED_HAZARD_TEX = null;
function getSharedHazardStripeTexture() {
  if (!_SHARED_HAZARD_TEX) {
    _SHARED_HAZARD_TEX = markShared(createHazardStripeTexture());
  }
  return _SHARED_HAZARD_TEX;
}

// Standalone 3D prop mesh for fallen/detachable vehicle parts & upgrades (ground pickup + player hand carry!)
export function createDetachedPartMesh(partKey, paintHex = 0xd97925) {
  const g = new THREE.Group();
  const makePaintMat = () => new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.48, flatShading: true });
  const makeMetalMat = () => new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.72, flatShading: true });
  const makeTireMat = () => new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.92, flatShading: true });
  const makeAlloyMat = () => new THREE.MeshStandardMaterial({ color: 0x9aa4af, roughness: 0.45, metalness: 0.4, flatShading: true });

  if (partKey.startsWith('wheel') || partKey === 'monsterWheels') {
    const r = partKey === 'monsterWheels' ? 0.72 : 0.56;
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.46, 12), makeTireMat());
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.54, r * 0.54, 0.49, 8), makeAlloyMat());
    rim.rotation.z = Math.PI / 2;
    g.add(tire, rim);
  } else if (partKey === 'snowPlow') {
    const stripeMat = new THREE.MeshStandardMaterial({ map: getSharedHazardStripeTexture(), roughness: 0.5, flatShading: true });
    const bladeGeo = new THREE.BoxGeometry(1.05, 0.64, 0.14);
    const bL = new THREE.Mesh(bladeGeo, stripeMat);
    bL.position.set(-0.46, 0.25, 0);
    bL.rotation.y = 0.26;
    const bR = new THREE.Mesh(bladeGeo, stripeMat);
    bR.position.set(0.46, 0.25, 0);
    bR.rotation.y = -0.26;
    g.add(bL, bR);
  } else if (partKey === 'hood') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 1.35), makePaintMat());
    hood.castShadow = true;
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.65), makeMetalMat());
    vent.position.y = 0.08;
    g.add(hood, vent);
  } else if (partKey === 'tailgate') {
    const gate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 0.18), makePaintMat());
    gate.castShadow = true;
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe6483d, emissive: 0x8a1c14, flatShading: true });
    const light = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.2), redMat);
    light.position.y = 0.16;
    g.add(gate, light);
  } else if (partKey === 'bumper' || partKey === 'rearBumper' || partKey === 'frontWinch') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.3, 0.34), makeMetalMat());
    bar.castShadow = true;
    const hookMat = new THREE.MeshStandardMaterial({ color: 0xd64c3b, flatShading: true });
    const hookGeo = new THREE.BoxGeometry(0.14, 0.14, 0.2);
    const hL = new THREE.Mesh(hookGeo, hookMat);
    hL.position.set(-0.55, 0, -0.18);
    const hR = new THREE.Mesh(hookGeo, hookMat);
    hR.position.set(0.55, 0, -0.18);
    g.add(bar, hL, hR);
  } else if (partKey === 'roofFuelRack') {
    const drumMat = new THREE.MeshStandardMaterial({ color: 0xd64c3b, roughness: 0.5, flatShading: true });
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.9, 12), drumMat);
    drum.rotation.x = Math.PI / 2;
    drum.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0xf59e0b, flatShading: true }));
    band.rotation.x = Math.PI / 2;
    g.add(drum, band);
  } else if (partKey === 'dualExhaust') {
    const alloyMat = makeAlloyMat();
    const pipeGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.72, 10);
    [-0.25, 0.25].forEach((px) => {
      const pipe = new THREE.Mesh(pipeGeo, alloyMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.x = px;
      g.add(pipe);
    });
  } else if (partKey === 'roofLightBar' || partKey === 'policeBeacon') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.22), makeMetalMat());
    const glowColor = partKey === 'policeBeacon' ? 0xef4444 : 0xfef08a;
    const lens = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.24), new THREE.MeshStandardMaterial({ color: glowColor, emissive: glowColor, flatShading: true }));
    lens.position.y = 0.1;
    g.add(bar, lens);
  } else if (partKey === 'rearRollCage') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 0.12), makeMetalMat());
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.24, 10), makeTireMat());
    spare.rotation.x = Math.PI / 2;
    g.add(frame, spare);
  } else {
    // doorL / doorR / armoredDoors
    const metalMat = makeMetalMat();
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.66, 1.35), partKey === 'armoredDoors' ? metalMat : makePaintMat());
    door.castShadow = true;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 1.25), metalMat);
    frame.position.y = 0.48;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.22), makeAlloyMat());
    handle.position.set(0, 0.2, 0.35);
    g.add(door, frame, handle);
  }
  return g;
}

function createHazardStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#181c20';
  for (let x = -64; x < 192; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 14, 64);
    ctx.lineTo(x + 46, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFlippedMirrorPlane(w, h) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, 1 - uv.getX(i));
  }
  uv.needsUpdate = true;
  return geo;
}

export class EscapeVehicle {
  constructor(scene, env = null, options = {}) {
    this.scene = scene;
    this.env = env;
    this.group = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);

    this.modelId = options.modelId || 'pickup';
    this.spec = VEHICLE_MODELS.find((m) => m.id === this.modelId) || VEHICLE_MODELS[0];
    this.baseSpeedMult = Number(options.baseSpeedMult) || 1.0;
    this.upgrades = {
      snowPlow: false,
      monsterWheels: false,
      armoredDoors: false,
      roofFuelRack: false,
      dualExhaust: false,
      roofLightBar: false,
      policeBeacon: false,
      rearRollCage: false,
      frontWinch: false,
      ...(options.upgrades || {}),
    };
    this.paintHex = options.paintHex !== undefined ? options.paintHex : this.spec.defaultColor;

    const startZ = env && env.startZ !== undefined ? env.startZ : WORLD.START_Z;
    const startX = env && env.startX !== undefined ? env.startX : this._getRoadCenterX(startZ);
    const startYaw = env && env.startYaw !== undefined ? env.startYaw : getRoadYaw(startZ);
    this.position = new THREE.Vector3(startX, this._getTerrainHeight(startX, startZ), startZ);
    this.velocity = new THREE.Vector3();
    this.yaw = startYaw;
    this.speed = 0;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.currentSurface = 'trail';
    this.lastSurfaceInfo = { surface: 'trail', speedMult: 1, dragMult: 1, gripMult: 1, bumpiness: 0.22 };
    this.partHealth = {
      hood: 100,
      engine: 100,
      bumper: 100,
      tailgate: 100,
      rearBumper: 100,
      doorL: 100,
      doorR: 100,
      wheelFL: 100,
      wheelFR: 100,
      wheelRL: 100,
      wheelRR: 100,
    };
    this.ambientDarkness = 0;
    this.solarEfficiency = 1.0;
    this.upgradeHealth = {
      snowPlow: 100,
      monsterWheels: 100,
      armoredDoors: 100,
      roofFuelRack: 100,
      dualExhaust: 100,
      roofLightBar: 100,
      policeBeacon: 100,
      rearRollCage: 100,
      frontWinch: 100,
    };

    const stats = this.getEffectiveStats();
    this.maxBattery = stats.maxBattery;
    this.battery = stats.maxBattery;
    this.maxHull = stats.maxHull;
    this.hull = stats.maxHull;
    this.broken = false;
    this.onFire = false;
    this.fireIntensity = 0;
    this._fireGrace = 0;
    this.pulseTimer = 0;
    this.hitFlashTimer = 0;
    this._crashSfxCooldown = 0;
    this.onTreeBreak = null;

    // Nitro & Combo System
    this.nitro = 25;
    this.nitroActive = false;
    this._wasNitroActive = false;
    this.comboCount = 0;
    this.comboTimer = 0;

    // Airborne, Stunt Rollover & Part Health System
    this.airY = 0;
    this.velY = 0;
    this.rollAngle = 0;
    this.rollVel = 0;
    this.pitchAngle = 0;
    this.pitchVel = 0;
    this.isFlipped = false;
    this.flipAnim = null;
    this.airRollPeak = 0;
    this.isDrifting = false;
    this.driftAngle = 0;
    this.isLaunching = false;
    this.isHardBraking = false;
    this.wipersOn = false;
    this.wiperAngle = 0.08;
    this.wiperClock = 0;
    this.prevGroundY = this.position.y;
    this.worldPosY = this.position.y;
    this.prevSlopeVelY = 0;
    this.lastGroundPitch = 0;
    this.lastGroundRoll = 0;
    this.airPitch = 0;
    this.airRoll = 0;
    this.airborneMode = 'none';
    this._rampCooldown = 0;
    this.doorOpenProgress = 0;

    // 4-Wheel Independent Terrain Adaptation
    this.wheelSuspensionY = [0, 0, 0, 0];
    this.wheelContactHeights = [0, 0, 0, 0];

    this.passengerRoster = [];
    this.passengerMeshes = [];
    this.passengerSlots = [];

    this._tmpNormal = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3(0, 1, 0);
    this._tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._targetQuat = new THREE.Quaternion();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this.pitchSpring = 0;
    this.rollSpring = 0;
    this._dashUpdateTimer = 0;
    this._driverVisible = true;
    this._handsVisible = true;

    // Mirror render targets (rendered only in FPS cockpit mode, staggered 1/frame for 3x faster FPS mode!)
    this._mirrorTargets = {
      center: new THREE.WebGLRenderTarget(224, 84, { depthBuffer: true }),
      left: new THREE.WebGLRenderTarget(128, 96, { depthBuffer: true }),
      right: new THREE.WebGLRenderTarget(128, 96, { depthBuffer: true }),
    };
    this._mirrorCameras = {
      center: new THREE.PerspectiveCamera(66, 224 / 84, 0.25, 95),
      left: new THREE.PerspectiveCamera(56, 128 / 96, 0.25, 85),
      right: new THREE.PerspectiveCamera(56, 128 / 96, 0.25, 85),
    };
    this._mirrorCameras.center.rotation.order = 'YXZ';
    this._mirrorCameras.left.rotation.order = 'YXZ';
    this._mirrorCameras.right.rotation.order = 'YXZ';
    this._mirrorFrameIndex = 0;
    this._mirrorPrimed = false;
    this._isFpsActive = false;
    this._lastDashKey = '';
    this._cockpitEye = new THREE.Vector3();
    this._cockpitLook = new THREE.Vector3();
    this._cockpitPose = { eye: this._cockpitEye, look: this._cockpitLook };

    // Dashboard dynamic canvas texture
    this._dashCanvas = document.createElement('canvas');
    this._dashCanvas.width = 256;
    this._dashCanvas.height = 128;
    this._dashCtx = this._dashCanvas.getContext('2d');
    this._dashTex = new THREE.CanvasTexture(this._dashCanvas);
    this._dashTex.colorSpace = THREE.SRGBColorSpace;
    this._drawDashboardTexture(0, true);

    this._hazardTex = getSharedHazardStripeTexture();
    this._persistentTextures = new Set([
      this._dashTex,
      this._hazardTex,
      this._mirrorTargets.center.texture,
      this._mirrorTargets.left.texture,
      this._mirrorTargets.right.texture,
    ]);

    this._rebuildVehicleMesh();
    this._snapToInitialSlope();
    scene.add(this.group);
  }

  _getRoadCenterX(z) {
    return this.env && this.env.getRoadCenterX ? this.env.getRoadCenterX(z) : getRoadCenterX(z);
  }

  _getTerrainHeight(x, z) {
    return this.env && this.env.getTerrainHeight ? this.env.getTerrainHeight(x, z) : getTerrainHeight(x, z);
  }

  _getTerrainNormal(x, z, target) {
    return this.env && this.env.getTerrainNormal ? this.env.getTerrainNormal(x, z, target) : getTerrainNormal(x, z, target);
  }

  _getSurfaceInfo(x, z) {
    return this.env && this.env.getSurfaceInfo ? this.env.getSurfaceInfo(x, z) : getSurfaceInfo(x, z);
  }

  // Climbable prop height support when monsterWheels is equipped
  isUpgradeActive(key) {
    return !!(this.upgrades[key] && (!this.upgradeHealth || this.upgradeHealth[key] > 0));
  }

  // Climbable prop height support when active monsterWheels is equipped
  _getWheelSupportHeight(x, z, colliders) {
    let h = this._getTerrainHeight(x, z);
    if (this.isUpgradeActive('monsterWheels') && colliders && colliders.length > 0) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c.climbable) continue;
        const dx = x - c.x;
        if (Math.abs(dx) > c.radius + 0.6) continue;
        const dz = z - c.z;
        if (Math.abs(dz) > c.radius + 0.6) continue;
        const rMax = c.radius + 0.45;
        const dSq = dx * dx + dz * dz;
        if (dSq < rMax * rMax) {
          const t = 1 - Math.sqrt(dSq) / rMax;
          const bump = (c.propHeight || 0.5) * Math.sin(t * Math.PI * 0.5);
          h = Math.max(h, this._getTerrainHeight(c.x, c.z) + bump);
        }
      }
    }
    return h;
  }

  getEffectiveStats() {
    const s = this.spec;
    const a = (k) => this.isUpgradeActive(k);
    const speedRatio = (VEHICLE.MAX_SPEED / 25.0) * (this.baseSpeedMult || 1.0);
    const accelRatio = (VEHICLE.ACCEL / 24.5) * (this.baseSpeedMult || 1.0);
    const brakeRatio = VEHICLE.BRAKE / 33.0;
    const turnRatio = VEHICLE.TURN_RATE / 2.48;

    return {
      maxSeats: s.maxSeats,
      maxSpeed: s.maxSpeed * speedRatio * (a('monsterWheels') ? 1.04 : 1.0),
      reverseSpeed: s.reverseSpeed * speedRatio,
      accel: s.accel * accelRatio * (a('frontWinch') ? 1.15 : 1.0),
      brake: s.brake * brakeRatio,
      turnRate: s.turnRate * turnRatio,
      maxHull:
        s.maxHull +
        (a('armoredDoors') ? 40 : 0) +
        (a('rearRollCage') ? 25 : 0) +
        (a('policeBeacon') ? 20 : 0),
      maxBattery: Math.round(s.maxBattery * (a('roofFuelRack') ? 1.35 : 1.0)),
      offroadMult: s.offroadMult * (a('monsterWheels') ? 1.24 : 1.0),
      mudMult: s.mudMult * (a('monsterWheels') ? 1.32 : 1.0),
      rockyMult: s.rockyMult * (a('monsterWheels') ? 1.2 : 1.0),
      ramDamageTakenMult:
        s.ramDamageTakenMult *
        (a('snowPlow') ? 0.35 : 1.0) *
        (a('armoredDoors') ? 0.65 : 1.0) *
        (a('frontWinch') ? 0.85 : 1.0),
      attackDamageTakenMult: (a('armoredDoors') ? 0.65 : 1.0) * (a('rearRollCage') ? 0.85 : 1.0),
      batteryDrainMult: a('roofFuelRack') ? 0.82 : 1.0,
      solarTrickleMult: a('roofFuelRack') ? 1.65 : 1.0,
      nitroSpeedMult: VEHICLE.NITRO_SPEED_MULT * (a('dualExhaust') ? 1.15 : 1.0),
      nitroAccelMult: VEHICLE.NITRO_ACCEL_MULT * (a('dualExhaust') ? 1.22 : 1.0),
      nitroDrainMult: a('dualExhaust') ? 0.78 : 1.0,
      nitroGainMult: a('dualExhaust') ? 1.35 : 1.0,
    };
  }

  get halfW() {
    return this.spec.halfW + (this.isUpgradeActive('monsterWheels') ? 0.12 : 0);
  }

  get halfL() {
    return (
      this.spec.halfL +
      (this.isUpgradeActive('snowPlow') ? 0.36 : 0) +
      (this.isUpgradeActive('frontWinch') ? 0.18 : 0)
    );
  }

  setVehicleModel(modelId, preservePaint = false) {
    const next = VEHICLE_MODELS.find((m) => m.id === modelId);
    if (!next) return;
    const prevMaxHull = this.maxHull || 100;
    const prevMaxBat = this.maxBattery || 100;
    const hullRatio = prevMaxHull > 0 ? this.hull / prevMaxHull : 1;
    const batRatio = prevMaxBat > 0 ? this.battery / prevMaxBat : 1;

    this.modelId = next.id;
    this.spec = next;
    if (!preservePaint) {
      this.paintHex = next.defaultColor;
    }

    const stats = this.getEffectiveStats();
    this.maxHull = stats.maxHull;
    this.maxBattery = stats.maxBattery;
    this.hull = this.broken ? 0 : Math.max(1, Math.min(this.maxHull, hullRatio * this.maxHull));
    this.battery = Math.min(this.maxBattery, Math.max(0, batRatio * this.maxBattery));

    this._rebuildVehicleMesh();
  }

  setUpgrades(partial) {
    const prevMaxHull = this.maxHull || 100;
    const prevMaxBat = this.maxBattery || 100;
    const hullRatio = prevMaxHull > 0 ? this.hull / prevMaxHull : 1;
    const batRatio = prevMaxBat > 0 ? this.battery / prevMaxBat : 1;

    Object.assign(this.upgrades, partial);

    const stats = this.getEffectiveStats();
    this.maxHull = stats.maxHull;
    this.maxBattery = stats.maxBattery;
    this.hull = this.broken ? 0 : Math.min(this.maxHull, hullRatio * this.maxHull);
    this.battery = Math.min(this.maxBattery, batRatio * this.maxBattery);

    this._rebuildVehicleMesh();
  }

  toggleUpgrade(key) {
    if (!(key in this.upgrades)) return false;
    this.setUpgrades({ [key]: !this.upgrades[key] });
    return this.upgrades[key];
  }

  setPaintColor(hex) {
    this.paintHex = hex;
    if (this.paintMat) this.paintMat.color.setHex(hex);
  }

  clearPassengers() {
    this.passengerRoster = [];
    for (let i = 0; i < this.passengerMeshes.length; i++) {
      const m = this.passengerMeshes[i];
      this.bodyPivot.remove(m);
      disposeObject3D(m, { skipTextures: this._persistentTextures });
    }
    this.passengerMeshes = [];
  }

  addPassengerVisual(coatColor, hatColor, roleKey = 'mechanic', npcId = null, phenotype = null, infectedCue = false) {
    this.passengerRoster.push({ coatColor, hatColor, roleKey, npcId, phenotype, infectedCue });
    this._mountPassengerMesh({ coatColor, hatColor, roleKey, npcId, phenotype, infectedCue }, this.passengerMeshes.length);
  }

  removePassengerVisual(npcId) {
    const prevLen = this.passengerRoster.length;
    this.passengerRoster = this.passengerRoster.filter((p) => p.npcId !== npcId);
    if (this.passengerRoster.length !== prevLen) {
      this._syncPassengersFromRoster();
    }
  }

  setPassengerSpeaking(npcId, duration = 2.8) {
    for (const pm of this.passengerMeshes) {
      if (pm.userData.npcId === npcId) {
        pm.userData.speakTimer = duration;
      }
    }
  }

  /**
   * Temiz 1. kişi telsiz/kabin sohbet kamerası: kabin duvarı veya koltuk başlıklarına çarpmadan
   * doğrudan seçili yolcunun yüzüne odaklanır ve yolcuyu ekranın sol tarafına hizalar!
   */
  getCockpitPassengerLookPose(npcId = null, phase = 'talk') {
    const L = this.layout;
    this.group.updateMatrixWorld(true);
    let targetMesh = this.passengerMeshes.find((pm) => pm.userData.npcId === npcId) || this.passengerMeshes[0];
    if (!targetMesh) {
      const localEye = new THREE.Vector3(L.driverX, L.floorY + 0.98, L.seatZ + 0.04);
      const localLook = new THREE.Vector3(-L.driverX, L.floorY + 0.94, L.seatZ - 0.1);
      return {
        eye: localEye.applyMatrix4(this.bodyPivot.matrixWorld),
        look: localLook.applyMatrix4(this.bodyPivot.matrixWorld),
      };
    }

    const isDecide = phase === 'decide';
    const pLocal = targetMesh.position;
    const headLocal = new THREE.Vector3(pLocal.x, pLocal.y + 0.64, pLocal.z);
    let eyeLocal;
    let lookLocal;
    if (targetMesh.userData.inCabin) {
      // Ön koltuktaki yolcu: konuşmada tam merkezde, kararda sol üçte birde
      eyeLocal = new THREE.Vector3(L.driverX - 0.04, headLocal.y + 0.04, headLocal.z - 0.52);
      lookLocal = new THREE.Vector3(
        headLocal.x + (isDecide ? 0.16 : 0.0),
        headLocal.y + (isDecide ? -0.04 : -0.14),
        headLocal.z + (isDecide ? 0.22 : 0.04)
      );
    } else {
      // Açık kasadaki yolcu: kabin arka duvarının gerisinden engelsiz doğrudan yüze bakış!
      eyeLocal = new THREE.Vector3(pLocal.x + (isDecide ? 0.38 : 0.18), headLocal.y + 0.16, pLocal.z - 1.35);
      lookLocal = new THREE.Vector3(
        headLocal.x + (isDecide ? 0.32 : 0.0),
        headLocal.y + (isDecide ? -0.06 : -0.18),
        headLocal.z
      );
    }
    return {
      eye: eyeLocal.applyMatrix4(this.bodyPivot.matrixWorld),
      look: lookLocal.applyMatrix4(this.bodyPivot.matrixWorld),
    };
  }

  _mountPassengerMesh(entry, idx) {
    if (idx >= this.passengerSlots.length) return;
    const slot = this.passengerSlots[idx];
    const { coatColor, hatColor, roleKey = 'mechanic', npcId = null, phenotype = null, infectedCue = false } = entry;

    const pGroup = createVehiclePassengerFigure(coatColor, hatColor, roleKey, phenotype, infectedCue);
    // Do NOT traverse all sub-meshes for castShadow (eyes/pupils/badges/hair add ~200 micro shadow casters);
    // torso & head inside createVehiclePassengerFigure already handle primary silhouette shadows if needed.

    const headPivot = pGroup.userData.headGroup || pGroup.children[1];

    pGroup.position.copy(slot);
    pGroup.userData = {
      baseY: slot.y,
      phase: idx * 1.4,
      head: headPivot,
      npcId,
      speakTimer: 0,
      inCabin: !!slot.userData?.inCabin,
    };
    this.bodyPivot.add(pGroup);
    this.passengerMeshes.push(pGroup);
  }

  _syncPassengersFromRoster() {
    for (let i = 0; i < this.passengerMeshes.length; i++) {
      const m = this.passengerMeshes[i];
      this.bodyPivot.remove(m);
      disposeObject3D(m, { skipTextures: this._persistentTextures });
    }
    this.passengerMeshes = [];
    for (let i = 0; i < this.passengerRoster.length; i++) {
      this._mountPassengerMesh(this.passengerRoster[i], i);
    }
  }
  setDriverVisible(visible) {
    this._driverVisible = visible;
    if (this.driverHead) this.driverHead.visible = visible;
  }

  setPassengersVisible(visible) {
    this._passengersVisible = visible;
    this.passengerMeshes.forEach((pm) => {
      pm.visible = visible;
    });
  }

  setHandsVisible(visible) {
    this._handsVisible = visible;
    if (this.driverArmL) this.driverArmL.visible = visible;
    if (this.driverArmR) this.driverArmR.visible = visible;
    if (this.handMeshL) this.handMeshL.visible = visible;
    if (this.handMeshR) this.handMeshR.visible = visible;
  }

  setDoorOpenProgress(t) {
    this.doorOpenProgress = THREE.MathUtils.clamp(t, 0, 1);
    if (this.driverDoorPivot) {
      // Hinge at front-left (-X, cabStartZ): negative Y rotation swings rear of door OUTWARD (-X)!
      this.driverDoorPivot.rotation.y = -this.doorOpenProgress * 1.05;
    }
  }

  getDoorEntryPoses() {
    const L = this.layout;
    this.group.updateMatrixWorld(true);
    const localSeatEye = new THREE.Vector3(L.driverX, L.floorY + 0.96, L.seatZ - 0.02);
    const localThresholdEye = new THREE.Vector3(-(L.cabW * 0.5 + 0.55), L.floorY + 1.02, L.seatZ + 0.05);
    const localOutsideEye = new THREE.Vector3(-(this.halfW + 1.4), L.floorY + 1.05, L.seatZ + 0.15);
    const localLookFwd = new THREE.Vector3(L.driverX, L.floorY + 0.85, L.seatZ - 12);

    return {
      insideEye: localSeatEye.applyMatrix4(this.bodyPivot.matrixWorld),
      thresholdEye: localThresholdEye.applyMatrix4(this.bodyPivot.matrixWorld),
      outsideEye: localOutsideEye.applyMatrix4(this.bodyPivot.matrixWorld),
      lookFwd: localLookFwd.applyMatrix4(this.bodyPivot.matrixWorld),
    };
  }

  _snapToInitialSlope() {
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const h = [0, 0, 0, 0];
    if (this.wheelMountCoords && this.wheelMountCoords.length === 4) {
      for (let i = 0; i < 4; i++) {
        const wc = this.wheelMountCoords[i];
        const wx = this.position.x + wc.x * cosY + wc.z * sinY;
        const wz = this.position.z - wc.x * sinY + wc.z * cosY;
        h[i] = this._getTerrainHeight(wx, wz);
      }
    } else {
      const base = this._getTerrainHeight(this.position.x, this.position.z);
      h[0] = h[1] = h[2] = h[3] = base;
    }
    const avgWheelH = (h[0] + h[1] + h[2] + h[3]) * 0.25;
    const hCenter = this._getTerrainHeight(this.position.x, this.position.z);
    const groundY = Math.max(avgWheelH, hCenter - 0.08);
    const wheelbase = Math.max(1.2, this.spec.rearZ - this.spec.frontZ);
    const trackWidth = Math.max(1.2, this.spec.trackX * 2);
    const pitch = Math.atan2((h[0] + h[1]) * 0.5 - (h[2] + h[3]) * 0.5, wheelbase);
    const roll = -Math.atan2((h[0] + h[2]) * 0.5 - (h[1] + h[3]) * 0.5, trackWidth);
    const clear = this.getRollGroundClearance(roll, pitch);
    this.position.y = groundY + clear;
    this.prevGroundY = groundY;
    this.worldPosY = groundY;
    this.prevSlopeVelY = 0;
    this.lastGroundPitch = pitch;
    this.lastGroundRoll = roll;
    this.airPitch = pitch;
    this.airRoll = roll;
    this.airborneMode = 'none';
    this.group.position.copy(this.position);
    this._tmpEuler.set(pitch, this.yaw, roll, 'YXZ');
    this.group.quaternion.setFromEuler(this._tmpEuler);
  }

  setPose(x, z, yaw = 0) {
    this.position.set(x, this._getTerrainHeight(x, z), z);
    this.yaw = yaw;
    this.speed = 0;
    this.velocity.set(0, 0, 0);
    this.steerAngle = 0;
    this.nitroActive = false;
    this.airY = 0;
    this.velY = 0;
    this.rollAngle = 0;
    this.rollVel = 0;
    this.pitchAngle = 0;
    this.pitchVel = 0;
    this.isFlipped = false;
    this.flipAnim = null;
    this.airRollPeak = 0;
    this.isDrifting = false;
    this.driftAngle = 0;
    this.isLaunching = false;
    this.isHardBraking = false;
    this._rampCooldown = 0;
    this.wheelSuspensionY = [0, 0, 0, 0];
    this._snapToInitialSlope();
  }

  flipUpright(pusherCount = 1) {
    if (this.flipAnim) return;
    if (!this.isFlipped && Math.abs(this.rollAngle) < 0.4) return;
    const crew = Math.max(1, pusherCount);
    const duration = THREE.MathUtils.clamp(2.2 - (crew - 1) * 0.24, 0.72, 2.2);
    this.setPassengersVisible(false);
    this.flipAnim = {
      startRoll: this.rollAngle || Math.PI,
      t: 0,
      duration,
      crew,
    };
    this.speed = 0;
  }

  getRollGroundClearance(rollAngle, pitchAngle = 0) {
    let roofTopY = this.layout ? this.layout.roofY + 0.14 : 2.38;
    if (this.isUpgradeActive('roofFuelRack')) roofTopY += 0.42;
    else if (this.isUpgradeActive('roofLightBar') || this.isUpgradeActive('policeBeacon')) roofTopY += 0.24;
    const hw = this.halfW * 0.96;
    const hl = this.spec.halfL * 0.78;

    const cp = Math.cos(pitchAngle);
    const sp = Math.sin(pitchAngle);
    const cr = Math.cos(rollAngle);
    const sr = Math.sin(rollAngle);

    const ryx = cp * sr;
    const ryy = cp * cr;
    const ryz = -sp;

    const minLocalY = (ryy < 0 ? ryy * roofTopY : 0) - hw * Math.abs(ryx) - hl * Math.abs(ryz);
    return Math.max(0, -minLocalY);
  }

  getRearWheelWorldPositions() {
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const out = [];
    const keys = ['wheelRL', 'wheelRR'];
    for (let k = 0; k < 2; k++) {
      if (this.partHealth[keys[k]] <= 0) continue;
      const wc = this.wheelMountCoords[k + 2];
      const wx = this.position.x + wc.x * cosY + wc.z * sinY;
      const wz = this.position.z - wc.x * sinY + wc.z * cosY;
      const wy = this._getTerrainHeight(wx, wz);
      out.push({ x: wx, y: wy, z: wz, yaw: this.yaw - this.driftAngle * 0.5 });
    }
    return out;
  }

  toggleWipers() {
    this.wipersOn = !this.wipersOn;
    return this.wipersOn;
  }

  addNitro(amount) {
    this.nitro = THREE.MathUtils.clamp(this.nitro + amount, 0, VEHICLE.MAX_NITRO);
  }

  registerZombieHit() {
    this.comboCount += 1;
    this.comboTimer = VEHICLE.COMBO_WINDOW;
    const stats = this.getEffectiveStats();
    const gain =
      (VEHICLE.NITRO_PER_HIT + Math.min(20, (this.comboCount - 1) * VEHICLE.NITRO_COMBO_STEP)) *
      stats.nitroGainMult;
    this.addNitro(gain);
    return { combo: this.comboCount, nitroGain: Math.round(gain) };
  }

  // === PART & UPGRADE DAMAGE, BENDING & DETACHMENT ===
  resetAllParts() {
    Object.keys(this.partHealth).forEach((k) => {
      this.partHealth[k] = 100;
    });
    Object.keys(this.upgradeHealth).forEach((k) => {
      this.upgradeHealth[k] = 100;
    });
    this._rebuildVehicleMesh();
    this.repair(this.maxHull);
    this._syncPartVisuals();
  }

  getAllPartStatus() {
    const list = Object.entries(this.partHealth).map(([key, hp]) => ({ key, hp, isUpgrade: false }));
    Object.keys(this.upgrades).forEach((key) => {
      if (this.upgrades[key]) {
        list.push({ key, hp: this.upgradeHealth[key], isUpgrade: true });
      }
    });
    return list;
  }

  // Only attached (0 < hp < 100) parts can be repaired directly on the car; 0% detached parts require fetching!
  getMostDamagedAttachedPart() {
    let worst = null;
    for (const item of this.getAllPartStatus()) {
      if (item.hp > 0 && item.hp < 100) {
        if (!worst || item.hp < worst.hp) worst = item;
      }
    }
    return worst;
  }

  getFirstDetachedPart() {
    return this.getAllPartStatus().find((item) => item.hp <= 0) || null;
  }

  damagePart(partKey, amount, callbacks = null) {
    const isUpgrade = partKey in this.upgradeHealth;
    const store = isUpgrade ? this.upgradeHealth : this.partHealth;
    if (!(partKey in store)) return false;
    if (isUpgrade && !this.upgrades[partKey]) return false;

    const prev = store[partKey];
    if (prev <= 0) return false;
    const next = Math.max(0, prev - amount);
    store[partKey] = next;

    if (isUpgrade && partKey === 'monsterWheels' && next <= 0) {
      this._rebuildVehicleMesh();
    } else {
      this._syncPartVisuals();
    }

    if (next <= 0 && prev > 0 && partKey !== 'engine') {
      if (callbacks && callbacks.onPartDetach) {
        this.group.updateMatrixWorld(true);
        const dropPos = this.position.clone().add(
          new THREE.Vector3((Math.random() - 0.5) * 3.0, 0.85, (Math.random() - 0.5) * 3.0)
        );
        callbacks.onPartDetach(partKey, dropPos);
      }
      return true;
    }
    return false;
  }

  repairPart(partKey, amount = 100) {
    const isUpgrade = partKey in this.upgradeHealth;
    const store = isUpgrade ? this.upgradeHealth : this.partHealth;
    if (!(partKey in store)) return;
    const wasZero = store[partKey] <= 0;
    store[partKey] = Math.min(100, store[partKey] + amount);
    if (isUpgrade && partKey === 'monsterWheels' && wasZero) {
      this._rebuildVehicleMesh();
    } else {
      this._syncPartVisuals();
    }
    this.repair(Math.max(18, Math.round(this.maxHull * 0.22)));
  }

  // Directional impact hierarchy: shielding upgrades absorb & detach FIRST before chassis parts!
  applyDirectionalCrash(zone, severity, callbacks = null) {
    const queues = {
      front: ['snowPlow', 'frontWinch', 'bumper', 'hood', 'wheelFL', 'wheelFR', 'engine'],
      rear: ['rearRollCage', 'dualExhaust', 'rearBumper', 'tailgate', 'wheelRL', 'wheelRR', 'engine'],
      left: ['armoredDoors', 'doorL', 'wheelFL', 'wheelRL', 'monsterWheels'],
      right: ['armoredDoors', 'doorR', 'wheelFR', 'wheelRR', 'monsterWheels'],
      rollover: [
        'policeBeacon',
        'roofLightBar',
        'roofFuelRack',
        'armoredDoors',
        'hood',
        'tailgate',
        'doorL',
        'doorR',
        'wheelFL',
        'wheelFR',
        'wheelRL',
        'wheelRR',
        'engine',
      ],
    };
    const list = queues[zone] || queues.front;

    const isTargetAvailable = (k) => {
      if (k in this.upgradeHealth) return this.upgrades[k] && this.upgradeHealth[k] > 0;
      return this.partHealth[k] > 0;
    };

    const primary = list.find(isTargetAvailable);
    const baseDmg = Math.round(32 + severity * 3.4);
    const hitResults = [];

    if (primary) {
      const detached = this.damagePart(primary, baseDmg, callbacks);
      hitResults.push({ key: primary, detached });
    }

    // Heavy crash splashes secondary damage to wheels/engine/bodywork in that zone
    if (severity > 9) {
      const remaining = list.filter((k) => k !== primary && isTargetAvailable(k));
      if (remaining.length > 0) {
        const sec = remaining[Math.floor(Math.random() * Math.min(3, remaining.length))];
        const secDetached = this.damagePart(sec, Math.round(baseDmg * 0.65), callbacks);
        hitResults.push({ key: sec, detached: secDetached });
      }
    }

    // Also apply hull damage so vehicle truly breaks down under repeated/heavy crashes!
    const hullDmg = 14 + severity * 1.9;
    const broke = this.takeDamage(hullDmg, false);
    if (this.partHealth.engine <= 0) {
      this.broken = true;
      this.speed = 0;
    }

    return { zone, hits: hitResults, broke };
  }

  _syncPartVisuals() {
    const pm = this.partMeshes;
    if (!pm) return;
    const ph = this.partHealth;
    const uh = this.upgradeHealth;

    if (pm.hood) {
      const hp = ph.hood;
      pm.hood.visible = hp > 0;
      if (hp > 0) {
        const dmgT = hp < 65 ? (65 - hp) / 65 : 0;
        pm.hood.rotation.x = dmgT * 0.42;
        pm.hood.rotation.z = dmgT * 0.12;
      }
    }
    if (pm.bumper) {
      const hp = ph.bumper;
      pm.bumper.visible = hp > 0;
      if (hp > 0) {
        const dmgT = hp < 65 ? (65 - hp) / 65 : 0;
        pm.bumper.rotation.z = dmgT * 0.18;
        pm.bumper.position.y = -dmgT * 0.14;
      }
    }
    if (pm.tailgate) {
      const hp = ph.tailgate;
      pm.tailgate.visible = hp > 0;
      if (hp > 0) {
        const dmgT = hp < 65 ? (65 - hp) / 65 : 0;
        pm.tailgate.rotation.x = -dmgT * 0.28;
        pm.tailgate.rotation.z = dmgT * 0.12;
      }
    }
    if (pm.rearBumper) {
      const hp = ph.rearBumper;
      pm.rearBumper.visible = hp > 0;
      if (hp > 0) {
        const dmgT = hp < 65 ? (65 - hp) / 65 : 0;
        pm.rearBumper.rotation.z = -dmgT * 0.18;
        pm.rearBumper.position.y = -dmgT * 0.14;
      }
    }
    if (pm.doorL) {
      const hp = ph.doorL;
      pm.doorL.visible = hp > 0;
      if (hp > 0) {
        const dmgT = hp < 65 ? (65 - hp) / 65 : 0;
        pm.doorL.rotation.z = dmgT * 0.12;
        pm.doorL.rotation.y = -dmgT * 0.22;
      }
    }
    if (pm.doorR) {
      const hp = ph.doorR;
      pm.doorR.visible = hp > 0;
      if (hp > 0) {
        const dmgT = hp < 65 ? (65 - hp) / 65 : 0;
        pm.doorR.rotation.z = -dmgT * 0.12;
        pm.doorR.rotation.y = dmgT * 0.22;
      }
    }

    const wheelKeys = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'];
    wheelKeys.forEach((wk, i) => {
      const wMesh = this.wheelMeshes[i];
      if (!wMesh) return;
      const hp = ph[wk];
      wMesh.visible = hp > 0;
      if (hp > 0) {
        const dmgT = hp < 60 ? (60 - hp) / 60 : 0;
        wMesh.rotation.z = (i % 2 === 0 ? 1 : -1) * dmgT * 0.26;
      }
    });

    // Sync detachable upgrade attachments (bent when < 65, hidden when <= 0)
    if (this.upgradeMeshes) {
      Object.entries(this.upgradeMeshes).forEach(([uk, grp]) => {
        if (!grp) return;
        const hp = uh[uk];
        grp.visible = hp > 0;
        if (hp > 0) {
          const dmgT = hp < 65 ? (65 - hp) / 65 : 0;
          grp.rotation.z = dmgT * 0.18;
          grp.rotation.x = dmgT * 0.12;
        }
      });
    }
    if (this.armorDoorPlates) {
      const showArmor = uh.armoredDoors > 0;
      this.armorDoorPlates.forEach((p) => {
        p.visible = showArmor;
      });
    }
  }

  _clearGroup(grp) {
    const opts = { skipTextures: this._persistentTextures };
    while (grp.children.length > 0) {
      const child = grp.children[grp.children.length - 1];
      grp.remove(child);
      disposeObject3D(child, opts);
    }
  }

  _rebuildVehicleMesh() {
    const opts = { skipTextures: this._persistentTextures };
    this._clearGroup(this.bodyPivot);
    for (let i = this.group.children.length - 1; i >= 0; i--) {
      const ch = this.group.children[i];
      if (ch !== this.bodyPivot) {
        this.group.remove(ch);
        disposeObject3D(ch, opts);
      }
    }

    this.wheelSteerPivots = [];
    this.wheelAllPivots = [];
    this.wheelMeshes = [];
    this.wheelStruts = [];
    this.exhaustFlameMeshes = [];
    this.exhaustAnchors = [];
    this.steeringWheelGroup = null;
    this.driverHead = null;
    this.driverDoorPivot = null;
    this.driverArmL = null;
    this.driverArmR = null;
    this.handMeshL = null;
    this.handMeshR = null;
    this.handAnchorL = null;
    this.handAnchorR = null;
    this.beaconRedMat = null;
    this.beaconBlueMat = null;
    this.wiperPivots = [];
    this.headLightL = null;
    this.headLightR = null;
    this.roofBeamLight = null;
    this.partMeshes = {};
    this.paintMat = new THREE.MeshStandardMaterial({
      color: this.paintHex,
      roughness: 0.44,
      metalness: 0.14,
      flatShading: true,
    });
    const claddingMat = new THREE.MeshStandardMaterial({
      color: 0x262c33,
      roughness: 0.78,
      metalness: 0.2,
      flatShading: true,
    });
    const interiorMat = new THREE.MeshStandardMaterial({
      color: 0x1d2329,
      roughness: 0.88,
      flatShading: true,
    });
    const seatMat = new THREE.MeshStandardMaterial({
      color: 0x3b332d,
      roughness: 0.85,
      flatShading: true,
    });
    const bedLinerMat = new THREE.MeshStandardMaterial({
      color: 0x1b2025,
      roughness: 0.92,
      flatShading: true,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4af,
      roughness: 0.45,
      metalness: 0.42,
      flatShading: true,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7cb0cf,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x1e3454,
      roughness: 0.32,
      metalness: 0.4,
      flatShading: true,
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffe6a8,
      emissiveIntensity: 1.15,
      flatShading: true,
    });
    const amberMarkerMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      flatShading: true,
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xe6483d,
      emissive: 0xd9382d,
      emissiveIntensity: 1.0,
      flatShading: true,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x1c2025,
      roughness: 0.92,
      flatShading: true,
    });
    const towHookMat = new THREE.MeshStandardMaterial({
      color: 0xd64c3b,
      roughness: 0.5,
      flatShading: true,
    });
    this.chargeStripMat = new THREE.MeshStandardMaterial({
      color: 0x45c4b0,
      emissive: 0x27948d,
      emissiveIntensity: 1.2,
      flatShading: true,
    });

    const mats = {
      paintMat: this.paintMat,
      claddingMat,
      interiorMat,
      seatMat,
      bedLinerMat,
      alloyMat,
      glassMat,
      solarMat,
      amberMarkerMat,
      tireMat,
      towHookMat,
    };

    const rideLift = this.isUpgradeActive('monsterWheels') ? 0.24 : 0.0;
    this.rideLift = rideLift;

    let layout;
    if (this.modelId === 'buggy') layout = this._buildBuggyBody(mats, rideLift);
    else if (this.modelId === 'suv') layout = this._buildSuvBody(mats, rideLift);
    else if (this.modelId === 'van') layout = this._buildVanBody(mats, rideLift);
    else if (this.modelId === 'armored_truck') layout = this._buildArmoredTruckBody(mats, rideLift);
    else layout = this._buildPickupBody(mats, rideLift);

    this.layout = layout;
    this.passengerSlots = layout.passengerSlots;

    // Build exposed internal engine block under hood (revealed if hood bends/detaches!)
    this._buildEngineBay(layout, mats);

    // Build shared detailed hollow cabin interior + rotating steering wheel + hands + mirrors + hinged door!
    this._buildCabinInterior(layout, mats);

    // Build the 4 terrain-adaptive wheels + visible struts + brake hubs
    this._buildWheels(mats, rideLift);

    // Build selected garage upgrade attachments
    this._buildUpgradeAttachments(layout, mats);

    this._buildRealHeadlights(layout);

    // Sync passengers, driver visibility, hands, door hinge & damage states
    this._syncPassengersFromRoster();
    this.setDriverVisible(this._driverVisible);
    this.setHandsVisible(this._handsVisible);
    this.setDoorOpenProgress(this.doorOpenProgress);
    this._syncPartVisuals();
  }

  _makeSeatSlot(x, y, z, inCabin = false) {
    const v = new THREE.Vector3(x, y, z);
    v.userData = { inCabin };
    return v;
  }

  _buildRealHeadlights(L) {
    const frontZ = (L.frontBumperZ || -2.7) + 0.12;
    const lampY = (L.floorY || 0.8) + 0.36;
    const lampX = Math.max(0.65, (L.cabW || 2.0) * 0.36);

    const makeSpot = (x, y, z, color, dist, angle) => {
      const spot = new THREE.SpotLight(color, 0, dist, angle, 0.55, 1.25);
      spot.position.set(x, y, z);
      const target = new THREE.Object3D();
      target.position.set(x * 0.75, Math.max(0, y - 1.15), z - 28);
      this.bodyPivot.add(spot, target);
      spot.target = target;
      return spot;
    };

    this.headLightL = makeSpot(-lampX, lampY, frontZ, 0xfff3d1, 76, 0.52);
    this.headLightR = makeSpot(lampX, lampY, frontZ, 0xfff3d1, 76, 0.52);
    this.roofBeamLight = this.isUpgradeActive('roofLightBar')
      ? makeSpot(0, (L.roofY || 2.2) + 0.24, (L.cabStartZ || -1.0) + 0.2, 0xe8f6ff, 112, 0.64)
      : null;
  }

  setEnvironmentTime(darkness = 0, solarEfficiency = 1.0, isDriven = true) {
    this.ambientDarkness = THREE.MathUtils.clamp(darkness, 0, 1);
    this.solarEfficiency = Math.max(0, solarEfficiency);
    const beamPower = !this.broken && isDriven && this.ambientDarkness > 0.12 ? (this.ambientDarkness - 0.12) / 0.88 : 0;
    const spotIntensity = beamPower * (this.battery <= 0.1 ? 16 : 44);
    if (this.headLightL) this.headLightL.intensity = spotIntensity;
    if (this.headLightR) this.headLightR.intensity = spotIntensity;
    if (this.roofBeamLight) {
      this.roofBeamLight.intensity = this.isUpgradeActive('roofLightBar') ? beamPower * 62 : 0;
    }
    if (this.headlightMat) {
      this.headlightMat.emissiveIntensity = isDriven ? 1.25 + this.ambientDarkness * 1.45 : 0.55;
    }
  }

  _buildEngineBay(L, m) {
    const eng = new THREE.Group();
    eng.position.set(0, L.hoodY - 0.36, L.hoodZ);
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 0.82), m.alloyMat);
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.1, 0.64),
      new THREE.MeshStandardMaterial({ color: 0xd64c3b, roughness: 0.5, flatShading: true })
    );
    cover.position.y = 0.22;
    const batteryBank = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.22), m.solarMat);
    batteryBank.position.set(0, 0.08, -0.46);
    eng.add(block, cover, batteryBank);
    this.bodyPivot.add(eng);
    this.partMeshes.engine = eng;
  }

  // === MODEL 1: KAÇIŞ-35 ELECTRIC PICKUP ===
  _buildPickupBody(m, lift) {
    const L = lift;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.26, 5.05), m.claddingMat);
    frame.position.set(0, 0.62 + L, 0.02);
    frame.castShadow = true;
    this.bodyPivot.add(frame);

    const stepGeo = new THREE.BoxGeometry(0.2, 0.09, 2.2);
    const stepL = new THREE.Mesh(stepGeo, m.claddingMat);
    stepL.position.set(-1.14, 0.56 + L, -0.35);
    const stepR = stepL.clone();
    stepR.position.x = 1.14;
    this.bodyPivot.add(stepL, stepR);

    // Lower front fender walls (stay on car if hood pops off!)
    const fenderL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 1.56), m.paintMat);
    fenderL.position.set(-0.96, 1.06 + L, -1.86);
    const fenderR = fenderL.clone();
    fenderR.position.x = 0.96;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.5, 0.12), m.claddingMat);
    grille.position.set(0, 1.12 + L, -2.64);
    const lightbar = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 0.14), this.headlightMat);
    lightbar.position.set(0, 1.34 + L, -2.65);
    const lampGeo = new THREE.BoxGeometry(0.22, 0.34, 0.14);
    const lampL = new THREE.Mesh(lampGeo, this.headlightMat);
    lampL.position.set(-0.88, 1.14 + L, -2.65);
    const lampR = lampL.clone();
    lampR.position.x = 0.88;
    this.bodyPivot.add(fenderL, fenderR, grille, lightbar, lampL, lampR);

    // Detachable / bendable Hood pivoted at rear edge near windshield!
    const hoodGroup = new THREE.Group();
    hoodGroup.position.set(0, 1.42 + L, -1.12);
    const hoodPanel = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 1.52), m.paintMat);
    hoodPanel.position.set(0, 0, -0.74);
    hoodPanel.castShadow = true;
    const hoodCrest = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 1.24), m.paintMat);
    hoodCrest.position.set(0, 0.09, -0.7);
    hoodGroup.add(hoodPanel, hoodCrest);
    this.bodyPivot.add(hoodGroup);
    this.partMeshes.hood = hoodGroup;

    // Detachable / bendable Front Bumper Group
    const bumperGroup = new THREE.Group();
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.32, 0.36), m.claddingMat);
    frontBumper.position.set(0, 0.72 + L, -2.68);
    frontBumper.castShadow = true;
    const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.4), m.alloyMat);
    skidPlate.position.set(0, 0.54 + L, -2.56);
    skidPlate.rotation.x = 0.32;
    const hookGeo = new THREE.BoxGeometry(0.14, 0.12, 0.2);
    const hookL = new THREE.Mesh(hookGeo, m.towHookMat);
    hookL.position.set(-0.56, 0.68 + L, -2.84);
    const hookR = hookL.clone();
    hookR.position.x = 0.56;
    bumperGroup.add(frontBumper, skidPlate, hookL, hookR);
    this.bodyPivot.add(bumperGroup);
    this.partMeshes.bumper = bumperGroup;

    const chargePort = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.22), this.chargeStripMat);
    chargePort.position.set(-1.08, 1.22 + L, -1.35);
    this.bodyPivot.add(chargePort);

    // Pickup bed
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.2, 2.16), m.bedLinerMat);
    bedFloor.position.set(0, 0.94 + L, 1.56);
    bedFloor.receiveShadow = true;
    const bedWallGeo = new THREE.BoxGeometry(0.18, 0.68, 2.16);
    const bedWallL = new THREE.Mesh(bedWallGeo, m.paintMat);
    bedWallL.position.set(-0.99, 1.18 + L, 1.56);
    bedWallL.castShadow = true;
    const bedWallR = bedWallL.clone();
    bedWallR.position.x = 0.99;
    const capGeo = new THREE.BoxGeometry(0.2, 0.08, 2.18);
    const capL = new THREE.Mesh(capGeo, m.claddingMat);
    capL.position.set(-0.99, 1.54 + L, 1.56);
    const capR = capL.clone();
    capR.position.x = 0.99;
    const tailgateGroup = new THREE.Group();
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.68, 0.18), m.paintMat);
    tailgate.position.set(0, 1.18 + L, 2.58);
    tailgate.castShadow = true;
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.1), this.taillightMat);
    tailBar.position.set(0, 1.38 + L, 2.67);
    tailgateGroup.add(tailgate, tailBar);
    this.partMeshes.tailgate = tailgateGroup;

    const rearBumperGroup = new THREE.Group();
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.3, 0.34), m.claddingMat);
    rearBumper.position.set(0, 0.72 + L, 2.66);
    rearBumper.castShadow = true;
    rearBumperGroup.add(rearBumper);
    this.partMeshes.rearBumper = rearBumperGroup;

    const hoopTop = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 0.1), m.claddingMat);
    hoopTop.position.set(0, 2.18 + L, 0.62);
    const hoopPostGeo = new THREE.BoxGeometry(0.1, 0.66, 0.1);
    const hpL = new THREE.Mesh(hoopPostGeo, m.claddingMat);
    hpL.position.set(-0.94, 1.86 + L, 0.62);
    const hpR = hpL.clone();
    hpR.position.x = 0.94;
    this.bodyPivot.add(bedFloor, bedWallL, bedWallR, capL, capR, tailgateGroup, rearBumperGroup, hoopTop, hpL, hpR);

    const archGeo = new THREE.BoxGeometry(0.16, 0.38, 1.22);
    [
      [-1.08, 0.98 + L, -1.68],
      [1.08, 0.98 + L, -1.68],
      [-1.08, 0.98 + L, 1.54],
      [1.08, 0.98 + L, 1.54],
    ].forEach(([ax, ay, az]) => {
      const arch = new THREE.Mesh(archGeo, m.claddingMat);
      arch.position.set(ax, ay, az);
      this.bodyPivot.add(arch);
    });

    const roofSolar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 1.14), m.solarMat);
    roofSolar.position.set(0, 2.27 + L, -0.28);
    this.bodyPivot.add(roofSolar);

    return {
      cabW: 2.12,
      cabStartZ: -1.06,
      cabEndZ: 0.46,
      floorY: 0.8 + L,
      sillY: 1.46 + L,
      roofY: 2.24 + L,
      driverX: -0.46,
      copilotX: 0.46,
      seatZ: -0.26,
      dashZ: -0.92,
      frontBumperZ: -2.76,
      rearBumperZ: 2.72,
      hoodY: 1.48 + L,
      hoodZ: -1.9,
      openDoors: false,
      passengerSlots: [
        this._makeSeatSlot(0.46, 0.98 + L, -0.26, true),
        this._makeSeatSlot(-0.56, 1.12 + L, 1.02, false),
        this._makeSeatSlot(0.56, 1.12 + L, 1.02, false),
        this._makeSeatSlot(-0.56, 1.12 + L, 1.84, false),
        this._makeSeatSlot(0.56, 1.12 + L, 1.84, false),
        this._makeSeatSlot(0.0, 1.16 + L, 1.42, false),
        this._makeSeatSlot(0.0, 1.16 + L, 2.26, false),
      ],
    };
  }

  // === MODEL 2: ÇÖL BÖCEĞİ RALLY BUGGY ===
  _buildBuggyBody(m, lift) {
    const L = lift;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 4.08), m.claddingMat);
    frame.position.set(0, 0.62 + L, 0.04);
    frame.castShadow = true;
    this.bodyPivot.add(frame);

    const hoodGroup = new THREE.Group();
    hoodGroup.position.set(0, 1.1 + L, -0.94);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 1.2), m.paintMat);
    nose.position.set(0, 0, -0.56);
    nose.rotation.x = 0.14;
    nose.castShadow = true;
    hoodGroup.add(nose);
    this.bodyPivot.add(hoodGroup);
    this.partMeshes.hood = hoodGroup;

    const bumperGroup = new THREE.Group();
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.24, 0.3), m.claddingMat);
    bumper.position.set(0, 0.68 + L, -2.14);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 0.12), m.claddingMat);
    bar.position.set(0, 0.92 + L, -2.18);
    bumperGroup.add(bumper, bar);
    [-0.48, 0.48].forEach((lx) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 8), this.headlightMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(lx, 1.02 + L, -2.14);
      bumperGroup.add(pod);
    });
    this.bodyPivot.add(bumperGroup);
    this.partMeshes.bumper = bumperGroup;

    [-0.98, 0.98].forEach((sx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.0), m.claddingMat);
      rail.position.set(sx, 0.72 + L, -0.05);
      this.bodyPivot.add(rail);
    });

    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.58, 1.32), m.paintMat);
    rearDeck.position.set(0, 1.08 + L, 1.32);
    rearDeck.castShadow = true;
    const engineVent = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.22, 0.85), m.claddingMat);
    engineVent.position.set(0, 1.4 + L, 1.36);

    const tailgateGroup = new THREE.Group();
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.08, 0.36), m.claddingMat);
    wing.position.set(0, 2.04 + L, 1.76);
    wing.rotation.x = 0.16;
    const pylonL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.16), m.claddingMat);
    pylonL.position.set(-0.68, 1.7 + L, 1.72);
    const pylonR = pylonL.clone();
    pylonR.position.x = 0.68;
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 0.12), this.taillightMat);
    tailBar.position.set(0, 1.18 + L, 2.02);
    tailgateGroup.add(wing, pylonL, pylonR, tailBar);
    this.partMeshes.tailgate = tailgateGroup;

    const rearBumperGroup = new THREE.Group();
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.26, 12), m.tireMat);
    spare.rotation.z = Math.PI / 2;
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.42 + L, 1.98);
    spare.rotation.x = -0.3;
    rearBumperGroup.add(spare);
    this.partMeshes.rearBumper = rearBumperGroup;

    const chargePort = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.2), this.chargeStripMat);
    chargePort.position.set(-0.92, 1.08 + L, -1.1);

    this.bodyPivot.add(rearDeck, engineVent, tailgateGroup, rearBumperGroup, chargePort);
    return {
      cabW: 1.88,
      cabStartZ: -0.92,
      cabEndZ: 0.64,
      floorY: 0.74 + L,
      sillY: 1.24 + L,
      roofY: 2.04 + L,
      driverX: -0.44,
      copilotX: 0.44,
      seatZ: -0.18,
      dashZ: -0.82,
      frontBumperZ: -2.22,
      rearBumperZ: 2.08,
      hoodY: 1.22 + L,
      hoodZ: -1.5,
      openDoors: true,
      passengerSlots: [
        this._makeSeatSlot(0.44, 0.9 + L, -0.18, true),
        this._makeSeatSlot(0.0, 1.1 + L, 0.56, true),
        this._makeSeatSlot(-0.46, 1.28 + L, 1.32, false),
        this._makeSeatSlot(0.46, 1.28 + L, 1.32, false),
      ],
    };
  }

  // === MODEL 3: KANYON SUV 4x4 ===
  _buildSuvBody(m, lift) {
    const L = lift;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.28, 4.74), m.claddingMat);
    frame.position.set(0, 0.64 + L, 0);
    frame.castShadow = true;

    const fenderL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.54, 1.38), m.paintMat);
    fenderL.position.set(-0.96, 1.08 + L, -1.68);
    const fenderR = fenderL.clone();
    fenderR.position.x = 0.96;

    const grille = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.5, 0.14), m.claddingMat);
    grille.position.set(0, 1.14 + L, -2.38);
    const lampGeo = new THREE.BoxGeometry(0.28, 0.24, 0.14);
    const lampL = new THREE.Mesh(lampGeo, this.headlightMat);
    lampL.position.set(-0.78, 1.22 + L, -2.39);
    const lampR = lampL.clone();
    lampR.position.x = 0.78;
    const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 0.14), this.headlightMat);
    lightStrip.position.set(0, 1.22 + L, -2.39);

    const hoodGroup = new THREE.Group();
    hoodGroup.position.set(0, 1.44 + L, -1.02);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 1.34), m.paintMat);
    hood.position.set(0, 0, -0.66);
    hood.castShadow = true;
    hoodGroup.add(hood);
    this.bodyPivot.add(hoodGroup);
    this.partMeshes.hood = hoodGroup;

    const bumperGroup = new THREE.Group();
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.34, 0.36), m.claddingMat);
    frontBumper.position.set(0, 0.72 + L, -2.44);
    frontBumper.castShadow = true;
    const hookGeo = new THREE.BoxGeometry(0.14, 0.12, 0.18);
    const hookL = new THREE.Mesh(hookGeo, m.towHookMat);
    hookL.position.set(-0.56, 0.68 + L, -2.6);
    const hookR = hookL.clone();
    hookR.position.x = 0.56;
    bumperGroup.add(frontBumper, hookL, hookR);
    this.bodyPivot.add(bumperGroup);
    this.partMeshes.bumper = bumperGroup;

    const tailgateGroup = new THREE.Group();
    const cargoLower = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.66, 1.0), m.paintMat);
    cargoLower.position.set(0, 1.14 + L, 1.82);
    cargoLower.castShadow = true;
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 0.12), this.taillightMat);
    tailL.position.set(-0.88, 1.28 + L, 2.34);
    const tailR = tailL.clone();
    tailR.position.x = 0.88;
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 12), m.tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.38 + L, 2.48);
    const spareHub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 8), m.alloyMat);
    spareHub.rotation.x = Math.PI / 2;
    spareHub.position.copy(spare.position);
    tailgateGroup.add(cargoLower, tailL, tailR, spare, spareHub);
    this.partMeshes.tailgate = tailgateGroup;

    const rearBumperGroup = new THREE.Group();
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.32, 0.34), m.claddingMat);
    rearBumper.position.set(0, 0.72 + L, 2.38);
    rearBumperGroup.add(rearBumper);
    this.partMeshes.rearBumper = rearBumperGroup;

    const archGeo = new THREE.BoxGeometry(0.18, 0.42, 1.2);
    [
      [-1.1, 1.0 + L, -1.56],
      [1.1, 1.0 + L, -1.56],
      [-1.1, 1.0 + L, 1.44],
      [1.1, 1.0 + L, 1.44],
    ].forEach(([ax, ay, az]) => {
      const arch = new THREE.Mesh(archGeo, m.claddingMat);
      arch.position.set(ax, ay, az);
      this.bodyPivot.add(arch);
    });

    const chargePort = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.2), this.chargeStripMat);
    chargePort.position.set(-1.08, 1.22 + L, -1.25);

    this.bodyPivot.add(
      frame,
      fenderL,
      fenderR,
      grille,
      lampL,
      lampR,
      lightStrip,
      tailgateGroup,
      rearBumperGroup,
      chargePort
    );
    return {
      cabW: 2.12,
      cabStartZ: -1.0,
      cabEndZ: 2.26,
      floorY: 0.82 + L,
      sillY: 1.48 + L,
      roofY: 2.28 + L,
      driverX: -0.46,
      copilotX: 0.46,
      seatZ: -0.34,
      dashZ: -0.88,
      frontBumperZ: -2.56,
      rearBumperZ: 2.48,
      hoodY: 1.5 + L,
      hoodZ: -1.72,
      openDoors: false,
      passengerSlots: [
        this._makeSeatSlot(0.46, 1.0 + L, -0.34, true),
        this._makeSeatSlot(-0.56, 1.0 + L, 0.56, true),
        this._makeSeatSlot(0.0, 1.0 + L, 0.56, true),
        this._makeSeatSlot(0.56, 1.0 + L, 0.56, true),
        this._makeSeatSlot(0.0, 1.04 + L, 1.45, true),
        this._makeSeatSlot(-0.5, 1.04 + L, 1.45, true),
      ],
    };
  }

  // === MODEL 4: TAHLİYE MİNİBÜSÜ (VAN) ===
  _buildVanBody(m, lift) {
    const L = lift;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.26, 5.42), m.claddingMat);
    frame.position.set(0, 0.62 + L, 0);
    frame.castShadow = true;

    const fenderL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.92), m.paintMat);
    fenderL.position.set(-0.98, 1.08 + L, -2.26);
    const fenderR = fenderL.clone();
    fenderR.position.x = 0.98;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.46, 0.12), m.claddingMat);
    grille.position.set(0, 1.08 + L, -2.74);
    const lampL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.14), this.headlightMat);
    lampL.position.set(-0.82, 1.18 + L, -2.75);
    const lampR = lampL.clone();
    lampR.position.x = 0.82;

    const hoodGroup = new THREE.Group();
    hoodGroup.position.set(0, 1.42 + L, -1.82);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 0.88), m.paintMat);
    nose.position.set(0, 0, -0.44);
    nose.castShadow = true;
    hoodGroup.add(nose);
    this.bodyPivot.add(hoodGroup);
    this.partMeshes.hood = hoodGroup;

    const bumperGroup = new THREE.Group();
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.3, 0.34), m.claddingMat);
    frontBumper.position.set(0, 0.7 + L, -2.78);
    bumperGroup.add(frontBumper);
    this.bodyPivot.add(bumperGroup);
    this.partMeshes.bumper = bumperGroup;

    const tailgateGroup = new THREE.Group();
    const rearLower = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.72, 0.22), m.paintMat);
    rearLower.position.set(0, 1.16 + L, 2.66);
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.48, 0.12), this.taillightMat);
    tailL.position.set(-0.94, 1.32 + L, 2.75);
    const tailR = tailL.clone();
    tailR.position.x = 0.94;
    tailgateGroup.add(rearLower, tailL, tailR);
    this.partMeshes.tailgate = tailgateGroup;

    const rearBumperGroup = new THREE.Group();
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.3, 0.32), m.claddingMat);
    rearBumper.position.set(0, 0.7 + L, 2.74);
    rearBumperGroup.add(rearBumper);
    this.partMeshes.rearBumper = rearBumperGroup;

    const chargePort = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.2), this.chargeStripMat);
    chargePort.position.set(-1.12, 1.18 + L, -1.7);

    this.bodyPivot.add(
      frame,
      fenderL,
      fenderR,
      grille,
      lampL,
      lampR,
      tailgateGroup,
      rearBumperGroup,
      chargePort
    );

    return {
      cabW: 2.2,
      cabStartZ: -1.82,
      cabEndZ: 2.66,
      floorY: 0.8 + L,
      sillY: 1.52 + L,
      roofY: 2.48 + L,
      driverX: -0.5,
      copilotX: 0.5,
      seatZ: -1.16,
      dashZ: -1.68,
      frontBumperZ: -2.86,
      rearBumperZ: 2.82,
      hoodY: 1.46 + L,
      hoodZ: -2.26,
      openDoors: false,
      passengerSlots: [
        this._makeSeatSlot(0.5, 0.98 + L, -1.16, true),
        this._makeSeatSlot(-0.56, 0.98 + L, -0.05, true),
        this._makeSeatSlot(0.0, 0.98 + L, -0.05, true),
        this._makeSeatSlot(0.56, 0.98 + L, -0.05, true),
        this._makeSeatSlot(-0.56, 0.98 + L, 1.1, true),
        this._makeSeatSlot(0.0, 0.98 + L, 1.1, true),
        this._makeSeatSlot(0.56, 0.98 + L, 1.1, true),
      ],
    };
  }

  // === MODEL 5: DEMİR KALE ZIRHLI KAMYON ===
  _buildArmoredTruckBody(m, lift) {
    const L = lift;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.34, 5.56), m.claddingMat);
    frame.position.set(0, 0.68 + L, 0);
    frame.castShadow = true;

    const fenderL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.62, 1.38), m.paintMat);
    fenderL.position.set(-1.02, 1.2 + L, -2.12);
    const fenderR = fenderL.clone();
    fenderR.position.x = 1.02;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.64, 0.16), m.claddingMat);
    grille.position.set(0, 1.24 + L, -2.82);

    const lampL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.16), this.headlightMat);
    lampL.position.set(-0.88, 1.28 + L, -2.84);
    const lampR = lampL.clone();
    lampR.position.x = 0.88;

    const hoodGroup = new THREE.Group();
    hoodGroup.position.set(0, 1.62 + L, -1.44);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.34), m.paintMat);
    hood.position.set(0, 0, -0.66);
    hood.castShadow = true;
    hoodGroup.add(hood);
    this.bodyPivot.add(hoodGroup);
    this.partMeshes.hood = hoodGroup;

    const bumperGroup = new THREE.Group();
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.4, 0.42), m.claddingMat);
    frontBumper.position.set(0, 0.78 + L, -2.88);
    frontBumper.castShadow = true;
    const bullTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.12), m.alloyMat);
    bullTop.position.set(0, 1.48 + L, -2.98);
    const bullL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 0.12), m.alloyMat);
    bullL.position.set(-0.88, 1.14 + L, -2.98);
    const bullR = bullL.clone();
    bullR.position.x = 0.88;
    bumperGroup.add(frontBumper, bullTop, bullL, bullR);
    this.bodyPivot.add(bumperGroup);
    this.partMeshes.bumper = bumperGroup;

    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.24, 2.74), m.bedLinerMat);
    bedFloor.position.set(0, 1.04 + L, 1.46);
    const wallGeo = new THREE.BoxGeometry(0.22, 0.92, 2.74);
    const wallL = new THREE.Mesh(wallGeo, m.paintMat);
    wallL.position.set(-1.12, 1.44 + L, 1.46);
    wallL.castShadow = true;
    const wallR = wallL.clone();
    wallR.position.x = 1.12;
    const armorRailL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 2.76), m.claddingMat);
    armorRailL.position.set(-1.12, 1.94 + L, 1.46);
    const armorRailR = armorRailL.clone();
    armorRailR.position.x = 1.12;

    [0.55, 1.65, 2.7].forEach((rz) => {
      const hoop = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.1, 0.1), m.claddingMat);
      hoop.position.set(0, 2.46 + L, rz);
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.1), m.claddingMat);
      pL.position.set(-1.07, 2.18 + L, rz);
      const pR = pL.clone();
      pR.position.x = 1.07;
      this.bodyPivot.add(hoop, pL, pR);
    });

    const tailgateGroup = new THREE.Group();
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.92, 0.22), m.paintMat);
    tailgate.position.set(0, 1.44 + L, 2.78);
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.14), this.taillightMat);
    tailL.position.set(-0.92, 1.44 + L, 2.9);
    const tailR = tailL.clone();
    tailR.position.x = 0.92;
    tailgateGroup.add(tailgate, tailL, tailR);
    this.partMeshes.tailgate = tailgateGroup;

    const rearBumperGroup = new THREE.Group();
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.36, 0.38), m.claddingMat);
    rearBumper.position.set(0, 0.76 + L, 2.86);
    rearBumperGroup.add(rearBumper);
    this.partMeshes.rearBumper = rearBumperGroup;

    const chargePort = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.22), this.chargeStripMat);
    chargePort.position.set(-1.16, 1.32 + L, -1.52);

    this.bodyPivot.add(
      frame,
      fenderL,
      fenderR,
      grille,
      lampL,
      lampR,
      bedFloor,
      wallL,
      wallR,
      armorRailL,
      armorRailR,
      tailgateGroup,
      rearBumperGroup,
      chargePort
    );

    return {
      cabW: 2.28,
      cabStartZ: -1.42,
      cabEndZ: 0.18,
      floorY: 0.92 + L,
      sillY: 1.66 + L,
      roofY: 2.52 + L,
      driverX: -0.5,
      copilotX: 0.5,
      seatZ: -0.64,
      dashZ: -1.28,
      frontBumperZ: -2.98,
      rearBumperZ: 2.94,
      hoodY: 1.72 + L,
      hoodZ: -2.12,
      openDoors: false,
      passengerSlots: [
        this._makeSeatSlot(0.5, 1.12 + L, -0.64, true),
        this._makeSeatSlot(-0.62, 1.24 + L, 0.72, false),
        this._makeSeatSlot(0.62, 1.24 + L, 0.72, false),
        this._makeSeatSlot(-0.62, 1.24 + L, 1.56, false),
        this._makeSeatSlot(0.62, 1.24 + L, 1.56, false),
        this._makeSeatSlot(0.0, 1.24 + L, 2.24, false),
        this._makeSeatSlot(0.0, 1.26 + L, 1.16, false),
      ],
    };
  }

  // === SHARED DETAILED HOLLOW CABIN INTERIOR + HINGED DOOR + HANDS + FIXED MIRRORS ===
  _buildCabinInterior(L, m) {
    const cabLen = L.cabEndZ - L.cabStartZ;
    const cabMidZ = (L.cabStartZ + L.cabEndZ) * 0.5;
    const halfW = L.cabW * 0.5;
    const wallH = L.sillY - L.floorY;
    const winH = L.roofY - L.sillY;
    const aZ = L.cabStartZ + 0.06;
    const bZ = L.cabEndZ - 0.06;

    // 1. Cabin floor & pedals
    const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.14, 0.12, cabLen), m.interiorMat);
    cabFloor.position.set(0, L.floorY, cabMidZ);
    cabFloor.receiveShadow = true;
    this.bodyPivot.add(cabFloor);

    const brakePedal = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), m.alloyMat);
    brakePedal.position.set(L.driverX - 0.04, L.floorY + 0.18, L.dashZ + 0.08);
    brakePedal.rotation.x = -0.35;
    const gasPedal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.04), m.alloyMat);
    gasPedal.position.set(L.driverX + 0.14, L.floorY + 0.16, L.dashZ + 0.08);
    gasPedal.rotation.x = -0.45;
    this.bodyPivot.add(brakePedal, gasPedal);

    // 2. HINGED DRIVER DOOR (Left) + RIGHT DOOR (Split cleanly for van/suv rear flank + front doors!)
    const frontDoorLen = Math.min(cabLen, 1.48);
    this.driverDoorPivot = new THREE.Group();
    this.driverDoorPivot.position.set(-halfW + 0.04, L.floorY, L.cabStartZ + 0.05);
    this.bodyPivot.add(this.driverDoorPivot);

    const doorLGroup = new THREE.Group();
    this.driverDoorPivot.add(doorLGroup);
    this.partMeshes.doorL = doorLGroup;

    const doorRGroup = new THREE.Group();
    this.bodyPivot.add(doorRGroup);
    this.partMeshes.doorR = doorRGroup;

    if (!L.openDoors) {
      // Driver door built relative to front hinge (0, 0, +z)!
      const dLOut = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallH, frontDoorLen), m.paintMat);
      dLOut.position.set(0, wallH * 0.5, frontDoorLen * 0.5);
      dLOut.castShadow = true;
      const dLIn = new THREE.Mesh(new THREE.BoxGeometry(0.06, wallH - 0.06, frontDoorLen - 0.1), m.interiorMat);
      dLIn.position.set(0.07, wallH * 0.5, frontDoorLen * 0.5);
      const dLArmrest = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.6), m.seatMat);
      dLArmrest.position.set(0.1, wallH - 0.24, frontDoorLen * 0.52);
      const dLHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.16), m.alloyMat);
      dLHandle.position.set(0.11, wallH - 0.12, frontDoorLen * 0.42);
      doorLGroup.add(dLOut, dLIn, dLArmrest, dLHandle);

      // Right passenger front door
      const dROut = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallH, frontDoorLen), m.paintMat);
      dROut.position.set(halfW - 0.04, L.floorY + wallH * 0.5, L.cabStartZ + 0.05 + frontDoorLen * 0.5);
      dROut.castShadow = true;
      const dRIn = new THREE.Mesh(new THREE.BoxGeometry(0.06, wallH - 0.06, frontDoorLen - 0.1), m.interiorMat);
      dRIn.position.set(halfW - 0.11, L.floorY + wallH * 0.5, L.cabStartZ + 0.05 + frontDoorLen * 0.5);
      const dRArmrest = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.6), m.seatMat);
      dRArmrest.position.set(halfW - 0.15, L.sillY - 0.24, L.seatZ - 0.06);
      const dRHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.16), m.alloyMat);
      dRHandle.position.set(halfW - 0.15, L.sillY - 0.12, L.seatZ - 0.18);
      doorRGroup.add(dROut, dRIn, dRArmrest, dRHandle);

      // If Van or SUV (long body), add fixed rear side lower body panels behind front doors
      if (cabLen > frontDoorLen + 0.2) {
        const rearLen = cabLen - frontDoorLen;
        const rearMidZ = L.cabStartZ + 0.05 + frontDoorLen + rearLen * 0.5;
        [-1, 1].forEach((side) => {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallH, rearLen), m.paintMat);
          panel.position.set(side * (halfW - 0.04), L.floorY + wallH * 0.5, rearMidZ);
          panel.castShadow = true;
          const trim = new THREE.Mesh(new THREE.BoxGeometry(0.06, wallH - 0.06, rearLen - 0.08), m.interiorMat);
          trim.position.set(side * (halfW - 0.11), L.floorY + wallH * 0.5, rearMidZ);
          this.bodyPivot.add(panel, trim);
        });
      }

      if (this.modelId === 'pickup' || this.modelId === 'armored_truck') {
        const rearWall = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.1, wallH, 0.14), m.paintMat);
        rearWall.position.set(0, L.floorY + wallH * 0.5, L.cabEndZ - 0.06);
        rearWall.castShadow = true;
        this.bodyPivot.add(rearWall);
      }
    } else {
      // Buggy hinged tubular safety bar on driver side
      const barL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, frontDoorLen * 0.9), m.claddingMat);
      barL.position.set(0, wallH * 0.65, frontDoorLen * 0.48);
      doorLGroup.add(barL);
    }

    // 3. Pillars, Roof, Headliner & Visors
    const pillarGeo = new THREE.BoxGeometry(0.13, winH + 0.06, 0.14);
    [-1, 1].forEach((side) => {
      const pA = new THREE.Mesh(pillarGeo, m.claddingMat);
      pA.position.set(side * (halfW - 0.08), L.sillY + winH * 0.5, aZ);
      pA.castShadow = true;
      const pB = new THREE.Mesh(pillarGeo, m.claddingMat);
      pB.position.set(side * (halfW - 0.08), L.sillY + winH * 0.5, bZ);
      pB.castShadow = true;
      this.bodyPivot.add(pA, pB);

      if (cabLen > 2.2) {
        const pMid = new THREE.Mesh(new THREE.BoxGeometry(0.11, winH + 0.04, 0.12), m.claddingMat);
        pMid.position.set(side * (halfW - 0.08), L.sillY + winH * 0.5, (aZ + bZ) * 0.5);
        this.bodyPivot.add(pMid);
      }
    });

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(L.cabW - 0.04, 0.1, cabLen + 0.04),
      L.openDoors ? m.claddingMat : m.paintMat
    );
    roof.position.set(0, L.roofY, cabMidZ);
    roof.castShadow = true;
    const headliner = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.24, 0.05, cabLen - 0.18), m.seatMat);
    headliner.position.set(0, L.roofY - 0.05, cabMidZ);
    this.bodyPivot.add(roof, headliner);

    [L.driverX, L.copilotX].forEach((vx) => {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.22), m.seatMat);
      visor.position.set(vx, L.roofY - 0.08, aZ + 0.18);
      visor.rotation.x = 0.22;
      this.bodyPivot.add(visor);
    });

    // 4. Transparent Glass
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.24, winH - 0.04, 0.04), m.glassMat);
    windshield.position.set(0, L.sillY + winH * 0.5, aZ + 0.02);
    this.bodyPivot.add(windshield);

    const wiperGeo = new THREE.BoxGeometry(0.56, 0.032, 0.032);
    wiperGeo.translate(0.28, 0, 0); // Pivot at left base so +rotation.z sweeps upward across glass!
    [-0.58, 0.06].forEach((wx) => {
      const wPivot = new THREE.Group();
      wPivot.position.set(wx, L.sillY + 0.05, aZ - 0.025);
      wPivot.rotation.z = this.wiperAngle;
      const blade = new THREE.Mesh(wiperGeo, m.claddingMat);
      wPivot.add(blade);
      this.bodyPivot.add(wPivot);
      this.wiperPivots.push(wPivot);
    });
    if (!L.openDoors) {
      [-1, 1].forEach((side) => {
        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.03, winH - 0.08, cabLen - 0.28), m.glassMat);
        sideWin.position.set(side * (halfW - 0.08), L.sillY + winH * 0.5, cabMidZ);
        this.bodyPivot.add(sideWin);
      });
      const rearWin = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.28, winH - 0.1, 0.04), m.glassMat);
      rearWin.position.set(0, L.sillY + winH * 0.5, bZ);
      this.bodyPivot.add(rearWin);
    }

    // 5. Dashboard + Gauges + GPS + Console + Glovebox
    const dashY = L.sillY - 0.06;
    const dashBody = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.26, 0.42, 0.44), m.interiorMat);
    dashBody.position.set(0, dashY - 0.12, L.dashZ);
    const dashAccent = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.3, 0.07, 0.06), m.paintMat);
    dashAccent.position.set(0, dashY - 0.02, L.dashZ + 0.21);
    this.bodyPivot.add(dashBody, dashAccent);

    const gaugeScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.2),
      new THREE.MeshBasicMaterial({ map: this._dashTex })
    );
    gaugeScreen.position.set(L.driverX, dashY + 0.01, L.dashZ + 0.23);
    this.bodyPivot.add(gaugeScreen);

    const gpsBezel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.05), m.claddingMat);
    gpsBezel.position.set(0, dashY + 0.06, L.dashZ + 0.2);
    const gpsScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.31, 0.19),
      new THREE.MeshBasicMaterial({ color: 0x1e4d4a })
    );
    gpsScreen.position.set(0, dashY + 0.06, L.dashZ + 0.228);
    const gpsPathLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.03, 0.15),
      new THREE.MeshBasicMaterial({ color: 0x38f2ff })
    );
    gpsPathLine.position.set(0, dashY + 0.06, L.dashZ + 0.23);
    this.bodyPivot.add(gpsBezel, gpsScreen, gpsPathLine);

    const glovebox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.04), m.claddingMat);
    glovebox.position.set(L.copilotX, dashY - 0.16, L.dashZ + 0.22);
    const grabBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.08), m.alloyMat);
    grabBar.position.set(L.copilotX, dashY + 0.02, L.dashZ + 0.24);
    this.bodyPivot.add(glovebox, grabBar);

    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.86), m.interiorMat);
    consoleBox.position.set(0, L.floorY + 0.2, L.seatZ - 0.18);
    const shifterStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.22, 6), m.alloyMat);
    shifterStem.position.set(0, L.floorY + 0.44, L.seatZ - 0.42);
    const shifterKnob = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.09), m.claddingMat);
    shifterKnob.position.set(0, L.floorY + 0.56, L.seatZ - 0.42);
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.05, 0.13, 8),
      new THREE.MeshStandardMaterial({ color: 0xd64c3b, flatShading: true })
    );
    mug.position.set(0.08, L.floorY + 0.42, L.seatZ - 0.16);
    this.bodyPivot.add(consoleBox, shifterStem, shifterKnob, mug);

    // 6. Steering Column + Rotating Steering Wheel + DRIVER HANDS & ARTICULATED SLEEVES!
    const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.34, 8), m.claddingMat);
    colMesh.rotation.x = Math.PI / 2 - 0.34;
    colMesh.position.set(L.driverX, dashY - 0.02, L.dashZ + 0.28);
    this.bodyPivot.add(colMesh);

    this.steeringWheelGroup = new THREE.Group();
    this.steeringWheelGroup.position.set(L.driverX, dashY + 0.04, L.dashZ + 0.41);
    this.steeringWheelGroup.rotation.x = -0.34;
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 6, 16), m.claddingMat);
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 8), m.interiorMat);
    wheelHub.rotation.x = Math.PI / 2;
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.032, 0.026), m.alloyMat);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.026), m.alloyMat);
    spokeV.position.y = -0.09;
    const topMarker = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.05, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xe08d22 })
    );
    topMarker.position.y = 0.19;

    // Driver hands gripped onto left (9 o'clock) & right (3 o'clock) rim positions!
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf4c49c, roughness: 0.72, flatShading: true });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0xe84a43, roughness: 0.72, flatShading: true });

    this.handMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.08), gloveMat);
    this.handMeshL.position.set(-0.185, 0.02, 0.025);
    this.handMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.08), gloveMat);
    this.handMeshR.position.set(0.185, 0.02, 0.025);

    this.handAnchorL = new THREE.Object3D();
    this.handAnchorL.position.set(-0.185, 0.02, 0.045);
    this.handAnchorR = new THREE.Object3D();
    this.handAnchorR.position.set(0.185, 0.02, 0.045);

    this.steeringWheelGroup.add(
      wheelRim,
      wheelHub,
      spokeH,
      spokeV,
      topMarker,
      this.handMeshL,
      this.handMeshR,
      this.handAnchorL,
      this.handAnchorR
    );
    this.bodyPivot.add(this.steeringWheelGroup);

    // Forearms connecting driver shoulders to rotating wheel hands
    const armGeo = new THREE.BoxGeometry(0.09, 0.09, 1.0);
    armGeo.translate(0, 0, -0.5); // Extends along local -Z from shoulder anchor toward target!
    this.driverArmL = new THREE.Mesh(armGeo, cuffMat);
    this.driverArmR = new THREE.Mesh(armGeo, cuffMat);
    this.driverShoulderL = new THREE.Vector3(L.driverX - 0.25, L.floorY + 0.62, L.seatZ - 0.02);
    this.driverShoulderR = new THREE.Vector3(L.driverX + 0.25, L.floorY + 0.62, L.seatZ - 0.02);
    this.bodyPivot.add(this.driverArmL, this.driverArmR);

    // 7. Front Seats (seatback positioned slightly behind eye so turning 180 never clips!)
    [L.driverX, L.copilotX].forEach((sx) => {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.54), m.seatMat);
      cushion.position.set(sx, L.floorY + 0.16, L.seatZ);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.14), m.seatMat);
      back.position.set(sx, L.floorY + 0.48, L.seatZ + 0.28);
      back.rotation.x = -0.14;
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.12), m.claddingMat);
      headrest.position.set(sx, L.floorY + 0.88, L.seatZ + 0.32);
      this.bodyPivot.add(cushion, back, headrest);
    });

    // Stylized low-poly driver head positioned for the current vehicle's cabin seat
    this.driverHead = createVehicleDriverHead();
    this.driverHead.position.set(L.driverX, L.floorY + 0.72, L.seatZ);
    this.bodyPivot.add(this.driverHead);

    // 8. LIVE WORKING MIRRORS (Fixed height on high-roof Van + downward YXZ rear pitch!)
    const mirrorY = Math.min(L.roofY - 0.16, L.sillY + 0.56);
    const stemH = Math.max(0.08, L.roofY - 0.04 - mirrorY);
    const cHousing = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.06), m.claddingMat);
    cHousing.position.set(0, mirrorY, aZ + 0.16);
    cHousing.rotation.y = -0.18;
    const cStem = new THREE.Mesh(new THREE.BoxGeometry(0.04, stemH, 0.04), m.claddingMat);
    cStem.position.set(0, mirrorY + stemH * 0.5, aZ + 0.14);
    const cGlass = new THREE.Mesh(
      createFlippedMirrorPlane(0.36, 0.11),
      new THREE.MeshBasicMaterial({ map: this._mirrorTargets.center.texture })
    );
    cGlass.position.set(0, 0, 0.034);
    cHousing.add(cGlass);
    this.bodyPivot.add(cHousing, cStem);

    // Left mirror mounted on hinged driverDoorPivot so it swings open with the door!
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.08), m.claddingMat);
    armL.position.set(-0.08, wallH + 0.06, 0.1);
    const housingL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.1), m.claddingMat);
    housingL.position.set(-0.2, wallH + 0.08, 0.12);
    housingL.rotation.y = 0.34;
    const glassL = new THREE.Mesh(
      createFlippedMirrorPlane(0.2, 0.15),
      new THREE.MeshBasicMaterial({ map: this._mirrorTargets.left.texture })
    );
    glassL.position.set(0, 0, 0.054);
    housingL.add(glassL);
    this.driverDoorPivot.add(armL, housingL);

    // Right side mirror
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.08), m.claddingMat);
    armR.position.set(halfW + 0.06, L.sillY + 0.06, aZ + 0.1);
    const housingR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.1), m.claddingMat);
    housingR.position.set(halfW + 0.18, L.sillY + 0.08, aZ + 0.12);
    housingR.rotation.y = -0.34;
    const glassR = new THREE.Mesh(
      createFlippedMirrorPlane(0.2, 0.15),
      new THREE.MeshBasicMaterial({ map: this._mirrorTargets.right.texture })
    );
    glassR.position.set(0, 0, 0.054);
    housingR.add(glassR);
    this.bodyPivot.add(armR, housingR);

    // Rearview mirror camera placed cleanly behind enclosed bodies (van/suv) or behind cab window (pickup/truck)
    const centerCamZ = this.modelId === 'van' || this.modelId === 'suv' ? L.rearBumperZ + 0.38 : L.cabEndZ + 0.18;
    const centerCamY = Math.min(L.roofY - 0.16, L.sillY + 0.44);
    this._mirrorCameras.center.position.set(0, centerCamY, centerCamZ);
    this._mirrorCameras.center.rotation.set(-0.07, Math.PI, 0);

    this._mirrorCameras.left.position.set(-(halfW + 0.26), L.sillY + 0.08, aZ + 0.26);
    this._mirrorCameras.left.rotation.set(-0.05, Math.PI - 0.16, 0);

    this._mirrorCameras.right.position.set(halfW + 0.26, L.sillY + 0.08, aZ + 0.26);
    this._mirrorCameras.right.rotation.set(-0.05, Math.PI + 0.16, 0);

    this.bodyPivot.add(
      this._mirrorCameras.center,
      this._mirrorCameras.left,
      this._mirrorCameras.right
    );
  }

  // === 4 TERRAIN-ADAPTIVE WHEELS + COILOVER STRUTS + BRAKE DISCS ===
  _buildWheels(m, lift) {
    const s = this.spec;
    const isMonster = this.isUpgradeActive('monsterWheels');
    const radius = s.wheelRadius * (isMonster ? 1.36 : 1.0);
    const width = 0.44 * (isMonster ? 1.38 : 1.0);
    this.currentWheelRadius = radius;
    this.baseWheelY = radius;

    const wheelCoords = [
      { x: -s.trackX - (isMonster ? 0.1 : 0), y: radius, z: s.frontZ, front: true },
      { x: s.trackX + (isMonster ? 0.1 : 0), y: radius, z: s.frontZ, front: true },
      { x: -s.trackX - (isMonster ? 0.1 : 0), y: radius, z: s.rearZ, front: false },
      { x: s.trackX + (isMonster ? 0.1 : 0), y: radius, z: s.rearZ, front: false },
    ];
    this.wheelMountCoords = wheelCoords;

    const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 14);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.03, 8);
    rimGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.06, 6);
    hubGeo.rotateZ(Math.PI / 2);
    const discGeo = new THREE.CylinderGeometry(radius * 0.34, radius * 0.34, 0.08, 10);
    discGeo.rotateZ(Math.PI / 2);

    const lugMat = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.95, flatShading: true });
    const coilMat = new THREE.MeshStandardMaterial({
      color: isMonster ? 0xe08d22 : 0x64748b,
      roughness: 0.45,
      flatShading: true,
    });

    const wPartKeys = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'];

    wheelCoords.forEach((wc, idx) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wc.x, wc.y, wc.z);

      // Brake disc remains visible if tire gets knocked off!
      const brakeDisc = new THREE.Mesh(discGeo, m.alloyMat);
      brakeDisc.position.x = wc.x < 0 ? 0.12 : -0.12;
      steerPivot.add(brakeDisc);

      const wheelGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, m.tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, m.alloyMat);
      const hub = new THREE.Mesh(hubGeo, m.claddingMat);
      wheelGroup.add(tire, rim, hub);

      const lugCount = isMonster ? 10 : 6;
      const lugGeo = new THREE.BoxGeometry(width * 0.92, 0.06 * (isMonster ? 1.5 : 0.8), 0.14);
      for (let k = 0; k < lugCount; k++) {
        const ang = (k / lugCount) * Math.PI * 2;
        const lug = new THREE.Mesh(lugGeo, lugMat);
        lug.position.set(0, Math.cos(ang) * radius, Math.sin(ang) * radius);
        lug.rotation.x = ang;
        wheelGroup.add(lug);
      }

      steerPivot.add(wheelGroup);
      this.group.add(steerPivot);
      this.wheelMeshes.push(wheelGroup);
      this.partMeshes[wPartKeys[idx]] = wheelGroup;
      if (wc.front) this.wheelSteerPivots.push(steerPivot);
      this.wheelAllPivots.push(steerPivot);

      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(isMonster ? 0.095 : 0.065, isMonster ? 0.08 : 0.055, 0.55 + lift, 6),
        coilMat
      );
      strut.position.set(wc.x * 0.82, wc.y + 0.35 + lift * 0.5, wc.z);
      strut.rotation.z = wc.x < 0 ? -0.22 : 0.22;
      this.group.add(strut);
      this.wheelStruts.push({ mesh: strut, baseY: wc.y + 0.35 + lift * 0.5, baseH: 0.55 + lift });
    });
  }

  // === ALL 9 GARAGE UPGRADE VISUALS ===
  _buildUpgradeAttachments(L, m) {
    const u = this.upgrades;
    this.upgradeMeshes = {};
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x333b42,
      roughness: 0.55,
      metalness: 0.45,
      flatShading: true,
    });

    // 1. Şeritli Kar Bıçağı
    if (u.snowPlow) {
      const plowGroup = new THREE.Group();
      plowGroup.position.set(0, 0.58 + this.rideLift, L.frontBumperZ - 0.36);

      const stripeMat = new THREE.MeshStandardMaterial({
        map: this._hazardTex,
        roughness: 0.5,
        metalness: 0.2,
        flatShading: true,
      });

      const plowW = L.cabW * 0.62;
      const bladeL = new THREE.Mesh(new THREE.BoxGeometry(plowW, 0.72, 0.14), stripeMat);
      bladeL.position.set(-plowW * 0.44, 0.12, 0.06);
      bladeL.rotation.y = 0.28;
      bladeL.rotation.x = -0.18;
      bladeL.castShadow = true;

      const bladeR = new THREE.Mesh(new THREE.BoxGeometry(plowW, 0.72, 0.14), stripeMat);
      bladeR.position.set(plowW * 0.44, 0.12, 0.06);
      bladeR.rotation.y = -0.28;
      bladeR.rotation.x = -0.18;
      bladeR.castShadow = true;

      const centerWedge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.74, 0.22), metalMat);
      centerWedge.position.set(0, 0.12, -0.06);
      centerWedge.rotation.x = -0.18;

      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.58), metalMat);
      armL.position.set(-0.55, 0.06, 0.34);
      const armR = armL.clone();
      armR.position.x = 0.55;

      plowGroup.add(bladeL, bladeR, centerWedge, armL, armR);
      this.bodyPivot.add(plowGroup);
      this.upgradeMeshes.snowPlow = plowGroup;
    }

    // 3. Zırhlı Kapı & Vizor
    if (u.armoredDoors) {
      const armorGroup = new THREE.Group();
      this.armorDoorPlates = [];
      const halfW = L.cabW * 0.5;
      const doorLen = Math.min(1.42, L.cabEndZ - L.cabStartZ - 0.12);
      const wallH = L.sillY - L.floorY;

      const plateLGrp = new THREE.Group();
      const plateL = new THREE.Mesh(new THREE.BoxGeometry(0.1, wallH - 0.08, doorLen), metalMat);
      plateL.position.set(-0.04, wallH * 0.5, doorLen * 0.52);
      plateL.castShadow = true;
      plateLGrp.add(plateL);
      [0.14, 0.34].forEach((dy) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, doorLen * 0.86), metalMat);
        bar.position.set(-0.03, wallH + dy, doorLen * 0.52);
        plateLGrp.add(bar);
      });
      this.partMeshes.doorL.add(plateLGrp);
      this.armorDoorPlates.push(plateLGrp);

      const plateRGrp = new THREE.Group();
      const doorZ = L.cabStartZ + 0.05 + doorLen * 0.52;
      const plateR = new THREE.Mesh(new THREE.BoxGeometry(0.1, wallH - 0.08, doorLen), metalMat);
      plateR.position.set(halfW + 0.03, (L.sillY + L.floorY) * 0.5, doorZ);
      plateR.castShadow = true;
      plateRGrp.add(plateR);
      [0.14, 0.34].forEach((dy) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, doorLen * 0.86), metalMat);
        bar.position.set(halfW + 0.02, L.sillY + dy, doorZ);
        plateRGrp.add(bar);
      });
      this.partMeshes.doorR.add(plateRGrp);
      this.armorDoorPlates.push(plateRGrp);

      const visorBrow = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.06, 0.14, 0.24), metalMat);
      visorBrow.position.set(0, L.roofY - 0.08, L.cabStartZ - 0.04);
      visorBrow.rotation.x = 0.32;
      visorBrow.castShadow = true;
      const lowerSlit = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.14, 0.09, 0.08), metalMat);
      lowerSlit.position.set(0, L.sillY + 0.05, L.cabStartZ - 0.02);
      armorGroup.add(visorBrow, lowerSlit);
      this.bodyPivot.add(armorGroup);
      this.upgradeMeshes.armoredDoors = armorGroup;
    } else {
      this.armorDoorPlates = [];
    }

    // 4. Tavan Yakıt Rafı (Strapped Fuel Barrels / Yakıt Varilleri)
    if (u.roofFuelRack) {
      const rackGroup = new THREE.Group();
      const rackZ = (L.cabStartZ + L.cabEndZ) * 0.5;
      const rackW = Math.min(1.86, L.cabW - 0.22);
      const rackL = Math.min(1.65, L.cabEndZ - L.cabStartZ - 0.22);
      const rackY = L.roofY + 0.08;

      const rackBase = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.06, rackL), metalMat);
      rackBase.position.set(0, rackY, rackZ);
      const railF = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.12, 0.06), metalMat);
      railF.position.set(0, rackY + 0.07, rackZ - rackL * 0.48);
      const railB = railF.clone();
      railB.position.z = rackZ + rackL * 0.48;
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, rackL), metalMat);
      railL.position.set(-rackW * 0.48, rackY + 0.07, rackZ);
      const railR = railL.clone();
      railR.position.x = rackW * 0.48;
      rackGroup.add(rackBase, railF, railB, railL, railR);

      const drumMatRed = new THREE.MeshStandardMaterial({ color: 0xd64c3b, roughness: 0.48, metalness: 0.22, flatShading: true });
      const drumMatTeal = new THREE.MeshStandardMaterial({ color: 0x27948d, roughness: 0.48, metalness: 0.22, flatShading: true });
      const bandMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, flatShading: true });
      const strapMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.9, flatShading: true });

      [
        { x: -0.42, mat: drumMatRed },
        { x: 0.42, mat: drumMatTeal },
      ].forEach(({ x, mat }) => {
        const barrelGroup = new THREE.Group();
        barrelGroup.position.set(x, rackY + 0.27, rackZ);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, Math.min(0.95, rackL * 0.78), 12), mat);
        drum.rotation.x = Math.PI / 2;
        drum.castShadow = true;
        const ribGeo = new THREE.CylinderGeometry(0.255, 0.255, 0.045, 12);
        ribGeo.rotateX(Math.PI / 2);
        const ribF = new THREE.Mesh(ribGeo, metalMat);
        ribF.position.z = -0.22;
        const ribB = new THREE.Mesh(ribGeo, metalMat);
        ribB.position.z = 0.22;
        const centerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.246, 0.246, 0.16, 12), bandMat);
        centerBand.rotation.x = Math.PI / 2;
        const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 6), m.alloyMat);
        bung.rotation.x = Math.PI / 2;
        bung.position.set(0.09, 0.08, -Math.min(0.95, rackL * 0.78) * 0.5 - 0.01);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.06), strapMat);
        barrelGroup.add(drum, ribF, ribB, centerBand, bung, strap);
        rackGroup.add(barrelGroup);
      });
      this.bodyPivot.add(rackGroup);
      this.upgradeMeshes.roofFuelRack = rackGroup;
    }

    // 5. Nitro İçin Çift Egzoz
    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.3,
      metalness: 0.68,
      flatShading: true,
    });
    if (u.dualExhaust) {
      const exGroup = new THREE.Group();
      [-0.68, 0.68].forEach((ex) => {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.64, 10), pipeMat);
        pipe.rotation.x = Math.PI / 2 - 0.18;
        pipe.position.set(ex, 0.78 + this.rideLift, L.rearBumperZ + 0.08);
        pipe.castShadow = true;

        const coreMat = new THREE.MeshStandardMaterial({
          color: 0x38f2ff,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.6,
          flatShading: true,
        });
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 8), coreMat);
        core.rotation.x = Math.PI / 2 - 0.18;
        core.position.set(ex, 0.82 + this.rideLift, L.rearBumperZ + 0.36);

        const anchor = new THREE.Object3D();
        anchor.position.set(ex, 0.82 + this.rideLift, L.rearBumperZ + 0.44);
        exGroup.add(pipe, core, anchor);
        this.exhaustFlameMeshes.push(coreMat);
        this.exhaustAnchors.push(anchor);
      });
      this.bodyPivot.add(exGroup);
      this.upgradeMeshes.dualExhaust = exGroup;
    } else {
      const stockPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.36, 8), pipeMat);
      stockPipe.rotation.x = Math.PI / 2;
      stockPipe.position.set(0.62, 0.64 + this.rideLift, L.rearBumperZ + 0.02);
      const anchor = new THREE.Object3D();
      anchor.position.set(0.62, 0.64 + this.rideLift, L.rearBumperZ + 0.22);
      this.bodyPivot.add(stockPipe, anchor);
      this.exhaustAnchors.push(anchor);
    }

    // 6. Tepe Projektör Barı
    if (u.roofLightBar) {
      const lbGroup = new THREE.Group();
      const barY = L.roofY + 0.16;
      const barZ = L.cabStartZ + 0.16;
      const barHousing = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.34, 0.14, 0.16), metalMat);
      barHousing.position.set(0, barY, barZ);
      lbGroup.add(barHousing);

      const podMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfef08a,
        emissiveIntensity: 1.85,
        flatShading: true,
      });
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      });

      [-0.55, -0.18, 0.18, 0.55].forEach((px) => {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 8), podMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(px, barY + 0.03, barZ - 0.08);
        lbGroup.add(pod);
      });

      const beam = new THREE.Mesh(new THREE.ConeGeometry(1.75, 7.5, 10, 1, true), coneMat);
      beam.rotation.x = Math.PI / 2 + 0.12;
      beam.position.set(0, barY - 0.45, barZ - 3.9);
      lbGroup.add(beam);
      this.bodyPivot.add(lbGroup);
      this.upgradeMeshes.roofLightBar = lbGroup;
    }

    // 7. Çakar Tepe Lambası
    if (u.policeBeacon) {
      const beaconGroup = new THREE.Group();
      const beaconY = L.roofY + (u.roofFuelRack ? 0.3 : 0.14);
      const beaconZ = L.cabStartZ + 0.48;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.22), metalMat);
      base.position.set(0, beaconY, beaconZ);

      this.beaconRedMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 1.8,
        flatShading: true,
      });
      this.beaconBlueMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.8,
        flatShading: true,
      });
      const podRed = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.18), this.beaconRedMat);
      podRed.position.set(-0.24, beaconY + 0.09, beaconZ);
      const podBlue = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.18), this.beaconBlueMat);
      podBlue.position.set(0.24, beaconY + 0.09, beaconZ);
      beaconGroup.add(base, podRed, podBlue);
      this.bodyPivot.add(beaconGroup);
      this.upgradeMeshes.policeBeacon = beaconGroup;
    }

    // 8. Arka Kafes & Stepne
    if (u.rearRollCage) {
      const cageGroup = new THREE.Group();
      const cageZ = L.rearBumperZ - 0.42;
      const cageTop = new THREE.Mesh(new THREE.BoxGeometry(L.cabW - 0.18, 0.1, 0.1), metalMat);
      cageTop.position.set(0, L.roofY - 0.04, cageZ);
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), metalMat);
      pL.position.set(-(L.cabW * 0.5 - 0.14), L.roofY - 0.46, cageZ);
      const pR = pL.clone();
      pR.position.x = L.cabW * 0.5 - 0.14;
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12), m.tireMat);
      spare.rotation.x = Math.PI / 2;
      spare.position.set(0, L.sillY - 0.06, L.rearBumperZ - 0.06);
      cageGroup.add(cageTop, pL, pR, spare);
      this.bodyPivot.add(cageGroup);
      this.upgradeMeshes.rearRollCage = cageGroup;
    }

    // 9. Ön Vinç & Koruma Demiri
    if (u.frontWinch) {
      const winchGroup = new THREE.Group();
      const wz = L.frontBumperZ - (u.snowPlow ? 0.02 : 0.22);
      const wy = 0.88 + this.rideLift;
      const barTop = new THREE.Mesh(new THREE.BoxGeometry(L.cabW * 0.86, 0.09, 0.1), metalMat);
      barTop.position.set(0, wy + 0.45, wz);
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.52, 0.1), metalMat);
      postL.position.set(-L.cabW * 0.36, wy + 0.22, wz);
      const postR = postL.clone();
      postR.position.x = L.cabW * 0.36;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.48, 10), m.alloyMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0, wy, wz - 0.04);
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.16), m.towHookMat);
      hook.position.set(0, wy - 0.04, wz - 0.16);
      winchGroup.add(barTop, postL, postR, drum, hook);
      this.bodyPivot.add(winchGroup);
      this.upgradeMeshes.frontWinch = winchGroup;
    }
  }

  _drawDashboardTexture(speedKmh = 0, force = false) {
    const ctx = this._dashCtx;
    if (!ctx) return;
    const spd = Math.round(speedKmh);
    const batPct = this.maxBattery > 0 ? this.battery / this.maxBattery : 0;
    const batInt = Math.round(batPct * 100);
    const nitInt = Math.round(this.nitro);
    const key = `${spd}|${batInt}|${nitInt}|${this.nitroActive ? 1 : 0}|${this.comboCount}`;
    if (!force && key === this._lastDashKey) return;
    this._lastDashKey = key;

    ctx.fillStyle = '#0e1619';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#27948d';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 120);

    ctx.fillStyle = '#f3ece0';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText(String(spd).padStart(2, '0'), 16, 56);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('KM/S', 76, 56);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(16, 74, 110, 14);
    ctx.fillStyle = batPct < 0.2 ? '#ef4444' : '#2dd4bf';
    ctx.fillRect(18, 76, Math.round(106 * THREE.MathUtils.clamp(batPct, 0, 1)), 10);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText(`BAT ${batInt}%`, 134, 85);

    const nitPct = this.nitro / VEHICLE.MAX_NITRO;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(16, 98, 110, 14);
    ctx.fillStyle = this.nitroActive ? '#f97316' : '#38bdf8';
    ctx.fillRect(18, 100, Math.round(106 * THREE.MathUtils.clamp(nitPct, 0, 1)), 10);
    ctx.fillStyle = this.nitroActive ? '#fbbf24' : '#7dd3fc';
    ctx.fillText(`NITRO ${nitInt}%`, 134, 109);

    if (this.comboCount > 1) {
      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`x${this.comboCount}`, 196, 46);
    }

    this._dashTex.needsUpdate = true;
  }

  getExhaustWorldPositions() {
    this.group.updateMatrixWorld(true);
    return this.exhaustAnchors.map((a) => {
      const p = new THREE.Vector3();
      a.getWorldPosition(p);
      return p;
    });
  }

  updateMirrors(renderer, scene, isFps) {
    this._isFpsActive = !!isFps;
    if (!isFps || !renderer || !scene) {
      this._mirrorPrimed = false;
      return;
    }
    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    this.group.updateMatrixWorld(true);

    try {
      if (!this._mirrorPrimed) {
        // Prime all 3 mirrors once on entering cockpit so none start blank
        renderer.setRenderTarget(this._mirrorTargets.center);
        renderer.render(scene, this._mirrorCameras.center);
        renderer.setRenderTarget(this._mirrorTargets.left);
        renderer.render(scene, this._mirrorCameras.left);
        renderer.setRenderTarget(this._mirrorTargets.right);
        renderer.render(scene, this._mirrorCameras.right);
        this._mirrorPrimed = true;
      } else {
        // Stagger 1 mirror per frame (round-robin: cuts mirror GPU cost by 67%!)
        const slot = this._mirrorFrameIndex % 3;
        this._mirrorFrameIndex++;
        if (slot === 0) {
          renderer.setRenderTarget(this._mirrorTargets.center);
          renderer.render(scene, this._mirrorCameras.center);
        } else if (slot === 1) {
          renderer.setRenderTarget(this._mirrorTargets.left);
          renderer.render(scene, this._mirrorCameras.left);
        } else {
          renderer.setRenderTarget(this._mirrorTargets.right);
          renderer.render(scene, this._mirrorCameras.right);
        }
      }
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevShadowAuto;
    }
  }

  getExitPosition(colliders = []) {
    const candidates = [
      { lx: -(this.halfW + 1.45), lz: -0.25 },
      { lx: this.halfW + 1.45, lz: -0.25 },
      { lx: 0, lz: this.halfL + 0.8 },
    ];
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);

    for (const c of candidates) {
      const x = this.position.x + c.lx * cos + c.lz * sin;
      const z = this.position.z - c.lx * sin + c.lz * cos;
      let blocked = false;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (col.radius <= 0) continue;
        const minD = 0.72 + col.radius;
        if ((x - col.x) ** 2 + (z - col.z) ** 2 < minD * minD) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        return new THREE.Vector3(x, this._getTerrainHeight(x, z), z);
      }
    }

    const fallbackX = this.position.x - cos * (this.halfW + 1.45);
    const fallbackZ = this.position.z + sin * (this.halfW + 1.45);
    return new THREE.Vector3(fallbackX, this._getTerrainHeight(fallbackX, fallbackZ), fallbackZ);
  }

  getHoodWorldPosition() {
    const L = this.layout;
    const localHood = new THREE.Vector3(0, L.hoodY, L.hoodZ);
    this.group.updateMatrixWorld(true);
    return localHood.applyMatrix4(this.bodyPivot.matrixWorld);
  }

  getCockpitPose(headYaw = 0, headPitch = 0, seatShiftZ = 0) {
    this._isFpsActive = true;
    const L = this.layout;
    const ex = L.driverX;
    const ey = L.floorY + 0.96;
    const ez = L.seatZ - 0.02 + seatShiftZ;
    const cosP = Math.cos(headPitch);
    const dirX = -Math.sin(headYaw) * cosP;
    const dirY = Math.sin(headPitch);
    const dirZ = -Math.cos(headYaw) * cosP;
    // CRITICAL: update parent group.matrixWorld FIRST so camera never lags 1 frame behind moving vehicle!
    this.group.updateMatrixWorld(true);
    this._cockpitEye.set(ex, ey, ez).applyMatrix4(this.bodyPivot.matrixWorld);
    this._cockpitLook.set(ex + dirX * 14, ey + dirY * 14, ez + dirZ * 14).applyMatrix4(this.bodyPivot.matrixWorld);
    return this._cockpitPose;
  }

  takeDamage(amount, isRam = false) {
    if (this.broken) return false;
    const stats = this.getEffectiveStats();
    const diffMult = this.difficultyDamageMult ?? 1.0;
    const scaled = amount * (isRam ? stats.ramDamageTakenMult : stats.attackDamageTakenMult) * diffMult;
    this.hull = Math.max(0, this.hull - scaled);
    this.hitFlashTimer = 0.22;
    if (this.hull <= 0) {
      this.hull = 0;
      this.broken = true;
      this.nitroActive = false;
      this.speed *= 0.25;
      return true;
    }
    return false;
  }

  repair(amount) {
    this.hull = Math.min(this.maxHull, this.hull + amount);
    if (this.hull > 0) {
      this.broken = false;
    }
  }

  igniteFire(intensity = 100) {
    if (!VEHICLE_FIRE_ENABLED) {
      this.onFire = false;
      this.fireIntensity = 0;
      return false;
    }
    if (this._fireGrace > 0) return false;
    const wasBurning = this.onFire;
    this.onFire = true;
    this.fireIntensity = Math.min(100, Math.max(this.fireIntensity, intensity));
    return !wasBurning;
  }

  extinguishFire(amount = 100) {
    if (!this.onFire) return false;
    this.fireIntensity = Math.max(0, this.fireIntensity - amount);
    if (this.fireIntensity <= 0) {
      this.onFire = false;
      this.fireIntensity = 0;
      this._fireGrace = 2.2;
      return true;
    }
    return false;
  }

  clearFire() {
    this.onFire = false;
    this.fireIntensity = 0;
    this._fireGrace = 0;
  }

  update(dt, input, isDriven, colliders, perks, passengerCount, time, callbacks = null, levelFrictionMult = 1.0) {
    if (this.pulseTimer > 0) this.pulseTimer = Math.max(0, this.pulseTimer - dt);
    if (this._crashSfxCooldown > 0) this._crashSfxCooldown = Math.max(0, this._crashSfxCooldown - dt);
    if (this._rampCooldown > 0) this._rampCooldown = Math.max(0, this._rampCooldown - dt);
    if (this._fireGrace > 0) this._fireGrace = Math.max(0, this._fireGrace - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.comboCount = 0;
    }

    const stats = this.getEffectiveStats();
    const conflictMult = perks && perks.has('conflict_penalty') ? 0.55 : 1.0;

    // Alev hasarı: araç yanıyorsa gövde yavaş yavaş erir (İtfaiyeci hasarı %45 azaltır)
    if (VEHICLE_FIRE_ENABLED && this.onFire && !this.broken) {
      const fireReduction = perks && perks.has('firefighter') ? 1 - 0.45 * conflictMult : 1.0;
      const burnDps = 4.2 * fireReduction;
      this.hull = Math.max(0, this.hull - burnDps * dt);
      if (this.hull <= 0) {
        this.hull = 0;
        this.broken = true;
        this.nitroActive = false;
        this.speed *= 0.25;
        if (callbacks && callbacks.onFireBreakdown) {
          callbacks.onFireBreakdown();
        }
      }
    } else if (!VEHICLE_FIRE_ENABLED && this.onFire) {
      this.onFire = false;
      this.fireIntensity = 0;
    }

    if (!this.broken && !this.onFire && perks && perks.has('mechanic') && this.hull < this.maxHull && this.hull > 0) {
      this.hull = Math.min(this.maxHull, this.hull + 1.8 * conflictMult * dt);
    }

    const overload = Math.max(0, passengerCount - stats.maxSeats);
    const weightSpeedMult = Math.max(0.72, 1.0 - passengerCount * 0.024 - overload * 0.08);
    const batteryDrainMult =
      (perks && perks.has('engineer') ? 0.7 : 1.0) * stats.batteryDrainMult * (this.difficultyBatteryDrainMult ?? 1.0);

    if (!this.broken && Math.abs(this.speed) < 0.8 && this.battery < this.maxBattery) {
      this.battery = Math.min(
        this.maxBattery,
        this.battery + VEHICLE.SOLAR_TRICKLE * stats.solarTrickleMult * this.solarEfficiency * dt
      );
    }

    const surf = this._getSurfaceInfo(this.position.x, this.position.z);
    this.currentSurface = surf.surface;
    this.lastSurfaceInfo = surf;

    const friction = Math.max(1.0, levelFrictionMult || 1.0);
    let surfSpeedMult = surf.speedMult;
    if (surf.surface === 'mud') surfSpeedMult = Math.min(1.02, surf.speedMult * stats.mudMult);
    else if (surf.surface === 'offroad') surfSpeedMult = Math.min(1.04, surf.speedMult * stats.offroadMult);
    else if (surf.surface === 'rocky') surfSpeedMult = Math.min(1.04, surf.speedMult * stats.rockyMult);
    surfSpeedMult /= (1 + (friction - 1) * 0.28);
    const flMissing = this.partHealth.wheelFL <= 0;
    const frMissing = this.partHealth.wheelFR <= 0;
    const rlMissing = this.partHealth.wheelRL <= 0;
    const rrMissing = this.partHealth.wheelRR <= 0;
    const frontMissing = (flMissing ? 1 : 0) + (frMissing ? 1 : 0);
    const rearMissing = (rlMissing ? 1 : 0) + (rrMissing ? 1 : 0);
    const totalMissing = frontMissing + rearMissing;

    const engineHp = this.partHealth.engine;
    const engineBroken = engineHp <= 0 || this.hull <= 0;
    if (engineBroken) this.broken = true;
    const engineMult = engineBroken ? 0 : engineHp < 35 ? 0.36 : engineHp < 70 ? 0.68 : 1.0;

    // Rear wheel loss severely cripples drive traction & max speed; 3+ wheels missing stalls vehicle!
    const rearTractionMult = rearMissing === 0 ? 1.0 : rearMissing === 1 ? 0.52 : 0.22;
    const rearSpeedMult = rearMissing === 0 ? 1.0 : rearMissing === 1 ? 0.58 : 0.28;
    const frontTurnMult = frontMissing === 0 ? 1.0 : frontMissing === 1 ? 0.52 : 0.18;
    const tooManyMissing = totalMissing >= 3;

    let throttle = 0;
    let steerInput = 0;
    if (isDriven && !this.broken && !this.isFlipped && !engineBroken && !tooManyMissing) {
      if (input.forward) throttle += 1;
      if (input.backward) throttle -= 1;
      if (input.left) steerInput += 1;
      if (input.right) steerInput -= 1;
    }

    const wantsNitro =
      isDriven &&
      !this.broken &&
      !this.isFlipped &&
      !engineBroken &&
      !tooManyMissing &&
      (input.sprint || input.nitro) &&
      throttle >= 0;
    if (wantsNitro && this.nitro > (this.nitroActive ? 0.5 : 4.0)) {
      this.nitroActive = true;
      this.nitro = Math.max(0, this.nitro - VEHICLE.NITRO_DRAIN * stats.nitroDrainMult * dt);
      if (this.nitro <= 0.2) {
        this.nitro = 0;
        this.nitroActive = false;
      }
    } else {
      this.nitroActive = false;
    }

    const maxSpeed =
      stats.maxSpeed *
      weightSpeedMult *
      surfSpeedMult *
      engineMult *
      rearSpeedMult *
      (frontMissing > 0 ? 0.82 : 1.0) *
      (this.battery <= 0.1 ? 0.34 : 1.0) *
      (this.nitroActive ? stats.nitroSpeedMult : 1.0);

    if (throttle > 0 || this.nitroActive) {
      const accelPower =
        stats.accel *
        engineMult *
        rearTractionMult *
        (this.battery <= 0.1 ? 0.45 : 1.0) *
        (this.nitroActive ? stats.nitroAccelMult : 1.0);
      this.speed += accelPower * dt;
      if (throttle > 0) {
        this.battery = Math.max(0, this.battery - VEHICLE.BATTERY_DRAIN_MOVE * batteryDrainMult * dt);
      }
    } else if (throttle < 0) {
      if (this.speed > 0.5) {
        this.speed -= stats.brake * dt;
      } else {
        this.speed -= stats.accel * 0.65 * engineMult * rearTractionMult * dt;
        this.battery = Math.max(0, this.battery - VEHICLE.BATTERY_DRAIN_MOVE * 0.5 * batteryDrainMult * dt);
      }
    } else {
      const extraScrapDrag = totalMissing * 3.2;
      const drag = (isDriven && !this.broken ? VEHICLE.DRAG_ROAD * surf.dragMult * friction : 14.0) + extraScrapDrag;
      const sign = Math.sign(this.speed);
      this.speed -= sign * drag * dt * (1 + Math.abs(this.speed) * 0.18);
      if (Math.sign(this.speed) !== sign) this.speed = 0;
      if (isDriven && !this.broken) {
        this.battery = Math.max(0, this.battery - VEHICLE.BATTERY_DRAIN_IDLE * dt);
      }
    }
    // Natural terrain slope acceleration/resistance while grounded (downhill momentum + uphill weight)
    const fwdHeadingX = -Math.sin(this.yaw);
    const fwdHeadingZ = -Math.cos(this.yaw);
    const hAhead = this._getTerrainHeight(this.position.x + fwdHeadingX * 1.4, this.position.z + fwdHeadingZ * 1.4);
    const hBehind = this._getTerrainHeight(this.position.x - fwdHeadingX * 1.4, this.position.z - fwdHeadingZ * 1.4);
    const roadSlopeSin = THREE.MathUtils.clamp((hAhead - hBehind) / 2.8, -0.52, 0.52);
    if (this.airY <= 0.02 && !this.isFlipped && !this.broken && !tooManyMissing) {
      const slopeAccel = roadSlopeSin < 0 ? -roadSlopeSin * 7.8 : -roadSlopeSin * 4.2;
      this.speed += slopeAccel * dt;
    }

    if (this.isFlipped || this.broken || tooManyMissing) {
      this.speed *= Math.exp(-5.0 * dt);
      if (Math.abs(this.speed) < 0.15) this.speed = 0;
    }

    const downhillMaxBonus = roadSlopeSin < 0 ? -roadSlopeSin * 5.2 : 0;
    this.speed = THREE.MathUtils.clamp(
      this.speed,
      -stats.reverseSpeed * engineMult * rearSpeedMult,
      maxSpeed + downhillMaxBonus
    );

    // Drift & Launch state
    const canDriveNow = isDriven && !this.broken && !this.isFlipped && !this.flipAnim && !engineBroken && !tooManyMissing;
    const wantsDrift = canDriveNow && !!input.drift && Math.abs(this.speed) > 4.5 && Math.abs(steerInput) > 0;
    this.isDrifting = wantsDrift;
    this.isLaunching = canDriveNow && (throttle > 0 || this.nitroActive) && this.speed >= 0.4 && this.speed < (this.nitroActive ? 16.5 : 10.5);
    this.isHardBraking = canDriveNow && throttle < 0 && this.speed > 5.5;

    const targetDrift = wantsDrift ? steerInput * 0.44 : 0;
    this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, targetDrift, Math.min(1, dt * (wantsDrift ? 8 : 6)));
    if (wantsDrift) {
      this.speed *= 1 - 0.2 * dt;
    }

    const targetSteer = steerInput * 0.46;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, dt * 11));
    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 7.0, 0, 1);
    const reverseSign = this.speed >= -0.05 ? 1 : -1;
    const driftTurnBoost = wantsDrift ? 1.48 : 1.0;

    const frontPull = ((flMissing ? 1 : 0) - (frMissing ? 1 : 0)) * 0.72 * speedFactor * reverseSign;
    const rearFishtail =
      rearMissing > 0 && Math.abs(throttle) > 0
        ? Math.sin(time * 9.5) * 0.55 * rearMissing * speedFactor
        : 0;
    this.yaw +=
      (steerInput * stats.turnRate * driftTurnBoost * frontTurnMult * surf.gripMult * speedFactor * reverseSign +
        frontPull +
        rearFishtail) *
      dt;

    const travelYaw = this.yaw - this.driftAngle * 0.55;
    const fwdX = -Math.sin(travelYaw);
    const fwdZ = -Math.cos(travelYaw);
    this.velocity.set(fwdX * this.speed, 0, fwdZ * this.speed);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    if (this.env && this.env.clampBounds) {
      if (this.env.clampBounds(this.position)) {
        this.speed *= 0.65;
      }
    } else {
      const roadX = this._getRoadCenterX(this.position.z);
      const minX = roadX - WORLD.MAX_X_OFFSET;
      const maxX = roadX + WORLD.MAX_X_OFFSET;
      if (this.position.x < minX) {
        this.position.x = minX;
        this.speed *= 0.85;
      } else if (this.position.x > maxX) {
        this.position.x = maxX;
        this.speed *= 0.85;
      }
      if (this.position.z > 22) {
        this.position.z = 22;
        this.speed *= 0.5;
      }
      if (this.position.z < WORLD.GOAL_Z - 31) {
        this.position.z = WORLD.GOAL_Z - 31;
        this.speed *= 0.5;
      }
    }

    // Obstacle collisions with true directional zone (front vs rear vs side!) + high-speed destructible tree smash
    const carRadius = Math.max(1.65, this.halfW + 0.55);
    const monsterActive = this.isUpgradeActive('monsterWheels');
    const cosYaw = Math.cos(this.yaw);
    const sinYaw = Math.sin(this.yaw);
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.radius <= 0) continue;
      if (monsterActive && c.climbable && !c.destructibleProp) continue;
      const dz = this.position.z - c.z;
      if (Math.abs(dz) > 10) continue;
      const dx = this.position.x - c.x;
      if (Math.abs(dx) > 10) continue;
      const minDist = carRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        // Destructible & Upgrade-Gated Environmental Props / Road Obstacles
        if (c.destructibleProp && !c.destructibleProp.broken) {
          const dp = c.destructibleProp;
          const absSpd = Math.abs(this.speed);
          const hasUpgrade =
            !dp.requiredUpgrades ||
            dp.requiredUpgrades.length === 0 ||
            dp.requiredUpgrades.some((u) => this.isUpgradeActive(u));
          const fastEnough = absSpd >= dp.minSpeed || this.nitroActive;

          if (hasUpgrade && fastEnough) {
            dp.broken = true;
            c.radius = 0;
            const dirSign = this.speed >= 0 ? 1 : -1;
            const fwdX = -Math.sin(this.yaw) * dirSign;
            const fwdZ = -Math.cos(this.yaw) * dirSign;
            const sidePush = (Math.random() - 0.5) * 4.5;
            const launchSpd = Math.max(9.0, absSpd * 0.85);
            dp.vel.set(fwdX * launchSpd + fwdZ * sidePush, 4.5 + Math.random() * 2.5, fwdZ * launchSpd - fwdX * sidePush);
            dp.rotVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
            this.speed *= dp.speedRetention || 0.86;
            this.addNitro(6);
            if (!dp.requiredUpgrades) {
              this.takeDamage(1.5, true);
            } else {
              this.takeDamage(3.0, true);
            }
            if (callbacks && callbacks.onPropBreak) {
              callbacks.onPropBreak(dp, true, null);
            }
            continue;
          } else if (monsterActive && c.climbable) {
            // Monster wheels roll smoothly over climbable boulders/logs when not smashing them
            continue;
          } else if (absSpd >= 3.2 && this._crashSfxCooldown <= 0) {
            this._crashSfxCooldown = 0.45;
            const reason = !hasUpgrade
              ? (dp.upgradeHint || 'Özel yükseltme gerekir!')
              : `Kırmak için daha hızlı çarp (${Math.round(dp.minSpeed * 3.1)} km/s)`;
            if (callbacks && callbacks.onPropBreak) {
              callbacks.onPropBreak(dp, false, reason);
            }
          }
        }

        if (monsterActive && c.climbable) continue;

        // High-speed tree smash: Break the tree forward in the direction of impact!
        if (c.tree && !c.tree.broken && Math.abs(this.speed) >= 8.0) {
          c.tree.broken = true;
          if (!c.origRadius) c.origRadius = c.radius;
          c.radius = 0; // Deactivate tree collider so pickup smashes through!

          // Calculate fall axis perpendicular to travel direction so tree tips AWAY from the pickup
          const dirSign = this.speed >= 0 ? 1 : -1;
          const impactX = -Math.sin(this.yaw) * dirSign;
          const impactZ = -Math.cos(this.yaw) * dirSign;
          c.tree.fallAxis.set(impactZ, 0, -impactX).normalize();

          // Vehicle takes a small jolt & cosmetic hull scratch
          this.speed *= 0.72;
          const broke = this.takeDamage(4.0);

          if (this.onTreeBreak) {
            this.onTreeBreak(c.tree, broke);
          }
          continue;
        }
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        this.position.x += nx * overlap;
        this.position.z += nz * overlap;

        const impactSpd = Math.abs(this.speed);
        if (c.damageWall && impactSpd > 3.8 && callbacks && callbacks.onCrashImpact) {
          // Collider position relative to vehicle in vehicle-local axes (local -Z = front, +Z = rear)
          const relX = c.x - this.position.x;
          const relZ = c.z - this.position.z;
          const localX = relX * cosYaw - relZ * sinYaw;
          const localZ = relX * sinYaw + relZ * cosYaw;
          const zone =
            localZ < -0.55 ? 'front' : localZ > 0.55 ? 'rear' : localX < 0 ? 'left' : 'right';
          callbacks.onCrashImpact(impactSpd, zone, c);
        } else if (!c.damageWall && impactSpd > 4.5 && this._crashSfxCooldown <= 0 && callbacks && callbacks.onVehicleCrash) {
          this._crashSfxCooldown = 0.42;
          const relX = c.x - this.position.x;
          const relZ = c.z - this.position.z;
          const localX = relX * cosYaw - relZ * sinYaw;
          const localZ = relX * sinYaw + relZ * cosYaw;
          const zone =
            localZ < -0.55 ? 'front' : localZ > 0.55 ? 'rear' : localX < 0 ? 'left' : 'right';
          callbacks.onVehicleCrash(impactSpd, c, zone);
        }
        this.speed *= c.damageWall ? -0.22 : 0.82;
      }
    }

    // === 4-WHEEL TERRAIN-ADAPTIVE HEIGHT, BALLISTIC CRESTS & STUNT ROLLOVER ===
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const wheelHeights = this.wheelContactHeights;

    const rampState =
      this.env && this.env.getRampSurfaceState
        ? this.env.getRampSurfaceState(this.position.x, this.position.z)
        : !this.env
          ? getRampSurfaceState(this.position.x, this.position.z)
          : null;
    const clampWheelsToRamp = !!(rampState && rampState.onRamp && this.airY <= 0.2 && this._rampCooldown <= 0);

    for (let i = 0; i < 4; i++) {
      const wc = this.wheelMountCoords[i];
      const wx = this.position.x + wc.x * cosY + wc.z * sinY;
      const wz = this.position.z - wc.x * sinY + wc.z * cosY;
      let wh = this._getWheelSupportHeight(wx, wz, colliders);
      if (clampWheelsToRamp) {
        const wr =
          this.env && this.env.getRampSurfaceState
            ? this.env.getRampSurfaceState(wx, wz)
            : !this.env
              ? getRampSurfaceState(wx, wz)
              : null;
        if (wr) wh = Math.max(wh, wr.planeY);
      }
      wheelHeights[i] = wh;
    }

    const hFL = wheelHeights[0];
    const hFR = wheelHeights[1];
    const hRL = wheelHeights[2];
    const hRR = wheelHeights[3];
    const avgWheelH = (hFL + hFR + hRL + hRR) * 0.25;
    let hCenter = this._getWheelSupportHeight(this.position.x, this.position.z, colliders);
    if (clampWheelsToRamp) hCenter = Math.max(hCenter, rampState.planeY);
    const groundY = this.isFlipped || this.flipAnim ? Math.max(avgWheelH, hCenter) : Math.max(avgWheelH, hCenter - 0.08);
    const avgFront = (hFL + hFR) * 0.5;
    const avgRear = (hRL + hRR) * 0.5;
    const avgLeft = (hFL + hRL) * 0.5;
    const avgRight = (hFR + hRR) * 0.5;
    const wheelbase = Math.max(1.2, this.spec.rearZ - this.spec.frontZ);
    const trackWidth = Math.max(1.2, this.spec.trackX * 2);
    const terrainPitch = Math.atan2(avgFront - avgRear, wheelbase);
    const terrainRoll = -Math.atan2(avgLeft - avgRight, trackWidth);

    const curSlopeVelY = dt > 0.0005 ? THREE.MathUtils.clamp((groundY - this.prevGroundY) / dt, -16, 16) : 0;

    // Stunt / Ramp-Jump Launch Triggers (Proving Ground env ramps OR Valley Elevated Route ramps!)
    const rampImp =
      this.env && this.env.getRampImpulse
        ? this._rampCooldown <= 0
          ? this.env.getRampImpulse(this.position.x, this.position.z, this.speed, this.airY)
          : null
        : !this.env && this._rampCooldown <= 0
          ? getTerrainRampImpulse(this.position.x, this.position.z, this.speed, this.airY, this.yaw)
          : null;
    if (rampImp) {
      const isStunt = rampImp.mode !== 'crest';
      if (rampImp.vy && this.velY < rampImp.vy) this.velY = rampImp.vy;
      if (rampImp.rollVel) this.rollVel += rampImp.rollVel;
      if (rampImp.pitchVel) this.pitchVel += rampImp.pitchVel;
      this.airborneMode = isStunt ? 'stunt' : 'crest';
      this.airPitch = rampImp.launchPitch !== undefined ? Math.max(this.lastGroundPitch, rampImp.launchPitch) : this.lastGroundPitch;
      this.airRoll = this.lastGroundRoll;
      this.worldPosY = Math.max(this.worldPosY, groundY) + 0.08;
      this.airY = this.worldPosY - groundY;
      this._rampCooldown = 0.85;
    }

    if (this.flipAnim) {
      this.flipAnim.t += dt;
      const u = Math.min(1, this.flipAnim.t / this.flipAnim.duration);
      const ease = THREE.MathUtils.smoothstep(u, 0, 1);
      this.rollAngle = THREE.MathUtils.lerp(this.flipAnim.startRoll, 0, ease);
      this.airY = Math.sin(u * Math.PI) * 1.15;
      this.worldPosY = groundY + this.airY;
      this.airborneMode = 'none';
      this.isFlipped = u < 0.75;
      if (u >= 1) {
        this.rollAngle = 0;
        this.rollVel = 0;
        this.pitchAngle = 0;
        this.pitchVel = 0;
        this.airY = 0;
        this.worldPosY = groundY;
        this.velY = 0;
        this.isFlipped = false;
        this.flipAnim = null;
        this.setPassengersVisible(true);
        if (callbacks && callbacks.onFlipComplete) callbacks.onFlipComplete();
      }
    } else if (this.airY > 0 || this.airborneMode !== 'none') {
      this.velY -= 21.5 * dt;
      this.worldPosY += this.velY * dt;
      this.airY = this.worldPosY - groundY;

      if (this.airborneMode === 'stunt') {
        this.rollAngle += this.rollVel * dt;
        this.pitchAngle += this.pitchVel * dt;
        this.rollVel *= Math.exp(-0.55 * dt);
        this.pitchVel *= Math.exp(-0.85 * dt);
        this.airRollPeak = Math.max(this.airRollPeak, Math.abs(this.rollAngle));
      } else {
        const flightPitch = Math.atan2(this.velY, Math.max(7, Math.abs(this.speed))) * (this.speed >= 0 ? 1 : -1);
        this.airPitch = THREE.MathUtils.lerp(this.airPitch, flightPitch, Math.min(1, dt * 3.4));
        this.airRoll *= Math.exp(-1.8 * dt);
      }

      if (this.airY <= 0) {
        const relImpactVel = Math.max(0, curSlopeVelY - this.velY);
        const wasStunt = this.airborneMode === 'stunt';
        this.airY = 0;
        this.worldPosY = groundY;
        this.velY = curSlopeVelY;
        this.airborneMode = 'none';

        if (wasStunt) {
          while (this.rollAngle > Math.PI) this.rollAngle -= Math.PI * 2;
          while (this.rollAngle < -Math.PI) this.rollAngle += Math.PI * 2;

          if (Math.abs(this.rollAngle) > 1.32) {
            this.isFlipped = true;
            this.rollAngle = Math.sign(this.rollAngle) * Math.PI;
            this.rollVel = 0;
            this.pitchAngle = 0;
            this.airRollPeak = 0;
            if (callbacks && callbacks.onRolloverLand) {
              callbacks.onRolloverLand(relImpactVel, true, false);
            }
          } else {
            const landedCleanFlip = this.airRollPeak >= 2.2;
            this.airRollPeak = 0;
            if (landedCleanFlip) {
              this.nitro = VEHICLE.MAX_NITRO;
            }
            if ((relImpactVel > 6.5 || landedCleanFlip) && callbacks && callbacks.onRolloverLand) {
              callbacks.onRolloverLand(relImpactVel, false, landedCleanFlip);
            }
            this.rollAngle *= 0.35;
            this.pitchAngle *= 0.35;
            this.rollVel = 0;
            this.pitchVel = 0;
          }
        } else {
          this.airRollPeak = 0;
          if (relImpactVel > 8.5 && callbacks && callbacks.onRolloverLand) {
            callbacks.onRolloverLand(relImpactVel, false, false);
          }
          this.rollAngle *= 0.35;
          this.pitchAngle = THREE.MathUtils.clamp((this.airPitch - terrainPitch) * 0.45, -0.25, 0.25);
          this.rollVel = 0;
          this.pitchVel = 0;
        }
      }
    } else {
      this.airRollPeak = 0;
      // Check genuine high-speed ballistic separation over sharp convex crests (NEVER triggers on normal downhill slopes!)
      const ballisticY = this.prevGroundY + (this.prevSlopeVelY - 21.5 * dt) * dt;
      const crestGap = ballisticY - groundY;
      if (!this.isFlipped && Math.abs(this.speed) > 17.0 && crestGap > 0.16 && this.prevSlopeVelY > curSlopeVelY + 3.5) {
        this.worldPosY = ballisticY;
        this.airY = crestGap;
        this.velY = this.prevSlopeVelY - 21.5 * dt;
        this.airborneMode = 'crest';
        this.airPitch = this.lastGroundPitch;
        this.airRoll = this.lastGroundRoll;
      } else {
        this.airY = 0;
        this.worldPosY = groundY;
        this.velY = curSlopeVelY;
        this.airborneMode = 'none';
      }

      if (!this.isFlipped) {
        this.rollAngle = THREE.MathUtils.lerp(this.rollAngle, 0, Math.min(1, dt * 10));
        this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, 0, Math.min(1, dt * 10));
      } else {
        this.rollAngle = Math.PI;
      }
    }

    this.prevGroundY = groundY;
    this.prevSlopeVelY = THREE.MathUtils.lerp(this.prevSlopeVelY, curSlopeVelY, Math.min(1, dt * 24));

    let groundPitch;
    let groundRoll;
    if (this.isFlipped || this.flipAnim) {
      groundPitch = this.pitchAngle;
      groundRoll = this.rollAngle;
    } else if (this.airY > 0) {
      groundPitch = this.airPitch + this.pitchAngle;
      groundRoll = this.airRoll + this.rollAngle;
    } else {
      groundPitch = terrainPitch + this.pitchAngle;
      groundRoll = terrainRoll + this.rollAngle;
      this.lastGroundPitch = terrainPitch;
      this.lastGroundRoll = terrainRoll;
      this.airPitch = terrainPitch;
      this.airRoll = terrainRoll;
    }
    const visualDriftRoll = this.driftAngle * -0.14;

    const rollClearance = this.getRollGroundClearance(groundRoll, groundPitch);
    this.position.y = Math.max(this.worldPosY, groundY + rollClearance);

    this._tmpEuler.set(groundPitch, this.yaw, groundRoll + visualDriftRoll, 'YXZ');
    this._targetQuat.setFromEuler(this._tmpEuler);
    this.group.position.copy(this.position);
    if (this.airborneMode === 'stunt') {
      this.group.quaternion.copy(this._targetQuat);
    } else {
      this.group.quaternion.slerp(this._targetQuat, Math.min(1, dt * 18));
    }

    // Per-wheel independent suspension
    const maxTravel = this.isUpgradeActive('monsterWheels') ? 0.48 : 0.34;
    for (let i = 0; i < 4; i++) {
      const isFront = i < 2;
      const isLeft = i % 2 === 0;
      const expectedPlaneH =
        avgWheelH +
        (isFront ? 0.5 : -0.5) * (avgFront - avgRear) +
        (isLeft ? 0.5 : -0.5) * (avgLeft - avgRight);
      const targetSusp =
        this.airY > 0.1 || this.isFlipped
          ? -0.22
          : THREE.MathUtils.clamp(wheelHeights[i] - expectedPlaneH, -maxTravel, maxTravel);
      this.wheelSuspensionY[i] = THREE.MathUtils.lerp(this.wheelSuspensionY[i], targetSusp, Math.min(1, dt * 18));

      const pivot = this.wheelAllPivots[i];
      if (pivot) {
        pivot.position.y = this.baseWheelY + this.wheelSuspensionY[i];
      }
      const strut = this.wheelStruts[i];
      if (strut) {
        const stretch = 1 - (this.wheelSuspensionY[i] / strut.baseH) * 0.65;
        strut.mesh.scale.y = THREE.MathUtils.clamp(stretch, 0.45, 1.55);
        strut.mesh.position.y = strut.baseY + this.wheelSuspensionY[i] * 0.45;
      }
    }

    // Body suspension spring + corner sag toward any missing wheels!
    const sagRoll =
      ((flMissing || rlMissing ? 1 : 0) - (frMissing || rrMissing ? 1 : 0)) * 0.11;
    const sagPitch = (frontMissing - rearMissing) * -0.065;
    const targetPitch = (this.nitroActive ? 0.052 : 0) + throttle * -0.042 + sagPitch;
    const targetRoll = -steerInput * speedFactor * 0.072 + sagRoll;
    this.pitchSpring = THREE.MathUtils.lerp(this.pitchSpring, targetPitch, Math.min(1, dt * 8));
    this.rollSpring = THREE.MathUtils.lerp(this.rollSpring, targetRoll, Math.min(1, dt * 8));
    const bumpMag = isDriven && !this.broken && !this.isFlipped ? 0.008 + surf.bumpiness * 0.036 * speedFactor : 0;
    const engineVib = Math.sin(time * (18 + surf.bumpiness * 10)) * bumpMag;
    this.bodyPivot.position.y = engineVib - (totalMissing > 0 ? 0.08 : 0);
    this.bodyPivot.rotation.x = this.pitchSpring;
    this.bodyPivot.rotation.z = this.rollSpring;
    // Spin & steer wheels + rotate steering wheel + update driver hands/arms!
    this.wheelSpin += (this.speed / this.currentWheelRadius) * dt;
    this.wheelMeshes.forEach((w) => {
      w.rotation.x = -this.wheelSpin;
    });
    this.wheelSteerPivots.forEach((p) => {
      p.rotation.y = this.steerAngle;
    });
    if (this.steeringWheelGroup) {
      this.steeringWheelGroup.rotation.z = this.steerAngle * 2.6;
      this.steeringWheelGroup.updateMatrix();
      if (this.driverArmL && this.handAnchorL && this.driverArmR && this.handAnchorR) {
        const syncArm = (arm, shoulder, anchor) => {
          this._tmpVecA.copy(anchor.position).applyMatrix4(this.steeringWheelGroup.matrix);
          const dist = Math.max(0.15, shoulder.distanceTo(this._tmpVecA));
          arm.position.copy(shoulder);
          arm.scale.z = dist;
          // Three.js Object3D.lookAt points local +Z toward target, and our armGeo extends along -Z!
          // Using local -Z look direction via reverse vector:
          this._tmpVecB.copy(shoulder).multiplyScalar(2).sub(this._tmpVecA);
          arm.lookAt(this._tmpVecB);
        };
        syncArm(this.driverArmL, this.driverShoulderL, this.handAnchorL);
        syncArm(this.driverArmR, this.driverShoulderR, this.handAnchorR);
      }
    }

    // Passengers bob, lean, brace on nitro/brake & turn/nod when speaking!
    this.passengerMeshes.forEach((pm) => {
      const bob = Math.sin(time * 7 + pm.userData.phase) * (0.015 + speedFactor * 0.035);
      pm.position.y = pm.userData.baseY + bob;
      pm.rotation.z = THREE.MathUtils.lerp(pm.rotation.z, -steerInput * speedFactor * 0.08, Math.min(1, dt * 8));
      const bracePitch = this.nitroActive ? -0.1 : this.isHardBraking ? 0.14 : 0;
      pm.rotation.x = THREE.MathUtils.lerp(pm.rotation.x, bracePitch, Math.min(1, dt * 7));

      if (pm.userData.speakTimer > 0) {
        pm.userData.speakTimer = Math.max(0, pm.userData.speakTimer - dt);
      }
      if (pm.userData.head) {
        const talking = pm.userData.speakTimer > 0;
        const targetYaw = talking ? 0.42 : Math.sin(time * 1.4 + pm.userData.phase) * 0.16;
        const targetPitch = talking ? Math.sin(time * 12 + pm.userData.phase) * 0.11 : 0;
        pm.userData.head.rotation.y = THREE.MathUtils.lerp(pm.userData.head.rotation.y, targetYaw, Math.min(1, dt * 7));
        pm.userData.head.rotation.x = THREE.MathUtils.lerp(pm.userData.head.rotation.x, targetPitch, Math.min(1, dt * 9));
      }
    });

    // Police beacon alternating flash
    if (this.beaconRedMat && this.beaconBlueMat) {
      const phase = Math.sin(time * 16) > 0;
      this.beaconRedMat.emissiveIntensity = phase ? 2.6 : 0.2;
      this.beaconBlueMat.emissiveIntensity = phase ? 0.2 : 2.6;
    }


    // Windshield wipers sweep when toggled on (K key)
    if (this.wiperPivots && this.wiperPivots.length > 0) {
      if (this.wipersOn && !this.broken) {
        this.wiperClock += dt * 5.8;
        const sweep = 0.5 - 0.5 * Math.cos(this.wiperClock);
        this.wiperAngle = 0.08 + sweep * 1.24;
      } else {
        this.wiperAngle = THREE.MathUtils.lerp(this.wiperAngle, 0.08, Math.min(1, dt * 10));
      }
      this.wiperPivots.forEach((wp) => {
        wp.rotation.z = this.wiperAngle;
      });
    }
    if (this._isFpsActive) {
      this._dashUpdateTimer -= dt;
      if (this._dashUpdateTimer <= 0) {
        this._dashUpdateTimer = 0.08;
        this._drawDashboardTexture(Math.abs(this.speed) * 3.1);
      }
    }

    for (let i = 0; i < this.exhaustFlameMeshes.length; i++) {
      const mat = this.exhaustFlameMeshes[i];
      mat.emissiveIntensity = this.nitroActive ? 2.4 : 0.55;
      mat.color.setHex(this.nitroActive ? 0x7dd3fc : 0x38f2ff);
    }

    const nightBoost = this.ambientDarkness;
    if (this.broken) {
      const blink = Math.sin(time * 8) > 0 ? 1.5 : 0.15;
      this.headlightMat.emissiveIntensity = 0.15;
      this.taillightMat.emissiveIntensity = blink;
      this.chargeStripMat.color.setHex(0xd64c3b);
      this.chargeStripMat.emissive.setHex(0xd64c3b);
      this.chargeStripMat.emissiveIntensity = blink;
      if (this.headLightL) this.headLightL.intensity = 0;
      if (this.headLightR) this.headLightR.intensity = 0;
      if (this.roofBeamLight) this.roofBeamLight.intensity = 0;
    } else {
      const beamPower = isDriven && nightBoost > 0.12 ? (nightBoost - 0.12) / 0.88 : 0;
      this.headlightMat.emissiveIntensity = isDriven ? 1.25 + nightBoost * 1.45 : 0.55;
      this.taillightMat.emissiveIntensity = throttle < 0 ? 1.85 : 0.85 + nightBoost * 0.45;
      const ready = this.pulseTimer <= 0;
      this.chargeStripMat.color.setHex(this.nitroActive ? 0xf97316 : ready ? 0x45c4b0 : 0xe08d22);
      this.chargeStripMat.emissive.setHex(this.nitroActive ? 0xea580c : ready ? 0x27948d : 0xb4620a);
      this.chargeStripMat.emissiveIntensity = this.nitroActive ? 2.0 : ready ? 1.25 : 0.5;
      const spotIntensity = beamPower * (this.battery <= 0.1 ? 16 : 44);
      if (this.headLightL) this.headLightL.intensity = spotIntensity;
      if (this.headLightR) this.headLightR.intensity = spotIntensity;
      if (this.roofBeamLight) {
        this.roofBeamLight.intensity = this.isUpgradeActive('roofLightBar') ? beamPower * 62 : 0;
      }
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.paintMat.emissive.setHex(0xd9382d);
      this.paintMat.emissiveIntensity = 0.5;
    } else if (VEHICLE_FIRE_ENABLED && this.onFire) {
      this.paintMat.emissive.setHex(0xff5500);
      this.paintMat.emissiveIntensity = 0.22 + Math.abs(Math.sin(time * 12)) * 0.24;
    } else {
      this.paintMat.emissive.setHex(0x000000);
      this.paintMat.emissiveIntensity = 0;
    }
  }

  dispose() {
    if (this.group) {
      if (this.scene) this.scene.remove(this.group);
      disposeObject3D(this.group, { skipTextures: this._persistentTextures });
    }
    if (this._mirrorTargets) {
      Object.values(this._mirrorTargets).forEach((rt) => rt?.dispose?.());
      this._mirrorTargets = null;
    }
    if (this._dashTex) {
      this._dashTex.dispose();
      this._dashTex = null;
    }
    this._persistentTextures?.clear?.();
  }
}
