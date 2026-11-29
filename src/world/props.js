import * as THREE from 'three';

// Shared low-poly flat-shaded materials faithful to the moodboard palette
const MAT = {
  trunk: new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.92, flatShading: true }),
  pineLight: new THREE.MeshStandardMaterial({ color: 0x9fc435, roughness: 0.85, flatShading: true }),
  pineMid: new THREE.MeshStandardMaterial({ color: 0x7ea529, roughness: 0.86, flatShading: true }),
  pineDark: new THREE.MeshStandardMaterial({ color: 0x628520, roughness: 0.88, flatShading: true }),
  broadLeaf: new THREE.MeshStandardMaterial({ color: 0x7fa030, roughness: 0.86, flatShading: true }),
  broadLeafAlt: new THREE.MeshStandardMaterial({ color: 0x8eb036, roughness: 0.85, flatShading: true }),
  poplarLeaf: new THREE.MeshStandardMaterial({ color: 0x98bc33, roughness: 0.84, flatShading: true }),
  apple: new THREE.MeshStandardMaterial({ color: 0xd9433b, roughness: 0.7, flatShading: true }),
  rockLight: new THREE.MeshStandardMaterial({ color: 0x9da0ae, roughness: 0.94, flatShading: true }),
  rockPurple: new THREE.MeshStandardMaterial({ color: 0x7d7284, roughness: 0.94, flatShading: true }),
  rockGrassCap: new THREE.MeshStandardMaterial({ color: 0x83ab36, roughness: 0.9, flatShading: true }),
  tentBlue: new THREE.MeshStandardMaterial({ color: 0x8d93dc, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }),
  tentOrange: new THREE.MeshStandardMaterial({ color: 0xe68a4e, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }),
  tentDark: new THREE.MeshStandardMaterial({ color: 0x3b3d5c, roughness: 0.95, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x945d36, roughness: 0.9, flatShading: true }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xb27948, roughness: 0.88, flatShading: true }),
  mushroomRed: new THREE.MeshStandardMaterial({ color: 0xd94e3f, roughness: 0.75, flatShading: true }),
  mushroomStem: new THREE.MeshStandardMaterial({ color: 0xebd9be, roughness: 0.9, flatShading: true }),
  fireGlow: new THREE.MeshStandardMaterial({
    color: 0xffa030,
    emissive: 0xff5a10,
    emissiveIntensity: 1.4,
    roughness: 0.5,
    flatShading: true,
  }),
  solarMetal: new THREE.MeshStandardMaterial({ color: 0x3b4858, roughness: 0.45, metalness: 0.45, flatShading: true }),
  solarPanel: new THREE.MeshStandardMaterial({ color: 0x1b3b6f, roughness: 0.25, metalness: 0.5, flatShading: true }),
  neonCyan: new THREE.MeshStandardMaterial({
    color: 0x38f2ff,
    emissive: 0x1bd4f5,
    emissiveIntensity: 1.5,
    roughness: 0.3,
    flatShading: true,
  }),
  neonAmber: new THREE.MeshStandardMaterial({
    color: 0xffcf40,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.3,
    roughness: 0.3,
    flatShading: true,
  }),
  neonGreen: new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 1.4,
    roughness: 0.3,
    flatShading: true,
  }),
  droneWhite: new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.45, metalness: 0.15, flatShading: true }),
  droneYellow: new THREE.MeshStandardMaterial({ color: 0xf5b82e, roughness: 0.5, metalness: 0.1, flatShading: true }),
  mudWater: new THREE.MeshStandardMaterial({
    color: 0x4b3b2a,
    roughness: 0.22,
    metalness: 0.18,
    transparent: true,
    opacity: 0.78,
    flatShading: true,
  }),
  reedGreen: new THREE.MeshStandardMaterial({ color: 0x627c2a, roughness: 0.88, flatShading: true }),
  // Spruce / Ladin
  spruceDark: new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.88, flatShading: true }),
  spruceMid: new THREE.MeshStandardMaterial({ color: 0x2e6b3e, roughness: 0.86, flatShading: true }),
  spruceLight: new THREE.MeshStandardMaterial({ color: 0x3c8050, roughness: 0.84, flatShading: true }),
  spruceTrunk: new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.95, flatShading: true }),
  // Sakura / Japon Kiraz
  sakuraBlossom: new THREE.MeshStandardMaterial({ color: 0xf4b8c8, roughness: 0.76, flatShading: true }),
  sakuraBlossom2: new THREE.MeshStandardMaterial({ color: 0xeea0b8, roughness: 0.74, flatShading: true }),
  sakuraTrunk: new THREE.MeshStandardMaterial({ color: 0x6b3a2a, roughness: 0.9, flatShading: true }),
  // Birch / Kayın
  birchTrunk: new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.82, flatShading: true }),
  birchLeaf: new THREE.MeshStandardMaterial({ color: 0xb8cc48, roughness: 0.84, flatShading: true }),
};

