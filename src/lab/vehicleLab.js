import * as THREE from 'three';
import { VEHICLE, VEHICLE_MODELS, VEHICLE_UPGRADES, VEHICLE_PART_META } from '../config.js';
import { EscapeVehicle, createDetachedPartMesh } from '../entities/vehicle.js';
import { PlayerCharacter } from '../entities/player.js';
import { ZombieManager } from '../entities/zombie.js';
import { ParticleSystem } from '../systems/particles.js';
import { CameraRig } from '../systems/cameraRig.js';
import { createBoulder, createFallenLog, createFlatTrailStone, createMudPuddle, createPineTree } from '../world/props.js';
import { icon } from '../ui/icons.js';

const DEFAULT_VEHICLE_CONFIG = {
  MAX_SPEED: VEHICLE.MAX_SPEED,
  REVERSE_SPEED: VEHICLE.REVERSE_SPEED,
  ACCEL: VEHICLE.ACCEL,
  BRAKE: VEHICLE.BRAKE,
  DRAG_ROAD: VEHICLE.DRAG_ROAD,
  TURN_RATE: VEHICLE.TURN_RATE,
  OFFROAD_SPEED_MULT: VEHICLE.OFFROAD_SPEED_MULT,
  MUD_SPEED_MULT: VEHICLE.MUD_SPEED_MULT,
  ROCKY_SPEED_MULT: VEHICLE.ROCKY_SPEED_MULT,
  BATTERY_DRAIN_MOVE: VEHICLE.BATTERY_DRAIN_MOVE,
};

const PAINT_SWATCHES = [
  { name: 'Çöl Okra (Varsayılan)', hex: 0xd97925, css: '#d97925' },
  { name: 'Orman Yeşili', hex: 0x4e731e, css: '#4e731e' },
  { name: 'Kutup Turkuaz', hex: 0x27948d, css: '#27948d' },
  { name: 'Kurtarma Kırmızısı', hex: 0xd64c3b, css: '#d64c3b' },
  { name: 'Taktik Gri', hex: 0x3b444c, css: '#3b444c' },
  { name: 'Kum Beji', hex: 0xc9a96e, css: '#c9a96e' },
];

const PASSENGER_PALETTE = [
  [0xe67e22, 0x3b82f6],
  [0xf1f5f9, 0x10b981],
  [0xec4899, 0xfacc15],
  [0x8b5cf6, 0x38bdf8],
  [0x16a34a, 0x854d0e],
  [0x06b6d4, 0xf59e0b],
  [0x92400e, 0x4d7c0f],
];

// Dedicated 240m x 224m Vehicle Proving Ground Height, Surface & Stunt Ramp Model
function createProvingGroundEnv() {
  const halfX = 112;
  const halfZ = 104;

  const ramps = [
    // Asymmetric Barrel-Roll / Flip Ramps in Stunt & Damage Arena (right-most lane x in [78, 108])
    { x: 86, z: 22, hw: 3.4, hl: 5.5, maxH: 2.35, rollDir: 1 },
    { x: 98, z: -12, hw: 3.4, hl: 5.5, maxH: 2.6, rollDir: -1 },
    { x: 92, z: -42, hw: 4.2, hl: 6.0, maxH: 2.8, rollDir: 0.7 },
  ];

  const getTerrainHeight = (x, z) => {
    // Stunt & Rollover wedge ramps
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      if (Math.abs(dx) <= r.hw && Math.abs(dz) <= r.hl) {
        // Slopes UP moving toward -Z (from z = r.z + hl to r.z - hl)
        const t = THREE.MathUtils.clamp((r.z + r.hl - z) / (r.hl * 2), 0, 1);
        const sideTwist = 0.5 + (dx / r.hw) * 0.5 * Math.sign(r.rollDir || 1);
        return t * r.maxH * THREE.MathUtils.clamp(sideTwist, 0.35, 1.35);
      }
    }

    // 1. Suspension Hills, Diagonal Articulation Moguls & Mountain Climb (left field: x in [-84, -28])
    if (x < -28 && x > -84 && z > -78 && z < 56) {
      const fx = THREE.MathUtils.smoothstep(x, -84, -74) * (1 - THREE.MathUtils.smoothstep(x, -36, -28));
      const fz = THREE.MathUtils.smoothstep(z, -78, -66) * (1 - THREE.MathUtils.smoothstep(z, 44, 56));
      const env = fx * fz;

      const diagMoguls =
        z > 4
          ? (Math.sin(z * 0.45 + x * 0.55) * 0.52 + Math.cos(z * 0.32 - x * 0.48) * 0.34) * env
          : 0;
      const bumps = z <= 4 && z > -18 ? Math.sin(z * 0.52) * 0.52 * env : 0;
      const hillDist = Math.hypot((x + 56) / 19, (z + 44) / 24);
      const hill = hillDist < 1 ? Math.cos(hillDist * Math.PI * 0.5) ** 2 * 5.6 : 0;
      const ridge =
        hillDist < 1 ? Math.sin(x * 0.35 + z * 0.25) * 0.45 * (1 - hillDist) : 0;
      return diagMoguls + bumps + hill + ridge;
    }

    // 2. Mud Lane slight trough (x in [-24, -10], z in [-78, 60])
    if (x >= -24 && x <= -10 && z >= -78 && z <= 60) {
      const u = 1 - Math.abs(x + 17) / 7;
      const v = THREE.MathUtils.smoothstep(z, -78, -70) * (1 - THREE.MathUtils.smoothstep(z, 52, 60));
      return -0.24 * Math.max(0, u) * v;
    }

    // 3. Rocky Lane washout bumps (x in [10, 24], z in [-78, 60])
    if (x >= 10 && x <= 24 && z >= -78 && z <= 60) {
      const u = 1 - Math.abs(x - 17) / 7;
      const v = THREE.MathUtils.smoothstep(z, -78, -70) * (1 - THREE.MathUtils.smoothstep(z, 52, 60));
      return (Math.sin(z * 0.55 + x * 0.4) * 0.22 + Math.cos(z * 0.35 - x * 0.5) * 0.16) * Math.max(0, u) * v;
    }

    return 0;
  };

  const getTerrainNormal = (x, z, target = new THREE.Vector3()) => {
    const e = 0.55;
    const hL = getTerrainHeight(x - e, z);
    const hR = getTerrainHeight(x + e, z);
    const hD = getTerrainHeight(x, z - e);
    const hU = getTerrainHeight(x, z + e);
    return target.set(hL - hR, 2 * e, hD - hU).normalize();
  };

  const getRampSurfaceState = (x, z) => {
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const dx = x - r.x;
      const lzFwd = r.z + r.hl - z;
      const length = r.hl * 2;
      if (Math.abs(dx) <= r.hw + 0.35 && lzFwd >= -0.4 && lzFwd <= length + 2.2) {
        const sideTwist = THREE.MathUtils.clamp(0.5 + (dx / r.hw) * 0.5 * Math.sign(r.rollDir || 1), 0.35, 1.35);
        const lipH = r.maxH * sideTwist;
        const planeY = (lzFwd / length) * lipH;
        return {
          onRamp: lzFwd >= 0 && lzFwd <= length,
          planeY,
          slopeAngle: Math.atan2(lipH, length),
          lzFwd,
          length,
        };
      }
    }
    return null;
  };

  const getRampImpulse = (x, z, speed, airY) => {
    if (airY > 0.35 || Math.abs(speed) < 9.0) return null;
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const lzFwd = r.z + r.hl - z;
      const length = r.hl * 2;
      if (Math.abs(x - r.x) <= r.hw + 0.35 && lzFwd >= length - 0.9 && lzFwd <= length + 1.5) {
        return {
          vy: Math.min(12.6, 6.8 + Math.abs(speed) * 0.26),
          rollVel: r.rollDir * (4.4 + Math.abs(speed) * 0.12),
          pitchVel: 1.4,
        };
      }
    }
    return null;
  };

  const getSurfaceInfo = (x, z) => {
    if (x >= -24 && x <= -10 && z >= -78 && z <= 60) {
      return {
        surface: 'mud',
        mud: 0.9,
        rocky: 0,
        speedMult: VEHICLE.MUD_SPEED_MULT,
        dragMult: 2.35,
        gripMult: 0.66,
        bumpiness: 0.45,
      };
    }
    if (x >= 10 && x <= 24 && z >= -78 && z <= 60) {
      return {
        surface: 'rocky',
        mud: 0,
        rocky: 0.92,
        speedMult: VEHICLE.ROCKY_SPEED_MULT,
        dragMult: 1.32,
        gripMult: 0.84,
        bumpiness: 0.92,
      };
    }
    if ((Math.abs(x) <= 8.5 && z >= -92 && z <= 82) || (Math.abs(x) <= 28 && (z > 62 || z < -80))) {
      return {
        surface: 'trail',
        mud: 0,
        rocky: 0,
        speedMult: 1.0,
        dragMult: 1.0,
        gripMult: 1.0,
        bumpiness: 0.16,
      };
    }
    return {
      surface: 'offroad',
      mud: 0,
      rocky: 0,
      speedMult: VEHICLE.OFFROAD_SPEED_MULT,
      dragMult: 1.65,
      gripMult: 0.84,
      bumpiness: 0.58,
    };
  };

  const clampBounds = (pos) => {
    let clamped = false;
    if (pos.x < -halfX) { pos.x = -halfX; clamped = true; }
    if (pos.x > halfX) { pos.x = halfX; clamped = true; }
    if (pos.z < -halfZ) { pos.z = -halfZ; clamped = true; }
    if (pos.z > halfZ) { pos.z = halfZ; clamped = true; }
    return clamped;
  };

  return {
    startX: 0,
    startZ: 68,
    startYaw: 0,
    ramps,
    getRoadCenterX: () => 0,
    getTerrainHeight,
    getTerrainNormal,
    getRampImpulse,
    getRampSurfaceState,
    getSurfaceInfo,
    clampBounds,
  };
}

