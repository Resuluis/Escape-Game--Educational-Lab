import * as THREE from 'three';
import {
  WORLD,
  VEHICLE,
  VEHICLE_MODELS,
  VEHICLE_UPGRADES,
  VEHICLE_PART_META,
  ECONOMY,
  TRADER_NPC,
  CHECKPOINT_GATES,
  FINAL_GOAL_REQUIRED_NPCS,
  PLAYER,
  HORDE,
  ZONES,
  BOTTLE,
  FIRE_RING,
  ZOMBIE_AI,
} from './config.js';
import { SoundFX } from './audio.js';
import { icon } from './ui/icons.js';
import { buildWorld, updateTrees, resetTrees } from './world/worldBuilder.js';
import { RiverAndBridge } from './world/bridge.js';
import { CheckpointGateManager } from './world/checkpoints.js';
import {
  RIVER_CONFIG,
  getDistanceToRoad,
  getRoadCenterX,
  getRoadYaw,
  getTrailHalfWidth,
  getTerrainHeight,
} from './world/terrain.js';
import { EscapeVehicle, createDetachedPartMesh } from './entities/vehicle.js';
import { createSurvivorMeshParts } from './entities/characterMeshes.js';
import { PlayerCharacter } from './entities/player.js';
import { ZombieManager } from './entities/zombie.js';
import { SurvivorManager } from './entities/survivor.js';
import { TraderManager } from './entities/trader.js';
import { PetDogManager } from './entities/petDog.js';
import { LuckyHelperManager } from './entities/luckyHelper.js';
import { NpcAISystem } from './systems/npcAI.js';
import { BottleSystem } from './systems/bottle.js';
import { FireRingSystem } from './systems/fireRing.js';
import { ParticleSystem } from './systems/particles.js';
import { TireTrackManager } from './systems/tireTracks.js';
import { CameraRig } from './systems/cameraRig.js';
import { FpMouseLook } from './systems/fpMouseLook.js';
import { MinimapRadar } from './systems/minimap.js';
import { IntroCinematic } from './systems/introCinematic.js';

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

    // Build Valley World + River & Drawbridge
    this.world = buildWorld(this.scene);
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
    this.ownedUpgrades = new Set();

    // Entities (build SurvivorManager, TraderManager, Checkpoints & Bridge BEFORE ZombieManager so zombies respect colliders!)
    this.vehicle = new EscapeVehicle(this.scene, null, {
      modelId: this.selectedModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
    });
    this._attachVehicleCallbacks();
    this.player = new PlayerCharacter(this.scene);
    this.checkpoints = new CheckpointGateManager(this.scene, this.world.colliders);
    this.survivors = new SurvivorManager(this.scene, this.world.colliders);
    this.traders = new TraderManager(this.scene, this.world.colliders);
    this.petDogs = new PetDogManager(this.scene);
    this.luckyHelpers = new LuckyHelperManager(this.scene);
    this.npcAI = new NpcAISystem();
    this.zombies = new ZombieManager(this.scene, this.world.colliders);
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

    // Game State: title | intro | playing | paused | choice | crewChat | trader | luckyHelper | garage | ended
    this.state = 'title';
    this.activeTraderOutpost = null;
    this.activeLuckyHelper = null;
    this.traderTab = 'upgrades';
    this.activeCrewNpcId = null;
    this.activeCrewSubmenu = null;
    this.chatterHideTimer = 0;
    this._activeChatterNpcId = null;
    this.subtitleTimer = 0;
    this.proximitySubCooldown = 0;
    this.fireParticleTimer = 0;
    this.goalBlockNotifyCooldown = 0;
    this.savedCheckpoint = null;
    this._dialogueCamLook = new THREE.Vector3();
    this._dialogueCamInit = false;
    this._dialogueHiddenZombies = [];
    this._dialogueFocusActive = false;
    this.garageReturnState = 'title';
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
    this.extinguishAnim = null;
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
    this.passengers = []; // { npcId, name, roleIcon, roleKey, perk, coatColor, hatColor }
    this.perks = new Set();
    this.inventory = { ...ECONOMY.START_INVENTORY };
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
      npcChatterBox: document.getElementById('npc-chatter-box'),
      npcSubtitleBar: document.getElementById('npc-subtitle-bar'),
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
      petRow: document.getElementById('pet-row'),
      barPet: document.getElementById('bar-pet'),
      valPet: document.getElementById('val-pet'),
      fireAlertPill: document.getElementById('fire-alert-pill'),
      batTimerPill: document.getElementById('bat-timer-pill'),
      batTimerVal: document.getElementById('bat-timer-val'),
      checkpointPill: document.getElementById('checkpoint-pill'),
      checkpointVal: document.getElementById('checkpoint-val'),
      barNitro: document.getElementById('bar-nitro'),
      valNitro: document.getElementById('val-nitro'),
      icoNitro: document.getElementById('ico-nitro'),
      comboPill: document.getElementById('combo-pill'),
      comboCount: document.getElementById('combo-count'),
      comboBarFill: document.getElementById('combo-bar-fill'),
      btnCrewChat: document.getElementById('btn-crew-chat'),
      icoCrewChat: document.getElementById('ico-crew-chat'),
      crewChatCnt: document.getElementById('crew-chat-cnt'),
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
      cntParts: document.getElementById('cnt-parts'),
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
      choiceTemperament: document.getElementById('choice-temperament'),
      choiceRepReq: document.getElementById('choice-rep-req'),
      choiceSeatsBadge: document.getElementById('choice-seats-badge'),
      choiceStory: document.getElementById('choice-story'),
      choiceInquiryBox: document.getElementById('choice-inquiry-box'),
      choiceInquiryBtns: document.getElementById('choice-inquiry-btns'),
      choiceInquiryReply: document.getElementById('choice-inquiry-reply'),
      choiceRepWarn: document.getElementById('choice-rep-warn'),
      choiceConflictBox: document.getElementById('choice-conflict-box'),
      choiceOverloadWarn: document.getElementById('choice-overload-warn'),
      choiceButtons: document.getElementById('choice-buttons'),

      helperModal: document.getElementById('helper-modal'),
      helperAvatar: document.getElementById('helper-avatar'),
      helperName: document.getElementById('helper-name'),
      helperQuote: document.getElementById('helper-quote'),
      btnHelperAccept: document.getElementById('btn-helper-accept'),
      btnHelperDecline: document.getElementById('btn-helper-decline'),
      btnRespawnCheckpoint: document.getElementById('btn-respawn-checkpoint'),
      respawnCpLabel: document.getElementById('respawn-cp-label'),

      crewChatModal: document.getElementById('crew-chat-modal'),
      crewChatAvatar: document.getElementById('crew-chat-avatar'),
      crewChatMood: document.getElementById('crew-chat-mood'),
      crewChatName: document.getElementById('crew-chat-name'),
      crewChatTrait: document.getElementById('crew-chat-trait'),
      crewChatTabs: document.getElementById('crew-chat-tabs'),
      crewChatTrustBar: document.getElementById('crew-chat-trust-bar'),
      crewChatTrustVal: document.getElementById('crew-chat-trust-val'),
      crewChatBubble: document.getElementById('crew-chat-bubble'),
      crewChatOptions: document.getElementById('crew-chat-options'),

      traderModal: document.getElementById('trader-modal'),
      traderAvatar: document.getElementById('trader-avatar'),
      traderMood: document.getElementById('trader-mood'),
      traderTitle: document.getElementById('trader-title'),
      traderSubtitle: document.getElementById('trader-subtitle'),
      traderWallet: document.getElementById('trader-wallet'),
      traderDialogue: document.getElementById('trader-dialogue'),
      traderChatOptions: document.getElementById('trader-chat-options'),
      btnTraderTabUpgrades: document.getElementById('btn-trader-tab-upgrades'),
      btnTraderTabBarter: document.getElementById('btn-trader-tab-barter'),
      traderShopList: document.getElementById('trader-shop-list'),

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
    const icoPet = document.getElementById('ico-pet');
    if (icoPet) icoPet.innerHTML = icon('dog', 14);
    const icoFireAlert = document.getElementById('ico-fire-alert');
    if (icoFireAlert) icoFireAlert.innerHTML = icon('fire', 14);
    const icoBatTimer = document.getElementById('ico-bat-timer');
    if (icoBatTimer) icoBatTimer.innerHTML = icon('bat', 14);
    const icoCp = document.getElementById('ico-checkpoint');
    if (icoCp) icoCp.innerHTML = icon('checkpoint', 14);
    const icoRespawnCp = document.getElementById('ico-respawn-cp');
    if (icoRespawnCp) icoRespawnCp.innerHTML = icon('checkpoint', 16);
    if (this.ui.helperAvatar) this.ui.helperAvatar.innerHTML = icon('bat', 28);

    document.getElementById('ico-rep').innerHTML = icon('reputation', 16);
    if (this.ui.icoCrewChat) this.ui.icoCrewChat.innerHTML = icon('chat', 15);
    this.ui.icoGarage.innerHTML = icon('garage', 16);
    this.ui.icoCam.innerHTML = icon('camera3p', 17);

    document.getElementById('ico-slot-battery').innerHTML = icon('battery', 19);
    document.getElementById('ico-slot-scrap').innerHTML = icon('scrap', 19);
    document.getElementById('ico-slot-medkit').innerHTML = icon('medkit', 19);
    const icoParts = document.getElementById('ico-slot-parts');
    if (icoParts) icoParts.innerHTML = icon('parts', 19);
    if (this.ui.traderAvatar) this.ui.traderAvatar.innerHTML = icon('trader', 28);
    this.ui.icoPulse.innerHTML = icon('horn', 17);
    this.ui.icoDoor.innerHTML = icon('doorExit', 17);
    this.ui.icoTaunt.innerHTML = icon('taunt', 16);
    this.ui.icoBottle.innerHTML = icon('bottle', 16);
    this.ui.icoFireRing.innerHTML = icon('fire', 16);

    document.getElementById('ico-goal').innerHTML = icon('outpost', 13);
    document.getElementById('ico-horde').innerHTML = icon('horde', 13);

    document.getElementById('ico-start').innerHTML = icon('play', 16);
    document.getElementById('ico-start-garage').innerHTML = icon('garage', 16);
    const labEntryIco = document.getElementById('ico-lab-entry');
    if (labEntryIco) labEntryIco.innerHTML = icon('lab', 16);
    document.getElementById('ico-resume').innerHTML = icon('play', 16);
    document.getElementById('ico-pause-garage').innerHTML = icon('garage', 16);
    this.ui.icoMute.innerHTML = icon('soundOn', 16);
    if (this.ui.icoIntroMute) this.ui.icoIntroMute.innerHTML = icon('soundOn', 14);
    document.getElementById('ico-pause-restart').innerHTML = icon('restart', 16);
    const pauseIntroIco = document.getElementById('ico-pause-intro');
    if (pauseIntroIco) pauseIntroIco.innerHTML = icon('play', 16);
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
      if (this.state === 'crewChat' && (e.code === 'Escape' || e.code === 'KeyB')) {
        this.closeCrewChat();
        return;
      }
      if (this.state === 'trader' && e.code === 'Escape') {
        this.closeTraderModal();
        return;
      }
      if (this.state === 'luckyHelper' && e.code === 'Escape') {
        this.closeLuckyHelperModal();
        return;
      }
      if ((this.state === 'playing' || this.state === 'paused') && (e.code === 'KeyP' || e.code === 'Escape')) {
        this.togglePause();
        return;
      }
      if (this.state !== 'playing') return;

      if (e.code === 'KeyE') this.toggleVehicle();
      else if (e.code === 'KeyB') this.openCrewChat();
      else if (e.code === 'KeyH') this.triggerHorn();
      else if (e.code === 'KeyK' && this.inVehicle) {
        const on = this.vehicle.toggleWipers();
        this.showToast(`Silecekler: ${on ? 'AÇIK' : 'KAPALI'}`, 'car');
      }
      else if (e.code === 'Space' && !this.inVehicle) this.triggerAbility();
      else if (e.code === 'KeyT') this.triggerTaunt();
      else if (e.code === 'KeyQ') this.throwBottle();
      else if (e.code === 'KeyC') this.toggleCamera();
      else if (e.code === 'KeyG') {
        if (this.inVehicle) this.tryOpenGarageFromRoad();
        else this.placeFireRing();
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
      if (this.cameraRig.mode === 'fp') {
        if (this.fpLook.handleDown()) return; // İlk tıklama imleci kilitler
        if (this.player.spikedBatTimer > 0) {
          this._triggerSpikedBatSwing();
        } else {
          this.throwBottle();
        }
        return;
      }
      if (this.player.spikedBatTimer > 0) {
        this._triggerSpikedBatSwing();
        return;
      }
      this._pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      this._hasPointerAim = true;
      this._updatePointerAim();
      this.throwBottle(this._aimTarget);
    });

    document.getElementById('btn-start').addEventListener('click', () => this.startGame());
    document.getElementById('btn-start-garage').addEventListener('click', () => this.openGarage('title'));
    document.getElementById('btn-restart').addEventListener('click', () => this.restartGame());
    document.getElementById('btn-end-garage').addEventListener('click', () => this.openGarage('ended'));
    if (this.ui.btnRespawnCheckpoint) {
      this.ui.btnRespawnCheckpoint.addEventListener('click', () => this.respawnFromCheckpoint());
    }
    if (this.ui.btnHelperAccept) {
      this.ui.btnHelperAccept.addEventListener('click', () => this.acceptLuckyHelperBat());
    }
    if (this.ui.btnHelperDecline) {
      this.ui.btnHelperDecline.addEventListener('click', () => this.closeLuckyHelperModal());
    }
    this.ui.btnPause.addEventListener('click', () => this.togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-pause-garage').addEventListener('click', () => this.openGarage('paused'));
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.restartGame());
    const btnPauseIntro = document.getElementById('btn-pause-replay-intro');
    if (btnPauseIntro) btnPauseIntro.addEventListener('click', () => this.replayIntro());
    if (this.ui.btnIntroSkip) this.ui.btnIntroSkip.addEventListener('click', () => this.introCinematic.skip());
    if (this.ui.btnIntroMute) this.ui.btnIntroMute.addEventListener('click', () => this.toggleMute());
    this.ui.btnGarage.addEventListener('click', () => this.tryOpenGarageFromRoad());
    if (this.ui.btnCrewChat) this.ui.btnCrewChat.addEventListener('click', () => this.openCrewChat());
    const btnCrewClose = document.getElementById('btn-crew-chat-close');
    if (btnCrewClose) btnCrewClose.addEventListener('click', () => this.closeCrewChat());
    const btnTraderClose = document.getElementById('btn-trader-close');
    if (btnTraderClose) btnTraderClose.addEventListener('click', () => this.closeTraderModal());
    if (this.ui.btnTraderTabUpgrades) {
      this.ui.btnTraderTabUpgrades.addEventListener('click', () => {
        this.traderTab = 'upgrades';
        this._renderTraderModal();
      });
    }
    if (this.ui.btnTraderTabBarter) {
      this.ui.btnTraderTabBarter.addEventListener('click', () => {
        this.traderTab = 'barter';
        this._renderTraderModal();
      });
    }
    if (this.ui.npcChatterBox) {
      this.ui.npcChatterBox.addEventListener('click', () => {
        if (this.state === 'playing' && this.passengers.length > 0) {
          this.openCrewChat(this._activeChatterNpcId);
        }
      });
    }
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
    document.getElementById('btn-toggle-car').addEventListener('click', () => this.toggleVehicle());
    this.ui.btnTaunt.addEventListener('click', () => this.triggerTaunt());
    this.ui.btnBottle.addEventListener('click', () => this.throwBottle());
    this.ui.btnFireRing.addEventListener('click', () => this.placeFireRing());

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
        const coats = [0xe67e22, 0xf1f5f9, 0xec4899, 0x8b5cf6, 0x16a34a, 0x06b6d4, 0x92400e];
        const hats = [0x3b82f6, 0x10b981, 0xfacc15, 0x38bdf8, 0x854d0e, 0xf59e0b, 0x4d7c0f];
        const roles = ['mechanic', 'medic', 'twins_ece', 'twins_can', 'scout', 'engineer', 'ranger'];
        const idx = this.vehicle.passengerRoster.length;
        this.vehicle.addPassengerVisual(
          coats[idx % coats.length],
          hats[idx % hats.length],
          roles[idx % roles.length]
        );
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

  startGame() {
    this.sound.unlock();
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(false);
    this._clearInput();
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
      // Carry forward gentle getaway momentum seamlessly out of the cinematic!
      this.vehicle.speed = 7.5;
      this.showToast(`${this.vehicle.spec.name} yolda! Tahliye Tepesi 1160m ileride.`, 'car');
    } else {
      this.showToast('Kaçışa devam ediliyor.', 'car');
    }
    this._introReturnToRun = false;
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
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
    this.passengers.forEach((p) => {
      this.vehicle.addPassengerVisual(
        p.coatColor ?? 0x8b5cf6,
        p.hatColor ?? 0x38bdf8,
        p.roleKey || p.roleIcon || 'mechanic',
        p.npcId || null,
        p.phenotype || null,
        !!p.isInfected
      );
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

    const formatCostText = (cost) => {
      if (!cost) return '';
      const out = [];
      if (cost.parts) out.push(`${cost.parts} Hurda`);
      if (cost.scrap) out.push(`${cost.scrap} Tamir`);
      if (cost.battery) out.push(`${cost.battery} Enerji`);
      if (cost.medkit) out.push(`${cost.medkit} Medkit`);
      return out.join(' + ');
    };

    this.ui.garageUpgrades.innerHTML = VEHICLE_UPGRADES.map((u) => {
      const owned = this.ownedUpgrades.has(u.id);
      const on = owned && !!this.selectedUpgrades[u.id];
      return `
      <button class="g-up-btn ${on ? 'active' : ''} ${!owned ? 'is-locked-up' : ''}" data-up="${u.id}">
        <span class="g-up-ico">${icon(owned ? u.icon : 'lock', 15)}</span>
        <span class="g-up-body">
          <div class="g-card-name">${u.name}</div>
          <div class="g-card-desc">${owned ? u.desc : `Hurdacı Kaya'da: ${formatCostText(u.cost)}`}</div>
        </span>
        <span class="g-up-tag">${on ? 'TAKILI' : owned ? 'SAHİP' : 'TÜCCAR'}</span>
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
        const key = btn.dataset.up;
        if (!this.ownedUpgrades.has(key)) {
          this.sound.playNegativeChoice();
          this.showToast("Bu geliştirme kilitli! Yoldaki Hurdacı Kaya'dan malzeme vererek satın al.", 'trader');
          return;
        }
        this.sound.playGarageInstall();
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
      this._triggerCrewEventSubtitle('crash');
      if (broke) this._handleVehicleBreakdown();
    };
  }

  restartGame() {
    this.sound.unlock();
    this._clearInput();

    this.ownedUpgrades.clear();
    Object.keys(this.selectedUpgrades).forEach((k) => {
      this.selectedUpgrades[k] = false;
    });

    this.scene.remove(this.vehicle.group);
    this.vehicle = new EscapeVehicle(this.scene, null, {
      modelId: this.selectedModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
    });
    this._attachVehicleCallbacks();

    this.player.resetState();
    this.player.hideInVehicle();
    this.bottles.clearAll();
    this.fireRings.clearAll();
    this._spawnOutpostFireRing();

    resetTrees(this.world.destructibleTrees, this.world.colliders);
    this.bridge.reset();
    this.tireTracks.clear();

    this.world.pickups.forEach((p) => {
      p.collected = false;
      p.mesh.visible = true;
    });
    if (this.world.evStations) {
      this.world.evStations.forEach((st) => {
        st.used = false;
        if (st.neonMat) {
          st.neonMat.color.setHex(0x38f2ff);
          st.neonMat.emissive.setHex(0x1bd4f5);
          st.neonMat.emissiveIntensity = 1.6;
        }
      });
    }

    this.survivors.spawnAll(false);
    this.traders.spawnAll(false);
    this.checkpoints.reset();
    this.petDogs.reset();
    this.luckyHelpers.reset();
    this.npcAI.reset();
    this.zombies.spawnValleyZombies(this.world.colliders);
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
    this.extinguishAnim = null;
    this.footstepTimer = 0;
    this.activeEncounter = null;
    this.activeTraderOutpost = null;
    this.activeLuckyHelper = null;
    this.activeCrewNpcId = null;
    this.activeCrewSubmenu = null;
    this.chatterHideTimer = 0;
    this._activeChatterNpcId = null;
    this.subtitleTimer = 0;
    this.proximitySubCooldown = 0;
    this.fireParticleTimer = 0;
    this.goalBlockNotifyCooldown = 0;
    this.savedCheckpoint = null;
    this._dialogueCamInit = false;
    this._exitDialogueFocus(false);
    this.hordeZ = HORDE.START_Z;
    this.runTime = 0;
    this.zombieVoiceTimer = 1.8;
    this.currentZoneId = ZONES[0].id;
    this.currentZoneName = ZONES[0].name;
    this.reputation = 50;
    this.passengers = [];
    this.perks.clear();
    this.inventory = { ...ECONOMY.START_INVENTORY };
    this.decisionLog = [];
    this.cameraRig.initialized = false;

    this.ui.endOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.choiceModal.classList.add('hidden');
    if (this.ui.helperModal) this.ui.helperModal.classList.add('hidden');
    if (this.ui.crewChatModal) this.ui.crewChatModal.classList.add('hidden');
    if (this.ui.traderModal) this.ui.traderModal.classList.add('hidden');
    if (this.ui.npcChatterBox) this.ui.npcChatterBox.classList.add('hidden');
    if (this.ui.npcSubtitleBar) this.ui.npcSubtitleBar.classList.add('hidden');
    if (this.ui.btnRespawnCheckpoint) this.ui.btnRespawnCheckpoint.classList.add('hidden');
    this.ui.garageOverlay.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.state = 'playing';
    this.sound.stopSurvivorHelp();
    this.sound.setBgmActive(true, { ducked: false });
    this._lastInVehicleUI = null;
    this._syncPauseButton();
    this._renderSeatPips();
    this.showToast(`Yeni kaçış başladı (${this.vehicle.spec.name}).`, 'restart');
  }

  _saveCheckpointSnapshot(gateCfg) {
    this.savedCheckpoint = {
      level: gateCfg.level,
      z: gateCfg.z - 8,
      reputation: this.reputation,
      inventory: { ...this.inventory },
      passengers: this.passengers.map((p) => ({
        ...p,
        phenotype: p.phenotype ? { ...p.phenotype, build: p.phenotype.build ? { ...p.phenotype.build } : undefined } : null,
      })),
      ownedUpgrades: Array.from(this.ownedUpgrades),
      selectedUpgrades: { ...this.selectedUpgrades },
      petDog: this.petDogs ? this.petDogs.getSnapshot() : null,
    };
  }

  respawnFromCheckpoint() {
    if (!this.savedCheckpoint) {
      this.restartGame();
      return;
    }
    this.sound.unlock();
    this._clearInput();

    const cp = this.savedCheckpoint;
    const spawnZ = cp.z;
    const spawnX = getRoadCenterX(spawnZ);
    const spawnYaw = getRoadYaw(spawnZ);

    this.ownedUpgrades = new Set(cp.ownedUpgrades);
    this.selectedUpgrades = { ...cp.selectedUpgrades };

    this.scene.remove(this.vehicle.group);
    this.vehicle = new EscapeVehicle(this.scene, null, {
      modelId: this.selectedModelId,
      upgrades: this.selectedUpgrades,
      paintHex: this.selectedPaintHex,
    });
    this._attachVehicleCallbacks();
    this.vehicle.setPose(spawnX, spawnZ, spawnYaw);
    this.vehicle.clearFire();

    this.player.resetState();
    this.player.setExtinguishAnim(false);
    this.player.setRepairAnim(false);
    this.player.hideInVehicle();
    this._clearDetachedParts();
    this._clearFlipHelpers();
    this._exitDialogueFocus(false);

    this.reputation = cp.reputation;
    this.inventory = { ...cp.inventory };
    this.passengers = cp.passengers.map((p) => ({ ...p }));
    this.npcAI.reset();
    this.passengers.forEach((p) => {
      this.npcAI.registerCrewNpc(
        {
          npcId: p.npcId,
          name: p.fullName || p.name,
          shortName: p.name,
          roleIcon: p.roleIcon,
          claimedRole: p.claimedRole || 'Kurtulan',
          actualPerk: p.actualPerk,
          claimedPerk: p.claimedPerk,
          isBluffer: p.isBluffer,
          isInfected: p.isInfected,
          temperament: p.temperament,
          temperamentLabel: p.temperamentLabel,
          voiceGender: p.voiceGender,
        },
        { hasConflict: p.hasConflict }
      );
    });
    this._restoreRealPassengersToVehicle();
    this._recomputePerks();

    if (cp.petDog && this.petDogs) {
      this.petDogs.restoreSnapshot(cp.petDog, this.vehicle.position);
    }

    // Çevredeki zombileri güvenli mesafeye temizle ve sürüyü geriye al
    this.zombies.zombies.forEach((z) => {
      if (Math.hypot(z.pos.x - spawnX, z.pos.z - spawnZ) < 22) {
        z.state = 'dead';
        z.mesh.visible = false;
      }
    });
    this.hordeZ = spawnZ + 62;
    this.inVehicle = true;
    this.doorAnim = null;
    this.repairAnim = null;
    this.extinguishAnim = null;
    this.cameraRig.initialized = false;

    this.ui.endOverlay.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.state = 'playing';
    this.sound.setBgmActive(true, { ducked: false });
    this._lastInVehicleUI = null;
    this._renderSeatPips();
    this.showToast(`Kontrol Noktası ${cp.level} üzerinden devam ediliyor!`, 'checkpoint');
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
    if (this.state !== 'playing' || this.doorAnim || this.repairAnim || this.extinguishAnim || this.vehicle.flipAnim) return;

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

  _createCrewFlipHelper(coatColor, hatColor, roleKey = 'mechanic') {
    const parts = createSurvivorMeshParts(coatColor, hatColor, 0.96, 'peek', roleKey);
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
      const coat = p.coatColor ?? 0x10b981;
      const hat = p.hatColor ?? 0xfacc15;
      const helper = this._createCrewFlipHelper(coat, hat, p.roleKey || p.roleIcon || 'mechanic');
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

  _getRepairDuration(baseSec) {
    if (!this.perks.has('mechanic')) return baseSec;
    const mult = this.perks.has('conflict_penalty') ? 0.65 : 0.42;
    return Math.max(0.45, baseSec * mult);
  }

  _tryExtinguishVehicleFire() {
    if (this.inVehicle || this.doorAnim || this.repairAnim || this.extinguishAnim || !this.vehicle.onFire) return false;
    const carDist = Math.hypot(
      this.player.position.x - this.vehicle.position.x,
      this.player.position.z - this.vehicle.position.z
    );
    if (carDist > 5.8) return false;

    const dx = this.vehicle.position.x - this.player.position.x;
    const dz = this.vehicle.position.z - this.player.position.z;
    this.player.yaw = Math.atan2(-dx, -dz);
    const hasFirefighter = this.perks.has('firefighter');
    const duration = hasFirefighter ? (this.perks.has('conflict_penalty') ? 1.35 : 0.85) : 2.4;

    this.extinguishAnim = {
      t: 0,
      duration,
      sprayTimer: 0,
    };
    this.player.setExtinguishAnim(true);
    this.sound.playExtinguishSpray();
    this.showToast(
      hasFirefighter
        ? 'İtfaiyeci desteğiyle yangın hızla söndürülüyor...'
        : 'Yangın tüpüyle araçtaki alevler söndürülüyor...',
      'extinguisher'
    );
    return true;
  }

  _tryVehiclePartInteraction(allowAttachedRepair = true) {
    if (this.inVehicle || this.doorAnim || this.repairAnim || this.extinguishAnim || this.vehicle.flipAnim) return false;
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
        duration: this._getRepairDuration(1.3),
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
          duration: this._getRepairDuration(1.45),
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
          duration: this._getRepairDuration(1.55),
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

  tryInteractContext() {
    // 0. Burning vehicle extinguish priority on foot!
    if (!this.inVehicle && this._tryExtinguishVehicleFire()) return;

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
      this.spawnComicPopup(fxPos, `+${evStation.chargeAmount}% HIZLI ŞARJ`, '#38f2ff');
      this.showToast(`EV Dolum İstasyonu: Batarya +%${evStation.chargeAmount} şarj edildi!`, 'battery');
      return;
    }

    // 3. On-foot priority: carrying fallen part, picking up fallen part, or flipping overturned vehicle
    if (!this.inVehicle && this._tryVehiclePartInteraction(false)) return;

    // 4. Stray Pet Dog adoption
    const strayDog = this.petDogs ? this.petDogs.getNearestAdoptable(focusPos, 8.5) : null;
    if (strayDog) {
      const pet = this.petDogs.adoptDog(strayDog);
      if (pet) {
        this.reputation += 8;
        this.sound.playDogBark(false);
        this.sound.playRescue();
        this.particles.spawnBurst(pet.pos, 0xfbbf24, 10);
        this.spawnComicPopup(pet.pos, `${pet.name.toUpperCase()} KATILDI! +8 İTİBAR`, '#fde047');
        this.showToast(`${pet.name} yanına katıldı! Yakındaki zombilere saldırarak seni koruyacak.`, 'dog');
        this.decisionLog.push(`Sadık köpek ${pet.name} sahiplenildi (+8 İtibar).`);
        this._triggerCrewEventSubtitle('pet_joined', { petName: pet.name });
      }
      return;
    }

    // 5. Lucky Helper NPC (10-second Spiked Bat)
    const luckyHelper = this.luckyHelpers ? this.luckyHelpers.getNearestAvailable(focusPos, 9.2) : null;
    if (luckyHelper) {
      this.openLuckyHelperModal(luckyHelper);
      return;
    }

    // 6. Hurdacı Kaya Trader Outpost interaction
    const nearTrader = this.traders.findNearbyOutpost(focusPos, 16);
    if (nearTrader) {
      this.openTraderModal(nearTrader);
      return;
    }

    // 7. Survivor shelter encounter interaction
    const enc = this.survivors.findNearbyEncounter(focusPos, 17);
    if (enc) {
      this.openEncounterChoice(enc);
      return;
    }

    // 8. On-foot lug-wrench repair of damaged attached vehicle parts
    if (!this.inVehicle && this._tryVehiclePartInteraction(true)) return;

    // 9. On-foot Spiked Bat swing if active, else F-ability fallback
    if (!this.inVehicle && this.player.spikedBatTimer > 0) {
      this._triggerSpikedBatSwing();
      return;
    }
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

  _getCleanPassengerCount() {
    return this.passengers.filter((p) => !p.isInfected).length;
  }

  _recomputePerks() {
    this.perks.clear();
    let hasAnyConflict = false;
    for (const p of this.passengers) {
      if (p.actualPerk) this.perks.add(p.actualPerk);
      if (p.hasConflict) hasAnyConflict = true;
    }
    if (hasAnyConflict) this.perks.add('conflict_penalty');
  }

  _showNpcSubtitle(speaker, text, tone = 'neutral', duration = 4.2, pitch = 430) {
    if (!this.ui.npcSubtitleBar || !text) return;
    this.subtitleTimer = duration;
    this.ui.npcSubtitleBar.className = `npc-subtitle-bar tone-${tone}`;
    this.ui.npcSubtitleBar.innerHTML = `<span class="sub-speaker">${speaker}:</span><span>“${text}”</span>`;
    this.sound.playNpcBlip(pitch);
  }

  _triggerCrewEventSubtitle(eventType, extra = {}) {
    const ctx = this._buildNpcContext();
    const sub = this.npcAI.getEventSubtitle(eventType, ctx, extra);
    if (sub) {
      this._showNpcSubtitle(sub.name, sub.text, sub.tone || 'neutral', 4.3, sub.voicePitch || 430);
      if (sub.npcId) this.vehicle.setPassengerSpeaking(sub.npcId, 3.0);
      return;
    }
    // Henüz ekipte kimse yoksa kritik sistem olaylarında yine bilgilendirici altyazı göster
    const fallbackMap = {
      vehicle_fire: ['ARAÇ SİSTEMİ', 'Motor bölümü alev aldı! [E] Araçtan inip [F] ile yangını söndür!', 'danger'],
      checkpoint_locked: [
        'KONTROL NOKTASI',
        `Geçiş kilitli! Bu bariyeri açmak için araçta en az ${extra.required || 1} temiz kurtulan olmalı.`,
        'danger',
      ],
      pet_joined: ['EKİP NOTU', `${extra.petName || 'Köpek'} peşimize takıldı! Zombilere saldırarak destek olacak.`, 'good'],
      pet_died: ['ACİL UYARI', `${extra.petName || 'Sadık köpeğin'} öldü ve ZOMBİ KÖPEĞE DÖNÜŞTÜ! Onu durdurmak zorundasın!`, 'danger'],
      infected_attack: ['ACİL UYARI', 'Enfekte kurtulan maskesini düşürdü ve saldırıyor!', 'danger'],
    };
    const fb = fallbackMap[eventType];
    if (fb) {
      this._showNpcSubtitle(fb[0], fb[1], fb[2], 4.2, 360);
    }
  }

  _triggerSpikedBatSwing() {
    if (this.state !== 'playing' || this.inVehicle || this.player.spikedBatTimer <= 0) return;
    if (!this.player.triggerBatSwing()) return;
    this.sound.playBatSwing();
    const hits = this.zombies.applyMeleeBatSwing(this.player.position, this.player.yaw, 3.9, 0.05, (z, killed) => {
      this.sound.playBonk();
      this.particles.spawnBurst(z.pos, 0xfacc15, 7);
      this.cameraRig.shake(0.24, 0.14);
      this.spawnComicPopup(z.pos, killed ? 'ÇAT! SAVURDUN!' : 'GÜM!', '#fde047');
      if (killed) {
        if (z.isTurnedPetDog) {
          this.showToast(`Zombiye dönüşen ${z.turnedPetName} nihayet durduruldu...`, 'dog');
          this.decisionLog.push(`Zombiye dönüşen ${z.turnedPetName} durduruldu.`);
        } else if (z.isInfectedNpc) {
          this.reputation += 8;
          this.spawnComicPopup(z.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), '+8 İTİBAR', '#4ade80');
        } else if (z.type === 'pyro') {
          this.reputation += 3;
        } else if (z.type === 'zombie_dog') {
          this.reputation += 2;
        }
      }
    });
    if (hits === 0) {
      this.spawnComicPopup(this.player.position, 'VUUŞ!', '#a7f3d0');
    }
  }

  _enterDialogueFocus(targetPos, hideVehicle = true) {
    this._dialogueFocusActive = true;
    this._dialogueCamInit = false;
    this.ui.hud.classList.add('hidden');
    if (this.ui.calloutLayer) this.ui.calloutLayer.classList.add('hidden');
    if (this.ui.zombieTagLayer) this.ui.zombieTagLayer.classList.add('hidden');
    if (this.ui.npcChatterBox) this.ui.npcChatterBox.classList.add('hidden');
    if (this.ui.npcSubtitleBar) this.ui.npcSubtitleBar.classList.add('hidden');

    if (hideVehicle) {
      if (this.vehicle && this.vehicle.group) this.vehicle.group.visible = false;
      if (this.player && this.player.group) this.player.group.visible = false;
    } else {
      // Kabin/Telsiz sohbetinde sürücü kafası ve oyuncu gövdesi kamerayı kapatmasın
      if (this.vehicle) this.vehicle.setDriverVisible(false);
    }

    // Konuşulan NPC'nin dibindeki zombileri geçici gizle ki görüntü üst üste binmesin!
    this._dialogueHiddenZombies = [];
    if (targetPos && this.zombies && this.zombies.zombies) {
      for (const z of this.zombies.zombies) {
        if (z.state === 'dead' || !z.mesh.visible) continue;
        const d = Math.hypot(z.pos.x - targetPos.x, z.pos.z - targetPos.z);
        if (d < 9.5) {
          z.mesh.visible = false;
          this._dialogueHiddenZombies.push(z);
        }
      }
    }
  }

  _exitDialogueFocus(restoreHud = true) {
    if (!this._dialogueFocusActive && !restoreHud) return;
    this._dialogueFocusActive = false;
    this._dialogueCamInit = false;
    if (this.vehicle && this.vehicle.group) {
      this.vehicle.group.visible = true;
      this.vehicle.setDriverVisible(this.inVehicle && this.cameraRig.mode !== 'fp');
    }
    if (this.player && this.player.group) {
      this.player.group.visible = !this.inVehicle;
    }
    if (this._dialogueHiddenZombies && this._dialogueHiddenZombies.length > 0) {
      this._dialogueHiddenZombies.forEach((z) => {
        if (z.state !== 'dead') z.mesh.visible = true;
      });
      this._dialogueHiddenZombies = [];
    }
    this.camera.near = 0.2;
    this.camera.updateProjectionMatrix();
    if (this.ui.calloutLayer) this.ui.calloutLayer.classList.remove('hidden');
    if (this.ui.zombieTagLayer) this.ui.zombieTagLayer.classList.remove('hidden');
    if (restoreHud && this.ui.hud) {
      this.ui.hud.classList.remove('hidden');
    }
  }

  _ensureCheckpointSolvableAfterLoss() {
    if (!this.checkpoints || !this.survivors) return;
    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;
    const nextGate = this.checkpoints.getNextGateInfo(focusPos.z);
    const req = nextGate ? nextGate.requiredCleanNpcs : FINAL_GOAL_REQUIRED_NPCS;
    const limitZ = nextGate ? nextGate.z : WORLD.GOAL_Z;
    const cleanNow = this._getCleanPassengerCount();
    if (cleanNow >= req) return;

    // Bu veya önceki seviyede hâlâ kurtarılabilecek temiz sığınak sayısını hesapla
    const availableClean = this.survivors.encounters.filter(
      (e) => !e.resolved && !e.cfg.isInfected && e.pos.z > limitZ
    ).length;

    if (cleanNow + availableClean < req) {
      // Oyuncunun checkpointte kilitlenmesini önlemek için acil yedek temiz kurtulan çıkar!
      const level = nextGate ? nextGate.level : 3;
      const desiredZ = Math.max(limitZ + 22, Math.min(focusPos.z - 34, limitZ + 95));
      const sideOffset = Math.random() < 0.5 ? -12.4 : 12.4;
      const existingNames = new Set(this.survivors.encounters.map((e) => e.cfg.firstName));
      const backupEnc = this.survivors.spawnEmergencyBackupSurvivor(level, desiredZ, sideOffset, existingNames);
      if (backupEnc) {
        // Callout balonunu ekle
        const el = document.createElement('div');
        el.className = 'shout-bubble is-helper hidden';
        el.innerHTML = `${icon(backupEnc.cfg.roleIcon, 13)}<span>${backupEnc.cfg.shoutText}</span>`;
        this.ui.calloutLayer.appendChild(el);
        this.calloutEls.push(el);
        this.showToast(`ACİL TELSİZ: İleride ${backupEnc.cfg.name} adlı temiz bir kurtulan sinyal veriyor!`, 'chat');
        this._triggerCrewEventSubtitle('backup_survivor', { name: backupEnc.cfg.name });
      }
    }
  }

  _ejectPassengerFromCrewChat(npcId) {
    const idx = this.passengers.findIndex((p) => p.npcId === npcId);
    if (idx === -1) return;
    const target = this.passengers[idx];
    this.passengers.splice(idx, 1);
    this.vehicle.removePassengerVisual(npcId);
    this.npcAI.unregisterCrewNpc(npcId);
    this._recomputePerks();
    this._renderSeatPips();
    this.closeCrewChat();

    if (target.isInfected) {
      this.reputation += 10;
      this.sound.playRescue();
      const basePos = this.inVehicle ? this.vehicle.position : this.player.position;
      const sx = basePos.x + (Math.random() < 0.5 ? -3.4 : 3.4);
      const sz = basePos.z - 2.6;
      this._spawnInfectedNpcHostile(sx, sz, target.fullName || target.name);
      this.showToast(`HELAL OLSUN! Enfekte ${target.name} zamanında araçtan atıldı (+10 İtibar)! Ekibin güvende!`, 'check');
      this.decisionLog.push(`Enfekte ${target.name} telsizden fark edilip araçtan atıldı (+10 İtibar).`);
      this._triggerCrewEventSubtitle('crew_saved_eject', { killerName: target.name });
    } else {
      this.reputation = Math.max(0, this.reputation - 12);
      this.sound.playNegativeChoice();
      this.passengers.forEach((p) => {
        const st = this.npcAI.getState(p.npcId);
        if (st) st.trust = Math.max(15, st.trust - 10);
      });
      this.showToast(`YANLIŞ KARAR! ${target.name} temizdi! Araçtan indi (-12 İtibar).`, 'warning');
      this.decisionLog.push(`Temiz kurtulan ${target.name} yanlışlıkla araçtan indirildi (-12 İtibar).`);
      this._ensureCheckpointSolvableAfterLoss();
    }
  }

  openLuckyHelperModal(helper) {
    if (this.state !== 'playing' || !helper || helper.claimed) return;
    this._clearInput();
    this.state = 'luckyHelper';
    this.activeLuckyHelper = helper;
    this._enterDialogueFocus(helper.pos, true);
    this.vehicle.speed *= 0.15;
    this.sound.updateEngine(0, false, false);
    this.sound.setBgmDuck(true);
    this.sound.playNpcBlip(490);

    if (this.ui.helperName) this.ui.helperName.textContent = helper.name;
    if (this.ui.helperQuote) this.ui.helperQuote.textContent = `“${helper.quote}”`;
    if (this.ui.helperModal) this.ui.helperModal.classList.remove('hidden');
  }

  acceptLuckyHelperBat() {
    const helper = this.activeLuckyHelper;
    if (!helper) {
      this.closeLuckyHelperModal();
      return;
    }
    const grant = this.luckyHelpers.claimBat(helper);
    if (grant) {
      this.player.grantSpikedBat(grant.duration);
      this.reputation += 8;
      this.sound.playRescue();
      this.particles.spawnBurst(helper.pos, 0x22c55e, 12);

      // Araç içindeyse hemen güvenli bir şekilde araçtan inip elinde çivili sopayla hazır olsun!
      if (this.inVehicle) {
        const exitPos = this.vehicle.getExitPosition(this.world.colliders);
        this.player.spawnAt(exitPos, this.vehicle.yaw);
        this.player.group.visible = true;
        this.vehicle.setDriverVisible(false);
        this.vehicle.setHandsVisible(false);
        this.inVehicle = false;
      }

      this.spawnComicPopup(this.player.position, 'ÇİVİLİ SOPA (10sn)!', '#4ade80');
      this.showToast(`${grant.helperName} sana 10 saniyeliğine Çivili Sopa verdi! Sol Tık veya [F] ile savur!`, 'bat');
      this.decisionLog.push(`${grant.helperName} yardım etti: 10sn Çivili Sopa (+8 İtibar).`);
      this._showNpcSubtitle(grant.helperName, '10 saniye boyunca zombileri yaklaştırma, bol şans kaptan!', 'good', 4.0, 500);
    }
    this.closeLuckyHelperModal();
  }

  closeLuckyHelperModal() {
    if (this.state !== 'luckyHelper') return;
    if (this.ui.helperModal) this.ui.helperModal.classList.add('hidden');
    this.activeLuckyHelper = null;
    this._exitDialogueFocus(true);
    this.sound.setBgmDuck(false);
    this.cameraRig.initialized = false;
    this.state = 'playing';
  }

  _spawnInfectedNpcHostile(x, z, npcName) {
    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;
    this.zombies.spawnHostileInfectedAt(x, z, this.world.colliders, focusPos, npcName);
    this.sound.playZombieVoice({ intense: true, pitch: 1.12, volumeScale: 1.0 });
    this.particles.spawnBurst(new THREE.Vector3(x, getTerrainHeight(x, z) + 1.0, z), 0xef4444, 12);
    this.spawnComicPopup(new THREE.Vector3(x, getTerrainHeight(x, z) + 1.2, z), 'ENFEKTE SALDIRIYOR!', '#ef4444');
    this._triggerCrewEventSubtitle('infected_attack', { name: npcName });
  }

  _handleInfectedBetrayal(event) {
    if (!event) return;
    if (event.type === 'cough') {
      this._showNpcSubtitle(
        event.name,
        '*Şiddetli boğuk öksürük* ... Gözlerim kararıyor... durdurma şu arabayı...',
        'danger',
        5.5,
        310
      );
      this.showToast(`⚠️ ${event.name} şüpheli şekilde öksürüyor! [B] Telsiz'den araçtan atabilirsin!`, 'warning');
      return;
    }

    if (event.type === 'betray') {
      const idx = this.passengers.findIndex((p) => p.npcId === event.npcId);
      if (idx !== -1) {
        this.passengers.splice(idx, 1);
      }
      this.vehicle.removePassengerVisual(event.npcId);
      this.npcAI.unregisterCrewNpc(event.npcId);

      // Araçtaki temiz NPC'lerden biri varsa ENFEKTE ONU ÖLDÜRÜR ve itibarımız sert düşer!
      const cleanPassengers = this.passengers.filter((p) => !p.isInfected);
      this.sound.playDamage();
      this.cameraRig.shake(0.62, 0.34);

      if (cleanPassengers.length > 0) {
        const victim = cleanPassengers[Math.floor(Math.random() * cleanPassengers.length)];
        const vIdx = this.passengers.findIndex((p) => p.npcId === victim.npcId);
        if (vIdx !== -1) this.passengers.splice(vIdx, 1);
        this.vehicle.removePassengerVisual(victim.npcId);
        this.npcAI.unregisterCrewNpc(victim.npcId);

        this.reputation = Math.max(0, this.reputation - 18);
        this.passengers.forEach((p) => {
          const st = this.npcAI.getState(p.npcId);
          if (st) {
            st.trust = Math.max(12, st.trust - 18);
            st.mood = 'gergin';
          }
        });

        this._recomputePerks();
        this._renderSeatPips();

        const basePos = this.inVehicle ? this.vehicle.position : this.player.position;
        this.spawnComicPopup(basePos, `${victim.name.toUpperCase()} ÖLDÜ! -18 İTİBAR`, '#ef4444');
        this.showToast(
          `TRAJEDİ! Enfekte ${event.name}, temiz kurtulan ${victim.name}'i öldürdü (-18 İtibar) ve araçtan atlayıp saldırıyor!`,
          'warning'
        );
        this.decisionLog.push(`Enfekte ${event.name}, ${victim.name}'i öldürdü (-18 İtibar)!`);
        this._triggerCrewEventSubtitle('crew_murdered', { victimName: victim.name, killerName: event.name });

        const sx = basePos.x + (Math.random() < 0.5 ? -3.2 : 3.2);
        const sz = basePos.z - 2.4;
        this.zombies.spawnHostileInfectedAt(sx, sz, this.world.colliders, basePos, event.name);
        this.sound.playZombieVoice({ intense: true, pitch: 1.12, volumeScale: 1.0 });
        this.particles.spawnBurst(new THREE.Vector3(sx, getTerrainHeight(sx, sz) + 1.0, sz), 0xef4444, 14);

        // Checkpoint soft-lock önleme güvencesi
        this._ensureCheckpointSolvableAfterLoss();
      } else {
        // Araçta başka temiz NPC yoksa doğrudan oyuncuya/araca ağır hasar verir
        this.reputation = Math.max(0, this.reputation - 15);
        this._recomputePerks();
        this._renderSeatPips();
        if (this.inVehicle) {
          this.vehicle.takeDamage(22, false);
        } else {
          this.player.takeDamage(24);
        }
        const basePos = this.inVehicle ? this.vehicle.position : this.player.position;
        const sx = basePos.x + (Math.random() < 0.5 ? -3.2 : 3.2);
        const sz = basePos.z - 2.4;
        this._spawnInfectedNpcHostile(sx, sz, event.name);
        this.showToast(`İHANET! ${event.name} enfekte çıktı, sana saldırıp araçtan fırladı (-15 İtibar)!`, 'warning');
        this.decisionLog.push(`${event.name} araçta enfekte çıkıp saldırdı (-15 İtibar)!`);
      }
    }
  }

  openEncounterChoice(enc) {
    if (this.state !== 'playing' || enc.resolved) return;
    this._clearInput();
    this.state = 'choice';
    this.activeEncounter = enc;
    this._enterDialogueFocus(enc.npcWorldPos || enc.pos, true);
    enc._goodwillGifted = false;
    this.vehicle.speed *= 0.2;
    this.sound.updateEngine(0, false, false);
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
    this.ui.choiceTitle.textContent = `${cfg.name} — İddia: ${cfg.claimedRole}`;
    this.ui.choicePerk.textContent = `Söylediği Pasif Yetenek: ${cfg.claimedPerkLabel}`;
    if (this.ui.choiceTemperament) {
      this.ui.choiceTemperament.textContent = `MİZAÇ: ${cfg.temperamentLabel}`;
    }
    this.ui.choiceSeatsBadge.textContent = `Koltuk ${currentSeats}/${maxSeats}`;
    this.ui.choiceStory.textContent = `“${cfg.story}”`;
    this.ui.choiceOverloadWarn.classList.toggle('hidden', !willOverload);

    this._renderEncounterInquiries(enc);
    this._renderEncounterButtons(enc);
    this.ui.choiceModal.classList.remove('hidden');
  }

  _findConflictingPassenger(cfg) {
    return (
      this.passengers.find(
        (p) => p.temperament === cfg.clashesWith || cfg.temperament === p.clashesWith
      ) || null
    );
  }

  _renderEncounterButtons(enc) {
    const cfg = enc.cfg;
    const repOk = this.reputation >= cfg.minRep || !!enc._goodwillGifted;
    const clashP = this._findConflictingPassenger(cfg);
    const maxSeats = this.vehicle.spec.maxSeats;
    const willOverload = this.passengers.length + cfg.seatsNeeded > maxSeats;

    if (this.ui.choiceRepReq) {
      this.ui.choiceRepReq.textContent = `İTİBAR ${cfg.minRep}+`;
      this.ui.choiceRepReq.className = `npc-mood-pill ${repOk ? 'mood-calm' : 'mood-danger'}`;
    }

    // 1. İtibar Reddi Uyarısı
    if (this.ui.choiceRepWarn) {
      if (!repOk) {
        this.ui.choiceRepWarn.textContent = `${cfg.shortName} itibarını düşük buluyor (${this.reputation}/${cfg.minRep}) ve seninle gelmeyi reddediyor! İtibarını yükselt veya iyi niyet hediyesi sun.`;
        this.ui.choiceRepWarn.classList.remove('hidden');
      } else {
        this.ui.choiceRepWarn.classList.add('hidden');
      }
    }

    // 2. Mizaç Çakışması Uyarısı
    if (this.ui.choiceConflictBox) {
      if (repOk && clashP) {
        this.ui.choiceConflictBox.textContent = `EKİP ÇAKIŞMASI! ${cfg.shortName} (${cfg.temperamentLabel}), araçtaki ${clashP.name} (${clashP.temperamentLabel}) ile aynı araçta olmak istemiyor!`;
        this.ui.choiceConflictBox.classList.remove('hidden');
      } else {
        this.ui.choiceConflictBox.classList.add('hidden');
      }
    }

    this.ui.choiceButtons.innerHTML = '';
    const addBtn = (label, sub, badge, tone, onClick, disabled = false, extraCls = '') => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-opt tone-${tone} ${extraCls}`;
      btn.disabled = disabled;
      btn.innerHTML = `
        <div>
          <div class="opt-title">${label}</div>
          <div class="opt-sub">${sub}</div>
        </div>
        <span class="opt-badge">${badge}</span>
      `;
      if (!disabled) btn.addEventListener('click', onClick);
      this.ui.choiceButtons.appendChild(btn);
    };

    if (!repOk) {
      addBtn(
        `Arabaya Al — ${cfg.shortName} Reddediyor`,
        `Gerekli İtibar: ${cfg.minRep} (Mevcut: ${this.reputation})`,
        'KİLİTLİ',
        'bad',
        null,
        true
      );
      const canGiftBat = this.inventory.battery > 0;
      const canGiftMed = this.inventory.medkit > 0;
      if (canGiftBat || canGiftMed) {
        const giftType = canGiftBat ? 'battery' : 'medkit';
        const giftName = canGiftBat ? '1 Enerji Hücresi' : '1 Medkit';
        addBtn(
          `İyi Niyet Hediyesi Ver (${giftName})`,
          'Güvenini kazan (+10 İtibar) ve arabaya binmeye ikna et',
          'İKNA ET',
          'good',
          () => {
            this.inventory[giftType] = Math.max(0, this.inventory[giftType] - 1);
            this.reputation += 10;
            enc._goodwillGifted = true;
            this.sound.playPickup();
            this.ui.choiceInquiryReply.textContent = `“Bunu paylaşman sözüne güvenebileceğimi gösterdi kaptan. Gelmeye hazırım.”`;
            this.ui.choiceInquiryReply.className = 'inquiry-reply';
            this.ui.choiceInquiryReply.classList.remove('hidden');
            this._renderEncounterButtons(enc);
          },
          false,
          'c-gift'
        );
      }
    } else if (clashP) {
      // Kullanıcı onayı (A4): 3 seçenekli mizaç çakışması çözümü
      const canPersuade = this.reputation >= 55;
      addBtn(
        `Liderlik & İtibar ile İkna Et (-6 İtibar)`,
        canPersuade
          ? `${cfg.shortName} ve ${clashP.name} arasında barış sağla — buff cezası olmadan al`
          : 'En az 55 İtibar gerekli (yolda zombi devirerek veya kurtararak kazan)',
        'İKNA',
        'good',
        () => this._completeEncounterBoard(enc, { repDelta: -6, hasConflict: false }),
        !canPersuade
      );
      addBtn(
        `${clashP.name}'i Sığınakta Bırak & ${cfg.shortName}'i Al`,
        `${clashP.name} güvenli sığınağa geçer, çakışma olmadan ${cfg.shortName} araca biner`,
        'DEĞİŞTİR',
        'neutral',
        () => this._completeEncounterBoard(enc, { repDelta: -4, swapOutPassenger: clashP, hasConflict: false })
      );
      addBtn(
        `İkisini de Zorla Al (Geçici Buff Cezası)`,
        'Gerginlik sürdüğü sürece pasif ekip buffları yarıya düşer — [B] Telsiz ile barıştırılabilir',
        'RİSKLİ',
        'bad',
        () => this._completeEncounterBoard(enc, { repDelta: +6, hasConflict: true })
      );
    } else {
      addBtn(
        `Arabaya Al & Kurtar (+12 İtibar)`,
        `${cfg.claimedRole}: ${cfg.claimedPerkLabel}${willOverload ? ' · Aşırı yük (-hız)' : ''}`,
        'KURTAR',
        'good',
        () => this._completeEncounterBoard(enc, { repDelta: 12, hasConflict: false })
      );
    }

    // Enfekte Deşifre / Kovma seçeneği
    const healthAsked = enc.askedHints && enc.askedHints.has('health');
    addBtn(
      healthAsked ? 'Enfekte Şüphesi — Deşifre Et & Uzaklaştır' : 'Şüpheli Bul — Arabaya Alma & Kov',
      'Eğer gerçekten enfekteyse hemen saldırıya geçer ama ekibini korursun (+8 İtibar)',
      'DEŞİFRE',
      'bad',
      () => this._rejectOrExposeEncounter(enc, true),
      false,
      'c-expose'
    );

    // Geride Bırak / Yola Devam
    addBtn(
      'Almadan Yola Devam Et (-4 İtibar)',
      'Burada bırakıp geç — eğer enfekteyse peşinden saldırabilir!',
      'GEÇ',
      'neutral',
      () => this._rejectOrExposeEncounter(enc, false)
    );
  }

  _completeEncounterBoard(enc, { repDelta = 12, swapOutPassenger = null, hasConflict = false }) {
    const cfg = enc.cfg;

    if (swapOutPassenger) {
      const idx = this.passengers.findIndex((p) => p.npcId === swapOutPassenger.npcId);
      if (idx !== -1) this.passengers.splice(idx, 1);
      this.vehicle.removePassengerVisual(swapOutPassenger.npcId);
      this.npcAI.unregisterCrewNpc(swapOutPassenger.npcId);
      this.decisionLog.push(`${swapOutPassenger.name} yerine ${cfg.name} alındı.`);
    }

    this.reputation = Math.max(0, this.reputation + repDelta);

    this.passengers.push({
      npcId: cfg.npcId,
      name: cfg.shortName || cfg.firstName,
      firstName: cfg.firstName || cfg.shortName,
      fullName: cfg.name,
      roleIcon: cfg.roleIcon,
      roleKey: cfg.roleKey,
      claimedRole: cfg.claimedRole || cfg.role,
      claimedRoleId: cfg.claimedRoleId,
      actualRoleId: cfg.actualRoleId,
      perk: cfg.actualPerk,
      actualPerk: cfg.actualPerk,
      claimedPerk: cfg.claimedPerk,
      perkLabel: cfg.claimedPerkLabel,
      isBluffer: cfg.isBluffer,
      isInfected: cfg.isInfected,
      temperament: cfg.temperament,
      temperamentLabel: cfg.temperamentLabel,
      clashesWith: cfg.clashesWith,
      hasConflict,
      coatColor: cfg.coatColor,
      hatColor: cfg.hatColor,
      voiceGender: cfg.voiceGender,
      phenotype: cfg.phenotype || null,
    });

    this.npcAI.registerCrewNpc(cfg, { hasConflict });
    this.vehicle.addPassengerVisual(cfg.coatColor, cfg.hatColor, cfg.roleKey, cfg.npcId, cfg.phenotype || null, !!cfg.isInfected);
    this._recomputePerks();

    this.sound.playRescue();
    this.particles.spawnBurst(this.vehicle.position, 0x4ade80, 10);
    this.spawnComicPopup(enc.pos, repDelta >= 0 ? `+${repDelta} İTİBAR` : `${repDelta} İTİBAR`, '#a7de63');
    this.showToast(
      hasConflict
        ? `${cfg.name} bindi ama ekipte gerginlik var! [B] Telsiz ile aralarını bul.`
        : `${cfg.name} (${cfg.claimedRole}) ekibe katıldı!`,
      cfg.roleIcon
    );
    this.decisionLog.push(
      `${cfg.name} (${cfg.claimedRole}) arabaya alındı${hasConflict ? ' (ekip çakışması)' : ''}.`
    );

    this.survivors.resolveEncounter(enc, true);
    this._renderSeatPips();
    this._closeEncounterModal();
  }

  _rejectOrExposeEncounter(enc, exposed) {
    const cfg = enc.cfg;
    // Enfekte ise sığınaktaki figürü gizle ki saldırgan zombiyle üst üste çift kopya görünmesin!
    this.survivors.resolveEncounter(enc, !!cfg.isInfected, cfg.isInfected ? 'infected_rejected' : 'left');
    this._closeEncounterModal();

    if (cfg.isInfected) {
      // A2: Arabaya almadığımızda enfekte kurtulan hemen saldırıya geçer!
      this.reputation += exposed ? 8 : 2;
      this.showToast(
        exposed
          ? `Doğru tespit! ${cfg.name} enfekte çıktı ve saldırıya geçiyor! (+8 İtibar)`
          : `${cfg.name} enfekteydi! Onu almayınca çıldırıp saldırdı!`,
        'warning'
      );
      this.decisionLog.push(`${cfg.name} enfekte olarak deşifre edildi ve saldırdı.`);
      this._spawnInfectedNpcHostile(enc.pos.x, enc.pos.z, cfg.name);
    } else {
      const repLoss = exposed ? -6 : -4;
      this.reputation = Math.max(0, this.reputation + repLoss);
      this.sound.playNegativeChoice();
      this.spawnComicPopup(enc.pos, `${repLoss} İTİBAR`, '#f28b7c');
      this.showToast(
        exposed
          ? `${cfg.name} temizdi! Yanlış suçlama yüzünden itibar kaybettin (${repLoss}).`
          : `${cfg.name} sığınakta bırakıldı (${repLoss} İtibar).`,
        'horde'
      );
      this.decisionLog.push(`${cfg.name} alınmadı (${repLoss} İtibar).`);
    }
  }

  _closeEncounterModal() {
    this.activeEncounter = null;
    this.ui.choiceModal.classList.add('hidden');
    this._exitDialogueFocus(true);
    this.sound.stopSurvivorHelp();
    this.sound.setBgmDuck(false);
    this.cameraRig.initialized = false;
    this.state = 'playing';
  }

  _buildNpcContext() {
    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;
    const distToGoal = Math.max(0, Math.round(focusPos.z - WORLD.GOAL_Z));
    const hordeGap = Math.max(0, Math.round(this.hordeZ - focusPos.z));
    const nextOp = this.traders ? this.traders.getNextOutpostAhead(focusPos.z) : null;
    const nextTraderDist = nextOp ? Math.max(0, Math.round(focusPos.z - nextOp.pos.z)) : null;
    const nearTraderOutpost = this.traders ? this.traders.findNearbyOutpost(focusPos, 48) : null;
    return {
      focusZ: focusPos.z,
      distToGoal,
      hordeGap,
      hullPct: Math.round((this.vehicle.hull / this.vehicle.maxHull) * 100),
      batteryPct: Math.round((this.vehicle.battery / this.vehicle.maxBattery) * 100),
      nitroPct: Math.round(this.vehicle.nitro),
      health: Math.round(this.player.health),
      comboCount: this.vehicle.comboCount,
      nitroActive: this.vehicle.nitroActive,
      vehicleBroken: this.vehicle.broken,
      vehicleFlipped: this.vehicle.isFlipped,
      vehicleOnFire: this.vehicle.onFire,
      vehicleName: this.vehicle.spec.name,
      bridgeLowered: this.bridge ? this.bridge.isLowered : false,
      bridgeNearRaised: this.bridge ? !this.bridge.isLowered && Math.abs(focusPos.z - RIVER_CONFIG.Z) < 55 : false,
      zoneId: this.currentZoneId,
      runTime: this.runTime,
      reputation: this.reputation,
      passengers: this.passengers,
      inventory: this.inventory,
      ownedUpgradeCount: this.ownedUpgrades.size,
      nextTraderDist,
      nearTraderOutpost,
    };
  }

  _renderEncounterInquiries(enc) {
    if (!this.ui.choiceInquiryBox) return;
    const qs = enc.cfg.inspectQuestions || [];
    if (qs.length === 0) {
      this.ui.choiceInquiryBox.classList.add('hidden');
      return;
    }
    this.ui.choiceInquiryBox.classList.remove('hidden');
    this.ui.choiceInquiryReply.classList.add('hidden');
    this.ui.choiceInquiryReply.className = 'inquiry-reply hidden';
    this.ui.choiceInquiryReply.textContent = '';
    this.ui.choiceInquiryBtns.innerHTML = '';

    qs.forEach((q) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `inquiry-chip ${enc.askedHints && enc.askedHints.has(q.id) ? 'is-asked' : ''}`;
      btn.textContent = q.label;
      btn.addEventListener('click', () => {
        if (enc.askedHints) enc.askedHints.add(q.id);
        btn.classList.add('is-asked');
        this.sound.playNpcBlip(enc.cfg.voiceGender === 'female' ? 540 : 370);
        this.ui.choiceInquiryReply.textContent = q.reply;
        this.ui.choiceInquiryReply.className = `inquiry-reply ${q.suspicious ? 'is-suspicious' : ''}`;
        this._renderEncounterButtons(enc);
      });
      this.ui.choiceInquiryBtns.appendChild(btn);
    });
  }

  _showNpcChatter(chatter) {
    if (!this.ui.npcChatterBox || !chatter) return;
    const moodMeta = this.npcAI.getMoodMeta(chatter.mood);
    this._activeChatterNpcId = chatter.npcId;
    this.chatterHideTimer = 5.4;
    this.sound.playNpcBlip(chatter.voicePitch);
    this.vehicle.setPassengerSpeaking(chatter.npcId, 3.4);

    this.ui.npcChatterBox.className = `npc-chatter-box mood-${moodMeta.tone}`;
    this.ui.npcChatterBox.innerHTML = `
      <div class="npc-chatter-ico">${icon(chatter.roleIcon, 17)}</div>
      <div class="npc-chatter-body">
        <div class="npc-chatter-head">
          <span class="npc-chatter-name">${chatter.name}</span>
          <span class="npc-id-chip">NPC</span>
          <span class="npc-mood-pill mood-${moodMeta.tone}">${chatter.moodLabel}</span>
        </div>
        <div class="npc-chatter-text">“${chatter.text}”</div>
        <div class="npc-chatter-hint">[B] veya tıkla — Telsizden yanıtla</div>
      </div>
    `;
  }

  openCrewChat(preferredNpcId = null) {
    if (this.state !== 'playing') return;
    if (this.passengers.length === 0) {
      this.showToast('Telsizde kimse yok — önce yoldaki kazazedeleri kurtar!', 'chat');
      return;
    }
    this.sound.unlock();
    this._clearInput();
    this.state = 'crewChat';
    this._enterDialogueFocus(this.vehicle.position, false);
    this.vehicle.speed *= 0.25;
    this.sound.updateEngine(0, false, false);
    this.sound.setBgmDuck(true);

    const validIds = this.passengers.map((p) => p.npcId).filter((id) => this.npcAI.getProfile(id));
    this.activeCrewNpcId =
      preferredNpcId && validIds.includes(preferredNpcId)
        ? preferredNpcId
        : this.activeCrewNpcId && validIds.includes(this.activeCrewNpcId)
          ? this.activeCrewNpcId
          : validIds[0];
    this.activeCrewSubmenu = null;

    const prof = this.npcAI.getProfile(this.activeCrewNpcId);
    if (prof) {
      this.sound.playNpcBlip(prof.voicePitch);
      this._renderCrewChat(`“${prof.greeting}”`);
    }
    if (this.ui.npcChatterBox) this.ui.npcChatterBox.classList.add('hidden');
    this.ui.crewChatModal.classList.remove('hidden');
  }

  closeCrewChat() {
    if (this.state !== 'crewChat') return;
    this.ui.crewChatModal.classList.add('hidden');
    this._exitDialogueFocus(true);
    this.sound.setBgmDuck(false);
    this.cameraRig.initialized = false;
    this.state = 'playing';
  }

  _renderCrewChat(replyText = null) {
    const npcId = this.activeCrewNpcId;
    const prof = this.npcAI.getProfile(npcId);
    if (!prof) return;
    const st = this.npcAI.getState(npcId);
    const moodMeta = this.npcAI.getMoodMeta(st.mood);
    const ctx = this._buildNpcContext();

    this.ui.crewChatAvatar.innerHTML = icon(prof.roleIcon, 26);
    this.ui.crewChatName.textContent = prof.name;
    this.ui.crewChatTrait.textContent = `${prof.role} · ${prof.trait}`;
    this.ui.crewChatMood.textContent = moodMeta.label;
    this.ui.crewChatMood.className = `npc-mood-pill mood-${moodMeta.tone}`;
    this.ui.crewChatTrustBar.style.width = `${st.trust}%`;
    this.ui.crewChatTrustVal.textContent = `${st.trust}%`;
    if (replyText) this.ui.crewChatBubble.textContent = replyText;

    // Tabs for switching between rescued passengers in the car
    this.ui.crewChatTabs.innerHTML = '';
    this.passengers.forEach((p) => {
      if (!this.npcAI.getProfile(p.npcId)) return;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `crew-tab ${p.npcId === npcId ? 'active' : ''}`;
      tab.innerHTML = `${icon(p.roleIcon, 13)}<span>${p.name}</span>`;
      tab.addEventListener('click', () => {
        this.activeCrewNpcId = p.npcId;
        this.activeCrewSubmenu = null;
        const nextProf = this.npcAI.getProfile(p.npcId);
        this.sound.playNpcBlip(nextProf.voicePitch);
        this.vehicle.setPassengerSpeaking(p.npcId, 3.0);
        this._renderCrewChat(`“${nextProf.greeting}”`);
      });
      this.ui.crewChatTabs.appendChild(tab);
    });

    const menu = this.npcAI.getCrewChatMenu(npcId, ctx, this.activeCrewSubmenu);
    this.ui.crewChatOptions.innerHTML = '';
    if (!menu) return;

    menu.options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-opt tone-${opt.tone || 'good'}`;
      if (opt.disabled) btn.disabled = true;
      btn.innerHTML = `
        <div>
          <div class="opt-title">${opt.label}</div>
          ${opt.sub ? `<div class="opt-sub">${opt.sub}</div>` : ''}
        </div>
        <span class="opt-badge">${opt.badge}</span>
      `;
      btn.addEventListener('click', () => {
        const res = this.npcAI.handleCrewChatAction(npcId, opt.id, this._buildNpcContext());
        if (!res) return;
        this.sound.playNpcBlip(res.voicePitch);
        this.vehicle.setPassengerSpeaking(npcId, 3.0);
        this.activeCrewSubmenu = res.submenu;
        if (res.effect && res.effect.ejectPassengerId) {
          this._ejectPassengerFromCrewChat(res.effect.ejectPassengerId);
          return;
        }
        if (res.effect) {
          this._applyCrewSupportEffect(prof, res.effect);
        }
        this._renderCrewChat(`“${res.reply}”`);
      });
      this.ui.crewChatOptions.appendChild(btn);
    });
  }

  _applyCrewSupportEffect(prof, fx) {
    if (fx.hull) this.vehicle.repair(fx.hull);
    if (fx.battery) this.vehicle.battery = Math.min(this.vehicle.maxBattery, this.vehicle.battery + fx.battery);
    if (fx.health) this.player.health = Math.min(PLAYER.MAX_HEALTH, this.player.health + fx.health);
    if (fx.fullStamina) this.player.stamina = PLAYER.MAX_STAMINA;
    if (fx.nitro) this.vehicle.nitro = Math.min(VEHICLE.MAX_NITRO, this.vehicle.nitro + fx.nitro);
    if (fx.parts) this.inventory.parts += fx.parts;
    if (fx.bottles) this.player.bottleAmmo = Math.min(BOTTLE.MAX_AMMO, this.player.bottleAmmo + fx.bottles);
    if (fx.rep) this.reputation += fx.rep;
    if (fx.extinguishFire && this.vehicle.onFire) {
      this.vehicle.extinguishFire(100);
    }
    if (fx.resolveConflict || fx.clearConflict) {
      this.passengers.forEach((p) => {
        p.hasConflict = false;
      });
      this._recomputePerks();
      this.showToast('Ekip içi gerginlik çözüldü! Pasif bufflar tekrar %100 aktif.', 'check');
    } else {
      this.showToast(`${prof.shortName} saha desteği sağladı!`, prof.roleIcon);
    }
    this.sound.playUseItem();
    this.particles.spawnBurst(this.vehicle.position, 0x4ade80, 9);
    this._updateHUD(this.inVehicle ? this.vehicle.position : this.player.position);
  }

  // =========================================================================
  // HURDACI KAYA — TRADER NPC HUB (Bounded Chat + Upgrade Purchase + Barter)
  // =========================================================================

  openTraderModal(outpost) {
    if (this.state !== 'playing' || !outpost) return;
    this.sound.unlock();
    this._clearInput();
    this.state = 'trader';
    this.activeTraderOutpost = outpost;
    this._enterDialogueFocus(outpost.pos, true);
    this.vehicle.speed = 0;
    this.sound.updateEngine(0, false, false);
    this.sound.setBgmDuck(true);
    this.sound.playNpcBlip(310);

    const ctx = this._buildNpcContext();
    const greeting = this.npcAI.getTraderGreeting(outpost, ctx);
    outpost.visited = true;

    this.ui.traderTitle.textContent = TRADER_NPC.name;
    this.ui.traderSubtitle.textContent = `${outpost.cfg.label} · Malzeme Ver, Aracı Güçlendir`;
    this.ui.traderDialogue.textContent = greeting;
    if (this.ui.npcChatterBox) this.ui.npcChatterBox.classList.add('hidden');

    this._renderTraderModal();
    this.ui.traderModal.classList.remove('hidden');
  }

  closeTraderModal() {
    if (this.state !== 'trader') return;
    this.ui.traderModal.classList.add('hidden');
    this.activeTraderOutpost = null;
    this._exitDialogueFocus(true);
    this.sound.setBgmDuck(false);
    this.cameraRig.initialized = false;
    this.state = 'playing';
  }

  _getEffectiveUpgradeCost(upgrade) {
    const base = { ...(upgrade.cost || {}) };
    const hasDiscount = this.npcAI.traderState.discountAvailable;
    if (hasDiscount && base.parts && base.parts > 1) {
      base.parts -= 1;
    }
    return base;
  }

  _canAffordCost(cost) {
    if (cost.parts && this.inventory.parts < cost.parts) return false;
    if (cost.scrap && this.inventory.scrap < cost.scrap) return false;
    if (cost.battery && this.inventory.battery < cost.battery) return false;
    if (cost.medkit && this.inventory.medkit < cost.medkit) return false;
    return true;
  }

  _spendCost(cost) {
    if (cost.parts) this.inventory.parts -= cost.parts;
    if (cost.scrap) this.inventory.scrap -= cost.scrap;
    if (cost.battery) this.inventory.battery -= cost.battery;
    if (cost.medkit) this.inventory.medkit -= cost.medkit;
  }

  _renderTraderModal() {
    const outpost = this.activeTraderOutpost;
    if (!outpost) return;
    const ctx = this._buildNpcContext();
    const tState = this.npcAI.traderState;
    const moodMeta = this.npcAI.getMoodMeta(tState.mood);

    this.ui.traderMood.textContent = moodMeta.label;
    this.ui.traderMood.className = `npc-mood-pill mood-${moodMeta.tone}`;

    this.ui.traderWallet.innerHTML = `
      <span class="wallet-pill">${icon('parts', 14)}<span>Hurda Parça: ${this.inventory.parts}</span></span>
      <span class="wallet-pill">${icon('scrap', 14)}<span>Tamir Kiti: ${this.inventory.scrap}</span></span>
      <span class="wallet-pill">${icon('battery', 14)}<span>Enerji: ${this.inventory.battery}</span></span>
      <span class="wallet-pill">${icon('medkit', 14)}<span>Medkit: ${this.inventory.medkit}</span></span>
      ${tState.discountAvailable ? '<span class="wallet-discount">-1 HURDA İNDİRİMİ AKTİF</span>' : ''}
    `;

    // Left column: Bounded Trader NPC Chat & Haggling
    const chatOpts = this.npcAI.getTraderChatOptions(outpost, ctx);
    this.ui.traderChatOptions.innerHTML = '';
    chatOpts.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-opt tone-${opt.tone || 'good'}`;
      if (opt.disabled) btn.disabled = true;
      btn.innerHTML = `
        <div>
          <div class="opt-title">${opt.label}</div>
          <div class="opt-sub">${opt.sub}</div>
        </div>
        <span class="opt-badge">${opt.badge}</span>
      `;
      btn.addEventListener('click', () => {
        const res = this.npcAI.handleTraderChat(outpost, opt.id, this._buildNpcContext());
        if (!res) return;
        this.sound.playNpcBlip(res.voicePitch);
        this.ui.traderDialogue.textContent = res.reply;
        if (res.discountGranted) {
          this.sound.playPickup();
          this.showToast("Hurdacı Kaya'dan -1 Hurda Parça indirimi kazandın!", 'trader');
        }
        this._renderTraderModal();
      });
      this.ui.traderChatOptions.appendChild(btn);
    });

    // Right column: Subtabs (Upgrades vs Material Barter)
    this.ui.btnTraderTabUpgrades.classList.toggle('active', this.traderTab === 'upgrades');
    this.ui.btnTraderTabBarter.classList.toggle('active', this.traderTab === 'barter');
    this.ui.traderShopList.innerHTML = '';

    if (this.traderTab === 'upgrades') {
      const sorted = [...VEHICLE_UPGRADES].sort((a, b) => (a.tier || 1) - (b.tier || 1));
      sorted.forEach((u) => {
        const owned = this.ownedUpgrades.has(u.id);
        const effCost = this._getEffectiveUpgradeCost(u);
        const affordable = !owned && this._canAffordCost(effCost);
        const discounted = !owned && tState.discountAvailable && (u.cost?.parts || 0) > 1;

        const costChips = [];
        if (effCost.parts) {
          const miss = this.inventory.parts < effCost.parts;
          costChips.push(
            `<span class="cost-chip ${miss ? 'is-missing' : discounted ? 'is-discount' : ''}">${icon('parts', 11)} ${effCost.parts} Hurda</span>`
          );
        }
        if (effCost.scrap) {
          const miss = this.inventory.scrap < effCost.scrap;
          costChips.push(`<span class="cost-chip ${miss ? 'is-missing' : ''}">${icon('scrap', 11)} ${effCost.scrap} Tamir</span>`);
        }
        if (effCost.battery) {
          const miss = this.inventory.battery < effCost.battery;
          costChips.push(`<span class="cost-chip ${miss ? 'is-missing' : ''}">${icon('battery', 11)} ${effCost.battery} Enerji</span>`);
        }
        if (effCost.medkit) {
          const miss = this.inventory.medkit < effCost.medkit;
          costChips.push(`<span class="cost-chip ${miss ? 'is-missing' : ''}">${icon('medkit', 11)} ${effCost.medkit} Medkit</span>`);
        }

        const card = document.createElement('div');
        card.className = `shop-card ${owned ? 'is-owned' : ''}`;
        card.innerHTML = `
          <div class="shop-card-left">
            <span class="shop-ico">${icon(owned ? 'check' : u.icon, 16)}</span>
            <div>
              <div class="shop-title-row">
                <span class="shop-name">${u.name}</span>
                <span class="tier-tag">SEVİYE ${u.tier || 1}</span>
              </div>
              <div class="shop-desc">${u.desc}</div>
              <div class="shop-costs">${owned ? '<span class="cost-chip is-discount">ARACA TAKILI</span>' : costChips.join('')}</div>
            </div>
          </div>
          <button type="button" class="shop-buy-btn ${owned ? 'is-owned-btn' : ''}" ${owned || !affordable ? 'disabled' : ''}>
            ${owned ? 'ALINDI' : 'SATIN AL'}
          </button>
        `;
        const buyBtn = card.querySelector('.shop-buy-btn');
        if (!owned) {
          buyBtn.addEventListener('click', () => this._buyUpgradeFromTrader(u));
        }
        this.ui.traderShopList.appendChild(card);
      });
    } else {
      const barterOffers = [
        {
          id: 'tuneup',
          iconName: 'wrench',
          title: 'Hızlı Saha Bakımı (+40 Gövde & +30 Batarya)',
          desc: 'Kaya aracını hemen onarır ve takviye şarj verir.',
          cost: ECONOMY.FIELD_TUNEUP_COST,
          btnLabel: 'BAKIM YAP',
          disabledReason:
            this.vehicle.hull >= this.vehicle.maxHull - 1 && this.vehicle.battery >= this.vehicle.maxBattery - 1
              ? 'ARAÇ SAĞLAM'
              : null,
          apply: () => {
            this.vehicle.repair(40);
            this.vehicle.battery = Math.min(this.vehicle.maxBattery, this.vehicle.battery + 30);
            this.ui.traderDialogue.textContent = '“İki somun, bir takviye akü — araç kendine geldi evlat!”';
          },
        },
        {
          id: 'sell_medkit',
          iconName: 'parts',
          title: `1 Medkit Ver → +${ECONOMY.SELL_TO_PARTS.medkit} Hurda Parça Al`,
          desc: 'Fazla Medkit\'ini parça kredisine dönüştür.',
          cost: { medkit: 1 },
          btnLabel: 'TAKAS ET',
          apply: () => {
            this.inventory.parts += ECONOMY.SELL_TO_PARTS.medkit;
            this.ui.traderDialogue.textContent = '“Medkit vadide altın değerinde! Buyur iki sağlam hurda parçan.”';
          },
        },
        {
          id: 'sell_battery',
          iconName: 'parts',
          title: `1 Enerji Hücresi Ver → +${ECONOMY.SELL_TO_PARTS.battery} Hurda Parça Al`,
          desc: 'Yedek enerji hücreni Hurda Parça ile takas et.',
          cost: { battery: 1 },
          btnLabel: 'TAKAS ET',
          apply: () => {
            this.inventory.parts += ECONOMY.SELL_TO_PARTS.battery;
            this.ui.traderDialogue.textContent = '“Taze lityum hücresi! Karşılığında +2 Hurda Parça senin.”';
          },
        },
        {
          id: 'sell_scrap',
          iconName: 'parts',
          title: `1 Tamir Kiti Ver → +${ECONOMY.SELL_TO_PARTS.scrap} Hurda Parça Al`,
          desc: 'Fazla Tamir Kitini modifiye parçasına çevir.',
          cost: { scrap: 1 },
          btnLabel: 'TAKAS ET',
          apply: () => {
            this.inventory.parts += ECONOMY.SELL_TO_PARTS.scrap;
            this.ui.traderDialogue.textContent = '“Bu alet seti işime yarar, karşılığında +2 Hurda Parça verdim gitti.”';
          },
        },
        {
          id: 'buy_scrap',
          iconName: 'scrap',
          title: `${ECONOMY.BUY_SUPPLY_PARTS_COST.scrap} Hurda Parça Ver → +1 Tamir Kiti`,
          desc: 'Acil durumlar için çantana Tamir Kiti ekle.',
          cost: { parts: ECONOMY.BUY_SUPPLY_PARTS_COST.scrap },
          btnLabel: 'AL',
          apply: () => {
            this.inventory.scrap += 1;
            this.ui.traderDialogue.textContent = '“Sağlam bir tamir kiti hazırladım, yolda bozulursan [2] ile basarsın.”';
          },
        },
        {
          id: 'buy_battery',
          iconName: 'battery',
          title: `${ECONOMY.BUY_SUPPLY_PARTS_COST.battery} Hurda Parça Ver → +1 Enerji Hücresi`,
          desc: 'Bataryan kritikse yedek Enerji Hücresi al.',
          cost: { parts: ECONOMY.BUY_SUPPLY_PARTS_COST.battery },
          btnLabel: 'AL',
          apply: () => {
            this.inventory.battery += 1;
            this.ui.traderDialogue.textContent = '“Tam dolu 2035 hücresi! [1] tuşuna basınca anında şarj eder.”';
          },
        },
        {
          id: 'buy_medkit',
          iconName: 'medkit',
          title: `${ECONOMY.BUY_SUPPLY_PARTS_COST.medkit} Hurda Parça Ver → +1 Medkit`,
          desc: 'Yaya çatışmalar için Medkit stokla.',
          cost: { parts: ECONOMY.BUY_SUPPLY_PARTS_COST.medkit },
          btnLabel: 'AL',
          apply: () => {
            this.inventory.medkit += 1;
            this.ui.traderDialogue.textContent = '“İlk yardım çantan hazır evlat, kendine dikkat et.”';
          },
        },
      ];

      barterOffers.forEach((offer) => {
        const affordable = !offer.disabledReason && this._canAffordCost(offer.cost);
        const card = document.createElement('div');
        card.className = 'shop-card';
        card.innerHTML = `
          <div class="shop-card-left">
            <span class="shop-ico">${icon(offer.iconName, 16)}</span>
            <div>
              <div class="shop-name">${offer.title}</div>
              <div class="shop-desc">${offer.desc}</div>
            </div>
          </div>
          <button type="button" class="shop-buy-btn" ${affordable ? '' : 'disabled'}>
            ${offer.disabledReason || offer.btnLabel}
          </button>
        `;
        card.querySelector('.shop-buy-btn').addEventListener('click', () => {
          if (!this._canAffordCost(offer.cost)) return;
          this._spendCost(offer.cost);
          offer.apply();
          this.sound.playTradeBuy();
          this._updateHUD(this.inVehicle ? this.vehicle.position : this.player.position);
          this._renderTraderModal();
        });
        this.ui.traderShopList.appendChild(card);
      });
    }
  }

  _buyUpgradeFromTrader(upgrade) {
    if (this.ownedUpgrades.has(upgrade.id)) return;
    const effCost = this._getEffectiveUpgradeCost(upgrade);
    if (!this._canAffordCost(effCost)) return;

    this._spendCost(effCost);
    if (this.npcAI.traderState.discountAvailable && (upgrade.cost?.parts || 0) > 1) {
      this.npcAI.traderState.discountAvailable = false;
      this.npcAI.traderState.discountUsedCount++;
    }

    this.ownedUpgrades.add(upgrade.id);
    this.selectedUpgrades[upgrade.id] = true;
    this.vehicle.setUpgrades({ [upgrade.id]: true });
    this.vehicle.setDriverVisible(this.inVehicle && this.cameraRig.mode !== 'fp');

    this.sound.playTradeBuy();
    this.particles.spawnBurst(this.vehicle.position, 0xfbbf24, 14);
    this.spawnComicPopup(this.vehicle.position, `${upgrade.name.toUpperCase()} TAKILDI!`, '#f5c056');
    this.ui.traderDialogue.textContent = `“Harika seçim kaptan! ${upgrade.name} şasiye cıvatalandı bile — güle güle kullan, zombilere acıma!”`;
    this.decisionLog.push(`Hurdacı Kaya'dan ${upgrade.name} satın alındı.`);
    this.showToast(`${upgrade.name} satın alındı ve araca takıldı!`, upgrade.icon);
    this._updateHUD(this.inVehicle ? this.vehicle.position : this.player.position);
    this._renderTraderModal();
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
    this.traderCalloutEls = this.traders.outposts.map((op) => {
      const el = document.createElement('div');
      el.className = 'shout-bubble is-trader hidden';
      el.innerHTML = `${icon('trader', 13)}<span>${op.cfg.defaultShout}</span>`;
      this.ui.calloutLayer.appendChild(el);
      return el;
    });
    this.petCalloutEls = (this.petDogs ? this.petDogs.strays : []).map((dog) => {
      const el = document.createElement('div');
      el.className = 'shout-bubble is-pet hidden';
      el.innerHTML = `${icon('dog', 13)}<span>HAV! ${dog.name.toUpperCase()} — [F] YANINA AL!</span>`;
      this.ui.calloutLayer.appendChild(el);
      return el;
    });
    this.helperCalloutEls = (this.luckyHelpers ? this.luckyHelpers.helpers : []).map((h) => {
      const el = document.createElement('div');
      el.className = 'shout-bubble is-helper hidden';
      el.innerHTML = `${icon('bat', 13)}<span>HEY! ÇİVİLİ SOPA VEREYİM! [F]</span>`;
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

    if (this.traderCalloutEls && this.traders) {
      const ctx = active ? this._buildNpcContext() : null;
      for (let i = 0; i < this.traders.outposts.length; i++) {
        const op = this.traders.outposts[i];
        const el = this.traderCalloutEls[i];
        if (!active) {
          el.classList.add('hidden');
          continue;
        }
        const dist = Math.hypot(focusPos.x - op.pos.x, focusPos.z - op.pos.z);
        if (dist > 56) {
          el.classList.add('hidden');
          continue;
        }
        const proj = op.calloutPos.clone().project(this.camera);
        if (proj.z > 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
          el.classList.add('hidden');
          continue;
        }
        const span = el.querySelector('span');
        if (span && ctx) {
          const dynText = this.npcAI.getTraderShout(op, ctx);
          if (span.textContent !== dynText) span.textContent = dynText;
        }
        const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
        const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;
        const bob = Math.sin(this.elapsedTime * 3.8 + i + 2) * 3;
        el.style.left = `${x}px`;
        el.style.top = `${y + bob}px`;
        el.style.opacity = `${THREE.MathUtils.clamp(1.25 - dist / 56, 0.4, 1)}`;
        el.classList.remove('hidden');
      }
    }

    // Stray Pet Dog callouts
    if (this.petCalloutEls && this.petDogs) {
      const hasLivingPet = !!(this.petDogs.activePet && this.petDogs.activePet.alive);
      for (let i = 0; i < this.petDogs.strays.length; i++) {
        const dog = this.petDogs.strays[i];
        const el = this.petCalloutEls[i];
        if (!el) continue;
        if (!active || dog.adopted || !dog.alive || hasLivingPet) {
          el.classList.add('hidden');
          continue;
        }
        const dist = Math.hypot(focusPos.x - dog.pos.x, focusPos.z - dog.pos.z);
        if (dist > 44) {
          el.classList.add('hidden');
          continue;
        }
        const proj = dog.pos.clone().add(new THREE.Vector3(0, 1.45, 0)).project(this.camera);
        if (proj.z > 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
          el.classList.add('hidden');
          continue;
        }
        el.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
        el.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight + Math.sin(this.elapsedTime * 5 + i) * 3}px`;
        el.style.opacity = `${THREE.MathUtils.clamp(1.2 - dist / 44, 0.4, 1)}`;
        el.classList.remove('hidden');
      }
    }

    // Lucky Helper callouts
    if (this.helperCalloutEls && this.luckyHelpers) {
      for (let i = 0; i < this.luckyHelpers.helpers.length; i++) {
        const h = this.luckyHelpers.helpers[i];
        const el = this.helperCalloutEls[i];
        if (!el) continue;
        if (!active || h.claimed) {
          el.classList.add('hidden');
          continue;
        }
        const dist = Math.hypot(focusPos.x - h.pos.x, focusPos.z - h.pos.z);
        if (dist > 48) {
          el.classList.add('hidden');
          continue;
        }
        const proj = h.pos.clone().add(new THREE.Vector3(0, 2.35, 0)).project(this.camera);
        if (proj.z > 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
          el.classList.add('hidden');
          continue;
        }
        el.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
        el.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight + Math.sin(this.elapsedTime * 4.2 + i) * 3}px`;
        el.style.opacity = `${THREE.MathUtils.clamp(1.2 - dist / 48, 0.4, 1)}`;
        el.classList.remove('hidden');
      }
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

  endGame(won, reason) {
    this.state = 'ended';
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

    this.ui.endBadge.textContent = won ? 'TAHLİYE TAMAMLANDI' : 'KAÇIŞ KESİLDİ';
    this.ui.endTitle.textContent = won ? "Tahliye Tepesi'ne Ulaştın" : 'Sürü Seni Durdurdu';
    this.ui.endSubtitle.textContent = reason;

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

    if (this.ui.btnRespawnCheckpoint) {
      const canRespawn = !won && !!this.savedCheckpoint;
      this.ui.btnRespawnCheckpoint.classList.toggle('hidden', !canRespawn);
      if (canRespawn && this.ui.respawnCpLabel) {
        this.ui.respawnCpLabel.textContent = `KONTROL NOKTASI ${this.savedCheckpoint.level}'DEN DEVAM ET`;
      }
    }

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
    this.skyColor.lerp(new THREE.Color(zone.skyColor), Math.min(1, dt * 1.4));
    this.fogColor.lerp(new THREE.Color(zone.fogColor), Math.min(1, dt * 1.4));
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

    // Pet Dog HP Row
    if (this.ui.petRow && this.petDogs) {
      const pet = this.petDogs.activePet;
      const showPet = !!(pet && pet.alive);
      this.ui.petRow.classList.toggle('hidden', !showPet);
      if (showPet) {
        const petPct = Math.round((pet.hp / pet.maxHp) * 100);
        this.ui.barPet.style.width = `${petPct}%`;
        this.ui.valPet.textContent = `${pet.name.slice(0, 5)} ${Math.round(pet.hp)}`;
      }
    }

    // Vehicle Fire Alert Pill & 10s Spiked Bat Countdown Pill
    if (this.ui.fireAlertPill) {
      this.ui.fireAlertPill.classList.toggle('hidden', !this.vehicle.onFire);
    }
    if (this.ui.batTimerPill && this.ui.batTimerVal) {
      const batActive = this.player.spikedBatTimer > 0;
      this.ui.batTimerPill.classList.toggle('hidden', !batActive);
      if (batActive) {
        this.ui.batTimerVal.textContent = `ÇİVİLİ SOPA ${this.player.spikedBatTimer.toFixed(1)}s`;
      }
    }

    // Checkpoint Clean-NPC Progress Pill
    if (this.ui.checkpointPill && this.ui.checkpointVal && this.checkpoints) {
      const cleanCnt = this._getCleanPassengerCount();
      const nextGate = this.checkpoints.getNextGateInfo(focusPos.z);
      const req = nextGate ? nextGate.requiredCleanNpcs : FINAL_GOAL_REQUIRED_NPCS;
      const lbl = nextGate ? `SV.${nextGate.level}` : 'FİNAL';
      this.ui.checkpointVal.textContent = `${lbl} · TEMİZ NPC ${cleanCnt}/${req}`;
      this.ui.checkpointPill.classList.toggle('is-ready', cleanCnt >= req);
    }

    // Combo Pill
    if (this.vehicle.comboCount >= 2 && this.vehicle.comboTimer > 0) {
      this.ui.comboPill.classList.remove('hidden');
      this.ui.comboCount.textContent = `x${this.vehicle.comboCount} COMBO`;
      this.ui.comboBarFill.style.width = `${Math.round((this.vehicle.comboTimer / VEHICLE.COMBO_WINDOW) * 100)}%`;
    } else {
      this.ui.comboPill.classList.add('hidden');
    }

    // Garage button ready indicator when vehicle is stopped / nearly stopped
    const garageReady = Math.abs(this.vehicle.speed) <= 3.2;
    this.ui.btnGarage.classList.toggle('is-ready', garageReady);
    this.ui.btnGarage.classList.toggle('is-locked', !garageReady);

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
    // Top-right Reputation
    this.ui.valRep.textContent = `${this.reputation}`;
    const distToGoal = Math.max(0, Math.round(focusPos.z - WORLD.GOAL_Z));
    this.ui.goalDist.textContent = `${distToGoal}m`;
    const hordeGap = Math.max(0, Math.round(this.hordeZ - focusPos.z));
    this.ui.hordeDist.textContent = `${hordeGap}m`;
    this.ui.hordeChip.classList.toggle('danger', hordeGap < 28);

    // Compact Bottom-Left Dock + Crew Chat Button
    this.ui.cntBattery.textContent = `${this.inventory.battery}`;
    this.ui.cntScrap.textContent = `${this.inventory.scrap}`;
    this.ui.cntMedkit.textContent = `${this.inventory.medkit}`;
    if (this.ui.cntParts) this.ui.cntParts.textContent = `${this.inventory.parts}`;
    if (this.ui.btnCrewChat) {
      const hasCrew = this.passengers.length > 0;
      this.ui.btnCrewChat.classList.toggle('hidden', !hasCrew);
      if (this.ui.crewChatCnt) this.ui.crewChatCnt.textContent = `${this.passengers.length}`;
    }

    const cd = this.inVehicle ? this.vehicle.pulseTimer : this.player.dashCooldown;
    this.ui.pulseCd.textContent = cd > 0 ? `${cd.toFixed(1)}s` : this.inVehicle ? 'H' : 'SPC';
    this.ui.btnPulse.classList.toggle('cooldown', cd > 0);

    // Context Prompt (Bridge Valve / Raised Bridge / EV Station / Survivor Shelter / Vehicle Return)
    this._updatePartDamageStrip();

    const nearEnc = this.survivors.findNearbyEncounter(focusPos, 17);
    const nearTrader = this.traders ? this.traders.findNearbyOutpost(focusPos, 16) : null;
    const nearDog = this.petDogs ? this.petDogs.getNearestAdoptable(focusPos, 8.5) : null;
    const nearHelper = this.luckyHelpers ? this.luckyHelpers.getNearestAvailable(focusPos, 9.2) : null;
    const nearEV = this._findNearbyEVStation(focusPos);
    const nearPart = !this.inVehicle && !this.carryingPart
      ? this.detachedParts.find(
          (dp) => Math.hypot(this.player.position.x - dp.pos.x, this.player.position.z - dp.pos.z) < 3.6
        )
      : null;
    const carDist = !this.inVehicle
      ? Math.hypot(this.player.position.x - this.vehicle.position.x, this.player.position.z - this.vehicle.position.z)
      : Infinity;

    if (!this.inVehicle && this.extinguishAnim) {
      const pct = Math.round((this.extinguishAnim.t / this.extinguishAnim.duration) * 100);
      this.ui.contextPrompt.innerHTML = `${icon('extinguisher', 16)}<span>Yangın Söndürülüyor... %${pct}</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.repairAnim) {
      const pct = Math.round((this.repairAnim.t / this.repairAnim.duration) * 100);
      this.ui.contextPrompt.innerHTML = `${icon('wrench', 16)}<span>Bijon Anahtarıyla Tamir Ediliyor... %${pct}</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.vehicle.flipAnim) {
      this.ui.contextPrompt.innerHTML = `${icon('flip', 16)}<span>Araç Ekiple Tekerleklerine Çevriliyor...</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.vehicle.onFire && carDist <= 5.8) {
      this.ui.contextPrompt.innerHTML = `${icon('extinguisher', 16)}<span>ARAÇ YANIYOR! [F] Yangın Tüpüyle Söndür${this.perks.has('firefighter') ? ' (İtfaiyeci Hızlı!)' : ''}</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (this.inVehicle && this.vehicle.onFire) {
      this.ui.contextPrompt.innerHTML = `${icon('fire', 16)}<span>ARAÇ YANIYOR! [E] Araçtan inip [F] ile söndür!</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.bridge.isPlayerNearValve(this.player.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('scrap', 16)}<span>Köprü Vanası — [F] Asma Köprüyü İndir</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (this.inVehicle && this.bridge.isVehicleNearBridge(this.vehicle.position)) {
      this.ui.contextPrompt.innerHTML = `${icon('horde', 16)}<span>Köprü Kalkık! [E] Araçtan inip sağdaki kırmızı vanayı [F] ile çevir</span>`;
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
    } else if (nearDog) {
      this.ui.contextPrompt.innerHTML = `${icon('dog', 16)}<span>Dost Köpek ${nearDog.name} — [F] Yanına Al (+8 İtibar)</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearHelper) {
      this.ui.contextPrompt.innerHTML = `${icon('bat', 16)}<span>${nearHelper.name} (Şanslı Yardımcı) — [F] 10sn Çivili Sopa Al</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearTrader) {
      this.ui.contextPrompt.innerHTML = `${icon('trader', 16)}<span>${TRADER_NPC.name} (${nearTrader.cfg.label}) — [F] Takas &amp; Sohbet</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearEV) {
      this.ui.contextPrompt.innerHTML = `${icon('battery', 16)}<span>EV Dolum İstasyonu — [F] Hızlı Şarj (+%${nearEV.chargeAmount})</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (nearEnc) {
      this.ui.contextPrompt.innerHTML = `${icon(nearEnc.cfg.roleIcon, 16)}<span>${nearEnc.cfg.name} sesleniyor — [F] Yüz Yüze Konuş</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle && this.player.spikedBatTimer > 0) {
      this.ui.contextPrompt.innerHTML = `${icon('bat', 16)}<span>Çivili Sopa Aktif (${this.player.spikedBatTimer.toFixed(1)}s) — Sol Tık veya [F] Savur!</span>`;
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
      return;
    }

    this.elapsedTime += dt;

    this.world.animatedFlames.forEach((fl, i) => {
      fl.scale.y = 0.85 + Math.sin(this.elapsedTime * 11 + i) * 0.22;
      fl.rotation.y += dt * 2.5;
    });
    this.world.pickups.forEach((p, i) => {
      if (p.collected) return;
      p.mesh.position.y = p.baseY + Math.sin(this.elapsedTime * 2.8 + i) * 0.16;
      p.mesh.rotation.y += dt * 1.1;
    });
    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;
    this.survivors.update(dt, this.elapsedTime, focusPos, this.zombies.zombies, this.activeEncounter);
    if (this.traders) this.traders.update(dt, this.elapsedTime, focusPos, this.activeTraderOutpost);
    if (this.luckyHelpers) this.luckyHelpers.update(dt, this.elapsedTime, focusPos, this.activeLuckyHelper);
    this.bridge.update(dt, this.elapsedTime, this.particles, this.sound);

    // 1. şahıs dışında, araçta, duraklatılmış, garajda veya bitmiş oyunda imleç kilidini bırak
    this.fpLook.sync();

    if (this.state === 'garage') {
      this.sound.updateEngine(0, false, false);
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
          this.spawnComicPopup(this.vehicle.position, `${(VEHICLE_PART_META[pk] || pk).toUpperCase()} TAMİR!`, '#a7de63');
          this.showToast(`${VEHICLE_PART_META[pk] || pk} tamir edildi ve takıldı!`, 'wrench');
        }
      }

      // Animated Fire Extinguisher Sequence (söndürme mekaniği)
      if (this.extinguishAnim) {
        this.extinguishAnim.t += dt;
        this.extinguishAnim.sprayTimer -= dt;
        if (this.extinguishAnim.sprayTimer <= 0) {
          this.extinguishAnim.sprayTimer = 0.16;
          this.sound.playExtinguishSpray();
          this.particles.spawnExtinguisherFoam(this.player.position, this.vehicle.getHoodWorldPosition(), 6);
        }
        if (this.extinguishAnim.t >= this.extinguishAnim.duration) {
          this.vehicle.extinguishFire(100);
          this.player.setExtinguishAnim(false);
          this.extinguishAnim = null;
          this.reputation += 5;
          this.sound.playUseItem();
          this.spawnComicPopup(this.vehicle.position, 'YANGIN SÖNDÜRÜLDÜ! +5 İTİBAR', '#7ae6de');
          this.showToast('Araçtaki alevler söndürüldü! Tekrar yola çıkabilirsin.', 'extinguisher');
        }
      }

      // Active burning vehicle hood flames
      if (this.vehicle.onFire) {
        this.fireParticleTimer -= dt;
        if (this.fireParticleTimer <= 0) {
          this.fireParticleTimer = 0.12;
          this.particles.spawnVehicleFire(this.vehicle.getHoodWorldPosition(), 3);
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
            this._triggerCrewEventSubtitle('crash');
          },
          onVehicleCrash: (impactSpd, _c, zone = 'front') => {
            const intensity = THREE.MathUtils.clamp(impactSpd / 16, 0.45, 1.2);
            this.sound.playCarCrash(intensity);
            this.cameraRig.shake(0.26 * intensity, 0.14);
            // High-speed valley crashes deal directional part damage (balanced so light bumps stay fun)
            if (impactSpd > 10.5) {
              this._applyImpactPartDamage(impactSpd * 0.85, zone);
            }
            if (impactSpd > 6.5) {
              this._triggerCrewEventSubtitle('crash');
            }
          },
          onFireBreakdown: () => {
            this._handleVehicleBreakdown();
            this.showToast('Yangın aracı devre dışı bıraktı! Önce [F] ile söndür, sonra tamir et.', 'fire');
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
          if (zombie.state === 'ko') {
            if (zombie.isTurnedPetDog) {
              this.showToast(`Zombiye dönüşen ${zombie.turnedPetName} durduruldu...`, 'dog');
              this.decisionLog.push(`Zombiye dönüşen ${zombie.turnedPetName} durduruldu.`);
            } else if (zombie.isInfectedNpc) {
              this.reputation += 8;
              this.spawnComicPopup(zombie.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), '+8 İTİBAR', '#4ade80');
            }
          }
          this.spawnComicPopup(zombie.pos, zombie.state === 'ko' ? 'DEVİRDİN!' : `STUN ${BOTTLE.STUN_DURATION.toFixed(1)}s`, '#facc15');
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
          this.repairAnim || this.extinguishAnim || this.vehicle.flipAnim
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
        if (!this.inVehicle && this.player.isMoving && !this.repairAnim && !this.extinguishAnim && !this.vehicle.flipAnim) {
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
      const hordeSpeed = HORDE.BASE_SPEED + progress * HORDE.SPEED_PER_PROGRESS;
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
        zone.zombieSpeedMult,
        {
          onHowlerScream: (howler, howlRadius, alertedCount) => {
            this.sound.playHowlerScream();
            this.particles.spawnSonicRing(howler.pos, howlRadius, 0xf43f5e);
            this.spawnComicPopup(howler.pos, alertedCount > 0 ? `ULUMA +${alertedCount}!` : 'ULUMA!', '#f43f5e');
          },
          onPyroFlame: (pyro, tPos, inVeh) => {
            this.sound.playFlameWhoosh();
            const targetPt = inVeh ? this.vehicle.getHoodWorldPosition() : tPos;
            this.particles.spawnFlameJet(pyro.pos, targetPt, 16);
            this.cameraRig.shake(0.32, 0.18);
            const distCar = Math.hypot(pyro.pos.x - this.vehicle.position.x, pyro.pos.z - this.vehicle.position.z);
            if (inVeh || distCar < 14.5) {
              const newlyIgnited = this.vehicle.igniteFire(100);
              if (newlyIgnited) {
                this.sound.playFireIgnite();
                this.spawnComicPopup(this.vehicle.position, 'ARAÇ YANIYOR!', '#ff5500');
                this.showToast('Alev zombisi aracı tutuşturdu! [E] İn ve [F] ile söndür!', 'fire');
                this._triggerCrewEventSubtitle('vehicle_fire');
              }
            }
            if (!inVeh) {
              const distP = Math.hypot(pyro.pos.x - this.player.position.x, pyro.pos.z - this.player.position.z);
              if (distP < 13.8 && !this.player.isDashing) {
                this.player.takeDamage(12);
                this.spawnComicPopup(this.player.position, '-12 ALEV', '#f97316');
              }
            }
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
            const label = combo >= 2 ? `x${combo} COMBO +${nitroGain}%` : killed ? `DEVİRDİN +${nitroGain}%` : `BONK +${nitroGain}%`;
            this.spawnComicPopup(z.pos, label, combo >= 3 ? '#38f2ff' : '#f5c056');

            // Balanced Salvage Parts & Reputation drops: reward skilled combos & special zombie takedowns!
            let partsAward = 0;
            if (combo > 0 && combo % ECONOMY.COMBO_PARTS_STEP === 0) {
              partsAward += 1;
            }
            if (killed && z.isTurnedPetDog) {
              this.showToast(`Zombiye dönüşen ${z.turnedPetName} durduruldu...`, 'dog');
              this.decisionLog.push(`Zombiye dönüşen ${z.turnedPetName} durduruldu.`);
            } else if (killed && z.classType === 'behemoth') {
              partsAward += 2;
              this.reputation += 4;
            } else if (killed && z.classType === 'pyro') {
              partsAward += 1;
              this.reputation += 3;
            } else if (killed && z.classType === 'zombie_dog') {
              this.reputation += 2;
            } else if (killed && z.isInfectedNpc) {
              this.reputation += 8;
            } else if (killed && z.variant && z.variant.id === 'bruiser') {
              partsAward += ECONOMY.HEAVY_ZOMBIE_PARTS;
              this.reputation += 2;
            }
            if (partsAward > 0) {
              this.inventory.parts += partsAward;
              this.spawnComicPopup(
                z.pos.clone().add(new THREE.Vector3(0, 0.9, 0)),
                `+${partsAward} HURDA PARÇA`,
                '#fb923c'
              );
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
            parts: ['+1 HURDA PARÇA', 0xfb923c, '#fdba74'],
          };
          const [txt, hex, css] = labelMap[p.type] || labelMap.scrap;
          this.particles.spawnBurst(new THREE.Vector3(p.x, p.baseY, p.z), hex, 7);
          this.spawnComicPopup(
            new THREE.Vector3(p.x, p.baseY, p.z),
            gotBottle ? `${txt} · +1 ŞİŞE` : txt,
            css
          );
        }
      }

      for (const enc of this.survivors.encounters) {
        if (enc.resolved) continue;
        const dist = Math.hypot(focusPos.x - enc.interactPos.x, focusPos.z - enc.interactPos.z);
        if (dist < 8.6) {
          this.openEncounterChoice(enc);
          break;
        }
        if (!enc._passedWarned && focusPos.z < enc.pos.z - 28) {
          enc._passedWarned = true;
          this.showToast(`${enc.cfg.name} geride kaldı — kontrol noktası için geri dönüp kurtarabilirsin.`, 'horde');
        }
      }

      // Friendly Pet Dog companion AI & zombie combat
      if (this.petDogs) {
        this.petDogs.update(
          dt,
          this.elapsedTime,
          this.player.position,
          this.vehicle.position,
          this.inVehicle,
          this.zombies,
          {
            onPetBite: (pet, z, killed) => {
              this.sound.playDogBark(false);
              this.particles.spawnBurst(z.pos, 0xfbbf24, 5);
              this.spawnComicPopup(z.pos, killed ? `${pet.name.toUpperCase()} DEVİRDİ!` : 'HAV! ISIRDI!', '#fde047');
              if (killed) this.reputation += 2;
            },
            onPetHurt: (pet, dmg) => {
              this.sound.playDogBark(true);
              this.spawnComicPopup(pet.pos, `-${dmg} CAN`, '#f28b7c');
            },
            onPetDied: (pet) => {
              this.sound.playDogBark(true);
              this.sound.playZombieVoice({ intense: true, pitch: 1.28, volumeScale: 0.95 });
              this.particles.spawnBurst(pet.pos, 0x84cc16, 12);
              this.particles.spawnBurst(pet.pos, 0xef4444, 8);
              this.zombies.spawnTurnedPetDogAt(pet.pos.x, pet.pos.z, this.world.colliders, focusPos, pet.name);
              this.spawnComicPopup(pet.pos, `${pet.name.toUpperCase()} ZOMBİYE DÖNÜŞTÜ!`, '#ef4444');
              this.showToast(`${pet.name} öldü ve ZOMBİ KÖPEĞE DÖNÜŞTÜ! Onu öldürmek zorundasın!`, 'warning');
              this.decisionLog.push(`Evcil köpek ${pet.name} öldü ve zombi köpeğe dönüştü!`);
              this._triggerCrewEventSubtitle('pet_died', { petName: pet.name });
            },
          }
        );
      }

      // Physical Level Checkpoint Barriers (1 clean NPC -> L2, 2 clean NPCs -> L3)
      const cleanNpcCount = this._getCleanPassengerCount();
      if (this.checkpoints) {
        this.checkpoints.update(dt, this.elapsedTime, focusPos, cleanNpcCount, {
          onGateUnlocked: (gateCfg) => {
            this.sound.playCheckpointUnlock();
            this.showToast(`Kontrol Noktası ${gateCfg.level} bariyeri açıldı! (${gateCfg.nextLevelName})`, 'checkpoint');
          },
          onCheckpointSaved: (gateCfg) => {
            this.reputation += 10;
            this._saveCheckpointSnapshot(gateCfg);
            this.sound.playCheckpointUnlock();
            this.spawnComicPopup(focusPos, `KONTROL ${gateCfg.level} KAYDEDİLDİ! +10 İTİBAR`, '#4ade80');
            this.showToast(`Kontrol Noktası ${gateCfg.level} kaydedildi! ${gateCfg.unlockNote}`, 'checkpoint');
            this.decisionLog.push(`Kontrol Noktası ${gateCfg.level} geçildi (+10 İtibar).`);
          },
        });
        const gateBlock = this.checkpoints.enforceLockedGate(
          focusPos,
          this.inVehicle ? this.vehicle : null,
          cleanNpcCount
        );
        if (gateBlock.blocked && gateBlock.shouldNotify) {
          this.sound.playNegativeChoice();
          this.showToast(
            `Kontrol Noktası ${gateBlock.gate.level} kilitli! Geçmek için en az ${gateBlock.gate.requiredCleanNpcs} temiz NPC almalısın (Şu an: ${cleanNpcCount}).`,
            'checkpoint'
          );
          this._triggerCrewEventSubtitle('checkpoint_locked', { required: gateBlock.gate.requiredCleanNpcs });
        }
      }

      // Live NPC Subtitle cooldown & Zombie Proximity Subtitle Reactions
      if (this.subtitleTimer > 0) {
        this.subtitleTimer -= dt;
        if (this.subtitleTimer <= 0 && this.ui.npcSubtitleBar) {
          this.ui.npcSubtitleBar.classList.add('hidden');
        }
      }
      if (this.proximitySubCooldown > 0) {
        this.proximitySubCooldown -= dt;
      } else if (this.passengers.length > 0) {
        const nearZ = this.zombies.getNearestActiveZombie(focusPos, 10.5);
        if (nearZ && nearZ.zombie) {
          this.proximitySubCooldown = 11.5;
          const ev =
            nearZ.zombie.type === 'pyro'
              ? 'pyro_near'
              : nearZ.zombie.type === 'zombie_dog'
                ? 'zombie_dog_near'
                : 'zombie_near';
          this._triggerCrewEventSubtitle(ev);
        }
      }

      const effMaxSpd = this.vehicle.getEffectiveStats().maxSpeed;
      this.sound.updateEngine((this.vehicle.speed / effMaxSpd) * (this.vehicle.nitroActive ? 1.25 : 1), this.inVehicle && !this.vehicle.broken, true);

      // Win / Loss Checks: Final Evacuation Gate requires at least 3 clean NPCs!
      if (this.goalBlockNotifyCooldown > 0) this.goalBlockNotifyCooldown -= dt;
      if (focusPos.z <= WORLD.GOAL_Z + 3) {
        if (cleanNpcCount < FINAL_GOAL_REQUIRED_NPCS) {
          focusPos.z = WORLD.GOAL_Z + 5.5;
          if (this.inVehicle) {
            this.vehicle.position.z = WORLD.GOAL_Z + 5.5;
            if (this.vehicle.speed > 0) this.vehicle.speed = -2.2;
          }
          if (this.goalBlockNotifyCooldown <= 0) {
            this.goalBlockNotifyCooldown = 3.5;
            this.sound.playNegativeChoice();
            this.showToast(
              `Tahliye Kapısı Kilitli! En az ${FINAL_GOAL_REQUIRED_NPCS} temiz NPC kurtarmalısın (Mevcut: ${cleanNpcCount}/${FINAL_GOAL_REQUIRED_NPCS}).`,
              'checkpoint'
            );
            this._triggerCrewEventSubtitle('checkpoint_locked', { required: FINAL_GOAL_REQUIRED_NPCS });
          }
        } else {
          const finishNote = this.inVehicle
            ? `Tahliye kapısından pickup'ınla başarıyla geçtin. ${cleanNpcCount} temiz yolcuyu güvenli bölgeye ulaştırdın.`
            : `Son etabı yaya tamamlayarak Tahliye Tepesi'ne ulaştın! ${cleanNpcCount} temiz kurtulan tahliye edildi.`;
          this.endGame(true, finishNote);
        }
      } else if (this.player.health <= 0) {
        this.endGame(false, 'Yaya mücadele sırasında enfekteler seni durdurdu. Medkit (3), Kaçınma (Space), şişe (Q) ve ateş çemberi (G) ile mesafeni koru.');
      }

      // Autonomous live NPC AI Cabin Radio Chatter & Secret Infected Betrayal Timers
      if (this.chatterHideTimer > 0) {
        this.chatterHideTimer -= dt;
        if (this.chatterHideTimer <= 0 && this.ui.npcChatterBox) {
          this.ui.npcChatterBox.classList.add('hidden');
        }
      }
      if (this.passengers.length > 0) {
        const aiResult = this.npcAI.update(dt, this._buildNpcContext());
        if (aiResult && aiResult.chatter) {
          this._showNpcChatter(aiResult.chatter);
        }
        if (aiResult && aiResult.infectedEvent) {
          this._handleInfectedBetrayal(aiResult.infectedEvent);
        }
      }

      this._updateHUD(focusPos);
      this.radar.render({
        focusPos,
        vehiclePos: this.vehicle.position,
        inVehicle: this.inVehicle,
        zombies: this.zombies.zombies,
        encounters: this.survivors.encounters,
        traders: this.traders ? this.traders.outposts : [],
        checkpoints: this.checkpoints ? this.checkpoints.gates : [],
        petDogs: this.petDogs ? this.petDogs.strays : [],
        luckyHelpers: this.luckyHelpers ? this.luckyHelpers.helpers : [],
        pickups: this.world.pickups,
        hordeZ: this.hordeZ,
        scoutBonus: this.perks.has('scout'),
        bridge: this.bridge,
        evStations: this.world.evStations,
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
    } else if (
      this.state === 'choice' ||
      this.state === 'trader' ||
      this.state === 'luckyHelper' ||
      this.state === 'crewChat'
    ) {
      // 1st-Person Face-to-Face NPC Dialogue Camera (smooth close-up portrait framing!)
      let fpPose = null;
      if (this.state === 'choice' && this.activeEncounter) {
        fpPose = this.survivors.getFirstPersonInspectPose(this.activeEncounter);
      } else if (this.state === 'trader' && this.activeTraderOutpost) {
        fpPose = this.traders.getFirstPersonInspectPose(this.activeTraderOutpost);
      } else if (this.state === 'luckyHelper' && this.activeLuckyHelper) {
        fpPose = this.luckyHelpers.getFirstPersonInspectPose(this.activeLuckyHelper);
      } else if (this.state === 'crewChat') {
        fpPose = this.vehicle.getCockpitPassengerLookPose(this.activeCrewNpcId);
      }

      if (fpPose) {
        if (!this._dialogueCamInit) {
          // İlk karede anında temiz kadraja otur — araç/ağaç/duvar içinden geçip üst üste binmesin!
          this.camera.near = 0.08;
          this.camera.fov = 46;
          this.camera.updateProjectionMatrix();
          this.camera.position.copy(fpPose.eye);
          this._dialogueCamLook.copy(fpPose.look);
          this.camera.lookAt(this._dialogueCamLook);
          this._dialogueCamInit = true;
        } else {
          const lerpAlpha = Math.min(1, dt * 8.5);
          this.camera.position.lerp(fpPose.eye, lerpAlpha);
          this._dialogueCamLook.lerp(fpPose.look, lerpAlpha);
          this.camera.lookAt(this._dialogueCamLook);
        }
      }
    } else {
      this._dialogueCamInit = false;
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
    const mirrorFps =
      (this.state === 'playing' && this.inVehicle && this.cameraRig.mode === 'fp') ||
      (this.state === 'garage' && this.garageCockpitPreview);
    this.vehicle.updateMirrors(this.renderer, this.scene, mirrorFps);
    this.renderer.render(this.scene, this.camera);
  }
}

const game = new VadiKacisiGame();
if (import.meta.env.DEV) {
  window.__vadiGame = game;
}