// 1. Stylized Tiered Pine Tree (Moodboard image 4 & 5)
export function createPineTree(scale = 1, variant = 0) {
  const group = new THREE.Group();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.8, 6), MAT.trunk);
  trunk.position.y = 0.9;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const layers = variant === 0 ? 5 : 4;
  const mats = [MAT.pineDark, MAT.pineMid, MAT.pineLight];

  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const radius = (2.15 - t * 1.35) * (variant === 1 ? 0.85 : 1.0);
    const height = 2.05 - t * 0.35;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 7),
      mats[Math.min(2, Math.floor((i / layers) * 3))]
    );
    cone.position.y = 1.9 + i * 1.18;
    cone.rotation.y = i * 0.55;
    cone.castShadow = true;
    cone.receiveShadow = true;
    group.add(cone);
  }

  group.scale.setScalar(scale);
  return group;
}

// 2. Stylized Broadleaf Tree with optional red apples (Moodboard image 1 & 2)
export function createBroadleafTree(scale = 1, withApples = false) {
  const group = new THREE.Group();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.48, 2.7, 6), MAT.trunk);
  trunk.position.y = 1.35;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Branch nub
  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 5), MAT.trunk);
  branch.position.set(0.5, 2.1, 0.15);
  branch.rotation.z = -0.7;
  branch.castShadow = true;
  group.add(branch);

  // Chunky faceted crown
  const crownGeo = new THREE.IcosahedronGeometry(1.95, 1);
  const pos = crownGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const jitter = 0.88 + 0.2 * Math.sin(vx * 2.1 + vz * 1.9);
    pos.setXYZ(i, vx * jitter * 1.12, vy * 0.88, vz * jitter * 1.08);
  }
  crownGeo.computeVertexNormals();

  const crown = new THREE.Mesh(crownGeo, withApples ? MAT.broadLeafAlt : MAT.broadLeaf);
  crown.position.set(0, 3.6, 0);
  crown.castShadow = true;
  crown.receiveShadow = true;
  group.add(crown);

  // Side foliage tuft on the branch
  const sideCrown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), MAT.broadLeafAlt);
  sideCrown.position.set(1.25, 2.7, 0.25);
  sideCrown.scale.set(1.1, 0.72, 1.0);
  sideCrown.castShadow = true;
  group.add(sideCrown);

  if (withApples) {
    const appleGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const pts = [
      [1.2, 3.3, 1.1],
      [-1.1, 3.6, 1.15],
      [0.4, 4.3, -1.2],
      [-0.7, 2.9, -1.25],
      [1.4, 3.8, -0.5],
      [-1.3, 3.9, 0.1],
    ];
    for (const [ax, ay, az] of pts) {
      const apple = new THREE.Mesh(appleGeo, MAT.apple);
      apple.position.set(ax, ay, az);
      group.add(apple);
    }
  }

  group.scale.setScalar(scale);
  return group;
}

// 3. Tall Slender Poplar Tree (Moodboard image 5)
export function createPoplarTree(scale = 1) {
  const group = new THREE.Group();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 4.4, 5), MAT.trunk);
  trunk.position.y = 2.2;
  trunk.rotation.z = 0.06;
  trunk.castShadow = true;
  group.add(trunk);

  const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), MAT.poplarLeaf);
  canopy.position.set(-0.22, 5.2, 0);
  canopy.scale.set(0.85, 2.1, 0.85);
  canopy.castShadow = true;
  group.add(canopy);

  group.scale.setScalar(scale);
  return group;
}

// 3b. Tall Alpine Spruce / Ladin Ağacı
export function createSpruceTree(scale = 1, variant = 0) {
  const group = new THREE.Group();

  // Thicker trunk with bark texture jitter
  const trunkH = 2.6 + variant * 0.4;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.38, trunkH, 7),
    MAT.spruceTrunk
  );
  trunk.position.y = trunkH * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Tight conical layers — taller and denser than pine
  const layerCount = 7 + variant;
  const spruMats = [MAT.spruceDark, MAT.spruceMid, MAT.spruceLight];
  for (let i = 0; i < layerCount; i++) {
    const t = i / (layerCount - 1);
    const r = (1.65 - t * 1.1) * (1 - variant * 0.08);
    const h = 1.55 - t * 0.22;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 8),
      spruMats[Math.floor(t * 3) % 3]
    );
    cone.position.y = trunkH + 0.3 + i * 1.05;
    cone.rotation.y = i * 0.72;
    cone.castShadow = true;
    group.add(cone);
  }

  group.scale.setScalar(scale);
  // Store trunk radius for precise collider
  group.userData.trunkRadius = 0.38 * scale;
  return group;
}

