import * as THREE from 'three';

// ─────────────────────────────────────────────
//  Shared building materials (kıyamet-sonrası)
// ─────────────────────────────────────────────
const BMAT = {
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
};

// ─────────────────────────────────────────────
//  EV Şarj / Benzin İstasyonu
// ─────────────────────────────────────────────
export function createEVStation() {
  const group = new THREE.Group();

  // Deep plinth skirt so pad stays grounded even on slight valley slopes
  const pad = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 10), BMAT.asphalt);
  pad.position.y = -0.38;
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

  if (variant === 0) {
    // Small cottage — partial walls standing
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

  // Main structure
  const body = new THREE.Mesh(new THREE.BoxGeometry(10, 3.8, 5.5), BMAT.militaryGreen);
  body.position.y = 1.3;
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

  // Sandbag wall in front
  for (let i = -3; i <= 3; i++) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.65), BMAT.sandbag);
    bag.position.set(i * 0.9, 0.25, 4.0 + Math.abs(i) * 0.08);
    bag.rotation.y = i * 0.05;
    bag.castShadow = true;
    group.add(bag);
  }
  for (let i = -2; i <= 2; i++) {
    const bag2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.65), BMAT.sandbag);
    bag2.position.set(i * 0.9, 0.72, 3.9);
    bag2.castShadow = true;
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

  // Main barn body (slightly extended foundation downward for slopes)
  const body = new THREE.Mesh(new THREE.BoxGeometry(9, 5.1, 6), BMAT.woodWorn);
  body.position.y = 1.95;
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
  const postMat = new THREE.MeshStandardMaterial({ color: 0x778899, roughness: 0.6, metalness: 0.5, flatShading: true });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a8b8, roughness: 0.5, metalness: 0.55, flatShading: true });

  const postCount = Math.max(2, Math.floor(length / 2.5));
  for (let i = 0; i <= postCount; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 5), postMat);
    post.position.set((i / postCount - 0.5) * length, 0.55, 0);
    post.castShadow = true;
    group.add(post);
  }

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.1, 0.1), railMat);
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
  const markerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd4700a, emissiveIntensity: 0.9, flatShading: true });

  const count = Math.max(2, Math.floor(zLength / 12));
  for (let i = 0; i < count; i++) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5), markerMat);
    pole.position.set(0, 0.45, (i / (count - 1) - 0.5) * zLength);
    group.add(pole);
  }
  return group;
}
