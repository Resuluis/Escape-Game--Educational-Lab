// Hybrid Web Audio sound engine: real MP3 audio assets + procedural cartoon Web Audio synthesizer
// Shared by both the main game (src/main.js) and the Audio Lab (src/lab/audioLab.js).

export const AUDIO_ASSETS = {
  carCrash: './audio/araba-carpma.mp3',
  carCrashStone: './audio/car-crash-stone.mp3',
  carDoorClosed: './audio/car-door-closed.mp3',
  carSound: './audio/car-sound.mp3',
  helpMale: './audio/erkek-help.mp3',
  helpFemale: './audio/kadin-help.mp3',
  zombieVoice: './audio/zombie-voice.mp3',
  zombieSound1: './audio/zombie-sound-1.mp3',
  zombieSound2: './audio/zombie-sound-2.mp3',
  zombieSound3: './audio/zombie-sound-3.mp3',
  zombieDamage: './audio/zombie-damage.mp3',
  mcDamage: './audio/mc-damage.mp3',
  dash: './audio/dash.mp3',
  glassBreaking: './audio/glass-breaking.mp3',
  fire: './audio/fire.mp3',
  treeFall: './audio/tree-fall.mp3',
  valveSound: './audio/valve-sound.mp3',
  bridge: './audio/bridge.mp3',
  win: './audio/win.mp3',
  bgm: './audio/background-music.mp3',
};

// Pre-measured active windows (offset, duration) from waveform analysis so multi-take clips trigger crisply
const MC_DAMAGE_SLICES = [
  [0.15, 0.56],
  [1.12, 0.56],
  [2.12, 0.56],
  [3.12, 0.56],
  [4.30, 0.50],
];

const ZOMBIE_VOICE_POOL = [
  { key: 'zombieVoice', gain: 1.0, slices: [[0.12, 1.95]] },
  { key: 'zombieSound1', gain: 0.92, slices: [[0.16, 1.85]] },
  {
    key: 'zombieSound2',
    gain: 1.45,
    slices: [
      [0.18, 0.95],
      [1.65, 1.15],
      [3.05, 0.95],
      [4.35, 1.05],
      [5.65, 0.95],
      [7.20, 0.80],
    ],
  },
  {
    key: 'zombieSound3',
    gain: 1.65,
    slices: [
      [0.60, 1.30],
      [2.68, 0.85],
    ],
  },
];

