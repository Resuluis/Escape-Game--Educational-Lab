import { VEHICLE_MODELS, VEHICLE_UPGRADES } from '../config.js';
import {
  BASE_STAGES,
  LEVELS,
  addMaterials,
  canAfford,
  createEmptyMaterials,
  getLevelStatus,
  getNextBaseStage,
  getUpgradeStatus,
  getVehicleUnlockStatus,
  subtractMaterials,
} from '../data/progressionCatalog.js';

const STORAGE_KEY = 'vadi_kacisi_save_v1';

const DEFAULT_STARTER_MATERIALS = {
  scrap: 2,
  metal: 0,
  parts: 0,
  fuel: 1,
};

function createDefaultUpgradeMap() {
  const map = {};
  for (const u of VEHICLE_UPGRADES) {
    map[u.id] = false;
  }
  return map;
}

export function createDefaultSaveState() {
  return {
    version: 1,
    difficulty: 'normal',
    graphicsQuality: 'medium',
    baseUnlocked: false,
    baseLevel: 1,
    materials: createEmptyMaterials(DEFAULT_STARTER_MATERIALS),
    unlockedVehicles: ['pickup'],
    unlockedUpgrades: [],
    selectedModelId: 'pickup',
    selectedUpgrades: createDefaultUpgradeMap(),
    selectedPaintHex: VEHICLE_MODELS[0]?.defaultColor ?? 0xd97925,
    completedLevels: [],
    selectedLevelId: LEVELS[0]?.id ?? 'level_1',
    rescuedRoster: [],
    lastRun: null,
    stats: {
      totalRuns: 0,
      totalExtractions: 0,
      totalCompletions: 0,
      totalRescued: 0,
      bestReputation: 50,
    },
  };
}

function sanitizeSaveState(raw) {
  const base = createDefaultSaveState();
  if (!raw || typeof raw !== 'object') return base;

  const maxBaseLv = BASE_STAGES.length;
  if (['easy', 'normal', 'hard'].includes(raw.difficulty)) {
    base.difficulty = raw.difficulty;
  }
  if (['low', 'medium', 'high'].includes(raw.graphicsQuality)) {
    base.graphicsQuality = raw.graphicsQuality;
  }
  base.baseLevel = Math.min(maxBaseLv, Math.max(1, Math.floor(Number(raw.baseLevel) || 1)));
  base.materials = createEmptyMaterials(raw.materials || DEFAULT_STARTER_MATERIALS);

  const validVehicles = new Set(VEHICLE_MODELS.map((v) => v.id));
  const unlockedVeh = new Set(['pickup']);
  if (Array.isArray(raw.unlockedVehicles)) {
    raw.unlockedVehicles.forEach((id) => {
      if (validVehicles.has(id)) unlockedVeh.add(id);
    });
  }
  base.unlockedVehicles = Array.from(unlockedVeh);

  const validUpgrades = new Set(VEHICLE_UPGRADES.map((u) => u.id));
  const unlockedUps = new Set();
  if (Array.isArray(raw.unlockedUpgrades)) {
    raw.unlockedUpgrades.forEach((id) => {
      if (validUpgrades.has(id)) unlockedUps.add(id);
    });
  }
  base.unlockedUpgrades = Array.from(unlockedUps);

  base.selectedModelId = unlockedVeh.has(raw.selectedModelId) ? raw.selectedModelId : 'pickup';

  const upMap = createDefaultUpgradeMap();
  if (raw.selectedUpgrades && typeof raw.selectedUpgrades === 'object') {
    for (const id of validUpgrades) {
      upMap[id] = Boolean(raw.selectedUpgrades[id]) && unlockedUps.has(id);
    }
  }
  base.selectedUpgrades = upMap;

  if (Number.isFinite(raw.selectedPaintHex)) {
    base.selectedPaintHex = Number(raw.selectedPaintHex);
  }

  const validLevels = new Set(LEVELS.map((l) => l.id));
  if (Array.isArray(raw.completedLevels)) {
    base.completedLevels = Array.from(new Set(raw.completedLevels.filter((id) => validLevels.has(id))));
  }

  // Base is discovered & unlocked at the end of Level 1 (preserve explicit flag or derive from Level 1 completion)
  if (typeof raw.baseUnlocked === 'boolean') {
    base.baseUnlocked = raw.baseUnlocked || base.completedLevels.includes('level_1');
  } else {
    base.baseUnlocked = base.completedLevels.includes('level_1');
  }

  if (validLevels.has(raw.selectedLevelId) && getLevelStatus(raw.selectedLevelId, base).unlocked) {
    base.selectedLevelId = raw.selectedLevelId;
  } else {
    base.selectedLevelId = LEVELS[0]?.id ?? 'level_1';
  }

  if (Array.isArray(raw.rescuedRoster)) {
    base.rescuedRoster = raw.rescuedRoster.filter((n) => typeof n === 'string' && n.trim().length > 0).slice(0, 60);
  }

  if (raw.lastRun && typeof raw.lastRun === 'object') {
    const lr = raw.lastRun;
    base.lastRun = {
      levelId: validLevels.has(lr.levelId) ? lr.levelId : base.selectedLevelId,
      levelName: typeof lr.levelName === 'string' ? lr.levelName : '',
      outcome: ['completed', 'extracted', 'failed'].includes(lr.outcome) ? lr.outcome : 'failed',
      rescuedCount: Math.max(0, Math.floor(Number(lr.rescuedCount) || 0)),
      rescuedNames: Array.isArray(lr.rescuedNames)
        ? lr.rescuedNames.filter((n) => typeof n === 'string' && n.trim().length > 0).slice(0, 20)
        : [],
      bankedMaterials: createEmptyMaterials(lr.bankedMaterials),
      reputation: Math.max(0, Math.floor(Number(lr.reputation) || 50)),
      runTimeSec: Math.max(0, Math.floor(Number(lr.runTimeSec) || 0)),
    };
  }

  if (raw.stats && typeof raw.stats === 'object') {
    base.stats = {
      totalRuns: Math.max(0, Math.floor(Number(raw.stats.totalRuns) || 0)),
      totalExtractions: Math.max(0, Math.floor(Number(raw.stats.totalExtractions) || 0)),
      totalCompletions: Math.max(0, Math.floor(Number(raw.stats.totalCompletions) || 0)),
      totalRescued: Math.max(0, Math.floor(Number(raw.stats.totalRescued) || 0)),
      bestReputation: Math.max(0, Math.floor(Number(raw.stats.bestReputation) || 50)),
    };
  }

  return base;
}

