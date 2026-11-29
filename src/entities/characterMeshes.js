import * as THREE from 'three';

/**
 * Stilize Düşük Poligonlu (Low-Poly) Karakter Geometri Kitaplığı
 *
 * Kübik / Minecraft benzeri kutu vücutlar yerine konik gövdeler, yuvarlatılmış kafatasları,
 * eklemli omuz-kalça uzuvları, çizmeler, şapka siperlikleri ve sınıf bazlı organik
 * siluetler oluşturur.
 */

// Yumuşak çok yüzeyli organik kafa geometrisi oluşturur (kutu değil, hafif çene ve alın hatlı)
function createSculptedHeadGeo(radius = 0.24, stretchY = 1.1, stretchZ = 1.0, deformSeed = 0) {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Alt çeneyi hafifçe daralt, yanakları hafif belirginleştir
    if (y < 0) {
      const jawTaper = 1.0 + y * 0.45;
      x *= Math.max(0.72, jawTaper);
      z *= Math.max(0.78, jawTaper);
    }
    if (deformSeed > 0) {
      const n = 1 + Math.sin(x * 11 + y * 7 + deformSeed) * 0.055;
      x *= n;
      z *= n;
    }
    pos.setXYZ(i, x * 0.94, y * stretchY, z * stretchZ);
  }
  geo.computeVertexNormals();
  return geo;
}

const SHARED_GEO = {
  humanHead: createSculptedHeadGeo(0.245, 1.12, 1.02, 0),
  zombieHead: createSculptedHeadGeo(0.26, 1.14, 1.04, 1.7),
  eyeBall: new THREE.IcosahedronGeometry(0.052, 1),
  pupil: new THREE.IcosahedronGeometry(0.028, 0),
  nose: new THREE.ConeGeometry(0.042, 0.1, 4),
  shoulderJoint: new THREE.IcosahedronGeometry(0.095, 0),
  hand: new THREE.DodecahedronGeometry(0.078, 0),
  // Gövdeler (küp yerine omuzdan bele daralan konik düşük poligon)
  torsoJacket: new THREE.CylinderGeometry(0.29, 0.22, 0.56, 8),
  torsoBelt: new THREE.CylinderGeometry(0.235, 0.245, 0.1, 8),
  collar: new THREE.TorusGeometry(0.17, 0.055, 5, 10),
  // Eklemli uzuvlar (orijin üst eklemde: y = 0'dan aşağı uzanır)
  upperArm: (() => {
    const g = new THREE.CylinderGeometry(0.088, 0.072, 0.46, 7);
    g.translate(0, -0.23, 0);
    return g;
  })(),
  legThigh: (() => {
    const g = new THREE.CylinderGeometry(0.112, 0.086, 0.44, 7);
    g.translate(0, -0.22, 0);
    return g;
  })(),
  bootShaft: (() => {
    const g = new THREE.CylinderGeometry(0.09, 0.105, 0.22, 7);
    g.translate(0, -0.53, 0);
    return g;
  })(),
  bootToe: new THREE.CylinderGeometry(0.085, 0.1, 0.18, 6),
  // Zombi uzuvları (biraz daha kemikli ve pençeli)
  zombieArm: (() => {
    const g = new THREE.CylinderGeometry(0.085, 0.062, 0.5, 6);
    g.translate(0, -0.25, 0);
    return g;
  })(),
  zombieLeg: (() => {
    const g = new THREE.CylinderGeometry(0.108, 0.078, 0.48, 7);
    g.translate(0, -0.24, 0);
    return g;
  })(),
  zombieFoot: (() => {
    const g = new THREE.CylinderGeometry(0.085, 0.105, 0.16, 6);
    g.translate(0, -0.54, 0);
    return g;
  })(),
  stunStar: new THREE.OctahedronGeometry(0.12, 0),
};

const MAT_EYE_DARK = new THREE.MeshBasicMaterial({ color: 0x111827 });
const MAT_EYE_WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff });
const MAT_PUPIL = new THREE.MeshBasicMaterial({ color: 0x0f172a });
const MAT_MOUTH = new THREE.MeshBasicMaterial({ color: 0x1e293b });
const MAT_STUN_STAR = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
const MAT_BOOT = new THREE.MeshStandardMaterial({ color: 0x26211d, roughness: 0.9, flatShading: true });
const MAT_BELT = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, flatShading: true });

