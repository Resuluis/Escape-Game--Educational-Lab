import * as THREE from 'three';
import { VEHICLE } from '../config.js';
import { EscapeVehicle, VEHICLE_HALF_W, VEHICLE_HALF_L } from '../entities/vehicle.js';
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

// Dedicated 240m x 220m Vehicle Proving Ground Height & Surface Model
function createProvingGroundEnv() {
  const halfX = 112;
  const halfZ = 104;

  const getTerrainHeight = (x, z) => {
    // 1. Suspension Hills & Wave Bumps Zone (left field: x in [-78, -28], z in [-70, 50])
    if (x < -28 && x > -84 && z > -74 && z < 56) {
      const fx = THREE.MathUtils.smoothstep(x, -84, -74) * (1 - THREE.MathUtils.smoothstep(x, -36, -28));
      const fz = THREE.MathUtils.smoothstep(z, -74, -62) * (1 - THREE.MathUtils.smoothstep(z, 44, 56));
      const env = fx * fz;
      // Rolling washboard bumps in southern half, smooth test hill in northern half
      const bumps = z > -8 ? Math.sin(z * 0.42) * 0.58 * env : 0;
      const hillDist = Math.hypot((x + 56) / 18, (z + 40) / 22);
      const hill = hillDist < 1 ? Math.cos(hillDist * Math.PI * 0.5) ** 2 * 4.4 : 0;
      return bumps + hill;
    }

    // 2. Mud Lane slight trough (x in [-24, -10], z in [-78, 60])
    if (x >= -24 && x <= -10 && z >= -78 && z <= 60) {
      const u = 1 - Math.abs(x + 17) / 7;
      const v = THREE.MathUtils.smoothstep(z, -78, -70) * (1 - THREE.MathUtils.smoothstep(z, 52, 60));
      return -0.24 * Math.max(0, u) * v;
    }

    // 3. Rocky Lane subtle washout bumps (x in [10, 24], z in [-78, 60])
    if (x >= 10 && x <= 24 && z >= -78 && z <= 60) {
      const u = 1 - Math.abs(x - 17) / 7;
      const v = THREE.MathUtils.smoothstep(z, -78, -70) * (1 - THREE.MathUtils.smoothstep(z, 52, 60));
      return (Math.sin(z * 0.55 + x * 0.4) * 0.16 + Math.cos(z * 0.35 - x * 0.5) * 0.12) * Math.max(0, u) * v;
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

  const getSurfaceInfo = (x, z) => {
    // Mud test lane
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
    // Rocky test lane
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
    // Central packed trail drag strip & connecting turnaround apron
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
    // Everything else: offroad meadow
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
    getRoadCenterX: () => 0,
    getTerrainHeight,
    getTerrainNormal,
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
      title: 'Araç Sürüş & Fizik Labı',
      desc: 'KAÇIŞ-35 sürüş fiziğini, yüzey sürtünmelerini, süspansiyonu, ağırlık yükünü ve sonik kornayı özel test pistinde dene.',
      uses3D: true,
    };

    this.initialized = false;
    this.scene = null;
    this.camera = null;
    this.env = createProvingGroundEnv();
    this.colliders = [];

    this.cameraMode = 'top3p'; // 'top3p' | 'fp' | 'orbit'
    this.orbitYaw = 0.65;
    this.orbitPitch = 0.34;
    this.orbitDist = 11.5;
    this.dragging = false;
    this.lastPointer = { x: 0, y: 0 };

    this.passengerCount = 0;
    this.activePaintHex = PAINT_SWATCHES[0].hex;
    this.showOBB = false;
    this.perks = new Set();

    // Benchmark Metrics
    this.peakKmh = 0;
    this.dustTimer = 0;
    this.smokeTimer = 0;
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
    this.vehicle = new EscapeVehicle(this.scene, this.env);
    this.zombies = new ZombieManager(this.scene, this.colliders, { env: this.env, autoSpawn: false });

    // Vehicle OBB Debug Wireframe Box attached directly to vehicle group
    const obbGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(VEHICLE_HALF_W * 2, 2.2, VEHICLE_HALF_L * 2));
    this.obbWire = new THREE.LineSegments(obbGeo, new THREE.LineBasicMaterial({ color: 0x38f2ff }));
    this.obbWire.position.y = 1.2;
    this.obbWire.visible = this.showOBB;
    this.vehicle.group.add(this.obbWire);

    this._spawnTargetDummies(4);
  }

  _buildProvingGroundMesh() {
    const sizeX = 240;
    const sizeZ = 224;
    const segX = 110;
    const segZ = 104;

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
    const cHill = new THREE.Color(0x93be3d);
    const tmp = new THREE.Color();

    for (let i = 0; i < pAttr.count; i += 3) {
      const cx = (pAttr.getX(i) + pAttr.getX(i + 1) + pAttr.getX(i + 2)) / 3;
      const cz = (pAttr.getZ(i) + pAttr.getZ(i + 1) + pAttr.getZ(i + 2)) / 3;
      const cy = (pAttr.getY(i) + pAttr.getY(i + 1) + pAttr.getY(i + 2)) / 3;

      const surf = this.env.getSurfaceInfo(cx, cz).surface;
      if (surf === 'mud') {
        tmp.copy(cMud);
      } else if (surf === 'rocky') {
        tmp.copy(cRocky);
      } else if (surf === 'trail') {
        // Every 20m crisp distance stripe along drag strip
        const modZ = Math.abs(((cz % 20) + 20) % 20);
        tmp.copy(Math.abs(cx) < 7.8 && modZ < 1.3 ? cTrailStripe : cTrail);
      } else {
        tmp.copy(cy > 0.35 ? cHill : cGrass);
      }

      const jitter = (Math.sin(cx * 1.4 + cz * 1.9) * 0.5 + 0.5) * 0.05 - 0.025;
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

    // Visual props for the test lanes
    // Mud puddles on mud lane
    [-55, -20, 15, 42].forEach((z) => {
      const p = createMudPuddle(4.8, 12.0);
      p.position.set(-17, this.env.getTerrainHeight(-17, z) + 0.06, z);
      this.scene.add(p);
    });

    // Flat trail stones along rocky lane
    for (let z = -70; z <= 52; z += 6) {
      const sx = 17 + Math.sin(z * 1.7) * 4.2;
      const st = createFlatTrailStone(0.55 + ((Math.abs(z) * 13) % 5) * 0.1, z % 12 === 0);
      st.position.set(sx, this.env.getTerrainHeight(sx, z) - 0.02, z);
      this.scene.add(st);
    }

    // Slalom obstacles on right field (x: 36 .. 70)
    const slalomPositions = [
      { x: 42, z: 32, type: 'boulder', r: 1.2 },
      { x: 52, z: 16, type: 'boulder', r: 1.2 },
      { x: 42, z: 0, type: 'boulder', r: 1.2 },
      { x: 52, z: -16, type: 'boulder', r: 1.2 },
      { x: 42, z: -32, type: 'boulder', r: 1.2 },
      { x: 52, z: -48, type: 'boulder', r: 1.2 },
      { x: 64, z: 10, type: 'log', r: 1.0 },
      { x: 64, z: -24, type: 'log', r: 1.0 },
    ];
    slalomPositions.forEach((ob) => {
      if (ob.type === 'boulder') {
        const rock = createBoulder(ob.r, false);
        rock.position.set(ob.x, this.env.getTerrainHeight(ob.x, ob.z) - 0.15, ob.z);
        this.scene.add(rock);
        this.colliders.push({ x: ob.x, z: ob.z, radius: ob.r * 0.85 });
      } else {
        const log = createFallenLog(5.0, 0.44);
        log.position.set(ob.x, this.env.getTerrainHeight(ob.x, ob.z), ob.z);
        this.scene.add(log);
        [-1.6, 0, 1.6].forEach((ox) => {
          this.colliders.push({ x: ob.x + ox, z: ob.z, radius: 0.65 });
        });
      }
    });

    // Perimeter pine tree framing around proving ground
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

  _spawnTargetDummies(count = 5) {
    const fwdX = -Math.sin(this.vehicle.yaw);
    const fwdZ = -Math.cos(this.vehicle.yaw);
    const rightX = Math.cos(this.vehicle.yaw);
    const rightZ = -Math.sin(this.vehicle.yaw);
    const variants = ['casual', 'worker', 'office', 'runner', 'bruiser'];

    for (let i = 0; i < count; i++) {
      const dist = 16 + i * 3.5;
      const lat = (i - (count - 1) / 2) * 2.2;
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
    const lbl = document.getElementById('veh-pass-val');
    if (lbl) lbl.textContent = `${count} / ${VEHICLE.MAX_SEATS}${count > VEHICLE.MAX_SEATS ? ' (AŞIRI YÜK)' : ''}`;
  }

  _restoreDefaults() {
    Object.assign(VEHICLE, DEFAULT_VEHICLE_CONFIG);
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
  }

  reset() {
    this._restoreDefaults();
    this.vehicle.setPose(this.env.startX, this.env.startZ, this.env.startYaw);
    this.vehicle.battery = VEHICLE.MAX_BATTERY;
    this.vehicle.repair(VEHICLE.MAX_HULL);
    this.vehicle.pulseTimer = 0;
    this.vehicle.setPaintColor(PAINT_SWATCHES[0].hex);
    this.activePaintHex = PAINT_SWATCHES[0].hex;
    this._setPassengerCount(0);
    this.peakKmh = 0;
    this.zombies.clearAll();
    this._spawnTargetDummies(4);
    this.cameraRig.initialized = false;
    this._renderInspector();
  }

  resize(width, height) {
    if (!this.camera) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  _updateKeyHints() {
    this.ctx.setKeyHints([
      { key: 'W A S D', label: 'Sürüş / Fren' },
      { key: 'SPACE', label: 'Sonik Korna' },
      { key: 'C', label: 'Kamera Değiştir' },
      { key: 'R', label: 'Pisti Sıfırla' },
    ]);
  }

  _triggerSonicHorn() {
    this.ctx.sound.unlock();
    this.vehicle.pulseTimer = VEHICLE.PULSE_COOLDOWN;
    this.ctx.sound.playSonicHorn();
    this.particles.spawnSonicRing(this.vehicle.position, VEHICLE.PULSE_RADIUS, 0x38f2ff);
    this.cameraRig.shake(0.45, 0.22);
    const hits = this.zombies.applyRepulseWave(
      this.vehicle.position,
      VEHICLE.PULSE_RADIUS,
      16,
      (pos) => this.particles.spawnBurst(pos, 0x38f2ff, 5)
    );
    this.ctx.toast(hits > 0 ? `Sonik Korna: ${hits} hedef savruldu.` : 'Sonik Korna ateşlendi.', 'sonic');
  }

  _cycleCamera() {
    const order = ['top3p', 'fp', 'orbit'];
    const idx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this._setCameraMode(order[idx]);
  }

  _setCameraMode(mode) {
    this.cameraMode = mode;
    if (mode !== 'orbit') {
      this.cameraRig.mode = mode;
      this.cameraRig.initialized = false;
    }
    this.vehicle.setDriverVisible(mode !== 'fp');
    document.querySelectorAll('.veh-cam-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === mode);
    });
  }

  _teleportZone(zoneId) {
    const poses = {
      drag: [0, 68, 0],
      mud: [-17, 50, 0],
      rocky: [17, 50, 0],
      hills: [-56, 48, 0],
      slalom: [47, 52, 0],
    };
    const p = poses[zoneId] || poses.drag;
    this.vehicle.setPose(p[0], p[1], p[2]);
    this.peakKmh = 0;
    this.cameraRig.initialized = false;
  }

  _renderInspector() {
    const body = this.ctx.inspectorBody;
    body.innerHTML = `
      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('target', 13)} Test Parkuru Bölgeleri</span>
        </div>
        <div class="lab-btn-grid cols-3">
          <button class="lab-btn veh-tp-btn" data-zone="drag">Düz Pist</button>
          <button class="lab-btn veh-tp-btn" data-zone="mud">Çamur</button>
          <button class="lab-btn veh-tp-btn" data-zone="rocky">Kayalık</button>
          <button class="lab-btn veh-tp-btn" data-zone="hills">Süspansiyon</button>
          <button class="lab-btn veh-tp-btn" data-zone="slalom">Slalom</button>
          <button id="veh-btn-spawnz" class="lab-btn btn-alert">+5 Hedef</button>
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('camera3p', 13)} Kamera &amp; Görsel İnceleme</span>
        </div>
        <div class="lab-btn-grid cols-3">
          <button class="lab-btn veh-cam-btn ${this.cameraMode === 'top3p' ? 'active' : ''}" data-cam="top3p">3. Kişi</button>
          <button class="lab-btn veh-cam-btn ${this.cameraMode === 'fp' ? 'active' : ''}" data-cam="fp">Kokpit</button>
          <button class="lab-btn veh-cam-btn ${this.cameraMode === 'orbit' ? 'active' : ''}" data-cam="orbit">Orbit</button>
        </div>
        <label class="toggle-row">
          <span>OBB Çarpışma Kutusunu Göster</span>
          <input id="veh-tog-obb" type="checkbox" ${this.showOBB ? 'checked' : ''} />
        </label>
        <div class="slider-top">
          <span class="slider-lbl">Kasa Boya Renk Testi</span>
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
          <span class="lab-card-title">${icon('sliders', 13)} Sürüş Fiziği Ayarları</span>
          <button id="veh-btn-copycfg" class="lab-btn" style="min-height:24px;padding:2px 7px;font-size:10px">${icon('copy', 11)} JSON</button>
        </div>
        ${this._sliderHTML('veh-maxspd', 'Maks Hız (MAX_SPEED)', VEHICLE.MAX_SPEED, 10, 45, 0.5, 'm/s')}
        ${this._sliderHTML('veh-accel', 'İvme (ACCEL)', VEHICLE.ACCEL, 8, 50, 0.5, '')}
        ${this._sliderHTML('veh-brake', 'Fren Gücü (BRAKE)', VEHICLE.BRAKE, 10, 65, 1, '')}
        ${this._sliderHTML('veh-turn', 'Dönüş Hızı (TURN_RATE)', VEHICLE.TURN_RATE, 1.0, 4.5, 0.05, '')}
        ${this._sliderHTML('veh-drag', 'Yol Sürtünmesi (DRAG_ROAD)', VEHICLE.DRAG_ROAD, 0.5, 6.0, 0.1, '')}
        ${this._sliderHTML('veh-mud', 'Çamur Hız Çarpanı', VEHICLE.MUD_SPEED_MULT, 0.25, 1.0, 0.02, 'x')}
        ${this._sliderHTML('veh-offroad', 'Arazi Hız Çarpanı', VEHICLE.OFFROAD_SPEED_MULT, 0.4, 1.0, 0.02, 'x')}
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('car', 13)} Yük, Batarya &amp; Arıza Testleri</span>
        </div>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Kasadaki Yolcu Ağırlığı</span>
            <span id="veh-pass-val" class="slider-val">${this.passengerCount} / ${VEHICLE.MAX_SEATS}</span>
          </div>
          <input id="veh-pass" class="lab-range" type="range" min="0" max="7" step="1" value="${this.passengerCount}" />
        </div>
        <div class="lab-btn-grid">
          <button id="veh-btn-sonic" class="lab-btn btn-teal">${icon('sonic', 12)} Sonik Korna</button>
          <button id="veh-btn-break" class="lab-btn btn-alert">Bozulma Testi</button>
          <button id="veh-btn-repair" class="lab-btn btn-pine">Tamir Et (%100)</button>
          <button id="veh-btn-limp" class="lab-btn btn-ochre">Batarya %0 (Limp)</button>
          <button id="veh-btn-charge" class="lab-btn">Batarya %100</button>
          <button id="veh-btn-clearz" class="lab-btn">${icon('trash', 12)} Hedef Sil</button>
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('stamina', 13)} Canlı Telemetri</span>
        </div>
        <div class="stat-grid">
          <div class="stat-box"><span class="stat-k">Hız / Zirve</span><span id="veh-st-spd" class="stat-v">0 / 0 km/s</span></div>
          <div class="stat-box"><span class="stat-k">Yüzey</span><span id="veh-st-surf" class="stat-v">TRAIL</span></div>
          <div class="stat-box"><span class="stat-k">Direksiyon</span><span id="veh-st-steer" class="stat-v">0.0°</span></div>
          <div class="stat-box"><span class="stat-k">Pitch / Roll</span><span id="veh-st-tilt" class="stat-v">0° / 0°</span></div>
          <div class="stat-box"><span class="stat-k">Batarya</span><span id="veh-st-bat" class="stat-v">100%</span></div>
          <div class="stat-box"><span class="stat-k">Gövde (Hull)</span><span id="veh-st-hull" class="stat-v">100%</span></div>
        </div>
      </div>
    `;

    // Bind zone teleports
    body.querySelectorAll('.veh-tp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._teleportZone(btn.dataset.zone);
        this.ctx.toast(`Test bölgesi: ${btn.textContent}`, 'car');
      });
    });

    // Bind camera buttons
    body.querySelectorAll('.veh-cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._setCameraMode(btn.dataset.cam));
    });

    document.getElementById('veh-tog-obb').addEventListener('change', (e) => {
      this.showOBB = e.target.checked;
      this.obbWire.visible = this.showOBB;
    });

    // Paint swatches
    body.querySelectorAll('.paint-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = parseInt(btn.dataset.hex, 10);
        this.activePaintHex = hex;
        this.vehicle.setPaintColor(hex);
        body.querySelectorAll('.paint-swatch').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Sliders
    this._bindSlider('veh-maxspd', 'MAX_SPEED', 'm/s');
    this._bindSlider('veh-accel', 'ACCEL', '');
    this._bindSlider('veh-brake', 'BRAKE', '');
    this._bindSlider('veh-turn', 'TURN_RATE', '');
    this._bindSlider('veh-drag', 'DRAG_ROAD', '');
    this._bindSlider('veh-mud', 'MUD_SPEED_MULT', 'x');
    this._bindSlider('veh-offroad', 'OFFROAD_SPEED_MULT', 'x');

    document.getElementById('veh-pass').addEventListener('input', (e) => {
      this._setPassengerCount(parseInt(e.target.value, 10));
    });

    // Action buttons
    document.getElementById('veh-btn-sonic').addEventListener('click', () => this._triggerSonicHorn());
    document.getElementById('veh-btn-break').addEventListener('click', () => {
      this.vehicle.takeDamage(999);
      this.ctx.sound.playNegativeChoice();
      this.ctx.toast('Araç arızası simüle edildi (Hull: 0).', 'horde');
    });
    document.getElementById('veh-btn-repair').addEventListener('click', () => {
      this.vehicle.repair(100);
      this.ctx.sound.playUseItem();
      this.particles.spawnBurst(this.vehicle.position, 0xfbbf24, 8);
      this.ctx.toast('Araç gövdesi %100 onarıldı.', 'scrap');
    });
    document.getElementById('veh-btn-limp').addEventListener('click', () => {
      this.vehicle.battery = 0;
      this.ctx.toast('Batarya %0 — Limp Mode hız sınırlaması aktif.', 'battery');
    });
    document.getElementById('veh-btn-charge').addEventListener('click', () => {
      this.vehicle.battery = VEHICLE.MAX_BATTERY;
      this.ctx.sound.playUseItem();
      this.ctx.toast('Batarya %100 şarj edildi.', 'battery');
    });
    document.getElementById('veh-btn-spawnz').addEventListener('click', () => {
      this._spawnTargetDummies(5);
      this.ctx.toast('Aracın önüne 5 test hedefi yerleştirildi.', 'zombie');
    });
    document.getElementById('veh-btn-clearz').addEventListener('click', () => {
      this.zombies.clearAll();
      this.ctx.toast('Test hedefleri temizlendi.', 'trash');
    });
    document.getElementById('veh-btn-copycfg').addEventListener('click', () => {
      const cfg = {
        MAX_SPEED: VEHICLE.MAX_SPEED,
        REVERSE_SPEED: VEHICLE.REVERSE_SPEED,
        ACCEL: VEHICLE.ACCEL,
        BRAKE: VEHICLE.BRAKE,
        DRAG_ROAD: VEHICLE.DRAG_ROAD,
        TURN_RATE: VEHICLE.TURN_RATE,
        OFFROAD_SPEED_MULT: VEHICLE.OFFROAD_SPEED_MULT,
        MUD_SPEED_MULT: VEHICLE.MUD_SPEED_MULT,
        ROCKY_SPEED_MULT: VEHICLE.ROCKY_SPEED_MULT,
      };
      this.ctx.copyText(JSON.stringify(cfg, null, 2), 'VEHICLE config');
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

  onKeyDown(code) {
    if (code === 'Space') this._triggerSonicHorn();
    else if (code === 'KeyC') this._cycleCamera();
  }

  onPointerDown(e) {
    if (this.cameraMode !== 'orbit') return;
    this.dragging = true;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;
  }

  onPointerMove(e) {
    if (!this.dragging || this.cameraMode !== 'orbit') return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.orbitYaw -= dx * 0.007;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.1, 1.3);
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;
  }

  onPointerUp() {
    this.dragging = false;
  }

  onWheel(e) {
    if (this.cameraMode !== 'orbit') return;
    e.preventDefault();
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.018, 5, 32);
  }

  update(dt, elapsed, input) {
    this.vehicle.update(dt, input, true, this.colliders, this.perks, this.passengerCount, elapsed);

    const kmh = Math.round(Math.abs(this.vehicle.speed) * 3.1);
    if (kmh > this.peakKmh) this.peakKmh = kmh;

    // Tire dust / mud splash particles
    if (Math.abs(this.vehicle.speed) > 3.2) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = this.vehicle.currentSurface === 'mud' ? 0.06 : 0.08;
        const backX = this.vehicle.position.x + Math.sin(this.vehicle.yaw) * 1.9;
        const backZ = this.vehicle.position.z + Math.cos(this.vehicle.yaw) * 1.9;
        const wheelPos = new THREE.Vector3(backX, this.vehicle.position.y, backZ);
        if (this.vehicle.currentSurface === 'mud') {
          this.particles.spawnMudSplash(wheelPos, 2);
        } else if (this.vehicle.currentSurface === 'rocky') {
          this.particles.spawnDust(wheelPos, 1, 0xb5b2b8);
        } else if (this.vehicle.currentSurface === 'offroad') {
          this.particles.spawnDust(wheelPos, 1, 0x9bb556);
        } else {
          this.particles.spawnDust(wheelPos, 1, 0xe6d7ba);
        }
      }
    }

    if (this.vehicle.broken) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.22;
        this.particles.spawnSmoke(this.vehicle.getHoodWorldPosition(), true);
      }
    }

    // Update target zombies (mostly idle unless close, so user can test ramming & OBB deflection!)
    this.zombies.update(
      dt,
      this.vehicle.position,
      true,
      this.vehicle,
      this.colliders,
      999,
      0.85,
      {
        onVehicleBonk: (z) => {
          this.ctx.sound.playBonk();
          this.particles.spawnBurst(z.pos, 0xfacc15, 6);
          this.cameraRig.shake(0.3, 0.14);
        },
        onZombieKoPoof: (pos) => this.particles.spawnKoPoof(pos),
        onZombieHit: () => {
          this.ctx.sound.playDamage();
        },
      },
      { noiseRadius: 12 }
    );

    this.particles.update(dt);
    this.ctx.sound.updateEngine(this.vehicle.speed / VEHICLE.MAX_SPEED, !this.vehicle.broken, true);

    // Sun follows vehicle cleanly
    this.sunLight.position.set(this.vehicle.position.x + 38, this.vehicle.position.y + 62, this.vehicle.position.z + 32);
    this.sunLight.target.position.copy(this.vehicle.position);
    this.sunLight.target.updateMatrixWorld();

    if (this.cameraMode === 'orbit') {
      const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
      const vert = Math.sin(this.orbitPitch) * this.orbitDist;
      const yaw = this.vehicle.yaw + this.orbitYaw;
      this.camera.position.set(
        this.vehicle.position.x + Math.sin(yaw) * horiz,
        this.vehicle.position.y + 1.4 + vert,
        this.vehicle.position.z + Math.cos(yaw) * horiz
      );
      this.camera.lookAt(this.vehicle.position.x, this.vehicle.position.y + 1.3, this.vehicle.position.z);
    } else {
      this.cameraRig.update(dt, {
        inVehicle: true,
        vehicle: this.vehicle,
        player: null,
      });
    }

    this._hudTimer -= dt;
    if (this._hudTimer <= 0) {
      this._hudTimer = 0.08;
      const surf = this.vehicle.currentSurface.toUpperCase();
      const steerDeg = THREE.MathUtils.radToDeg(this.vehicle.steerAngle).toFixed(1);
      const pitchDeg = THREE.MathUtils.radToDeg(this.vehicle.pitchSpring).toFixed(1);
      const rollDeg = THREE.MathUtils.radToDeg(this.vehicle.rollSpring).toFixed(1);

      this.ctx.setHudChips([
        { label: 'FPS', value: `${this.ctx.getFps()}`, accent: 'pine' },
        { label: 'HIZ', value: `${kmh} KM/S`, accent: 'ochre' },
        { label: 'YÜZEY', value: surf, accent: surf === 'MUD' ? 'alert' : 'teal' },
        { label: 'YOLCU', value: `${this.passengerCount}/${VEHICLE.MAX_SEATS}` },
        { label: 'BATARYA', value: `${Math.round(this.vehicle.battery)}%` },
      ]);

      const setTxt = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
      };
      setTxt('veh-st-spd', `${kmh} / ${this.peakKmh} km/s`);
      setTxt('veh-st-surf', surf);
      setTxt('veh-st-steer', `${steerDeg}°`);
      setTxt('veh-st-tilt', `${pitchDeg}° / ${rollDeg}°`);
      setTxt('veh-st-bat', `${Math.round(this.vehicle.battery)}%`);
      setTxt('veh-st-hull', this.vehicle.broken ? 'BOZUK' : `${Math.round(this.vehicle.hull)}%`);
    }
  }

  render(renderer) {
    renderer.render(this.scene, this.camera);
  }
}