export const SOUND_CATALOG = [
  {
    id: 'carCrash',
    name: 'Araç Çarpma Sesi (MP3)',
    category: 'vehicle',
    categoryLabel: 'Araç',
    trigger: 'Araç metal engele, hurda araca veya takla darbesine girdiğinde çalar.',
    recipe: 'Ses Dosyası: public/audio/araba-carpma.mp3 (1.1s, şiddete göre gain/pitch)',
    method: 'playCarCrash',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playCarCrash(1.0),
  },
  {
    id: 'carCrashStone',
    name: 'Araç Kaya / Sert Engel Çarpması (MP3)',
    category: 'vehicle',
    categoryLabel: 'Araç',
    trigger: 'Araç kaya, taş blok, barikat veya sert yamaç engeline çarptığında çalar.',
    recipe: 'Ses Dosyası: public/audio/car-crash-stone.mp3 (1.27s, şiddete göre gain/pitch)',
    method: 'playCarCrashStone',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playCarCrashStone(1.0),
  },
  {
    id: 'carEngineSample',
    name: 'Gerçek Araç Motor Sesi (MP3)',
    category: 'vehicle',
    categoryLabel: 'Araç',
    trigger: 'Sürüş sırasında hıza göre devir (pitch) ve filtreyle sürekli döner.',
    recipe: 'Ses Dosyası: public/audio/car-sound.mp3 (28.5s döngü, 2.8s önizleme)',
    method: 'playCarSoundPreview',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playCarSoundPreview(),
  },
  {
    id: 'zombieVoice',
    name: 'Zombi Sesi / Hırıltı Havuzu (4x MP3)',
    category: 'combat',
    categoryLabel: 'Çatışma',
    trigger: 'Zombiler oyuncuyu fark ettiğinde, vurduğunda ve açılış sahnesinde 4 klip arasından rastgele çalar.',
    recipe: 'Ses Dosyaları: zombie-voice.mp3 + zombie-sound-1/2/3.mp3 (çoklu kesit, sınıfa göre pitch)',
    method: 'playZombieVoice',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playZombieVoice({ intense: true, force: true }),
  },
  {
    id: 'zombieDamage',
    name: 'Zombi Hasar / Darbe Sesi (MP3)',
    category: 'combat',
    categoryLabel: 'Çatışma',
    trigger: 'Araçla zombi ezildiğinde, şişe/sopa vurulduğunda veya dost köpek ısırdığında.',
    recipe: 'Ses Dosyası: public/audio/zombie-damage.mp3 (0.91s, darbe şiddetine göre pitch)',
    method: 'playZombieDamage',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playZombieDamage(false),
  },
  {
    id: 'playerDamage',
    name: 'Karakter Hasar Alma Sesi (MP3)',
    category: 'combat',
    categoryLabel: 'Çatışma',
    trigger: 'Yaya oyuncu zombi darbesi, alev veya ihanet hasarı aldığında (5 farklı tepki kesiti).',
    recipe: 'Ses Dosyası: public/audio/mc-damage.mp3 (5 kesit, rastgele varyasyon)',
    method: 'playPlayerDamage',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playPlayerDamage(),
  },
  {
    id: 'survivorHelpMale',
    name: 'Erkek Kurtulan Yardım Çağrısı (MP3)',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Kerem, Demir, Hasan (ve ikizler) sığınağına yaklaşıldığında yardım ister.',
    recipe: 'Ses Dosyası: public/audio/erkek-help.mp3 (3.55s)',
    method: 'playSurvivorHelp("male")',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playSurvivorHelp('male', { force: true }),
  },
  {
    id: 'survivorHelpFemale',
    name: 'Kadın Kurtulan Yardım Çağrısı (MP3)',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Doktor Leyla, Mühendis Selin (ve ikizler) sığınağına yaklaşıldığında yardım ister.',
    recipe: 'Ses Dosyası: public/audio/kadin-help.mp3 (3.63s, dengelenmiş ses)',
    method: 'playSurvivorHelp("female")',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playSurvivorHelp('female', { force: true }),
  },
  {
    id: 'backgroundMusic',
    name: 'Arka Plan Müziği (MP3)',
    category: 'ui',
    categoryLabel: 'Durum & UI',
    trigger: 'Kaçış başladığında döngüde çalar; karar/garaj ekranında yumuşakça kısılır.',
    recipe: 'Ses Dosyası: public/audio/background-music.mp3 (90s döngü, aç/kapat)',
    method: 'toggleBgmPreview',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.setBgmActive(!sfx.isBgmPlaying()),
  },
  {
    id: 'bonk',
    name: 'Zombi / Engel Çarpma (Bonk)',
    category: 'combat',
    categoryLabel: 'Çatışma',
    trigger: 'Araçla zombi devirme veya yaya itme (Space) temasında çalar.',
    recipe: 'triangle 260->110Hz (140ms) + sine 520->720Hz (100ms)',
    method: 'playBonk',
    status: 'active',
    play: (sfx) => sfx.playBonk(),
  },
  {
    id: 'carHorn',
    name: 'Normal Araç Kornası (Çift Ton)',
    category: 'vehicle',
    categoryLabel: 'Araç',
    trigger: 'Araç içindeyken Space tuşuna basınca çift tonlu araç kornası çalar.',
    recipe: 'filtered sawtooth 392Hz + 494Hz dual-tone horn',
    method: 'playCarHorn',
    status: 'active',
    play: (sfx) => sfx.playCarHorn(false),
  },
  {
    id: 'doorEnter',
    name: 'Araca Binme Kapı Sesi (MP3)',
    category: 'vehicle',
    categoryLabel: 'Araç',
    trigger: 'Yaya haldeyken E ile araca binince kapı kapanma sesi çalar.',
    recipe: 'Ses Dosyası: public/audio/car-door-closed.mp3 (0.47s, binme tonu)',
    method: 'playDoorToggle(true)',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playDoorToggle(true),
  },
  {
    id: 'doorExit',
    name: 'Araçtan İnme Kapı Sesi (MP3)',
    category: 'vehicle',
    categoryLabel: 'Araç',
    trigger: 'Sürüş sırasında E ile araçtan yaya olarak inince çalar.',
    recipe: 'Ses Dosyası: public/audio/car-door-closed.mp3 (0.47s, inme tonu)',
    method: 'playDoorToggle(false)',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playDoorToggle(false),
  },
  {
    id: 'pickup',
    name: 'Malzeme Toplama (Loot)',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Enerji hücresi, tamir kiti veya medkit sandığı toplandığında.',
    recipe: 'sine 523->659Hz (120ms) + sine 784->1046Hz (180ms)',
    method: 'playPickup',
    status: 'active',
    play: (sfx) => sfx.playPickup(),
  },
  {
    id: 'useItem',
    name: 'Malzeme Kullanımı (1 / 2 / 3)',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Batarya şarjı, araç tamiri veya medkit basıldığında.',
    recipe: 'sine 440->880Hz (220ms)',
    method: 'playUseItem',
    status: 'active',
    play: (sfx) => sfx.playUseItem(),
  },
  {
    id: 'rescue',
    name: 'Kurtulan Ekibe Katıldı Fanfarı',
    category: 'ui',
    categoryLabel: 'Durum & UI',
    trigger: 'Yol kenarındaki sığınaktan bir karakter kurtarıldığında.',
    recipe: 'triangle C5-E5-G5-C6 arpej (4x 180ms)',
    method: 'playRescue',
    status: 'active',
    play: (sfx) => sfx.playRescue(),
  },
  {
    id: 'alert',
    name: 'Karşılaşma / Sığınak Uyarısı',
    category: 'ui',
    categoryLabel: 'Durum & UI',
    trigger: 'Kurtulan karar penceresi açıldığında çalar.',
    recipe: '2x sine 660->880Hz (120ms, 150ms aralık)',
    method: 'playAlert',
    status: 'active',
    play: (sfx) => sfx.playAlert(),
  },
  {
    id: 'damage',
    name: 'Hasar Alma (Zombi Darbesi)',
    category: 'combat',
    categoryLabel: 'Çatışma',
    trigger: 'Zombi araca vurduğunda veya yaya oyuncuyu ısırdığında.',
    recipe: 'square 145->68Hz (180ms)',
    method: 'playDamage',
    status: 'active',
    play: (sfx) => sfx.playDamage(),
  },
  {
    id: 'negative',
    name: 'Olumsuz Karar / Araç Arızası',
    category: 'ui',
    categoryLabel: 'Durum & UI',
    trigger: 'Araç bozulduğunda, karakter terk edildiğinde veya yenilgide.',
    recipe: 'triangle 310->220Hz + 220->170Hz',
    method: 'playNegativeChoice',
    status: 'active',
    play: (sfx) => sfx.playNegativeChoice(),
  },
  {
    id: 'victory',
    name: 'Tahliye / Zafer Sesi (MP3)',
    category: 'ui',
    categoryLabel: 'Durum & UI',
    trigger: 'Bölüm sonunda Askeri Üs veya güvenli tahliye tamamlandığında.',
    recipe: 'Ses Dosyası: public/audio/win.mp3 (1.03s)',
    method: 'playVictory',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playVictory(),
  },
  {
    id: 'treeCrash',
    name: 'Ağaç Devirme / Çatırtı (MP3)',
    category: 'combat',
    categoryLabel: 'Çatışma',
    trigger: 'Araç yüksek hızda bir ağaca çarpıp devirdiğinde.',
    recipe: 'Ses Dosyası: public/audio/tree-fall.mp3 (1.85s aktif kesit)',
    method: 'playTreeCrash',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playTreeCrash(),
  },
  {
    id: 'valveTurn',
    name: 'Köprü Vanası Çevirme (MP3)',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Nehir kenarındaki kırmızı vana F tuşuyla çevrildiğinde.',
    recipe: 'Ses Dosyası: public/audio/valve-sound.mp3 (aktif kesit, dengelenmiş kazanç)',
    method: 'playValveTurn',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playValveTurn(),
  },
  {
    id: 'bridgeLower',
    name: 'Asma Köprü İndirme Sesi (MP3)',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Köprü güvertesi hidrolik vinçle nehir üstüne inerken.',
    recipe: 'Ses Dosyası: public/audio/bridge.mp3 (3.3s aktif kesit)',
    method: 'playBridgeLower',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playBridgeLower(),
  },
  {
    id: 'bridgeSettle',
    name: 'Köprü Oturma Gümbürtüsü',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'İnen köprü karşı kıyıya kilitlenip oturduğunda.',
    recipe: 'square 110->35Hz (350ms) + triangle 220->60Hz (250ms)',
    method: 'playBridgeSettle',
    status: 'active',
    play: (sfx) => sfx.playBridgeSettle(),
  },
  {
    id: 'taunt',
    name: 'Taunt / Dikkat Çekme Çağrısı',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Yaya oyuncu T tuşuna basıp düşmanların dikkatini üzerine çektiğinde.',
    recipe: 'triangle 420->640Hz + sine 640->390Hz (180ms)',
    method: 'playTaunt',
    status: 'active',
    play: (sfx) => sfx.playTaunt(),
  },
  {
    id: 'bottleSmash',
    name: 'Şişe Kırılma & Dikkat Dağıtma (MP3)',
    category: 'combat',
    categoryLabel: 'Çatışma',
    trigger: 'Fırlatılan cam şişe zemine veya düşmana çarptığında.',
    recipe: 'Ses Dosyası: public/audio/glass-breaking.mp3 (1.25s aktif kesit)',
    method: 'playBottleSmash',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playBottleSmash(),
  },
  {
    id: 'fireIgnite',
    name: 'Ateş Çemberi / Alev Sesi (MP3)',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Ateş çemberi kurulduğunda veya alev zombisi ateş püskürttüğünde.',
    recipe: 'Ses Dosyası: public/audio/fire.mp3 (1.45s aktif kesit)',
    method: 'playFireIgnite',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playFireIgnite(),
  },
  {
    id: 'dash',
    name: 'Kaçınma / Atılma (Dash — MP3)',
    category: 'interact',
    categoryLabel: 'Etkileşim',
    trigger: 'Yaya modda kaçınma hamlesi yapıldığında.',
    recipe: 'Ses Dosyası: public/audio/dash.mp3 (0.57s)',
    method: 'playDash',
    status: 'active',
    isSample: true,
    play: (sfx) => sfx.playDash(),
  },
  {
    id: 'howlerScream',
    name: 'Howler Alarm Çığlığı',
    category: 'combat',
    categoryLabel: 'Çatışma',
    trigger: 'Howler zombisi oyuncuyu fark edip sürüyü çağırdığında.',
    recipe: 'sawtooth 320->880->420Hz (520ms) + bandpass noise',
    method: 'playHowlerScream',
    status: 'active',
    play: (sfx) => sfx.playHowlerScream(),
  },
];

