import * as THREE from 'three';
import { markSharedMap } from '../utils/dispose.js';

// ─────────────────────────────────────────────
//  Shared building materials (kıyamet-sonrası)
// ─────────────────────────────────────────────
const BMAT = markSharedMap({
  concrete: new THREE.MeshStandardMaterial({ color: 0x8a8e7c, roughness: 0.95, flatShading: true }),
  concreteDark: new THREE.MeshStandardMaterial({ color: 0x626456, roughness: 0.96, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7a5438, roughness: 0.9, flatShading: true }),
  woodWorn: new THREE.MeshStandardMaterial({ color: 0x5e3d26, roughness: 0.95, flatShading: true }),
  roofMetal: new THREE.MeshStandardMaterial({ color: 0x556070, roughness: 0.75, metalness: 0.3, flatShading: true }),
  roofRed: new THREE.MeshStandardMaterial({ color: 0x8b2a2a, roughness: 0.88, flatShading: true }),
  rust: new THREE.MeshStandardMaterial({ color: 0x7c3c1a, roughness: 0.92, metalness: 0.25, flatShading: true }),
  glassBreak: new THREE.MeshStandardMaterial({ color: 0x94b8c0, roughness: 0.35, metalness: 0.2, transparent: true, opacity: 0.55, flatShading: true }),
  neonEV: new THREE.MeshStandardMaterial({ color: 0x38f2ff, emissive: 0x1bd4f5, emissiveIntensity: 1.6, roughness: 0.3, flatShading: true }),
  neonRed: new THREE.MeshStandardMaterial({ color: 0xff3a3a, emissive: 0xd42020, emissiveIntensity: 1.4, roughness: 0.3, flatShading: true }),
  neonYellow: new THREE.MeshStandardMaterial({ color: 0xffe040, emissive: 0xd4a800, emissiveIntensity: 1.2, roughness: 0.3, flatShading: true }),
  asphalt: new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.98, flatShading: true }),
  militaryGreen: new THREE.MeshStandardMaterial({ color: 0x3a4c35, roughness: 0.9, flatShading: true }),
  sandbag: new THREE.MeshStandardMaterial({ color: 0xc4aa70, roughness: 0.95, flatShading: true }),
  guardPost: new THREE.MeshStandardMaterial({ color: 0x778899, roughness: 0.6, metalness: 0.5, flatShading: true }),
  guardRail: new THREE.MeshStandardMaterial({ color: 0x94a8b8, roughness: 0.5, metalness: 0.55, flatShading: true }),
  cliffMarker: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd4700a, emissiveIntensity: 0.9, flatShading: true }),
});

// ─────────────────────────────────────────────
//  EV Şarj / Benzin İstasyonu
// ─────────────────────────────────────────────
export function createEVStation() {
  const group = new THREE.Group();

  // Deep retaining concrete foundation so pad edges stay grounded on steep valley terrain
  const pad = new THREE.Mesh(new THREE.BoxGeometry(16.4, 2.2, 10.4), BMAT.asphalt);
  pad.position.y = -0.88;
  pad.receiveShadow = true;
  group.add(pad);

  // Main canopy structure (like a gas station roof)
  const canopyLeg = (x, z) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.8, 0.5), BMAT.rust);
    leg.position.set(x, 2.4, z);
    leg.castShadow = true;
    group.add(leg);
  };
  canopyLeg(-6.5, -3.5); canopyLeg(6.5, -3.5);
  canopyLeg(-6.5, 3.5);  canopyLeg(6.5, 3.5);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.4, 7.5), BMAT.roofMetal);
  roof.position.set(0, 4.9, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Per-station neon material so we can dim it once drained/used
  const stationNeon = BMAT.neonEV.clone();

  // EV charger units (x2)
  [-3.2, 3.2].forEach((x) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.6), BMAT.concreteDark);
    base.position.set(x, 0.8, 0);
    base.castShadow = true;
    group.add(base);

    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.65, 0.08), stationNeon);
    screen.position.set(x, 1.3, -0.33);
    group.add(screen);

    // Charging cable
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), BMAT.rust);
    cable.position.set(x + 0.5, 0.7, -0.1);
    cable.rotation.z = -0.5;
    group.add(cable);
  });

  // Neon sign: "EV DOLUM"
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.9, 0.18), BMAT.concreteDark);
  signBoard.position.set(0, 5.5, -3.7);
  group.add(signBoard);

  const signText = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.55, 0.12), stationNeon);
  signText.position.set(0, 5.5, -3.75);
  group.add(signText);

  // Warning stripes on pad
  for (let i = 0; i < 3; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 7), BMAT.neonYellow);
    stripe.position.set(-3 + i * 3, 0.23, 0);
    group.add(stripe);
  }

  // Broken gas pump prop (decorative relic)
  const oldPump = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.9, 0.5), BMAT.rust);
  oldPump.position.set(-6, 0.95, 2);
  oldPump.rotation.y = 0.3;
  oldPump.castShadow = true;
  group.add(oldPump);

  group.userData.type = 'ev_station';
  group.userData.interactRadius = 8.5;
  group.userData.chargeAmount = 50; // Percentage charge given
  group.userData.cost = 1; // Legacy metadata
  group.userData.neonMat = stationNeon;

  return group;
}

