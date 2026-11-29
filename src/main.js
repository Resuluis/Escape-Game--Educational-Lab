import * as THREE from 'three';
import { WORLD, VEHICLE, VEHICLE_MODELS, VEHICLE_UPGRADES, VEHICLE_PART_META, PLAYER, HORDE, ZONES, BOTTLE, FIRE_RING, ZOMBIE_AI, getLevelConfig } from './config.js';
import { SoundFX } from './audio.js';
import { icon } from './ui/icons.js';
import { buildWorld, updateWorldProps, cullWorldByCamera, disposeWorld } from './world/worldBuilder.js';
import { RiverAndBridge } from './world/bridge.js';
import { RIVER_CONFIG, getDistanceToRoad, getTrailHalfWidth, getTerrainHeight, getRoadCenterX, getRoadYaw } from './world/terrain.js';
import { EscapeVehicle, createDetachedPartMesh } from './entities/vehicle.js';
import { createSurvivorMeshParts } from './entities/characterMeshes.js';
import { PlayerCharacter } from './entities/player.js';
import { ZombieManager } from './entities/zombie.js';
import { SurvivorManager } from './entities/survivor.js';
import { BottleSystem } from './systems/bottle.js';
import { FireRingSystem } from './systems/fireRing.js';
import { ParticleSystem } from './systems/particles.js';
import { TireTrackManager } from './systems/tireTracks.js';
import { CameraRig } from './systems/cameraRig.js';
import { FpMouseLook } from './systems/fpMouseLook.js';
import { MinimapRadar } from './systems/minimap.js';
import { TimeOfDaySystem, TIME_PRESETS, pickLevelTimeOfDay } from './systems/timeOfDay.js';
import { IntroCinematic } from './systems/introCinematic.js';
import {
  SkillLoadoutManager,
  SKILL_DEFS,
  getPoolForMode,
  formatKeyLabel,
} from './systems/skillLoadout.js';

const GARAGE_SWATCHES = [
  { name: 'Çöl Okra', hex: 0xd97925, css: '#d97925' },
  { name: 'Orman Yeşili', hex: 0x4e731e, css: '#4e731e' },
  { name: 'Kutup Turkuaz', hex: 0x27948d, css: '#27948d' },
  { name: 'Kurtarma Kırmızısı', hex: 0xd64c3b, css: '#d64c3b' },
  { name: 'Taktik Gri', hex: 0x3b444c, css: '#3b444c' },
  { name: 'Kum Beji', hex: 0xc9a96e, css: '#c9a96e' },
];

class VadiKacisiGame {
  constructor() {
    this.container = document.getElementById('canvas-root');
    this.sound = new SoundFX();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Atmosphere matching moodboard daylight haze
    this.scene = new THREE.Scene();
    this.level = 1;
    this.levelSeed = Math.floor(Math.random() * 0x7fffffff);
    this.levelTimePreset = pickLevelTimeOfDay(this.level, this.levelSeed, null);
    this.timeOfDay = new TimeOfDaySystem(this.levelTimePreset.t);
    this.skyColor = this.timeOfDay.state.skyColor.clone();
    this.fogColor = this.timeOfDay.state.fogColor.clone();
    this.scene.background = this.skyColor.clone();
    this.scene.fog = new THREE.Fog(this.fogColor.getHex(), this.timeOfDay.state.fogNear, this.timeOfDay.state.fogFar);

    // Camera
    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.2, 420);
    this.cameraRig = new CameraRig(this.camera);