// 3c. Sakura / Japon Kiraz Ağacı (cherry blossom)
export function createSakuraTree(scale = 1) {
  const group = new THREE.Group();

  // Curved elegant trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 3.4, 6), MAT.sakuraTrunk);
  trunk.position.y = 1.7;
  trunk.rotation.z = 0.12;
  trunk.castShadow = true;
  group.add(trunk);

  // Branching arm
  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, 1.8, 5), MAT.sakuraTrunk);
  branch.position.set(0.65, 2.9, 0.2);
  branch.rotation.z = -0.65;
  branch.castShadow = true;
  group.add(branch);

  // Fluffy blossom clusters — multiple overlapping icospheres
  const blossomData = [
    [0.0, 4.4, 0.0, 1.5, MAT.sakuraBlossom],
    [1.3, 3.8, 0.4, 1.0, MAT.sakuraBlossom2],
    [-0.9, 4.2, 0.6, 1.1, MAT.sakuraBlossom],
    [0.5, 5.1, -0.5, 0.95, MAT.sakuraBlossom2],
    [-0.4, 3.7, -0.8, 0.9, MAT.sakuraBlossom],
  ];
  for (const [bx, by, bz, br, bmat] of blossomData) {
    const geo = new THREE.IcosahedronGeometry(br, 1);
    const pos = geo.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      pos.setXYZ(
        j,
        pos.getX(j) * (0.9 + 0.2 * Math.sin(j * 1.3)),
        pos.getY(j) * 0.78,
        pos.getZ(j) * (0.9 + 0.2 * Math.cos(j * 1.7))
      );
    }
    geo.computeVertexNormals();
    const blossom = new THREE.Mesh(geo, bmat);
    blossom.position.set(bx, by, bz);
    blossom.castShadow = true;
    group.add(blossom);
  }

  // Fallen petals on the ground
  const petalMat = new THREE.MeshBasicMaterial({ color: 0xfbd5e0, transparent: true, opacity: 0.72 });
  for (let p = 0; p < 6; p++) {
    const petal = new THREE.Mesh(new THREE.CircleGeometry(0.22, 4), petalMat);
    petal.rotation.x = -Math.PI / 2;
    const angle = (p / 6) * Math.PI * 2 + 0.4;
    const dist = 0.8 + (p % 3) * 0.55;
    petal.position.set(Math.cos(angle) * dist, 0.04, Math.sin(angle) * dist);
    group.add(petal);
  }

  group.scale.setScalar(scale);
  group.userData.trunkRadius = 0.26 * scale;
  return group;
}

// 3d. Birch / Kayın Ağacı (white bark)
export function createBirchTree(scale = 1) {
  const group = new THREE.Group();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 5.2, 6), MAT.birchTrunk);
  trunk.position.y = 2.6;
  trunk.rotation.z = 0.05;
  trunk.castShadow = true;
  group.add(trunk);

  // Airy spreading canopy
  const canopyData = [
    [0, 6.0, 0, 1.6],
    [0.8, 5.4, 0.5, 1.1],
    [-0.7, 5.6, -0.4, 1.0],
    [0.3, 6.8, -0.6, 0.9],
  ];
  for (const [cx, cy, cz, cr] of canopyData) {
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), MAT.birchLeaf);
    c.position.set(cx, cy, cz);
    c.scale.set(1.1, 0.75, 1.1);
    c.castShadow = true;
    group.add(c);
  }

  group.scale.setScalar(scale);
  group.userData.trunkRadius = 0.18 * scale;
  return group;
}

// 3e. Dead / Fallen Tree (pre-toppled for road hazards)
export function createDeadFallenTree(length = 6.5, radius = 0.38) {
  const group = new THREE.Group();

  // Horizontal trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.75, radius, length, 7),
    MAT.spruceTrunk
  );
  trunk.rotation.z = Math.PI / 2;
  trunk.position.y = radius * 0.6;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Broken root ball
  const rootBall = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 1.6, 0), MAT.spruceTrunk);
  rootBall.position.set(-length * 0.5 - 0.3, radius * 0.5, 0);
  rootBall.castShadow = true;
  group.add(rootBall);

  // Snapped branches
  for (let i = 0; i < 4; i++) {
    const br = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.1, 0.9 + i * 0.3, 4),
      MAT.spruceTrunk
    );
    br.position.set((i - 1.5) * length * 0.18, radius * 0.9 + 0.2, i % 2 === 0 ? 0.4 : -0.4);
    br.rotation.set(0, 0, Math.PI / 2 - 0.5 + i * 0.15);
    br.castShadow = true;
    group.add(br);
  }

  return group;
}

// 4. Low-Poly Boulder / Cliff Outcrop (Moodboard images 1, 2, 4)
export function createBoulder(radius = 1.4, purpleTint = false) {
  const geo = new THREE.DodecahedronGeometry(radius, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = 0.82 + 0.3 * Math.abs(Math.sin(vx * 3.1 + vz * 2.4));
    pos.setXYZ(i, vx * n, vy * 0.72, vz * n);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, purpleTint ? MAT.rockPurple : MAT.rockLight);
  mesh.position.y = radius * 0.42;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createCliffBlock(width = 6, height = 7, depth = 5) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth, 2, 2, 2), MAT.rockPurple);
  const pos = body.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    pos.setXYZ(
      i,
      vx + Math.sin(vy * 0.8 + vz) * 0.45,
      vy,
      vz + Math.cos(vy * 0.7 + vx) * 0.45
    );
  }
  body.geometry.computeVertexNormals();
  body.position.y = height * 0.45;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Moodboard mossy grass cap on top of cliff rock!
  const cap = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.75, depth * 0.94), MAT.rockGrassCap);
  cap.position.y = height * 0.92;
  cap.receiveShadow = true;
  group.add(cap);

  return group;
}

// 5. Lavender/Orange Camping Tent (Moodboard images 1 & 2)
export function createTent(orange = false) {
  const group = new THREE.Group();
  // Clean A-frame triangular prism sitting flat on ground with sharp ridge pointing +Y
  const prism = new THREE.CylinderGeometry(1.5, 1.5, 3.0, 3, 1);
  prism.rotateX(-Math.PI / 2);
  const body = new THREE.Mesh(prism, orange ? MAT.tentOrange : MAT.tentBlue);
  body.scale.set(1.12, 0.92, 1.0);
  body.position.y = 0.69;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const door = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.28, 3), MAT.tentDark);
  door.position.set(0, 0.64, 1.51);
  door.scale.set(1.0, 1.0, 0.08);
  group.add(door);

  return group;
}

