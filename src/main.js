import * as THREE from 'three';
import { WORLD, VEHICLE, PLAYER, HORDE, ZONES, BOTTLE, FIRE_RING, ZOMBIE_AI } from './config.js';
import { SoundFX } from './audio.js';
import { icon } from './ui/icons.js';
import { buildWorld } from './world/worldBuilder.js';
import { EscapeVehicle } from './entities/vehicle.js';
import { PlayerCharacter } from './entities/player.js';
import { ZombieManager } from './entities/zombie.js';
import { SurvivorManager } from './entities/survivor.js';
import { BottleSystem } from './systems/bottle.js';
import { FireRingSystem } from './systems/fireRing.js';
import { ParticleSystem } from './systems/particles.js';
import { CameraRig } from './systems/cameraRig.js';
import { FpMouseLook } from './systems/fpMouseLook.js';
import { MinimapRadar } from './systems/minimap.js';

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

    // Build Valley World
    this.world = buildWorld(this.scene);
    this.particles = new ParticleSystem(this.scene);
    this.radar = new MinimapRadar(document.getElementById('minimap'));

    // Entities (build SurvivorManager BEFORE ZombieManager so zombies respect shelter colliders!)
    this.vehicle = new EscapeVehicle(this.scene);
    this.player = new PlayerCharacter(this.scene);
    this.survivors = new SurvivorManager(this.scene, this.world.colliders);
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

    // Game State: title | playing | paused | choice | ended
    this.state = 'title';
    this.inVehicle = true;
    this.activeEncounter = null;
    this.hordeZ = HORDE.START_Z;
    this.elapsedTime = 0;
    this.runTime = 0;
    this.dustTimer = 0;
    this.smokeTimer = 0;
    this.chimneyTimer = 0;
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
      sprint: false,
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
      popupLayer: document.getElementById('popup-layer'),
      toastBox: document.getElementById('toast-box'),
      contextPrompt: document.getElementById('context-prompt'),

      btnPause: document.getElementById('btn-pause'),
      icoPause: document.getElementById('ico-pause'),
      pauseBtnLabel: document.getElementById('pause-btn-label'),
      pauseZone: document.getElementById('pause-zone'),
      pauseCrewBox: document.getElementById('pause-crew-box'),
      pauseCrewList: document.getElementById('pause-crew-list'),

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
      footStatusStrip: document.getElementById('foot-status-strip'),
      pillStealth: document.getElementById('pill-stealth'),
      pillSurface: document.getElementById('pill-surface'),

      valRep: document.getElementById('val-rep'),
      btnCam: document.getElementById('btn-cam'),
      icoCam: document.getElementById('ico-cam'),
      camLabel: document.getElementById('cam-label'),

      btnMute: document.getElementById('btn-mute'),
      icoMute: document.getElementById('ico-mute'),
      muteLabel: document.getElementById('mute-label'),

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
    document.getElementById('ico-stamina').innerHTML = icon('stamina', 14);

    document.getElementById('ico-rep').innerHTML = icon('reputation', 16);
    this.ui.icoCam.innerHTML = icon('camera3p', 17);

    document.getElementById('ico-slot-battery').innerHTML = icon('battery', 19);
    document.getElementById('ico-slot-scrap').innerHTML = icon('scrap', 19);
    document.getElementById('ico-slot-medkit').innerHTML = icon('medkit', 19);
    this.ui.icoPulse.innerHTML = icon('sonic', 17);
    this.ui.icoDoor.innerHTML = icon('doorExit', 17);
    this.ui.icoTaunt.innerHTML = icon('taunt', 16);
    this.ui.icoBottle.innerHTML = icon('bottle', 16);
    this.ui.icoFireRing.innerHTML = icon('fire', 16);

    document.getElementById('ico-goal').innerHTML = icon('outpost', 13);
    document.getElementById('ico-horde').innerHTML = icon('horde', 13);

    document.getElementById('ico-start').innerHTML = icon('play', 16);
    const labEntryIco = document.getElementById('ico-lab-entry');
    if (labEntryIco) labEntryIco.innerHTML = icon('lab', 16);
    document.getElementById('ico-resume').innerHTML = icon('play', 16);
    this.ui.icoMute.innerHTML = icon('soundOn', 16);
    document.getElementById('ico-pause-restart').innerHTML = icon('restart', 16);
    document.getElementById('ico-restart').innerHTML = icon('restart', 16);
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this._setKey(e.code, true);

      if (this.state === 'title' && e.code === 'Enter') {
        this.startGame();
        return;
      }
      if (this.state === 'ended' && e.code === 'KeyR') {
        this.restartGame();
        return;
      }
      if ((this.state === 'playing' || this.state === 'paused') && (e.code === 'KeyP' || e.code === 'Escape')) {
        this.togglePause();
        return;
      }
      if (this.state !== 'playing') return;

      if (e.code === 'KeyE') this.toggleVehicle();
      else if (e.code === 'Space') this.triggerAbility();
      else if (e.code === 'KeyT') this.triggerTaunt();
      else if (e.code === 'KeyQ') this.throwBottle();
      else if (e.code === 'KeyG') this.placeFireRing();
      else if (e.code === 'KeyC') this.toggleCamera();
      else if (e.code === 'KeyM') this.toggleMute();
      else if (e.code === 'Digit1') this.useItem('battery');
      else if (e.code === 'Digit2') this.useItem('scrap');
      else if (e.code === 'Digit3') this.useItem('medkit');
      else if (e.code === 'KeyF') {
        const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;
        const enc = this.survivors.findNearbyEncounter(focusPos, 17);
        if (enc) this.openEncounterChoice(enc);
        else if (!this.inVehicle) this.triggerFAbility();
      }
    });

    window.addEventListener('keyup', (e) => this._setKey(e.code, false));

    const canvas = this.renderer.domElement;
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
        if (this.fpLook.handleDown()) return; // İlk tıklama imleci kilitler, şişe atmaz
        this.throwBottle();
        return;
      }
      this._pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      this._hasPointerAim = true;
      this._updatePointerAim();
      this.throwBottle(this._aimTarget);
    });

    document.getElementById('btn-start').addEventListener('click', () => this.startGame());
    document.getElementById('btn-restart').addEventListener('click', () => this.restartGame());
    this.ui.btnPause.addEventListener('click', () => this.togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.restartGame());
    this.ui.btnCam.addEventListener('click', () => this.toggleCamera());
    this.ui.btnMute.addEventListener('click', () => this.toggleMute());
    document.getElementById('btn-item-battery').addEventListener('click', () => this.useItem('battery'));
    document.getElementById('btn-item-scrap').addEventListener('click', () => this.useItem('scrap'));
    document.getElementById('btn-item-medkit').addEventListener('click', () => this.useItem('medkit'));
    this.ui.btnPulse.addEventListener('click', () => this.triggerAbility());
    document.getElementById('btn-toggle-car').addEventListener('click', () => this.toggleVehicle());
    this.ui.btnTaunt.addEventListener('click', () => this.triggerTaunt());
    this.ui.btnBottle.addEventListener('click', () => this.throwBottle());
    this.ui.btnFireRing.addEventListener('click', () => this.placeFireRing());
  }

  _setKey(code, pressed) {
    if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = pressed;
    if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = pressed;
    if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = pressed;
    if (code === 'KeyD' || code === 'ArrowRight') this.input.right = pressed;
    if (code === 'ShiftLeft' || code === 'ShiftRight') this.input.sprint = pressed;
  }

  _clearInput() {
    this.input.forward = false;
    this.input.backward = false;
    this.input.left = false;
    this.input.right = false;
    this.input.sprint = false;
  }

  startGame() {
    this.sound.unlock();
    this.state = 'playing';
    this.ui.startOverlay.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this._syncPauseButton();
    this.showToast('KAÇIŞ-35 hazır. Tahliye Tepesi 1160m ileride.', 'car');
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this._clearInput();
      this.sound.updateEngine(0, false, false);
      this.ui.pauseZone.textContent = `Bölge: ${this.currentZoneName}`;
      this._renderPauseCrew();
      this.ui.pauseOverlay.classList.remove('hidden');
      this._syncPauseButton();
    } else if (this.state === 'paused') {
      this.state = 'playing';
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

  _renderSeatPips() {
    const count = this.passengers.length;
    const total = Math.max(VEHICLE.MAX_SEATS, count);
    let html = '';
    for (let i = 0; i < total; i++) {
      const cls = i < count ? (i >= VEHICLE.MAX_SEATS ? 'seat-pip overload' : 'seat-pip filled') : 'seat-pip';
      html += `<span class="${cls}"></span>`;
    }
    this.ui.seatPips.innerHTML = html;
    this.ui.valSeats.textContent = `${count}/${VEHICLE.MAX_SEATS}`;
  }

  restartGame() {
    this.sound.unlock();
    this._clearInput();

    this.scene.remove(this.vehicle.group);
    this.vehicle = new EscapeVehicle(this.scene);

    this.player.resetState();
    this.player.hideInVehicle();
    this.bottles.clearAll();
    this.fireRings.clearAll();
    this._spawnOutpostFireRing();

    this.world.pickups.forEach((p) => {
      p.collected = false;
      p.mesh.visible = true;
    });

    this.survivors.spawnAll(false);
    this.zombies.spawnValleyZombies(this.world.colliders);
    this._mountShoutCallouts();

    this.inVehicle = true;
    this.activeEncounter = null;
    this.hordeZ = HORDE.START_Z;
    this.runTime = 0;
    this.currentZoneId = ZONES[0].id;
    this.currentZoneName = ZONES[0].name;
    this.reputation = 50;
    this.passengers = [];
    this.perks.clear();
    this.inventory = { battery: 1, scrap: 1, medkit: 1 };
    this.decisionLog = [];
    this.cameraRig.initialized = false;

    this.ui.endOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.choiceModal.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.state = 'playing';
    this._syncPauseButton();
    this._renderSeatPips();
    this.showToast('Yeni kaçış başladı.', 'restart');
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
  }

  toggleVehicle() {
    if (this.state !== 'playing') return;

    if (this.inVehicle) {
      this.vehicle.speed *= 0.2;
      const exitPos = this.vehicle.getExitPosition(this.world.colliders);
      this.player.spawnAt(exitPos, this.vehicle.yaw);
      this.vehicle.setDriverVisible(false);
      this.inVehicle = false;
      this.sound.playDoorToggle(false);
      this.showToast('Pickup\'tan indin. Yaya yürürken zombiler seni daha geç fark eder.', 'foot');
    } else {
      const dist = Math.hypot(
        this.player.position.x - this.vehicle.position.x,
        this.player.position.z - this.vehicle.position.z
      );
      if (this.vehicle.broken) {
        if (dist <= PLAYER.ENTER_EXIT_RADIUS + 1.5) {
          this.showToast('Pickup arızalı! Binmek için önce [2] Tamir Kiti ile onar.', 'scrap');
        } else {
          this.showToast(`Arızalı pickup ${Math.round(dist)}m uzakta. Yaya devam edebilir veya dönüp tamir edebilirsin.`, 'horde');
        }
        return;
      }
      if (dist <= PLAYER.ENTER_EXIT_RADIUS) {
        this.player.hideInVehicle();
        this.vehicle.setDriverVisible(this.cameraRig.mode !== 'fp');
        this.inVehicle = true;
        this.sound.playDoorToggle(true);
        this.showToast('Pickup\'a bindin.', 'car');
      } else {
        this.showToast(`Araca binmek için biraz daha yaklaş (${Math.round(dist)}m).`, 'car');
      }
    }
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

  triggerAbility() {
    if (this.state !== 'playing') return;

    if (this.inVehicle) {
      if (this.vehicle.pulseTimer > 0) return;
      if (this.vehicle.battery < VEHICLE.PULSE_COST) {
        this.showToast('Sonik korna için yeterli batarya yok.', 'battery');
        return;
      }
      this.vehicle.battery = Math.max(0, this.vehicle.battery - VEHICLE.PULSE_COST);
      const cdMult = this.perks.has('morale') ? 0.75 : 1.0;
      this.vehicle.pulseTimer = VEHICLE.PULSE_COOLDOWN * cdMult;

      this.sound.playSonicHorn();
      this.particles.spawnSonicRing(this.vehicle.position, VEHICLE.PULSE_RADIUS, 0x38f2ff);
      this.cameraRig.shake(0.45, 0.22);

      const hits = this.zombies.applyRepulseWave(
        this.vehicle.position,
        VEHICLE.PULSE_RADIUS,
        16,
        (pos) => this.particles.spawnBurst(pos, 0x38f2ff, 5)
      );
      this.spawnComicPopup(
        this.vehicle.position,
        hits > 0 ? `SONİK İTİŞ x${hits}` : 'SONİK DALGA',
        '#7ae6de'
      );
    } else {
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
      if (this.vehicle.battery >= 99) {
        this.showToast('Batarya zaten dolu.', 'battery');
        return;
      }
      this.inventory.battery--;
      this.vehicle.battery = Math.min(VEHICLE.MAX_BATTERY, this.vehicle.battery + 45);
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
      if (this.vehicle.hull >= 99) {
        this.showToast('Araç gövdesi zaten sağlam.', 'hull');
        return;
      }
      const wasBroken = this.vehicle.broken;
      this.inventory.scrap--;
      this.vehicle.repair(45);
      this.sound.playUseItem();
      this.particles.spawnBurst(this.vehicle.position, 0xfbbf24, 8);
      this.spawnComicPopup(this.vehicle.position, wasBroken ? 'ONARILDI!' : '+45% TAMİR', '#f5c056');
      if (wasBroken) {
        this.showToast('Pickup tekrar çalışır durumda! [E] ile binebilirsin.', 'car');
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

  tryInteractEncounter() {
    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;
    const enc = this.survivors.findNearbyEncounter(focusPos, 17);
    if (enc) this.openEncounterChoice(enc);
  }

  openEncounterChoice(enc) {
    if (this.state !== 'playing' || enc.resolved) return;
    this.state = 'choice';
    this.activeEncounter = enc;
    this.vehicle.speed *= 0.25;
    this.sound.playAlert();

    const cfg = enc.cfg;
    const currentSeats = this.passengers.length;
    const willOverload = currentSeats + cfg.seatsNeeded > VEHICLE.MAX_SEATS;

    this.ui.choiceAvatar.innerHTML = icon(cfg.roleIcon, 28);
    this.ui.choiceTitle.textContent = `${cfg.name} — ${cfg.role}`;
    this.ui.choicePerk.textContent = `Ekip Bonusu: ${cfg.perkLabel}`;
    this.ui.choiceSeatsBadge.textContent = `Koltuk ${currentSeats}/${VEHICLE.MAX_SEATS}`;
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
    if (fx.battery) this.vehicle.battery = Math.min(VEHICLE.MAX_BATTERY, this.vehicle.battery + fx.battery);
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
    this.state = 'playing';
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

  endGame(won, reason) {
    this.state = 'ended';
    this.sound.updateEngine(0, false, false);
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
    if (this._lastInVehicleUI !== this.inVehicle) {
      this._lastInVehicleUI = this.inVehicle;
      this.ui.icoMode.innerHTML = icon(this.inVehicle ? 'car' : 'foot', 14);
      this.ui.icoMode.classList.toggle('is-foot', !this.inVehicle);
      this.ui.modeLabel.textContent = this.inVehicle ? 'KAÇIŞ-35' : 'YAYA';
      this.ui.icoPulse.innerHTML = icon(this.inVehicle ? 'sonic' : 'dash', 17);
      this.ui.pulseLabel.textContent = this.inVehicle ? 'SONİK' : 'KAÇINMA';
      this.ui.icoDoor.innerHTML = icon(this.inVehicle ? 'doorExit' : 'doorEnter', 17);
      this.ui.carToggleLabel.textContent = this.inVehicle ? 'İN' : 'BİN';
    }

    const kmh = this.inVehicle
      ? Math.round(Math.abs(this.vehicle.speed) * 3.1)
      : Math.round(this.player.currentSpeed * 2.1);
    this.ui.speedReadout.textContent = `${kmh} KM/S`;

    const batPct = Math.round(this.vehicle.battery);
    const hullPct = Math.round(this.vehicle.hull);
    const hpPct = Math.round(this.player.health);
    const stamPct = Math.round(this.player.stamina);

    this.ui.barBattery.style.width = `${batPct}%`;
    this.ui.valBattery.textContent = `${batPct}`;
    this.ui.barHull.style.width = `${hullPct}%`;
    this.ui.barHull.className = `meter-fill ${this.vehicle.broken ? 'f-alert' : 'f-ochre'}`;
    this.ui.valHull.textContent = this.vehicle.broken ? 'BOZUK' : `${hullPct}`;
    this.ui.valHull.classList.toggle('is-broken', this.vehicle.broken);
    this.ui.barHealth.style.width = `${hpPct}%`;
    this.ui.valHealth.textContent = `${hpPct}`;
    this.ui.staminaRow.classList.toggle('hidden', this.inVehicle);
    this.ui.barStamina.style.width = `${stamPct}%`;
    this.ui.barStamina.className = `meter-fill ${this.player.staminaExhausted ? 'f-alert' : 'f-moss'}`;
    this.ui.valStamina.textContent = `${stamPct}`;

    this.ui.footStatusStrip.classList.toggle('hidden', this.inVehicle);
    this.ui.footDockSep.classList.toggle('hidden', this.inVehicle);
    this.ui.footDockActions.classList.toggle('hidden', this.inVehicle);
    if (!this.inVehicle) {
      const inFire = !!this.fireRings.isPointInside(this.player.position.x, this.player.position.z);
      if (inFire) {
        this.ui.pillStealth.textContent = 'ATEŞ GÜVENLİ';
        this.ui.pillStealth.className = 'foot-pill is-fire';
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

      const surfMap = { trail: 'PATİKA', offroad: 'YOL DIŞI', mud: 'ÇAMUR', rocky: 'KAYALIK' };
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

    // Bottom-right Radar Telemetry
    const distToGoal = Math.max(0, Math.round(focusPos.z - WORLD.GOAL_Z));
    this.ui.goalDist.textContent = `${distToGoal}m`;
    const hordeGap = Math.max(0, Math.round(this.hordeZ - focusPos.z));
    this.ui.hordeDist.textContent = `${hordeGap}m`;
    this.ui.hordeChip.classList.toggle('danger', hordeGap < 28);

    // Compact Bottom-Left Dock
    this.ui.cntBattery.textContent = `${this.inventory.battery}`;
    this.ui.cntScrap.textContent = `${this.inventory.scrap}`;
    this.ui.cntMedkit.textContent = `${this.inventory.medkit}`;

    const cd = this.inVehicle ? this.vehicle.pulseTimer : this.player.dashCooldown;
    this.ui.pulseCd.textContent = cd > 0 ? `${cd.toFixed(1)}s` : 'SPC';
    this.ui.btnPulse.classList.toggle('cooldown', cd > 0);

    // Context Prompt (Survivor shelter nearby OR return/repair vehicle)
    const nearEnc = this.survivors.findNearbyEncounter(focusPos, 17);
    if (nearEnc) {
      this.ui.contextPrompt.innerHTML = `${icon(nearEnc.cfg.roleIcon, 16)}<span>${nearEnc.cfg.name} sesleniyor — [F] Konuş veya yaklaş</span>`;
      this.ui.contextPrompt.classList.remove('hidden');
    } else if (!this.inVehicle) {
      const carDist = Math.hypot(
        this.player.position.x - this.vehicle.position.x,
        this.player.position.z - this.vehicle.position.z
      );
      if (carDist <= PLAYER.ENTER_EXIT_RADIUS + 1.2) {
        if (this.vehicle.broken) {
          const msg =
            this.inventory.scrap > 0
              ? 'Pickup bozuldu — [2] Tamir Kiti ile onar'
              : 'Pickup bozuldu — Kamplardan Tamir Kiti bul veya yaya kaç';
          this.ui.contextPrompt.innerHTML = `${icon('scrap', 16)}<span>${msg}</span>`;
        } else {
          this.ui.contextPrompt.innerHTML = `${icon('car', 16)}<span>Pickup\'a binmek için [E] tuşuna bas</span>`;
        }
        this.ui.contextPrompt.classList.remove('hidden');
      } else {
        this.ui.contextPrompt.classList.add('hidden');
      }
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
    this.survivors.update(dt, this.elapsedTime);

    const focusPos = this.inVehicle ? this.vehicle.position : this.player.position;

    // 1. şahıs dışında, araçta, duraklatılmış veya bitmiş oyunda imleç kilidini bırak
    this.fpLook.sync();

    if (this.state === 'playing') {
      this.runTime += dt;
      const zone = this._updateZoneAtmosphere(dt, focusPos.z);

      this.vehicle.update(
        dt,
        this.input,
        this.inVehicle,
        this.world.colliders,
        this.perks,
        this.passengers.length,
        this.elapsedTime
      );
      this.player.update(
        dt,
        this.input,
        this.cameraRig.mode,
        this.world.colliders,
        this.vehicle,
        this.perks
      );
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

      if (this.inVehicle && Math.abs(this.vehicle.speed) > 3.5) {
        this.dustTimer -= dt;
        if (this.dustTimer <= 0) {
          this.dustTimer = this.vehicle.currentSurface === 'mud' ? 0.065 : 0.08;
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
          onVehicleBonk: (z, killed) => {
            this.sound.playBonk();
            this.particles.spawnBurst(z.pos, 0xfacc15, 6);
            this.cameraRig.shake(0.32, 0.16);
            const broke = this.vehicle.takeDamage(z.classType === 'behemoth' || z.variant.id === 'bruiser' ? 7.5 : 3.0);
            this.spawnComicPopup(z.pos, killed ? 'DEVİRDİN!' : 'BONK!', '#f5c056');
            if (broke) this._handleVehicleBreakdown();
          },
          onZombieKoPoof: (pos) => {
            this.particles.spawnKoPoof(pos);
          },
          onZombieHit: (z, hitCar) => {
            this.sound.playDamage();
            this.cameraRig.shake(0.4, 0.2);
            const dmg = z.getAttackDamage();
            if (hitCar) {
              // Strictly damages ONLY the pickup — driver inside cab takes 0 health damage!
              const broke = this.vehicle.takeDamage(Math.max(6, dmg * 0.55));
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

      // Rising dark smoke from disabled pickup hood
      if (this.vehicle.broken) {
        this.smokeTimer -= dt;
        if (this.smokeTimer <= 0) {
          this.smokeTimer = 0.22;
          this.particles.spawnSmoke(this.vehicle.getHoodWorldPosition(), true);
        }
      }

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
          this.sound.playPickup();
          const labelMap = {
            battery: ['+1 ENERJİ', 0x38f2ff, '#7ae6de'],
            scrap: ['+1 TAMİR', 0xfbbf24, '#f5c056'],
            medkit: ['+1 MEDKİT', 0x4ade80, '#a7de63'],
          };
          const [txt, hex, css] = labelMap[p.type];
          this.particles.spawnBurst(new THREE.Vector3(p.x, p.baseY, p.z), hex, 7);
          this.spawnComicPopup(new THREE.Vector3(p.x, p.baseY, p.z), txt, css);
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
          this.decisionLog.push(`${enc.cfg.name} sığınağında bırakıldı (-5 İtibar).`);
          this.showToast(`${enc.cfg.name} geride kaldı (-5 İtibar).`, 'horde');
        }
      }

      this.sound.updateEngine(this.vehicle.speed / VEHICLE.MAX_SPEED, this.inVehicle && !this.vehicle.broken, true);

      // Win / Loss Checks: Vehicle breakdown forces you on foot — ONLY player health <= 0 ends the run!
      if (focusPos.z <= WORLD.GOAL_Z + 3) {
        const finishNote = this.inVehicle
          ? `Tahliye kapısından pickup'ınla başarıyla geçtin. ${this.passengers.length} yolcuyu güvenli bölgeye ulaştırdın.`
          : `Son etabı yaya tamamlayarak Tahliye Tepesi'ne ulaştın! ${this.passengers.length > 0 ? `Tahliye ekibi gerideki ${this.passengers.length} yolcun için kurtarma aracı çıkardı.` : ''}`;
        this.endGame(true, finishNote);
      } else if (this.player.health <= 0) {
        this.endGame(false, 'Yaya mücadele sırasında enfekteler seni durdurdu. Medkit (3), Kaçınma (Space), şişe (Q) ve ateş çemberi (G) ile mesafeni koru.');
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
      });
    } else {
      this.sound.updateEngine(0, false, false);
    }

    this._updateShoutCallouts(focusPos);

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
      });
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    this._step(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

new VadiKacisiGame();
