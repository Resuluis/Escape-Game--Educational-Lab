import { SOUND_CATALOG, PROTOTYPE_SOUNDS } from '../audio.js';
import { icon } from '../ui/icons.js';

const FILTERS = [
  { id: 'all', label: 'Tümü' },
  { id: 'sample', label: 'Ses Dosyaları (MP3)' },
  { id: 'active', label: 'Oyundaki Sesler' },
  { id: 'vehicle', label: 'Araç' },
  { id: 'combat', label: 'Çatışma' },
  { id: 'interact', label: 'Etkileşim' },
  { id: 'ui', label: 'Durum & UI' },
  { id: 'proto', label: 'Prototip Önerileri' },
];

export class AudioLab {
  constructor(ctx) {
    this.ctx = ctx;
    this.meta = {
      id: 'audio',
      badge: 'DEPT 04',
      title: 'Ses Labı & Test Stüdyosu',
      desc: 'Tüm oyun ses efektlerini listele, canlı osiloskop ile test et, EV motor sesini ve yeni SFX prototiplerini tasarla.',
      uses3D: false,
    };

    this.activeFilter = 'all';
    this.engineOn = false;
    this.engineAutoSweep = false;
    this.engineSpeedRatio = 0.45;
    this.loopTimer = null;
    this.loopSoundId = null;
    this.sequenceTimers = [];

    this.synth = {
      layer1: { type: 'sine', f0: 240, f1: 95, duration: 0.16, gain: 0.14, delay: 0 },
      layer2: { enabled: true, type: 'triangle', f0: 480, f1: 220, duration: 0.14, gain: 0.08, delay: 0.03 },
      noise: { enabled: false, duration: 0.12, gain: 0.12, filterFreq: 650, filterType: 'lowpass', delay: 0 },
    };

    this.vizCanvas = null;
    this.vizCtx = null;
    this._timeData = null;
    this._freqData = null;
  }

  _allItems() {
    return [
      ...SOUND_CATALOG,
      ...PROTOTYPE_SOUNDS.map((p) => ({
        ...p,
        method: 'playCustomSynth',
        status: 'proto',
        play: (sfx) => sfx.playCustomSynth(p.config),
      })),
    ];
  }

  _filteredItems() {
    const all = this._allItems();
    if (this.activeFilter === 'all') return all;
    if (this.activeFilter === 'sample') return all.filter((i) => i.isSample);
    if (this.activeFilter === 'active') return all.filter((i) => i.status === 'active');
    return all.filter((i) => i.category === this.activeFilter);
  }

  mount() {
    this._renderStage();
    this._renderInspector();
    this._setupVizCanvas();
  }

  unmount() {
    this._stopLoop();
    this._stopSequence();
    this.engineOn = false;
    this.engineAutoSweep = false;
    this.ctx.sound.updateEngine(0, false, false);
    this.ctx.sound.stopAllSamples();
  }

  reset() {
    this._stopLoop();
    this._stopSequence();
    this.engineOn = false;
    this.engineAutoSweep = false;
    this.engineSpeedRatio = 0.45;
    this.ctx.sound.stopAllSamples();
    this.ctx.sound.setMuted(false);
    this.ctx.sound.setVolume(1.0);
    this.ctx.sound.setBgmVolume(0.22);
    this.ctx.sound.setEngineMode('sample');
    this.ctx.sound.applyEngineConfig({
      waveform: 'triangle',
      baseFreq: 72,
      freqSpan: 145,
      filterFreq: 320,
      idleGain: 0.015,
      maxGainSpan: 0.045,
    });
    this.ctx.sound.updateEngine(0, false, false);
    this.activeFilter = 'all';
    this._renderStage();
    this._renderInspector();
    this._setupVizCanvas();
  }

  resize() {
    this._setupVizCanvas();
  }

  _setupVizCanvas() {
    this.vizCanvas = document.getElementById('audio-viz-canvas');
    if (!this.vizCanvas) return;
    const rect = this.vizCanvas.getBoundingClientRect();
    this.vizCanvas.width = Math.max(300, Math.floor(rect.width * Math.min(window.devicePixelRatio, 2)));
    this.vizCanvas.height = Math.max(100, Math.floor(rect.height * Math.min(window.devicePixelRatio, 2)));
    this.vizCtx = this.vizCanvas.getContext('2d');
  }

