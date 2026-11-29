import * as THREE from 'three';
import { WORLD, ZONES, ENCOUNTERS, getLevelConfig } from '../config.js';
import {
  TERRAIN_ZONES,
  RIVER_CONFIG,
  getRoadCenterX,
  getRoadSlopeX,
  getTrailHalfWidth,
  getSignedRoadOffset,
  getHazardAt,
  getSurfaceInfo,
  getTerrainHeight,
  getTerrainNormal,
  getSideTrails,
  getSideTrailPoint,
  getRampRoutes,
  getRampRoutePoint,
  getLevelEncounterConfigs,
} from '../world/terrain.js';
import { buildWorld, updateWorldProps, cullWorldByCamera, disposeWorld } from '../world/worldBuilder.js';
import { RiverAndBridge } from '../world/bridge.js';
import { SurvivorManager } from '../entities/survivor.js';
import {
  createPineTree,
  createBroadleafTree,
  createPoplarTree,
  createSpruceTree,
  createSakuraTree,
  createBirchTree,
  createDeadFallenTree,
  createBoulder,
  createFallenLog,
  createMudPuddle,
  createTent,
  createCampfire,
  createWoodenFence,
  createSolarBollard,
  createCargoDrone,
  createWoodenCabin,
  createRockCave,
  createWatchtower,
  createSupplyPickup,
  createWreckedCar,
  createOilBarrelCluster,
  createSpikeBarricade,
  createChainedGateBarrier,
  createWaterTower,
} from '../world/props.js';
import {
  createEVStation,
  createGasStation,
  createRuinedHouse,
  createMilitaryBarrack,
  createBarn,
  createGuardRail,
} from '../world/buildings.js';
import { icon } from '../ui/icons.js';

const PROP_CATALOG = [
  { id: 'pine', label: 'Çam Ağacı', build: (s) => createPineTree(s, 0) },
  { id: 'spruce', label: 'Ladin Ağacı', build: (s) => createSpruceTree(s, 0) },
  { id: 'birch', label: 'Kayın Ağacı', build: (s) => createBirchTree(s) },
  { id: 'sakura', label: 'Sakura Ağacı', build: (s) => createSakuraTree(s) },
  { id: 'broadleaf', label: 'Geniş Yapraklı', build: (s) => createBroadleafTree(s, true) },
  { id: 'poplar', label: 'Kavak Ağacı', build: (s) => createPoplarTree(s) },
  { id: 'deadtree', label: 'Devrik Kuru Ağaç', build: (s) => createDeadFallenTree(6.2 * s, 0.38) },
  { id: 'gas_station', label: 'Klasik Benzinlik', build: (s) => { const g = createGasStation(); g.scale.setScalar(s); return g; } },
  { id: 'ev_station', label: 'EV Dolum İstasyonu', build: (s) => { const g = createEVStation(); g.scale.setScalar(s); return g; } },
  { id: 'wreck_car', label: 'Hurda Araba', build: (s) => { const g = createWreckedCar(0, 0x8b4a32); g.scale.setScalar(s); return g; } },
  { id: 'barrels', label: 'Varil Kümesi', build: (s) => { const g = createOilBarrelCluster(3); g.scale.setScalar(s); return g; } },
  { id: 'spike_bar', label: 'Çivili Barikat', build: (s) => { const g = createSpikeBarricade(3.8 * s); return g; } },
  { id: 'chained_gate', label: 'Zincirli Çelik Kapı', build: (s) => { const g = createChainedGateBarrier(4.4 * s); return g; } },
  { id: 'water_tower', label: 'Su Kulesi', build: (s) => { const g = createWaterTower(); g.scale.setScalar(s); return g; } },
  { id: 'ruined_house', label: 'Yıkık Ev', build: (s) => { const g = createRuinedHouse(0); g.scale.setScalar(s); return g; } },
  { id: 'military_barrack', label: 'Askeri Baraka', build: (s) => { const g = createMilitaryBarrack(); g.scale.setScalar(s); return g; } },
  { id: 'barn', label: 'Ahır / Barn', build: (s) => { const g = createBarn(); g.scale.setScalar(s); return g; } },
  { id: 'guard_rail', label: 'Uçurum Korkuluğu', build: (s) => createGuardRail(8.0 * s) },
  { id: 'boulder', label: 'Kaya Bloğu', build: (s) => createBoulder(1.4 * s, false) },
  { id: 'log', label: 'Devrik Kütük', build: (s) => createFallenLog(4.2 * s, 0.42) },
  { id: 'mud', label: 'Çamur Birikintisi', build: (s) => createMudPuddle(2.4 * s, 4.2 * s) },
  { id: 'tent', label: 'Kamp Çadırı', build: (s) => { const g = createTent(true); g.scale.setScalar(s); return g; } },
  { id: 'campfire', label: 'Kamp Ateşi', build: (s) => { const g = createCampfire(); g.scale.setScalar(s); return g; } },
  { id: 'fence', label: 'Ahşap Çit', build: (s) => createWoodenFence(4.2 * s) },
  { id: 'bollard', label: 'Güneş Direği', build: (s) => { const g = createSolarBollard(); g.scale.setScalar(s); return g; } },
  { id: 'drone', label: 'Kargo Dronu', build: (s) => { const g = createCargoDrone(); g.scale.setScalar(s); return g; } },
  { id: 'cabin', label: 'Orman Kulübesi', build: (s) => { const g = createWoodenCabin(false); g.scale.setScalar(s); return g; } },
  { id: 'cave', label: 'Kaya Mağarası', build: (s) => { const g = createRockCave(); g.scale.setScalar(s); return g; } },
  { id: 'watchtower', label: 'Gözetleme Kulesi', build: (s) => { const g = createWatchtower(); g.scale.setScalar(s); return g; } },
  { id: 'crate', label: 'Malzeme Sandığı', build: (s) => { const g = createSupplyPickup('battery'); g.scale.setScalar(s); return g; } },
];