export class VehicleLab {
  constructor(ctx) {
    this.ctx = ctx;
    this.meta = {
      id: 'vehicle',
      badge: 'DEPT 02',
      title: 'Araç Sürüş, Garaj & Hasar Labı',
      desc: '9 garaj modifiyesi, 5 araç, kokpit direksiyon elleri/aynalar, combo-nitro, dev lastik prop geçişi ve takla/parça tamir mekaniği.',
      uses3D: true,
    };

    this.initialized = false;
    this.scene = null;
    this.camera = null;
    this.env = createProvingGroundEnv();
    this.colliders = [];

    this.inVehicle = true;
    this.doorAnim = null; // { type: 'exit'|'enter', t, duration, startPos, endPos, startEye, endEye, lookFwd }
    this.repairAnim = null; // { partKey, fallenIdx, t, duration }
    this.carryingPart = null; // { partKey, label, mesh }
    this.detachedParts = []; // { partKey, label, mesh, ring, pos, vel, rotVel }
    this.flipHelpers = [];
    this.cameraMode = 'top3p'; // 'top3p' | 'fp' | 'orbit'
    this.orbitYaw = 0.65;
    this.orbitPitch = 0.34;
    this.orbitDist = 11.0;
    this.autoTurntable = false;
    this.mouseLookEnabled = true;
    this.dragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this._fpLastMouse = null;

    this.passengerCount = 1;
    this.activeModelId = 'pickup';
    this.activePaintHex = PAINT_SWATCHES[0].hex;
    this.showOBB = false;
    this.perks = new Set();

    this.peakKmh = 0;
    this.dustTimer = 0;
    this.nitroFlameTimer = 0;
    this.tireSmokeTimer = 0;
    this.trackTimer = 0;
    this._hudTimer = 0;
  }

  _initScene() {
    if (this.initialized) return;
    this.initialized = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fc2e6);
    this.scene.fog = new THREE.Fog(0xb6d0e6, 95, 290);

