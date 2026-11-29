import * as THREE from 'three';

// ============================================================================
// Vadi Kaçışı 2035 — Stylized 3D Cartoon Opening Cinematic
// Early chilly misty morning: log cabin exit -> axe from stump -> whistling
// walk (notes small->big from mouth) -> 3 tree chops -> growl & brow furrow ->
// 2 zombies emerge -> axe throw distraction -> sprint to pickup -> 1st-person
// ignition struggle & zombies pounding left window -> engine roar -> gameplay!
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

// Create a crisp 4-band cartoon cel-shading ramp texture
function createToonGradient() {
  const data = new Uint8Array([
    82, 86, 98, 255,
    148, 152, 162, 255,
    212, 214, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Soft radial fog wisp texture for layered morning mist
function createMistTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(202, 220, 236, 0.52)');
  grad.addColorStop(0.45, 'rgba(176, 198, 218, 0.28)');
  grad.addColorStop(1, 'rgba(150, 174, 198, 0.0)');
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
  grad.addColorStop(0, 'rgba(255, 245, 210, 0.52)');
  grad.addColorStop(0.55, 'rgba(235, 240, 220, 0.16)');
  grad.addColorStop(1, 'rgba(210, 225, 230, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Comic window impact smudge / crack canvas texture for left driver window
function createWindowImpactTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Cold breath condensation clouds
  const fog1 = ctx.createRadialGradient(108, 128, 6, 108, 128, 68);
  fog1.addColorStop(0, 'rgba(230, 242, 250, 0.55)');
  fog1.addColorStop(1, 'rgba(230, 242, 250, 0)');
  ctx.fillStyle = fog1;
  ctx.fillRect(0, 0, 256, 256);

  const fog2 = ctx.createRadialGradient(178, 146, 5, 178, 146, 54);
  fog2.addColorStop(0, 'rgba(220, 236, 248, 0.45)');
  fog2.addColorStop(1, 'rgba(220, 236, 248, 0)');
  ctx.fillStyle = fog2;
  ctx.fillRect(0, 0, 256, 256);

  // Cartoon spiderweb impact crack lines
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

// Seamless inverted-hull cartoon ink outline by inflating along averaged corner normals
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x161c22, side: THREE.BackSide });

function addInkOutline(mesh, thickness = 0.026) {
  const geo = mesh.geometry.clone();
  const pos = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const norm = geo.attributes.normal;

  // Average normals at shared vertex coordinates so box corners inflate without splitting!
  const sums = new Map();
  const keyOf = (i) =>
    `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;

  for (let i = 0; i < pos.count; i++) {
    const k = keyOf(i);
    let acc = sums.get(k);
    if (!acc) {
      acc = [0, 0, 0];
      sums.set(k, acc);
    }
    acc[0] += norm.getX(i);
    acc[1] += norm.getY(i);
    acc[2] += norm.getZ(i);
  }

  for (let i = 0; i < pos.count; i++) {
    const acc = sums.get(keyOf(i));
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    pos.setXYZ(
      i,
      pos.getX(i) + (acc[0] / len) * thickness,
      pos.getY(i) + (acc[1] / len) * thickness,
      pos.getZ(i) + (acc[2] / len) * thickness
    );
  }
  pos.needsUpdate = true;
  const outline = new THREE.Mesh(geo, OUTLINE_MAT);
  outline.renderOrder = -1;
  mesh.add(outline);
  return outline;
}

export class IntroCinematic {
  constructor({ sound, onComplete }) {
    this.sound = sound;
    this.onComplete = onComplete;

    this.active = false;
    this.time = 0;
    this.finished = false;
    this.firedEvents = new Set();
    this.lastStepTime = -1;
    this.lastBreathTime = -1;
    this.lastChimneyTime = -1;

    // DOM overlay references
    this.overlayEl = document.getElementById('intro-overlay');
    this.notesLayer = document.getElementById('intro-notes-layer');
    this.sfxLayer = document.getElementById('intro-sfx-layer');
    this.fadeEl = document.getElementById('intro-fade');
    this.progressBarEl = document.getElementById('intro-progress-fill');
    this.captionEl = document.getElementById('intro-caption');

    // Active floating 2D screen-space musical notes & comic popups
    this.floatingNotes = [];
    this.floatingSfx = [];
    this.worldParticles = []; // 3D wood chips & cold breath puffs

    this.cameraShake = 0;
    this.treeShake = 0;
    this.windowCrackAlpha = 0;
    this.currentHeadlightLevel = 0;

    // Reusable vectors
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();

    this.toonGrad = createToonGradient();
    this.mistTex = createMistTexture();
    this.beamTex = createBeamTexture();
    this.crackTex = createWindowImpactTexture();

    this._initScene();
  }

  _toon(color, extra = {}) {
    return new THREE.MeshToonMaterial({
      color,
      gradientMap: this.toonGrad,
      ...extra,
    });
  }

  _initScene() {
    this.scene = new THREE.Scene();
    // Chilly early-morning dim slate-blue misty atmosphere
    this.scene.background = new THREE.Color(0x4c6178);
    this.scene.fog = new THREE.FogExp2(0x5a7088, 0.036);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 180);

    // Dim cool early-morning sky/ground fill
    this.hemiLight = new THREE.HemisphereLight(0x8eaad0, 0x26352d, 0.78);
    this.scene.add(this.hemiLight);

    // Low pale dawn sunlight grazing through misty trees
    this.dawnSun = new THREE.DirectionalLight(0xe0ccb5, 0.92);
    this.dawnSun.position.set(-24, 15, -22);
    this.dawnSun.castShadow = true;
    this.dawnSun.shadow.mapSize.set(2048, 2048);
    this.dawnSun.shadow.camera.near = 2;
    this.dawnSun.shadow.camera.far = 90;
    const sd = 26;
    this.dawnSun.shadow.camera.left = -sd;
    this.dawnSun.shadow.camera.right = sd;
    this.dawnSun.shadow.camera.top = sd;
    this.dawnSun.shadow.camera.bottom = -sd;
    this.dawnSun.shadow.bias = -0.0005;
    this.scene.add(this.dawnSun);

    // Soft cool rim fill so characters stay legible in dim morning haze
    const rimLight = new THREE.DirectionalLight(0x7ca2cc, 0.36);
    rimLight.position.set(16, 11, 20);
    this.scene.add(rimLight);

    this._buildEnvironment();
    this._buildLogCabin();
    this._buildStumpAndWoodpile();
    this._buildTargetChoppingTree();
    this._buildAxe();
    this._buildParkedPickup();
    this._buildCockpitInterior();
    this._buildMan();
    this._buildZombies();
    this._buildMistLayers();
  }

  _buildEnvironment() {
    // Ground terrain: flat clearing (r < 20) gently rising outside into frosty early-morning woods
    const groundGeo = new THREE.PlaneGeometry(150, 170, 56, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const nonIdx = groundGeo.toNonIndexed();
    const pos = nonIdx.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const cFrostGrass = new THREE.Color(0x4c6848);
    const cDeepMoss = new THREE.Color(0x3a523c);
    const cPathDirt = new THREE.Color(0x6d5c4c);
    const cFrostPatch = new THREE.Color(0x889cab);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 3) {
      let cx = 0;
      let cz = 0;
      for (let k = 0; k < 3; k++) {
        const vx = pos.getX(i + k);
        const vz = pos.getZ(i + k);
        // Keep road strip along x=4.8, z < 10 and main clearing flat!
        const distClearing = Math.hypot(vx + 2, vz - 1);
        const distRoad = Math.abs(vx - 4.8);
        let h = 0;
        if (distClearing > 18 && !(vz < 12 && distRoad < 5.5)) {
          const blend = smooth01((distClearing - 18) / 14);
          h =
            (Math.sin(vx * 0.12 + vz * 0.08) * 1.6 +
              Math.cos(vx * 0.07 - vz * 0.11) * 1.4 +
              Math.max(0, (distClearing - 24) * 0.12)) *
            blend;
        }
        pos.setY(i + k, h);
        cx += vx / 3;
        cz += vz / 3;
      }

      // Color dirt escape road (x ~ 4.8, z < 8), cabin yard path, and frosted morning meadow
      const onRoad = cz < 9 && Math.abs(cx - 4.8) < 3.1;
      const onYardPath =
        (Math.hypot(cx - 0, cz - 7.0) < 3.6) ||
        (Math.abs((cx + 1.5) * 0.72 + (cz - 4.0) * -0.68) < 1.35 && cz < 6.5 && cz > -5.5 && cx < 1 && cx > -9.5);
      const frostNoise = (Math.sin(cx * 0.35 + cz * 0.42) + 1) * 0.5;

      if (onRoad || onYardPath) {
        tmp.copy(cPathDirt);
        if (frostNoise > 0.72) tmp.lerp(cFrostPatch, 0.22);
      } else {
        tmp.copy(cFrostGrass).lerp(cDeepMoss, (Math.sin(cx * 0.22 - cz * 0.19) + 1) * 0.5);
        if (frostNoise > 0.66) tmp.lerp(cFrostPatch, 0.35);
      }

      for (let k = 0; k < 3; k++) {
        colors[(i + k) * 3] = tmp.r;
        colors[(i + k) * 3 + 1] = tmp.g;
        colors[(i + k) * 3 + 2] = tmp.b;
      }
    }

    nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    nonIdx.computeVertexNormals();

    const groundMat = new THREE.MeshToonMaterial({
      vertexColors: true,
      gradientMap: this.toonGrad,
    });
    const ground = new THREE.Mesh(nonIdx, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Surrounding dense misty pine forest (seeded deterministic placement)
    let seed = 40291;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const trunkMat = this._toon(0x4b3324);
    const pineMats = [this._toon(0x3a5c36), this._toon(0x4a6f40), this._toon(0x5e824d)];
    const frostTipMat = this._toon(0x7c978d);

    const makePine = (scale = 1) => {
      const g = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 2.2, 6), trunkMat);
      t.position.y = 1.1;
      t.castShadow = true;
      g.add(t);
      for (let i = 0; i < 4; i++) {
        const frac = i / 3;
        const c = new THREE.Mesh(
          new THREE.ConeGeometry(2.05 - frac * 1.15, 2.2 - frac * 0.25, 7),
          i === 3 ? frostTipMat : pineMats[i % 3]
        );
        c.position.y = 2.3 + i * 1.25;
        c.rotation.y = i * 0.6;
        c.castShadow = true;
        c.receiveShadow = true;
        g.add(c);
      }
      g.scale.setScalar(scale);
      return g;
    };

    // Key framing pines around zombie ambush lane (z ~ -12 .. -16, x ~ -16 .. -7) so two zombies burst FROM BETWEEN trees!
    const ambushTrees = [
      [-14.6, -12.6, 1.35],
      [-11.2, -13.0, 1.22],
      [-7.8, -12.8, 1.3],
      [-13.4, -16.2, 1.45],
      [-9.4, -16.8, 1.4],
      [-16.2, -9.2, 1.28],
      [-6.0, -9.6, 1.15],
      // Pines framing cabin backdrop
      [-6.8, 13.5, 1.32],
      [6.4, 14.2, 1.25],
      [-3.5, 17.5, 1.5],
      [2.8, 18.2, 1.45],
      [9.2, 10.5, 1.22],
    ];
    ambushTrees.forEach(([x, z, s]) => {
      const p = makePine(s);
      p.position.set(x, 0, z);
      p.rotation.y = rand() * Math.PI * 2;
      this.scene.add(p);
    });

    // Trees lining the escape road ahead (-Z) so driving forward feels fast & cinematic!
    for (let z = -6; z > -78; z -= 5.8) {
      [-1, 1].forEach((side) => {
        const tx = 4.8 + side * (4.4 + rand() * 3.8);
        const tz = z + (rand() - 0.5) * 2.5;
        // Keep clear of chopping spot and zombie run path
        if (Math.hypot(tx + 9.4, tz + 4.6) < 4.5) return;
        if (tx > -11 && tx < 1.5 && tz > -9 && tz < 8) return;
        const p = makePine(0.95 + rand() * 0.65);
        p.position.set(tx, 0, tz);
        p.rotation.y = rand() * Math.PI * 2;
        this.scene.add(p);
      });
    }

    // Outer background forest ring
    for (let i = 0; i < 68; i++) {
      const angle = (i / 68) * Math.PI * 2 + (rand() - 0.5) * 0.14;
      const dist = 16 + rand() * 24;
      const tx = Math.cos(angle) * dist - 2;
      const tz = Math.sin(angle) * dist - 1;
      // Keep cabin yard, chopping path, and escape road lane clean
      if (Math.abs(tx - 4.8) < 4.6 && tz < 10) continue;
      if (tx > -13 && tx < 8 && tz > -12 && tz < 14) continue;
      const p = makePine(1.0 + rand() * 0.72);
      p.position.set(tx, 0, tz);
      p.rotation.y = rand() * Math.PI * 2;
      this.scene.add(p);
    }

    // Subtle boulders & fence near cabin yard
    const rockMat = this._toon(0x6e7382);
    [
      [-5.6, 9.2, 0.9],
      [-7.2, 3.2, 0.75],
      [9.4, 5.8, 1.05],
      [-12.6, -2.2, 0.95],
    ].forEach(([rx, rz, rr]) => {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), rockMat);
      b.position.set(rx, rr * 0.42, rz);
      b.scale.set(1.1, 0.72, 1.0);
      b.castShadow = true;
      b.receiveShadow = true;
      this.scene.add(b);
    });
  }

  _buildLogCabin() {
    // Rustic wooden log cabin at (0, 0, 12), front facade facing -Z!
    this.cabinGroup = new THREE.Group();
    this.cabinGroup.position.set(0, 0, 12.0);
    this.scene.add(this.cabinGroup);

    const logMat = this._toon(0x7c4e2e);
    const logDarkMat = this._toon(0x5e3a22);
    const plankMat = this._toon(0x9a673c);
    const roofMat = this._toon(0x3a3e46);
    const frostRoofMat = this._toon(0x8899aa);
    const stoneMat = this._toon(0x686c7a);
    const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xffca72 });
    const interiorWallMat = this._toon(0x9a6234, { emissive: 0x5c3312, emissiveIntensity: 0.75 });
    const ironMat = this._toon(0x22262c);

    // Cabin base foundation & porch deck (facing -Z: local z = -2.2 .. -4.2)
    const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.28, 2.2), plankMat);
    porchDeck.position.set(0, 0.14, -3.15);
    porchDeck.receiveShadow = true;
    addInkOutline(porchDeck, 0.025);
    this.cabinGroup.add(porchDeck);

    // Porch wooden step
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.62), logMat);
    step.position.set(0, 0.08, -4.45);
    step.receiveShadow = true;
    addInkOutline(step, 0.02);
    this.cabinGroup.add(step);

    // Main cabin body (left wall, right wall, upper header, back wall — leaving doorway OPEN!)
    const leftFront = new THREE.Mesh(new THREE.BoxGeometry(2.15, 3.15, 0.42), logMat);
    leftFront.position.set(-1.7, 1.58, -2.05);
    leftFront.castShadow = true;
    leftFront.receiveShadow = true;
    addInkOutline(leftFront, 0.025);
    this.cabinGroup.add(leftFront);

    const rightFront = leftFront.clone();
    rightFront.position.x = 1.7;
    this.cabinGroup.add(rightFront);

    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.44), logMat);
    doorHeader.position.set(0, 2.78, -2.05);
    doorHeader.castShadow = true;
    this.cabinGroup.add(doorHeader);

    // Side & back walls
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

    // Horizontal log-cabin timber ridges on the front facade + protruding corner log ends!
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

    // Warm lit cabin interior floor & cozy backdrop visible when door swings open!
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
    addInkOutline(doorLeaf, 0.02);
    this.doorPivot.add(doorLeaf);

    // Cartoon plank crossbars, iron hinges & doorknob
    const brace1 = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.15, 0.15), logDarkMat);
    brace1.position.set(0.6, 0.64, -0.02);
    const brace2 = brace1.clone();
    brace2.position.y = -0.64;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), this._toon(0xe6b44c));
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
    addInkOutline(roof, 0.03);
    this.cabinGroup.add(roof);

    // Light morning frost dusted across roof ridge
    const frostGeo = new THREE.CylinderGeometry(3.85, 3.85, 6.86, 3);
    frostGeo.rotateX(-Math.PI / 2);
    const frostCap = new THREE.Mesh(frostGeo, frostRoofMat);
    frostCap.scale.set(0.96, 0.46, 1.0);
    frostCap.position.set(0, 4.14, -0.8);
    this.cabinGroup.add(frostCap);

    // Porch posts
    [-2.55, 2.55].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.95, 0.24), logDarkMat);
      post.position.set(px, 1.65, -3.95);
      post.castShadow = true;
      addInkOutline(post, 0.02);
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

    // Warm hanging porch lantern right beside doorway
    const lanternGlass = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), warmGlowMat);
    lanternGlass.position.set(1.05, 2.38, -2.55);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 6), ironMat);
    lanternCap.position.set(1.05, 2.56, -2.55);
    this.cabinGroup.add(lanternGlass, lanternCap);

    // Stone chimney (emits pale morning woodsmoke!)
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.5, 0.85), stoneMat);
    chimney.position.set(1.65, 4.85, 0.4);
    chimney.castShadow = true;
    addInkOutline(chimney, 0.025);
    this.cabinGroup.add(chimney);
    this.chimneyAnchor = new THREE.Vector3(1.65, 6.18, 12.4);

    // Warm golden light spilling out of the cabin doorway & porch lantern
    this.cabinWarmLight = new THREE.PointLight(0xffb55a, 3.6, 13, 1.35);
    this.cabinWarmLight.position.set(0, 1.9, -1.2);
    this.cabinGroup.add(this.cabinWarmLight);

    const porchLanternLight = new THREE.PointLight(0xffbe68, 1.4, 8, 1.6);
    porchLanternLight.position.set(1.05, 2.35, -2.85);
    this.cabinGroup.add(porchLanternLight);
  }

  _buildStumpAndWoodpile() {
    // Chunky chopping stump with axe on top at (-2.4, 0, 5.2)
    this.stumpPos = new THREE.Vector3(-2.4, 0, 5.2);
    const g = new THREE.Group();
    g.position.copy(this.stumpPos);

    const barkMat = this._toon(0x5a3a26);
    const topMat = this._toon(0xd4ae7c);
    const logMat = this._toon(0x7c5032);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.68, 0.78, 8), barkMat);
    base.position.y = 0.39;
    base.castShadow = true;
    base.receiveShadow = true;
    addInkOutline(base, 0.025);
    g.add(base);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.06, 8), topMat);
    top.position.y = 0.79;
    g.add(top);

    // Small neat stack of firewood beside the stump
    const logGeo = new THREE.CylinderGeometry(0.13, 0.14, 0.82, 6);
    logGeo.rotateX(Math.PI / 2);
    [
      [-0.85, 0.14, 0.2],
      [-1.08, 0.14, 0.15],
      [-0.96, 0.35, 0.18],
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
    // Target pine tree at (-9.4, 0, -4.6) with thick accessible lower trunk & live chop notch!
    this.chopTreePos = new THREE.Vector3(-9.4, 0, -4.6);
    this.chopTreePivot = new THREE.Group();
    this.chopTreePivot.position.copy(this.chopTreePos);

    const trunkMat = this._toon(0x5c3b27);
    const pineDark = this._toon(0x3a5c35);
    const pineMid = this._toon(0x4b7040);
    const pineFrost = this._toon(0x759284);
    const notchMat = this._toon(0xdfb882);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 3.6, 8), trunkMat);
    trunk.position.y = 1.8;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    addInkOutline(trunk, 0.026);
    this.chopTreePivot.add(trunk);

    // Progressive chop notch wedge on +X side of trunk (where man chops!)
    this.chopNotch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.42), notchMat);
    this.chopNotch.position.set(0.42, 1.12, 0);
    this.chopNotch.rotation.z = 0.35;
    this.chopNotch.visible = false;
    this.chopTreePivot.add(this.chopNotch);

    for (let i = 0; i < 4; i++) {
      const frac = i / 3;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.35 - frac * 1.25, 2.35 - frac * 0.25, 8),
        i === 3 ? pineFrost : i % 2 === 0 ? pineDark : pineMid
      );
      cone.position.y = 3.55 + i * 1.32;
      cone.rotation.y = i * 0.5;
      cone.castShadow = true;
      addInkOutline(cone, 0.028);
      this.chopTreePivot.add(cone);
    }

    this.scene.add(this.chopTreePivot);
  }

  _buildAxe() {
    this.axeGroup = new THREE.Group();
    const handleMat = this._toon(0xa66d3f);
    const wrapMat = this._toon(0x332720);
    const steelMat = this._toon(0x98a6b5);
    const edgeMat = this._toon(0xe6eef6);

    // Handle aligned along +Y from grip origin (0, 0, 0) up to head at y = 0.85
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.96, 0.1), handleMat);
    handle.position.set(0, 0.42, 0);
    handle.castShadow = true;
    addInkOutline(handle, 0.018);
    this.axeGroup.add(handle);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.115), wrapMat);
    grip.position.set(0, 0.08, 0);
    this.axeGroup.add(grip);

    // Chunky cartoon steel axe head pointing toward -Z
    const headBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.3), steelMat);
    headBase.position.set(0, 0.8, -0.08);
    headBase.castShadow = true;
    addInkOutline(headBase, 0.018);
    this.axeGroup.add(headBase);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.2), edgeMat);
    blade.position.set(0, 0.8, -0.24);
    blade.castShadow = true;
    addInkOutline(blade, 0.016);
    this.axeGroup.add(blade);

    this.scene.add(this.axeGroup);
  }

  _buildParkedPickup() {
    // Grounded KAÇIŞ-35 ochre American pickup parked at (4.8, 0, 4.0) facing -Z!
    this.pickupPos = new THREE.Vector3(4.8, 0, 4.0);
    this.pickupGroup = new THREE.Group();
    this.pickupGroup.position.copy(this.pickupPos);

    const paintMat = this._toon(0xd97925);
    const cladMat = this._toon(0x262c33);
    const glassMat = new THREE.MeshToonMaterial({
      color: 0x5c859e,
      gradientMap: this.toonGrad,
      transparent: true,
      opacity: 0.72,
    });
    const alloyMat = this._toon(0x9aa4af);
    const tireMat = this._toon(0x1f2328);
    this.extHeadlightMat = new THREE.MeshBasicMaterial({ color: 0x999588 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xb8352a });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.28, 5.05), cladMat);
    chassis.position.set(0, 0.62, 0.02);
    this.pickupGroup.add(chassis);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.72, 1.56), paintMat);
    hood.position.set(0, 1.12, -1.86);
    hood.castShadow = true;
    addInkOutline(hood, 0.028);
    this.pickupGroup.add(hood);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.52, 0.14), cladMat);
    grille.position.set(0, 1.12, -2.64);
    this.pickupGroup.add(grille);

    const lightbar = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 0.15), this.extHeadlightMat);
    lightbar.position.set(0, 1.34, -2.66);
    this.pickupGroup.add(lightbar);

    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.34, 0.38), cladMat);
    bumperF.position.set(0, 0.7, -2.68);
    this.pickupGroup.add(bumperF);

    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.72, 1.62), paintMat);
    cabLower.position.set(0, 1.12, -0.32);
    cabLower.castShadow = true;
    addInkOutline(cabLower, 0.028);
    this.pickupGroup.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.82, 1.54), paintMat);
    cabUpper.position.set(0, 1.84, -0.26);
    cabUpper.castShadow = true;
    addInkOutline(cabUpper, 0.028);
    this.pickupGroup.add(cabUpper);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.68, 0.12), glassMat);
    windshield.position.set(0, 1.82, -1.04);
    windshield.rotation.x = 0.28;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.54, 1.18), glassMat);
    sideGlass.position.set(0, 1.86, -0.26);
    this.pickupGroup.add(windshield, sideGlass);

    // Animated driver-side door overlay on left side (-X) so we see him open & jump in!
    this.extDoorPivot = new THREE.Group();
    this.extDoorPivot.position.set(-1.1, 1.24, -1.06);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.96), paintMat);
    doorPanel.position.set(0, 0, 0.48);
    addInkOutline(doorPanel, 0.02);
    this.extDoorPivot.add(doorPanel);
    this.pickupGroup.add(this.extDoorPivot);

    // Pickup bed
    const bedL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 2.16), paintMat);
    bedL.position.set(-0.99, 1.18, 1.56);
    const bedR = bedL.clone();
    bedR.position.x = 0.99;
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 2.16), cladMat);
    bedFloor.position.set(0, 0.94, 1.56);
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.72, 0.18), paintMat);
    tailgate.position.set(0, 1.18, 2.58);
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.14, 0.1), tailMat);
    tailBar.position.set(0, 1.38, 2.67);
    this.pickupGroup.add(bedL, bedR, bedFloor, tailgate, tailBar);

    // 4 chunky wheels
    const tireGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.46, 12);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.49, 8);
    rimGeo.rotateZ(Math.PI / 2);
    [
      [-1.14, 0.58, -1.68],
      [1.14, 0.58, -1.68],
      [-1.14, 0.58, 1.54],
      [1.14, 0.58, 1.54],
    ].forEach(([wx, wy, wz]) => {
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.position.set(wx, wy, wz);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, alloyMat);
      rim.position.set(wx, wy, wz);
      this.pickupGroup.add(tire, rim);
    });

    this.scene.add(this.pickupGroup);
  }

  _buildCockpitInterior() {
    // Rich First-Person 3D Cartoon Pickup Interior!
    // Shown during Scene 8 (t >= 24.4s) while external pickup hides so there is ZERO z-fighting or clipping!
    this.cockpitGroup = new THREE.Group();
    this.cockpitGroup.position.copy(this.pickupPos);
    this.cockpitGroup.visible = false;

    const dashMat = this._toon(0x283038);
    const dashTrimMat = this._toon(0x3a4550);
    const pillarMat = this._toon(0x222930);
    const hoodPaintMat = this._toon(0xd97925);
    const sleeveMat = this._toon(0xd6453a);
    const gloveMat = this._toon(0x2b2d34);
    const keyMetalMat = this._toon(0xcfd8e3);
    const bezelMat = this._toon(0x161b20);

    // Interior cab subtle dim lighting
    this.cabLight = new THREE.PointLight(0x7aa4c8, 1.15, 4.5, 1.5);
    this.cabLight.position.set(-0.25, 2.02, -0.35);
    this.cockpitGroup.add(this.cabLight);

    // Visible exterior ochre pickup hood out through the front windshield!
    const extHood = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.56, 1.75), hoodPaintMat);
    extHood.position.set(0, 1.24, -1.96);
    addInkOutline(extHood, 0.025);
    const hoodCrest = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.1, 1.48), hoodPaintMat);
    hoodCrest.position.set(0, 1.54, -1.92);
    this.cockpitGroup.add(extHood, hoodCrest);

    // Dashboard body spanning left-to-right
    const dashMain = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.52, 0.72), dashMat);
    dashMain.position.set(0, 1.38, -1.04);
    addInkOutline(dashMain, 0.018);
    this.cockpitGroup.add(dashMain);

    // Instrument cluster hood right in front of driver (x = -0.46)
    const gaugeHood = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.36), dashTrimMat);
    gaugeHood.position.set(-0.46, 1.66, -0.98);
    addInkOutline(gaugeHood, 0.014);
    this.cockpitGroup.add(gaugeHood);

    const gaugePanel = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.17, 0.04), bezelMat);
    gaugePanel.position.set(-0.46, 1.64, -0.82);
    this.cockpitGroup.add(gaugePanel);

    // Glowing instrument status indicators (flicker red on crank fail -> blaze teal/green on engine start!)
    this.dashWarnMat = new THREE.MeshBasicMaterial({ color: 0x3b1818 });
    const warnLight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.02), this.dashWarnMat);
    warnLight.position.set(-0.62, 1.65, -0.79);
    this.cockpitGroup.add(warnLight);

    this.dashReadyMat = new THREE.MeshBasicMaterial({ color: 0x163238 });
    const readyBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.02), this.dashReadyMat);
    readyBar.position.set(-0.38, 1.65, -0.79);
    this.cockpitGroup.add(readyBar);

    this.dashDialMat = new THREE.MeshBasicMaterial({ color: 0x22303a });
    const speedoCircle = new THREE.Mesh(new THREE.CircleGeometry(0.058, 12), this.dashDialMat);
    speedoCircle.position.set(-0.48, 1.64, -0.785);
    this.cockpitGroup.add(speedoCircle);

    // Center console display screen
    this.centerScreenMat = new THREE.MeshBasicMaterial({ color: 0x19252d });
    const centerScreen = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.04), this.centerScreenMat);
    centerScreen.position.set(0.16, 1.62, -0.84);
    addInkOutline(centerScreen, 0.012);
    this.cockpitGroup.add(centerScreen);

    // Steering Column & Chunky Cartoon Steering Wheel
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.42, 8), pillarMat);
    col.rotation.x = Math.PI / 2 - 0.34;
    col.position.set(-0.46, 1.48, -0.74);
    this.cockpitGroup.add(col);

    this.wheelPivot = new THREE.Group();
    this.wheelPivot.position.set(-0.46, 1.54, -0.58);
    this.wheelPivot.rotation.x = -0.34;

    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.032, 8, 18), bezelMat);
    addInkOutline(wheelRim, 0.012);
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.045, 10), dashTrimMat);
    wheelHub.rotation.x = Math.PI / 2;
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.036, 0.028), dashTrimMat);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.21, 0.028), dashTrimMat);
    spokeV.position.y = -0.11;
    this.wheelPivot.add(wheelRim, wheelHub, spokeH, spokeV);
    this.cockpitGroup.add(this.wheelPivot);

    // Ignition Key Cylinder + Animated Key on right side of steering column!
    const ignHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.06, 8), dashTrimMat);
    ignHousing.rotation.z = Math.PI / 2;
    ignHousing.position.set(-0.29, 1.44, -0.69);
    this.cockpitGroup.add(ignHousing);

    this.ignitionKeyPivot = new THREE.Group();
    this.ignitionKeyPivot.position.set(-0.26, 1.44, -0.69);
    const keyBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.016, 0.025), keyMetalMat);
    keyBlade.position.x = 0.025;
    const keyFob = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.028), bezelMat);
    keyFob.position.x = 0.065;
    addInkOutline(keyFob, 0.008);
    this.ignitionKeyPivot.add(keyBlade, keyFob);
    this.cockpitGroup.add(this.ignitionKeyPivot);

    // Animated Left Gloved Hand gripping steering wheel!
    this.fpLeftHand = new THREE.Group();
    this.fpLeftHand.position.set(-0.67, 1.54, -0.56);
    const lMitten = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.13), gloveMat);
    addInkOutline(lMitten, 0.012);
    const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.42), sleeveMat);
    lSleeve.position.set(-0.08, -0.12, 0.22);
    lSleeve.rotation.set(0.38, 0.22, 0);
    addInkOutline(lSleeve, 0.014);
    this.fpLeftHand.add(lMitten, lSleeve);
    this.cockpitGroup.add(this.fpLeftHand);

    // Animated Right Gloved Hand (cranks ignition key -> then grabs wheel when engine starts!)
    this.fpRightHand = new THREE.Group();
    this.fpRightHand.position.set(-0.19, 1.44, -0.64);
    const rMitten = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.13), gloveMat);
    addInkOutline(rMitten, 0.012);
    const rSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.42), sleeveMat);
    rSleeve.position.set(0.12, -0.14, 0.22);
    rSleeve.rotation.set(0.42, -0.35, 0);
    addInkOutline(rSleeve, 0.014);
    this.fpRightHand.add(rMitten, rSleeve);
    this.cockpitGroup.add(this.fpRightHand);

    // Cab Roof, Left/Right A-Pillars, Left Door Sill & Left Side Mirror!
    const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.16, 1.75), pillarMat);
    roofHeader.position.set(0, 2.34, -0.34);
    this.cockpitGroup.add(roofHeader);

    const aPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.14), pillarMat);
    aPillarL.position.set(-1.02, 1.94, -1.04);
    aPillarL.rotation.x = 0.26;
    addInkOutline(aPillarL, 0.012);
    const aPillarR = aPillarL.clone();
    aPillarR.position.x = 1.02;
    this.cockpitGroup.add(aPillarL, aPillarR);

    // B-pillar behind left window
    const bPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.18), pillarMat);
    bPillarL.position.set(-1.04, 1.82, 0.28);
    this.cockpitGroup.add(bPillarL);

    // Left driver door interior sill & lower panel
    const doorPanelL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.68, 1.45), dashMat);
    doorPanelL.position.set(-1.04, 1.24, -0.38);
    addInkOutline(doorPanelL, 0.014);
    const doorSillL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 1.45), dashTrimMat);
    doorSillL.position.set(-1.02, 1.58, -0.38);
    this.cockpitGroup.add(doorPanelL, doorSillL);

    // Exterior Left Side Mirror visible through the left window!
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.08), pillarMat);
    mirrorArm.position.set(-1.16, 1.62, -0.92);
    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.12), pillarMat);
    mirrorHousing.position.set(-1.26, 1.66, -0.92);
    addInkOutline(mirrorHousing, 0.012);
    this.cockpitGroup.add(mirrorArm, mirrorHousing);

    // Translucent Left Driver Window Glass + Dynamic Impact Crack/Breath Overlay!
    const leftGlassMat = new THREE.MeshBasicMaterial({
      color: 0x9bc4de,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.72), leftGlassMat);
    leftGlass.rotation.y = Math.PI / 2;
    leftGlass.position.set(-1.04, 1.94, -0.38);
    this.cockpitGroup.add(leftGlass);

    this.windowCrackMat = new THREE.MeshBasicMaterial({
      map: this.crackTex,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const windowCrackMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.66), this.windowCrackMat);
    windowCrackMesh.rotation.y = Math.PI / 2;
    windowCrackMesh.position.set(-1.02, 1.94, -0.4);
    this.cockpitGroup.add(windowCrackMesh);

    // Subtle hanging rearview mirror at top center of windshield
    this.rearMirrorPivot = new THREE.Group();
    this.rearMirrorPivot.position.set(0, 2.26, -0.98);
    const mStem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.03), bezelMat);
    mStem.position.y = -0.06;
    const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.05), bezelMat);
    mBody.position.y = -0.14;
    this.rearMirrorPivot.add(mStem, mBody);
    this.cockpitGroup.add(this.rearMirrorPivot);

    // Volumetric Headlight Cones + Forward Headlight PointLight (blaze when engine starts!)
    const beamGeo = new THREE.ConeGeometry(2.6, 16, 12, 1, true);
    beamGeo.translate(0, -8, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.headlightBeamMat = new THREE.MeshBasicMaterial({
      map: this.beamTex,
      color: 0xfff0c2,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamL = new THREE.Mesh(beamGeo, this.headlightBeamMat);
    beamL.position.set(-0.85, 1.15, -2.65);
    const beamR = beamL.clone();
    beamR.position.x = 0.85;
    this.cockpitGroup.add(beamL, beamR);

    this.headlightPoint = new THREE.PointLight(0xffe9b5, 0.0, 24, 1.2);
    this.headlightPoint.position.set(0, 1.4, -7.2);
    this.cockpitGroup.add(this.headlightPoint);

    this.scene.add(this.cockpitGroup);
  }

  _buildMan() {
    // Expressive cartoon woodsman wearing Winter Coat (mont), Knit Beanie (bere), and Scarf (atkı)!
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const coatMat = this._toon(0xd6453a); // Warm crimson quilted winter parka
    const coatBandMat = this._toon(0xb8362d);
    const zipperMat = this._toon(0x282e36);
    const collarMat = this._toon(0xefe6d5); // Cozy fleece inner collar
    const pantsMat = this._toon(0x2e3b4c);
    const bootMat = this._toon(0x4b3322);
    const gloveMat = this._toon(0x282d34);
    const skinMat = this._toon(0xf6c39c);
    const cheekMat = this._toon(0xe6897b); // Chilly rosy winter cheeks!
    const beanieMat = this._toon(0xe2a032); // Warm mustard knitted beanie
    const beanieStripeMat = this._toon(0xf3ead8);
    const scarfTealMat = this._toon(0x24787d); // Cozy wrapped teal & cream scarf
    const scarfCreamMat = this._toon(0xf2e7d3);
    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xfefefe });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x161c22 });
    const browMat = this._toon(0x3a2518);
    const mouthDarkMat = new THREE.MeshBasicMaterial({ color: 0x2c1b18 });

    // --- LEGS & WINTER BOOTS ---
    const makeLeg = (sx) => {
      const piv = new THREE.Group();
      piv.position.set(sx * 0.16, 0.68, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.26), pantsMat);
      leg.position.y = -0.25;
      leg.castShadow = true;
      addInkOutline(leg, 0.02);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.34), bootMat);
      boot.position.set(0, -0.57, -0.04);
      boot.castShadow = true;
      addInkOutline(boot, 0.02);
      piv.add(leg, boot);
      return piv;
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);
    bodyPivot.add(legL, legR);

    // --- QUILTED WINTER COAT (MONT) ---
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.68, 0);
    bodyPivot.add(torsoPivot);

    const coatMain = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.78, 0.44), coatMat);
    coatMain.position.y = 0.39;
    coatMain.castShadow = true;
    addInkOutline(coatMain, 0.024);
    torsoPivot.add(coatMain);

    // Puffer coat horizontal quilting bands + front zipper + fur collar
    [0.22, 0.48].forEach((qy) => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.055, 0.46), coatBandMat);
      band.position.y = qy;
      torsoPivot.add(band);
    });
    const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.74, 0.04), zipperMat);
    zipper.position.set(0, 0.38, -0.22);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.46), collarMat);
    collar.position.y = 0.78;
    torsoPivot.add(zipper, collar);

    // --- COZY WRAPPED KNIT SCARF (ATKI) + ANIMATED TRAILING TAIL ---
    const scarfNeck = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.52), scarfTealMat);
    scarfNeck.position.set(0, 0.84, -0.01);
    scarfNeck.castShadow = true;
    addInkOutline(scarfNeck, 0.02);
    const scarfBand = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.54), scarfCreamMat);
    scarfBand.position.set(0, 0.84, -0.01);
    torsoPivot.add(scarfNeck, scarfBand);

    // Front cozy scarf drape hanging down chest so scarf is unmistakable from front view too!
    const scarfFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.09), scarfTealMat);
    scarfFront.position.set(0.16, 0.62, -0.25);
    addInkOutline(scarfFront, 0.015);
    const scarfFrontStripe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.06, 0.1), scarfCreamMat);
    scarfFrontStripe.position.set(0.16, 0.51, -0.25);
    torsoPivot.add(scarfFront, scarfFrontStripe);

    // Trailing scarf tail hanging over chest/back, dynamically sways!
    const scarfTail1 = new THREE.Group();
    scarfTail1.position.set(-0.2, 0.76, 0.22);
    const stMesh1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.09), scarfTealMat);
    stMesh1.position.y = -0.15;
    addInkOutline(stMesh1, 0.016);
    const stStripe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.07, 0.1), scarfCreamMat);
    stStripe.position.y = -0.25;
    scarfTail1.add(stMesh1, stStripe);

    const scarfTail2 = new THREE.Group();
    scarfTail2.position.set(0, -0.3, 0);
    const stMesh2 = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.26, 0.08), scarfTealMat);
    stMesh2.position.y = -0.12;
    addInkOutline(stMesh2, 0.015);
    scarfTail2.add(stMesh2);
    scarfTail1.add(scarfTail2);
    torsoPivot.add(scarfTail1);

    // --- ARTICULATED ARMS + WINTER GLOVES ---
    const makeArm = (sx) => {
      const piv = new THREE.Group();
      piv.position.set(sx * 0.44, 0.68, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.48, 0.24), coatMat);
      sleeve.position.y = -0.22;
      sleeve.castShadow = true;
      addInkOutline(sleeve, 0.02);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.25), collarMat);
      cuff.position.y = -0.44;
      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.17, 0.2), gloveMat);
      glove.position.y = -0.55;
      addInkOutline(glove, 0.016);
      piv.add(sleeve, cuff, glove);
      return piv;
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);
    torsoPivot.add(armL, armR);

    // Hand anchor on right glove for holding & swinging the axe
    const rightHandAnchor = new THREE.Group();
    rightHandAnchor.position.set(0, -0.56, -0.08);
    armR.add(rightHandAnchor);

    // --- EXPRESSIVE CARTOON HEAD + KNIT BEANIE (BERE) + ARTICULATED EYEBROWS ---
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.94, 0);
    torsoPivot.add(headPivot);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.52, 0.52), skinMat);
    skull.position.y = 0.24;
    skull.castShadow = true;
    addInkOutline(skull, 0.022);
    headPivot.add(skull);

    // Button nose & rosy cold-weather cheeks
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.09), this._toon(0xebaa82));
    nose.position.set(0, 0.22, -0.28);
    const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.02), cheekMat);
    cheekL.position.set(-0.18, 0.16, -0.265);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.18;
    headPivot.add(nose, cheekL, cheekR);

    // Expressive Cartoon Eyes (white sclera + dark movable pupils)
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.03), scleraMat);
    eyeL.position.set(-0.13, 0.28, -0.262);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.13;
    const pupilL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.075, 0.04), pupilMat);
    pupilL.position.set(-0.13, 0.28, -0.27);
    const pupilR = pupilL.clone();
    pupilR.position.x = 0.13;
    headPivot.add(eyeL, eyeR, pupilL, pupilR);

    // ARTICULATED THICK CARTOON EYEBROWS (for unmistakable "kaşlarını çatıyor"!)
    const browLPivot = new THREE.Group();
    browLPivot.position.set(-0.13, 0.375, -0.282);
    const browLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.056, 0.052), browMat);
    browLPivot.add(browLMesh);

    const browRPivot = new THREE.Group();
    browRPivot.position.set(0.13, 0.375, -0.282);
    const browRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.056, 0.052), browMat);
    browRPivot.add(browRMesh);

    // Subtle cartoon brow-furrow crease line between eyebrows when frowning!
    const browCrease = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.025), this._toon(0xc88a68));
    browCrease.position.set(0, 0.335, -0.272);
    browCrease.visible = false;

    headPivot.add(browLPivot, browRPivot, browCrease);

    // Animated Mouth Variants (Neutral / Whistling "O" / Tense Frown / Alarmed Gasp)
    const mouthNeutral = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.036, 0.03), mouthDarkMat);
    mouthNeutral.position.set(0, 0.11, -0.268);

    const mouthWhistle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.018, 6, 12), mouthDarkMat);
    mouthWhistle.position.set(0, 0.115, -0.272);
    mouthWhistle.visible = false;

    const mouthTense = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.042, 0.03), mouthDarkMat);
    mouthTense.position.set(0, 0.105, -0.268);
    mouthTense.rotation.z = 0.09;
    mouthTense.visible = false;

    const mouthSurprise = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.04), mouthDarkMat);
    mouthSurprise.position.set(0, 0.1, -0.27);
    mouthSurprise.visible = false;

    headPivot.add(mouthNeutral, mouthWhistle, mouthTense, mouthSurprise);

    // Exact 3D Mouth Anchor for cold breath puffs & small->big musical notes!
    const mouthAnchor = new THREE.Object3D();
    mouthAnchor.position.set(0, 0.115, -0.32);
    headPivot.add(mouthAnchor);

    // --- KNITTED WINTER BEANIE (BERE) WITH CUFF & POM-POM ---
    const beanieCuff = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.59), beanieMat);
    beanieCuff.position.set(0, 0.46, 0.01);
    addInkOutline(beanieCuff, 0.02);
    const beanieStripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.075, 0.57), beanieStripeMat);
    beanieStripe.position.set(0, 0.56, 0.02);
    const beanieDome = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.25, 8), beanieMat);
    beanieDome.position.set(0, 0.67, 0.03);
    beanieDome.castShadow = true;
    addInkOutline(beanieDome, 0.02);
    const pom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), beanieStripeMat);
    pom.position.set(0, 0.84, 0.04);
    addInkOutline(pom, 0.015);
    headPivot.add(beanieCuff, beanieStripe, beanieDome, pom);

    this.scene.add(root);

    this.man = {
      root,
      bodyPivot,
      torsoPivot,
      headPivot,
      legL,
      legR,
      armL,
      armR,
      rightHandAnchor,
      scarfTail1,
      scarfTail2,
      browLPivot,
      browRPivot,
      browCrease,
      pupilL,
      pupilR,
      mouthNeutral,
      mouthWhistle,
      mouthTense,
      mouthSurprise,
      mouthAnchor,
    };
  }

  _createZombieActor({ skinHex, shirtHex, pantsHex, eyeHex, accessory }) {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    root.add(pivot);

    const skinMat = this._toon(skinHex);
    const shirtMat = this._toon(shirtHex);
    const pantsMat = this._toon(pantsHex);
    const eyeMat = new THREE.MeshBasicMaterial({ color: eyeHex });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0x1a1e24 });
    const toothMat = new THREE.MeshBasicMaterial({ color: 0xf4f0d8 });

    const makeLeg = (sx) => {
      const p = new THREE.Group();
      p.position.set(sx * 0.16, 0.64, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.64, 0.24), pantsMat);
      m.position.y = -0.32;
      m.castShadow = true;
      addInkOutline(m, 0.022);
      p.add(m);
      return p;
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.38), shirtMat);
    torso.position.y = 0.98;
    torso.castShadow = true;
    addInkOutline(torso, 0.024);

    // Outstretched cartoon zombie arms pivoted at shoulders
    const makeArm = (sx) => {
      const p = new THREE.Group();
      p.position.set(sx * 0.44, 1.24, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.64, 0.21), skinMat);
      m.position.set(0, -0.28, 0);
      m.castShadow = true;
      addInkOutline(m, 0.02);
      p.add(m);
      p.rotation.x = Math.PI * 0.45;
      return p;
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);

    // Oversized expressive cartoon zombie head with snapping jaw!
    const head = new THREE.Group();
    head.position.set(0, 1.62, -0.05);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.54), skinMat);
    skull.position.y = 0.06;
    skull.castShadow = true;
    addInkOutline(skull, 0.024);
    head.add(skull);

    // Mismatched goofy-scary cartoon eyes!
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.07), eyeMat);
    eyeL.position.set(-0.14, 0.1, -0.26);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.07), eyeMat);
    eyeR.position.set(0.14, 0.08, -0.26);
    const pupL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.09), pupilMat);
    pupL.position.set(-0.14, 0.1, -0.27);
    const pupR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.09), pupilMat);
    pupR.position.set(0.15, 0.09, -0.27);
    head.add(eyeL, eyeR, pupL, pupR);

    // Angry slanted brows
    const zBrowMat = this._toon(0x1f3524);
    const zbL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.05), zBrowMat);
    zbL.position.set(-0.14, 0.21, -0.28);
    zbL.rotation.z = -0.28;
    const zbR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.05), zBrowMat);
    zbR.position.set(0.14, 0.21, -0.28);
    zbR.rotation.z = 0.28;
    head.add(zbL, zbR);

    // Snapping hinged jaw + dark mouth cavity + cartoon teeth
    const mouthCavity = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.14), mouthMat);
    mouthCavity.position.set(0, -0.14, -0.22);
    head.add(mouthCavity);

    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.14, -0.08);
    const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.42), skinMat);
    jawMesh.position.set(0, -0.07, -0.14);
    addInkOutline(jawMesh, 0.018);
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), toothMat);
    t1.position.set(-0.1, 0.01, -0.32);
    const t2 = t1.clone();
    t2.position.x = 0.09;
    jawPivot.add(jawMesh, t1, t2);
    head.add(jawPivot);

    // Accessory matching game variants
    if (accessory === 'hardhat') {
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.37, 0.24, 7), this._toon(0xf97316));
      hat.position.y = 0.36;
      addInkOutline(hat, 0.02);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      lamp.position.set(0, 0.36, -0.32);
      head.add(hat, lamp);
    } else {
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.52), this._toon(0x1e293b));
      hair.position.y = 0.32;
      head.add(hair);
    }

    pivot.add(legL, legR, torso, armL, armR, head);
    this.scene.add(root);

    return { root, pivot, legL, legR, armL, armR, head, jawPivot };
  }

  _buildZombies() {
    this.zombie1 = this._createZombieActor({
      skinHex: 0x3ec858,
      shirtHex: 0x0ea5e9,
      pantsHex: 0x475569,
      eyeHex: 0xfacc15,
      accessory: 'hair',
    });
    this.zombie2 = this._createZombieActor({
      skinHex: 0x45c490,
      shirtHex: 0xf97316,
      pantsHex: 0x334155,
      eyeHex: 0xffffff,
      accessory: 'hardhat',
    });
    this.zombie1.root.visible = false;
    this.zombie2.root.visible = false;
  }

  _buildMistLayers() {
    // Low-lying soft drifting morning forest fog wisps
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
        opacity: 0.42,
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

    // Project a point slightly ahead of his lips so notes ALWAYS float outward from his mouth!
    const aheadLocal = new THREE.Vector3(0, 0.18, -0.85);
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
  // 3D Wood Chips, Cold Breath Puffs & Chimney Smoke
  // =========================================================================

  _spawnWoodChips(worldPos, count = 11) {
    const geo = new THREE.BoxGeometry(0.11, 0.045, 0.055);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xe5c38b : i % 3 === 1 ? 0xa36c3d : 0x5d824b,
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
      opacity: 0.46,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), mat);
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
      opacity: 0.36,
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

  // =========================================================================
  // Public Lifecycle Controls
  // =========================================================================

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  start() {
    this.active = true;
    this.finished = false;
    this.time = 0;
    this.firedEvents.clear();
    this.lastStepTime = -1;
    this.lastBreathTime = -1;
    this.lastChimneyTime = -1;
    this.cameraShake = 0;
    this.treeShake = 0;
    this.windowCrackAlpha = 0;
    this.currentHeadlightLevel = 0;

    this._clearTransientVisuals();

    // Reset actors & props
    this.doorPivot.rotation.y = 0;
    this.chopNotch.visible = false;
    this.chopTreePivot.rotation.set(0, 0, 0);
    this.pickupGroup.visible = true;
    this.pickupGroup.position.copy(this.pickupPos);
    this.extDoorPivot.rotation.y = 0;
    this.cockpitGroup.visible = false;
    this.cockpitGroup.position.copy(this.pickupPos);
    this.windowCrackMat.opacity = 0;
    this.headlightBeamMat.opacity = 0;
    this.headlightPoint.intensity = 0;

    // Place axe back into scene root on top of the chopping stump
    this.scene.add(this.axeGroup);
    this._placeAxeOnStump();

    // Place man just inside the wooden cabin ready to open door & step out
    this.man.root.visible = true;
    this.man.root.position.set(0, 0.28, 10.65);
    this.man.root.rotation.set(0, 0, 0);
    this._setManMouth('neutral');
    this._setManBrows(0);

    this.zombie1.root.visible = false;
    this.zombie2.root.visible = false;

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

    // Apply initial frame pose immediately so first rendered frame is clean
    this._applyTimeline(0, 0.016);
  }

  skip() {
    if (!this.active || this.finished) return;
    this._finish();
  }

  stop() {
    this.active = false;
    if (this.sound) this.sound.stopColdWind();
    if (this.overlayEl) this.overlayEl.classList.add('hidden');
    this._clearTransientVisuals();
  }

  _finish() {
    if (this.finished) return;
    this.finished = true;
    this.active = false;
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
      p.mesh.material.dispose();
    });
    this.worldParticles = [];
    if (this.notesLayer) this.notesLayer.innerHTML = '';
    if (this.sfxLayer) this.sfxLayer.innerHTML = '';
  }

  // =========================================================================
  // Character Expression & Pose Helpers
  // =========================================================================

  _placeAxeOnStump() {
    this.axeGroup.position.set(this.stumpPos.x + 0.08, 0.84, this.stumpPos.z - 0.02);
    this.axeGroup.rotation.set(0.55, 0.65, -0.35);
  }

  _setManMouth(mode) {
    this.man.mouthNeutral.visible = mode === 'neutral';
    this.man.mouthWhistle.visible = mode === 'whistle';
    this.man.mouthTense.visible = mode === 'tense';
    this.man.mouthSurprise.visible = mode === 'surprise';
  }

  // furrow: -0.5 (raised surprise) .. 0 (relaxed) .. 1.0 (deep angry/suspicious furrowed V-brows!)
  _setManBrows(furrow) {
    const f = Math.max(-0.5, Math.min(1.15, furrow));
    // Face looks along local -Z: inner brow tips dip DOWN (-Y) for angry/suspicious V-furrow!
    this.man.browLPivot.rotation.z = -f * 0.44;
    this.man.browRPivot.rotation.z = f * 0.44;
    const yOff = f > 0 ? -f * 0.044 : -f * 0.055;
    this.man.browLPivot.position.y = 0.375 + yOff;
    this.man.browRPivot.position.y = 0.375 + yOff;
    if (this.man.browCrease) {
      this.man.browCrease.visible = f > 0.45;
    }
  }

  _animateWalk(cycle, stride = 0.58, armScale = 0.8, bounce = 0.065) {
    const s = Math.sin(cycle);
    this.man.legL.rotation.x = s * stride;
    this.man.legR.rotation.x = -s * stride;
    this.man.armL.rotation.x = -s * stride * armScale;
    this.man.armR.rotation.x = s * stride * armScale;
    this.man.bodyPivot.position.y = Math.abs(Math.cos(cycle)) * bounce;
  }

  _animateZombieRun(zActor, phase, speed = 1.0, lunge = 0) {
    const s = Math.sin(phase);
    zActor.legL.rotation.x = s * 0.72 * speed;
    zActor.legR.rotation.x = -s * 0.72 * speed;
    zActor.armL.rotation.x = Math.PI * 0.48 + Math.sin(phase * 1.15) * 0.22 + lunge;
    zActor.armR.rotation.x = Math.PI * 0.48 - Math.sin(phase * 1.15) * 0.22 + lunge;
    zActor.pivot.position.y = Math.abs(Math.cos(phase)) * 0.09 * speed;
    zActor.pivot.rotation.z = Math.sin(phase * 0.5) * 0.1;
    zActor.head.rotation.z = Math.cos(phase * 0.7) * 0.12;
    zActor.jawPivot.rotation.x = -(0.18 + Math.abs(Math.sin(phase * 1.4)) * 0.36);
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

    // Chimney gentle smoke during outdoor cabin scenes
    if (t < 24.4 && t - this.lastChimneyTime > 0.65) {
      this.lastChimneyTime = t;
      this._spawnChimneySmoke();
    }

    // Apply core choreographed timeline
    this._applyTimeline(t, dt);

    // Update 3D particles (wood chips, cold breath, chimney smoke)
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
      const scale = 0.22 + easeOutCubic(p) * 1.38; // Unmistakably grows small -> big!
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

    // Reset neutral base rotations each frame before beat overrides
    man.bodyPivot.position.set(0, 0, 0);
    man.bodyPivot.rotation.set(0, 0, 0);
    man.torsoPivot.rotation.set(0, 0, 0);
    man.headPivot.rotation.set(0, 0, 0);
    man.armL.rotation.set(0, 0, 0.08);
    man.armR.rotation.set(0, 0, -0.08);
    man.legL.rotation.set(0, 0, 0);
    man.legR.rotation.set(0, 0, 0);
    man.pupilL.position.x = -0.13;
    man.pupilR.position.x = 0.13;

    // Subtle idle scarf wave (negative X trails cleanly backward behind coat!)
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

    // Global fade-in (0..0.9s) and fade-out into gameplay (32.55..33.4s)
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
    // BEAT 1 (0.0s – 4.2s): CABIN DOOR OPENS — MAN EXITS WOODEN CABIN
    // Camera is directly outside the cabin door, straight in front of it (3rd person)!
    // -----------------------------------------------------------------------
    if (t < 4.2) {
      this._setCaption('Sabahın ilk ışıkları — Soğuk ve sisli orman...');
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();

      // Door opens smoothly inward (+Z) at 0.95s .. 2.05s
      if (t >= 0.95) {
        this._fireOnce('cabinDoor', () => this.sound && this.sound.playCabinDoorCreak());
      }
      const doorOpen = smooth01(seg(t, 0.95, 2.05));
      this.doorPivot.rotation.y = -doorOpen * 1.68;

      // Man steps out of doorway directly toward camera onto porch & down porch step!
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
        this._animateWalk(walkT * 14.5, 0.52, 0.72, 0.055);
        if (t - this.lastStepTime > 0.44) {
          this.lastStepTime = t;
          if (this.sound) this.sound.playFootstep(false);
        }
      }

      // Cold morning breath puff right as he steps onto the chilly porch!
      if (t > 2.35 && t - this.lastBreathTime > 1.25) {
        this.lastBreathTime = t;
        man.root.updateMatrixWorld(true);
        this._spawnColdBreath(man.mouthAnchor.getWorldPosition(this._v2), new THREE.Vector3(0, 0, -1));
      }

      // Camera DIRECTLY outside & centered straight in front of the cabin door!
      const dollyZ = THREE.MathUtils.lerp(3.15, 2.55, smooth01(t / 4.2));
      this._camPos.set(0.0, 1.82, dollyZ);
      this._camLook.set(0.0, 1.48, 9.75);
    }

    // -----------------------------------------------------------------------
    // BEAT 2 (4.2s – 6.8s): WALK TO CHOPPING STUMP & GRAB AXE OFF TOP
    // -----------------------------------------------------------------------
    else if (t < 6.8) {
      this._setCaption('Kütüğün üstündeki baltayı alıp odun kesmeye yola çıkıyor...');
      this.doorPivot.rotation.y = THREE.MathUtils.lerp(-1.68, -0.22, smooth01(seg(t, 4.2, 5.2)));

      if (t < 5.25) {
        // Walking from porch step (-0.35, 0, 7.15) to stump side (-1.62, 0, 5.45)
        const w = easeInOutQuad(seg(t, 4.2, 5.25));
        const px = THREE.MathUtils.lerp(-0.35, -1.62, w);
        const pz = THREE.MathUtils.lerp(7.15, 5.45, w);
        man.root.position.set(px, 0, pz);
        man.root.rotation.y = Math.atan2(1.27, 1.7);
        this._animateWalk(w * 9.5, 0.54, 0.75, 0.055);
        if (t - this.lastStepTime > 0.42) {
          this.lastStepTime = t;
          if (this.sound) this.sound.playFootstep(false);
        }
      } else if (t < 6.15) {
        // Lean forward, reach hand onto stump, yank axe off!
        man.root.position.set(-1.62, 0, 5.45);
        man.root.rotation.y = Math.atan2(-(-2.4 - -1.62), -(5.2 - 5.45));
        const reach = seg(t, 5.25, 5.72);
        const lift = seg(t, 5.72, 6.15);

        if (t < 5.72) {
          const r = smooth01(reach);
          man.torsoPivot.rotation.x = -r * 0.28;
          man.armR.rotation.x = r * 1.18;
          man.armL.rotation.x = r * 0.25;
        } else {
          this._fireOnce('axeGrab', () => {
            // Attach axe cleanly to his right hand!
            man.rightHandAnchor.add(this.axeGroup);
            this.axeGroup.position.set(0, -0.02, 0);
            this.axeGroup.rotation.set(-Math.PI * 0.5, 0, 0);
            if (this.sound) this.sound.playAxeGrab();
          });
          const l = smooth01(lift);
          man.torsoPivot.rotation.x = THREE.MathUtils.lerp(-0.28, 0.0, l);
          // Lift axe smoothly onto shoulder!
          man.armR.rotation.x = THREE.MathUtils.lerp(1.18, 2.15, l);
          man.armR.rotation.z = THREE.MathUtils.lerp(-0.08, -0.22, l);
          this.axeGroup.rotation.set(THREE.MathUtils.lerp(-Math.PI * 0.5, -1.72, l), 0, 0);
        }
      } else {
        // Turn toward misty forest path with axe resting over shoulder!
        const turnT = smooth01(seg(t, 6.15, 6.8));
        man.root.position.set(-1.62, 0, 5.45);
        const targetYaw = Math.atan2(6.4, 9.7); // heading toward (-8.0, -4.3)
        man.root.rotation.y = THREE.MathUtils.lerp(1.25, targetYaw, turnT);
        man.armR.rotation.x = 2.15;
        man.armR.rotation.z = -0.22;
        this.axeGroup.rotation.set(-1.72, 0, 0);
      }

      // Smooth dolly-pan framing stump, man, and subtly showing parked KAÇIŞ-35 across the yard
      const camT = smooth01(seg(t, 4.2, 6.8));
      this._camPos.set(
        THREE.MathUtils.lerp(0.0, -4.4, camT),
        THREE.MathUtils.lerp(1.82, 2.05, camT),
        THREE.MathUtils.lerp(2.55, 1.35, camT)
      );
      this._camLook.set(
        THREE.MathUtils.lerp(-0.6, -1.35, camT),
        1.25,
        THREE.MathUtils.lerp(6.8, 5.1, camT)
      );
    }

    // -----------------------------------------------------------------------
    // BEAT 3 (6.8s – 11.4s): WHISTLING WALK INTO THE MISTY FOREST
    // Musical notes emerge directly from his mouth growing SMALL -> BIG!
    // -----------------------------------------------------------------------
    else if (t < 11.4) {
      this._setCaption('Ormana yürürken neşeyle ıslık çalıyor...');
      this._setManMouth('whistle');
      this._setManBrows(-0.14); // cheerful slightly lifted brows

      const w = seg(t, 6.8, 11.4);
      const px = THREE.MathUtils.lerp(-1.62, -7.85, w);
      const pz = THREE.MathUtils.lerp(5.45, -4.45, w);
      const walkYaw = Math.atan2(-(-7.85 - -1.62), -(-4.45 - 5.45));
      man.root.position.set(px, 0, pz);
      man.root.rotation.y = walkYaw;

      // Cheerful jaunty woodsman stroll with axe resting over right shoulder!
      const cycle = w * 24.5;
      this._animateWalk(cycle, 0.56, 0.72, 0.085);
      man.armR.rotation.x = 2.15 + Math.sin(cycle) * 0.08;
      man.armR.rotation.z = -0.22;
      this.axeGroup.rotation.set(-1.72, 0, 0);

      // Happy head bob & whistling lip pulse
      man.headPivot.rotation.z = Math.sin(cycle * 0.5) * 0.08;
      man.headPivot.rotation.x = -0.05 + Math.sin(t * 6.5) * 0.04;
      const lipPulse = 1 + Math.sin(t * 14) * 0.16;
      man.mouthWhistle.scale.setScalar(lipPulse);

      // Fluttering scarf tail trailing backward in chilly morning breeze
      man.scarfTail1.rotation.x = -(0.28 + Math.sin(t * 5.2) * 0.16);
      man.scarfTail2.rotation.x = -(0.34 + Math.cos(t * 5.8) * 0.2);

      if (t - this.lastStepTime > 0.44) {
        this.lastStepTime = t;
        if (this.sound) this.sound.playFootstep(false);
      }

      // Cold breath puffs periodically
      if (t - this.lastBreathTime > 1.35) {
        this.lastBreathTime = t;
        man.root.updateMatrixWorld(true);
        const fwd = new THREE.Vector3(-Math.sin(walkYaw), 0, -Math.cos(walkYaw));
        this._spawnColdBreath(man.mouthAnchor.getWorldPosition(this._v2), fwd);
      }

      // Trigger cheerful whistle melody + spawn 2D cartoon notes RIGHT from his mouth!
      WHISTLE_MELODY.forEach((note, idx) => {
        if (t >= note.t) {
          this._fireOnce(`whistle_${idx}`, () => {
            if (this.sound) this.sound.playWhistleNote(note.freq, note.dur, note.glide);
            this._spawnWhistleNoteVisual(note.sym, idx);
          });
        }
      });

      // Crisp 3/4 FRONT-SIDE tracking camera so we clearly see his whistling face,
      // beanie, scarf, winter coat, AND musical notes floating small->big from his mouth!
      const sideLeadX = -3.05;
      const sideLeadZ = -1.55;
      this._camPos.set(px + sideLeadX, 1.88, pz + sideLeadZ);
      this._camLook.set(px - 0.1, 1.54, pz);
    }

    // -----------------------------------------------------------------------
    // BEAT 4 (11.4s – 15.6s): CHOPPING THE TREE — EXACTLY 3 STRIKES!
    // -----------------------------------------------------------------------
    else if (t < 15.6) {
      this._setCaption('Baltayı kavrayıp ağacı kesmeye başlıyor...');
      this._setManMouth('neutral');
      this._setManBrows(0.18); // focused effort brows

      // Position man beside the target pine tree (-9.4, 0, -4.6), facing -X toward trunk!
      const settle = smooth01(seg(t, 11.4, 12.1));
      const px = THREE.MathUtils.lerp(-7.85, -8.12, settle);
      const pz = THREE.MathUtils.lerp(-4.45, -4.6, settle);
      man.root.position.set(px, 0, pz);
      man.root.rotation.y = THREE.MathUtils.lerp(0.56, Math.PI * 0.5, settle); // local -Z points toward -X!

      // Axe aligned blade-forward in chopping grip!
      this.axeGroup.rotation.set(-Math.PI * 0.5, 0, 0);

      // 3 crisp cartoon chop cycles:
      // Hit #1: 12.10..13.25 (impact at 12.78s)
      // Hit #2: 13.25..14.40 (impact at 13.93s)
      // Hit #3: 14.40..15.60 (impact at 15.08s)
      const hits = [
        { start: 12.1, hit: 12.78, end: 13.25, id: 'chop1' },
        { start: 13.25, hit: 13.93, end: 14.4, id: 'chop2' },
        { start: 14.4, hit: 15.08, end: 15.6, id: 'chop3' },
      ];

      let armSwingX = 0.6;
      let torsoTwist = 0;
      let torsoLean = 0;

      if (t < 12.1) {
        // Bringing axe down from shoulder into ready stance
        armSwingX = THREE.MathUtils.lerp(2.35, 0.72, settle);
        man.armL.rotation.x = THREE.MathUtils.lerp(0.2, 0.65, settle);
        man.armL.rotation.z = 0.25;
      } else {
        for (let hi = 0; hi < hits.length; hi++) {
          const h = hits[hi];
          if (t >= h.start && t <= h.end) {
            if (t < h.hit - 0.16) {
              // Wind up back over shoulder!
              const w = smooth01((t - h.start) / (h.hit - 0.16 - h.start));
              armSwingX = THREE.MathUtils.lerp(0.55, 2.55, w);
              torsoTwist = THREE.MathUtils.lerp(0.1, -0.45, w);
              torsoLean = THREE.MathUtils.lerp(0.08, -0.18, w);
            } else if (t < h.hit) {
              // Fast powerful downward chop!
              const sw = clamp01((t - (h.hit - 0.16)) / 0.16);
              const e = sw * sw;
              armSwingX = THREE.MathUtils.lerp(2.55, 0.85, e);
              torsoTwist = THREE.MathUtils.lerp(-0.45, 0.35, e);
              torsoLean = THREE.MathUtils.lerp(-0.18, 0.24, e);
            } else {
              // Impact & brief recoil follow-through!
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

      // Medium 3/4 side-front angle framing man + chopping pine tree + misty woods behind!
      this._camPos.set(-6.0, 1.82, -1.2);
      this._camLook.set(-8.65, 1.38, -4.6);
    }

    // -----------------------------------------------------------------------
    // BEAT 5 (15.6s – 18.4s): GROWL HEARD -> HEAD TURNS & EYEBROWS FURROW!
    // Then camera focuses into the foggy trees ("Oraya odaklandıktan sonra...")
    // -----------------------------------------------------------------------
    else if (t < 18.4) {
      man.root.position.set(-8.12, 0, -4.6);
      man.root.rotation.y = Math.PI * 0.5; // body still facing tree (-X)
      man.armR.rotation.set(1.05, 0, -0.18);
      man.armL.rotation.set(0.85, 0, 0.22);
      this.axeGroup.rotation.set(-Math.PI * 0.5, 0, 0);

      // Immediate close-range growl right after the 3rd strike!
      this._fireOnce('firstGrowl', () => {
        if (this.sound) this.sound.playZombieGrowl(false);
        this._spawnComicSfx(new THREE.Vector3(-10.8, 2.2, -10.2), 'GRRRR...', 'alert');
      });

      if (t < 17.45) {
        this._setCaption('Yakından gelen uğursuz bir hırıltı...');
        // Dramatic expressive CLOSE-UP on his face turning toward the growl (-Z, to his right!)
        // When facing -X (yaw = +PI/2), turning head right toward -Z is rotation.y = -1.15 rad!
        const headTurn = smooth01(seg(t, 15.85, 16.55));
        const browFrown = smooth01(seg(t, 16.2, 16.95));

        man.headPivot.rotation.y = -headTurn * 1.18;
        man.headPivot.rotation.x = headTurn * 0.05;
        man.pupilL.position.x = -0.13 + headTurn * 0.025;
        man.pupilR.position.x = 0.13 + headTurn * 0.025;

        this._setManBrows(browFrown * 1.05); // DEEP FURROWED EYEBROWS!
        this._setManMouth(browFrown > 0.35 ? 'tense' : 'neutral');

        if (t > 16.4 && t - this.lastBreathTime > 1.1) {
          this.lastBreathTime = t;
          man.root.updateMatrixWorld(true);
          this._spawnColdBreath(man.mouthAnchor.getWorldPosition(this._v2), new THREE.Vector3(-0.3, 0, -0.9));
        }

        // Crisp close-up angle in front-right of his face so head turn + furrowed brows are unmistakable!
        this.camera.fov = 38;
        this.camera.updateProjectionMatrix();
        const push = smooth01(seg(t, 15.6, 17.45));
        this._camPos.set(
          THREE.MathUtils.lerp(-8.75, -8.55, push),
          1.76,
          THREE.MathUtils.lerp(-6.45, -6.12, push)
        );
        this._camLook.set(-8.12, 1.72, -4.62);
      } else {
        // Focus directly into the eerie misty treeline where the growl came from!
        this._setCaption('Sisli ağaçların arasına odaklanıyor...');
        man.headPivot.rotation.y = -1.18;
        this._setManBrows(1.05);
        this._setManMouth('tense');

        this.camera.fov = 44;
        this.camera.updateProjectionMatrix();
        const focusPush = smooth01(seg(t, 17.45, 18.4));
        this._camPos.set(-8.6, 1.85, THREE.MathUtils.lerp(-5.4, -7.2, focusPush));
        this._camLook.set(-11.2, 1.5, -13.6);
      }
    }

    // -----------------------------------------------------------------------
    // BEAT 6 (18.4s – 20.6s): TWO ZOMBIES SUDDENLY BURST FROM BETWEEN TREES!
    // -----------------------------------------------------------------------
    else if (t < 20.6) {
      this._setCaption('Ağaçların arasından iki zombi fırlayıp üstüne koşuyor!');
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();

      this._fireOnce('zombieReveal', () => {
        if (this.sound) {
          this.sound.playZombieGrowl(true);
          setTimeout(() => this.sound && this.sound.playZombieGrowl(true), 240);
        }
        this.cameraShake = 0.25;
        this._spawnComicSfx(new THREE.Vector3(-11.2, 2.55, -12.2), 'GRRRAAH!', 'alert');
      });

      // Man spins fully toward the threat in shock!
      const react = smooth01(seg(t, 18.4, 18.9));
      man.root.position.set(-8.12, 0, -4.6);
      man.root.rotation.y = THREE.MathUtils.lerp(Math.PI * 0.5, 0.25, react); // facing -Z toward zombies!
      this._setManBrows(-0.45);
      this._setManMouth('surprise');
      man.armR.rotation.set(1.15, 0, -0.25);
      man.armL.rotation.set(0.85, 0, 0.35);

      // Reveal & sprint BOTH zombies out from between the misty pine trees!
      this.zombie1.root.visible = true;
      this.zombie2.root.visible = true;
      const runP = seg(t, 18.4, 20.6);

      // Zombie 1 bursts from (-12.9, -14.8) -> (-10.2, -9.2)
      const z1x = THREE.MathUtils.lerp(-12.9, -10.2, runP);
      const z1z = THREE.MathUtils.lerp(-14.8, -9.2, runP);
      this.zombie1.root.position.set(z1x, 0, z1z);
      this.zombie1.root.rotation.y = Math.atan2(-(-8.12 - z1x), -(-4.6 - z1z));
      this._animateZombieRun(this.zombie1, t * 13.5, 1.05);

      // Zombie 2 bursts from (-9.6, -15.4) -> (-8.9, -9.6)
      const z2x = THREE.MathUtils.lerp(-9.6, -8.9, runP);
      const z2z = THREE.MathUtils.lerp(-15.4, -9.6, runP);
      this.zombie2.root.position.set(z2x, 0, z2z);
      this.zombie2.root.rotation.y = Math.atan2(-(-8.12 - z2x), -(-4.6 - z2z));
      this._animateZombieRun(this.zombie2, t * 14.2 + 2.1, 1.1);

      // Dramatic shot pulling back from the two charging zombies to frame the danger!
      this._camPos.set(
        THREE.MathUtils.lerp(-9.2, -6.9, runP),
        THREE.MathUtils.lerp(1.75, 2.05, runP),
        THREE.MathUtils.lerp(-6.8, -4.9, runP)
      );
      this._camLook.set(
        THREE.MathUtils.lerp(-11.1, -9.5, runP),
        1.48,
        THREE.MathUtils.lerp(-13.2, -9.5, runP)
      );
    }

    // -----------------------------------------------------------------------
    // BEAT 7 (20.6s – 24.4s): THROWS AXE TO DISTRACT ZOMBIES & SPRINTS TO CAR!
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
        this._setCaption('Baltayı zombilere doğru fırlatıyor!');
        const wind = seg(t, throwStart, releaseT);
        man.root.position.set(-8.12, 0, -4.6);
        man.root.rotation.y = 0.25;
        this._setManBrows(0.95);
        this._setManMouth('tense');
        // Big dramatic throwing wind-up & snap!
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
          // Detach axe into world space so it flies spinning end-over-end!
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
          const p0 = this._axeLaunchPos || new THREE.Vector3(-7.7, 1.6, -5.0);
          const p1 = new THREE.Vector3(-9.55, 0.48, -8.55);
          this.axeGroup.position.lerpVectors(p0, p1, fl);
          this.axeGroup.position.y += Math.sin(fl * Math.PI) * 1.15;
          this.axeGroup.rotation.set(-fl * Math.PI * 5.2, 0.25, 0.18);
        } else {
          this._fireOnce('axeLand', () => {
            if (this.sound) this.sound.playAxeImpact();
            this.cameraShake = 0.14;
            this._spawnWoodChips(new THREE.Vector3(-9.55, 0.3, -8.55), 8);
            this._spawnComicSfx(new THREE.Vector3(-9.55, 2.25, -8.55), '!?', 'warm');
          });
          // Embedded axe wobbles slightly on impact
          const wob = Math.max(0, 1 - (t - axeHitT) * 2.5);
          this.axeGroup.position.set(-9.55, 0.48, -8.55);
          this.axeGroup.rotation.set(-0.65 + Math.sin(t * 48) * 0.14 * wob, 0.25, 0.18);
        }
      }

      // --- ZOMBIE DISTRACTION -> RECOVERY -> CHASE TO TRUCK ---
      if (t < axeHitT) {
        const p = seg(t, 20.6, axeHitT);
        this.zombie1.root.position.set(
          THREE.MathUtils.lerp(-10.2, -9.85, p),
          0,
          THREE.MathUtils.lerp(-9.2, -8.35, p)
        );
        this.zombie2.root.position.set(
          THREE.MathUtils.lerp(-8.9, -8.85, p),
          0,
          THREE.MathUtils.lerp(-9.6, -8.75, p)
        );
        this._animateZombieRun(this.zombie1, t * 14, 1.05);
        this._animateZombieRun(this.zombie2, t * 14.5 + 2, 1.1);
      } else if (t < 22.55) {
        // DISTRACTED! Both zombies stumble back and stare down/sideways at the embedded spinning axe!
        const d = smooth01(seg(t, axeHitT, 22.0));
        this.zombie1.root.position.set(-10.05 - d * 0.45, 0, -8.35 - d * 0.4);
        this.zombie2.root.position.set(-8.65 + d * 0.35, 0, -8.75 - d * 0.35);
        // Look at the axe at (-9.55, -8.55)!
        this.zombie1.root.rotation.y = Math.atan2(-(-9.55 - this.zombie1.root.position.x), -(-8.55 - this.zombie1.root.position.z));
        this.zombie2.root.rotation.y = Math.atan2(-(-9.55 - this.zombie2.root.position.x), -(-8.55 - this.zombie2.root.position.z));
        this.zombie1.head.rotation.x = -0.42;
        this.zombie2.head.rotation.x = -0.42;
        this.zombie1.pivot.rotation.x = 0.18 * (1 - d * 0.5);
        this.zombie2.pivot.rotation.x = 0.18 * (1 - d * 0.5);
        this.zombie1.armL.rotation.x = Math.PI * 0.65;
        this.zombie1.armR.rotation.x = Math.PI * 0.65;
        this.zombie2.armL.rotation.x = Math.PI * 0.65;
        this.zombie2.armR.rotation.x = Math.PI * 0.65;
      } else {
        // Snap out of distraction and sprint furiously after the man toward the driver's side of the pickup!
        this._fireOnce('zombieResume', () => this.sound && this.sound.playZombieGrowl(true));
        const ch = seg(t, 22.55, 24.4);
        this.zombie1.head.rotation.x = 0;
        this.zombie2.head.rotation.x = 0;
        this.zombie1.pivot.rotation.x = 0;
        this.zombie2.pivot.rotation.x = 0;
        const z1x = THREE.MathUtils.lerp(-10.5, 0.2, ch);
        const z1z = THREE.MathUtils.lerp(-8.75, 1.8, ch);
        const z2x = THREE.MathUtils.lerp(-8.3, -0.4, ch);
        const z2z = THREE.MathUtils.lerp(-9.1, 3.1, ch);
        this.zombie1.root.position.set(z1x, 0, z1z);
        this.zombie2.root.position.set(z2x, 0, z2z);
        this.zombie1.root.rotation.y = Math.atan2(-(3.4 - z1x), -(3.6 - z1z));
        this.zombie2.root.rotation.y = Math.atan2(-(3.4 - z2x), -(3.6 - z2z));
        this._animateZombieRun(this.zombie1, t * 15.5, 1.18);
        this._animateZombieRun(this.zombie2, t * 16.0 + 1.8, 1.2);
      }

      // --- MAN SPRINTS TO DRIVER DOOR OF KAÇIŞ-35 & HOPS INSIDE ---
      if (t >= sprintStart) {
        this._setCaption('Zombilerin dikkati dağılırken hızla arabaya koşuyor!');
        const sp = seg(t, sprintStart, 23.85);
        const mx = THREE.MathUtils.lerp(-8.12, 3.25, sp);
        const mz = THREE.MathUtils.lerp(-4.6, 3.65, sp);
        const runYaw = Math.atan2(-(3.25 - -8.12), -(3.65 - -4.6));
        man.root.position.set(mx, 0, mz);
        man.root.rotation.y = runYaw;
        this._setManBrows(0.75);
        this._setManMouth('tense');

        // Full cartoon panic sprint!
        this._animateWalk(sp * 32, 0.85, 0.95, 0.13);
        man.torsoPivot.rotation.x = -0.26;
        man.scarfTail1.rotation.x = -(0.85 + Math.sin(t * 18) * 0.25);
        man.scarfTail2.rotation.x = -(0.72 + Math.cos(t * 19) * 0.28);

        if (t < 23.85 && t - this.lastStepTime > 0.24) {
          this.lastStepTime = t;
          if (this.sound) this.sound.playFootstep(true);
        }

        // Open pickup driver door outward (-X) & jump in (23.7 .. 24.4s)!
        if (t >= 23.65) {
          const hop = seg(t, 23.65, 24.35);
          this.extDoorPivot.rotation.y = -Math.sin(hop * Math.PI) * 1.15;
          if (hop > 0.45) {
            man.root.visible = false;
          }
          if (hop > 0.85) {
            this._fireOnce('carDoorSlam', () => this.sound && this.sound.playCarDoorSlam());
          }
        }
      }

      // Dynamic tracking camera: starts behind/side of throw, swings to track sprint straight into KAÇIŞ-35!
      if (t < 22.1) {
        const ct = smooth01(seg(t, 20.6, 22.1));
        this._camPos.set(
          THREE.MathUtils.lerp(-6.6, -5.2, ct),
          2.25,
          THREE.MathUtils.lerp(-3.1, -2.0, ct)
        );
        this._camLook.set(
          THREE.MathUtils.lerp(-9.2, -7.8, ct),
          1.35,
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
          1.45,
          THREE.MathUtils.lerp(mz + 0.8, 3.8, ct)
        );
      }
    }

    // -----------------------------------------------------------------------
    // BEAT 8 (24.4s – 33.4s): FIRST-PERSON COCKPIT POV!
    // Engine won't start -> looks LEFT as zombies pound & growl on window ->
    // Engine finally roars to life -> accelerates forward into the misty trail!
    // -----------------------------------------------------------------------
    else {
      this._fireOnce('enterFirstPerson', () => {
        man.root.visible = false;
        this.pickupGroup.visible = false;
        this.cockpitGroup.visible = true;
        this.cameraShake = 0.18;
      });

      this.camera.fov = 62;
      this.camera.updateProjectionMatrix();

      const engineStartT = 30.82;
      const driveStartT = 31.15;

      // Forward pickup travel once engine roars to life!
      let driveOffsetZ = 0;
      if (t >= driveStartT) {
        const dtDrive = t - driveStartT;
        driveOffsetZ = -(dtDrive * dtDrive * 5.8 + dtDrive * 2.5);
      }
      this.cockpitGroup.position.set(this.pickupPos.x, 0, this.pickupPos.z + driveOffsetZ);

      // Driver's eye position inside the 1st-person cartoon cockpit!
      const eyeX = this.cockpitGroup.position.x - 0.46;
      const eyeY = 1.94;
      const eyeZ = this.cockpitGroup.position.z - 0.24;

      // --- IGNITION ATTEMPTS & DASHBOARD/HAND ANIMATIONS ---
      // Attempt 1 (fail): 24.9 .. 26.05
      // Attempt 2 (fail): 26.55 .. 27.65
      // Attempt 3 (desperate crank while looking left at zombies!): 28.25 .. 29.45
      // Attempt 4 (final crank -> CATCHES!): 30.45 .. 30.82 -> ROARS!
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

      // Cranking shudder & key twist
      const crankPulse = isCranking ? Math.sin(t * 28) : 0;
      const engineVib = engineRunning ? Math.sin(t * 48) * 0.008 : crankPulse * 0.011;
      this.wheelPivot.rotation.z = engineRunning
        ? Math.sin(t * 6.5) * 0.06
        : crankPulse * 0.08;
      this.ignitionKeyPivot.rotation.x = isCranking ? -0.62 - Math.abs(crankPulse) * 0.16 : engineRunning ? -0.35 : 0;

      // Left hand grips steering wheel
      this.fpLeftHand.position.set(-0.67, 1.54 + engineVib, -0.56);

      // Right hand frantically twists ignition key -> leaps onto steering wheel once started!
      if (!engineRunning) {
        this.fpRightHand.position.set(
          -0.19,
          1.44 + (isCranking ? crankPulse * 0.014 : 0),
          -0.63
        );
        this.fpRightHand.rotation.z = isCranking ? -0.45 : 0;
      } else {
        const grabT = smooth01(seg(t, engineStartT, engineStartT + 0.32));
        this.fpRightHand.position.set(
          THREE.MathUtils.lerp(-0.19, -0.25, grabT),
          THREE.MathUtils.lerp(1.44, 1.54 + engineVib, grabT),
          THREE.MathUtils.lerp(-0.63, -0.56, grabT)
        );
        this.fpRightHand.rotation.z = THREE.MathUtils.lerp(-0.45, 0, grabT);
      }

      // Dashboard indicator lights & headlights
      if (engineRunning) {
        this.dashWarnMat.color.setHex(0x201515);
        this.dashReadyMat.color.setHex(0x38f2ff);
        this.dashDialMat.color.setHex(0x4ade80);
        this.centerScreenMat.color.setHex(0x27948d);
        this.currentHeadlightLevel = Math.min(1, this.currentHeadlightLevel + dt * 4.2);
      } else if (isCranking) {
        const flick = Math.sin(t * 26) > -0.2;
        this.dashWarnMat.color.setHex(flick ? 0xf2483b : 0x3b1818);
        this.dashReadyMat.color.setHex(flick ? 0xe08d22 : 0x162428);
        this.dashDialMat.color.setHex(flick ? 0x664e24 : 0x22303a);
        this.centerScreenMat.color.setHex(flick ? 0x3b2c20 : 0x19252d);
        this.currentHeadlightLevel = flick ? 0.24 : 0.04;
      } else {
        this.dashWarnMat.color.setHex(0x701e1c);
        this.dashReadyMat.color.setHex(0x162428);
        this.dashDialMat.color.setHex(0x1d262e);
        this.centerScreenMat.color.setHex(0x161f26);
        this.currentHeadlightLevel = 0.03;
      }

      this.headlightBeamMat.opacity = this.currentHeadlightLevel * 0.62;
      this.headlightPoint.intensity = this.currentHeadlightLevel * 7.5;

      // --- TWO ZOMBIES POUNDING & GROWLING RIGHT OUTSIDE LEFT DRIVER WINDOW! ---
      this.zombie1.root.visible = true;
      this.zombie2.root.visible = true;

      // Before pickup drives off, zombies arrive right against left glass (x = 3.25, z = 3.55 .. 4.05)!
      const zApproach = smooth01(seg(t, 24.4, 27.2));
      const baseZ1X = THREE.MathUtils.lerp(0.6, this.pickupPos.x - 1.54, zApproach);
      const baseZ1Z = THREE.MathUtils.lerp(2.4, this.pickupPos.z - 0.42, zApproach);
      const baseZ2X = THREE.MathUtils.lerp(0.1, this.pickupPos.x - 1.66, zApproach);
      const baseZ2Z = THREE.MathUtils.lerp(3.5, this.pickupPos.z + 0.14, zApproach);

      // Keep zombies planted at the departure spot once the pickup speeds away (so they vanish behind!)
      this.zombie1.root.position.set(baseZ1X, 0.26, baseZ1Z);
      this.zombie2.root.position.set(baseZ2X, 0.22, baseZ2Z);
      this.zombie1.pivot.position.set(0, 0, 0);
      this.zombie2.pivot.position.set(0, 0, 0);
      this.zombie1.pivot.rotation.set(0, 0, 0);
      this.zombie2.pivot.rotation.set(0, 0, 0);
      // Face +X directly IN through the driver's left window! (local -Z faces +X => yaw = -PI/2)
      this.zombie1.root.rotation.y = -Math.PI * 0.5 + 0.06;
      this.zombie2.root.rotation.y = -Math.PI * 0.5 - 0.16;

      if (t >= 27.1 && t < driveStartT + 0.2) {
        // Intense furious banging on the glass!
        const pound1 = Math.sin((t - 27.1) * 10.5);
        const pound2 = Math.sin((t - 27.1) * 10.5 + 2.4);

        this.zombie1.armL.rotation.x = Math.PI * 0.52 + Math.max(0, pound1) * 0.52;
        this.zombie1.armR.rotation.x = Math.PI * 0.52 + Math.max(0, -pound1) * 0.52;
        this.zombie1.pivot.position.z = -Math.max(0, pound1) * 0.15;
        this.zombie1.jawPivot.rotation.x = -(0.32 + Math.abs(Math.sin(t * 15)) * 0.44);
        this.zombie1.head.rotation.z = Math.sin(t * 11) * 0.14;

        this.zombie2.armL.rotation.x = Math.PI * 0.52 + Math.max(0, pound2) * 0.52;
        this.zombie2.armR.rotation.x = Math.PI * 0.52 + Math.max(0, -pound2) * 0.52;
        this.zombie2.pivot.position.z = -Math.max(0, pound2) * 0.15;
        this.zombie2.jawPivot.rotation.x = -(0.28 + Math.abs(Math.cos(t * 13)) * 0.44);
        this.zombie2.head.rotation.z = Math.cos(t * 10) * 0.16;

        // Timed loud glass pounding impacts + growls + cab shake + glass smudges/cracks!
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
                if (idx % 2 === 1) this.sound.playZombieGrowl(true);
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
      this.rearMirrorPivot.rotation.z = Math.sin(t * 14) * (0.04 + this.cameraShake * 0.45);

      // --- FIRST-PERSON HEAD LOOK CHOREOGRAPHY ---
      // 24.4 .. 27.15: Look forward & slightly down at ignition/dashboard as engine fails to start
      // 27.15 .. 27.65: Whip head sharply LEFT toward the driver's side window!
      // 27.65 .. 29.85: Staring out left window at BOTH ZOMBIES pounding glass & snarling!
      // 29.85 .. 30.35: Whip head back FORWARD to dashboard/road for final ignition!
      // 30.35 .. 33.40: Engine roars -> headlights blaze -> accelerate down misty forest road!
      let headYaw = 0; // 0 = straight ahead (-Z), +PI/2 = straight LEFT (-X)
      let headPitch = -0.06;

      if (t < 27.15) {
        this._setCaption('Motor çalışmıyor! Kontağı tekrar çeviriyor...');
        headYaw = Math.sin(t * 2.4) * 0.05;
        headPitch = -0.15 + Math.sin(t * 3.5) * 0.03;
      } else if (t < 27.65) {
        const turnL = smooth01(seg(t, 27.15, 27.65));
        headYaw = turnL * 1.44; // ~82.5 degrees left, straight out driver's window!
        headPitch = THREE.MathUtils.lerp(-0.15, -0.02, turnL);
      } else if (t < 29.85) {
        this._setCaption('Zombiler sol cama vurup hırlıyor!');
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
        this._setCaption('Motor çalıştı! Kaçış başlıyor!');
        const liftEyes = smooth01(seg(t, engineStartT, engineStartT + 0.55));
        headYaw = 0;
        headPitch = THREE.MathUtils.lerp(-0.12, -0.03, liftEyes);
      }

      // Compute first-person look direction from eye
      const lookDist = 6.0;
      const lx = eyeX - Math.sin(headYaw) * lookDist;
      const ly = eyeY + Math.sin(headPitch) * lookDist;
      const lz = eyeZ - Math.cos(headYaw) * lookDist;

      this._camPos.set(eyeX, eyeY + engineVib * 0.65, eyeZ);
      this._camLook.set(lx, ly, lz);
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