  _playItem(item) {
    this.ctx.sound.unlock();
    item.play(this.ctx.sound);
    if (item.id === 'backgroundMusic') {
      this._syncBgmUI();
    }
    const card = document.querySelector(`.sound-card[data-sid="${item.id}"]`);
    if (card) {
      card.classList.add('playing');
      clearTimeout(card._flashTimer);
      card._flashTimer = setTimeout(() => card.classList.remove('playing'), 380);
    }
  }

  _toggleLoop(item) {
    if (this.loopSoundId === item.id) {
      this._stopLoop();
      return;
    }
    this._stopLoop();
    this.loopSoundId = item.id;
    this._playItem(item);
    this.loopTimer = setInterval(() => this._playItem(item), 850);
    this._syncLoopButtons();
    this.ctx.toast(`Döngü test başladı: ${item.name}`, 'loop');
  }

  _stopLoop() {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.loopSoundId = null;
    this._syncLoopButtons();
  }

  _syncLoopButtons() {
    document.querySelectorAll('.loop-btn').forEach((btn) => {
      const isActive = btn.dataset.sid === this.loopSoundId;
      btn.classList.toggle('btn-ochre', isActive);
    });
  }

  _playSequenceAll() {
    this._stopSequence();
    this.ctx.sound.unlock();
    const list = this._filteredItems().filter((item) => item.id !== 'backgroundMusic');
    this.ctx.toast(`${list.length} ses sırayla test ediliyor...`, 'audio');
    list.forEach((item, idx) => {
      const t = setTimeout(() => this._playItem(item), idx * 520);
      this.sequenceTimers.push(t);
    });
  }

  _stopSequence() {
    this.sequenceTimers.forEach((t) => clearTimeout(t));
    this.sequenceTimers = [];
  }