    const { width, height } = this.ctx.getSize();
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.2, 420);
    this.cameraRig = new CameraRig(this.camera);

    const hemi = new THREE.HemisphereLight(0xd9ecff, 0x627a34, 0.94);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 1.55);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    const d = 64;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this._buildProvingGroundMesh();

    this.particles = new ParticleSystem(this.scene);
    this.vehicle = new EscapeVehicle(this.scene, this.env, { modelId: this.activeModelId });
    this.player = new PlayerCharacter(this.scene, this.env);
    this.zombies = new ZombieManager(this.scene, this.colliders, { env: this.env, autoSpawn: false });

    this._rebuildObbWireframe();
    this._setPassengerCount(this.passengerCount);
    this._spawnComboLineup(6);
  }

  _rebuildObbWireframe() {
    if (this.obbWire && this.vehicle) {
      this.vehicle.group.remove(this.obbWire);
    }
    const hw = this.vehicle.halfW;
    const hl = this.vehicle.halfL;
    const obbGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(hw * 2, 2.2, hl * 2));
    this.obbWire = new THREE.LineSegments(obbGeo, new THREE.LineBasicMaterial({ color: 0x38f2ff }));
    this.obbWire.position.y = 1.2;
    this.obbWire.visible = this.showOBB;
    this.vehicle.group.add(this.obbWire);
  }

  _buildProvingGroundMesh() {
    const sizeX = 240;
    const sizeZ = 224;
    const segX = 128;
    const segZ = 120;

    const geo = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, this.env.getTerrainHeight(x, z));
    }

    const nonIdx = geo.toNonIndexed();
    nonIdx.computeVertexNormals();
    const pAttr = nonIdx.attributes.position;
    const colors = new Float32Array(pAttr.count * 3);

    const cTrail = new THREE.Color(0xd5be96);
    const cTrailStripe = new THREE.Color(0xf4eee0);
    const cMud = new THREE.Color(0x523c28);
    const cRocky = new THREE.Color(0x8a8694);
    const cGrass = new THREE.Color(0x82ae34);
    const cHill = new THREE.Color(0x9a8f6f);
    const cStuntRamp = new THREE.Color(0xe08d22);
    const cCrashZone = new THREE.Color(0xb45344);
    const tmp = new THREE.Color();

    for (let i = 0; i < pAttr.count; i += 3) {
      const cx = (pAttr.getX(i) + pAttr.getX(i + 1) + pAttr.getX(i + 2)) / 3;
      const cz = (pAttr.getZ(i) + pAttr.getZ(i + 1) + pAttr.getZ(i + 2)) / 3;
      const cy = (pAttr.getY(i) + pAttr.getY(i + 1) + pAttr.getY(i + 2)) / 3;

      const onRamp = this.env.ramps.some(
        (r) => Math.abs(cx - r.x) <= r.hw && Math.abs(cz - r.z) <= r.hl
      );

      const surf = this.env.getSurfaceInfo(cx, cz).surface;
      if (onRamp) {
        tmp.copy(Math.abs(((cz * 1.4) | 0) % 2) === 0 ? cStuntRamp : cCrashZone);
      } else if (cx >= 78 && cx <= 108 && cz >= -75 && cz <= 55) {
        tmp.copy(cTrail).offsetHSL(0, 0, -0.08);
      } else if (surf === 'mud') {
        tmp.copy(cMud);
      } else if (surf === 'rocky') {
        tmp.copy(cRocky);
      } else if (surf === 'trail') {
        const modZ = Math.abs(((cz % 20) + 20) % 20);
        tmp.copy(Math.abs(cx) < 7.8 && modZ < 1.3 ? cTrailStripe : cTrail);
      } else {
        tmp.copy(cy > 1.3 ? cHill : cGrass);
      }

      const jitter = (Math.sin(cx * 1.4 + cz * 1.9) * 0.5 + 0.5) * 0.04 - 0.02;
      tmp.offsetHSL(0, 0, jitter);

      for (let k = 0; k < 3; k++) {
        colors[(i + k) * 3] = tmp.r;
        colors[(i + k) * 3 + 1] = tmp.g;
        colors[(i + k) * 3 + 2] = tmp.b;
      }
    }

    nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(
      nonIdx,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        flatShading: true,
      })
    );
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    [-55, -20, 15, 42].forEach((z) => {
      const p = createMudPuddle(4.8, 12.0);
      p.position.set(-17, this.env.getTerrainHeight(-17, z) + 0.06, z);
      this.scene.add(p);
    });

    for (let z = -70; z <= 52; z += 6) {
      const sx = 17 + Math.sin(z * 1.7) * 4.2;
      const st = createFlatTrailStone(0.55 + ((Math.abs(z) * 13) % 5) * 0.1, z % 12 === 0);
      st.position.set(sx, this.env.getTerrainHeight(sx, z) - 0.02, z);
      this.scene.add(st);
    }

    // Slalom & Climbable Props (boulders & fallen logs — monsterWheels climbs RIGHT OVER THEM!)
    const slalomPositions = [
      { x: 42, z: 32, type: 'boulder', r: 1.2 },
      { x: 52, z: 16, type: 'boulder', r: 1.2 },
      { x: 42, z: 0, type: 'boulder', r: 1.2 },
      { x: 52, z: -16, type: 'boulder', r: 1.2 },
      { x: 42, z: -32, type: 'boulder', r: 1.2 },
      { x: 52, z: -48, type: 'boulder', r: 1.2 },
      { x: 62, z: 22, type: 'log', r: 1.0 },
      { x: 62, z: 4, type: 'log', r: 1.0 },
      { x: 62, z: -24, type: 'log', r: 1.0 },
    ];
    slalomPositions.forEach((ob) => {
      if (ob.type === 'boulder') {
        const rock = createBoulder(ob.r, false);
        rock.position.set(ob.x, this.env.getTerrainHeight(ob.x, ob.z) - 0.15, ob.z);
        this.scene.add(rock);
        this.colliders.push({
          x: ob.x,
          z: ob.z,
          radius: ob.r * 0.85,
          kind: 'boulder',
          climbable: true,
          propHeight: ob.r * 0.65,
        });
      } else {
        const log = createFallenLog(5.0, 0.44);
        log.position.set(ob.x, this.env.getTerrainHeight(ob.x, ob.z), ob.z);
        this.scene.add(log);
        [-1.6, 0, 1.6].forEach((ox) => {
          this.colliders.push({
            x: ob.x + ox,
            z: ob.z,
            radius: 0.65,
            kind: 'log',
            climbable: true,
            propHeight: 0.5,
          });
        });
      }
    });

    // Concrete Crash & Damage Test Barriers in Stunt/Crash Arena (x in [82, 102], z in [-68, -50])
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd64c3b, roughness: 0.65, flatShading: true });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65, flatShading: true });
    [
      { x: 86, z: 66 },
      { x: 86, z: -60 },
      { x: 98, z: -64 },
      { x: 92, z: -72 },
    ].forEach((cw) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.45, 1.4), wallMat);
      base.position.y = 0.72;
      base.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.25, 1.46), stripeMat);
      cap.position.y = 1.46;
      grp.add(base, cap);
      grp.position.set(cw.x, this.env.getTerrainHeight(cw.x, cw.z), cw.z);
      this.scene.add(grp);
      this.colliders.push({ x: cw.x, z: cw.z, radius: 1.65, damageWall: true, climbable: false });
    });

    for (let i = -104; i <= 104; i += 16) {
      [
        [i, -108],
        [i, 108],
        [-116, i * 0.95],
        [116, i * 0.95],
      ].forEach(([tx, tz]) => {
        const t = createPineTree(1.1 + (Math.abs(tx + tz) % 4) * 0.14, Math.abs(tx) % 3 === 0 ? 1 : 0);
        t.position.set(tx, -0.1, tz);
        this.scene.add(t);
      });
    }
  }

  _spawnComboLineup(count = 6) {
    const fwdX = -Math.sin(this.vehicle.yaw);
    const fwdZ = -Math.cos(this.vehicle.yaw);
    const rightX = Math.cos(this.vehicle.yaw);
    const rightZ = -Math.sin(this.vehicle.yaw);
    const variants = ['casual', 'worker', 'office', 'runner', 'bruiser'];

    for (let i = 0; i < count; i++) {
      const dist = 16 + i * 7.5;
      const lat = Math.sin(i * 1.3) * 1.4;
      const zx = this.vehicle.position.x + fwdX * dist + rightX * lat;
      const zz = this.vehicle.position.z + fwdZ * dist + rightZ * lat;
      this.zombies.spawnZombieAt(zx, zz, variants[i % variants.length], false, this.colliders);
    }
  }

  _setPassengerCount(count) {
    this.passengerCount = count;
    this.vehicle.clearPassengers();
    for (let i = 0; i < count; i++) {
      const [coat, hat] = PASSENGER_PALETTE[i % PASSENGER_PALETTE.length];
      this.vehicle.addPassengerVisual(coat, hat);
    }
    const maxS = this.vehicle.spec.maxSeats;
    const lbl = document.getElementById('veh-pass-val');
    if (lbl) lbl.textContent = `${count} / ${maxS}${count > maxS ? ' (AŞIRI YÜK)' : ''}`;
  }

  _spawnDetachedPart(partKey, dropPos) {
    const mesh = createDetachedPartMesh(partKey, this.vehicle.paintHex);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.85, 16),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    const holder = new THREE.Group();
    holder.add(mesh, ring);
    const floorY = this.env.getTerrainHeight(dropPos.x, dropPos.z);
    const pos = new THREE.Vector3(dropPos.x, floorY + 0.65, dropPos.z);
    holder.position.copy(pos);
    this.scene.add(holder);

    this.detachedParts.push({
      partKey,
      label: VEHICLE_PART_META[partKey] || partKey,
      holder,
      mesh,
      pos,
      vel: new THREE.Vector3((Math.random() - 0.5) * 7.5, 4.8 + Math.random() * 2.5, (Math.random() - 0.5) * 7.5),
      rotVel: (Math.random() - 0.5) * 7,
    });
    this.ctx.toast(`${VEHICLE_PART_META[partKey] || partKey} koptu ve yere düştü! İnip [F] ile al.`, 'horde');
  }

  _clearDetachedParts() {
    this.detachedParts.forEach((dp) => this.scene.remove(dp.holder));
    this.detachedParts = [];
    if (this.carryingPart) {
      this.player.setCarriedPart(null);
      this.carryingPart = null;
    }
  }

  _applyImpactPartDamage(severity, zone = 'front') {
    const res = this.vehicle.applyDirectionalCrash(zone, severity, {
      onPartDetach: (pk, pos) => this._spawnDetachedPart(pk, pos),
    });
    res.hits.forEach((h) => {
      if (!h.detached) {
        const st = this.vehicle.getAllPartStatus().find((s) => s.key === h.key);
        if (st) {
          this.ctx.toast(`${VEHICLE_PART_META[h.key] || h.key} hasar aldı (%${Math.round(st.hp)}).`, 'scrap');
        }
      }
    });
    if (res.broke || this.vehicle.broken) {
      this.ctx.sound.playNegativeChoice();
      this.ctx.toast('Araç ağır hasardan durdu! İnip parçaları topla ve tamir et.', 'horde');
    }
    this._refreshPartHealthDOM();
  }

  _restoreDefaults() {
    Object.assign(VEHICLE, DEFAULT_VEHICLE_CONFIG);
  }

  _spawnPopup(worldPos, text, color = '#f5c056') {
    if (!this.camera) return;
    const proj = worldPos.clone().add(new THREE.Vector3(0, 2.3, 0)).project(this.camera);
    if (proj.z > 1) return;
    const { width, height } = this.ctx.getSize();
    const x = (proj.x * 0.5 + 0.5) * width;
    const y = (-proj.y * 0.5 + 0.5) * height;
    const el = document.createElement('div');
    el.className = 'comic-pop';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    this.ctx.overlayLayer.appendChild(el);
    setTimeout(() => el.remove(), 880);
  }

  _updateFloatingPrompt(text = '') {
    let el = document.getElementById('veh-context-prompt');
    if (!text) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'veh-context-prompt';
      el.className = 'context-prompt';
      el.style.position = 'absolute';
      el.style.bottom = '54px';
      el.style.left = '50%';
      el.style.transform = 'translateX(-50%)';
      el.style.zIndex = '18';
      this.ctx.overlayLayer.appendChild(el);
    }
    el.textContent = text;
  }

  mount() {
    this._initScene();
    this._renderInspector();
    this._updateKeyHints();
    this.cameraRig.initialized = false;
  }

  unmount() {
    this.ctx.sound.updateEngine(0, false, false);
    this.dragging = false;
    this._fpLastMouse = null;
    this._updateFloatingPrompt('');
  }

  reset() {
    this._restoreDefaults();
    this._clearDetachedParts();
    this._clearFlipHelpers();
    this.doorAnim = null;
    this.repairAnim = null;
    this.inVehicle = true;
    this.player.hideInVehicle();
    this.vehicle.setDoorOpenProgress(0);
    this.vehicle.setDriverVisible(this.cameraMode !== 'fp');
    this.vehicle.setHandsVisible(true);
    this.vehicle.setPose(this.env.startX, this.env.startZ, this.env.startYaw);
    this.vehicle.resetAllParts();
    this.vehicle.battery = this.vehicle.maxBattery;
    this.vehicle.nitro = 25;
    this.vehicle.comboCount = 0;
    this.vehicle.comboTimer = 0;
    this.vehicle.pulseTimer = 0;
    this._setPassengerCount(this.passengerCount);
    this.peakKmh = 0;
    this.zombies.clearAll();
    this._spawnComboLineup(6);
    this.cameraRig.initialized = false;
    this.cameraRig.resetHeadLook();
    this._renderInspector();
    this._updateKeyHints();
  }

  resize(width, height) {
    if (!this.camera) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  _updateKeyHints() {
    if (!this.inVehicle) {
      this.ctx.setKeyHints([
        { key: 'W A S D', label: 'Yürüyüş' },
        { key: 'F', label: 'Parça Al / Tamir Et' },
        { key: 'T', label: 'Ters Aracı Düzelt' },
        { key: 'E', label: 'Araca Bin (Kapı Anim)' },
        { key: 'C', label: 'Kamera' },
      ]);
      return;
    }
    const hints =
      this.cameraMode === 'fp'
        ? [
            { key: 'W A S D', label: 'Sürüş' },
            { key: 'OKLAR / FARE', label: 'İç Bakış & Aynalar' },
            { key: '- / +', label: 'Bakış Açısı' },
            { key: 'SPACE / SHIFT', label: 'Drift / Nitro' },
            { key: 'H / K', label: 'Korna / Silecek' },
            { key: 'E / C', label: 'Kapı İn / Kamera' },
          ]
        : [
            { key: 'W A S D', label: 'Sürüş / Fren' },
            { key: 'SPACE', label: 'Drift' },
            { key: 'SHIFT', label: 'Nitro Boost' },
            { key: 'H', label: 'Normal Korna' },
            { key: 'E', label: 'Kapı Aç & İn' },
            { key: 'C', label: 'Kamera' },
          ];
    this.ctx.setKeyHints(hints);
  }

  _toggleVehicleAnimated() {
    if (this.doorAnim || this.repairAnim) return;
    this.ctx.sound.unlock();

    if (this.inVehicle) {
      this.vehicle.speed *= 0.15;
      const exitPos = this.vehicle.getExitPosition(this.colliders);
      const poses = this.vehicle.getDoorEntryPoses();
      this.player.spawnAt(poses.thresholdEye.clone().setY(this.env.getTerrainHeight(exitPos.x, exitPos.z)), this.vehicle.yaw);
      this.player.group.visible = this.cameraMode !== 'fp';
      this.vehicle.setDriverVisible(false);
      this.vehicle.setHandsVisible(false);
      this.ctx.sound.playDoorToggle(false);
      this.doorAnim = {
        type: 'exit',
        t: 0,
        duration: 0.72,
        startPos: poses.thresholdEye.clone().setY(exitPos.y),
        endPos: exitPos.clone(),
        poses,
      };
    } else {
      const dist = Math.hypot(
        this.player.position.x - this.vehicle.position.x,
        this.player.position.z - this.vehicle.position.z
      );
      if (dist > 5.8) {
        this.ctx.toast(`Araca binmek için yaklaş (${Math.round(dist)}m).`, 'car');
        return;
      }
      if (this.vehicle.isFlipped) {
        this.ctx.toast('Araç ters dönmüş! Önce [T] ile düzelt.', 'flip');
        return;
      }
      const poses = this.vehicle.getDoorEntryPoses();
      this.ctx.sound.playDoorToggle(true);
      this.doorAnim = {
        type: 'enter',
        t: 0,
        duration: 0.68,
        startPos: this.player.position.clone(),
        endPos: poses.thresholdEye.clone().setY(this.vehicle.position.y),
        poses,
      };
    }
  }

  _tryInteractOnFoot() {
    if (this.inVehicle || this.doorAnim || this.repairAnim) return;
    const carDist = Math.hypot(
      this.player.position.x - this.vehicle.position.x,
      this.player.position.z - this.vehicle.position.z
    );

    // 1. If carrying a fallen part & near vehicle -> attach and animated repair!
    if (this.carryingPart && carDist <= 5.2) {
      this.repairAnim = {
        partKey: this.carryingPart.partKey,
        fromCarry: true,
        t: 0,
        duration: 1.3,
        sparkTimer: 0,
      };
      this.player.setCarriedPart(null);
      this.player.setRepairAnim(true);
      this.ctx.sound.playGarageInstall();
      this.ctx.toast(`${this.carryingPart.label} takılıyor ve tamir ediliyor...`, 'wrench');
      return;
    }

    // 2. If not carrying, check nearby fallen part on ground
    if (!this.carryingPart) {
      let bestIdx = -1;
      let bestD = 3.4;
      for (let i = 0; i < this.detachedParts.length; i++) {
        const dp = this.detachedParts[i];
        const d = Math.hypot(this.player.position.x - dp.pos.x, this.player.position.z - dp.pos.z);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1) {
        const dp = this.detachedParts[bestIdx];
        this.scene.remove(dp.holder);
        this.detachedParts.splice(bestIdx, 1);
        const carryMesh = createDetachedPartMesh(dp.partKey, this.vehicle.paintHex);
        this.player.setCarriedPart(carryMesh);
        this.carryingPart = { partKey: dp.partKey, label: dp.label };
        this.ctx.sound.playPickup();
        this.ctx.toast(`${dp.label} alındı! Aracın yanına getirip [F] ile tak.`, 'wrench');
        return;
      }
    }

    // 3. Standing next to vehicle -> repair ONLY attached damaged parts; fallen parts MUST be carried back!
    if (carDist <= 5.2) {
      const worstAttached = this.vehicle.getMostDamagedAttachedPart();
      if (worstAttached) {
        const pk = worstAttached.key;
        this.repairAnim = {
          partKey: pk,
          fromCarry: false,
          t: 0,
          duration: 1.45,
          sparkTimer: 0,
        };
        this.player.setRepairAnim(true);
        this.ctx.sound.playGarageInstall();
        this.ctx.toast(`${VEHICLE_PART_META[pk] || 'Parça'} animasyonla tamir ediliyor...`, 'wrench');
        return;
      }
      if (this.detachedParts.length > 0) {
        const first = this.detachedParts[0];
        this.ctx.toast(`Kopan parça yerde! Önce düşen ${first.label} parçasını [F] ile alıp getir.`, 'horde');
        return;
      }
      const missingFallback = this.vehicle.getFirstDetachedPart();
      if (missingFallback) {
        this.repairAnim = {
          partKey: missingFallback.key,
          fromCarry: false,
          t: 0,
          duration: 1.6,
          sparkTimer: 0,
        };
        this.player.setRepairAnim(true);
        this.ctx.sound.playGarageInstall();
        return;
      }
      this.ctx.toast('Araçtaki tüm parçalar sağlam.', 'hull');
    }
  }

  _triggerCarHorn() {
    this.ctx.sound.unlock();
    if (this.vehicle.pulseTimer > 0) return;
    this.vehicle.pulseTimer = 0.45;
    const hasBeacon = this.vehicle.isUpgradeActive('policeBeacon');
    this.ctx.sound.playCarHorn(hasBeacon);
    this._spawnPopup(this.vehicle.position, hasBeacon ? 'VİU-BİİP!' : 'BİP-BİİP!', '#f5c056');
    this.ctx.toast(hasBeacon ? 'Acil siren & korna çaldı.' : 'Korna çaldı.', 'horn');
  }

  _createHelperFigure(coatColor, hatColor) {
    const g = new THREE.Group();
    const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, flatShading: true });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, flatShading: true });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c49c, flatShading: true });
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, flatShading: true });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.54, 0.32), coatMat);
    torso.position.y = 0.88;
    torso.rotation.x = 0.45;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.56, 0.2), pantsMat);
    legL.position.set(-0.12, 0.28, 0.08);
    legL.rotation.x = -0.3;
    const legR = legL.clone();
    legR.position.x = 0.12;
    legR.rotation.x = 0.3;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.14), coatMat);
    armL.position.set(-0.3, 0.96, -0.22);
    armL.rotation.x = 1.35;
    const armR = armL.clone();
    armR.position.x = 0.3;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
    head.position.set(0, 1.32, -0.14);
    const hat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), hatMat);
    hat.position.set(0, 1.56, -0.14);
    g.add(torso, legL, legR, armL, armR, head, hat);
    g.userData = { armL, armR };
    return g;
  }

  _clearFlipHelpers() {
    if (this.flipHelpers) {
      this.flipHelpers.forEach((h) => this.scene.remove(h));
      this.flipHelpers = [];
    }
    if (this.player) this.player.setPushAnim(false);
  }

  _startCrewFlip() {
    if (this.inVehicle) {
      this.ctx.toast('Aracı çevirmek için önce [E] ile araçtan in!', 'doorExit');
      return;
    }
    if (!this.vehicle.isFlipped && Math.abs(this.vehicle.rollAngle) < 0.4) {
      this.ctx.toast('Araç zaten düz duruyor.', 'car');
      return;
    }
    const carDist = Math.hypot(
      this.player.position.x - this.vehicle.position.x,
      this.player.position.z - this.vehicle.position.z
    );
    if (carDist > 5.8) {
      this.ctx.toast('Aracı çevirmek için yanına yaklaş.', 'flip');
      return;
    }
    if (this.vehicle.flipAnim) return;

    const crew = 1 + this.passengerCount;
    this.vehicle.flipUpright(crew);

    const dx = this.vehicle.position.x - this.player.position.x;
    const dz = this.vehicle.position.z - this.player.position.z;
    this.player.yaw = Math.atan2(-dx, -dz);
    this.player.group.rotation.y = this.player.yaw;
    this._clearFlipHelpers();
    this.player.setPushAnim(true);

    const cosY = Math.cos(this.vehicle.yaw);
    const sinY = Math.sin(this.vehicle.yaw);
    for (let i = 0; i < this.passengerCount; i++) {
      const [coat, hat] = PASSENGER_PALETTE[i % PASSENGER_PALETTE.length];
      const helper = this._createHelperFigure(coat, hat);
      const side = i % 2 === 0 ? -1 : 1;
      const lx = side * (this.vehicle.halfW + 0.85);
      const lz = -0.9 + Math.floor(i / 2) * 1.15;
      const hx = this.vehicle.position.x + lx * cosY + lz * sinY;
      const hz = this.vehicle.position.z - lx * sinY + lz * cosY;
      const hy = this.env.getTerrainHeight(hx, hz);
      helper.position.set(hx, hy, hz);
      helper.rotation.y = Math.atan2(-(this.vehicle.position.x - hx), -(this.vehicle.position.z - hz));
      this.scene.add(helper);
      this.flipHelpers.push(helper);
    }

    this.ctx.toast(
      this.passengerCount > 0
        ? `Araç çevriliyor (${crew} kişi birlikte itiyor)...`
        : 'Araç tek başına çevriliyor (yolcu olsa daha hızlı olur)...',
      'flip'
    );
  }

  _cycleCamera() {
    const order = ['top3p', 'fp', 'orbit'];
    const idx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this._setCameraMode(order[idx]);
  }

  _setCameraMode(mode) {
    this.cameraMode = mode;
    this._fpLastMouse = null;
    if (mode !== 'orbit') {
      this.cameraRig.mode = mode;
      this.cameraRig.initialized = false;
      if (mode === 'fp') this.cameraRig.resetHeadLook();
    }
    this.vehicle.setDriverVisible(this.inVehicle && mode !== 'fp');
    this._updateKeyHints();
    document.querySelectorAll('.veh-cam-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === mode);
    });
    const fpCtrl = document.getElementById('veh-fp-controls');
    if (fpCtrl) fpCtrl.classList.toggle('hidden', mode !== 'fp');
  }

  _teleportZone(zoneId) {
    const poses = {
      drag: [0, 68, 0],
      mud: [-17, 50, 0],
      rocky: [17, 50, 0],
      hills: [-56, 48, 0],
      slalom: [47, 52, 0],
      stunt: [86, 54, 0],
    };
    const p = poses[zoneId] || poses.drag;
    if (!this.inVehicle) {
      this.inVehicle = true;
      this.player.hideInVehicle();
      this.vehicle.setDriverVisible(this.cameraMode !== 'fp');
      this.vehicle.setHandsVisible(true);
    }
    this.vehicle.setPose(p[0], p[1], p[2]);
    this.peakKmh = 0;
    this.cameraRig.initialized = false;
  }

  _selectModel(modelId) {
    this.activeModelId = modelId;
    this.vehicle.setVehicleModel(modelId, false);
    this.activePaintHex = this.vehicle.paintHex;
    this._rebuildObbWireframe();
    this._setPassengerCount(Math.min(this.passengerCount, this.vehicle.spec.maxSeats));
    this.ctx.sound.playGarageInstall();
    this.ctx.toast(`Araç seçildi: ${this.vehicle.spec.name}`, 'car');
    this._renderInspector();
  }

  _refreshPartHealthDOM() {
    const el = document.getElementById('veh-parts-grid');
    if (!el) return;
    el.innerHTML = this.vehicle
      .getAllPartStatus()
      .map(({ key, hp }) => {
        const cls = hp <= 0 ? 'part-off' : hp < 60 ? 'part-bent' : 'part-ok';
        const txt = hp <= 0 ? 'KOPTU' : `${Math.round(hp)}%`;
        return `<div class="stat-box ${cls}"><span class="stat-k">${VEHICLE_PART_META[key] || key}</span><span class="stat-v">${txt}</span></div>`;
      })
      .join('');
  }

  _renderInspector() {
    const body = this.ctx.inspectorBody;
    const spec = this.vehicle.spec;
    const stats = this.vehicle.getEffectiveStats();

    body.innerHTML = `
      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('garage', 13)} Garaj: Araç Modelleri (5 Araç)</span>
          <span class="lab-card-meta">${spec.maxSeats} Koltuk</span>
        </div>
        <div class="garage-model-list">
          ${VEHICLE_MODELS.map(
            (m) => `
            <button class="garage-model-btn ${m.id === this.activeModelId ? 'active' : ''}" data-model="${m.id}">
              <div class="gm-top">
                <span class="gm-name">${m.name}</span>
                <span class="gm-cap">${m.maxSeats} Kişi</span>
              </div>
              <div class="gm-bars">
                <span>Hız ${Math.round(m.maxSpeed * 3.1)}</span>
                <span>Zırh ${m.maxHull}</span>
                <span>Bat ${m.maxBattery}</span>
              </div>
            </button>`
          ).join('')}
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('sliders', 13)} Garaj Yükseltmeleri (9 Parça)</span>
          <button id="veh-btn-allup" class="lab-btn" style="min-height:22px;padding:2px 7px;font-size:10px">Hepsini Tak</button>
        </div>
        <div class="upgrade-list">
          ${VEHICLE_UPGRADES.map((u) => {
            const active = !!this.vehicle.upgrades[u.id];
            return `
            <button class="upgrade-btn ${active ? 'active' : ''}" data-up="${u.id}">
              <span class="up-ico">${icon(u.icon, 14)}</span>
              <span class="up-text">
                <span class="up-name">${u.name}</span>
                <span class="up-desc">${u.desc}</span>
              </span>
              <span class="up-state">${active ? 'TAKILI' : u.badge}</span>
            </button>`;
          }).join('')}
        </div>
        <div class="slider-top" style="margin-top:4px">
          <span class="slider-lbl">Kasa Boya Rengi</span>
        </div>
        <div class="swatch-row">
          ${PAINT_SWATCHES.map(
            (sw) =>
              `<button class="paint-swatch ${sw.hex === this.activePaintHex ? 'active' : ''}" data-hex="${sw.hex}" style="background:${sw.css}" title="${sw.name}"></button>`
          ).join('')}
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('camera3p', 13)} Kamera, Kokpit &amp; Kapı Testi</span>
        </div>
        <div class="lab-btn-grid cols-3">
          <button class="lab-btn veh-cam-btn ${this.cameraMode === 'top3p' ? 'active' : ''}" data-cam="top3p">3. Kişi</button>
          <button class="lab-btn veh-cam-btn ${this.cameraMode === 'fp' ? 'active' : ''}" data-cam="fp">Kokpit</button>
          <button class="lab-btn veh-cam-btn ${this.cameraMode === 'orbit' ? 'active' : ''}" data-cam="orbit">Garaj / Orbit</button>
        </div>
        <div class="lab-btn-grid">
          <button id="veh-btn-door" class="lab-btn btn-ochre">${icon('doorExit', 12)} ${this.inVehicle ? 'Kapı Aç & İn (E)' : 'Araca Bin (E)'}</button>
          <button id="veh-btn-flip" class="lab-btn">${icon('flip', 12)} Aracı Düzelt (T)</button>
        </div>
        <div id="veh-fp-controls" class="${this.cameraMode === 'fp' ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:6px">
          <div class="lab-note">
            <strong>Kokpit Modu:</strong> <b>W A S D</b> sürer (direksiyon elleri döner). <b>Oklar / Fare</b> ile aynalar ve yan yolcuyu izle!
          </div>
          <div class="lab-btn-grid">
            <button id="veh-btn-centercam" class="lab-btn">${icon('centerView', 12)} Bakışı Ortala (V)</button>
            <button id="veh-btn-copilot" class="lab-btn btn-pine">+1 Yanıma Yolcu</button>
          </div>
          <label class="toggle-row">
            <span>Fare ile Kafa Hareketi</span>
            <input id="veh-tog-mouselook" type="checkbox" ${this.mouseLookEnabled ? 'checked' : ''} />
          </label>
        </div>
        <label class="toggle-row">
          <span>Garaj Turntable (Otomatik Döndür)</span>
          <input id="veh-tog-turn" type="checkbox" ${this.autoTurntable ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>OBB Çarpışma Kutusunu Göster</span>
          <input id="veh-tog-obb" type="checkbox" ${this.showOBB ? 'checked' : ''} />
        </label>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('target', 13)} Test Parkurları, Takla &amp; Hasar</span>
        </div>
        <div class="lab-btn-grid cols-3">
          <button class="lab-btn veh-tp-btn" data-zone="drag">Düz Pist</button>
          <button class="lab-btn veh-tp-btn" data-zone="mud">Çamur</button>
          <button class="lab-btn veh-tp-btn" data-zone="rocky">Kayalık</button>
          <button class="lab-btn veh-tp-btn" data-zone="hills">Dağ / Engebe</button>
          <button class="lab-btn veh-tp-btn" data-zone="slalom">Prop Geçişi</button>
          <button class="lab-btn veh-tp-btn btn-alert" data-zone="stunt">Takla &amp; Hasar</button>
        </div>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Yolcu Sayısı (Yan Koltuk + Kasa)</span>
            <span id="veh-pass-val" class="slider-val">${this.passengerCount} / ${spec.maxSeats}</span>
          </div>
          <input id="veh-pass" class="lab-range" type="range" min="0" max="7" step="1" value="${this.passengerCount}" />
        </div>
        <div class="lab-btn-grid">
          <button id="veh-btn-crash" class="lab-btn btn-alert">Ön / Arka Hasar</button>
          <button id="veh-btn-detach" class="lab-btn btn-alert">Parça Kopar</button>
          <button id="veh-btn-repair" class="lab-btn btn-pine">${icon('wrench', 12)} Tümünü Tamir</button>
          <button id="veh-btn-horn" class="lab-btn">${icon('horn', 12)} Korna (H)</button>
          <button id="veh-btn-wipers" class="lab-btn">Silecek (K)</button>
          <button id="veh-btn-nitro" class="lab-btn btn-teal">${icon('nitro', 12)} Nitro %100</button>
          <button id="veh-btn-spawnz" class="lab-btn btn-ochre">+6 Combo Sürü</button>
          <button id="veh-btn-clearz" class="lab-btn">${icon('trash', 12)} Hedef Sil</button>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('wrench', 13)} Parça Sağlığı &amp; Düşen Parçalar</span>
        </div>
        <div id="veh-parts-grid" class="stat-grid cols-3"></div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('stamina', 13)} Canlı Telemetri &amp; 4-Teker Süspansiyon</span>
        </div>
        <div class="stat-grid">
          <div class="stat-box"><span class="stat-k">Hız / Zirve</span><span id="veh-st-spd" class="stat-v">0 / 0 km/s</span></div>
          <div class="stat-box"><span class="stat-k">Nitro / Combo</span><span id="veh-st-nitro" class="stat-v">25% / x0</span></div>
          <div class="stat-box"><span class="stat-k">Yüzey</span><span id="veh-st-surf" class="stat-v">TRAIL</span></div>
          <div class="stat-box"><span class="stat-k">Kapasite / MaxHız</span><span class="stat-v">${stats.maxSeats} Kişi / ${Math.round(stats.maxSpeed * 3.1)} km/s</span></div>
          <div class="stat-box"><span class="stat-k">Ön Teker (FL/FR)</span><span id="veh-st-susp-f" class="stat-v">0 / 0 cm</span></div>
          <div class="stat-box"><span class="stat-k">Arka Teker (RL/RR)</span><span id="veh-st-susp-r" class="stat-v">0 / 0 cm</span></div>
          <div class="stat-box"><span class="stat-k">Batarya</span><span id="veh-st-bat" class="stat-v">100%</span></div>
          <div class="stat-box"><span class="stat-k">Gövde (Hull)</span><span id="veh-st-hull" class="stat-v">${Math.round(this.vehicle.hull)}</span></div>
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('sliders', 13)} Global Fizik Çarpanları</span>
          <button id="veh-btn-copycfg" class="lab-btn" style="min-height:22px;padding:2px 7px;font-size:10px">${icon('copy', 11)} JSON</button>
        </div>
        ${this._sliderHTML('veh-maxspd', 'Hız Bazı (MAX_SPEED)', VEHICLE.MAX_SPEED, 12, 42, 0.5, 'm/s')}
        ${this._sliderHTML('veh-accel', 'İvme Bazı (ACCEL)', VEHICLE.ACCEL, 10, 48, 0.5, '')}
        ${this._sliderHTML('veh-turn', 'Dönüş Bazı (TURN_RATE)', VEHICLE.TURN_RATE, 1.2, 4.5, 0.05, '')}
        ${this._sliderHTML('veh-mud', 'Çamur Çarpanı', VEHICLE.MUD_SPEED_MULT, 0.25, 1.0, 0.02, 'x')}
        ${this._sliderHTML('veh-offroad', 'Arazi Çarpanı', VEHICLE.OFFROAD_SPEED_MULT, 0.4, 1.0, 0.02, 'x')}
      </div>
    `;

    this._refreshPartHealthDOM();

    body.querySelectorAll('.garage-model-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._selectModel(btn.dataset.model));
    });

    body.querySelectorAll('.upgrade-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.up;
        const on = this.vehicle.toggleUpgrade(key);
        this._rebuildObbWireframe();
        this.ctx.sound.playGarageInstall();
        this.ctx.toast(`${btn.querySelector('.up-name').textContent}: ${on ? 'TAKILDI' : 'ÇIKARILDI'}`, 'garage');
        this._renderInspector();
      });
    });

    document.getElementById('veh-btn-allup').addEventListener('click', () => {
      const anyOff = VEHICLE_UPGRADES.some((u) => !this.vehicle.upgrades[u.id]);
      const next = {};
      VEHICLE_UPGRADES.forEach((u) => {
        next[u.id] = anyOff;
      });
      this.vehicle.setUpgrades(next);
      this._rebuildObbWireframe();
      this.ctx.sound.playGarageInstall();
      this.ctx.toast(anyOff ? 'Tüm 9 garaj yükseltmesi takıldı!' : 'Araç stok haline döndürüldü.', 'garage');
      this._renderInspector();
    });

    body.querySelectorAll('.veh-tp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._teleportZone(btn.dataset.zone);
        this.ctx.toast(`Test bölgesi: ${btn.textContent}`, 'car');
      });
    });

    body.querySelectorAll('.veh-cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._setCameraMode(btn.dataset.cam));
    });

    document.getElementById('veh-btn-door').addEventListener('click', () => this._toggleVehicleAnimated());
    document.getElementById('veh-btn-flip').addEventListener('click', () => this._startCrewFlip());

    const centerBtn = document.getElementById('veh-btn-centercam');
    if (centerBtn) {
      centerBtn.addEventListener('click', () => {
        this.cameraRig.resetHeadLook();
        this.ctx.toast('Kokpit bakışı ortalandı.', 'centerView');
      });
    }

    const copilotBtn = document.getElementById('veh-btn-copilot');
    if (copilotBtn) {
      copilotBtn.addEventListener('click', () => {
        const nextCount = Math.min(7, Math.max(1, this.passengerCount + 1));
        this._setPassengerCount(nextCount);
        const passSlider = document.getElementById('veh-pass');
        if (passSlider) passSlider.value = String(nextCount);
        this.ctx.toast('Yan koltuğa yolcu bindirildi!', 'seat');
      });
    }

    const mouseLookTog = document.getElementById('veh-tog-mouselook');
    if (mouseLookTog) {
      mouseLookTog.addEventListener('change', (e) => {
        this.mouseLookEnabled = e.target.checked;
        this._fpLastMouse = null;
      });
    }

    document.getElementById('veh-tog-turn').addEventListener('change', (e) => {
      this.autoTurntable = e.target.checked;
      if (this.autoTurntable && this.cameraMode !== 'orbit') {
        this._setCameraMode('orbit');
      }
    });

    document.getElementById('veh-tog-obb').addEventListener('change', (e) => {
      this.showOBB = e.target.checked;
      this.obbWire.visible = this.showOBB;
    });

    body.querySelectorAll('.paint-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = parseInt(btn.dataset.hex, 10);
        this.activePaintHex = hex;
        this.vehicle.setPaintColor(hex);
        body.querySelectorAll('.paint-swatch').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    this._bindSlider('veh-maxspd', 'MAX_SPEED', 'm/s');
    this._bindSlider('veh-accel', 'ACCEL', '');
    this._bindSlider('veh-turn', 'TURN_RATE', '');
    this._bindSlider('veh-mud', 'MUD_SPEED_MULT', 'x');
    this._bindSlider('veh-offroad', 'OFFROAD_SPEED_MULT', 'x');

    document.getElementById('veh-pass').addEventListener('input', (e) => {
      this._setPassengerCount(parseInt(e.target.value, 10));
    });

    document.getElementById('veh-btn-crash').addEventListener('click', () => {
      const zone = this.vehicle.speed < -0.5 ? 'rear' : Math.random() < 0.5 ? 'front' : 'rear';
      this._applyImpactPartDamage(12, zone);
      this.ctx.sound.playDamage();
    });

    document.getElementById('veh-btn-detach').addEventListener('click', () => {
      const intact = this.vehicle
        .getAllPartStatus()
        .filter((item) => item.key !== 'engine' && item.hp > 0);
      if (intact.length > 0) {
        const picked = intact[Math.floor(Math.random() * intact.length)];
        this.vehicle.damagePart(picked.key, 120, { onPartDetach: (k, pos) => this._spawnDetachedPart(k, pos) });
        this.ctx.sound.playDamage();
        this._refreshPartHealthDOM();
      }
    });

    document.getElementById('veh-btn-repair').addEventListener('click', () => {
      this._clearDetachedParts();
      this.vehicle.resetAllParts();
      this.ctx.sound.playUseItem();
      this.particles.spawnBurst(this.vehicle.position, 0xfbbf24, 10);
      this._refreshPartHealthDOM();
      this.ctx.toast('Tüm parçalar ve gövde %100 onarıldı.', 'wrench');
    });

    document.getElementById('veh-btn-horn').addEventListener('click', () => this._triggerCarHorn());

    document.getElementById('veh-btn-wipers').addEventListener('click', () => {
      const on = this.vehicle.toggleWipers();
      this.ctx.toast(`Silecekler: ${on ? 'AÇIK' : 'KAPALI'}`, 'car');
    });

    document.getElementById('veh-btn-nitro').addEventListener('click', () => {
      this.vehicle.nitro = VEHICLE.MAX_NITRO;
      this.ctx.sound.playNitroBurst();
      this.ctx.toast('Nitro tankı %100 dolduruldu! Shift ile ateşle.', 'nitro');
    });

    document.getElementById('veh-btn-spawnz').addEventListener('click', () => {
      this._spawnComboLineup(6);
      this.ctx.toast('Combo & Nitro testi için 6 hedef dizildi!', 'zombie');
    });
    document.getElementById('veh-btn-clearz').addEventListener('click', () => {
      this.zombies.clearAll();
      this.ctx.toast('Test hedefleri temizlendi.', 'trash');
    });
    document.getElementById('veh-btn-copycfg').addEventListener('click', () => {
      const cfg = {
        model: this.activeModelId,
        upgrades: this.vehicle.upgrades,
        partHealth: this.vehicle.partHealth,
        MAX_SPEED: VEHICLE.MAX_SPEED,
        ACCEL: VEHICLE.ACCEL,
        TURN_RATE: VEHICLE.TURN_RATE,
      };
      this.ctx.copyText(JSON.stringify(cfg, null, 2), 'Araç & Garaj config');
    });
  }

  _sliderHTML(id, label, value, min, max, step, unit) {
    return `
      <div class="slider-row">
        <div class="slider-top">
          <span class="slider-lbl">${label}</span>
          <span id="${id}-val" class="slider-val">${Number(value).toFixed(step < 0.1 ? 2 : 1)}${unit}</span>
        </div>
        <input id="${id}" class="lab-range" type="range" min="${min}" max="${max}" step="${step}" value="${value}" />
      </div>
    `;
  }

  _bindSlider(id, key, unit) {
    const el = document.getElementById(id);
    if (!el) return;
    const step = parseFloat(el.step);
    el.addEventListener('input', () => {
      const val = parseFloat(el.value);
      VEHICLE[key] = val;
      const vEl = document.getElementById(`${id}-val`);
      if (vEl) vEl.textContent = `${val.toFixed(step < 0.1 ? 2 : 1)}${unit}`;
    });
  }

  onKeyDown(code, e) {
    const key = e ? e.key : '';
    if (code === 'KeyH' && this.inVehicle) this._triggerCarHorn();
    else if (code === 'KeyK' && this.inVehicle) {
      const on = this.vehicle.toggleWipers();
      this.ctx.toast(`Silecekler: ${on ? 'AÇIK' : 'KAPALI'}`, 'car');
    } else if (code === 'KeyC') this._cycleCamera();
    else if (code === 'KeyE') this._toggleVehicleAnimated();
    else if (code === 'KeyF') this._tryInteractOnFoot();
    else if (code === 'KeyT') this._startCrewFlip();
    else if (this.inVehicle && this.cameraMode === 'fp') {
      if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
        const fov = this.cameraRig.adjustCockpitFov(-4);
        this.ctx.toast(`Kokpit Bakışı Yakınlaştırıldı (${fov}°)`, 'camera1p');
      } else if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
        const fov = this.cameraRig.adjustCockpitFov(4);
        this.ctx.toast(`Kokpit Bakışı Genişletildi (${fov}°)`, 'camera1p');
      } else if (code === 'KeyV') {
        this.cameraRig.resetHeadLook();
        this.ctx.toast('Kokpit bakışı ortalandı.', 'centerView');
      }
    }
  }

  onPointerDown(e) {
    if (this.cameraMode === 'orbit' || this.cameraMode === 'fp') {
      this.dragging = true;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    }
  }

  onPointerMove(e) {
    if (this.cameraMode === 'orbit') {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.orbitYaw -= dx * 0.007;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.1, 1.3);
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
      return;
    }

    if (this.cameraMode === 'fp' && this.inVehicle && (this.mouseLookEnabled || this.dragging)) {
      if (!this.dragging && e.target !== this.ctx.canvas) {
        this._fpLastMouse = null;
        return;
      }
      if (!this._fpLastMouse) {
        this._fpLastMouse = { x: e.clientX, y: e.clientY };
        return;
      }
      const dx = e.clientX - this._fpLastMouse.x;
      const dy = e.clientY - this._fpLastMouse.y;
      this._fpLastMouse.x = e.clientX;
      this._fpLastMouse.y = e.clientY;
      if (Math.hypot(dx, dy) < 120) {
        this.cameraRig.addHeadLook(-dx * 0.0046, -dy * 0.0036);
      }
    }
  }

  onPointerLeave() {
    this._fpLastMouse = null;
  }

  onPointerUp() {
    this.dragging = false;
  }

  onWheel(e) {
    if (this.cameraMode !== 'orbit') return;
    e.preventDefault();
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.018, 4.5, 30);
  }

  update(dt, elapsed, input) {
    let doorOverridePose = null;

    // 1. Door Open / Enter / Exit Animation
    if (this.doorAnim) {
      this.doorAnim.t += dt;
      const u = Math.min(1, this.doorAnim.t / this.doorAnim.duration);
      const doorSwing = u < 0.45 ? u / 0.45 : Math.max(0, 1 - (u - 0.45) / 0.55);
      this.vehicle.setDoorOpenProgress(doorSwing);

      const moveT = THREE.MathUtils.smoothstep(u, 0.18, 0.82);
      if (this.doorAnim.type === 'exit') {
        this.player.position.lerpVectors(this.doorAnim.startPos, this.doorAnim.endPos, moveT);
        this.player.group.position.copy(this.player.position);
        this.player.walkCycle += dt * 10;
        if (this.cameraMode === 'fp') {
          const eye = new THREE.Vector3().lerpVectors(this.doorAnim.poses.insideEye, this.doorAnim.poses.outsideEye, moveT);
          const look = this.doorAnim.poses.lookFwd.clone().lerp(
            this.doorAnim.poses.outsideEye.clone().add(new THREE.Vector3(-Math.sin(this.vehicle.yaw) * 10, 0, -Math.cos(this.vehicle.yaw) * 10)),
            moveT
          );
          doorOverridePose = { eye, look };
        }
        if (u >= 1) {
          this.inVehicle = false;
          this.vehicle.setDoorOpenProgress(0);
          this.player.group.visible = true;
          this.doorAnim = null;
          this._updateKeyHints();
          const btnDoor = document.getElementById('veh-btn-door');
          if (btnDoor) btnDoor.innerHTML = `${icon('doorEnter', 12)} Araca Bin (E)`;
          this.ctx.toast('Araçtan indin. [F] ile düşen parçayı al veya tamir et.', 'foot');
        }
      } else {
        this.player.position.lerpVectors(this.doorAnim.startPos, this.doorAnim.endPos, moveT);
        this.player.group.position.copy(this.player.position);
        this.player.walkCycle += dt * 10;
        if (this.cameraMode === 'fp') {
          const eye = new THREE.Vector3().lerpVectors(this.doorAnim.poses.outsideEye, this.doorAnim.poses.insideEye, moveT);
          const look = this.doorAnim.poses.lookFwd.clone();
          doorOverridePose = { eye, look };
        }
        if (u >= 1) {
          this.inVehicle = true;
          this.player.hideInVehicle();
          this.vehicle.setDoorOpenProgress(0);
          this.vehicle.setDriverVisible(this.cameraMode !== 'fp');
          this.vehicle.setHandsVisible(true);
          this.doorAnim = null;
          this._updateKeyHints();
          const btnDoor = document.getElementById('veh-btn-door');
          if (btnDoor) btnDoor.innerHTML = `${icon('doorExit', 12)} Kapı Aç & İn (E)`;
          this.ctx.toast('Araca bindin.', 'car');
        }
      }
    }

    // 2. Animated Repair Sequence
    if (this.repairAnim) {
      this.repairAnim.t += dt;
      this.repairAnim.sparkTimer -= dt;
      if (this.repairAnim.sparkTimer <= 0) {
        this.repairAnim.sparkTimer = 0.25;
        this.ctx.sound.playWrenchTurn();
        const sparkPos = this.player.position.clone().lerp(this.vehicle.position, 0.5);
        sparkPos.y = this.vehicle.position.y + 0.65;
        this.particles.spawnBurst(sparkPos, 0xfacc15, 6);
      }
      if (this.repairAnim.t >= this.repairAnim.duration) {
        const pk = this.repairAnim.partKey;
        this.vehicle.repairPart(pk, 100);
        this.player.setRepairAnim(false);
        this.carryingPart = null;
        this.repairAnim = null;
        this.ctx.sound.playUseItem();
        this._refreshPartHealthDOM();
        this.ctx.toast(`${VEHICLE_PART_META[pk] || pk} tamir edildi ve takıldı!`, 'wrench');
      }
    }

    // 3. Detached Fallen Parts Physics
    for (let i = 0; i < this.detachedParts.length; i++) {
      const dp = this.detachedParts[i];
      const floorY = this.env.getTerrainHeight(dp.pos.x, dp.pos.z) + 0.28;
      if (dp.pos.y > floorY || dp.vel.y > 0) {
        dp.vel.y -= 18 * dt;
        dp.pos.addScaledVector(dp.vel, dt);
        dp.mesh.rotation.x += dp.rotVel * dt;
        dp.mesh.rotation.z += dp.rotVel * 0.7 * dt;
        if (dp.pos.y <= floorY) {
          dp.pos.y = floorY;
          dp.vel.y = 0;
          dp.vel.x *= 0.4;
          dp.vel.z *= 0.4;
        }
      } else {
        dp.vel.x *= Math.exp(-6 * dt);
        dp.vel.z *= Math.exp(-6 * dt);
        dp.pos.x += dp.vel.x * dt;
        dp.pos.z += dp.vel.z * dt;
      }
      dp.holder.position.copy(dp.pos);
    }

    if (this.inVehicle && !this.doorAnim && this.cameraMode === 'fp') {
      this.cameraRig.updateHeadLookFromInput(dt, input);
    }

    const driveInput = !this.doorAnim && this.inVehicle ? input : { forward: false, backward: false, left: false, right: false, sprint: false };
    this.vehicle.update(dt, driveInput, this.inVehicle && !this.doorAnim, this.colliders, this.perks, this.passengerCount, elapsed, {
      onCrashImpact: (spd, zone) => {
        this.ctx.sound.playCarCrash(Math.min(1.25, Math.max(0.55, spd / 14)));
        this.cameraRig.shake(0.55, 0.25);
        this._applyImpactPartDamage(spd, zone);
      },
      onVehicleCrash: (spd) => {
        const intensity = Math.min(1.15, Math.max(0.45, spd / 16));
        this.ctx.sound.playCarCrash(intensity);
        this.cameraRig.shake(0.24 * intensity, 0.14);
      },
      onRolloverLand: (impactVel, flipped, landedCleanFlip) => {
        if (landedCleanFlip) {
          this.ctx.sound.playNitroBurst();
          this.ctx.sound.playCombo(6);
          this.particles.spawnBurst(this.vehicle.position, 0x38f2ff, 14);
          this.cameraRig.shake(0.38, 0.2);
          this._spawnPopup(this.vehicle.position, 'MÜKEMMEL TAKLA! NİTRO %100!', '#38f2ff');
          this.ctx.toast('Temiz takla inişi! Nitro %100 doldu!', 'nitro');
          return;
        }
        this.ctx.sound.playCarCrash(Math.min(1.3, Math.max(0.6, impactVel / 10)));
        this.cameraRig.shake(0.65, 0.3);
        this._applyImpactPartDamage(impactVel + (flipped ? 11 : 4), 'rollover');
        if (flipped) {
          this.ctx.toast('Takla atıp ters döndün! [E] İn veya [T] ile düzelt.', 'flip');
        }
      },
      onFlipComplete: () => {
        this._clearFlipHelpers();
        this.particles.spawnDust(this.vehicle.position, 4, 0xd6cab2);
        this.ctx.sound.playBonk();
        this.ctx.toast('Araç tekerleklerine oturdu! Yolcular geri bindi.', 'flip');
      },
    });

    if (this.vehicle.flipAnim && this.flipHelpers.length > 0) {
      const pump = Math.sin(elapsed * 12) * 0.24;
      this.flipHelpers.forEach((h) => {
        h.userData.armL.rotation.x = 1.35 + pump;
        h.userData.armR.rotation.x = 1.35 + pump;
      });
    }

    if (!this.inVehicle && !this.doorAnim && !this.repairAnim && !this.vehicle.flipAnim) {
      this.player.update(dt, input, this.cameraMode, this.colliders, this.vehicle, this.perks);
    } else if (this.repairAnim || this.vehicle.flipAnim) {
      this.player.update(dt, { forward: false, backward: false, left: false, right: false, sprint: false }, this.cameraMode, this.colliders, this.vehicle, this.perks);
    }

    if (this.vehicle.nitroActive && !this.vehicle._wasNitroActive) {
      this.ctx.sound.playNitroBurst();
    }
    this.vehicle._wasNitroActive = this.vehicle.nitroActive;

    const kmh = Math.round(Math.abs(this.vehicle.speed) * 3.1);
    if (kmh > this.peakKmh) this.peakKmh = kmh;

    if (this.vehicle.nitroActive) {
      this.nitroFlameTimer -= dt;
      if (this.nitroFlameTimer <= 0) {
        this.nitroFlameTimer = 0.045;
        const backDir = new THREE.Vector3(Math.sin(this.vehicle.yaw), 0, Math.cos(this.vehicle.yaw));
        this.vehicle.getExhaustWorldPositions().forEach((pos) => {
          this.particles.spawnNitroFlame(pos, backDir, 2, this.vehicle.upgrades.dualExhaust);
        });
      }
    }

    // Tire Skid Marks (Tekerlek İzi) & Tire Smoke (Lastik Dumanı on takeoff / nitro takeoff / drift!)
    const rearWheels = this.vehicle.getRearWheelWorldPositions();
    if (this.inVehicle && this.vehicle.airY <= 0.05 && !this.vehicle.isFlipped && !this.vehicle.flipAnim && rearWheels.length > 0) {
      const needTrack =
        this.vehicle.isDrifting ||
        this.vehicle.isLaunching ||
        this.vehicle.isHardBraking ||
        (this.vehicle.currentSurface === 'mud' && Math.abs(this.vehicle.speed) > 2.0);
      if (needTrack) {
        this.trackTimer -= dt;
        if (this.trackTimer <= 0) {
          this.trackTimer = 0.055;
          const isMud = this.vehicle.currentSurface === 'mud';
          rearWheels.forEach((rw) => this.particles.spawnTireTrack(rw, rw.yaw, isMud));
        }
      }

      const needTireSmoke =
        this.vehicle.isDrifting ||
        this.vehicle.isLaunching ||
        this.vehicle.isHardBraking;
      if (needTireSmoke) {
        this.tireSmokeTimer -= dt;
        if (this.tireSmokeTimer <= 0) {
          this.tireSmokeTimer = this.vehicle.nitroActive ? 0.04 : 0.065;
          rearWheels.forEach((rw) => {
            this.particles.spawnTireSmoke(rw, this.vehicle.nitroActive ? 2 : 1, this.vehicle.nitroActive);
          });
        }
      }
    }

    // Surface spray strictly from actual rear tires on rough/mud/offroad (zero center exhaust-like trail dust!)
    if (Math.abs(this.vehicle.speed) > 3.2 && this.vehicle.currentSurface !== 'trail' && rearWheels.length > 0) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = this.vehicle.currentSurface === 'mud' ? 0.06 : 0.09;
        rearWheels.forEach((rw) => {
          if (this.vehicle.currentSurface === 'mud') {
            this.particles.spawnMudSplash(rw, 1);
          } else if (this.vehicle.currentSurface === 'rocky') {
            this.particles.spawnDust(rw, 1, 0xb5b2b8);
          } else if (this.vehicle.currentSurface === 'offroad') {
            this.particles.spawnDust(rw, 1, 0x9bb556);
          }
        });
      }
    }

    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;
    this.zombies.update(
      dt,
      focusPos,
      this.inVehicle,
      this.vehicle,
      this.colliders,
      999,
      0.85,
      {
        onVehicleBonk: (z, killed) => {
          const { combo, nitroGain } = this.vehicle.registerZombieHit();
          this.ctx.sound.playBonk();
          this.ctx.sound.playCombo(combo);
          this.particles.spawnBurst(z.pos, combo >= 3 ? 0x38f2ff : 0xfacc15, 7);
          this.cameraRig.shake(0.32, 0.14);
          const label = combo >= 2 ? `x${combo} COMBO +${nitroGain}% NİTRO` : killed ? `EZİLDİ +${nitroGain}%` : `BONK +${nitroGain}%`;
          this._spawnPopup(z.pos, label, combo >= 3 ? '#38f2ff' : '#f5c056');
        },
        onZombieKoPoof: (pos) => this.particles.spawnKoPoof(pos),
        onZombieHit: () => {
          this.ctx.sound.playDamage();
        },
      },
      { noiseRadius: 12 }
    );

    this.particles.update(dt);
    const maxS = this.vehicle.getEffectiveStats().maxSpeed;
    this.ctx.sound.updateEngine(
      (this.vehicle.speed / maxS) * (this.vehicle.nitroActive ? 1.25 : 1.0),
      this.inVehicle && !this.vehicle.broken,
      true
    );

    this.sunLight.position.set(focusPos.x + 38, focusPos.y + 62, focusPos.z + 32);
    this.sunLight.target.position.copy(focusPos);
    this.sunLight.target.updateMatrixWorld();

    if (this.cameraMode === 'orbit') {
      if (this.autoTurntable && !this.dragging) {
        this.orbitYaw += dt * 0.42;
      }
      const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
      const vert = Math.sin(this.orbitPitch) * this.orbitDist;
      const yaw = (this.inVehicle ? this.vehicle.yaw : this.player.yaw) + this.orbitYaw;
      this.camera.position.set(
        focusPos.x + Math.sin(yaw) * horiz,
        focusPos.y + 1.4 + vert,
        focusPos.z + Math.cos(yaw) * horiz
      );
      this.camera.lookAt(focusPos.x, focusPos.y + 1.25, focusPos.z);
    } else {
      this.cameraRig.update(dt, {
        inVehicle: this.inVehicle,
        vehicle: this.vehicle,
        player: this.player,
        overridePose: doorOverridePose,
      });
    }

    // On-foot interaction prompts
    if (!this.inVehicle && !this.doorAnim) {
      if (this.repairAnim) {
        const pct = Math.round((this.repairAnim.t / this.repairAnim.duration) * 100);
        this._updateFloatingPrompt(`TAMİR EDİLİYOR... %${pct}`);
      } else {
        const carDist = Math.hypot(this.player.position.x - this.vehicle.position.x, this.player.position.z - this.vehicle.position.z);
        const nearPart = this.detachedParts.find(
          (dp) => Math.hypot(this.player.position.x - dp.pos.x, this.player.position.z - dp.pos.z) < 3.4
        );
        if (this.carryingPart && carDist <= 5.2) {
          this._updateFloatingPrompt(`[F] ${this.carryingPart.label} Tak & Tamir Et`);
        } else if (!this.carryingPart && nearPart) {
          this._updateFloatingPrompt(`[F] Düşen ${nearPart.label} Parçasını Al`);
        } else if (carDist <= 5.2 && this.vehicle.isFlipped) {
          this._updateFloatingPrompt('[T] Ters Aracı Tekerleklerine Çevir');
        } else if (carDist <= 5.2 && this.vehicle.getMostDamagedAttachedPart()) {
          const w = this.vehicle.getMostDamagedAttachedPart();
          this._updateFloatingPrompt(`[F] ${VEHICLE_PART_META[w.key]} Tamir Et (%${Math.round(w.hp)}) · [E] Bin`);
        } else if (carDist <= 5.2 && this.detachedParts.length > 0) {
          this._updateFloatingPrompt(`Kopan ${this.detachedParts[0].label} yerde! Gidip [F] ile al · [E] Bin`);
        } else if (carDist <= 5.2) {
          this._updateFloatingPrompt('[E] Araca Bin (Kapı Animasyonu)');
        } else {
          this._updateFloatingPrompt('');
        }
      }
    } else {
      this._updateFloatingPrompt('');
    }

    this._hudTimer -= dt;
    if (this._hudTimer <= 0) {
      this._hudTimer = 0.08;
      const surf = this.vehicle.currentSurface.toUpperCase();
      const nitPct = Math.round(this.vehicle.nitro);
      const combo = this.vehicle.comboCount;
      const suspCm = this.vehicle.wheelSuspensionY.map((v) => Math.round(v * 100));

      this.ctx.setHudChips([
        { label: 'FPS', value: `${this.ctx.getFps()}`, accent: 'pine' },
        { label: 'MOD', value: this.inVehicle ? this.vehicle.spec.name.split(' ')[0] : 'YAYA' },
        { label: 'HIZ', value: `${kmh} KM/S`, accent: this.vehicle.nitroActive ? 'alert' : 'ochre' },
        { label: 'NİTRO', value: `${nitPct}%${combo > 1 ? ` · x${combo}` : ''}`, accent: 'teal' },
        { label: 'YÜZEY', value: surf, accent: surf === 'MUD' ? 'alert' : 'teal' },
        { label: 'YOLCU', value: `${this.passengerCount}/${this.vehicle.spec.maxSeats}` },
      ]);

      const setTxt = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
      };
      setTxt('veh-st-spd', `${kmh} / ${this.peakKmh} km/s`);
      setTxt('veh-st-nitro', `${nitPct}% / x${combo}`);
      setTxt('veh-st-surf', surf);
      setTxt('veh-st-susp-f', `${suspCm[0]} / ${suspCm[1]} cm`);
      setTxt('veh-st-susp-r', `${suspCm[2]} / ${suspCm[3]} cm`);
      setTxt('veh-st-bat', `${Math.round((this.vehicle.battery / this.vehicle.maxBattery) * 100)}%`);
      setTxt('veh-st-hull', this.vehicle.broken ? 'BOZUK' : `${Math.round(this.vehicle.hull)} / ${this.vehicle.maxHull}`);
    }
  }

  render(renderer) {
    this.vehicle.updateMirrors(renderer, this.scene, this.inVehicle && this.cameraMode === 'fp');
    renderer.render(this.scene, this.camera);
  }
}