const TELEPORTS = [
  { id: 'start', label: 'Başlangıç', z: -12 },
  { id: 'ev1', label: 'EV İstasyonu', z: -315 },
  { id: 'bridge', label: 'Nehir & Köprü', z: RIVER_CONFIG.Z },
  { id: 'cave', label: 'Kayalıklar', z: -555 },
  { id: 'pass', label: 'Sürü Geçidi', z: -920 },
  { id: 'goal', label: 'Askeri Üs', z: WORLD.GOAL_Z + 8 },
];

const ATMOSPHERE_PRESETS = [
  { id: 'dawn', label: 'Şafak (05:40)', sky: 0x6a799f, fog: 0xb69996, sunColor: 0xffb37c, sunInt: 0.88, hemiSky: 0x8ea3d2, hemiGnd: 0x3b482b, hemiInt: 0.62, sunElev: 13, sunAzim: -65, fogFar: 185, exp: 1.1 },
  { id: 'pine', label: 'Sabah (08:30)', sky: ZONES[0].skyColor, fog: ZONES[0].fogColor, sunColor: 0xfff5dc, sunInt: 1.55, hemiSky: 0xd9ecff, hemiGnd: 0x627a34, hemiInt: 0.94, sunElev: 38, sunAzim: 36, fogFar: 225, exp: 1.08 },
  { id: 'noon', label: 'Öğlen (13:00)', sky: 0x7db8eb, fog: 0xb0d3ef, sunColor: 0xfffbf0, sunInt: 1.82, hemiSky: 0xeaf5ff, hemiGnd: 0x748f3c, hemiInt: 1.05, sunElev: 70, sunAzim: 18, fogFar: 250, exp: 1.08 },
  { id: 'sunset', label: 'Gün Batımı (18:15)', sky: 0xd47b55, fog: 0xe09f7a, sunColor: 0xff9445, sunInt: 1.26, hemiSky: 0xf0a47a, hemiGnd: 0x4b3b27, hemiInt: 0.70, sunElev: 13, sunAzim: 75, fogFar: 192, exp: 1.14 },
  { id: 'night', label: 'Gece (21:10)', sky: 0x132036, fog: 0x192944, sunColor: 0x7fa2db, sunInt: 0.52, hemiSky: 0x2a3f66, hemiGnd: 0x121922, hemiInt: 0.42, sunElev: 30, sunAzim: -115, fogFar: 165, exp: 1.18 },
  { id: 'midnight', label: 'Gece Yarısı (00:30)', sky: 0x070c16, fog: 0x0c1424, sunColor: 0x6b89bd, sunInt: 0.36, hemiSky: 0x1e2c4a, hemiGnd: 0x0d1218, hemiInt: 0.32, sunElev: 40, sunAzim: -155, fogFar: 145, exp: 1.2 },
];

export class MapLab {
  constructor(ctx) {
    this.ctx = ctx;
    this.meta = {
      id: 'map',
      badge: 'DEPT 01',
      title: 'Harita Geliştirme Labı',
      desc: 'Gerçek vadi haritasını serbest kamerayla gez, collider ve patika sınırlarını incele, araziye canlı prop yerleştir.',
      uses3D: true,
    };

    this.initialized = false;
    this.scene = null;
    this.camera = null;

    // Free Orbit / Fly Camera State
    this.target = new THREE.Vector3(0, 0, -24);
    this.orbitYaw = 0.0;
    this.orbitPitch = 0.56;
    this.orbitDist = 38;
    this.flySpeed = 42;

    this.dragging = false;
    this.dragMoved = false;
    this.dragButton = 0;
    this.lastPointer = { x: 0, y: 0 };

    // Debug Overlays & Placement State
    this.showWireframe = false;
    this.showColliders = false;
    this.showTrailGuides = true;
    this.showBeacons = true;
    this.placeMode = false;
    this.selectedPropId = 'pine';
    this.propScale = 1.0;
    this.randomYaw = true;
    this.placedProps = []; // { id, type, x, z, roadOffset, scale, yaw, mesh }
    this.previewLevel = 1;
    this.previewSeed = 203509;

    // Lighting State
    this.sunElevation = 52;
    this.sunAzimuth = 36;
    this.fogFar = 225;
    this.exposure = 1.08;

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();
    this.hoverPoint = null;
    this._hudTimer = 0;
  }

  _initScene() {
    if (this.initialized) return;
    this.initialized = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(ZONES[0].skyColor);
    this.scene.fog = new THREE.Fog(ZONES[0].fogColor, 55, this.fogFar);

    const { width, height } = this.ctx.getSize();
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.3, 620);