// Candidate/prototype SFX presets for upcoming game audio work in Audio Lab
export const PROTOTYPE_SOUNDS = [
  {
    id: 'proto-footstep',
    name: 'Ayak Sesi — Toprak Patika',
    category: 'proto',
    categoryLabel: 'Prototip',
    trigger: 'Yaya yürüyüş / sprint adım döngüsü için öneri.',
    recipe: 'bandpass noise 380Hz (55ms) + sine 135->65Hz (45ms)',
    config: {
      layer1: { type: 'sine', f0: 135, f1: 65, duration: 0.05, gain: 0.14, delay: 0 },
      layer2: { enabled: false, type: 'triangle', f0: 220, f1: 140, duration: 0.04, gain: 0.04, delay: 0 },
      noise: { enabled: true, duration: 0.06, gain: 0.12, filterFreq: 480, filterType: 'bandpass', delay: 0 },
    },
  },
  {
    id: 'proto-mud',
    name: 'Çamur Sıçraması',
    category: 'proto',
    categoryLabel: 'Prototip',
    trigger: 'Araç veya yaya çamur bölgesinden geçerken.',
    recipe: 'lowpass noise 620Hz (180ms) + sine 180->95Hz',
    config: {
      layer1: { type: 'sine', f0: 190, f1: 88, duration: 0.14, gain: 0.11, delay: 0 },
      layer2: { enabled: true, type: 'triangle', f0: 260, f1: 120, duration: 0.12, gain: 0.06, delay: 0.04 },
      noise: { enabled: true, duration: 0.2, gain: 0.15, filterFreq: 640, filterType: 'lowpass', delay: 0 },
    },
  },
  {
    id: 'proto-zombie-growl',
    name: 'Zombi Hırıltısı (Chase)',
    category: 'proto',
    categoryLabel: 'Prototip',
    trigger: 'Zombi oyuncuyu fark edip takibe geçtiğinde.',
    recipe: 'sawtooth 118->82Hz (280ms) + bandpass noise 320Hz',
    config: {
      layer1: { type: 'sawtooth', f0: 118, f1: 82, duration: 0.28, gain: 0.09, delay: 0 },
      layer2: { enabled: true, type: 'triangle', f0: 165, f1: 96, duration: 0.24, gain: 0.07, delay: 0.05 },
      noise: { enabled: true, duration: 0.26, gain: 0.08, filterFreq: 340, filterType: 'bandpass', delay: 0.02 },
    },
  },
  {
    id: 'proto-crash',
    name: 'Ağır Gövde / Kaya Çarpması',
    category: 'proto',
    categoryLabel: 'Prototip',
    trigger: 'Pickup yüksek hızda kaya veya kütüğe sürtündüğünde.',
    recipe: 'square 110->42Hz (210ms) + lowpass noise 900Hz',
    config: {
      layer1: { type: 'square', f0: 112, f1: 42, duration: 0.21, gain: 0.12, delay: 0 },
      layer2: { enabled: true, type: 'triangle', f0: 240, f1: 75, duration: 0.14, gain: 0.09, delay: 0.01 },
      noise: { enabled: true, duration: 0.19, gain: 0.18, filterFreq: 950, filterType: 'lowpass', delay: 0 },
    },
  },
  {
    id: 'proto-battery-low',
    name: 'Düşük Batarya Uyarısı',
    category: 'proto',
    categoryLabel: 'Prototip',
    trigger: 'EV bataryası %15 altına düştüğünde kokpit uyarısı.',
    recipe: 'sine 880->740Hz x2 (110ms)',
    config: {
      layer1: { type: 'sine', f0: 880, f1: 740, duration: 0.11, gain: 0.1, delay: 0 },
      layer2: { enabled: true, type: 'sine', f0: 880, f1: 660, duration: 0.13, gain: 0.1, delay: 0.16 },
      noise: { enabled: false, duration: 0.05, gain: 0.05, filterFreq: 800, filterType: 'lowpass', delay: 0 },
    },
  },
];

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterVolume = 1.0;
    this.masterGain = null;
    this.analyser = null;
    this.engineOsc = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.started = false;
    this._noiseBuffer = null;
    this._windGain = null;
    this._windSource = null;
    this._windLfo = null;

    // Sample-backed audio state (loaded from public/audio/*.mp3)
    this._rawSamples = new Map();
    this._sampleBuffers = new Map();
    this._sampleFailed = new Set();
    this._sampleDecoding = new Set();
    this._activePreviewSources = new Set();

    // Engine mode: 'sample' uses public/audio/car-sound.mp3 (falls back to EV synth while loading)
    this.engineMode = 'sample';
    this._engineSampleSrc = null;
    this._engineSampleFilter = null;
    this._engineSampleGain = null;
    this._lastEngineArgs = { speedRatio: 0, inVehicle: false, active: false };

    // Background music state (public/audio/background-music.mp3)
    this.bgmVolume = 0.22;
    this._bgmWanted = false;
    this._bgmDucked = false;
    this._bgmSrc = null;
    this._bgmGain = null;
    this._bgmFallbackAudio = null;

    // Single-channel survivor voice & rate-limit guards for zombie/crash/damage SFX
    this._activeSurvivorVoice = null;
    this._lastZombieVoiceAt = 0;
    this._lastZombieDamageAt = 0;
    this._lastPlayerDamageAt = 0;
    this._lastCarCrashAt = 0;
    this._lastZombieVoiceIdx = -1;
    this._lastMcDamageIdx = -1;

    // Live-tunable EV engine parameters (used as fallback & editable in Audio Lab)
    this.engineConfig = {
      waveform: 'triangle',
      baseFreq: 72,
      freqSpan: 145,
      filterFreq: 320,
      idleGain: 0.015,
      maxGainSpan: 0.045,
    };

    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      this._prefetchAllSamples();
    }
  }

  _prefetchAllSamples() {
    for (const [key, url] of Object.entries(AUDIO_ASSETS)) {
      this._fetchSampleRaw(key, url);
    }
  }

  async _fetchSampleRaw(key, url) {
    if (this._rawSamples.has(key) || this._sampleBuffers.has(key) || this._sampleFailed.has(key)) {
      return;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      this._rawSamples.set(key, buf);
      if (this.ctx) {
        this._decodeSample(key);
      }
    } catch {
      this._sampleFailed.add(key);
    }
  }

  _decodeAllSamples() {
    if (!this.ctx) return;
    for (const key of Object.keys(AUDIO_ASSETS)) {
      this._decodeSample(key);
    }
  }

  async _decodeSample(key) {
    if (!this.ctx || this._sampleBuffers.has(key) || this._sampleDecoding.has(key)) return;
    const raw = this._rawSamples.get(key);
    if (!raw) {
      if (!this._sampleFailed.has(key) && AUDIO_ASSETS[key]) {
        await this._fetchSampleRaw(key, AUDIO_ASSETS[key]);
      }
      return;
    }
    this._sampleDecoding.add(key);
    try {
      const decoded = await this.ctx.decodeAudioData(raw.slice(0));
      this._sampleBuffers.set(key, decoded);
      this._onSampleDecoded(key);
    } catch {
      this._sampleFailed.add(key);
    } finally {
      this._rawSamples.delete(key);
      this._sampleDecoding.delete(key);
    }
  }

  _onSampleDecoded(key) {
    if (key === 'bgm' && this._bgmWanted) {
      this._startBgmNode();
    } else if (key === 'carSound' && this._lastEngineArgs.active && this._lastEngineArgs.inVehicle) {
      this.updateEngine(
        this._lastEngineArgs.speedRatio,
        this._lastEngineArgs.inVehicle,
        this._lastEngineArgs.active
      );
    }
  }

  hasSampleLoaded(key) {
    return this._sampleBuffers.has(key);
  }

  unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      this._decodeAllSamples();
      if (this._bgmWanted && !this._bgmSrc) this._startBgmNode();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.started = true;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.82;

    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    // Dedicated gain bus for background music
    this._bgmGain = this.ctx.createGain();
    this._bgmGain.gain.value = 0.0001;
    this._bgmGain.connect(this.masterGain);

    // Dedicated filter + gain bus for real vehicle engine loop (car-sound.mp3)
    this._engineSampleFilter = this.ctx.createBiquadFilter();
    this._engineSampleFilter.type = 'lowpass';
    this._engineSampleFilter.frequency.value = 1200;
    this._engineSampleGain = this.ctx.createGain();
    this._engineSampleGain.gain.value = 0.0;
    this._engineSampleFilter.connect(this._engineSampleGain);
    this._engineSampleGain.connect(this.masterGain);

    // Pre-generate 1-second white noise buffer for procedural impacts/footsteps/splashes
    const bufferSize = this.ctx.sampleRate;
    this._noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this._noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Gentle futuristic EV motor hum (fallback + Audio Lab synth bench)
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = this.engineConfig.filterFreq;

    this.engineOsc.type = this.engineConfig.waveform;
    this.engineOsc.frequency.value = this.engineConfig.baseFreq;
    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();

    this._decodeAllSamples();
  }

  setVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1.5, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.03);
    }
    this._syncFallbackBgmVolume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx) {
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.03);
      }
      if (this.engineGain && muted) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
      if (this._engineSampleGain && muted) {
        this._engineSampleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
    }
    this._syncFallbackBgmVolume();
  }

  setEngineMode(mode) {
    this.engineMode = mode === 'synth' ? 'synth' : 'sample';
    this.updateEngine(
      this._lastEngineArgs.speedRatio,
      this._lastEngineArgs.inVehicle,
      this._lastEngineArgs.active
    );
  }

  applyEngineConfig(partial) {
    Object.assign(this.engineConfig, partial);
    if (!this.started || !this.ctx) return;
    if (this.engineOsc && this.engineOsc.type !== this.engineConfig.waveform) {
      this.engineOsc.type = this.engineConfig.waveform;
    }
    if (this.engineFilter) {
      this.engineFilter.frequency.setTargetAtTime(this.engineConfig.filterFreq, this.ctx.currentTime, 0.04);
    }
  }

  _ensureEngineSampleLoop() {
    if (this._engineSampleSrc || !this.ctx || !this._engineSampleFilter) return false;
    const buf = this._sampleBuffers.get('carSound');
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = Math.min(0.25, buf.duration * 0.1);
    src.loopEnd = Math.max(src.loopStart + 1.0, buf.duration - 0.55);
    src.playbackRate.value = 0.85;
    src.connect(this._engineSampleFilter);
    src.start(this.ctx.currentTime, src.loopStart);
    this._engineSampleSrc = src;
    return true;
  }

  updateEngine(speedRatio, inVehicle, active) {
    this._lastEngineArgs = { speedRatio, inVehicle, active };
    if (!this.started || !this.ctx || !this.engineOsc || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active || !inVehicle) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      if (this._engineSampleGain) {
        this._engineSampleGain.gain.setTargetAtTime(0, now, 0.09);
      }
      return;
    }

    const clamped = Math.min(1.25, Math.abs(speedRatio));
    const useSample = this.engineMode === 'sample' && this._sampleBuffers.has('carSound');

    if (useSample) {
      this._ensureEngineSampleLoop();
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      if (this._engineSampleSrc && this._engineSampleGain && this._engineSampleFilter) {
        const rate = 0.78 + clamped * 0.62;
        const cutFreq = 950 + clamped * 2900;
        const gainVal = 0.13 + clamped * 0.23;
        this._engineSampleSrc.playbackRate.setTargetAtTime(rate, now, 0.08);
        this._engineSampleFilter.frequency.setTargetAtTime(cutFreq, now, 0.08);
        this._engineSampleGain.gain.setTargetAtTime(gainVal, now, 0.08);
      }
      return;
    }

    if (this._engineSampleGain) {
      this._engineSampleGain.gain.setTargetAtTime(0, now, 0.08);
    }
    const freq = this.engineConfig.baseFreq + clamped * this.engineConfig.freqSpan;
    const vol = this.engineConfig.idleGain + clamped * this.engineConfig.maxGainSpan;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.07);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.07);
  }

  _targetBgmGain() {
    if (!this._bgmWanted) return 0.0001;
    return Math.max(0.0001, this.bgmVolume * (this._bgmDucked ? 0.38 : 1.0));
  }

  _syncFallbackBgmVolume() {
    if (!this._bgmFallbackAudio) return;
    this._bgmFallbackAudio.muted = this.muted;
    this._bgmFallbackAudio.volume = Math.max(
      0,
      Math.min(1, this._targetBgmGain() * this.masterVolume)
    );
  }

  _startBgmNode() {
    if (!this._bgmWanted) return;
    const buf = this._sampleBuffers.get('bgm');
    if (this.ctx && this._bgmGain && buf) {
      const now = this.ctx.currentTime;
      if (!this._bgmSrc) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.loopStart = 0;
        src.loopEnd = buf.duration;
        src.connect(this._bgmGain);
        src.start(now);
        this._bgmSrc = src;
      }
      this._bgmGain.gain.cancelScheduledValues(now);
      this._bgmGain.gain.setTargetAtTime(this._targetBgmGain(), now, 0.28);
      return;
    }

    if (this._sampleFailed.has('bgm') && typeof Audio !== 'undefined') {
      if (!this._bgmFallbackAudio) {
        const el = new Audio(AUDIO_ASSETS.bgm);
        el.loop = true;
        this._bgmFallbackAudio = el;
      }
      this._syncFallbackBgmVolume();
      this._bgmFallbackAudio.play().catch(() => {});
    }
  }

  setBgmActive(active, { ducked = false } = {}) {
    this._bgmWanted = !!active;
    this._bgmDucked = !!ducked;

    if (this._bgmStopTimeout) {
      clearTimeout(this._bgmStopTimeout);
      this._bgmStopTimeout = null;
    }
    if (this._bgmWanted) {
      if (this.ctx) {
        this._decodeSample('bgm');
        this._startBgmNode();
      }
      return;
    }

    if (this.ctx && this._bgmGain) {
      const now = this.ctx.currentTime;
      this._bgmGain.gain.cancelScheduledValues(now);
      this._bgmGain.gain.setTargetAtTime(0.0001, now, 0.16);
    }
    if (this._bgmSrc) {
      const oldSrc = this._bgmSrc;
      this._bgmSrc = null;
      this._bgmStopTimeout = setTimeout(() => {
        this._bgmStopTimeout = null;
        try {
          oldSrc.stop();
          oldSrc.disconnect();
        } catch {
          // already stopped
        }
      }, 420);
    }
    if (this._bgmFallbackAudio) {
      this._bgmFallbackAudio.pause();
    }
  }

  setBgmDuck(ducked) {
    this._bgmDucked = !!ducked;
    if (this._bgmWanted && this.ctx && this._bgmGain) {
      this._bgmGain.gain.setTargetAtTime(this._targetBgmGain(), this.ctx.currentTime, 0.2);
    }
    this._syncFallbackBgmVolume();
  }

  setBgmVolume(vol) {
    this.bgmVolume = Math.max(0, Math.min(1.0, vol));
    if (this._bgmWanted && this.ctx && this._bgmGain) {
      this._bgmGain.gain.setTargetAtTime(this._targetBgmGain(), this.ctx.currentTime, 0.08);
    }
    this._syncFallbackBgmVolume();
  }

  isBgmPlaying() {
    return !!this._bgmWanted;
  }

  _playSample(
    key,
    {
      gain = 0.55,
      playbackRate = 1.0,
      offset = 0,
      duration = null,
      fadeIn = 0.006,
      fadeOut = 0.04,
      trackPreview = false,
      onEnd = null,
    } = {}
  ) {
    if (this.muted) return null;
    if (this.ctx) {
      const buf = this._sampleBuffers.get(key);
      const out = this._getOutputNode();
      if (buf && out) {
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.setValueAtTime(Math.max(0.25, Math.min(2.5, playbackRate)), now);

        const g = this.ctx.createGain();
        const safeOffset = Math.min(Math.max(0, offset), Math.max(0, buf.duration - 0.05));
        const avail = Math.max(0.05, buf.duration - safeOffset);
        const playDur = duration != null ? Math.min(avail, duration) : avail;
        const realDur = playDur / Math.max(0.25, playbackRate);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(Math.max(0.001, gain), now + Math.min(fadeIn, realDur * 0.25));
        if (fadeOut > 0 && realDur > fadeOut + 0.02) {
          g.gain.setValueAtTime(Math.max(0.001, gain), now + realDur - fadeOut);
          g.gain.exponentialRampToValueAtTime(0.0001, now + realDur);
        }

        src.connect(g);
        g.connect(out);
        src.start(now, safeOffset, playDur);

        const handle = { src, gainNode: g };
        if (trackPreview) this._activePreviewSources.add(handle);
        src.onended = () => {
          this._activePreviewSources.delete(handle);
          try {
            src.disconnect();
            g.disconnect();
          } catch {
            // ignore
          }
          if (onEnd) onEnd();
        };
        return handle;
      }
      if (!this._sampleFailed.has(key)) {
        this._decodeSample(key);
      }
    }

    if (this._sampleFailed.has(key) && AUDIO_ASSETS[key] && typeof Audio !== 'undefined') {
      const el = new Audio(AUDIO_ASSETS[key]);
      el.volume = Math.max(0, Math.min(1, gain * this.masterVolume));
      el.playbackRate = Math.max(0.5, Math.min(2.0, playbackRate));
      el.play().catch(() => {});
      return { htmlAudio: el };
    }
    return null;
  }

  _stopHandle(handle, fadeSec = 0.08) {
    if (!handle) return;
    if (handle.htmlAudio) {
      try {
        handle.htmlAudio.pause();
      } catch {
        // ignore
      }
      return;
    }
    if (this.ctx && handle.gainNode) {
      const now = this.ctx.currentTime;
      try {
        handle.gainNode.gain.cancelScheduledValues(now);
        handle.gainNode.gain.setTargetAtTime(0.0001, now, fadeSec * 0.35);
      } catch {
        // ignore
      }
    }
    if (handle.src) {
      const src = handle.src;
      setTimeout(() => {
        try {
          src.stop();
        } catch {
          // already stopped
        }
      }, Math.max(20, fadeSec * 1000));
    }
  }

  stopAllSamples() {
    this.setBgmActive(false);
    this.stopSurvivorHelp();
    for (const h of Array.from(this._activePreviewSources)) {
      this._stopHandle(h, 0.06);
      this._activePreviewSources.delete(h);
    }
  }

  _getOutputNode() {
    return this.masterGain || (this.ctx ? this.ctx.destination : null);
  }

  _beep({ type = 'sine', f0 = 440, f1 = 440, duration = 0.16, gain = 0.12, delay = 0 }) {
    if (this.muted || !this.ctx) return;
    const out = this._getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), now);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.001, gain), now + Math.min(0.012, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoiseBurst({ duration = 0.12, gain = 0.12, filterFreq = 600, filterType = 'lowpass', delay = 0 } = {}) {
    if (this.muted || !this.ctx || !this._noiseBuffer) return;
    const out = this._getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, filterFreq), now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.001, gain), now + Math.min(0.01, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playCustomSynth(config) {
    this.unlock();
    if (!config) return;
    if (config.layer1) {
      this._beep(config.layer1);
    }
    if (config.layer2 && config.layer2.enabled) {
      this._beep(config.layer2);
    }
    if (config.noise && config.noise.enabled) {
      this.playNoiseBurst(config.noise);
    }
  }

  playBonk() {
    this._beep({ type: 'triangle', f0: 260, f1: 110, duration: 0.14, gain: 0.16 });
    this._beep({ type: 'sine', f0: 520, f1: 720, duration: 0.1, gain: 0.07, delay: 0.04 });
  }

  playSonicHorn() {
    this._beep({ type: 'sawtooth', f0: 360, f1: 180, duration: 0.35, gain: 0.1 });
    this._beep({ type: 'sine', f0: 720, f1: 280, duration: 0.42, gain: 0.11, delay: 0.03 });
  }

  playCarHorn(hasBeacon = false) {
    if (this.muted || !this.ctx) return;
    const out = this._getOutputNode();
    if (!out) return;

    const playTone = (delay, dur, freqs) => {
      const now = this.ctx.currentTime + delay;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1450, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.015);
      g.gain.setValueAtTime(0.1, now + dur - 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      filter.connect(g);
      g.connect(out);

      freqs.forEach((f) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      });
    };

    if (hasBeacon) {
      this._beep({ type: 'triangle', f0: 660, f1: 880, duration: 0.12, gain: 0.09 });
      playTone(0.12, 0.24, [392, 493.88]);
    } else {
      playTone(0, 0.11, [370, 466.16]);
      playTone(0.15, 0.24, [370, 466.16]);
    }
  }

  playPickup() {
    this._beep({ type: 'sine', f0: 523, f1: 659, duration: 0.12, gain: 0.11 });
    this._beep({ type: 'sine', f0: 784, f1: 1046, duration: 0.18, gain: 0.11, delay: 0.08 });
  }

  playRescue() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._beep({ type: 'triangle', f0: n, f1: n, duration: 0.18, gain: 0.11, delay: idx * 0.07 });
    });
  }

  playNegativeChoice() {
    this._beep({ type: 'triangle', f0: 310, f1: 220, duration: 0.22, gain: 0.1 });
    this._beep({ type: 'triangle', f0: 220, f1: 170, duration: 0.28, gain: 0.09, delay: 0.14 });
  }

  playDoorToggle(entering) {
    const played = this._playSample('carDoorClosed', {
      gain: 0.56,
      playbackRate: entering ? 1.04 : 0.9,
      offset: 0,
      fadeIn: 0.004,
      fadeOut: 0.03,
      trackPreview: true,
    });
    if (!played) {
      this._beep({
        type: 'sine',
        f0: entering ? 280 : 420,
        f1: entering ? 480 : 240,
        duration: 0.12,
        gain: 0.1,
      });
    }
  }

  playUseItem() {
    this._beep({ type: 'sine', f0: 440, f1: 880, duration: 0.22, gain: 0.11 });
  }

  playAlert() {
    this._beep({ type: 'sine', f0: 660, f1: 880, duration: 0.12, gain: 0.09 });
    this._beep({ type: 'sine', f0: 660, f1: 880, duration: 0.12, gain: 0.09, delay: 0.15 });
  }

  playDamage() {
    this._beep({ type: 'square', f0: 145, f1: 68, duration: 0.18, gain: 0.09 });
  }

  playPlayerDamage() {
    if (this.muted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this._lastPlayerDamageAt < 320) return;
    this._lastPlayerDamageAt = nowMs;

    let idx = Math.floor(Math.random() * MC_DAMAGE_SLICES.length);
    if (idx === this._lastMcDamageIdx) idx = (idx + 1) % MC_DAMAGE_SLICES.length;
    this._lastMcDamageIdx = idx;
    const [offset, duration] = MC_DAMAGE_SLICES[idx];

    const played = this._playSample('mcDamage', {
      gain: 0.5,
      playbackRate: 0.96 + Math.random() * 0.08,
      offset,
      duration,
      fadeIn: 0.01,
      fadeOut: 0.06,
      trackPreview: true,
    });
    if (!played) {
      this.playDamage();
    }
  }

  playZombieDamage(heavy = false) {
    if (this.muted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this._lastZombieDamageAt < 90) return;
    this._lastZombieDamageAt = nowMs;

    const played = this._playSample('zombieDamage', {
      gain: heavy ? 0.68 : 0.5,
      playbackRate: heavy ? 0.84 + Math.random() * 0.12 : 0.95 + Math.random() * 0.16,
      offset: 0,
      duration: 0.72,
      fadeIn: 0.005,
      fadeOut: 0.06,
      trackPreview: true,
    });
    if (!played) {
      this.playBonk();
    }
  }

  playTreeCrash() {
    const played = this._playSample('treeFall', {
      gain: 0.62,
      playbackRate: 0.94 + Math.random() * 0.12,
      offset: 0.16,
      duration: 1.85,
      fadeIn: 0.01,
      fadeOut: 0.14,
      trackPreview: true,
    });
    if (!played) {
      // Heavy crunch, splintering noise and snap fallback
      this._beep({ type: 'sawtooth', f0: 140, f1: 45, duration: 0.28, gain: 0.18 });
      this._beep({ type: 'square', f0: 280, f1: 75, duration: 0.22, gain: 0.14, delay: 0.03 });
      this._beep({ type: 'triangle', f0: 520, f1: 180, duration: 0.15, gain: 0.1, delay: 0.07 });
      this.playNoiseBurst({ duration: 0.18, gain: 0.16, filterFreq: 850, filterType: 'bandpass' });
    }
  }

  playValveTurn() {
    const played = this._playSample('valveSound', {
      gain: 0.95,
      playbackRate: 1.0,
      offset: 1.15,
      duration: 2.75,
      fadeIn: 0.03,
      fadeOut: 0.18,
      trackPreview: true,
    });
    if (!played) {
      // Mechanical metallic ratchet/wheel turn clicks fallback
      for (let i = 0; i < 4; i++) {
        this._beep({
          type: 'triangle',
          f0: 420 + i * 40,
          f1: 260 + i * 30,
          duration: 0.08,
          gain: 0.12,
          delay: i * 0.08,
        });
      }
    }
  }

  playBridgeLower() {
    const played = this._playSample('bridge', {
      gain: 0.62,
      playbackRate: 1.0,
      offset: 0.78,
      duration: 3.3,
      fadeIn: 0.06,
      fadeOut: 0.25,
      trackPreview: true,
    });
    if (!played) {
      // Heavy winch gear groan and cable hum fallback
      this._beep({ type: 'sawtooth', f0: 95, f1: 70, duration: 0.55, gain: 0.14 });
      this._beep({ type: 'triangle', f0: 180, f1: 110, duration: 0.65, gain: 0.11, delay: 0.08 });
    }
  }

  playBridgeSettle() {
    // Heavy bridge deck landing thud
    this._beep({ type: 'square', f0: 110, f1: 35, duration: 0.35, gain: 0.22 });
    this._beep({ type: 'triangle', f0: 220, f1: 60, duration: 0.25, gain: 0.16, delay: 0.04 });
    this.playNoiseBurst({ duration: 0.22, gain: 0.18, filterFreq: 340, filterType: 'lowpass' });
  }

  playVictory() {
    const played = this._playSample('win', {
      gain: 0.92,
      playbackRate: 1.0,
      offset: 0,
      fadeIn: 0.006,
      fadeOut: 0.08,
      trackPreview: true,
    });
    if (!played) {
      const chord = [523.25, 659.25, 783.99, 987.77, 1046.5];
      chord.forEach((n, idx) => {
        this._beep({ type: 'triangle', f0: n, f1: n * 1.01, duration: 0.35, gain: 0.12, delay: idx * 0.09 });
      });
    }
  }

  // =========================================================================
  // Intro Cinematic Procedural Cartoon SFX & Whistle Synth
  // =========================================================================

  startColdWind() {
    if (!this.started || !this.ctx || !this._noiseBuffer || this._windSource) return;
    const out = this._getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.value = 1.8;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.22;
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.9);

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(now);
    lfo.start(now);

    this._windSource = src;
    this._windFilter = filter;
    this._windLfo = lfo;
    this._windLfoGain = lfoGain;
    this._windGain = g;
  }

  stopColdWind() {
    if (!this._windSource || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      if (this._windGain) {
        this._windGain.gain.cancelScheduledValues(now);
        this._windGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
      const src = this._windSource;
      const filter = this._windFilter;
      const lfo = this._windLfo;
      const lfoGain = this._windLfoGain;
      const gain = this._windGain;
      setTimeout(() => {
        try {
          src.stop();
          lfo.stop();
          src.disconnect();
          filter?.disconnect();
          lfo.disconnect();
          lfoGain?.disconnect();
          gain?.disconnect();
        } catch {
          // already stopped
        }
      }, 280);
    } catch {
      // ignore
    }
    this._windSource = null;
    this._windFilter = null;
    this._windLfo = null;
    this._windLfoGain = null;
    this._windGain = null;
  }

  playCabinDoorCreak() {
    if (this.muted || !this.ctx) return;
    const out = this._getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;
    // Latch click
    this.playNoiseBurst({ duration: 0.045, gain: 0.14, filterFreq: 1100, filterType: 'bandpass' });
    this._beep({ type: 'triangle', f0: 210, f1: 115, duration: 0.055, gain: 0.12 });

    // Wooden hinge creak
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now + 0.08);
    osc.frequency.linearRampToValueAtTime(340, now + 0.36);
    osc.frequency.linearRampToValueAtTime(275, now + 0.58);
    osc.frequency.linearRampToValueAtTime(390, now + 0.82);

    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 4.2;

    g.gain.setValueAtTime(0.0001, now + 0.08);
    g.gain.linearRampToValueAtTime(0.055, now + 0.18);
    g.gain.linearRampToValueAtTime(0.032, now + 0.52);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now + 0.08);
    osc.stop(now + 0.92);
  }

  playAxeGrab() {
    this._beep({ type: 'triangle', f0: 190, f1: 350, duration: 0.12, gain: 0.13 });
    this._beep({ type: 'sine', f0: 1580, f1: 1220, duration: 0.11, gain: 0.055, delay: 0.03 });
    this.playNoiseBurst({ duration: 0.08, gain: 0.11, filterFreq: 900, filterType: 'bandpass' });
  }

  playFootstep(running = false) {
    this._beep({
      type: 'sine',
      f0: running ? 155 : 128,
      f1: 58,
      duration: running ? 0.055 : 0.065,
      gain: running ? 0.11 : 0.075,
    });
    this.playNoiseBurst({
      duration: running ? 0.055 : 0.065,
      gain: running ? 0.1 : 0.065,
      filterFreq: running ? 640 : 480,
      filterType: 'bandpass',
    });
  }

  playWhistleNote(freq = 1175, duration = 0.28, glideTo = null) {
    if (this.muted || !this.ctx) return;
    const out = this._getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const g = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.96, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.045);
    if (glideTo && glideTo !== freq) {
      osc.frequency.exponentialRampToValueAtTime(glideTo, now + duration * 0.85);
    }

    // Gentle human whistle vibrato
    lfo.frequency.value = 5.8;
    lfoGain.gain.value = freq * 0.011;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.105, now + 0.04);
    g.gain.setValueAtTime(0.095, now + Math.max(0.05, duration - 0.06));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(out);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + duration + 0.03);
    lfo.stop(now + duration + 0.03);

    // Subtle breathy air layer around whistle pitch
    this.playNoiseBurst({
      duration: duration * 0.9,
      gain: 0.022,
      filterFreq: Math.min(3400, freq * 1.4),
      filterType: 'bandpass',
    });
  }

  playAxeChop(hitIndex = 0) {
    const pitchJitter = 1 + (hitIndex % 3) * 0.05;
    this._beep({ type: 'triangle', f0: 210 * pitchJitter, f1: 68, duration: 0.13, gain: 0.22 });
    this._beep({ type: 'square', f0: 480 * pitchJitter, f1: 185, duration: 0.07, gain: 0.08, delay: 0.006 });
    this.playNoiseBurst({ duration: 0.11, gain: 0.22, filterFreq: 1250, filterType: 'bandpass' });
    this.playNoiseBurst({ duration: 0.06, gain: 0.16, filterFreq: 380, filterType: 'lowpass' });
  }

  playCarCrash(intensity = 1.0) {
    if (this.muted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this._lastCarCrashAt < 160) return;
    this._lastCarCrashAt = nowMs;

    const clamped = Math.max(0.35, Math.min(1.35, intensity));
    const played = this._playSample('carCrash', {
      gain: 0.34 + clamped * 0.28,
      playbackRate: 0.92 + Math.random() * 0.16,
      offset: 0,
      fadeIn: 0.004,
      fadeOut: 0.05,
      trackPreview: true,
    });
    if (!played) {
      // Procedural crash fallback if MP3 is still decoding
      this._beep({ type: 'square', f0: 112, f1: 42, duration: 0.21, gain: 0.12 * clamped });
      this._beep({ type: 'triangle', f0: 240, f1: 75, duration: 0.14, gain: 0.09 * clamped, delay: 0.01 });
      this.playNoiseBurst({ duration: 0.19, gain: 0.18 * clamped, filterFreq: 950, filterType: 'lowpass' });
    }
  }

  playCarCrashStone(intensity = 1.0) {
    if (this.muted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this._lastCarCrashAt < 160) return;
    this._lastCarCrashAt = nowMs;

    const clamped = Math.max(0.35, Math.min(1.35, intensity));
    const played = this._playSample('carCrashStone', {
      gain: 0.42 + clamped * 0.34,
      playbackRate: 0.92 + Math.random() * 0.15,
      offset: 0,
      duration: 1.05,
      fadeIn: 0.004,
      fadeOut: 0.07,
      trackPreview: true,
    });
    if (!played) {
      this._lastCarCrashAt = 0;
      this.playCarCrash(intensity);
    }
  }

  playCarSoundPreview() {
    if (this.muted) return;
    const played = this._playSample('carSound', {
      gain: 0.36,
      playbackRate: 0.95,
      offset: 0.4,
      duration: 2.8,
      fadeIn: 0.08,
      fadeOut: 0.25,
      trackPreview: true,
    });
    if (played && played.src && this.ctx) {
      const now = this.ctx.currentTime;
      played.src.playbackRate.setValueAtTime(0.84, now);
      played.src.playbackRate.linearRampToValueAtTime(1.24, now + 1.35);
      played.src.playbackRate.linearRampToValueAtTime(0.92, now + 2.65);
    }
  }

  playSurvivorHelp(gender = 'male', { volumeScale = 1.0, force = false } = {}) {
    if (this.muted) return false;
    if (this._activeSurvivorVoice && !force) return false;
    if (this._activeSurvivorVoice) {
      this._stopHandle(this._activeSurvivorVoice, 0.08);
      this._activeSurvivorVoice = null;
    }

    const isFemale = gender === 'female';
    const key = isFemale ? 'helpFemale' : 'helpMale';
    // Female clip has ~2.2x lower source RMS than male clip, so balance gains to match perceived loudness
    const baseGain = isFemale ? 0.8 : 0.42;
    const handle = this._playSample(key, {
      gain: Math.max(0.08, Math.min(1.0, baseGain * volumeScale)),
      playbackRate: 0.97 + Math.random() * 0.06,
      offset: isFemale ? 0.04 : 0,
      fadeIn: 0.015,
      fadeOut: 0.08,
      trackPreview: true,
      onEnd: () => {
        if (this._activeSurvivorVoice === handle) {
          this._activeSurvivorVoice = null;
        }
      },
    });
    if (handle) {
      this._activeSurvivorVoice = handle;
      return true;
    }
    return false;
  }

  stopSurvivorHelp() {
    if (!this._activeSurvivorVoice) return;
    this._stopHandle(this._activeSurvivorVoice, 0.1);
    this._activeSurvivorVoice = null;
  }

  playZombieVoice({ intense = false, pitch = 1.0, volumeScale = 1.0, force = false } = {}) {
    if (this.muted) return false;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && nowMs - this._lastZombieVoiceAt < 850) return false;
    this._lastZombieVoiceAt = nowMs;

    const loadedEntries = ZOMBIE_VOICE_POOL.filter((entry) => this._sampleBuffers.has(entry.key));
    const pool = loadedEntries.length > 0 ? loadedEntries : ZOMBIE_VOICE_POOL;
    let pickIdx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && pickIdx === this._lastZombieVoiceIdx) {
      pickIdx = (pickIdx + 1) % pool.length;
    }
    this._lastZombieVoiceIdx = pickIdx;
    const entry = pool[pickIdx];
    const [sliceOffset, sliceDur] = entry.slices[Math.floor(Math.random() * entry.slices.length)];

    const rate = Math.max(0.62, Math.min(1.5, pitch * (0.94 + Math.random() * 0.12)));
    const baseGain = (intense ? 0.5 : 0.35) * entry.gain * volumeScale;
    const played = this._playSample(entry.key, {
      gain: Math.max(0.06, Math.min(1.0, baseGain)),
      playbackRate: rate,
      offset: sliceOffset,
      duration: intense ? sliceDur : Math.min(sliceDur, 1.55),
      fadeIn: 0.02,
      fadeOut: 0.12,
      trackPreview: true,
    });
    if (played) return true;
    this._playProceduralZombieGrowl(intense);
    return false;
  }

  playZombieGrowl(intense = false, pitch = 1.0) {
    this.playZombieVoice({ intense, pitch, force: true });
  }

  _playProceduralZombieGrowl(intense = false) {
    if (this.muted || !this.ctx) return;
    const out = this._getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;
    const dur = intense ? 0.56 : 0.65;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const amLfo = this.ctx.createOscillator();
    const amGain = this.ctx.createGain();
    const g = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    const base = intense ? 116 : 92;
    osc1.frequency.setValueAtTime(base, now);
    osc1.frequency.exponentialRampToValueAtTime(base * 0.72, now + dur);
    osc2.frequency.setValueAtTime(base * 1.07, now);
    osc2.frequency.exponentialRampToValueAtTime(base * 0.68, now + dur);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(intense ? 460 : 340, now);
    filter.Q.value = 2.4;

    const peak = intense ? 0.15 : 0.12;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.08);
    g.gain.setValueAtTime(peak * 0.85, now + dur * 0.68);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    // Guttural rattle modulation
    amLfo.frequency.value = intense ? 24 : 18;
    amGain.gain.value = peak * 0.45;
    amLfo.connect(amGain);
    amGain.connect(g.gain);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(out);

    osc1.start(now);
    osc2.start(now);
    amLfo.start(now);
    osc1.stop(now + dur + 0.04);
    osc2.stop(now + dur + 0.04);
    amLfo.stop(now + dur + 0.04);

    this.playNoiseBurst({
      duration: dur * 0.85,
      gain: intense ? 0.11 : 0.075,
      filterFreq: intense ? 520 : 360,
      filterType: 'bandpass',
      delay: 0.03,
    });
  }

  playAxeThrow() {
    for (let i = 0; i < 4; i++) {
      this.playNoiseBurst({
        duration: 0.09,
        gain: 0.13 - i * 0.015,
        filterFreq: 950 - i * 110,
        filterType: 'bandpass',
        delay: i * 0.11,
      });
      this._beep({
        type: 'sine',
        f0: 520 - i * 45,
        f1: 240,
        duration: 0.09,
        gain: 0.065,
        delay: i * 0.11,
      });
    }
  }

  playAxeImpact() {
    this._beep({ type: 'triangle', f0: 155, f1: 52, duration: 0.16, gain: 0.22 });
    this._beep({ type: 'sine', f0: 760, f1: 540, duration: 0.18, gain: 0.08, delay: 0.01 });
    this.playNoiseBurst({ duration: 0.14, gain: 0.19, filterFreq: 880, filterType: 'lowpass' });
  }

  playCarDoorSlam() {
    const played = this._playSample('carDoorClosed', {
      gain: 0.78,
      playbackRate: 0.86,
      offset: 0,
      fadeIn: 0.004,
      fadeOut: 0.03,
      trackPreview: true,
    });
    if (!played) {
      this._beep({ type: 'triangle', f0: 130, f1: 42, duration: 0.16, gain: 0.24 });
      this.playNoiseBurst({ duration: 0.12, gain: 0.2, filterFreq: 420, filterType: 'lowpass' });
      this._beep({ type: 'square', f0: 420, f1: 240, duration: 0.045, gain: 0.07, delay: 0.035 });
    }
  }

  playIgnitionFail() {
    // Classic sputtering starter crank "khh-khh-khh..." that refuses to catch
    const pulses = [0, 0.22, 0.44, 0.68];
    pulses.forEach((d, idx) => {
      const fStart = 128 - idx * 8;
      this._beep({ type: 'sawtooth', f0: fStart, f1: fStart * 0.62, duration: 0.16, gain: 0.11, delay: d });
      this._beep({ type: 'triangle', f0: fStart * 1.9, f1: fStart * 1.15, duration: 0.13, gain: 0.06, delay: d });
      this.playNoiseBurst({
        duration: 0.13,
        gain: 0.085,
        filterFreq: 560,
        filterType: 'bandpass',
        delay: d,
      });
    });
    // Sad sputter cough at the end
    this._beep({ type: 'triangle', f0: 92, f1: 48, duration: 0.18, gain: 0.09, delay: 0.88 });
  }

  playWindowBang() {
    this._beep({ type: 'triangle', f0: 168, f1: 54, duration: 0.15, gain: 0.24 });
    this._beep({ type: 'sine', f0: 980, f1: 620, duration: 0.07, gain: 0.07 });
    this.playNoiseBurst({ duration: 0.11, gain: 0.2, filterFreq: 1650, filterType: 'bandpass' });
    this.playNoiseBurst({ duration: 0.09, gain: 0.18, filterFreq: 320, filterType: 'lowpass' });
  }

  playEngineStartRoar() {
    if (this.muted || !this.ctx) return;
    const out = this._getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;

    // Two quick starter cranks before catching!
    [0, 0.19].forEach((d) => {
      this._beep({ type: 'sawtooth', f0: 122, f1: 88, duration: 0.14, gain: 0.1, delay: d });
      this.playNoiseBurst({ duration: 0.1, gain: 0.075, filterFreq: 540, filterType: 'bandpass', delay: d });
    });

    // Engine catches and surges forward!
    const tCatch = now + 0.38;
    const oscLow = this.ctx.createOscillator();
    const oscEv = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    oscLow.type = 'sawtooth';
    oscLow.frequency.setValueAtTime(64, tCatch);
    oscLow.frequency.exponentialRampToValueAtTime(168, tCatch + 0.52);
    oscLow.frequency.exponentialRampToValueAtTime(132, tCatch + 1.25);
    oscLow.frequency.exponentialRampToValueAtTime(205, tCatch + 2.1);

    oscEv.type = 'triangle';
    oscEv.frequency.setValueAtTime(180, tCatch);
    oscEv.frequency.exponentialRampToValueAtTime(520, tCatch + 0.85);
    oscEv.frequency.exponentialRampToValueAtTime(680, tCatch + 2.1);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, tCatch);
    filter.frequency.exponentialRampToValueAtTime(1100, tCatch + 0.65);
    filter.frequency.exponentialRampToValueAtTime(720, tCatch + 2.1);

    g.gain.setValueAtTime(0.0001, tCatch);
    g.gain.linearRampToValueAtTime(0.16, tCatch + 0.14);
    g.gain.setValueAtTime(0.14, tCatch + 1.55);
    g.gain.exponentialRampToValueAtTime(0.0001, tCatch + 2.25);

    oscLow.connect(filter);
    oscEv.connect(filter);
    filter.connect(g);
    g.connect(out);

    oscLow.start(tCatch);
    oscEv.start(tCatch);
    oscLow.stop(tCatch + 2.3);
    oscEv.stop(tCatch + 2.3);

    this.playNoiseBurst({ duration: 0.55, gain: 0.12, filterFreq: 480, filterType: 'lowpass', delay: 0.4 });

    // Blend real engine sample surge smoothly as the starter catches
    setTimeout(() => {
      if (this.muted || !this.ctx) return;
      const rev = this._playSample('carSound', {
        gain: 0.28,
        playbackRate: 0.86,
        offset: 0.5,
        duration: 2.2,
        fadeIn: 0.16,
        fadeOut: 0.35,
        trackPreview: true,
      });
      if (rev && rev.src && this.ctx) {
        const t0 = this.ctx.currentTime;
        rev.src.playbackRate.setValueAtTime(0.84, t0);
        rev.src.playbackRate.linearRampToValueAtTime(1.22, t0 + 1.1);
      }
    }, 360);
  }

  playCombo(combo = 1) {
    const step = Math.min(8, Math.max(1, combo));
    const base = 360 + step * 68;
    this._beep({ type: 'triangle', f0: base, f1: base * 1.26, duration: 0.14, gain: 0.12 });
    if (step >= 3) {
      this._beep({ type: 'sine', f0: base * 1.5, f1: base * 1.9, duration: 0.16, gain: 0.09, delay: 0.04 });
    }
  }

  playNitroBurst() {
    this._beep({ type: 'sawtooth', f0: 140, f1: 390, duration: 0.24, gain: 0.09 });
    this.playNoiseBurst({ duration: 0.22, gain: 0.1, filterFreq: 1100, filterType: 'bandpass' });
  }

  playGarageInstall() {
    this._beep({ type: 'triangle', f0: 210, f1: 140, duration: 0.09, gain: 0.11 });
    this._beep({ type: 'sine', f0: 540, f1: 760, duration: 0.14, gain: 0.1, delay: 0.06 });
  }

  playTaunt() {
    this._beep({ type: 'triangle', f0: 380, f1: 620, duration: 0.14, gain: 0.13 });
    this._beep({ type: 'sine', f0: 640, f1: 360, duration: 0.18, gain: 0.1, delay: 0.1 });
  }

  playBottleThrow() {
    this.playNoiseBurst({ duration: 0.11, gain: 0.09, filterFreq: 950, filterType: 'bandpass' });
  }

  playBottleSmash() {
    const played = this._playSample('glassBreaking', {
      gain: 0.72,
      playbackRate: 0.94 + Math.random() * 0.14,
      offset: 0.16,
      duration: 1.25,
      fadeIn: 0.005,
      fadeOut: 0.1,
      trackPreview: true,
    });
    if (!played) {
      this.playNoiseBurst({ duration: 0.15, gain: 0.18, filterFreq: 1850, filterType: 'highpass' });
      this._beep({ type: 'sine', f0: 1480, f1: 2150, duration: 0.07, gain: 0.09 });
      this._beep({ type: 'sine', f0: 1920, f1: 1180, duration: 0.09, gain: 0.08, delay: 0.04 });
    }
  }

  playFireIgnite() {
    const played = this._playSample('fire', {
      gain: 0.56,
      playbackRate: 0.95 + Math.random() * 0.1,
      offset: 0,
      duration: 1.45,
      fadeIn: 0.01,
      fadeOut: 0.16,
      trackPreview: true,
    });
    if (!played) {
      this.playNoiseBurst({ duration: 0.3, gain: 0.14, filterFreq: 560, filterType: 'lowpass' });
      this._beep({ type: 'triangle', f0: 180, f1: 320, duration: 0.24, gain: 0.1 });
    }
  }

  playDash() {
    const played = this._playSample('dash', {
      gain: 0.58,
      playbackRate: 0.95 + Math.random() * 0.12,
      offset: 0,
      fadeIn: 0.004,
      fadeOut: 0.04,
      trackPreview: true,
    });
    if (!played) {
      this.playNoiseBurst({ duration: 0.15, gain: 0.12, filterFreq: 760, filterType: 'bandpass' });
      this._beep({ type: 'sine', f0: 260, f1: 540, duration: 0.13, gain: 0.09 });
    }
  }

  playHowlerScream() {
    this._beep({ type: 'sawtooth', f0: 320, f1: 880, duration: 0.28, gain: 0.12 });
    this._beep({ type: 'sawtooth', f0: 880, f1: 420, duration: 0.34, gain: 0.11, delay: 0.22 });
    this.playNoiseBurst({ duration: 0.42, gain: 0.1, filterFreq: 1200, filterType: 'bandpass', delay: 0.05 });
    this._playSample('zombieVoice', {
      gain: 0.34,
      playbackRate: 1.28,
      offset: 0.15,
      duration: 1.4,
      fadeIn: 0.02,
      fadeOut: 0.16,
      trackPreview: true,
    });
  }

  playWrenchTurn() {
    this._beep({ type: 'square', f0: 780, f1: 1180, duration: 0.045, gain: 0.07 });
    this._beep({ type: 'triangle', f0: 420, f1: 280, duration: 0.06, gain: 0.08, delay: 0.05 });
  }

  playNpcBlip(pitch = 440) {
    this._beep({ type: 'triangle', f0: pitch, f1: pitch * 1.16, duration: 0.065, gain: 0.075 });
    this._beep({ type: 'sine', f0: pitch * 1.22, f1: pitch * 1.04, duration: 0.075, gain: 0.06, delay: 0.055 });
  }

  playTradeBuy() {
    this._beep({ type: 'triangle', f0: 260, f1: 190, duration: 0.08, gain: 0.1 });
    this._beep({ type: 'sine', f0: 587.33, f1: 783.99, duration: 0.12, gain: 0.1, delay: 0.05 });
    this._beep({ type: 'triangle', f0: 880, f1: 1174.66, duration: 0.16, gain: 0.1, delay: 0.13 });
  }

  playDogBark(aggressive = false) {
    const fStart = aggressive ? 210 : 380;
    const fPeak = aggressive ? 140 : 560;
    this._beep({ type: aggressive ? 'sawtooth' : 'triangle', f0: fStart, f1: fPeak, duration: 0.09, gain: 0.11 });
    this._beep({ type: aggressive ? 'sawtooth' : 'triangle', f0: fPeak * 0.9, f1: fStart * 0.72, duration: 0.1, gain: 0.09, delay: 0.09 });
  }

  playFlameWhoosh() {
    const played = this._playSample('fire', {
      gain: 0.64,
      playbackRate: 1.1 + Math.random() * 0.1,
      offset: 0.04,
      duration: 0.95,
      fadeIn: 0.01,
      fadeOut: 0.12,
      trackPreview: true,
    });
    if (!played) {
      this.playNoiseBurst({ duration: 0.45, gain: 0.18, filterFreq: 680, filterType: 'bandpass' });
      this._beep({ type: 'sawtooth', f0: 150, f1: 280, duration: 0.32, gain: 0.08 });
    }
  }

  playExtinguishSpray() {
    this.playNoiseBurst({ duration: 0.24, gain: 0.12, filterFreq: 2100, filterType: 'highpass' });
  }

  playBatSwing() {
    this.playNoiseBurst({ duration: 0.12, gain: 0.13, filterFreq: 620, filterType: 'bandpass' });
    this._beep({ type: 'triangle', f0: 260, f1: 110, duration: 0.11, gain: 0.12 });
  }

  playCheckpointUnlock() {
    this._beep({ type: 'triangle', f0: 440, f1: 554.37, duration: 0.13, gain: 0.11 });
    this._beep({ type: 'triangle', f0: 554.37, f1: 659.25, duration: 0.14, gain: 0.11, delay: 0.11 });
    this._beep({ type: 'sine', f0: 659.25, f1: 880, duration: 0.22, gain: 0.12, delay: 0.22 });
  }

  playSplashEnter() {
    // Subtle "lub-dub" Last Pulse heartbeat + warm confirm chime
    this._beep({ type: 'sine', f0: 92, f1: 52, duration: 0.14, gain: 0.16, delay: 0 });
    this._beep({ type: 'sine', f0: 112, f1: 58, duration: 0.16, gain: 0.14, delay: 0.15 });
    this._beep({ type: 'triangle', f0: 330, f1: 493.88, duration: 0.26, gain: 0.08, delay: 0.16 });
  }
}
