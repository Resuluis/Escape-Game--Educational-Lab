import * as THREE from 'three';
import { WORLD, ENCOUNTERS } from '../config.js';
import {
  TERRAIN_ZONES,
  RIVER_CONFIG,
  createValleyTerrain,
  getRoadCenterX,
  getRoadSlopeX,
  getRoadYaw,
  getTrailHalfWidth,
  getDistanceToRoad,
  getTerrainHeight,
  getTerrainNormal,
} from './terrain.js';
import {
  createPineTree,
  createBroadleafTree,
  createPoplarTree,
  createSpruceTree,
  createSakuraTree,
  createBirchTree,
  createDeadFallenTree,
  createBoulder,
  createCliffBlock,
  createTent,
  createCampfire,
  createWoodenFence,
  createSignpost,
  createStump,
  createSolarBollard,
  createSolarTower,
  createCargoDrone,
  createSupplyPickup,
  createExtractionPad,
  createSafeOutpost,
  createFallenLog,
  createFlatTrailStone,
  createMudPuddle,
} from './props.js';
import {
  createEVStation,
  createRuinedHouse,
  createMilitaryBarrack,
  createBarn,
  createGuardRail,
} from './buildings.js';

// Seeded PRNG so valley layout is cohesive and repeatable
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Convert perpendicular lateral offset from trail centerline to world X at given z
function trailOffsetToWorldX(z, signedPerpOffset) {
  const slope = getRoadSlopeX(z);
  return getRoadCenterX(z) + signedPerpOffset * Math.hypot(1, slope);
}

// Align a prop group to ground normal + yaw
function alignToTerrain(obj, x, z, yaw = 0, yOffset = 0) {
  const y = getTerrainHeight(x, z);
  const normal = getTerrainNormal(x, z);
  const up = new THREE.Vector3(0, 1, 0);
  const tilt = new THREE.Quaternion().setFromUnitVectors(up, normal);
  const rotY = new THREE.Quaternion().setFromAxisAngle(up, yaw);
  obj.position.set(x, y + yOffset, z);
  obj.quaternion.multiplyQuaternions(tilt, rotY);
}

