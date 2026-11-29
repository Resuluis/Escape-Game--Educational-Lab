import * as THREE from 'three';
import { PLAYER, VEHICLE } from '../config.js';
import { EscapeVehicle } from '../entities/vehicle.js';
import { PlayerCharacter } from '../entities/player.js';
import { ZombieManager, ZOMBIE_VARIANTS } from '../entities/zombie.js';
import { ParticleSystem } from '../systems/particles.js';
import { CameraRig } from '../systems/cameraRig.js';
import {
  createPineTree,
  createBroadleafTree,
  createBoulder,
  createFallenLog,
  createWoodenFence,
  createTent,
  createWoodenCabin,
  createSupplyPickup,
} from '../world/props.js';
import { icon } from '../ui/icons.js';
import {
  FootMechanics,
  ARENA_FIXED_RING,
  arenaSurfaceInfo,
  tintArenaColor,
  STATE_LABELS,
} from './footMechanics.js';

const DEFAULT_PLAYER_CONFIG = {
  WALK_SPEED: PLAYER.WALK_SPEED,
  SPRINT_SPEED: PLAYER.SPRINT_SPEED,
  STAMINA_DRAIN: PLAYER.STAMINA_DRAIN,
  STAMINA_REGEN: PLAYER.STAMINA_REGEN,
  SHOVE_RADIUS: PLAYER.SHOVE_RADIUS,
  SHOVE_COOLDOWN: PLAYER.SHOVE_COOLDOWN,
};