    this.hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x627a34, 0.94);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 1.55);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 80;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build actual game world + river drawbridge + survivor shelters
    this.world = buildWorld(this.scene, { level: this.previewLevel, seed: this.previewSeed });
    this.bridge = new RiverAndBridge(this.scene, this.world.colliders);
    this.survivors = new SurvivorManager(this.scene, this.world.colliders);

    this.terrainMeshes = this.world.terrainChunks || [];
    // Build Debug Visual Layers
    this._buildTrailOverlay();
    this._buildColliderOverlay();
    this._buildEncounterBeacons();
    this._buildPlacementReticle();

    this.placedGroup = new THREE.Group();
    this.scene.add(this.placedGroup);

    this._teleportToZ(-18);
  }

  _buildTrailOverlay() {
    this.trailOverlay = new THREE.Group();
    const centerPts = [];
    const leftPts = [];
    const rightPts = [];

    for (let z = 20; z >= WORLD.GOAL_Z - 12; z -= 4) {
      const cx = getRoadCenterX(z);
      const slope = getRoadSlopeX(z);
      const halfW = getTrailHalfWidth(z);
      const scale = Math.hypot(1, slope);

      const lx = cx - halfW * scale;
      const rx = cx + halfW * scale;

      centerPts.push(new THREE.Vector3(cx, getTerrainHeight(cx, z) + 0.35, z));
      leftPts.push(new THREE.Vector3(lx, getTerrainHeight(lx, z) + 0.32, z));
      rightPts.push(new THREE.Vector3(rx, getTerrainHeight(rx, z) + 0.32, z));
    }

    const centerLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(centerPts),
      new THREE.LineBasicMaterial({ color: 0xfacc15 })
    );
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x38f2ff });
    const leftLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(leftPts), edgeMat);
    const rightLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(rightPts), edgeMat);
    this.trailOverlay.add(centerLine, leftLine, rightLine);

    // Side Trails (Foothill / Forest / Service paths)
    getSideTrails().forEach((st) => {
      const pts = [];
      for (let z = st.zStart; z >= st.zEnd; z -= 4) {
        const p = getSideTrailPoint(st, z);
        pts.push(new THREE.Vector3(p.worldX, getTerrainHeight(p.worldX, z) + 0.45, z));
      }
      const col = st.kind === 'foothill' ? 0xf97316 : st.kind === 'service' ? 0x94a3b8 : 0x4ade80;
      if (pts.length >= 2) {
        this.trailOverlay.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineBasicMaterial({ color: col })
          )
        );
      }
    });
    getRampRoutes().forEach((rr) => {
      const pts = [];
      for (let z = rr.zStart; z >= rr.zEnd; z -= 3) {
        const p = getRampRoutePoint(rr, z);
        pts.push(new THREE.Vector3(p.worldX, getTerrainHeight(p.worldX, z) + 0.55, z));
      }
      if (pts.length >= 2) {
        this.trailOverlay.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineBasicMaterial({ color: 0xfacc15 })
          )
        );
      }
    });

    // Highlight Mud, Rocky, Pothole & Broken Road zones
    TERRAIN_ZONES.forEach((tz) => {
      const cx = tz.onSideTrail
        ? getSideTrailPoint(tz.onSideTrail, tz.z).worldX + (tz.lateralBias || 0)
        : getRoadCenterX(tz.z) + (tz.lateralBias || 0);
      const cy = getTerrainHeight(cx, tz.z) + 0.45;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(tz.type === 'mud' ? tz.width * 0.72 : 3.8, tz.type === 'mud' ? tz.width * 0.85 : 4.3, 20),
        new THREE.MeshBasicMaterial({
          color: tz.type === 'mud' ? 0xd97706 : tz.type === 'pothole' ? 0xef4444 : 0xa78bfa,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(cx, cy, tz.z);
      this.trailOverlay.add(ring);
    });
    this.trailOverlay.visible = this.showTrailGuides;
    this.scene.add(this.trailOverlay);
  }

  _buildColliderOverlay() {
    // Single batched LineSegments for all colliders — ultra fast!
    const verts = [];
    const segs = 12;
    for (const c of this.world.colliders) {
      if (c.radius <= 0) continue;
      const y = getTerrainHeight(c.x, c.z) + 0.38;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        verts.push(
          c.x + Math.cos(a0) * c.radius,
          y,
          c.z + Math.sin(a0) * c.radius,
          c.x + Math.cos(a1) * c.radius,
          y,
          c.z + Math.sin(a1) * c.radius
        );
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xf43f5e });
    this.colliderOverlay = new THREE.LineSegments(geo, mat);
    this.colliderOverlay.visible = this.showColliders;
    this.scene.add(this.colliderOverlay);
  }

  _buildEncounterBeacons() {
    this.beaconGroup = new THREE.Group();
    const beamGeo = new THREE.CylinderGeometry(0.18, 0.45, 22, 6);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
    });
    const levelEncs = getLevelEncounterConfigs();
    const list = levelEncs && levelEncs.length > 0 ? levelEncs.map((ec) => ec.cfg) : ENCOUNTERS;
    list.forEach((enc) => {
      const ex = getRoadCenterX(enc.z) + enc.sideOffset;
      const ey = getTerrainHeight(ex, enc.z);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(ex, ey + 11, enc.z);
      this.beaconGroup.add(beam);
    });

    // Green beacon on Tahliye Tepesi goal
    const gx = getRoadCenterX(WORLD.GOAL_Z);
    const gy = getTerrainHeight(gx, WORLD.GOAL_Z);
    const goalBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.9, 34, 8),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.45 })
    );
    goalBeam.position.set(gx, gy + 17, WORLD.GOAL_Z);
    this.beaconGroup.add(goalBeam);

    this.beaconGroup.visible = this.showBeacons;
    this.scene.add(this.beaconGroup);
  }

  _buildPlacementReticle() {
    const geo = new THREE.RingGeometry(0.9, 1.3, 20);
    geo.rotateX(-Math.PI / 2);
    this.reticle = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: 0x38f2ff, side: THREE.DoubleSide })
    );
    this.reticle.visible = false;
    this.scene.add(this.reticle);
  }

  mount() {
    this._initScene();
    this._renderInspector();
    this._updateKeyHints();
    this.ctx.renderer.toneMappingExposure = this.exposure;
    this._syncCamera();
  }

  unmount() {
    this.dragging = false;
    if (this.reticle) this.reticle.visible = false;
  }

  reset() {
    this._clearPlacedProps();
    if (this.bridge) this.bridge.reset();
    this.applyAtmosphere(ATMOSPHERE_PRESETS[0]);
    this.showWireframe = false;
    if (this.terrainMesh) this.terrainMesh.material.wireframe = false;
    this.showColliders = false;
    this.colliderOverlay.visible = false;
    this.showTrailGuides = true;
    this.trailOverlay.visible = true;
    this.showBeacons = true;
    this.beaconGroup.visible = true;
    this.placeMode = false;
    this.orbitYaw = 0;
    this.orbitPitch = 0.56;
    this.orbitDist = 38;
    this._teleportToZ(-18);
    this._renderInspector();
    this._updateKeyHints();
  }

  resize(width, height) {
    if (!this.camera) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  _teleportToZ(z) {
    const x = getRoadCenterX(z);
    const y = getTerrainHeight(x, z);
    this.target.set(x, y + 1.2, z);
    const zSlider = document.getElementById('map-z-slider');
    const zVal = document.getElementById('map-z-val');
    if (zSlider) zSlider.value = `${Math.round(z)}`;
    if (zVal) zVal.textContent = `${Math.round(z)}m`;
  }

  applyAtmosphere(preset) {
    this.sunElevation = preset.sunElev;
    this.sunAzimuth = preset.sunAzim;
    this.fogFar = preset.fogFar;
    this.scene.background.setHex(preset.sky);
    this.scene.fog.color.setHex(preset.fog);
    this.scene.fog.far = preset.fogFar;
    if (preset.sunColor !== undefined) this.sunLight.color.setHex(preset.sunColor);
    if (preset.sunInt !== undefined) this.sunLight.intensity = preset.sunInt;
    if (preset.hemiSky !== undefined) this.hemiLight.color.setHex(preset.hemiSky);
    if (preset.hemiGnd !== undefined) this.hemiLight.groundColor.setHex(preset.hemiGnd);
    if (preset.hemiInt !== undefined) this.hemiLight.intensity = preset.hemiInt;
    if (preset.exp !== undefined) {
      this.exposure = preset.exp;
      this.ctx.renderer.toneMappingExposure = preset.exp;
      const expEl = document.getElementById('map-exp');
      const expVal = document.getElementById('map-exp-val');
      if (expEl) expEl.value = preset.exp;
      if (expVal) expVal.textContent = preset.exp.toFixed(2);
    }
    this._syncInspectorSliders();
  }

  _syncInspectorSliders() {
    const setVal = (id, val, txtId, txt) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
      const t = document.getElementById(txtId);
      if (t) t.textContent = txt;
    };
    setVal('map-sun-elev', this.sunElevation, 'map-sun-elev-val', `${Math.round(this.sunElevation)}°`);
    setVal('map-sun-azim', this.sunAzimuth, 'map-sun-azim-val', `${Math.round(this.sunAzimuth)}°`);
    setVal('map-fog-far', this.fogFar, 'map-fog-far-val', `${Math.round(this.fogFar)}m`);
  }

  _updateKeyHints() {
    this.ctx.setKeyHints([
      { key: 'W A S D', label: 'Haritada Gez' },
      { key: 'Q / E', label: 'Yükseklik' },
      { key: 'Sürükle', label: this.placeMode ? 'Sağ Tık Orbit · Sol Tık Yerleştir' : 'Kamera Döndür' },
      { key: 'Scroll', label: 'Yakınlaş' },
      { key: 'B', label: 'Prop Modu' },
    ]);
  }

  _renderInspector() {
    const body = this.ctx.inspectorBody;
    body.innerHTML = `
      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('map', 13)} Vadi Gezinti &amp; Işınlama</span>
          <span id="map-z-val" class="lab-card-meta">${Math.round(this.target.z)}m</span>
        </div>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Vadi Z Ekseni (Başlangıç → Üs)</span>
          </div>
          <input id="map-z-slider" class="lab-range" type="range" min="-1185" max="15" step="2" value="${Math.round(this.target.z)}" />
        </div>
        <div class="lab-btn-grid cols-3">
          ${TELEPORTS.map((tp) => `<button class="lab-btn map-tp-btn" data-z="${tp.z}">${tp.label}</button>`).join('')}
        </div>
        <button id="map-btn-bridge" class="lab-btn full ${this.bridge && this.bridge.isLowered ? 'btn-teal' : ''}">
          ${icon('outpost', 13)}
          <span id="map-bridge-lbl">${this.bridge && this.bridge.isLowered ? 'Asma Köprü: AÇIK (Kaldır)' : 'Asma Köprü: KALKIK (İndir)'
      }</span>
        </button>
        <div class="slider-row" style="margin-top:8px">
          <div class="slider-top">
            <span class="slider-lbl">Rastgele Seviye Üretimi</span>
            <span id="map-lvl-val" class="slider-val">SEVİYE ${this.previewLevel} (Sürtünme x${getLevelConfig(this.previewLevel).frictionMult.toFixed(2)})</span>
          </div>
          <input id="map-lvl-slider" class="lab-range" type="range" min="1" max="5" step="1" value="${this.previewLevel}" />
        </div>
        <button id="map-btn-regen" class="lab-btn full btn-pine">
          ${icon('restart', 13)} <span>Yeni Rastgele Harita Üret</span>
        </button>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('grid', 13)} Harita Debug Katmanları</span>
          <span class="lab-card-meta">${this.world.colliders.length} collider</span>
        </div>
        <label class="toggle-row">
          <span>Patika Sınırları &amp; Çamur/Kaya Bölgeleri</span>
          <input id="map-tog-trail" type="checkbox" ${this.showTrailGuides ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Collider Çemberlerini Göster (Kırmızı)</span>
          <input id="map-tog-col" type="checkbox" ${this.showColliders ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Sığınak &amp; Tahliye İşaretçileri</span>
          <input id="map-tog-beacon" type="checkbox" ${this.showBeacons ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>Arazi Tel Kafes (Low-Poly Wireframe)</span>
          <input id="map-tog-wire" type="checkbox" ${this.showWireframe ? 'checked' : ''} />
        </label>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('plus', 13)} Canlı Prop Yerleştirme</span>
          <span id="map-prop-count" class="lab-card-meta">${this.placedProps.length} obje</span>
        </div>
        <button id="map-btn-placemode" class="lab-btn full ${this.placeMode ? 'btn-teal' : 'btn-ochre'}">
          ${icon('target', 13)}
          <span>${this.placeMode ? 'YERLEŞTİRME AÇIK (Araziye Tıkla)' : 'YERLEŞTİRME MODUNU AÇ (B)'}</span>
        </button>
        <select id="map-prop-select" class="lab-select">
          ${PROP_CATALOG.map(
        (p) => `<option value="${p.id}" ${p.id === this.selectedPropId ? 'selected' : ''}>${p.label}</option>`
      ).join('')}
        </select>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Obje Ölçeği</span>
            <span id="map-prop-scale-val" class="slider-val">${this.propScale.toFixed(2)}x</span>
          </div>
          <input id="map-prop-scale" class="lab-range" type="range" min="0.55" max="2.1" step="0.05" value="${this.propScale}" />
        </div>
        <label class="toggle-row">
          <span>Rastgele Yön (Yaw)</span>
          <input id="map-tog-randyaw" type="checkbox" ${this.randomYaw ? 'checked' : ''} />
        </label>
        <div class="lab-btn-grid">
          <button id="map-btn-undo" class="lab-btn">${icon('back', 12)} Geri Al</button>
          <button id="map-btn-clearprops" class="lab-btn">${icon('trash', 12)} Temizle</button>
        </div>
        <button id="map-btn-export" class="lab-btn full">
          ${icon('copy', 13)} Yerleştirilen Propları JSON Kopyala
        </button>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('sun', 13)} Atmosfer &amp; Güneş Işığı</span>
        </div>
        <div class="lab-btn-grid">
          ${ATMOSPHERE_PRESETS.map((ap) => `<button class="lab-btn map-atmo-btn" data-atmo="${ap.id}">${ap.label}</button>`).join('')}
        </div>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Güneş Yüksekliği</span>
            <span id="map-sun-elev-val" class="slider-val">${Math.round(this.sunElevation)}°</span>
          </div>
          <input id="map-sun-elev" class="lab-range" type="range" min="8" max="84" step="1" value="${this.sunElevation}" />
        </div>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Güneş Yönü (Azimut)</span>
            <span id="map-sun-azim-val" class="slider-val">${Math.round(this.sunAzimuth)}°</span>
          </div>
          <input id="map-sun-azim" class="lab-range" type="range" min="-180" max="180" step="2" value="${this.sunAzimuth}" />
        </div>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Sis Mesafesi (Fog Far)</span>
            <span id="map-fog-far-val" class="slider-val">${Math.round(this.fogFar)}m</span>
          </div>
          <input id="map-fog-far" class="lab-range" type="range" min="90" max="420" step="5" value="${this.fogFar}" />
        </div>
        <div class="slider-row">
          <div class="slider-top">
            <span class="slider-lbl">Pozlama (Exposure)</span>
            <span id="map-exp-val" class="slider-val">${this.exposure.toFixed(2)}</span>
          </div>
          <input id="map-exp" class="lab-range" type="range" min="0.65" max="1.6" step="0.02" value="${this.exposure}" />
        </div>
      </div>

      <div class="lab-card">
        <div class="lab-card-head">
          <span class="lab-card-title">${icon('sliders', 13)} Arazi Yüzey Sensörü</span>
        </div>
        <div class="stat-grid">
          <div class="stat-box"><span class="stat-k">Yüzey</span><span id="map-st-surf" class="stat-v">trail</span></div>
          <div class="stat-box"><span class="stat-k">Yol Sapması</span><span id="map-st-off" class="stat-v">0.0m</span></div>
          <div class="stat-box"><span class="stat-k">Yükseklik (Y)</span><span id="map-st-h" class="stat-v">0.0m</span></div>
          <div class="stat-box"><span class="stat-k">Patika Genişliği</span><span id="map-st-w" class="stat-v">9.6m</span></div>
        </div>
      </div>
    `;

    // Bind events
    document.getElementById('map-z-slider').addEventListener('input', (e) => {
      this._teleportToZ(parseFloat(e.target.value));
    });

    body.querySelectorAll('.map-tp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const z = parseFloat(btn.dataset.z);
        this._teleportToZ(z);
        this.ctx.toast(`Konum: ${btn.textContent} (Z: ${Math.round(z)}m)`, 'map');
      });
    });

    const bridgeBtn = document.getElementById('map-btn-bridge');
    if (bridgeBtn && this.bridge) {
      bridgeBtn.addEventListener('click', () => {
        this.ctx.sound.unlock();
        if (this.bridge.isLowered) {
          this.bridge.reset();
          this._syncBridgeButton();
          this.ctx.toast('Asma köprü tekrar kaldırıldı.', 'outpost');
        } else if (!this.bridge.isLowering) {
          this._teleportToZ(RIVER_CONFIG.Z + 12);
          this.ctx.sound.playValveTurn();
          this.ctx.sound.playBridgeLower();
          this.bridge.startLowering(() => {
            this._syncBridgeButton();
            this.ctx.toast('Asma köprü nehir üstüne oturdu!', 'outpost');
          });
          this._syncBridgeButton();
        }
      });
    }
    const lvlSlider = document.getElementById('map-lvl-slider');
    if (lvlSlider) {
      lvlSlider.addEventListener('input', (e) => {
        this.previewLevel = parseInt(e.target.value, 10) || 1;
        this._regenerateMap(this.previewSeed);
      });
    }
    const regenBtn = document.getElementById('map-btn-regen');
    if (regenBtn) {
      regenBtn.addEventListener('click', () => {
        this._regenerateMap(Math.floor(Math.random() * 0x7fffffff));
      });
    }

    document.getElementById('map-tog-trail').addEventListener('change', (e) => {
      this.showTrailGuides = e.target.checked;
      this.trailOverlay.visible = this.showTrailGuides;
    });
    document.getElementById('map-tog-col').addEventListener('change', (e) => {
      this.showColliders = e.target.checked;
      this.colliderOverlay.visible = this.showColliders;
    });
    document.getElementById('map-tog-beacon').addEventListener('change', (e) => {
      this.showBeacons = e.target.checked;
      this.beaconGroup.visible = this.showBeacons;
    });
    document.getElementById('map-tog-wire').addEventListener('change', (e) => {
      this.showWireframe = e.target.checked;
      this.terrainMeshes.forEach((m) => {
        if (m.material) m.material.wireframe = this.showWireframe;
      });
    });
    document.getElementById('map-btn-placemode').addEventListener('click', () => this._togglePlaceMode());
    document.getElementById('map-prop-select').addEventListener('change', (e) => {
      this.selectedPropId = e.target.value;
    });
    document.getElementById('map-prop-scale').addEventListener('input', (e) => {
      this.propScale = parseFloat(e.target.value);
      document.getElementById('map-prop-scale-val').textContent = `${this.propScale.toFixed(2)}x`;
    });
    document.getElementById('map-tog-randyaw').addEventListener('change', (e) => {
      this.randomYaw = e.target.checked;
    });
    document.getElementById('map-btn-undo').addEventListener('click', () => this._undoLastProp());
    document.getElementById('map-btn-clearprops').addEventListener('click', () => this._clearPlacedProps());
    document.getElementById('map-btn-export').addEventListener('click', () => this._exportPlacedProps());

    body.querySelectorAll('.map-atmo-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = ATMOSPHERE_PRESETS.find((p) => p.id === btn.dataset.atmo);
        if (preset) {
          this.applyAtmosphere(preset);
          this.ctx.toast(`Atmosfer: ${preset.label}`, 'sun');
        }
      });
    });

    document.getElementById('map-sun-elev').addEventListener('input', (e) => {
      this.sunElevation = parseFloat(e.target.value);
      document.getElementById('map-sun-elev-val').textContent = `${Math.round(this.sunElevation)}°`;
    });
    document.getElementById('map-sun-azim').addEventListener('input', (e) => {
      this.sunAzimuth = parseFloat(e.target.value);
      document.getElementById('map-sun-azim-val').textContent = `${Math.round(this.sunAzimuth)}°`;
    });
    document.getElementById('map-fog-far').addEventListener('input', (e) => {
      this.fogFar = parseFloat(e.target.value);
      this.scene.fog.far = this.fogFar;
      document.getElementById('map-fog-far-val').textContent = `${Math.round(this.fogFar)}m`;
    });
    document.getElementById('map-exp').addEventListener('input', (e) => {
      this.exposure = parseFloat(e.target.value);
      this.ctx.renderer.toneMappingExposure = this.exposure;
      document.getElementById('map-exp-val').textContent = this.exposure.toFixed(2);
    });
  }

  _regenerateMap(newSeed) {
    this.previewSeed = newSeed;
    if (this.bridge) this.bridge.dispose();
    disposeWorld(this.scene, this.world);
    if (this.trailOverlay) this.scene.remove(this.trailOverlay);
    if (this.colliderOverlay) this.scene.remove(this.colliderOverlay);
    if (this.beaconGroup) this.scene.remove(this.beaconGroup);

    this.world = buildWorld(this.scene, { level: this.previewLevel, seed: this.previewSeed });
    this.bridge = new RiverAndBridge(this.scene, this.world.colliders);
    this.survivors.spawnAll(true);

    this.terrainMeshes = this.world.terrainChunks || [];
    this.terrainMeshes.forEach((m) => {
      if (m.material) m.material.wireframe = this.showWireframe;
    });
    this._buildTrailOverlay();
    this._buildColliderOverlay();
    this._buildEncounterBeacons();
    this._teleportToZ(this.target.z);
    this._renderInspector();
    this.ctx.toast(`Seviye ${this.previewLevel} (Seed: ${this.previewSeed}) oluşturuldu.`, 'map');
  }

  _syncBridgeButton() {
    const btn = document.getElementById('map-btn-bridge');
    const lbl = document.getElementById('map-bridge-lbl');
    if (!btn || !lbl || !this.bridge) return;
    btn.classList.toggle('btn-teal', this.bridge.isLowered);
    if (this.bridge.isLowering) {
      lbl.textContent = 'Asma Köprü: İNİYOR...';
    } else if (this.bridge.isLowered) {
      lbl.textContent = 'Asma Köprü: AÇIK (Kaldır)';
    } else {
      lbl.textContent = 'Asma Köprü: KALKIK (İndir)';
    }
  }

  _togglePlaceMode() {
    this.placeMode = !this.placeMode;
    this.reticle.visible = this.placeMode && !!this.hoverPoint;
    const btn = document.getElementById('map-btn-placemode');
    if (btn) {
      btn.className = `lab-btn full ${this.placeMode ? 'btn-teal' : 'btn-ochre'}`;
      btn.innerHTML = `${icon('target', 13)}<span>${this.placeMode ? 'YERLEŞTİRME AÇIK (Araziye Tıkla)' : 'YERLEŞTİRME MODUNU AÇ (B)'
        }</span>`;
    }
    this._updateKeyHints();
  }

  _placePropAt(point) {
    const def = PROP_CATALOG.find((p) => p.id === this.selectedPropId) || PROP_CATALOG[0];
    const mesh = def.build(this.propScale);
    const yaw = this.randomYaw ? Math.random() * Math.PI * 2 : 0;

    const y = getTerrainHeight(point.x, point.z);
    if (def.id === 'log' || def.id === 'mud' || def.id === 'deadtree') {
      const normal = getTerrainNormal(point.x, point.z);
      const up = new THREE.Vector3(0, 1, 0);
      const tilt = new THREE.Quaternion().setFromUnitVectors(up, normal);
      const rotY = new THREE.Quaternion().setFromAxisAngle(up, yaw);
      mesh.position.set(point.x, y + (def.id === 'mud' ? 0.04 : -0.02), point.z);
      mesh.quaternion.multiplyQuaternions(tilt, rotY);
    } else {
      mesh.position.set(point.x, y - 0.06, point.z);
      mesh.rotation.y = yaw;
    }

    this.placedGroup.add(mesh);
    this.placedProps.push({
      type: def.id,
      x: Number(point.x.toFixed(2)),
      z: Number(point.z.toFixed(2)),
      roadOffset: Number(getSignedRoadOffset(point.x, point.z).toFixed(2)),
      scale: Number(this.propScale.toFixed(2)),
      yaw: Number(yaw.toFixed(2)),
      mesh,
    });
    this.ctx.sound.playPickup();
    this._updatePropCount();
  }

  _undoLastProp() {
    const last = this.placedProps.pop();
    if (!last) return;
    this.placedGroup.remove(last.mesh);
    this._updatePropCount();
  }

  _clearPlacedProps() {
    while (this.placedProps.length > 0) {
      const item = this.placedProps.pop();
      this.placedGroup.remove(item.mesh);
    }
    this._updatePropCount();
  }

  _updatePropCount() {
    const el = document.getElementById('map-prop-count');
    if (el) el.textContent = `${this.placedProps.length} obje`;
  }

  _exportPlacedProps() {
    const clean = this.placedProps.map(({ type, x, z, roadOffset, scale, yaw }) => ({
      type,
      x,
      z,
      roadOffset,
      scale,
      yaw,
    }));
    const json = JSON.stringify(clean, null, 2);
    this.ctx.copyText(json, `${clean.length} prop koordinatı`);
  }

  _raycastTerrain(clientX, clientY) {
    if (!this.terrainMeshes || this.terrainMeshes.length === 0) return null;
    const rect = this.ctx.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.terrainMeshes, false);
    return hits.length > 0 ? hits[0].point : null;
  }
  onKeyDown(code) {
    if (code === 'KeyB') {
      this._togglePlaceMode();
    }
  }

  onPointerDown(e) {
    this.dragging = true;
    this.dragMoved = false;
    this.dragButton = e.button;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;
  }

  onPointerMove(e) {
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;

    if (this.dragging) {
      if (Math.hypot(dx, dy) > 3) this.dragMoved = true;
      const shouldOrbit = !this.placeMode || this.dragButton === 2 || e.shiftKey;
      if (shouldOrbit) {
        this.orbitYaw -= dx * 0.0065;
        this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.0055, 0.14, 1.42);
      }
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    }

    const hit = this._raycastTerrain(e.clientX, e.clientY);
    this.hoverPoint = hit;
    if (this.placeMode && hit) {
      this.reticle.visible = true;
      this.reticle.position.set(hit.x, hit.y + 0.14, hit.z);
    } else if (this.reticle) {
      this.reticle.visible = false;
    }
  }

  onPointerUp(e) {
    if (this.dragging && !this.dragMoved && this.placeMode && this.dragButton === 0) {
      const hit = this._raycastTerrain(e.clientX, e.clientY);
      if (hit) this._placePropAt(hit);
    }
    this.dragging = false;
  }

  onWheel(e) {
    e.preventDefault();
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.04, 8, 150);
  }

  _syncCamera() {
    const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
    const vert = Math.sin(this.orbitPitch) * this.orbitDist;
    this.camera.position.set(
      this.target.x + Math.sin(this.orbitYaw) * horiz,
      this.target.y + vert,
      this.target.z + Math.cos(this.orbitYaw) * horiz
    );
    this.camera.lookAt(this.target);

    // Update sun position relative to focus
    const elevRad = THREE.MathUtils.degToRad(this.sunElevation);
    const azimRad = THREE.MathUtils.degToRad(this.sunAzimuth);
    const sunR = 95;
    this.sunLight.position.set(
      this.target.x + Math.cos(elevRad) * Math.sin(azimRad) * sunR,
      this.target.y + Math.sin(elevRad) * sunR,
      this.target.z + Math.cos(elevRad) * Math.cos(azimRad) * sunR
    );
    this.sunLight.target.position.copy(this.target);
    this.sunLight.target.updateMatrixWorld();
  }

  update(dt, elapsed, input) {
    const spd = this.flySpeed * (input.sprint ? 2.2 : 1.0);
    const fwdX = -Math.sin(this.orbitYaw);
    const fwdZ = -Math.cos(this.orbitYaw);
    const rightX = Math.cos(this.orbitYaw);
    const rightZ = -Math.sin(this.orbitYaw);

    let moved = false;
    if (input.forward) {
      this.target.x += fwdX * spd * dt;
      this.target.z += fwdZ * spd * dt;
      moved = true;
    }
    if (input.backward) {
      this.target.x -= fwdX * spd * dt;
      this.target.z -= fwdZ * spd * dt;
      moved = true;
    }
    if (input.right) {
      this.target.x += rightX * spd * dt;
      this.target.z += rightZ * spd * dt;
      moved = true;
    }
    if (input.left) {
      this.target.x -= rightX * spd * dt;
      this.target.z -= rightZ * spd * dt;
      moved = true;
    }

    this.target.z = THREE.MathUtils.clamp(this.target.z, WORLD.GOAL_Z - 40, 40);
    const roadX = getRoadCenterX(this.target.z);
    this.target.x = THREE.MathUtils.clamp(this.target.x, roadX - 145, roadX + 145);
    const groundY = getTerrainHeight(this.target.x, this.target.z);
    if (input.up) {
      this.target.y += 24 * dt;
    } else if (input.down) {
      this.target.y = Math.max(groundY + 1.0, this.target.y - 24 * dt);
    } else if (moved) {
      this.target.y = THREE.MathUtils.lerp(this.target.y, groundY + 1.4, Math.min(1, dt * 8));
    }

    if (moved) {
      const zSlider = document.getElementById('map-z-slider');
      const zVal = document.getElementById('map-z-val');
      if (zSlider) zSlider.value = `${Math.round(this.target.z)}`;
      if (zVal) zVal.textContent = `${Math.round(this.target.z)}m`;
    }

    this.survivors.update(dt, elapsed);
    if (this.bridge) this.bridge.update(dt, elapsed, null, this.ctx.sound);
    updateWorldProps(this.world, dt, elapsed);
    this.world.pickups.forEach((p, i) => {
      p.mesh.position.y = p.baseY + Math.sin(elapsed * 2.8 + i) * 0.14;
      p.mesh.rotation.y += dt * 1.1;
    });

    this._syncCamera();

    // Update live telemetry chips & surface probe at 10Hz
    this._hudTimer -= dt;
    if (this._hudTimer <= 0) {
      this._hudTimer = 0.1;
      const probe = this.hoverPoint || this.target;
      const surf = getSurfaceInfo(probe.x, probe.z);
      const off = getSignedRoadOffset(probe.x, probe.z);
      const haz = getHazardAt(probe.x, probe.z);
      const halfW = getTrailHalfWidth(probe.z);
      const zone = ZONES.find((zn) => probe.z <= zn.fromZ && probe.z > zn.toZ) || ZONES[ZONES.length - 1];

      this.ctx.setHudChips([
        { label: 'FPS', value: `${this.ctx.getFps()}`, accent: 'pine' },
        { label: 'BÖLGE', value: zone.name },
        { label: 'KONUM', value: `X:${probe.x.toFixed(1)} Z:${probe.z.toFixed(1)}` },
        {
          label: 'YÜZEY',
          value: surf.surface.toUpperCase(),
          accent: surf.surface === 'mud' ? 'ochre' : surf.surface === 'rocky' ? 'alert' : 'teal',
        },
        { label: 'ÇAMUR/KAYA', value: `${Math.round(haz.mud * 100)}% / ${Math.round(haz.rocky * 100)}%` },
        { label: 'GÖRÜNÜR', value: `${this.world.visibleChunks}/${this.world.totalChunks} chunk` },
      ]);
      const setTxt = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
      };
      setTxt('map-st-surf', surf.surface.toUpperCase());
      setTxt('map-st-off', `${off >= 0 ? '+' : ''}${off.toFixed(1)}m`);
      setTxt('map-st-h', `${getTerrainHeight(probe.x, probe.z).toFixed(2)}m`);
      setTxt('map-st-w', `${(halfW * 2).toFixed(1)}m`);
    }
  }

  render(renderer) {
    cullWorldByCamera(this.world, this.camera, {
      encounters: this.survivors ? this.survivors.encounters : null,
      bridge: this.bridge,
    });
    renderer.render(this.scene, this.camera);
  }
}
