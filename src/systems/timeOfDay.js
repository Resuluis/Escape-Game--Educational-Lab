import * as THREE from 'three';

// Continuous 24-hour Time-of-Day cycle + Level Time Presets
export const TIME_PRESETS = [
  { id: 'dawn',     label: 'ŞAFAK',       t: 0.235 }, // ~05:38
  { id: 'morning',  label: 'SABAH',       t: 0.355 }, // ~08:31
  { id: 'noon',     label: 'ÖĞLEN',       t: 0.540 }, // ~12:58
  { id: 'sunset',   label: 'GÜN BATIMI',  t: 0.760 }, // ~18:14
  { id: 'night',    label: 'GECE',        t: 0.880 }, // ~21:07
  { id: 'midnight', label: 'GECE YARISI', t: 0.020 }, // ~00:29
];

const KEYFRAMES = [
  {
    t: 0.0,
    label: 'GECE YARISI',
    sky: 0x070c16,
    fog: 0x0c1424,
    fogNear: 34,
    fogFar: 145,
    sunColor: 0x6b89bd,
    sunIntensity: 0.36,
    sunElevDeg: 40,
    hemiSky: 0x1e2c4a,
    hemiGround: 0x0d1218,
    hemiIntensity: 0.32,
    darkness: 1.0,
    solarEfficiency: 0.06,
  },
  {
    t: 0.235,
    label: 'ŞAFAK',
    sky: 0x6a799f,
    fog: 0xb69996,
    fogNear: 50,
    fogFar: 185,
    sunColor: 0xffb37c,
    sunIntensity: 0.88,
    sunElevDeg: 13,
    hemiSky: 0x8ea3d2,
    hemiGround: 0x3b482b,
    hemiIntensity: 0.62,
    darkness: 0.46,
    solarEfficiency: 0.45,
  },
  {
    t: 0.355,
    label: 'SABAH',
    sky: 0x9fc2e6,
    fog: 0xb6d0e6,
    fogNear: 68,
    fogFar: 228,
    sunColor: 0xfff5dc,
    sunIntensity: 1.55,
    sunElevDeg: 38,
    hemiSky: 0xd9ecff,
    hemiGround: 0x627a34,
    hemiIntensity: 0.92,
    darkness: 0.04,
    solarEfficiency: 1.0,
  },
  {
    t: 0.54,
    label: 'ÖĞLEN',
    sky: 0x7db8eb,
    fog: 0xb0d3ef,
    fogNear: 76,
    fogFar: 250,
    sunColor: 0xfffbf0,
    sunIntensity: 1.82,
    sunElevDeg: 70,
    hemiSky: 0xeaf5ff,
    hemiGround: 0x748f3c,
    hemiIntensity: 1.05,
    darkness: 0.0,
    solarEfficiency: 1.4,
  },
  {
    t: 0.76,
    label: 'GÜN BATIMI',
    sky: 0xd47b55,
    fog: 0xe09f7a,
    fogNear: 52,
    fogFar: 192,
    sunColor: 0xff9445,
    sunIntensity: 1.26,
    sunElevDeg: 13,
    hemiSky: 0xf0a47a,
    hemiGround: 0x4b3b27,
    hemiIntensity: 0.7,
    darkness: 0.42,
    solarEfficiency: 0.52,
  },
  {
    t: 0.88,
    label: 'GECE',
    sky: 0x132036,
    fog: 0x192944,
    fogNear: 42,
    fogFar: 165,
    sunColor: 0x7fa2db,
    sunIntensity: 0.52,
    sunElevDeg: 30,
    hemiSky: 0x2a3f66,
    hemiGround: 0x121922,
    hemiIntensity: 0.42,
    darkness: 0.86,
    solarEfficiency: 0.1,
  },
  {
    t: 1.0,
    label: 'GECE YARISI',
    sky: 0x070c16,
    fog: 0x0c1424,
    fogNear: 34,
    fogFar: 145,
    sunColor: 0x6b89bd,
    sunIntensity: 0.36,
    sunElevDeg: 40,
    hemiSky: 0x1e2c4a,
    hemiGround: 0x0d1218,
    hemiIntensity: 0.32,
    darkness: 1.0,
    solarEfficiency: 0.06,
  },
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();

export function pickLevelTimeOfDay(level, seed, prevPresetId = null) {
  const lv = Math.max(1, Math.floor(level || 1));
  const pool = TIME_PRESETS.filter((p) => p.id !== prevPresetId);
  const idx = Math.abs((seed >>> 0) + lv * 7) % pool.length;
  return pool[idx];
}

export function formatClockFromTime01(t01) {
  const norm = ((t01 % 1) + 1) % 1;
  const totalMins = Math.floor(norm * 24 * 60);
  const hh = Math.floor(totalMins / 60) % 24;
  const mm = totalMins % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getPhaseLabelFromTime01(t01) {
  const norm = ((t01 % 1) + 1) % 1;
  if (norm < 0.17 || norm >= 0.94) return 'GECE YARISI';
  if (norm < 0.29) return 'ŞAFAK';
  if (norm < 0.46) return 'SABAH';
  if (norm < 0.67) return 'ÖĞLEN';
  if (norm < 0.82) return 'GÜN BATIMI';
  return 'GECE';
}

export class TimeOfDaySystem {
  constructor(initialT = 0.355) {
    this.time01 = ((initialT % 1) + 1) % 1;
    // Full 24h cycle in ~210 seconds (~1 game hour every 8.75s)
    this.cycleRate = 1 / 210;
    this.paused = false;

    this.state = {
      time01: this.time01,
      label: getPhaseLabelFromTime01(this.time01),
      clockStr: formatClockFromTime01(this.time01),
      skyColor: new THREE.Color(),
      fogColor: new THREE.Color(),
      fogNear: 68,
      fogFar: 225,
      sunColor: new THREE.Color(),
      sunIntensity: 1.55,
      sunDirX: 0.5,
      sunDirY: 0.75,
      sunDirZ: 0.4,
      hemiSky: new THREE.Color(),
      hemiGround: new THREE.Color(),
      hemiIntensity: 0.92,
      darkness: 0,
      solarEfficiency: 1.0,
    };
    this.evaluate(this.time01);
  }

  setPreset(presetId) {
    const found = TIME_PRESETS.find((p) => p.id === presetId);
    if (!found) return null;
    this.time01 = found.t;
    this.evaluate(this.time01);
    return found;
  }

  setTime01(t) {
    this.time01 = ((t % 1) + 1) % 1;
    this.evaluate(this.time01);
  }

  update(dt) {
    if (!this.paused) {
      this.time01 = (this.time01 + dt * this.cycleRate) % 1;
    }
    return this.evaluate(this.time01);
  }

  evaluate(t01) {
    const t = ((t01 % 1) + 1) % 1;
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (t >= KEYFRAMES[i].t && t <= KEYFRAMES[i + 1].t) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(0.0001, k1.t - k0.t);
    const rawU = THREE.MathUtils.clamp((t - k0.t) / span, 0, 1);
    const u = rawU * rawU * (3 - 2 * rawU);

    const s = this.state;
    s.time01 = t;
    s.label = getPhaseLabelFromTime01(t);
    const totalMins = Math.floor(t * 24 * 60);
    if (totalMins !== this._lastTotalMins) {
      this._lastTotalMins = totalMins;
      s.clockStr = formatClockFromTime01(t);
    }

    _cA.setHex(k0.sky);
    _cB.setHex(k1.sky);
    s.skyColor.copy(_cA).lerp(_cB, u);

    _cA.setHex(k0.fog);
    _cB.setHex(k1.fog);
    s.fogColor.copy(_cA).lerp(_cB, u);

    _cA.setHex(k0.sunColor);
    _cB.setHex(k1.sunColor);
    s.sunColor.copy(_cA).lerp(_cB, u);

    _cA.setHex(k0.hemiSky);
    _cB.setHex(k1.hemiSky);
    s.hemiSky.copy(_cA).lerp(_cB, u);

    _cA.setHex(k0.hemiGround);
    _cB.setHex(k1.hemiGround);
    s.hemiGround.copy(_cA).lerp(_cB, u);

    s.fogNear = THREE.MathUtils.lerp(k0.fogNear, k1.fogNear, u);
    s.fogFar = THREE.MathUtils.lerp(k0.fogFar, k1.fogFar, u);
    s.sunIntensity = THREE.MathUtils.lerp(k0.sunIntensity, k1.sunIntensity, u);
    s.hemiIntensity = THREE.MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, u);
    s.darkness = THREE.MathUtils.lerp(k0.darkness, k1.darkness, u);
    s.solarEfficiency = THREE.MathUtils.lerp(k0.solarEfficiency, k1.solarEfficiency, u);

    const elevDeg = THREE.MathUtils.lerp(k0.sunElevDeg, k1.sunElevDeg, u);
    const elevRad = THREE.MathUtils.degToRad(elevDeg);
    const azimRad = (t - 0.25) * Math.PI * 2;
    s.sunDirX = Math.cos(elevRad) * Math.cos(azimRad);
    s.sunDirY = Math.max(0.22, Math.sin(elevRad));
    s.sunDirZ = Math.cos(elevRad) * Math.sin(azimRad) * 0.55 + 0.35;

    return s;
  }
}