    // Warm Daylight + Cool Shadow Lighting
    this.hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x627a34, 0.92);
    this.scene.add(this.hemiLight);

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

    // Build Valley World + River & Drawbridge
    this.world = buildWorld(this.scene, { level: this.level, seed: this.levelSeed });
    this.bridge = new RiverAndBridge(this.scene, this.world.colliders);
    this.particles = new ParticleSystem(this.scene);
    this.tireTracks = new TireTrackManager(this.scene);
    this.radar = new MinimapRadar(document.getElementById('minimap'));
    // Selected Garage configuration (persisted across runs)
    this.selectedModelId = 'pickup';
    this.selectedUpgrades = {
      snowPlow: false,
      monsterWheels: false,
      armoredDoors: false,
      roofFuelRack: false,
      dualExhaust: false,
      roofLightBar: false,
      policeBeacon: false,
      rearRollCage: false,
      frontWinch: false,
    };
    this.selectedPaintHex = 0xd97925;

    // Entities (build SurvivorManager & Bridge BEFORE ZombieManager so zombies respect colliders!)
    this.vehicle = new EscapeVehicle(this.scene, null, {
      modelId: this.selectedModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
    });
    this._attachVehicleCallbacks();
    this.player = new PlayerCharacter(this.scene);
    this.survivors = new SurvivorManager(this.scene, this.world.colliders);
    this.zombies = new ZombieManager(this.scene, this.world.colliders, { autoSpawn: false });
    this.zombies.spawnValleyZombies(this.world.colliders, { level: this.level, seed: this.levelSeed ^ 0x517cc1b7 });
    this.bottles = new BottleSystem(this.scene);
    this.fireRings = new FireRingSystem(this.scene);
    this._spawnOutpostFireRing();

    // Pointer aim tracking for bottle throws on foot
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._hasPointerAim = false;
    this._aimTarget = new THREE.Vector3();
    this._aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._footSplashTimer = 0;

    // Stylized 3D Cartoon Opening Cinematic
    this.introCinematic = new IntroCinematic({
      sound: this.sound,
      onComplete: () => this._enterGameplayFromIntro(),
    });
    this._introReturnToRun = false;

    // Game State: title | intro | playing | paused | choice | garage | skills | ended
    this.state = 'title';
    this.garageReturnState = 'title';
    this.skillsReturnState = 'playing';
    this.skillsActiveTab = 'vehicle';
    this.skillsListeningSlot = null;
    this.skills = new SkillLoadoutManager();
    this._hudSkillCards = [];
    this._renderedSkillMode = null;
    this.garageTurntable = true;
    this.garageCockpitPreview = false;
    this.garageOrbitYaw = 0.65;
    this.garageOrbitPitch = 0.28;
    this.garageOrbitDist = 9.4;
    this.garageDragging = false;
    this.garageLastPtr = { x: 0, y: 0 };
    this._fpLastMouse = null;

    this.inVehicle = true;
    this.doorAnim = null;
    this.repairAnim = null;
    this.detachedParts = [];
    this.carryingPart = null;
    this.flipHelpers = [];
    this.footstepTimer = 0;
    this._zombieTagPool = [];
    this._partStripHash = '';
    this._activeFlyTokens = 0;
    this._wasNitroFull = false;
    this._lastComboNitroGain = 0;
    this._lastStealthState = '';
    this._pulseTimers = new WeakMap();
    this.activeEncounter = null;
    this.hordeZ = HORDE.START_Z;
    this.elapsedTime = 0;
    this.runTime = 0;
    this.dustTimer = 0;
    this.footSplashTimer = 0;
    this.smokeTimer = 0;
    this.nitroFlameTimer = 0;
    this.tireSmokeTimer = 0;
    this.trackTimer = 0;
    this.chimneyTimer = 0;
    this.zombieVoiceTimer = 1.8;
    this.waterfallMistTimer = 0;
    this._propWarnCooldown = 0;
    this.currentZoneId = ZONES[0].id;
    this.currentZoneName = ZONES[0].name;
    this.reputation = 50;
    this.passengers = []; // { name, roleIcon, perk }
    this.perks = new Set();
    this.inventory = { battery: 1, scrap: 1, medkit: 1 };
    this.decisionLog = [];

    // Input State
    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      lookUp: false,
      lookDown: false,
      lookLeft: false,
      lookRight: false,
      sprint: false,
      drift: false,
      fovIn: false,
      fovOut: false,
    };
    this._bindDOM();
    this._mountStaticIcons();
    this._mountShoutCallouts();
    this._renderSeatPips();
    this._renderSkillBarStructure(true);
    this._syncTitleKeyGrid();
    this.skills.onChange(() => {
      this._renderSkillBarStructure(true);
      this._syncTitleKeyGrid();
    });
    this._bindEvents();
    this._applyTimeLightingState(this.timeOfDay.state, 1.0);

    this.clock = new THREE.Clock();
    this._loop();
  }

  _bindDOM() {
    this.ui = {
      hud: document.getElementById('hud'),
      startOverlay: document.getElementById('start-overlay'),
      pauseOverlay: document.getElementById('pause-overlay'),
      endOverlay: document.getElementById('end-overlay'),
      choiceModal: document.getElementById('choice-modal'),
      calloutLayer: document.getElementById('callout-layer'),
      zombieTagLayer: document.getElementById('zombie-tag-layer'),
      popupLayer: document.getElementById('popup-layer'),
      wpEnter: document.getElementById('wp-enter'),
      icoWpEnter: document.getElementById('ico-wp-enter'),
      wpEnterLabel: document.getElementById('wp-enter-label'),
      wpRepair: document.getElementById('wp-repair'),
      wpRepairRing: document.getElementById('wp-repair-ring'),
      wpRepairKey: document.getElementById('wp-repair-key'),
      icoWpRepair: document.getElementById('ico-wp-repair'),
      wpRepairLabel: document.getElementById('wp-repair-label'),
      hudFxLayer: document.getElementById('hud-fx-layer'),
      boostVignette: document.getElementById('boost-vignette'),
      toastBox: document.getElementById('toast-box'),
      contextPrompt: document.getElementById('context-prompt'),

      btnPause: document.getElementById('btn-pause'),
      icoPause: document.getElementById('ico-pause'),
      pauseBtnLabel: document.getElementById('pause-btn-label'),
      pauseZone: document.getElementById('pause-zone'),
      pauseCrewBox: document.getElementById('pause-crew-box'),
      pauseCrewList: document.getElementById('pause-crew-list'),
      pauseVolMaster: document.getElementById('pause-vol-master'),
      pauseVolMasterVal: document.getElementById('pause-vol-master-val'),
      pauseVolBgm: document.getElementById('pause-vol-bgm'),
      pauseVolBgmVal: document.getElementById('pause-vol-bgm-val'),
      btnEngSample: document.getElementById('btn-eng-sample'),
      btnEngSynth: document.getElementById('btn-eng-synth'),

      icoMode: document.getElementById('ico-mode'),
      modeLabel: document.getElementById('mode-label'),
      seatPips: document.getElementById('seat-pips'),
      valSeats: document.getElementById('val-seats'),
      speedReadout: document.getElementById('speed-readout'),
      batteryRow: document.getElementById('battery-row'),
      barBattery: document.getElementById('bar-battery'),
      valBattery: document.getElementById('val-battery'),
      hullRow: document.getElementById('hull-row'),
      barHull: document.getElementById('bar-hull'),
      valHull: document.getElementById('val-hull'),
      healthRow: document.getElementById('health-row'),
      barHealth: document.getElementById('bar-health'),
      valHealth: document.getElementById('val-health'),
      staminaRow: document.getElementById('stamina-row'),
      barStamina: document.getElementById('bar-stamina'),
      valStamina: document.getElementById('val-stamina'),
      nitroRow: document.getElementById('nitro-row'),
      nitroReadyTag: document.getElementById('nitro-ready-tag'),
      barNitro: document.getElementById('bar-nitro'),
      valNitro: document.getElementById('val-nitro'),
      icoNitro: document.getElementById('ico-nitro'),
      comboPill: document.getElementById('combo-pill'),
      comboCount: document.getElementById('combo-count'),
      comboGain: document.getElementById('combo-gain'),
      comboBarFill: document.getElementById('combo-bar-fill'),
      repPlate: document.getElementById('rep-plate'),
      btnGarage: document.getElementById('btn-garage'),
      icoGarage: document.getElementById('ico-garage'),
      garageOverlay: document.getElementById('garage-overlay'),
      garageVehicleName: document.getElementById('garage-vehicle-name'),
      garageVehicleKicker: document.getElementById('garage-vehicle-kicker'),
      garageStatsBox: document.getElementById('garage-stats-box'),
      garageModels: document.getElementById('garage-models'),
      garageUpgrades: document.getElementById('garage-upgrades'),
      garageSwatches: document.getElementById('garage-swatches'),
      btnGarageTurntable: document.getElementById('btn-garage-turntable'),
      btnGarageCockpit: document.getElementById('btn-garage-cockpit'),
      btnGarageCopilot: document.getElementById('btn-garage-copilot'),
      btnGarageApply: document.getElementById('btn-garage-apply'),
      footStatusStrip: document.getElementById('foot-status-strip'),
      pillStealth: document.getElementById('pill-stealth'),
      pillSurface: document.getElementById('pill-surface'),
      partDamageStrip: document.getElementById('part-damage-strip'),

      valLevel: document.getElementById('val-level'),
      valFriction: document.getElementById('val-friction'),
      valTimeClock: document.getElementById('val-time-clock'),
      valTimePhase: document.getElementById('val-time-phase'),
      timePlate: document.querySelector('.time-plate'),
      pauseTimeBtns: Array.from(document.querySelectorAll('#pause-time-group .time-btn')),
      valRep: document.getElementById('val-rep'),
      btnCam: document.getElementById('btn-cam'),
      icoCam: document.getElementById('ico-cam'),
      camLabel: document.getElementById('cam-label'),

      btnMute: document.getElementById('btn-mute'),
      icoMute: document.getElementById('ico-mute'),
      muteLabel: document.getElementById('mute-label'),
      btnIntroMute: document.getElementById('btn-intro-mute'),
      icoIntroMute: document.getElementById('ico-intro-mute'),
      introMuteLabel: document.getElementById('intro-mute-label'),
      btnIntroSkip: document.getElementById('btn-intro-skip'),

      skillBarPlate: document.getElementById('skill-bar-plate'),
      icoSkillMode: document.getElementById('ico-skill-mode'),
      skillModeTitle: document.getElementById('skill-mode-title'),
      btnOpenSkills: document.getElementById('btn-open-skills'),
      icoSkillCfg: document.getElementById('ico-skill-cfg'),
      skillSlotsRow: document.getElementById('skill-slots-row'),
      btnToggleCar: document.getElementById('btn-toggle-car'),
      icoDoor: document.getElementById('ico-door'),
      carToggleLabel: document.getElementById('car-toggle-label'),
      titleKeyGrid: document.getElementById('title-key-grid'),

      skillsOverlay: document.getElementById('skills-overlay'),
      btnSkillsClose: document.getElementById('btn-skills-close'),
      tabSkillsVehicle: document.getElementById('tab-skills-vehicle'),
      tabSkillsFoot: document.getElementById('tab-skills-foot'),
      icoTabVeh: document.getElementById('ico-tab-veh'),
      icoTabFoot: document.getElementById('ico-tab-foot'),
      skillsModeNote: document.getElementById('skills-mode-note'),
      skillsFeedback: document.getElementById('skills-feedback'),
      skillsSlotList: document.getElementById('skills-slot-list'),
      btnSkillsPresetNum: document.getElementById('btn-skills-preset-num'),
      btnSkillsPresetRec: document.getElementById('btn-skills-preset-rec'),
      btnSkillsReset: document.getElementById('btn-skills-reset'),

      goalDist: document.getElementById('goal-dist'),
      hordeChip: document.getElementById('horde-chip'),
      hordeDist: document.getElementById('horde-dist'),

      choiceAvatar: document.getElementById('choice-avatar'),
      choiceTitle: document.getElementById('choice-title'),
      choicePerk: document.getElementById('choice-perk'),
      choiceSeatsBadge: document.getElementById('choice-seats-badge'),
      choiceStory: document.getElementById('choice-story'),
      choiceOverloadWarn: document.getElementById('choice-overload-warn'),
      choiceButtons: document.getElementById('choice-buttons'),

      endBadge: document.getElementById('end-badge'),
      endTitle: document.getElementById('end-title'),
      endSubtitle: document.getElementById('end-subtitle'),
      esRescued: document.getElementById('es-rescued'),
      esRep: document.getElementById('es-rep'),
      esRank: document.getElementById('es-rank'),
      esTime: document.getElementById('es-time'),
      endLogList: document.getElementById('end-log-list'),
      btnNextLevel: document.getElementById('btn-next-level'),
    };
  }

  _mountStaticIcons() {
    this.ui.icoPause.innerHTML = icon('pause', 15);
    this.ui.icoMode.innerHTML = icon('car', 14);
    this._lastInVehicleUI = true;
    document.getElementById('ico-battery').innerHTML = icon('battery', 14);
    document.getElementById('ico-hull').innerHTML = icon('hull', 14);
    document.getElementById('ico-health').innerHTML = icon('health', 13);
    this.ui.icoNitro.innerHTML = icon('nitro', 13);
    document.getElementById('ico-stamina').innerHTML = icon('stamina', 14);

    document.getElementById('ico-rep').innerHTML = icon('reputation', 16);
    this.ui.icoGarage.innerHTML = icon('garage', 16);
    this.ui.icoCam.innerHTML = icon('camera3p', 17);

    this.ui.icoSkillMode.innerHTML = icon('car', 12);
    this.ui.icoSkillCfg.innerHTML = icon('sliders', 11);
    this.ui.icoDoor.innerHTML = icon('doorExit', 17);
    this.ui.icoWpEnter.innerHTML = icon('doorEnter', 12);
    this.ui.icoWpRepair.innerHTML = icon('wrench', 12);
    this._lastWpRepairIco = 'wrench';
    this.ui.icoTabVeh.innerHTML = icon('car', 14);
    this.ui.icoTabFoot.innerHTML = icon('foot', 14);

    document.getElementById('ico-goal').innerHTML = icon('outpost', 13);
    document.getElementById('ico-horde').innerHTML = icon('horde', 13);

    document.getElementById('ico-start').innerHTML = icon('play', 16);
    const startSkillsIco = document.getElementById('ico-start-skills');
    if (startSkillsIco) startSkillsIco.innerHTML = icon('sliders', 15);
    document.getElementById('ico-start-garage').innerHTML = icon('garage', 16);
    const labEntryIco = document.getElementById('ico-lab-entry');
    if (labEntryIco) labEntryIco.innerHTML = icon('lab', 16);
    document.getElementById('ico-resume').innerHTML = icon('play', 16);
    const pauseSkillsIco = document.getElementById('ico-pause-skills');
    if (pauseSkillsIco) pauseSkillsIco.innerHTML = icon('sliders', 16);
    document.getElementById('ico-pause-garage').innerHTML = icon('garage', 16);
    this.ui.icoMute.innerHTML = icon('soundOn', 16);
    if (this.ui.icoIntroMute) this.ui.icoIntroMute.innerHTML = icon('soundOn', 14);
    document.getElementById('ico-pause-restart').innerHTML = icon('restart', 16);
    const pauseIntroIco = document.getElementById('ico-pause-intro');
    if (pauseIntroIco) pauseIntroIco.innerHTML = icon('play', 16);
    const nextLvlIco = document.getElementById('ico-next-level');
    if (nextLvlIco) nextLvlIco.innerHTML = icon('play', 16);
    document.getElementById('ico-restart').innerHTML = icon('restart', 16);
    document.getElementById('ico-end-garage').innerHTML = icon('garage', 16);
    document.getElementById('ico-garage-title').innerHTML = icon('garage', 20);
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.introCinematic.resize(window.innerWidth, window.innerHeight);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (this.state === 'skills') {
        if (this.skillsListeningSlot) {
          e.preventDefault();
          if (e.code === 'Escape') {
            this.skillsListeningSlot = null;
            this._showSkillsFeedback('Tuş ataması iptal edildi.', false);
            this._renderSkillsModal();
            return;
          }
          const { mode, index } = this.skillsListeningSlot;
          const res = this.skills.setSlotKey(mode, index, e.code);
          this.skillsListeningSlot = null;
          if (!res.ok) {
            this._showSkillsFeedback(res.reason || 'Bu tuş atanamaz.', true);
          } else if (res.swappedWith) {
            this._showSkillsFeedback(`[${res.label}] atandı (${res.swappedWith} ile yer değiştirildi).`, false);
          } else {
            this._showSkillsFeedback(`Slot ${index + 1} tuşu [${res.label}] olarak güncellendi.`, false);
          }
          this._renderSkillsModal();
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          this.closeSkillsModal();
        }
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this._setKey(e.code, true, e.key);

      if (this.state === 'title' && e.code === 'Enter') {
        this.startGame();
        return;
      }
      if (this.state === 'intro') {
        if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
          this.introCinematic.skip();
        } else if (e.code === 'KeyM') {
          this.toggleMute();
        }
        return;
      }
      if (this.state === 'ended' && e.code === 'KeyR') {
        this.restartGame();
        return;
      }
      if (this.state === 'garage' && (e.code === 'Escape' || e.code === 'KeyG')) {
        this.closeGarage();
        return;
      }
      if ((this.state === 'playing' || this.state === 'paused') && (e.code === 'KeyP' || e.code === 'Escape')) {
        this.togglePause();
        return;
      }
      if (this.state !== 'playing') return;

      const activeMode = this.inVehicle ? 'vehicle' : 'foot';
      const matchedSlot = this.skills.findSlotByKey(activeMode, e.code);
      if (matchedSlot) {
        if (!e.repeat && matchedSlot.def && matchedSlot.def.kind === 'press') {
          this.executeSkill(matchedSlot.skillId);
        }
        return;
      }

      if (e.code === 'KeyE') this.toggleVehicle();
      else if (e.code === 'KeyR') this.tryVehicleRepairContext();
      else if (e.code === 'KeyC') this.toggleCamera();
      else if (e.code === 'KeyG' && this.inVehicle) this.tryOpenGarageFromRoad();
      else if (e.code === 'KeyM') this.toggleMute();
      else if (e.code === 'KeyF') this.tryInteractContext();
      else if (this.inVehicle && this.cameraRig.mode === 'fp') {
        if (e.code === 'KeyV') {
          this.cameraRig.resetHeadLook();
          this.showToast('Kokpit bakışı ortalandı.', 'centerView');
        } else if (e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd') {
          const fov = this.cameraRig.adjustCockpitFov(-4);
          this.showToast(`Kokpit Bakışı Yakınlaştırıldı (${fov}°)`, 'camera1p');
        } else if (e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
          const fov = this.cameraRig.adjustCockpitFov(4);
          this.showToast(`Kokpit Bakışı Genişletildi (${fov}°)`, 'camera1p');
        }
      }
    });

    window.addEventListener('keyup', (e) => this._setKey(e.code, false, e.key));
    window.addEventListener('blur', () => this._clearInput());

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      if (this.state === 'garage' && !this.garageCockpitPreview) {
        this.garageDragging = true;
        this.garageLastPtr = { x: e.clientX, y: e.clientY };
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (this.state === 'garage') {
        if (this.garageCockpitPreview && e.target === canvas) {
          this._applyMouseHeadLook(e);
          return;
        }
        if (this.garageDragging) {
          const dx = e.clientX - this.garageLastPtr.x;
          const dy = e.clientY - this.garageLastPtr.y;
          this.garageOrbitYaw -= dx * 0.008;
          this.garageOrbitPitch = THREE.MathUtils.clamp(this.garageOrbitPitch + dy * 0.006, 0.08, 1.25);
          this.garageLastPtr = { x: e.clientX, y: e.clientY };
        }
        return;
      }

      if (this.state === 'playing' && this.inVehicle && this.cameraRig.mode === 'fp') {
        if (e.target === canvas) this._applyMouseHeadLook(e);
        else this._fpLastMouse = null;
      }
    });
    canvas.addEventListener('pointerleave', () => {
      this._fpLastMouse = null;
    });
    window.addEventListener('pointerup', () => {
      this.garageDragging = false;
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.state === 'garage' && !this.garageCockpitPreview) {
          e.preventDefault();
          this.garageOrbitDist = THREE.MathUtils.clamp(this.garageOrbitDist + e.deltaY * 0.014, 5.2, 18);
        }
      },
      { passive: false }
    );

    // 1. şahıs fare ile bakış: imleç gizlenip kilitlenir (Pointer Lock), ESC ile çıkılır
    this.fpLook = new FpMouseLook(
      canvas,
      () => this.state === 'playing' && !this.inVehicle && this.cameraRig.mode === 'fp',
      (dx, dy) => this.player.applyLookDelta(dx, dy)
    );
    canvas.addEventListener('pointermove', (e) => {
      if (this.state !== 'playing' || this.inVehicle) return;
      if (this.cameraRig.mode === 'fp') {
        this.fpLook.handleMove(e);
        return;
      }
      this._pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      this._hasPointerAim = true;
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.state !== 'playing' || this.inVehicle) return;
      this.sound.unlock();
      const hasBottle = this.skills.isSkillEquipped('foot', 'foot_bottle');
      const hasSpecial = this.skills.isSkillEquipped('foot', 'foot_special');
      if (this.cameraRig.mode === 'fp') {
        if (this.fpLook.handleDown()) return; // İlk tıklama imleci kilitler, şişe atmaz
        if (hasBottle) this.throwBottle();
        else if (hasSpecial) this.triggerFAbility();
        return;
      }
      if (!hasBottle && !hasSpecial) return;
      this._pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      this._hasPointerAim = true;
      this._updatePointerAim();
      if (hasBottle) this.throwBottle(this._aimTarget);
      else this.triggerFAbility(this._aimTarget);
    });

    document.getElementById('btn-start').addEventListener('click', () => this.startGame());
    const btnStartSkills = document.getElementById('btn-start-skills');
    if (btnStartSkills) btnStartSkills.addEventListener('click', () => this.openSkillsModal('title'));
    document.getElementById('btn-start-garage').addEventListener('click', () => this.openGarage('title'));
    if (this.ui.btnNextLevel) {
      this.ui.btnNextLevel.addEventListener('click', () => this.startNextLevel());
    }
    document.getElementById('btn-restart').addEventListener('click', () => this.restartGame());
    document.getElementById('btn-end-garage').addEventListener('click', () => this.openGarage('ended'));
    this.ui.btnPause.addEventListener('click', () => this.togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
    const btnPauseSkills = document.getElementById('btn-pause-skills');
    if (btnPauseSkills) btnPauseSkills.addEventListener('click', () => this.openSkillsModal('paused'));
    document.getElementById('btn-pause-garage').addEventListener('click', () => this.openGarage('paused'));
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.restartGame());
    const btnPauseIntro = document.getElementById('btn-pause-replay-intro');
    if (btnPauseIntro) btnPauseIntro.addEventListener('click', () => this.replayIntro());
    if (this.ui.btnIntroSkip) this.ui.btnIntroSkip.addEventListener('click', () => this.introCinematic.skip());
    if (this.ui.btnIntroMute) this.ui.btnIntroMute.addEventListener('click', () => this.toggleMute());
    this.ui.btnGarage.addEventListener('click', () => this.tryOpenGarageFromRoad());
    this.ui.btnCam.addEventListener('click', () => this.toggleCamera());
    this.ui.btnMute.addEventListener('click', () => this.toggleMute());

    // Pause AudioLab controls (Master Volume, BGM Volume, Engine Source MP3/Synth)
    if (this.ui.pauseVolMaster) {
      this.ui.pauseVolMaster.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.sound.unlock();
        this.sound.setVolume(v);
        this.ui.pauseVolMasterVal.textContent = `${Math.round(v * 100)}%`;
      });
    }
    if (this.ui.pauseVolBgm) {
      this.ui.pauseVolBgm.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.sound.unlock();
        this.sound.setBgmVolume(v);
        this.ui.pauseVolBgmVal.textContent = `${Math.round(v * 100)}%`;
      });
    }
    if (this.ui.btnEngSample && this.ui.btnEngSynth) {
      this.ui.btnEngSample.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.setEngineMode('sample');
        this._syncPauseAudioUI();
        this.showToast('Motor sesi: Gerçek MP3', 'audio');
      });
      this.ui.btnEngSynth.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.setEngineMode('synth');
        this._syncPauseAudioUI();
        this.showToast('Motor sesi: Prosedürel EV Synth', 'audio');
      });
    }
    if (this.ui.pauseTimeBtns && this.ui.pauseTimeBtns.length > 0) {
      this.ui.pauseTimeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const preset = this.timeOfDay.setPreset(btn.dataset.tod);
          if (!preset) return;
          this.levelTimePreset = preset;
          this._applyTimeLightingState(this.timeOfDay.state, 1.0);
          this._syncPauseTimeUI();
          this._updateHUD(this.inVehicle ? this.vehicle.position : this.player.position);
          this.showToast(`Günün Zamanı: ${preset.label} (${this.timeOfDay.state.clockStr})`, 'sun');
        });
      });
    }
    this.ui.btnToggleCar.addEventListener('click', () => this.toggleVehicle());
    if (this.ui.wpEnter) {
      this.ui.wpEnter.addEventListener('click', () => {
        this.sound.unlock();
        this.toggleVehicle();
      });
    }
    if (this.ui.wpRepair) {
      this.ui.wpRepair.addEventListener('click', () => {
        this.sound.unlock();
        if (!this.inVehicle && this.vehicle.isFlipped) {
          this._startCrewFlip();
        } else {
          this.tryVehicleRepairContext();
        }
      });
    }
    this.ui.btnOpenSkills.addEventListener('click', () => this.openSkillsModal('playing'));
    this.ui.btnSkillsClose.addEventListener('click', () => this.closeSkillsModal());
    this.ui.tabSkillsVehicle.addEventListener('click', () => {
      this.skillsActiveTab = 'vehicle';
      this.skillsListeningSlot = null;
      this._hideSkillsFeedback();
      this._renderSkillsModal();
    });
    this.ui.tabSkillsFoot.addEventListener('click', () => {
      this.skillsActiveTab = 'foot';
      this.skillsListeningSlot = null;
      this._hideSkillsFeedback();
      this._renderSkillsModal();
    });
    this.ui.btnSkillsPresetNum.addEventListener('click', () => {
      this.skillsListeningSlot = null;
      this.skills.applyNumericPreset(this.skillsActiveTab);
      this._showSkillsFeedback('Aktif modun 4 slotu 1-2-3-4 tuşlarına atandı.', false);
      this._renderSkillsModal();
    });
    this.ui.btnSkillsPresetRec.addEventListener('click', () => {
      this.skillsListeningSlot = null;
      this.skills.applyRecommendedPreset(this.skillsActiveTab);
      this._showSkillsFeedback('Bu mod için önerilen yetenek ve tuş düzeni yüklendi.', false);
      this._renderSkillsModal();
    });
    this.ui.btnSkillsReset.addEventListener('click', () => {
      this.skillsListeningSlot = null;
      this.skills.resetAll();
      this._showSkillsFeedback('Tüm modların yetenek ve tuş atamaları sıfırlandı.', false);
      this._renderSkillsModal();
    });

    // Garage overlay controls
    document.getElementById('btn-garage-close').addEventListener('click', () => this.closeGarage());
    this.ui.btnGarageApply.addEventListener('click', () => this.applyAndContinueFromGarage());
    this.ui.btnGarageTurntable.addEventListener('click', () => {
      this.garageTurntable = !this.garageTurntable;
      this.ui.btnGarageTurntable.classList.toggle('active', this.garageTurntable);
    });
    this.ui.btnGarageCockpit.addEventListener('click', () => {
      this.garageCockpitPreview = !this.garageCockpitPreview;
      this.ui.btnGarageCockpit.classList.toggle('active', this.garageCockpitPreview);
      this.vehicle.setDriverVisible(!this.garageCockpitPreview);
      this._fpLastMouse = null;
      if (this.garageCockpitPreview) {
        this.cameraRig.resetHeadLook();
        this.showToast('İç kabin önizleme: Oklar veya Fare ile etrafa bak!', 'camera1p');
      }
    });
    this.ui.btnGarageCopilot.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playRescue();
      const cap = this.vehicle.spec.maxSeats;
      if (this.vehicle.passengerRoster.length < cap) {
        const coats = [0xe67e22, 0x10b981, 0xec4899, 0x8b5cf6, 0x06b6d4, 0xf59e0b, 0x3b82f6];
        const hats = [0x3b82f6, 0xf1f5f9, 0xfacc15, 0x38bdf8, 0x16a34a, 0x0ea5e9, 0xd97925];
        const idx = this.vehicle.passengerRoster.length;
        this.vehicle.addPassengerVisual(coats[idx % coats.length], hats[idx % hats.length]);
        this.showToast(`Test yolcusu bindirildi (${idx + 1}/${cap}). İç kabin veya arkadan gör!`, 'seat');
      } else {
        this.vehicle.clearPassengers();
        this._restoreRealPassengersToVehicle();
        this.showToast('Test yolcuları sıfırlandı.', 'seat');
      }
    });
  }

  _applyMouseHeadLook(e) {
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

  _setKey(code, pressed, key = '') {
    if (code === 'KeyW') this.input.forward = pressed;
    if (code === 'KeyS') this.input.backward = pressed;
    if (code === 'KeyA') this.input.left = pressed;
    if (code === 'KeyD') this.input.right = pressed;

    if (code === 'ArrowUp') this.input.lookUp = pressed;
    if (code === 'ArrowDown') this.input.lookDown = pressed;
    if (code === 'ArrowLeft') this.input.lookLeft = pressed;
    if (code === 'ArrowRight') this.input.lookRight = pressed;

    // Arrow keys serve as movement ONLY when NOT in vehicle FPS cockpit
    const inVehicleFps = this.inVehicle && this.cameraRig.mode === 'fp';
    if (!inVehicleFps) {
      if (code === 'ArrowUp') this.input.forward = pressed;
      if (code === 'ArrowDown') this.input.backward = pressed;
      if (code === 'ArrowLeft') this.input.left = pressed;
      if (code === 'ArrowRight') this.input.right = pressed;
    }

    if (code === 'ShiftLeft' || code === 'ShiftRight') this.input.sprint = pressed;
    this.skills.setKeyHeld(code, pressed);
    if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') this.input.fovIn = pressed;
    if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') this.input.fovOut = pressed;
  }

  _clearInput() {
    this.input.forward = false;
    this.input.backward = false;
    this.input.left = false;
    this.input.right = false;
    this.input.lookUp = false;
    this.input.lookDown = false;
    this.input.lookLeft = false;
    this.input.lookRight = false;
    this.input.sprint = false;
    this.input.drift = false;
    this.input.fovIn = false;
    this.input.fovOut = false;
    if (this.skills) this.skills.clearHeld();
  }

  // ============================================================================
  // Mode-Aware 4-Slot Skill System, HUD Bar & Keybind Customization Modal
  // ============================================================================

  _getRepairHintText() {
    return '[R] Tamir Et';
  }

  _syncTitleKeyGrid() {
    if (!this.ui.titleKeyGrid) return;
    const vehSlots = this.skills.getSlots('vehicle');
    const footSlots = this.skills.getSlots('foot');
    const vehSummary = vehSlots
      .map((s) => `${formatKeyLabel(s.key)}:${SKILL_DEFS[s.skillId]?.label || ''}`)
      .join(' · ');
    const footSummary = footSlots
      .map((s) => `${formatKeyLabel(s.key)}:${SKILL_DEFS[s.skillId]?.label || ''}`)
      .join(' · ');

    this.ui.titleKeyGrid.innerHTML = `
      <div class="key-item"><kbd>W A S D</kbd><span>Sürüş / Yürüyüş</span></div>
      <div class="key-item"><kbd>E / R / F</kbd><span>İn-Bin / Araç Tamiri / Etkileşim</span></div>
      <div class="key-item"><kbd>ARAÇ (4)</kbd><span>${vehSummary}</span></div>
      <div class="key-item"><kbd>YAYA (4)</kbd><span>${footSummary}</span></div>
      <div class="key-item"><kbd>C / G</kbd><span>1./3. Kişi Kamera / Garaj</span></div>
      <div class="key-item"><kbd>P / M</kbd><span>Duraklat / Ses</span></div>
    `;
  }

  executeSkill(skillId) {
    if (this.state !== 'playing') return;
    const def = SKILL_DEFS[skillId];
    if (!def) return;
    const expectedMode = this.inVehicle ? 'vehicle' : 'foot';
    if (def.mode !== expectedMode) return;
    if (!this.skills.isSkillEquipped(expectedMode, skillId)) return;

    switch (skillId) {
      case 'veh_horn':
        this.triggerHorn();
        break;
      case 'veh_battery':
        this.useItem('battery');
        break;
      case 'veh_medkit':
        this.useItem('medkit');
        break;
      case 'veh_wipers': {
        const on = this.vehicle.toggleWipers();
        this.showToast(`Silecekler: ${on ? 'AÇIK' : 'KAPALI'}`, 'wiper');
        break;
      }
      case 'foot_dash':
        this.triggerAbility();
        break;
      case 'foot_bottle':
        this.throwBottle();
        break;
      case 'foot_medkit':
        this.useItem('medkit');
        break;
      case 'foot_special':
        this.triggerFAbility();
        break;
      case 'foot_firering':
        this.placeFireRing();
        break;
      case 'foot_taunt':
        this.triggerTaunt();
        break;
      case 'foot_battery':
        this.useItem('battery');
        break;
      default:
        break;
    }
  }

  _renderSkillBarStructure(force = false) {
    if (!this.ui.skillSlotsRow) return;
    const mode = this.inVehicle ? 'vehicle' : 'foot';
    if (!force && this._renderedSkillMode === mode) return;
    this._renderedSkillMode = mode;

    this.ui.skillBarPlate.classList.toggle('mode-vehicle', mode === 'vehicle');
    this.ui.skillBarPlate.classList.toggle('mode-foot', mode === 'foot');
    this.ui.icoSkillMode.innerHTML = icon(mode === 'vehicle' ? 'car' : 'foot', 12);
    this.ui.skillModeTitle.textContent = mode === 'vehicle' ? 'ARAÇ YETENEKLERİ' : 'YAYA YETENEKLERİ';

    const slots = this.skills.getSlots(mode);
    this.ui.skillSlotsRow.innerHTML = '';
    this._hudSkillCards = [];

    slots.forEach((slot, idx) => {
      const def = SKILL_DEFS[slot.skillId];
      if (!def) return;
      const keyLbl = formatKeyLabel(slot.key);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skill-card accent-${def.accent}`;
      btn.title = `${def.fullName} [${keyLbl}] — ${def.desc}`;
      btn.innerHTML = `
        <div class="skill-card-top">
          <span class="skill-keycap">${keyLbl}</span>
          <span class="skill-meta-tag"></span>
        </div>
        <span class="skill-card-ico">${icon(def.icon, 18)}</span>
        <span class="skill-card-lbl">${def.label}</span>
        <div class="skill-cd-overlay hidden"></div>
        ${slot.skillId === 'veh_nitro' ? '<div class="skill-gauge-bar"><div class="skill-gauge-fill" style="width:25%"></div></div>' : ''}
      `;

      if (def.kind === 'hold') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.sound.unlock();
          this.skills.setButtonHeld(mode, idx, true);
        });
        const release = () => this.skills.setButtonHeld(mode, idx, false);
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointerleave', release);
        btn.addEventListener('pointercancel', release);
      } else {
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.executeSkill(slot.skillId);
        });
      }

      this.ui.skillSlotsRow.appendChild(btn);
      this._hudSkillCards.push({
        mode,
        index: idx,
        skillId: slot.skillId,
        def,
        el: btn,
        metaEl: btn.querySelector('.skill-meta-tag'),
        cdEl: btn.querySelector('.skill-cd-overlay'),
        gaugeFillEl: btn.querySelector('.skill-gauge-fill'),
      });
    });
  }

  _updateSkillBarState(carDist = Infinity) {
    const mode = this.inVehicle ? 'vehicle' : 'foot';
    if (this._renderedSkillMode !== mode) {
      this._renderSkillBarStructure(true);
    }

    for (const card of this._hudSkillCards) {
      let meta = '';
      let cd = 0;
      let isActive = false;
      let isEmpty = false;
      let isOutOfRange = false;

      switch (card.skillId) {
        case 'veh_nitro': {
          const pct = Math.round(this.vehicle.nitro);
          meta = `${pct}%`;
          isActive = this.vehicle.nitroActive;
          isEmpty = !this.vehicle.nitroActive && this.vehicle.nitro < 4;
          if (card.gaugeFillEl) card.gaugeFillEl.style.width = `${pct}%`;
          break;
        }
        case 'veh_drift':
          meta = 'TUT';
          isActive = this.vehicle.isDrifting || this.skills.isSkillHeld('vehicle', 'veh_drift');
          break;
        case 'veh_horn':
          cd = this.vehicle.pulseTimer;
          meta = this.vehicle.isUpgradeActive('policeBeacon') ? 'SİREN' : '';
          break;
        case 'veh_battery':
          meta = `x${this.inventory.battery}`;
          isEmpty = this.inventory.battery <= 0;
          break;
        case 'veh_medkit':
          meta = `x${this.inventory.medkit}`;
          isEmpty = this.inventory.medkit <= 0;
          break;
        case 'veh_wipers':
          meta = this.vehicle.wipersOn ? 'AÇIK' : 'KAPALI';
          isActive = this.vehicle.wipersOn;
          break;
        case 'foot_dash':
          cd = this.player.dashCooldown;
          isActive = this.player.isDashing;
          isEmpty = this.player.staminaExhausted || this.player.stamina < PLAYER.DASH_STAMINA_COST;
          meta = isEmpty ? 'YORGUN' : '';
          break;
        case 'foot_bottle':
          cd = this.player.bottleCooldown;
          meta = `x${this.player.bottleAmmo}`;
          isEmpty = this.player.bottleAmmo <= 0;
          break;
        case 'foot_medkit':
          meta = `x${this.inventory.medkit}`;
          isEmpty = this.inventory.medkit <= 0;
          break;
        case 'foot_special':
          cd = this.player.fAbilityCooldown;
          meta = cd > 0 ? '' : 'HAZIR';
          break;
        case 'foot_firering':
          cd = this.player.fireRingCooldown;
          break;
        case 'foot_taunt':
          cd = this.player.tauntCooldown;
          isActive = this.player.tauntTimer > 0;
          break;
        case 'foot_battery':
          meta = `x${this.inventory.battery}`;
          isEmpty = this.inventory.battery <= 0;
          isOutOfRange = !isEmpty && carDist > 7.2;
          break;
        default:
          break;
      }

      card.metaEl.textContent = meta;
      card.el.classList.toggle('is-active', isActive);
      card.el.classList.toggle('is-cooldown', cd > 0);
      card.el.classList.toggle('is-empty', isEmpty);
      card.el.classList.toggle('is-out-of-range', isOutOfRange);

      if (cd > 0) {
        card.cdEl.textContent = `${cd.toFixed(1)}s`;
        card.cdEl.classList.remove('hidden');
      } else {
        card.cdEl.classList.add('hidden');
      }
    }
  }

  openSkillsModal(fromState) {
    this.sound.unlock();
    this._clearInput();
    this.skillsReturnState = fromState;
    this.skillsActiveTab = fromState === 'playing' || fromState === 'paused' ? (this.inVehicle ? 'vehicle' : 'foot') : 'vehicle';
    this.skillsListeningSlot = null;
    this._hideSkillsFeedback();

    this.state = 'skills';
    this.sound.updateEngine(0, false, false);
    if (fromState === 'playing') {
      this.sound.setBgmDuck(true);
    }

    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.skillsOverlay.classList.remove('hidden');
    this._renderSkillsModal();
  }

  closeSkillsModal() {
    this.skillsListeningSlot = null;
    this.ui.skillsOverlay.classList.add('hidden');
    const ret = this.skillsReturnState;
    if (ret === 'title') {
      this.state = 'title';
      this.ui.startOverlay.classList.remove('hidden');
    } else if (ret === 'paused') {
      this.state = 'paused';
      this.ui.pauseOverlay.classList.remove('hidden');
    } else {
      this.state = 'playing';
      this.sound.setBgmDuck(false);
    }
    this._renderSkillBarStructure(true);
  }

  _showSkillsFeedback(msg, isWarn = false) {
    if (!this.ui.skillsFeedback) return;
    this.ui.skillsFeedback.textContent = msg;
    this.ui.skillsFeedback.classList.toggle('is-warn', isWarn);
    this.ui.skillsFeedback.classList.remove('hidden');
  }

  _hideSkillsFeedback() {
    if (this.ui.skillsFeedback) this.ui.skillsFeedback.classList.add('hidden');
  }

  _renderSkillsModal() {
    const mode = this.skillsActiveTab;
    this.ui.tabSkillsVehicle.classList.toggle('active', mode === 'vehicle');
    this.ui.tabSkillsFoot.classList.toggle('active', mode === 'foot');

    this.ui.skillsModeNote.classList.toggle('is-vehicle', mode === 'vehicle');
    if (mode === 'vehicle') {
      this.ui.skillsModeNote.innerHTML =
        '<strong>Araç Modu (En Fazla 4 Yetenek):</strong> Sürüş sırasında yalnızca bu 4 yetenek aktiftir. ' +
        '<strong>Araç içindeyken araç tamir edilemez</strong> — tamir için araçtan inip aracın yanında <strong>[R]</strong> kullanmalısın.';
    } else {
      const shiftBound = this.skills.isKeyBoundInMode('foot', 'Shift');
      this.ui.skillsModeNote.innerHTML =
        '<strong>Yaya Modu (En Fazla 4 Yetenek):</strong> Araç yanına geldiğinde ekranda <strong>(E) Araca Bin</strong> ve hasar varsa <strong>(R) Tamir Et</strong> dairesi belirir. ' +
        'Vana, kazazede ve ters araç etkileşimleri <strong>[F]</strong> tuşundadır.' +
        (shiftBound ? ' <em>(Not: SHIFT şu an bir yeteneğe atandığı için yaya koşusu devre dışıdır.)</em>' : '');
    }

    const slots = this.skills.getSlots(mode);
    const pool = getPoolForMode(mode);

    this.ui.skillsSlotList.innerHTML = '';
    slots.forEach((slot, idx) => {
      const def = SKILL_DEFS[slot.skillId];
      const isListening =
        this.skillsListeningSlot &&
        this.skillsListeningSlot.mode === mode &&
        this.skillsListeningSlot.index === idx;

      const row = document.createElement('div');
      row.className = 'skill-slot-row';

      const optionsHtml = pool
        .map((id) => {
          const d = SKILL_DEFS[id];
          const selected = id === slot.skillId ? 'selected' : '';
          return `<option value="${id}" ${selected}>${d.fullName}</option>`;
        })
        .join('');

      row.innerHTML = `
        <span class="skill-slot-ico accent-${def.accent}">${icon(def.icon, 18)}</span>
        <div class="skill-slot-info">
          <div class="skill-slot-top">
            <span class="skill-slot-num">SLOT ${idx + 1}</span>
            <select class="skill-select" aria-label="Slot ${idx + 1} yeteneği">${optionsHtml}</select>
            <span class="skill-kind-pill ${def.kind === 'hold' ? 'is-hold' : ''}">
              ${def.kind === 'hold' ? 'BASILI TUT' : 'BAS'}
            </span>
          </div>
          <div class="skill-slot-desc">${def.desc}</div>
        </div>
        <button type="button" class="keybind-btn ${isListening ? 'is-listening' : ''}">
          ${isListening ? 'TUŞA BAS...' : formatKeyLabel(slot.key)}
        </button>
      `;

      const selectEl = row.querySelector('.skill-select');
      selectEl.addEventListener('change', () => {
        this.skillsListeningSlot = null;
        this.skills.setSlotSkill(mode, idx, selectEl.value);
        this._showSkillsFeedback(`Slot ${idx + 1} -> ${SKILL_DEFS[selectEl.value].fullName}`, false);
        this._renderSkillsModal();
      });

      const keyBtn = row.querySelector('.keybind-btn');
      keyBtn.addEventListener('click', () => {
        this.skillsListeningSlot = { mode, index: idx };
        this._showSkillsFeedback(`Slot ${idx + 1} için atamak istediğin tuşa bas (ESC: iptal)...`, false);
        this._renderSkillsModal();
      });

      this.ui.skillsSlotList.appendChild(row);
    });
  }

  startGame() {
    this.sound.unlock();
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    this._clearInput();
    this._clearHudFx();
    this._restoreRealPassengersToVehicle();
    this._introReturnToRun = false;
    this.state = 'intro';
    this.ui.startOverlay.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
    this.introCinematic.start();
  }

  replayIntro() {
    this.sound.unlock();
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    this._clearInput();
    this._introReturnToRun = true;
    this.state = 'intro';
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
    this.sound.updateEngine(0, false, false);
    this.introCinematic.start();
  }

  _enterGameplayFromIntro() {
    this._clearInput();
    this.state = 'playing';
    this.ui.hud.classList.remove('hidden');
    this.cameraRig.initialized = false;
    this.sound.setBgmActive(true, { ducked: false });
    this._syncPauseButton();
    this._renderSeatPips();
    this._updateHUD(this.inVehicle ? this.vehicle.position : this.player.position);

    if (!this._introReturnToRun) {
      this.vehicle.speed = 7.5;
      const lvCfg = getLevelConfig(this.level);
      const tod = this.timeOfDay.state;
      this.showToast(
        `Seviye ${this.level} başladı! (${tod.label} · ${tod.clockStr} · Sürtünme x${lvCfg.frictionMult.toFixed(2)})`,
        'car'
      );
    } else {
      this.showToast('Kaçışa devam ediliyor.', 'car');
    }
    this._introReturnToRun = false;
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this._clearInput();
      if (this.ui.boostVignette) this.ui.boostVignette.classList.remove('active');
      this.sound.updateEngine(0, false, false);
      this.sound.setBgmActive(false);
      this.ui.pauseZone.textContent = `Bölge: ${this.currentZoneName}`;
      this._renderPauseCrew();
      this._syncPauseAudioUI();
      this._syncPauseTimeUI();
      this.ui.pauseOverlay.classList.remove('hidden');
      this._syncPauseButton();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.sound.setBgmActive(true, { ducked: false });
      this.ui.pauseOverlay.classList.add('hidden');
      this._syncPauseButton();
    }
  }

  _syncPauseButton() {
    const isPaused = this.state === 'paused';
    this.ui.btnPause.classList.toggle('is-paused', isPaused);
    this.ui.icoPause.innerHTML = icon(isPaused ? 'play' : 'pause', 15);
    this.ui.pauseBtnLabel.textContent = isPaused ? 'BAŞLAT' : 'DURDUR';
  }

  _renderPauseCrew() {
    if (this.passengers.length === 0) {
      this.ui.pauseCrewBox.classList.add('hidden');
      return;
    }
    this.ui.pauseCrewBox.classList.remove('hidden');
    this.ui.pauseCrewList.innerHTML = this.passengers
      .map((p) => `<span class="crew-badge">${icon(p.roleIcon, 13)}<span>${p.name}</span></span>`)
      .join('');
  }

  _syncPauseAudioUI() {
    if (this.ui.pauseVolMaster) {
      this.ui.pauseVolMaster.value = String(this.sound.masterVolume);
      this.ui.pauseVolMasterVal.textContent = `${Math.round(this.sound.masterVolume * 100)}%`;
    }
    if (this.ui.pauseVolBgm) {
      this.ui.pauseVolBgm.value = String(this.sound.bgmVolume);
      this.ui.pauseVolBgmVal.textContent = `${Math.round(this.sound.bgmVolume * 100)}%`;
    }
    if (this.ui.btnEngSample && this.ui.btnEngSynth) {
      const isSample = this.sound.engineMode === 'sample';
      this.ui.btnEngSample.classList.toggle('active', isSample);
      this.ui.btnEngSynth.classList.toggle('active', !isSample);
    }
  }

  _syncPauseTimeUI() {
    if (!this.ui.pauseTimeBtns) return;
    const curLabel = this.timeOfDay.state.label;
    this.ui.pauseTimeBtns.forEach((btn) => {
      const p = TIME_PRESETS.find((t) => t.id === btn.dataset.tod);
      btn.classList.toggle('active', !!p && p.label === curLabel);
    });
  }

  _renderSeatPips(animateNewCount = 0) {
    const count = this.passengers.length;
    const maxSeats = this.vehicle ? this.vehicle.spec.maxSeats : VEHICLE.MAX_SEATS;
    const total = Math.max(maxSeats, count);
    const newStartIdx = animateNewCount > 0 ? Math.max(0, count - animateNewCount) : total;
    let html = '';
    for (let i = 0; i < total; i++) {
      let cls = i < count ? (i >= maxSeats ? 'seat-pip overload' : 'seat-pip filled') : 'seat-pip';
      if (i >= newStartIdx && i < count) cls += ' is-new';
      html += `<span class="${cls}"></span>`;
    }
    this.ui.seatPips.innerHTML = html;
    this.ui.valSeats.textContent = `${count}/${maxSeats}`;
  }

  _restoreRealPassengersToVehicle() {
    this.vehicle.clearPassengers();
    const encMap = new Map();
    this.survivors.encounters.forEach((e) => {
      encMap.set(e.cfg.perk, e.cfg);
    });
    this.passengers.forEach((p, idx) => {
      const cfg = encMap.get(p.perk);
      const coat = cfg ? cfg.coatColor : 0x8b5cf6;
      const hat = cfg ? cfg.hatColor : 0x38bdf8;
      this.vehicle.addPassengerVisual(idx % 2 === 0 ? coat : 0x10b981, idx % 2 === 0 ? hat : 0xfacc15);
    });
  }

  tryOpenGarageFromRoad() {
    if (this.state !== 'playing') return;
    if (Math.abs(this.vehicle.speed) > 3.2) {
      this.showToast('Garajı açmak için aracı durdur! (W bırak, S ile fren yap)', 'car');
      return;
    }
    this.vehicle.speed = 0;
    this.openGarage('playing');
  }

  openGarage(fromState) {
    this.sound.unlock();
    this._clearInput();
    if (this.ui.boostVignette) this.ui.boostVignette.classList.remove('active');
    this.garageReturnState = fromState;
    this.garageCockpitPreview = false;
    this.ui.btnGarageCockpit.classList.remove('active');
    this.ui.btnGarageTurntable.classList.toggle('active', this.garageTurntable);
    this.vehicle.setDriverVisible(true);
    this._fpLastMouse = null;

    this.state = 'garage';
    this.sound.updateEngine(0, false, false);
    if (fromState === 'playing') {
      this.sound.setBgmDuck(true);
    } else {
      this.sound.setBgmActive(false);
    }
    this.ui.startOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.endOverlay.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
    this.ui.garageOverlay.classList.remove('hidden');

    this.ui.btnGarageApply.textContent =
      fromState === 'ended'
        ? 'BU ARAÇLA YENİDEN BAŞLA'
        : fromState === 'title'
          ? 'BU ARAÇLA KAÇIŞA BAŞLA'
          : 'ONAYLA VE DEVAM ET';

    this._renderGarageUI();
  }

  closeGarage() {
    this.garageCockpitPreview = false;
    this.vehicle.setDriverVisible(this.inVehicle && this.cameraRig.mode !== 'fp');
    this._restoreRealPassengersToVehicle();
    this._renderSeatPips();
    this.ui.garageOverlay.classList.add('hidden');

    const ret = this.garageReturnState;
    this.cameraRig.initialized = false;
    if (ret === 'title') {
      this.state = 'title';
      this.ui.startOverlay.classList.remove('hidden');
    } else if (ret === 'paused') {
      this.state = 'paused';
      this.ui.hud.classList.remove('hidden');
      this.ui.pauseOverlay.classList.remove('hidden');
    } else if (ret === 'ended') {
      this.state = 'ended';
      this.ui.endOverlay.classList.remove('hidden');
    } else {
      this.state = 'playing';
      this.sound.setBgmActive(true, { ducked: false });
      this.ui.hud.classList.remove('hidden');
    }
    this._lastInVehicleUI = null;
  }

  applyAndContinueFromGarage() {
    this.garageCockpitPreview = false;
    this.ui.garageOverlay.classList.add('hidden');
    if (this.garageReturnState === 'ended') {
      this.restartGame();
      return;
    }
    if (this.garageReturnState === 'title') {
      this.startGame();
      return;
    }
    this._restoreRealPassengersToVehicle();
    this._renderSeatPips();
    this.vehicle.setDriverVisible(this.inVehicle && this.cameraRig.mode !== 'fp');
    this.cameraRig.initialized = false;
    this.state = 'playing';
    this.sound.setBgmActive(true, { ducked: false });
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this._syncPauseButton();
    this._lastInVehicleUI = null;
    this.showToast(`${this.vehicle.spec.name} yola hazır!`, 'garage');
  }

  _renderGarageUI() {
    const spec = this.vehicle.spec;
    const stats = this.vehicle.getEffectiveStats();
    this.ui.garageVehicleName.textContent = spec.name;
    this.ui.garageVehicleKicker.textContent = `${spec.kicker} · Sürükle: Döndür`;

    const pct = (val, max) => Math.min(100, Math.round((val / max) * 100));
    this.ui.garageStatsBox.innerHTML = `
      <div class="g-stat-item">
        <div class="g-stat-top"><span>HIZ</span><span>${Math.round(stats.maxSpeed * 3.1)} KM/S</span></div>
        <div class="g-stat-track"><div class="g-stat-fill" style="width:${pct(stats.maxSpeed, 35)}%;background:var(--ochre)"></div></div>
      </div>
      <div class="g-stat-item">
        <div class="g-stat-top"><span>DAYANIKLILIK</span><span>${stats.maxHull}</span></div>
        <div class="g-stat-track"><div class="g-stat-fill" style="width:${pct(stats.maxHull, 220)}%;background:var(--pine)"></div></div>
      </div>
      <div class="g-stat-item">
        <div class="g-stat-top"><span>KAPASİTE</span><span>${stats.maxSeats} KİŞİ</span></div>
        <div class="g-stat-track"><div class="g-stat-fill" style="width:${pct(stats.maxSeats, 7)}%;background:var(--teal)"></div></div>
      </div>
      <div class="g-stat-item">
        <div class="g-stat-top"><span>ARAZİ &amp; BATARYA</span><span>${stats.maxBattery} / x${stats.mudMult.toFixed(2)}</span></div>
        <div class="g-stat-track"><div class="g-stat-fill" style="width:${pct(stats.mudMult * 100, 175)}%;background:#0ea5e9"></div></div>
      </div>
    `;

    this.ui.garageModels.innerHTML = VEHICLE_MODELS.map(
      (m) => `
      <button class="g-card-btn ${m.id === this.selectedModelId ? 'active' : ''}" data-model="${m.id}">
        <div class="g-card-row">
          <span class="g-card-name">${m.name}</span>
          <span class="g-card-badge">${m.maxSeats} KİŞİ · ${Math.round(m.maxSpeed * 3.1)} KM/S</span>
        </div>
        <div class="g-card-desc">${m.desc} (Dayanıklılık: ${m.maxHull})</div>
      </button>`
    ).join('');

    this.ui.garageUpgrades.innerHTML = VEHICLE_UPGRADES.map((u) => {
      const on = !!this.selectedUpgrades[u.id];
      return `
      <button class="g-up-btn ${on ? 'active' : ''}" data-up="${u.id}">
        <span class="g-up-ico">${icon(u.icon, 15)}</span>
        <span class="g-up-body">
          <div class="g-card-name">${u.name}</div>
          <div class="g-card-desc">${u.desc}</div>
        </span>
        <span class="g-up-tag">${on ? 'TAKILI' : u.badge}</span>
      </button>`;
    }).join('');

    this.ui.garageSwatches.innerHTML = GARAGE_SWATCHES.map(
      (sw) =>
        `<button class="g-swatch ${sw.hex === this.selectedPaintHex ? 'active' : ''}" data-hex="${sw.hex}" style="background:${sw.css}" title="${sw.name}"></button>`
    ).join('');

    this.ui.garageModels.querySelectorAll('.g-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.playGarageInstall();
        this._clearDetachedParts();
        this.selectedModelId = btn.dataset.model;
        this.vehicle.setVehicleModel(this.selectedModelId, false);
        this.selectedPaintHex = this.vehicle.paintHex;
        this.vehicle.setDriverVisible(!this.garageCockpitPreview);
        this._renderSeatPips();
        this._renderGarageUI();
      });
    });

    this.ui.garageUpgrades.querySelectorAll('.g-up-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.playGarageInstall();
        const key = btn.dataset.up;
        this.selectedUpgrades[key] = !this.selectedUpgrades[key];
        this.vehicle.setUpgrades({ [key]: this.selectedUpgrades[key] });
        this.vehicle.setDriverVisible(!this.garageCockpitPreview);
        this._renderGarageUI();
      });
    });

    this.ui.garageSwatches.querySelectorAll('.g-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedPaintHex = parseInt(btn.dataset.hex, 10);
        this.vehicle.setPaintColor(this.selectedPaintHex);
        this._renderGarageUI();
      });
    });
  }

  _attachVehicleCallbacks() {
    this.vehicle.onTreeBreak = (tree, broke) => {
      this.sound.playTreeCrash();
      this.sound.playCarCrash(0.82);
      this.particles.spawnWoodSplinters(new THREE.Vector3(tree.x, tree.initialY + 1.0, tree.z), 14);
      this.cameraRig.shake(0.36, 0.2);
      this.spawnComicPopup(new THREE.Vector3(tree.x, tree.initialY + 2.0, tree.z), 'ÇATIR!', '#e8c47a');
      if (broke) this._handleVehicleBreakdown();
    };
  }

  _rebuildLevelWorld({ level, seed, keepProgress = false }) {
    this.level = Math.max(1, Math.floor(level));
    this.levelSeed = seed !== undefined ? seed : Math.floor(Math.random() * 0x7fffffff);

    if (this.bridge) this.bridge.dispose();
    disposeWorld(this.scene, this.world);
    this.world = buildWorld(this.scene, { level: this.level, seed: this.levelSeed });
    this.bridge = new RiverAndBridge(this.scene, this.world.colliders);

    const prevInv = keepProgress ? { ...this.inventory } : { battery: 1, scrap: 1, medkit: 1 };
    const prevRep = keepProgress ? this.reputation : 50;
    const prevHealth = keepProgress ? Math.min(PLAYER.MAX_HEALTH, Math.max(45, this.player.health + 35)) : PLAYER.MAX_HEALTH;
    const prevHullRatio = keepProgress ? Math.min(1, Math.max(0.55, this.vehicle.hull / this.vehicle.maxHull + 0.35)) : 1;
    const prevBatRatio = keepProgress ? Math.min(1, Math.max(0.65, this.vehicle.battery / this.vehicle.maxBattery + 0.45)) : 1;
    const prevNitro = keepProgress ? Math.max(35, this.vehicle.nitro) : 25;

    this.scene.remove(this.vehicle.group);
    this.vehicle = new EscapeVehicle(this.scene, null, {
      modelId: this.selectedModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
    });
    this.vehicle.setPose(getRoadCenterX(WORLD.START_Z), WORLD.START_Z, getRoadYaw(WORLD.START_Z));
    this.vehicle.hull = Math.round(this.vehicle.maxHull * prevHullRatio);
    this.vehicle.battery = Math.round(this.vehicle.maxBattery * prevBatRatio);
    this.vehicle.nitro = prevNitro;
    this._attachVehicleCallbacks();

    this.player.resetState();
    this.player.health = prevHealth;
    this.player.hideInVehicle();
    this.bottles.clearAll();
    this.fireRings.clearAll();
    this._spawnOutpostFireRing();
    this.tireTracks.clear();

    this.survivors.spawnAll(true);
    this.zombies.spawnValleyZombies(this.world.colliders, {
      level: this.level,
      seed: (this.levelSeed ^ 0x517cc1b7) >>> 0,
    });
    this._mountShoutCallouts();

    this._clearDetachedParts();
    this._clearFlipHelpers();
    this._clearHudFx();
    if (this.ui.zombieTagLayer) this.ui.zombieTagLayer.innerHTML = '';
    this._zombieTagPool = [];
    this._partStripHash = '';
    if (this.ui.partDamageStrip) {
      this.ui.partDamageStrip.innerHTML = '';
      this.ui.partDamageStrip.classList.add('hidden');
    }

    this.inVehicle = true;
    this.doorAnim = null;
    this.repairAnim = null;
    this.footstepTimer = 0;
    this.activeEncounter = null;
    this.hordeZ = HORDE.START_Z;
    this.runTime = 0;
    this.zombieVoiceTimer = 1.8;
    this.waterfallMistTimer = 0;
    this._propWarnCooldown = 0;
    this.currentZoneId = ZONES[0].id;
    this.levelTimePreset = pickLevelTimeOfDay(this.level, this.levelSeed, this.levelTimePreset ? this.levelTimePreset.id : null);
    this.timeOfDay.setTime01(this.levelTimePreset.t);
    this._applyTimeLightingState(this.timeOfDay.state, 1.0);
    this.currentZoneName = ZONES[0].name;
    this.reputation = prevRep;
    this.passengers = [];
    this.perks.clear();
    this.inventory = prevInv;
    this.decisionLog = [];
    this.cameraRig.initialized = false;

    this.ui.endOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.choiceModal.classList.add('hidden');
    this.ui.garageOverlay.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.state = 'playing';
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(true, { ducked: false });
    this._lastInVehicleUI = null;
    this._syncPauseButton();
    this._renderSeatPips();
  }

  restartGame() {
    this.sound.unlock();
    this._clearInput();
    this._rebuildLevelWorld({
      level: 1,
      seed: Math.floor(Math.random() * 0x7fffffff),
      keepProgress: false,
    });
    this.showToast(`Yeni rastgele vadi (Seviye 1 · ${this.vehicle.spec.name}) hazır!`, 'restart');
  }

  startNextLevel() {
    this.sound.unlock();
    this._clearInput();
    const nextLv = this.level + 1;
    this._rebuildLevelWorld({
      level: nextLv,
      seed: Math.floor(Math.random() * 0x7fffffff),
      keepProgress: true,
    });
    const lvCfg = getLevelConfig(nextLv);
    const tod = this.timeOfDay.state;
    this.showToast(
      `Seviye ${nextLv} başladı! ${tod.label} (${tod.clockStr}) · Sürtünme x${lvCfg.frictionMult.toFixed(2)}`,
      'outpost'
    );
  }
  toggleCamera() {
    const mode = this.cameraRig.toggleMode();
    this.vehicle.setDriverVisible(this.inVehicle && mode !== 'fp');
    this.ui.icoCam.innerHTML = icon(mode === 'top3p' ? 'camera3p' : 'camera1p', 17);
    this.ui.camLabel.textContent = mode === 'top3p' ? '3. KİŞİ' : '1. KİŞİ';
    this.showToast(mode === 'top3p' ? '3. Kişi vadi kamerası' : '1. Kişi kokpit bakışı', mode === 'top3p' ? 'camera3p' : 'camera1p');
    if (mode === 'fp' && !this.inVehicle && this.fpLook.supported) {
      this.showToast('Fareyle bakmak için ekrana tıkla (ESC: imleci serbest bırak).', 'camera1p');
    }
    this.fpLook.sync();
  }

  toggleMute() {
    this.sound.setMuted(!this.sound.muted);
    this.ui.icoMute.innerHTML = icon(this.sound.muted ? 'soundOff' : 'soundOn', 16);
    this.ui.muteLabel.textContent = this.sound.muted ? 'SES: KAPALI' : 'SES: AÇIK';
    if (this.ui.icoIntroMute) {
      this.ui.icoIntroMute.innerHTML = icon(this.sound.muted ? 'soundOff' : 'soundOn', 14);
    }
    if (this.ui.introMuteLabel) {
      this.ui.introMuteLabel.textContent = this.sound.muted ? 'KAPALI' : 'SES';
    }
  }

  toggleVehicle() {
    if (this.state !== 'playing' || this.doorAnim || this.repairAnim || this.vehicle.flipAnim) return;

    if (this.inVehicle) {
      this.vehicle.speed *= 0.2;
      const exitPos = this.vehicle.getExitPosition(this.world.colliders);
      if (this.vehicle.isFlipped) {
        // Quick safe step-out when vehicle is upside down
        this.player.spawnAt(exitPos, this.vehicle.yaw);
        this.player.group.visible = true;
        this.vehicle.setDriverVisible(false);
        this.vehicle.setHandsVisible(false);
        this.inVehicle = false;
        this.sound.playDoorToggle(false);
        this.showToast('Ters araçtan çıktın! Yanında [F] veya [V] ile ekibinle çevir.', 'flip');
        return;
      }
      const poses = this.vehicle.getDoorEntryPoses();
      this.player.spawnAt(poses.thresholdEye.clone().setY(exitPos.y), this.vehicle.yaw);
      this.player.group.visible = this.cameraRig.mode !== 'fp';
      this.vehicle.setDriverVisible(false);
      this.vehicle.setHandsVisible(false);
      this.sound.playDoorToggle(false);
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
      if (this.vehicle.isFlipped) {
        if (dist <= PLAYER.ENTER_EXIT_RADIUS + 1.5) {
          this.showToast('Araç ters dönmüş! Önce [F] veya [V] ile tekerleklerine çevir.', 'flip');
        } else {
          this.showToast(`Ters dönen araç ${Math.round(dist)}m uzakta.`, 'flip');
        }
        return;
      }
      if (this.vehicle.broken) {
        if (dist <= PLAYER.ENTER_EXIT_RADIUS + 1.5) {
          this.showToast(`Araç arızalı! [F] ile bijon tamiri yap veya ${this._getRepairHintText()} kullan.`, 'scrap');
        } else {
          this.showToast(`Arızalı araç ${Math.round(dist)}m uzakta. Yaya devam edebilir veya dönüp tamir edebilirsin.`, 'horde');
        }
        return;
      }
      if (dist <= PLAYER.ENTER_EXIT_RADIUS) {
        if (this.carryingPart) {
          this.showToast(`Elinde ${this.carryingPart.label} var! Önce [F] ile araca tak.`, 'wrench');
          return;
        }
        const poses = this.vehicle.getDoorEntryPoses();
        this.sound.playDoorToggle(true);
        this.doorAnim = {
          type: 'enter',
          t: 0,
          duration: 0.68,
          startPos: this.player.position.clone(),
          endPos: poses.thresholdEye.clone().setY(this.vehicle.position.y),
          poses,
        };
      } else {
        this.showToast(`Araca binmek için biraz daha yaklaş (${Math.round(dist)}m).`, 'car');
      }
    }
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
    const floorY = getTerrainHeight(dropPos.x, dropPos.z);
    const pos = new THREE.Vector3(dropPos.x, floorY + 0.65, dropPos.z);
    holder.position.copy(pos);
    this.scene.add(holder);

    const label = VEHICLE_PART_META[partKey] || partKey;
    this.detachedParts.push({
      partKey,
      label,
      holder,
      mesh,
      pos,
      vel: new THREE.Vector3((Math.random() - 0.5) * 7.2, 4.6 + Math.random() * 2.2, (Math.random() - 0.5) * 7.2),
      rotVel: (Math.random() - 0.5) * 7,
    });
    this.spawnComicPopup(pos, `${label.toUpperCase()} KOPTU!`, '#f28b7c');
    this.showToast(`${label} koptu! Araçtan inip [F] ile alıp takabilirsin.`, 'horde');
  }

  _clearDetachedParts() {
    if (this.detachedParts) {
      this.detachedParts.forEach((dp) => this.scene.remove(dp.holder));
      this.detachedParts = [];
    }
    if (this.carryingPart && this.player) {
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
        if (st && st.hp < 75) {
          this.showToast(`${VEHICLE_PART_META[h.key] || h.key} hasar aldı (%${Math.round(st.hp)}).`, 'scrap');
        }
      }
    });
    if (res.broke) {
      this._handleVehicleBreakdown();
    }
  }

  _createCrewFlipHelper(coatColor, hatColor) {
    const parts = createSurvivorMeshParts(coatColor, hatColor, 0.96, 'peek');
    const g = parts.group;
    // Rotate arms forward (+Z is forward for survivor mesh parts) in pushing stance
    parts.armL.rotation.z = 0;
    parts.armR.rotation.z = 0;
    parts.armL.rotation.x = -1.35;
    parts.armR.rotation.x = -1.35;
    g.userData = { armL: parts.armL, armR: parts.armR };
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
      this.showToast('Aracı çevirmek için önce [E] ile araçtan in!', 'doorExit');
      return false;
    }
    if (!this.vehicle.isFlipped && Math.abs(this.vehicle.rollAngle) < 0.4) return false;
    const carDist = Math.hypot(
      this.player.position.x - this.vehicle.position.x,
      this.player.position.z - this.vehicle.position.z
    );
    if (carDist > 5.8) {
      this.showToast('Aracı çevirmek için yanına yaklaş.', 'flip');
      return true;
    }
    if (this.vehicle.flipAnim) return true;

    const crewCount = 1 + this.passengers.length;
    this.vehicle.flipUpright(crewCount);

    const dx = this.vehicle.position.x - this.player.position.x;
    const dz = this.vehicle.position.z - this.player.position.z;
    this.player.yaw = Math.atan2(-dx, -dz);
    this.player.group.rotation.y = this.player.yaw;
    this._clearFlipHelpers();
    this.player.setPushAnim(true);

    const encMap = new Map();
    this.survivors.encounters.forEach((e) => encMap.set(e.cfg.perk, e.cfg));
    const cosY = Math.cos(this.vehicle.yaw);
    const sinY = Math.sin(this.vehicle.yaw);

    this.passengers.forEach((p, i) => {
      const cfg = encMap.get(p.perk);
      const coat = cfg ? cfg.coatColor : 0x10b981;
      const hat = cfg ? cfg.hatColor : 0xfacc15;
      const helper = this._createCrewFlipHelper(coat, hat);
      const side = i % 2 === 0 ? -1 : 1;
      const lx = side * (this.vehicle.halfW + 0.85);
      const lz = -0.9 + Math.floor(i / 2) * 1.15;
      const hx = this.vehicle.position.x + lx * cosY + lz * sinY;
      const hz = this.vehicle.position.z - lx * sinY + lz * cosY;
      const hy = getTerrainHeight(hx, hz);
      helper.position.set(hx, hy, hz);
      // Survivor mesh faces +Z locally, so atan2(dx, dz) points face directly toward vehicle
      helper.rotation.y = Math.atan2(this.vehicle.position.x - hx, this.vehicle.position.z - hz);
      this.scene.add(helper);
      this.flipHelpers.push(helper);
    });

    this.showToast(
      this.passengers.length > 0
        ? `Araç çevriliyor (${crewCount} kişi birlikte itiyor)...`
        : 'Araç tek başına çevriliyor (yolcu ekibiyle daha hızlı olur)...',
      'flip'
    );
    return true;
  }

  _tryVehiclePartInteraction(allowAttachedRepair = true) {
    if (this.inVehicle || this.doorAnim || this.repairAnim || this.vehicle.flipAnim) return false;
    const carDist = Math.hypot(
      this.player.position.x - this.vehicle.position.x,
      this.player.position.z - this.vehicle.position.z
    );

    // 1. Carrying a fallen part & near vehicle -> kneel & attach with bijon anahtarı!
    if (this.carryingPart && carDist <= 5.6) {
      const dx = this.vehicle.position.x - this.player.position.x;
      const dz = this.vehicle.position.z - this.player.position.z;
      this.player.yaw = Math.atan2(-dx, -dz);
      this.repairAnim = {
        partKey: this.carryingPart.partKey,
        fromCarry: true,
        t: 0,
        duration: 1.3,
        sparkTimer: 0,
      };
      this.player.setCarriedPart(null);
      this.player.setRepairAnim(true);
      this.sound.playGarageInstall();
      this.showToast(`${this.carryingPart.label} takılıyor ve bijon anahtarıyla sıkılıyor...`, 'wrench');
      return true;
    }

    // 2. Pick up nearby fallen part on the ground
    if (!this.carryingPart && this.detachedParts.length > 0) {
      let bestIdx = -1;
      let bestD = 3.6;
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
        this.sound.playPickup();
        this.showToast(`${dp.label} alındı! Aracın yanına götürüp [F] ile tak.`, 'wrench');
        return true;
      }
    }

    // 3. Flipped vehicle -> crew-assisted rollover flip
    if (carDist <= 5.8 && this.vehicle.isFlipped) {
      return this._startCrewFlip();
    }

    // 4. Kneeling lug-wrench repair of damaged attached part when standing right beside vehicle
    if (allowAttachedRepair && carDist <= 5.4) {
      const worstAttached = this.vehicle.getMostDamagedAttachedPart();
      if (worstAttached) {
        const dx = this.vehicle.position.x - this.player.position.x;
        const dz = this.vehicle.position.z - this.player.position.z;
        this.player.yaw = Math.atan2(-dx, -dz);
        this.repairAnim = {
          partKey: worstAttached.key,
          fromCarry: false,
          t: 0,
          duration: 1.45,
          sparkTimer: 0,
        };
        this.player.setRepairAnim(true);
        this.sound.playGarageInstall();
        this.showToast(`${VEHICLE_PART_META[worstAttached.key] || 'Parça'} bijon anahtarıyla tamir ediliyor...`, 'wrench');
        return true;
      }
      if (this.detachedParts.length > 0) {
        this.showToast(`Kopan ${this.detachedParts[0].label} yerde! Gidip [F] ile alıp getir.`, 'horde');
        return true;
      }
      const missingFallback = this.vehicle.getFirstDetachedPart();
      if (missingFallback) {
        this.repairAnim = {
          partKey: missingFallback.key,
          fromCarry: false,
          t: 0,
          duration: 1.55,
          sparkTimer: 0,
        };
        this.player.setRepairAnim(true);
        this.sound.playGarageInstall();
        this.showToast(`${VEHICLE_PART_META[missingFallback.key] || 'Parça'} yeniden takılıyor...`, 'wrench');
        return true;
      }
    }
    return false;
  }

  _handleVehicleBreakdown() {
    this.sound.playNegativeChoice();
    this.cameraRig.shake(0.65, 0.35);

    const hoodPos = this.vehicle.getHoodWorldPosition();
    for (let i = 0; i < 4; i++) {
      this.particles.spawnSmoke(hoodPos, true);
    }

    if (this.inVehicle) {
      const exitPos = this.vehicle.getExitPosition(this.world.colliders);
      this.player.spawnAt(exitPos, this.vehicle.yaw);
      this.vehicle.setDriverVisible(false);
      this.inVehicle = false;
    }

    this.spawnComicPopup(this.vehicle.position, 'ARAÇ BOZULDU!', '#f28b7c');
    this.showToast(`Pickup bozuldu! Yaya devam et veya aracın yanında ${this._getRepairHintText()} kullan.`, 'horde');
  }

  triggerHorn() {
    if (this.state !== 'playing' || !this.inVehicle) return;
    if (this.vehicle.pulseTimer > 0) return;
    this.vehicle.pulseTimer = 0.45;
    const hasBeacon = this.vehicle.isUpgradeActive('policeBeacon');
    this.sound.playCarHorn(hasBeacon);
    this.spawnComicPopup(this.vehicle.position, hasBeacon ? 'VİU-BİİP!' : 'BİP-BİİP!', '#f5c056');
  }

  triggerAbility() {
    if (this.state !== 'playing') return;
    if (this.inVehicle) {
      this.triggerHorn();
      return;
    }
    const res = this.player.triggerDash(this.input, this.cameraRig.mode);
    if (!res.ok) {
      if (res.reason === 'no_stamina') {
        this.showToast(`Kaçınma için yeterli stamina yok (%${PLAYER.DASH_STAMINA_COST}).`, 'stamina');
      }
      return;
    }
    this.sound.playDash();
    this.particles.spawnDust(this.player.position, 4, 0xe2e8f0);
    this.spawnComicPopup(this.player.position, 'KAÇINMA!', '#7ae6de');
  }

  triggerFAbility(targetPos = null) {
    if (this.state !== 'playing' || this.inVehicle) return;
    if (!this.player.consumeFAbilityCooldown(PLAYER.F_ABILITY_COOLDOWN)) {
      this.showToast(`Özel atış beklemede (${this.player.fAbilityCooldown.toFixed(1)}s).`, 'target');
      return;
    }
    const aim =
      targetPos ||
      (this._hasPointerAim && this.cameraRig.mode !== 'fp'
        ? this._aimTarget
        : new THREE.Vector3(
            this.player.position.x - Math.sin(this.player.yaw) * 10.5,
            this.player.position.y,
            this.player.position.z - Math.cos(this.player.yaw) * 10.5
          ));
    this.player.throwAnimTimer = 0.26;
    this.sound.playBottleThrow();
    this.bottles.throwBottle(this.player.position, aim);
  }

  _spawnOutpostFireRing() {
    if (!this.world || !this.world.goalPos || !this.fireRings) return;
    const gateZ = this.world.militaryBase ? this.world.militaryBase.gateZ + 4 : this.world.goalPos.z + 10;
    this.fireRings.createRing({
      x: this.world.goalPos.x,
      z: gateZ,
      radius: FIRE_RING.RADIUS + 2.5,
      permanent: true,
      isMapZone: true,
    });
  }

  triggerTaunt() {
    if (this.state !== 'playing' || this.inVehicle) return;
    if (!this.player.triggerTaunt()) return;
    this.sound.playTaunt();
    this.particles.spawnSonicRing(this.player.position, PLAYER.TAUNT_RADIUS, 0xf97316);
    const lured = this.zombies.applyTaunt(
      this.player.position,
      PLAYER.TAUNT_RADIUS,
      ZOMBIE_AI.TAUNT_AGGRO_DURATION
    );
    this.spawnComicPopup(this.player.position, lured > 0 ? `TAUNT x${lured}!` : 'HEY!', '#f97316', lured > 0 ? 'is-combo' : '');
    if (lured > 0) {
      this._pulseSkillTarget('foot_taunt', `x${lured} ÇEKİLDİ`, 'hull');
    }
  }

  _updatePointerAim() {
    const canAimThrow =
      this.skills.isSkillEquipped('foot', 'foot_bottle') ||
      this.skills.isSkillEquipped('foot', 'foot_special');
    if (this.inVehicle || !this._hasPointerAim || this.cameraRig.mode === 'fp' || !canAimThrow) {
      this.player.setAimWorldPos(null);
      this.bottles.updateAimReticle(null, false, false);
      return;
    }
    this._aimPlane.constant = -this.player.position.y;
    this._raycaster.setFromCamera(this._pointerNdc, this.camera);
    const hit = new THREE.Vector3();
    if (!this._raycaster.ray.intersectPlane(this._aimPlane, hit)) {
      this.bottles.updateAimReticle(null, false, false);
      return;
    }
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
    if (targetZ) {
      this._aimTarget.set(targetZ.pos.x, targetZ.pos.y, targetZ.pos.z);
    } else {
      this._aimTarget.copy(clamped);
    }
    this.bottles.updateAimReticle(this._aimTarget, !!targetZ, true, this.player.position);
  }

  throwBottle(targetPos = null) {
    if (this.state !== 'playing' || this.inVehicle) return;
    if (this.player.bottleCooldown > 0) return;
    if (this.player.bottleAmmo <= 0) {
      this.showToast('Şişe kalmadı.', 'bottle');
      return;
    }
    const aim =
      targetPos ||
      (this._hasPointerAim && this.cameraRig.mode !== 'fp'
        ? this._aimTarget
        : new THREE.Vector3(
            this.player.position.x - Math.sin(this.player.yaw) * 10.5,
            this.player.position.y,
            this.player.position.z - Math.cos(this.player.yaw) * 10.5
          ));
    if (!this.player.consumeBottle(false)) return;
    this.sound.playBottleThrow();
    this.bottles.throwBottle(this.player.position, aim);
  }

  placeFireRing() {
    if (this.state !== 'playing' || this.inVehicle) return;
    if (!this.player.consumeFireRingCooldown()) {
      this.showToast(`Ateş çemberi beklemede (${this.player.fireRingCooldown.toFixed(1)}s).`, 'fire');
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
    this.zombies.repulseFromFireZone(ring);
    this.sound.playFireIgnite();
    this.particles.spawnSonicRing(this.player.position, FIRE_RING.RADIUS, 0xf97316);
    this.spawnComicPopup(this.player.position, 'ATEŞ ÇEMBERİ!', '#fb923c', 'is-combo');
    this._pulseSkillTarget('foot_firering', 'GÜVENLİ ALAN', 'hull');
  }

  useItem(type) {
    if (this.state !== 'playing') return;
    if (this.inventory[type] <= 0) {
      this.showToast('Bu malzemeden kalmadı.', 'horde');
      return;
    }

    if (type === 'battery') {
      if (!this.inVehicle) {
        const dCar = Math.hypot(
          this.player.position.x - this.vehicle.position.x,
          this.player.position.z - this.vehicle.position.z
        );
        if (dCar > 7.2) {
          this.showToast('Bataryayı şarj etmek için pickup\'ın yanına yaklaş.', 'battery');
          return;
        }
      }
      if (this.vehicle.battery >= this.vehicle.maxBattery - 1) {
        this.showToast('Batarya zaten dolu.', 'battery');
        return;
      }
      this.inventory.battery--;
      this.vehicle.battery = Math.min(this.vehicle.maxBattery, this.vehicle.battery + 45);
      this.sound.playUseItem();
      this.particles.spawnBurst(this.vehicle.position, 0x38f2ff, 8);
      this.spawnComicPopup(this.vehicle.position, '+45% ŞARJ', '#7ae6de', 'is-combo');
      this._pulseMeter('battery', '+45%');
    } else if (type === 'scrap') {
      if (this.inVehicle) {
        this.showToast('Araç içindeyken araç tamir edilemez! Önce [E] ile araçtan in.', 'doorExit');
        return;
      }
      const dCar = Math.hypot(
        this.player.position.x - this.vehicle.position.x,
        this.player.position.z - this.vehicle.position.z
      );
      if (dCar > 7.2) {
        this.showToast('Aracı tamir etmek için pickup\'ın yanına yaklaş.', 'scrap');
        return;
      }
      const hasDamagedPart = !!this.vehicle.getMostDamagedAttachedPart() || !!this.vehicle.getFirstDetachedPart();
      if (this.vehicle.hull >= this.vehicle.maxHull - 1 && !hasDamagedPart) {
        this.showToast('Araç gövdesi ve tüm parçalar zaten sağlam.', 'hull');
        return;
      }
      const wasBroken = this.vehicle.broken;
      this.inventory.scrap--;
      this.vehicle.repair(45);
      const worstPart = this.vehicle.getMostDamagedAttachedPart() || this.vehicle.getFirstDetachedPart();
      if (worstPart) {
        this.vehicle.repairPart(worstPart.key, 100);
        // Remove matching ground part if emergency kit replaced it
        const dpIdx = this.detachedParts.findIndex((dp) => dp.partKey === worstPart.key);
        if (dpIdx !== -1) {
          this.scene.remove(this.detachedParts[dpIdx].holder);
          this.detachedParts.splice(dpIdx, 1);
        }
      }
      if (wasBroken) {
        this.vehicle.resetAllParts();
        this._clearDetachedParts();
      }
      this.sound.playUseItem();
      this.particles.spawnBurst(this.vehicle.position, 0xfbbf24, 8);
      this.spawnComicPopup(this.vehicle.position, wasBroken ? 'ONARILDI!' : '+45% TAMİR', '#f5c056', wasBroken ? 'is-big' : 'is-combo');
      this._pulseMeter('hull', wasBroken ? 'ONARILDI!' : '+45');
      if (wasBroken) {
        this.showToast('Araç tekrar çalışır durumda! [E] ile binebilirsin.', 'car');
      }
    } else if (type === 'medkit') {
      if (this.player.health >= 99) {
        this.showToast('Canın zaten tam.', 'health');
        return;
      }
      this.inventory.medkit--;
      this.player.health = Math.min(PLAYER.MAX_HEALTH, this.player.health + 45);
      this.player.stamina = PLAYER.MAX_STAMINA;
      this.sound.playUseItem();
      const pos = this.inVehicle ? this.vehicle.position : this.player.position;
      this.particles.spawnBurst(pos, 0x4ade80, 8);
      this.spawnComicPopup(pos, '+45 CAN', '#a7de63', 'is-combo');
      this._pulseMeter('health', '+45 CAN');
    }
  }

  _findNearbyEVStation(pos) {
    if (!this.world.evStations) return null;
    for (const st of this.world.evStations) {
      if (st.used) continue;
      const dist = Math.hypot(pos.x - st.x, pos.z - st.z);
      if (dist <= st.interactRadius) return st;
    }
    return null;
  }

  _findNearbyGasStation(pos) {
    if (!this.world.gasStations) return null;
    for (const gs of this.world.gasStations) {
      if (gs.used) continue;
      const dist = Math.hypot(pos.x - gs.x, pos.z - gs.z);
      if (dist <= gs.interactRadius) return gs;
    }
    return null;
  }

  tryVehicleRepairContext() {
    if (this.state !== 'playing') return;
    if (this.inVehicle) {
      this.showToast('Araç içindeyken araç tamir edilemez! Önce [E] ile inip [R] ile tamir et.', 'doorExit');
      return;
    }
    if (this.doorAnim || this.repairAnim || this.vehicle.flipAnim) return;

    const carDist = Math.hypot(
      this.player.position.x - this.vehicle.position.x,
      this.player.position.z - this.vehicle.position.z
    );

    // 1. Carrying a fallen part near vehicle OR standing over a fallen part on ground -> pick up / attach
    if (this._tryVehiclePartInteraction(false)) return;

    // 2. Near the vehicle -> use Tamir Kiti if available, otherwise free lug-wrench repair
    if (carDist <= 7.2) {
      const needsRepair =
        this.vehicle.broken ||
        this.vehicle.hull < this.vehicle.maxHull - 1 ||
        !!this.vehicle.getMostDamagedAttachedPart() ||
        !!this.vehicle.getFirstDetachedPart();

      if (!needsRepair) {
        this.showToast('Araç gövdesi ve tüm parçalar zaten sağlam.', 'hull');
        return;
      }

      if (this.inventory.scrap > 0) {
        this.useItem('scrap');
        return;
      }

      if (carDist <= 5.6 && this._tryVehiclePartInteraction(true)) {
        return;
      }

      if (carDist > 5.6) {
        this.showToast('Bijon tamiri için araca biraz daha yaklaş.', 'wrench');
      } else {
        this.showToast('Tamir Kiti kalmadı ve tamir edilecek parça yok.', 'scrap');
      }
      return;
    }

    this.showToast('Aracı tamir etmek için aracın yanına yaklaş.', 'wrench');
  }

  tryInteractContext() {
    // 1. River drawbridge valve interaction (on foot)
    if (!this.inVehicle && this.bridge.isPlayerNearValve(this.player.position)) {
      const started = this.bridge.startLowering(() => {
        this.showToast('Köprü yerine oturdu! Artık karşı kıyıya geçebilirsin.', 'car');
        this.spawnComicPopup(this.bridge.valvePos, 'KÖPRÜ AÇIK!', '#4ade80');
      });
      if (started) {
        this.sound.playValveTurn();
        this.sound.playBridgeLower();
        this.cameraRig.shake(0.28, 0.25);
        this.spawnComicPopup(this.bridge.valvePos, 'KÖPRÜ İNİYOR!', '#38f2ff');
        this.showToast('Vana çevrildi! Asma köprü nehir üstüne iniyor...', 'outpost');
      }
      return;
    }

    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;

    // 2. Roadside EV Charging Station quick-charge
    const evStation = this._findNearbyEVStation(focusPos);
    if (evStation) {
      if (this.vehicle.battery >= this.vehicle.maxBattery - 1) {
        this.showToast('Araç bataryası zaten dolu.', 'battery');
        return;
      }
      evStation.used = true;
      if (evStation.neonMat) {
        evStation.neonMat.color.setHex(0x4b5563);
        evStation.neonMat.emissive.setHex(0x1f2937);
        evStation.neonMat.emissiveIntensity = 0.2;
      }
      this.vehicle.battery = Math.min(this.vehicle.maxBattery, this.vehicle.battery + evStation.chargeAmount);
      this.sound.playUseItem();
      const fxPos = new THREE.Vector3(evStation.x, evStation.y + 1.4, evStation.z);
      this.particles.spawnBurst(fxPos, 0x38f2ff, 12);
      this.spawnComicPopup(fxPos, `+${evStation.chargeAmount}% HIZLI ŞARJ`, '#38f2ff', 'is-big');
      this._flyWorldGainToHud(fxPos, this.ui.batteryRow, {
        color: '#38f2ff',
        glow: 'rgba(56,242,255,0.85)',
        count: 3,
        onArrive: () => this._pulseMeter('battery', `+${evStation.chargeAmount}%`),
      });
      this.showToast(`EV Dolum İstasyonu: Batarya +%${evStation.chargeAmount} şarj edildi!`, 'battery');
      return;
    }

    // 2b. Classic Gas Station salvage (+1 Tamir Kiti, +35% Nitro & +25% Batarya)
    const gasStation = this._findNearbyGasStation(focusPos);
    if (gasStation) {
      gasStation.used = true;
      if (gasStation.neonMat) {
        gasStation.neonMat.color.setHex(0x4b5563);
        gasStation.neonMat.emissive.setHex(0x1f2937);
        gasStation.neonMat.emissiveIntensity = 0.2;
      }
      this.inventory.scrap += 1;
      this.vehicle.addNitro(35);
      this.vehicle.battery = Math.min(this.vehicle.maxBattery, this.vehicle.battery + 25);
      this.sound.playPickup();
      const fxPos = new THREE.Vector3(gasStation.x, gasStation.y + 1.5, gasStation.z);
      this.particles.spawnBurst(fxPos, 0xfacc15, 12);
      this.spawnComicPopup(fxPos, '+1 TAMİR · +35 NİTRO', '#facc15');
      this.showToast('Benzinlikten yakıt katkısı ve tamir kiti toplandı!', 'scrap');
      return;
    }
    if (!this.inVehicle && this._tryVehiclePartInteraction(false)) return;

    // 4. Survivor shelter encounter interaction
    const enc = this.survivors.findNearbyEncounter(focusPos, 17);
    if (enc) {
      this.openEncounterChoice(enc);
      return;
    }

    // 5. On-foot lug-wrench repair of damaged attached vehicle parts
    if (!this.inVehicle && this._tryVehiclePartInteraction(true)) return;
  }

  _resolveEncounterVoiceGender(enc) {
    const g = enc && enc.cfg ? enc.cfg.voiceGender : 'male';
    if (g === 'both') {
      enc._twinsToggle = (enc._twinsToggle || 0) + 1;
      return enc._twinsToggle % 2 === 1 ? 'female' : 'male';
    }
    return g === 'female' ? 'female' : 'male';
  }

  openEncounterChoice(enc) {
    if (this.state !== 'playing' || enc.resolved) return;
    this.state = 'choice';
    this.activeEncounter = enc;
    this.vehicle.speed *= 0.25;
    this.sound.setBgmDuck(true);
    this.sound.playAlert();
    if (this.elapsedTime - (enc._lastHelpVoiceAt ?? -999) >= 4.5) {
      if (this.sound.playSurvivorHelp(this._resolveEncounterVoiceGender(enc), { volumeScale: 0.95, force: true })) {
        enc._lastHelpVoiceAt = this.elapsedTime;
      }
    }

    const cfg = enc.cfg;
    const maxSeats = this.vehicle.spec.maxSeats;
    const currentSeats = this.passengers.length;
    const willOverload = currentSeats + cfg.seatsNeeded > maxSeats;

    this.ui.choiceAvatar.innerHTML = icon(cfg.roleIcon, 28);
    this.ui.choiceTitle.textContent = `${cfg.name} — ${cfg.role}`;
    this.ui.choicePerk.textContent = `Ekip Bonusu: ${cfg.perkLabel}`;
    this.ui.choiceSeatsBadge.textContent = `Koltuk ${currentSeats}/${maxSeats}`;
    this.ui.choiceStory.textContent = `“${cfg.story}”`;
    this.ui.choiceOverloadWarn.classList.toggle('hidden', !willOverload);
    this.ui.choiceButtons.innerHTML = '';
    cfg.choices.forEach((choice) => {
      const btn = document.createElement('button');
      btn.className = `choice-opt tone-${choice.tone}`;

      let missingText = '';
      if (choice.requires) {
        if (choice.requires.batteryCells && this.inventory.battery < choice.requires.batteryCells) {
          missingText = 'Yetersiz Enerji Hücresi';
        }
        if (choice.requires.scrap && this.inventory.scrap < choice.requires.scrap) {
          missingText = 'Yetersiz Tamir Kiti';
        }
        if (choice.requires.medkits && this.inventory.medkit < choice.requires.medkits) {
          missingText = 'Yetersiz Medkit';
        }
      }

      if (missingText) btn.disabled = true;

      let summary = choice.summary;
      if (choice.effects.rescue && willOverload) {
        summary += ' / Aşırı yük (-hız)';
      }
      if (missingText) {
        summary = missingText;
      }

      btn.innerHTML = `
        <div>
          <div class="opt-title">${choice.label}</div>
          <div class="opt-sub">${summary}</div>
        </div>
        <span class="opt-badge">${choice.badge}</span>
      `;
      btn.addEventListener('click', () => this.applyEncounterChoice(enc, choice));
      this.ui.choiceButtons.appendChild(btn);
    });

    this.ui.choiceModal.classList.remove('hidden');
  }

  applyEncounterChoice(enc, choice) {
    const fx = choice.effects;
    const cfg = enc.cfg;

    if (fx.batteryCells) this.inventory.battery = Math.max(0, this.inventory.battery + fx.batteryCells);
    if (fx.scrap) this.inventory.scrap = Math.max(0, this.inventory.scrap + fx.scrap);
    if (fx.medkits) this.inventory.medkit = Math.max(0, this.inventory.medkit + fx.medkits);
    if (fx.hull) this.vehicle.repair(fx.hull);
    if (fx.battery) this.vehicle.battery = Math.min(this.vehicle.maxBattery, this.vehicle.battery + fx.battery);
    if (fx.health) this.player.health = Math.min(PLAYER.MAX_HEALTH, this.player.health + fx.health);
    if (fx.rep) this.reputation = Math.max(0, this.reputation + fx.rep);

    if (fx.pulse) {
      this.particles.spawnSonicRing(enc.pos, 18, 0x38f2ff);
      this.zombies.applyRepulseWave(enc.pos, 18, 17);
    }

    if (fx.rescue) {
      for (let i = 0; i < cfg.seatsNeeded; i++) {
        this.passengers.push({
          name: cfg.seatsNeeded === 2 ? (i === 0 ? 'Can' : 'Ece') : cfg.name.split(' ')[0],
          roleIcon: cfg.roleIcon,
          perk: cfg.perk,
        });
        this.vehicle.addPassengerVisual(
          i === 0 ? cfg.coatColor : 0x8b5cf6,
          i === 0 ? cfg.hatColor : 0x38bdf8
        );
      }
      this.perks.add(cfg.perk);
      this.sound.playRescue();
      this.particles.spawnBurst(this.vehicle.position, 0x4ade80, 10);
      this.spawnComicPopup(enc.pos, `+${fx.rep} İTİBAR`, '#a7de63');
      this.showToast(`${cfg.name} ekibe katıldı: ${cfg.perkLabel}`, cfg.roleIcon);
      this.decisionLog.push(`${cfg.name} kurtarıldı (+${fx.rep} İtibar).`);
    } else if (fx.rep > 0) {
      this.sound.playPickup();
      this.spawnComicPopup(enc.pos, `+${fx.rep} İTİBAR`, '#f5c056');
      this.showToast(`${cfg.name} ile anlaşıldı.`, cfg.roleIcon);
      this.decisionLog.push(`${cfg.name}: ${choice.label} (+${fx.rep} İtibar).`);
    } else {
      this.sound.playNegativeChoice();
      this.spawnComicPopup(enc.pos, `${fx.rep} İTİBAR`, '#f28b7c');
      this.showToast(`${cfg.name} geride bırakıldı (${fx.rep} İtibar).`, 'horde');
      this.decisionLog.push(`${cfg.name} geride bırakıldı (${fx.rep} İtibar).`);
    }

    this.survivors.resolveEncounter(enc, !!fx.rescue);
    this._renderSeatPips(fx.rescue ? cfg.seatsNeeded : 0);

    this.activeEncounter = null;
    this.ui.choiceModal.classList.add('hidden');
    this.sound.stopSurvivorHelp();
    this.sound.setBgmDuck(false);
    this.state = 'playing';

    if (fx.rep) {
      if (fx.rep > 0) {
        this._flyWorldGainToHud(enc.pos, this.ui.repPlate, {
          color: '#a7de63',
          glow: 'rgba(167,222,99,0.8)',
          count: Math.min(3, Math.max(1, Math.round(fx.rep / 12))),
          onArrive: () => this._pulseReputation(fx.rep),
        });
      } else {
        this._pulseReputation(fx.rep);
      }
    }
    if (fx.hull > 0) this._pulseMeter('hull', `+${fx.hull}`);
    if (fx.battery > 0) this._pulseMeter('battery', `+${fx.battery}%`);
    if (fx.health > 0) this._pulseMeter('health', `+${fx.health} CAN`);
    if (fx.batteryCells > 0) this._pulseSkillTarget(['veh_battery', 'foot_battery'], `+${fx.batteryCells} ENERJİ`, 'battery');
    if (fx.scrap > 0) this._pulseSkillTarget('foot_repair', `+${fx.scrap} TAMİR`, 'hull');
    if (fx.medkits > 0) this._pulseSkillTarget(['veh_medkit', 'foot_medkit'], `+${fx.medkits} MEDKİT`, 'health');
  }

  _mountShoutCallouts() {
    this.ui.calloutLayer.innerHTML = '';
    this.calloutEls = this.survivors.encounters.map((enc) => {
      const el = document.createElement('div');
      el.className = 'shout-bubble hidden';
      el.innerHTML = `${icon(enc.cfg.roleIcon, 13)}<span>${enc.cfg.shoutText}</span>`;
      this.ui.calloutLayer.appendChild(el);
      return el;
    });
  }

  _updatePartDamageStrip() {
    if (!this.ui.partDamageStrip) return;
    const damaged = this.vehicle.getAllPartStatus().filter((p) => p.hp < 95);
    const hash = damaged.map((p) => `${p.key}:${Math.round(p.hp)}`).join('|');
    if (hash === this._partStripHash) return;
    this._partStripHash = hash;

    if (damaged.length === 0) {
      this.ui.partDamageStrip.classList.add('hidden');
      this.ui.partDamageStrip.innerHTML = '';
      return;
    }
    this.ui.partDamageStrip.classList.remove('hidden');
    this.ui.partDamageStrip.innerHTML = damaged
      .slice(0, 4)
      .map((p) => {
        const lbl = VEHICLE_PART_META[p.key] || p.key;
        const det = p.hp <= 0;
        return `<span class="part-chip ${det ? 'is-detached' : ''}">${lbl} ${det ? 'KOPTU' : `%${Math.round(p.hp)}`}</span>`;
      })
      .join('');
  }

  _updateZombieStateTags(focusPos) {
    if (!this.ui.zombieTagLayer) return;
    const show = this.state === 'playing' && !this.inVehicle;
    let used = 0;

    if (show) {
      for (const z of this.zombies.zombies) {
        if (z.state === 'dead' || z.state === 'ko' || z.state === 'idle' || z.state === 'chase') continue;
        const d = Math.hypot(z.pos.x - focusPos.x, z.pos.z - focusPos.z);
        if (d > 26) continue;

        let text = '';
        let cls = '';
        if (z.state === 'search') {
          text = '? ARIYOR';
          cls = 'tag-search';
        } else if (z.state === 'investigate') {
          text = 'SES';
          cls = 'tag-investigate';
        } else if (z.state === 'stunned') {
          text = 'STUN';
          cls = 'tag-stunned';
        } else if (z.state === 'howl') {
          text = 'ULUMA!';
          cls = 'tag-howl';
        }
        if (!text) continue;

        const proj = z.pos.clone().add(new THREE.Vector3(0, 2.25 * (z.variant?.scale || 1), 0)).project(this.camera);
        if (proj.z > 1 || Math.abs(proj.x) > 1.02 || Math.abs(proj.y) > 1.02) continue;

        let el = this._zombieTagPool[used];
        if (!el) {
          el = document.createElement('div');
          this.ui.zombieTagLayer.appendChild(el);
          this._zombieTagPool.push(el);
        }
        el.className = `zombie-state-tag ${cls}`;
        el.textContent = text;
        el.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
        el.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight}px`;
        el.style.display = 'block';
        used++;
        if (used >= 12) break;
      }
    }

    for (let i = used; i < this._zombieTagPool.length; i++) {
      this._zombieTagPool[i].style.display = 'none';
    }
  }

  _updateShoutCallouts(focusPos) {
    if (!this.calloutEls) return;
    const active = this.state === 'playing';
    for (let i = 0; i < this.survivors.encounters.length; i++) {
      const enc = this.survivors.encounters[i];
      const el = this.calloutEls[i];
      if (!active || enc.resolved) {
        el.classList.add('hidden');
        continue;
      }
      const dist = Math.hypot(focusPos.x - enc.pos.x, focusPos.z - enc.pos.z);
      if (dist > 52) {
        el.classList.add('hidden');
        continue;
      }
      if (dist <= 44 && this.elapsedTime - (enc._lastHelpVoiceAt ?? -999) >= 12.0) {
        const volScale = THREE.MathUtils.clamp(1.18 - dist / 48, 0.35, 1.0);
        if (this.sound.playSurvivorHelp(this._resolveEncounterVoiceGender(enc), { volumeScale: volScale })) {
          enc._lastHelpVoiceAt = this.elapsedTime;
        }
      }
      const proj = enc.calloutPos.clone().project(this.camera);
      if (proj.z > 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
        el.classList.add('hidden');
        continue;
      }
      const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;
      const bob = Math.sin(this.elapsedTime * 4.5 + i) * 3;
      el.style.left = `${x}px`;
      el.style.top = `${y + bob}px`;
      el.style.opacity = `${THREE.MathUtils.clamp(1.25 - dist / 52, 0.35, 1)}`;
      el.classList.remove('hidden');
    }
  }

  showToast(msg, icoName = null) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = icoName ? `${icon(icoName, 14)}<span>${msg}</span>` : `<span>${msg}</span>`;
    this.ui.toastBox.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  spawnComicPopup(worldPos, text, color = '#f3ece0', variant = '') {
    const proj = worldPos.clone().add(new THREE.Vector3(0, 2.4, 0)).project(this.camera);
    if (proj.z > 1) return;
    const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;

    const el = document.createElement('div');
    el.className = variant ? `comic-pop ${variant}` : 'comic-pop';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    this.ui.popupLayer.appendChild(el);
    setTimeout(() => el.remove(), variant === 'is-big' ? 1200 : variant === 'is-combo' ? 1050 : 920);
  }

  // ============================================================================
  // Kinetic HUD Gain Feedback (Flying Tokens, Delta Chips, Meter & Combo Pulses)
  // ============================================================================

  _clearHudFx() {
    if (this.ui.hudFxLayer) this.ui.hudFxLayer.innerHTML = '';
    this._activeFlyTokens = 0;
    this._wasNitroFull = false;
    this._lastComboNitroGain = 0;
    this._lastStealthState = '';
    if (this.ui.boostVignette) this.ui.boostVignette.classList.remove('active');
    if (this.ui.nitroRow) this.ui.nitroRow.classList.remove('is-nitro-full', 'is-gain-flash');
    if (this.ui.nitroReadyTag) this.ui.nitroReadyTag.classList.add('hidden');
  }

  _restartClassAnim(el, className, durationMs = 440) {
    if (!el) return;
    const prev = this._pulseTimers.get(el);
    if (prev) clearTimeout(prev);
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
    const tid = setTimeout(() => {
      el.classList.remove(className);
      this._pulseTimers.delete(el);
    }, durationMs);
    this._pulseTimers.set(el, tid);
  }

  _findSkillCardEl(skillIds) {
    if (!this._hudSkillCards || this._hudSkillCards.length === 0) return this.ui.skillBarPlate || null;
    const ids = Array.isArray(skillIds) ? skillIds : [skillIds];
    for (const id of ids) {
      const card = this._hudSkillCards.find((c) => c.skillId === id);
      if (card && card.el) return card.el;
    }
    return this.ui.skillBarPlate || null;
  }

  _spawnHudDelta(targetEl, text, tone = 'nitro', offsetX = 0, offsetY = -4) {
    if (!this.ui.hudFxLayer || !targetEl || !text) return;
    const rect = targetEl.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) return;

    const chip = document.createElement('div');
    chip.className = `hud-delta-chip tone-${tone}`;
    chip.textContent = text;
    chip.style.left = `${rect.left + rect.width * 0.5 + offsetX}px`;
    chip.style.top = `${rect.top + rect.height * 0.5 + offsetY}px`;
    this.ui.hudFxLayer.appendChild(chip);
    setTimeout(() => chip.remove(), 980);
  }

  _pulseMeter(kind, deltaText = null) {
    const cfgMap = {
      nitro: { row: this.ui.nitroRow, ring: '#38f2ff', tone: 'nitro' },
      battery: { row: this.ui.batteryRow, ring: '#27948d', tone: 'battery' },
      hull: { row: this.ui.hullRow, ring: '#e08d22', tone: 'hull' },
      health: { row: this.ui.healthRow, ring: '#6d982e', tone: 'health' },
    };
    const cfg = cfgMap[kind];
    if (!cfg || !cfg.row) return;
    cfg.row.style.setProperty('--gain-ring', cfg.ring);
    this._restartClassAnim(cfg.row, 'is-gain-flash', 460);
    if (deltaText) {
      const rect = cfg.row.getBoundingClientRect();
      this._spawnHudDelta(cfg.row, deltaText, cfg.tone, rect.width * 0.42, -2);
    }
  }

  _pulseSkillTarget(skillIds, deltaText = null, tone = 'hull') {
    const el = this._findSkillCardEl(skillIds);
    if (!el) return;
    if (el.classList.contains('skill-card')) {
      this._restartClassAnim(el, 'is-gain-pop', 440);
    }
    if (deltaText) {
      this._spawnHudDelta(el, deltaText, tone, 0, -24);
    }
  }

  _pulseReputation(delta) {
    if (!delta || !this.ui.repPlate) return;
    const isGain = delta > 0;
    this.ui.repPlate.classList.remove('is-gain-pop', 'is-loss-pop');
    this._restartClassAnim(this.ui.repPlate, isGain ? 'is-gain-pop' : 'is-loss-pop', 500);
    this._spawnHudDelta(
      this.ui.repPlate,
      `${isGain ? '+' : ''}${delta} İTİBAR`,
      isGain ? 'rep' : 'loss',
      0,
      26
    );
  }

  _pulseComboPill(combo, nitroGain) {
    if (!this.ui.comboPill) return;
    this._lastComboNitroGain = nitroGain;
    this.ui.comboPill.classList.remove('hidden');
    this.ui.comboCount.textContent = combo >= 5 ? `x${combo} SÜPER!` : `x${combo} COMBO`;
    if (this.ui.comboGain) {
      this.ui.comboGain.textContent = `+${nitroGain}% NİTRO`;
    }
    this.ui.comboPill.classList.toggle('tier-3', combo >= 3 && combo < 5);
    this.ui.comboPill.classList.toggle('tier-max', combo >= 5);
    this._restartClassAnim(this.ui.comboPill, 'is-bump', 360);
  }

  _flyWorldGainToHud(worldPos, targetEl, { color = '#38f2ff', glow = 'rgba(56,242,255,0.75)', count = 1, onArrive = null } = {}) {
    if (!this.ui.hudFxLayer || !targetEl) {
      if (onArrive) onArrive();
      return;
    }
    const rect = targetEl.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) {
      if (onArrive) onArrive();
      return;
    }

    let startX = window.innerWidth * 0.5;
    let startY = window.innerHeight * 0.55;
    if (worldPos) {
      const proj = worldPos.clone().add(new THREE.Vector3(0, 1.5, 0)).project(this.camera);
      if (proj.z <= 1) {
        startX = THREE.MathUtils.clamp((proj.x * 0.5 + 0.5) * window.innerWidth, 24, window.innerWidth - 24);
        startY = THREE.MathUtils.clamp((-proj.y * 0.5 + 0.5) * window.innerHeight, 24, window.innerHeight - 24);
      }
    }

    const endX = rect.left + rect.width * 0.5;
    const endY = rect.top + rect.height * 0.5;
    const budget = Math.max(0, 16 - this._activeFlyTokens);
    const spawnCount = Math.min(count, budget);

    if (spawnCount <= 0 || typeof document.createElement('div').animate !== 'function') {
      if (onArrive) onArrive();
      return;
    }

    let arrived = false;
    for (let i = 0; i < spawnCount; i++) {
      this._activeFlyTokens++;
      const tok = document.createElement('div');
      tok.className = 'hud-fly-token is-diamond';
      tok.style.setProperty('--tok-color', color);
      tok.style.setProperty('--tok-glow', glow);
      this.ui.hudFxLayer.appendChild(tok);

      const jitterX = (Math.random() - 0.5) * 34;
      const jitterY = (Math.random() - 0.5) * 26;
      const sx = startX + jitterX;
      const sy = startY + jitterY;
      const ctrlX = (sx + endX) * 0.5 + (endX < sx ? -55 : 55) + (Math.random() - 0.5) * 40;
      const ctrlY = Math.min(sy, endY) - 48 - Math.random() * 42;

      const frames = [];
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const omt = 1 - t;
        const px = omt * omt * sx + 2 * omt * t * ctrlX + t * t * endX;
        const py = omt * omt * sy + 2 * omt * t * ctrlY + t * t * endY;
        const sc = t < 0.25 ? 0.65 + t * 2.2 : 1.2 - t * 0.55;
        const rot = 45 + t * 180;
        const op = t > 0.88 ? Math.max(0.25, (1 - t) / 0.12) : 1;
        frames.push({
          transform: `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) scale(${sc.toFixed(2)}) rotate(${rot.toFixed(0)}deg)`,
          opacity: op,
        });
      }

      const anim = tok.animate(frames, {
        duration: 340 + i * 55,
        delay: i * 38,
        easing: 'cubic-bezier(0.2, 0.85, 0.35, 1)',
        fill: 'forwards',
      });
      anim.onfinish = () => {
        tok.remove();
        this._activeFlyTokens = Math.max(0, this._activeFlyTokens - 1);
        if (!arrived) {
          arrived = true;
          if (onArrive) onArrive();
        }
      };
    }
  }

  endGame(won, reason) {
    this.state = 'ended';
    this._clearHudFx();
    this.sound.updateEngine(0, false, false);
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    if (won) {
      this.sound.playVictory();
      if (this.perks.has('guardian')) this.reputation += 15;
    } else {
      this.sound.playNegativeChoice();
    }

    let rank = 'Yalnız Kurt';
    if (this.reputation >= 135 && this.passengers.length >= 4) rank = 'Vadi Efsanesi';
    else if (this.reputation >= 95 && this.passengers.length >= 2) rank = 'Vadi Kahramanı';
    else if (this.reputation >= 60) rank = 'Dengeli Lider';
    else if (this.reputation < 35) rank = 'Soğukkanlı Kaçak';

    this.ui.endBadge.textContent = won ? `SEVİYE ${this.level} TAMAMLANDI` : `SEVİYE ${this.level} · KAÇIŞ KESİLDİ`;
    this.ui.endTitle.textContent = won ? "Askeri Üs'e Ulaştın" : 'Sürü Seni Durdurdu';
    this.ui.endSubtitle.textContent = reason;

    if (this.ui.btnNextLevel) {
      this.ui.btnNextLevel.classList.toggle('hidden', !won);
      const span = this.ui.btnNextLevel.querySelector('span:last-child');
      if (span) span.textContent = `SONRAKİ SEVİYE (SEVİYE ${this.level + 1})`;
    }

    this.ui.esRescued.textContent = `${this.passengers.length}`;
    this.ui.esRep.textContent = `${this.reputation}`;
    this.ui.esRank.textContent = rank;

    const mins = Math.floor(this.runTime / 60);
    const secs = Math.floor(this.runTime % 60);
    this.ui.esTime.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    this.ui.endLogList.innerHTML =
      this.decisionLog.length > 0
        ? this.decisionLog.map((item) => `<li>${item}</li>`).join('')
        : '<li>Yolda kimseyle durmadan doğrudan devam ettin.</li>';

    this.ui.hud.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.endOverlay.classList.remove('hidden');
  }

  _applyTimeLightingState(tod, blendRate = 1.0) {
    this.skyColor.lerp(tod.skyColor, blendRate);
    this.fogColor.lerp(tod.fogColor, blendRate);
    this.scene.background.copy(this.skyColor);
    this.scene.fog.color.copy(this.fogColor);
    this.scene.fog.near = tod.fogNear;
    this.scene.fog.far = tod.fogFar;
    this.hemiLight.color.copy(tod.hemiSky);
    this.hemiLight.groundColor.copy(tod.hemiGround);
    this.hemiLight.intensity = tod.hemiIntensity;
    this.sunLight.color.copy(tod.sunColor);
    this.sunLight.intensity = tod.sunIntensity;
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.08, 1.2, tod.darkness * 0.85);
    if (this.vehicle) this.vehicle.setEnvironmentTime(tod.darkness, tod.solarEfficiency, this.inVehicle);
    if (this.player) this.player.setEnvironmentTime(tod.darkness);
  }

  _updateZoneAtmosphere(dt, z) {
    const zone = ZONES.find((zn) => z <= zn.fromZ && z > zn.toZ) || ZONES[ZONES.length - 1];
    if (zone.id !== this.currentZoneId) {
      this.currentZoneId = zone.id;
      this.currentZoneName = zone.name;
      this.showToast(`Yeni Bölge: ${zone.name} — ${zone.subtitle}`, 'ranger');
    }
    const tod = this.timeOfDay.update(dt);
    const zoneTint = zone.id === 'horde-pass' ? (1 - tod.darkness * 0.72) * 0.22 : 0;
    const targetSky = tod.skyColor.clone();
    const targetFog = tod.fogColor.clone();
    if (zoneTint > 0.01) {
      targetSky.lerp(new THREE.Color(zone.skyColor), zoneTint);
      targetFog.lerp(new THREE.Color(zone.fogColor), zoneTint);
    }
    const rate = Math.min(1, dt * 3.0);
    this.skyColor.lerp(targetSky, rate);
    this.fogColor.lerp(targetFog, rate);
    this.scene.background.copy(this.skyColor);
    this.scene.fog.color.copy(this.fogColor);
    this.scene.fog.near = tod.fogNear;
    this.scene.fog.far = tod.fogFar;
    this.hemiLight.color.copy(tod.hemiSky);
    this.hemiLight.groundColor.copy(tod.hemiGround);
    this.hemiLight.intensity = tod.hemiIntensity;
    this.sunLight.color.copy(tod.sunColor);
    this.sunLight.intensity = tod.sunIntensity;
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.08, 1.2, tod.darkness * 0.85);
    this.vehicle.setEnvironmentTime(tod.darkness, tod.solarEfficiency, this.inVehicle && !this.doorAnim);
    this.player.setEnvironmentTime(tod.darkness);
    return zone;
  }

  _projectWorldPrompt(worldPos, offsetX = 0, offsetY = 0) {
    const proj = worldPos.clone().project(this.camera);
    const padX = 72;
    const padTop = 84;
    const padBot = 140;
    if (proj.z > 1) {
      return {
        x: THREE.MathUtils.clamp(window.innerWidth * 0.5 + offsetX, padX, window.innerWidth - padX),
        y: window.innerHeight - padBot + offsetY,
      };
    }
    const rawX = (proj.x * 0.5 + 0.5) * window.innerWidth + offsetX;
    const rawY = (-proj.y * 0.5 + 0.5) * window.innerHeight + offsetY;
    return {
      x: THREE.MathUtils.clamp(rawX, padX, window.innerWidth - padX),
      y: THREE.MathUtils.clamp(rawY, padTop, window.innerHeight - padBot),
    };
  }

  _hideWorldPrompts() {
    if (this.ui.wpEnter) this.ui.wpEnter.classList.add('hidden');
    if (this.ui.wpRepair) this.ui.wpRepair.classList.add('hidden');
  }

  _updateWorldPrompts() {
    if (!this.ui.wpEnter || !this.ui.wpRepair) return;
    if (this.state !== 'playing' || this.inVehicle || this.doorAnim) {
      this._hideWorldPrompts();
      return;
    }

    const carDist = Math.hypot(
      this.player.position.x - this.vehicle.position.x,
      this.player.position.z - this.vehicle.position.z
    );
    const nearPart = !this.carryingPart
      ? this.detachedParts.find(
          (dp) => Math.hypot(this.player.position.x - dp.pos.x, this.player.position.z - dp.pos.z) < 3.6
        )
      : null;

    // 1. Fallen detached part on ground -> circular [R] PARÇAYI AL right over the part
    if (nearPart && !this.repairAnim && !this.vehicle.flipAnim) {
      this.ui.wpEnter.classList.add('hidden');
      const pt = this._projectWorldPrompt(new THREE.Vector3(nearPart.pos.x, nearPart.pos.y + 0.95, nearPart.pos.z));
      this.ui.wpRepair.className = 'world-circle-prompt wp-repair';
      this.ui.wpRepair.style.left = `${pt.x}px`;
      this.ui.wpRepair.style.top = `${pt.y}px`;
      this.ui.wpRepairKey.textContent = 'R';
      if (this._lastWpRepairIco !== 'wrench') {
        this._lastWpRepairIco = 'wrench';
        this.ui.icoWpRepair.innerHTML = icon('wrench', 12);
      }
      this.ui.wpRepairLabel.textContent = `${nearPart.label.toUpperCase()} AL`;
      this.ui.wpRepairRing.style.strokeDashoffset = '163.36';
      return;
    }

    const canEnter =
      !this.vehicle.isFlipped &&
      !this.vehicle.broken &&
      !this.carryingPart &&
      !this.repairAnim &&
      !this.vehicle.flipAnim &&
      carDist <= PLAYER.ENTER_EXIT_RADIUS;

    const hasDamagedPart = !!this.vehicle.getMostDamagedAttachedPart() || !!this.vehicle.getFirstDetachedPart();
    const needsRepair = this.vehicle.broken || this.vehicle.hull < this.vehicle.maxHull - 1 || hasDamagedPart;
    const canFlip = (this.vehicle.isFlipped || !!this.vehicle.flipAnim) && carDist <= 5.8;
    const canRepair =
      !canFlip &&
      (!!this.repairAnim ||
        (!!this.carryingPart && carDist <= 5.6) ||
        (needsRepair && ((this.inventory.scrap > 0 && carDist <= 7.2) || (hasDamagedPart && carDist <= 5.6))));

    if (!canEnter && !canRepair && !canFlip) {
      this._hideWorldPrompts();
      return;
    }

    const carAnchor = new THREE.Vector3(this.vehicle.position.x, this.vehicle.position.y + 1.9, this.vehicle.position.z);
    const split = canEnter && (canRepair || canFlip);

    if (canEnter) {
      const pt = this._projectWorldPrompt(carAnchor, split ? -58 : 0, 0);
      this.ui.wpEnter.classList.remove('hidden');
      this.ui.wpEnter.style.left = `${pt.x}px`;
      this.ui.wpEnter.style.top = `${pt.y}px`;
      this.ui.wpEnterLabel.textContent = 'ARACA BİN';
    } else {
      this.ui.wpEnter.classList.add('hidden');
    }

    if (canRepair || canFlip) {
      const pt = this._projectWorldPrompt(carAnchor, split ? 58 : 0, 0);
      this.ui.wpRepair.style.left = `${pt.x}px`;
      this.ui.wpRepair.style.top = `${pt.y}px`;

      let cls = 'world-circle-prompt wp-repair';
      let keyTxt = 'R';
      let icoName = 'wrench';
      let lbl = 'TAMİR ET';
      let progress = 0;

      if (this.repairAnim) {
        progress = THREE.MathUtils.clamp(this.repairAnim.t / this.repairAnim.duration, 0, 1);
        cls = 'world-circle-prompt wp-repair is-working';
        lbl = `TAMİR %${Math.round(progress * 100)}`;
      } else if (canFlip) {
        cls = this.vehicle.flipAnim ? 'world-circle-prompt wp-flip is-working' : 'world-circle-prompt wp-flip';
        keyTxt = 'F';
        icoName = 'flip';
        lbl = this.vehicle.flipAnim ? 'ÇEVRİLİYOR...' : `ARACI ÇEVİR (${1 + this.passengers.length})`;
        if (this.vehicle.flipAnim && this.vehicle.flipAnim.duration > 0) {
          progress = THREE.MathUtils.clamp(this.vehicle.flipAnim.t / this.vehicle.flipAnim.duration, 0, 1);
        }
      } else if (this.carryingPart) {
        lbl = `${this.carryingPart.label.toUpperCase()} TAK`;
      } else if (this.inventory.scrap > 0) {
        icoName = 'scrap';
        lbl = `TAMİR KİTİ (x${this.inventory.scrap})`;
      } else {
        lbl = 'BİJON TAMİR';
      }

      this.ui.wpRepair.className = cls;
      this.ui.wpRepairKey.textContent = keyTxt;
      if (this._lastWpRepairIco !== icoName) {
        this._lastWpRepairIco = icoName;
        this.ui.icoWpRepair.innerHTML = icon(icoName, 12);
      }
      this.ui.wpRepairLabel.textContent = lbl;
      this.ui.wpRepairRing.style.strokeDashoffset = (163.36 * (1 - progress)).toFixed(1);
    } else {
      this.ui.wpRepair.classList.add('hidden');
    }
  }

  _updateHUD(focusPos) {
    const shortCarName = this.vehicle.spec.name.split(' ')[0];
    if (this._lastInVehicleUI !== this.inVehicle) {
      this._lastInVehicleUI = this.inVehicle;
      this.ui.icoMode.innerHTML = icon(this.inVehicle ? 'car' : 'foot', 14);
      this.ui.icoMode.classList.toggle('is-foot', !this.inVehicle);
      this.ui.icoDoor.innerHTML = icon(this.inVehicle ? 'doorExit' : 'doorEnter', 17);
      this.ui.carToggleLabel.textContent = this.inVehicle ? 'İN' : 'BİN';
      this.ui.btnToggleCar.classList.toggle('is-foot', !this.inVehicle);
      this.ui.btnToggleCar.classList.toggle('hidden', !this.inVehicle);
      this.skills.clearHeld();
      this._renderSkillBarStructure(true);
    }
    this.ui.modeLabel.textContent = this.inVehicle ? shortCarName : 'YAYA';

    const kmh = this.inVehicle
      ? Math.round(Math.abs(this.vehicle.speed) * 3.1)
      : Math.round(this.player.currentSpeed * 2.1);
    this.ui.speedReadout.textContent = `${kmh} KM/S`;

    const batPct = Math.round((this.vehicle.battery / this.vehicle.maxBattery) * 100);
    const hullPct = Math.round((this.vehicle.hull / this.vehicle.maxHull) * 100);
    const nitPct = Math.round(this.vehicle.nitro);
    const hpPct = Math.round(this.player.health);
    const stamPct = Math.round(this.player.stamina);

    this.ui.barBattery.style.width = `${batPct}%`;
    this.ui.valBattery.textContent = `${Math.round(this.vehicle.battery)}`;
    this.ui.barHull.style.width = `${hullPct}%`;
    this.ui.barHull.className = `meter-fill ${this.vehicle.broken ? 'f-alert' : 'f-ochre'}`;
    this.ui.valHull.textContent = this.vehicle.broken ? 'BOZUK' : `${Math.round(this.vehicle.hull)}`;
    this.ui.valHull.classList.toggle('is-broken', this.vehicle.broken);
    this.ui.barHealth.style.width = `${hpPct}%`;
    this.ui.valHealth.textContent = `${hpPct}`;
    this.ui.barNitro.style.width = `${nitPct}%`;
    this.ui.barNitro.classList.toggle('active', this.vehicle.nitroActive);
    this.ui.valNitro.textContent = `${nitPct}`;
    if (this.ui.nitroRow) {
      this.ui.nitroRow.classList.toggle('hidden', !this.inVehicle);
    }
    const nitroFull = this.inVehicle && nitPct >= 99;
    if (nitroFull && !this._wasNitroFull) {
      this._pulseMeter('nitro', 'NİTRO DOLU!');
    }
    this._wasNitroFull = nitroFull;
    if (this.ui.nitroRow) {
      this.ui.nitroRow.classList.toggle('is-nitro-full', nitroFull && !this.vehicle.nitroActive);
    }
    if (this.ui.nitroReadyTag) {
      const showReady = nitroFull && !this.vehicle.nitroActive;
      this.ui.nitroReadyTag.classList.toggle('hidden', !showReady);
      if (showReady) {
        const keyLbl = this.skills.getSkillKeyLabel('vehicle', 'veh_nitro') || 'SHIFT';
        this.ui.nitroReadyTag.textContent = `NİTRO DOLU · ${keyLbl}`;
      }
    }
    if (this.ui.boostVignette) {
      this.ui.boostVignette.classList.toggle('active', this.inVehicle && this.vehicle.nitroActive);
    }
    this.ui.staminaRow.classList.toggle('hidden', this.inVehicle);
    this.ui.barStamina.style.width = `${stamPct}%`;
    this.ui.barStamina.className = `meter-fill ${this.player.staminaExhausted ? 'f-alert' : 'f-moss'}`;
    this.ui.valStamina.textContent = `${stamPct}`;

    // Combo Pill
    if (this.vehicle.comboCount >= 2 && this.vehicle.comboTimer > 0) {
      this.ui.comboPill.classList.remove('hidden');
      this.ui.comboCount.textContent =
        this.vehicle.comboCount >= 5 ? `x${this.vehicle.comboCount} SÜPER!` : `x${this.vehicle.comboCount} COMBO`;
      if (this.ui.comboGain && this._lastComboNitroGain > 0) {
        this.ui.comboGain.textContent = `+${this._lastComboNitroGain}% NİTRO`;
      }
      this.ui.comboPill.classList.toggle('tier-3', this.vehicle.comboCount >= 3 && this.vehicle.comboCount < 5);
      this.ui.comboPill.classList.toggle('tier-max', this.vehicle.comboCount >= 5);
      this.ui.comboBarFill.style.width = `${Math.round((this.vehicle.comboTimer / VEHICLE.COMBO_WINDOW) * 100)}%`;
    } else {
      this.ui.comboPill.classList.add('hidden');
      this.ui.comboPill.classList.remove('tier-3', 'tier-max');
    }

    // Garage button ready indicator when vehicle is stopped / nearly stopped
    const garageReady = Math.abs(this.vehicle.speed) <= 3.2;
    this.ui.btnGarage.classList.toggle('is-ready', garageReady);
    this.ui.btnGarage.classList.toggle('is-locked', !garageReady);

    this.ui.footStatusStrip.classList.toggle('hidden', this.inVehicle);
    if (!this.inVehicle) {
      const inFire = !!this.fireRings.isPointInside(this.player.position.x, this.player.position.z);
      let stealthState = 'noise';
      if (inFire) {
        stealthState = 'fire';
        this.ui.pillStealth.textContent = 'ATEŞ GÜVENLİ';
        this.ui.pillStealth.className = 'foot-pill is-fire';
      } else if (this.player.staminaExhausted) {
        stealthState = 'exhausted';
        this.ui.pillStealth.textContent = 'YORGUN';
        this.ui.pillStealth.className = 'foot-pill is-alert';
      } else if (this.player.isSilent) {
        stealthState = 'silent';
        this.ui.pillStealth.textContent = 'SESSİZ';
        this.ui.pillStealth.className = 'foot-pill is-silent';
      } else if (this.player.tauntTimer > 0) {
        stealthState = 'taunt';
        this.ui.pillStealth.textContent = 'TAUNT!';
        this.ui.pillStealth.className = 'foot-pill is-alert';
      } else {
        this.ui.pillStealth.textContent = `SES ${Math.round(this.player.noiseRadius)}m`;
        this.ui.pillStealth.className = 'foot-pill';
      }
      if (stealthState !== this._lastStealthState) {
        this._lastStealthState = stealthState;
        if (stealthState === 'silent' || stealthState === 'fire') {
          this._restartClassAnim(this.ui.pillStealth, 'is-state-pop', 400);
        }
      }

      const surfMap = {
        trail: 'PATİKA',
        offroad: 'YOL DIŞI',
        mud: 'ÇAMUR',
        swamp: 'BATAKLIK',
        tall_grass: 'YÜKSEK OT',
        rocky: 'KAYALIK',
        water: 'NEHİR',
      };
      const surfName = surfMap[this.player.currentSurface] || this.player.currentSurface.toUpperCase();
      this.ui.pillSurface.textContent = `${surfName} x${this.player.currentTerrainMult.toFixed(2)}`;
      this.ui.pillSurface.className = `foot-pill ${this.player.currentTerrainMult < 0.8 ? 'is-alert' : ''}`;
    }
    const lvCfg = getLevelConfig(this.level);
    if (this.ui.valLevel) this.ui.valLevel.textContent = `SEVİYE ${this.level}`;
    if (this.ui.valFriction) this.ui.valFriction.textContent = `x${lvCfg.frictionMult.toFixed(2)}`;
    if (this.ui.valTimeClock && this.ui.valTimePhase) {
      const tod = this.timeOfDay.state;
      this.ui.valTimeClock.textContent = tod.clockStr;
      this.ui.valTimePhase.textContent = tod.label;
      if (this.ui.timePlate) {
        this.ui.timePlate.classList.toggle('is-night', tod.darkness >= 0.65);
        this.ui.timePlate.classList.toggle('is-sunset', tod.darkness >= 0.25 && tod.darkness < 0.65);
      }
    }

    // Top-right Reputation
    this.ui.valRep.textContent = `${this.reputation}`;
    const goalTargetZ = this.world?.militaryBase?.enterZ ?? WORLD.GOAL_Z;
    const distToGoal = Math.max(0, Math.round(focusPos.z - goalTargetZ));
    this.ui.goalDist.textContent = `${distToGoal}m`;
    const hordeGap = Math.max(0, Math.round(this.hordeZ - focusPos.z));
    this.ui.hordeDist.textContent = `${hordeGap}m`;
    this.ui.hordeChip.classList.toggle('danger', hordeGap < 28);

    // Context Prompt (Bridge Valve / Raised Bridge / EV Station / Survivor Shelter / Vehicle Return)
    this._updatePartDamageStrip();

    const nearEnc = this.survivors.findNearbyEncounter(focusPos, 17);
    const nearEV = this._findNearbyEVStation(focusPos);
    const nearGas = this._findNearbyGasStation(focusPos);
    const nearPart = !this.inVehicle && !this.carryingPart
      ? this.detachedParts.find(
          (dp) => Math.hypot(this.player.position.x - dp.pos.x, this.player.position.z - dp.pos.z) < 3.6
        )
      : null;
    const carDist = !this.inVehicle
      ? Math.hypot(this.player.position.x - this.vehicle.position.x, this.player.position.z - this.vehicle.position.z)
      : Infinity;

    // Mode-Aware 4-Slot Skill Bar live state
    this._updateSkillBarState(carDist);

    if (!this.inVehicle && this.bridge.isPlayerNearValve(this.player.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('scrap', 16)}<span>Köprü Vanası — [F] Asma Köprüyü İndir</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (this.inVehicle && this.bridge.isVehicleNearBridge(this.vehicle.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('horde', 16)}<span>Köprü Kalkık! [E] Araçtan inip sağdaki kırmızı vanayı [F] ile çevir</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (this.inVehicle && this.vehicle.isFlipped) {
      this.ui.contextPrompt.innerHTML = `${icon('flip', 16)}<span>Araç Ters Döndü! [E] İnip [F] ile Ekibinle Çevir</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearEV) {
      this.ui.contextPrompt.innerHTML = `${icon('battery', 16)}<span>EV Dolum İstasyonu — [F] Hızlı Şarj (+%${nearEV.chargeAmount})</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearGas) {
      this.ui.contextPrompt.innerHTML = `${icon('scrap', 16)}<span>Benzinlik — [F] Acil Yakıt &amp; Tamir Kiti Al</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearEnc) {
      this.ui.contextPrompt.innerHTML = `${icon(nearEnc.cfg.roleIcon, 16)}<span>${nearEnc.cfg.name} sesleniyor — [F] Konuş veya yaklaş</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.vehicle.broken && carDist <= PLAYER.ENTER_EXIT_RADIUS + 1.6 && this.detachedParts.length > 0 && this.inventory.scrap <= 0) {
      this.ui.contextPrompt.innerHTML = `${icon('scrap', 16)}<span>Kopan ${this.detachedParts[0].label} yerde! Yaklaşıp [R] ile alıp araca tak</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else {
      this.ui.contextPrompt.classList.add('hidden');
    }
  }

  _step(dt) {
    // Freeze world simulation cleanly when paused or configuring skills
    if (this.state === 'paused' || this.state === 'skills') {
      this.sound.updateEngine(0, false, false);
      this._hideWorldPrompts();
      return;
    }

    this.elapsedTime += dt;

    for (let i = 0; i < this.world.animatedFlames.length; i++) {
      const fl = this.world.animatedFlames[i];
      if (fl.parent && fl.parent.parent && !fl.parent.parent.visible) continue;
      fl.scale.y = 0.85 + Math.sin(this.elapsedTime * 11 + i) * 0.22;
      fl.rotation.y += dt * 2.5;
    }
    for (let i = 0; i < this.world.pickups.length; i++) {
      const p = this.world.pickups[i];
      if (p.collected || (p.mesh.parent && !p.mesh.parent.visible)) continue;
      p.mesh.position.y = p.baseY + Math.sin(this.elapsedTime * 2.8 + i) * 0.16;
      p.mesh.rotation.y += dt * 1.1;
    }
    this.bridge.update(dt, this.elapsedTime, this.particles, this.sound);

    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;

    // 1. şahıs dışında, araçta, duraklatılmış, garajda veya bitmiş oyunda imleç kilidini bırak
    this.fpLook.sync();

    if (this.state === 'garage') {
      this.sound.updateEngine(0, false, false);
      this._hideWorldPrompts();
      if (this.garageCockpitPreview) {
        this.cameraRig.updateHeadLookFromInput(dt, this.input);
        const pose = this.vehicle.getCockpitPose(this.cameraRig.headYaw, this.cameraRig.headPitch);
        this.camera.fov = 64;
        this.camera.updateProjectionMatrix();
        this.camera.position.copy(pose.eye);
        this.camera.lookAt(pose.look);
      } else {
        if (this.garageTurntable && !this.garageDragging) {
          this.garageOrbitYaw += dt * 0.48;
        }
        this.camera.fov = 50;
        this.camera.updateProjectionMatrix();
        const horiz = Math.cos(this.garageOrbitPitch) * this.garageOrbitDist;
        const vert = Math.sin(this.garageOrbitPitch) * this.garageOrbitDist;
        const yaw = this.vehicle.yaw + this.garageOrbitYaw;
        this.camera.position.set(
          this.vehicle.position.x + Math.sin(yaw) * horiz,
          this.vehicle.position.y + 1.25 + vert,
          this.vehicle.position.z + Math.cos(yaw) * horiz
        );
        this.camera.lookAt(this.vehicle.position.x, this.vehicle.position.y + 1.15, this.vehicle.position.z);
      }
      this.sunLight.position.set(this.vehicle.position.x + 28, this.vehicle.position.y + 42, this.vehicle.position.z + 24);
      this.sunLight.target.position.copy(this.vehicle.position);
      this.sunLight.target.updateMatrixWorld();
      this.particles.update(dt);
      return;
    }

    let doorOverridePose = null;
    if (this.state === 'playing') {
      this.runTime += dt;
      const zone = this._updateZoneAtmosphere(dt, focusPos.z);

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
          if (this.cameraRig.mode === 'fp') {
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
            this.showToast('Araçtan indin. Yaya yürürken zombiler seni daha geç fark eder.', 'foot');
          }
        } else {
          this.player.position.lerpVectors(this.doorAnim.startPos, this.doorAnim.endPos, moveT);
          this.player.group.position.copy(this.player.position);
          this.player.walkCycle += dt * 10;
          if (this.cameraRig.mode === 'fp') {
            const eye = new THREE.Vector3().lerpVectors(this.doorAnim.poses.outsideEye, this.doorAnim.poses.insideEye, moveT);
            const look = this.doorAnim.poses.lookFwd.clone();
            doorOverridePose = { eye, look };
          }
          if (u >= 1) {
            this.inVehicle = true;
            this.player.hideInVehicle();
            this.vehicle.setDoorOpenProgress(0);
            this.vehicle.setDriverVisible(this.cameraRig.mode !== 'fp');
            this.vehicle.setHandsVisible(true);
            this.doorAnim = null;
            this.showToast(`${this.vehicle.spec.name} aracına bindin.`, 'car');
          }
        }
      }

      // Animated Lug-Wrench (Bijon Anahtarı) Field Repair Sequence
      if (this.repairAnim) {
        this.repairAnim.t += dt;
        this.repairAnim.sparkTimer -= dt;
        if (this.repairAnim.sparkTimer <= 0) {
          this.repairAnim.sparkTimer = 0.25;
          this.sound.playWrenchTurn();
          const sparkPos = this.player.position.clone().lerp(this.vehicle.position, 0.5);
          sparkPos.y = this.vehicle.position.y + 0.65;
          this.particles.spawnBurst(sparkPos, 0xfacc15, 5);
        }
        if (this.repairAnim.t >= this.repairAnim.duration) {
          const pk = this.repairAnim.partKey;
          this.vehicle.repairPart(pk, 100);
          if (this.vehicle.broken && this.vehicle.hull <= 0) {
            this.vehicle.repair(35);
          }
          this.player.setRepairAnim(false);
          this.carryingPart = null;
          this.repairAnim = null;
          this.sound.playUseItem();
          this.spawnComicPopup(this.vehicle.position, `${(VEHICLE_PART_META[pk] || pk).toUpperCase()} TAMİR!`, '#a7de63', 'is-combo');
          this._flyWorldGainToHud(this.vehicle.position, this.ui.hullRow, {
            color: '#e08d22',
            glow: 'rgba(224,141,34,0.8)',
            count: 2,
            onArrive: () => this._pulseMeter('hull', 'TAMİR!'),
          });
          this.showToast(`${VEHICLE_PART_META[pk] || pk} tamir edildi ve takıldı!`, 'wrench');
        }
      }

      // Detached Fallen Vehicle Parts Physics
      for (let i = 0; i < this.detachedParts.length; i++) {
        const dp = this.detachedParts[i];
        const floorY = getTerrainHeight(dp.pos.x, dp.pos.z) + 0.28;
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

      if (this.inVehicle && !this.doorAnim && this.cameraRig.mode === 'fp') {
        this.cameraRig.updateHeadLookFromInput(dt, this.input);
      }

      const levelCfg = getLevelConfig(this.level);
      if (this._propWarnCooldown > 0) this._propWarnCooldown = Math.max(0, this._propWarnCooldown - dt);
      const driveInput =
        this.inVehicle && !this.doorAnim
          ? {
              forward: this.input.forward,
              backward: this.input.backward,
              left: this.input.left,
              right: this.input.right,
              sprint: false,
              nitro: this.skills.isSkillHeld('vehicle', 'veh_nitro'),
              drift: this.skills.isSkillHeld('vehicle', 'veh_drift'),
            }
          : {
              forward: false,
              backward: false,
              left: false,
              right: false,
              sprint: false,
              nitro: false,
              drift: false,
            };
      this.vehicle.update(
        dt,
        driveInput,
        this.inVehicle && !this.doorAnim,
        this.world.colliders,
        this.perks,
        this.passengers.length,
        this.elapsedTime,
        {
          onPropBreak: (prop, smashed, reason) => {
            if (smashed) {
              this.sound.playCarCrash(0.65);
              this.sound.playBonk();
              this.cameraRig.shake(0.32, 0.16);
              this.particles.spawnBurst(prop.mesh.position, prop.debrisColor || 0xfacc15, 10);
              const tagMap = {
                wreck_car: 'HURDA UÇTU!',
                spike_barricade: 'BARİKAT PARÇALANDI!',
                chained_gate: 'ZİNCİR KOPTU!',
                log_blockade: 'KÜTÜK PARÇALANDI!',
                boulder: 'KAYA DAĞILDI!',
                oil_barrels: 'VARİLLER UÇTU!',
                crate_barricade: 'SANDIKLAR KIRILDI!',
              };
              this.spawnComicPopup(prop.mesh.position, tagMap[prop.kind] || 'PARÇALANDI!', '#facc15');
            } else {
              this.sound.playCarCrash(0.5);
              this.cameraRig.shake(0.26, 0.14);
              if (reason && this._propWarnCooldown <= 0) {
                this._propWarnCooldown = 1.4;
                this.spawnComicPopup(prop.mesh.position, 'YÜKSELTME LAZIM!', '#f28b7c');
                this.showToast(reason, 'wrench');
              }
            }
          },
          onCrashImpact: (impactSpd, zone) => {
            this.sound.playCarCrash(THREE.MathUtils.clamp(impactSpd / 14, 0.55, 1.25));
            this.cameraRig.shake(0.5, 0.22);
            this._applyImpactPartDamage(impactSpd, zone);
          },
          onVehicleCrash: (impactSpd, _c, zone = 'front') => {
            const intensity = THREE.MathUtils.clamp(impactSpd / 16, 0.45, 1.2);
            this.sound.playCarCrash(intensity);
            this.cameraRig.shake(0.26 * intensity, 0.14);
            if (impactSpd > 10.5) {
              this._applyImpactPartDamage(impactSpd * 0.85, zone);
            }
          },
          onRolloverLand: (impactVel, flipped, landedCleanFlip) => {
            if (landedCleanFlip) {
              this.sound.playNitroBurst();
              this.sound.playCombo(6);
              this.particles.spawnBurst(this.vehicle.position, 0x38f2ff, 14);
              this.spawnComicPopup(this.vehicle.position, 'MÜKEMMEL TAKLA! NİTRO %100!', '#38f2ff', 'is-big');
              this._flyWorldGainToHud(this.vehicle.position, this.ui.nitroRow, {
                color: '#38f2ff',
                glow: 'rgba(56,242,255,0.9)',
                count: 4,
                onArrive: () => this._pulseMeter('nitro', 'FULL NİTRO!'),
              });
              const nitroCard = this._findSkillCardEl('veh_nitro');
              if (nitroCard && nitroCard.classList.contains('skill-card')) {
                this._flyWorldGainToHud(this.vehicle.position, nitroCard, {
                  color: '#f97316',
                  glow: 'rgba(249,115,22,0.85)',
                  count: 2,
                  onArrive: () => this._restartClassAnim(nitroCard, 'is-gain-pop', 440),
                });
              }
              return;
            }
            if (impactVel > 3.5 || flipped) {
              this.sound.playCarCrash(THREE.MathUtils.clamp(impactVel / 10, 0.55, 1.25));
              this.cameraRig.shake(0.55, 0.26);
              this._applyImpactPartDamage(impactVel + (flipped ? 10 : 3), 'rollover');
            }
            if (flipped) {
              this.showToast('Araç takla atıp ters döndü! [E] ile inip [F] ile ekibinle çevir.', 'flip');
            }
          },
          onFlipComplete: () => {
            this._clearFlipHelpers();
            this.particles.spawnDust(this.vehicle.position, 4, 0xd6cab2);
            this.sound.playBonk();
            this.spawnComicPopup(this.vehicle.position, 'ARAÇ DÜZELDİ!', '#a7de63');
            this.showToast('Araç tekerleklerine oturdu! Ekip geri bindi.', 'flip');
          },
        },
        levelCfg.frictionMult
      );
      if (this.vehicle.flipAnim && this.flipHelpers.length > 0) {
        const pump = Math.sin(this.elapsedTime * 12) * 0.24;
        this.flipHelpers.forEach((h) => {
          h.userData.armL.rotation.x = -1.35 - pump;
          h.userData.armR.rotation.x = -1.35 - pump;
        });
      }
      if (this.vehicle.nitroActive && !this.vehicle._wasNitroActive) {
        this.sound.playNitroBurst();
      }
      this.vehicle._wasNitroActive = this.vehicle.nitroActive;

      this._updatePointerAim();

      if (!this.inVehicle && this.player.isMoving && this.player.currentSurface === 'mud') {
        this._footSplashTimer -= dt;
        if (this._footSplashTimer <= 0) {
          this._footSplashTimer = this.player.isSprinting ? 0.14 : 0.24;
          this.particles.spawnFootSplash(this.player.position, 0x523b26, 2);
        }
      }

      this.bottles.update(dt, this.zombies.zombies, {
        onDirectHit: (zombie, hitPos, dirX, dirZ) => {
          this.sound.playBottleSmash();
          this.sound.playBonk();
          this.particles.spawnGlassShatter(hitPos, 9);
          this.particles.spawnBurst(hitPos, 0xfacc15, 6);
          this.zombies.applyBottleHit(zombie, BOTTLE.STUN_DURATION, dirX, dirZ, BOTTLE.DIRECT_DAMAGE);
          this.spawnComicPopup(zombie.pos, `STUN ${BOTTLE.STUN_DURATION.toFixed(1)}s`, '#facc15', 'is-combo');
          this._pulseSkillTarget('foot_bottle', 'İSABET!', 'bottle');
        },
        onGroundShatter: (landPos) => {
          this.sound.playBottleSmash();
          this.particles.spawnGlassShatter(landPos, 8);
          this.zombies.notifySoundDistraction(landPos, BOTTLE.SOUND_RADIUS, BOTTLE.DISTRACT_DURATION);
        },
      });
      this.fireRings.update(dt, this.elapsedTime, this.particles);

      updateWorldProps(this.world, dt, this.elapsedTime);
      this.waterfallMistTimer -= dt;
      if (this.waterfallMistTimer <= 0 && this.world.waterfalls) {
        this.waterfallMistTimer = 0.18;
        for (const wf of this.world.waterfalls) {
          if (Math.abs(wf.pos.z - focusPos.z) < 95) {
            this.particles.spawnWaterSplash(wf.pos, 2);
          }
        }
      }
      this.tireTracks.update(dt, this.vehicle);
      if (this.inVehicle && this.vehicle.nitroActive) {
        this.nitroFlameTimer -= dt;
        if (this.nitroFlameTimer <= 0) {
          this.nitroFlameTimer = 0.045;
          const backDir = new THREE.Vector3(Math.sin(this.vehicle.yaw), 0, Math.cos(this.vehicle.yaw));
          this.vehicle.getExhaustWorldPositions().forEach((pos) => {
            this.particles.spawnNitroFlame(pos, backDir, 2, this.vehicle.upgrades.dualExhaust);
          });
        }
      }

      if (!this.doorAnim) {
        const footInput =
          this.repairAnim || this.vehicle.flipAnim
            ? { forward: false, backward: false, left: false, right: false, sprint: false }
            : {
                forward: this.input.forward,
                backward: this.input.backward,
                left: this.input.left,
                right: this.input.right,
                sprint: this.input.sprint && !this.skills.isKeyBoundInMode('foot', 'Shift'),
              };
        this.player.update(
          dt,
          footInput,
          this.cameraRig.mode,
          this.world.colliders,
          this.vehicle,
          this.perks
        );
        // Subtle procedural footsteps when walking or sprinting on foot
        if (!this.inVehicle && this.player.isMoving && !this.repairAnim && !this.vehicle.flipAnim) {
          this.footstepTimer -= dt;
          if (this.footstepTimer <= 0) {
            this.footstepTimer = this.player.isSprinting ? 0.28 : 0.42;
            this.sound.playFootstep(this.player.isSprinting);
          }
        }
      }
      const rearWheels = this.vehicle.getRearWheelWorldPositions();
      if (this.inVehicle && this.vehicle.airY <= 0.05 && !this.vehicle.isFlipped && rearWheels.length > 0) {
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
        if (this.vehicle.isDrifting || this.vehicle.isLaunching || this.vehicle.isHardBraking) {
          this.tireSmokeTimer -= dt;
          if (this.tireSmokeTimer <= 0) {
            this.tireSmokeTimer = this.vehicle.nitroActive ? 0.04 : 0.065;
            rearWheels.forEach((rw) => {
              this.particles.spawnTireSmoke(rw, this.vehicle.nitroActive ? 2 : 1, this.vehicle.nitroActive);
            });
          }
        }
      }
      if (this.inVehicle && Math.abs(this.vehicle.speed) > 2.2 && this.vehicle.currentSurface !== 'trail' && rearWheels.length > 0) {
        this.dustTimer -= dt;
        if (this.dustTimer <= 0) {
          this.dustTimer = this.vehicle.currentSurface === 'mud' ? 0.065 : 0.09;
          rearWheels.forEach((rw) => {
            if (this.vehicle.currentSurface === 'water') {
              this.particles.spawnWaterSplash(rw, 4);
            } else if (Math.abs(this.vehicle.speed) > 3.5) {
              if (this.vehicle.currentSurface === 'mud') {
                this.particles.spawnMudSplash(rw, 1);
              } else if (this.vehicle.currentSurface === 'rocky') {
                this.particles.spawnDust(rw, 1, 0xb5b2b8);
              } else if (this.vehicle.currentSurface === 'offroad') {
                this.particles.spawnDust(rw, 1, 0x9bb556);
              }
            }
          });
        }
      } else if (!this.inVehicle && this.player.isMoving) {
        const dzRiver = Math.abs(this.player.position.z - RIVER_CONFIG.Z);
        const onLoweredBridge =
          this.bridge.isLowered &&
          getDistanceToRoad(this.player.position.x, this.player.position.z) <=
          getTrailHalfWidth(this.player.position.z) + 1.2;
        if (dzRiver < RIVER_CONFIG.HALF_WIDTH - 0.8 && !onLoweredBridge) {
          this.footSplashTimer -= dt;
          if (this.footSplashTimer <= 0) {
            this.footSplashTimer = 0.24;
            this.particles.spawnWaterSplash(this.player.position, 4);
          }
        }
      }

      const progress = THREE.MathUtils.clamp((WORLD.START_Z - focusPos.z) / (WORLD.START_Z - WORLD.GOAL_Z), 0, 1);
      const hordeSpeed = (HORDE.BASE_SPEED + progress * HORDE.SPEED_PER_PROGRESS) * levelCfg.hordeSpeedMult;
      this.hordeZ -= hordeSpeed * dt;
      if (this.hordeZ - focusPos.z > HORDE.MAX_CATCHUP_GAP) {
        this.hordeZ = focusPos.z + HORDE.MAX_CATCHUP_GAP;
      }

      this.zombies.update(
        dt,
        focusPos,
        this.inVehicle,
        this.vehicle,
        this.world.colliders,
        this.hordeZ,
        zone.zombieSpeedMult * levelCfg.zombieSpeedMult,
        {
          onHowlerScream: (howler, howlRadius, alertedCount) => {
            this.sound.playHowlerScream();
            this.particles.spawnSonicRing(howler.pos, howlRadius, 0xf43f5e);
            this.spawnComicPopup(howler.pos, alertedCount > 0 ? `ULUMA +${alertedCount}!` : 'ULUMA!', '#f43f5e');
          },
          onVehicleBonk: (z, killed) => {
            const { combo, nitroGain } = this.vehicle.registerZombieHit();
            this.sound.playBonk();
            this.sound.playCombo(combo);
            const heavyHit = z.classType === 'behemoth' || z.variant.id === 'bruiser' || Math.abs(this.vehicle.speed) > 14;
            if (heavyHit) {
              this.sound.playCarCrash(z.classType === 'behemoth' ? 0.9 : 0.48);
            }
            this.particles.spawnBurst(z.pos, combo >= 3 ? 0x38f2ff : 0xfacc15, 7);
            this.cameraRig.shake(0.32, 0.16);
            const broke = this.vehicle.takeDamage(
              z.classType === 'behemoth' || z.variant.id === 'bruiser' ? 7.5 : 3.0,
              true
            );
            const label = combo >= 2 ? `x${combo} COMBO +${nitroGain}% NİTRO` : killed ? `DEVİRDİN +${nitroGain}% NİTRO` : `BONK +${nitroGain}% NİTRO`;
            const popTier = combo >= 4 ? 'is-big' : combo >= 2 ? 'is-combo' : '';
            this.spawnComicPopup(z.pos, label, combo >= 3 ? '#38f2ff' : '#f5c056', popTier);
            if (combo >= 2) {
              this._pulseComboPill(combo, nitroGain);
            }
            const tokenColor = combo >= 4 ? '#38f2ff' : combo >= 2 ? '#f97316' : '#0ea5e9';
            const tokenGlow = combo >= 4 ? 'rgba(56,242,255,0.9)' : 'rgba(249,115,22,0.85)';
            const tokenCount = combo >= 4 ? 3 : combo >= 2 ? 2 : 1;
            this._flyWorldGainToHud(z.pos, this.ui.nitroRow, {
              color: tokenColor,
              glow: tokenGlow,
              count: tokenCount,
              onArrive: () => this._pulseMeter('nitro', `+${nitroGain}%`),
            });
            const nitroCard = this._findSkillCardEl('veh_nitro');
            if (nitroCard && nitroCard.classList.contains('skill-card')) {
              this._flyWorldGainToHud(z.pos, nitroCard, {
                color: '#38f2ff',
                glow: 'rgba(56,242,255,0.8)',
                count: 1,
                onArrive: () => this._restartClassAnim(nitroCard, 'is-gain-pop', 420),
              });
            }
            if (broke) this._handleVehicleBreakdown();
          },
          onZombieKoPoof: (pos) => {
            this.particles.spawnKoPoof(pos);
          },
          onZombieHit: (z, hitCar) => {
            this.sound.playDamage();
            const zPitch = z.classType === 'behemoth' ? 0.76 : z.classType === 'howler' ? 1.2 : z.type === 'runner' ? 1.14 : 1.0;
            this.sound.playZombieVoice({ intense: true, pitch: zPitch, volumeScale: 0.9 });
            this.cameraRig.shake(0.4, 0.2);
            const dmg = z.getAttackDamage();
            if (hitCar) {
              // Strictly damages ONLY the vehicle — driver inside cab takes 0 health damage!
              const broke = this.vehicle.takeDamage(Math.max(6, dmg * 0.55), false);
              this.spawnComicPopup(this.vehicle.position, 'ARAÇ HASAR', '#f28b7c');
              if (broke) this._handleVehicleBreakdown();
            } else {
              // Strictly damages ONLY the player on foot!
              this.player.takeDamage(dmg);
              this.spawnComicPopup(this.player.position, `-${dmg} CAN`, '#f28b7c');
            }
          },
        },
        {
          noiseRadius: this.inVehicle ? undefined : this.player.noiseRadius,
          targetSilent: !this.inVehicle && this.player.isSilent,
          targetInvulnerable: !this.inVehicle && this.player.isDashing,
          fireZones: this.fireRings.getActiveZones(),
        }
      );

      // Ambient proximity zombie voices when active zombies are closing in
      this.zombieVoiceTimer -= dt;
      if (this.zombieVoiceTimer <= 0) {
        let nearestZ = null;
        let nearestDist = 24;
        for (const z of this.zombies.zombies) {
          if (z.state !== 'chase' && z.state !== 'search' && z.state !== 'howl') continue;
          const d = Math.hypot(z.pos.x - focusPos.x, z.pos.z - focusPos.z);
          if (d < nearestDist) {
            nearestDist = d;
            nearestZ = z;
          }
        }
        if (nearestZ) {
          const volScale = THREE.MathUtils.clamp(1.15 - nearestDist / 26, 0.28, 1.0);
          const pitch =
            nearestZ.classType === 'behemoth'
              ? 0.76
              : nearestZ.classType === 'howler'
                ? 1.22
                : nearestZ.type === 'runner'
                  ? 1.14
                  : 0.98;
          this.sound.playZombieVoice({ intense: nearestDist < 10, pitch, volumeScale: volScale });
          this.zombieVoiceTimer = 3.2 + Math.random() * 2.8;
        } else {
          this.zombieVoiceTimer = 0.8;
        }
      }

      // Vehicle exhaust/hood smoke removed per user request (tire smoke handles wheel effects)

      // Gentle pale chimney smoke from hidden forest cabins
      this.chimneyTimer -= dt;
      if (this.chimneyTimer <= 0) {
        this.chimneyTimer = 0.45;
        for (const anchor of this.survivors.smokeAnchors) {
          if (Math.abs(anchor.z - focusPos.z) < 95) {
            this.particles.spawnSmoke(anchor, false);
          }
        }
      }

      const lootRadius = this.inVehicle ? 3.2 : PLAYER.LOOT_RADIUS;
      for (const p of this.world.pickups) {
        if (p.collected) continue;
        const dist = Math.hypot(focusPos.x - p.x, focusPos.z - p.z);
        if (dist < lootRadius) {
          p.collected = true;
          p.mesh.visible = false;
          this.inventory[p.type]++;
          const gotBottle = this.player.bottleAmmo < BOTTLE.MAX_AMMO;
          if (gotBottle) this.player.bottleAmmo = Math.min(BOTTLE.MAX_AMMO, this.player.bottleAmmo + 1);
          this.sound.playPickup();
          const labelMap = {
            battery: ['+1 ENERJİ', 0x38f2ff, '#7ae6de'],
            scrap: ['+1 TAMİR', 0xfbbf24, '#f5c056'],
            medkit: ['+1 MEDKİT', 0x4ade80, '#a7de63'],
          };
          const [txt, hex, css] = labelMap[p.type];
          const pickupPos = new THREE.Vector3(p.x, p.baseY, p.z);
          this.particles.spawnBurst(pickupPos, hex, 7);
          this.spawnComicPopup(
            pickupPos,
            gotBottle ? `${txt} · +1 ŞİŞE` : txt,
            css,
            'is-combo'
          );
          const skillTargetMap = {
            battery: [['veh_battery', 'foot_battery'], 'battery', 'rgba(56,242,255,0.8)'],
            scrap: ['foot_repair', 'hull', 'rgba(251,191,36,0.8)'],
            medkit: [['veh_medkit', 'foot_medkit'], 'health', 'rgba(74,222,128,0.8)'],
          };
          const [skillIds, tone, glow] = skillTargetMap[p.type];
          const targetEl = this._findSkillCardEl(skillIds);
          this._flyWorldGainToHud(pickupPos, targetEl, {
            color: css,
            glow,
            count: 2,
            onArrive: () => this._pulseSkillTarget(skillIds, txt, tone),
          });
          if (gotBottle && !this.inVehicle) {
            const bottleEl = this._findSkillCardEl('foot_bottle');
            if (bottleEl && bottleEl.classList.contains('skill-card')) {
              this._flyWorldGainToHud(pickupPos, bottleEl, {
                color: '#38bdf8',
                glow: 'rgba(56,189,248,0.8)',
                count: 1,
                onArrive: () => this._pulseSkillTarget('foot_bottle', '+1 ŞİŞE', 'bottle'),
              });
            }
          }
        }
      }

      for (const enc of this.survivors.encounters) {
        if (enc.resolved) continue;
        const dist = Math.hypot(focusPos.x - enc.interactPos.x, focusPos.z - enc.interactPos.z);
        if (dist < 8.6) {
          this.openEncounterChoice(enc);
          break;
        }
        if (focusPos.z < enc.pos.z - 28) {
          this.survivors.resolveEncounter(enc, false);
          this.reputation = Math.max(0, this.reputation - 5);
          this._pulseReputation(-5);
          this.decisionLog.push(`${enc.cfg.name} sığınağında bırakıldı (-5 İtibar).`);
          this.showToast(`${enc.cfg.name} geride kaldı (-5 İtibar).`, 'horde');
        }
      }

      const effMaxSpd = this.vehicle.getEffectiveStats().maxSpeed;
      this.sound.updateEngine((this.vehicle.speed / effMaxSpd) * (this.vehicle.nitroActive ? 1.25 : 1), this.inVehicle && !this.vehicle.broken, true);

      // Win / Loss Checks: Player must enter inside the Military Base gates to finish the level!
      const mb = this.world.militaryBase;
      const insideMilBase = mb
        ? focusPos.z <= mb.enterZ && focusPos.z >= mb.minZ && Math.abs(focusPos.x - mb.centerX) <= mb.halfW
        : focusPos.z <= WORLD.GOAL_Z - 2;
      if (insideMilBase) {
        const finishNote = this.inVehicle
          ? `Askeri üs kapısından aracınla içeri girdin. ${this.passengers.length} yolcuyu güvenli karargaha ulaştırdın.`
          : `Son etabı yaya tamamlayarak Askeri Üs karargahına giriş yaptın! ${this.passengers.length > 0 ? `Tahliye ekibi gerideki ${this.passengers.length} yolcun için kurtarma aracı çıkardı.` : ''}`;
        this.endGame(true, finishNote);
      } else if (this.player.health <= 0) {
        this.endGame(
          false,
          'Yaya mücadele sırasında enfekteler seni durdurdu. Yaya yetenek barındaki Kaçınma, Şişe, Medkit ve Ateş Çemberi ile mesafeni koru.'
        );
      }

      this._updateHUD(focusPos);
      this.radar.render({
        focusPos,
        vehiclePos: this.vehicle.position,
        inVehicle: this.inVehicle,
        zombies: this.zombies.zombies,
        encounters: this.survivors.encounters,
        pickups: this.world.pickups,
        hordeZ: this.hordeZ,
        scoutBonus: this.perks.has('scout'),
        bridge: this.bridge,
        evStations: this.world.evStations,
        gasStations: this.world.gasStations,
        secondaryBridges: this.world.secondaryBridges,
      });
    } else {
      this.sound.updateEngine(0, false, false);
    }

    this._updateShoutCallouts(focusPos);
    this._updateZombieStateTags(focusPos);

    this.particles.update(dt);

    const tod = this.timeOfDay.state;
    this.sunLight.position.set(
      focusPos.x + tod.sunDirX * 85,
      focusPos.y + tod.sunDirY * 85,
      focusPos.z + tod.sunDirZ * 85
    );
    this.sunLight.target.position.set(focusPos.x, focusPos.y, focusPos.z - 14);
    this.sunLight.target.updateMatrixWorld();
    if (this.state === 'title') {
      const angle = Math.sin(this.elapsedTime * 0.28) * 0.55;
      this.camera.position.set(
        this.vehicle.position.x + Math.sin(angle) * 18,
        this.vehicle.position.y + 11.5,
        this.vehicle.position.z + Math.cos(angle) * 18
      );
      this.camera.lookAt(
        this.vehicle.position.x,
        this.vehicle.position.y + 1.8,
        this.vehicle.position.z - 10
      );
    } else {
      this.cameraRig.update(dt, {
        inVehicle: this.inVehicle,
        vehicle: this.vehicle,
        player: this.player,
        overridePose: doorOverridePose,
      });
    }
    this._updateWorldPrompts();
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.state === 'intro') {
      this.introCinematic.update(dt);
      if (this.state === 'intro') {
        this.renderer.render(this.introCinematic.scene, this.introCinematic.camera);
        return;
      }
    }
    this._step(dt);
    const mirrorFps =
      (this.state === 'playing' && this.inVehicle && this.cameraRig.mode === 'fp') ||
      (this.state === 'garage' && this.garageCockpitPreview);
    const cullOpts = {
      encounters: this.survivors.encounters,
      zombies: this.zombies.zombies,
      bridge: this.bridge,
    };
    if (mirrorFps) {
      cullWorldByCamera(this.world, this.camera, { ...cullOpts, mirrorRearZ: this.vehicle.position.z });
      this.vehicle.updateMirrors(this.renderer, this.scene, true);
    }
    cullWorldByCamera(this.world, this.camera, cullOpts);
    this.renderer.render(this.scene, this.camera);
  }
}

const game = new VadiKacisiGame();
if (import.meta.env.DEV) {
  window.__vadiGame = game;
}