export function buildWorld(scene, levelConfig = null) {
  const rand = mulberry32(levelConfig?.seed || 203509);
  const goalZ = levelConfig?.goalZ ?? WORLD.GOAL_Z;
  const colliders = []; // { x, z, radius }
  const pickups = [];   // { id, type, x, z, mesh, collected, baseY, bonusFoot }
  const animatedFlames = [];
  const destructibleTrees = [];
  const evStations = [];
  const extractionZones = [];

  // 1. Valley terrain + snow-capped mountains
  const terrain = createValleyTerrain();
  scene.add(terrain);

  // Fenced camp loot alcove Z positions (reserved early so trees/boulders keep camps tidy)
  const campLootZs = [-118, -280, -462, -645, -832, -990];

  // Roadside post-apocalyptic landmarks & EV charging stations (reserved early to keep clearings clean)
  const landmarkSpecs = [
    { kind: 'ruined_house', variant: 0, lootType: 'medkit', z: -85, side: -1, offset: 11.2, clearR: 11.5 },
    { kind: 'barn', z: -232, side: -1, offset: 12.8, clearR: 12.5 },
    { kind: 'ev_station', z: -315, side: 1, offset: 12.0, clearR: 14.5 },
    { kind: 'ruined_house', variant: 2, lootType: 'scrap', z: -425, side: 1, offset: 10.6, clearR: 11.0 },
    { kind: 'military_barrack', z: -605, side: -1, offset: 13.0, clearR: 13.0 },
    { kind: 'ruined_house', variant: 1, lootType: 'medkit', z: -700, side: 1, offset: 12.2, clearR: 12.0 },
    { kind: 'ev_station', z: -790, side: 1, offset: 12.0, clearR: 14.5 },
    { kind: 'military_barrack', z: -1045, side: -1, offset: 13.0, clearR: 13.0 },
  ];
  const landmarkCenters = landmarkSpecs.map((lm) => ({
    ...lm,
    x: trailOffsetToWorldX(lm.z, lm.side * (getTrailHalfWidth(lm.z) + lm.offset)),
  }));

  const extractionSpecs = Array.isArray(levelConfig?.extractionPoints)
    ? levelConfig.extractionPoints
    : [
        {
          id: 'ext_valley_bridge',
          name: 'Köprü Karşı Tahliye Pisti',
          z: -605,
          side: 1,
          offset: 11.5,
          radius: 7.8,
        },
      ];
  const extractionCenters = extractionSpecs.map((ex) => ({
    ...ex,
    x: trailOffsetToWorldX(ex.z, (ex.side || 1) * (getTrailHalfWidth(ex.z) + (ex.offset ?? 11.5))),
  }));

  // Helper to check if a point is inside start, outpost, river, camp, landmark, extraction, or encounter clearings
  const isClearZone = (x, z, pad = 11) => {
    if (z < goalZ + 32) return true;
    if (z > -28 && getDistanceToRoad(x, z) < 16) return true;
    if (Math.abs(z - RIVER_CONFIG.Z) < RIVER_CONFIG.HALF_WIDTH + 3.0) return true;
    for (let i = 0; i < extractionCenters.length; i++) {
      const ex = extractionCenters[i];
      if ((x - ex.x) ** 2 + (z - ex.z) ** 2 < 10.5 * 10.5) return true;
    }
    for (const enc of ENCOUNTERS) {
      const ex = getRoadCenterX(enc.z) + enc.sideOffset;
      const distSq = (x - ex) ** 2 + (z - enc.z) ** 2;
      if (distSq < pad * pad) return true;
      // Also keep trail stretch immediately in front of survivor clear of obstacles
      if (Math.abs(z - enc.z) < 14 && getDistanceToRoad(x, z) < getTrailHalfWidth(z) + 3.5) {
        return true;
      }
    }
    for (let i = 0; i < campLootZs.length; i++) {
      const cz = campLootZs[i];
      if (Math.abs(z - cz) > 8) continue;
      const side = i % 2 === 0 ? -1 : 1;
      const cx = trailOffsetToWorldX(cz, side * (getTrailHalfWidth(cz) + 9.2));
      if ((x - cx) ** 2 + (z - cz) ** 2 < 7.2 * 7.2) return true;
    }
    for (let i = 0; i < landmarkCenters.length; i++) {
      const lm = landmarkCenters[i];
      if (Math.abs(z - lm.z) > lm.clearR + 2) continue;
      if ((x - lm.x) ** 2 + (z - lm.z) ** 2 < lm.clearR * lm.clearR) return true;
    }
    return false;
  };

  // 2. Rough Terrain Visual Dressing: Mud Puddles & Rocky Washout Trail Stones
  TERRAIN_ZONES.forEach((tz) => {
    const yaw = getRoadYaw(tz.z);
    if (tz.type === 'mud') {
      const mx = trailOffsetToWorldX(tz.z, tz.lateralBias);
      const puddle = createMudPuddle(tz.width * 0.64, tz.length * 0.34);
      alignToTerrain(puddle, mx, tz.z, yaw, 0.03);
      scene.add(puddle);
    } else if (tz.type === 'rocky') {
      const halfW = getTrailHalfWidth(tz.z);
      const stoneCount = 7 + Math.floor(rand() * 5);
      for (let i = 0; i < stoneCount; i++) {
        const sz = tz.z + (rand() - 0.5) * tz.length * 0.85;
        const lat = (rand() - 0.5) * halfW * 1.85;
        const sx = trailOffsetToWorldX(sz, lat);
        const stone = createFlatTrailStone(0.45 + rand() * 0.55, rand() < 0.55);
        alignToTerrain(stone, sx, sz, rand() * Math.PI * 2, -0.04);
        scene.add(stone);
      }
    }
  });

  // 3. Challenging Patika Trail Obstacles (fallen logs & encroaching boulders — always leaving >= 4.4m clear lane!)
  const trailObstacles = [
    { z: -68, side: -1, kind: 'boulder' },
    { z: -116, side: 1, kind: 'log' },
    { z: -206, side: -1, kind: 'log' },
    { z: -252, side: 1, kind: 'boulder' },
    { z: -342, side: 1, kind: 'log' },
    { z: -400, side: -1, kind: 'boulder' },
    { z: -446, side: 1, kind: 'log' },
    { z: -492, side: -1, kind: 'pinch' },
    { z: -582, side: -1, kind: 'log' },
    { z: -626, side: 1, kind: 'boulder' },
    { z: -672, side: -1, kind: 'log' },
    { z: -714, side: 1, kind: 'pinch' },
    { z: -766, side: 1, kind: 'log' },
    { z: -818, side: -1, kind: 'boulder' },
    { z: -858, side: 1, kind: 'log' },
    { z: -898, side: -1, kind: 'pinch' },
    { z: -944, side: -1, kind: 'log' },
    { z: -986, side: 1, kind: 'boulder' },
    { z: -1028, side: -1, kind: 'log' },
    { z: -1084, side: 1, kind: 'pinch' },
  ];

  trailObstacles.forEach((ob) => {
    const halfW = getTrailHalfWidth(ob.z);
    const yaw = getRoadYaw(ob.z);
    const slope = getRoadSlopeX(ob.z);
    if (isClearZone(getRoadCenterX(ob.z), ob.z, 10)) return;

    if (ob.kind === 'log') {
      // Fallen tree trunk poking from trail bank onto ~32% of trail width, leaving generous weave lane!
      const logLen = 3.8 + rand() * 0.8;
      const logRad = 0.42;
      const latCenter = ob.side * (halfW + 0.15);
      const lx = trailOffsetToWorldX(ob.z, latCenter);
      const logYaw = yaw + (rand() - 0.5) * 0.35;
      const log = rand() < 0.45 ? createDeadFallenTree(logLen, logRad) : createFallenLog(logLen, logRad);
      alignToTerrain(log, lx, ob.z, logYaw, -0.02);
      scene.add(log);

      // Multi-circle colliders along the log axis (local X after rotation by logYaw)
      const axisX = Math.cos(logYaw);
      const axisZ = -Math.sin(logYaw);
      [-logLen * 0.34, 0, logLen * 0.34].forEach((offset) => {
        colliders.push({
          x: lx + axisX * offset,
          z: ob.z + axisZ * offset,
          radius: logRad + 0.24,
          kind: 'log',
          climbable: true,
          propHeight: 0.48,
        });
      });

      // Stump on the outer bank where the fallen tree snapped
      const stumpX = trailOffsetToWorldX(ob.z, ob.side * (halfW + 2.6));
      const stump = createStump();
      stump.position.set(stumpX, getTerrainHeight(stumpX, ob.z) - 0.05, ob.z);
      stump.rotation.y = rand() * Math.PI * 2;
      scene.add(stump);
      colliders.push({ x: stumpX, z: ob.z, radius: 0.72, kind: 'stump', climbable: true, propHeight: 0.45 });
    } else if (ob.kind === 'boulder') {
      // Trail-edge boulder encroaching into one side of the patika
      const r = 1.15 + rand() * 0.45;
      const lat = ob.side * (halfW - 0.45);
      const bx = trailOffsetToWorldX(ob.z, lat);
      const rock = createBoulder(r, rand() < 0.5);
      rock.position.set(bx, getTerrainHeight(bx, ob.z) - 0.18, ob.z);
      rock.rotation.y = rand() * Math.PI * 2;
      scene.add(rock);
      colliders.push({ x: bx, z: ob.z, radius: r * 0.84, kind: 'boulder', climbable: true, propHeight: r * 0.56 });

      // Smaller companion stone right outside it
      const r2 = 0.75 + rand() * 0.3;
      const bx2 = trailOffsetToWorldX(ob.z - 1.4, ob.side * (halfW + 1.1));
      const rock2 = createBoulder(r2, true);
      rock2.position.set(bx2, getTerrainHeight(bx2, ob.z - 1.4) - 0.12, ob.z - 1.4);
      scene.add(rock2);
      colliders.push({ x: bx2, z: ob.z - 1.4, radius: r2 * 0.82, kind: 'boulder', climbable: true, propHeight: r2 * 0.52 });
    } else if (ob.kind === 'pinch') {
      // Narrow rocky canyon gate framing BOTH banks of the trail (clear opening >= 5.2m!)
      [-1, 1].forEach((s) => {
        const r = 1.25 + rand() * 0.45;
        const lat = s * (halfW + 0.65);
        const pz = ob.z + s * 1.2;
        const bx = trailOffsetToWorldX(pz, lat);
        const rock = createBoulder(r, true);
        rock.position.set(bx, getTerrainHeight(bx, pz) - 0.18, pz);
        rock.rotation.y = rand() * Math.PI * 2;
        scene.add(rock);
        colliders.push({ x: bx, z: pz, radius: r * 0.85, kind: 'boulder', climbable: r <= 1.45, propHeight: r * 0.58 });
      });

      // Subtle warning trail marker ahead of the pinch
      if (Math.abs(slope) < 0.8) {
        const signX = trailOffsetToWorldX(ob.z + 6, ob.side * (halfW + 1.6));
        const sign = createSignpost();
        sign.position.set(signX, getTerrainHeight(signX, ob.z + 6), ob.z + 6);
        sign.rotation.y = yaw + ob.side * 0.4;
        scene.add(sign);
      }
    }
  });

  // 4. Roadside 2035 Solar Bollards, Trail Stones & Curve Wooden Fences
  for (let z = -28; z > WORLD.GOAL_Z + 35; z -= 38) {
    const halfW = getTrailHalfWidth(z);
    const yaw = getRoadYaw(z);
    const slope = getRoadSlopeX(z);
    const side = ((Math.abs(z) / 38) | 0) % 2 === 0 ? 1 : -1;
    const bx = trailOffsetToWorldX(z, side * (halfW + 1.35));

    if (!isClearZone(bx, z, 8)) {
      const bollard = createSolarBollard();
      bollard.position.set(bx, getTerrainHeight(bx, z), z);
      scene.add(bollard);
    }

    // Place rustic wooden fences or steel guard rails on the outside of sharp bends for natural patika sightlines!
    if (Math.abs(slope) > 0.34 && !isClearZone(getRoadCenterX(z), z, 11)) {
      const outerSide = slope > 0 ? -1 : 1;
      const fx = trailOffsetToWorldX(z, outerSide * (halfW + 2.2));
      const isGuardRail = z < -420;
      const barrier = isGuardRail ? createGuardRail(6.0) : createWoodenFence(4.0);
      barrier.position.set(fx, getTerrainHeight(fx, z) - 0.05, z);
      barrier.rotation.y = yaw + Math.PI / 2;
      scene.add(barrier);
      colliders.push({
        x: fx,
        z,
        radius: 1.35,
        kind: isGuardRail ? 'guardrail' : 'fence',
        climbable: true,
        propHeight: isGuardRail ? 0.52 : 0.42,
      });
    } else if (rand() < 0.28 && !isClearZone(bx, z, 9)) {
      const sx = trailOffsetToWorldX(z, -side * (halfW + 2.5));
      const sign = createSignpost();
      sign.position.set(sx, getTerrainHeight(sx, z), z);
      sign.rotation.y = yaw + (rand() - 0.5) * 0.5;
      scene.add(sign);
    }
  }

  // 5. Forest Trees hugging closer to the patika for an intimate woodland trail feel!
  for (let z = 30; z > WORLD.GOAL_Z - 60; z -= 8.8) {
    const treesInRow = 5 + Math.floor(rand() * 3);

    for (let i = 0; i < treesInRow; i++) {
      const tz = z + (rand() - 0.5) * 8.0;
      const side = rand() < 0.5 ? -1 : 1;
      const halfW = getTrailHalfWidth(tz);
      // True perpendicular distance computed AT tz so trees never jut into tight bends!
      const distFromEdge = 2.8 + Math.pow(rand(), 1.18) * 44;
      const x = trailOffsetToWorldX(tz, side * (halfW + distFromEdge));

      // Safety verification against true perpendicular trail distance
      if (getDistanceToRoad(x, tz) < halfW + 2.4) continue;
      if (isClearZone(x, tz, 9.5)) continue;

      const y = getTerrainHeight(x, tz);
      const roll = rand();
      let tree;
      let colRadius = 0.9;

      if (roll < 0.38) {
        const s = 0.9 + rand() * 0.72;
        tree = createPineTree(s, rand() < 0.35 ? 1 : 0);
        colRadius = 0.82 * s;
      } else if (roll < 0.58) {
        const s = 0.85 + rand() * 0.55;
        tree = createSpruceTree(s, rand() < 0.4 ? 1 : 0);
        colRadius = 0.78 * s;
      } else if (roll < 0.76) {
        const s = 0.88 + rand() * 0.52;
        tree = createBroadleafTree(s, rand() < 0.25);
        colRadius = 0.88 * s;
      } else if (roll < 0.89) {
        const s = 0.85 + rand() * 0.45;
        tree = createBirchTree(s);
        colRadius = 0.56 * s;
      } else if (roll < 0.96) {
        const s = 0.9 + rand() * 0.55;
        tree = createPoplarTree(s);
        colRadius = 0.52 * s;
      } else {
        // Rare scenic cherry blossom tree accented along sunlit meadows
        const s = 0.88 + rand() * 0.38;
        tree = createSakuraTree(s);
        colRadius = 0.62 * s;
      }

      tree.position.set(x, y - 0.18, tz);
      tree.rotation.y = rand() * Math.PI * 2;
      scene.add(tree);

      const treeRecord = {
        mesh: tree,
        x,
        z: tz,
        radius: colRadius,
        broken: false,
        fallTimer: 0,
        fallAxis: new THREE.Vector3(1, 0, 0),
        initialRot: tree.quaternion.clone(),
        initialY: y - 0.18,
      };
      destructibleTrees.push(treeRecord);

      if (distFromEdge < 40) {
        colliders.push({ x, z: tz, radius: colRadius, origRadius: colRadius, tree: treeRecord });
      }
    }
  }

  // 6. Meadow Boulders, Stumps, and Cliff Outcrops along valley edges
  for (let z = 10; z > WORLD.GOAL_Z - 20; z -= 20) {
    // Side cliff formations framing the canyon walls
    [-1, 1].forEach((side) => {
      if (rand() < 0.76) {
        const cz = z + (rand() - 0.5) * 14;
        const halfW = getTrailHalfWidth(cz);
        const cx = trailOffsetToWorldX(cz, side * (halfW + 26 + rand() * 18));
        const w = 5.5 + rand() * 5;
        const h = 5.5 + rand() * 7;
        const d = 4.5 + rand() * 4.5;
        const cliff = createCliffBlock(w, h, d);
        cliff.position.set(cx, getTerrainHeight(cx, cz) - 1.2, cz);
        cliff.rotation.y = rand() * Math.PI;
        scene.add(cliff);
        colliders.push({ x: cx, z: cz, radius: Math.max(w, d) * 0.44 });
      }
    });

    // Meadow boulders & stumps off the trail
    if (rand() < 0.82) {
      const bz = z + (rand() - 0.5) * 14;
      const side = rand() < 0.5 ? -1 : 1;
      const halfW = getTrailHalfWidth(bz);
      const bx = trailOffsetToWorldX(bz, side * (halfW + 3.2 + rand() * 22));
      if (getDistanceToRoad(bx, bz) >= halfW + 2.6 && !isClearZone(bx, bz, 8.5)) {
        if (rand() < 0.65) {
          const r = 1.05 + rand() * 1.3;
          const rock = createBoulder(r, rand() < 0.48);
          rock.position.set(bx, getTerrainHeight(bx, bz) - 0.15, bz);
          rock.rotation.y = rand() * Math.PI * 2;
          scene.add(rock);
          colliders.push({ x: bx, z: bz, radius: r * 0.85, kind: 'boulder', climbable: r <= 1.6, propHeight: r * 0.58 });
        } else {
          const stump = createStump();
          stump.position.set(bx, getTerrainHeight(bx, bz) - 0.05, bz);
          stump.rotation.y = rand() * Math.PI * 2;
          scene.add(stump);
          colliders.push({ x: bx, z: bz, radius: 0.72, kind: 'stump', climbable: true, propHeight: 0.45 });
        }
      }
    }
  }

  // 7. Instanced Grass Tufts & Moodboard Blue/Red/Yellow Wildflowers
  addInstancedFoliage(scene, rand);

  // 8. Encounter hiding shelters (tree, barricaded cabins, rock cave, watchtower, solar shed)
  // are constructed directly by SurvivorManager so figures & cover align seamlessly.

  // 9. Supply Pickups: roadside reachable crates + fenced camp loot alcoves
  const pickupTypes = ['battery', 'scrap', 'medkit'];
  let pickupId = 0;

  for (let z = -62; z > WORLD.GOAL_Z + 55; z -= 78) {
    const type = pickupTypes[pickupId % pickupTypes.length];
    const side = pickupId % 2 === 0 ? 1 : -1;
    const halfW = getTrailHalfWidth(z);
    const px = trailOffsetToWorldX(z, side * (halfW + 1.8 + rand() * 2.4));
    const py = getTerrainHeight(px, z);
    const mesh = createSupplyPickup(type);
    mesh.position.set(px, py, z);
    scene.add(mesh);
    pickups.push({
      id: `p_${pickupId++}`,
      type,
      x: px,
      z,
      baseY: py,
      mesh,
      collected: false,
      bonusFoot: false,
    });
  }

  // Fenced camp loot alcoves (great to hop out on foot with E!)
  campLootZs.forEach((z, idx) => {
    const side = idx % 2 === 0 ? -1 : 1;
    const halfW = getTrailHalfWidth(z);
    const cx = trailOffsetToWorldX(z, side * (halfW + 9.2));

    const fence = createWoodenFence(4.4);
    const fx = cx - side * 3.1;
    fence.position.set(fx, getTerrainHeight(fx, z + 2.2), z + 2.2);
    fence.rotation.y = side > 0 ? Math.PI / 2 + 0.25 : -Math.PI / 2 - 0.25;
    scene.add(fence);
    colliders.push({ x: fx, z: z + 2.2, radius: 1.5, kind: 'fence', climbable: true, propHeight: 0.42 });

    const tent = createTent(idx % 2 === 1);
    const tx = cx + side * 2.5;
    tent.position.set(tx, getTerrainHeight(tx, z - 2.0), z - 2.0);
    tent.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(tent);
    colliders.push({ x: tx, z: z - 2.0, radius: 1.9 });

    const t1 = idx % 2 === 0 ? 'battery' : 'scrap';
    const t2 = idx % 2 === 0 ? 'medkit' : 'battery';
    [
      [cx, z, t1],
      [cx + side * 0.4, z + 2.4, t2],
    ].forEach(([lx, lz, ltype]) => {
      const ly = getTerrainHeight(lx, lz);
      const mesh = createSupplyPickup(ltype);
      mesh.position.set(lx, ly, lz);
      scene.add(mesh);
      pickups.push({
        id: `camp_${pickupId++}`,
        type: ltype,
        x: lx,
        z: lz,
        baseY: ly,
        mesh,
        collected: false,
        bonusFoot: true,
      });
    });
  });

  // 9b. Roadside Landmarks: EV Charging Stations, Ruined Houses, Military Barracks & Barn
  landmarkCenters.forEach((lm, idx) => {
    const yaw = getRoadYaw(lm.z) + (lm.side > 0 ? -Math.PI / 2 : Math.PI / 2);
    const y = getTerrainHeight(lm.x, lm.z);
    let bldg;

    if (lm.kind === 'ev_station') {
      bldg = createEVStation();
      bldg.position.set(lm.x, y - 0.08, lm.z);
      bldg.rotation.y = getRoadYaw(lm.z);
      scene.add(bldg);
      bldg.updateMatrixWorld(true);

      // Register canopy legs & charger pedestals as colliders while keeping drive-in bay open
      const cos = Math.cos(bldg.rotation.y);
      const sin = Math.sin(bldg.rotation.y);
      const localCols = [
        [-6.5, -3.5, 0.7],
        [6.5, -3.5, 0.7],
        [-6.5, 3.5, 0.7],
        [6.5, 3.5, 0.7],
        [-3.2, 0, 0.85],
        [3.2, 0, 0.85],
      ];
      for (const [lx, lz, rad] of localCols) {
        const wx = lm.x + lx * cos + lz * sin;
        const wz = lm.z - lx * sin + lz * cos;
        colliders.push({ x: wx, z: wz, radius: rad });
      }

      evStations.push({
        id: `ev_${idx}`,
        x: lm.x,
        z: lm.z,
        y,
        interactRadius: bldg.userData.interactRadius || 8.5,
        chargeAmount: bldg.userData.chargeAmount || 50,
        used: false,
        mesh: bldg,
        neonMat: bldg.userData.neonMat,
      });
    } else {
      if (lm.kind === 'ruined_house') {
        bldg = createRuinedHouse(lm.variant || 0, lm.lootType || 'medkit');
      } else if (lm.kind === 'military_barrack') {
        bldg = createMilitaryBarrack();
      } else {
        bldg = createBarn();
      }

      bldg.position.set(lm.x, y - 0.08, lm.z);
      bldg.rotation.y = yaw;
      scene.add(bldg);
      bldg.updateMatrixWorld(true);

      // Solid central building collider
      const bRad = lm.kind === 'ruined_house' ? 3.2 : 4.2;
      colliders.push({ x: lm.x, z: lm.z, radius: bRad });

      // Expose the building's built-in loot crate as a collectible pickup!
      const crate = bldg.userData.lootCrate;
      if (crate) {
        const wPos = new THREE.Vector3();
        crate.getWorldPosition(wPos);
        const ltype = crate.userData.lootType || 'scrap';
        // Detach into world space so pickup bobbing/spinning works smoothly with standard pickup loop
        bldg.remove(crate);
        const ly = getTerrainHeight(wPos.x, wPos.z) + 0.35;
        crate.position.set(wPos.x, ly, wPos.z);
        scene.add(crate);
        pickups.push({
          id: `bldg_${pickupId++}`,
          type: ltype,
          x: wPos.x,
          z: wPos.z,
          baseY: ly,
          mesh: crate,
          collected: false,
          bonusFoot: true,
        });
      }
    }
  });

  // 9c. Dedicated Base Salvage Material Crates (Metal, Parts, Fuel, Base Scrap)
  const salvageSpecs = [
    { z: -96, side: 1, offset: 3.6, type: 'base_scrap' },
    { z: -215, side: -1, offset: 5.5, type: 'metal' },
    { z: -328, side: -1, offset: 4.8, type: 'fuel' },
    { z: -440, side: -1, offset: 5.2, type: 'parts' },
    { z: -568, side: -1, offset: 4.4, type: 'metal' },
    { z: -664, side: 1, offset: 5.0, type: 'parts' },
    { z: -772, side: -1, offset: 4.5, type: 'fuel' },
    { z: -888, side: 1, offset: 5.2, type: 'metal' },
    { z: -975, side: -1, offset: 4.6, type: 'parts' },
    { z: -1075, side: 1, offset: 4.2, type: 'fuel' },
  ];
  salvageSpecs.forEach((sv, idx) => {
    if (sv.z <= goalZ + 28) return;
    const halfW = getTrailHalfWidth(sv.z);
    const sx = trailOffsetToWorldX(sv.z, sv.side * (halfW + sv.offset));
    const sy = getTerrainHeight(sx, sv.z);
    const mesh = createSupplyPickup(sv.type);
    mesh.position.set(sx, sy, sv.z);
    scene.add(mesh);
    pickups.push({
      id: `salvage_${idx}`,
      type: sv.type,
      x: sx,
      z: sv.z,
      baseY: sy,
      mesh,
      collected: false,
      bonusFoot: false,
    });
  });

  // 9d. Mid-Level Safe Extraction Pads (return to Base Garage with gathered materials)
  extractionCenters.forEach((ex) => {
    const ey = getTerrainHeight(ex.x, ex.z);
    const pad = createExtractionPad();
    pad.position.set(ex.x, ey - 0.05, ex.z);
    pad.rotation.y = getRoadYaw(ex.z);
    scene.add(pad);
    // Register only the radio mast behind the pad so driving onto the pad is open
    const yaw = pad.rotation.y;
    const mastX = ex.x + (-4.9) * Math.sin(yaw);
    const mastZ = ex.z + (-4.9) * Math.cos(yaw);
    colliders.push({ x: mastX, z: mastZ, radius: 0.7 });
    extractionZones.push({
      id: ex.id,
      name: ex.name,
      x: ex.x,
      z: ex.z,
      y: ey,
      radius: ex.radius || 7.8,
      beaconOrb: pad.userData.beaconOrb,
    });
  });

  // 10. Tahliye Tepesi Safe Outpost at goalZ
  const goalX = getRoadCenterX(goalZ);
  const goalY = getTerrainHeight(goalX, goalZ);
  const outpost = createSafeOutpost();
  outpost.position.set(goalX, goalY, goalZ);
  outpost.rotation.y = getRoadYaw(goalZ);
  scene.add(outpost);

  return {
    terrain,
    colliders,
    pickups,
    animatedFlames,
    destructibleTrees,
    evStations,
    extractionZones,
    goalPos: new THREE.Vector3(goalX, goalY, goalZ),
  };
}