// 6. Campfire with stone ring & glowing logs (Moodboard image 1)
export function createCampfire() {
  const group = new THREE.Group();
  const stoneGeo = new THREE.DodecahedronGeometry(0.24, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(stoneGeo, MAT.rockPurple);
    stone.position.set(Math.cos(a) * 0.78, 0.14, Math.sin(a) * 0.78);
    stone.scale.y = 0.65;
    group.add(stone);
  }
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.0, 5), MAT.wood);
    log.rotation.z = Math.PI / 2 - 0.35;
    log.rotation.y = (i / 3) * Math.PI * 2;
    log.position.y = 0.25;
    group.add(log);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.85, 5), MAT.fireGlow);
  flame.position.y = 0.52;
  flame.name = 'campfireFlame';
  group.add(flame);

  return group;
}

// 7. Wooden Fence segment (Moodboard image 2)
export function createWoodenFence(length = 4.2) {
  const group = new THREE.Group();
  const postGeo = new THREE.BoxGeometry(0.2, 1.35, 0.2);
  const leftPost = new THREE.Mesh(postGeo, MAT.wood);
  leftPost.position.set(-length * 0.45, 0.65, 0);
  leftPost.castShadow = true;
  group.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, MAT.wood);
  rightPost.position.set(length * 0.45, 0.65, 0);
  rightPost.castShadow = true;
  group.add(rightPost);

  const railGeo = new THREE.BoxGeometry(length, 0.15, 0.1);
  [0.42, 0.82, 1.15].forEach((y) => {
    const rail = new THREE.Mesh(railGeo, MAT.woodLight);
    rail.position.set(0, y, 0.08);
    rail.castShadow = true;
    group.add(rail);
  });

  return group;
}

// 8. Wooden Directional Signpost (Moodboard image 2)
export function createSignpost() {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.3, 5), MAT.wood);
  pole.position.y = 1.15;
  pole.castShadow = true;
  group.add(pole);

  const board1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.38, 0.1), MAT.woodLight);
  board1.position.set(0.22, 1.85, 0.1);
  board1.rotation.z = 0.05;
  board1.castShadow = true;
  group.add(board1);

  const board2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.34, 0.1), MAT.wood);
  board2.position.set(-0.18, 1.38, -0.1);
  board2.rotation.z = -0.06;
  board2.castShadow = true;
  group.add(board2);

  return group;
}

// 9. Tree Stump with cute mushrooms (Moodboard image 2)
export function createStump() {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 0.72, 7), MAT.trunk);
  base.position.y = 0.36;
  base.castShadow = true;
  group.add(base);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.06, 7), MAT.woodLight);
  top.position.y = 0.73;
  group.add(top);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.25, 5), MAT.mushroomStem);
  stem.position.set(0.62, 0.12, 0.25);
  group.add(stem);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 6), MAT.mushroomRed);
  cap.position.set(0.62, 0.28, 0.25);
  group.add(cap);

  return group;
}

// 10. 2035 Roadside Solar Reflector Bollard
export function createSolarBollard() {
  const group = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.05, 6), MAT.solarMetal);
  post.position.y = 0.52;
  post.castShadow = true;
  group.add(post);

  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 6), MAT.neonCyan);
  glow.position.y = 0.96;
  group.add(glow);

  return group;
}

// 11. 2035 Solar Relay Tower (used in Selin's encounter & Safe Outpost)
export function createSolarTower() {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 0.7, 6), MAT.solarMetal);
  base.position.y = 0.35;
  base.castShadow = true;
  group.add(base);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 4.2, 6), MAT.solarMetal);
  mast.position.y = 2.4;
  mast.castShadow = true;
  group.add(mast);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.6), MAT.solarPanel);
  panel.position.set(0, 4.3, 0);
  panel.rotation.x = 0.4;
  panel.castShadow = true;
  group.add(panel);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 12), MAT.neonCyan);
  ring.position.y = 3.2;
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  return group;
}

// 12. 2035 Downed Autonomous Cargo Drone
export function createCargoDrone() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 1.3), MAT.droneWhite);
  body.position.y = 0.6;
  body.rotation.z = 0.22;
  body.castShadow = true;
  group.add(body);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.24, 1.34), MAT.droneYellow);
  stripe.position.y = 0.6;
  stripe.rotation.z = 0.22;
  group.add(stripe);

  const armOffsets = [
    [-1.1, 0.9, -0.9],
    [1.1, 0.5, -0.9],
    [-1.1, 0.9, 0.9],
    [1.1, 0.5, 0.9],
  ];
  armOffsets.forEach(([ax, ay, az]) => {
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 8), MAT.solarMetal);
    rotor.position.set(ax, ay, az);
    group.add(rotor);
  });

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), MAT.neonAmber);
  beacon.position.set(0, 1.32, 0);
  group.add(beacon);

  return group;
}