  _renderStage() {
    const stage = this.ctx.audioStage;
    const allCount = this._allItems().length;
    const activeCount = SOUND_CATALOG.length;

    stage.innerHTML = `
      <div class="audio-viz-card">
        <div class="audio-viz-top">
          <div class="audio-viz-title">
            ${icon('audio', 16)}
            <span>CANLI OSİLOSKOP &amp; FREKANS SPEKTRUMU</span>
            <span id="audio-engine-pill" class="sound-cat-badge" style="background:var(--slate-mid)">MOTOR: KAPALI</span>
          </div>
          <div class="audio-viz-controls">
            <button id="audio-btn-seq" class="lab-btn btn-pine">${icon('play', 12)} Sırayla Hepsini Çal</button>
            <button id="audio-btn-stopall" class="lab-btn btn-alert">${icon('stop', 12)} Durdur</button>
            <button id="audio-btn-mute" class="lab-btn">
              ${icon(this.ctx.sound.muted ? 'soundOff' : 'soundOn', 13)}
              <span>${this.ctx.sound.muted ? 'SESSİZ' : 'SES AÇIK'}</span>
            </button>
          </div>
        </div>
        <div class="audio-canvas-wrap">
          <canvas id="audio-viz-canvas"></canvas>
        </div>
      </div>

      <div class="audio-filter-bar">
        <div class="audio-filter-pills">
          ${FILTERS.map(
            (f) =>
              `<button class="filter-pill ${f.id === this.activeFilter ? 'active' : ''}" data-filter="${f.id}">${f.label}</button>`
          ).join('')}
        </div>
        <div class="hud-chip">
          <span class="chip-lbl">KATALOG</span>
          <span class="chip-val">${activeCount} Aktif · ${allCount - activeCount} Prototip</span>
        </div>
      </div>

      <div id="audio-sound-grid" class="sound-grid"></div>
    `;

    document.getElementById('audio-btn-seq').addEventListener('click', () => this._playSequenceAll());
    document.getElementById('audio-btn-stopall').addEventListener('click', () => {
      this._stopLoop();
      this._stopSequence();
      this.engineOn = false;
      this.engineAutoSweep = false;
      this.ctx.sound.updateEngine(0, false, false);
      this.ctx.sound.stopAllSamples();
      this._syncEngineUI();
      this._syncBgmUI();
      this.ctx.toast('Tüm ses testleri durduruldu.', 'stop');
    });
    document.getElementById('audio-btn-mute').addEventListener('click', () => {
      this.ctx.sound.unlock();
      this.ctx.sound.setMuted(!this.ctx.sound.muted);
      const btn = document.getElementById('audio-btn-mute');
      btn.innerHTML = `${icon(this.ctx.sound.muted ? 'soundOff' : 'soundOn', 13)}<span>${
        this.ctx.sound.muted ? 'SESSİZ' : 'SES AÇIK'
      }</span>`;
    });

    stage.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        this.activeFilter = pill.dataset.filter;
        stage.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p === pill));
        this._renderSoundGrid();
      });
    });

    this._renderSoundGrid();
  }

  _renderSoundGrid() {
    const grid = document.getElementById('audio-sound-grid');
    if (!grid) return;
    const items = this._filteredItems();

    grid.innerHTML = items
      .map((item, idx) => {
        const keyTag = idx < 9 ? `<kbd>${idx + 1}</kbd>` : '';
        const loadBtn =
          item.status === 'proto'
            ? `<button class="lab-btn load-proto-btn" data-sid="${item.id}" title="Parametreleri Sağdaki Stüdyoya Yükle">${icon('sliders', 12)}</button>`
            : '';
        return `
          <article class="sound-card" data-sid="${item.id}">
            <div class="sound-card-top">
              <div class="sound-name">${item.name}</div>
              <span class="sound-cat-badge cat-${item.category}">${item.categoryLabel}</span>
            </div>
            <div class="sound-trigger">${item.trigger}</div>
            <div class="sound-recipe">${item.recipe}</div>
            <div class="sound-actions">
              <button class="lab-btn btn-teal play-snd-btn" data-sid="${item.id}">
                ${icon('play', 12)} <span>ÇAL</span> ${keyTag}
              </button>
              <button class="lab-btn loop-btn ${this.loopSoundId === item.id ? 'btn-ochre' : ''}" data-sid="${item.id}" title="Döngüde Çal">
                ${icon('loop', 13)}
              </button>
              ${loadBtn}
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('.play-snd-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = items.find((i) => i.id === btn.dataset.sid);
        if (item) this._playItem(item);
      });
    });

    grid.querySelectorAll('.loop-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = items.find((i) => i.id === btn.dataset.sid);
        if (item) this._toggleLoop(item);
      });
    });

    grid.querySelectorAll('.load-proto-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const proto = PROTOTYPE_SOUNDS.find((p) => p.id === btn.dataset.sid);
        if (proto) {
          this.synth = JSON.parse(JSON.stringify(proto.config));
          this._renderInspector();
          this._playItem({ ...proto, play: (s) => s.playCustomSynth(this.synth) });
          this.ctx.toast(`Stüdyoya yüklendi: ${proto.name}`, 'sliders');
        }
      });
    });
  }

  _syncBgmUI() {
    const btn = document.getElementById('audio-btn-bgm');
    if (btn) {
      const playing = this.ctx.sound.isBgmPlaying();
      btn.className = `lab-btn full ${playing ? 'btn-alert' : 'btn-pine'}`;
      btn.innerHTML = `${icon(playing ? 'stop' : 'play', 12)} ${playing ? 'Müziği Durdur' : 'Arka Plan Müziğini Çal'}`;
    }
  }

  _syncEngineUI() {
    const btn = document.getElementById('audio-btn-engine');
    if (btn) {
      btn.className = `lab-btn ${this.engineOn ? 'btn-alert' : 'btn-ochre'}`;
      btn.innerHTML = `${icon(this.engineOn ? 'stop' : 'play', 12)} ${this.engineOn ? 'Motoru Durdur' : 'Motoru Çalıştır'}`;
    }
    const pill = document.getElementById('audio-engine-pill');
    if (pill) {
      const isSample = this.ctx.sound.engineMode === 'sample';
      const cfg = this.ctx.sound.engineConfig;
      const curHz = Math.round(cfg.baseFreq + this.engineSpeedRatio * cfg.freqSpan);
      const kmh = Math.round(this.engineSpeedRatio * 78);
      pill.textContent = this.engineOn
        ? isSample
          ? `MOTOR (MP3): ${kmh} KM/S`
          : `MOTOR (EV): ${curHz} Hz (${kmh} KM/S)`
        : 'MOTOR: KAPALI';
      pill.style.background = this.engineOn ? 'var(--ochre)' : 'var(--slate-mid)';
    }
  }

  _renderInspector() {
    const body = this.ctx.inspectorBody;
    const ec = this.ctx.sound.engineConfig;
    const s = this.synth;
    const bgmPlaying = this.ctx.sound.isBgmPlaying();

    body.innerHTML = `
      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('soundOn', 13)} Master Çıkış &amp; Müzik</span>
          <span id="aud-vol-val" class="lab-card-meta">${Math.round(this.ctx.sound.masterVolume * 100)}%</span>
        </div>
        <input id="aud-vol" class="lab-range" type="range" min="0" max="1.4" step="0.05" value="${this.ctx.sound.masterVolume}" />
        <button id="audio-btn-bgm" class="lab-btn full ${bgmPlaying ? 'btn-alert' : 'btn-pine'}" style="margin-top:8px">
          ${icon(bgmPlaying ? 'stop' : 'play', 12)} ${bgmPlaying ? 'Müziği Durdur' : 'Arka Plan Müziğini Çal'}
        </button>
        <div class="slider-row" style="margin-top:6px">
          <div class="slider-top">
            <span class="slider-lbl">Müzik Seviyesi (BGM)</span>
            <span id="aud-bgm-val" class="slider-val">${Math.round(this.ctx.sound.bgmVolume * 100)}%</span>
          </div>
          <input id="aud-bgm-vol" class="lab-range" type="range" min="0" max="0.8" step="0.02" value="${this.ctx.sound.bgmVolume}" />
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('car', 13)} Araç Motor Sesi Tezgahı</span>
          <button id="aud-copy-eng" class="lab-btn" style="min-height:24px;padding:2px 7px;font-size:10px">${icon('copy', 11)} JSON</button>
        </div>
        <select id="eng-mode" class="lab-select" style="margin-bottom:6px">
          <option value="sample" ${this.ctx.sound.engineMode === 'sample' ? 'selected' : ''}>Kaynak: Gerçek Motor (car-sound.mp3)</option>
          <option value="synth" ${this.ctx.sound.engineMode === 'synth' ? 'selected' : ''}>Kaynak: Prosedürel EV Synth</option>
        </select>
        <div class="lab-btn-grid">
          <button id="audio-btn-engine" class="lab-btn ${this.engineOn ? 'btn-alert' : 'btn-ochre'}">
            ${icon(this.engineOn ? 'stop' : 'play', 12)} ${this.engineOn ? 'Motoru Durdur' : 'Motoru Çalıştır'}
          </button>
          <button id="audio-btn-sweep" class="lab-btn ${this.engineAutoSweep ? 'active' : ''}">
            ${icon('loop', 12)} Oto Gaz-Fren
          </button>
        </div>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Sanal Hız / Gaz</span>
            <span id="eng-spd-val" class="slider-val">${Math.round(this.engineSpeedRatio * 78)} km/s</span>
          </div>
          <input id="eng-spd" class="lab-range" type="range" min="0" max="1.2" step="0.02" value="${this.engineSpeedRatio}" />
        </div>
        <select id="eng-wave" class="lab-select">
          ${['triangle', 'sine', 'sawtooth', 'square']
            .map((w) => `<option value="${w}" ${ec.waveform === w ? 'selected' : ''}>Dalga Tipi: ${w}</option>`)
            .join('')}
        </select>
        ${this._sliderHTML('eng-base', 'Taban Frekans', ec.baseFreq, 35, 180, 1, ' Hz')}
        ${this._sliderHTML('eng-span', 'Hız Frekans Aralığı', ec.freqSpan, 40, 320, 5, ' Hz')}
        ${this._sliderHTML('eng-filt', 'Lowpass Filtre', ec.filterFreq, 120, 1800, 10, ' Hz')}
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('sliders', 13)} Yeni SFX Synth Stüdyosu</span>
          <button id="syn-copy-code" class="lab-btn" style="min-height:24px;padding:2px 7px;font-size:10px">${icon('copy', 11)} Kod</button>
        </div>
        <button id="syn-btn-play" class="lab-btn btn-teal full">
          ${icon('play', 13)} Özel Sesi Çal (Space)
        </button>

        <div class="slider-top"><span class="slider-lbl" style="color:var(--ochre-deep)">KATMAN 1 — ANA OSİLATÖR</span></div>
        <select id="syn-l1-type" class="lab-select">
          ${['sine', 'triangle', 'sawtooth', 'square']
            .map((w) => `<option value="${w}" ${s.layer1.type === w ? 'selected' : ''}>Dalga: ${w}</option>`)
            .join('')}
        </select>
        ${this._sliderHTML('syn-l1-f0', 'Başlangıç Hz', s.layer1.f0, 40, 1600, 5, ' Hz')}
        ${this._sliderHTML('syn-l1-f1', 'Bitiş Hz', s.layer1.f1, 30, 1600, 5, ' Hz')}
        ${this._sliderHTML('syn-l1-dur', 'Süre', s.layer1.duration * 1000, 30, 700, 10, ' ms')}
        ${this._sliderHTML('syn-l1-gain', 'Şiddet (Gain)', s.layer1.gain, 0.02, 0.3, 0.01, '')}

        <label class="toggle-row" style="margin-top:4px">
          <span style="color:var(--pine-deep)">KATMAN 2 — ARMONİK / EKO</span>
          <input id="syn-l2-en" type="checkbox" ${s.layer2.enabled ? 'checked' : ''} />
        </label>
        ${this._sliderHTML('syn-l2-f0', 'Katman 2 Başlangıç Hz', s.layer2.f0, 40, 1800, 5, ' Hz')}
        ${this._sliderHTML('syn-l2-f1', 'Katman 2 Bitiş Hz', s.layer2.f1, 30, 1800, 5, ' Hz')}
        ${this._sliderHTML('syn-l2-del', 'Gecikme (Delay)', s.layer2.delay * 1000, 0, 350, 10, ' ms')}

        <label class="toggle-row" style="margin-top:4px">
          <span style="color:var(--alert-deep)">KATMAN 3 — GÜRÜLTÜ (NOISE)</span>
          <input id="syn-n-en" type="checkbox" ${s.noise.enabled ? 'checked' : ''} />
        </label>
        ${this._sliderHTML('syn-n-freq', 'Filtre Frekansı', s.noise.filterFreq, 120, 3200, 20, ' Hz')}
        ${this._sliderHTML('syn-n-dur', 'Gürültü Süresi', s.noise.duration * 1000, 20, 500, 10, ' ms')}
      </div>
    `;

    // Master Volume & Background Music
    document.getElementById('aud-vol').addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.ctx.sound.unlock();
      this.ctx.sound.setVolume(v);
      document.getElementById('aud-vol-val').textContent = `${Math.round(v * 100)}%`;
    });
    document.getElementById('audio-btn-bgm').addEventListener('click', () => {
      this.ctx.sound.unlock();
      this.ctx.sound.setBgmActive(!this.ctx.sound.isBgmPlaying());
      this._syncBgmUI();
    });
    document.getElementById('aud-bgm-vol').addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.ctx.sound.unlock();
      this.ctx.sound.setBgmVolume(v);
      document.getElementById('aud-bgm-val').textContent = `${Math.round(v * 100)}%`;
    });
    document.getElementById('eng-mode').addEventListener('change', (e) => {
      this.ctx.sound.unlock();
      this.ctx.sound.setEngineMode(e.target.value);
      this._syncEngineUI();
    });

    // Engine bench events
    document.getElementById('audio-btn-engine').addEventListener('click', () => {
      this.ctx.sound.unlock();
      this.engineOn = !this.engineOn;
      if (!this.engineOn) {
        this.engineAutoSweep = false;
        this.ctx.sound.updateEngine(0, false, false);
        const swBtn = document.getElementById('audio-btn-sweep');
        if (swBtn) swBtn.classList.remove('active');
      }
      this._syncEngineUI();
    });
    document.getElementById('audio-btn-sweep').addEventListener('click', (e) => {
      this.ctx.sound.unlock();
      this.engineAutoSweep = !this.engineAutoSweep;
      if (this.engineAutoSweep) this.engineOn = true;
      e.currentTarget.classList.toggle('active', this.engineAutoSweep);
      this._syncEngineUI();
    });
    document.getElementById('eng-spd').addEventListener('input', (e) => {
      this.engineSpeedRatio = parseFloat(e.target.value);
      document.getElementById('eng-spd-val').textContent = `${Math.round(this.engineSpeedRatio * 78)} km/s`;
      this._syncEngineUI();
    });
    document.getElementById('eng-wave').addEventListener('change', (e) => {
      this.ctx.sound.applyEngineConfig({ waveform: e.target.value });
    });
    this._bindSlider('eng-base', (v) => this.ctx.sound.applyEngineConfig({ baseFreq: v }), ' Hz', 0);
    this._bindSlider('eng-span', (v) => this.ctx.sound.applyEngineConfig({ freqSpan: v }), ' Hz', 0);
    this._bindSlider('eng-filt', (v) => this.ctx.sound.applyEngineConfig({ filterFreq: v }), ' Hz', 0);

    document.getElementById('aud-copy-eng').addEventListener('click', () => {
      this.ctx.copyText(JSON.stringify(this.ctx.sound.engineConfig, null, 2), 'EV Motor ayarları');
    });

    // Custom Synth events
    document.getElementById('syn-btn-play').addEventListener('click', () => {
      this.ctx.sound.playCustomSynth(this.synth);
    });
    document.getElementById('syn-l1-type').addEventListener('change', (e) => {
      this.synth.layer1.type = e.target.value;
    });
    this._bindSlider('syn-l1-f0', (v) => (this.synth.layer1.f0 = v), ' Hz', 0);
    this._bindSlider('syn-l1-f1', (v) => (this.synth.layer1.f1 = v), ' Hz', 0);
    this._bindSlider('syn-l1-dur', (v) => (this.synth.layer1.duration = v / 1000), ' ms', 0);
    this._bindSlider('syn-l1-gain', (v) => (this.synth.layer1.gain = v), '', 2);

    document.getElementById('syn-l2-en').addEventListener('change', (e) => {
      this.synth.layer2.enabled = e.target.checked;
    });
    this._bindSlider('syn-l2-f0', (v) => (this.synth.layer2.f0 = v), ' Hz', 0);
    this._bindSlider('syn-l2-f1', (v) => (this.synth.layer2.f1 = v), ' Hz', 0);
    this._bindSlider('syn-l2-del', (v) => (this.synth.layer2.delay = v / 1000), ' ms', 0);

    document.getElementById('syn-n-en').addEventListener('change', (e) => {
      this.synth.noise.enabled = e.target.checked;
    });
    this._bindSlider('syn-n-freq', (v) => (this.synth.noise.filterFreq = v), ' Hz', 0);
    this._bindSlider('syn-n-dur', (v) => (this.synth.noise.duration = v / 1000), ' ms', 0);

    document.getElementById('syn-copy-code').addEventListener('click', () => {
      const l1 = this.synth.layer1;
      const l2 = this.synth.layer2;
      const ns = this.synth.noise;
      const lines = ['playCustomEffect() {'];
      lines.push(
        `  this._beep({ type: '${l1.type}', f0: ${Math.round(l1.f0)}, f1: ${Math.round(l1.f1)}, duration: ${l1.duration.toFixed(2)}, gain: ${l1.gain.toFixed(2)} });`
      );
      if (l2.enabled) {
        lines.push(
          `  this._beep({ type: '${l2.type}', f0: ${Math.round(l2.f0)}, f1: ${Math.round(l2.f1)}, duration: ${l2.duration.toFixed(2)}, gain: ${l2.gain.toFixed(2)}, delay: ${l2.delay.toFixed(2)} });`
        );
      }
      if (ns.enabled) {
        lines.push(
          `  this.playNoiseBurst({ duration: ${ns.duration.toFixed(2)}, gain: ${ns.gain.toFixed(2)}, filterFreq: ${Math.round(ns.filterFreq)}, filterType: '${ns.filterType}' });`
        );
      }
      lines.push('}');
      this.ctx.copyText(lines.join('\n'), 'audio.js SFX metodu');
    });

    this._syncEngineUI();
  }

  _sliderHTML(id, label, value, min, max, step, unit) {
    const decimals = step < 0.1 ? 2 : 0;
    return `
      <div class="slider-row">
        <div class="slider-top">
          <span class="slider-lbl">${label}</span>
          <span id="${id}-val" class="slider-val">${Number(value).toFixed(decimals)}${unit}</span>
        </div>
        <input id="${id}" class="lab-range" type="range" min="${min}" max="${max}" step="${step}" value="${value}" />
      </div>
    `;
  }

  _bindSlider(id, setter, unit, decimals) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      const v = parseFloat(el.value);
      setter(v);
      const t = document.getElementById(`${id}-val`);
      if (t) t.textContent = `${v.toFixed(decimals)}${unit}`;
    });
  }

  onKeyDown(code) {
    if (code === 'Space') {
      this.ctx.sound.playCustomSynth(this.synth);
      return;
    }
    if (code.startsWith('Digit')) {
      const n = parseInt(code.replace('Digit', ''), 10);
      if (n >= 1 && n <= 9) {
        const list = this._filteredItems();
        if (list[n - 1]) this._playItem(list[n - 1]);
      }
    }
  }

  update(_dt, elapsed) {
    // Update continuous EV motor bench
    if (this.engineOn) {
      if (this.engineAutoSweep) {
        this.engineSpeedRatio = 0.05 + (Math.sin(elapsed * 1.35) * 0.5 + 0.5) * 1.05;
        const spdSlider = document.getElementById('eng-spd');
        const spdVal = document.getElementById('eng-spd-val');
        if (spdSlider) spdSlider.value = this.engineSpeedRatio.toFixed(2);
        if (spdVal) spdVal.textContent = `${Math.round(this.engineSpeedRatio * 78)} km/s`;
      }
      this.ctx.sound.updateEngine(this.engineSpeedRatio, true, true);
      this._syncEngineUI();
    }

    this._drawVisualizer();
  }

  _drawVisualizer() {
    if (!this.vizCtx || !this.vizCanvas) return;
    const ctx = this.vizCtx;
    const w = this.vizCanvas.width;
    const h = this.vizCanvas.height;

    ctx.fillStyle = '#171d18';
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal grid lines
    ctx.strokeStyle = 'rgba(243, 236, 224, 0.08)';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((r) => {
      ctx.beginPath();
      ctx.moveTo(0, h * r);
      ctx.lineTo(w, h * r);
      ctx.stroke();
    });

    const analyser = this.ctx.sound.analyser;
    if (!analyser) {
      // Flat idle center line + hint
      ctx.strokeStyle = '#27948d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(243, 236, 224, 0.55)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('Bir ses kartına tıklayın veya 1-9 tuşlarına basarak Web Audio çıktısını gözlemleyin.', 16, h / 2 - 12);
      return;
    }

    const bufLen = analyser.frequencyBinCount;
    if (!this._timeData || this._timeData.length !== bufLen) {
      this._timeData = new Uint8Array(bufLen);
      this._freqData = new Uint8Array(bufLen);
    }

    analyser.getByteFrequencyData(this._freqData);
    analyser.getByteTimeDomainData(this._timeData);

    // 1. Frequency Spectrum Bars (lower half of frequencies where procedural SFX live)
    const barCount = 56;
    const barW = w / barCount;
    for (let i = 0; i < barCount; i++) {
      const bin = Math.floor((i / barCount) * (bufLen * 0.42));
      const v = this._freqData[bin] / 255;
      const barH = v * h * 0.88;
      ctx.fillStyle = v > 0.65 ? '#e08d22' : v > 0.35 ? '#6d982e' : '#27948d';
      ctx.fillRect(i * barW + 2, h - barH, Math.max(2, barW - 4), barH);
    }

    // 2. Crisp Oscilloscope Waveform Overlay
    ctx.strokeStyle = '#f3ece0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const sliceW = w / bufLen;
    let x = 0;
    for (let i = 0; i < bufLen; i++) {
      const v = (this._timeData[i] - 128) / 128;
      const y = h / 2 + v * (h * 0.42);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      x += sliceW;
    }
    ctx.stroke();
  }
}
