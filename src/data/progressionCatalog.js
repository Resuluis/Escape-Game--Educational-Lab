import MATERIALS_DATA from './materials.json' with { type: 'json' };
import BASE_STAGES_DATA from './baseStages.json' with { type: 'json' };
import VEHICLES_PROGRESSION_DATA from './vehiclesProgression.json' with { type: 'json' };
import LEVELS_DATA from './levels.json' with { type: 'json' };

export const MATERIAL_DEFS = MATERIALS_DATA;
export const MATERIAL_IDS = MATERIAL_DEFS.map((m) => m.id);
export const BASE_STAGES = BASE_STAGES_DATA;
export const VEHICLE_PROGRESSION = VEHICLES_PROGRESSION_DATA.vehicles;
export const UPGRADE_PROGRESSION = VEHICLES_PROGRESSION_DATA.upgrades;
export const LEVELS = LEVELS_DATA;

export function createEmptyMaterials(initial = {}) {
  const out = {};
  for (const id of MATERIAL_IDS) {
    out[id] = Math.max(0, Math.floor(Number(initial[id]) || 0));
  }
  return out;
}

export function canAfford(stash, cost) {
  if (!cost) return true;
  for (const id of MATERIAL_IDS) {
    const need = Number(cost[id]) || 0;
    if ((Number(stash?.[id]) || 0) < need) return false;
  }
  return true;
}

export function subtractMaterials(stash, cost) {
  const next = createEmptyMaterials(stash);
  if (!cost) return next;
  for (const id of MATERIAL_IDS) {
    next[id] = Math.max(0, next[id] - (Number(cost[id]) || 0));
  }
  return next;
}

export function addMaterials(stash, delta) {
  const next = createEmptyMaterials(stash);
  if (!delta) return next;
  for (const id of MATERIAL_IDS) {
    next[id] = Math.max(0, next[id] + Math.floor(Number(delta[id]) || 0));
  }
  return next;
}

export function getMaterialDef(id) {
  return MATERIAL_DEFS.find((m) => m.id === id) || MATERIAL_DEFS[0];
}

export function getBaseStage(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  return BASE_STAGES.find((s) => s.level === lv) || BASE_STAGES[0];
}

export function getNextBaseStage(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  return BASE_STAGES.find((s) => s.level === lv + 1) || null;
}

export function getLevelConfig(levelId) {
  return LEVELS.find((l) => l.id === levelId) || LEVELS[0];
}

export function getLevelStatus(levelId, saveState) {
  const cfg = getLevelConfig(levelId);
  const completedSet = new Set(saveState?.completedLevels || []);
  const completed = completedSet.has(cfg.id);
  const baseLevel = Number(saveState?.baseLevel) || 1;
  const minBaseMet = baseLevel >= (cfg.minBaseLevel || 1);
  const missingLevels = (cfg.requiredCompletedLevels || []).filter((reqId) => !completedSet.has(reqId));
  const unlocked = Boolean(cfg.unlockedByDefault) || (minBaseMet && missingLevels.length === 0);

  return {
    config: cfg,
    unlocked,
    completed,
    minBaseMet,
    missingLevels,
  };
}

export function getVehicleRule(modelId) {
  return (
    VEHICLE_PROGRESSION[modelId] || {
      unlockedByDefault: false,
      minBaseLevel: 1,
      requiredCompletedLevels: [],
      cost: {},
      unlockHint: '',
    }
  );
}

export function getVehicleUnlockStatus(modelId, saveState) {
  const rule = getVehicleRule(modelId);
  const unlockedSet = new Set(saveState?.unlockedVehicles || []);
  const unlocked = Boolean(rule.unlockedByDefault) || unlockedSet.has(modelId);
  const baseLevel = Number(saveState?.baseLevel) || 1;
  const completedSet = new Set(saveState?.completedLevels || []);
  const minBaseMet = baseLevel >= (rule.minBaseLevel || 1);
  const missingLevels = (rule.requiredCompletedLevels || []).filter((id) => !completedSet.has(id));
  const affordable = canAfford(saveState?.materials, rule.cost);
  const canUnlock = !unlocked && minBaseMet && missingLevels.length === 0 && affordable;

  return {
    rule,
    unlocked,
    minBaseMet,
    missingLevels,
    affordable,
    canUnlock,
  };
}

export function getUpgradeRule(upgradeId) {
  return (
    UPGRADE_PROGRESSION[upgradeId] || {
      minBaseLevel: 1,
      cost: {},
    }
  );
}

export function getUpgradeStatus(upgradeId, saveState) {
  const rule = getUpgradeRule(upgradeId);
  const unlockedSet = new Set(saveState?.unlockedUpgrades || []);
  const unlocked = unlockedSet.has(upgradeId);
  const baseLevel = Number(saveState?.baseLevel) || 1;
  const minBaseMet = baseLevel >= (rule.minBaseLevel || 1);
  const affordable = canAfford(saveState?.materials, rule.cost);
  const canCraft = !unlocked && minBaseMet && affordable;

  return {
    rule,
    unlocked,
    minBaseMet,
    affordable,
    canCraft,
  };
}