// 13. Collectible Supply Crate (Battery / Scrap / Medkit)
export function createSupplyPickup(type) {
  const group = new THREE.Group();

  const colorMap = {
    battery: { box: 0x0ea5e9, glow: 0x38f2ff },
    scrap: { box: 0xf59e0b, glow: 0xfde047 },
    medkit: { box: 0x10b981, glow: 0x6ee7b7 },
    parts: { box: 0xb45309, glow: 0xfb923c },
  };
  const cfg = colorMap[type] || colorMap.battery;

  const crateMat = new THREE.MeshStandardMaterial({
    color: cfg.box,
    roughness: type === 'parts' ? 0.38 : 0.45,
    metalness: type === 'parts' ? 0.42 : 0.15,
    flatShading: true,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: cfg.glow,
    emissive: cfg.glow,
    emissiveIntensity: 1.3,
    roughness: 0.3,
    flatShading: true,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.95), crateMat);
  box.position.y = 0.68;
  box.castShadow = true;
  group.add(box);

  if (type === 'parts') {
    const gear = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.14, 6),
      MAT.solarMetal
    );
    gear.position.y = 1.12;
    group.add(gear);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat);
    core.position.y = 1.24;
    group.add(core);
  }

  const band = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 1.02), glowMat);
  band.position.y = 0.68;
  group.add(band);

  // Subtle holographic vertical beacon ring so player spots pickups naturally!
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.18, 16),
    new THREE.MeshBasicMaterial({
      color: cfg.glow,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.12;
  group.add(ring);

  return group;
}

// 14. Tahliye Tepesi (Safe Outpost Archway & Refuge Camp at Goal Z)
export function createSafeOutpost() {
  const group = new THREE.Group();

  // Twin archway pillars
  const pillarGeo = new THREE.BoxGeometry(2.2, 8.8, 2.4);
  const leftPillar = new THREE.Mesh(pillarGeo, MAT.solarMetal);
  leftPillar.position.set(-9.5, 4.4, 0);
  leftPillar.castShadow = true;
  group.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, MAT.solarMetal);
  rightPillar.position.set(9.5, 4.4, 0);
  rightPillar.castShadow = true;
  group.add(rightPillar);

  // Overhead gantry beam
  const beam = new THREE.Mesh(new THREE.BoxGeometry(22.2, 2.1, 2.8), MAT.droneWhite);
  beam.position.set(0, 8.6, 0);
  beam.castShadow = true;
  group.add(beam);

  const greenBanner = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.75, 2.95), MAT.neonGreen);
  greenBanner.position.set(0, 8.6, 0);
  group.add(greenBanner);

  // Solar wings on roof
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.18, 3.4), MAT.solarPanel);
  wingL.position.set(-5.2, 9.9, 0);
  wingL.rotation.x = 0.25;
  group.add(wingL);

  const wingR = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.18, 3.4), MAT.solarPanel);
  wingR.position.set(5.2, 9.9, 0);
  wingR.rotation.x = 0.25;
  group.add(wingR);

  // Glowing ground finish threshold strip
  const finishPad = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
  );
  finishPad.rotation.x = -Math.PI / 2;
  finishPad.position.set(0, 0.12, -3);
  group.add(finishPad);

  // Welcoming tents & solar towers behind the gate
  const t1 = createTent(false);
  t1.position.set(-10.5, 0, -14);
  t1.rotation.y = 0.6;
  group.add(t1);

  const t2 = createTent(true);
  t2.position.set(11.0, 0, -16);
  t2.rotation.y = -0.5;
  group.add(t2);

  const tower = createSolarTower();
  tower.position.set(13.5, 0, -6);
  group.add(tower);

  const fire = createCampfire();
  fire.position.set(-7.5, 0, -10);
  group.add(fire);

  return group;
}

// =========================================================================
// Realistic Survivor Hiding Shelters (Tree, Wooden Cabin, Rock Cave, Tower, Shed)
// =========================================================================

// 15. Big Climbable Shelter Oak Tree (survivor perched safely on thick branch fork!)
export function createHideoutTree() {
  const group = new THREE.Group();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.85, 5.2, 7), MAT.trunk);
  trunk.position.y = 2.6;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Thick horizontal climbing branch extending toward +Z (road-facing side after rotation)
  const perchBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.7, 6), MAT.trunk);
  perchBranch.rotation.x = Math.PI / 2 - 0.16;
  perchBranch.position.set(0, 3.35, 1.18);
  perchBranch.castShadow = true;
  group.add(perchBranch);

  // Counter branch on opposite side
  const sideBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2.3, 6), MAT.trunk);
  sideBranch.rotation.z = 0.85;
  sideBranch.position.set(-1.1, 3.8, -0.35);
  sideBranch.castShadow = true;
  group.add(sideBranch);

  // Lush high canopy above the perched survivor
  const crownMain = new THREE.Mesh(new THREE.IcosahedronGeometry(3.1, 1), MAT.broadLeaf);
  crownMain.position.set(-0.2, 6.4, -0.3);
  crownMain.scale.set(1.15, 0.82, 1.1);
  crownMain.castShadow = true;
  group.add(crownMain);

  const crownSide = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), MAT.broadLeafAlt);
  crownSide.position.set(1.5, 5.4, 0.8);
  crownSide.scale.set(1.05, 0.72, 1.0);
  crownSide.castShadow = true;
  group.add(crownSide);

  return group;
}

