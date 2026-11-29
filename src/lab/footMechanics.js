import * as THREE from 'three';
import { PLAYER, STEALTH, BOTTLE, FIRE_RING } from '../config.js';
import { BottleManager } from '../entities/bottle.js';
import { FireRingManager } from '../entities/fireRing.js';
import { NoiseSystem, NOISE_TYPES } from '../systems/noiseSystem.js';
import { icon } from '../ui/icons.js';

// =============================================================================
// YAYA KAÇIŞ MEKANİKLERİ — Lab modülü (DEPT 03 içinde çalışır)
//
// FootZombieLab bu sınıfı kurar ve birkaç kancayı çağırır:
//   init() · resetRound() · update() · buildPerception() · onKeyDown()
//   onPointerMove/Down() · inspectorHTML()/bindInspector() · hudChips()
//
// Böylece yeni mekaniklerin hepsi (taunt, sessizlik, şişe, ateş çemberi,
// zemin, stamina, hasar yavaşlaması) tek dosyada toplanır.
// =============================================================================

// ----------------------------------------------------------------------------
// Arena zemin yamaları (çamur / kayalık / yüksek ot) — zemin testi için
// ----------------------------------------------------------------------------
export const ARENA_PATCHES = [
  { type: 'mud', x: -19, z: 0, r: 6.5 },
  { type: 'rocky', x: 19, z: 0, r: 6.0 },
  { type: 'tallGrass', x: 30, z: 26, r: 7.5 },
  { type: 'mud', x: 30, z: -32, r: 5.0 },
];

// Haritaya sabit yerleştirilmiş ateş çemberi (oyuncunun yaktıklarına ek)
export const ARENA_FIXED_RING = { x: -32, z: 24 };

/** (x, z) noktasındaki zemin yoğunlukları (0–1). */
export function sampleArenaPatches(x, z) {
  const out = { mud: 0, rocky: 0, tallGrass: 0 };
  for (const p of ARENA_PATCHES) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d >= p.r) continue;
    const v = 1 - THREE.MathUtils.smoothstep(d, p.r * 0.55, p.r);
    if (v > out[p.type]) out[p.type] = v;
  }
  return out;
}

/** Lab arena zemin bilgisi (oyuncu + araç ortak kullanır). */
export function arenaSurfaceInfo(x, z) {
  const { mud, rocky, tallGrass } = sampleArenaPatches(x, z);
  const onPath = Math.abs(x) < 5.5 || Math.abs(z) < 5.5;
  const base = {
    mud,
    rocky,
    tallGrass,
  };
  if (mud > 0.34) return { ...base, surface: 'mud', speedMult: 0.6, dragMult: 2.0, gripMult: 0.7, bumpiness: 0.42 };
  if (rocky > 0.3) return { ...base, surface: 'rocky', speedMult: 0.85, dragMult: 1.2, gripMult: 0.9, bumpiness: 0.6 };
  if (tallGrass > 0.3)
    return { ...base, surface: 'tallGrass', speedMult: 0.85, dragMult: 1.3, gripMult: 0.9, bumpiness: 0.3 };
  return onPath
    ? { ...base, surface: 'trail', speedMult: 1.0, dragMult: 1.0, gripMult: 1.0, bumpiness: 0.16 }
    : { ...base, surface: 'offroad', speedMult: 0.78, dragMult: 1.5, gripMult: 0.86, bumpiness: 0.45 };
}

const C_MUD = new THREE.Color(0x5d4128);
const C_ROCK = new THREE.Color(0x9a958c);
const C_GRASS = new THREE.Color(0x4f7f22);

/** Arena zemin üçgen rengini yamalara göre boyar. */
export function tintArenaColor(color, x, z) {
  const { mud, rocky, tallGrass } = sampleArenaPatches(x, z);
  if (tallGrass > 0) color.lerp(C_GRASS, tallGrass);
  if (rocky > 0) color.lerp(C_ROCK, rocky * 0.9);
  if (mud > 0) color.lerp(C_MUD, mud);
  return color;
}

export const SURFACE_LABELS = {
  trail: 'PATİKA',
  offroad: 'YOL DIŞI',
  mud: 'ÇAMUR',
  rocky: 'KAYALIK',
  tallGrass: 'YÜKSEK OT',
};

