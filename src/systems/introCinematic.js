import * as THREE from 'three';
import { EscapeVehicle } from '../entities/vehicle.js';
import { createPlayerMeshParts, createZombieMeshParts } from '../entities/characterMeshes.js';
import { STAND_PIVOT_Y, ZOMBIE_VARIANTS } from '../entities/enemyClasses.js';
import {
  createPineTree,
  createSpruceTree,
  createBroadleafTree,
  createBoulder,
  createCampfire,
  createWoodenFence,
  createSignpost,
  createStump,
  createSolarBollard,
} from '../world/props.js';
import { disposeObject3D } from '../utils/dispose.js';

// ============================================================================
// Last Pulse — Vadi Kaçışı 2035 — Low-Poly Stylized Opening Cinematic
// Uses the real updated game character models (PlayerCharacter low-poly mesh,
// EscapeVehicle KAÇIŞ-35 with live cockpit & mirrors, Howler/Worker/Crawler/
// ZombieDog low-poly enemies, and valley forest props).
//
// 8-Beat Choreography (33.4s):
// 1. Chilly misty dawn (05:45): log cabin door opens -> protagonist exits
// 2. Walks to chopping stump -> grabs axe -> glances past KAÇIŞ-35 & solar bollard
// 3. Whistling stroll into misty pine/spruce woods (notes grow small -> big)
// 4. 3 crisp axe strikes into target pine tree with flying wood chips
// 5. Eerie growl & Howler alarm glow -> close-up brow furrow -> focus into mist
// 6. Howler screams -> Worker, Crawler & Infected Hound burst from between trees
// 7. Axe throw distraction -> sprint to KAÇIŞ-35 -> real door swings open & slams
// 8. 1st-person inside real KAÇIŞ-35 cockpit: cold battery crank fails, zombies
//    pound left driver glass & hound snarls by hood -> engine roars -> headlights
//    blaze -> accelerates down misty valley trail with live mirrors -> gameplay!
// ============================================================================

const TOTAL_DURATION = 33.4;

// Cheerful 9-note woodsman whistle tune (plays during 6.85s .. 11.1s)
const WHISTLE_MELODY = [
  { t: 6.95, freq: 880.0, glide: 987.8, dur: 0.34, sym: 'eighth' },
  { t: 7.42, freq: 1046.5, glide: null, dur: 0.28, sym: 'double' },
  { t: 7.82, freq: 1174.7, glide: 1318.5, dur: 0.36, sym: 'eighth' },
  { t: 8.32, freq: 1046.5, glide: null, dur: 0.3, sym: 'double' },
  { t: 8.76, freq: 987.8, glide: 880.0, dur: 0.34, sym: 'eighth' },
  { t: 9.25, freq: 1174.7, glide: null, dur: 0.28, sym: 'double' },
  { t: 9.66, freq: 1318.5, glide: 1174.7, dur: 0.38, sym: 'eighth' },
  { t: 10.2, freq: 1046.5, glide: null, dur: 0.28, sym: 'double' },
  { t: 10.62, freq: 880.0, glide: 987.8, dur: 0.38, sym: 'eighth' },
];

const NOTE_SVG = {
  eighth: `<svg viewBox="0 0 36 42" width="36" height="42" aria-hidden="true">
    <path d="M16 32V7L30 4V11L20 13V32" fill="none" stroke="#171d22" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M16 32V7L30 4V11L20 13V32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="12.5" cy="32.5" rx="7.2" ry="5.4" transform="rotate(-18 12.5 32.5)" fill="currentColor" stroke="#171d22" stroke-width="2.8"/>
  </svg>`,
  double: `<svg viewBox="0 0 46 42" width="46" height="42" aria-hidden="true">
    <path d="M13 31V9L37 5V27" fill="none" stroke="#171d22" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M13 31V9L37 5V27" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M13 15L37 11" stroke="#171d22" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M13 15L37 11" stroke="currentColor" stroke-width="2.0" stroke-linecap="round"/>
    <ellipse cx="10" cy="31.5" rx="6.6" ry="4.9" transform="rotate(-18 10 31.5)" fill="currentColor" stroke="#171d22" stroke-width="2.7"/>
    <ellipse cx="33.5" cy="27.5" rx="6.6" ry="4.9" transform="rotate(-18 33.5 27.5)" fill="currentColor" stroke="#171d22" stroke-width="2.7"/>
  </svg>`,
};

const NOTE_COLORS = ['#ffe680', '#fff3c4', '#9ce8de', '#ffd08a'];

// Smoothstep & easing helpers
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
function smooth01(v) {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}
function easeOutCubic(v) {
  const t = clamp01(v);
  return 1 - Math.pow(1 - t, 3);
}
function easeInOutQuad(v) {
  const t = clamp01(v);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
function seg(t, a, b) {
  return clamp01((t - a) / Math.max(0.0001, b - a));
}

function matFlat(color, roughness = 0.84, metalness = 0.0, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
    ...extra,
  });
}