// ─────────────────────────────────────────────
//  Yıkık Ev (3 varyant)
// ─────────────────────────────────────────────
export function createRuinedHouse(variant = 0, lootType = 'medkit') {
  const group = new THREE.Group();

  // Grounded stone foundation plinth (prevents floating or sunken corners)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.4, 7.6), BMAT.concreteDark);
  plinth.position.y = -0.68;
  plinth.receiveShadow = true;
  group.add(plinth);

  if (variant === 0) {
    const wall1 = new THREE.Mesh(new THREE.BoxGeometry(6, 3.5, 0.4), BMAT.concrete);
    wall1.position.set(0, 1.75, -3.1);
    wall1.castShadow = true;
    group.add(wall1);

    const wall2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.5, 6), BMAT.concrete);
    wall2.position.set(-2.8, 1.75, 0);
    wall2.castShadow = true;
    group.add(wall2);

    // Partial collapsed wall
    const wallCollapsed = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 0.4), BMAT.concreteDark);
    wallCollapsed.position.set(1.5, 0.8, 3.1);
    wallCollapsed.rotation.x = 0.35;
    wallCollapsed.castShadow = true;
    group.add(wallCollapsed);

    // Collapsed roof chunks
    const roof1 = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.3, 3.2), BMAT.woodWorn);
    roof1.position.set(-0.5, 1.4, 1.5);
    roof1.rotation.x = 0.4;
    roof1.castShadow = true;
    group.add(roof1);
  } else if (variant === 1) {
    // 2-story house shell
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(8, 0.9, 7), BMAT.concrete);
    floor1.position.y = -0.15;
    floor1.receiveShadow = true;
    group.add(floor1);

    [
      [0, 2, -3.3, 8, 4, 0.4],
      [3.6, 2, 0, 0.4, 4, 7],
      [-3.6, 2, 0, 0.4, 4, 7],
    ].forEach(([x, y, z, w, h, d]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), BMAT.concrete);
      wall.position.set(x, y, z);
      wall.castShadow = true;
      group.add(wall);
    });

    // Ruined second floor ceiling
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.3, 6.4), BMAT.woodWorn);
    ceil.position.set(0, 4.1, 0);
    ceil.rotation.z = 0.06;
    group.add(ceil);

    // Collapsed part
    const rubble = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 2.5), BMAT.concreteDark);
    rubble.position.set(1.5, 0.6, 2.5);
    rubble.rotation.set(0.1, 0.2, 0);
    group.add(rubble);
  } else {
    // Simple wooden shack / baraka
    const base = new THREE.Mesh(new THREE.BoxGeometry(5, 0.85, 4), BMAT.wood);
    base.position.y = -0.18;
    base.receiveShadow = true;
    group.add(base);

    [
      [0, 1.5, -1.9, 5, 3, 0.25],
      [2.25, 1.5, 0, 0.25, 3, 4],
      [-2.25, 1.5, 0, 0.25, 3, 4],
    ].forEach(([x, y, z, w, h, d]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), BMAT.woodWorn);
      wall.position.set(x, y, z);
      wall.castShadow = true;
      group.add(wall);
    });

    // Corrugated metal roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.2, 4.4), BMAT.roofMetal);
    roof.position.set(0, 3.2, 0);
    roof.rotation.x = 0.08;
    roof.castShadow = true;
    group.add(roof);
  }

  // Loot crate inside
  const lootCrate = new THREE.Group();
  const crateBox = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), BMAT.wood);
  crateBox.castShadow = true;
  lootCrate.add(crateBox);
  const crateGlow = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.4), BMAT.neonYellow);
  crateGlow.position.y = 0.26;
  lootCrate.add(crateGlow);
  lootCrate.position.set(0.8, 0.35, 0.5);
  lootCrate.userData.isLoot = true;
  lootCrate.userData.lootType = lootType;
  lootCrate.userData.collected = false;
  group.add(lootCrate);

  group.userData.type = 'ruined_house';
  group.userData.lootCrate = lootCrate;
  return group;
}