// 16. Barricaded Rustic Wooden Forest Cabin (with boarded windows, porch & chimney)
export function createWoodenCabin(withLogBarricade = false) {
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8b5a34, roughness: 0.9, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4b4340, roughness: 0.92, flatShading: true });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.95, flatShading: true });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    flatShading: true,
  });

  // Main cabin body (front porch faces +Z)
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.0, 4.4), wallMat);
  body.position.set(0, 1.5, -0.5);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Pitched A-frame cabin roof
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.55, 5.4, 3), roofMat);
  roof.rotateX(-Math.PI / 2);
  roof.scale.set(1.02, 0.72, 1.0);
  roof.position.set(0, 3.62, -0.2);
  roof.castShadow = true;
  group.add(roof);

  // Stone chimney (emits gentle rising smoke!)
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.2, 0.75), MAT.rockPurple);
  chimney.position.set(-1.55, 4.4, -1.2);
  chimney.castShadow = true;
  group.add(chimney);

  // Wooden front porch deck & support posts
  const porch = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.28, 1.8), MAT.woodLight);
  porch.position.set(0, 0.14, 2.25);
  porch.receiveShadow = true;
  group.add(porch);

  [-2.2, 2.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.75, 0.22), MAT.trunk);
    post.position.set(px, 1.5, 2.85);
    post.castShadow = true;
    group.add(post);
  });

  // Recessed dark doorway + half-open door
  const doorway = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.2, 0.24), interiorMat);
  doorway.position.set(0, 1.24, 1.66);
  group.add(doorway);

  const openDoor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.1, 0.12), MAT.woodLight);
  openDoor.position.set(-0.92, 1.22, 1.98);
  openDoor.rotation.y = -0.68;
  group.add(openDoor);

  // Boarded-up windows on front facade
  [-1.55, 1.55].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.12), lanternMat);
    win.position.set(wx, 1.75, 1.71);
    group.add(win);
    // Nailed wooden planks barricading the window
    const plank1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 0.16), MAT.woodLight);
    plank1.position.set(wx, 1.92, 1.78);
    plank1.rotation.z = 0.12;
    const plank2 = plank1.clone();
    plank2.position.y = 1.55;
    plank2.rotation.z = -0.14;
    group.add(plank1, plank2);
  });

  // Warm porch lantern
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), lanternMat);
  lantern.position.set(1.0, 2.32, 2.12);
  group.add(lantern);

  if (withLogBarricade) {
    // Stacked fallen logs fortifying the porch entrance!
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 3.6, 6), MAT.trunk);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.45 + i * 0.34, 3.15 + (i % 2) * 0.14);
      log.castShadow = true;
      group.add(log);
    }
  }

  return group;
}

// 17. Hillside Rocky Cave Grotto (survivors crouched inside cave mouth!)
export function createRockCave() {
  const group = new THREE.Group();

  const darkCavernMat = new THREE.MeshStandardMaterial({ color: 0x1a1820, roughness: 1.0, flatShading: true });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffc857,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    flatShading: true,
  });

  // Massive faceted cave mound framing a deep opening facing +Z
  const leftWall = createCliffBlock(2.8, 5.2, 5.4);
  leftWall.position.set(-2.55, -0.3, -0.4);
  leftWall.rotation.y = 0.18;
  group.add(leftWall);

  const rightWall = createCliffBlock(2.8, 5.0, 5.4);
  rightWall.position.set(2.55, -0.3, -0.4);
  rightWall.rotation.y = -0.16;
  group.add(rightWall);

  const backWall = createCliffBlock(6.2, 5.6, 2.6);
  backWall.position.set(0, -0.2, -3.2);
  group.add(backWall);

  const roofArch = createCliffBlock(7.2, 2.3, 5.6);
  roofArch.position.set(0, 3.45, -0.6);
  group.add(roofArch);

  // Deep shadow interior slab inside cave
  const shadowMouth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 3.6), darkCavernMat);
  shadowMouth.position.set(0, 1.6, -1.6);
  group.add(shadowMouth);

  // Accent boulders flanking cave entrance + warm camping lantern on floor
  const b1 = createBoulder(1.05, true);
  b1.position.set(-2.4, 0.35, 2.35);
  const b2 = createBoulder(0.9, false);
  b2.position.set(2.35, 0.3, 2.2);
  group.add(b1, b2);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 6), lanternMat);
  lantern.position.set(-0.95, 0.24, 1.25);
  group.add(lantern);

  return group;
}

