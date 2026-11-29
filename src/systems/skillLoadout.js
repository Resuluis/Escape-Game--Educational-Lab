// Unified Mode-Aware Skill Loadout & Keybind System for Vadi Kaçışı 2035
// Strictly enforces MAX 4 active skill slots per mode (Vehicle vs On-Foot),
// prevents vehicle repair inside vehicle mode, and supports customizable keys (1-5, Shift, Space, letters).

export const MAX_SKILLS_PER_MODE = 4;

const STORAGE_KEY = 'vadi_kacisi_skill_loadout_v2';

export const SKILL_DEFS = {
  // === VEHICLE MODE SKILLS (Araç İçi) ===
  veh_nitro: {
    id: 'veh_nitro',
    mode: 'vehicle',
    label: 'NİTRO',
    fullName: 'Nitro Patlaması',
    desc: 'Basılı tutarak yüksek hız ve ivme patlaması yapar.',
    icon: 'nitro',
    accent: 'sky',
    kind: 'hold',
  },
  veh_drift: {
    id: 'veh_drift',
    mode: 'vehicle',
    label: 'DRİFT',
    fullName: 'El Freni Drift',
    desc: 'Dönerken basılı tutarak keskin viraj drifti yapar.',
    icon: 'drift',
    accent: 'ochre',
    kind: 'hold',
  },
  veh_horn: {
    id: 'veh_horn',
    mode: 'vehicle',
    label: 'KORNA',
    fullName: 'Korna / Siren',
    desc: 'Korna çalar; çakar takılıysa acil siren verir.',
    icon: 'horn',
    accent: 'teal',
    kind: 'press',
  },
  veh_battery: {
    id: 'veh_battery',
    mode: 'vehicle',
    label: 'ENERJİ',
    fullName: 'Enerji Hücresi',
    desc: '1 Enerji Hücresi ile araç bataryasını +%45 şarj eder.',
    icon: 'battery',
    accent: 'teal',
    kind: 'press',
  },
  veh_medkit: {
    id: 'veh_medkit',
    mode: 'vehicle',
    label: 'MEDKİT',
    fullName: 'İlk Yardım (Kabin)',
    desc: '1 Medkit ile araç içinde +45 can ve stamina yeniler.',
    icon: 'medkit',
    accent: 'pine',
    kind: 'press',
  },
  veh_wipers: {
    id: 'veh_wipers',
    mode: 'vehicle',
    label: 'SİLECEK',
    fullName: 'Ön Cam Sileceği',
    desc: 'Ön cam sileceklerini açar veya kapatır.',
    icon: 'wiper',
    accent: 'slate',
    kind: 'press',
  },

  // === ON-FOOT MODE SKILLS (Yaya / Araç Dışı) ===
  foot_dash: {
    id: 'foot_dash',
    mode: 'foot',
    label: 'KAÇINMA',
    fullName: 'Hızlı Kaçınma (Dash)',
    desc: 'Stamina harcayarak kısa süreli dokunulmaz atılma yapar.',
    icon: 'dash',
    accent: 'teal',
    kind: 'press',
  },
  foot_bottle: {
    id: 'foot_bottle',
    mode: 'foot',
    label: 'ŞİŞE',
    fullName: 'Şişe Fırlat',
    desc: 'Zombilerin dikkatini dağıtır; doğrudan isabette sersemletir.',
    icon: 'bottle',
    accent: 'sky',
    kind: 'press',
  },
  foot_medkit: {
    id: 'foot_medkit',
    mode: 'foot',
    label: 'MEDKİT',
    fullName: 'İlk Yardım Kiti',
    desc: '1 Medkit ile +45 can ve tam stamina yeniler.',
    icon: 'medkit',
    accent: 'pine',
    kind: 'press',
  },
  foot_special: {
    id: 'foot_special',
    mode: 'foot',
    label: 'ÖZEL ATIŞ',
    fullName: 'Taktik Atış (Eski F)',
    desc: 'Cephane harcamadan nişangâha sersemletici şişe atar (bekleme süreli).',
    icon: 'target',
    accent: 'ochre',
    kind: 'press',
  },
  foot_firering: {
    id: 'foot_firering',
    mode: 'foot',
    label: 'ATEŞ',
    fullName: 'Ateş Çemberi',
    desc: 'Zombilerin giremediği güvenli bir ateş çemberi kurar.',
    icon: 'fire',
    accent: 'alert',
    kind: 'press',
  },
  foot_taunt: {
    id: 'foot_taunt',
    mode: 'foot',
    label: 'TAUNT',
    fullName: 'Dikkat Çek (Taunt)',
    desc: 'Yakındaki zombilerin dikkatini üzerine çeker.',
    icon: 'taunt',
    accent: 'ochre',
    kind: 'press',
  },
  foot_battery: {
    id: 'foot_battery',
    mode: 'foot',
    label: 'ENERJİ',
    fullName: 'Enerji Hücresi',
    desc: 'Aracın yanındayken 1 Enerji Hücresi ile +%45 batarya şarj eder.',
    icon: 'battery',
    accent: 'teal',
    kind: 'press',
  },
};