function createArenaEnv() {
  const half = 54;
  return {
    startX: 0,
    startZ: 10,
    startYaw: 0,
    getRoadCenterX: () => 0,
    getTerrainHeight: () => 0,
    getTerrainNormal: (_x, _z, target = new THREE.Vector3()) => target.set(0, 1, 0),
    // Patika / yol dışı + çamur, kayalık, yüksek ot yamaları (bkz. footMechanics.js ARENA_PATCHES)
    getSurfaceInfo: (x, z) => arenaSurfaceInfo(x, z),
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
      title: 'Yaya Kaçış & Zombi Labı',
      desc: 'Yaya hareket, kondisyon, itme (Space), malzeme-tamir core loop ve 5 farklı zombi varyantının yapay zekâsını test et.',
      uses3D: true,
    };

    this.initialized = false;
    this.scene = null;
    this.camera = null;
    this.env = createArenaEnv();
    this.colliders = [];
    this.pickups = [];

    // Gameplay / Core Loop State
    this.inVehicle = false;
    this.perks = new Set();
    this.inventory = { battery: 2, scrap: 2, medkit: 2 };
    this.godMode = false;
    this.cameraMode = 'top3p'; // 'top3p' | 'fp' | 'tactical'

    // Zombie Lab Overrides
    this.timeScale = 1.0;
    this.zombieSpeedMult = 1.0;
    this.alertRadius = 16.0;
    this.shoveForce = 11.5;
    this.freezeAI = false;
    this.showDebugVisuals = true;

    this.smokeTimer = 0;
    this._hudTimer = 0;
    this._tagPool = [];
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

    // Debug Rings on Ground (Alert / Noise Radius & Shove / Sonic Radius)
    this.alertRing = this._createDebugRing(1, 0xf43f5e, 0.72);
    this.shoveRing = this._createDebugRing(1, 0xfacc15, 0.85);
    this.scene.add(this.alertRing, this.shoveRing);

    // Yeni yaya mekanikleri (taunt, sessizlik, şişe, ateş çemberi, zemin, hız sistemi)
    this.mech = new FootMechanics(this.ctx, this);
    this.mech.init();
    if (import.meta.env.DEV) window.__footLab = this; // Konsoldan inceleme için (yalnızca geliştirme)

    this._loadScenario('broken-loop');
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
    // Faceted sunlit forest courtyard with intersecting dirt patika trails
    const geo = new THREE.PlaneGeometry(126, 126, 54, 54);
    geo.rotateX(-Math.PI / 2);
    const nonIdx = geo.toNonIndexed();
    nonIdx.computeVertexNormals();

    const pAttr = nonIdx.attributes.position;
    const colors = new Float32Array(pAttr.count * 3);
    const cDirt = new THREE.Color(0xd5be96);
    const cGrass = new THREE.Color(0x83b034);
    const cGrassDeep = new THREE.Color(0x6d962a);
    const tmp = new THREE.Color();

    for (let i = 0; i < pAttr.count; i += 3) {
      const cx = (pAttr.getX(i) + pAttr.getX(i + 1) + pAttr.getX(i + 2)) / 3;
      const cz = (pAttr.getZ(i) + pAttr.getZ(i + 1) + pAttr.getZ(i + 2)) / 3;
      const onCross = Math.abs(cx) < 5.2 || Math.abs(cz) < 5.2 || Math.hypot(cx, cz) < 10.5;
      if (onCross) {
        tmp.copy(cDirt);
      } else {
        const edge = Math.max(Math.abs(cx), Math.abs(cz)) > 42;
        tmp.copy(edge ? cGrassDeep : cGrass);
      }
      tintArenaColor(tmp, cx, cz); // Çamur / kayalık / yüksek ot yamaları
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

    // Tactical cover obstacles for testing kiting, crowd separation & line-of-sight weaving
    const cabin = createWoodenCabin(false);
    cabin.position.set(-22, 0, -18);
    cabin.rotation.y = 0.45;
    this.scene.add(cabin);
    this.colliders.push({ x: -22, z: -18, radius: 3.1 });

    const tent = createTent(true);
    tent.position.set(20, 0, -16);
    tent.rotation.y = -0.7;
    this.scene.add(tent);
    this.colliders.push({ x: 20, z: -16, radius: 2.0 });

    const obstacles = [
      { type: 'fence', x: -11, z: -9, rot: 0.2 },
      { type: 'fence', x: 11, z: -12, rot: -0.35 },
      { type: 'log', x: -14, z: 12, rot: 0.7 },
      { type: 'log', x: 15, z: 14, rot: -0.5 },
      { type: 'boulder', x: -8, z: -26, r: 1.45 },
      { type: 'boulder', x: 9, z: -24, r: 1.3 },
      { type: 'boulder', x: 24, z: 2, r: 1.55 },
      { type: 'boulder', x: -26, z: 4, r: 1.5 },
      { type: 'tree', x: -18, z: 24 },
      { type: 'tree', x: 22, z: 24 },
      { type: 'tree', x: 0, z: -32 },
      { type: 'tree', x: -30, z: -8 },
      { type: 'tree', x: 30, z: -10 },
    ];

    obstacles.forEach((o, i) => {
      if (o.type === 'fence') {
        const f = createWoodenFence(4.4);
        f.position.set(o.x, 0, o.z);
        f.rotation.y = o.rot;
        this.scene.add(f);
        this.colliders.push({ x: o.x, z: o.z, radius: 1.6 });
      } else if (o.type === 'log') {
        const l = createFallenLog(4.6, 0.42);
        l.position.set(o.x, 0, o.z);
        l.rotation.y = o.rot;
        this.scene.add(l);
        const ax = Math.cos(o.rot);
        const az = -Math.sin(o.rot);
        [-1.5, 0, 1.5].forEach((off) => {
          this.colliders.push({ x: o.x + ax * off, z: o.z + az * off, radius: 0.65 });
        });
      } else if (o.type === 'boulder') {
        const r = createBoulder(o.r, i % 2 === 0);
        r.position.set(o.x, -0.15, o.z);
        this.scene.add(r);
        this.colliders.push({ x: o.x, z: o.z, radius: o.r * 0.85 });
      } else if (o.type === 'tree') {
        const t = i % 2 === 0 ? createPineTree(1.15, 0) : createBroadleafTree(1.05, true);
        t.position.set(o.x, -0.1, o.z);
        this.scene.add(t);
        this.colliders.push({ x: o.x, z: o.z, radius: 0.95 });
      }
    });

    // Perimeter trees framing the courtyard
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

    // Supply Pickups around arena
    this._createArenaPickups();
  }

  _createArenaPickups() {
    this.pickups.forEach((p) => this.scene.remove(p.mesh));
    this.pickups = [];

    const specs = [
      { type: 'scrap', x: -12, z: -13 },
      { type: 'medkit', x: 14, z: -15 },
      { type: 'battery', x: 0, z: -22 },
      { type: 'scrap', x: 19, z: 8 },
      { type: 'medkit', x: -19, z: 6 },
      { type: 'battery', x: -6, z: 22 },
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

  _loadScenario(scenarioId) {
    this.zombies.clearAll();
    this._respawnPickups();

    this.vehicle.setPose(0, 10, 0);
    this.vehicle.battery = VEHICLE.MAX_BATTERY;
    this.vehicle.repair(VEHICLE.MAX_HULL);
    this.vehicle.pulseTimer = 0;

    this.player.health = PLAYER.MAX_HEALTH;
    this.player.stamina = PLAYER.MAX_STAMINA;
    this.player.exhausted = false;
    this.player.shoveTimer = 0;
    if (this.mech) this.mech.resetRound();

    if (scenarioId === 'terrain') {
      // Zemin testi: zombi yok; batıda çamur, doğuda kayalık, kuzeydoğuda yüksek ot
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(-6, 0, 0), Math.PI / 2);
      this.ctx.toast('Zemin Testi: batı ÇAMUR, doğu KAYALIK, güneydoğu YÜKSEK OT. HIZ çipini izle.', 'foot');
    } else if (scenarioId === 'stealth') {
      // Gizlilik testi: dağınık boşta zombiler; yürü/koş/dur, siper, şişe ve taunt dene
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(0, 0, 18), 0);
      [
        [-9, -6, 'casual'],
        [9, -8, 'worker'],
        [0, -20, 'office'],
        [-20, -8, 'runner'],
      ].forEach(([x, z, vid]) => this.zombies.spawnZombieAt(x, z, vid, false, this.colliders));
      this.ctx.toast('Gizlilik: yürürken 11m, koşarken 22m duyulursun. 2 sn dur → SESSİZ. Şişe (G) ile dikkat dağıt.', 'zombie');
    } else if (scenarioId === 'fire') {
      // Ateş çemberi testi: zombiler oyuncuyu biliyor; sol üstteki çembere sığın
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(ARENA_FIXED_RING.x + 8, 0, ARENA_FIXED_RING.z - 6), 0);
      ['casual', 'worker', 'runner', 'office', 'bruiser', 'casual'].forEach((vid, i) => {
        const z = this.zombies.spawnZombieAt(-6 + i * 3, 2 + (i % 2) * 4, vid, false, this.colliders);
        z.aggroTimer = 4; // Oyuncunun yerini biliyorlar
      });
      this.ctx.toast('Ateş Çemberi: sol üstteki çembere koş. Zombiler sınırda bekler, sonra devriye gezer.', 'health');
    } else if (scenarioId === 'broken-loop') {
      // Core Loop Test: Broken smoking pickup, player on foot, 1 repair kit in world + 1 in bag, 5 zombies!
      this.vehicle.takeDamage(999);
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(-3.4, 0, 10), 0);
      this.inventory = { battery: 1, scrap: 1, medkit: 2 };

      const spawns = [
        [-9, -11, 'casual'],
        [8, -12, 'worker'],
        [0, -18, 'office'],
        [15, -4, 'runner'],
        [-14, -20, 'bruiser'],
      ];
      spawns.forEach(([x, z, vid]) => this.zombies.spawnZombieAt(x, z, vid, false, this.colliders));
      this.ctx.toast('Senaryo: Bozuk Araç Core Loop — [2] ile tamir et veya yaya kaç!', 'scrap');
    } else if (scenarioId === 'horde-chase') {
      this.inVehicle = false;
      this.vehicle.setDriverVisible(false);
      this.player.spawnAt(new THREE.Vector3(0, 0, 2), 0);
      this.inventory = { battery: 2, scrap: 2, medkit: 3 };
      const variants = ['casual', 'worker', 'office', 'runner', 'bruiser'];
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
      this.player.spawnAt(new THREE.Vector3(0, 0, 2), 0);
      this.zombies.spawnZombieAt(-3, -10, 'runner', false, this.colliders);
      this.zombies.spawnZombieAt(3, -11, 'bruiser', false, this.colliders);
      this.ctx.toast('Senaryo: 1v1 Hareket & Animasyon İnceleme.', 'zombie');
    }

    this.cameraRig.initialized = false;
  }

  _spawnVariant(variantId, count = 1) {
    const focus = this.inVehicle ? this.vehicle.position : this.player.position;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * 9;
      const sx = THREE.MathUtils.clamp(focus.x + Math.cos(angle) * dist, -48, 48);
      const sz = THREE.MathUtils.clamp(focus.z + Math.sin(angle) * dist, -48, 48);
      this.zombies.spawnZombieAt(sx, sz, variantId, false, this.colliders);
    }
    this.ctx.toast(`+${count} ${variantId.toUpperCase()} zombi eklendi.`, 'zombie');
  }

  _toggleVehicle() {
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

  _triggerAbility() {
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
    } else {
      if (this.player.shoveTimer > 0) return;
      this.player.shoveTimer = PLAYER.SHOVE_COOLDOWN;
      this.ctx.sound.playBonk();
      this.particles.spawnSonicRing(this.player.position, PLAYER.SHOVE_RADIUS, 0xfacc15);
      const hits = this.zombies.applyRepulseWave(this.player.position, PLAYER.SHOVE_RADIUS, this.shoveForce, (p) =>
        this.particles.spawnBurst(p, 0xfacc15, 5)
      );
      this.ctx.toast(hits > 0 ? `Yaya İtme: ${hits} zombi sendeledi!` : 'Yaya itme savruldu.', 'shove');
    }
  }

  _useItem(type) {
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
      this.ctx.sound.playUseItem();
      const pos = this.inVehicle ? this.vehicle.position : this.player.position;
      this.particles.spawnBurst(pos, 0x4ade80, 8);
      this.ctx.toast('+45 Can & Tam Kondisyon.', 'medkit');
    }
  }

  _setCameraMode(mode) {
    this.cameraMode = mode;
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
    Object.assign(PLAYER, DEFAULT_PLAYER_CONFIG);
    if (this.mech) this.mech.restoreDefaults(); // PLAYER yeni alanları + STEALTH/BOTTLE/FIRE_RING
  }

  mount() {
    this._initScene();
    this._renderInspector();
    this._updateKeyHints();
    this.cameraRig.initialized = false;
  }

  unmount() {
    this.ctx.sound.updateEngine(0, false, false);
    this._clearOverlayTags();
  }

  reset() {
    this._restoreDefaults();
    this.timeScale = 1.0;
    this.zombieSpeedMult = 1.0;
    this.alertRadius = 16.0;
    this.shoveForce = 11.5;
    this.freezeAI = false;
    this._loadScenario('broken-loop');
    this._renderInspector();
  }

  resize(width, height) {
    if (!this.camera) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  _updateKeyHints() {
    this.ctx.setKeyHints([
      { key: 'W A S D', label: 'Yürü / Sür' },
      { key: 'SHIFT', label: 'Koşu (Sprint)' },
      { key: 'SPACE', label: 'İtme / Sonik' },
      { key: 'E', label: 'Araç İn / Bin' },
      { key: '1 2 3', label: 'Şarj / Tamir / Medkit' },
      { key: 'C', label: 'Kamera' },
      ...(this.mech ? this.mech.keyHints() : []),
    ]);
  }

  _renderInspector() {
    const body = this.ctx.inspectorBody;
    body.innerHTML = `
      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('target', 13)} Core Loop Hazır Senaryolar</span>
        </div>
        <div class="lab-btn-grid">
          <button class="lab-btn btn-ochre foot-scen-btn" data-scen="broken-loop">Bozuk Araç Loop</button>
          <button class="lab-btn btn-alert foot-scen-btn" data-scen="horde-chase">Sürü Baskını (12)</button>
          <button class="lab-btn foot-scen-btn" data-scen="inspect-1v1">1v1 İnceleme</button>
          <button id="foot-btn-togglecar" class="lab-btn btn-teal">${icon('doorEnter', 12)} Araç İn / Bin (E)</button>
        </div>
        <div class="lab-btn-grid cols-3">
          <button class="lab-btn foot-cam-btn ${this.cameraMode === 'top3p' ? 'active' : ''}" data-cam="top3p">3. Kişi</button>
          <button class="lab-btn foot-cam-btn ${this.cameraMode === 'fp' ? 'active' : ''}" data-cam="fp">1. Kişi</button>
          <button class="lab-btn foot-cam-btn ${this.cameraMode === 'tactical' ? 'active' : ''}" data-cam="tactical">Tepeden</button>
        </div>
      </div>

      ${this.mech ? this.mech.inspectorHTML() : ''}

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('zombie', 13)} Zombi Varyant &amp; Hareket Testi</span>
          <span id="foot-zcount" class="lab-card-meta">0 aktif</span>
        </div>
        <div class="lab-btn-grid cols-3">
          ${ZOMBIE_VARIANTS.map(
            (v) => `<button class="lab-btn foot-spawn-btn" data-vid="${v.id}">+${v.id}</button>`
          ).join('')}
          <button id="foot-btn-squad" class="lab-btn btn-alert">+6 Karma</button>
        </div>
        <div class="lab-btn-grid cols-3">
          <button id="foot-btn-stagger" class="lab-btn btn-ochre">Stagger At</button>
          <button id="foot-btn-ko" class="lab-btn btn-alert">KO Testi</button>
          <button id="foot-btn-clearz" class="lab-btn">${icon('trash', 12)} Temizle</button>
        </div>
        <label class="toggle-row">
          <span>Zombi AI Dondur (Animasyon/Poz İncele)</span>
          <input id="foot-tog-freeze" type="checkbox" ${this.freezeAI ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Hasarsızlık (God Mode)</span>
          <input id="foot-tog-god" type="checkbox" ${this.godMode ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Algılama Çemberi &amp; Zombi Durum Etiketi</span>
          <input id="foot-tog-debug" type="checkbox" ${this.showDebugVisuals ? 'checked' : ''} />
        </label>
        ${this._sliderHTML('foot-timescale', 'Zaman Ölçeği (Slow-Mo)', this.timeScale, 0.1, 1.5, 0.05, 'x')}
        ${this._sliderHTML('foot-zspd', 'Zombi Hız Çarpanı', this.zombieSpeedMult, 0.2, 2.4, 0.05, 'x')}
        ${this._sliderHTML('foot-alert', 'Algılama Çapı (yalnızca orijinal AI)', this.alertRadius, 4, 38, 0.5, 'm')}
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('foot', 13)} Yaya Fizik &amp; İtme Ayarları</span>
          <button id="foot-btn-copycfg" class="lab-btn" style="min-height:24px;padding:2px 7px;font-size:10px">${icon('copy', 11)} JSON</button>
        </div>
        ${this._sliderHTML('foot-walk', 'Yürüme Hızı (WALK_SPEED)', PLAYER.WALK_SPEED, 3.5, 14, 0.2, 'm/s')}
        ${this._sliderHTML('foot-sprint', 'Koşu Hızı (SPRINT_SPEED)', PLAYER.SPRINT_SPEED, 6, 20, 0.2, 'm/s')}
        ${this._sliderHTML('foot-sdrain', 'Kondisyon Tüketimi', PLAYER.STAMINA_DRAIN, 5, 50, 1, '/sn')}
        ${this._sliderHTML('foot-shoverad', 'İtme Yarıçapı (SHOVE_RADIUS)', PLAYER.SHOVE_RADIUS, 2, 10, 0.2, 'm')}
        ${this._sliderHTML('foot-shoveforce', 'İtme Savurma Gücü', this.shoveForce, 4, 24, 0.5, '')}
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('medkit', 13)} Core Loop Envanter &amp; Durum</span>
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
        <div class="stat-grid cols-3">
          <div class="stat-box"><span class="stat-k">Idle</span><span id="foot-st-idle" class="stat-v">0</span></div>
          <div class="stat-box"><span class="stat-k">Chase</span><span id="foot-st-chase" class="stat-v">0</span></div>
          <div class="stat-box"><span class="stat-k">Stagger/KO</span><span id="foot-st-stagger" class="stat-v">0</span></div>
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

    body.querySelectorAll('.foot-spawn-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._spawnVariant(btn.dataset.vid, 1));
    });
    document.getElementById('foot-btn-squad').addEventListener('click', () => {
      ZOMBIE_VARIANTS.forEach((v) => this._spawnVariant(v.id, 1));
      this._spawnVariant('runner', 1);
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

    this._bindLocalSlider('foot-timescale', (v) => (this.timeScale = v), 'x');
    this._bindLocalSlider('foot-zspd', (v) => (this.zombieSpeedMult = v), 'x');
    this._bindLocalSlider('foot-alert', (v) => (this.alertRadius = v), 'm');
    this._bindLocalSlider('foot-walk', (v) => (PLAYER.WALK_SPEED = v), 'm/s');
    this._bindLocalSlider('foot-sprint', (v) => (PLAYER.SPRINT_SPEED = v), 'm/s');
    this._bindLocalSlider('foot-sdrain', (v) => (PLAYER.STAMINA_DRAIN = v), '/sn');
    this._bindLocalSlider('foot-shoverad', (v) => (PLAYER.SHOVE_RADIUS = v), 'm');
    this._bindLocalSlider('foot-shoveforce', (v) => (this.shoveForce = v), '');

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
      this.vehicle.repair(100);
      this.vehicle.battery = VEHICLE.MAX_BATTERY;
      this.ctx.sound.playUseItem();
      this.ctx.toast('Oyuncu & araç tam yenilendi.', 'health');
    });
    document.getElementById('foot-btn-copycfg').addEventListener('click', () => {
      const data = {
        ...this.mech.jsonConfig(), // PLAYER (tümü), STEALTH, BOTTLE, FIRE_RING
        LAB_ZOMBIE: {
          zombieSpeedMult: this.zombieSpeedMult,
          alertRadius: this.alertRadius,
          shoveForce: this.shoveForce,
        },
      };
      this.ctx.copyText(JSON.stringify(data, null, 2), 'Yaya & Zombi ayarları');
    });

    if (this.mech) this.mech.bindInspector((scen) => this._loadScenario(scen));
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

  onPointerMove(e) {
    if (this.mech) this.mech.onPointerMove(e);
  }

  onPointerDown(e) {
    if (this.mech) this.mech.onPointerDown(e);
  }

  onKeyDown(code) {
    if (this.mech && this.mech.onKeyDown(code)) return; // T / G / Q
    if (code === 'KeyE') this._toggleVehicle();
    else if (code === 'Space') this._triggerAbility();
    else if (code === 'KeyC') {
      const modes = ['top3p', 'fp', 'tactical'];
      this._setCameraMode(modes[(modes.indexOf(this.cameraMode) + 1) % modes.length]);
    } else if (code === 'Digit1') this._useItem('battery');
    else if (code === 'Digit2') this._useItem('scrap');
    else if (code === 'Digit3') this._useItem('medkit');
  }

  _clearOverlayTags() {
    this.ctx.overlayLayer.innerHTML = '';
    this._tagPool = [];
  }

  _updateZombieStateTags() {
    if (!this.showDebugVisuals) return;
    const layer = this.ctx.overlayLayer;
    const { width, height } = this.ctx.getSize();
    const active = this.zombies.zombies.filter((z) => z.state !== 'dead');

    while (this._tagPool.length < active.length) {
      const el = document.createElement('div');
      el.className = 'z-state-tag';
      layer.appendChild(el);
      this._tagPool.push(el);
    }

    for (let i = 0; i < this._tagPool.length; i++) {
      const el = this._tagPool[i];
      if (i >= active.length) {
        el.classList.add('hidden');
        continue;
      }
      const z = active[i];
      const proj = z.pos.clone().add(new THREE.Vector3(0, 2.35 * z.variant.scale, 0)).project(this.camera);
      if (proj.z > 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
        el.classList.add('hidden');
        continue;
      }
      const sx = (proj.x * 0.5 + 0.5) * width;
      const sy = (-proj.y * 0.5 + 0.5) * height;
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      el.className = `z-state-tag st-${z.state}`;
      const stateTxt = STATE_LABELS[z.state] || z.state.toUpperCase();
      const eye = z.seesPlayer && this.mech.smartAI ? ' · GÖRÜYOR' : '';
      el.textContent = `${z.variant.id.toUpperCase()} · ${stateTxt}${eye}${z.variant.hp > 1 ? ` (${z.hp})` : ''}`;
    }
  }

  update(rawDt, elapsed, input) {
    const dt = rawDt * this.timeScale;
    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;

    this.vehicle.update(dt, input, this.inVehicle, this.colliders, this.perks, 0, elapsed);
    this.player.update(
      dt,
      input,
      this.cameraMode === 'fp' ? 'fp' : 'top3p',
      this.colliders,
      this.vehicle,
      this.perks
    );
    this.mech.update(dt, elapsed); // Şişe uçuşu, ateş çemberleri, taunt bekleme, nişan

    if (this.vehicle.broken) {
      this.smokeTimer -= rawDt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.24;
        this.particles.spawnSmoke(this.vehicle.getHoodWorldPosition(), true);
      }
    }

    // Animate & collect supply crates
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

    this.zombies.update(
      dt,
      focusPos,
      this.inVehicle,
      this.vehicle,
      this.colliders,
      999,
      this.zombieSpeedMult,
      {
        onVehicleBonk: (z) => {
          this.ctx.sound.playBonk();
          this.particles.spawnBurst(z.pos, 0xfacc15, 6);
          this.cameraRig.shake(0.3, 0.14);
        },
        onZombieKoPoof: (pos) => this.particles.spawnKoPoof(pos),
        onZombieHit: (z, hitCar) => {
          this.ctx.sound.playDamage();
          this.cameraRig.shake(0.35, 0.18);
          if (this.godMode) return;
          if (hitCar) {
            const broke = this.vehicle.takeDamage(z.variant.id === 'bruiser' ? 11 : 6.5);
            if (broke && this.inVehicle) {
              const exitPos = this.vehicle.getExitPosition(this.colliders);
              this.player.spawnAt(exitPos, this.vehicle.yaw);
              this.vehicle.setDriverVisible(false);
              this.inVehicle = false;
              this.ctx.toast('Araç bozuldu — yaya kaldın!', 'horde');
            }
          } else {
            this.player.takeDamage(z.variant.id === 'bruiser' ? 18 : 12);
            if (this.player.health <= 0) {
              this.player.health = PLAYER.MAX_HEALTH;
              this.ctx.toast('Can 0 oldu — Lab otomatik yeniledi.', 'health');
            }
          }
        },
      },
      {
        noiseRadius: this.alertRadius, // Yalnızca orijinal AI kullanır
        freezeAI: this.freezeAI,
        perception: this.mech.buildPerception(), // Akıllı AI (kapalıysa null)
      }
    );

    this.particles.update(dt);
    this.ctx.sound.updateEngine(this.vehicle.speed / VEHICLE.MAX_SPEED, this.inVehicle && !this.vehicle.broken, true);

    // Update ground debug rings
    this.alertRing.visible = this.showDebugVisuals;
    this.shoveRing.visible = this.showDebugVisuals;
    if (this.showDebugVisuals) {
      // Kırmızı halka: akıllı AI'de oyuncunun o anki gürültü yarıçapı, orijinal AI'de sabit algılama çapı
      const ringR = this.mech.smartAI
        ? this.inVehicle
          ? 22 + Math.min(22, Math.abs(this.vehicle.speed) * 0.9)
          : this.player.noiseRadius
        : this.alertRadius;
      this.alertRing.visible = ringR > 0.1;
      this.alertRing.position.set(focusPos.x, 0.08, focusPos.z);
      this.alertRing.scale.setScalar(Math.max(0.1, ringR));
      this.shoveRing.position.set(focusPos.x, 0.1, focusPos.z);
      this.shoveRing.scale.setScalar(this.inVehicle ? VEHICLE.PULSE_RADIUS : PLAYER.SHOVE_RADIUS);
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

    this._updateZombieStateTags();

    this._hudTimer -= rawDt;
    if (this._hudTimer <= 0) {
      this._hudTimer = 0.09;
      let idle = 0;
      let chase = 0;
      let stag = 0;
      for (const z of this.zombies.zombies) {
        if (z.state === 'idle') idle++;
        else if (z.state === 'chase') chase++;
        else if (z.state === 'stagger' || z.state === 'stunned' || z.state === 'ko') stag++;
      }
      const alive = idle + chase + stag;

      this.ctx.setHudChips([
        { label: 'FPS', value: `${this.ctx.getFps()}`, accent: 'pine' },
        { label: 'MOD', value: this.inVehicle ? 'ARAÇ' : 'YAYA', accent: this.inVehicle ? 'ochre' : 'teal' },
        { label: 'CAN', value: `${Math.round(this.player.health)}`, accent: this.player.health < 40 ? 'alert' : 'pine' },
        ...this.mech.hudChips(), // KONDİSYON, HIZ, ZEMİN, SES, ŞİŞE, ATEŞ
        { label: 'ARAÇ', value: this.vehicle.broken ? 'BOZUK' : `${Math.round(this.vehicle.hull)}%`, accent: this.vehicle.broken ? 'alert' : '' },
        { label: 'ZOMBİ', value: `${alive} (${chase} takip)`, accent: chase > 0 ? 'alert' : '' },
      ]);
      this.mech.refreshInspector();

      const setTxt = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
      };
      setTxt('foot-zcount', `${alive} aktif`);
      setTxt('foot-st-idle', `${idle}`);
      setTxt('foot-st-chase', `${chase}`);
      setTxt('foot-st-stagger', `${stag}`);
      setTxt('foot-inv-bat', `${this.inventory.battery}`);
      setTxt('foot-inv-scr', `${this.inventory.scrap}`);
      setTxt('foot-inv-med', `${this.inventory.medkit}`);
    }
  }

  render(renderer) {
    renderer.render(this.scene, this.camera);
  }
}