// ─────────────────────────────────────────────
//  Askeri Baraka
// ─────────────────────────────────────────────
export function createMilitaryBarrack() {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.2, 1.6, 8.6), BMAT.concreteDark);
  plinth.position.set(0, -0.78, 0.8);
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main structure
  const body = new THREE.Mesh(new THREE.BoxGeometry(10, 3.8, 5.5), BMAT.militaryGreen);
  body.position.y = 1.9;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Curved roof (Quonset hut style)
  const roofCurve = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 2.9, 10.2, 12, 1, false, 0, Math.PI),
    BMAT.roofMetal
  );
  roofCurve.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  roofCurve.position.y = 3.1;
  roofCurve.castShadow = true;
  group.add(roofCurve);

  // Windows (knocked out)
  [-3, 0, 3].forEach((x) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.08), BMAT.glassBreak);
    win.position.set(x, 1.8, -2.78);
    group.add(win);
  });

  // Door frame
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.1), BMAT.woodWorn);
  door.position.set(0, 1.1, 2.76);
  group.add(door);

  // Sandbag wall in front (shared geometry, no tiny-bag shadow spam)
  const sandbagGeo = new THREE.BoxGeometry(0.9, 0.5, 0.65);
  for (let i = -3; i <= 3; i++) {
    const bag = new THREE.Mesh(sandbagGeo, BMAT.sandbag);
    bag.position.set(i * 0.9, 0.25, 4.0 + Math.abs(i) * 0.08);
    bag.rotation.y = i * 0.05;
    group.add(bag);
  }
  for (let i = -2; i <= 2; i++) {
    const bag2 = new THREE.Mesh(sandbagGeo, BMAT.sandbag);
    bag2.position.set(i * 0.9, 0.72, 3.9);
    group.add(bag2);
  }

  // Loot ammo box (placed in front of doorway by sandbags so player can reach it!)
  const lootCrate = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.4), BMAT.militaryGreen);
  box.castShadow = true;
  lootCrate.add(box);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.3), BMAT.neonYellow);
  glow.position.y = 0.22;
  lootCrate.add(glow);
  lootCrate.position.set(-3.4, 0.24, 3.15);
  lootCrate.userData.isLoot = true;
  lootCrate.userData.lootType = 'battery';
  lootCrate.userData.collected = false;
  group.add(lootCrate);

  group.userData.type = 'military_barrack';
  group.userData.lootCrate = lootCrate;
  return group;
}

// ─────────────────────────────────────────────
//  Ahır / Barn
// ─────────────────────────────────────────────
export function createBarn() {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.6, 6.8), BMAT.concreteDark);
  plinth.position.y = -0.78;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main barn body
  const body = new THREE.Mesh(new THREE.BoxGeometry(9, 5.1, 6), BMAT.woodWorn);
  body.position.y = 2.55;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Pitched roof
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 4), BMAT.roofRed);
  roofL.position.set(0, 5.0, 0);
  roofL.rotation.z = -0.52;
  roofL.castShadow = true;
  group.add(roofL);
  const roofR = roofL.clone();
  roofR.rotation.z = 0.52;
  group.add(roofR);

  // Ridge cap
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(10, 0.4, 0.5), BMAT.roofRed);
  ridge.position.y = 5.4;
  group.add(ridge);

  // Barn doors (ajar)
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.5, 2.0), BMAT.wood);
  doorL.position.set(4.52, 1.75, -0.4);
  doorL.rotation.y = 0.45;
  doorL.castShadow = true;
  group.add(doorL);

  // Loot scrap right outside ajar barn door
  const lootCrate = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), BMAT.rust);
  lootCrate.add(box);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.3), BMAT.neonYellow);
  glow.position.y = 0.23;
  lootCrate.add(glow);
  lootCrate.position.set(5.4, 0.24, 0.6);
  lootCrate.userData.isLoot = true;
  lootCrate.userData.lootType = 'scrap';
  lootCrate.userData.collected = false;
  group.add(lootCrate);

  group.userData.type = 'barn';
  group.userData.lootCrate = lootCrate;
  return group;
}

