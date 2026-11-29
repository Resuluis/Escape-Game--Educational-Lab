// Procedural cartoon Web Audio synthesizer (no external audio assets required)
// Shared by both the main game (src/main.js) and the Audio Lab (src/lab/audioLab.js).

export const SOUND_CATALOG = [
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
    name: 'Araca Binme Kapı Sesi',
    category: 'vehicle',
    categoryLabel: 'Araç',
    trigger: 'Yaya haldeyken E ile KAÇIŞ-35 pickup\'a binince çalar.',
    recipe: 'sine 280->480Hz (120ms)',
    method: 'playDoorToggle(true)',
    status: 'active',
    play: (sfx) => sfx.playDoorToggle(true),
  },
  {
    id: 'doorExit',
    name: 'Araçtan İnme Kapı Sesi',
    category: 'vehicle',
    categoryLabel: 'Araç',
    trigger: 'Sürüş sırasında E ile araçtan yaya olarak inince çalar.',
    recipe: 'sine 420->240Hz (120ms)',
    method: 'playDoorToggle(false)',
    status: 'active',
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
    name: 'Tahliye Tepesi Zafer Akoru',
    category: 'ui',
    categoryLabel: 'Durum & UI',
    trigger: '1160m sonundaki güvenli üsse ulaşıldığında.',
    recipe: 'triangle C5-E5-G5-B5-C6 maj7 akoru (5x 350ms)',
    method: 'playVictory',
    status: 'active',
    play: (sfx) => sfx.playVictory(),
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

    // Live-tunable EV engine parameters (used by default in game & editable in Audio Lab)
    this.engineConfig = {
      waveform: 'triangle',
      baseFreq: 72,
      freqSpan: 145,
      filterFreq: 320,
      idleGain: 0.015,
      maxGainSpan: 0.045,
    };
  }

  unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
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

    // Pre-generate 1-second white noise buffer for procedural impacts/footsteps/splashes
    const bufferSize = this.ctx.sampleRate;
    this._noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this._noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Gentle futuristic EV motor hum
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
  }

  setVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1.5, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.03);
    }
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
    }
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

  updateEngine(speedRatio, inVehicle, active) {
    if (!this.started || !this.ctx || !this.engineOsc || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active || !inVehicle) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const clamped = Math.min(1.2, Math.abs(speedRatio));
    const freq = this.engineConfig.baseFreq + clamped * this.engineConfig.freqSpan;
    const vol = this.engineConfig.idleGain + clamped * this.engineConfig.maxGainSpan;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.07);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.07);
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
    this._beep({
      type: 'sine',
      f0: entering ? 280 : 420,
      f1: entering ? 480 : 240,
      duration: 0.12,
      gain: 0.1,
    });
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

  playVictory() {
    const chord = [523.25, 659.25, 783.99, 987.77, 1046.5];
    chord.forEach((n, idx) => {
      this._beep({ type: 'triangle', f0: n, f1: n * 1.01, duration: 0.35, gain: 0.12, delay: idx * 0.09 });
    });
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

  playWrenchTurn() {
    this._beep({ type: 'square', f0: 780, f1: 1180, duration: 0.045, gain: 0.07 });
    this._beep({ type: 'triangle', f0: 420, f1: 280, duration: 0.06, gain: 0.08, delay: 0.05 });
  }
}