// 18. Wooden Forest Fire Watchtower (elevated platform with stilts, ladder & railing)
export function createWatchtower() {
  const group = new THREE.Group();

  const postGeo = new THREE.BoxGeometry(0.26, 4.8, 0.26);
  [
    [-1.4, 2.4, -1.4],
    [1.4, 2.4, -1.4],
    [-1.4, 2.4, 1.4],
    [1.4, 2.4, 1.4],
  ].forEach(([px, py, pz]) => {
    const post = new THREE.Mesh(postGeo, MAT.trunk);
    post.position.set(px, py, pz);
    post.castShadow = true;
    group.add(post);
  });

  // Diagonal X-bracing
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.6, 0.14), MAT.wood);
  brace.position.set(0, 2.1, -1.35);
  brace.rotation.z = 0.56;
  const brace2 = brace.clone();
  brace2.rotation.z = -0.56;
  group.add(brace, brace2);

  // Elevated lookout floor platform (y = 4.2)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.28, 3.6), MAT.woodLight);
  deck.position.y = 4.2;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Wooden safety railing around deck
  const railH = 5.15;
  const rFront = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 0.14), MAT.wood);
  rFront.position.set(0, railH, 1.7);
  const rBack = rFront.clone();
  rBack.position.z = -1.7;
  const rLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 3.6), MAT.wood);
  rLeft.position.set(-1.7, railH, 0);
  const rRight = rLeft.clone();
  rRight.position.x = 1.7;
  group.add(rFront, rBack, rLeft, rRight);

  // Slanted shade canopy roof above lookout
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.22, 4.0), MAT.wood);
  roof.position.set(0, 6.75, 0);
  roof.rotation.x = -0.14;
  roof.castShadow = true;
  group.add(roof);

  // Canopy corner pillars
  [
    [-1.55, 5.5, -1.55],
    [1.55, 5.5, -1.55],
    [-1.55, 5.5, 1.55],
    [1.55, 5.5, 1.55],
  ].forEach(([px, py, pz]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.5, 0.16), MAT.trunk);
    p.position.set(px, py, pz);
    group.add(p);
  });

  // Wooden access ladder on front-right
  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 4.4, 0.1), MAT.woodLight);
  railL.position.set(0.65, 2.15, 1.85);
  railL.rotation.x = -0.15;
  const railR = railL.clone();
  railR.position.x = 1.3;
  group.add(railL, railR);
  for (let i = 0; i < 8; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.08), MAT.woodLight);
    rung.position.set(0.97, 0.55 + i * 0.48, 2.1 - i * 0.072);
    group.add(rung);
  }

  // Red signal cloth tied to front rail so player spots someone is up there!
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.55, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xd9433b, roughness: 0.8, flatShading: true })
  );
  cloth.position.set(-0.95, 4.88, 1.78);
  group.add(cloth);

  return group;
}

// 19. 2035 Grounded Solar Relay Maintenance Shed (barricaded metal utility hut)
export function createSolarShed() {
  const group = new THREE.Group();

  const shedMat = new THREE.MeshStandardMaterial({ color: 0x566470, roughness: 0.72, metalness: 0.25, flatShading: true });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x2f3840, roughness: 0.8, flatShading: true });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x8f6038, roughness: 0.88, flatShading: true });

  const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.8, 3.6), shedMat);
  body.position.set(0, 1.4, -0.4);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Slanted roof + practical solar array
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.24, 4.1), MAT.solarMetal);
  roof.position.set(0, 2.95, -0.4);
  roof.rotation.x = 0.14;
  roof.castShadow = true;
  group.add(roof);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 2.2), MAT.solarPanel);
  panel.position.set(0, 3.12, -0.4);
  panel.rotation.x = 0.14;
  group.add(panel);

  // Half-open maintenance doorway facing +Z
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.2), doorMat);
  door.position.set(0, 1.12, 1.38);
  group.add(door);

  // Barricade supply crates stacked beside door
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 0.9), crateMat);
  c1.position.set(-1.45, 0.45, 1.85);
  c1.rotation.y = 0.25;
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.9), crateMat);
  c2.position.set(1.45, 0.42, 1.9);
  c2.rotation.y = -0.2;
  c2.castShadow = true;
  group.add(c1, c2);

  // Modest amber service beacon on corner of roof (realistic utility light)
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 6), MAT.neonAmber);
  beacon.position.set(1.9, 3.25, 1.2);
  group.add(beacon);

  return group;
}

// 15. Fallen Forest Log partially encroaching onto the patika (Moodboard fallen timber!)
export function createFallenLog(length = 4.2, radius = 0.44) {
  const group = new THREE.Group();

  const mainLog = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.86, radius, length, 7),
    MAT.trunk
  );
  mainLog.rotation.z = Math.PI / 2;
  mainLog.position.y = radius * 0.72;
  mainLog.castShadow = true;
  mainLog.receiveShadow = true;
  group.add(mainLog);

  // Light wood cut-end caps
  const capGeo = new THREE.CylinderGeometry(radius * 0.8, radius * 0.8, 0.06, 7);
  const capL = new THREE.Mesh(capGeo, MAT.woodLight);
  capL.rotation.z = Math.PI / 2;
  capL.position.set(-length * 0.5, radius * 0.72, 0);
  const capR = new THREE.Mesh(capGeo, MAT.woodLight);
  capR.rotation.z = Math.PI / 2;
  capR.position.set(length * 0.5, radius * 0.72, 0);
  group.add(capL, capR);

  // Broken branch stub + tiny moss patch for visual readability
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.05, 5), MAT.trunk);
  stub.position.set(length * 0.16, radius * 1.35, 0.15);
  stub.rotation.set(0.25, 0, -0.58);
  stub.castShadow = true;
  group.add(stub);

  const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), MAT.rockGrassCap);
  moss.scale.set(1.5, 0.45, 0.9);
  moss.position.set(-length * 0.18, radius * 1.42, 0.04);
  group.add(moss);

  return group;
}

