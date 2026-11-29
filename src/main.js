import * as THREE from 'three';
import { WORLD, VEHICLE, VEHICLE_MODELS, VEHICLE_UPGRADES, VEHICLE_PART_META, PLAYER, HORDE, ZONES, BOTTLE, FIRE_RING, ZOMBIE_AI } from './config.js';
import { SoundFX } from './audio.js';
import { icon } from './ui/icons.js';
import { buildWorld, updateTrees } from './world/worldBuilder.js';
import { RiverAndBridge } from './world/bridge.js';
import { RIVER_CONFIG, getDistanceToRoad, getTrailHalfWidth, getTerrainHeight, setBridgeLowered } from './world/terrain.js';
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
import { IntroCinematic } from './systems/introCinematic.js';
import { SaveManager } from './systems/saveManager.js';
import {
  GarageBaseScene,
  BASE_CABIN_DOOR_POS,
  BASE_GARAGE_BENCH_POS,
  BASE_EXIT_GATE_POS,
} from './base/garageScene.js';
import {
  CabinInteriorScene,
  CABIN_EXIT_POS,
  CABIN_SCIENTIST_POS,
} from './base/cabinScene.js';
import {
  MATERIAL_DEFS,
  MATERIAL_IDS,
  BASE_STAGES,
  LEVELS,
  addMaterials,
  canAfford,
  createEmptyMaterials,
  getBaseStage,
  getNextBaseStage,
  getLevelConfig,
  getLevelStatus,
  getUpgradeStatus,
  getVehicleUnlockStatus,
} from './data/progressionCatalog.js';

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
    this.skyColor = new THREE.Color(ZONES[0].skyColor);
    this.fogColor = new THREE.Color(ZONES[0].fogColor);
    this.scene.background = this.skyColor.clone();
    this.scene.fog = new THREE.Fog(this.fogColor.getHex(), 68, 225);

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

    // Persistent Save / Base Progression
    this.saveManager = new SaveManager();
    this.selectedModelId = this.saveManager.state.selectedModelId;
    this.selectedUpgrades = { ...this.saveManager.state.selectedUpgrades };
    this.selectedPaintHex = this.saveManager.state.selectedPaintHex;
    this.selectedLevelId = this.saveManager.state.selectedLevelId;
    this.activeLevelConfig = getLevelConfig(this.selectedLevelId);
    this.runLoot = createEmptyMaterials();

    // Dedicated 3D Base / Garage Hub Scene & Walkable 3D Cabin Workshop Interior (separate from playable Levels!)
    this.garageBase = new GarageBaseScene({
      baseLevel: this.saveManager.state.baseLevel,
      modelId: this.selectedModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
    });
    this.cabinInterior = new CabinInteriorScene({
      baseLevel: this.saveManager.state.baseLevel,
    });

    this.radar = new MinimapRadar(document.getElementById('minimap'));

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
    this._introTargetAfter = 'playing';
    this._hasPlayedIntroThisSession = false;

    // Game State: title | base | cabin | cabin_ui | garage | intro | playing | paused | choice | ended
    this.state = 'title';
    this.garageReturnState = 'base';
    this.cabinTab = 'base';
    this.garagePreviewModelId = this.selectedModelId;
    this.garageTurntable = true;
    this.garageWideView = false;
    this.garageCockpitPreview = false;
    this.garageOrbitYaw = 0.65;
    this.garageOrbitPitch = 0.28;
    this.garageOrbitDist = 7.8;
    this.garageDragging = false;
    this.garageLastPtr = { x: 0, y: 0 };
    this._confirmResetSave = false;
    this._fpLastMouse = null;
    this.baseInVehicle = false;
    this._cabinCooldown = 0;
    this._cabinDoorCooldown = 0;
    this._gateCooldown = 0;
    this._baseCalloutEls = null;
    this._cabinCalloutEls = null;

    this.inVehicle = true;
    this.doorAnim = null;
    this.repairAnim = null;
    this.detachedParts = [];
    this.carryingPart = null;
    this.flipHelpers = [];
    this.footstepTimer = 0;
    this._zombieTagPool = [];
    this._partStripHash = '';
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
    this.currentZoneId = ZONES[0].id;
    this.currentZoneName = ZONES[0].name;

    // Progression & Inventory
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
    this._buildLevelScene(this.activeLevelConfig);
    this._mountStaticIcons();
    this._mountShoutCallouts();
    this._renderSeatPips();
    this._bindEvents();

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
      barBattery: document.getElementById('bar-battery'),
      valBattery: document.getElementById('val-battery'),
      barHull: document.getElementById('bar-hull'),
      valHull: document.getElementById('val-hull'),
      barHealth: document.getElementById('bar-health'),
      valHealth: document.getElementById('val-health'),
      staminaRow: document.getElementById('stamina-row'),
      barStamina: document.getElementById('bar-stamina'),
      valStamina: document.getElementById('val-stamina'),
      barNitro: document.getElementById('bar-nitro'),
      valNitro: document.getElementById('val-nitro'),
      icoNitro: document.getElementById('ico-nitro'),
      comboPill: document.getElementById('combo-pill'),
      comboCount: document.getElementById('combo-count'),
      comboBarFill: document.getElementById('combo-bar-fill'),
      valLootScrap: document.getElementById('val-loot-scrap'),
      valLootMetal: document.getElementById('val-loot-metal'),
      valLootParts: document.getElementById('val-loot-parts'),
      valLootFuel: document.getElementById('val-loot-fuel'),
      garageOverlay: document.getElementById('garage-overlay'),
      garageBaseLevelTag: document.getElementById('garage-base-level-tag'),
      garageBaseName: document.getElementById('garage-base-name'),
      garageStashBar: document.getElementById('garage-stash-bar'),
      garageVehicleName: document.getElementById('garage-vehicle-name'),
      garageVehicleLockPill: document.getElementById('garage-vehicle-lock-pill'),
      garageVehicleKicker: document.getElementById('garage-vehicle-kicker'),
      garageStatsBox: document.getElementById('garage-stats-box'),
      garageModels: document.getElementById('garage-models'),
      garageUpgrades: document.getElementById('garage-upgrades'),
      garageSwatches: document.getElementById('garage-swatches'),
      garageDeploySummary: document.getElementById('garage-deploy-summary'),
      btnGarageTurntable: document.getElementById('btn-garage-turntable'),
      btnGarageWide: document.getElementById('btn-garage-wide'),
      btnGarageCockpit: document.getElementById('btn-garage-cockpit'),
      btnGarageCopilot: document.getElementById('btn-garage-copilot'),
      btnGarageApply: document.getElementById('btn-garage-apply'),

      cabinOverlay: document.getElementById('cabin-overlay'),
      cabinBaseLevelTag: document.getElementById('cabin-base-level-tag'),
      cabinBaseName: document.getElementById('cabin-base-name'),
      cabinStashBar: document.getElementById('cabin-stash-bar'),
      cabinScientistQuote: document.getElementById('cabin-scientist-quote'),
      cabinTabs: document.getElementById('cabin-tabs'),
      cabinTabBase: document.getElementById('cabin-tab-base'),
      cabinTabLevels: document.getElementById('cabin-tab-levels'),
      cabinDeploySummary: document.getElementById('cabin-deploy-summary'),
      btnCabinClose: document.getElementById('btn-cabin-close'),
      btnCabinExitYard: document.getElementById('btn-cabin-exit-yard'),
      endLootSummary: document.getElementById('end-loot-summary'),
      footStatusStrip: document.getElementById('foot-status-strip'),
      pillStealth: document.getElementById('pill-stealth'),
      pillSurface: document.getElementById('pill-surface'),
      partDamageStrip: document.getElementById('part-damage-strip'),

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

      cntBattery: document.getElementById('cnt-battery'),
      cntScrap: document.getElementById('cnt-scrap'),
      cntMedkit: document.getElementById('cnt-medkit'),
      btnPulse: document.getElementById('btn-pulse'),
      icoPulse: document.getElementById('ico-pulse'),
      pulseLabel: document.getElementById('pulse-label'),
      pulseCd: document.getElementById('pulse-cd'),
      icoDoor: document.getElementById('ico-door'),
      carToggleLabel: document.getElementById('car-toggle-label'),
      footDockSep: document.getElementById('foot-dock-sep'),
      footDockActions: document.getElementById('foot-dock-actions'),
      btnTaunt: document.getElementById('btn-taunt'),
      icoTaunt: document.getElementById('ico-taunt'),
      tauntCd: document.getElementById('taunt-cd'),
      btnBottle: document.getElementById('btn-bottle'),
      icoBottle: document.getElementById('ico-bottle'),
      cntBottle: document.getElementById('cnt-bottle'),
      btnFireRing: document.getElementById('btn-firering'),
      icoFireRing: document.getElementById('ico-firering'),
      fireRingCd: document.getElementById('firering-cd'),

      goalDist: document.getElementById('goal-dist'),
      hordeChip: document.getElementById('horde-chip'),
      hordeDist: document.getElementById('horde-dist'),

      choiceAvatar: document.getElementById('choice-avatar'),
      choiceTitle: document.getElementById('choice-title'),
      choicePerk: document.getElementById('choice-perk'),
      choiceSeatsBadge: document.getElementById('choice-seats-badge'),
      choiceStory: document.getElementById('choice-story'),
      choiceNoVehicleWarn: document.getElementById('choice-no-vehicle-warn'),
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
    document.getElementById('ico-loot-scrap').innerHTML = icon('scrap', 13);
    document.getElementById('ico-loot-metal').innerHTML = icon('armor', 13);
    document.getElementById('ico-loot-parts').innerHTML = icon('wrench', 13);
    document.getElementById('ico-loot-fuel').innerHTML = icon('fuelRack', 13);
    this.ui.icoCam.innerHTML = icon('camera3p', 17);

    document.getElementById('ico-slot-battery').innerHTML = icon('battery', 19);
    document.getElementById('ico-slot-scrap').innerHTML = icon('scrap', 19);
    document.getElementById('ico-slot-medkit').innerHTML = icon('medkit', 19);
    this.ui.icoPulse.innerHTML = icon('horn', 17);
    this.ui.icoDoor.innerHTML = icon('doorExit', 17);
    this.ui.icoTaunt.innerHTML = icon('taunt', 16);
    this.ui.icoBottle.innerHTML = icon('bottle', 16);
    this.ui.icoFireRing.innerHTML = icon('fire', 16);

    document.getElementById('ico-goal').innerHTML = icon('outpost', 13);
    document.getElementById('ico-horde').innerHTML = icon('horde', 13);

    document.getElementById('ico-start').innerHTML = icon('garage', 16);
    document.getElementById('ico-start-garage').innerHTML = icon('play', 16);
    const labEntryIco = document.getElementById('ico-lab-entry');
    if (labEntryIco) labEntryIco.innerHTML = icon('lab', 16);
    document.getElementById('ico-resume').innerHTML = icon('play', 16);
    this.ui.icoMute.innerHTML = icon('soundOn', 16);
    if (this.ui.icoIntroMute) this.ui.icoIntroMute.innerHTML = icon('soundOn', 14);
    document.getElementById('ico-pause-restart').innerHTML = icon('restart', 16);
    const pauseAbortIco = document.getElementById('ico-pause-abort');
    if (pauseAbortIco) pauseAbortIco.innerHTML = icon('back', 16);
    const pauseIntroIco = document.getElementById('ico-pause-intro');
    if (pauseIntroIco) pauseIntroIco.innerHTML = icon('play', 16);
    document.getElementById('ico-restart').innerHTML = icon('restart', 16);
    document.getElementById('ico-end-garage').innerHTML = icon('garage', 16);
    document.getElementById('ico-garage-title').innerHTML = icon('garage', 20);
    const cabinSciIco = document.getElementById('ico-cabin-scientist');
    if (cabinSciIco) cabinSciIco.innerHTML = icon('lab', 19);
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.introCinematic.resize(window.innerWidth, window.innerHeight);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this._setKey(e.code, true, e.key);

      if (this.state === 'title' && e.code === 'Enter') {
        this.enterBaseMap('title');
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
      if (this.state === 'garage' && e.code === 'Escape') {
        this.closeGarage();
        return;
      }
      if (this.state === 'cabin_ui' && e.code === 'Escape') {
        this.closeCabinWorkshop();
        return;
      }
      if (this.state === 'cabin') {
        if (e.code === 'KeyF') this.tryInteractCabinContext();
        else if (e.code === 'KeyC') this.toggleCamera();
        else if (e.code === 'KeyM') this.toggleMute();
        return;
      }
      if (this.state === 'base') {
        if (e.code === 'KeyE') this.toggleBaseVehicle();
        else if (e.code === 'KeyF') this.tryInteractBaseContext();
        else if (e.code === 'KeyC') this.toggleCamera();
        else if (e.code === 'KeyM') this.toggleMute();
        return;
      }
      if ((this.state === 'playing' || this.state === 'paused') && (e.code === 'KeyP' || e.code === 'Escape')) {
        this.togglePause();
        return;
      }
      if (this.state !== 'playing') return;

      if (e.code === 'KeyE') this.toggleVehicle();
      else if (e.code === 'KeyH') this.triggerHorn();
      else if (e.code === 'KeyK' && this.inVehicle) {
        const on = this.vehicle.toggleWipers();
        this.showToast(`Silecekler: ${on ? 'AÇIK' : 'KAPALI'}`, 'car');
      }
      else if (e.code === 'Space' && !this.inVehicle) this.triggerAbility();
      else if (e.code === 'KeyT') this.triggerTaunt();
      else if (e.code === 'KeyQ') this.throwBottle();
      else if (e.code === 'KeyC') this.toggleCamera();
      else if (e.code === 'KeyG' && !this.inVehicle) {
        this.placeFireRing();
      }
      else if (e.code === 'KeyM') this.toggleMute();
      else if (e.code === 'Digit1') this.useItem('battery');
      else if (e.code === 'Digit2') this.useItem('scrap');
      else if (e.code === 'Digit3') this.useItem('medkit');
      else if (e.code === 'KeyF') this.tryInteractContext();
      else if (e.code === 'KeyV' && !this.inVehicle && this.vehicle.isFlipped) {
        this._startCrewFlip();
      }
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
          this.garageWideView = false;
          this.ui.btnGarageWide?.classList.remove('active');
          this.garageOrbitYaw -= dx * 0.008;
          this.garageOrbitPitch = THREE.MathUtils.clamp(this.garageOrbitPitch + dy * 0.006, 0.08, 0.72);
          this.garageLastPtr = { x: e.clientX, y: e.clientY };
        }
        return;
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
          this.garageWideView = false;
          this.ui.btnGarageWide?.classList.remove('active');
          this.garageOrbitDist = THREE.MathUtils.clamp(this.garageOrbitDist + e.deltaY * 0.012, 4.8, 8.8);
        }
      },
      { passive: false }
    );

    // Oyun, Üs ve Kulübe iç mekanı sırasında ekrana tıklanınca imleç gizlenir & kilitlenir (Pointer Lock), menülerde/ESC ile açılır
    this.fpLook = new FpMouseLook(
      canvas,
      () => this.state === 'playing' || this.state === 'base' || this.state === 'cabin',
      (dx, dy) => this._handleLockedMouseLook(dx, dy)
    );
    canvas.addEventListener('pointermove', (e) => {
      if (this.state !== 'playing' && this.state !== 'base' && this.state !== 'cabin') return;
      const activeInVeh = this.state === 'base' ? this.baseInVehicle : this.state === 'playing' ? this.inVehicle : false;
      if (this.fpLook.locked || this.cameraRig.mode === 'fp') {
        this.fpLook.handleMove(e);
        return;
      }
      if (this.state === 'playing' && !activeInVeh) {
        this._pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
        this._hasPointerAim = true;
      }
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (this.state !== 'playing' && this.state !== 'base' && this.state !== 'cabin')) return;
      this.sound.unlock();
      // İlk tıklamada fare imlecini kilitle ve gizle (hem 1. şahıs hem 3. şahıs, araç içi & yaya!)
      if (this.fpLook.handleDown()) return;
      if (this.state === 'playing' && !this.inVehicle) {
        if (this.cameraRig.mode === 'fp') {
          this.throwBottle();
          return;
        }
        this._updatePointerAim();
        this.throwBottle(this._aimTarget);
      }
    });

    document.getElementById('btn-start').addEventListener('click', () => this.enterBaseMap('title'));
    document.getElementById('btn-start-garage').addEventListener('click', () => this.playTitleCinematic());
    document.getElementById('btn-restart').addEventListener('click', () => this.restartGame());
    document.getElementById('btn-end-garage').addEventListener('click', () => this.enterBaseMap('ended'));
    this.ui.btnPause.addEventListener('click', () => this.togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.restartGame());
    document.getElementById('btn-pause-abort')?.addEventListener('click', () => this.abortLevelToBase());
    const btnPauseIntro = document.getElementById('btn-pause-replay-intro');
    if (btnPauseIntro) btnPauseIntro.addEventListener('click', () => this.replayIntro());
    if (this.ui.btnIntroSkip) this.ui.btnIntroSkip.addEventListener('click', () => this.introCinematic.skip());
    if (this.ui.btnIntroMute) this.ui.btnIntroMute.addEventListener('click', () => this.toggleMute());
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
    document.getElementById('btn-item-battery').addEventListener('click', () => this.useItem('battery'));
    document.getElementById('btn-item-scrap').addEventListener('click', () => this.useItem('scrap'));
    document.getElementById('btn-item-medkit').addEventListener('click', () => this.useItem('medkit'));
    this.ui.btnPulse.addEventListener('click', () => this.triggerAbility());
    document.getElementById('btn-toggle-car').addEventListener('click', () => (this.state === 'base' ? this.toggleBaseVehicle() : this.toggleVehicle()));
    this.ui.btnTaunt.addEventListener('click', () => this.triggerTaunt());
    this.ui.btnBottle.addEventListener('click', () => this.throwBottle());
    this.ui.btnFireRing.addEventListener('click', () => this.placeFireRing());

    // Vehicle Garage overlay controls (Strictly Vehicles!)
    document.getElementById('btn-garage-close').addEventListener('click', () => this.closeGarage());
    this.ui.btnGarageApply.addEventListener('click', () => this.applyAndContinueFromGarage());

    // Cabin Science Workshop overlay controls (Base Upgrades & Levels ONLY!)
    this.ui.btnCabinClose?.addEventListener('click', () => this.closeCabinWorkshop());
    this.ui.btnCabinExitYard?.addEventListener('click', () => this.exitCabinToYard());
    this.ui.cabinTabs?.querySelectorAll('.g-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        this.cabinTab = tabBtn.dataset.tab;
        this._confirmResetSave = false;
        this._renderCabinWorkshopUI();
      });
    });
    this.ui.btnGarageTurntable.addEventListener('click', () => {
      this.garageTurntable = !this.garageTurntable;
      this.ui.btnGarageTurntable.classList.toggle('active', this.garageTurntable);
    });
    this.ui.btnGarageWide?.addEventListener('click', () => {
      this.garageWideView = !this.garageWideView;
      this.garageCockpitPreview = false;
      this.ui.btnGarageCockpit.classList.remove('active');
      this.ui.btnGarageWide.classList.toggle('active', this.garageWideView);
      this.garageBase.vehicle.setDriverVisible(true);
    });
    this.ui.btnGarageCockpit.addEventListener('click', () => {
      this.garageCockpitPreview = !this.garageCockpitPreview;
      if (this.garageCockpitPreview) {
        this.garageWideView = false;
        this.ui.btnGarageWide?.classList.remove('active');
      }
      this.ui.btnGarageCockpit.classList.toggle('active', this.garageCockpitPreview);
      this.garageBase.vehicle.setDriverVisible(!this.garageCockpitPreview);
      this._fpLastMouse = null;
      if (this.garageCockpitPreview) {
        this.cameraRig.resetHeadLook();
        this.showToast('İç kabin önizleme: Oklar veya Fare ile etrafa bak!', 'camera1p');
      }
    });
    this.ui.btnGarageCopilot.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playRescue();
      const baseVeh = this.garageBase.vehicle;
      const cap = baseVeh.spec.maxSeats;
      if (baseVeh.passengerRoster.length < cap) {
        const coats = [0xe67e22, 0x10b981, 0xec4899, 0x8b5cf6, 0x06b6d4, 0xf59e0b, 0x3b82f6];
        const hats = [0x3b82f6, 0xf1f5f9, 0xfacc15, 0x38bdf8, 0x16a34a, 0x0ea5e9, 0xd97925];
        const idx = baseVeh.passengerRoster.length;
        baseVeh.addPassengerVisual(coats[idx % coats.length], hats[idx % hats.length]);
        this.showToast(`Test yolcusu bindirildi (${idx + 1}/${cap}). İç kabin veya arkadan gör!`, 'seat');
      } else {
        baseVeh.clearPassengers();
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

  _handleLockedMouseLook(dx, dy) {
    if (this.state !== 'playing' && this.state !== 'base' && this.state !== 'cabin') return;
    const activeInVehicle = this.state === 'base' ? this.baseInVehicle : this.state === 'playing' ? this.inVehicle : false;
    const activePlayer =
      this.state === 'cabin'
        ? this.cabinInterior.player
        : this.state === 'base'
          ? this.garageBase.player
          : this.player;
    if (this.cameraRig.mode === 'fp') {
      if (activeInVehicle) {
        this.cameraRig.addHeadLook(-dx * 0.0026, -dy * 0.0022);
      } else if (activePlayer) {
        activePlayer.applyLookDelta(dx, dy);
      }
      return;
    }
    if (this.state === 'playing' && !activeInVehicle) {
      this._pointerNdc.x = THREE.MathUtils.clamp(
        this._pointerNdc.x + (dx / Math.max(1, window.innerWidth)) * 2.2,
        -0.95,
        0.95
      );
      this._pointerNdc.y = THREE.MathUtils.clamp(
        this._pointerNdc.y - (dy / Math.max(1, window.innerHeight)) * 2.2,
        -0.95,
        0.95
      );
      this._hasPointerAim = true;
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
    const activeInVehicle = this.state === 'base' ? this.baseInVehicle : this.state === 'playing' ? this.inVehicle : false;
    const inVehicleFps = activeInVehicle && this.cameraRig.mode === 'fp';
    if (!inVehicleFps) {
      if (code === 'ArrowUp') this.input.forward = pressed;
      if (code === 'ArrowDown') this.input.backward = pressed;
      if (code === 'ArrowLeft') this.input.left = pressed;
      if (code === 'ArrowRight') this.input.right = pressed;
    }

    if (code === 'ShiftLeft' || code === 'ShiftRight') this.input.sprint = pressed;
    if (code === 'Space') this.input.drift = pressed;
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
  }

  playTitleCinematic() {
    this.sound.unlock();
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    this._clearInput();
    this._introReturnToRun = false;
    this._introTargetAfter = 'garage';
    this.state = 'intro';
    this.ui.startOverlay.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
    this.introCinematic.start();
  }

  startGame() {
    this.deployToLevel({ playIntroIfFirst: true });
  }

  deployToLevel({ playIntroIfFirst = false } = {}) {
    this.sound.unlock();
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    this._clearInput();

    // Enforce unlocked vehicle & level invariants from SaveManager
    const save = this.saveManager.state;
    const vehStatus = getVehicleUnlockStatus(save.selectedModelId, save);
    this.selectedModelId = vehStatus.unlocked ? save.selectedModelId : 'pickup';
    this.selectedUpgrades = { ...save.selectedUpgrades };
    this.selectedPaintHex = save.selectedPaintHex;
    const lvlStatus = getLevelStatus(save.selectedLevelId, save);
    this.selectedLevelId = lvlStatus.unlocked ? save.selectedLevelId : LEVELS[0].id;
    this.activeLevelConfig = getLevelConfig(this.selectedLevelId);

    this._baseCalloutEls = null;
    this._cabinCalloutEls = null;
    this._buildLevelScene(this.activeLevelConfig);

    this.ui.hud.classList.remove('is-base-mode');
    this.ui.hud.classList.remove('is-cabin-mode');
    this.ui.endOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.choiceModal.classList.add('hidden');
    this.ui.garageOverlay.classList.add('hidden');
    this.ui.cabinOverlay?.classList.add('hidden');
    this.ui.startOverlay.classList.add('hidden');

    if (playIntroIfFirst && save.stats.totalRuns === 0 && !this._hasPlayedIntroThisSession) {
      this._hasPlayedIntroThisSession = true;
      this._introReturnToRun = false;
      this._introTargetAfter = 'playing';
      this.state = 'intro';
      this.ui.hud.classList.add('hidden');
      this.fpLook?.sync();
      this.introCinematic.start();
      return;
    }

    this._enterGameplayAfterBuild();
  }

  _enterGameplayAfterBuild() {
    this._clearInput();
    this.state = 'playing';
    this.ui.hud.classList.remove('is-base-mode');
    this.ui.hud.classList.remove('is-cabin-mode');
    this.ui.hud.classList.remove('hidden');
    this.cameraRig.initialized = false;
    this.fpLook?.sync();
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(true, { ducked: false });
    this._lastInVehicleUI = null;
    this._syncPauseButton();
    this._renderSeatPips();
    this._updateHUD(this.vehicle.position);
    this.showToast(
      `${this.activeLevelConfig.name} başladı (${this.vehicle.spec.name}).`,
      'car'
    );
  }

  replayIntro() {
    this.sound.unlock();
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    this._clearInput();
    this._introReturnToRun = true;
    this._introTargetAfter = 'playing';
    this.state = 'intro';
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
    this.sound.updateEngine(0, false, false);
    this.introCinematic.start();
  }

  _enterGameplayFromIntro() {
    this._clearInput();
    if (this._introTargetAfter === 'garage') {
      this._introTargetAfter = 'playing';
      this.enterBaseMap('title');
      return;
    }
    this.state = 'playing';
    this.ui.hud.classList.remove('is-base-mode');
    this.ui.hud.classList.remove('hidden');
    this.cameraRig.initialized = false;
    this.fpLook?.sync();
    this.sound.setBgmActive(true, { ducked: false });
    this._syncPauseButton();
    this._renderSeatPips();
    this._updateHUD(this.inVehicle ? this.vehicle.position : this.player.position);

    if (!this._introReturnToRun) {
      // Carry forward gentle getaway momentum seamlessly out of the cinematic!
      this.vehicle.speed = 7.5;
      this.showToast(`${this.activeLevelConfig.name} — ${this.vehicle.spec.name} yolda!`, 'car');
    } else {
      this.showToast('Kaçışa devam ediliyor.', 'car');
    }
    this._introReturnToRun = false;
  }

  abortLevelToBase() {
    if (this.state !== 'paused' && this.state !== 'playing') return;
    this.sound.unlock();
    this.sound.updateEngine(0, false, false);
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    this._clearInput();
    // Abandoning mid-level forfeits unextracted runLoot cleanly!
    this.runLoot = createEmptyMaterials();
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
    this.enterBaseMap('title');
    this.showToast('Görev iptal edildi — tahliye edilmeyen sefer ganimeti kaybedildi.', 'horde');
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.fpLook?.sync();
      this._clearInput();
      this.sound.updateEngine(0, false, false);
      this.sound.setBgmActive(false);
      this.ui.pauseZone.textContent = `Bölge: ${this.currentZoneName}`;
      this._renderPauseCrew();
      this._syncPauseAudioUI();
      this.ui.pauseOverlay.classList.remove('hidden');
      this._syncPauseButton();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.fpLook?.sync();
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

  _renderSeatPips() {
    const count = this.passengers.length;
    const maxSeats = this.vehicle ? this.vehicle.spec.maxSeats : VEHICLE.MAX_SEATS;
    const total = Math.max(maxSeats, count);
    let html = '';
    for (let i = 0; i < total; i++) {
      const cls = i < count ? (i >= maxSeats ? 'seat-pip overload' : 'seat-pip filled') : 'seat-pip';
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

  _syncBaseVehicleToSave() {
    const save = this.saveManager.state;
    const vehStatus = getVehicleUnlockStatus(save.selectedModelId, save);
    this.selectedModelId = vehStatus.unlocked ? save.selectedModelId : 'pickup';
    this.selectedUpgrades = { ...save.selectedUpgrades };
    this.selectedPaintHex = save.selectedPaintHex;
    const lvlStatus = getLevelStatus(save.selectedLevelId, save);
    this.selectedLevelId = lvlStatus.unlocked ? save.selectedLevelId : LEVELS[0].id;
    this.activeLevelConfig = getLevelConfig(this.selectedLevelId);

    const baseStage = getBaseStage(save.baseLevel);
    const bonuses = baseStage.functionalBonuses || {};
    this.garageBase.rebuildBaseStage(save.baseLevel);
    this.garageBase.setPreviewVehicle({
      modelId: this.selectedModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
      locked: false,
    });
    const baseVeh = this.garageBase.vehicle;
    baseVeh.baseSpeedMult = bonuses.speedMult || 1.0;
    baseVeh.maxHull += bonuses.hullBonus || 0;
    baseVeh.hull = baseVeh.maxHull;
    baseVeh.maxBattery += bonuses.batteryBonus || 0;
    baseVeh.battery = baseVeh.maxBattery;
    baseVeh.clearPassengers();
    return { save, baseStage };
  }

  enterBaseMap(fromState = 'title') {
    if (fromState !== 'title' && fromState !== 'ended') {
      return;
    }
    this.sound.unlock();
    this.sound.updateEngine(0, false, false);
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    this._clearInput();
    this.garageReturnState = fromState;
    this.garageCockpitPreview = false;
    this.garageWideView = false;

    const { baseStage } = this._syncBaseVehicleToSave();
    this.cabinInterior.rebuildStage(baseStage.level);
    this.garageBase.resetVehicleToBay();
    this.garageBase.spawnPlayerInYard();
    this.garageBase.vehicle.setDriverVisible(false);
    this.garageBase.vehicle.setHandsVisible(false);
    this.garageBase.player.group.visible = true;
    if (this.garageBase.player.headGroup) this.garageBase.player.headGroup.visible = this.cameraRig.mode !== 'fp';

    this.baseInVehicle = false;
    this._cabinCooldown = 1.0;
    this._gateCooldown = 1.0;
    this._cabinCalloutEls = null;
    this._lastInVehicleUI = null;
    this._partStripHash = '';
    this.cameraRig.initialized = false;
    this.cameraRig.resetHeadLook();

    this.state = 'base';
    this.ui.startOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.endOverlay.classList.add('hidden');
    this.ui.choiceModal.classList.add('hidden');
    this.ui.garageOverlay.classList.add('hidden');
    this.ui.cabinOverlay?.classList.add('hidden');
    this.ui.partDamageStrip?.classList.add('hidden');
    if (this.ui.zombieTagLayer) this.ui.zombieTagLayer.innerHTML = '';
    this.ui.hud.classList.remove('is-cabin-mode');
    this.ui.hud.classList.add('is-base-mode');
    this.ui.hud.classList.remove('hidden');

    this._mountBaseCallouts();
    this._renderBaseSeatPips();
    this._updateBaseHUD();
    this.fpLook?.sync();

    this.showToast(
      `${baseStage.name} (Üs Lv.${baseStage.level}) — Kulübeye (Dr. Selin) gir, Garaj Tezgahında [F] aracı modifiye et veya [E] ile araca bin.`,
      'garage'
    );
  }

  toggleBaseVehicle() {
    if (this.state !== 'base') return;
    const veh = this.garageBase.vehicle;
    const ply = this.garageBase.player;
    if (this.baseInVehicle) {
      veh.speed = 0;
      const exitPos = veh.getExitPosition(this.garageBase.colliders || []);
      ply.spawnAt(exitPos, veh.yaw);
      ply.group.visible = true;
      if (ply.headGroup) ply.headGroup.visible = this.cameraRig.mode !== 'fp';
      veh.setDriverVisible(false);
      veh.setHandsVisible(false);
      this.baseInVehicle = false;
      this.cameraRig.resetHeadLook();
      this.sound.playDoorToggle(false);
      this.showToast('Araçtan indin. Soldaki Kulübeye veya Garaj Tezgahına yürüyebilirsin.', 'foot');
    } else {
      const dist = Math.hypot(ply.position.x - veh.position.x, ply.position.z - veh.position.z);
      if (dist <= PLAYER.ENTER_EXIT_RADIUS + 0.6) {
        ply.hideInVehicle();
        veh.setDriverVisible(this.cameraRig.mode !== 'fp');
        veh.setHandsVisible(true);
        this.baseInVehicle = true;
        this.cameraRig.resetHeadLook();
        this.sound.playDoorToggle(true);
        this.showToast(`${veh.spec.name} aracına bindin! Kuzey Kapısından sürerek sefere çık.`, 'car');
      } else {
        this.showToast('Araca binmek için biraz daha yaklaş.', 'car');
      }
    }
  }

  tryInteractBaseContext() {
    if (this.state !== 'base') return;
    const ply = this.garageBase.player;
    const veh = this.garageBase.vehicle;
    if (!this.baseInVehicle && (this.garageBase.isNearCabinDoorPrompt(ply.position) || this.garageBase.isPlayerNearCabinDoor(ply.position))) {
      this.enterCabinInterior();
      return;
    }
    if (!this.baseInVehicle && this.garageBase.isNearGarageBenchPrompt(ply.position)) {
      this.openGarage('base');
      return;
    }
    if (this.baseInVehicle && (this.garageBase.isNearExitGatePrompt(veh.position) || this.garageBase.isInExitGate(veh.position))) {
      this.ui.hud.classList.remove('is-base-mode');
      this._baseCalloutEls = null;
      this.deployToLevel({ playIntroIfFirst: true });
      return;
    }
    if (!this.baseInVehicle && this.garageBase.isNearExitGatePrompt(ply.position)) {
      this.showToast('Sefere çıkmak için önce [E] ile garajdaki aracına binmelisin!', 'car');
    }
  }

  _mountBaseCallouts() {
    this.ui.calloutLayer.innerHTML = '';
    const anchors = [
      {
        label: 'BİLİM KULÜBESİ (İÇ MEKAN)',
        ico: 'lab',
        worldPos: new THREE.Vector3(BASE_CABIN_DOOR_POS.x - 1.1, 3.05, BASE_CABIN_DOOR_POS.z),
      },
      {
        label: 'ARAÇ GARAJI (ARABALAR)',
        ico: 'garage',
        worldPos: new THREE.Vector3(BASE_GARAGE_BENCH_POS.x, 2.35, BASE_GARAGE_BENCH_POS.z),
      },
      {
        label: 'SEFER ÇIKIŞ KAPISI',
        ico: 'extract',
        worldPos: new THREE.Vector3(BASE_EXIT_GATE_POS.x, 3.85, BASE_EXIT_GATE_POS.z + 1.2),
      },
    ];
    this._baseCalloutEls = anchors.map((a) => {
      const el = document.createElement('div');
      el.className = 'shout-bubble hidden';
      el.innerHTML = `${icon(a.ico, 13)}<span>${a.label}</span>`;
      this.ui.calloutLayer.appendChild(el);
      return { el, worldPos: a.worldPos };
    });
  }

  _updateBaseCallouts() {
    if (!this._baseCalloutEls) return;
    const active = this.state === 'base';
    const focus = this.baseInVehicle ? this.garageBase.vehicle.position : this.garageBase.player.position;
    for (let i = 0; i < this._baseCalloutEls.length; i++) {
      const item = this._baseCalloutEls[i];
      if (!active) {
        item.el.classList.add('hidden');
        continue;
      }
      const dist = Math.hypot(focus.x - item.worldPos.x, focus.z - item.worldPos.z);
      if (dist > 34) {
        item.el.classList.add('hidden');
        continue;
      }
      const proj = item.worldPos.clone().project(this.camera);
      if (proj.z > 1 || Math.abs(proj.x) > 1.04 || Math.abs(proj.y) > 1.04) {
        item.el.classList.add('hidden');
        continue;
      }
      const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;
      item.el.style.left = `${x}px`;
      item.el.style.top = `${y + Math.sin(this.elapsedTime * 3.5 + i) * 2.5}px`;
      item.el.style.opacity = `${THREE.MathUtils.clamp(1.2 - dist / 34, 0.4, 1)}`;
      item.el.classList.remove('hidden');
    }
  }

  _renderBaseSeatPips() {
    const veh = this.garageBase.vehicle;
    const maxSeats = veh ? veh.spec.maxSeats : VEHICLE.MAX_SEATS;
    let html = '';
    for (let i = 0; i < maxSeats; i++) {
      html += '<span class="seat-pip"></span>';
    }
    this.ui.seatPips.innerHTML = html;
    this.ui.valSeats.textContent = `0/${maxSeats}`;
  }

  _updateBaseHUD() {
    const veh = this.garageBase.vehicle;
    const ply = this.garageBase.player;
    const save = this.saveManager.state;
    const lvlCfg = getLevelConfig(save.selectedLevelId);
    const shortCarName = veh.spec.name.split(' ')[0];

    if (this._lastInVehicleUI !== this.baseInVehicle) {
      this._lastInVehicleUI = this.baseInVehicle;
      this.ui.icoMode.innerHTML = icon(this.baseInVehicle ? 'car' : 'foot', 14);
      this.ui.icoMode.classList.toggle('is-foot', !this.baseInVehicle);
      this.ui.icoDoor.innerHTML = icon(this.baseInVehicle ? 'doorExit' : 'doorEnter', 17);
      this.ui.carToggleLabel.textContent = this.baseInVehicle ? 'İN' : 'BİN';
    }
    this.ui.modeLabel.textContent = this.baseInVehicle ? shortCarName : 'ÜS / YAYA';

    const kmh = this.baseInVehicle
      ? Math.round(Math.abs(veh.speed) * 3.1)
      : Math.round(ply.currentSpeed * 2.1);
    this.ui.speedReadout.textContent = `${kmh} KM/S`;

    const batPct = Math.round((veh.battery / veh.maxBattery) * 100);
    const hullPct = Math.round((veh.hull / veh.maxHull) * 100);
    const hpPct = Math.round(ply.health);
    this.ui.barBattery.style.width = `${batPct}%`;
    this.ui.valBattery.textContent = `${Math.round(veh.battery)}`;
    this.ui.barHull.style.width = `${hullPct}%`;
    this.ui.barHull.className = 'meter-fill f-ochre';
    this.ui.valHull.textContent = `${Math.round(veh.hull)}`;
    this.ui.valHull.classList.remove('is-broken');
    this.ui.barHealth.style.width = `${hpPct}%`;
    this.ui.valHealth.textContent = `${hpPct}`;
    const stamPct = Math.round(ply.stamina);
    this.ui.staminaRow.classList.toggle('hidden', this.baseInVehicle);
    this.ui.barStamina.style.width = `${stamPct}%`;
    this.ui.valStamina.textContent = `${stamPct}`;
    this.ui.footStatusStrip.classList.add('hidden');

    // In Base Map, display persistent warehouse stash counts in top-right counters
    this.ui.valRep.textContent = `${save.stats?.bestReputation || 50}`;
    if (this.ui.valLootScrap) this.ui.valLootScrap.textContent = `${save.materials.scrap || 0}`;
    if (this.ui.valLootMetal) this.ui.valLootMetal.textContent = `${save.materials.metal || 0}`;
    if (this.ui.valLootParts) this.ui.valLootParts.textContent = `${save.materials.parts || 0}`;
    if (this.ui.valLootFuel) this.ui.valLootFuel.textContent = `${save.materials.fuel || 0}`;

    const carDist = !this.baseInVehicle
      ? Math.hypot(ply.position.x - veh.position.x, ply.position.z - veh.position.z)
      : Infinity;

    if (!this.baseInVehicle && this.garageBase.isNearCabinDoorPrompt(ply.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('lab', 16)}<span>Bilim Kulübesi (İç Mekan) — [F] veya Kapıdan İçeri Gir</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.baseInVehicle && this.garageBase.isNearGarageBenchPrompt(ply.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('garage', 16)}<span>Araç Garajı Tezgahı — [F] Araç Seç / Kilit Aç / Modifiye Et</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (this.baseInVehicle && this.garageBase.isNearExitGatePrompt(veh.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('extract', 16)}<span>${lvlCfg.name} — [F] veya İleri Sürerek Seferi Başlat</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.baseInVehicle && this.garageBase.isNearExitGatePrompt(ply.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('car', 16)}<span>Kuzey Sefer Kapısı — Sefere çıkmak için önce [E] ile aracına bin</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.baseInVehicle && carDist <= PLAYER.ENTER_EXIT_RADIUS + 0.8) {
      this.ui.contextPrompt.innerHTML = `${icon('car', 16)}<span>${veh.spec.name} aracına binmek için [E] tuşuna bas</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else {
      this.ui.contextPrompt.classList.add('hidden');
    }
  }

  enterCabinInterior() {
    if (this.state !== 'base') return;
    this.sound.unlock();
    this.sound.updateEngine(0, false, false);
    this._clearInput();

    const save = this.saveManager.state;
    this.cabinInterior.rebuildStage(save.baseLevel);
    this.cabinInterior.spawnPlayerAtEntrance();
    this.cabinInterior.player.group.visible = true;
    if (this.cabinInterior.player.headGroup) this.cabinInterior.player.headGroup.visible = this.cameraRig.mode !== 'fp';

    this._baseCalloutEls = null;
    this._cabinDoorCooldown = 1.2;
    this.cameraRig.initialized = false;
    this.cameraRig.resetHeadLook();

    this.state = 'cabin';
    this.ui.startOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.garageOverlay.classList.add('hidden');
    this.ui.cabinOverlay?.classList.add('hidden');
    this.ui.hud.classList.remove('is-base-mode');
    this.ui.hud.classList.add('is-cabin-mode');
    this.ui.hud.classList.remove('hidden');

    this._mountCabinCallouts();
    this._updateCabinHUD();
    this.fpLook?.sync();
    this.showToast('Bilim Kulübesine girdin. Dr. Selin Demir tezgahın başında!', 'lab');
  }

  exitCabinToYard() {
    if (this.state !== 'cabin' && this.state !== 'cabin_ui') return;
    this.sound.unlock();
    this._clearInput();
    this.ui.cabinOverlay?.classList.add('hidden');
    this._cabinCalloutEls = null;

    this._syncBaseVehicleToSave();
    this.garageBase.resetVehicleToBay();
    this.garageBase.placePlayerOutsideCabinDoor();
    this.garageBase.vehicle.setDriverVisible(false);
    this.garageBase.vehicle.setHandsVisible(false);
    this.garageBase.player.group.visible = true;
    if (this.garageBase.player.headGroup) this.garageBase.player.headGroup.visible = this.cameraRig.mode !== 'fp';
    this.baseInVehicle = false;
    this._cabinCooldown = 2.0;
    this._gateCooldown = 1.0;
    this._lastInVehicleUI = null;
    this.cameraRig.initialized = false;
    this.cameraRig.resetHeadLook();

    this.state = 'base';
    this.ui.hud.classList.remove('is-cabin-mode');
    this.ui.hud.classList.add('is-base-mode');
    this.ui.hud.classList.remove('hidden');
    this._mountBaseCallouts();
    this._renderBaseSeatPips();
    this._updateBaseHUD();
    this.fpLook?.sync();
    this.showToast('Üs Avlusuna çıktın. Sağdaki Garajda aracını hazırlayıp sefere çıkabilirsin.', 'garage');
  }

  tryInteractCabinContext() {
    if (this.state !== 'cabin') return;
    const ply = this.cabinInterior.player;
    if (this.cabinInterior.isNearWorkbenchPrompt(ply.position)) {
      this.openCabinWorkshop();
      return;
    }
    if (this.cabinInterior.isNearExitDoorPrompt(ply.position) || this.cabinInterior.isAtExitDoor(ply.position)) {
      this.exitCabinToYard();
    }
  }

  openCabinWorkshop() {
    if (this.state !== 'cabin') return;
    this.sound.unlock();
    this._clearInput();
    this._confirmResetSave = false;
    this.state = 'cabin_ui';
    this.fpLook?.sync();
    this.ui.hud.classList.add('hidden');
    this.ui.cabinOverlay?.classList.remove('hidden');
    this._renderCabinWorkshopUI();
  }

  closeCabinWorkshop() {
    if (this.state !== 'cabin_ui') return;
    this.ui.cabinOverlay?.classList.add('hidden');
    this.cabinInterior.player.group.visible = true;
    if (this.cabinInterior.player.headGroup) this.cabinInterior.player.headGroup.visible = this.cameraRig.mode !== 'fp';
    this.cameraRig.initialized = false;
    this.state = 'cabin';
    this.ui.hud.classList.add('is-cabin-mode');
    this.ui.hud.classList.remove('hidden');
    this._mountCabinCallouts();
    this._updateCabinHUD();
    this.fpLook?.sync();
  }

  _mountCabinCallouts() {
    this.ui.calloutLayer.innerHTML = '';
    const anchors = [
      {
        label: 'DR. SELİN · BİLİM ATÖLYESİ',
        ico: 'lab',
        worldPos: new THREE.Vector3(CABIN_SCIENTIST_POS.x, 2.25, CABIN_SCIENTIST_POS.z),
      },
      {
        label: 'AVLÜYA ÇIKIŞ KAPISI',
        ico: 'doorExit',
        worldPos: new THREE.Vector3(CABIN_EXIT_POS.x, 2.1, CABIN_EXIT_POS.z),
      },
    ];
    this._cabinCalloutEls = anchors.map((a) => {
      const el = document.createElement('div');
      el.className = 'shout-bubble hidden';
      el.innerHTML = `${icon(a.ico, 13)}<span>${a.label}</span>`;
      this.ui.calloutLayer.appendChild(el);
      return { el, worldPos: a.worldPos };
    });
  }

  _updateCabinCallouts() {
    if (!this._cabinCalloutEls) return;
    const active = this.state === 'cabin';
    for (let i = 0; i < this._cabinCalloutEls.length; i++) {
      const item = this._cabinCalloutEls[i];
      if (!active) {
        item.el.classList.add('hidden');
        continue;
      }
      const proj = item.worldPos.clone().project(this.camera);
      if (proj.z > 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
        item.el.classList.add('hidden');
        continue;
      }
      const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;
      item.el.style.left = `${x}px`;
      item.el.style.top = `${y + Math.sin(this.elapsedTime * 3.4 + i) * 2.5}px`;
      item.el.style.opacity = '1';
      item.el.classList.remove('hidden');
    }
  }

  _updateCabinHUD() {
    const ply = this.cabinInterior.player;
    const save = this.saveManager.state;
    this.ui.icoMode.innerHTML = icon('foot', 14);
    this.ui.icoMode.classList.add('is-foot');
    this.ui.modeLabel.textContent = 'KULÜBE';
    this.ui.speedReadout.textContent = `${Math.round(ply.currentSpeed * 2.1)} KM/S`;

    const hpPct = Math.round(ply.health);
    this.ui.barHealth.style.width = `${hpPct}%`;
    this.ui.valHealth.textContent = `${hpPct}`;
    const stamPct = Math.round(ply.stamina);
    this.ui.staminaRow.classList.remove('hidden');
    this.ui.barStamina.style.width = `${stamPct}%`;
    this.ui.valStamina.textContent = `${stamPct}`;
    this.ui.footStatusStrip.classList.add('hidden');

    this.ui.valRep.textContent = `${save.stats?.bestReputation || 50}`;
    if (this.ui.valLootScrap) this.ui.valLootScrap.textContent = `${save.materials.scrap || 0}`;
    if (this.ui.valLootMetal) this.ui.valLootMetal.textContent = `${save.materials.metal || 0}`;
    if (this.ui.valLootParts) this.ui.valLootParts.textContent = `${save.materials.parts || 0}`;
    if (this.ui.valLootFuel) this.ui.valLootFuel.textContent = `${save.materials.fuel || 0}`;

    if (this.cabinInterior.isNearWorkbenchPrompt(ply.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('lab', 16)}<span>Dr. Selin Demir — [F] Üs Geliştirme &amp; Sefer Planı</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (this.cabinInterior.isNearExitDoorPrompt(ply.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('doorExit', 16)}<span>Kulübe Çıkış Kapısı — [F] veya Yürüyerek Üs Avlusuna Çık</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else {
      this.ui.contextPrompt.classList.add('hidden');
    }
  }

  _renderCabinWorkshopUI() {
    const save = this.saveManager.state;
    const baseStage = getBaseStage(save.baseLevel);
    const nextStage = getNextBaseStage(save.baseLevel);

    this.ui.cabinTabs?.querySelectorAll('.g-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === this.cabinTab);
    });
    this.ui.cabinTabBase?.classList.toggle('hidden', this.cabinTab !== 'base');
    this.ui.cabinTabLevels?.classList.toggle('hidden', this.cabinTab !== 'levels');

    if (this.ui.cabinBaseLevelTag) {
      this.ui.cabinBaseLevelTag.textContent = `ÜS LV.${baseStage.level}/${BASE_STAGES.length}`;
    }
    if (this.ui.cabinBaseName) {
      this.ui.cabinBaseName.textContent = baseStage.name;
    }
    if (this.ui.cabinStashBar) {
      this.ui.cabinStashBar.innerHTML = MATERIAL_DEFS.map(
        (m) =>
          `<span class="stash-pill" title="${m.desc}">${icon(m.icon, 12)}<span>${m.name}: <strong>${save.materials[m.id] || 0}</strong></span></span>`
      ).join('');
    }

    const scientistLines = {
      1: '“Şu an derme çatma bir barakadayız. Bölümlerden hurda, metal ve parça toplarsan hem laboratuvarı hem dışarıdaki araç garajını güçlendirebilirim.”',
      2: '“Güneş enerjisi ve yeni kaynak tezgahı devrede! Artık daha sağlam araç şasileri açabilir ve yeni vadi sektörlerini inceleyebiliriz.”',
      3: '“Sensörler ve laboratuvar analiz raflarımız aktif. Kıyı otoyolu üzerinden daha zengin tahliye malzemeleri çekebiliriz.”',
      4: '“Tam teşekküllü araştırma ve komuta üssüne ulaştık! Dışarıdaki garajdan istediğin zırhlı aracı seçip tahliye hattını başlat.”',
    };
    const lr = save.lastRun;
    if (this.ui.cabinScientistQuote) {
      if (lr && (lr.outcome === 'completed' || lr.outcome === 'extracted')) {
        const tag = lr.outcome === 'completed' ? 'tamamlandı' : 'güvenli tahliye edildi';
        const lvlLabel = lr.levelName || getLevelConfig(lr.levelId).name;
        const rescueTxt =
          lr.rescuedCount > 0
            ? `${lr.rescuedCount} kişi kurtardık${lr.rescuedNames.length ? ` (${lr.rescuedNames.join(', ')})` : ''}`
            : 'ekip kayıpsız döndü';
        this.ui.cabinScientistQuote.textContent = `“${lvlLabel} ${tag}! ${rescueTxt} ve malzemeleri depoya aktardık. Kayıtlar masanda hazır.”`;
      } else if (lr && lr.outcome === 'failed') {
        const lvlLabel = lr.levelName || getLevelConfig(lr.levelId).name;
        this.ui.cabinScientistQuote.textContent = `“${lvlLabel} seferinde sürü yolu kesti; çantadaki malzemeler kayboldu ama üs depomuz ve önceki kayıtlar güvende.”`;
      } else {
        this.ui.cabinScientistQuote.textContent = scientistLines[baseStage.level] || scientistLines[1];
      }
    }

    // TAB 1: BASE PROGRESSION + EXPEDITION / RESCUE REPORT
    if (this.ui.cabinTabBase) {
      const nextCanAfford = nextStage ? canAfford(save.materials, nextStage.upgradeCost) : false;
      const activeFeatures = (baseStage.unlockedFeaturesText || []).map((t) => `<li>${t}</li>`).join('');
      const st = save.stats || {};
      const lrLootChips = lr
        ? MATERIAL_DEFS.map((m) => {
            const v = lr.bankedMaterials?.[m.id] || 0;
            return v > 0 ? `<span class="cost-chip ok">${icon(m.icon, 11)}<span>+${v} ${m.name}</span></span>` : '';
          })
            .filter(Boolean)
            .join('')
        : '';
      const rosterHtml =
        save.rescuedRoster && save.rescuedRoster.length > 0
          ? `<div class="crew-roster-row"><span class="crew-roster-lbl">Kurtarılanlar:</span> ${save.rescuedRoster
              .map((n) => `<span class="crew-badge">${icon('seat', 11)}<span>${n}</span></span>`)
              .join('')}</div>`
          : '';
      const lastRunHtml = lr
        ? `
          <div class="last-run-box ${lr.outcome === 'failed' ? 'is-fail' : 'is-win'}">
            <div class="lr-head">
              <span>SON SEFER: ${lr.levelName || getLevelConfig(lr.levelId).name}</span>
              <span class="lr-tag">${lr.outcome === 'completed' ? 'TAMAMLANDI' : lr.outcome === 'extracted' ? 'TAHLİYE' : 'KESİLDİ'}</span>
            </div>
            <div class="lr-meta">
              Kurtarılan: <strong>${lr.rescuedCount} Kişi</strong>${lr.rescuedNames.length ? ` (${lr.rescuedNames.join(', ')})` : ''} · İtibar: <strong>${lr.reputation}</strong>
            </div>
            ${lrLootChips ? `<div class="cost-row">${lrLootChips}</div>` : '<div class="lr-meta">Malzeme aktarımı yok</div>'}
          </div>`
        : '<div class="lr-empty">Henüz tamamlanan veya tahliye edilen bir sefer yok. Aracınla Kuzey Kapısından çıkarak ilk raporu getir!</div>';

      const reportHtml = `
        <div class="base-stage-card is-report">
          <div class="bsc-head">
            <span class="bsc-title">SEFER &amp; KURTARMA KAYDI</span>
            <span class="bsc-badge">${save.completedLevels.length}/${LEVELS.length} BÖLÜM</span>
          </div>
          <div class="report-metrics-grid">
            <div class="rm-tile"><span class="rm-val">${st.totalRescued || 0}</span><span class="rm-lbl">Kurtarılan Kişi</span></div>
            <div class="rm-tile"><span class="rm-val">${(st.totalCompletions || 0) + (st.totalExtractions || 0)}</span><span class="rm-lbl">Başarılı Dönüş</span></div>
            <div class="rm-tile"><span class="rm-val">${st.bestReputation || 50}</span><span class="rm-lbl">En İyi İtibar</span></div>
          </div>
          ${lastRunHtml}
          ${rosterHtml}
        </div>`;

      const nextHtml = nextStage
        ? `
        <div class="base-stage-card is-next">
          <div class="bsc-head">
            <span class="bsc-title">SONRAKİ AŞAMA: ${nextStage.name}</span>
            <span class="bsc-badge">LV.${nextStage.level}</span>
          </div>
          <div class="bsc-desc">${nextStage.description}</div>
          <ul class="bsc-list">${nextStage.unlockedFeaturesText.map((t) => `<li>${t}</li>`).join('')}</ul>
          <div class="cost-row">${this._formatCostChips(nextStage.upgradeCost, save.materials)}</div>
          <button id="btn-upgrade-base" class="cta-btn cta-primary" ${nextCanAfford ? '' : 'disabled'}>
            <span>${nextCanAfford ? `ÜSSÜ GELİŞTİR (LV.${nextStage.level})` : 'YETERSİZ MALZEME'}</span>
          </button>
        </div>`
        : `
        <div class="base-stage-card is-max">
          <div class="bsc-head">
            <span class="bsc-title">ÜS MAKSİMUM SEVİYEDE!</span>
            <span class="bsc-badge">LV.${baseStage.level}</span>
          </div>
          <div class="bsc-desc">Kulübe laboratuvarı, araç hangarı, güneş enerjisi ve tahkimatlar tamamlandı.</div>
        </div>`;

      const roadmapHtml = BASE_STAGES.map((st) => {
        const done = save.baseLevel > st.level;
        const curr = save.baseLevel === st.level;
        return `
          <div class="roadmap-row ${done ? 'done' : curr ? 'current' : ''}">
            <span>LV.${st.level} · ${st.name}</span>
            <span>${done ? 'TAMAM ✓' : curr ? 'AKTİF' : 'KİLİTLİ'}</span>
          </div>`;
      }).join('');

      this.ui.cabinTabBase.innerHTML = `
        ${reportHtml}
        <div class="base-stage-card">
          <div class="bsc-head">
            <span class="bsc-title">${baseStage.name}</span>
            <span class="bsc-badge">AKTİF · LV.${baseStage.level}</span>
          </div>
          <div class="bsc-desc">${baseStage.description}</div>
          <ul class="bsc-list">${activeFeatures}</ul>
        </div>
        ${nextHtml}
        <div class="garage-sec-title">ÜS GELİŞİM AŞAMALARI</div>
        ${roadmapHtml}
        <button id="btn-reset-save" class="reset-save-btn">
          ${this._confirmResetSave ? 'EMİN MİSİN? TÜM İLERLEMEYİ SIFIRLAMAK İÇİN TEKRAR TIKLA' : 'KAYDI SIFIRLA (YENİDEN BAŞLA)'}
        </button>
      `;

      document.getElementById('btn-upgrade-base')?.addEventListener('click', () => {
        const res = this.saveManager.upgradeBase();
        if (!res.ok) {
          this.showToast('Üs geliştirmek için yeterli malzeme yok.', 'horde');
          return;
        }
        this.sound.unlock();
        this.sound.playGarageInstall();
        this.sound.playVictory();
        this.cabinInterior.rebuildStage(res.stage.level);
        this.garageBase.rebuildBaseStage(res.stage.level);
        this.cabinInterior.spawnUpgradeCelebration();
        this.showToast(`Üs ve Kulübe Seviye ${res.stage.level} oldu: ${res.stage.name}!`, 'lab');
        this._renderCabinWorkshopUI();
      });

      document.getElementById('btn-reset-save')?.addEventListener('click', () => {
        if (!this._confirmResetSave) {
          this._confirmResetSave = true;
          this._renderCabinWorkshopUI();
          return;
        }
        this._confirmResetSave = false;
        const fresh = this.saveManager.reset();
        this.selectedModelId = fresh.selectedModelId;
        this.selectedUpgrades = { ...fresh.selectedUpgrades };
        this.selectedPaintHex = fresh.selectedPaintHex;
        this.selectedLevelId = fresh.selectedLevelId;
        this.garagePreviewModelId = this.selectedModelId;
        this.cabinInterior.rebuildStage(fresh.baseLevel);
        this.garageBase.rebuildBaseStage(fresh.baseLevel);
        this.garageBase.setPreviewVehicle({
          modelId: this.selectedModelId,
          upgrades: this.selectedUpgrades,
          paintHex: this.selectedPaintHex,
          locked: false,
        });
        this.showToast('Kayıt sıfırlandı — Derme Çatma Baraka Lv.1.', 'restart');
        this._renderCabinWorkshopUI();
      });
    }

    // TAB 2: EXPEDITION LEVELS
    if (this.ui.cabinTabLevels) {
      this.ui.cabinTabLevels.innerHTML = LEVELS.map((lvl) => {
        const st = getLevelStatus(lvl.id, save);
        const active = save.selectedLevelId === lvl.id;
        const rewardChips = MATERIAL_DEFS.map((m) => {
          const v = lvl.completionReward?.[m.id] || 0;
          return v > 0 ? `<span class="cost-chip ok">${icon(m.icon, 11)}<span>+${v} ${m.name}</span></span>` : '';
        })
          .filter(Boolean)
          .join('');
        return `
        <button class="level-card ${active ? 'active' : ''} ${st.unlocked ? '' : 'locked'}" data-level="${lvl.id}" ${st.unlocked ? '' : 'disabled'}>
          <div class="g-card-row">
            <span class="g-card-name">${st.unlocked ? (st.completed ? icon('check', 13) : icon('play', 12)) : icon('lock', 12)} ${lvl.name}</span>
            <span class="g-card-badge ${st.unlocked ? '' : 'is-locked'}">${active ? 'SEÇİLİ' : st.completed ? 'TAMAMLANDI' : st.unlocked ? 'AÇIK' : 'KİLİTLİ'}</span>
          </div>
          <div class="g-card-desc">${lvl.description}</div>
          <div class="req-row">
            <span class="req-pill ok">Sürü x${lvl.hordeSpeedMult.toFixed(2)}</span>
            <span class="req-pill ok">Ganimet x${lvl.lootRichness.toFixed(2)}</span>
            ${!st.minBaseMet ? `<span class="req-pill missing">Üs Lv.${lvl.minBaseLevel} Gerekli</span>` : ''}
            ${st.missingLevels.map((reqId) => `<span class="req-pill missing">${getLevelConfig(reqId).name.split(':')[0]} Tamamla</span>`).join('')}
          </div>
          <div class="cost-row">${rewardChips}</div>
        </button>`;
      }).join('');

      this.ui.cabinTabLevels.querySelectorAll('.level-card[data-level]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.saveManager.selectLevel(btn.dataset.level);
          if (!res.ok) return;
          this.selectedLevelId = this.saveManager.state.selectedLevelId;
          this.sound.unlock();
          this.sound.playPickup();
          this._renderCabinWorkshopUI();
        });
      });
    }

    const activeLvl = getLevelConfig(save.selectedLevelId);
    const activeVehSpec = VEHICLE_MODELS.find((m) => m.id === save.selectedModelId) || VEHICLE_MODELS[0];
    if (this.ui.cabinDeploySummary) {
      this.ui.cabinDeploySummary.textContent = `Sefer Planı: ${activeLvl.name} · Garajdaki Araç: ${activeVehSpec.name}`;
    }
  }

  openGarage(fromState) {
    // Hard architectural guard: Vehicle Garage can NEVER be entered mid-level (only from title, ended, or walkable Base Map)
    if (fromState !== 'title' && fromState !== 'ended' && fromState !== 'base') {
      return;
    }
    this.sound.unlock();
    this._clearInput();
    this.garageReturnState = fromState;
    this.garageCockpitPreview = false;
    this.garageWideView = false;
    this.ui.btnGarageCockpit.classList.remove('active');
    this.ui.btnGarageWide?.classList.remove('active');
    this.ui.btnGarageTurntable.classList.toggle('active', this.garageTurntable);

    const save = this.saveManager.state;
    this.selectedModelId = save.selectedModelId;
    this.selectedUpgrades = { ...save.selectedUpgrades };
    this.selectedPaintHex = save.selectedPaintHex;
    this.selectedLevelId = save.selectedLevelId;
    this.garagePreviewModelId = this.selectedModelId;

    this.garageBase.rebuildBaseStage(save.baseLevel);
    this.garageBase.resetVehicleToBay();
    this.garageBase.setPreviewVehicle({
      modelId: this.garagePreviewModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
      locked: false,
    });
    this.garageBase.vehicle.clearPassengers();
    this.garageBase.vehicle.setDriverVisible(true);
    this._fpLastMouse = null;

    this.state = 'garage';
    this.fpLook?.sync();
    this.sound.updateEngine(0, false, false);
    this.sound.setBgmActive(false);
    this.ui.startOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.endOverlay.classList.add('hidden');
    this.ui.hud.classList.add('hidden');
    this.ui.hud.classList.remove('is-base-mode');
    this.ui.hud.classList.remove('is-cabin-mode');
    this.ui.cabinOverlay?.classList.add('hidden');
    this.ui.garageOverlay.classList.remove('hidden');

    this._renderGarageUI();
  }

  closeGarage() {
    this.garageCockpitPreview = false;
    this.garageWideView = false;
    this.ui.garageOverlay.classList.add('hidden');
    this.cameraRig.initialized = false;
    this.cameraRig.resetHeadLook();
    this._syncBaseVehicleToSave();
    this.garageBase.resetVehicleToBay();
    this.garageBase.player.resetState();
    this.garageBase.player.spawnAt(
      new THREE.Vector3(BASE_GARAGE_BENCH_POS.x - 0.3, 0, BASE_GARAGE_BENCH_POS.z + 1.8),
      -Math.PI / 2
    );
    this.garageBase.vehicle.setDriverVisible(false);
    this.garageBase.vehicle.setHandsVisible(false);
    this.garageBase.player.group.visible = true;
    if (this.garageBase.player.headGroup) this.garageBase.player.headGroup.visible = this.cameraRig.mode !== 'fp';
    this.baseInVehicle = false;
    this._cabinCooldown = 1.2;
    this._gateCooldown = 1.0;
    this._lastInVehicleUI = null;

    this.state = 'base';
    this.ui.hud.classList.remove('is-cabin-mode');
    this.ui.hud.classList.add('is-base-mode');
    this.ui.hud.classList.remove('hidden');
    this._mountBaseCallouts();
    this._renderBaseSeatPips();
    this._updateBaseHUD();
    this.fpLook?.sync();
    this.showToast('Araç garajından avluya çıktın. [E] ile aracına binip Kuzey Kapısından sefere çıkabilirsin.', 'garage');
  }

  applyAndContinueFromGarage() {
    const previewStatus = getVehicleUnlockStatus(this.garagePreviewModelId, this.saveManager.state);
    if (!previewStatus.unlocked) {
      this.showToast('Önce kilidi açık bir araç seç veya bu aracın kilidini aç!', 'horde');
      return;
    }
    this.garageCockpitPreview = false;
    this.garageWideView = false;
    this._baseCalloutEls = null;
    this.ui.hud.classList.remove('is-base-mode');
    this.ui.garageOverlay.classList.add('hidden');
    this.deployToLevel({ playIntroIfFirst: true });
  }

  _formatCostChips(cost, stash) {
    return MATERIAL_DEFS.map((m) => {
      const need = Number(cost?.[m.id]) || 0;
      if (need <= 0) return '';
      const have = Number(stash?.[m.id]) || 0;
      const ok = have >= need;
      return `<span class="cost-chip ${ok ? 'ok' : 'missing'}" title="${m.name}">${icon(m.icon, 11)}<span>${m.name} ${have}/${need}</span></span>`;
    })
      .filter(Boolean)
      .join('');
  }

  _renderGarageUI() {
    const save = this.saveManager.state;
    const baseStage = getBaseStage(save.baseLevel);
    const previewStatus = getVehicleUnlockStatus(this.garagePreviewModelId, save);

    // Top-left Hangar Status & Warehouse Stash
    if (this.ui.garageBaseLevelTag) {
      this.ui.garageBaseLevelTag.textContent = `HANGAR LV.${baseStage.level}`;
    }
    if (this.ui.garageBaseName) {
      this.ui.garageBaseName.textContent = 'Araç Garajı & Modifiye';
    }
    if (this.ui.garageStashBar) {
      this.ui.garageStashBar.innerHTML = MATERIAL_DEFS.map(
        (m) =>
          `<span class="stash-pill" title="${m.desc}">${icon(m.icon, 12)}<span>${m.name}: <strong>${save.materials[m.id] || 0}</strong></span></span>`
      ).join('');
    }

    const baseVeh = this.garageBase.vehicle;
    const bonuses = baseStage.functionalBonuses || {};
    baseVeh.baseSpeedMult = bonuses.speedMult || 1.0;
    const spec = baseVeh.spec;
    const stats = baseVeh.getEffectiveStats();
    const effectiveHull = stats.maxHull + (bonuses.hullBonus || 0);
    const effectiveBat = stats.maxBattery + (bonuses.batteryBonus || 0);

    this.ui.garageVehicleName.textContent = spec.name;
    this.ui.garageVehicleLockPill?.classList.toggle('hidden', previewStatus.unlocked);
    this.ui.garageVehicleKicker.textContent = previewStatus.unlocked
      ? `${spec.kicker} · Sürükle: Döndür`
      : `KİLİTLİ · ${previewStatus.rule.unlockHint}`;

    this.ui.garageStatsBox.classList.remove('hidden');
    const pct = (val, max) => Math.min(100, Math.round((val / max) * 100));
    this.ui.garageStatsBox.innerHTML = `
      <div class="g-stat-item">
        <div class="g-stat-top"><span>HIZ</span><span>${Math.round(stats.maxSpeed * 3.1)} KM/S</span></div>
        <div class="g-stat-track"><div class="g-stat-fill" style="width:${pct(stats.maxSpeed, 35)}%;background:var(--ochre)"></div></div>
      </div>
      <div class="g-stat-item">
        <div class="g-stat-top"><span>DAYANIKLILIK</span><span>${effectiveHull}${bonuses.hullBonus ? ` (+${bonuses.hullBonus})` : ''}</span></div>
        <div class="g-stat-track"><div class="g-stat-fill" style="width:${pct(effectiveHull, 240)}%;background:var(--pine)"></div></div>
      </div>
      <div class="g-stat-item">
        <div class="g-stat-top"><span>KAPASİTE</span><span>${stats.maxSeats} KİŞİ</span></div>
        <div class="g-stat-track"><div class="g-stat-fill" style="width:${pct(stats.maxSeats, 7)}%;background:var(--teal)"></div></div>
      </div>
      <div class="g-stat-item">
        <div class="g-stat-top"><span>BATARYA &amp; ARAZİ</span><span>${effectiveBat} / x${stats.mudMult.toFixed(2)}</span></div>
        <div class="g-stat-track"><div class="g-stat-fill" style="width:${pct(stats.mudMult * 100, 175)}%;background:#0ea5e9"></div></div>
      </div>
    `;

    // VEHICLES & MODS ONLY (Base & Levels live inside Cabin Scientist Workshop!)
    this.ui.garageModels.innerHTML = VEHICLE_MODELS.map((m) => {
      const st = getVehicleUnlockStatus(m.id, save);
      const isSelected = m.id === this.selectedModelId;
      const isPreviewing = m.id === this.garagePreviewModelId;
      if (st.unlocked) {
        return `
        <button class="g-card-btn ${isSelected ? 'active' : ''}" data-model="${m.id}">
          <div class="g-card-row">
            <span class="g-card-name">${icon('check', 13)} ${m.name}</span>
            <span class="g-card-badge">${isSelected ? 'SEÇİLİ' : `${m.maxSeats} KİŞİ · ${Math.round(m.maxSpeed * 3.1)} KM/S`}</span>
          </div>
          <div class="g-card-desc">${m.desc} (Dayanıklılık: ${m.maxHull})</div>
        </button>`;
      }

      const reqPills = [];
      if (st.rule.minBaseLevel > 1) {
        reqPills.push(`<span class="req-pill ${st.minBaseMet ? 'ok' : 'missing'}">Üs Lv.${st.rule.minBaseLevel} ${st.minBaseMet ? '✓' : '✗'}</span>`);
      }
      (st.rule.requiredCompletedLevels || []).forEach((lvlId) => {
        const lvl = getLevelConfig(lvlId);
        const ok = !st.missingLevels.includes(lvlId);
        reqPills.push(`<span class="req-pill ${ok ? 'ok' : 'missing'}">${lvl.name.split(':')[0]} ${ok ? '✓' : '✗'}</span>`);
      });

      return `
      <div class="g-card-btn locked ${isPreviewing ? 'previewing' : ''}" data-model="${m.id}">
        <div class="g-card-row">
          <span class="g-card-name">${icon('lock', 13)} ${m.name}</span>
          <span class="g-card-badge is-locked">KİLİTLİ · ${m.maxSeats} KİŞİ</span>
        </div>
        <div class="g-card-desc">${m.desc}</div>
        <div class="req-row">${reqPills.join('')}</div>
        <div class="cost-row">${this._formatCostChips(st.rule.cost, save.materials)}</div>
        <button class="g-unlock-btn" data-unlock-model="${m.id}" ${st.canUnlock ? '' : 'disabled'}>
          ${st.canUnlock ? 'MALZEME HARCA &amp; KİLİDİ AÇ' : !st.minBaseMet ? `Üs Lv.${st.rule.minBaseLevel} Gerekli` : st.missingLevels.length > 0 ? 'Önce Gerekli Bölümü Tamamla' : 'Yetersiz Malzeme'}
        </button>
      </div>`;
    }).join('');

    this.ui.garageUpgrades.innerHTML = VEHICLE_UPGRADES.map((u) => {
      const st = getUpgradeStatus(u.id, save);
      const on = st.unlocked && !!save.selectedUpgrades[u.id];
      if (st.unlocked) {
        return `
        <button class="g-up-btn ${on ? 'active' : ''}" data-up="${u.id}">
          <span class="g-up-ico">${icon(u.icon, 15)}</span>
          <span class="g-up-body">
            <div class="g-card-name">${u.name}</div>
            <div class="g-card-desc">${u.desc}</div>
          </span>
          <span class="g-up-tag">${on ? 'TAKILI' : 'TAK'}</span>
        </button>`;
      }
      return `
      <div class="g-up-btn locked">
        <span class="g-up-ico">${icon('lock', 15)}</span>
        <span class="g-up-body">
          <div class="g-card-name">${u.name} <small>(Üs Lv.${st.rule.minBaseLevel})</small></div>
          <div class="g-card-desc">${u.desc}</div>
          <div class="cost-row">${this._formatCostChips(st.rule.cost, save.materials)}</div>
        </span>
        <div class="g-up-right">
          <button class="g-unlock-btn" data-craft-up="${u.id}" ${st.canCraft ? '' : 'disabled'}>
            ${st.canCraft ? 'ÜRET' : !st.minBaseMet ? `LV.${st.rule.minBaseLevel}` : 'EKSİK'}
          </button>
        </div>
      </div>`;
    }).join('');

    this.ui.garageSwatches.innerHTML = GARAGE_SWATCHES.map(
      (sw) =>
        `<button class="g-swatch ${sw.hex === this.selectedPaintHex ? 'active' : ''}" data-hex="${sw.hex}" style="background:${sw.css}" title="${sw.name}"></button>`
    ).join('');

    this.ui.garageModels.querySelectorAll('[data-model]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-unlock-model]')) return;
        const modelId = card.dataset.model;
        const st = getVehicleUnlockStatus(modelId, save);
        this.sound.unlock();
        this.garagePreviewModelId = modelId;
        if (st.unlocked) {
          this.saveManager.selectVehicle(modelId);
          this.selectedModelId = this.saveManager.state.selectedModelId;
          this.selectedPaintHex = this.saveManager.state.selectedPaintHex;
          this.sound.playGarageInstall();
        }
        this.garageBase.setPreviewVehicle({
          modelId,
          upgrades: this.saveManager.state.selectedUpgrades,
          paintHex: st.unlocked ? this.selectedPaintHex : undefined,
          locked: !st.unlocked,
        });
        this.garageBase.vehicle.setDriverVisible(!this.garageCockpitPreview);
        this._renderGarageUI();
      });
    });

    this.ui.garageModels.querySelectorAll('[data-unlock-model]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const modelId = btn.dataset.unlockModel;
        const res = this.saveManager.unlockVehicle(modelId);
        if (!res.ok) return;
        this.sound.unlock();
        this.sound.playGarageInstall();
        this.sound.playRescue();
        this.selectedModelId = this.saveManager.state.selectedModelId;
        this.selectedPaintHex = this.saveManager.state.selectedPaintHex;
        this.garagePreviewModelId = this.selectedModelId;
        this.garageBase.setPreviewVehicle({
          modelId: this.selectedModelId,
          upgrades: this.saveManager.state.selectedUpgrades,
          paintHex: this.selectedPaintHex,
          locked: false,
        });
        this.garageBase.spawnUpgradeCelebration();
        this.showToast(`${this.garageBase.vehicle.spec.name} kilidi açıldı ve seçildi!`, 'garage');
        this._renderGarageUI();
      });
    });

    this.ui.garageUpgrades.querySelectorAll('.g-up-btn[data-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.up;
        const res = this.saveManager.toggleUpgrade(key);
        if (!res.ok) return;
        this.sound.unlock();
        this.sound.playGarageInstall();
        this.selectedUpgrades = { ...this.saveManager.state.selectedUpgrades };
        this.garageBase.setPreviewVehicle({
          modelId: this.garagePreviewModelId,
          upgrades: this.selectedUpgrades,
          paintHex: this.selectedPaintHex,
          locked: !getVehicleUnlockStatus(this.garagePreviewModelId, this.saveManager.state).unlocked,
        });
        this.garageBase.vehicle.setDriverVisible(!this.garageCockpitPreview);
        this._renderGarageUI();
      });
    });

    this.ui.garageUpgrades.querySelectorAll('[data-craft-up]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = btn.dataset.craftUp;
        const res = this.saveManager.craftUpgrade(key);
        if (!res.ok) return;
        this.sound.unlock();
        this.sound.playGarageInstall();
        this.selectedUpgrades = { ...this.saveManager.state.selectedUpgrades };
        this.garageBase.setPreviewVehicle({
          modelId: this.garagePreviewModelId,
          upgrades: this.selectedUpgrades,
          paintHex: this.selectedPaintHex,
          locked: !getVehicleUnlockStatus(this.garagePreviewModelId, this.saveManager.state).unlocked,
        });
        this.garageBase.spawnUpgradeCelebration();
        this.showToast(`${VEHICLE_PART_META[key] || key} üretildi ve takıldı!`, 'garage');
        this._renderGarageUI();
      });
    });

    this.ui.garageSwatches.querySelectorAll('.g-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedPaintHex = parseInt(btn.dataset.hex, 10);
        this.saveManager.setPaintColor(this.selectedPaintHex);
        this.garageBase.vehicle.setPaintColor(this.selectedPaintHex);
        this._renderGarageUI();
      });
    });

    // Sticky Deploy Footer (Vehicle Garage deploys selected vehicle)
    const activeLvl = getLevelConfig(save.selectedLevelId);
    const activeVehSpec = VEHICLE_MODELS.find((m) => m.id === save.selectedModelId) || VEHICLE_MODELS[0];
    if (this.ui.garageDeploySummary) {
      this.ui.garageDeploySummary.textContent = `Sefer: ${activeLvl.name} · Araç: ${activeVehSpec.name}`;
    }
    this.ui.btnGarageApply.disabled = !previewStatus.unlocked;
    this.ui.btnGarageApply.textContent = previewStatus.unlocked
      ? 'BU ARAÇLA BÖLÜME ÇIK'
      : 'KİLİTLİ ARAÇ — ÖNCE KİLİDİ AÇ VEYA AÇIK ARAÇ SEÇ';
  }

  _buildLevelScene(levelConfig) {
    this.vehicle?.dispose?.();
    if (this.world?.terrain) {
      this.world.terrain.traverse((obj) => {
        obj.geometry?.dispose?.();
      });
    }
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.scene.add(this.hemiLight);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    setBridgeLowered(false);

    const skyHex = levelConfig?.skyTint || ZONES[0].skyColor;
    const fogHex = levelConfig?.fogTint || ZONES[0].fogColor;
    this.skyColor.setHex(skyHex);
    this.fogColor.setHex(fogHex);
    this.scene.background.copy(this.skyColor);
    this.scene.fog.color.copy(this.fogColor);

    this.world = buildWorld(this.scene, levelConfig);
    this.bridge = new RiverAndBridge(this.scene, this.world.colliders);
    this.particles = new ParticleSystem(this.scene);
    this.tireTracks = new TireTrackManager(this.scene);

    const baseStage = getBaseStage(this.saveManager.state.baseLevel);
    const bonuses = baseStage.functionalBonuses || {};

    this.vehicle = new EscapeVehicle(this.scene, null, {
      modelId: this.selectedModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
      baseSpeedMult: bonuses.speedMult || 1.0,
    });
    this.vehicle.maxHull += bonuses.hullBonus || 0;
    this.vehicle.hull = this.vehicle.maxHull;
    this.vehicle.maxBattery += bonuses.batteryBonus || 0;
    this.vehicle.battery = this.vehicle.maxBattery;
    this._attachVehicleCallbacks();

    this.player = new PlayerCharacter(this.scene);
    this.survivors = new SurvivorManager(this.scene, this.world.colliders);
    this.zombies = new ZombieManager(this.scene, this.world.colliders, { autoSpawn: false });
    this.zombies.spawnValleyZombies(this.world.colliders, levelConfig);
    this.bottles = new BottleSystem(this.scene);
    this.fireRings = new FireRingSystem(this.scene);
    this._spawnOutpostFireRing();

    this._mountShoutCallouts();
    this._clearDetachedParts();
    this._clearFlipHelpers();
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
    this.currentZoneId = ZONES[0].id;
    this.currentZoneName = ZONES[0].name;
    this.reputation = 50;
    this.passengers = [];
    this.perks.clear();
    this.inventory = {
      battery: bonuses.startConsumables?.battery ?? 1,
      scrap: bonuses.startConsumables?.scrap ?? 1,
      medkit: bonuses.startConsumables?.medkit ?? 1,
    };
    this.runLoot = createEmptyMaterials();
    this.decisionLog = [];
    this.cameraRig.initialized = false;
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

  restartGame() {
    this.deployToLevel({ playIntroIfFirst: false });
  }

  toggleCamera() {
    const mode = this.cameraRig.toggleMode();
    const activeInVeh = this.state === 'base' ? this.baseInVehicle : this.state === 'playing' ? this.inVehicle : false;
    const activeVeh = this.state === 'base' ? this.garageBase.vehicle : this.state === 'playing' ? this.vehicle : null;
    const activePly =
      this.state === 'cabin'
        ? this.cabinInterior.player
        : this.state === 'base'
          ? this.garageBase.player
          : this.player;
    if (activeVeh) activeVeh.setDriverVisible(activeInVeh && mode !== 'fp');
    if (activePly && !activeInVeh) {
      activePly.group.visible = true;
      if (activePly.headGroup) activePly.headGroup.visible = mode !== 'fp';
    }
    this.ui.icoCam.innerHTML = icon(mode === 'top3p' ? 'camera3p' : 'camera1p', 17);
    this.ui.camLabel.textContent = mode === 'top3p' ? '3. KİŞİ' : '1. KİŞİ';
    this.showToast(mode === 'top3p' ? '3. Kişi kamera bakışı' : '1. Kişi göz hizası bakışı', mode === 'top3p' ? 'camera3p' : 'camera1p');
    if (mode === 'fp' && !activeInVeh && this.fpLook.supported) {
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
          this.showToast('Araç arızalı! [F] ile bijon tamiri yap veya [2] Tamir Kiti kullan.', 'scrap');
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
    this.showToast('Pickup bozuldu! Yaya devam et veya aracın yanında [2] Tamir Kiti kullan.', 'horde');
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

  triggerFAbility() {
    if (this.state !== 'playing' || this.inVehicle) return;
    if (!this.player.consumeFAbilityCooldown(PLAYER.F_ABILITY_COOLDOWN)) {
      this.showToast(`Özel yetenek beklemede (${this.player.fAbilityCooldown.toFixed(1)}s).`, 'bottle');
      return;
    }
    const aim =
      this._hasPointerAim && this.cameraRig.mode !== 'fp'
        ? this._aimTarget
        : new THREE.Vector3(
            this.player.position.x - Math.sin(this.player.yaw) * 10.5,
            this.player.position.y,
            this.player.position.z - Math.cos(this.player.yaw) * 10.5
          );
    this.player.throwAnimTimer = 0.26;
    this.sound.playBottleThrow();
    this.bottles.throwBottle(this.player.position, aim);
  }

  _spawnOutpostFireRing() {
    if (!this.world || !this.world.goalPos || !this.fireRings) return;
    this.fireRings.createRing({
      x: this.world.goalPos.x,
      z: this.world.goalPos.z - 5,
      radius: FIRE_RING.RADIUS + 2.0,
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
    this.spawnComicPopup(this.player.position, lured > 0 ? `TAUNT x${lured}!` : 'HEY!', '#f97316');
  }

  _updatePointerAim() {
    if (this.inVehicle || !this._hasPointerAim || this.cameraRig.mode === 'fp') {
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
    this.spawnComicPopup(this.player.position, 'ATEŞ ÇEMBERİ!', '#fb923c');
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
      this.spawnComicPopup(this.vehicle.position, '+45% ŞARJ', '#7ae6de');
    } else if (type === 'scrap') {
      if (!this.inVehicle) {
        const dCar = Math.hypot(
          this.player.position.x - this.vehicle.position.x,
          this.player.position.z - this.vehicle.position.z
        );
        if (dCar > 7.2) {
          this.showToast('Aracı tamir etmek için pickup\'ın yanına yaklaş.', 'scrap');
          return;
        }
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
      this.spawnComicPopup(this.vehicle.position, wasBroken ? 'ONARILDI!' : '+45% TAMİR', '#f5c056');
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
      this.spawnComicPopup(pos, '+45 CAN', '#a7de63');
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

  _findNearbyExtractionZone(pos) {
    if (!this.world.extractionZones) return null;
    for (const ex of this.world.extractionZones) {
      const dist = Math.hypot(pos.x - ex.x, pos.z - ex.z);
      if (dist <= ex.radius) return ex;
    }
    return null;
  }

  _countNearbyActiveThreats(pos, radius = 11.5) {
    if (!this.zombies || !this.zombies.zombies) return 0;
    let count = 0;
    for (const z of this.zombies.zombies) {
      if (z.state === 'dead' || z.state === 'ko' || z.state === 'stunned') continue;
      const d = Math.hypot(z.pos.x - pos.x, z.pos.z - pos.z);
      if (d <= radius) count++;
    }
    return count;
  }

  _addRunLoot(rawDelta) {
    const baseStage = getBaseStage(this.saveManager.state.baseLevel);
    const mult =
      (this.activeLevelConfig?.lootRichness || 1.0) *
      (baseStage.functionalBonuses?.lootYieldMult || 1.0);
    const gained = {};
    for (const id of MATERIAL_IDS) {
      const baseVal = Number(rawDelta?.[id]) || 0;
      if (baseVal > 0) {
        const amt = Math.max(1, Math.round(baseVal * mult));
        this.runLoot[id] = (this.runLoot[id] || 0) + amt;
        gained[id] = amt;
      }
    }
    return gained;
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

    // 2. Safe Extraction Pad (only way to return to Base mid-route with collected loot!)
    const extZone = this._findNearbyExtractionZone(focusPos);
    if (extZone) {
      const threats = this._countNearbyActiveThreats(focusPos, 11.5);
      if (threats > 0) {
        this.showToast(`Tahliye için çevredeki ${threats} zombiyi temizle veya uzaklaştır!`, 'horde');
        this.sound.playAlert();
        return;
      }
      this.endGame(
        'extracted',
        `${extZone.name} üzerinden güvenli tahliye sağlandı. Topladığın tüm malzemeler Ana Üs Garajına aktarıldı.`
      );
      return;
    }

    // 3. Roadside EV Charging Station quick-charge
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
      const gained = this._addRunLoot({ fuel: 1 });
      this.sound.playUseItem();
      const fxPos = new THREE.Vector3(evStation.x, evStation.y + 1.4, evStation.z);
      this.particles.spawnBurst(fxPos, 0x38f2ff, 12);
      this.spawnComicPopup(fxPos, `+${evStation.chargeAmount}% ŞARJ · +${gained.fuel || 1} YAKIT`, '#38f2ff');
      this.showToast(`EV İstasyonu: +%${evStation.chargeAmount} şarj & +${gained.fuel || 1} Yakıt!`, 'battery');
      return;
    }

    // 3. On-foot priority: carrying fallen part, picking up fallen part, or flipping overturned vehicle
    if (!this.inVehicle && this._tryVehiclePartInteraction(false)) return;

    // 4. Survivor shelter encounter interaction
    const enc = this.survivors.findNearbyEncounter(focusPos, 17);
    if (enc) {
      this.openEncounterChoice(enc);
      return;
    }

    // 5. On-foot lug-wrench repair of damaged attached vehicle parts, else F-ability fallback
    if (!this.inVehicle && this._tryVehiclePartInteraction(true)) return;
    if (!this.inVehicle) this.triggerFAbility();
  }

  _resolveEncounterVoiceGender(enc) {
    const g = enc && enc.cfg ? enc.cfg.voiceGender : 'male';
    if (g === 'both') {
      enc._twinsToggle = (enc._twinsToggle || 0) + 1;
      return enc._twinsToggle % 2 === 1 ? 'female' : 'male';
    }
    return g === 'female' ? 'female' : 'male';
  }

  _getEncounterVehicleStatus(enc) {
    if (this.inVehicle && !this.vehicle.broken && !this.vehicle.isFlipped) {
      return { usable: true, dist: 0, reason: '' };
    }
    const dist = Math.hypot(this.vehicle.position.x - enc.pos.x, this.vehicle.position.z - enc.pos.z);
    if (this.vehicle.isFlipped) {
      return {
        usable: false,
        dist,
        reason: 'Araç ters dönmüş! Önce aracı tekerleklerine çevirmeden kimseyi araca alamazsın.',
      };
    }
    if (this.vehicle.broken) {
      return {
        usable: false,
        dist,
        reason: 'Araç arızalı/hareketsiz! Önce aracı tamir etmeden kurtulan kişiyi araca bindiremezsin.',
      };
    }
    if (dist > 15.5) {
      return {
        usable: false,
        dist,
        reason: `Aracın şu an yanında değil (${Math.round(dist)}m uzakta)! Aracı getirmeden kimseyi araca alamazsın.`,
      };
    }
    return { usable: true, dist, reason: '' };
  }

  openEncounterChoice(enc) {
    if (this.state !== 'playing' || enc.resolved) return;
    this.state = 'choice';
    this.fpLook?.sync();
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
    const vehStatus = this._getEncounterVehicleStatus(enc);

    this.ui.choiceAvatar.innerHTML = icon(cfg.roleIcon, 28);
    this.ui.choiceTitle.textContent = `${cfg.name} — ${cfg.role}`;
    this.ui.choicePerk.textContent = `Ekip Bonusu: ${cfg.perkLabel}`;
    this.ui.choiceSeatsBadge.textContent = vehStatus.usable
      ? `Koltuk ${currentSeats}/${maxSeats}`
      : 'ARAÇ YOK';
    this.ui.choiceStory.textContent = `“${cfg.story}”`;
    if (this.ui.choiceNoVehicleWarn) {
      this.ui.choiceNoVehicleWarn.classList.toggle('hidden', vehStatus.usable);
      if (!vehStatus.usable) {
        this.ui.choiceNoVehicleWarn.innerHTML = `<strong>ARACIN YANINDA DEĞİL:</strong> ${vehStatus.reason}`;
      }
    }
    this.ui.choiceOverloadWarn.classList.toggle('hidden', !vehStatus.usable || !willOverload);
    this.ui.choiceButtons.innerHTML = '';
    cfg.choices.forEach((choice) => {
      const btn = document.createElement('button');
      btn.className = `choice-opt tone-${choice.tone}`;

      let missingText = '';
      if (choice.effects.rescue && !vehStatus.usable) {
        missingText = 'Araç olmadan kurtarma yapılamaz — önce aracını getir';
      } else if (choice.requires) {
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
      if (choice.effects.rescue && vehStatus.usable && willOverload) {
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

    if (!vehStatus.usable) {
      const deferBtn = document.createElement('button');
      deferBtn.className = 'choice-opt tone-warn';
      deferBtn.innerHTML = `
        <div>
          <div class="opt-title">Aracı Getirmek İçin Geri Dön</div>
          <div class="opt-sub">Seçimi ertele — aracını yanına sürüp tekrar gel</div>
        </div>
        <span class="opt-badge">ERTELE</span>
      `;
      deferBtn.addEventListener('click', () => {
        enc._reopenCooldownUntil = this.elapsedTime + 6.5;
        this.activeEncounter = null;
        this.ui.choiceModal.classList.add('hidden');
        this.sound.stopSurvivorHelp();
        this.sound.setBgmDuck(false);
        this.state = 'playing';
        this.fpLook?.sync();
        this.showToast('Önce aracını kurtarma noktasının yanına getir.', 'car');
      });
      this.ui.choiceButtons.appendChild(deferBtn);
    }

    this.ui.choiceModal.classList.remove('hidden');
  }

  applyEncounterChoice(enc, choice) {
    const fx = choice.effects;
    const cfg = enc.cfg;
    if (fx.rescue && !this._getEncounterVehicleStatus(enc).usable) {
      this.showToast('Yakınında kullanılabilir aracın olmadan kimseyi kurtaramazsın!', 'horde');
      return;
    }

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
    this._renderSeatPips();

    this.activeEncounter = null;
    this.ui.choiceModal.classList.add('hidden');
    this.sound.stopSurvivorHelp();
    this.sound.setBgmDuck(false);
    this.state = 'playing';
    this.fpLook?.sync();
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

  spawnComicPopup(worldPos, text, color = '#f3ece0') {
    const proj = worldPos.clone().add(new THREE.Vector3(0, 2.4, 0)).project(this.camera);
    if (proj.z > 1) return;
    const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;

    const el = document.createElement('div');
    el.className = 'comic-pop';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    this.ui.popupLayer.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  endGame(outcomeOrWon, reason) {
    const outcome =
      outcomeOrWon === true
        ? 'completed'
        : outcomeOrWon === false
          ? 'failed'
          : outcomeOrWon;
    const isSuccess = outcome === 'completed' || outcome === 'extracted';

    this.state = 'ended';
    this.fpLook?.sync();
    this.sound.updateEngine(0, false, false);
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    if (isSuccess) {
      this.sound.playVictory();
      if (this.perks.has('guardian')) this.reputation += 15;
      if (this.passengers.length > 0) {
        this.runLoot = addMaterials(this.runLoot, {
          scrap: this.passengers.length,
          parts: this.passengers.length,
        });
      }
    } else {
      this.sound.playNegativeChoice();
    }

    const commitRes = this.saveManager.commitRunOutcome({
      levelId: this.activeLevelConfig.id,
      levelName: this.activeLevelConfig.name,
      outcome,
      runLoot: this.runLoot,
      completionReward: this.activeLevelConfig.completionReward,
      rescuedCount: this.passengers.length,
      rescuedNames: this.passengers.map((p) => p.name),
      reputation: this.reputation,
      runTimeSec: Math.round(this.runTime),
    });

    let rank = 'Yalnız Kurt';
    if (this.reputation >= 135 && this.passengers.length >= 4) rank = 'Vadi Efsanesi';
    else if (this.reputation >= 95 && this.passengers.length >= 2) rank = 'Vadi Kahramanı';
    else if (this.reputation >= 60) rank = 'Dengeli Lider';
    else if (this.reputation < 35) rank = 'Soğukkanlı Kaçak';

    this.ui.endBadge.textContent =
      outcome === 'completed'
        ? 'BÖLÜM TAMAMLANDI'
        : outcome === 'extracted'
          ? 'GÜVENLİ TAHLİYE BAŞARILI'
          : 'KAÇIŞ KESİLDİ';
    this.ui.endTitle.textContent =
      outcome === 'completed'
        ? "Tahliye Tepesi'ne Ulaştın"
        : outcome === 'extracted'
          ? 'Üsse Güvenli Dönüş'
          : 'Sürü Seni Durdurdu';
    this.ui.endSubtitle.textContent = reason;

    this.ui.esRescued.textContent = `${this.passengers.length}`;
    this.ui.esRep.textContent = `${this.reputation}`;
    this.ui.esRank.textContent = rank;

    const mins = Math.floor(this.runTime / 60);
    const secs = Math.floor(this.runTime % 60);
    this.ui.esTime.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    if (this.ui.endLootSummary) {
      if (isSuccess) {
        const pills = MATERIAL_DEFS.map((m) => {
          const amt = commitRes.banked[m.id] || 0;
          return `<span class="cost-chip ok">${icon(m.icon, 11)}<span>+${amt} ${m.name}</span></span>`;
        }).join('');
        this.ui.endLootSummary.innerHTML = `
          <div class="mini-head">${outcome === 'completed' ? 'ÜSSE AKTARILAN GANİMET + BÖLÜM ÖDÜLÜ' : 'ÜSSE AKTARILAN TAHLİYE GANİMETİ'}</div>
          <div class="end-loot-pills">${pills}</div>
        `;
      } else {
        this.ui.endLootSummary.innerHTML = `
          <div class="mini-head">SEFER GANİMETİ KAYBEDİLDİ</div>
          <div>Tahliye tamamlanamadığı için çantadaki malzemeler kaybedildi. Ana üssündeki mevcut depon güvende.</div>
        `;
      }
    }

    this.ui.endLogList.innerHTML =
      this.decisionLog.length > 0
        ? this.decisionLog.map((item) => `<li>${item}</li>`).join('')
        : '<li>Yolda kimseyle durmadan doğrudan devam ettin.</li>';

    this.ui.hud.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.endOverlay.classList.remove('hidden');
  }

  _updateZoneAtmosphere(dt, z) {
    const zone = ZONES.find((zn) => z <= zn.fromZ && z > zn.toZ) || ZONES[ZONES.length - 1];
    if (zone.id !== this.currentZoneId) {
      this.currentZoneId = zone.id;
      this.currentZoneName = zone.name;
      this.showToast(`Yeni Bölge: ${zone.name} — ${zone.subtitle}`, 'ranger');
    }
    const targetSky = new THREE.Color(zone.skyColor);
    const targetFog = new THREE.Color(zone.fogColor);
    if (this.activeLevelConfig?.skyTint) {
      targetSky.lerp(new THREE.Color(this.activeLevelConfig.skyTint), 0.56);
    }
    if (this.activeLevelConfig?.fogTint) {
      targetFog.lerp(new THREE.Color(this.activeLevelConfig.fogTint), 0.56);
    }
    this.skyColor.lerp(targetSky, Math.min(1, dt * 1.4));
    this.fogColor.lerp(targetFog, Math.min(1, dt * 1.4));
    this.scene.background.copy(this.skyColor);
    this.scene.fog.color.copy(this.fogColor);
    return zone;
  }

  _updateHUD(focusPos) {
    const shortCarName = this.vehicle.spec.name.split(' ')[0];
    if (this._lastInVehicleUI !== this.inVehicle) {
      this._lastInVehicleUI = this.inVehicle;
      this.ui.icoMode.innerHTML = icon(this.inVehicle ? 'car' : 'foot', 14);
      this.ui.icoMode.classList.toggle('is-foot', !this.inVehicle);
      this.ui.icoPulse.innerHTML = icon(this.inVehicle ? 'horn' : 'dash', 17);
      this.ui.pulseLabel.textContent = this.inVehicle ? 'KORNA' : 'KAÇINMA';
      this.ui.icoDoor.innerHTML = icon(this.inVehicle ? 'doorExit' : 'doorEnter', 17);
      this.ui.carToggleLabel.textContent = this.inVehicle ? 'İN' : 'BİN';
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
    this.ui.staminaRow.classList.toggle('hidden', this.inVehicle);
    this.ui.barStamina.style.width = `${stamPct}%`;
    this.ui.barStamina.className = `meter-fill ${this.player.staminaExhausted ? 'f-alert' : 'f-moss'}`;
    this.ui.valStamina.textContent = `${stamPct}`;

    // Combo Pill
    if (this.vehicle.comboCount >= 2 && this.vehicle.comboTimer > 0) {
      this.ui.comboPill.classList.remove('hidden');
      this.ui.comboCount.textContent = `x${this.vehicle.comboCount} COMBO`;
      this.ui.comboBarFill.style.width = `${Math.round((this.vehicle.comboTimer / VEHICLE.COMBO_WINDOW) * 100)}%`;
    } else {
      this.ui.comboPill.classList.add('hidden');
    }

    this.ui.footStatusStrip.classList.toggle('hidden', this.inVehicle);
    this.ui.footDockSep.classList.toggle('hidden', this.inVehicle);
    this.ui.footDockActions.classList.toggle('hidden', this.inVehicle);
    if (!this.inVehicle) {
      const inFire = !!this.fireRings.isPointInside(this.player.position.x, this.player.position.z);
      if (inFire) {
        this.ui.pillStealth.textContent = 'ATEŞ GÜVENLİ';
        this.ui.pillStealth.className = 'foot-pill is-fire';
      } else if (this.player.staminaExhausted) {
        this.ui.pillStealth.textContent = 'YORGUN';
        this.ui.pillStealth.className = 'foot-pill is-alert';
      } else if (this.player.isSilent) {
        this.ui.pillStealth.textContent = 'SESSİZ';
        this.ui.pillStealth.className = 'foot-pill is-silent';
      } else if (this.player.tauntTimer > 0) {
        this.ui.pillStealth.textContent = 'TAUNT!';
        this.ui.pillStealth.className = 'foot-pill is-alert';
      } else {
        this.ui.pillStealth.textContent = `SES ${Math.round(this.player.noiseRadius)}m`;
        this.ui.pillStealth.className = 'foot-pill';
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

      this.ui.tauntCd.textContent = this.player.tauntCooldown > 0 ? `${this.player.tauntCooldown.toFixed(1)}s` : 'T';
      this.ui.btnTaunt.classList.toggle('cooldown', this.player.tauntCooldown > 0);
      this.ui.cntBottle.textContent = `${this.player.bottleAmmo} · Q`;
      this.ui.btnBottle.classList.toggle('cooldown', this.player.bottleCooldown > 0 || this.player.bottleAmmo <= 0);
      this.ui.fireRingCd.textContent =
        this.player.fireRingCooldown > 0 ? `${this.player.fireRingCooldown.toFixed(1)}s` : 'G';
      this.ui.btnFireRing.classList.toggle('cooldown', this.player.fireRingCooldown > 0);
    }
    // Top-right Reputation & Run Loot Counters
    this.ui.valRep.textContent = `${this.reputation}`;
    if (this.ui.valLootScrap) this.ui.valLootScrap.textContent = `${this.runLoot.scrap || 0}`;
    if (this.ui.valLootMetal) this.ui.valLootMetal.textContent = `${this.runLoot.metal || 0}`;
    if (this.ui.valLootParts) this.ui.valLootParts.textContent = `${this.runLoot.parts || 0}`;
    if (this.ui.valLootFuel) this.ui.valLootFuel.textContent = `${this.runLoot.fuel || 0}`;
    const goalZ = this.activeLevelConfig?.goalZ ?? WORLD.GOAL_Z;
    const distToGoal = Math.max(0, Math.round(focusPos.z - goalZ));
    this.ui.goalDist.textContent = `${distToGoal}m`;
    const hordeGap = Math.max(0, Math.round(this.hordeZ - focusPos.z));
    this.ui.hordeDist.textContent = `${hordeGap}m`;
    this.ui.hordeChip.classList.toggle('danger', hordeGap < 28);

    // Compact Bottom-Left Dock
    this.ui.cntBattery.textContent = `${this.inventory.battery}`;
    this.ui.cntScrap.textContent = `${this.inventory.scrap}`;
    this.ui.cntMedkit.textContent = `${this.inventory.medkit}`;

    const cd = this.inVehicle ? this.vehicle.pulseTimer : this.player.dashCooldown;
    this.ui.pulseCd.textContent = cd > 0 ? `${cd.toFixed(1)}s` : this.inVehicle ? 'H' : 'SPC';
    this.ui.btnPulse.classList.toggle('cooldown', cd > 0);

    // Context Prompt (Bridge Valve / Raised Bridge / Extraction Zone / EV Station / Survivor Shelter / Vehicle Return)
    this._updatePartDamageStrip();

    const nearExt = this._findNearbyExtractionZone(focusPos);
    const extThreats = nearExt ? this._countNearbyActiveThreats(focusPos, 11.5) : 0;
    const nearEnc = this.survivors.findNearbyEncounter(focusPos, 17);
    const nearEV = this._findNearbyEVStation(focusPos);
    const nearPart = !this.inVehicle && !this.carryingPart
      ? this.detachedParts.find(
          (dp) => Math.hypot(this.player.position.x - dp.pos.x, this.player.position.z - dp.pos.z) < 3.6
        )
      : null;
    const carDist = !this.inVehicle
      ? Math.hypot(this.player.position.x - this.vehicle.position.x, this.player.position.z - this.vehicle.position.z)
      : Infinity;

    if (!this.inVehicle && this.repairAnim) {
      const pct = Math.round((this.repairAnim.t / this.repairAnim.duration) * 100);
      this.ui.contextPrompt.innerHTML = `${icon('wrench', 16)}<span>Bijon Anahtarıyla Tamir Ediliyor... %${pct}</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.vehicle.flipAnim) {
      this.ui.contextPrompt.innerHTML = `${icon('flip', 16)}<span>Araç Ekiple Tekerleklerine Çevriliyor...</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.bridge.isPlayerNearValve(this.player.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('scrap', 16)}<span>Köprü Vanası — [F] Asma Köprüyü İndir</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (this.inVehicle && this.bridge.isVehicleNearBridge(this.vehicle.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('horde', 16)}<span>Köprü Kalkık! [E] Araçtan inip sağdaki kırmızı vanayı [F] ile çevir</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearExt) {
      if (extThreats > 0) {
        this.ui.contextPrompt.innerHTML = `${icon('horde', 16)}<span>${nearExt.name} TEHLİKEDE! (${extThreats} zombi yakın — önce temizle)</span>`;
      } else {
        this.ui.contextPrompt.innerHTML = `${icon('extract', 16)}<span>${nearExt.name} — [F] Güvenli Tahliye (Ganimetle Garaja Dön)</span>`;
      }
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (this.inVehicle && this.vehicle.isFlipped) {
      this.ui.contextPrompt.innerHTML = `${icon('flip', 16)}<span>Araç Ters Döndü! [E] İnip [F] ile Ekibinle Çevir</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.carryingPart && carDist <= 5.6) {
      this.ui.contextPrompt.innerHTML = `${icon('wrench', 16)}<span>[F] ${this.carryingPart.label} Tak &amp; Tamir Et</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearPart) {
      this.ui.contextPrompt.innerHTML = `${icon('wrench', 16)}<span>[F] Düşen ${nearPart.label} Parçasını Al</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearEV) {
      this.ui.contextPrompt.innerHTML = `${icon('battery', 16)}<span>EV Dolum İstasyonu — [F] Hızlı Şarj (+%${nearEV.chargeAmount})</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearEnc) {
      this.ui.contextPrompt.innerHTML = `${icon(nearEnc.cfg.roleIcon, 16)}<span>${nearEnc.cfg.name} sesleniyor — [F] Konuş veya yaklaş</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && carDist <= PLAYER.ENTER_EXIT_RADIUS + 1.2) {
      if (this.vehicle.isFlipped) {
        this.ui.contextPrompt.innerHTML = `${icon('flip', 16)}<span>[F] Ters Aracı Tekerleklerine Çevir (${1 + this.passengers.length} Kişi)</span>`;
      } else if (this.vehicle.getMostDamagedAttachedPart()) {
        const w = this.vehicle.getMostDamagedAttachedPart();
        this.ui.contextPrompt.innerHTML = `${icon('wrench', 16)}<span>[F] ${VEHICLE_PART_META[w.key]} Tamir (%${Math.round(w.hp)}) · [E] Bin</span>`;
      } else if (this.vehicle.broken) {
        const msg =
          this.detachedParts.length > 0
            ? `Kopan ${this.detachedParts[0].label} yerde! [F] ile alıp getir veya [2] Tamir Kiti`
            : this.inventory.scrap > 0
              ? 'Araç bozuldu — [F] Bijon Tamiri veya [2] Tamir Kiti'
              : 'Araç bozuldu — [F] Bijon Tamiri yap veya yaya devam et';
        this.ui.contextPrompt.innerHTML = `${icon('scrap', 16)}<span>${msg}</span>`;
      } else {
        this.ui.contextPrompt.innerHTML = `${icon('car', 16)}<span>${this.vehicle.spec.name} aracına binmek için [E] tuşuna bas</span>`;
      }
      this.ui.contextPrompt.classList.remove('hidden');
    } else {
      this.ui.contextPrompt.classList.add('hidden');
    }
  }

  _step(dt) {
    // Freeze world simulation cleanly when paused
    if (this.state === 'paused') {
      this.sound.updateEngine(0, false, false);
      this.fpLook?.sync();
      return;
    }

    this.elapsedTime += dt;

    // Oyun ve Üs haritasında imleç kilidi / gizleme senkronizasyonu
    this.fpLook.sync();

    if (this.state === 'garage') {
      this.sound.updateEngine(0, false, false);
      const viewState = {
        turntable: this.garageTurntable,
        wideOverview: this.garageWideView,
        cockpitPreview: this.garageCockpitPreview,
        dragging: this.garageDragging,
        orbitYaw: this.garageOrbitYaw,
        orbitPitch: this.garageOrbitPitch,
        orbitDist: this.garageOrbitDist,
      };
      this.garageBase.update(dt, this.camera, this.cameraRig, this.input, viewState);
      this.garageOrbitYaw = viewState.orbitYaw;
      return;
    }

    if (this.state === 'cabin_ui') {
      this.sound.updateEngine(0, false, false);
      this.cabinInterior.updateWorkshopMenu(dt, this.camera);
      return;
    }

    if (this.state === 'cabin') {
      this.sound.updateEngine(0, false, false);
      this._cabinDoorCooldown = Math.max(0, (this._cabinDoorCooldown || 0) - dt);
      this.cabinInterior.updatePlayable(dt, this.camera, this.cameraRig, this.input);
      if (this._cabinDoorCooldown <= 0 && this.cabinInterior.isAtExitDoor(this.cabinInterior.player.position)) {
        this.exitCabinToYard();
        return;
      }
      this._updateCabinHUD();
      this._updateCabinCallouts();
      return;
    }

    if (this.state === 'base') {
      this._cabinCooldown = Math.max(0, (this._cabinCooldown || 0) - dt);
      this._gateCooldown = Math.max(0, (this._gateCooldown || 0) - dt);
      this.garageBase.updatePlayable(dt, this.camera, this.cameraRig, this.input, this.baseInVehicle);

      const baseVeh = this.garageBase.vehicle;
      const basePly = this.garageBase.player;
      const baseEffMax = baseVeh.getEffectiveStats().maxSpeed;
      this.sound.updateEngine(
        (baseVeh.speed / Math.max(1, baseEffMax)) * (baseVeh.nitroActive ? 1.25 : 1),
        this.baseInVehicle,
        false
      );

      // Kulübe kapısına yürüyünce gerçek 3B Bilim Kulübesi iç mekanına girilir
      if (!this.baseInVehicle && this._cabinCooldown <= 0 && this.garageBase.isPlayerNearCabinDoor(basePly.position)) {
        this.enterCabinInterior();
        return;
      }
      // Araçla Kuzey Sefer Kapısından geçince seçili bölüme çıkılır
      if (this.baseInVehicle && this._gateCooldown <= 0 && this.garageBase.isInExitGate(baseVeh.position)) {
        this.ui.hud.classList.remove('is-base-mode');
        this._baseCalloutEls = null;
        this.deployToLevel({ playIntroIfFirst: true });
        return;
      }

      this._updateBaseHUD();
      this._updateBaseCallouts();
      return;
    }

    this.world.animatedFlames.forEach((fl, i) => {
      fl.scale.y = 0.85 + Math.sin(this.elapsedTime * 11 + i) * 0.22;
      fl.rotation.y += dt * 2.5;
    });
    this.world.pickups.forEach((p, i) => {
      if (p.collected) return;
      p.mesh.position.y = p.baseY + Math.sin(this.elapsedTime * 2.8 + i) * 0.16;
      p.mesh.rotation.y += dt * 1.1;
    });
    this.survivors.update(dt, this.elapsedTime);
    this.bridge.update(dt, this.elapsedTime, this.particles, this.sound);

    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;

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
          this.spawnComicPopup(this.vehicle.position, `${(VEHICLE_PART_META[pk] || pk).toUpperCase()} TAMİR!`, '#a7de63');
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

      const driveInput = this.inVehicle && !this.doorAnim ? this.input : { forward: false, backward: false, left: false, right: false, sprint: false, drift: false };
      this.vehicle.update(
        dt,
        driveInput,
        this.inVehicle && !this.doorAnim,
        this.world.colliders,
        this.perks,
        this.passengers.length,
        this.elapsedTime,
        {
          onCrashImpact: (impactSpd, zone) => {
            this.sound.playCarCrash(THREE.MathUtils.clamp(impactSpd / 14, 0.55, 1.25));
            this.cameraRig.shake(0.5, 0.22);
            this._applyImpactPartDamage(impactSpd, zone);
          },
          onVehicleCrash: (impactSpd, _c, zone = 'front') => {
            const intensity = THREE.MathUtils.clamp(impactSpd / 16, 0.45, 1.2);
            this.sound.playCarCrash(intensity);
            this.cameraRig.shake(0.26 * intensity, 0.14);
            // High-speed valley crashes deal directional part damage (balanced so light bumps stay fun)
            if (impactSpd > 10.5) {
              this._applyImpactPartDamage(impactSpd * 0.85, zone);
            }
          },
          onRolloverLand: (impactVel, flipped, landedCleanFlip) => {
            if (landedCleanFlip) {
              this.sound.playNitroBurst();
              this.sound.playCombo(6);
              this.particles.spawnBurst(this.vehicle.position, 0x38f2ff, 14);
              this.spawnComicPopup(this.vehicle.position, 'MÜKEMMEL TAKLA! NİTRO %100!', '#38f2ff');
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
        }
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
          this.spawnComicPopup(zombie.pos, `STUN ${BOTTLE.STUN_DURATION.toFixed(1)}s`, '#facc15');
        },
        onGroundShatter: (landPos) => {
          this.sound.playBottleSmash();
          this.particles.spawnGlassShatter(landPos, 8);
          this.zombies.notifySoundDistraction(landPos, BOTTLE.SOUND_RADIUS, BOTTLE.DISTRACT_DURATION);
        },
      });
      this.fireRings.update(dt, this.elapsedTime, this.particles);

      updateTrees(this.world.destructibleTrees, dt);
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
            : this.input;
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

      const goalZ = this.activeLevelConfig?.goalZ ?? WORLD.GOAL_Z;
      const progress = THREE.MathUtils.clamp((WORLD.START_Z - focusPos.z) / (WORLD.START_Z - goalZ), 0, 1);
      const hordeSpeed =
        (HORDE.BASE_SPEED + progress * HORDE.SPEED_PER_PROGRESS) *
        (this.activeLevelConfig?.hordeSpeedMult || 1.0);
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
        zone.zombieSpeedMult * (this.activeLevelConfig?.zombieSpeedMult || 1.0),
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
            if (killed && (z.classType === 'behemoth' || z.variant.id === 'bruiser')) {
              this._addRunLoot({ parts: 1, metal: 1 });
            }
            this.particles.spawnBurst(z.pos, combo >= 3 ? 0x38f2ff : 0xfacc15, 7);
            this.cameraRig.shake(0.32, 0.16);
            const broke = this.vehicle.takeDamage(
              z.classType === 'behemoth' || z.variant.id === 'bruiser' ? 7.5 : 3.0,
              true
            );
            const label = combo >= 2 ? `x${combo} COMBO +${nitroGain}%` : killed ? `DEVİRDİN +${nitroGain}%` : `BONK +${nitroGain}%`;
            this.spawnComicPopup(z.pos, label, combo >= 3 ? '#38f2ff' : '#f5c056');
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

      // Rotate extraction beacon orbs
      if (this.world.extractionZones) {
        this.world.extractionZones.forEach((ex) => {
          if (ex.beaconOrb) ex.beaconOrb.rotation.y += dt * 2.4;
        });
      }

      const lootRadius = this.inVehicle ? 3.2 : PLAYER.LOOT_RADIUS;
      for (const p of this.world.pickups) {
        if (p.collected) continue;
        const dist = Math.hypot(focusPos.x - p.x, focusPos.z - p.z);
        if (dist < lootRadius) {
          p.collected = true;
          p.mesh.visible = false;
          if (p.type in this.inventory) {
            this.inventory[p.type]++;
          }
          const lootGrantMap = {
            battery: { fuel: 2 },
            scrap: { scrap: 2, metal: 1 },
            medkit: { parts: 1, scrap: 1 },
            base_scrap: { scrap: 3 },
            metal: { metal: 2, scrap: 1 },
            parts: { parts: 2 },
            fuel: { fuel: 2 },
          };
          const gained = this._addRunLoot(lootGrantMap[p.type] || { scrap: 1 });
          const gotBottle = this.player.bottleAmmo < BOTTLE.MAX_AMMO;
          if (gotBottle) this.player.bottleAmmo = Math.min(BOTTLE.MAX_AMMO, this.player.bottleAmmo + 1);
          this.sound.playPickup();
          const labelMap = {
            battery: [`+1 ENERJİ · +${gained.fuel || 1} YAKIT`, 0x38f2ff, '#7ae6de'],
            scrap: [`+1 TAMİR · +${gained.scrap || 1} HURDA`, 0xfbbf24, '#f5c056'],
            medkit: [`+1 MEDKİT · +${gained.parts || 1} PARÇA`, 0x4ade80, '#a7de63'],
            base_scrap: [`+${gained.scrap || 1} HURDA`, 0xfacc15, '#facc15'],
            metal: [`+${gained.metal || 1} METAL`, 0xe2e8f0, '#e2e8f0'],
            parts: [`+${gained.parts || 1} PARÇA`, 0x60a5fa, '#93c5fd'],
            fuel: [`+${gained.fuel || 1} YAKIT`, 0xfb923c, '#fdba74'],
          };
          const [txt, hex, css] = labelMap[p.type] || ['+1 MALZEME', 0xfacc15, '#facc15'];
          this.particles.spawnBurst(new THREE.Vector3(p.x, p.baseY, p.z), hex, 7);
          this.spawnComicPopup(
            new THREE.Vector3(p.x, p.baseY, p.z),
            gotBottle ? `${txt} · +1 ŞİŞE` : txt,
            css
          );
        }
      }

      for (const enc of this.survivors.encounters) {
        if (enc.resolved || (enc._reopenCooldownUntil || 0) > this.elapsedTime) continue;
        const dist = Math.hypot(focusPos.x - enc.interactPos.x, focusPos.z - enc.interactPos.z);
        if (dist < 8.6) {
          this.openEncounterChoice(enc);
          break;
        }
        if (focusPos.z < enc.pos.z - 28) {
          this.survivors.resolveEncounter(enc, false);
          this.reputation = Math.max(0, this.reputation - 5);
          this.decisionLog.push(`${enc.cfg.name} sığınağında bırakıldı (-5 İtibar).`);
          this.showToast(`${enc.cfg.name} geride kaldı (-5 İtibar).`, 'horde');
        }
      }

      const effMaxSpd = this.vehicle.getEffectiveStats().maxSpeed;
      this.sound.updateEngine((this.vehicle.speed / effMaxSpd) * (this.vehicle.nitroActive ? 1.25 : 1), this.inVehicle && !this.vehicle.broken, true);

      // Win / Loss Checks: Vehicle breakdown forces you on foot — ONLY player health <= 0 ends the run!
      if (focusPos.z <= goalZ + 3) {
        const finishNote = this.inVehicle
          ? `Tahliye kapısından aracınla başarıyla geçtin. ${this.passengers.length} yolcuyu güvenli bölgeye ulaştırdın.`
          : `Son etabı yaya tamamlayarak Tahliye Tepesi'ne ulaştın! ${this.passengers.length > 0 ? `Tahliye ekibi gerideki ${this.passengers.length} yolcun için kurtarma aracı çıkardı.` : ''}`;
        this.endGame('completed', finishNote);
      } else if (this.player.health <= 0) {
        this.endGame('failed', 'Yaya mücadele sırasında enfekteler seni durdurdu. Medkit (3), Kaçınma (Space), şişe (Q) ve ateş çemberi (G) ile mesafeni koru.');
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
        extractionZones: this.world.extractionZones,
        goalZ,
      });
    } else {
      this.sound.updateEngine(0, false, false);
    }

    this._updateShoutCallouts(focusPos);
    this._updateZombieStateTags(focusPos);

    this.particles.update(dt);

    this.sunLight.position.set(focusPos.x + 42, focusPos.y + 68, focusPos.z + 36);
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
    if (this.state === 'cabin' || this.state === 'cabin_ui') {
      this.renderer.render(this.cabinInterior.scene, this.camera);
      return;
    }
    if (this.state === 'garage' || this.state === 'base') {
      const baseMirrorFps =
        (this.state === 'garage' && this.garageCockpitPreview) ||
        (this.state === 'base' && this.baseInVehicle && this.cameraRig.mode === 'fp');
      this.garageBase.vehicle.updateMirrors(this.renderer, this.garageBase.scene, baseMirrorFps);
      this.renderer.render(this.garageBase.scene, this.camera);
      return;
    }
    const mirrorFps = this.state === 'playing' && this.inVehicle && this.cameraRig.mode === 'fp';
    this.vehicle.updateMirrors(this.renderer, this.scene, mirrorFps);
    this.renderer.render(this.scene, this.camera);
  }
}

const game = new VadiKacisiGame();
if (import.meta.env.DEV) {
  window.__vadiGame = game;
}