// Şapka / Kasket / Bere / Kask oluşturucu (yüzün yönü `forwardSign`: -1 = -Z, +1 = +Z)
function createStylizedCap(capMat, forwardSign = -1, style = 'cap') {
  const capGroup = new THREE.Group();
  if (style === 'beanie') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.255, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.58), capMat);
    dome.position.y = 0.08;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.048, 5, 10), capMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.1;
    const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), capMat);
    pom.position.y = 0.34;
    capGroup.add(dome, rim, pom);
  } else if (style === 'ranger') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.2, 8), capMat);
    crown.position.y = 0.24;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.04, 10), capMat);
    brim.position.y = 0.15;
    capGroup.add(crown, brim);
  } else {
    // Spor keşif şapkası (kavisli siperlik)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.255, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
    dome.position.y = 0.1;
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.04, 8, 1, false, -Math.PI * 0.42, Math.PI * 0.84), capMat);
    visor.position.set(0, 0.11, forwardSign * 0.14);
    visor.rotation.y = forwardSign < 0 ? Math.PI : 0;
    visor.rotation.x = forwardSign * -0.14;
    capGroup.add(dome, visor);
  }
  return capGroup;
}

/**
 * Stilize düşük poligonlu Oyuncu Karakteri (yerel -Z ileri bakar)
 */
export function createPlayerMeshParts() {
  const group = new THREE.Group();

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0xe84a43, roughness: 0.72, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7c59f, roughness: 0.78, flatShading: true });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.88, flatShading: true });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.75, flatShading: true });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, flatShading: true });
  const packLightMat = new THREE.MeshStandardMaterial({
    color: 0x38f2ff,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.4,
    flatShading: true,
  });

  // Kalçadan eklemli bacaklar ve botlar
  const makeLeg = (x) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.62, 0);
    const thigh = new THREE.Mesh(SHARED_GEO.legThigh, pantsMat);
    thigh.castShadow = true;
    const boot = new THREE.Mesh(SHARED_GEO.bootShaft, MAT_BOOT);
    boot.castShadow = true;
    const toe = new THREE.Mesh(SHARED_GEO.bootToe, MAT_BOOT);
    toe.rotation.x = Math.PI / 2;
    toe.scale.set(0.9, 1.0, 0.65);
    toe.position.set(0, -0.57, -0.07);
    leg.add(thigh, boot, toe);
    return leg;
  };
  const legL = makeLeg(-0.14);
  const legR = makeLeg(0.14);
  group.add(legL, legR);

  // Konik ceket gövdesi + kemer + yaka + yuvarlatılmış keşif sırt çantası
  const torso = new THREE.Group();
  torso.position.y = 0.94;

  const chest = new THREE.Mesh(SHARED_GEO.torsoJacket, jacketMat);
  chest.scale.set(1.12, 1.0, 0.74);
  chest.castShadow = true;

  const belt = new THREE.Mesh(SHARED_GEO.torsoBelt, MAT_BELT);
  belt.scale.set(1.12, 1.0, 0.78);
  belt.position.y = -0.24;

  const collar = new THREE.Mesh(SHARED_GEO.collar, capMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.28;

  // Sırt çantası (silindirik gövde + üst uyku tulumu rulosu + parlayan enerji çekirdeği)
  const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.44, 7), packMat);
  pack.scale.set(1.25, 1.0, 0.78);
  pack.position.set(0, 0.04, 0.25);
  pack.castShadow = true;

  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.4, 7), capMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.28, 0.25);

  const packLight = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 6), packLightMat);
  packLight.rotation.z = Math.PI / 2;
  packLight.position.set(0, 0.08, 0.38);

  torso.add(chest, belt, collar, pack, bedroll, packLight);
  group.add(torso);

  // Omuz eklemli kollar ve eller
  const makeArm = (x) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.18, 0);
    const shoulder = new THREE.Mesh(SHARED_GEO.shoulderJoint, jacketMat);
    const sleeve = new THREE.Mesh(SHARED_GEO.upperArm, jacketMat);
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(SHARED_GEO.hand, skinMat);
    hand.position.y = -0.49;
    arm.add(shoulder, sleeve, hand);
    return arm;
  };
  const armL = makeArm(-0.37);
  const armR = makeArm(0.37);
  group.add(armL, armR);

  // Organik düşük poligonlu kafa, burun, gözler ve keşif şapkası
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.48;

  const skull = new THREE.Mesh(SHARED_GEO.humanHead, skinMat);
  skull.castShadow = true;

  const nose = new THREE.Mesh(SHARED_GEO.nose, skinMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.0, -0.25);

  const eyeL = new THREE.Mesh(SHARED_GEO.eyeBall, MAT_EYE_WHITE);
  eyeL.position.set(-0.095, 0.04, -0.21);
  const pupL = new THREE.Mesh(SHARED_GEO.pupil, MAT_PUPIL);
  pupL.position.set(-0.095, 0.04, -0.245);

  const eyeR = new THREE.Mesh(SHARED_GEO.eyeBall, MAT_EYE_WHITE);
  eyeR.position.set(0.095, 0.04, -0.21);
  const pupR = new THREE.Mesh(SHARED_GEO.pupil, MAT_PUPIL);
  pupR.position.set(0.095, 0.04, -0.245);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.248, 8, 4, 0, Math.PI * 2, 0.4, 1.2), hairMat);
  hairBack.position.set(0, 0.02, 0.02);

  const cap = createStylizedCap(capMat, -1, 'cap');
  headGroup.add(skull, nose, eyeL, pupL, eyeR, pupR, hairBack, cap);
  group.add(headGroup);

  return { group, legL, legR, armL, armR, torso, headGroup, jacketMat, packLightMat };
}

