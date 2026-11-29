import * as THREE from 'three';
import { SoundFX } from '../audio.js';
import { icon } from '../ui/icons.js';
import { MapLab } from './mapLab.js';
import { VehicleLab } from './vehicleLab.js';
import { FootZombieLab } from './footZombieLab.js';
import { AudioLab } from './audioLab.js';

class EscapeLabApp {
  constructor() {
    this.canvasHost = document.getElementById('lab-canvas-host');
    this.overlayLayer = document.getElementById('lab-overlay-layer');
    this.viewportHud = document.getElementById('lab-viewport-hud');
    this.keyHints = document.getElementById('lab-key-hints');
    this.audioStage = document.getElementById('lab-audio-stage');
    this.toastBox = document.getElementById('lab-toast-box');

    this.inspectorBadge = document.getElementById('inspector-badge');
    this.inspectorTitle = document.getElementById('inspector-title');
    this.inspectorDesc = document.getElementById('inspector-desc');
    this.inspectorBody = document.getElementById('inspector-body');

    this.sound = new SoundFX();

    // Shared Three.js WebGLRenderer across all 3D labs
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.canvasHost.appendChild(this.renderer.domElement);

    // Shared Input State
    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      lookUp: false,
      lookDown: false,
      lookLeft: false,
      lookRight: false,
      up: false,
      down: false,
      sprint: false,
      drift: false,
      fovIn: false,
      fovOut: false,
    };

    this.fps = 60;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this.elapsed = 0;

    // Context passed into each department module
    this.ctx = {
      renderer: this.renderer,
      canvas: this.renderer.domElement,
      canvasHost: this.canvasHost,
      overlayLayer: this.overlayLayer,
      viewportHud: this.viewportHud,
      keyHints: this.keyHints,
      audioStage: this.audioStage,
      inspectorBody: this.inspectorBody,
      sound: this.sound,
      getSize: () => this.getViewportSize(),
      getFps: () => this.fps,
      toast: (msg, icoName) => this.showToast(msg, icoName),
      setKeyHints: (hints) => this.setKeyHints(hints),
      setHudChips: (chips) => this.setHudChips(chips),
      copyText: (text, label) => this.copyText(text, label),
    };

    this.departments = {
      map: new MapLab(this.ctx),
      vehicle: new VehicleLab(this.ctx),
      foot: new FootZombieLab(this.ctx),
      audio: new AudioLab(this.ctx),
    };

    this.activeKey = null;
    this.activeDept = null;

    this._mountTopbarIcons();
    this._bindEvents();
    this._resize();

    const hashDept = (window.location.hash || '').replace('#', '').trim();
    const initialDept = this.departments[hashDept] ? hashDept : 'map';
    this.switchDepartment(initialDept);