export function updateTrees(trees, dt) {
  if (!trees) return;
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    if (t.broken && t.fallTimer < 1.0) {
      t.fallTimer = Math.min(1.0, t.fallTimer + dt * 2.2);
      const progress = Math.sin(t.fallTimer * Math.PI * 0.5);
      const angle = progress * 1.48; // ~85 degrees tipping over
      const rot = new THREE.Quaternion().setFromAxisAngle(t.fallAxis, angle);
      t.mesh.quaternion.multiplyQuaternions(rot, t.initialRot);
      t.mesh.position.y = t.initialY - progress * 0.32;
    }
  }
}

export function resetTrees(trees, colliders) {
  if (trees) {
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      if (!t.broken) continue;
      t.broken = false;
      t.fallTimer = 0;
      t.mesh.quaternion.copy(t.initialRot);
      t.mesh.position.y = t.initialY;
    }
  }
  if (colliders) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.tree && c.origRadius) {
        c.radius = c.origRadius;
      }
    }
  }
}

function addInstancedFoliage(scene, rand) {
  // Sharp low-poly grass blades (including sporadic tiny grass tufts along the patika center!)
  const grassCount = 1100;
  const grassGeo = new THREE.ConeGeometry(0.14, 0.72, 3);
  grassGeo.translate(0, 0.36, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x9ec934,
    roughness: 0.85,
    flatShading: true,
  });
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassInst.receiveShadow = true;

  // Moodboard signature blue cornflowers + colorful meadow blooms
  const flowerCount = 520;
  const flowerGeo = new THREE.ConeGeometry(0.24, 0.12, 6);
  flowerGeo.rotateX(Math.PI);
  flowerGeo.translate(0, 0.56, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.7,
    flatShading: true,
  });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);

  const dummy = new THREE.Object3D();
  const palette = [
    new THREE.Color(0x2563eb),
    new THREE.Color(0x3b82f6),
    new THREE.Color(0x2563eb),
    new THREE.Color(0xfacc15),
    new THREE.Color(0xf43f5e),
    new THREE.Color(0xffffff),
  ];

  for (let i = 0; i < grassCount; i++) {
    let z = 10 - rand() * (WORLD.LENGTH + 20);
    if (Math.abs(z - RIVER_CONFIG.Z) < RIVER_CONFIG.HALF_WIDTH + 1.5) {
      z -= RIVER_CONFIG.HALF_WIDTH * 2.4;
    }
    const halfW = getTrailHalfWidth(z);
    let x;
    let s;
    if (i < 160 && z < -28 && z > WORLD.GOAL_Z + 30) {
      // Short mossy tufts growing down the center strip of the rustic two-track patika!
      const centerLat = (rand() - 0.5) * 0.9;
      x = trailOffsetToWorldX(z, centerLat);
      s = 0.42 + rand() * 0.32;
    } else {
      const side = rand() < 0.5 ? -1 : 1;
      const dist = halfW + 0.65 + rand() * 34;
      x = trailOffsetToWorldX(z, side * dist);
      s = 0.75 + rand() * 0.9;
    }
    const y = getTerrainHeight(x, z);

    dummy.position.set(x, y - 0.05, z);
    dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
    dummy.scale.set(s, s * (0.75 + rand() * 0.55), s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  scene.add(grassInst);

  for (let i = 0; i < flowerCount; i++) {
    let z = 5 - rand() * (WORLD.LENGTH + 10);
    if (Math.abs(z - RIVER_CONFIG.Z) < RIVER_CONFIG.HALF_WIDTH + 1.5) {
      z -= RIVER_CONFIG.HALF_WIDTH * 2.4;
    }
    const halfW = getTrailHalfWidth(z);
    const side = rand() < 0.5 ? -1 : 1;
    const dist = halfW + 1.1 + rand() * 28;
    const x = trailOffsetToWorldX(z, side * dist);
    const y = getTerrainHeight(x, z);

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const s = 0.8 + rand() * 0.65;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
    flowerInst.setColorAt(i, palette[Math.floor(rand() * palette.length)]);
  }
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  scene.add(flowerInst);
}
