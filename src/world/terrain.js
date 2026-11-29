import * as THREE from 'three';
import { WORLD, ENCOUNTERS, TRADER_OUTPOSTS } from '../config.js';

// Rough terrain patches along the valley trail (avoiding start, outpost, and survivor clearings)
export const RIVER_CONFIG = {
  Z: -490,
  HALF_WIDTH: 9.0,      // River canyon spans from z: -499 to -481
  DEPTH: 3.4,           // Depth of carved channel below normal ground
  WATER_Y_OFFSET: -1.4, // Water surface relative to bank height
};

let _bridgeLowered = false;
export function setBridgeLowered(state) {
  _bridgeLowered = Boolean(state);
}
export function isBridgeLowered() {
  return _bridgeLowered;
}

export const TERRAIN_ZONES = [
  // Çamlı Vadi (gentle intro to mud & rocky patches)
  { type: 'mud', z: -92, length: 20, lateralBias: 1.4, width: 3.4, depth: 0.24 },
  { type: 'rocky', z: -136, length: 24, intensity: 0.72 },
  { type: 'mud', z: -228, length: 24, lateralBias: -1.3, width: 3.8, depth: 0.28 },
  { type: 'rocky', z: -274, length: 24, intensity: 0.8 },
  { type: 'mud', z: -318, length: 22, lateralBias: 0.4, width: 4.1, depth: 0.28 },

  // Kayalık Yamaçlar (more frequent washouts, mud ruts & stony climbs)
  { type: 'mud', z: -424, length: 26, lateralBias: -1.1, width: 4.0, depth: 0.30 },
  { type: 'rocky', z: -468, length: 30, intensity: 0.95 },
  { type: 'mud', z: -512, length: 24, lateralBias: 1.3, width: 3.7, depth: 0.30 },
  { type: 'rocky', z: -602, length: 30, intensity: 1.0 },
  { type: 'mud', z: -648, length: 25, lateralBias: -0.3, width: 4.2, depth: 0.32 },
  { type: 'rocky', z: -692, length: 28, intensity: 0.95 },
  { type: 'mud', z: -786, length: 24, lateralBias: 1.0, width: 3.9, depth: 0.32 },

  // Sürü Geçidi (toughest backcountry trail stretch)
  { type: 'rocky', z: -838, length: 34, intensity: 1.1 },
  { type: 'mud', z: -878, length: 26, lateralBias: -0.9, width: 4.2, depth: 0.34 },
  { type: 'rocky', z: -962, length: 30, intensity: 1.1 },
  { type: 'mud', z: -1006, length: 25, lateralBias: 0.5, width: 4.3, depth: 0.34 },
  { type: 'rocky', z: -1100, length: 26, intensity: 1.0 },
];

// Smooth ease near valley entrance and Tahliye Tepesi outpost
function getCurveEnvelope(z) {
  const startEase = THREE.MathUtils.smoothstep(-z, 4, 52);
  const endEase = THREE.MathUtils.smoothstep(z, WORLD.GOAL_Z + 12, WORLD.GOAL_Z + 82);
  return 0.25 + 0.75 * startEase * endEase;
}

// Winding, organic backcountry patika centerline (authentic S-bends & sweeps)
export function getRoadCenterX(z) {
  const env = getCurveEnvelope(z);
  const winding =
    Math.sin(z * 0.0135) * 30.0 +
    Math.sin(z * 0.031 + 1.1) * 12.2 +
    Math.cos(z * 0.062 - 0.6) * 3.8;
  return winding * env;
}

// Accurate numerical derivative dX/dZ (always stays synchronized with getRoadCenterX)
export function getRoadSlopeX(z) {
  const eps = 0.25;
  return (getRoadCenterX(z + eps) - getRoadCenterX(z - eps)) / (2 * eps);
}

export function getRoadYaw(z) {
  // Vehicle local -Z is forward: (-sin(yaw), -cos(yaw)) matches (-slopeX, -1)
  return Math.atan2(getRoadSlopeX(z), 1);
}