export class SaveManager {
  constructor() {
    this.state = this.load();
  }

  load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createDefaultSaveState();
        this.save(fresh);
        return fresh;
      }
      return sanitizeSaveState(JSON.parse(raw));
    } catch {
      return createDefaultSaveState();
    }
  }

  save(nextState = this.state) {
    this.state = sanitizeSaveState(nextState);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota / private mode failures gracefully
    }
    return this.state;
  }

  reset() {
    const fresh = createDefaultSaveState();
    return this.save(fresh);
  }

  upgradeBase() {
    const nextStage = getNextBaseStage(this.state.baseLevel);
    if (!nextStage) return { ok: false, reason: 'max_level' };
    if (!canAfford(this.state.materials, nextStage.upgradeCost)) {
      return { ok: false, reason: 'insufficient_materials' };
    }
    this.state.materials = subtractMaterials(this.state.materials, nextStage.upgradeCost);
    this.state.baseLevel = nextStage.level;
    this.save();
    return { ok: true, stage: nextStage };
  }

  unlockVehicle(modelId) {
    const status = getVehicleUnlockStatus(modelId, this.state);
    if (status.unlocked) return { ok: false, reason: 'already_unlocked' };
    if (!status.minBaseMet) return { ok: false, reason: 'base_level_low', required: status.rule.minBaseLevel };
    if (status.missingLevels.length > 0) return { ok: false, reason: 'missing_levels', missing: status.missingLevels };
    if (!status.affordable) return { ok: false, reason: 'insufficient_materials' };

    this.state.materials = subtractMaterials(this.state.materials, status.rule.cost);
    if (!this.state.unlockedVehicles.includes(modelId)) {
      this.state.unlockedVehicles.push(modelId);
    }
    this.state.selectedModelId = modelId;
    const spec = VEHICLE_MODELS.find((m) => m.id === modelId);
    if (spec) this.state.selectedPaintHex = spec.defaultColor;
    this.save();
    return { ok: true, modelId };
  }

  selectVehicle(modelId) {
    const status = getVehicleUnlockStatus(modelId, this.state);
    if (!status.unlocked) return { ok: false, reason: 'locked', status };
    this.state.selectedModelId = modelId;
    const spec = VEHICLE_MODELS.find((m) => m.id === modelId);
    if (spec) this.state.selectedPaintHex = spec.defaultColor;
    this.save();
    return { ok: true };
  }

  craftUpgrade(upgradeId) {
    const status = getUpgradeStatus(upgradeId, this.state);
    if (status.unlocked) return { ok: false, reason: 'already_unlocked' };
    if (!status.minBaseMet) return { ok: false, reason: 'base_level_low', required: status.rule.minBaseLevel };
    if (!status.affordable) return { ok: false, reason: 'insufficient_materials' };

    this.state.materials = subtractMaterials(this.state.materials, status.rule.cost);
    if (!this.state.unlockedUpgrades.includes(upgradeId)) {
      this.state.unlockedUpgrades.push(upgradeId);
    }
    this.state.selectedUpgrades[upgradeId] = true;
    this.save();
    return { ok: true, upgradeId };
  }

  toggleUpgrade(upgradeId) {
    const status = getUpgradeStatus(upgradeId, this.state);
    if (!status.unlocked) return { ok: false, reason: 'locked', status };
    this.state.selectedUpgrades[upgradeId] = !this.state.selectedUpgrades[upgradeId];
    this.save();
    return { ok: true, active: this.state.selectedUpgrades[upgradeId] };
  }

  setPaintColor(hex) {
    this.state.selectedPaintHex = hex;
    this.save();
  }

  setDifficulty(id) {
    if (!['easy', 'normal', 'hard'].includes(id)) return false;
    this.state.difficulty = id;
    this.save();
    return true;
  }

  setGraphicsQuality(q) {
    if (!['low', 'medium', 'high'].includes(q)) return false;
    this.state.graphicsQuality = q;
    this.save();
    return true;
  }

  selectLevel(levelId) {
    const status = getLevelStatus(levelId, this.state);
    if (!status.unlocked) return { ok: false, reason: 'locked', status };
    this.state.selectedLevelId = levelId;
    this.save();
    return { ok: true };
  }

  commitRunOutcome({
    levelId,
    levelName = '',
    outcome,
    runLoot = {},
    completionReward = {},
    rescuedCount = 0,
    rescuedNames = [],
    reputation = 50,
    runTimeSec = 0,
  }) {
    this.state.stats.totalRuns += 1;

    let banked = createEmptyMaterials();
    let bonusReward = createEmptyMaterials();
    let newlyUnlockedBase = false;
    const cleanNames = Array.isArray(rescuedNames)
      ? rescuedNames.filter((n) => typeof n === 'string' && n.trim().length > 0)
      : [];

    if (outcome === 'completed') {
      const isFirstClear = !this.state.completedLevels.includes(levelId);
      if (isFirstClear) {
        this.state.completedLevels.push(levelId);
      }
      if (levelId === 'level_1' && !this.state.baseUnlocked) {
        this.state.baseUnlocked = true;
        newlyUnlockedBase = true;
      }
      bonusReward = createEmptyMaterials(completionReward);
      const totalGain = addMaterials(runLoot, bonusReward);
      this.state.materials = addMaterials(this.state.materials, totalGain);
      banked = totalGain;
      this.state.stats.totalCompletions += 1;
      this.state.stats.totalRescued += rescuedCount;
      this.state.stats.bestReputation = Math.max(this.state.stats.bestReputation, reputation);
      this.state.rescuedRoster = Array.from(new Set([...(this.state.rescuedRoster || []), ...cleanNames]));
      this.state.lastRun = {
        levelId,
        levelName,
        outcome,
        rescuedCount,
        rescuedNames: cleanNames,
        bankedMaterials: banked,
        reputation,
        runTimeSec: Math.round(runTimeSec),
      };
    } else if (outcome === 'extracted') {
      banked = createEmptyMaterials(runLoot);
      this.state.materials = addMaterials(this.state.materials, banked);
      this.state.stats.totalExtractions += 1;
      this.state.stats.totalRescued += rescuedCount;
      this.state.stats.bestReputation = Math.max(this.state.stats.bestReputation, reputation);
      this.state.rescuedRoster = Array.from(new Set([...(this.state.rescuedRoster || []), ...cleanNames]));
      this.state.lastRun = {
        levelId,
        levelName,
        outcome,
        rescuedCount,
        rescuedNames: cleanNames,
        bankedMaterials: banked,
        reputation,
        runTimeSec: Math.round(runTimeSec),
      };
    } else {
      // Failed/defeated mid-run: unextracted cargo is lost, previously banked Base stash remains intact
      banked = createEmptyMaterials();
      this.state.lastRun = {
        levelId,
        levelName,
        outcome: 'failed',
        rescuedCount: 0,
        rescuedNames: [],
        bankedMaterials: banked,
        reputation,
        runTimeSec: Math.round(runTimeSec),
      };
    }

    this.save();
    return { banked, bonusReward, newlyUnlockedBase, state: this.state };
  }
}