// ─────────────────────────────────────────────
//  Uçurum kenarı korkuluğu (Cliff guard rail)
// ─────────────────────────────────────────────
export function createGuardRail(length = 8) {
  const group = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.1, 5);
  const postCount = Math.max(2, Math.floor(length / 2.5));
  for (let i = 0; i <= postCount; i++) {
    const post = new THREE.Mesh(postGeo, BMAT.guardPost);
    post.position.set((i / postCount - 0.5) * length, 0.55, 0);
    group.add(post);
  }

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.1, 0.1), BMAT.guardRail);
  topRail.position.set(0, 1.0, 0);
  group.add(topRail);

  const midRail = topRail.clone();
  midRail.position.y = 0.6;
  group.add(midRail);

  return group;
}

// ─────────────────────────────────────────────
//  Uçurum kenarı derin çukur markörü (görünmez duvar değil, görsel)
// ─────────────────────────────────────────────
export function createCliffEdgeMarkers(zLength = 100) {
  const group = new THREE.Group();
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5);
  const count = Math.max(2, Math.floor(zLength / 12));
  for (let i = 0; i < count; i++) {
    const pole = new THREE.Mesh(poleGeo, BMAT.cliffMarker);
    pole.position.set(0, 0.45, (i / (count - 1) - 0.5) * zLength);
    group.add(pole);
  }
  return group;
}

// ─────────────────────────────────────────────
//  Klasik Kıyamet-Sonrası Benzinlik (Gas Station)
// ─────────────────────────────────────────────
export function createGasStation() {
  const group = new THREE.Group();

  const trimCream = new THREE.MeshStandardMaterial({ color: 0xf1e6cf, roughness: 0.72, flatShading: true });
  const fuelRed = new THREE.MeshStandardMaterial({ color: 0xc83b2b, roughness: 0.6, flatShading: true });
  const pumpBlue = new THREE.MeshStandardMaterial({ color: 0x2a6f8e, roughness: 0.65, flatShading: true });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.72, metalness: 0.3, flatShading: true });

  // Deep retaining concrete apron (zero terrain burial / zero floating edges)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(17.5, 2.2, 12.0), BMAT.concreteDark);
  apron.position.set(0, -1.06, 0);
  apron.receiveShadow = true;
  group.add(apron);

  const topSlab = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.14, 11.7), BMAT.asphalt);
  topSlab.position.set(0, 0.05, 0);
  topSlab.receiveShadow = true;
  group.add(topSlab);

  // Mini-mart / Office booth behind pumps
  const store = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.3, 4.2), trimCream);
  store.position.set(-4.2, 1.72, -3.2);
  store.castShadow = true;
  store.receiveShadow = true;
  group.add(store);

  const storeTrim = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.45, 4.4), fuelRed);
  storeTrim.position.set(-4.2, 3.32, -3.2);
  group.add(storeTrim);

  // Boarded store window & door
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.2, 0.16), steelDark);
  door.position.set(-2.4, 1.18, -1.06);
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 0.14), BMAT.glassBreak);
  win.position.set(-5.3, 1.75, -1.06);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.18), BMAT.woodWorn);
  plank.position.set(-5.3, 1.75, -0.96);
  plank.rotation.z = 0.08;
  group.add(door, win, plank);

  // Fuel Canopy over drive-through lane
  [
    [-1.4, 1.9],
    [5.6, 1.9],
    [-1.4, 4.2],
    [5.6, 4.2],
  ].forEach(([cx, cz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.44, 4.6, 0.44), steelDark);
    col.position.set(cx, 2.38, cz);
    col.castShadow = true;
    group.add(col);
  });

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.55, 5.4), trimCream);
  canopy.position.set(2.1, 4.85, 3.05);
  canopy.castShadow = true;
  group.add(canopy);

  const canopyBand = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.34, 5.55), fuelRed);
  canopyBand.position.set(2.1, 4.82, 3.05);
  group.add(canopyBand);

  const signGlow = BMAT.neonYellow.clone();
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.65, 0.16), signGlow);
  signBoard.position.set(2.1, 5.5, 5.75);
  group.add(signBoard);

  // 2 Classic Fuel Pump Islands
  [0.2, 4.0].forEach((px, idx) => {
    const island = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 1.1), BMAT.concrete);
    island.position.set(px, 0.22, 3.05);
    group.add(island);

    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.65, 0.65), idx === 0 ? fuelRed : pumpBlue);
    pump.position.set(px, 1.15, 3.05);
    pump.castShadow = true;
    group.add(pump);

    const dial = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.45, 0.68), trimCream);
    dial.position.set(px, 1.48, 3.05);
    group.add(dial);
  });

  // Roadside Price Totem Sign
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.6, 0.32), steelDark);
  pole.position.set(7.4, 2.8, 4.6);
  pole.castShadow = true;
  const totem = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.4, 0.28), fuelRed);
  totem.position.set(7.4, 4.4, 4.6);
  const totemFace = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.32), trimCream);
  totemFace.position.set(7.4, 4.4, 4.6);
  group.add(pole, totem, totemFace);

  // Decorative drums & spare tires near store wall
  [-7.2, -6.5].forEach((dx, i) => {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 8), i === 0 ? fuelRed : pumpBlue);
    drum.position.set(dx, 0.64, 0.2);
    drum.castShadow = true;
    group.add(drum);
  });

  // Supply crate beside mini-mart
  const lootCrate = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.62), BMAT.wood);
  box.castShadow = true;
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.4), signGlow);
  glow.position.y = 0.27;
  lootCrate.add(box, glow);
  lootCrate.position.set(-1.1, 0.36, -0.5);
  lootCrate.userData.isLoot = true;
  lootCrate.userData.lootType = 'scrap';
  lootCrate.userData.collected = false;
  group.add(lootCrate);

  group.userData.type = 'gas_station';
  group.userData.interactRadius = 9.0;
  group.userData.neonMat = signGlow;
  group.userData.lootCrate = lootCrate;
  return group;
}