// Organically varying patika half-width (tighter in rocky mountain passes, wider at camps/outpost)
export function getTrailHalfWidth(z) {
  const progress = THREE.MathUtils.clamp(-z / Math.abs(WORLD.GOAL_Z), 0, 1);
  // Narrows progressively from ~4.9m in Çamlı Vadi down to ~3.9m in Sürü Geçidi
  let w = WORLD.ROAD_HALF_WIDTH + 0.15 - progress * 0.9;
  w += Math.sin(z * 0.041) * 0.45 + Math.cos(z * 0.089 + 0.7) * 0.28;

  // Slightly widen near start and safe outpost
  if (z > -32) {
    const t = THREE.MathUtils.smoothstep(z, -32, -4);
    w = THREE.MathUtils.lerp(w, 6.4, t);
  }
  if (z < WORLD.GOAL_Z + 42) {
    const t = THREE.MathUtils.smoothstep(WORLD.GOAL_Z + 42 - z, 0, 32);
    w = THREE.MathUtils.lerp(w, 6.8, t);
  }

  return THREE.MathUtils.clamp(w, 3.55, 6.8);
}

// True perpendicular signed offset from trail centerline (consistent width even on sharp bends)
export function getSignedRoadOffset(x, z) {
  const roadX = getRoadCenterX(z);
  const slope = getRoadSlopeX(z);
  return (x - roadX) / Math.hypot(1, slope);
}

export function getDistanceToRoad(x, z) {
  return Math.abs(getSignedRoadOffset(x, z));
}

// Evaluate rough terrain hazard intensities (mud & rocky washout) at (x, z)
export function getHazardAt(x, z) {
  let mud = 0;
  let rocky = 0;
  const signedOff = getSignedRoadOffset(x, z);
  const absOff = Math.abs(signedOff);
  const halfW = getTrailHalfWidth(z);

  for (let i = 0; i < TERRAIN_ZONES.length; i++) {
    const tz = TERRAIN_ZONES[i];
    const dz = Math.abs(z - tz.z);
    const halfLen = tz.length * 0.5;
    if (dz > halfLen) continue;

    const zFalloff = 1 - THREE.MathUtils.smoothstep(dz, halfLen * 0.35, halfLen);

    if (tz.type === 'mud') {
      const latDist = Math.abs(signedOff - tz.lateralBias);
      if (latDist < tz.width) {
        const latFalloff = 1 - THREE.MathUtils.smoothstep(latDist, tz.width * 0.35, tz.width);
        const v = zFalloff * latFalloff;
        if (v > mud) mud = v;
      }
    } else if (tz.type === 'rocky') {
      const span = halfW + 2.8;
      if (absOff < span) {
        const latFalloff = 1 - THREE.MathUtils.smoothstep(absOff, halfW * 0.6, span);
        const v = zFalloff * latFalloff * tz.intensity;
        if (v > rocky) rocky = v;
      }
    }
  }

  return { mud: Math.min(1, mud), rocky: Math.min(1, rocky) };
}

// Surface physics descriptor queried by EscapeVehicle & particles
export function getSurfaceInfo(x, z) {
  const absOff = getDistanceToRoad(x, z);
  const halfW = getTrailHalfWidth(z);

  // River water channel (crossing on the lowered bridge stays dry!)
  const dzRiver = Math.abs(z - RIVER_CONFIG.Z);
  if (dzRiver < RIVER_CONFIG.HALF_WIDTH - 0.6 && !(_bridgeLowered && absOff <= halfW + 1.2)) {
    return {
      surface: 'water',
      mud: 0,
      rocky: 0,
      speedMult: 0.36,
      dragMult: 3.2,
      gripMult: 0.58,
      bumpiness: 0.34,
    };
  }

  const { mud, rocky } = getHazardAt(x, z);

  if (mud > 0.34) {
    const intensity = THREE.MathUtils.clamp((mud - 0.34) / 0.66, 0, 1);
    return {
      surface: 'mud',
      mud,
      rocky,
      speedMult: THREE.MathUtils.lerp(0.76, 0.54, intensity),
      dragMult: THREE.MathUtils.lerp(1.4, 2.5, intensity),
      gripMult: THREE.MathUtils.lerp(0.86, 0.64, intensity),
      bumpiness: 0.42,
    };
  }

  if (absOff > halfW + 0.85) {
    return {
      surface: 'offroad',
      mud: 0,
      rocky,
      speedMult: 0.72,
      dragMult: 1.65,
      gripMult: 0.84,
      bumpiness: 0.62,
    };
  }

  if (rocky > 0.32) {
    const intensity = THREE.MathUtils.clamp((rocky - 0.32) / 0.68, 0, 1);
    return {
      surface: 'rocky',
      mud: 0,
      rocky,
      speedMult: THREE.MathUtils.lerp(0.92, 0.78, intensity),
      dragMult: THREE.MathUtils.lerp(1.1, 1.38, intensity),
      gripMult: THREE.MathUtils.lerp(0.94, 0.82, intensity),
      bumpiness: 0.88,
    };
  }

  return {
    surface: 'trail',
    mud: 0,
    rocky: 0,
    speedMult: 1.0,
    dragMult: 1.0,
    gripMult: 1.0,
    bumpiness: 0.22,
  };
}