/**
 * Stilize düşük poligonlu Kurtulan NPC modeli (yerel +Z ileri bakar)
 */
export function createSurvivorMeshParts(coatColor, hatColor, scale = 1, pose = 'peek') {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.72, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7c59f, roughness: 0.8, flatShading: true });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.75, flatShading: true });

  const makeLeg = (x) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.6, 0);
    const thigh = new THREE.Mesh(SHARED_GEO.legThigh, pantsMat);
    const boot = new THREE.Mesh(SHARED_GEO.bootShaft, MAT_BOOT);
    leg.add(thigh, boot);
    return leg;
  };
  const legL = makeLeg(-0.13);
  const legR = makeLeg(0.13);

  if (pose === 'tree_sit') {
    legL.rotation.x = -1.35;
    legL.position.set(-0.13, 0.56, 0.08);
    legR.rotation.x = -1.35;
    legR.position.set(0.13, 0.56, 0.08);
  } else if (pose === 'crouch') {
    legL.scale.y = 0.68;
    legL.position.y = 0.44;
    legR.scale.y = 0.68;
    legR.position.y = 0.44;
  }

  const torsoY = pose === 'crouch' ? 0.74 : 0.92;
  const torso = new THREE.Mesh(SHARED_GEO.torsoJacket, coatMat);
  torso.scale.set(1.06, 1.0, 0.72);
  torso.position.y = torsoY;
  torso.castShadow = true;

  const collar = new THREE.Mesh(SHARED_GEO.collar, hatMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = torsoY + 0.27;

  const armL = new THREE.Group();
  armL.position.set(-0.34, torsoY + 0.22, 0);
  armL.add(
    new THREE.Mesh(SHARED_GEO.shoulderJoint, coatMat),
    new THREE.Mesh(SHARED_GEO.upperArm, coatMat)
  );
  const handL = new THREE.Mesh(SHARED_GEO.hand, skinMat);
  handL.position.y = -0.48;
  armL.add(handL);
  armL.rotation.z = pose === 'tree_sit' ? -0.35 : -0.25;

  // Yardım çağıran el sallayan sağ kol (+2.55 rad omuzdan yukarı kalkar)
  const armR = new THREE.Group();
  armR.position.set(0.34, torsoY + 0.22, 0);
  armR.add(
    new THREE.Mesh(SHARED_GEO.shoulderJoint, coatMat),
    new THREE.Mesh(SHARED_GEO.upperArm, coatMat)
  );
  const handR = new THREE.Mesh(SHARED_GEO.hand, skinMat);
  handR.position.y = -0.48;
  armR.add(handR);
  armR.rotation.z = 2.55;

  const headGroup = new THREE.Group();
  headGroup.position.y = torsoY + 0.52;
  const skull = new THREE.Mesh(SHARED_GEO.humanHead, skinMat);
  skull.scale.setScalar(0.95);
  skull.castShadow = true;

  const nose = new THREE.Mesh(SHARED_GEO.nose, skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0, 0.24);

  const eyeL = new THREE.Mesh(SHARED_GEO.eyeBall, MAT_EYE_DARK);
  eyeL.scale.setScalar(0.82);
  eyeL.position.set(-0.085, 0.04, 0.21);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.085;

  const hat = createStylizedCap(hatMat, 1, pose === 'crouch' ? 'beanie' : 'ranger');
  headGroup.add(skull, nose, eyeL, eyeR, hat);

  group.add(legL, legR, torso, collar, armL, armR, headGroup);
  group.scale.setScalar(scale);
  return { group, armL, armR };
}