export const STATE_LABELS = {
  idle: 'BOŞTA',
  chase: 'TAKİP',
  search: 'ARIYOR',
  investigate: 'SESE GİDİYOR',
  blocked: 'ATEŞTE BEKLİYOR',
  patrol: 'DEVRİYE',
  stagger: 'SENDELEDİ',
  stunned: 'SERSEM',
  ko: 'KO',
};

// ----------------------------------------------------------------------------
// Ayarlanabilir değerler → panelde otomatik kaydırıcı olur
// ----------------------------------------------------------------------------
const TUNABLES = {
  // (Yürüme / koşu hızı & stamina tüketimi Ersel'in "Yaya Fizik" kartında)
  speed: [
    [PLAYER, 'ACCEL', 'İvme', 6, 80, 1, 'm/s²'],
    [PLAYER, 'STAMINA_REGEN', 'Stamina Yenilenme', 4, 50, 1, '/sn'],
    [PLAYER, 'SPRINT_RESUME_STAMINA', 'Koşu Kilidi Eşiği', 5, 90, 1, '%'],
    [PLAYER, 'EXHAUST_SPEED_MULT', 'Yorgun Hız Çarpanı', 0.3, 1, 0.05, 'x'],
    [PLAYER, 'OFFROAD_SPEED_MULT', 'Yol Dışı Çarpanı', 0.3, 1, 0.05, 'x'],
    [PLAYER, 'MUD_SPEED_MULT', 'Çamur Çarpanı', 0.2, 1, 0.05, 'x'],
    [PLAYER, 'TALLGRASS_SPEED_MULT', 'Yüksek Ot Çarpanı', 0.2, 1, 0.05, 'x'],
    [PLAYER, 'ROCKY_SPEED_MULT', 'Kayalık Çarpanı', 0.2, 1, 0.05, 'x'],
    [PLAYER, 'HEALTH_PENALTY_START', 'Hasar Cezası Başlangıcı', 0.1, 1, 0.05, 'can'],
    [PLAYER, 'HEALTH_MIN_SPEED_MULT', 'Can ~0 Hız Çarpanı', 0.2, 1, 0.05, 'x'],
  ],
  stealth: [
    [STEALTH, 'SILENCE_DELAY', 'Sessizliğe Geçiş', 0.2, 8, 0.1, 'sn'],
    [STEALTH, 'NOISE_WALK', 'Yürüme Gürültüsü', 0, 30, 0.5, 'm'],
    [STEALTH, 'NOISE_SPRINT', 'Koşu Gürültüsü', 0, 45, 0.5, 'm'],
    [STEALTH, 'SIGHT_RANGE', 'Görüş Menzili', 2, 40, 0.5, 'm'],
    [STEALTH, 'SIGHT_FOV_DEG', 'Görüş Açısı', 20, 360, 5, '°'],
    [STEALTH, 'LOSE_TRACK_TIME', 'İz Kaybetme Süresi', 0, 8, 0.1, 'sn'],
    [STEALTH, 'SEARCH_TIME', 'Arama Süresi', 0, 12, 0.5, 'sn'],
    [STEALTH, 'TAUNT_RADIUS', 'Taunt Menzili', 4, 60, 1, 'm'],
    [STEALTH, 'TAUNT_COOLDOWN', 'Taunt Bekleme', 0, 20, 0.5, 'sn'],
  ],
  bottle: [
    [BOTTLE, 'MAX_RANGE', 'Şişe Menzili', 5, 40, 0.5, 'm'],
    [BOTTLE, 'NOISE_RADIUS', 'Şişe Ses Alanı', 3, 40, 0.5, 'm'],
    [BOTTLE, 'LURE_LINGER', 'Ses Noktasında Oyalanma', 0, 12, 0.5, 'sn'],
    [BOTTLE, 'STUN_DURATION', 'Sersemletme Süresi', 0.5, 10, 0.1, 'sn'],
    [BOTTLE, 'COOLDOWN', 'Şişe Bekleme', 0, 5, 0.1, 'sn'],
  ],
  fire: [
    [FIRE_RING, 'RADIUS', 'Çember Yarıçapı (yeni)', 2, 10, 0.1, 'm'],
    [FIRE_RING, 'DURATION', 'Çember Süresi (0=kalıcı)', 0, 60, 1, 'sn'],
    [FIRE_RING, 'COOLDOWN', 'Çember Bekleme', 0, 60, 1, 'sn'],
    [FIRE_RING, 'WAIT_AT_EDGE_TIME', 'Sınırda Bekleme', 0, 15, 0.5, 'sn'],
  ],
};