// 16. Flat Low-Poly Trail Stone (Moodboard stepping/gravel stones for rough rocky stretches)
export function createFlatTrailStone(radius = 0.7, purpleTint = false) {
  const geo = new THREE.CylinderGeometry(radius * 0.82, radius, 0.26, 6);
  const mesh = new THREE.Mesh(geo, purpleTint ? MAT.rockPurple : MAT.rockLight);
  mesh.position.y = 0.06;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// 17. Glossy Mud Puddle & Edge Reeds (visually telegraphs boggy mud pits on the patika!)
export function createMudPuddle(rx = 2.4, rz = 4.6) {
  const group = new THREE.Group();

  const puddleGeo = new THREE.CircleGeometry(1, 10);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddle = new THREE.Mesh(puddleGeo, MAT.mudWater);
  puddle.scale.set(rx, 1, rz);
  puddle.position.y = 0.08;
  puddle.receiveShadow = true;
  group.add(puddle);

  // Small mossy stones & reeds framing the puddle edge
  const reedGeo = new THREE.ConeGeometry(0.08, 0.65, 4);
  reedGeo.translate(0, 0.32, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const reed = new THREE.Mesh(reedGeo, MAT.reedGreen);
    reed.position.set(Math.cos(a) * rx * 0.92, 0.02, Math.sin(a) * rz * 0.85);
    reed.rotation.set((Math.sin(i * 2.1)) * 0.18, a, (Math.cos(i * 1.7)) * 0.18);
    group.add(reed);
  }

  return group;
}

// 18. Hurdacı Kaya's Fortified Roadside Barter Stall / Mobile Workshop Outpost
export function createTraderOutpost() {
  const group = new THREE.Group();

  const tarpA = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.82, flatShading: true, side: THREE.DoubleSide });
  const tarpB = new THREE.MeshStandardMaterial({ color: 0x1d706b, roughness: 0.82, flatShading: true, side: THREE.DoubleSide });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.88, flatShading: true });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.92, flatShading: true });
  const redFlagMat = new THREE.MeshStandardMaterial({ color: 0xd64c3b, roughness: 0.75, flatShading: true });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 4.2), MAT.woodLight);
  deck.position.set(0, 0.12, -0.2);
  deck.receiveShadow = true;
  group.add(deck);

  const postGeo = new THREE.BoxGeometry(0.24, 3.25, 0.24);
  [
    [-2.45, 1.65, -1.9],
    [2.45, 1.65, -1.9],
    [-2.45, 1.82, 1.55],
    [2.45, 1.82, 1.55],
  ].forEach(([px, py, pz]) => {
    const post = new THREE.Mesh(postGeo, MAT.trunk);
    post.position.set(px, py, pz);
    post.castShadow = true;
    group.add(post);
  });

  // Striped ochre & teal slanted canvas awning
  for (let i = 0; i < 5; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 4.35), i % 2 === 0 ? tarpA : tarpB);
    strip.position.set(-2.32 + i * 1.16, 3.38, -0.15);
    strip.rotation.x = -0.13;
    strip.castShadow = true;
    group.add(strip);
  }

  // Front wooden barter counter (facing +Z toward the valley road!)
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.02, 0.88), benchMat);
  counter.position.set(0, 0.72, 1.25);
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.12, 1.04), MAT.woodLight);
  counterTop.position.set(0, 1.26, 1.25);
  counterTop.castShadow = true;
  group.add(counterTop);

  // Salvage parts & lanterns on counter
  const partCrate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.5), MAT.solarMetal);
  partCrate.position.set(-1.1, 1.52, 1.22);
  partCrate.rotation.y = 0.2;
  const batteryProp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), MAT.neonCyan);
  batteryProp.position.set(1.15, 1.53, 1.22);
  const lanternL = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), MAT.neonAmber);
  lanternL.position.set(-1.72, 2.72, 1.55);
  const lanternR = lanternL.clone();
  lanternR.position.x = 1.72;
  group.add(partCrate, batteryProp, lanternL, lanternR);

  // Back supply crates & stacked monster tires
  const backCrateL = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.1, 1.05), benchMat);
  backCrateL.position.set(-1.75, 0.78, -1.25);
  backCrateL.castShadow = true;
  const backCrateR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.0), MAT.solarMetal);
  backCrateR.position.set(1.78, 0.92, -1.25);
  backCrateR.castShadow = true;
  group.add(backCrateL, backCrateR);

  for (let t = 0; t < 3; t++) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.2, 6, 10), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(-3.1, 0.22 + t * 0.36, 0.45);
    tire.castShadow = true;
    group.add(tire);
  }

  // Tall glowing amber beacon mast + pennant flag
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 6), MAT.solarMetal);
  mast.position.set(2.55, 2.7, 1.55);
  mast.castShadow = true;
  const beaconOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), MAT.neonAmber);
  beaconOrb.position.set(2.55, 5.55, 1.55);
  const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 3), redFlagMat);
  pennant.rotation.z = -Math.PI / 2;
  pennant.position.set(3.15, 4.9, 1.55);
  group.add(mast, beaconOrb, pennant);

  const fire = createCampfire();
  fire.position.set(3.55, 0, 0.2);
  group.add(fire);

  return { group, beaconOrb, flame: fire.getObjectByName('campfireFlame') };
}