/**
 * Kulübe Bilim İnsanı (Dr. Selin Demir) NPC modeli (yerel +Z ileri bakar)
 */
export function createScientistMeshParts() {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72, flatShading: true });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.78, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7c59f, roughness: 0.78, flatShading: true });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.88, flatShading: true });
  const glassesFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.4, flatShading: true });
  const glassesLensMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    flatShading: true,
  });

  const makeLeg = (x) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.6, 0);
    const thigh = new THREE.Mesh(SHARED_GEO.legThigh, pantsMat);
    thigh.castShadow = true;
    const boot = new THREE.Mesh(SHARED_GEO.bootShaft, MAT_BOOT);
    boot.castShadow = true;
    leg.add(thigh, boot);
    return leg;
  };
  const legL = makeLeg(-0.13);
  const legR = makeLeg(0.13);
  group.add(legL, legR);

  const torso = new THREE.Group();
  torso.position.y = 0.94;
  // White lab coat torso + inner teal sweater + lower lab coat skirt
  const chest = new THREE.Mesh(SHARED_GEO.torsoJacket, coatMat);
  chest.scale.set(1.06, 1.0, 0.74);
  chest.castShadow = true;
  const sweater = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.08), shirtMat);
  sweater.position.set(0, 0.04, 0.16);
  const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.34, 8), coatMat);
  coatSkirt.scale.set(1.06, 1.0, 0.74);
  coatSkirt.position.y = -0.34;
  coatSkirt.castShadow = true;
  const belt = new THREE.Mesh(SHARED_GEO.torsoBelt, MAT_BELT);
  belt.scale.set(1.08, 0.9, 0.76);
  belt.position.y = -0.2;
  const collar = new THREE.Mesh(SHARED_GEO.collar, coatMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.27;
  // ID card badge on lapel
  const idCard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.03), glassesLensMat);
  idCard.position.set(0.14, 0.1, 0.2);

  torso.add(chest, sweater, coatSkirt, belt, collar, idCard);
  group.add(torso);

  const makeArm = (x) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.18, 0);
    const shoulder = new THREE.Mesh(SHARED_GEO.shoulderJoint, coatMat);
    const sleeve = new THREE.Mesh(SHARED_GEO.upperArm, coatMat);
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(SHARED_GEO.hand, skinMat);
    hand.position.y = -0.49;
    arm.add(shoulder, sleeve, hand);
    return arm;
  };
  const armL = makeArm(-0.34);
  const armR = makeArm(0.34);
  armL.rotation.x = -0.65;
  armL.rotation.z = -0.14;
  armR.rotation.x = -0.35;
  armR.rotation.z = 0.18;

  // Clipboard / research tablet in left hand
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.34), glassesFrameMat);
  tablet.position.set(0.05, -0.51, 0.12);
  const tabletScreen = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.26), glassesLensMat);
  tabletScreen.position.set(0.05, -0.505, 0.12);
  armL.add(tablet, tabletScreen);
  group.add(armL, armR);

  const headGroup = new THREE.Group();
  headGroup.position.y = 1.48;
  const skull = new THREE.Mesh(SHARED_GEO.humanHead, skinMat);
  skull.scale.setScalar(0.95);
  skull.castShadow = true;
  const nose = new THREE.Mesh(SHARED_GEO.nose, skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0, 0.24);
  const eyeL = new THREE.Mesh(SHARED_GEO.eyeBall, MAT_EYE_DARK);
  eyeL.scale.setScalar(0.8);
  eyeL.position.set(-0.085, 0.04, 0.205);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.085;

  // Stylized scientific eyeglasses + swept hair bun
  const lensGeo = new THREE.BoxGeometry(0.11, 0.075, 0.03);
  const glassL = new THREE.Mesh(lensGeo, glassesLensMat);
  glassL.position.set(-0.088, 0.045, 0.242);
  const glassR = new THREE.Mesh(lensGeo, glassesLensMat);
  glassR.position.set(0.088, 0.045, 0.242);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.025), glassesFrameMat);
  bridge.position.set(0, 0.05, 0.245);

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.245, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hairCrown.position.set(0, 0.04, -0.02);
  const hairBun = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), hairMat);
  hairBun.position.set(0, 0.11, -0.25);

  headGroup.add(skull, nose, eyeL, eyeR, glassL, glassR, bridge, hairCrown, hairBun);
  group.add(headGroup);

  return { group, torso, armL, armR, headGroup };
}