// Smoothly flatten immediate survivor camps so tents & figures sit cleanly
function getEncounterFlatten(x, z) {
  let factor = 1.0;
  for (let i = 0; i < ENCOUNTERS.length; i++) {
    const enc = ENCOUNTERS[i];
    const dz = z - enc.z;
    if (Math.abs(dz) > 14) continue;
    const ex = getRoadCenterX(enc.z) + enc.sideOffset;
    const d = Math.hypot(x - ex, dz);
    if (d < 13) {
      factor = Math.min(factor, THREE.MathUtils.smoothstep(d, 5, 13));
    }
  }
  for (let i = 0; i < TRADER_OUTPOSTS.length; i++) {
    const op = TRADER_OUTPOSTS[i];
    const dz = z - op.z;
    if (Math.abs(dz) > 15) continue;
    const ox = getRoadCenterX(op.z) + op.sideOffset;
    const d = Math.hypot(x - ox, dz);
    if (d < 14) {
      factor = Math.min(factor, THREE.MathUtils.smoothstep(d, 6, 14));
    }
  }
  return factor;
}

// Continuous valley heightfield: winding uneven patika, wheel ruts, mud pits, hills, steep canyon walls
export function getTerrainHeight(x, z) {
  const signedOff = getSignedRoadOffset(x, z);
  const dx = Math.abs(signedOff);
  const halfW = getTrailHalfWidth(z);
  const progress = THREE.MathUtils.clamp(-z / WORLD.LENGTH, 0, 1);

  // Stronger mountain climb + dramatic rolling crests & valley dips
  const climb = Math.max(0, -z / WORLD.LENGTH) * 21.0;
  const rolling =
    Math.sin(z * 0.0155) * 3.0 +
    Math.cos(z * 0.0068 + 0.45) * 2.35 +
    Math.sin(z * 0.036 + 1.15) * 1.1;

  // Flatten smoothly at start & evacuation outpost plateau
  let plateauFactor = 1.0;
  if (z < WORLD.GOAL_Z + 48) {
    plateauFactor = THREE.MathUtils.clamp((z - (WORLD.GOAL_Z - 10)) / 58, 0, 1);
  } else if (z > -20) {
    plateauFactor = THREE.MathUtils.smoothstep(-z, -8, 22);
  }

  const baseRoadH = climb + rolling * plateauFactor;

  // Natural mountain cross-slope camber on curves & slopes
  const camberSlope = Math.sin(z * 0.022 + 0.7) * (0.045 + progress * 0.04) * plateauFactor;
  const clampedOff = THREE.MathUtils.clamp(signedOff, -halfW - 4, halfW + 4);
  const camberH = camberSlope * clampedOff;

  // Rough terrain hazards along trail
  const { mud, rocky } = getHazardAt(x, z);
  const mudDip = -0.26 * mud * plateauFactor;
  const rockyBumps =
    (Math.sin(z * 0.27 + x * 0.31) * 0.16 + Math.cos(z * 0.41 - x * 0.24) * 0.11) *
    rocky *
    plateauFactor;

  // Subtle organic trail unevenness
  const trailRipple =
    Math.sin(z * 0.16 + signedOff * 0.35) * (0.06 + progress * 0.06) * plateauFactor;

  // Carved two-track patika cross-section: subtle twin wheel ruts + center grass crown + raised shoulder banks
  let trailProfile = 0;
  if (dx <= halfW + 1.8) {
    const u = dx / halfW; // 0 at center, 1 at trail edge
    const rutLeft = Math.exp(-Math.pow((signedOff + 1.35) / 0.85, 2));
    const rutRight = Math.exp(-Math.pow((signedOff - 1.35) / 0.85, 2));
    const ruts = -(rutLeft + rutRight) * 0.13;
    const centerCrown = Math.exp(-Math.pow(signedOff / 0.95, 2)) * 0.07;
    const bankRise = THREE.MathUtils.smoothstep(u, 0.72, 1.25) * 0.24;
    trailProfile = (ruts + centerCrown + bankRise) * plateauFactor;
  }

  // Natural river canyon carved across the valley
  const dzRiver = Math.abs(z - RIVER_CONFIG.Z);
  let riverDip = 0;
  if (dzRiver < RIVER_CONFIG.HALF_WIDTH) {
    const t = dzRiver / RIVER_CONFIG.HALF_WIDTH;
    const channel = Math.cos(t * Math.PI * 0.5);
    riverDip = channel * channel * RIVER_CONFIG.DEPTH;
    // When the drawbridge is lowered, the bridge deck creates a smooth crossing over the river
    if (_bridgeLowered && dx <= halfW + 1.2) {
      riverDip = 0;
    }
  }

  if (dx <= halfW + 0.35) {
    return baseRoadH + camberH + trailProfile + mudDip + rockyBumps + trailRipple - riverDip;
  }

  // Meadow blend zone (rolling hills, ditches, forest clearings)
  const meadowDist = dx - halfW;
  const campFlat = getEncounterFlatten(x, z);
  const hillNoise =
    (Math.sin(x * 0.075 + z * 0.048) * 1.6 +
      Math.cos(x * 0.044 - z * 0.072) * 1.35 +
      Math.sin(x * 0.13 + z * 0.11) * 0.42) *
    campFlat;

  const meadowBlend = THREE.MathUtils.smoothstep(meadowDist, 0, 12);
  let h =
    baseRoadH +
    camberH +
    0.22 * plateauFactor +
    (mudDip + rockyBumps) * (1 - meadowBlend) +
    hillNoise * meadowBlend * plateauFactor -
    riverDip;

  // Rising valley slopes & rocky canyon walls beyond 26m from trail edge (tighter in upper valley)
  const wallStart = 25 - progress * 5;
  if (meadowDist > wallStart) {
    const wallT = (meadowDist - wallStart) / 38;
    const ridgeNoise =
      Math.sin(z * 0.034 + x * 0.026) * 4.1 +
      Math.cos(z * 0.072 - x * 0.052) * 2.0;
    h += Math.pow(wallT, 1.82) * 30.0 + Math.min(1, wallT) * ridgeNoise;
  }

  // Gentle rise behind start line to close the south end of the valley
  if (z > 28) {
    h += Math.pow((z - 28) / 28, 1.7) * 18;
  }

  return h;
}