const TOGGLES = [
  [PLAYER, 'USE_INERTIA', 'İvme (yumuşak başla-dur)'],
  [PLAYER, 'USE_EXHAUSTION', 'Stamina %0 → koşu kilidi'],
  [PLAYER, 'USE_TERRAIN', 'Zemin yavaşlaması'],
  [PLAYER, 'USE_HEALTH_PENALTY', 'Hasara bağlı yavaşlama'],
  [STEALTH, 'SIGHT_BLOCKED_BY_COVER', 'Siper görüşü keser'],
];

// Varsayılanları sakla (Lab "Sıfırla" için)
const DEFAULTS = new Map([PLAYER, STEALTH, BOTTLE, FIRE_RING].map((o) => [o, { ...o }]));

const fmt = (v, step) => Number(v).toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0);

// =============================================================================
export class FootMechanics {
  /**
   * @param {object} ctx   Lab bağlamı (toast, sound, canvas ...)
   * @param {object} lab   FootZombieLab örneği (scene, camera, player, zombies, particles, env)
   */
  constructor(ctx, lab) {
    this.ctx = ctx;
    this.lab = lab;
    this.smartAI = true; // Yeni zombi AI açık mı (kapalıysa Ersel'in orijinal AI'si)
    this.tauntTimer = 0;
    this.aimPoint = new THREE.Vector3();
    this.hasAim = false;
    this._raycaster = new THREE.Raycaster();
    this._ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._ndc = new THREE.Vector2();
  }

  // ---------------------------------------------------------------------------
  // Kurulum
  // ---------------------------------------------------------------------------
  init() {
    const { scene, env } = this.lab;
    this.noise = new NoiseSystem();
    this.bottles = new BottleManager(scene, env.getTerrainHeight);
    this.fireRings = new FireRingManager(scene);

    // Ses olaylarını görselleştir (yayılan halka)
    this.noise.onEmit((ev) => {
      const color = ev.type === NOISE_TYPES.TAUNT ? 0xf43f5e : 0x38bdf8;
      this.lab.particles.spawnSonicRing(new THREE.Vector3(ev.x, 0.2, ev.z), ev.radius, color);
    });

    this._buildPatchProps(scene);
    this._buildAimMarker(scene);
    this.resetRound();
  }

  /** Senaryo yüklenince: envanter, çemberler ve beklemeler sıfırlanır. */
  resetRound() {
    this.bottles.reset();
    this.fireRings.reset();
    this.fireRings.place(ARENA_FIXED_RING.x, ARENA_FIXED_RING.z, { permanent: true });
    this.noise.clear();
    this.tauntTimer = 0;
  }

  restoreDefaults() {
    for (const [obj, def] of DEFAULTS) Object.assign(obj, def);
    this.smartAI = true;
  }