/**
 * Stilize düşük poligonlu köpek (Pamuk) — yuvarlatılmış gövde, konik burun ve sarkık kulaklar
 */
export function createStylizedDogMesh() {
  const dog = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf8f1e5, roughness: 0.85, flatShading: true });
  const earMat = new THREE.MeshStandardMaterial({ color: 0xc59467, roughness: 0.85, flatShading: true });
  const noseMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.66, 8), furMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.42;
  body.castShadow = true;

  const chest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.21, 1), furMat);
  chest.position.set(0, 0.43, 0.24);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.64, 0.38);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 1), furMat);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 6), furMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.04, 0.18);
  const noseTip = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), noseMat);
  noseTip.position.set(0, -0.03, 0.29);

  const earGeo = new THREE.ConeGeometry(0.075, 0.22, 5);
  const earL = new THREE.Mesh(earGeo, earMat);
  earL.position.set(-0.16, 0.02, 0.0);
  earL.rotation.z = 0.45;
  const earR = earL.clone();
  earR.position.x = 0.16;
  earR.rotation.z = -0.45;
  headGroup.add(skull, snout, noseTip, earL, earR);

  const pawGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.34, 6);
  [
    [-0.12, 0.17, 0.22],
    [0.12, 0.17, 0.22],
    [-0.12, 0.17, -0.22],
    [0.12, 0.17, -0.22],
  ].forEach(([px, py, pz]) => {
    const paw = new THREE.Mesh(pawGeo, furMat);
    paw.position.set(px, py, pz);
    dog.add(paw);
  });

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.3, 5), furMat);
  tail.position.set(0, 0.58, -0.36);
  tail.rotation.x = -0.65;

  dog.add(body, chest, headGroup, tail);
  return { dog, tail };
}

/**
 * Araç kabinindeki sürücü ve kasadaki yolcular için stilize düşük poligonlu figürler
 */
export function createVehicleDriverHead() {
  const driverHead = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf6c59f, flatShading: true });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, flatShading: true });
  const skull = new THREE.Mesh(SHARED_GEO.humanHead, skinMat);
  skull.scale.setScalar(0.84);
  skull.position.y = 0.2;
  const cap = createStylizedCap(capMat, -1, 'cap');
  cap.scale.setScalar(0.85);
  cap.position.y = 0.2;
  driverHead.add(skull, cap);
  return driverHead;
}

