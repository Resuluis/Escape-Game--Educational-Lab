import * as THREE from 'three';
import { BOTTLE, ENEMY_CLASSES, FIRE_RING, PLAYER, TERRAIN_SPEED, VEHICLE, ZOMBIE_AI } from '../config.js';
import { EscapeVehicle } from '../entities/vehicle.js';
import { PlayerCharacter } from '../entities/player.js';
import { ZombieManager, ZOMBIE_VARIANTS } from '../entities/zombie.js';
import { BottleSystem } from '../systems/bottle.js';
import { FireRingSystem } from '../systems/fireRing.js';
import { ParticleSystem } from '../systems/particles.js';
import { CameraRig } from '../systems/cameraRig.js';
import { FpMouseLook } from '../systems/fpMouseLook.js';
import {
  createBoulder,
  createBroadleafTree,
  createFallenLog,
  createMudPuddle,
  createPineTree,
  createSupplyPickup,
  createTent,
  createWoodenCabin,
  createWoodenFence,
} from '../world/props.js';
import { icon } from '../ui/icons.js';

// Ölüyken oyuncuya verilen boş giriş
const NO_INPUT = Object.freeze({
  forward: false,
  backward: false,
  left: false,
  right: false,
  up: false,
  down: false,
  sprint: false,
});

const DEFAULT_CONFIG_SNAPSHOT = {
  PLAYER: { ...PLAYER },
  TERRAIN_SPEED: { ...TERRAIN_SPEED },
  BOTTLE: { ...BOTTLE },
  FIRE_RING: { ...FIRE_RING },
  ZOMBIE_AI: { ...ZOMBIE_AI },
  ENEMY_CLASSES: {
    crawler: { ...ENEMY_CLASSES.crawler },
    howler: { ...ENEMY_CLASSES.howler },
    behemoth: { ...ENEMY_CLASSES.behemoth },
  },
};

const ARENA_ZONES = {
  mud: { minX: -24, maxX: -8, minZ: 8, maxZ: 24, center: [-16, 16] },
  swamp: { minX: 8, maxX: 26, minZ: 8, maxZ: 24, center: [17, 16] },
  tallGrass: { minX: -24, maxX: -8, minZ: -38, maxZ: -22, center: [-16, -30] },
  rocky: { minX: 8, maxX: 26, minZ: -42, maxZ: -30, center: [17, -36] },
  mapFire: { x: 18, z: -18, radius: FIRE_RING.RADIUS },
};

// Bölge kenarına yaklaştıkça 1 → 0.25 düşen yoğunluk (PLAYER.SMOOTH_TERRAIN ile kademeli yavaşlama)
function boxEdgeFactor(x, z, box, ramp = 3) {
  const d = Math.min(x - box.minX, box.maxX - x, z - box.minZ, box.maxZ - z);
  return THREE.MathUtils.clamp(d / ramp, 0.25, 1);
}

const SURFACE_LABELS = {
  trail: 'PATİKA',
  offroad: 'YOL DIŞI',
  mud: 'ÇAMUR',
  swamp: 'BATAKLIK',
  tall_grass: 'YÜKSEK OT',
  rocky: 'KAYALIK',
};

function inBox(x, z, box) {
  return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
}

function createArenaEnv() {
  const half = 54;

  const getSurfaceInfo = (x, z) => {
    if (inBox(x, z, ARENA_ZONES.mud)) {
      return {
        surface: 'mud',
        mud: 0.9 * boxEdgeFactor(x, z, ARENA_ZONES.mud),
        rocky: 0,
        speedMult: TERRAIN_SPEED.mud,
        dragMult: 2.35,
        gripMult: 0.66,
        bumpiness: 0.45,
      };
    }
    if (inBox(x, z, ARENA_ZONES.swamp)) {
      return {
        surface: 'swamp',
        mud: 1.0,
        rocky: 0,
        speedMult: TERRAIN_SPEED.swamp,
        dragMult: 2.8,
        gripMult: 0.6,
        bumpiness: 0.38,
      };
    }
    if (inBox(x, z, ARENA_ZONES.rocky)) {
      return {
        surface: 'rocky',
        mud: 0,
        rocky: boxEdgeFactor(x, z, ARENA_ZONES.rocky),
        speedMult: TERRAIN_SPEED.rocky,
        dragMult: 1.2,
        gripMult: 0.9,
        bumpiness: 0.6,
      };
    }
    if (inBox(x, z, ARENA_ZONES.tallGrass)) {
      return {
        surface: 'tall_grass',
        mud: 0,
        rocky: 0,
        speedMult: TERRAIN_SPEED.tall_grass,
        dragMult: 1.4,
        gripMult: 0.9,
        bumpiness: 0.3,
      };
    }
    const onPath = Math.abs(x) < 5.5 || Math.abs(z) < 5.5 || Math.hypot(x, z) < 10.5;
    return {
      surface: onPath ? 'trail' : 'offroad',
      mud: 0,
      rocky: 0,
      speedMult: onPath ? TERRAIN_SPEED.trail : TERRAIN_SPEED.offroad,
      dragMult: onPath ? 1.0 : 1.5,
      gripMult: onPath ? 1.0 : 0.86,
      bumpiness: onPath ? 0.16 : 0.45,
    };
  };

  const getTerrainHeight = (x, z) => {
    if (inBox(x, z, ARENA_ZONES.mud)) {
      const ux = 1 - Math.abs(x + 16) / 8;
      const uz = 1 - Math.abs(z - 16) / 8;
      return -0.14 * Math.max(0, Math.min(ux, uz));
    }
    if (inBox(x, z, ARENA_ZONES.swamp)) {
      const ux = 1 - Math.abs(x - 17) / 9;
      const uz = 1 - Math.abs(z - 16) / 8;
      return -0.2 * Math.max(0, Math.min(ux, uz));
    }
    return 0;
  };

  return {
    startX: 0,
    startZ: 10,
    startYaw: 0,
    getRoadCenterX: () => 0,
    getTerrainHeight,
    getTerrainNormal: (_x, _z, target = new THREE.Vector3()) => target.set(0, 1, 0),
    getSurfaceInfo,
    clampBounds: (pos) => {
      let hit = false;
      if (pos.x < -half) { pos.x = -half; hit = true; }
      if (pos.x > half) { pos.x = half; hit = true; }
      if (pos.z < -half) { pos.z = -half; hit = true; }
      if (pos.z > half) { pos.z = half; hit = true; }
      return hit;
    },
  };
}

export class FootZombieLab {
  constructor(ctx) {
    this.ctx = ctx;
    this.meta = {
      id: 'foot',
      badge: 'DEPT 03',
      title: 'Yaya & Zombi Labı',
      desc: 'WASD + Fare nişan, [F] özel yetenek, [Space] kaçınma/zıplama, Crawler/Howler/Behemoth yapay zekâsı, gizlilik, şişe, ateş çemberi ve hız değiştirici sistemi.',
      uses3D: true,
    };

    this.initialized = false;
    this.scene = null;
    this.camera = null;
    this.env = createArenaEnv();
    this.colliders = [];
    this.pickups = [];

    // Oynanış durumu
    this.inVehicle = false;
    this.perks = new Set();
    this.inventory = { battery: 2, scrap: 2, medkit: 2 };
    this.godMode = false;
    this.unlimitedBottles = false;
    this.ignorePlayer = false;
    this.cameraMode = 'top3p'; // 'top3p' | 'fp' | 'tactical'
    this.fAbilityMode = 'bottle'; // 'bottle' | 'taunt' | 'fire'

    // Lab parametreleri
    this.timeScale = 1.0;
    this.zombieSpeedMult = 1.0;
    this.shoveForce = 11.5;
    this.freezeAI = false;
    this.showDebugVisuals = true;

    // Fare & nişangâh takibi
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._hasPointerAim = false;
    this._aimTarget = new THREE.Vector3(0, 0, 0);
    this._aimZombie = null;
    this._groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._lastInput = null;

    this.smokeTimer = 0;
    this._splashTimer = 0;
    this._hudTimer = 0;
    this._tagPool = [];
    this._zoneTagPool = [];
    this._visionCones = [];
    this._visionFovBuilt = ZOMBIE_AI.VISION_FOV_DEG;
    this._visionConeGeo = null;
  }

  _initScene() {
    if (this.initialized) return;
    this.initialized = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fc2e6);
    this.scene.fog = new THREE.Fog(0xb6d0e6, 75, 220);