    this.clock = new THREE.Clock();
    this._loop();
  }

  _mountTopbarIcons() {
    document.getElementById('ico-lab-brand').innerHTML = icon('lab', 19);
    document.getElementById('ico-lab-reset').innerHTML = icon('restart', 14);
    document.getElementById('ico-lab-back').innerHTML = icon('back', 14);
    document.querySelectorAll('.lab-tab .tab-ico').forEach((el) => {
      el.innerHTML = icon(el.dataset.ico, 15);
    });
  }

  getViewportSize() {
    const rect = this.canvasHost.getBoundingClientRect();
    return {
      width: Math.max(1, Math.floor(rect.width)),
      height: Math.max(1, Math.floor(rect.height)),
    };
  }

  _resize() {
    const { width, height } = this.getViewportSize();
    this.renderer.setSize(width, height, false);
    if (this.activeDept && this.activeDept.resize) {
      this.activeDept.resize(width, height);
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());
    window.addEventListener('hashchange', () => {
      const h = (window.location.hash || '').replace('#', '').trim();
      if (this.departments[h] && h !== this.activeKey) {
        this.switchDepartment(h);
      }
    });

    document.querySelectorAll('.lab-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.switchDepartment(btn.dataset.dept);
      });
    });

    document.getElementById('btn-lab-reset').addEventListener('click', () => {
      this.sound.unlock();
      if (this.activeDept && this.activeDept.reset) {
        this.activeDept.reset();
        this.showToast(`${this.activeDept.meta.title} sıfırlandı.`, 'restart');
      }
    });

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this._setInputKey(e.code, true, e.key);

      if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) {
        if (this.activeDept && this.activeDept.reset) {
          this.activeDept.reset();
          this.showToast(`${this.activeDept.meta.title} sıfırlandı.`, 'restart');
        }
        return;
      }

      if (this.activeDept && this.activeDept.onKeyDown) {
        this.activeDept.onKeyDown(e.code, e);
      }
    });

    window.addEventListener('keyup', (e) => {
      this._setInputKey(e.code, false, e.key);
    });

    window.addEventListener('blur', () => {
      this._clearInput();
    });

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      if (this.activeDept && this.activeDept.onPointerDown) this.activeDept.onPointerDown(e);
    });
    window.addEventListener('pointermove', (e) => {
      if (this.activeDept && this.activeDept.onPointerMove) this.activeDept.onPointerMove(e);
    });
    canvas.addEventListener('pointerleave', (e) => {
      if (this.activeDept && this.activeDept.onPointerLeave) this.activeDept.onPointerLeave(e);
    });
    window.addEventListener('pointerup', (e) => {
      if (this.activeDept && this.activeDept.onPointerUp) this.activeDept.onPointerUp(e);
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.activeDept && this.activeDept.onWheel) {
          this.activeDept.onWheel(e);
        }
      },
      { passive: false }
    );
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _setInputKey(code, pressed, key = '') {
    if (code === 'KeyW') this.input.forward = pressed;
    if (code === 'KeyS') this.input.backward = pressed;
    if (code === 'KeyA') this.input.left = pressed;
    if (code === 'KeyD') this.input.right = pressed;

    if (code === 'ArrowUp') this.input.lookUp = pressed;
    if (code === 'ArrowDown') this.input.lookDown = pressed;
    if (code === 'ArrowLeft') this.input.lookLeft = pressed;
    if (code === 'ArrowRight') this.input.lookRight = pressed;

    const inVehicleFps = this.activeKey === 'vehicle' && this.activeDept && this.activeDept.inVehicle && this.activeDept.cameraMode === 'fp';
    if (!inVehicleFps) {
      if (code === 'ArrowUp') this.input.forward = pressed;
      if (code === 'ArrowDown') this.input.backward = pressed;
      if (code === 'ArrowLeft') this.input.left = pressed;
      if (code === 'ArrowRight') this.input.right = pressed;
    }

    if (code === 'KeyE') this.input.up = pressed;
    if (code === 'KeyQ') this.input.down = pressed;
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
    this.input.up = false;
    this.input.down = false;
    this.input.sprint = false;
    this.input.drift = false;
    this.input.fovIn = false;
    this.input.fovOut = false;
  }

  switchDepartment(key) {
    if (!this.departments[key] || this.activeKey === key) return;

    if (this.activeDept && this.activeDept.unmount) {
      this.activeDept.unmount();
    }

    this._clearInput();
    this.sound.updateEngine(0, false, false);
    this.overlayLayer.innerHTML = '';
    this.viewportHud.innerHTML = '';
    this.keyHints.innerHTML = '';
    this.inspectorBody.innerHTML = '';

    this.activeKey = key;
    this.activeDept = this.departments[key];

    if (window.location.hash !== `#${key}`) {
      history.replaceState(null, '', `#${key}`);
    }

    // Update top tab state
    document.querySelectorAll('.lab-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.dept === key);
    });

    // Update inspector header
    const meta = this.activeDept.meta;
    this.inspectorBadge.textContent = meta.badge;
    this.inspectorTitle.textContent = meta.title;
    this.inspectorDesc.textContent = meta.desc;

    // Toggle 3D viewport vs Audio Stage
    const uses3D = meta.uses3D !== false;
    this.canvasHost.classList.toggle('hidden', !uses3D);
    this.overlayLayer.classList.toggle('hidden', !uses3D);
    this.viewportHud.classList.toggle('hidden', !uses3D);
    this.keyHints.classList.toggle('hidden', !uses3D);
    this.audioStage.classList.toggle('hidden', uses3D);

    this.activeDept.mount();
    this._resize();
  }

  setHudChips(chips) {
    this.viewportHud.innerHTML = chips
      .map(
        (c) => `
        <div class="hud-chip ${c.accent ? `accent-${c.accent}` : ''}">
          ${c.ico ? icon(c.ico, 13) : ''}
          <span class="chip-lbl">${c.label}</span>
          <span class="chip-val">${c.value}</span>
        </div>`
      )
      .join('');
  }

  setKeyHints(hints) {
    this.keyHints.innerHTML = hints
      .map((h) => `<span class="hint-pill"><kbd>${h.key}</kbd><span>${h.label}</span></span>`)
      .join('');
  }

  showToast(msg, icoName = null) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = icoName ? `${icon(icoName, 14)}<span>${msg}</span>` : `<span>${msg}</span>`;
    this.toastBox.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  async copyText(text, label = 'Veri') {
    try {
      await navigator.clipboard.writeText(text);
      this.showToast(`${label} panoya kopyalandı.`, 'copy');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      this.showToast(`${label} panoya kopyalandı.`, 'copy');
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    this._fpsFrames++;
    this._fpsAccum += dt;
    if (this._fpsAccum >= 0.35) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    if (this.activeDept) {
      if (this.activeDept.update) {
        this.activeDept.update(dt, this.elapsed, this.input);
      }
      if (this.activeDept.meta.uses3D !== false && this.activeDept.render) {
        this.activeDept.render(this.renderer);
      }
    }
  }
}

new EscapeLabApp();