export function getTerrainNormal(x, z, target = new THREE.Vector3()) {
  const e = 0.65;
  const hL = getTerrainHeight(x - e, z);
  const hR = getTerrainHeight(x + e, z);
  const hD = getTerrainHeight(x, z - e);
  const hU = getTerrainHeight(x, z + e);
  return target.set(hL - hR, 2 * e, hD - hU).normalize();
}

// High-detail crisp low-poly flat-shaded valley terrain with two-track patika, mud pits & rocky stretches
export function createValleyTerrain() {
  const group = new THREE.Group();

  const zStart = 85;
  const zEnd = -1310;
  const zSpan = zStart - zEnd;
  const xHalf = 114; // Relative to trail center!

  // Higher resolution mesh so winding patika, wheel ruts, mud dips & rocky bumps match getTerrainHeight closely
  const segZ = 520;
  const segX = 60;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    const z = zStart - tz * zSpan;
    const roadX = getRoadCenterX(z);

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      // Extra-dense X distribution near the narrow patika for super crisp ruts & organic trail edges
      const signed = (tx - 0.5) * 2; // -1..1
      const shaped = Math.sign(signed) * Math.pow(Math.abs(signed), 1.48);
      const x = roadX + shaped * xHalf;
      const y = getTerrainHeight(x, z);

      positions.push(x, y, z);
      uvs.push(tx, tz);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = (iz + 1) * (segX + 1) + ix;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const indexedGeo = new THREE.BufferGeometry();
  indexedGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexedGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  indexedGeo.setIndex(indices);

  // Non-indexed for crisp faceted low-poly flat shading
  const geo = indexedGeo.toNonIndexed();
  geo.computeVertexNormals();

  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const colors = new Float32Array(posAttr.count * 3);

  const cRutDirt = new THREE.Color(0xc5a87d);
  const cTrailLight = new THREE.Color(0xd5be96);
  const cTrailCenterMoss = new THREE.Color(0x9aa954);
  const cRoadEdge = new THREE.Color(0xaa8f66);
  const cMudDark = new THREE.Color(0x5b442f);
  const cMudDeep = new THREE.Color(0x453322);
  const cGravel = new THREE.Color(0x95918f);
  const cGravelDark = new THREE.Color(0x7c7880);
  const cGrassSun = new THREE.Color(0x8bb838);
  const cGrassMid = new THREE.Color(0x76a22f);
  const cGrassDeep = new THREE.Color(0x638928);
  const cRockPurple = new THREE.Color(0x7f7588);
  const cRockSlate = new THREE.Color(0x9592a1);
  const cOutpostPad = new THREE.Color(0xb8c0c8);
  const cRiverBed = new THREE.Color(0x3e4d40);
  const cRiverWetStone = new THREE.Color(0x48525b);
  const tmpColor = new THREE.Color();
  const tmpMix = new THREE.Color();

  for (let i = 0; i < posAttr.count; i += 3) {
    const cx = (posAttr.getX(i) + posAttr.getX(i + 1) + posAttr.getX(i + 2)) / 3;
    const cz = (posAttr.getZ(i) + posAttr.getZ(i + 1) + posAttr.getZ(i + 2)) / 3;
    const ny = normAttr.getY(i);

    const signedOff = getSignedRoadOffset(cx, cz);
    const dx = Math.abs(signedOff);
    const halfW = getTrailHalfWidth(cz);
    const edgeJitter = Math.sin(cz * 0.25 + cx * 0.14) * 0.55 + Math.cos(cz * 0.63) * 0.28;
    const effHalfW = halfW + edgeJitter;

    const { mud, rocky } = getHazardAt(cx, cz);
    const facetJitter = (Math.sin(cx * 1.7 + cz * 2.3) * 0.5 + 0.5) * 0.075 - 0.037;
    const zoneWarm = THREE.MathUtils.smoothstep(-cz, 740, 1080);

    // Outpost safe concrete/gravel pad
    if (cz < WORLD.GOAL_Z + 18 && cz > WORLD.GOAL_Z - 30 && dx < 20) {
      tmpColor.copy(cOutpostPad);
    } else if (Math.abs(cz - RIVER_CONFIG.Z) < RIVER_CONFIG.HALF_WIDTH + 1.2) {
      // River bed & wet rocky river banks continuously across the valley
      const rDist = Math.abs(cz - RIVER_CONFIG.Z) / (RIVER_CONFIG.HALF_WIDTH + 1.2);
      const rMix = Math.cos(rDist * Math.PI * 0.5);
      tmpMix.copy(cRiverWetStone).lerp(cRiverBed, Math.sin(cx * 0.5 + cz) * 0.5 + 0.5);
      tmpColor.copy(dx < effHalfW ? cRoadEdge : cGrassMid).lerp(tmpMix, rMix * 0.94);
    } else if (dx < effHalfW) {
      // Authentic two-track countryside patika: worn tire ruts + grassy/dusty center ridge
      const inRut =
        Math.exp(-Math.pow((signedOff + 1.35) / 0.8, 2)) +
        Math.exp(-Math.pow((signedOff - 1.35) / 0.8, 2));
      const inCenter = Math.exp(-Math.pow(signedOff / 0.82, 2));
      const mossPatch = (Math.sin(cz * 0.17 + cx * 0.23) * 0.5 + 0.5) * 0.52;

      tmpColor.copy(cTrailLight).lerp(cRutDirt, Math.min(1, inRut * 0.85));
      if (inCenter > 0.25 && cz < -26) {
        tmpColor.lerp(cTrailCenterMoss, inCenter * mossPatch);
      }

      // Edge dirt darkening
      const edgeT = THREE.MathUtils.smoothstep(dx, effHalfW * 0.65, effHalfW);
      tmpColor.lerp(cRoadEdge, edgeT * 0.55);

      // Blend rocky washout gravel
      if (rocky > 0.15) {
        const gMix = (Math.sin(cx * 0.7 + cz * 0.6) * 0.5 + 0.5);
        tmpMix.copy(cGravel).lerp(cGravelDark, gMix);
        tmpColor.lerp(tmpMix, Math.min(0.88, rocky * 0.82));
      }

      // Blend dark wet mud pit
      if (mud > 0.12) {
        tmpMix.copy(cMudDark).lerp(cMudDeep, mud);
        tmpColor.lerp(tmpMix, Math.min(0.95, mud * 1.15));
      }
    } else if (dx < effHalfW + 1.85) {
      // Organic grassy-dirt verge along patika edges
      const t = (dx - effHalfW) / 1.85;
      tmpColor.copy(cRoadEdge).lerp(cGrassSun, THREE.MathUtils.clamp(t, 0, 1));
      if (mud > 0.18) tmpColor.lerp(cMudDark, mud * 0.65);
      if (rocky > 0.25) tmpColor.lerp(cGravel, rocky * 0.45);
    } else if (ny < 0.81 && dx > 22) {
      // Steep rocky cliff walls (moodboard purple-gray facets!)
      const rockMix = (Math.sin(cx * 0.15 + cz * 0.12) + 1) * 0.5;
      tmpColor.copy(cRockPurple).lerp(cRockSlate, rockMix);
    } else {
      // Sunlit valley meadow
      const grassNoise = (Math.sin(cx * 0.08 + cz * 0.06) + 1) * 0.5;
      tmpColor.copy(cGrassSun).lerp(cGrassMid, grassNoise);
      if (dx > 36) tmpColor.lerp(cGrassDeep, 0.45);
      if (zoneWarm > 0) {
        tmpColor.offsetHSL(-0.045 * zoneWarm, -0.02 * zoneWarm, 0.01 * zoneWarm);
      }
    }

    tmpColor.offsetHSL(0, 0, facetJitter);

    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = tmpColor.r;
      colors[(i + k) * 3 + 1] = tmpColor.g;
      colors[(i + k) * 3 + 2] = tmpColor.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const terrainMesh = new THREE.Mesh(geo, mat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Distant iconic snow-capped low-poly mountains
  const mountainGroup = createDistantMountains();
  group.add(mountainGroup);

  return group;
}

function createDistantMountains() {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x7b7588,
    roughness: 0.95,
    flatShading: true,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.88,
    flatShading: true,
  });

  const peaks = [
    { x: -165, z: -1370, r: 95, h: 135 },
    { x: -55, z: -1420, r: 115, h: 165 },
    { x: 75, z: -1400, r: 105, h: 150 },
    { x: 195, z: -1360, r: 95, h: 128 },
    { x: -230, z: -980, r: 110, h: 120 },
    { x: 245, z: -920, r: 120, h: 130 },
    { x: -250, z: -500, r: 115, h: 110 },
    { x: 255, z: -480, r: 120, h: 118 },
  ];

  peaks.forEach((p, idx) => {
    const peak = new THREE.Group();
    const bodyGeo = new THREE.ConeGeometry(p.r, p.h, 6 + (idx % 3));
    const body = new THREE.Mesh(bodyGeo, baseMat);
    body.position.y = p.h * 0.5;
    peak.add(body);

    const capGeo = new THREE.ConeGeometry(p.r * 0.37, p.h * 0.37, 6 + (idx % 3));
    const cap = new THREE.Mesh(capGeo, snowMat);
    cap.position.y = p.h * 0.82;
    peak.add(cap);

    peak.position.set(p.x, 4, p.z);
    peak.rotation.y = idx * 0.85;
    group.add(peak);
  });

  return group;
}