export const VEHICLE_SKILL_POOL = [
  'veh_nitro',
  'veh_drift',
  'veh_horn',
  'veh_battery',
  'veh_medkit',
  'veh_wipers',
];

export const FOOT_SKILL_POOL = [
  'foot_dash',
  'foot_firering',
  'foot_medkit',
  'foot_special',
  'foot_bottle',
  'foot_taunt',
  'foot_battery',
];

export const DEFAULT_LOADOUT = {
  vehicle: [
    { skillId: 'veh_nitro', key: 'Shift' },
    { skillId: 'veh_drift', key: 'Space' },
    { skillId: 'veh_horn', key: 'Digit1' },
    { skillId: 'veh_battery', key: 'Digit2' },
  ],
  foot: [
    { skillId: 'foot_dash', key: 'Space' },
    { skillId: 'foot_firering', key: 'Digit2' },
    { skillId: 'foot_medkit', key: 'Digit3' },
    { skillId: 'foot_special', key: 'Digit4' },
  ],
};

// Keys strictly reserved for core movement, interaction, vehicle repair, camera, and system menus
const RESERVED_KEY_REASONS = {
  KeyW: 'W hareket tuşudur, yeteneğe atanamaz.',
  KeyA: 'A hareket tuşudur, yeteneğe atanamaz.',
  KeyS: 'S hareket tuşudur, yeteneğe atanamaz.',
  KeyD: 'D hareket tuşudur, yeteneğe atanamaz.',
  ArrowUp: 'Yön tuşları yeteneğe atanamaz.',
  ArrowDown: 'Yön tuşları yeteneğe atanamaz.',
  ArrowLeft: 'Yön tuşları yeteneğe atanamaz.',
  ArrowRight: 'Yön tuşları yeteneğe atanamaz.',
  KeyE: 'E araçtan inme/binme tuşudur, atanamaz.',
  KeyR: 'R araç yanında tamir tuşudur, yeteneğe atanamaz.',
  KeyF: 'F çevre etkileşim tuşudur, atanamaz.',
  KeyC: 'C kamera değiştirme tuşudur, atanamaz.',
  KeyP: 'P oyunu duraklatma tuşudur, atanamaz.',
  KeyM: 'M sesi açma/kapatma tuşudur, atanamaz.',
  Escape: 'ESC menü tuşudur, atanamaz.',
  Enter: 'Enter onay tuşudur, atanamaz.',
  Tab: 'Tab tarayıcı odağını değiştirdiği için atanamaz.',
  ControlLeft: 'Ctrl tarayıcı kısayolları için ayrı tutulur.',
  ControlRight: 'Ctrl tarayıcı kısayolları için ayrı tutulur.',
  MetaLeft: 'Sistem tuşları atanamaz.',
  MetaRight: 'Sistem tuşları atanamaz.',
  AltLeft: 'Alt tuşu atanamaz.',
  AltRight: 'Alt tuşu atanamaz.',
};

const ALLOWED_KEYS = new Set([
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'Shift',
  'Space',
  'KeyQ',
  'KeyT',
  'KeyY',
  'KeyU',
  'KeyG',
  'KeyH',
  'KeyJ',
  'KeyK',
  'KeyL',
  'KeyZ',
  'KeyX',
  'KeyV',
  'KeyB',
  'KeyN',
]);

