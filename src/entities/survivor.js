import * as THREE from 'three';
import { ENCOUNTERS } from '../config.js';
import { getRoadCenterX, getTerrainHeight, getLevelEncounterConfigs } from '../world/terrain.js';
import { createSurvivorMeshParts } from './characterMeshes.js';
import { createEmergencyBackupEncounter, generateRunEncounters } from '../systems/npcGenerator.js';
import {
  createHideoutTree,
  createWoodenCabin,
  createRockCave,
  createWatchtower,
  createSolarShed,
  createCargoDrone,
} from '../world/props.js';
import { disposeObject3D } from '../utils/dispose.js';

export class SurvivorManager {
  constructor(scene, colliders) {
    this.scene = scene;
    this.colliders = colliders || [];
    this.encounters = [];
    this.smokeAnchors = [];
    this.spawnAll(true);
  }

  spawnAll(registerColliders = false) {
    for (let i = 0; i < this.encounters.length; i++) {
      const e = this.encounters[i];
      this.scene.remove(e.group);
      disposeObject3D(e.group);
    }
    this.encounters = [];
    this.smokeAnchors = [];

    const levelEncs = getLevelEncounterConfigs();
    const baseTemplates = levelEncs && levelEncs.length > 0 ? levelEncs.map((ec) => ec.cfg) : ENCOUNTERS;
    const runSpecs = generateRunEncounters(baseTemplates);

    runSpecs.forEach((cfg, idx) => {
      this._buildEncounterEntry(cfg, idx, registerColliders);
    });
  }

  _buildEncounterEntry(cfg, idx, registerColliders = false) {
    const group = new THREE.Group();
    const x = getRoadCenterX(cfg.z) + cfg.sideOffset;
    const y = getTerrainHeight(x, cfg.z);
    // Local +Z of shelter & survivor faces back toward the valley road
    const facingYaw = cfg.sideOffset > 0 ? -Math.PI / 2 : Math.PI / 2;

    group.position.set(x, y, cfg.z);
    group.rotation.y = facingYaw;

    let primary;
    let calloutOffsetY = 3.6;
    let colRadius = 2.4;
    let npcLocalPos = new THREE.Vector3(0, 0, 1.5);

    if (cfg.shelterType === 'tree') {
      const tree = createHideoutTree();
      group.add(tree);

      const drone = createCargoDrone();
      drone.position.set(-2.1, 0, 1.4);
      drone.rotation.y = 0.6;
      group.add(drone);

      primary = createSurvivorMeshParts(cfg.coatColor, cfg.hatColor, 1.0, 'tree_sit', cfg.roleKey, cfg.isInfected, cfg.phenotype);
      npcLocalPos.set(0, 3.18, 1.35);
      primary.group.position.copy(npcLocalPos);
      group.add(primary.group);
      calloutOffsetY = 5.4;
      colRadius = 1.1;
    } else if (cfg.shelterType === 'cabin' || cfg.shelterType === 'barricade_cabin') {
      const isBarricaded = cfg.shelterType === 'barricade_cabin';
      const cabin = createWoodenCabin(isBarricaded);
      group.add(cabin);

      primary = createSurvivorMeshParts(cfg.coatColor, cfg.hatColor, 1.0, 'peek', cfg.roleKey, cfg.isInfected, cfg.phenotype);
      npcLocalPos.set(0.15, 0.24, isBarricaded ? 2.25 : 1.75);
      primary.group.position.copy(npcLocalPos);
      group.add(primary.group);

      const chimneyLocal = new THREE.Vector3(-1.55, 5.65, -1.2);
      group.updateMatrixWorld(true);
      this.smokeAnchors.push(chimneyLocal.applyMatrix4(group.matrixWorld));

      calloutOffsetY = 4.6;
      colRadius = 3.1;
    } else if (cfg.shelterType === 'cave') {
      const cave = createRockCave();
      group.add(cave);

      primary = createSurvivorMeshParts(cfg.coatColor, cfg.hatColor, 0.98, 'crouch', cfg.roleKey, cfg.isInfected, cfg.phenotype);
      npcLocalPos.set(0, 0.02, 0.92);
      primary.group.position.copy(npcLocalPos);
      group.add(primary.group);

      calloutOffsetY = 4.2;
      colRadius = 3.5;
    } else if (cfg.shelterType === 'watchtower') {
      const tower = createWatchtower();
      group.add(tower);

      primary = createSurvivorMeshParts(cfg.coatColor, cfg.hatColor, 1.0, 'peek', cfg.roleKey, cfg.isInfected, cfg.phenotype);
      npcLocalPos.set(0.1, 4.35, 1.18);
      primary.group.position.copy(npcLocalPos);
      group.add(primary.group);
      calloutOffsetY = 6.9;
      colRadius = 2.0;
    } else {
      const shed = createSolarShed();
      group.add(shed);

      primary = createSurvivorMeshParts(cfg.coatColor, cfg.hatColor, 1.0, 'peek', cfg.roleKey, cfg.isInfected, cfg.phenotype);
      npcLocalPos.set(0.18, 0.0, 1.65);
      primary.group.position.copy(npcLocalPos);
      group.add(primary.group);
      calloutOffsetY = 4.1;
      colRadius = 2.6;
    }

    if (registerColliders) {
      this.colliders.push({ x, z: cfg.z, radius: colRadius });
    }

    this.scene.add(group);
    group.updateMatrixWorld(true);

    const npcWorldPos = npcLocalPos.clone().applyMatrix4(group.matrixWorld);
    const dirToRoad = cfg.sideOffset > 0 ? -1 : 1;
    const interactPos = new THREE.Vector3(x + dirToRoad * 3.4, y, cfg.z);

    const entry = {
      cfg,
      index: idx,
      group,
      facingYaw,
      pos: new THREE.Vector3(x, y, cfg.z),
      npcWorldPos,
      interactPos,
      calloutPos: new THREE.Vector3(x, y + calloutOffsetY, cfg.z),
      primary,
      extras: [],
      dogObj: null,
      resolved: false,
      outcome: null,
      askedHints: new Set(),
      askedQuestions: new Set(),
      infectedExposed: false,
      bluffExposed: false,
    };
    this.encounters.push(entry);
    return entry;
  }

