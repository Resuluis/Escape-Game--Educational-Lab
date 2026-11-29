import * as THREE from 'three';
import { VEHICLE, WORLD } from '../config.js';
import {
  getRoadCenterX,
  getRoadYaw,
  getTerrainHeight,
  getTerrainNormal,
  getSurfaceInfo,
} from '../world/terrain.js';

export const VEHICLE_HALF_W = 1.18;
export const VEHICLE_HALF_L = 2.68;

// Exact 2D Oriented Bounding Box vs Circle test in XZ plane (used by zombies & on-foot player)
export function testCircleVsVehicleOBB(cx, cz, radius, vehiclePos, vehicleYaw, pad = 0) {
  const dx = cx - vehiclePos.x;
  const dz = cz - vehiclePos.z;
  // Vehicle local axes: local +X = right, local -Z = forward
  const cos = Math.cos(vehicleYaw);
  const sin = Math.sin(vehicleYaw);
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;

  const hw = VEHICLE_HALF_W + pad;
  const hl = VEHICLE_HALF_L + pad;

  const clampedX = THREE.MathUtils.clamp(localX, -hw, hw);
  const clampedZ = THREE.MathUtils.clamp(localZ, -hl, hl);
  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) return null;

  let lnx = 0;
  let lnz = 0;
  let penetration = 0;

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    lnx = diffX / dist;
    lnz = diffZ / dist;
    penetration = radius - dist;
  } else {
    // Circle center is inside OBB — eject out along nearest face
    const penX = hw - Math.abs(localX);
    const penZ = hl - Math.abs(localZ);
    if (penX < penZ) {
      lnx = localX >= 0 ? 1 : -1;
      penetration = penX + radius;
    } else {
      lnz = localZ >= 0 ? 1 : -1;
      penetration = penZ + radius;
    }
  }

  // Rotate local normal back to world XZ
  const nx = lnx * cos + lnz * sin;
  const nz = -lnx * sin + lnz * cos;

  return { nx, nz, penetration, localX, localZ };
}

// Grounded 2035 American Crew-Cab Electric Pickup (Rivian / F-150 Lightning inspired, low-poly cartoon)
export class EscapeVehicle {
  constructor(scene, env = null) {
    this.scene = scene;
    this.env = env; // Optional environment override for Workshop/Lab proving grounds
    this.group = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);

    const startZ = env && env.startZ !== undefined ? env.startZ : WORLD.START_Z;
    const startX = env && env.startX !== undefined ? env.startX : this._getRoadCenterX(startZ);
    const startYaw = env && env.startYaw !== undefined ? env.startYaw : getRoadYaw(startZ);
    this.position = new THREE.Vector3(startX, this._getTerrainHeight(startX, startZ), startZ);
    this.velocity = new THREE.Vector3();
    this.yaw = startYaw;
    this.speed = 0;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.currentSurface = 'trail';
    this.lastSurfaceInfo = { surface: 'trail', speedMult: 1, dragMult: 1, gripMult: 1, bumpiness: 0.22 };

    this.battery = VEHICLE.MAX_BATTERY;
    this.hull = VEHICLE.MAX_HULL;
    this.broken = false;
    this.pulseTimer = 0;
    this.hitFlashTimer = 0;
    this.onTreeBreak = null;

    // Rescued passengers sit visibly inside the long American pickup bed!
    this.passengerMeshes = [];
    this.passengerSlots = [
      new THREE.Vector3(-0.56, 1.32, 0.92),
      new THREE.Vector3(0.56, 1.32, 0.92),
      new THREE.Vector3(-0.56, 1.32, 1.78),
      new THREE.Vector3(0.56, 1.32, 1.78),
      // Overflow spots sitting on the tailgate / near cab rack when overloaded
      new THREE.Vector3(0.0, 1.36, 1.38),
      new THREE.Vector3(-0.52, 1.4, 2.38),
      new THREE.Vector3(0.52, 1.4, 2.38),
    ];

    this._buildPickupMesh();
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
    scene.add(this.group);