export function normalizeKeyCode(code) {
  if (!code) return null;
  if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Shift') return 'Shift';
  if (code.startsWith('Numpad') && code.length === 7 && code[6] >= '1' && code[6] <= '9') {
    return `Digit${code[6]}`;
  }
  return code;
}

export function validateBindableKey(rawCode) {
  if (RESERVED_KEY_REASONS[rawCode]) {
    return { ok: false, reason: RESERVED_KEY_REASONS[rawCode] };
  }
  const norm = normalizeKeyCode(rawCode);
  if (!norm || !ALLOWED_KEYS.has(norm)) {
    return {
      ok: false,
      reason: 'Geçersiz tuş. 1–5, Shift, Space veya Q, T, G, H, K, V, X, Z, B kullanabilirsin.',
    };
  }
  return { ok: true, code: norm };
}

export function formatKeyLabel(code) {
  if (!code) return '—';
  const norm = normalizeKeyCode(code);
  if (norm === 'Shift') return 'SHIFT';
  if (norm === 'Space') return 'SPACE';
  if (norm.startsWith('Digit')) return norm.slice(5);
  if (norm.startsWith('Key')) return norm.slice(3);
  return norm.toUpperCase();
}

export function getPoolForMode(mode) {
  return mode === 'vehicle' ? VEHICLE_SKILL_POOL : FOOT_SKILL_POOL;
}

function cloneDefault() {
  return {
    vehicle: DEFAULT_LOADOUT.vehicle.map((s) => ({ ...s })),
    foot: DEFAULT_LOADOUT.foot.map((s) => ({ ...s })),
  };
}

export class SkillLoadoutManager {
  constructor() {
    this.loadout = this._loadFromStorage();
    this._heldKeys = new Set();
    this._heldButtons = new Set();
    this._listeners = new Set();
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    this._saveToStorage();
    this._listeners.forEach((fn) => fn(this.loadout));
  }