// ─────────────────────────────────────────────
//  Yan Patika / Dere / Dağ Eteği Köprüleri
// ─────────────────────────────────────────────
export function createBridgeStructure(length = 15, width = 7.4, style = 'timber') {
  const group = new THREE.Group();

  const woodMat = BMAT.wood;
  const woodDark = BMAT.woodWorn;
  const stoneMat = BMAT.concreteDark;
  const steelMat = BMAT.roofMetal;
  const warnMat = BMAT.neonYellow;

  // Deep stone abutment piers ONLY at the two outer riverbanks (center span over water stays 100% open!)
  const pierGeo = new THREE.BoxGeometry(width + 1.0, 5.2, 2.0);
  [-length * 0.5 + 0.4, length * 0.5 - 0.4].forEach((pz) => {
    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.position.set(0, -3.02, pz);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
  });

  // Bank edge support pilings (outside center water channel so middle span stays completely hollow!)
  [-length * 0.38, length * 0.38].forEach((pz) => {
    [-width * 0.44, width * 0.44].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.6, 6), style === 'steel_truss' ? steelMat : woodDark);
      post.position.set(px, -2.72, pz);
      post.castShadow = true;
      group.add(post);
    });
  });

  // Main deck planks (top at y = -0.04, bottom at y = -0.40 -> zero overlap with piers!)
  const deckMat = style === 'stone' ? BMAT.concrete : woodMat;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.36, length), deckMat);
  deck.position.set(0, -0.22, 0);
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);

  // Cross plank ridges cleanly above main deck (y = 0.00 -> top at +0.04)
  const plankCount = Math.max(6, Math.floor(length / 1.15));
  for (let i = 0; i < plankCount; i++) {
    const pz = -length * 0.46 + (i / (plankCount - 1)) * length * 0.92;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.08, 0.55), style === 'stone' ? stoneMat : woodDark);
    plank.position.set(0, 0.0, pz);
    plank.receiveShadow = true;
    group.add(plank);
  }

  // Side guard rails / stone parapets / steel trusses
  [-width * 0.48, width * 0.48].forEach((rx) => {
    const railH = style === 'steel_truss' ? 1.25 : 0.78;
    const railMat = style === 'steel_truss' ? steelMat : style === 'stone' ? stoneMat : woodDark;
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, length), railMat);
    topBeam.position.set(rx, railH, 0);
    topBeam.castShadow = true;
    group.add(topBeam);

    const postCount = 5;
    for (let i = 0; i < postCount; i++) {
      const pz = -length * 0.46 + (i / (postCount - 1)) * length * 0.92;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, railH + 0.2, 0.28), railMat);
      post.position.set(rx, railH * 0.5, pz);
      post.castShadow = true;
      group.add(post);
    }

    // Approach corner warning markers
    [-length * 0.48, length * 0.48].forEach((ez) => {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.3), warnMat);
      marker.position.set(rx, railH + 0.16, ez);
      group.add(marker);
    });
  });

  return group;
}