  _buildPatchProps(scene) {
    // Yüksek ot: tek InstancedMesh (performanslı)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const blades = [];
    for (const p of ARENA_PATCHES) {
      if (p.type !== 'tallGrass') continue;
      for (let i = 0; i < 260; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * p.r * 0.92;
        blades.push([p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 0.8 + rand() * 0.7, rand()]);
      }
    }
    if (blades.length) {
      const grass = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.13, 1, 4),
        new THREE.MeshStandardMaterial({ color: 0x6aa232, roughness: 0.9, flatShading: true }),
        blades.length
      );
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      blades.forEach(([x, z, h, t], i) => {
        q.setFromEuler(new THREE.Euler((t - 0.5) * 0.35, t * 6, (t - 0.5) * 0.35));
        m.compose(new THREE.Vector3(x, h * 0.5, z), q, new THREE.Vector3(1, h, 1));
        grass.setMatrixAt(i, m);
      });
      scene.add(grass);
    }

    // Çamur su birikintileri & kayalık çakıllar
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x3e2c1c, roughness: 0.15, metalness: 0.2 });
    const pebbleMat = new THREE.MeshStandardMaterial({ color: 0x8b877f, roughness: 0.9, flatShading: true });
    for (const p of ARENA_PATCHES) {
      if (p.type === 'mud') {
        for (let i = 0; i < 4; i++) {
          const a = rand() * Math.PI * 2;
          const r = rand() * p.r * 0.45;
          const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.8 + rand() * 1.1, 10), puddleMat);
          puddle.rotation.x = -Math.PI / 2;
          puddle.position.set(p.x + Math.cos(a) * r, 0.03, p.z + Math.sin(a) * r);
          scene.add(puddle);
        }
      } else if (p.type === 'rocky') {
        for (let i = 0; i < 26; i++) {
          const a = rand() * Math.PI * 2;
          const r = Math.sqrt(rand()) * p.r * 0.85;
          const s = 0.12 + rand() * 0.22;
          const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), pebbleMat);
          peb.position.set(p.x + Math.cos(a) * r, s * 0.4, p.z + Math.sin(a) * r);
          peb.rotation.set(rand() * 3, rand() * 3, 0);
          scene.add(peb);
        }
      }
    }
  }

  _buildAimMarker(scene) {
    this.aimMarker = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.75, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.9, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    this.aimMarker.add(ring);
    this.aimMarker.visible = false;
    scene.add(this.aimMarker);

    // Şişenin izleyeceği yay (önizleme)
    const pts = new Float32Array(24 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.aimArc = new THREE.Line(
      geo,
      new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.8 })
    );
    this.aimArc.visible = false;
    this.aimArc.frustumCulled = false;
    scene.add(this.aimArc);
  }

  // ---------------------------------------------------------------------------
  // Yetenekler
  // ---------------------------------------------------------------------------
  /** T — Taunt: çevredeki zombilerin dikkatini üzerine çek. */
  taunt() {
    const { player, inVehicle } = this.lab;
    if (inVehicle) return this.ctx.toast('Taunt yalnızca yayayken kullanılabilir.', 'foot');
    if (this.tauntTimer > 0) return this.ctx.toast(`Taunt ${this.tauntTimer.toFixed(1)} sn sonra hazır.`, 'horde');
    this.tauntTimer = STEALTH.TAUNT_COOLDOWN;
    this.noise.emit({ x: player.position.x, z: player.position.z, radius: STEALTH.TAUNT_RADIUS, type: NOISE_TYPES.TAUNT });
    player.stillTime = 0; // Bağırdın, artık sessiz değilsin
    this.ctx.sound.playAlert();
    this.lab.cameraRig.shake(0.25, 0.15);
    this.ctx.toast('HEY! Buradayım! (Taunt)', 'horde');
  }

  /** G / Sağ tık — Şişe fırlat (fare ile nişan, yoksa ileri). */
  throwBottle() {
    const { player, inVehicle } = this.lab;
    if (inVehicle) return this.ctx.toast('Şişe yalnızca yayayken atılabilir.', 'foot');
    const can = this.bottles.canThrow();
    if (!can.ok) return this.ctx.toast(can.reason, 'horde');

    const target = this.hasAim
      ? this.aimPoint.clone()
      : new THREE.Vector3(
          player.position.x - Math.sin(player.yaw) * BOTTLE.DEFAULT_RANGE,
          0,
          player.position.z - Math.cos(player.yaw) * BOTTLE.DEFAULT_RANGE
        );
    // Atış yönüne dön
    player.yaw = Math.atan2(-(target.x - player.position.x), -(target.z - player.position.z));
    this.bottles.throw(player.position, target);
    this.ctx.sound.playUseItem();
  }

  /** Q — Ateş çemberi yak (oyuncunun bulunduğu yere). */
  placeFireRing() {
    const { player, inVehicle } = this.lab;
    if (inVehicle) return this.ctx.toast('Ateş çemberi yalnızca yayayken yakılabilir.', 'foot');
    const can = this.fireRings.canPlace();
    if (!can.ok) return this.ctx.toast(can.reason, 'horde');
    this.fireRings.place(player.position.x, player.position.z);
    this.ctx.sound.playUseItem();
    this.lab.particles.spawnBurst(player.position.clone(), 0xff7a1a, 14);
    this.ctx.toast('Ateş çemberi yakıldı — zombiler içeri giremez!', 'health');
  }

  onKeyDown(code) {
    if (code === 'KeyT') this.taunt();
    else if (code === 'KeyG') this.throwBottle();
    else if (code === 'KeyQ') this.placeFireRing();
    else return false;
    return true;
  }

  onPointerMove(e) {
    const canvas = this.ctx.canvas;
    const rect = canvas.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
    this._ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this._raycaster.setFromCamera(this._ndc, this.lab.camera);
    if (this._raycaster.ray.intersectPlane(this._ground, this.aimPoint)) this.hasAim = true;
  }

  onPointerDown(e) {
    // Sağ tık = şişe at (sol tık sahneye odaklanmak için serbest kalsın)
    if (e.button === 2) {
      this.onPointerMove(e);
      this.throwBottle();
    }
  }

  // ---------------------------------------------------------------------------
  // Kare güncellemesi
  // ---------------------------------------------------------------------------
  /** Zombi AI'ye verilecek algı bağlamı (ses olaylarını bu karede tüketir). */
  buildPerception() {
    const events = this.noise.consume();
    if (!this.smartAI) return null;
    const { player, inVehicle, vehicle } = this.lab;
    return {
      playerNoise: inVehicle ? 22 + Math.min(22, Math.abs(vehicle.speed) * 0.9) : player.noiseRadius,
      playerVisible: !inVehicle,
      noiseEvents: events,
      fireRings: this.fireRings,
    };
  }

  update(dt, elapsed) {
    if (this.tauntTimer > 0) this.tauntTimer = Math.max(0, this.tauntTimer - dt);
    this.fireRings.update(dt, elapsed);

    this.bottles.update(dt, this.lab.zombies.zombies, {
      onHit: (z, pos, dx, dz) => {
        this.lab.zombies.stunZombie(z, BOTTLE.STUN_DURATION, dx, dz);
        this.lab.particles.spawnBurst(pos, 0x7ee2a8, 10);
        this.ctx.sound.playBonk();
        this.noise.emit({ x: pos.x, z: pos.z, radius: BOTTLE.HIT_NOISE_RADIUS, type: NOISE_TYPES.BOTTLE_HIT, linger: 1.5 });
        this.ctx.toast(`Tam isabet! ${z.variant.id.toUpperCase()} ${BOTTLE.STUN_DURATION.toFixed(1)} sn sersem.`, 'zombie');
      },
      onShatter: (pos) => {
        this.lab.particles.spawnBurst(pos.clone().setY(0.3), 0x7ee2a8, 10);
        this.ctx.sound.playBonk();
        this.noise.emit({ x: pos.x, z: pos.z, radius: BOTTLE.NOISE_RADIUS, type: NOISE_TYPES.BOTTLE, linger: BOTTLE.LURE_LINGER });
      },
    });

    this._updateAim();
  }

  _updateAim() {
    const { player, inVehicle } = this.lab;
    const show = !inVehicle && this.hasAim && this.bottles.count > 0;
    this.aimMarker.visible = show;
    this.aimArc.visible = show;
    if (!show) return;

    const end = this.bottles.clampTarget(player.position, this.aimPoint);
    this.aimMarker.position.set(end.x, end.y, end.z);
    this.aimMarker.children[0].material.color.setHex(this.bottles.cooldown > 0 ? 0x94a3b8 : 0x4ade80);

    const attr = this.aimArc.geometry.attributes.position;
    const sx = player.position.x;
    const sy = player.position.y + 1.45;
    const sz = player.position.z;
    for (let i = 0; i < attr.count; i++) {
      const t = i / (attr.count - 1);
      attr.setXYZ(
        i,
        sx + (end.x - sx) * t,
        sy + (end.y - sy) * t + 4 * BOTTLE.ARC_HEIGHT * t * (1 - t),
        sz + (end.z - sz) * t
      );
    }
    attr.needsUpdate = true;
    this.aimArc.computeLineDistances();
  }

  // ---------------------------------------------------------------------------
  // HUD & Panel
  // ---------------------------------------------------------------------------
  hudChips() {
    const p = this.lab.player;
    const onFoot = !this.lab.inVehicle;
    const mult = p.speedMods.total;
    const noise = p.isSilent ? 'SESSİZ' : `${Math.round(p.noiseRadius)}m`;
    const ringInfo =
      this.fireRings.charges > 0 ? (this.fireRings.cooldown > 0 ? `${Math.ceil(this.fireRings.cooldown)}sn` : `${this.fireRings.charges} hak`) : 'YOK';
    const chips = [
      {
        label: 'KONDİSYON',
        value: p.exhausted ? `YORGUN ${Math.round(p.stamina)}%` : `${Math.round(p.stamina)}%`,
        accent: p.exhausted ? 'alert' : p.stamina < 30 ? 'ochre' : '',
      },
    ];
    if (onFoot) {
      chips.push(
        { label: 'HIZ', value: `${p.currentSpeed.toFixed(1)} m/s ×${mult.toFixed(2)}`, accent: mult < 0.95 ? 'ochre' : 'pine' },
        { label: 'ZEMİN', value: SURFACE_LABELS[p.surface] || p.surface, accent: p.terrainMult < 0.95 ? 'ochre' : '' },
        { label: 'SES', value: noise, accent: p.isSilent ? 'teal' : p.isSprinting ? 'alert' : '' }
      );
    }
    chips.push(
      { label: 'ŞİŞE', value: `${this.bottles.count}` },
      { label: 'ATEŞ', value: ringInfo, accent: this.fireRings.containing(p.position.x, p.position.z) ? 'teal' : '' }
    );
    return chips;
  }

  /** Hız çarpanlarının dökümü (panelde canlı). */
  speedBreakdownText() {
    const p = this.lab.player;
    const list = p.speedMods.breakdown();
    const base = p.isSprinting ? `Koşu ${PLAYER.SPRINT_SPEED}` : `Yürüme ${PLAYER.WALK_SPEED}`;
    if (!list.length) return `${base} m/s × 1.00 (çarpan yok)`;
    return `${base} m/s × ${list.map((m) => `${m.label} ${m.mult.toFixed(2)}`).join(' × ')} = ${p.speedMods
      .apply(p.isSprinting ? PLAYER.SPRINT_SPEED : PLAYER.WALK_SPEED)
      .toFixed(2)} m/s`;
  }

  keyHints() {
    return [
      { key: 'T', label: 'Taunt' },
      { key: 'G / Sağ Tık', label: 'Şişe At (fare ile nişan)' },
      { key: 'Q', label: 'Ateş Çemberi' },
    ];
  }

  jsonConfig() {
    return { PLAYER: { ...PLAYER }, STEALTH: { ...STEALTH }, BOTTLE: { ...BOTTLE }, FIRE_RING: { ...FIRE_RING } };
  }

  _tunableRows(group) {
    return TUNABLES[group]
      .map(([obj, key, label, min, max, step, unit]) => {
        const id = `fm-${key}`;
        return `
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">${label}</span>
            <span id="${id}-val" class="slider-val">${fmt(obj[key], step)}${unit}</span>
          </div>
          <input id="${id}" class="lab-range fm-tune" data-group="${group}" data-key="${key}" type="range"
            min="${min}" max="${max}" step="${step}" value="${obj[key]}" />
        </div>`;
      })
      .join('');
  }

  inspectorHTML() {
    const toggles = TOGGLES.map(
      ([obj, key, label]) => `
      <label class="toggle-row">
        <span>${label}</span>
        <input class="fm-toggle" data-key="${key}" type="checkbox" ${obj[key] ? 'checked' : ''} />
      </label>`
    ).join('');

    return `
      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('foot', 13)} Yeni Yaya Mekanikleri — Testler</span>
        </div>
        <div class="lab-btn-grid cols-3">
          <button class="lab-btn btn-ochre fm-scen" data-scen="terrain">Zemin Testi</button>
          <button class="lab-btn btn-teal fm-scen" data-scen="stealth">Gizlilik Testi</button>
          <button class="lab-btn btn-alert fm-scen" data-scen="fire">Ateş Çemberi</button>
        </div>
        <div class="lab-btn-grid cols-3">
          <button id="fm-btn-taunt" class="lab-btn btn-alert">Taunt (T)</button>
          <button id="fm-btn-bottle" class="lab-btn btn-pine">Şişe At (G)</button>
          <button id="fm-btn-ring" class="lab-btn btn-ochre">Ateş Yak (Q)</button>
        </div>
        <div class="lab-btn-grid cols-3">
          <button id="fm-btn-addbottle" class="lab-btn">+3 Şişe</button>
          <button id="fm-btn-ringcharge" class="lab-btn">Çember Hakkı</button>
          <button id="fm-btn-hurt" class="lab-btn">Can → %30</button>
        </div>
        <label class="toggle-row">
          <span>Akıllı Zombi AI (görüş + ses + şişe + ateş)</span>
          <input id="fm-tog-smart" type="checkbox" ${this.smartAI ? 'checked' : ''} />
        </label>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('stamina', 13)} Ortak Hız Sistemi</span>
        </div>
        <div id="fm-speed-breakdown" class="lab-card-meta" style="display:block;margin:2px 0 8px;line-height:1.4">—</div>
        ${toggles}
        ${this._tunableRows('speed')}
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('zombie', 13)} Gizlilik · Taunt · Sessizlik</span>
        </div>
        ${this._tunableRows('stealth')}
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('target', 13)} Şişe & Ateş Çemberi</span>
        </div>
        ${this._tunableRows('bottle')}
        ${this._tunableRows('fire')}
      </div>
    `;
  }

  bindInspector(onScenario) {
    const body = this.ctx.inspectorBody;
    const objects = { PLAYER, STEALTH, BOTTLE, FIRE_RING };
    const findObj = (key) => Object.values(objects).find((o) => key in o);

    body.querySelectorAll('.fm-tune').forEach((el) => {
      const key = el.dataset.key;
      const row = TUNABLES[el.dataset.group].find((r) => r[1] === key);
      el.addEventListener('input', () => {
        const v = parseFloat(el.value);
        row[0][key] = v;
        const vEl = document.getElementById(`fm-${key}-val`);
        if (vEl) vEl.textContent = `${fmt(v, row[5])}${row[6]}`;
      });
    });
    body.querySelectorAll('.fm-toggle').forEach((el) => {
      el.addEventListener('change', () => {
        findObj(el.dataset.key)[el.dataset.key] = el.checked;
      });
    });
    body.querySelectorAll('.fm-scen').forEach((btn) => {
      btn.addEventListener('click', () => onScenario(btn.dataset.scen));
    });

    document.getElementById('fm-tog-smart').addEventListener('change', (e) => {
      this.smartAI = e.target.checked;
      this.ctx.toast(this.smartAI ? 'Akıllı zombi AI açık.' : 'Orijinal (basit) zombi AI.', 'zombie');
    });
    document.getElementById('fm-btn-taunt').addEventListener('click', () => this.taunt());
    document.getElementById('fm-btn-bottle').addEventListener('click', () => this.throwBottle());
    document.getElementById('fm-btn-ring').addEventListener('click', () => this.placeFireRing());
    document.getElementById('fm-btn-addbottle').addEventListener('click', () => {
      this.bottles.count += 3;
      this.ctx.toast(`Şişe: ${this.bottles.count}`, 'target');
    });
    document.getElementById('fm-btn-ringcharge').addEventListener('click', () => {
      this.fireRings.charges = FIRE_RING.CHARGES;
      this.fireRings.cooldown = 0;
      this.ctx.toast('Ateş çemberi hakları yenilendi.', 'health');
    });
    document.getElementById('fm-btn-hurt').addEventListener('click', () => {
      this.lab.player.health = PLAYER.MAX_HEALTH * 0.3;
      this.ctx.toast('Can %30 — hasar yavaşlamasını gözle.', 'health');
    });
  }

  /** Panel canlı metinleri (HUD zamanlayıcısıyla çağrılır). */
  refreshInspector() {
    const el = document.getElementById('fm-speed-breakdown');
    if (el) el.textContent = this.speedBreakdownText();
  }
}