    this._tmpNormal = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3(0, 1, 0);
    this._targetQuat = new THREE.Quaternion();
    this._yawQuat = new THREE.Quaternion();
    this._tiltQuat = new THREE.Quaternion();
    this.pitchSpring = 0;
    this.rollSpring = 0;
  }

  _getRoadCenterX(z) {
    return this.env && this.env.getRoadCenterX ? this.env.getRoadCenterX(z) : getRoadCenterX(z);
  }

  _getTerrainHeight(x, z) {
    return this.env && this.env.getTerrainHeight ? this.env.getTerrainHeight(x, z) : getTerrainHeight(x, z);
  }

  _getTerrainNormal(x, z, target) {
    return this.env && this.env.getTerrainNormal ? this.env.getTerrainNormal(x, z, target) : getTerrainNormal(x, z, target);
  }

  _getSurfaceInfo(x, z) {
    return this.env && this.env.getSurfaceInfo ? this.env.getSurfaceInfo(x, z) : getSurfaceInfo(x, z);
  }

  setPaintColor(hex) {
    if (this.paintMat) this.paintMat.color.setHex(hex);
  }

  clearPassengers() {
    this.passengerMeshes.forEach((m) => this.bodyPivot.remove(m));
    this.passengerMeshes = [];
  }

  setPose(x, z, yaw = 0) {
    this.position.set(x, this._getTerrainHeight(x, z), z);
    this.yaw = yaw;
    this.speed = 0;
    this.velocity.set(0, 0, 0);
    this.steerAngle = 0;
    this.group.position.copy(this.position);
    this.group.rotation.set(0, this.yaw, 0);
  }

  _buildPickupMesh() {
    // Grounded overland American pickup palette: warm desert-ochre paint, matte charcoal cladding
    const paintMat = new THREE.MeshStandardMaterial({
      color: 0xd97925,
      roughness: 0.44,
      metalness: 0.14,
      flatShading: true,
    });
    this.paintMat = paintMat;

    const claddingMat = new THREE.MeshStandardMaterial({
      color: 0x262c33,
      roughness: 0.78,
      metalness: 0.2,
      flatShading: true,
    });
    const bedLinerMat = new THREE.MeshStandardMaterial({
      color: 0x1e2328,
      roughness: 0.92,
      flatShading: true,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4af,
      roughness: 0.45,
      metalness: 0.4,
      flatShading: true,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x628ea8,
      roughness: 0.2,
      metalness: 0.35,
      transparent: true,
      opacity: 0.76,
      flatShading: true,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x1e3454,
      roughness: 0.32,
      metalness: 0.4,
      flatShading: true,
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffe6a8,
      emissiveIntensity: 1.15,
      flatShading: true,
    });
    const amberMarkerMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      flatShading: true,
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xe6483d,
      emissive: 0xd9382d,
      emissiveIntensity: 1.0,
      flatShading: true,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x1f2328,
      roughness: 0.92,
      flatShading: true,
    });
    const towHookMat = new THREE.MeshStandardMaterial({
      color: 0xd64c3b,
      roughness: 0.5,
      flatShading: true,
    });

    // === 1. LOWER ROCKER FRAME & BATTERY PACK SKID (subtle 2035 EV skateboard chassis) ===
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.28, 5.05), claddingMat);
    frame.position.set(0, 0.62, 0.02);
    frame.castShadow = true;
    this.bodyPivot.add(frame);

    // Side running-board steps
    const stepGeo = new THREE.BoxGeometry(0.22, 0.1, 2.25);
    const stepL = new THREE.Mesh(stepGeo, claddingMat);
    stepL.position.set(-1.16, 0.56, -0.35);
    const stepR = stepL.clone();
    stepR.position.x = 1.16;
    this.bodyPivot.add(stepL, stepR);

    // === 2. LONG MUSCULAR AMERICAN PICKUP HOOD (z: -2.62 .. -1.12) ===
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.72, 1.56), paintMat);
    hood.position.set(0, 1.12, -1.86);
    hood.castShadow = true;
    hood.receiveShadow = true;
    this.bodyPivot.add(hood);

    // Slight sculpted hood bulge
    const hoodCrest = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 1.32), paintMat);
    hoodCrest.position.set(0, 1.5, -1.82);
    this.bodyPivot.add(hoodCrest);

    // Clean 2035 EV closed matte front grille panel + full-width daytime lightbar
    const grille = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.52, 0.12), claddingMat);
    grille.position.set(0, 1.12, -2.64);
    this.bodyPivot.add(grille);

    const lightbar = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.13, 0.14), this.headlightMat);
    lightbar.position.set(0, 1.34, -2.65);
    this.bodyPivot.add(lightbar);

    // Signature vertical C-clamp corner headlights (classic American EV truck look!)
    const lampGeo = new THREE.BoxGeometry(0.22, 0.36, 0.14);
    const lampL = new THREE.Mesh(lampGeo, this.headlightMat);
    lampL.position.set(-0.88, 1.14, -2.65);
    const lampR = lampL.clone();
    lampR.position.x = 0.88;
    this.bodyPivot.add(lampL, lampR);

    // Subtle amber fender side markers
    const markerGeo = new THREE.BoxGeometry(0.08, 0.1, 0.24);
    const mL = new THREE.Mesh(markerGeo, amberMarkerMat);
    mL.position.set(-1.09, 1.24, -2.28);
    const mR = mL.clone();
    mR.position.x = 1.09;
    this.bodyPivot.add(mL, mR);

    // Heavy matte steel front bumper + skid plate + twin red recovery tow hooks
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.34, 0.38), claddingMat);
    frontBumper.position.set(0, 0.7, -2.68);
    frontBumper.castShadow = true;
    this.bodyPivot.add(frontBumper);

    const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.42), alloyMat);
    skidPlate.position.set(0, 0.52, -2.56);
    skidPlate.rotation.x = 0.32;
    this.bodyPivot.add(skidPlate);

    const hookGeo = new THREE.BoxGeometry(0.14, 0.12, 0.2);
    const hookL = new THREE.Mesh(hookGeo, towHookMat);
    hookL.position.set(-0.56, 0.66, -2.84);
    const hookR = hookL.clone();
    hookR.position.x = 0.56;
    this.bodyPivot.add(hookL, hookR);

    // === 3. CREW CAB (4-door American pickup cab, z: -1.12 .. +0.44) ===
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.72, 1.62), paintMat);
    cabLower.position.set(0, 1.12, -0.32);
    cabLower.castShadow = true;
    this.bodyPivot.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.82, 1.54), paintMat);
    cabUpper.position.set(0, 1.84, -0.26);
    cabUpper.castShadow = true;
    this.bodyPivot.add(cabUpper);

    // Raked front windshield & rear cab window & side windows
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.68, 0.12), glassMat);
    windshield.position.set(0, 1.82, -1.04);
    windshield.rotation.x = 0.28;
    this.bodyPivot.add(windshield);

    const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.54, 1.18), glassMat);
    sideWindows.position.set(0, 1.86, -0.26);
    this.bodyPivot.add(sideWindows);

    const rearCabWin = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.48, 0.1), glassMat);
    rearCabWin.position.set(0, 1.86, 0.5);
    this.bodyPivot.add(rearCabWin);

    // Chunky American truck side mirrors
    const mirrorGeo = new THREE.BoxGeometry(0.24, 0.24, 0.18);
    const mirL = new THREE.Mesh(mirrorGeo, claddingMat);
    mirL.position.set(-1.18, 1.62, -0.88);
    const mirR = mirL.clone();
    mirR.position.x = 1.18;
    this.bodyPivot.add(mirL, mirR);

    // Flush low-profile 2035 solar roof insert + practical aluminum roof rails
    const roofSolar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 1.18), solarMat);
    roofSolar.position.set(0, 2.27, -0.26);
    this.bodyPivot.add(roofSolar);

    const railGeo = new THREE.BoxGeometry(0.08, 0.1, 1.38);
    const roofRailL = new THREE.Mesh(railGeo, alloyMat);
    roofRailL.position.set(-0.88, 2.29, -0.26);
    const roofRailR = roofRailL.clone();
    roofRailR.position.x = 0.88;
    this.bodyPivot.add(roofRailL, roofRailR);

    // Subtle charge status indicator LED strip near front-left fender charge port (grounded 2035 touch)
    this.chargeStripMat = new THREE.MeshStandardMaterial({
      color: 0x45c4b0,
      emissive: 0x27948d,
      emissiveIntensity: 1.2,
      flatShading: true,
    });
    const chargePort = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.22), this.chargeStripMat);
    chargePort.position.set(-1.09, 1.22, -1.35);
    this.bodyPivot.add(chargePort);

    // === 4. LONG OPEN AMERICAN PICKUP BED (z: +0.48 .. +2.64) ===
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 2.16), bedLinerMat);
    bedFloor.position.set(0, 0.94, 1.56);
    bedFloor.receiveShadow = true;
    this.bodyPivot.add(bedFloor);

    const bedWallGeo = new THREE.BoxGeometry(0.18, 0.72, 2.16);
    const bedWallL = new THREE.Mesh(bedWallGeo, paintMat);
    bedWallL.position.set(-0.99, 1.18, 1.56);
    bedWallL.castShadow = true;
    const bedWallR = bedWallL.clone();
    bedWallR.position.x = 0.99;
    this.bodyPivot.add(bedWallL, bedWallR);

    // Matte black bed rail caps
    const capGeo = new THREE.BoxGeometry(0.2, 0.08, 2.18);
    const capL = new THREE.Mesh(capGeo, claddingMat);
    capL.position.set(-0.99, 1.56, 1.56);
    const capR = capL.clone();
    capR.position.x = 0.99;
    this.bodyPivot.add(capL, capR);

    // Rear tailgate + full-width matte LED taillight bar + heavy rear step bumper
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.72, 0.18), paintMat);
    tailgate.position.set(0, 1.18, 2.58);
    tailgate.castShadow = true;
    this.bodyPivot.add(tailgate);

    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.14, 0.1), this.taillightMat);
    tailBar.position.set(0, 1.38, 2.67);
    this.bodyPivot.add(tailBar);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.32, 0.34), claddingMat);
    rearBumper.position.set(0, 0.7, 2.66);
    rearBumper.castShadow = true;
    this.bodyPivot.add(rearBumper);

    // Practical headache bar / bed utility hoop right behind cab
    const hoopTop = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 0.1), claddingMat);
    hoopTop.position.set(0, 2.18, 0.62);
    const hoopPostGeo = new THREE.BoxGeometry(0.1, 0.68, 0.1);
    const hpL = new THREE.Mesh(hoopPostGeo, claddingMat);
    hpL.position.set(-0.94, 1.86, 0.62);
    const hpR = hpL.clone();
    hpR.position.x = 0.94;
    this.bodyPivot.add(hoopTop, hpL, hpR);

    // Rugged flared wheel arches (pickup fender flares)
    const archGeo = new THREE.BoxGeometry(0.16, 0.42, 1.24);
    [
      [-1.08, 0.98, -1.68],
      [1.08, 0.98, -1.68],
      [-1.08, 0.98, 1.54],
      [1.08, 0.98, 1.54],
    ].forEach(([ax, ay, az]) => {
      const arch = new THREE.Mesh(archGeo, claddingMat);
      arch.position.set(ax, ay, az);
      this.bodyPivot.add(arch);
    });

    // Driver visible through cabin glass when driving (with matching mustard knit beanie!)
    this.driverHead = new THREE.Group();
    const dHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.4, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xf6c59f, flatShading: true })
    );
    dHead.position.y = 0.2;
    const dCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.17, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xe2a032, flatShading: true })
    );
    dCap.position.set(0, 0.43, -0.02);
    const dPom = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.08, 0),
      new THREE.MeshStandardMaterial({ color: 0xf3ead8, flatShading: true })
    );
    dPom.position.set(0, 0.56, 0);
    this.driverHead.add(dHead, dCap, dPom);
    this.driverHead.position.set(-0.46, 1.52, -0.34);
    this.bodyPivot.add(this.driverHead);

    // === 5. 4 BIG ALL-TERRAIN AMERICAN PICKUP WHEELS ===
    this.wheelSteerPivots = [];
    this.wheelMeshes = [];
    const wheelCoords = [
      { x: -1.14, y: 0.58, z: -1.68, front: true },
      { x: 1.14, y: 0.58, z: -1.68, front: true },
      { x: -1.14, y: 0.58, z: 1.54, front: false },
      { x: 1.14, y: 0.58, z: 1.54, front: false },
    ];

    const tireGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.46, 12);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.49, 8);
    rimGeo.rotateZ(Math.PI / 2);

    wheelCoords.forEach((wc) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wc.x, wc.y, wc.z);
      const wheelGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, alloyMat);
      wheelGroup.add(tire, rim);
      steerPivot.add(wheelGroup);
      this.group.add(steerPivot);
      this.wheelMeshes.push(wheelGroup);
      if (wc.front) this.wheelSteerPivots.push(steerPivot);
    });
  }

  addPassengerVisual(coatColor, hatColor) {
    const idx = this.passengerMeshes.length;
    if (idx >= this.passengerSlots.length) return;

    const pGroup = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.46, 0.36),
      new THREE.MeshStandardMaterial({ color: coatColor, flatShading: true })
    );
    torso.position.y = 0.22;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.38, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xf4c49c, flatShading: true })
    );
    head.position.y = 0.62;
    const hat = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.42),
      new THREE.MeshStandardMaterial({ color: hatColor, flatShading: true })
    );
    hat.position.y = 0.85;
    pGroup.add(torso, head, hat);

    const slot = this.passengerSlots[idx];
    pGroup.position.copy(slot);
    pGroup.userData = { baseY: slot.y, phase: idx * 1.4 };
    this.bodyPivot.add(pGroup);
    this.passengerMeshes.push(pGroup);
  }

  setDriverVisible(visible) {
    this.driverHead.visible = visible;
  }

  getExitPosition(colliders = []) {
    // Try driver-side left first, then passenger-side right, then rear tailgate so player never spawns in a tree!
    const candidates = [
      { lx: -2.65, lz: -0.25 },
      { lx: 2.65, lz: -0.25 },
      { lx: 0, lz: 3.45 },
    ];
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);

    for (const c of candidates) {
      const x = this.position.x + c.lx * cos + c.lz * sin;
      const z = this.position.z - c.lx * sin + c.lz * cos;
      let blocked = false;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (col.radius <= 0) continue;
        const minD = 0.72 + col.radius;
        if ((x - col.x) ** 2 + (z - col.z) ** 2 < minD * minD) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        return new THREE.Vector3(x, this._getTerrainHeight(x, z), z);
      }
    }

    const fallbackX = this.position.x - cos * 2.65;
    const fallbackZ = this.position.z + sin * 2.65;
    return new THREE.Vector3(fallbackX, this._getTerrainHeight(fallbackX, fallbackZ), fallbackZ);
  }

  getHoodWorldPosition() {
    const localHood = new THREE.Vector3(0, 1.48, -2.0);
    this.group.updateMatrixWorld();
    return localHood.applyMatrix4(this.group.matrixWorld);
  }

  getCockpitPose() {
    // 1st-person view cleanly looking out over the long American pickup hood!
    const localEye = new THREE.Vector3(0.0, 2.08, -0.96);
    const localLook = new THREE.Vector3(0.0, 1.56, -18.0);
    this.group.updateMatrixWorld();
    return {
      eye: localEye.applyMatrix4(this.group.matrixWorld),
      look: localLook.applyMatrix4(this.group.matrixWorld),
    };
  }

  takeDamage(amount) {
    if (this.broken) return false;
    this.hull = Math.max(0, this.hull - amount);
    this.hitFlashTimer = 0.22;
    if (this.hull <= 0) {
      this.hull = 0;
      this.broken = true;
      this.speed *= 0.25;
      return true; // Newly broken down!
    }
    return false;
  }

  repair(amount) {
    this.hull = Math.min(VEHICLE.MAX_HULL, this.hull + amount);
    if (this.hull > 0) {
      this.broken = false;
    }
  }

  update(dt, input, isDriven, colliders, perks, passengerCount, time) {
    if (this.pulseTimer > 0) this.pulseTimer = Math.max(0, this.pulseTimer - dt);

    // Mechanic repairs only when pickup is still running (total breakdown requires Repair Kit!)
    if (!this.broken && perks.has('mechanic') && this.hull < VEHICLE.MAX_HULL && this.hull > 0) {
      this.hull = Math.min(VEHICLE.MAX_HULL, this.hull + 1.8 * dt);
    }

    const overload = Math.max(0, passengerCount - VEHICLE.MAX_SEATS);
    const weightSpeedMult = Math.max(0.72, 1.0 - passengerCount * 0.032 - overload * 0.08);
    const batteryDrainMult = perks.has('engineer') ? 0.7 : 1.0;

    if (!this.broken && Math.abs(this.speed) < 0.8 && this.battery < VEHICLE.MAX_BATTERY) {
      this.battery = Math.min(VEHICLE.MAX_BATTERY, this.battery + VEHICLE.SOLAR_TRICKLE * dt);
    }

    const surf = this._getSurfaceInfo(this.position.x, this.position.z);
    this.currentSurface = surf.surface;
    this.lastSurfaceInfo = surf;

    const maxSpeed =
      VEHICLE.MAX_SPEED *
      weightSpeedMult *
      surf.speedMult *
      (this.battery <= 0.1 ? 0.34 : 1.0);

    let throttle = 0;
    let steerInput = 0;
    if (isDriven && !this.broken) {
      if (input.forward) throttle += 1;
      if (input.backward) throttle -= 1;
      if (input.left) steerInput += 1;
      if (input.right) steerInput -= 1;
    }

    if (throttle > 0) {
      this.speed += VEHICLE.ACCEL * (this.battery <= 0.1 ? 0.45 : 1.0) * dt;
      this.battery = Math.max(0, this.battery - VEHICLE.BATTERY_DRAIN_MOVE * batteryDrainMult * dt);
    } else if (throttle < 0) {
      if (this.speed > 0.5) {
        this.speed -= VEHICLE.BRAKE * dt;
      } else {
        this.speed -= VEHICLE.ACCEL * 0.65 * dt;
        this.battery = Math.max(0, this.battery - VEHICLE.BATTERY_DRAIN_MOVE * 0.5 * batteryDrainMult * dt);
      }
    } else {
      const drag = isDriven && !this.broken ? VEHICLE.DRAG_ROAD * surf.dragMult : 14.0;
      const sign = Math.sign(this.speed);
      this.speed -= sign * drag * dt * (1 + Math.abs(this.speed) * 0.18);
      if (Math.sign(this.speed) !== sign) this.speed = 0;
      if (isDriven && !this.broken) {
        this.battery = Math.max(0, this.battery - VEHICLE.BATTERY_DRAIN_IDLE * dt);
      }
    }

    this.speed = THREE.MathUtils.clamp(this.speed, -VEHICLE.REVERSE_SPEED, maxSpeed);

    const targetSteer = steerInput * 0.46;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, dt * 11));
    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 7.0, 0, 1);
    const reverseSign = this.speed >= -0.05 ? 1 : -1;
    this.yaw += steerInput * VEHICLE.TURN_RATE * surf.gripMult * speedFactor * reverseSign * dt;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    this.velocity.set(fwdX * this.speed, 0, fwdZ * this.speed);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    // Valley or Lab bounds
    if (this.env && this.env.clampBounds) {
      if (this.env.clampBounds(this.position)) {
        this.speed *= 0.65;
      }
    } else {
      const roadX = this._getRoadCenterX(this.position.z);
      const minX = roadX - WORLD.MAX_X_OFFSET;
      const maxX = roadX + WORLD.MAX_X_OFFSET;
      if (this.position.x < minX) {
        this.position.x = minX;
        this.speed *= 0.85;
      } else if (this.position.x > maxX) {
        this.position.x = maxX;
        this.speed *= 0.85;
      }
      if (this.position.z > 22) {
        this.position.z = 22;
        this.speed *= 0.5;
      }
      if (this.position.z < WORLD.GOAL_Z - 26) {
        this.position.z = WORLD.GOAL_Z - 26;
        this.speed *= 0.5;
      }
    }

    // Smooth sliding collision + high-speed destructible tree smash
    const carRadius = 1.78;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.radius <= 0) continue;
      const dz = this.position.z - c.z;
      if (Math.abs(dz) > 10) continue;
      const dx = this.position.x - c.x;
      if (Math.abs(dx) > 10) continue;
      const minDist = carRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        // High-speed tree smash: Break the tree forward in the direction of impact!
        if (c.tree && !c.tree.broken && Math.abs(this.speed) >= 8.0) {
          c.tree.broken = true;
          if (!c.origRadius) c.origRadius = c.radius;
          c.radius = 0; // Deactivate tree collider so pickup smashes through!

          // Calculate fall axis perpendicular to travel direction so tree tips AWAY from the pickup
          const dirSign = this.speed >= 0 ? 1 : -1;
          const impactX = -Math.sin(this.yaw) * dirSign;
          const impactZ = -Math.cos(this.yaw) * dirSign;
          c.tree.fallAxis.set(impactZ, 0, -impactX).normalize();

          // Vehicle takes a small jolt & cosmetic hull scratch
          this.speed *= 0.72;
          const broke = this.takeDamage(4.0);

          if (this.onTreeBreak) {
            this.onTreeBreak(c.tree, broke);
          }
          continue;
        }

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        this.position.x += nx * overlap;
        this.position.z += nz * overlap;
        this.speed *= 0.82;
      }
    }

    this.position.y = this._getTerrainHeight(this.position.x, this.position.z);
    const normal = this._getTerrainNormal(this.position.x, this.position.z, this._tmpNormal);

    this._yawQuat.setFromAxisAngle(this._tmpUp, this.yaw);
    this._tiltQuat.setFromUnitVectors(this._tmpUp, normal);
    this._targetQuat.multiplyQuaternions(this._tiltQuat, this._yawQuat);

    this.group.position.copy(this.position);
    this.group.quaternion.slerp(this._targetQuat, Math.min(1, dt * 10));

    // Suspension pitch, roll & terrain bumpiness over mud/rocky patika stretches
    const targetPitch = throttle * -0.042;
    const targetRoll = -steerInput * speedFactor * 0.072;
    this.pitchSpring = THREE.MathUtils.lerp(this.pitchSpring, targetPitch, Math.min(1, dt * 8));
    this.rollSpring = THREE.MathUtils.lerp(this.rollSpring, targetRoll, Math.min(1, dt * 8));
    const bumpMag = isDriven && !this.broken ? (0.014 + surf.bumpiness * 0.055 * speedFactor) : 0;
    const engineVib = Math.sin(time * (18 + surf.bumpiness * 10)) * bumpMag;
    this.bodyPivot.position.y = engineVib;
    this.bodyPivot.rotation.x = this.pitchSpring;
    this.bodyPivot.rotation.z = this.rollSpring;

    // Spin & steer wheels
    this.wheelSpin += (this.speed / 0.58) * dt;
    this.wheelMeshes.forEach((w) => {
      w.rotation.x = -this.wheelSpin;
    });
    this.wheelSteerPivots.forEach((p) => {
      p.rotation.y = this.steerAngle;
    });

    // Passengers bob naturally in the pickup bed
    this.passengerMeshes.forEach((pm) => {
      const bob = Math.sin(time * 7 + pm.userData.phase) * (0.025 + speedFactor * 0.055);
      pm.position.y = pm.userData.baseY + bob;
    });

    // Grounded lighting indicators: headlights dim & hazards blink when broken down!
    if (this.broken) {
      const blink = Math.sin(time * 8) > 0 ? 1.5 : 0.15;
      this.headlightMat.emissiveIntensity = 0.15;
      this.taillightMat.emissiveIntensity = blink;
      this.chargeStripMat.color.setHex(0xd64c3b);
      this.chargeStripMat.emissive.setHex(0xd64c3b);
      this.chargeStripMat.emissiveIntensity = blink;
    } else {
      this.headlightMat.emissiveIntensity = isDriven ? 1.2 : 0.55;
      this.taillightMat.emissiveIntensity = throttle < 0 ? 1.8 : 0.85;
      const ready = this.pulseTimer <= 0;
      this.chargeStripMat.color.setHex(ready ? 0x45c4b0 : 0xe08d22);
      this.chargeStripMat.emissive.setHex(ready ? 0x27948d : 0xb4620a);
      this.chargeStripMat.emissiveIntensity = ready ? 1.25 : 0.5;
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.paintMat.emissive.setHex(0xd9382d);
      this.paintMat.emissiveIntensity = 0.5;
    } else {
      this.paintMat.emissive.setHex(0x000000);
      this.paintMat.emissiveIntensity = 0;
    }
  }
}
