import * as THREE from 'three';
import { ENCOUNTERS } from '../config.js';
import { getRoadCenterX, getTerrainHeight } from '../world/terrain.js';
import {
  createHideoutTree,
  createWoodenCabin,
  createRockCave,
  createWatchtower,
  createSolarShed,
  createCargoDrone,
} from '../world/props.js';

function createSurvivorFigure(coatColor, hatColor, scale = 1, pose = 'peek') {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.72, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7c59f, roughness: 0.8, flatShading: true });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.75, flatShading: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.24), pantsMat);
  legL.position.set(-0.14, 0.31, 0);
  const legR = legL.clone();
  legR.position.x = 0.14;

  // Seated/crouched poses look super natural on tree branches or inside caves!
  if (pose === 'tree_sit') {
    legL.rotation.x = -1.25;
    legL.position.set(-0.14, 0.42, 0.22);
    legR.rotation.x = -1.25;
    legR.position.set(0.14, 0.42, 0.22);
  } else if (pose === 'crouch') {
    legL.scale.y = 0.72;
    legL.position.y = 0.22;
    legR.scale.y = 0.72;
    legR.position.y = 0.22;
  }

  const torsoY = pose === 'crouch' ? 0.78 : 0.96;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.36), coatMat);
  torso.position.y = torsoY;
  torso.castShadow = true;

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), coatMat);
  armL.position.set(-0.4, torsoY + 0.16, 0.08);
  armL.rotation.z = pose === 'tree_sit' ? 0.4 : 0.3;

  // One arm raised calling/waving from cover (not standing stiffly on road!)
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), coatMat);
  armR.position.set(0.4, torsoY + 0.36, 0.08);
  armR.rotation.z = -2.55;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
  head.position.y = torsoY + 0.58;
  head.castShadow = true;

  const hat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 0.52), hatMat);
  hat.position.y = torsoY + 0.86;

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.06), eyeMat);
  eyeL.position.set(-0.11, torsoY + 0.6, 0.23);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;

  group.add(legL, legR, torso, armL, armR, head, hat, eyeL, eyeR);
  group.scale.setScalar(scale);
  return { group, armL, armR };
}

function createCartoonDog() {
  const dog = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf8f1e5, roughness: 0.85, flatShading: true });
  const earMat = new THREE.MeshStandardMaterial({ color: 0xc59467, roughness: 0.85, flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.72), furMat);
  body.position.y = 0.42;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.38), furMat);
  head.position.set(0, 0.66, 0.42);
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.14), earMat);
  earL.position.set(-0.2, 0.68, 0.42);
  const earR = earL.clone();
  earR.position.x = 0.2;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.1), furMat);
  tail.position.set(0, 0.62, -0.38);
  tail.rotation.x = -0.5;
  dog.add(body, head, earL, earR, tail);
  return { dog, tail };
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

    ENCOUNTERS.forEach((cfg, idx) => {
      const group = new THREE.Group();
      const x = getRoadCenterX(cfg.z) + cfg.sideOffset;
      const y = getTerrainHeight(x, cfg.z);
      // Local +Z of the shelter & survivor faces back toward the valley road!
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
      enc.primary.armR.rotation.z = -2.55 - wave;
      enc.extras.forEach((ex) => {
        ex.armR.rotation.z = -2.55 + wave;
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