  _sanitizeModeSlots(mode, rawSlots) {
    const pool = new Set(getPoolForMode(mode));
    const defaults = DEFAULT_LOADOUT[mode];
    const result = [];
    const usedSkills = new Set();
    const usedKeys = new Set();

    const source = Array.isArray(rawSlots) ? rawSlots.slice(0, MAX_SKILLS_PER_MODE) : [];

    for (let i = 0; i < MAX_SKILLS_PER_MODE; i++) {
      const candidate = source[i] || defaults[i];
      let skillId = candidate && pool.has(candidate.skillId) && !usedSkills.has(candidate.skillId)
        ? candidate.skillId
        : null;
      if (!skillId) {
        skillId = defaults[i].skillId;
        if (usedSkills.has(skillId)) {
          skillId = getPoolForMode(mode).find((id) => !usedSkills.has(id));
        }
      }
      usedSkills.add(skillId);

      const keyCheck = candidate && candidate.key ? validateBindableKey(candidate.key) : { ok: false };
      let key = keyCheck.ok && !usedKeys.has(keyCheck.code) ? keyCheck.code : null;
      if (!key) {
        key = !usedKeys.has(defaults[i].key)
          ? defaults[i].key
          : ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Space', 'Shift', 'KeyQ', 'KeyR'].find(
              (k) => !usedKeys.has(k)
            );
      }
      usedKeys.add(key);

      result.push({ skillId, key });
    }
    return result;
  }

  _loadFromStorage() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefault();
      const parsed = JSON.parse(raw);
      return {
        vehicle: this._sanitizeModeSlots('vehicle', parsed.vehicle),
        foot: this._sanitizeModeSlots('foot', parsed.foot),
      };
    } catch {
      return cloneDefault();
    }
  }

  _saveToStorage() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.loadout));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  getSlots(mode) {
    return this.loadout[mode] || [];
  }

  getSlot(mode, slotIndex) {
    const slots = this.getSlots(mode);
    return slots[slotIndex] || null;
  }

  findSlotByKey(mode, rawCode) {
    const norm = normalizeKeyCode(rawCode);
    if (!norm) return null;
    const slots = this.getSlots(mode);
    for (let i = 0; i < slots.length; i++) {
      if (slots[i].key === norm) {
        return { index: i, ...slots[i], def: SKILL_DEFS[slots[i].skillId] };
      }
    }
    return null;
  }

  findSlotBySkill(mode, skillId) {
    const slots = this.getSlots(mode);
    for (let i = 0; i < slots.length; i++) {
      if (slots[i].skillId === skillId) {
        return { index: i, ...slots[i], def: SKILL_DEFS[slots[i].skillId] };
      }
    }
    return null;
  }

  isSkillEquipped(mode, skillId) {
    return !!this.findSlotBySkill(mode, skillId);
  }

  isKeyBoundInMode(mode, rawCode) {
    return !!this.findSlotByKey(mode, rawCode);
  }

  getSkillKeyLabel(mode, skillId) {
    const slot = this.findSlotBySkill(mode, skillId);
    return slot ? formatKeyLabel(slot.key) : null;
  }

  setSlotSkill(mode, slotIndex, newSkillId) {
    const pool = getPoolForMode(mode);
    if (!pool.includes(newSkillId)) return { ok: false, reason: 'Bu yetenek bu modda kullanılamaz.' };
    const slots = this.getSlots(mode);
    if (slotIndex < 0 || slotIndex >= MAX_SKILLS_PER_MODE) return { ok: false };

    const existingIdx = slots.findIndex((s) => s.skillId === newSkillId);
    if (existingIdx !== -1 && existingIdx !== slotIndex) {
      // Swap skills cleanly between the two slots
      const prevSkill = slots[slotIndex].skillId;
      slots[slotIndex].skillId = newSkillId;
      slots[existingIdx].skillId = prevSkill;
    } else {
      slots[slotIndex].skillId = newSkillId;
    }
    this.clearHeld();
    this._emit();
    return { ok: true };
  }

  setSlotKey(mode, slotIndex, rawCode) {
    const check = validateBindableKey(rawCode);
    if (!check.ok) return check;

    const slots = this.getSlots(mode);
    if (slotIndex < 0 || slotIndex >= MAX_SKILLS_PER_MODE) return { ok: false, reason: 'Geçersiz slot.' };

    const norm = check.code;
    const conflictIdx = slots.findIndex((s, i) => i !== slotIndex && s.key === norm);
    let swappedWith = null;
    if (conflictIdx !== -1) {
      const prevKey = slots[slotIndex].key;
      slots[conflictIdx].key = prevKey;
      swappedWith = SKILL_DEFS[slots[conflictIdx].skillId]?.label || `Slot ${conflictIdx + 1}`;
    }
    slots[slotIndex].key = norm;
    this.clearHeld();
    this._emit();
    return { ok: true, code: norm, label: formatKeyLabel(norm), swappedWith };
  }

  applyNumericPreset(mode) {
    const slots = this.getSlots(mode);
    const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    for (let i = 0; i < slots.length; i++) {
      slots[i].key = keys[i];
    }
    this.clearHeld();
    this._emit();
  }

  applyRecommendedPreset(mode) {
    this.loadout[mode] = DEFAULT_LOADOUT[mode].map((s) => ({ ...s }));
    this.clearHeld();
    this._emit();
  }

  resetAll() {
    this.loadout = cloneDefault();
    this.clearHeld();
    this._emit();
  }

  setKeyHeld(rawCode, pressed) {
    const norm = normalizeKeyCode(rawCode);
    if (!norm) return;
    if (pressed) this._heldKeys.add(norm);
    else this._heldKeys.delete(norm);
  }

  setButtonHeld(mode, slotIndex, pressed) {
    const id = `${mode}:${slotIndex}`;
    if (pressed) this._heldButtons.add(id);
    else this._heldButtons.delete(id);
  }

  clearHeld() {
    this._heldKeys.clear();
    this._heldButtons.clear();
  }

  isSkillHeld(mode, skillId) {
    const slot = this.findSlotBySkill(mode, skillId);
    if (!slot) return false;
    return this._heldKeys.has(slot.key) || this._heldButtons.has(`${mode}:${slot.index}`);
  }
}