  /**
   * Acil Yedek Temiz Kurtulan oluşturur (temiz NPC öldürüldüğünde checkpoint kilitlenmesini önler)
   */
  spawnEmergencyBackupSurvivor(level, z, sideOffset, existingNames = new Set()) {
    const cfg = createEmergencyBackupEncounter(level, z, sideOffset, existingNames);
    return this._buildEncounterEntry(cfg, this.encounters.length, false);
  }

  /**
   * Engelsiz, temiz 1. Kişi yüz yüze kamera kadrajı!
   * Her sığınak tipine özel mesafe ve doğru `camRight` ofseti ile NPC ekranın sol tarafında
   * net ve engelsiz görünürken diyalog paneli sağ tarafta açılır (sıfır üst üste binme!).
   */
  getFirstPersonInspectPose(enc, phase = 'talk') {
    enc.group.updateMatrixWorld(true);
    const headWorld = new THREE.Vector3();
    if (enc.primary && enc.primary.headGroup) {
      enc.primary.headGroup.getWorldPosition(headWorld);
    } else {
      headWorld.copy(enc.npcWorldPos).add(new THREE.Vector3(0, 1.45, 0));
    }

    // Shelter forward (+Z in local space) pointing out toward the road
    const fwd = new THREE.Vector3(Math.sin(enc.facingYaw), 0, Math.cos(enc.facingYaw)).normalize();
    // Right-handed Three.js: camera looks along -fwd, so screen-RIGHT = (-fwd) x up = (fwd.z, 0, -fwd.x)
    const camRight = new THREE.Vector3(fwd.z, 0, -fwd.x).normalize();

    const sType = enc.cfg.shelterType;
    const baseDist =
      sType === 'barricade_cabin'
        ? 1.78
        : sType === 'cabin'
          ? 1.88
          : sType === 'cave'
            ? 1.95
            : sType === 'tree'
              ? 2.02
              : sType === 'watchtower'
                ? 1.92
                : 1.92;
    const isDecide = phase === 'decide';
    const dist = isDecide ? baseDist * 1.03 : baseDist * 0.96;
    const eyeLift = (sType === 'cave' ? 0.1 : sType === 'barricade_cabin' ? 0.08 : 0.02) + (isDecide ? 0.02 : 0.04);

    // Konuşma anı: NPC ortada temiz portre (alt diyalog çubuğunun üstünde).
    // Karar anı: Kamera hafif sağa kayar, NPC sol üçte birde kalır, sağda karar çekmecesi açılır.
    const eye = headWorld
      .clone()
      .addScaledVector(fwd, dist)
      .add(new THREE.Vector3(0, eyeLift, 0));
    const look = headWorld
      .clone()
      .addScaledVector(camRight, isDecide ? 0.56 : 0.0)
      .add(new THREE.Vector3(0, isDecide ? -0.09 : -0.22, 0));
    return { eye, look };
  }