export function createVehiclePassengerFigure(coatColor, hatColor) {
  const pGroup = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c49c, flatShading: true });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, flatShading: true });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.44, 8), coatMat);
  torso.scale.set(1.1, 1.0, 0.78);
  torso.position.y = 0.22;

  const head = new THREE.Mesh(SHARED_GEO.humanHead, skinMat);
  head.scale.setScalar(0.8);
  head.position.y = 0.62;

  const hat = createStylizedCap(hatMat, -1, 'beanie');
  hat.scale.setScalar(0.8);
  hat.position.y = 0.62;

  pGroup.add(torso, head, hat);
  return pGroup;
}

/**
 * Stilize Düşük Poligonlu Zombi Modelleri (Crawler, Howler, Behemoth ve Vadi Varyantları)
 * Yerel -Z ileri bakar; tüm uzuvlar omuz/kalça ekleminden döner.
 */
export function createZombieMeshParts(variant, standPivotY = 0.9) {
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.position.y = standPivotY;
  group.add(pivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: variant.skin, roughness: 0.76, flatShading: true });
  const shirtMat = new THREE.MeshStandardMaterial({ color: variant.shirt, roughness: 0.82, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: variant.pants, roughness: 0.86, flatShading: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: variant.eye });

  const makeZombieLeg = (x) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.62 - standPivotY, 0);
    const thigh = new THREE.Mesh(SHARED_GEO.zombieLeg, pantsMat);
    thigh.castShadow = true;
    const foot = new THREE.Mesh(SHARED_GEO.zombieFoot, MAT_BOOT);
    foot.castShadow = true;
    leg.add(thigh, foot);
    return leg;
  };
  const legL = makeZombieLeg(-0.14);
  const legR = makeZombieLeg(0.14);

  const torso = new THREE.Mesh(SHARED_GEO.torsoJacket, shirtMat);
  torso.scale.set(1.08, 1.04, 0.74);
  torso.position.y = 0.94 - standPivotY;
  torso.castShadow = true;

  const makeZombieArm = (x) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.2 - standPivotY, -0.02);
    arm.rotation.x = Math.PI * 0.44;
    const shoulder = new THREE.Mesh(SHARED_GEO.shoulderJoint, shirtMat);
    const limb = new THREE.Mesh(SHARED_GEO.zombieArm, skinMat);
    limb.castShadow = true;
    const claw = new THREE.Mesh(SHARED_GEO.hand, skinMat);
    claw.position.y = -0.52;
    claw.scale.set(0.95, 1.25, 0.95);
    arm.add(shoulder, limb, claw);
    return arm;
  };
  const armL = makeZombieArm(-0.36);
  const armR = makeZombieArm(0.36);

  const head = new THREE.Group();
  head.position.set(0, 1.54 - standPivotY, -0.04);
  const skull = new THREE.Mesh(SHARED_GEO.zombieHead, skinMat);
  skull.castShadow = true;

  // Belirgin kaş çıkıntısı ve açık çene
  const brow = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 6), skinMat);
  brow.scale.set(1.0, 1.0, 0.6);
  brow.position.set(0, 0.11, -0.17);

  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.14, 6), skinMat);
  jaw.position.set(0, -0.2, -0.06);

  const eyeL = new THREE.Mesh(SHARED_GEO.eyeBall, eyeMat);
  eyeL.position.set(-0.1, 0.05, -0.22);
  const eyeR = new THREE.Mesh(SHARED_GEO.eyeBall, eyeMat);
  eyeR.position.set(0.11, 0.04, -0.22);
  eyeR.scale.setScalar(1.15);

  const pupL = new THREE.Mesh(SHARED_GEO.pupil, MAT_PUPIL);
  pupL.position.set(-0.1, 0.05, -0.258);
  const pupR = new THREE.Mesh(SHARED_GEO.pupil, MAT_PUPIL);
  pupR.position.set(0.11, 0.04, -0.262);

  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.11, 6), MAT_MOUTH);
  mouth.rotation.x = Math.PI / 2;
  mouth.position.set(0, -0.14, -0.21);

  head.add(skull, brow, jaw, eyeL, eyeR, pupL, pupR, mouth);

  const stunStars = new THREE.Group();
  stunStars.position.set(0, 0.56, 0);
  for (let s = 0; s < 3; s++) {
    const a = (s / 3) * Math.PI * 2;
    const star = new THREE.Mesh(SHARED_GEO.stunStar, MAT_STUN_STAR);
    star.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
    stunStars.add(star);
  }
  stunStars.visible = false;
  head.add(stunStars);

  let throatMat = null;

  if (variant.accessory === 'hunch') {
    // Crawler: Belirgin kambur sırt tümseği & pençeli uzun kollar
    const hump = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.3, 1),
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.85, flatShading: true })
    );
    hump.position.set(0, 1.15 - standPivotY, 0.16);
    hump.scale.set(1.08, 0.88, 1.12);
    pivot.add(hump);
  } else if (variant.accessory === 'howler_throat') {
    // Howler: Uzun zayıf gövde, parlayan organik ses kesesi ve geniş çığlık ağzı
    throatMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 1.1,
      flatShading: true,
    });
    const sac = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), throatMat);
    sac.position.set(0, 1.24 - standPivotY, -0.16);
    sac.scale.set(1.08, 0.86, 0.96);
    pivot.add(sac);

    torso.scale.set(0.84, 1.18, 0.68);
    head.position.y = 1.7 - standPivotY;
    mouth.scale.set(1.45, 1.0, 1.75);
  } else if (variant.accessory === 'behemoth_armor') {
    // Behemoth: Geniş kaslı mutant gövde, kubbe omuzluk zırhları ve boynuzlu kafatası
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.6, flatShading: true });
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, flatShading: true });

    torso.scale.set(1.45, 1.15, 1.1);
    armL.position.x = -0.49;
    armL.scale.set(1.32, 1.12, 1.32);
    armR.position.x = 0.49;
    armR.scale.set(1.32, 1.12, 1.32);

    const pauldronGeo = new THREE.SphereGeometry(0.24, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const padL = new THREE.Mesh(pauldronGeo, armorMat);
    padL.position.set(-0.49, 1.26 - standPivotY, 0);
    padL.rotation.z = 0.35;
    const padR = new THREE.Mesh(pauldronGeo, armorMat);
    padR.position.set(0.49, 1.26 - standPivotY, 0);
    padR.rotation.z = -0.35;

    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.29, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), armorMat);
    crest.position.y = 0.14;
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 5), spikeMat);
    hornL.position.set(-0.22, 0.36, -0.05);
    hornL.rotation.z = 0.32;
    const hornR = hornL.clone();
    hornR.position.x = 0.22;
    hornR.rotation.z = -0.32;

    pivot.add(padL, padR);
    head.add(crest, hornL, hornR);
  } else if (variant.accessory === 'hardhat') {
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xf97316, flatShading: true });
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
    hat.position.y = 0.12;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.04, 8), hatMat);
    brim.position.y = 0.12;
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.07, 6),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.24, -0.26);
    head.add(hat, brim, lamp);
  } else if (variant.accessory === 'glasses_tie') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true });
    const ringGeo = new THREE.TorusGeometry(0.075, 0.018, 4, 8);
    const gL = new THREE.Mesh(ringGeo, frameMat);
    gL.position.set(-0.1, 0.05, -0.26);
    const gR = gL.clone();
    gR.position.x = 0.11;
    head.add(gL, gR);
    const tie = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.42, 4),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, flatShading: true })
    );
    tie.rotation.z = Math.PI;
    tie.position.set(0, 0.94 - standPivotY, -0.22);
    pivot.add(tie);
  } else if (variant.accessory === 'helmet') {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.65),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, flatShading: true })
    );
    helm.position.y = 0.1;
    head.add(helm);
  } else if (variant.accessory === 'cap') {
    const cap = createStylizedCap(new THREE.MeshStandardMaterial({ color: 0x334155, flatShading: true }), -1, 'cap');
    head.add(cap);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.265, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true })
    );
    hair.position.y = 0.12;
    head.add(hair);
  }

  pivot.add(legL, legR, torso, armL, armR, head);
  group.scale.setScalar(variant.scale);

  return { group, pivot, legL, legR, armL, armR, head, stunStars, skinMat, shirtMat, throatMat };
}