    const { width, height } = this.ctx.getSize();
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.2, 340);
    this.cameraRig = new CameraRig(this.camera);

    const hemi = new THREE.HemisphereLight(0xd9ecff, 0x627a34, 0.94);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 1.55);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 190;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this._buildArena();

    this.particles = new ParticleSystem(this.scene);
    this.vehicle = new EscapeVehicle(this.scene, this.env);
    this.player = new PlayerCharacter(this.scene, this.env);
    this.zombies = new ZombieManager(this.scene, this.colliders, { env: this.env, autoSpawn: false });
    this.fpLook = new FpMouseLook(
      this.ctx.canvas,
      () => this.cameraMode === 'fp' && !this.inVehicle,
      (dx, dy) => this.player.applyLookDelta(dx, dy)
    );
    if (import.meta.env.DEV) window.__footLab = this; // Konsoldan inceleme / otomatik test için (yalnızca geliştirme)
    this.playerDead = false;
    this.currentScenario = 'broken-loop';
    this._buildDeathPanel();
    this.bottles = new BottleSystem(this.scene, this.env);
    this.fireRings = new FireRingSystem(this.scene, this.env);

    this._spawnMapFireRing();

    // Zemin debug halkaları ve nişangâh çizgisi
    this.noiseRing = this._createDebugRing(1, 0x38f2ff, 0.65);
    this.shoveRing = this._createDebugRing(1, 0xfacc15, 0.55);

    const aimLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.9, 0),
      new THREE.Vector3(0, 0.9, -4),
    ]);
    this.aimLine = new THREE.Line(
      aimLineGeo,
      new THREE.LineBasicMaterial({ color: 0x38f2ff, transparent: true, opacity: 0.65 })
    );
    this.aimLine.visible = false;

    this.scene.add(this.noiseRing, this.shoveRing, this.aimLine);

    this._loadScenario('tactical-classes');
  }

  _spawnMapFireRing() {
    this.fireRings.clearAll();
    this.fireRings.createRing({
      x: ARENA_ZONES.mapFire.x,
      z: ARENA_ZONES.mapFire.z,
      radius: FIRE_RING.RADIUS,
      permanent: true,
      isMapZone: true,
    });
  }

  _createDebugRing(radius, color, opacity = 0.75) {
    const geo = new THREE.RingGeometry(radius - 0.14, radius, 48);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity,
      })
    );
    mesh.position.y = 0.08;
    return mesh;
  }

  _buildArena() {
    const geo = new THREE.PlaneGeometry(126, 126, 72, 72);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, this.env.getTerrainHeight(pos.getX(i), pos.getZ(i)));
    }
    const nonIdx = geo.toNonIndexed();
    nonIdx.computeVertexNormals();

    const pAttr = nonIdx.attributes.position;
    const colors = new Float32Array(pAttr.count * 3);
    const cDirt = new THREE.Color(0xd5be96);
    const cGrass = new THREE.Color(0x83b034);
    const cGrassDeep = new THREE.Color(0x6d962a);
    const cMud = new THREE.Color(0x523c28);
    const cSwamp = new THREE.Color(0x3f5335);
    const cTallGrass = new THREE.Color(0x5b8f29);
    const cRocky = new THREE.Color(0x9a958c);
    const tmp = new THREE.Color();

    for (let i = 0; i < pAttr.count; i += 3) {
      const cx = (pAttr.getX(i) + pAttr.getX(i + 1) + pAttr.getX(i + 2)) / 3;
      const cz = (pAttr.getZ(i) + pAttr.getZ(i + 1) + pAttr.getZ(i + 2)) / 3;
      const surf = this.env.getSurfaceInfo(cx, cz).surface;

      if (surf === 'mud') tmp.copy(cMud);
      else if (surf === 'swamp') tmp.copy(cSwamp);
      else if (surf === 'tall_grass') tmp.copy(cTallGrass);
      else if (surf === 'rocky') tmp.copy(cRocky);
      else if (surf === 'trail') tmp.copy(cDirt);
      else tmp.copy(Math.max(Math.abs(cx), Math.abs(cz)) > 42 ? cGrassDeep : cGrass);

      const jitter = (Math.sin(cx * 1.3 + cz * 1.7) * 0.5 + 0.5) * 0.06 - 0.03;
      tmp.offsetHSL(0, 0, jitter);
      for (let k = 0; k < 3; k++) {
        colors[(i + k) * 3] = tmp.r;
        colors[(i + k) * 3 + 1] = tmp.g;
        colors[(i + k) * 3 + 2] = tmp.b;
      }
    }
    nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const floor = new THREE.Mesh(
      nonIdx,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true })
    );
    floor.receiveShadow = true;
    this.scene.add(floor);

    const mudPuddle = createMudPuddle(6.2, 6.4);
    mudPuddle.position.set(-16, -0.05, 16);
    this.scene.add(mudPuddle);

    const swampMat = new THREE.MeshStandardMaterial({
      color: 0x365242,
      roughness: 0.18,
      metalness: 0.22,
      transparent: true,
      opacity: 0.82,
      flatShading: true,
    });
    const swampPool = new THREE.Mesh(new THREE.CircleGeometry(7.2, 16), swampMat);
    swampPool.rotation.x = -Math.PI / 2;
    swampPool.position.set(17, -0.04, 16);
    this.scene.add(swampPool);

    const reedGeo = new THREE.ConeGeometry(0.11, 1.15, 4);
    reedGeo.translate(0, 0.57, 0);
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x4f772d, roughness: 0.88, flatShading: true });
    const reeds = new THREE.InstancedMesh(reedGeo, reedMat, 48);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 48; i++) {
      const a = i * 2.39996;
      const r = 1.8 + ((i * 19) % 100) * 0.055;
      const rx = 17 + Math.cos(a) * r;
      const rz = 16 + Math.sin(a) * r;
      dummy.position.set(rx, this.env.getTerrainHeight(rx, rz) - 0.02, rz);
      dummy.rotation.set(Math.sin(i) * 0.15, a, Math.cos(i) * 0.15);
      dummy.scale.setScalar(0.85 + (i % 4) * 0.18);
      dummy.updateMatrix();
      reeds.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(reeds);

    const tallGrassGeo = new THREE.ConeGeometry(0.17, 1.38, 3);
    tallGrassGeo.translate(0, 0.69, 0);
    const tallGrassMat = new THREE.MeshStandardMaterial({ color: 0x7cb518, roughness: 0.84, flatShading: true });
    const tallGrassInst = new THREE.InstancedMesh(tallGrassGeo, tallGrassMat, 190);
    for (let i = 0; i < 190; i++) {
      const gx = -23.4 + ((i * 37) % 148) * 0.1;
      const gz = -37.4 + ((i * 53) % 148) * 0.1;
      dummy.position.set(gx, 0, gz);
      dummy.rotation.set((Math.sin(i * 1.7) - 0.5) * 0.18, i * 0.9, (Math.cos(i * 1.3) - 0.5) * 0.18);
      const s = 0.82 + (i % 5) * 0.14;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      tallGrassInst.setMatrixAt(i, dummy.matrix);
    }
    tallGrassInst.receiveShadow = true;
    this.scene.add(tallGrassInst);

    // Kayalık bölge: dağınık çakıl taşları (çarpışmasız, yalnızca görsel)
    {
      const box = ARENA_ZONES.rocky;
      const pebbleMat = new THREE.MeshStandardMaterial({ color: 0x8b877f, roughness: 0.9, flatShading: true });
      let seed = 4242;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 60; i++) {
        const s = 0.12 + rand() * 0.24;
        const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), pebbleMat);
        peb.position.set(
          box.minX + 0.6 + rand() * (box.maxX - box.minX - 1.2),
          s * 0.4,
          box.minZ + 0.6 + rand() * (box.maxZ - box.minZ - 1.2)
        );
        peb.rotation.set(rand() * 3, rand() * 3, 0);
        peb.castShadow = true;
        this.scene.add(peb);
      }
    }

    const cabin = createWoodenCabin(false);
    cabin.position.set(-18, 0, -14);
    cabin.rotation.y = 0.45;
    this.scene.add(cabin);
    this.colliders.push({ x: -18, z: -14, radius: 3.1, blocksSight: true });

    const tent = createTent(true);
    tent.position.set(28, 0, -10);
    tent.rotation.y = -0.7;
    this.scene.add(tent);
    this.colliders.push({ x: 28, z: -10, radius: 2.0, blocksSight: true });

    const obstacles = [
      { type: 'fence', x: -10, z: -7, rot: 0.2 },
      { type: 'fence', x: 9, z: -10, rot: -0.35 },
      { type: 'log', x: -12, z: 3, rot: 0.7 },
      { type: 'log', x: 13, z: 3, rot: -0.5 },
      { type: 'boulder', x: -7, z: -22, r: 1.45 },
      { type: 'boulder', x: 7, z: -31, r: 1.3 },
      { type: 'boulder', x: 27, z: 2, r: 1.55 },
      { type: 'boulder', x: -27, z: 2, r: 1.5 },
      { type: 'tree', x: -29, z: 24 },
      { type: 'tree', x: 30, z: 24 },
      { type: 'tree', x: 0, z: -36 },
      { type: 'tree', x: -32, z: -12 },
      { type: 'tree', x: 34, z: -26 },
    ];

    obstacles.forEach((o, i) => {
      if (o.type === 'fence') {
        const f = createWoodenFence(4.4);
        f.position.set(o.x, 0, o.z);
        f.rotation.y = o.rot;
        this.scene.add(f);
        this.colliders.push({ x: o.x, z: o.z, radius: 1.6, blocksSight: true });
      } else if (o.type === 'log') {
        const l = createFallenLog(4.6, 0.42);
        l.position.set(o.x, 0, o.z);
        l.rotation.y = o.rot;
        this.scene.add(l);
        const ax = Math.cos(o.rot);
        const az = -Math.sin(o.rot);
        [-1.5, 0, 1.5].forEach((off) => {
          this.colliders.push({ x: o.x + ax * off, z: o.z + az * off, radius: 0.65, blocksSight: false });
        });
      } else if (o.type === 'boulder') {
        const r = createBoulder(o.r, i % 2 === 0);
        r.position.set(o.x, -0.15, o.z);
        this.scene.add(r);
        this.colliders.push({ x: o.x, z: o.z, radius: o.r * 0.85, blocksSight: true });
      } else if (o.type === 'tree') {
        const t = i % 2 === 0 ? createPineTree(1.15, 0) : createBroadleafTree(1.05, true);
        t.position.set(o.x, -0.1, o.z);
        this.scene.add(t);
        this.colliders.push({ x: o.x, z: o.z, radius: 0.95, blocksSight: true });
      }
    });

    for (let p = -56; p <= 56; p += 11) {
      [
        [p, -58],
        [p, 58],
        [-58, p],
        [58, p],
      ].forEach(([tx, tz], idx) => {
        const t = createPineTree(1.05 + ((Math.abs(tx + tz) + idx) % 4) * 0.14, idx % 2);
        t.position.set(tx, -0.1, tz);
        this.scene.add(t);
      });
    }

    this._createArenaPickups();
  }

  _createArenaPickups() {
    this.pickups.forEach((p) => this.scene.remove(p.mesh));
    this.pickups = [];

    const specs = [
      { type: 'scrap', x: -10, z: -12 },
      { type: 'medkit', x: 11, z: -12 },
      { type: 'battery', x: 0, z: -22 },
      { type: 'scrap', x: 22, z: 4 },
      { type: 'medkit', x: -22, z: 4 },
      { type: 'battery', x: -6, z: 26 },
    ];

    specs.forEach((s, idx) => {
      const mesh = createSupplyPickup(s.type);
      mesh.position.set(s.x, 0, s.z);
      this.scene.add(mesh);
      this.pickups.push({
        id: `lab_p_${idx}`,
        type: s.type,
        x: s.x,
        z: s.z,
        baseY: 0,
        mesh,
        collected: false,
      });
    });
  }

  _respawnPickups() {
    this.pickups.forEach((p) => {
      p.collected = false;
      p.mesh.visible = true;
    });
  }

  // ---------------------------------------------------------------------------
  // Ölüm: can 0 olunca otomatik doldurma YOK — oyuncu düşer, zombiler bırakır,
  // "ÖLDÜN" paneli çıkar; senaryo aynı ayarlarla yeniden başlatılabilir.
  // (Ölümsüz test için "Hasarsızlık (God Mode)" anahtarı kullanılır.)
  // ---------------------------------------------------------------------------
  _buildDeathPanel() {
    const host = this.ctx.canvasHost.parentElement || this.ctx.canvasHost;
    this.deathPanel = document.createElement('div');
    this.deathPanel.className = 'foot-death-panel hidden';
    this.deathPanel.innerHTML = `
      <div class="fdp-title">ÖLDÜN</div>
      <div class="fdp-sub"></div>
      <button type="button" class="lab-btn btn-alert fdp-retry">Tekrar Dene (Enter)</button>
    `;
    this.deathPanel.querySelector('.fdp-retry').addEventListener('click', () => this._retryScenario());
    host.appendChild(this.deathPanel);
  }

  _killPlayer(cause) {
    if (this.playerDead) return;
    this.playerDead = true;
    this.player.health = 0;
    this.player.velX = 0;
    this.player.velZ = 0;
    if (this.fpLook) this.fpLook.release();
    const scenBtn = document.querySelector(`[data-scen="${this.currentScenario}"]`);
    const scenName = scenBtn ? scenBtn.textContent.trim() : this.currentScenario;
    this.deathPanel.querySelector('.fdp-sub').textContent = `${cause ? cause.toUpperCase() + ' seni yakaladı. ' : ''}Senaryo: ${scenName}`;
    this.deathPanel.classList.remove('hidden');
    this.ctx.sound.playDamage();
    this.cameraRig.shake(0.6, 0.35);
  }

  _setAlive() {
    this.playerDead = false;
    if (this.deathPanel) this.deathPanel.classList.add('hidden');
    this.player.group.rotation.z = 0;
  }

  _retryScenario() {
    this._loadScenario(this.currentScenario || 'broken-loop');
    this.ctx.toast('Senaryo yeniden başladı (ayarların korundu).', 'restart');
  }

  _loadScenario(scenarioId) {
    this.currentScenario = scenarioId;
    this._setAlive();
    this.zombies.clearAll();
    this.bottles.clearAll();
    this._spawnMapFireRing();
    this._respawnPickups();

    this.vehicle.setPose(0, 14, 0);
    this.vehicle.battery = VEHICLE.MAX_BATTERY;
    this.vehicle.repair(VEHICLE.MAX_HULL);
    this.vehicle.pulseTimer = 0;

    this.player.resetState();
    this.ignorePlayer = false;

    if (scenarioId === 'tactical-classes') {
      // 3 Zombi Sınıfı: 3x Crawler, 1x Howler, 1x Behemoth + WASD + Fare + F + Space Dash!
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(0, 0, 8), 0);
      this.inventory = { battery: 2, scrap: 2, medkit: 2 };
      this.player.bottleAmmo = 6;

      this.zombies.spawnZombieAt(-5, -10, 'crawler', false, this.colliders, Math.PI);
      this.zombies.spawnZombieAt(4, -12, 'crawler', false, this.colliders, Math.PI);
      this.zombies.spawnZombieAt(-10, -16, 'crawler', false, this.colliders, 0.3);
      this.zombies.spawnZombieAt(0, -17, 'howler', false, this.colliders, Math.PI);
      this.zombies.spawnZombieAt(9, -15, 'behemoth', false, this.colliders, Math.PI);
      this.ctx.toast('Senaryo: Crawler / Howler / Behemoth — Fare ile nişan al, F Yetenek, Space Kaçınma!', 'zombie');
    } else if (scenarioId === 'broken-loop') {
      this.vehicle.setPose(0, 10, 0);
      this.vehicle.takeDamage(999);
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(-3.4, 0, 10), 0);
      this.inventory = { battery: 1, scrap: 1, medkit: 2 };
      this.player.bottleAmmo = BOTTLE.MAX_AMMO;

      const spawns = [
        [-9, -11, 'crawler', 0],
        [8, -12, 'crawler', Math.PI],
        [0, -20, 'howler', 0],
        [15, -4, 'runner', -Math.PI * 0.5],
        [-14, -22, 'behemoth', 0.4],
      ];
      spawns.forEach(([x, z, vid, yaw]) => this.zombies.spawnZombieAt(x, z, vid, false, this.colliders, yaw));
      this.ctx.toast('Senaryo: Bozuk Araç Loop — [2] ile tamir et veya kaçınarak uzaklaş!', 'scrap');
    } else if (scenarioId === 'stealth-bottle') {
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.vehicle.setPose(10, 26, 0);
      this.player.spawnAt(new THREE.Vector3(-12, 0, -6), 0);
      this.inventory = { battery: 2, scrap: 2, medkit: 2 };
      this.player.bottleAmmo = 6;

      const patrols = [
        [-16, -21, 'crawler', Math.PI],
        [-5, -15, 'crawler', -Math.PI * 0.5],
        [3, -18, 'howler', Math.PI * 0.3],
        [-24, -18, 'crawler', Math.PI * 0.7],
        [-8, -28, 'behemoth', 0],
      ];
      patrols.forEach(([x, z, vid, yaw]) => this.zombies.spawnZombieAt(x, z, vid, false, this.colliders, yaw));
      this.ctx.toast('Senaryo: Gizlilik & Şişe — Siper arkasında sessizleş, F/Tık ile şişe at!', 'stealth');
    } else if (scenarioId === 'fire-zone') {
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.vehicle.setPose(0, 28, 0);
      this.player.spawnAt(new THREE.Vector3(ARENA_ZONES.mapFire.x, 0, ARENA_ZONES.mapFire.z), 0);
      this.player.bottleAmmo = BOTTLE.MAX_AMMO;

      const types = ['crawler', 'crawler', 'howler', 'crawler', 'behemoth', 'crawler', 'crawler', 'howler'];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = FIRE_RING.RADIUS + 5.5 + (i % 2) * 3;
        this.zombies.spawnZombieAt(
          ARENA_ZONES.mapFire.x + Math.cos(a) * r,
          ARENA_ZONES.mapFire.z + Math.sin(a) * r,
          types[i],
          false,
          this.colliders
        );
      }
      this.ctx.toast('Senaryo: Ateş Çemberi — Güvenli bölge sınırında bekleyen zombileri gözlemle!', 'fire');
    } else if (scenarioId === 'terrain-health') {
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.vehicle.setPose(0, 28, 0);
      this.player.spawnAt(new THREE.Vector3(-4, 0, 14), 0);
      this.player.health = 65;
      this.player.bottleAmmo = BOTTLE.MAX_AMMO;

      this.zombies.spawnZombieAt(-14, -26, 'crawler', false, this.colliders);
      this.zombies.spawnZombieAt(16, -28, 'behemoth', false, this.colliders);
      this.ctx.toast('Senaryo: Arazi & Can Cezası — Çamur, Bataklık, Yüksek Ot üzerinde hız değişimini dene!', 'stamina');
    } else if (scenarioId === 'horde-chase') {
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(0, 0, 2), 0);
      this.inventory = { battery: 2, scrap: 2, medkit: 3 };
      this.player.bottleAmmo = 6;
      const variants = ['crawler', 'crawler', 'howler', 'crawler', 'behemoth', 'runner'];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 16 + (i % 3) * 5;
        this.zombies.spawnZombieAt(
          Math.cos(a) * r,
          Math.sin(a) * r - 4,
          variants[i % variants.length],
          false,
          this.colliders
        );
      }
      this.ctx.toast('Senaryo: 12 Zombi Sürü Baskını!', 'horde');
    } else if (scenarioId === 'inspect-1v1') {
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(0, 0, 4), 0);
      this.zombies.spawnZombieAt(-4, -10, 'crawler', false, this.colliders, Math.PI);
      this.zombies.spawnZombieAt(0, -13, 'howler', false, this.colliders, Math.PI);
      this.zombies.spawnZombieAt(5, -11, 'behemoth', false, this.colliders, Math.PI);
      this.ctx.toast('Senaryo: 3 Sınıf İnceleme (Crawler / Howler / Behemoth).', 'zombie');
    }

    this.cameraRig.initialized = false;
    this._syncInspectorToggles();
  }

  _syncInspectorToggles() {
    const igEl = document.getElementById('foot-tog-ignore');
    if (igEl) igEl.checked = this.ignorePlayer;
  }

  _spawnVariant(variantId, count = 1) {
    const focus = this.inVehicle ? this.vehicle.position : this.player.position;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * 9;
      let sx = THREE.MathUtils.clamp(focus.x + Math.cos(angle) * dist, -48, 48);
      let sz = THREE.MathUtils.clamp(focus.z + Math.sin(angle) * dist, -48, 48);
      if (this.fireRings.isPointInside(sx, sz, -1.5)) {
        sx = focus.x - Math.cos(angle) * (FIRE_RING.RADIUS + 4);
        sz = focus.z - Math.sin(angle) * (FIRE_RING.RADIUS + 4);
      }
      this.zombies.spawnZombieAt(sx, sz, variantId, false, this.colliders);
    }
    this.ctx.toast(`+${count} ${variantId.toUpperCase()} eklendi.`, 'zombie');
  }

  _toggleVehicle() {
    if (this.playerDead) return; // Ölüyken eylem yok
    this.ctx.sound.unlock();
    if (this.inVehicle) {
      this.vehicle.speed *= 0.2;
      const exitPos = this.vehicle.getExitPosition(this.colliders);
      this.player.spawnAt(exitPos, this.vehicle.yaw);
      this.vehicle.setDriverVisible(false);
      this.inVehicle = false;
      this.ctx.sound.playDoorToggle(false);
      this.ctx.toast('Araçtan inildi (Yaya Modu).', 'foot');
    } else {
      const dist = Math.hypot(
        this.player.position.x - this.vehicle.position.x,
        this.player.position.z - this.vehicle.position.z
      );
      if (this.vehicle.broken) {
        this.ctx.toast('Araç arızalı! Önce [2] Tamir Kiti kullan.', 'scrap');
        return;
      }
      if (dist <= PLAYER.ENTER_EXIT_RADIUS) {
        this.player.hideInVehicle();
        this.vehicle.setDriverVisible(this.cameraMode !== 'fp');
        this.inVehicle = true;
        this.ctx.sound.playDoorToggle(true);
        this.ctx.toast('KAÇIŞ-35\'e binildi.', 'car');
      } else {
        this.ctx.toast(`Araca binmek için yaklaş (${Math.round(dist)}m).`, 'car');
      }
    }
  }

  /**
   * Space tuşu: Araçta Sonik Korna, Yaya modunda Stamina tüketen Kaçınma / Zıplama (Dash/Dodge).
   */
  _triggerSpaceAction() {
    if (this.playerDead) return; // Ölüyken eylem yok
    this.ctx.sound.unlock();
    if (this.inVehicle) {
      if (this.vehicle.pulseTimer > 0) return;
      this.vehicle.pulseTimer = VEHICLE.PULSE_COOLDOWN;
      this.ctx.sound.playSonicHorn();
      this.particles.spawnSonicRing(this.vehicle.position, VEHICLE.PULSE_RADIUS, 0x38f2ff);
      this.cameraRig.shake(0.42, 0.2);
      const hits = this.zombies.applyRepulseWave(this.vehicle.position, VEHICLE.PULSE_RADIUS, 16, (p) =>
        this.particles.spawnBurst(p, 0x38f2ff, 5)
      );
      this.ctx.toast(`Sonik Korna: ${hits} zombi itildi.`, 'sonic');
      return;
    }

    const res = this.player.triggerDash(this._lastInput, this.cameraMode === 'fp' ? 'fp' : 'top3p');
    if (!res.ok) {
      if (res.reason === 'no_stamina') {
        this.ctx.toast(`Kaçınma için yeterli stamina yok (Gereken: %${PLAYER.DASH_STAMINA_COST}).`, 'stamina');
      }
      return;
    }
    this.ctx.sound.playDash();
    this.particles.spawnDust(this.player.position, 4, 0xe2e8f0);
  }

  /**
   * [F] Özel Yetenek: Seçili moda göre Nişangâha Şişe At / Taunt / Ateş Çemberi uygular ve bekleme süresi başlatır.
   */
  _triggerFAbility() {
    if (this.playerDead) return; // Ölüyken eylem yok
    if (this.inVehicle) {
      this.ctx.toast('[F] Özel yetenek yaya modundayken kullanılır.', 'bottle');
      return;
    }
    this.ctx.sound.unlock();
    if (this.player.fAbilityCooldown > 0) {
      this.ctx.toast(`Özel yetenek beklemede (${this.player.fAbilityCooldown.toFixed(1)}s).`, 'bottle');
      return;
    }

    if (this.fAbilityMode === 'taunt') {
      if (!this.player.consumeFAbilityCooldown(PLAYER.F_ABILITY_COOLDOWN)) return;
      this.player.tauntTimer = PLAYER.TAUNT_DURATION;
      this.player.breakStealth();
      this.ctx.sound.playTaunt();
      this.particles.spawnSonicRing(this.player.position, PLAYER.TAUNT_RADIUS, 0xf97316);
      const lured = this.zombies.applyTaunt(this.player.position, PLAYER.TAUNT_RADIUS, ZOMBIE_AI.TAUNT_AGGRO_DURATION);
      this.ctx.toast(`[F] TAUNT! ${lured} düşmanın dikkati çekildi.`, 'taunt');
    } else if (this.fAbilityMode === 'fire') {
      if (!this.player.consumeFAbilityCooldown(PLAYER.F_ABILITY_COOLDOWN)) return;
      const ring = this.fireRings.createRing({
        x: this.player.position.x,
        z: this.player.position.z,
        radius: FIRE_RING.RADIUS,
        duration: FIRE_RING.DURATION,
        permanent: false,
        isMapZone: false,
      });
      const pushed = this.zombies.repulseFromFireZone(ring);
      this.ctx.sound.playFireIgnite();
      this.particles.spawnSonicRing(this.player.position, FIRE_RING.RADIUS, 0xf97316);
      this.ctx.toast(`[F] Ateş Çemberi kuruldu (${pushed} düşman itildi).`, 'fire');
    } else {
      // Varsayılan [F] Yeteneği: Fare nişangâhına taktik şişe fırlatma
      if (!this.player.consumeFAbilityCooldown(PLAYER.F_ABILITY_COOLDOWN)) return;
      const aim = this._getCurrentAimPoint();
      this.player.throwAnimTimer = 0.26;
      this.ctx.sound.playBottleThrow();
      this.bottles.throwBottle(this.player.position, aim);
    }
  }

  _getCurrentAimPoint() {
    if (this._hasPointerAim && this.cameraMode !== 'fp') {
      return this._aimTarget.clone();
    }
    return new THREE.Vector3(
      this.player.position.x - Math.sin(this.player.yaw) * 10.5,
      this.player.position.y,
      this.player.position.z - Math.cos(this.player.yaw) * 10.5
    );
  }

  _triggerTaunt() {
    if (this.playerDead) return; // Ölüyken eylem yok
    if (this.inVehicle) {
      this.ctx.toast('Taunt yaya modundayken kullanılabilir.', 'taunt');
      return;
    }
    this.ctx.sound.unlock();
    if (!this.player.triggerTaunt()) {
      this.ctx.toast(`Taunt beklemede (${this.player.tauntCooldown.toFixed(1)}s).`, 'taunt');
      return;
    }
    this.ctx.sound.playTaunt();
    this.particles.spawnSonicRing(this.player.position, PLAYER.TAUNT_RADIUS, 0xf97316);
    const lured = this.zombies.applyTaunt(this.player.position, PLAYER.TAUNT_RADIUS, ZOMBIE_AI.TAUNT_AGGRO_DURATION);
    this.ctx.toast(`TAUNT! ${lured} düşmanın dikkati çekildi.`, 'taunt');
  }

  _throwBottle(targetPos = null) {
    if (this.playerDead) return; // Ölüyken eylem yok
    if (this.inVehicle) {
      this.ctx.toast('Şişe atmak için araçtan in (E).', 'bottle');
      return;
    }
    this.ctx.sound.unlock();
    if (this.player.bottleCooldown > 0) return;
    if (!this.unlimitedBottles && this.player.bottleAmmo <= 0) {
      this.ctx.toast('Şişe kalmadı! "+5 Şişe" veya "Sınırsız Şişe" kullan.', 'bottle');
      return;
    }
    const aim = targetPos || this._getCurrentAimPoint();
    if (!this.player.consumeBottle(this.unlimitedBottles)) return;
    this.ctx.sound.playBottleThrow();
    this.bottles.throwBottle(this.player.position, aim);
  }

  _placeFireRing() {
    if (this.playerDead) return; // Ölüyken eylem yok
    if (this.inVehicle) {
      this.ctx.toast('Ateş çemberini yaya modunda kurabilirsin.', 'fire');
      return;
    }
    this.ctx.sound.unlock();
    if (!this.player.consumeFireRingCooldown()) {
      this.ctx.toast(`Ateş çemberi beklemede (${this.player.fireRingCooldown.toFixed(1)}s).`, 'fire');
      return;
    }
    const ring = this.fireRings.createRing({
      x: this.player.position.x,
      z: this.player.position.z,
      radius: FIRE_RING.RADIUS,
      duration: FIRE_RING.DURATION,
      permanent: false,
      isMapZone: false,
    });
    const pushed = this.zombies.repulseFromFireZone(ring);
    this.ctx.sound.playFireIgnite();
    this.particles.spawnSonicRing(this.player.position, FIRE_RING.RADIUS, 0xf97316);
    this.ctx.toast(
      pushed > 0
        ? `Ateş Çemberi kuruldu (${FIRE_RING.DURATION.toFixed(0)}s)! ${pushed} düşman dışarı itildi.`
        : `Ateş Çemberi kuruldu (${FIRE_RING.DURATION.toFixed(0)}s Güvenli Bölge).`,
      'fire'
    );
  }

  _useItem(type) {
    if (this.playerDead) return; // Ölüyken eylem yok
    this.ctx.sound.unlock();
    if (this.inventory[type] <= 0) {
      this.ctx.toast('Bu malzemeden kalmadı.', 'horde');
      return;
    }
    if (type === 'battery') {
      this.inventory.battery--;
      this.vehicle.battery = Math.min(VEHICLE.MAX_BATTERY, this.vehicle.battery + 45);
      this.ctx.sound.playUseItem();
      this.particles.spawnBurst(this.vehicle.position, 0x38f2ff, 8);
      this.ctx.toast('+45% Batarya şarj edildi.', 'battery');
    } else if (type === 'scrap') {
      if (!this.inVehicle) {
        const dCar = Math.hypot(
          this.player.position.x - this.vehicle.position.x,
          this.player.position.z - this.vehicle.position.z
        );
        if (dCar > 7.5) {
          this.ctx.toast('Tamir için aracın yanına yaklaş.', 'scrap');
          return;
        }
      }
      this.inventory.scrap--;
      this.vehicle.repair(50);
      this.ctx.sound.playUseItem();
      this.particles.spawnBurst(this.vehicle.position, 0xfbbf24, 8);
      this.ctx.toast('Pickup tamir edildi! [E] ile binebilirsin.', 'scrap');
    } else if (type === 'medkit') {
      this.inventory.medkit--;
      this.player.health = Math.min(PLAYER.MAX_HEALTH, this.player.health + 45);
      this.player.stamina = PLAYER.MAX_STAMINA;
      this.player.staminaExhausted = false;
      this.ctx.sound.playUseItem();
      const pos = this.inVehicle ? this.vehicle.position : this.player.position;
      this.particles.spawnBurst(pos, 0x4ade80, 8);
      this.ctx.toast('+45 Can & Tam Kondisyon (Hız iyileşti).', 'medkit');
    }
  }

  _setCameraMode(mode) {
    this.cameraMode = mode;
    if (this.fpLook) {
      this.fpLook.sync();
      if (mode === 'fp' && !this.inVehicle && this.fpLook.supported) {
        this.ctx.toast('1. Kişi: fareyle bakmak için sahneye tıkla (ESC: imleci serbest bırak).', 'camera1p');
      }
    }
    if (mode !== 'tactical') {
      this.cameraRig.mode = mode;
      this.cameraRig.initialized = false;
    }
    this.vehicle.setDriverVisible(this.inVehicle && mode !== 'fp');
    document.querySelectorAll('.foot-cam-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === mode);
    });
  }

  _restoreDefaults() {
    Object.assign(PLAYER, DEFAULT_CONFIG_SNAPSHOT.PLAYER);
    Object.assign(TERRAIN_SPEED, DEFAULT_CONFIG_SNAPSHOT.TERRAIN_SPEED);
    Object.assign(BOTTLE, DEFAULT_CONFIG_SNAPSHOT.BOTTLE);
    Object.assign(FIRE_RING, DEFAULT_CONFIG_SNAPSHOT.FIRE_RING);
    Object.assign(ZOMBIE_AI, DEFAULT_CONFIG_SNAPSHOT.ZOMBIE_AI);
    Object.assign(ENEMY_CLASSES.crawler, DEFAULT_CONFIG_SNAPSHOT.ENEMY_CLASSES.crawler);
    Object.assign(ENEMY_CLASSES.howler, DEFAULT_CONFIG_SNAPSHOT.ENEMY_CLASSES.howler);
    Object.assign(ENEMY_CLASSES.behemoth, DEFAULT_CONFIG_SNAPSHOT.ENEMY_CLASSES.behemoth);
  }

  mount() {
    this._initScene();
    if (this.playerDead) this.deathPanel.classList.remove('hidden');
    this._renderInspector();
    this._updateKeyHints();
    this.cameraRig.initialized = false;
  }

  unmount() {
    this.ctx.sound.updateEngine(0, false, false);
    this._clearOverlayTags();
    if (this.fpLook) this.fpLook.release(); // Başka bölüme geçerken imleci serbest bırak
    if (this.deathPanel) this.deathPanel.classList.add('hidden'); // Diğer lab bölümlerinde görünmesin
  }

  reset() {
    this._restoreDefaults();
    this.timeScale = 1.0;
    this.zombieSpeedMult = 1.0;
    this.shoveForce = 11.5;
    this.freezeAI = false;
    this.unlimitedBottles = false;
    this.fAbilityMode = 'bottle';
    this._loadScenario('tactical-classes');
    this._renderInspector();
  }

  resize(width, height) {
    if (!this.camera) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  _updateKeyHints() {
    this.ctx.setKeyHints([
      { key: 'W A S D', label: 'Hareket' },
      { key: 'FARE', label: 'Bakış / Nişangâh' },
      { key: 'F', label: 'Özel Yetenek' },
      { key: 'SPACE', label: 'Kaçınma (Dash)' },
      { key: 'SHIFT', label: 'Koşu' },
      { key: 'T / Q / G', label: 'Taunt / Şişe / Ateş' },
      { key: 'C', label: 'Kamera' },
    ]);
  }

  _renderInspector() {
    const body = this.ctx.inspectorBody;
    body.innerHTML = `
      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('target', 13)} Senaryolar &amp; Kamera</span>
        </div>
        <div class="lab-btn-grid">
          <button class="lab-btn btn-alert foot-scen-btn" data-scen="tactical-classes">3 Zombi Sınıfı</button>
          <button class="lab-btn btn-pine foot-scen-btn" data-scen="stealth-bottle">Gizlilik &amp; Şişe</button>
          <button class="lab-btn btn-ochre foot-scen-btn" data-scen="fire-zone">Ateş Çemberi</button>
          <button class="lab-btn btn-teal foot-scen-btn" data-scen="terrain-health">Arazi &amp; Can</button>
          <button class="lab-btn foot-scen-btn" data-scen="broken-loop">Bozuk Araç Loop</button>
          <button class="lab-btn foot-scen-btn" data-scen="horde-chase">Sürü Baskını (12)</button>
        </div>
        <div class="lab-btn-grid">
          <button id="foot-btn-togglecar" class="lab-btn btn-teal">${icon('doorEnter', 12)} Araç İn / Bin (E)</button>
          <button id="foot-btn-copycfg" class="lab-btn">${icon('copy', 12)} Ayar JSON Kopyala</button>
        </div>
        <div class="lab-btn-grid cols-3">
          <button class="lab-btn foot-cam-btn ${this.cameraMode === 'top3p' ? 'active' : ''}" data-cam="top3p">TPS (3. Kişi)</button>
          <button class="lab-btn foot-cam-btn ${this.cameraMode === 'tactical' ? 'active' : ''}" data-cam="tactical">Top-Down</button>
          <button class="lab-btn foot-cam-btn ${this.cameraMode === 'fp' ? 'active' : ''}" data-cam="fp">FPS (1. Kişi)</button>
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('dash', 13)} Kontroller, [F] Yetenek &amp; Kaçınma</span>
          <span id="foot-f-status" class="lab-card-meta">F: HAZIR</span>
        </div>
        <select id="foot-f-mode" class="lab-select" title="[F] Özel Yetenek Modu">
          <option value="bottle" ${this.fAbilityMode === 'bottle' ? 'selected' : ''}>[F] Yeteneği: Şişe Fırlat (Nişangâha)</option>
          <option value="taunt" ${this.fAbilityMode === 'taunt' ? 'selected' : ''}>[F] Yeteneği: Taunt (Dikkat Çek)</option>
          <option value="fire" ${this.fAbilityMode === 'fire' ? 'selected' : ''}>[F] Yeteneği: Ateş Çemberi Kur</option>
        </select>
        <div class="lab-btn-grid">
          <button id="foot-btn-f-ability" class="lab-btn btn-ochre">${icon('target', 12)} [F] Özel Yetenek</button>
          <button id="foot-btn-dash" class="lab-btn btn-teal">${icon('dash', 12)} [Space] Kaçınma</button>
        </div>
        ${this._sliderHTML('foot-f-cd', '[F] Yetenek Bekleme Süresi', PLAYER.F_ABILITY_COOLDOWN, 0.5, 12.0, 0.5, 's')}
        ${this._sliderHTML('foot-dash-cost', 'Kaçınma Stamina Tüketimi', PLAYER.DASH_STAMINA_COST, 5, 60, 5, '%')}
        ${this._sliderHTML('foot-dash-spd', 'Kaçınma Hamle Hızı', PLAYER.DASH_SPEED, 12, 32, 1, 'm/s')}
        ${this._sliderHTML('foot-dash-cd', 'Kaçınma Bekleme Süresi', PLAYER.DASH_COOLDOWN, 0.3, 3.0, 0.05, 's')}
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('zombie', 13)} 3 Zombi Sınıfı &amp; Yapay Zekâ</span>
          <span id="foot-zcount" class="lab-card-meta">0 aktif</span>
        </div>
        <div class="lab-btn-grid">
          <button class="lab-btn btn-pine foot-spawn-btn" data-vid="crawler">+Crawler (Kambur)</button>
          <button class="lab-btn btn-teal foot-spawn-btn" data-vid="howler">+Howler (Uluyan)</button>
          <button class="lab-btn btn-alert foot-spawn-btn" data-vid="behemoth">+Behemoth (Mutant)</button>
          <button id="foot-btn-squad" class="lab-btn btn-ochre">+Takım (3C+1H+1B)</button>
        </div>
        <div class="lab-btn-grid cols-3">
          ${ZOMBIE_VARIANTS.filter((v) => !v.classType)
            .map((v) => `<button class="lab-btn foot-spawn-btn" data-vid="${v.id}">+${v.id}</button>`)
            .join('')}
          <button id="foot-btn-clearz" class="lab-btn">${icon('trash', 12)} Temizle</button>
        </div>
        <div class="lab-btn-grid cols-2">
          <button id="foot-btn-stagger" class="lab-btn btn-ochre">Stagger At</button>
          <button id="foot-btn-ko" class="lab-btn btn-alert">KO Testi</button>
        </div>
        <label class="toggle-row">
          <span>Zombi AI Dondur (Poz İncele)</span>
          <input id="foot-tog-freeze" type="checkbox" ${this.freezeAI ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Hasarsızlık (God Mode)</span>
          <input id="foot-tog-god" type="checkbox" ${this.godMode ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Görüş Konileri, Nişangâh &amp; Etiketler</span>
          <input id="foot-tog-debug" type="checkbox" ${this.showDebugVisuals ? 'checked' : ''} />
        </label>

        ${this._sliderHTML('foot-cr-spd', 'Crawler Hızı', ENEMY_CLASSES.crawler.speed, 1.5, 8.0, 0.1, 'm/s')}
        ${this._sliderHTML('foot-cr-vis', 'Crawler Algılama Menzili', ENEMY_CLASSES.crawler.visionRange, 6, 28, 0.5, 'm')}
        ${this._sliderHTML('foot-cr-dmg', 'Crawler Saldırı Hasarı', ENEMY_CLASSES.crawler.damage, 4, 30, 1, '')}

        ${this._sliderHTML('foot-hw-spd', 'Howler Hızı', ENEMY_CLASSES.howler.speed, 2.0, 9.0, 0.1, 'm/s')}
        ${this._sliderHTML('foot-hw-vis', 'Howler Algılama Menzili', ENEMY_CLASSES.howler.visionRange, 8, 32, 0.5, 'm')}
        ${this._sliderHTML('foot-hw-rad', 'Howler Uluma Yarıçapı', ENEMY_CLASSES.howler.howlRadius, 10, 50, 1, 'm')}
        ${this._sliderHTML('foot-hw-dmg', 'Howler Saldırı Hasarı', ENEMY_CLASSES.howler.damage, 2, 20, 1, '')}

        ${this._sliderHTML('foot-bh-spd', 'Behemoth Hızı', ENEMY_CLASSES.behemoth.speed, 0.8, 5.0, 0.05, 'm/s')}
        ${this._sliderHTML('foot-bh-trn', 'Behemoth Dönüş Hızı', ENEMY_CLASSES.behemoth.turnRate, 0.5, 6.0, 0.1, 'r/s')}
        ${this._sliderHTML('foot-bh-vis', 'Behemoth Algılama Menzili', ENEMY_CLASSES.behemoth.visionRange, 6, 28, 0.5, 'm')}
        ${this._sliderHTML('foot-bh-hp', 'Behemoth Canı (HP)', ENEMY_CLASSES.behemoth.hp, 4, 25, 1, '')}
        ${this._sliderHTML('foot-bh-dmg', 'Behemoth Saldırı Hasarı', ENEMY_CLASSES.behemoth.damage, 15, 70, 2, '')}

        ${this._sliderHTML('foot-timescale', 'Zaman Ölçeği (Slow-Mo)', this.timeScale, 0.1, 1.5, 0.05, 'x')}
        ${this._sliderHTML('foot-zspd', 'Genel Zombi Hız Çarpanı', this.zombieSpeedMult, 0.2, 2.4, 0.05, 'x')}
        ${this._sliderHTML('foot-vfov', 'Görüş Açısı (FOV)', ZOMBIE_AI.VISION_FOV_DEG, 45, 180, 5, '°')}
        ${this._sliderHTML('foot-losetrack', 'İz Kaybetme Süresi', ZOMBIE_AI.LOSE_TRACK_TIME, 0, 6, 0.1, 's')}
        ${this._sliderHTML('foot-searchtime', 'Son Görülen Yerde Arama', ZOMBIE_AI.SEARCH_TIME, 0, 12, 0.5, 's')}
        <div class="stat-grid cols-3">
          <div class="stat-box"><span class="stat-k">Idle/Arama</span><span id="foot-st-idle" class="stat-v">0</span></div>
          <div class="stat-box"><span class="stat-k">Chase/Uluma</span><span id="foot-st-chase" class="stat-v">0</span></div>
          <div class="stat-box"><span class="stat-k">Stun/Stag</span><span id="foot-st-stagger" class="stat-v">0</span></div>
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('bottle', 13)} Gizlilik, Taunt, Şişe &amp; Ateş</span>
          <span id="foot-stealth-badge" class="lab-card-meta">SESLİ</span>
        </div>
        <div class="lab-btn-grid">
          <button id="foot-btn-taunt" class="lab-btn btn-ochre">${icon('taunt', 12)} Taunt At (T)</button>
          <button id="foot-btn-bottle" class="lab-btn btn-teal">${icon('bottle', 12)} Şişe (<span id="foot-inv-bot">${this.player ? this.player.bottleAmmo : BOTTLE.MAX_AMMO}</span>)</button>
          <button id="foot-btn-fire" class="lab-btn btn-alert">${icon('fire', 12)} Ateş Çemberi (G)</button>
          <button id="foot-btn-refill-bot" class="lab-btn">+5 Şişe Ekle</button>
        </div>
        <label class="toggle-row">
          <span>Sınırsız Şişe (Lab Testi)</span>
          <input id="foot-tog-unlimbot" type="checkbox" ${this.unlimitedBottles ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Düşmanlar Oyuncuyu Yoksay</span>
          <input id="foot-tog-ignore" type="checkbox" ${this.ignorePlayer ? 'checked' : ''} />
        </label>
        ${this._sliderHTML('foot-silence-delay', 'Sessizlik Süresi (X sn)', PLAYER.STILLNESS_SILENCE_DELAY, 0.5, 6.0, 0.1, 's')}
        ${this._sliderHTML('foot-taunt-rad', 'Taunt Çapı', PLAYER.TAUNT_RADIUS, 8, 45, 1, 'm')}
        ${this._sliderHTML('foot-bot-stun', 'Şişe Stun Süresi (Y sn)', BOTTLE.STUN_DURATION, 1.0, 8.0, 0.25, 's')}
        ${this._sliderHTML('foot-bot-srad', 'Şişe Ses Alanı Yarıçapı', BOTTLE.SOUND_RADIUS, 6, 32, 1, 'm')}
        ${this._sliderHTML('foot-fire-rad', 'Ateş Çemberi Yarıçapı', FIRE_RING.RADIUS, 3.0, 12.0, 0.5, 'm')}
        ${this._sliderHTML('foot-fire-dur', 'Ateş Çemberi Süresi', FIRE_RING.DURATION, 5, 45, 1, 's')}
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('stamina', 13)} Ortak Hız, Stamina &amp; Arazi</span>
          <span id="foot-surf-badge" class="lab-card-meta">PATİKA</span>
        </div>
        <div class="speed-breakdown">
          <div id="foot-speed-eq" class="speed-eq">
            <span class="speed-pill">Baz ${PLAYER.WALK_SPEED.toFixed(1)}</span>
            <span class="speed-pill">× Koşu 1.00</span>
            <span class="speed-pill">× Zemin 1.00</span>
            <span class="speed-pill">× Can 1.00</span>
            <span class="speed-pill final">= ${PLAYER.WALK_SPEED.toFixed(1)} m/s</span>
          </div>
          <div class="stat-grid cols-3">
            <div class="stat-box"><span class="stat-k">Stamina</span><span id="foot-st-stam" class="stat-v">100%</span></div>
            <div class="stat-box"><span class="stat-k">Can</span><span id="foot-st-hp" class="stat-v">100</span></div>
            <div class="stat-box"><span class="stat-k">Gürültü</span><span id="foot-st-noise" class="stat-v">0m</span></div>
          </div>
        </div>
        <div class="lab-btn-grid">
          <button id="foot-btn-dmg25" class="lab-btn btn-alert">-25 Hasar Ver</button>
          <button id="foot-btn-heal25" class="lab-btn btn-pine">+25 Can İyileş</button>
        </div>
        ${this._sliderHTML('foot-walk', 'Baz Yürüme Hızı', PLAYER.WALK_SPEED, 3.5, 14, 0.2, 'm/s')}
        ${this._sliderHTML('foot-sprint', 'Koşu Hızı (Sprint)', PLAYER.SPRINT_SPEED, 6, 20, 0.2, 'm/s')}
        ${this._sliderHTML('foot-sdrain', 'Stamina Tüketim (Koşu)', PLAYER.STAMINA_DRAIN, 5, 50, 1, '%/sn')}
        ${this._sliderHTML('foot-sregen-idle', 'Stamina Dolum (Durma)', PLAYER.STAMINA_REGEN_IDLE, 5, 50, 1, '%/sn')}
        ${this._sliderHTML('foot-sregen-walk', 'Stamina Dolum (Yürüme)', PLAYER.STAMINA_REGEN_WALK, 3, 40, 1, '%/sn')}
        ${this._sliderHTML('foot-sthr', 'Tükenme Eşiği', PLAYER.STAMINA_EXHAUST_RECOVER_THRESHOLD, 10, 60, 5, '%')}
        ${this._sliderHTML('foot-minhp', 'Min Can Hız Çarpanı', PLAYER.MIN_HEALTH_SPEED_MULT, 0.25, 1.0, 0.05, 'x')}
        ${this._sliderHTML('foot-m-mud', 'Çamur Hız Çarpanı', TERRAIN_SPEED.mud, 0.2, 1.0, 0.02, 'x')}
        ${this._sliderHTML('foot-m-swamp', 'Bataklık Hız Çarpanı', TERRAIN_SPEED.swamp, 0.2, 1.0, 0.02, 'x')}
        ${this._sliderHTML('foot-m-grass', 'Yüksek Ot Hız Çarpanı', TERRAIN_SPEED.tall_grass, 0.3, 1.0, 0.02, 'x')}
        ${this._sliderHTML('foot-m-off', 'Yol Dışı Hız Çarpanı', TERRAIN_SPEED.offroad, 0.3, 1.0, 0.02, 'x')}
        ${this._sliderHTML('foot-m-rocky', 'Kayalık Hız Çarpanı', TERRAIN_SPEED.rocky, 0.3, 1.0, 0.02, 'x')}
        ${this._sliderHTML('foot-exhaust', 'Yorgun Yürüme Çarpanı', PLAYER.EXHAUST_SPEED_MULT, 0.3, 1.0, 0.05, 'x')}
        ${this._sliderHTML('foot-accel', 'Hızlanma İvmesi', PLAYER.ACCEL, 6, 80, 1, 'm/s²')}
        <label class="toggle-row">
          <span>İvme (yumuşak başla-dur)</span>
          <input id="foot-tog-inertia" type="checkbox" ${PLAYER.USE_INERTIA ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Zemin kenarında kademeli yavaşlama</span>
          <input id="foot-tog-smoothterrain" type="checkbox" ${PLAYER.SMOOTH_TERRAIN ? 'checked' : ''} />
        </label>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('medkit', 13)} Core Loop Envanter</span>
        </div>
        <div class="lab-btn-grid cols-3">
          <button id="foot-btn-use1" class="lab-btn">[1] Şarj (<span id="foot-inv-bat">${this.inventory.battery}</span>)</button>
          <button id="foot-btn-use2" class="lab-btn">[2] Tamir (<span id="foot-inv-scr">${this.inventory.scrap}</span>)</button>
          <button id="foot-btn-use3" class="lab-btn">[3] Med (<span id="foot-inv-med">${this.inventory.medkit}</span>)</button>
        </div>
        <div class="lab-btn-grid">
          <button id="foot-btn-loot" class="lab-btn btn-pine">Sandıkları Yenile</button>
          <button id="foot-btn-heal" class="lab-btn">Can &amp; Araç %100</button>
        </div>
      </div>
    `;

    body.querySelectorAll('.foot-scen-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._loadScenario(btn.dataset.scen));
    });
    body.querySelectorAll('.foot-cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._setCameraMode(btn.dataset.cam));
    });
    document.getElementById('foot-btn-togglecar').addEventListener('click', () => this._toggleVehicle());

    document.getElementById('foot-f-mode').addEventListener('change', (e) => {
      this.fAbilityMode = e.target.value;
    });
    document.getElementById('foot-btn-f-ability').addEventListener('click', () => this._triggerFAbility());
    document.getElementById('foot-btn-dash').addEventListener('click', () => this._triggerSpaceAction());

    document.getElementById('foot-btn-taunt').addEventListener('click', () => this._triggerTaunt());
    document.getElementById('foot-btn-bottle').addEventListener('click', () => this._throwBottle());
    document.getElementById('foot-btn-fire').addEventListener('click', () => this._placeFireRing());
    document.getElementById('foot-btn-refill-bot').addEventListener('click', () => {
      this.player.bottleAmmo += 5;
      this.ctx.sound.playPickup();
      this.ctx.toast('+5 Şişe eklendi.', 'bottle');
    });

    document.getElementById('foot-tog-unlimbot').addEventListener('change', (e) => {
      this.unlimitedBottles = e.target.checked;
    });
    document.getElementById('foot-tog-ignore').addEventListener('change', (e) => {
      this.ignorePlayer = e.target.checked;
    });

    document.getElementById('foot-btn-dmg25').addEventListener('click', () => {
      if (this.playerDead) return;
      this.player.takeDamage(25);
      this.ctx.sound.playDamage();
      if (this.player.health <= 0) {
        this._killPlayer('Test hasarı');
        return;
      }
      this.ctx.toast(`-25 Hasar (Can: ${Math.round(this.player.health)} — Hız cezası arttı).`, 'health');
    });
    document.getElementById('foot-btn-heal25').addEventListener('click', () => {
      this.player.health = Math.min(PLAYER.MAX_HEALTH, this.player.health + 25);
      this.ctx.sound.playUseItem();
      this.ctx.toast(`+25 İyileşme (Can: ${Math.round(this.player.health)} — Hız arttı).`, 'medkit');
    });

    body.querySelectorAll('.foot-spawn-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._spawnVariant(btn.dataset.vid, 1));
    });
    document.getElementById('foot-btn-squad').addEventListener('click', () => {
      this._spawnVariant('crawler', 3);
      this._spawnVariant('howler', 1);
      this._spawnVariant('behemoth', 1);
    });
    document.getElementById('foot-btn-stagger').addEventListener('click', () => {
      const origin = this.inVehicle ? this.vehicle.position : this.player.position;
      this.particles.spawnSonicRing(origin, 28, 0xfacc15);
      const n = this.zombies.applyRepulseWave(origin, 40, this.shoveForce);
      this.ctx.sound.playBonk();
      this.ctx.toast(`${n} zombiye Stagger uygulandı.`, 'shove');
    });
    document.getElementById('foot-btn-ko').addEventListener('click', () => {
      const origin = this.inVehicle ? this.vehicle.position : this.player.position;
      const n = this.zombies.knockoutAll(origin);
      this.ctx.sound.playBonk();
      this.ctx.toast(`${n} zombi KO animasyonuna sokuldu.`, 'zombie');
    });
    document.getElementById('foot-btn-clearz').addEventListener('click', () => {
      this.zombies.clearAll();
      this.ctx.toast('Tüm zombiler temizlendi.', 'trash');
    });

    document.getElementById('foot-tog-freeze').addEventListener('change', (e) => {
      this.freezeAI = e.target.checked;
    });
    document.getElementById('foot-tog-god').addEventListener('change', (e) => {
      this.godMode = e.target.checked;
    });
    document.getElementById('foot-tog-debug').addEventListener('change', (e) => {
      this.showDebugVisuals = e.target.checked;
      if (!this.showDebugVisuals) this._clearOverlayTags();
    });

    // F Yeteneği & Kaçınma sliderları
    this._bindLocalSlider('foot-f-cd', (v) => (PLAYER.F_ABILITY_COOLDOWN = v), 's');
    this._bindLocalSlider('foot-dash-cost', (v) => (PLAYER.DASH_STAMINA_COST = v), '%');
    this._bindLocalSlider('foot-dash-spd', (v) => (PLAYER.DASH_SPEED = v), 'm/s');
    this._bindLocalSlider('foot-dash-cd', (v) => (PLAYER.DASH_COOLDOWN = v), 's');

    // 3 Zombi Sınıfı sliderları
    this._bindLocalSlider('foot-cr-spd', (v) => (ENEMY_CLASSES.crawler.speed = v), 'm/s');
    this._bindLocalSlider('foot-cr-vis', (v) => (ENEMY_CLASSES.crawler.visionRange = v), 'm');
    this._bindLocalSlider('foot-cr-dmg', (v) => (ENEMY_CLASSES.crawler.damage = v), '');

    this._bindLocalSlider('foot-hw-spd', (v) => (ENEMY_CLASSES.howler.speed = v), 'm/s');
    this._bindLocalSlider('foot-hw-vis', (v) => (ENEMY_CLASSES.howler.visionRange = v), 'm');
    this._bindLocalSlider('foot-hw-rad', (v) => (ENEMY_CLASSES.howler.howlRadius = v), 'm');
    this._bindLocalSlider('foot-hw-dmg', (v) => (ENEMY_CLASSES.howler.damage = v), '');

    this._bindLocalSlider('foot-bh-spd', (v) => (ENEMY_CLASSES.behemoth.speed = v), 'm/s');
    this._bindLocalSlider('foot-bh-trn', (v) => (ENEMY_CLASSES.behemoth.turnRate = v), 'r/s');
    this._bindLocalSlider('foot-bh-vis', (v) => (ENEMY_CLASSES.behemoth.visionRange = v), 'm');
    this._bindLocalSlider('foot-bh-hp', (v) => {
      ENEMY_CLASSES.behemoth.hp = v;
      for (const z of this.zombies.zombies) {
        if (z.classType === 'behemoth') {
          z.maxHp = v;
          z.hp = Math.min(z.hp, v);
        }
      }
    }, '');
    this._bindLocalSlider('foot-bh-dmg', (v) => (ENEMY_CLASSES.behemoth.damage = v), '');

    // Gizlilik / Şişe / Ateş sliderları
    this._bindLocalSlider('foot-silence-delay', (v) => (PLAYER.STILLNESS_SILENCE_DELAY = v), 's');
    this._bindLocalSlider('foot-taunt-rad', (v) => (PLAYER.TAUNT_RADIUS = v), 'm');
    this._bindLocalSlider('foot-bot-stun', (v) => (BOTTLE.STUN_DURATION = v), 's');
    this._bindLocalSlider('foot-bot-srad', (v) => (BOTTLE.SOUND_RADIUS = v), 'm');
    this._bindLocalSlider('foot-fire-rad', (v) => {
      FIRE_RING.RADIUS = v;
      this._spawnMapFireRing();
    }, 'm');
    this._bindLocalSlider('foot-fire-dur', (v) => (FIRE_RING.DURATION = v), 's');

    // Hız / Stamina / Arazi sliderları
    this._bindLocalSlider('foot-walk', (v) => (PLAYER.WALK_SPEED = v), 'm/s');
    this._bindLocalSlider('foot-sprint', (v) => (PLAYER.SPRINT_SPEED = v), 'm/s');
    this._bindLocalSlider('foot-sdrain', (v) => (PLAYER.STAMINA_DRAIN = v), '%/sn');
    this._bindLocalSlider('foot-sregen-idle', (v) => (PLAYER.STAMINA_REGEN_IDLE = v), '%/sn');
    this._bindLocalSlider('foot-sregen-walk', (v) => (PLAYER.STAMINA_REGEN_WALK = v), '%/sn');
    this._bindLocalSlider('foot-sthr', (v) => (PLAYER.STAMINA_EXHAUST_RECOVER_THRESHOLD = v), '%');
    this._bindLocalSlider('foot-minhp', (v) => (PLAYER.MIN_HEALTH_SPEED_MULT = v), 'x');
    this._bindLocalSlider('foot-m-mud', (v) => (TERRAIN_SPEED.mud = v), 'x');
    this._bindLocalSlider('foot-m-swamp', (v) => (TERRAIN_SPEED.swamp = v), 'x');
    this._bindLocalSlider('foot-m-grass', (v) => (TERRAIN_SPEED.tall_grass = v), 'x');
    this._bindLocalSlider('foot-m-off', (v) => (TERRAIN_SPEED.offroad = v), 'x');
    this._bindLocalSlider('foot-m-rocky', (v) => (TERRAIN_SPEED.rocky = v), 'x');
    this._bindLocalSlider('foot-exhaust', (v) => (PLAYER.EXHAUST_SPEED_MULT = v), 'x');
    this._bindLocalSlider('foot-accel', (v) => (PLAYER.ACCEL = v), 'm/s²');
    this._bindLocalSlider('foot-losetrack', (v) => (ZOMBIE_AI.LOSE_TRACK_TIME = v), 's');
    this._bindLocalSlider('foot-searchtime', (v) => (ZOMBIE_AI.SEARCH_TIME = v), 's');
    document.getElementById('foot-tog-inertia').addEventListener('change', (e) => {
      PLAYER.USE_INERTIA = e.target.checked;
    });
    document.getElementById('foot-tog-smoothterrain').addEventListener('change', (e) => {
      PLAYER.SMOOTH_TERRAIN = e.target.checked;
    });

    // Zombi genel sliderları
    this._bindLocalSlider('foot-timescale', (v) => (this.timeScale = v), 'x');
    this._bindLocalSlider('foot-zspd', (v) => (this.zombieSpeedMult = v), 'x');
    this._bindLocalSlider('foot-vfov', (v) => (ZOMBIE_AI.VISION_FOV_DEG = v), '°');

    document.getElementById('foot-btn-use1').addEventListener('click', () => this._useItem('battery'));
    document.getElementById('foot-btn-use2').addEventListener('click', () => this._useItem('scrap'));
    document.getElementById('foot-btn-use3').addEventListener('click', () => this._useItem('medkit'));
    document.getElementById('foot-btn-loot').addEventListener('click', () => {
      this._respawnPickups();
      this.ctx.toast('Arena malzeme sandıkları yenilendi.', 'medkit');
    });
    document.getElementById('foot-btn-heal').addEventListener('click', () => {
      this.player.health = PLAYER.MAX_HEALTH;
      this.player.stamina = PLAYER.MAX_STAMINA;
      this.player.staminaExhausted = false;
      this.vehicle.repair(100);
      this.vehicle.battery = VEHICLE.MAX_BATTERY;
      this.ctx.sound.playUseItem();
      this.ctx.toast('Oyuncu & araç tam yenilendi.', 'health');
    });
    document.getElementById('foot-btn-copycfg').addEventListener('click', () => {
      const data = {
        PLAYER: {
          WALK_SPEED: PLAYER.WALK_SPEED,
          SPRINT_SPEED: PLAYER.SPRINT_SPEED,
          F_ABILITY_COOLDOWN: PLAYER.F_ABILITY_COOLDOWN,
          DASH_STAMINA_COST: PLAYER.DASH_STAMINA_COST,
          DASH_SPEED: PLAYER.DASH_SPEED,
          DASH_COOLDOWN: PLAYER.DASH_COOLDOWN,
          STAMINA_DRAIN: PLAYER.STAMINA_DRAIN,
          STAMINA_REGEN_IDLE: PLAYER.STAMINA_REGEN_IDLE,
          STAMINA_REGEN_WALK: PLAYER.STAMINA_REGEN_WALK,
          STAMINA_EXHAUST_RECOVER_THRESHOLD: PLAYER.STAMINA_EXHAUST_RECOVER_THRESHOLD,
          MIN_HEALTH_SPEED_MULT: PLAYER.MIN_HEALTH_SPEED_MULT,
          STILLNESS_SILENCE_DELAY: PLAYER.STILLNESS_SILENCE_DELAY,
          TAUNT_RADIUS: PLAYER.TAUNT_RADIUS,
        },
        ENEMY_CLASSES: {
          crawler: { ...ENEMY_CLASSES.crawler },
          howler: { ...ENEMY_CLASSES.howler },
          behemoth: { ...ENEMY_CLASSES.behemoth },
        },
        TERRAIN_SPEED: { ...TERRAIN_SPEED },
        BOTTLE: { ...BOTTLE },
        FIRE_RING: { ...FIRE_RING },
      };
      this.ctx.copyText(JSON.stringify(data, null, 2), 'Yaya & Zombi ayarları');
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

  _bindLocalSlider(id, setter, unit) {
    const el = document.getElementById(id);
    if (!el) return;
    const step = parseFloat(el.step);
    el.addEventListener('input', () => {
      const val = parseFloat(el.value);
      setter(val);
      const vEl = document.getElementById(`${id}-val`);
      if (vEl) vEl.textContent = `${val.toFixed(step < 0.1 ? 2 : 1)}${unit}`;
    });
  }

  onKeyDown(code) {
    if (this.playerDead) {
      // Ölüyken yalnızca yeniden deneme (kamera değiştirmeye izin ver)
      if (code === 'Enter' || code === 'NumpadEnter') this._retryScenario();
      if (code !== 'KeyC') return;
    }
    if (code === 'KeyE') this._toggleVehicle();
    else if (code === 'Space') this._triggerSpaceAction();
    else if (code === 'KeyF') this._triggerFAbility();
    else if (code === 'KeyT') this._triggerTaunt();
    else if (code === 'KeyQ') this._throwBottle();
    else if (code === 'KeyG') this._placeFireRing();
    else if (code === 'KeyC') {
      const modes = ['top3p', 'tactical', 'fp'];
      this._setCameraMode(modes[(modes.indexOf(this.cameraMode) + 1) % modes.length]);
    } else if (code === 'Digit1') this._useItem('battery');
    else if (code === 'Digit2') this._useItem('scrap');
    else if (code === 'Digit3') this._useItem('medkit');
  }

  onPointerMove(e) {
    if (!this.camera || !this.ctx.canvas) return;
    if (this.cameraMode === 'fp') {
      // İmleç kilitliyken (Pointer Lock) göreli hareketle bak; imleç ekranda görünmez
      if (!this.inVehicle && (this.fpLook.locked || e.target === this.ctx.canvas)) this.fpLook.handleMove(e);
      return;
    }

    const rect = this.ctx.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return;
    this._pointerNdc.set(x, y);
    this._hasPointerAim = true;
    this._updatePointerAim();
  }

  onPointerDown(e) {
    if (e.button !== 0 || this.inVehicle || this.playerDead) return;
    if (this.cameraMode === 'fp') {
      if (this.fpLook.handleDown()) return; // İlk tıklama imleci kilitler, şişe atmaz
      this._throwBottle();
      return;
    }
    this.onPointerMove(e);
    if (this._hasPointerAim) {
      this._throwBottle(this._aimTarget);
    }
  }

  _updatePointerAim() {
    if (!this._hasPointerAim || this.inVehicle || this.cameraMode === 'fp' || this.playerDead) {
      this._aimZombie = null;
      this.player.setAimWorldPos(null);
      if (this.bottles) this.bottles.updateAimReticle(null, false, false);
      if (this.aimLine) this.aimLine.visible = false;
      return;
    }
    this._raycaster.setFromCamera(this._pointerNdc, this.camera);
    const hit = new THREE.Vector3();
    if (!this._raycaster.ray.intersectPlane(this._groundPlane, hit)) {
      this.bottles.updateAimReticle(null, false, false);
      if (this.aimLine) this.aimLine.visible = false;
      return;
    }

    // Karakter bakış yönü doğrudan fare noktasına döner
    this.player.setAimWorldPos(hit);

    const clamped = this.bottles.computeClampedTarget(this.player.position, hit);
    let targetZ = null;
    let bestD = Infinity;
    for (const z of this.zombies.zombies) {
      if (z.state === 'dead' || z.state === 'ko') continue;
      const d = Math.hypot(clamped.x - z.pos.x, clamped.z - z.pos.z);
      if (d <= z.radius + BOTTLE.HIT_RADIUS + 0.35 && d < bestD) {
        bestD = d;
        targetZ = z;
      }
    }
    this._aimZombie = targetZ;
    if (targetZ) {
      this._aimTarget.set(targetZ.pos.x, targetZ.pos.y, targetZ.pos.z);
    } else {
      this._aimTarget.copy(clamped);
    }
    this.bottles.updateAimReticle(this._aimTarget, !!targetZ, true, this.player.position);

    if (this.aimLine) {
      this.aimLine.visible = this.showDebugVisuals;
      if (this.aimLine.visible) {
        const posAttr = this.aimLine.geometry.attributes.position;
        posAttr.setXYZ(0, this.player.position.x, this.player.position.y + 0.9, this.player.position.z);
        posAttr.setXYZ(1, this._aimTarget.x, this._aimTarget.y + 0.25, this._aimTarget.z);
        posAttr.needsUpdate = true;
        this.aimLine.material.color.setHex(targetZ ? 0xef4444 : 0x38f2ff);
      }
    }
  }

  _clearOverlayTags() {
    this.ctx.overlayLayer.innerHTML = '';
    this._tagPool = [];
    this._zoneTagPool = [];
    for (const c of this._visionCones) c.visible = false;
  }

  _ensureVisionConeGeometry() {
    if (this._visionConeGeo && this._visionFovBuilt === ZOMBIE_AI.VISION_FOV_DEG) return;
    if (this._visionConeGeo) this._visionConeGeo.dispose();
    const fovRad = THREE.MathUtils.degToRad(ZOMBIE_AI.VISION_FOV_DEG);
    const geo = new THREE.CircleGeometry(1, 20, Math.PI * 0.5 - fovRad * 0.5, fovRad);
    geo.rotateX(-Math.PI / 2);
    this._visionConeGeo = geo;
    this._visionFovBuilt = ZOMBIE_AI.VISION_FOV_DEG;
    for (const c of this._visionCones) {
      c.geometry = geo;
    }
  }

  _updateDebugTagsAndCones() {
    if (!this.showDebugVisuals) return;
    this._ensureVisionConeGeometry();

    const layer = this.ctx.overlayLayer;
    const { width, height } = this.ctx.getSize();
    const active = this.zombies.zombies.filter((z) => z.state !== 'dead');

    while (this._tagPool.length < active.length) {
      const el = document.createElement('div');
      el.className = 'z-state-tag';
      layer.appendChild(el);
      this._tagPool.push(el);
    }
    while (this._visionCones.length < active.length) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this._visionConeGeo, mat);
      this.scene.add(mesh);
      this._visionCones.push(mesh);
    }

    const stateLabelMap = {
      idle: 'IDLE',
      chase: 'CHASE',
      howl: 'ULUYOR!',
      search: 'İZ ARIYOR',
      investigate: 'SESE GİDİYOR',
      wait_fire: 'ATEŞ DIŞI',
      stagger: 'STAGGER',
      stunned: 'STUN',
      ko: 'KO',
    };

    for (let i = 0; i < Math.max(this._tagPool.length, this._visionCones.length); i++) {
      const el = this._tagPool[i];
      const cone = this._visionCones[i];
      if (i >= active.length) {
        if (el) el.classList.add('hidden');
        if (cone) cone.visible = false;
        continue;
      }

      const z = active[i];
      if (cone) {
        const showCone =
          z.state === 'idle' ||
          z.state === 'chase' ||
          z.state === 'howl' ||
          z.state === 'investigate' ||
          z.state === 'search' ||
          z.state === 'wait_fire';
        cone.visible = showCone;
        if (showCone) {
          cone.position.set(z.pos.x, z.pos.y + 0.05, z.pos.z);
          cone.rotation.y = z.yaw;
          cone.scale.setScalar(z.getVisionRange(ZOMBIE_AI.VISION_RANGE));
          if (z.state === 'howl') {
            cone.material.color.setHex(0xc026d3);
            cone.material.opacity = 0.24;
          } else if (z.canSeeTarget || z.state === 'chase') {
            cone.material.color.setHex(0xef4444);
            cone.material.opacity = 0.2;
          } else if (z.state === 'search') {
            cone.material.color.setHex(0xa78bfa);
            cone.material.opacity = 0.16;
          } else if (z.state === 'investigate') {
            cone.material.color.setHex(0x38bdf8);
            cone.material.opacity = 0.16;
          } else {
            cone.material.color.setHex(0x22c55e);
            cone.material.opacity = 0.12;
          }
        }
      }

      if (el) {
        const proj = z.pos.clone().add(new THREE.Vector3(0, 2.35 * z.getDisplayScale(), 0)).project(this.camera);
        if (proj.z > 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
          el.classList.add('hidden');
          continue;
        }
        const sx = (proj.x * 0.5 + 0.5) * width;
        const sy = (-proj.y * 0.5 + 0.5) * height;
        el.style.left = `${sx}px`;
        el.style.top = `${sy}px`;
        el.className = `z-state-tag st-${z.state}`;

        let extra = '';
        if (z.state === 'stunned') extra = ` (${z.timer.toFixed(1)}s)`;
        else if (z.state === 'investigate') extra = ` (${z.investigateTimer.toFixed(1)}s)`;
        else if (z.state === 'search') extra = z.searchArrived ? ` (${Math.max(0, z.searchTimer).toFixed(1)}s)` : '';
        else if (z.state === 'chase' && z.loseTimer > 0) extra = ' (kaybediyor)';
        else if (z.state === 'wait_fire') extra = ` (${Math.max(0, FIRE_RING.WAIT_TIMEOUT - z.waitFireTimer).toFixed(1)}s)`;
        else if (z.maxHp > 1) extra = ` (${z.hp}/${z.maxHp})`;
        el.textContent = `${z.type.toUpperCase()} · ${stateLabelMap[z.state] || z.state.toUpperCase()}${extra}`;
      }
    }

    const zoneMarkers = [
      { x: ARENA_ZONES.mud.center[0], y: 1.1, z: ARENA_ZONES.mud.center[1], text: `ÇAMUR (x${TERRAIN_SPEED.mud.toFixed(2)})` },
      { x: ARENA_ZONES.swamp.center[0], y: 1.1, z: ARENA_ZONES.swamp.center[1], text: `BATAKLIK (x${TERRAIN_SPEED.swamp.toFixed(2)})` },
      { x: ARENA_ZONES.tallGrass.center[0], y: 1.6, z: ARENA_ZONES.tallGrass.center[1], text: `YÜKSEK OT (x${TERRAIN_SPEED.tall_grass.toFixed(2)})` },
      { x: ARENA_ZONES.rocky.center[0], y: 1.1, z: ARENA_ZONES.rocky.center[1], text: `KAYALIK (x${TERRAIN_SPEED.rocky.toFixed(2)})` },
      { x: ARENA_ZONES.mapFire.x, y: 1.9, z: ARENA_ZONES.mapFire.z, text: 'GÜVENLİ ATEŞ ÇEMBERİ' },
    ];
    while (this._zoneTagPool.length < zoneMarkers.length) {
      const zEl = document.createElement('div');
      zEl.className = 'lab-zone-tag';
      layer.appendChild(zEl);
      this._zoneTagPool.push(zEl);
    }
    for (let i = 0; i < zoneMarkers.length; i++) {
      const m = zoneMarkers[i];
      const zEl = this._zoneTagPool[i];
      const proj = new THREE.Vector3(m.x, m.y, m.z).project(this.camera);
      if (proj.z > 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
        zEl.classList.add('hidden');
        continue;
      }
      zEl.classList.remove('hidden');
      zEl.style.left = `${(proj.x * 0.5 + 0.5) * width}px`;
      zEl.style.top = `${(-proj.y * 0.5 + 0.5) * height}px`;
      zEl.textContent = m.text;
    }
  }

  update(rawDt, elapsed, input) {
    const dt = rawDt * this.timeScale;
    this._lastInput = input;
    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;
    this.fpLook.sync(); // 1. şahıs dışında / araçtayken imleç kilidini bırak

    this.vehicle.update(dt, input, this.inVehicle, this.colliders, this.perks, 0, elapsed);
    this.player.update(
      dt,
      this.playerDead ? NO_INPUT : input, // Ölüyken kıpırdamaz
      this.cameraMode === 'fp' ? 'fp' : 'top3p',
      this.colliders,
      this.vehicle,
      this.perks
    );
    if (this.playerDead) {
      // Yana devrilmiş beden
      const g = this.player.group;
      g.rotation.z += (Math.PI / 2 - g.rotation.z) * Math.min(1, dt * 6);
      g.position.y += 0.3;
    }

    if (!this.inVehicle && this.player.isMoving && (this.player.currentSurface === 'mud' || this.player.currentSurface === 'swamp')) {
      this._splashTimer -= dt;
      if (this._splashTimer <= 0) {
        this._splashTimer = this.player.isSprinting ? 0.14 : 0.24;
        this.particles.spawnFootSplash(
          this.player.position,
          this.player.currentSurface === 'swamp' ? 0x365242 : 0x523b26,
          2
        );
      }
    }

    this.bottles.update(dt, this.zombies.zombies, {
      onDirectHit: (zombie, hitPos, dirX, dirZ) => {
        this.ctx.sound.playBottleSmash();
        this.ctx.sound.playBonk();
        this.particles.spawnGlassShatter(hitPos, 9);
        this.particles.spawnBurst(hitPos, 0xfacc15, 6);
        this.zombies.applyBottleHit(zombie, BOTTLE.STUN_DURATION, dirX, dirZ, BOTTLE.DIRECT_DAMAGE);
        this.ctx.toast(
          `İSABET! ${zombie.type.toUpperCase()} (${zombie.hp}/${zombie.maxHp} HP) ${zombie.state === 'ko' ? 'DEVİRİLDİ!' : `${BOTTLE.STUN_DURATION.toFixed(1)}sn sersemledi!`}`,
          'bottle'
        );
      },
      onGroundShatter: (landPos) => {
        this.ctx.sound.playBottleSmash();
        this.particles.spawnGlassShatter(landPos, 8);
        const distracted = this.zombies.notifySoundDistraction(landPos, BOTTLE.SOUND_RADIUS, BOTTLE.DISTRACT_DURATION);
        this.ctx.toast(
          distracted > 0 ? `Şişe kırıldı! ${distracted} düşman sese yöneldi.` : 'Şişe kırıldı — ses/uyarı alanı oluştu.',
          'bottle'
        );
      },
    });

    this.fireRings.update(dt, elapsed, this.particles);

    if (this.vehicle.broken) {
      this.smokeTimer -= rawDt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.24;
        this.particles.spawnSmoke(this.vehicle.getHoodWorldPosition(), true);
      }
    }

    const lootRad = this.inVehicle ? 3.2 : PLAYER.LOOT_RADIUS;
    this.pickups.forEach((p, idx) => {
      if (p.collected) return;
      p.mesh.position.y = p.baseY + Math.sin(elapsed * 2.8 + idx) * 0.16;
      p.mesh.rotation.y += rawDt * 1.2;
      if (Math.hypot(focusPos.x - p.x, focusPos.z - p.z) < lootRad) {
        p.collected = true;
        p.mesh.visible = false;
        this.inventory[p.type]++;
        this.ctx.sound.playPickup();
        this.particles.spawnBurst(new THREE.Vector3(p.x, 0.6, p.z), 0x4ade80, 6);
        this.ctx.toast(`+1 ${p.type.toUpperCase()} sandığı toplandı.`, p.type);
      }
    });

    const activeNoise = this.inVehicle
      ? 22 + Math.min(16, Math.abs(this.vehicle.speed) * 0.8)
      : this.player.noiseRadius;

    this.zombies.update(
      dt,
      focusPos,
      this.inVehicle,
      this.vehicle,
      this.colliders,
      999,
      this.zombieSpeedMult,
      {
        onHowlerScream: (howler, howlRadius, alertedCount) => {
          this.ctx.sound.playHowlerScream();
          this.particles.spawnSonicRing(howler.pos, howlRadius, 0xf43f5e);
          this.cameraRig.shake(0.28, 0.2);
          this.ctx.toast(`HOWLER ULUDU! (${howlRadius}m çapında ${alertedCount} zombi çekildi!)`, 'horde');
        },
        onVehicleBonk: (z) => {
          this.ctx.sound.playBonk();
          this.particles.spawnBurst(z.pos, 0xfacc15, 6);
          this.cameraRig.shake(0.3, 0.14);
        },
        onZombieKoPoof: (pos) => this.particles.spawnKoPoof(pos),
        onZombieHit: (z, hitCar) => {
          this.ctx.sound.playDamage();
          const zPitch = z.classType === 'behemoth' ? 0.76 : z.classType === 'howler' ? 1.2 : z.type === 'runner' ? 1.14 : 1.0;
          this.ctx.sound.playZombieVoice({ intense: true, pitch: zPitch, volumeScale: 0.85 });
          this.cameraRig.shake(0.35, 0.18);
          if (this.godMode) return;
          const dmg = z.getAttackDamage();
          if (hitCar) {
            const broke = this.vehicle.takeDamage(Math.max(6, dmg * 0.6));
            if (broke && this.inVehicle) {
              const exitPos = this.vehicle.getExitPosition(this.colliders);
              this.player.spawnAt(exitPos, this.vehicle.yaw);
              this.vehicle.setDriverVisible(false);
              this.inVehicle = false;
              this.ctx.toast('Araç bozuldu — yaya kaldın!', 'horde');
            }
          } else {
            if (this.playerDead) return;
            this.player.takeDamage(dmg);
            this.ctx.toast(`${z.type.toUpperCase()} vurdu (-${dmg} Can)`, 'horde');
            if (this.player.health <= 0) this._killPlayer(z.type);
          }
        },
      },
      {
        noiseRadius: activeNoise,
        targetSilent: !this.inVehicle && this.player.isSilent,
        targetInvulnerable: !this.inVehicle && this.player.isDashing,
        fireZones: this.fireRings.getActiveZones(),
        visionRange: ZOMBIE_AI.VISION_RANGE,
        visionFovDeg: ZOMBIE_AI.VISION_FOV_DEG,
        ignorePlayer: this.ignorePlayer || this.playerDead, // Ölü oyuncuyu kovalamazlar
        freezeAI: this.freezeAI,
      }
    );

    this.particles.update(dt);
    this.ctx.sound.updateEngine(this.vehicle.speed / VEHICLE.MAX_SPEED, this.inVehicle && !this.vehicle.broken, true);

    this.noiseRing.visible = this.showDebugVisuals;
    this.shoveRing.visible = this.showDebugVisuals && (this.inVehicle || this.player.isDashing);
    if (this.showDebugVisuals) {
      this.noiseRing.position.set(focusPos.x, 0.08, focusPos.z);
      if (!this.inVehicle && this.player.isSilent) {
        this.noiseRing.scale.setScalar(1.05);
        this.noiseRing.material.color.setHex(0x4ade80);
        this.noiseRing.material.opacity = 0.72;
      } else if (!this.inVehicle && this.player.tauntTimer > 0) {
        this.noiseRing.scale.setScalar(PLAYER.TAUNT_RADIUS);
        this.noiseRing.material.color.setHex(0xf97316);
        this.noiseRing.material.opacity = 0.85;
      } else {
        this.noiseRing.scale.setScalar(Math.max(0.5, activeNoise));
        this.noiseRing.material.color.setHex(0x38f2ff);
        this.noiseRing.material.opacity = 0.45;
      }

      this.shoveRing.position.set(focusPos.x, 0.1, focusPos.z);
      this.shoveRing.scale.setScalar(this.inVehicle ? VEHICLE.PULSE_RADIUS : 2.2);
    }

    this.sunLight.position.set(focusPos.x + 34, 58, focusPos.z + 28);
    this.sunLight.target.position.copy(focusPos);
    this.sunLight.target.updateMatrixWorld();

    if (this.cameraMode === 'tactical') {
      this.camera.position.lerp(new THREE.Vector3(focusPos.x, 34, focusPos.z + 18), Math.min(1, rawDt * 6));
      this.camera.lookAt(focusPos.x, 0, focusPos.z - 2);
    } else {
      this.cameraRig.update(rawDt, {
        inVehicle: this.inVehicle,
        vehicle: this.vehicle,
        player: this.player,
      });
    }

    this._updatePointerAim();
    this._updateDebugTagsAndCones();

    this._hudTimer -= rawDt;
    if (this._hudTimer <= 0) {
      this._hudTimer = 0.09;
      let idle = 0;
      let chase = 0;
      let stag = 0;
      for (const z of this.zombies.zombies) {
        if (z.state === 'idle' || z.state === 'investigate' || z.state === 'search') idle++;
        else if (z.state === 'chase' || z.state === 'howl' || z.state === 'wait_fire') chase++;
        else if (z.state === 'stagger' || z.state === 'stunned' || z.state === 'ko') stag++;
      }
      const alive = idle + chase + stag;
      const inFire = !this.inVehicle && !!this.fireRings.isPointInside(this.player.position.x, this.player.position.z);
      const breakdown = this.player.getSpeedBreakdown();
      const surfLabel = SURFACE_LABELS[this.player.currentSurface] || this.player.currentSurface.toUpperCase();

      const stealthChip = this.inVehicle
        ? { label: 'GİZLİLİK', value: 'ARAÇ SESİ', accent: 'ochre' }
        : this.player.tauntTimer > 0
          ? { label: 'GİZLİLİK', value: 'TAUNT!', accent: 'alert' }
          : this.player.isSilent
            ? { label: 'GİZLİLİK', value: 'SESSİZ', accent: 'stealth' }
            : { label: 'GİZLİLİK', value: `SES ${Math.round(this.player.noiseRadius)}m`, accent: this.player.isSprinting ? 'ochre' : '' };

      const stamText = this.player.staminaExhausted
        ? `YORGUN %${Math.round(this.player.stamina)}`
        : `%${Math.round(this.player.stamina)}`;

      const fCdText = this.player.fAbilityCooldown > 0 ? `${this.player.fAbilityCooldown.toFixed(1)}s` : 'HAZIR';

      const chips = [
        { label: 'FPS', value: `${this.ctx.getFps()}`, accent: 'pine' },
        { label: 'HIZ', value: `${this.player.currentSpeed.toFixed(1)} m/s`, accent: 'teal' },
        { label: 'ZEMİN', value: `${surfLabel} x${this.player.currentTerrainMult.toFixed(2)}`, accent: this.player.currentTerrainMult < 0.75 ? 'ochre' : '' },
        { label: 'CAN', value: `${Math.round(this.player.health)} (x${this.player.currentHealthMult.toFixed(2)})`, accent: this.player.health < 50 ? 'alert' : 'pine' },
        { label: 'STAMİNA', value: stamText, accent: this.player.staminaExhausted ? 'alert' : '' },
        { label: '[F] YETENEK', value: fCdText, accent: this.player.fAbilityCooldown > 0 ? 'ochre' : 'pine' },
        stealthChip,
      ];
      if (inFire) chips.push({ label: 'BÖLGE', value: 'ATEŞTE GÜVENLİ', accent: 'stealth' });
      chips.push({ label: 'ZOMBİ', value: `${alive} (${chase} alarm)`, accent: chase > 0 ? 'alert' : '' });
      this.ctx.setHudChips(chips);

      const setTxt = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
      };
      setTxt('foot-f-status', `F: ${fCdText}`);
      setTxt('foot-zcount', `${alive} aktif`);
      setTxt('foot-st-idle', `${idle}`);
      setTxt('foot-st-chase', `${chase}`);
      setTxt('foot-st-stagger', `${stag}`);
      setTxt('foot-inv-bat', `${this.inventory.battery}`);
      setTxt('foot-inv-scr', `${this.inventory.scrap}`);
      setTxt('foot-inv-med', `${this.inventory.medkit}`);
      setTxt('foot-inv-bot', this.unlimitedBottles ? '∞' : `${this.player.bottleAmmo}`);
      setTxt('foot-surf-badge', `${surfLabel} (x${this.player.currentTerrainMult.toFixed(2)})`);
      setTxt('foot-st-stam', stamText);
      setTxt('foot-st-hp', `${Math.round(this.player.health)} (x${this.player.currentHealthMult.toFixed(2)})`);
      setTxt('foot-st-noise', this.player.isSilent ? '0m (SESSİZ)' : `${Math.round(activeNoise)}m`);
      setTxt(
        'foot-stealth-badge',
        inFire
          ? 'ATEŞ ÇEMBERİ (GÜVENLİ)'
          : this.player.isSilent
            ? 'SESSİZ (İZ KAYBETTİ)'
            : `SES: ${Math.round(activeNoise)}m`
      );

      const eqEl = document.getElementById('foot-speed-eq');
      if (eqEl) {
        const sprintMod = breakdown.modifiers.find((m) => m.id === 'sprint');
        const sprintVal = sprintMod ? sprintMod.value : 1;
        eqEl.innerHTML = `
          <span class="speed-pill">Baz ${breakdown.baseSpeed.toFixed(1)}</span>
          <span class="speed-pill">× Koşu ${sprintVal.toFixed(2)}</span>
          <span class="speed-pill">× Zemin ${this.player.currentTerrainMult.toFixed(2)}</span>
          <span class="speed-pill">× Can ${this.player.currentHealthMult.toFixed(2)}</span>
          <span class="speed-pill final">= ${breakdown.finalSpeed.toFixed(2)} m/s</span>
        `;
      }
    }
  }

  render(renderer) {
    renderer.render(this.scene, this.camera);
  }
}