// Soft radial fog wisp texture for layered morning mist
function createMistTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(208, 224, 240, 0.48)');
  grad.addColorStop(0.45, 'rgba(182, 200, 220, 0.24)');
  grad.addColorStop(1, 'rgba(155, 178, 202, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Soft glowing headlight cone alpha texture
function createBeamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255, 246, 214, 0.52)');
  grad.addColorStop(0.55, 'rgba(235, 240, 220, 0.16)');
  grad.addColorStop(1, 'rgba(210, 225, 230, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Window impact smudge / crack canvas texture for left driver window
function createWindowImpactTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Cold breath condensation clouds
  const fog1 = ctx.createRadialGradient(108, 128, 6, 108, 128, 68);
  fog1.addColorStop(0, 'rgba(230, 242, 250, 0.52)');
  fog1.addColorStop(1, 'rgba(230, 242, 250, 0)');
  ctx.fillStyle = fog1;
  ctx.fillRect(0, 0, 256, 256);

  const fog2 = ctx.createRadialGradient(178, 146, 5, 178, 146, 54);
  fog2.addColorStop(0, 'rgba(220, 236, 248, 0.44)');
  fog2.addColorStop(1, 'rgba(220, 236, 248, 0)');
  ctx.fillStyle = fog2;
  ctx.fillRect(0, 0, 256, 256);

  // Spiderweb impact crack lines
  const drawCrack = (cx, cy, r) => {
    ctx.strokeStyle = 'rgba(240, 250, 255, 0.85)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const midX = cx + Math.cos(a) * (r * 0.52) + Math.sin(i * 3) * 5;
      const midY = cy + Math.sin(a) * (r * 0.52) + Math.cos(i * 2) * 5;
      const endX = cx + Math.cos(a) * r;
      const endY = cy + Math.sin(a) * r;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(midX, midY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(240, 250, 255, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };

  drawCrack(96, 122, 42);
  drawCrack(168, 138, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const INTRO_VEH_ENV = {
  startX: 4.8,
  startZ: 4.0,
  startYaw: 0,
  getRoadCenterX: () => 4.8,
  getTerrainHeight: () => 0,
  getTerrainNormal: (_x, _z, target = new THREE.Vector3()) => target.set(0, 1, 0),
  getSurfaceInfo: () => ({ surface: 'trail', speedMult: 1, dragMult: 1, gripMult: 1, bumpiness: 0 }),
};

export class IntroCinematic {
  constructor({ sound, onComplete }) {
    this.sound = sound;
    this.onComplete = onComplete;

    this.active = false;
    this.time = 0;
    this.finished = false;
    this.isFirstPersonCockpit = false;
    this.firedEvents = new Set();
    this.lastStepTime = -1;
    this.lastBreathTime = -1;
    this.lastChimneyTime = -1;
    this.lastDustTime = -1;
    this._lastDashState = '';
    this._wheelSpin = 0;

    // DOM overlay references
    this.overlayEl = document.getElementById('intro-overlay');
    this.badgeTextEl = document.getElementById('intro-badge-text');
    this.notesLayer = document.getElementById('intro-notes-layer');
    this.sfxLayer = document.getElementById('intro-sfx-layer');
    this.fadeEl = document.getElementById('intro-fade');
    this.progressBarEl = document.getElementById('intro-progress-fill');
    this.captionEl = document.getElementById('intro-caption');

    // Active floating 2D screen-space musical notes & comic popups
    this.floatingNotes = [];
    this.floatingSfx = [];
    this.worldParticles = []; // 3D wood chips, cold breath puffs, chimney smoke, tire dust

    this.cameraShake = 0;
    this.treeShake = 0;
    this.windowCrackAlpha = 0;
    this.currentHeadlightLevel = 0;

    // Reusable vectors
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();

    this.mistTex = createMistTexture();
    this.beamTex = createBeamTexture();
    this.crackTex = createWindowImpactTexture();

    this._initScene();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    // Chilly early-morning dawn atmosphere aligned with Last Pulse timeOfDay ŞAFAK palette
    this.scene.background = new THREE.Color(0x5b6f8c);
    this.scene.fog = new THREE.FogExp2(0x70839c, 0.032);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 180);

    // Cool dawn hemisphere fill matching low-poly flat-shaded game lighting
    this.hemiLight = new THREE.HemisphereLight(0x9bb7de, 0x2c3b2a, 0.85);
    this.scene.add(this.hemiLight);

    // Low pale amber dawn sunlight grazing through misty pines
    this.dawnSun = new THREE.DirectionalLight(0xf6cfa4, 1.15);
    this.dawnSun.position.set(-24, 16, -20);
    this.dawnSun.castShadow = true;
    this.dawnSun.shadow.mapSize.set(2048, 2048);
    this.dawnSun.shadow.camera.near = 2;
    this.dawnSun.shadow.camera.far = 95;
    const sd = 28;
    this.dawnSun.shadow.camera.left = -sd;
    this.dawnSun.shadow.camera.right = sd;
    this.dawnSun.shadow.camera.top = sd;
    this.dawnSun.shadow.camera.bottom = -sd;
    this.dawnSun.shadow.bias = -0.0005;
    this.scene.add(this.dawnSun);

    // Soft cool rim light so flat-shaded low-poly facets read sharply in dawn haze
    const rimLight = new THREE.DirectionalLight(0x7da6d6, 0.42);
    rimLight.position.set(18, 12, 22);
    this.scene.add(rimLight);

    this._buildEnvironment();
    this._buildLogCabin();
    this._buildStumpAndWoodpile();
    this._buildTargetChoppingTree();
    this._buildAxe();
    this._buildRealPickupAndCockpit();
    this._buildPlayerActor();
    this._buildEnemies();
    this._buildMistLayers();
  }

  _buildEnvironment() {
    // Low-poly faceted terrain: flat clearing gently rising into frosted dawn valley hills
    const groundGeo = new THREE.PlaneGeometry(150, 175, 56, 66);
    groundGeo.rotateX(-Math.PI / 2);
    const nonIdx = groundGeo.toNonIndexed();
    groundGeo.dispose();
    const pos = nonIdx.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const cFrostGrass = new THREE.Color(0x55753d);
    const cDeepMoss = new THREE.Color(0x3f5b34);
    const cPathDirt = new THREE.Color(0x7d6852);
    const cFrostPatch = new THREE.Color(0x90a3b2);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 3) {
      let cx = 0;
      let cz = 0;
      for (let k = 0; k < 3; k++) {
        const vx = pos.getX(i + k);
        const vz = pos.getZ(i + k);
        const distClearing = Math.hypot(vx + 2, vz - 1);
        const distRoad = Math.abs(vx - 4.8);
        let h = 0;
        if (distClearing > 18 && !(vz < 12 && distRoad < 5.6)) {
          const blend = smooth01((distClearing - 18) / 14);
          h =
            (Math.sin(vx * 0.12 + vz * 0.08) * 1.65 +
              Math.cos(vx * 0.07 - vz * 0.11) * 1.45 +
              Math.max(0, (distClearing - 24) * 0.13)) *
            blend;
        }
        pos.setY(i + k, h);
        cx += vx / 3;
        cz += vz / 3;
      }

      const onRoad = cz < 9.5 && Math.abs(cx - 4.8) < 3.15;
      const onYardPath =
        Math.hypot(cx - 0, cz - 7.0) < 3.6 ||
        (Math.abs((cx + 1.5) * 0.72 + (cz - 4.0) * -0.68) < 1.35 &&
          cz < 6.5 &&
          cz > -5.5 &&
          cx < 1 &&
          cx > -9.5);
      const frostNoise = (Math.sin(cx * 0.35 + cz * 0.42) + 1) * 0.5;

      if (onRoad || onYardPath) {
        tmp.copy(cPathDirt);
        if (frostNoise > 0.74) tmp.lerp(cFrostPatch, 0.18);
      } else {
        tmp.copy(cFrostGrass).lerp(cDeepMoss, (Math.sin(cx * 0.22 - cz * 0.19) + 1) * 0.5);
        if (frostNoise > 0.68) tmp.lerp(cFrostPatch, 0.26);
      }

      for (let k = 0; k < 3; k++) {
        colors[(i + k) * 3] = tmp.r;
        colors[(i + k) * 3 + 1] = tmp.g;
        colors[(i + k) * 3 + 2] = tmp.b;
      }
    }

    nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    nonIdx.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      flatShading: true,
    });
    const ground = new THREE.Mesh(nonIdx, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Deterministic valley forest using authentic game tree models (Pine, Spruce, Broadleaf)
    let seed = 40291;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const makeForestTree = (scale, forceSpruce = false) => {
      if (forceSpruce || rand() < 0.42) {
        return createSpruceTree(scale * 0.85, rand() < 0.5 ? 0 : 1);
      }
      if (rand() < 0.16) {
        return createBroadleafTree(scale * 0.88, false);
      }
      return createPineTree(scale, rand() < 0.5 ? 0 : 1);
    };

    // Key framing pines & spruces around zombie ambush lane so the pack bursts FROM BETWEEN trees!
    const ambushTrees = [
      [-14.8, -12.6, 1.25, true],
      [-11.3, -13.2, 1.15, false],
      [-7.7, -12.8, 1.22, true],
      [-13.5, -16.4, 1.38, true],
      [-9.3, -17.0, 1.32, false],
      [-16.4, -9.2, 1.2, false],
      [-5.9, -9.8, 1.08, false],
      // Framing backdrop behind cabin
      [-6.8, 13.5, 1.26, true],
      [6.5, 14.2, 1.2, false],
      [-3.5, 17.6, 1.42, true],
      [2.9, 18.2, 1.36, true],
      [9.4, 10.6, 1.18, false],
    ];
    ambushTrees.forEach(([x, z, s, sp]) => {
      const tree = makeForestTree(s, sp);
      tree.position.set(x, 0, z);
      tree.rotation.y = rand() * Math.PI * 2;
      this.scene.add(tree);
    });

    // Trees lining the valley escape road ahead (-Z) so accelerating forward feels fast & authentic!
    for (let z = -6; z > -84; z -= 5.8) {
      [-1, 1].forEach((side) => {
        const tx = 4.8 + side * (4.5 + rand() * 3.8);
        const tz = z + (rand() - 0.5) * 2.4;
        if (Math.hypot(tx + 9.4, tz + 4.6) < 4.5) return;
        if (tx > -11 && tx < 1.5 && tz > -9 && tz < 8) return;
        const tree = makeForestTree(0.95 + rand() * 0.58);
        tree.position.set(tx, 0, tz);
        tree.rotation.y = rand() * Math.PI * 2;
        this.scene.add(tree);
      });
    }

    // Outer background forest ring
    for (let i = 0; i < 66; i++) {
      const angle = (i / 66) * Math.PI * 2 + (rand() - 0.5) * 0.14;
      const dist = 16.5 + rand() * 24;
      const tx = Math.cos(angle) * dist - 2;
      const tz = Math.sin(angle) * dist - 1;
      if (Math.abs(tx - 4.8) < 4.8 && tz < 10) continue;
      if (tx > -13 && tx < 8 && tz > -12 && tz < 14) continue;
      const tree = makeForestTree(0.95 + rand() * 0.65);
      tree.position.set(tx, 0, tz);
      tree.rotation.y = rand() * Math.PI * 2;
      this.scene.add(tree);
    }

    // Authentic valley props: boulders, wooden yard fences, campfire, signpost & 2035 EV solar bollards!
    [
      [-5.8, 9.2, 0.95, false],
      [-7.4, 3.2, 0.8, true],
      [9.6, 5.6, 1.15, false],
      [-12.8, -2.0, 0.95, true],
    ].forEach(([rx, rz, rr, purple]) => {
      const b = createBoulder(rr, purple);
      b.position.set(rx, 0, rz);
      b.rotation.y = rand() * Math.PI * 2;
      this.scene.add(b);
    });

    // Warm morning campfire smoldering beside the cabin yard
    this.campfire = createCampfire();
    this.campfire.position.set(2.35, 0, 8.6);
    this.scene.add(this.campfire);
    this.campfireFlame = this.campfire.getObjectByName('campfireFlame');
    this.campfireLight = new THREE.PointLight(0xff8c3a, 1.8, 10, 1.6);
    this.campfireLight.position.set(2.35, 1.05, 8.6);
    this.scene.add(this.campfireLight);

    // Rustic perimeter fence framing cabin side
    const fenceL = createWoodenFence(4.0);
    fenceL.position.set(-4.8, 0, 10.6);
    fenceL.rotation.y = 0.25;
    const fenceR = createWoodenFence(3.8);
    fenceR.position.set(7.8, 0, 8.4);
    fenceR.rotation.y = -0.32;
    this.scene.add(fenceL, fenceR);

    // Valley trail signpost & 2035 solar reflector bollards lining the escape trail (links to 2035 world!)
    const sign = createSignpost();
    sign.position.set(8.2, 0, -2.6);
    sign.rotation.y = -0.4;
    this.scene.add(sign);

    // Solar EV charging bollard right next to parked KAÇIŞ-35 + trail bollards down the escape road
    const yardBollard = createSolarBollard();
    yardBollard.position.set(6.85, 0, 2.55);
    this.scene.add(yardBollard);

    for (let bz = -8; bz >= -68; bz -= 15) {
      const bL = createSolarBollard();
      bL.position.set(4.8 - 3.65, 0, bz);
      const bR = createSolarBollard();
      bR.position.set(4.8 + 3.65, 0, bz);
      this.scene.add(bL, bR);
    }
  }

  _buildLogCabin() {
    // Stylized low-poly wooden log cabin matching garageScene & props.js aesthetic at (0, 0, 12) facing -Z
    this.cabinGroup = new THREE.Group();
    this.cabinGroup.position.set(0, 0, 12.0);
    this.scene.add(this.cabinGroup);

    const logMat = matFlat(0x7c4e2e, 0.9);
    const logDarkMat = matFlat(0x5c3820, 0.92);
    const plankMat = matFlat(0x9a673c, 0.88);
    const roofMat = matFlat(0x3b424c, 0.82, 0.14);
    const frostRoofMat = matFlat(0x94a7b8, 0.78);
    const stoneMat = matFlat(0x747986, 0.94);
    const warmGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffd27d,
      emissive: 0xffa63a,
      emissiveIntensity: 1.35,
      flatShading: true,
    });
    const interiorWallMat = matFlat(0x8e5930, 0.88, 0, {
      emissive: 0x5c3312,
      emissiveIntensity: 0.75,
    });
    const ironMat = matFlat(0x262c34, 0.55, 0.55);

    // Stone foundation plinth + porch deck
    const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.28, 2.2), plankMat);
    porchDeck.position.set(0, 0.14, -3.15);
    porchDeck.receiveShadow = true;
    this.cabinGroup.add(porchDeck);

    const step = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.62), logMat);
    step.position.set(0, 0.08, -4.45);
    step.receiveShadow = true;
    this.cabinGroup.add(step);

    // Main cabin walls (open doorway)
    const leftFront = new THREE.Mesh(new THREE.BoxGeometry(2.15, 3.15, 0.42), logMat);
    leftFront.position.set(-1.7, 1.58, -2.05);
    leftFront.castShadow = true;
    leftFront.receiveShadow = true;
    this.cabinGroup.add(leftFront);

    const rightFront = leftFront.clone();
    rightFront.position.x = 1.7;
    this.cabinGroup.add(rightFront);

    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.44), logMat);
    doorHeader.position.set(0, 2.78, -2.05);
    doorHeader.castShadow = true;
    this.cabinGroup.add(doorHeader);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.15, 0.45), logMat);
    backWall.position.set(0, 1.58, 2.2);
    backWall.castShadow = true;
    this.cabinGroup.add(backWall);

    const sideWallL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.15, 4.5), logMat);
    sideWallL.position.set(-2.65, 1.58, 0.1);
    sideWallL.castShadow = true;
    const sideWallR = sideWallL.clone();
    sideWallR.position.x = 2.65;
    this.cabinGroup.add(sideWallL, sideWallR);

    // Horizontal log-cabin timber ridges on the front facade
    const logGeo = new THREE.CylinderGeometry(0.21, 0.21, 2.42, 7);
    logGeo.rotateZ(Math.PI / 2);
    for (let row = 0; row < 7; row++) {
      const ly = 0.36 + row * 0.42;
      const mat = row % 2 === 0 ? logMat : logDarkMat;
      const logL = new THREE.Mesh(logGeo, mat);
      logL.position.set(-1.82, ly, -2.2);
      const logR = new THREE.Mesh(logGeo, mat);
      logR.position.set(1.82, ly, -2.2);
      this.cabinGroup.add(logL, logR);
    }

    // Warm lit cabin interior floor & cozy backdrop visible when door swings open
    const intFloor = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.28, 4.1), interiorWallMat);
    intFloor.position.set(0, 0.14, 0.05);
    const intBack = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.9, 0.15), interiorWallMat);
    intBack.position.set(0, 1.6, 1.9);
    this.cabinGroup.add(intFloor, intBack);

    // Door frame trim
    const jambGeo = new THREE.BoxGeometry(0.16, 2.38, 0.5);
    const jambL = new THREE.Mesh(jambGeo, logDarkMat);
    jambL.position.set(-0.68, 1.44, -2.08);
    const jambR = jambL.clone();
    jambR.position.x = 0.68;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 0.52), logDarkMat);
    lintel.position.set(0, 2.54, -2.08);
    this.cabinGroup.add(jambL, jambR, lintel);

    // Hinged Wooden Front Door (pivoted on LEFT jamb x = -0.60 so it swings cleanly inward!)
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(-0.6, 1.38, -2.08);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.24, 0.12), plankMat);
    doorLeaf.position.set(0.6, 0, 0);
    doorLeaf.castShadow = true;
    this.doorPivot.add(doorLeaf);

    const brace1 = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.15, 0.15), logDarkMat);
    brace1.position.set(0.6, 0.64, -0.02);
    const brace2 = brace1.clone();
    brace2.position.y = -0.64;
    const knob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.072, 0), matFlat(0xe6b44c, 0.4, 0.55));
    knob.position.set(1.04, -0.06, -0.1);
    const hinge1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.15), ironMat);
    hinge1.position.set(0.16, 0.64, -0.02);
    const hinge2 = hinge1.clone();
    hinge2.position.y = -0.64;
    this.doorPivot.add(brace1, brace2, knob, hinge1, hinge2);
    this.cabinGroup.add(this.doorPivot);

    // Pitched A-frame cabin roof overhanging the porch + frost edge highlights
    const roofGeo = new THREE.CylinderGeometry(4.05, 4.05, 6.8, 3);
    roofGeo.rotateX(-Math.PI / 2);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.scale.set(1.04, 0.48, 1.0);
    roof.position.set(0, 4.02, -0.8);
    roof.castShadow = true;
    this.cabinGroup.add(roof);

    const frostGeo = new THREE.CylinderGeometry(3.85, 3.85, 6.86, 3);
    frostGeo.rotateX(-Math.PI / 2);
    const frostCap = new THREE.Mesh(frostGeo, frostRoofMat);
    frostCap.scale.set(0.96, 0.46, 1.0);
    frostCap.position.set(0, 4.14, -0.8);
    this.cabinGroup.add(frostCap);

    // Roof solar strip (subtle 2035 off-grid cabin touch!)
    const cabinSolar = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.07, 1.9),
      matFlat(0x1b3b6f, 0.3, 0.48)
    );
    cabinSolar.position.set(-1.35, 3.92, -0.9);
    cabinSolar.rotation.z = 0.52;
    this.cabinGroup.add(cabinSolar);

    // Porch posts
    [-2.55, 2.55].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.95, 0.24), logDarkMat);
      post.position.set(px, 1.65, -3.95);
      post.castShadow = true;
      this.cabinGroup.add(post);
    });

    // Warm frosted cabin windows flanking the doorway
    [-1.72, 1.72].forEach((wx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.98, 0.14), logDarkMat);
      frame.position.set(wx, 1.72, -2.31);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.16), warmGlowMat);
      pane.position.set(wx, 1.72, -2.32);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.84, 0.19), logDarkMat);
      crossV.position.set(wx, 1.72, -2.32);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.19), logDarkMat);
      crossH.position.set(wx, 1.72, -2.32);
      this.cabinGroup.add(frame, pane, crossV, crossH);
    });

    // Hanging porch lantern beside doorway
    const lanternGlass = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), warmGlowMat);
    lanternGlass.position.set(1.05, 2.38, -2.55);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 6), ironMat);
    lanternCap.position.set(1.05, 2.56, -2.55);
    this.cabinGroup.add(lanternGlass, lanternCap);

    // Stone chimney (emits pale morning woodsmoke!)
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.5, 0.85), stoneMat);
    chimney.position.set(1.65, 4.85, 0.4);
    chimney.castShadow = true;
    this.cabinGroup.add(chimney);
    this.chimneyAnchor = new THREE.Vector3(1.65, 6.18, 12.4);

    // Warm golden light spilling out of the cabin doorway & porch lantern
    this.cabinWarmLight = new THREE.PointLight(0xffb55a, 3.6, 13, 1.35);
    this.cabinWarmLight.position.set(0, 1.9, -1.2);
    this.cabinGroup.add(this.cabinWarmLight);

    const porchLanternLight = new THREE.PointLight(0xffbe68, 1.6, 8, 1.6);
    porchLanternLight.position.set(1.05, 2.35, -2.85);
    this.cabinGroup.add(porchLanternLight);
  }

  _buildStumpAndWoodpile() {
    // Authentic game stump prop + neat stacked firewood at (-2.4, 0, 5.2)
    this.stumpPos = new THREE.Vector3(-2.4, 0, 5.2);
    const g = new THREE.Group();
    g.position.copy(this.stumpPos);

    const stump = createStump();
    stump.scale.setScalar(1.04);
    g.add(stump);

    const logMat = matFlat(0x7c5032, 0.9);
    const logGeo = new THREE.CylinderGeometry(0.13, 0.14, 0.84, 6);
    logGeo.rotateX(Math.PI / 2);
    [
      [-0.88, 0.14, 0.2],
      [-1.12, 0.14, 0.15],
      [-1.0, 0.35, 0.18],
    ].forEach(([lx, ly, lz]) => {
      const lg = new THREE.Mesh(logGeo, logMat);
      lg.position.set(lx, ly, lz);
      lg.rotation.y = 0.25;
      lg.castShadow = true;
      g.add(lg);
    });

    this.scene.add(g);
  }

  _buildTargetChoppingTree() {
    // Target pine tree at (-9.4, 0, -4.6) matching props.js palette with thick accessible lower trunk & live chop notch
    this.chopTreePos = new THREE.Vector3(-9.4, 0, -4.6);
    this.chopTreePivot = new THREE.Group();
    this.chopTreePivot.position.copy(this.chopTreePos);

    const trunkMat = matFlat(0x5c3c28, 0.92);
    const pineDark = matFlat(0x4c6e26, 0.88);
    const pineMid = matFlat(0x6c902a, 0.86);
    const pineLight = matFlat(0x88ae34, 0.85);
    const notchMat = matFlat(0xdfb882, 0.84);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 3.6, 7), trunkMat);
    trunk.position.y = 1.8;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.chopTreePivot.add(trunk);

    this.chopNotch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.42), notchMat);
    this.chopNotch.position.set(0.42, 1.12, 0);
    this.chopNotch.rotation.z = 0.35;
    this.chopNotch.visible = false;
    this.chopTreePivot.add(this.chopNotch);

    const foliageMats = [pineDark, pineMid, pineMid, pineLight];
    for (let i = 0; i < 4; i++) {
      const frac = i / 3;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.35 - frac * 1.22, 2.32 - frac * 0.24, 7),
        foliageMats[i]
      );
      cone.position.y = 3.55 + i * 1.32;
      cone.rotation.y = i * 0.55;
      cone.castShadow = true;
      cone.receiveShadow = true;
      this.chopTreePivot.add(cone);
    }

    this.scene.add(this.chopTreePivot);
  }

  _buildAxe() {
    this.axeGroup = new THREE.Group();
    const handleMat = matFlat(0xa66d3f, 0.86);
    const wrapMat = matFlat(0x2b2420, 0.9);
    const steelMat = matFlat(0x98a6b5, 0.38, 0.62);
    const edgeMat = matFlat(0xe6eef6, 0.28, 0.72);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.94, 6), handleMat);
    handle.position.set(0, 0.42, 0);
    handle.castShadow = true;
    this.axeGroup.add(handle);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.24, 6), wrapMat);
    grip.position.set(0, 0.08, 0);
    this.axeGroup.add(grip);

    const headBase = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.22, 0.28), steelMat);
    headBase.position.set(0, 0.8, -0.08);
    headBase.castShadow = true;
    this.axeGroup.add(headBase);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.19), edgeMat);
    blade.position.set(0, 0.8, -0.23);
    blade.castShadow = true;
    this.axeGroup.add(blade);

    this.scene.add(this.axeGroup);
  }

  _buildRealPickupAndCockpit() {
    // Use the ACTUAL updated EscapeVehicle (KAÇIŞ-35 Pickup) for BOTH exterior & 1st-person cockpit!
    this.pickupPos = new THREE.Vector3(4.8, 0, 4.0);
    this.vehicle = new EscapeVehicle(this.scene, INTRO_VEH_ENV, {
      modelId: 'pickup',
      paintHex: 0xd97925,
    });
    this.vehicle.setDriverVisible(false);
    this.vehicle.setHandsVisible(false);
    this.vehicle.setPose(this.pickupPos.x, this.pickupPos.z, 0);

    const L = this.vehicle.layout;

    // 1. Subtle cockpit interior dome light + warning red dashboard glow for cranking drama
    this.cabLight = new THREE.PointLight(0x88b4da, 0.0, 4.2, 1.5);
    this.cabLight.position.set(-0.22, L.roofY - 0.14, L.seatZ - 0.18);
    this.vehicle.bodyPivot.add(this.cabLight);

    // 2. Ignition Key Cylinder + Animated Key mounted right beside real steering column
    const trimMat = matFlat(0x3a4550, 0.65, 0.25);
    const keyMetalMat = matFlat(0xd6dfe8, 0.32, 0.72);
    const fobMat = matFlat(0x181e24, 0.75);

    this.cockpitExtras = new THREE.Group();
    this.cockpitExtras.visible = false;
    this.vehicle.bodyPivot.add(this.cockpitExtras);

    const ignHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.055, 8), trimMat);
    ignHousing.rotation.z = Math.PI / 2;
    ignHousing.position.set(L.driverX + 0.14, L.sillY - 0.1, L.dashZ + 0.29);
    this.cockpitExtras.add(ignHousing);

    this.ignitionKeyPivot = new THREE.Group();
    this.ignitionKeyPivot.position.set(L.driverX + 0.165, L.sillY - 0.1, L.dashZ + 0.29);
    const keyBlade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.014, 0.022), keyMetalMat);
    keyBlade.position.x = 0.024;
    const keyFob = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.04, 0.024), fobMat);
    keyFob.position.x = 0.06;
    this.ignitionKeyPivot.add(keyBlade, keyFob);
    this.cockpitExtras.add(this.ignitionKeyPivot);

    // 3. First-Person Driver Hands (matching PlayerCharacter red jacket 0xe84a43 + skin 0xf7c59f)
    const sleeveMat = matFlat(0xe84a43, 0.72);
    const cuffMat = matFlat(0x1e3a5f, 0.78);
    const skinMat = matFlat(0xf7c59f, 0.78);

    this.fpLeftHand = new THREE.Group();
    this.fpLeftHand.position.set(L.driverX - 0.19, L.sillY - 0.02, L.dashZ + 0.42);
    const lHand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.058, 0), skinMat);
    const lCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.05, 7), cuffMat);
    lCuff.rotation.x = Math.PI / 2;
    lCuff.position.set(-0.02, -0.02, 0.07);
    const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.062, 0.38, 7), sleeveMat);
    lSleeve.rotation.set(Math.PI / 2 + 0.34, 0, -0.22);
    lSleeve.position.set(-0.08, -0.1, 0.24);
    this.fpLeftHand.add(lHand, lCuff, lSleeve);
    this.cockpitExtras.add(this.fpLeftHand);

    this.fpRightHand = new THREE.Group();
    this.fpRightHand.position.set(L.driverX + 0.24, L.sillY - 0.1, L.dashZ + 0.33);
    const rHand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.058, 0), skinMat);
    const rCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.05, 7), cuffMat);
    rCuff.rotation.x = Math.PI / 2;
    rCuff.position.set(0.02, -0.02, 0.07);
    const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.062, 0.38, 7), sleeveMat);
    rSleeve.rotation.set(Math.PI / 2 + 0.36, 0, 0.28);
    rSleeve.position.set(0.09, -0.1, 0.24);
    this.fpRightHand.add(rHand, rCuff, rSleeve);
    this.cockpitExtras.add(this.fpRightHand);

    // 4. Translucent Impact Crack & Cold-Breath Overlay right inside the real left driver window
    const cabMidZ = (L.cabStartZ + L.cabEndZ) * 0.5;
    const winH = L.roofY - L.sillY;
    this.windowCrackMat = new THREE.MeshBasicMaterial({
      map: this.crackTex,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const windowCrackMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.16, winH - 0.1), this.windowCrackMat);
    windowCrackMesh.rotation.y = Math.PI / 2;
    windowCrackMesh.position.set(-(L.cabW * 0.5 - 0.115), L.sillY + winH * 0.5, cabMidZ);
    this.cockpitExtras.add(windowCrackMesh);

    // 5. Volumetric dawn mist Headlight Cones attached to KAÇIŞ-35 nose
    const beamGeo = new THREE.ConeGeometry(2.55, 16, 12, 1, true);
    beamGeo.translate(0, -8, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.headlightBeamMat = new THREE.MeshBasicMaterial({
      map: this.beamTex,
      color: 0xfff1c4,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamL = new THREE.Mesh(beamGeo, this.headlightBeamMat);
    beamL.position.set(-0.88, 1.14, -2.66);
    const beamR = beamL.clone();
    beamR.position.x = 0.88;
    this.vehicle.bodyPivot.add(beamL, beamR);

    this.headlightPoint = new THREE.PointLight(0xffe9b5, 0.0, 26, 1.2);
    this.headlightPoint.position.set(0, 1.4, -7.2);
    this.vehicle.bodyPivot.add(this.headlightPoint);
  }

  _drawIntroDashboard(mode, speedKmh = 0, flick = false) {
    const ctx = this.vehicle._dashCtx;
    if (!ctx) return;

    ctx.fillStyle = '#0c1317';
    ctx.fillRect(0, 0, 256, 128);

    if (mode === 'off') {
      ctx.strokeStyle = '#25323a';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, 248, 120);
      ctx.fillStyle = '#5c2626';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText('KAÇIŞ-35 · BEKLEME', 34, 56);
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('SOĞUK BAŞLATMA', 62, 82);
    } else if (mode === 'crank') {
      ctx.strokeStyle = flick ? '#ef4444' : '#582020';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, 248, 120);
      ctx.fillStyle = flick ? '#f87171' : '#7f1d1d';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText('MARŞ HATASI', 36, 54);
      ctx.fillStyle = flick ? '#fbbf24' : '#451a03';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('AKÜ SOĞUK · TEKRAR DENE', 38, 86);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(24, 100, 208, 12);
      ctx.fillStyle = flick ? '#ef4444' : '#7f1d1d';
      ctx.fillRect(26, 102, flick ? 54 : 28, 8);
    } else {
      // Running! Matches EscapeVehicle's authentic live digital cluster
      this.vehicle._drawDashboardTexture(speedKmh);
      return;
    }
    this.vehicle._dashTex.needsUpdate = true;
  }

  _buildPlayerActor() {
    // Build protagonist from the EXACT updated low-poly createPlayerMeshParts()!
    const parts = createPlayerMeshParts();
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Legs stay directly on bodyPivot at y = 0.62
    bodyPivot.add(parts.legL, parts.legR);

    // Reparent upper body onto torsoPivot (y = 0.68) so torso twists & leans carry arms + head + backpack cleanly!
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.68, 0);
    bodyPivot.add(torsoPivot);

    parts.torso.position.y -= 0.68; // 0.26
    parts.armL.position.y -= 0.68; // 0.50
    parts.armR.position.y -= 0.68; // 0.50
    parts.headGroup.position.y -= 0.68; // 0.80
    torsoPivot.add(parts.torso, parts.armL, parts.armR, parts.headGroup);

    // Subtle chilly-morning scarf draped over collar (fluttering tail behind jacket!)
    const scarfTeal = matFlat(0x1f7278, 0.88);
    const scarfCream = matFlat(0xf0e4ce, 0.88);
    const scarfWrap = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.052, 5, 10), scarfTeal);
    scarfWrap.rotation.x = Math.PI / 2;
    scarfWrap.position.y = 0.27;
    parts.torso.add(scarfWrap);

    const scarfTail1 = new THREE.Group();
    scarfTail1.position.set(-0.14, 0.53, 0.14);
    const st1 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28, 0.055), scarfTeal);
    st1.position.y = -0.14;
    const stStripe = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.055, 0.06), scarfCream);
    stStripe.position.y = -0.22;
    scarfTail1.add(st1, stStripe);

    const scarfTail2 = new THREE.Group();
    scarfTail2.position.set(0, -0.27, 0);
    const st2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.05), scarfTeal);
    st2.position.y = -0.1;
    scarfTail2.add(st2);
    scarfTail1.add(scarfTail2);
    torsoPivot.add(scarfTail1);

    // Right hand anchor on player's low-poly hand (y = -0.49) for holding & swinging axe
    const rightHandAnchor = new THREE.Group();
    rightHandAnchor.position.set(0, -0.49, -0.05);
    parts.armR.add(rightHandAnchor);

    // Enrich sculpted low-poly head with expressive articulated eyebrows, rosy cheeks, and animated mouth!
    const headPivot = parts.headGroup;
    const browMat = matFlat(0x2e1d12, 0.88);
    const cheekMat = matFlat(0xe6897b, 0.82);
    const mouthDarkMat = new THREE.MeshBasicMaterial({ color: 0x261714 });

    const cheekL = new THREE.Mesh(new THREE.IcosahedronGeometry(0.042, 0), cheekMat);
    cheekL.scale.set(1.2, 0.65, 0.4);
    cheekL.position.set(-0.145, -0.02, -0.205);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.145;
    headPivot.add(cheekL, cheekR);

    // Articulated eyebrows right beneath the navy explorer cap visor
    const browGeo = new THREE.BoxGeometry(0.12, 0.034, 0.036);
    const browLPivot = new THREE.Group();
    browLPivot.position.set(-0.095, 0.104, -0.242);
    browLPivot.add(new THREE.Mesh(browGeo, browMat));

    const browRPivot = new THREE.Group();
    browRPivot.position.set(0.095, 0.104, -0.242);
    browRPivot.add(new THREE.Mesh(browGeo, browMat));

    const browCrease = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.02), matFlat(0xc88a68, 0.85));
    browCrease.position.set(0, 0.075, -0.242);
    browCrease.visible = false;
    headPivot.add(browLPivot, browRPivot, browCrease);

    // Animated mouth variants (Neutral / Whistling "O" / Tense Frown / Alarmed Gasp)
    const mouthNeutral = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.026, 0.025), mouthDarkMat);
    mouthNeutral.position.set(0, -0.108, -0.228);

    const mouthWhistle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.014, 6, 12), mouthDarkMat);
    mouthWhistle.position.set(0, -0.105, -0.232);
    mouthWhistle.visible = false;

    const mouthTense = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.03, 0.025), mouthDarkMat);
    mouthTense.position.set(0, -0.112, -0.228);
    mouthTense.rotation.z = 0.09;
    mouthTense.visible = false;

    const mouthSurprise = new THREE.Mesh(new THREE.IcosahedronGeometry(0.052, 0), mouthDarkMat);
    mouthSurprise.scale.set(0.95, 1.15, 0.55);
    mouthSurprise.position.set(0, -0.112, -0.228);
    mouthSurprise.visible = false;

    headPivot.add(mouthNeutral, mouthWhistle, mouthTense, mouthSurprise);

    const mouthAnchor = new THREE.Object3D();
    mouthAnchor.position.set(0, -0.105, -0.28);
    headPivot.add(mouthAnchor);

    this.scene.add(root);

    this.man = {
      root,
      bodyPivot,
      torsoPivot,
      headPivot,
      legL: parts.legL,
      legR: parts.legR,
      armL: parts.armL,
      armR: parts.armR,
      packLightMat: parts.packLightMat,
      rightHandAnchor,
      scarfTail1,
      scarfTail2,
      browLPivot,
      browRPivot,
      browCrease,
      pupilL: parts.pupL,
      pupilR: parts.pupR,
      mouthNeutral,
      mouthWhistle,
      mouthTense,
      mouthSurprise,
      mouthAnchor,
    };
  }

  _buildEnemyFromVariant(variantId, overrides = null) {
    const base = ZOMBIE_VARIANTS.find((v) => v.id === variantId) || ZOMBIE_VARIANTS[0];
    const parts = createZombieMeshParts(base, STAND_PIVOT_Y);

    // Ensure crisp, unmistakable silhouette colors for the cinematic actors
    if (overrides) {
      if (overrides.skinHex !== undefined && parts.skinMat) parts.skinMat.color.setHex(overrides.skinHex);
      if (overrides.shirtHex !== undefined && parts.shirtMat) parts.shirtMat.color.setHex(overrides.shirtHex);
    }

    const basePivotY = parts.isQuadruped ? 0.46 : STAND_PIVOT_Y;
    const baseJawY = parts.jaw ? parts.jaw.position.y : -0.2;
    this.scene.add(parts.group);
    return {
      root: parts.group,
      parts,
      basePivotY,
      baseJawY,
    };
  }

  _buildEnemies() {
    // 1. Hunched Crawler Zombie (iconic moss-green hunchback with glowing yellow eyes)
    this.zombie1 = this._buildEnemyFromVariant('crawler', {
      skinHex: 0x62a022,
      shirtHex: 0x456b22,
    });
    // 2. Valley Worker Zombie (iconic orange construction hardhat & headlamp)
    this.zombie2 = this._buildEnemyFromVariant('worker', {
      skinHex: 0x4db86a,
      shirtHex: 0xea6a18,
    });
    // 3. Howler Zombie (tall pale screamer with pulsing crimson throat sac that alerts the pack!)
    this.howler = this._buildEnemyFromVariant('howler');
    // 4. Infected Zombie Dog (mutant hound with red dorsal spines!)
    this.zombieDog = this._buildEnemyFromVariant('zombie_dog');

    // Warm crimson point light on Howler throat so it eerily illuminates the morning mist!
    this.howlerGlow = new THREE.PointLight(0xf43f5e, 0.0, 9.5, 1.5);
    this.howlerGlow.position.set(0, 1.45, -0.35);
    this.howler.root.add(this.howlerGlow);

    this.zombie1.root.visible = false;
    this.zombie2.root.visible = false;
    this.howler.root.visible = false;
    this.zombieDog.root.visible = false;
  }

  _buildMistLayers() {
    this.mistSprites = [];
    const mistCoords = [
      [-6, 1.6, 8, 9.5],
      [4, 1.5, 9, 10.0],
      [-2, 1.4, 2, 11.0],
      [-8, 1.7, -1, 10.5],
      [-12, 1.8, -8, 12.0],
      [-8, 1.9, -12, 11.5],
      [-14, 1.7, -14, 12.5],
      [1, 1.5, -5, 10.5],
      [6, 1.6, -10, 12.0],
      [4, 1.8, -20, 14.0],
      [6, 1.8, -32, 14.0],
      [3, 1.8, -44, 15.0],
      [-3, 1.4, 14, 11.0],
      [9, 1.6, 2, 10.0],
    ];
    mistCoords.forEach(([x, y, z, scale], idx) => {
      const mat = new THREE.SpriteMaterial({
        map: this.mistTex,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(x, y, z);
      sp.scale.set(scale * 1.45, scale * 0.52, 1);
      this.scene.add(sp);
      this.mistSprites.push({ sp, baseX: x, phase: idx * 1.15, speed: 0.25 + (idx % 3) * 0.12 });
    });
  }

  // =========================================================================
  // 2D Screen-Projected Musical Notes (Small -> Big from Mouth!) & Comic SFX
  // =========================================================================

  _projectToScreen(worldPos) {
    this._v1.copy(worldPos).project(this.camera);
    if (this._v1.z > 1) return null;
    return {
      x: (this._v1.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this._v1.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  _spawnWhistleNoteVisual(symbolKey, colorIndex) {
    if (!this.notesLayer) return;
    this.man.root.updateMatrixWorld(true);
    const mouthPos = this.man.mouthAnchor.getWorldPosition(this._v2);
    const screen = this._projectToScreen(mouthPos);
    if (!screen) return;

    const aheadLocal = new THREE.Vector3(0, 0.06, -0.78);
    const aheadWorld = this.man.headPivot.localToWorld(aheadLocal);
    const aheadScreen = this._projectToScreen(aheadWorld);
    let dirX = -0.55;
    if (aheadScreen) {
      const dx = aheadScreen.x - screen.x;
      dirX = Math.max(-1.1, Math.min(1.1, dx / 42));
      if (Math.abs(dirX) < 0.25) dirX = -0.55;
    }

    const el = document.createElement('div');
    el.className = 'intro-music-note';
    el.innerHTML = NOTE_SVG[symbolKey] || NOTE_SVG.eighth;
    el.style.color = NOTE_COLORS[colorIndex % NOTE_COLORS.length];
    this.notesLayer.appendChild(el);

    this.floatingNotes.push({
      el,
      x: screen.x,
      y: screen.y,
      vx: dirX * (52 + Math.random() * 24),
      vy: -62 - Math.random() * 22,
      swayAmp: 15 + Math.random() * 10,
      swayPhase: Math.random() * Math.PI * 2,
      age: 0,
      maxAge: 1.85,
    });
  }

  _spawnComicSfx(worldPos, text, variant = 'warm', screenOverride = null) {
    if (!this.sfxLayer) return;
    let screen = screenOverride;
    if (!screen && worldPos) {
      screen = this._projectToScreen(worldPos);
    }
    if (!screen) return;

    const el = document.createElement('div');
    el.className = `intro-comic-sfx sfx-${variant}`;
    el.textContent = text;
    el.style.left = `${screen.x}px`;
    el.style.top = `${screen.y}px`;
    this.sfxLayer.appendChild(el);

    this.floatingSfx.push({ el, age: 0, maxAge: 1.05 });
  }

  // =========================================================================
  // 3D Wood Chips, Cold Breath Puffs, Chimney Smoke & Tire Dust
  // =========================================================================

  _spawnWoodChips(worldPos, count = 11) {
    const geo = new THREE.BoxGeometry(0.11, 0.045, 0.055);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xe5c38b : i % 3 === 1 ? 0xa36c3d : 0x6c902a,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(worldPos);
      this.scene.add(m);
      this.worldParticles.push({
        mesh: m,
        vel: new THREE.Vector3(
          1.4 + Math.random() * 2.8,
          2.2 + Math.random() * 2.8,
          (Math.random() - 0.5) * 3.6
        ),
        gravity: 11.5,
        grow: -0.35,
        spin: 12,
        life: 0.72 + Math.random() * 0.25,
        maxLife: 0.95,
      });
    }
  }

  _spawnColdBreath(worldPos, forwardVec = null) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xdbeaf6,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), mat);
    m.position.copy(worldPos);
    this.scene.add(m);
    const vx = forwardVec ? forwardVec.x * 0.55 : (Math.random() - 0.5) * 0.2;
    const vz = forwardVec ? forwardVec.z * 0.55 : -0.35;
    this.worldParticles.push({
      mesh: m,
      vel: new THREE.Vector3(vx, 0.42 + Math.random() * 0.22, vz),
      gravity: 0,
      grow: 1.85,
      spin: 1.4,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  _spawnChimneySmoke() {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xc2d0dc,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), mat);
    m.position.copy(this.chimneyAnchor);
    this.scene.add(m);
    this.worldParticles.push({
      mesh: m,
      vel: new THREE.Vector3(-0.35 + (Math.random() - 0.5) * 0.25, 1.35, -0.25),
      gravity: 0,
      grow: 1.45,
      spin: 0.9,
      life: 2.1,
      maxLife: 2.1,
    });
  }

  _spawnTireDust(worldPos) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xb7a690,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mat);
    m.position.copy(worldPos);
    this.scene.add(m);
    this.worldParticles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.9 + Math.random() * 0.6, 2.2 + Math.random() * 1.5),
      gravity: 0,
      grow: 1.8,
      spin: 2.0,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  // =========================================================================
  // Public Lifecycle Controls
  // =========================================================================

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  renderMirrors(renderer) {
    if (!this.active || !this.isFirstPersonCockpit || !renderer || !this.vehicle) return;
    this.vehicle.updateMirrors(renderer, this.scene, true);
  }

  start() {
    this.active = true;
    this.finished = false;
    this.time = 0;
    this.isFirstPersonCockpit = false;
    this.firedEvents.clear();
    this.lastStepTime = -1;
    this.lastBreathTime = -1;
    this.lastChimneyTime = -1;
    this.lastDustTime = -1;
    this._lastDashState = '';
    this._wheelSpin = 0;
    this.cameraShake = 0;
    this.treeShake = 0;
    this.windowCrackAlpha = 0;
    this.currentHeadlightLevel = 0;

    this._clearTransientVisuals();

    // Reset actors, cabin & vehicle
    this.doorPivot.rotation.y = 0;
    this.chopNotch.visible = false;
    this.chopTreePivot.rotation.set(0, 0, 0);

    this.vehicle.setPose(this.pickupPos.x, this.pickupPos.z, 0);
    this.vehicle.setDoorOpenProgress(0);
    this.vehicle.setDriverVisible(false);
    this.vehicle.setHandsVisible(false);
    this.vehicle.setEnvironmentTime(0.45, 0.35, false);
    this.cockpitExtras.visible = false;
    this.cabLight.intensity = 0;
    this.windowCrackMat.opacity = 0;
    this.headlightBeamMat.opacity = 0;
    this.headlightPoint.intensity = 0;
    if (this.vehicle.steeringWheelGroup) this.vehicle.steeringWheelGroup.rotation.z = 0;
    this._drawIntroDashboard('off');

    // Place axe back into scene root on top of the chopping stump
    this.scene.add(this.axeGroup);
    this._placeAxeOnStump();

    // Place protagonist just inside the wooden cabin ready to open door & step out
    this.man.root.visible = true;
    this.man.root.position.set(0, 0.28, 10.65);
    this.man.root.rotation.set(0, 0, 0);
    this._setManMouth('neutral');
    this._setManBrows(0);
    this._setPackCoreMode('calm');

    this.zombie1.root.visible = false;
    this.zombie2.root.visible = false;
    this.howler.root.visible = false;
    this.zombieDog.root.visible = false;
    this.howlerGlow.intensity = 0;
    [this.zombie1, this.zombie2, this.howler, this.zombieDog].forEach((z) => {
      z.parts.pivot.position.set(0, z.basePivotY, 0);
      z.parts.pivot.rotation.set(0, 0, 0);
      z.parts.head.rotation.set(0, 0, 0);
      if (z.parts.jaw) z.parts.jaw.position.y = z.baseJawY;
      if (z.parts.mouth) z.parts.mouth.scale.set(1, 1, 1);
    });

    if (this.badgeTextEl) this.badgeTextEl.textContent = 'LAST PULSE — SABAH 05:45';
    if (this.overlayEl) this.overlayEl.classList.remove('hidden');
    if (this.fadeEl) {
      this.fadeEl.style.background = '#141c26';
      this.fadeEl.style.opacity = '1';
    }
    if (this.progressBarEl) this.progressBarEl.style.width = '0%';
    if (this.captionEl) this.captionEl.textContent = '';

    if (this.sound) {
      this.sound.unlock();
      this.sound.startColdWind();
    }

    this._applyTimeline(0, 0.016);
  }

  skip() {
    if (!this.active || this.finished) return;
    this._finish();
  }

  stop() {
    this.active = false;
    this.isFirstPersonCockpit = false;
    if (this.sound) this.sound.stopColdWind();
    if (this.overlayEl) this.overlayEl.classList.add('hidden');
    this._clearTransientVisuals();
  }

  _finish() {
    if (this.finished) return;
    this.finished = true;
    this.active = false;
    this.isFirstPersonCockpit = false;
    if (this.sound) this.sound.stopColdWind();
    if (this.overlayEl) this.overlayEl.classList.add('hidden');
    this._clearTransientVisuals();
    if (this.onComplete) this.onComplete();
  }

  _clearTransientVisuals() {
    this.floatingNotes.forEach((n) => n.el.remove());
    this.floatingNotes = [];
    this.floatingSfx.forEach((s) => s.el.remove());
    this.floatingSfx = [];
    this.worldParticles.forEach((p) => {
      this.scene.remove(p.mesh);
      if (p.mesh.geometry && !p.mesh.geometry.userData?.shared) p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    });
    this.worldParticles = [];
    if (this.notesLayer) this.notesLayer.innerHTML = '';
    if (this.sfxLayer) this.sfxLayer.innerHTML = '';
  }

  dispose() {
    this.stop();
    if (this.vehicle) {
      this.vehicle.dispose();
      this.vehicle = null;
    }
    if (this.scene) {
      disposeObject3D(this.scene);
    }
  }

  // =========================================================================
  // Character Expression & Pose Helpers
  // =========================================================================

  _placeAxeOnStump() {
    this.axeGroup.position.set(this.stumpPos.x + 0.08, 0.8, this.stumpPos.z - 0.02);
    this.axeGroup.rotation.set(0.55, 0.65, -0.35);
  }

  _setManMouth(mode) {
    this.man.mouthNeutral.visible = mode === 'neutral';
    this.man.mouthWhistle.visible = mode === 'whistle';
    this.man.mouthTense.visible = mode === 'tense';
    this.man.mouthSurprise.visible = mode === 'surprise';
  }

  _setPackCoreMode(mode) {
    if (!this.man.packLightMat) return;
    if (mode === 'alert') {
      this.man.packLightMat.color.setHex(0xf97316);
      this.man.packLightMat.emissive.setHex(0xea580c);
      this.man.packLightMat.emissiveIntensity = 1.9;
    } else {
      this.man.packLightMat.color.setHex(0x38f2ff);
      this.man.packLightMat.emissive.setHex(0x22d3ee);
      this.man.packLightMat.emissiveIntensity = 1.4;
    }
  }

  // furrow: -0.5 (raised surprise) .. 0 (relaxed) .. 1.0 (deep suspicious/angry V-brows!)
  _setManBrows(furrow) {
    const f = Math.max(-0.5, Math.min(1.15, furrow));
    this.man.browLPivot.rotation.z = -f * 0.42;
    this.man.browRPivot.rotation.z = f * 0.42;
    const yOff = f > 0 ? -f * 0.026 : -f * 0.032;
    this.man.browLPivot.position.y = 0.104 + yOff;
    this.man.browRPivot.position.y = 0.104 + yOff;
    if (this.man.browCrease) {
      this.man.browCrease.visible = f > 0.45;
    }
  }

  _animateWalk(cycle, stride = 0.58, armScale = 0.8, bounce = 0.06) {
    const s = Math.sin(cycle);
    this.man.legL.rotation.x = s * stride;
    this.man.legR.rotation.x = -s * stride;
    this.man.armL.rotation.x = -s * stride * armScale;
    this.man.armR.rotation.x = s * stride * armScale;
    this.man.bodyPivot.position.y = Math.abs(Math.cos(cycle)) * bounce;
  }

  _animateZombieRun(zActor, phase, speed = 1.0, lunge = 0) {
    const p = zActor.parts;
    if (p.isQuadruped) {
      const gallop = Math.sin(phase * 1.25);
      p.armL.rotation.x = gallop * 0.72 * speed;
      p.armR.rotation.x = gallop * 0.68 * speed + 0.12;
      p.legL.rotation.x = -gallop * 0.72 * speed;
      p.legR.rotation.x = -gallop * 0.68 * speed - 0.12;
      p.pivot.position.y = zActor.basePivotY + Math.abs(Math.cos(phase * 1.25)) * 0.12 * speed;
      p.pivot.rotation.x = Math.cos(phase * 1.25) * 0.14;
      p.pivot.rotation.z = Math.sin(phase * 0.6) * 0.06;
      p.head.rotation.x = -0.14 + Math.sin(phase * 1.6) * 0.12;
      return;
    }

    const s = Math.sin(phase);
    p.legL.rotation.x = s * 0.68 * speed;
    p.legR.rotation.x = -s * 0.68 * speed;
    p.armL.rotation.x = Math.PI * 0.46 + Math.sin(phase * 1.15) * 0.22 + lunge;
    p.armR.rotation.x = Math.PI * 0.46 - Math.sin(phase * 1.15) * 0.22 + lunge;
    p.pivot.position.y = zActor.basePivotY + Math.abs(Math.cos(phase)) * 0.08 * speed;
    p.pivot.rotation.z = Math.sin(phase * 0.5) * 0.09;
    p.head.rotation.z = Math.cos(phase * 0.7) * 0.11;
    if (p.jaw) {
      p.jaw.position.y = zActor.baseJawY - Math.abs(Math.sin(phase * 1.4)) * 0.06;
    }
    if (p.mouth) {
      p.mouth.scale.z = 1.0 + Math.abs(Math.sin(phase * 1.4)) * 0.7;
    }
  }

  _fireOnce(id, fn) {
    if (this.firedEvents.has(id)) return;
    this.firedEvents.add(id);
    fn();
  }

  _setCaption(text) {
    if (this.captionEl && this.captionEl.textContent !== text) {
      this.captionEl.textContent = text;
    }
  }

  // =========================================================================
  // Master Per-Frame Update
  // =========================================================================

  update(dt) {
    if (!this.active || this.finished) return;

    this.time += dt;
    const t = this.time;

    if (this.progressBarEl) {
      this.progressBarEl.style.width = `${Math.min(100, (t / TOTAL_DURATION) * 100).toFixed(1)}%`;
    }

    // Update drifting morning mist layers
    for (const m of this.mistSprites) {
      m.sp.position.x = m.baseX + Math.sin(t * m.speed + m.phase) * 1.85;
    }

    // Flickering morning campfire in the yard
    if (this.campfireFlame) {
      const f = 0.88 + Math.sin(t * 14) * 0.16;
      this.campfireFlame.scale.set(0.92 + Math.cos(t * 11) * 0.1, f, 0.92 + Math.sin(t * 13) * 0.1);
      if (this.campfireLight) this.campfireLight.intensity = 1.55 + Math.sin(t * 17) * 0.35;
    }

    // Gentle EV charge port pulse on parked KAÇIŞ-35
    if (this.vehicle && this.vehicle.chargeStripMat) {
      this.vehicle.chargeStripMat.emissiveIntensity = 0.95 + Math.sin(t * 3.2) * 0.45;
    }

    // Chimney gentle smoke during outdoor cabin scenes
    if (t < 24.4 && t - this.lastChimneyTime > 0.65) {
      this.lastChimneyTime = t;
      this._spawnChimneySmoke();
    }

    // Apply core choreographed timeline
    this._applyTimeline(t, dt);

    // Update 3D particles (wood chips, cold breath, chimney smoke, tire dust)
    for (let i = this.worldParticles.length - 1; i >= 0; i--) {
      const p = this.worldParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.worldParticles.splice(i, 1);
        continue;
      }
      if (p.gravity) p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.8 * dt;
      const frac = p.life / p.maxLife;
      p.mesh.material.opacity = Math.min(1, frac * 1.15) * (p.gravity ? 1 : 0.45);
      const ns = Math.max(0.05, p.mesh.scale.x + p.grow * dt);
      p.mesh.scale.setScalar(ns);
    }

    // Update 2D floating musical notes (SMALL -> BIG growth directly from mouth!)
    for (let i = this.floatingNotes.length - 1; i >= 0; i--) {
      const n = this.floatingNotes[i];
      n.age += dt;
      if (n.age >= n.maxAge) {
        n.el.remove();
        this.floatingNotes.splice(i, 1);
        continue;
      }
      const p = n.age / n.maxAge;
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      const swayX = Math.sin(n.age * 4.6 + n.swayPhase) * n.swayAmp;
      const scale = 0.22 + easeOutCubic(p) * 1.38;
      const rot = Math.sin(n.age * 5.2 + n.swayPhase) * 14;
      const alpha = p < 0.12 ? p / 0.12 : p > 0.74 ? (1 - p) / 0.26 : 1;

      n.el.style.transform = `translate(${(n.x + swayX).toFixed(1)}px, ${n.y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
      n.el.style.opacity = alpha.toFixed(3);
    }

    // Update 2D comic SFX popups
    for (let i = this.floatingSfx.length - 1; i >= 0; i--) {
      const s = this.floatingSfx[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.el.remove();
        this.floatingSfx.splice(i, 1);
      }
    }

    if (t >= TOTAL_DURATION) {
      this._finish();
    }
  }

  // =========================================================================
  // Full 8-Beat Choreographed Timeline
  // =========================================================================

  _applyTimeline(t, dt) {
    const man = this.man;
    const L = this.vehicle.layout;

    // Reset neutral base rotations each frame before beat overrides
    man.bodyPivot.position.set(0, 0, 0);
    man.bodyPivot.rotation.set(0, 0, 0);
    man.torsoPivot.rotation.set(0, 0, 0);
    man.headPivot.rotation.set(0, 0, 0);
    man.armL.rotation.set(0, 0, 0.08);
    man.armR.rotation.set(0, 0, -0.08);
    man.legL.rotation.set(0, 0, 0);
    man.legR.rotation.set(0, 0, 0);
    if (man.pupilL) man.pupilL.position.x = -0.095;
    if (man.pupilR) man.pupilR.position.x = 0.095;

    // Subtle idle scarf wave
    man.scarfTail1.rotation.x = -(0.12 + Math.sin(t * 2.8) * 0.08);
    man.scarfTail2.rotation.x = -(0.15 + Math.sin(t * 3.2 - 0.8) * 0.1);

    // Decay transient tree wobble & camera shake
    if (this.treeShake > 0) {
      this.treeShake = Math.max(0, this.treeShake - dt * 2.4);
      this.chopTreePivot.rotation.z = Math.sin(t * 42) * 0.065 * this.treeShake;
    } else {
      this.chopTreePivot.rotation.z = 0;
    }
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    }

    // Global fade-in (0..0.95s) and fade-out into gameplay (32.5..33.4s)
    if (this.fadeEl) {
      if (t < 0.95) {
        this.fadeEl.style.background = '#141c26';
        this.fadeEl.style.opacity = `${(1 - smooth01(t / 0.95)).toFixed(3)}`;
      } else if (t > 32.5) {
        this.fadeEl.style.background = '#b8cde0';
        this.fadeEl.style.opacity = `${smooth01((t - 32.5) / 0.85).toFixed(3)}`;
      } else {
        this.fadeEl.style.opacity = '0';
      }
    }

    // -----------------------------------------------------------------------
    // BEAT 1 (0.0s – 4.2s): CABIN DOOR OPENS — PROTAGONIST EXITS LOG CABIN
    // -----------------------------------------------------------------------
    if (t < 4.2) {
      this.isFirstPersonCockpit = false;
      this._setCaption('Çamlı Vadi · 05:45 — Soğuk ve sisli bir şafak sabahı...');
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();

      if (t >= 0.95) {
        this._fireOnce('cabinDoor', () => this.sound && this.sound.playCabinDoorCreak());
      }
      const doorOpen = smooth01(seg(t, 0.95, 2.05));
      this.doorPivot.rotation.y = -doorOpen * 1.68;

      if (t < 1.65) {
        man.root.position.set(0, 0.28, 10.65);
        man.root.rotation.y = 0;
      } else {
        const walkT = seg(t, 1.65, 4.2);
        const z = THREE.MathUtils.lerp(10.65, 7.15, easeInOutQuad(walkT));
        const x = THREE.MathUtils.lerp(0, -0.35, smooth01(seg(t, 3.2, 4.2)));
        const y = z > 7.8 ? 0.28 : z > 7.45 ? THREE.MathUtils.lerp(0.28, 0.0, (7.8 - z) / 0.35) : 0;
        man.root.position.set(x, y, z);
        man.root.rotation.y = THREE.MathUtils.lerp(0, 0.26, smooth01(seg(t, 3.3, 4.2)));
        this._animateWalk(walkT * 14.5, 0.5, 0.72, 0.05);
        if (t - this.lastStepTime > 0.44) {
          this.lastStepTime = t;
          if (this.sound) this.sound.playFootstep(false);
        }
      }

      if (t > 2.35 && t - this.lastBreathTime > 1.25) {
        this.lastBreathTime = t;
        man.root.updateMatrixWorld(true);
        this._spawnColdBreath(man.mouthAnchor.getWorldPosition(this._v2), new THREE.Vector3(0, 0, -1));
      }

      const dollyZ = THREE.MathUtils.lerp(3.15, 2.55, smooth01(t / 4.2));
      this._camPos.set(0.0, 1.72, dollyZ);
      this._camLook.set(0.0, 1.38, 9.75);
    }

    // -----------------------------------------------------------------------
    // BEAT 2 (4.2s – 6.8s): WALK TO STUMP, GRAB AXE — REVEAL PARKED KAÇIŞ-35
    // -----------------------------------------------------------------------
    else if (t < 6.8) {
      this._setCaption('KAÇIŞ-35 şarjda beklerken kütükten baltasını alıp ormana yöneliyor...');
      this.doorPivot.rotation.y = THREE.MathUtils.lerp(-1.68, -0.22, smooth01(seg(t, 4.2, 5.2)));

      if (t < 5.25) {
        const w = easeInOutQuad(seg(t, 4.2, 5.25));
        const px = THREE.MathUtils.lerp(-0.35, -1.62, w);
        const pz = THREE.MathUtils.lerp(7.15, 5.45, w);
        man.root.position.set(px, 0, pz);
        man.root.rotation.y = Math.atan2(1.27, 1.7);
        this._animateWalk(w * 9.5, 0.52, 0.75, 0.05);
        if (t - this.lastStepTime > 0.42) {
          this.lastStepTime = t;
          if (this.sound) this.sound.playFootstep(false);
        }
      } else if (t < 6.15) {
        man.root.position.set(-1.62, 0, 5.45);
        man.root.rotation.y = Math.atan2(-(-2.4 - -1.62), -(5.2 - 5.45));
        const reach = seg(t, 5.25, 5.72);
        const lift = seg(t, 5.72, 6.15);

        if (t < 5.72) {
          const r = smooth01(reach);
          man.torsoPivot.rotation.x = -r * 0.26;
          man.armR.rotation.x = r * 1.15;
          man.armL.rotation.x = r * 0.22;
        } else {
          this._fireOnce('axeGrab', () => {
            man.rightHandAnchor.add(this.axeGroup);
            this.axeGroup.position.set(0, -0.02, 0);
            this.axeGroup.rotation.set(-Math.PI * 0.5, 0, 0);
            if (this.sound) this.sound.playAxeGrab();
          });
          const l = smooth01(lift);
          man.torsoPivot.rotation.x = THREE.MathUtils.lerp(-0.26, 0.0, l);
          man.armR.rotation.x = THREE.MathUtils.lerp(1.15, 2.15, l);
          man.armR.rotation.z = THREE.MathUtils.lerp(-0.08, -0.22, l);
          this.axeGroup.rotation.set(THREE.MathUtils.lerp(-Math.PI * 0.5, -1.72, l), 0, 0);
        }
      } else {
        const turnT = smooth01(seg(t, 6.15, 6.8));
        man.root.position.set(-1.62, 0, 5.45);
        const targetYaw = Math.atan2(6.4, 9.7);
        man.root.rotation.y = THREE.MathUtils.lerp(1.25, targetYaw, turnT);
        man.armR.rotation.x = 2.15;
        man.armR.rotation.z = -0.22;
        this.axeGroup.rotation.set(-1.72, 0, 0);
      }

      // Framing protagonist, stump, and parked real KAÇIŞ-35 Pickup in the misty yard
      const camT = smooth01(seg(t, 4.2, 6.8));
      this._camPos.set(
        THREE.MathUtils.lerp(0.0, -4.5, camT),
        THREE.MathUtils.lerp(1.72, 2.1, camT),
        THREE.MathUtils.lerp(2.55, 1.3, camT)
      );
      this._camLook.set(
        THREE.MathUtils.lerp(-0.5, -0.6, camT),
        1.22,
        THREE.MathUtils.lerp(6.8, 4.8, camT)
      );
    }

    // -----------------------------------------------------------------------
    // BEAT 3 (6.8s – 11.4s): WHISTLING WALK INTO THE MISTY PINE FOREST
    // -----------------------------------------------------------------------
    else if (t < 11.4) {
      this._setCaption('Ormana yürürken neşeyle ıslık çalıyor...');
      this._setManMouth('whistle');
      this._setManBrows(-0.14);

      const w = seg(t, 6.8, 11.4);
      const px = THREE.MathUtils.lerp(-1.62, -7.85, w);
      const pz = THREE.MathUtils.lerp(5.45, -4.45, w);
      const walkYaw = Math.atan2(-(-7.85 - -1.62), -(-4.45 - 5.45));
      man.root.position.set(px, 0, pz);
      man.root.rotation.y = walkYaw;

      const cycle = w * 24.5;
      this._animateWalk(cycle, 0.54, 0.72, 0.075);
      man.armR.rotation.x = 2.15 + Math.sin(cycle) * 0.08;
      man.armR.rotation.z = -0.22;
      this.axeGroup.rotation.set(-1.72, 0, 0);

      man.headPivot.rotation.z = Math.sin(cycle * 0.5) * 0.07;
      man.headPivot.rotation.x = -0.04 + Math.sin(t * 6.5) * 0.035;
      const lipPulse = 1 + Math.sin(t * 14) * 0.16;
      man.mouthWhistle.scale.setScalar(lipPulse);

      man.scarfTail1.rotation.x = -(0.28 + Math.sin(t * 5.2) * 0.16);
      man.scarfTail2.rotation.x = -(0.34 + Math.cos(t * 5.8) * 0.2);

      if (t - this.lastStepTime > 0.44) {
        this.lastStepTime = t;
        if (this.sound) this.sound.playFootstep(false);
      }

      if (t - this.lastBreathTime > 1.35) {
        this.lastBreathTime = t;
        man.root.updateMatrixWorld(true);
        const fwd = new THREE.Vector3(-Math.sin(walkYaw), 0, -Math.cos(walkYaw));
        this._spawnColdBreath(man.mouthAnchor.getWorldPosition(this._v2), fwd);
      }

      WHISTLE_MELODY.forEach((note, idx) => {
        if (t >= note.t) {
          this._fireOnce(`whistle_${idx}`, () => {
            if (this.sound) this.sound.playWhistleNote(note.freq, note.dur, note.glide);
            this._spawnWhistleNoteVisual(note.sym, idx);
          });
        }
      });

      this._camPos.set(px - 2.95, 1.76, pz - 1.5);
      this._camLook.set(px - 0.08, 1.42, pz);
    }

    // -----------------------------------------------------------------------
    // BEAT 4 (11.4s – 15.6s): CHOPPING THE PINE TREE — 3 CRISP STRIKES
    // -----------------------------------------------------------------------
    else if (t < 15.6) {
      this._setCaption('Baltayı kavrayıp odun kesmeye başlıyor...');
      this._setManMouth('neutral');
      this._setManBrows(0.18);

      const settle = smooth01(seg(t, 11.4, 12.1));
      const px = THREE.MathUtils.lerp(-7.85, -8.12, settle);
      const pz = THREE.MathUtils.lerp(-4.45, -4.6, settle);
      man.root.position.set(px, 0, pz);
      man.root.rotation.y = THREE.MathUtils.lerp(0.56, Math.PI * 0.5, settle);
      this.axeGroup.rotation.set(-Math.PI * 0.5, 0, 0);

      const hits = [
        { start: 12.1, hit: 12.78, end: 13.25, id: 'chop1' },
        { start: 13.25, hit: 13.93, end: 14.4, id: 'chop2' },
        { start: 14.4, hit: 15.08, end: 15.6, id: 'chop3' },
      ];

      let armSwingX = 0.6;
      let torsoTwist = 0;
      let torsoLean = 0;

      if (t < 12.1) {
        armSwingX = THREE.MathUtils.lerp(2.35, 0.72, settle);
        man.armL.rotation.x = THREE.MathUtils.lerp(0.2, 0.65, settle);
        man.armL.rotation.z = 0.25;
      } else {
        for (let hi = 0; hi < hits.length; hi++) {
          const h = hits[hi];
          if (t >= h.start && t <= h.end) {
            if (t < h.hit - 0.16) {
              const w = smooth01((t - h.start) / (h.hit - 0.16 - h.start));
              armSwingX = THREE.MathUtils.lerp(0.55, 2.55, w);
              torsoTwist = THREE.MathUtils.lerp(0.1, -0.45, w);
              torsoLean = THREE.MathUtils.lerp(0.08, -0.18, w);
            } else if (t < h.hit) {
              const sw = clamp01((t - (h.hit - 0.16)) / 0.16);
              const e = sw * sw;
              armSwingX = THREE.MathUtils.lerp(2.55, 0.85, e);
              torsoTwist = THREE.MathUtils.lerp(-0.45, 0.35, e);
              torsoLean = THREE.MathUtils.lerp(-0.18, 0.24, e);
            } else {
              this._fireOnce(h.id, () => {
                if (this.sound) this.sound.playAxeChop(hi);
                this.treeShake = 1.0;
                this.cameraShake = 0.16;
                this.chopNotch.visible = true;
                this.chopNotch.scale.set(0.65 + hi * 0.32, 0.7 + hi * 0.28, 1);
                const chipPos = new THREE.Vector3(this.chopTreePos.x + 0.5, 1.15, this.chopTreePos.z);
                this._spawnWoodChips(chipPos, 11);
                this._spawnComicSfx(chipPos.clone().add(new THREE.Vector3(0, 0.55, 0)), 'TAK!', 'wood');
              });
              const rec = smooth01((t - h.hit) / (h.end - h.hit));
              armSwingX = THREE.MathUtils.lerp(0.85, 0.55, rec);
              torsoTwist = THREE.MathUtils.lerp(0.35, 0.08, rec);
              torsoLean = THREE.MathUtils.lerp(0.24, 0.06, rec);
            }
          }
        }
        man.armL.rotation.x = armSwingX * 0.88;
        man.armL.rotation.z = 0.34;
        man.armR.rotation.z = -0.24;
      }

      man.armR.rotation.x = armSwingX;
      man.torsoPivot.rotation.y = torsoTwist;
      man.torsoPivot.rotation.x = -torsoLean;
      man.scarfTail1.rotation.x = -(0.2 + Math.abs(torsoTwist) * 0.7);

      this._camPos.set(-6.0, 1.72, -1.25);
      this._camLook.set(-8.65, 1.32, -4.6);
    }

    // -----------------------------------------------------------------------
    // BEAT 5 (15.6s – 18.4s): GROWL -> CLOSE-UP BROW FURROW -> HOWLER IN MIST
    // -----------------------------------------------------------------------
    else if (t < 18.4) {
      man.root.position.set(-8.12, 0, -4.6);
      man.root.rotation.y = Math.PI * 0.5;
      man.armR.rotation.set(1.05, 0, -0.18);
      man.armL.rotation.set(0.85, 0, 0.22);
      this.axeGroup.rotation.set(-Math.PI * 0.5, 0, 0);

      this._fireOnce('firstGrowl', () => {
        if (this.sound) this.sound.playZombieGrowl(false);
        this._spawnComicSfx(new THREE.Vector3(-10.8, 2.2, -10.2), 'GRRRR...', 'alert');
      });

      if (t < 17.45) {
        this._setCaption('Sisin içinden yankılanan uğursuz bir hırıltı...');
        const headTurn = smooth01(seg(t, 15.85, 16.55));
        const browFrown = smooth01(seg(t, 16.2, 16.95));

        man.headPivot.rotation.y = -headTurn * 1.18;
        man.headPivot.rotation.x = headTurn * 0.04;
        if (man.pupilL) man.pupilL.position.x = -0.095 + headTurn * 0.018;
        if (man.pupilR) man.pupilR.position.x = 0.095 + headTurn * 0.018;

        this._setManBrows(browFrown * 1.08);
        this._setManMouth(browFrown > 0.35 ? 'tense' : 'neutral');

        if (t > 16.4 && t - this.lastBreathTime > 1.1) {
          this.lastBreathTime = t;
          man.root.updateMatrixWorld(true);
          this._spawnColdBreath(man.mouthAnchor.getWorldPosition(this._v2), new THREE.Vector3(-0.3, 0, -0.9));
        }

        // Crisp eye-level close-up under his navy cap visor so furrowed brows read unmistakably!
        this.camera.fov = 34;
        this.camera.updateProjectionMatrix();
        const push = smooth01(seg(t, 15.6, 17.45));
        this._camPos.set(
          THREE.MathUtils.lerp(-8.62, -8.46, push),
          1.46,
          THREE.MathUtils.lerp(-6.12, -5.82, push)
        );
        this._camLook.set(-8.12, 1.48, -4.62);
      } else {
        // Focus directly into the eerie misty treeline where the Howler emerges!
        this._setCaption('Sisli ağaçların arasında parlayan bir gölge: Howler sürüyü çağırıyor!');
        man.headPivot.rotation.y = -1.18;
        this._setManBrows(1.08);
        this._setManMouth('tense');
        this._setPackCoreMode('alert');

        // Reveal Howler silhouette in the misty treeline with pulsing crimson throat sac
        this.howler.root.visible = true;
        const emerge = smooth01(seg(t, 17.45, 18.4));
        this.howler.root.position.set(-11.2, 0, THREE.MathUtils.lerp(-16.2, -13.8, emerge));
        this.howler.root.rotation.y = Math.atan2(-(-8.12 - -11.2), -(-4.6 - -13.8));
        this.howler.parts.head.rotation.x = emerge * 0.36;
        this.howler.parts.armL.rotation.set(Math.PI * 0.38, 0, emerge * 0.42);
        this.howler.parts.armR.rotation.set(Math.PI * 0.38, 0, -emerge * 0.42);
        if (this.howler.parts.throatMat) {
          this.howler.parts.throatMat.emissiveIntensity = 1.2 + emerge * 1.9 + Math.sin(t * 20) * 0.4;
        }
        this.howlerGlow.intensity = emerge * 3.2;

        this.camera.fov = 44;
        this.camera.updateProjectionMatrix();
        const focusPush = smooth01(seg(t, 17.45, 18.4));
        this._camPos.set(-8.6, 1.78, THREE.MathUtils.lerp(-5.4, -7.4, focusPush));
        this._camLook.set(-11.2, 1.48, -13.8);
      }
    }

    // -----------------------------------------------------------------------
    // BEAT 6 (18.4s – 20.6s): HOWLER SCREAMS -> ZOMBIES & HOUND BURST OUT!
    // -----------------------------------------------------------------------
    else if (t < 20.6) {
      this._setCaption('Howler uluyor! Zombiler ve enfekte köpek ağaçların arasından fırlıyor!');
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();

      this._fireOnce('zombieReveal', () => {
        if (this.sound) {
          this.sound.playHowlerScream();
          setTimeout(() => this.sound && this.sound.playZombieGrowl(true), 280);
          setTimeout(() => this.sound && this.sound.playDogBark(true), 520);
        }
        this.cameraShake = 0.28;
        this._spawnComicSfx(new THREE.Vector3(-11.2, 2.55, -13.4), 'AAAARGH!', 'alert');
      });

      const react = smooth01(seg(t, 18.4, 18.9));
      man.root.position.set(-8.12, 0, -4.6);
      man.root.rotation.y = THREE.MathUtils.lerp(Math.PI * 0.5, 0.25, react);
      this._setManBrows(-0.45);
      this._setManMouth('surprise');
      this._setPackCoreMode('alert');
      man.armR.rotation.set(1.15, 0, -0.25);
      man.armL.rotation.set(0.85, 0, 0.35);

      // Howler stays howling menacingly at treeline while pack charges forward
      this.howler.root.visible = true;
      this.howler.root.position.set(-11.2, 0, -13.8);
      this.howler.parts.head.rotation.x = 0.42 + Math.sin(t * 18) * 0.08;
      if (this.howler.parts.throatMat) {
        this.howler.parts.throatMat.emissiveIntensity = 2.4 + Math.sin(t * 26) * 0.8;
      }
      this.howlerGlow.intensity = 3.6;

      // Reveal & charge Crawler, Worker, and Infected Zombie Dog from between the pines!
      this.zombie1.root.visible = true;
      this.zombie2.root.visible = true;
      this.zombieDog.root.visible = true;
      const runP = seg(t, 18.4, 20.6);

      // Crawler bursts from (-12.9, -14.8) -> (-10.2, -9.2)
      const z1x = THREE.MathUtils.lerp(-12.9, -10.2, runP);
      const z1z = THREE.MathUtils.lerp(-14.8, -9.2, runP);
      this.zombie1.root.position.set(z1x, 0, z1z);
      this.zombie1.root.rotation.y = Math.atan2(-(-8.12 - z1x), -(-4.6 - z1z));
      this._animateZombieRun(this.zombie1, t * 13.5, 1.05);

      // Worker (hardhat) bursts from (-9.6, -15.4) -> (-8.9, -9.6)
      const z2x = THREE.MathUtils.lerp(-9.6, -8.9, runP);
      const z2z = THREE.MathUtils.lerp(-15.4, -9.6, runP);
      this.zombie2.root.position.set(z2x, 0, z2z);
      this.zombie2.root.rotation.y = Math.atan2(-(-8.12 - z2x), -(-4.6 - z2z));
      this._animateZombieRun(this.zombie2, t * 14.2 + 2.1, 1.1);

      // Infected Hound darts rapidly along the right flank (-7.8, -14.2) -> (-7.4, -8.8)
      const dx = THREE.MathUtils.lerp(-7.8, -7.45, easeOutCubic(runP));
      const dz = THREE.MathUtils.lerp(-14.2, -8.85, runP);
      this.zombieDog.root.position.set(dx, 0, dz);
      this.zombieDog.root.rotation.y = Math.atan2(-(-8.12 - dx), -(-4.6 - dz));
      this._animateZombieRun(this.zombieDog, t * 15.5, 1.15);

      this._camPos.set(
        THREE.MathUtils.lerp(-9.2, -6.8, runP),
        THREE.MathUtils.lerp(1.75, 2.05, runP),
        THREE.MathUtils.lerp(-6.8, -4.8, runP)
      );
      this._camLook.set(
        THREE.MathUtils.lerp(-10.8, -9.2, runP),
        1.42,
        THREE.MathUtils.lerp(-13.4, -9.4, runP)
      );
    }

    // -----------------------------------------------------------------------
    // BEAT 7 (20.6s – 24.4s): THROWS AXE TO DISTRACT PACK & SPRINTS TO KAÇIŞ-35!
    // -----------------------------------------------------------------------
    else if (t < 24.4) {
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();

      const throwStart = 20.6;
      const releaseT = 21.08;
      const axeHitT = 21.62;
      const sprintStart = 21.35;

      // --- AXE THROW CHOREOGRAPHY ---
      if (t < releaseT) {
        this._setCaption('Baltayı sürünün önüne fırlatıp dikkatlerini dağıtıyor!');
        const wind = seg(t, throwStart, releaseT);
        man.root.position.set(-8.12, 0, -4.6);
        man.root.rotation.y = 0.25;
        this._setManBrows(0.95);
        this._setManMouth('tense');
        if (wind < 0.65) {
          const w = smooth01(wind / 0.65);
          man.armR.rotation.x = THREE.MathUtils.lerp(1.15, 2.85, w);
          man.torsoPivot.rotation.y = -w * 0.55;
        } else {
          const f = (wind - 0.65) / 0.35;
          man.armR.rotation.x = THREE.MathUtils.lerp(2.85, 0.9, f);
          man.torsoPivot.rotation.y = THREE.MathUtils.lerp(-0.55, 0.45, f);
        }
      } else {
        this._fireOnce('axeRelease', () => {
          man.root.updateMatrixWorld(true);
          const startPos = this.axeGroup.getWorldPosition(new THREE.Vector3());
          this.scene.add(this.axeGroup);
          this.axeGroup.position.copy(startPos);
          this._axeLaunchPos = startPos.clone();
          if (this.sound) this.sound.playAxeThrow();
          this._spawnComicSfx(startPos.clone().add(new THREE.Vector3(0, 0.5, -0.5)), 'VZZT!', 'warm');
        });

        if (t < axeHitT) {
          const fl = seg(t, releaseT, axeHitT);
          const p0 = this._axeLaunchPos || new THREE.Vector3(-7.7, 1.5, -5.0);
          const p1 = new THREE.Vector3(-9.35, 0.46, -8.55);
          this.axeGroup.position.lerpVectors(p0, p1, fl);
          this.axeGroup.position.y += Math.sin(fl * Math.PI) * 1.15;
          this.axeGroup.rotation.set(-fl * Math.PI * 5.2, 0.25, 0.18);
        } else {
          this._fireOnce('axeLand', () => {
            if (this.sound) this.sound.playAxeImpact();
            this.cameraShake = 0.14;
            this._spawnWoodChips(new THREE.Vector3(-9.35, 0.3, -8.55), 8);
            this._spawnComicSfx(new THREE.Vector3(-9.35, 2.2, -8.55), '!?', 'warm');
          });
          const wob = Math.max(0, 1 - (t - axeHitT) * 2.5);
          this.axeGroup.position.set(-9.35, 0.46, -8.55);
          this.axeGroup.rotation.set(-0.65 + Math.sin(t * 48) * 0.14 * wob, 0.25, 0.18);
        }
      }

      // --- PACK DISTRACTION -> RECOVERY -> CHASE TO KAÇIŞ-35 ---
      if (t < axeHitT) {
        const p = seg(t, 20.6, axeHitT);
        this.zombie1.root.position.set(
          THREE.MathUtils.lerp(-10.2, -9.85, p),
          0,
          THREE.MathUtils.lerp(-9.2, -8.35, p)
        );
        this.zombie2.root.position.set(
          THREE.MathUtils.lerp(-8.9, -8.75, p),
          0,
          THREE.MathUtils.lerp(-9.6, -8.75, p)
        );
        this.zombieDog.root.position.set(
          THREE.MathUtils.lerp(-7.45, -7.8, p),
          0,
          THREE.MathUtils.lerp(-8.85, -8.1, p)
        );
        this._animateZombieRun(this.zombie1, t * 14, 1.05);
        this._animateZombieRun(this.zombie2, t * 14.5 + 2, 1.1);
        this._animateZombieRun(this.zombieDog, t * 16, 1.15);
      } else if (t < 22.55) {
        // Distracted! Pack recoils & stares at the spinning embedded axe!
        const d = smooth01(seg(t, axeHitT, 22.0));
        this.zombie1.root.position.set(-10.05 - d * 0.42, 0, -8.35 - d * 0.38);
        this.zombie2.root.position.set(-8.55 + d * 0.35, 0, -8.75 - d * 0.32);
        this.zombieDog.root.position.set(-7.8 + d * 0.45, 0, -8.1 - d * 0.25);

        [this.zombie1, this.zombie2, this.zombieDog].forEach((z) => {
          z.root.rotation.y = Math.atan2(
            -(-9.35 - z.root.position.x),
            -(-8.55 - z.root.position.z)
          );
        });
        this.zombie1.parts.head.rotation.x = -0.38;
        this.zombie2.parts.head.rotation.x = -0.38;
        this.zombie1.parts.pivot.rotation.x = 0.16 * (1 - d * 0.5);
        this.zombie2.parts.pivot.rotation.x = 0.16 * (1 - d * 0.5);
        this.zombie1.parts.armL.rotation.x = Math.PI * 0.64;
        this.zombie1.parts.armR.rotation.x = Math.PI * 0.64;
        this.zombie2.parts.armL.rotation.x = Math.PI * 0.64;
        this.zombie2.parts.armR.rotation.x = Math.PI * 0.64;
      } else {
        // Snap out of distraction and sprint furiously after him toward KAÇIŞ-35!
        this._fireOnce('zombieResume', () => {
          if (this.sound) {
            this.sound.playZombieGrowl(true);
            this.sound.playDogBark(true);
          }
        });
        const ch = seg(t, 22.55, 24.4);
        this.zombie1.parts.head.rotation.x = 0;
        this.zombie2.parts.head.rotation.x = 0;
        this.zombie1.parts.pivot.rotation.x = 0;
        this.zombie2.parts.pivot.rotation.x = 0;

        const z1x = THREE.MathUtils.lerp(-10.45, 0.2, ch);
        const z1z = THREE.MathUtils.lerp(-8.75, 1.8, ch);
        const z2x = THREE.MathUtils.lerp(-8.2, -0.4, ch);
        const z2z = THREE.MathUtils.lerp(-9.05, 3.1, ch);
        const dx = THREE.MathUtils.lerp(-7.35, 0.8, ch);
        const dz = THREE.MathUtils.lerp(-8.35, 0.4, ch);

        this.zombie1.root.position.set(z1x, 0, z1z);
        this.zombie2.root.position.set(z2x, 0, z2z);
        this.zombieDog.root.position.set(dx, 0, dz);
        this.zombie1.root.rotation.y = Math.atan2(-(3.4 - z1x), -(3.6 - z1z));
        this.zombie2.root.rotation.y = Math.atan2(-(3.4 - z2x), -(3.6 - z2z));
        this.zombieDog.root.rotation.y = Math.atan2(-(3.4 - dx), -(2.1 - dz));

        this._animateZombieRun(this.zombie1, t * 15.5, 1.18);
        this._animateZombieRun(this.zombie2, t * 16.0 + 1.8, 1.2);
        this._animateZombieRun(this.zombieDog, t * 17.5, 1.25);

        // Howler stalks closer behind the pack
        const hx = THREE.MathUtils.lerp(-11.2, -3.6, ch);
        const hz = THREE.MathUtils.lerp(-13.8, -1.6, ch);
        this.howler.root.position.set(hx, 0, hz);
        this.howler.root.rotation.y = Math.atan2(-(3.8 - hx), -(3.8 - hz));
        this._animateZombieRun(this.howler, t * 11.0, 0.9);
      }

      // --- PROTAGONIST SPRINTS TO KAÇIŞ-35 DRIVER DOOR & HOPS INSIDE ---
      if (t >= sprintStart) {
        this._setCaption('Sürünün dikkati dağılırken hızla KAÇIŞ-35\'e koşuyor!');
        const sp = seg(t, sprintStart, 23.85);
        const mx = THREE.MathUtils.lerp(-8.12, 3.2, sp);
        const mz = THREE.MathUtils.lerp(-4.6, 3.65, sp);
        const runYaw = Math.atan2(-(3.2 - -8.12), -(3.65 - -4.6));
        man.root.position.set(mx, 0, mz);
        man.root.rotation.y = runYaw;
        this._setManBrows(0.75);
        this._setManMouth('tense');

        this._animateWalk(sp * 32, 0.82, 0.95, 0.12);
        man.torsoPivot.rotation.x = -0.24;
        man.scarfTail1.rotation.x = -(0.85 + Math.sin(t * 18) * 0.25);
        man.scarfTail2.rotation.x = -(0.72 + Math.cos(t * 19) * 0.28);

        if (t < 23.85 && t - this.lastStepTime > 0.24) {
          this.lastStepTime = t;
          if (this.sound) this.sound.playFootstep(true);
        }

        // Open REAL KAÇIŞ-35 hinged driver door outward (-X) & hop inside!
        if (t >= 23.65) {
          const hop = seg(t, 23.65, 24.35);
          this.vehicle.setDoorOpenProgress(Math.sin(hop * Math.PI));
          if (hop > 0.45) {
            man.root.visible = false;
            this.vehicle.setDriverVisible(true);
          }
          if (hop > 0.85) {
            this._fireOnce('carDoorSlam', () => this.sound && this.sound.playCarDoorSlam());
          }
        }
      }

      if (t < 22.1) {
        const ct = smooth01(seg(t, 20.6, 22.1));
        this._camPos.set(
          THREE.MathUtils.lerp(-6.6, -5.2, ct),
          2.2,
          THREE.MathUtils.lerp(-3.1, -2.0, ct)
        );
        this._camLook.set(
          THREE.MathUtils.lerp(-9.2, -7.8, ct),
          1.32,
          THREE.MathUtils.lerp(-8.2, -6.5, ct)
        );
      } else {
        const ct = smooth01(seg(t, 22.1, 24.3));
        const mx = man.root.position.x;
        const mz = man.root.position.z;
        this._camPos.set(
          THREE.MathUtils.lerp(-3.8, 0.6, ct),
          THREE.MathUtils.lerp(2.55, 2.15, ct),
          THREE.MathUtils.lerp(4.2, 7.1, ct)
        );
        this._camLook.set(
          THREE.MathUtils.lerp(mx + 1.8, 4.4, ct),
          1.42,
          THREE.MathUtils.lerp(mz + 0.8, 3.8, ct)
        );
      }
    }

    // -----------------------------------------------------------------------
    // BEAT 8 (24.4s – 33.4s): FIRST-PERSON INSIDE REAL KAÇIŞ-35 COCKPIT!
    // Live mirrors + live digital cluster + real window pounding + hound lunge!
    // -----------------------------------------------------------------------
    else {
      this.isFirstPersonCockpit = true;
      this._fireOnce('enterFirstPerson', () => {
        man.root.visible = false;
        this.vehicle.setDoorOpenProgress(0);
        this.vehicle.setDriverVisible(false);
        this.vehicle.setHandsVisible(false);
        this.cockpitExtras.visible = true;
        this.cabLight.intensity = 1.05;
        this.cameraShake = 0.18;
      });

      this.camera.fov = 62;
      this.camera.updateProjectionMatrix();

      const engineStartT = 30.82;
      const driveStartT = 31.15;

      // Forward KAÇIŞ-35 travel once engine roars to life!
      let driveOffsetZ = 0;
      let speedKmh = 0;
      if (t >= driveStartT) {
        const dtDrive = t - driveStartT;
        driveOffsetZ = -(dtDrive * dtDrive * 5.8 + dtDrive * 2.8);
        const approxSpeedMs = dtDrive * 11.6 + 2.8;
        speedKmh = Math.min(62, approxSpeedMs * 3.6);
        this._wheelSpin += (approxSpeedMs / 0.58) * dt;
        for (let i = 0; i < this.vehicle.wheelMeshes.length; i++) {
          this.vehicle.wheelMeshes[i].rotation.x = -this._wheelSpin;
        }
        if (t - this.lastDustTime > 0.16) {
          this.lastDustTime = t;
          this._spawnTireDust(new THREE.Vector3(this.pickupPos.x - 1.05, 0.22, this.pickupPos.z + driveOffsetZ + 2.2));
          this._spawnTireDust(new THREE.Vector3(this.pickupPos.x + 1.05, 0.22, this.pickupPos.z + driveOffsetZ + 2.2));
        }
      }
      this.vehicle.setPose(this.pickupPos.x, this.pickupPos.z + driveOffsetZ, 0);

      // --- IGNITION ATTEMPTS & REAL DASHBOARD / HAND ANIMATIONS ---
      const isCrank1 = t >= 24.9 && t < 26.05;
      const isCrank2 = t >= 26.55 && t < 27.65;
      const isCrank3 = t >= 28.25 && t < 29.45;
      const isCrankFinal = t >= 30.45 && t < engineStartT;
      const isCranking = isCrank1 || isCrank2 || isCrank3 || isCrankFinal;
      const engineRunning = t >= engineStartT;

      if (t >= 24.9) {
        this._fireOnce('ignFail1', () => {
          if (this.sound) this.sound.playIgnitionFail();
          this._spawnComicSfx(null, 'KHH-KHH...', 'warn', {
            x: window.innerWidth * 0.56,
            y: window.innerHeight * 0.68,
          });
        });
      }
      if (t >= 26.55) {
        this._fireOnce('ignFail2', () => {
          if (this.sound) this.sound.playIgnitionFail();
        });
      }
      if (t >= 28.25) {
        this._fireOnce('ignFail3', () => {
          if (this.sound) this.sound.playIgnitionFail();
        });
      }
      if (t >= 30.45) {
        this._fireOnce('ignSuccess', () => {
          if (this.sound) this.sound.playEngineStartRoar();
          this._spawnComicSfx(null, 'VROOOM!', 'go', {
            x: window.innerWidth * 0.5,
            y: window.innerHeight * 0.58,
          });
        });
      }

      // Cranking shudder, real steering wheel & ignition key twist
      const crankPulse = isCranking ? Math.sin(t * 28) : 0;
      const engineVib = engineRunning ? Math.sin(t * 48) * 0.006 : crankPulse * 0.009;
      if (this.vehicle.steeringWheelGroup) {
        this.vehicle.steeringWheelGroup.rotation.z = engineRunning
          ? Math.sin(t * 6.5) * 0.06
          : crankPulse * 0.08;
      }
      this.ignitionKeyPivot.rotation.x = isCranking
        ? -0.62 - Math.abs(crankPulse) * 0.16
        : engineRunning
          ? -0.35
          : 0;

      // Left hand grips 9 o'clock of real steering wheel
      this.fpLeftHand.position.set(L.driverX - 0.19, L.sillY - 0.02 + engineVib, L.dashZ + 0.42);

      // Right hand twists ignition key -> grabs 3 o'clock of steering wheel once started!
      if (!engineRunning) {
        this.fpRightHand.position.set(
          L.driverX + 0.23,
          L.sillY - 0.1 + (isCranking ? crankPulse * 0.012 : 0),
          L.dashZ + 0.34
        );
        this.fpRightHand.rotation.z = isCranking ? -0.45 : 0;
      } else {
        const grabT = smooth01(seg(t, engineStartT, engineStartT + 0.32));
        this.fpRightHand.position.set(
          THREE.MathUtils.lerp(L.driverX + 0.23, L.driverX + 0.19, grabT),
          THREE.MathUtils.lerp(L.sillY - 0.1, L.sillY - 0.02 + engineVib, grabT),
          THREE.MathUtils.lerp(L.dashZ + 0.34, L.dashZ + 0.42, grabT)
        );
        this.fpRightHand.rotation.z = THREE.MathUtils.lerp(-0.45, 0, grabT);
      }

      // Update live KAÇIŞ-35 digital dashboard & real SpotLight headlights
      if (engineRunning) {
        const speedKey = `run_${Math.round(speedKmh)}`;
        if (this._lastDashState !== speedKey) {
          this._lastDashState = speedKey;
          this._drawIntroDashboard('run', speedKmh);
        }
        this.currentHeadlightLevel = Math.min(1, this.currentHeadlightLevel + dt * 4.2);
        this.cabLight.color.setHex(0x88c8d8);
        this.cabLight.intensity = 1.15;
      } else if (isCranking) {
        const flick = Math.sin(t * 24) > -0.15;
        const stateKey = `crank_${flick ? 1 : 0}`;
        if (this._lastDashState !== stateKey) {
          this._lastDashState = stateKey;
          this._drawIntroDashboard('crank', 0, flick);
        }
        this.currentHeadlightLevel = flick ? 0.24 : 0.04;
        this.cabLight.color.setHex(flick ? 0xd96b5a : 0x5c7c99);
        this.cabLight.intensity = flick ? 1.25 : 0.7;
      } else {
        if (this._lastDashState !== 'off') {
          this._lastDashState = 'off';
          this._drawIntroDashboard('off');
        }
        this.currentHeadlightLevel = 0.03;
        this.cabLight.color.setHex(0x6d92b5);
        this.cabLight.intensity = 0.85;
      }

      this.vehicle.setEnvironmentTime(0.42 + this.currentHeadlightLevel * 0.55, 0.35, engineRunning || isCranking);
      this.headlightBeamMat.opacity = this.currentHeadlightLevel * 0.6;
      this.headlightPoint.intensity = this.currentHeadlightLevel * 7.5;

      // --- UPDATED ENEMIES POUNDING LEFT WINDOW & HOUND LUNGING BY HOOD ---
      this.zombie1.root.visible = true;
      this.zombie2.root.visible = true;
      this.howler.root.visible = true;
      this.zombieDog.root.visible = true;

      const zApproach = smooth01(seg(t, 24.4, 27.2));
      const baseZ1X = THREE.MathUtils.lerp(0.6, this.pickupPos.x - 1.48, zApproach);
      const baseZ1Z = THREE.MathUtils.lerp(2.4, this.pickupPos.z - 0.52, zApproach);
      const baseZ2X = THREE.MathUtils.lerp(0.1, this.pickupPos.x - 1.56, zApproach);
      const baseZ2Z = THREE.MathUtils.lerp(3.5, this.pickupPos.z - 0.02, zApproach);

      this.zombie1.root.position.set(baseZ1X, 0.22, baseZ1Z);
      this.zombie2.root.position.set(baseZ2X, 0.2, baseZ2Z);
      this.zombie1.parts.pivot.position.set(0, this.zombie1.basePivotY, 0);
      this.zombie2.parts.pivot.position.set(0, this.zombie2.basePivotY, 0);
      this.zombie1.parts.pivot.rotation.set(0, 0, 0);
      this.zombie2.parts.pivot.rotation.set(0, 0, 0);
      // Face +X directly IN through the driver's left window!
      this.zombie1.root.rotation.y = -Math.PI * 0.5 + 0.08;
      this.zombie2.root.rotation.y = -Math.PI * 0.5 - 0.14;

      // Infected hound darts to front-left fender, snarling outside windshield/side mirror!
      const dogApp = smooth01(seg(t, 24.4, 27.4));
      this.zombieDog.root.position.set(
        THREE.MathUtils.lerp(0.8, this.pickupPos.x - 1.72, dogApp),
        0,
        THREE.MathUtils.lerp(0.4, this.pickupPos.z - 2.35, dogApp)
      );
      this.zombieDog.root.rotation.y = -Math.PI * 0.65;
      this._animateZombieRun(this.zombieDog, t * 14, dogApp < 0.98 ? 1.1 : 0.45);

      // Howler looms behind them in the mist (visible through left window & in live rearview mirror!)
      const hApp = smooth01(seg(t, 24.4, 28.0));
      this.howler.root.position.set(
        THREE.MathUtils.lerp(-3.6, this.pickupPos.x - 3.3, hApp),
        0,
        THREE.MathUtils.lerp(-1.6, this.pickupPos.z + 0.35, hApp)
      );
      this.howler.root.rotation.y = -Math.PI * 0.5;
      if (this.howler.parts.throatMat) {
        this.howler.parts.throatMat.emissiveIntensity = 1.6 + Math.sin(t * 15) * 0.7;
      }
      this.howlerGlow.intensity = 2.6;

      if (t >= 27.1 && t < driveStartT + 0.2) {
        const pound1 = Math.sin((t - 27.1) * 10.5);
        const pound2 = Math.sin((t - 27.1) * 10.5 + 2.4);

        this.zombie1.parts.armL.rotation.x = Math.PI * 0.52 + Math.max(0, pound1) * 0.52;
        this.zombie1.parts.armR.rotation.x = Math.PI * 0.52 + Math.max(0, -pound1) * 0.52;
        this.zombie1.parts.pivot.position.z = -Math.max(0, pound1) * 0.14;
        if (this.zombie1.parts.jaw) {
          this.zombie1.parts.jaw.position.y = this.zombie1.baseJawY - Math.abs(Math.sin(t * 15)) * 0.075;
        }
        this.zombie1.parts.head.rotation.z = Math.sin(t * 11) * 0.14;

        this.zombie2.parts.armL.rotation.x = Math.PI * 0.52 + Math.max(0, pound2) * 0.52;
        this.zombie2.parts.armR.rotation.x = Math.PI * 0.52 + Math.max(0, -pound2) * 0.52;
        this.zombie2.parts.pivot.position.z = -Math.max(0, pound2) * 0.14;
        if (this.zombie2.parts.jaw) {
          this.zombie2.parts.jaw.position.y = this.zombie2.baseJawY - Math.abs(Math.cos(t * 13)) * 0.075;
        }
        this.zombie2.parts.head.rotation.z = Math.cos(t * 10) * 0.16;

        const bangs = [
          { at: 27.75, id: 'bang1', text: 'BAM!' },
          { at: 28.42, id: 'bang2', text: 'GRRRR!' },
          { at: 29.02, id: 'bang3', text: 'BAM!' },
          { at: 29.62, id: 'bang4', text: 'GRAAH!' },
        ];
        bangs.forEach((b, idx) => {
          if (t >= b.at) {
            this._fireOnce(b.id, () => {
              if (this.sound) {
                this.sound.playWindowBang();
                if (idx === 1) this.sound.playZombieGrowl(true);
                else if (idx === 3) this.sound.playDogBark(true);
              }
              this.cameraShake = 0.34;
              this.windowCrackAlpha = Math.min(0.88, this.windowCrackAlpha + 0.24);
              this._spawnComicSfx(null, b.text, idx % 2 === 0 ? 'warn' : 'alert', {
                x: window.innerWidth * (0.44 + (idx % 2) * 0.16),
                y: window.innerHeight * (0.36 + (idx % 2) * 0.12),
              });
            });
          }
        });
      }

      this.windowCrackMat.opacity = this.windowCrackAlpha;

      // --- FIRST-PERSON HEAD LOOK CHOREOGRAPHY USING REAL getCockpitPose() ---
      let headYaw = 0; // 0 = straight ahead (-Z), +PI/2 = straight LEFT (-X)
      let headPitch = -0.06;

      if (t < 27.15) {
        this._setCaption('Soğuk akü tepki vermiyor! Kontağı tekrar çeviriyor...');
        headYaw = Math.sin(t * 2.4) * 0.05;
        headPitch = -0.15 + Math.sin(t * 3.5) * 0.03;
      } else if (t < 27.65) {
        const turnL = smooth01(seg(t, 27.15, 27.65));
        headYaw = turnL * 1.44;
        headPitch = THREE.MathUtils.lerp(-0.15, -0.02, turnL);
      } else if (t < 29.85) {
        this._setCaption('Zombiler sol cama vuruyor, enfekte köpek kaputa saldırıyor!');
        headYaw = 1.44 + Math.sin(t * 5.2) * 0.05;
        headPitch = -0.02 + Math.cos(t * 4.1) * 0.03;
      } else if (t < 30.35) {
        const turnBack = smooth01(seg(t, 29.85, 30.35));
        headYaw = THREE.MathUtils.lerp(1.44, 0, turnBack);
        headPitch = THREE.MathUtils.lerp(-0.02, -0.12, turnBack);
      } else if (t < engineStartT) {
        this._setCaption('Son bir deneme...');
        headYaw = 0;
        headPitch = -0.12;
      } else {
        this._setCaption('KAÇIŞ-35 çalıştı! Çamlı Vadi\'den Tahliye Tepesi\'ne kaçış başlıyor!');
        const liftEyes = smooth01(seg(t, engineStartT, engineStartT + 0.55));
        headYaw = 0;
        headPitch = THREE.MathUtils.lerp(-0.12, -0.03, liftEyes);
      }

      const pose = this.vehicle.getCockpitPose(headYaw, headPitch);
      this._camPos.copy(pose.eye);
      this._camPos.y += engineVib * 0.65;
      this._camLook.copy(pose.look);
    }

    // Apply camera transform + crisp shake
    this.camera.position.copy(this._camPos);
    if (this.cameraShake > 0) {
      const mag = this.cameraShake * 0.14;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
    }
    this.camera.lookAt(this._camLook);
  }
}
