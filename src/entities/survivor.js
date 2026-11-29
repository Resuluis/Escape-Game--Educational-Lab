import * as THREE from 'three';
import { ENCOUNTERS } from '../config.js';
import { getRoadCenterX, getTerrainHeight, getLevelEncounterConfigs } from '../world/terrain.js';
import { createStylizedDogMesh, createSurvivorMeshParts } from './characterMeshes.js';
import {
  createHideoutTree,
  createWoodenCabin,
  createRockCave,
  createWatchtower,
  createSolarShed,
  createCargoDrone,
} from '../world/props.js';

function createSurvivorFigure(coatColor, hatColor, scale = 1, pose = 'peek') {
  return createSurvivorMeshParts(coatColor, hatColor, scale, pose);
}

function createCartoonDog() {
  return createStylizedDogMesh();
}

export class SurvivorManager {
  constructor(scene, colliders) {
    this.scene = scene;
    this.colliders = colliders || [];
    this.encounters = [];
    this.smokeAnchors = []; // Chimney / flare smoke world positions!
    this.spawnAll(true);
  }

  spawnAll(registerColliders = false) {
    this.encounters.forEach((e) => this.scene.remove(e.group));
    this.encounters = [];
    this.smokeAnchors = [];

    const levelEncs = getLevelEncounterConfigs();
    const sourceList = levelEncs && levelEncs.length > 0
      ? levelEncs.map((ec) => ec.cfg)
      : ENCOUNTERS;

    sourceList.forEach((cfg, idx) => {
      const group = new THREE.Group();
      const x = getRoadCenterX(cfg.z) + cfg.sideOffset;
      const y = getTerrainHeight(x, cfg.z);
      const facingYaw = cfg.sideOffset > 0 ? -Math.PI / 2 : Math.PI / 2;

      group.position.set(x, y, cfg.z);
      group.rotation.y = facingYaw;

      let primary;
      const extras = [];
      let dogObj = null;
      let calloutOffsetY = 3.6;
      let colRadius = 2.4;

      if (cfg.shelterType === 'tree') {
        // Kerem climbed high onto a branch of a sturdy oak tree!
        const tree = createHideoutTree();
        group.add(tree);

        // Downed cargo drone crashed near the roots
        const drone = createCargoDrone();
        drone.position.set(-2.1, 0, 1.4);
        drone.rotation.y = 0.6;
        group.add(drone);

        primary = createSurvivorFigure(cfg.coatColor, cfg.hatColor, 1.0, 'tree_sit');
        primary.group.position.set(0, 3.18, 1.35);
        group.add(primary.group);
        calloutOffsetY = 5.4;
        colRadius = 1.1;
      } else if (cfg.shelterType === 'cabin' || cfg.shelterType === 'barricade_cabin') {
        // Sheltered inside a barricaded wooden forest cabin, peeking out doorway/behind logs!
        const isBarricaded = cfg.shelterType === 'barricade_cabin';
        const cabin = createWoodenCabin(isBarricaded);
        group.add(cabin);

        primary = createSurvivorFigure(cfg.coatColor, cfg.hatColor, 1.0, 'peek');
        primary.group.position.set(0.15, 0.24, isBarricaded ? 2.25 : 1.75);
        group.add(primary.group);

        if (cfg.id === 'ranger-hasan') {
          dogObj = createCartoonDog();
          dogObj.dog.position.set(-0.75, 0.24, 2.38);
          group.add(dogObj.dog);
        }

        // Gentle warm woodsmoke rising from cabin chimney (natural visual cue from afar!)
        const chimneyLocal = new THREE.Vector3(-1.55, 5.65, -1.2);
        group.updateMatrixWorld(true);
        this.smokeAnchors.push(chimneyLocal.applyMatrix4(group.matrixWorld));

        calloutOffsetY = 4.6;
        colRadius = 3.1;
      } else if (cfg.shelterType === 'cave') {
        // Crouched deep inside a rocky hillside cave mouth calling out!
        const cave = createRockCave();
        group.add(cave);

        primary = createSurvivorFigure(cfg.coatColor, cfg.hatColor, 0.98, 'crouch');
        primary.group.position.set(-0.48, 0.02, 0.52);
        group.add(primary.group);

        const second = createSurvivorFigure(0x8b5cf6, 0x38bdf8, 0.94, 'crouch');
        second.group.position.set(0.55, 0.02, 0.35);
        group.add(second.group);
        extras.push(second);

        calloutOffsetY = 4.2;
        colRadius = 3.5;
      } else if (cfg.shelterType === 'watchtower') {
        // Stranded high up on a wooden ranger fire watchtower waving over the rail!
        const tower = createWatchtower();
        group.add(tower);

        primary = createSurvivorFigure(cfg.coatColor, cfg.hatColor, 1.0, 'peek');
        primary.group.position.set(0.1, 4.35, 1.12);
        group.add(primary.group);
        calloutOffsetY = 6.9;
        colRadius = 2.0;
      } else {
        // Solar relay maintenance shed with barricaded supply crates!
        const shed = createSolarShed();
        group.add(shed);

        primary = createSurvivorFigure(cfg.coatColor, cfg.hatColor, 1.0, 'peek');
        primary.group.position.set(0.18, 0.0, 1.55);
        group.add(primary.group);
        calloutOffsetY = 4.1;
        colRadius = 2.6;
      }

      if (registerColliders) {
        this.colliders.push({ x, z: cfg.z, radius: colRadius });
      }

      this.scene.add(group);

      // Interaction trigger point slightly in front of the shelter (toward road side)
      const dirToRoad = cfg.sideOffset > 0 ? -1 : 1;
      const interactPos = new THREE.Vector3(x + dirToRoad * 3.2, y, cfg.z);

      this.encounters.push({
        cfg,
        index: idx,
        group,
        pos: new THREE.Vector3(x, y, cfg.z),
        interactPos,
        calloutPos: new THREE.Vector3(x, y + calloutOffsetY, cfg.z),
        primary,
        extras,
        dogObj,
        resolved: false,
        outcome: null,
      });
    });
  }

  resolveEncounter(enc, rescued) {
    enc.resolved = true;
    enc.outcome = rescued ? 'rescued' : 'passed';
    if (rescued) {
      // They left their hiding spot and hopped into your pickup!
      enc.primary.group.visible = false;
      enc.extras.forEach((ex) => (ex.group.visible = false));
      if (enc.dogObj) enc.dogObj.dog.visible = false;
    }
  }

  update(dt, time) {
    for (const enc of this.encounters) {
      if (enc.resolved) continue;
      // Urgent waving from inside cover / tree branch / tower rail
      const wave = Math.sin(time * 7.8 + enc.index) * 0.45;
      enc.primary.armR.rotation.z = 2.55 + wave;
      enc.extras.forEach((ex) => {
        ex.armR.rotation.z = 2.55 - wave;
      });
      if (enc.dogObj) {
        enc.dogObj.tail.rotation.z = Math.sin(time * 14) * 0.55;
      }
    }
  }

  findNearbyEncounter(pos, radius = 12.5) {
    for (const enc of this.encounters) {
      if (enc.resolved) continue;
      const d = Math.hypot(pos.x - enc.interactPos.x, pos.z - enc.interactPos.z);
      if (d < radius) return enc;
    }
    return null;
  }
}