  resolveEncounter(enc, hideFigure = true, outcome = 'rescued') {
    enc.resolved = true;
    enc.outcome = outcome;
    if (hideFigure && enc.primary) {
      enc.primary.group.visible = false;
    }
  }

  update(dt, time, focusPos = null, zombies = null, activeInspectEnc = null) {
    for (const enc of this.encounters) {
      if (enc.resolved) continue;

      const isInspecting = activeInspectEnc === enc;
      if (!isInspecting && focusPos && Math.abs(focusPos.z - enc.pos.z) > 105) continue;
      let playerNear = isInspecting;
      let targetHeadYaw = Math.sin(time * 1.4 + enc.index) * 0.24;

      if (isInspecting) {
        // Face straight toward the inspecting player camera!
        targetHeadYaw = enc.cfg.isInfected ? Math.sin(time * 13) * 0.09 : Math.sin(time * 2.2) * 0.06;
      } else if (focusPos) {
        const dx = focusPos.x - enc.pos.x;
        const dz = focusPos.z - enc.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 52) {
          playerNear = true;
          const worldAngle = Math.atan2(dx, dz);
          let relYaw = worldAngle - enc.facingYaw;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          targetHeadYaw = THREE.MathUtils.clamp(relYaw, -0.78, 0.78);
        }
      }

      let threatClose = false;
      if (zombies && playerNear && !isInspecting) {
        for (let i = 0; i < zombies.length; i++) {
          const z = zombies[i];
          if (z.state === 'dead' || z.state === 'ko') continue;
          const dSq = (z.pos.x - enc.pos.x) ** 2 + (z.pos.z - enc.pos.z) ** 2;
          if (dSq < 64) {
            threatClose = true;
            break;
          }
        }
      }

      if (isInspecting) {
        // Lower both arms naturally during 1st-person conversation so nothing crosses the face!
        enc.primary.armR.rotation.z = THREE.MathUtils.lerp(
          enc.primary.armR.rotation.z,
          0.16 + Math.sin(time * 2.2) * 0.04,
          Math.min(1, dt * 8)
        );
        enc.primary.armL.rotation.z = THREE.MathUtils.lerp(enc.primary.armL.rotation.z, -0.16, Math.min(1, dt * 8));
        if (enc.primary.headGroup) {
          const twitch = enc.cfg.isInfected && Math.sin(time * 7.5 + enc.index) > 0.8 ? 0.14 : 0;
          enc.primary.headGroup.rotation.y = THREE.MathUtils.lerp(
            enc.primary.headGroup.rotation.y,
            targetHeadYaw + twitch,
            Math.min(1, dt * 10)
          );
          enc.primary.headGroup.rotation.x = Math.sin(time * 3.2) * 0.03 + (enc.cfg.isInfected ? 0.06 : 0);
        }
      } else {
        const waveSpeed = playerNear ? (threatClose ? 11.2 : 8.5) : 5.4;
        const waveAmp = playerNear ? 0.5 : 0.28;
        const wave = Math.sin(time * waveSpeed + enc.index) * waveAmp;
        enc.primary.armR.rotation.z = 2.55 + wave;

        if (enc.primary.headGroup) {
          enc.primary.headGroup.rotation.y = THREE.MathUtils.lerp(
            enc.primary.headGroup.rotation.y,
            targetHeadYaw + (threatClose ? Math.sin(time * 9) * 0.14 : 0),
            Math.min(1, dt * 6)
          );
          enc.primary.headGroup.rotation.x = playerNear ? 0.06 + Math.sin(time * 5.5) * 0.04 : 0;
        }
      }
    }
  }

  findNearbyEncounter(pos, radius = 13.5) {
    for (const enc of this.encounters) {
      if (enc.resolved) continue;
      const d = Math.hypot(pos.x - enc.interactPos.x, pos.z - enc.interactPos.z);
      if (d < radius) return enc;
    }
    return null;
  }

  dispose() {
    for (let i = 0; i < this.encounters.length; i++) {
      const e = this.encounters[i];
      if (e.group) {
        this.scene.remove(e.group);
        disposeObject3D(e.group);
      }
    }
    this.encounters = [];
    this.smokeAnchors = [];
  }
}
