import * as THREE from 'three';
import {
  RIVER_CONFIG,
  getRoadCenterX,
  getRoadYaw,
  getTrailHalfWidth,
  getTerrainHeight,
  setBridgeLowered,
} from './terrain.js';
import { disposeObject3D } from '../utils/dispose.js';

export class RiverAndBridge {
  constructor(scene, colliders) {
    this.scene = scene;
    this.colliders = colliders;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.z = RIVER_CONFIG.Z; // -490
    this.roadX = getRoadCenterX(this.z);
    this.roadYaw = getRoadYaw(this.z);
    this.halfW = getTrailHalfWidth(this.z);

    // Sample both south & north bank heights along the curved road centerline
    const southZ = this.z + RIVER_CONFIG.HALF_WIDTH + 1.0;
    const northZ = this.z - RIVER_CONFIG.HALF_WIDTH - 1.0;
    const southRoadX = getRoadCenterX(southZ);
    const northRoadX = getRoadCenterX(northZ);
    const southBankY = getTerrainHeight(southRoadX, southZ);
    const northBankY = getTerrainHeight(northRoadX, northZ);
    const bankY = (southBankY + northBankY) * 0.5;

    this.bridgeDeckY = bankY + 0.12;
    this.waterY = bankY + RIVER_CONFIG.WATER_Y_OFFSET;

    const bridgeSpan = RIVER_CONFIG.HALF_WIDTH * 2 + 1.2;
    const deckLen = bridgeSpan - 0.6;
    // Match the slight uphill slope across the river so the lowered deck meets both banks flush
    this.loweredAngle = Math.atan2(northBankY - southBankY, deckLen);
    this.raisedAngle = 1.15; // Raised at ~66 degrees initially

    // Bridge state
    this.isLowered = false;
    this.isLowering = false;
    this.deckAngle = this.raisedAngle;
    this.targetAngle = this.raisedAngle;
    this.valveSpin = 0;
    this.valveSpinSpeed = 0;
    this.waterTime = 0;
    this.onBridgeSettled = null;

    setBridgeLowered(false);

    // Build components
    this._buildRiver();
    this._buildBridge(bridgeSpan, deckLen);
    this._buildValveStation();

    // Initial bridge barrier collider aligned with south road approach (blocks car/player while raised)
    const barrierZ = this.z + RIVER_CONFIG.HALF_WIDTH - 0.5;
    this.barrierOrigRadius = this.halfW + 0.8;
    this.barrierCollider = {
      x: getRoadCenterX(barrierZ),
      z: barrierZ,
      radius: this.barrierOrigRadius,
      origRadius: this.barrierOrigRadius,
      type: 'bridge_barrier',
    };
    this.colliders.push(this.barrierCollider);
  }

  _buildRiver() {
    // 1. Full-width river water surface stretching from left canyon wall to right canyon wall
    const waterW = 190; // Spans cleanly inside left/right valley canyon walls
    const waterL = RIVER_CONFIG.HALF_WIDTH * 2 + 1.5; // Fits snugly inside carved riverbed banks
    const segX = 48;
    const segZ = 12;

    const waterGeo = new THREE.PlaneGeometry(waterW, waterL, segX, segZ);
    waterGeo.rotateX(-Math.PI / 2);

    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x3898b8,
      roughness: 0.18,
      metalness: 0.32,
      transparent: true,
      opacity: 0.84,
      flatShading: true,
    });

    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.set(this.roadX, this.waterY, this.z);
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    // Store initial vertex positions for ripple flow animation
    this.waterBaseY = new Float32Array(waterGeo.attributes.position.count);
    const pos = waterGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      this.waterBaseY[i] = pos.getY(i);
    }

    // 2. Decorative riverbank boulders and river stones
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x68727d,
      roughness: 0.92,
      flatShading: true,
    });

    [-1, 1].forEach((side) => {
      for (let i = 0; i < 9; i++) {
        const offsetDist = this.halfW + 4.5 + i * 5.2;
        const bx = this.roadX + (side > 0 ? offsetDist : -offsetDist);
        const bz = this.z + Math.sin(i * 1.7) * 2.5;
        const r = 1.1 + (i % 3) * 0.45;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
        rock.position.set(bx, this.waterY + r * 0.45, bz);
        rock.rotation.set(i * 0.4, i * 0.8, 0);
        this.group.add(rock);
      }
    });
  }

  _buildBridge(bridgeSpan, deckLen) {
    this.bridgeGroup = new THREE.Group();
    this.bridgeGroup.position.set(this.roadX, this.bridgeDeckY, this.z);
    this.bridgeGroup.rotation.y = this.roadYaw;
    this.group.add(this.bridgeGroup);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x3d444d,
      roughness: 0.65,
      metalness: 0.45,
      flatShading: true,
    });
    const woodDeckMat = new THREE.MeshStandardMaterial({
      color: 0x8a5d3b,
      roughness: 0.88,
      flatShading: true,
    });
    const warningMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.5,
      flatShading: true,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x828892,
      roughness: 0.9,
      flatShading: true,
    });

    const bridgeW = this.halfW * 2 + 0.6; // ~9.1m width
    const northRise = Math.sin(this.loweredAngle) * deckLen;

    // 1. South & North Abutment Pillars (kept cleanly below deck bottom to avoid Z-fighting!)
    const abutmentGeo = new THREE.BoxGeometry(bridgeW + 1.4, 4.4, 3.2);
    const southAbutment = new THREE.Mesh(abutmentGeo, concreteMat);
    southAbutment.position.set(0, -2.42, RIVER_CONFIG.HALF_WIDTH + 1.25);
    southAbutment.castShadow = true;
    southAbutment.receiveShadow = true;

    const northAbutment = new THREE.Mesh(abutmentGeo, concreteMat);
    northAbutment.position.set(0, -2.42 + northRise, -RIVER_CONFIG.HALF_WIDTH - 1.25);
    northAbutment.castShadow = true;
    northAbutment.receiveShadow = true;
    this.bridgeGroup.add(southAbutment, northAbutment);
    // Side support pylons on south riverbank
    [-bridgeW * 0.5 - 0.45, bridgeW * 0.5 + 0.45].forEach((px) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.8, 0.7), steelMat);
      tower.position.set(px, 1.8, RIVER_CONFIG.HALF_WIDTH + 0.4);
      tower.castShadow = true;
      this.bridgeGroup.add(tower);
    });

    // 2. Movable Bridge Deck (Pivots at South Bank edge)
    this.deckPivot = new THREE.Group();
    // Pivot at south hinge: z = +RIVER_CONFIG.HALF_WIDTH
    this.deckPivot.position.set(0, 0, RIVER_CONFIG.HALF_WIDTH);
    this.deckPivot.rotation.x = this.deckAngle; // Initially raised!
    this.bridgeGroup.add(this.deckPivot);

    // Deck base spans along local -Z from pivot
    const deckGeo = new THREE.BoxGeometry(bridgeW, 0.42, deckLen);
    const deckMesh = new THREE.Mesh(deckGeo, woodDeckMat);
    deckMesh.position.set(0, 0, -deckLen * 0.5);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    this.deckPivot.add(deckMesh);

    // Steel side longitudinal girders & safety railings
    [-bridgeW * 0.5, bridgeW * 0.5].forEach((gx) => {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.65, deckLen), steelMat);
      girder.position.set(gx, 0.15, -deckLen * 0.5);
      girder.castShadow = true;
      this.deckPivot.add(girder);

      const railGeo = new THREE.BoxGeometry(0.14, 0.85, deckLen);
      const rail = new THREE.Mesh(railGeo, steelMat);
      rail.position.set(gx, 0.75, -deckLen * 0.5);
      rail.castShadow = true;
      this.deckPivot.add(rail);
    });

    // Striped warning barrier bar at the far end of the deck
    const barGeo = new THREE.BoxGeometry(bridgeW + 0.2, 0.38, 0.28);
    const bar = new THREE.Mesh(barGeo, warningMat);
    bar.position.set(0, 0.55, -deckLen + 0.2);
    bar.castShadow = true;
    this.deckPivot.add(bar);

    // Warning flashing light atop the bridge
    this.warningLightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.8,
      flatShading: true,
    });
    this.warningLight = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), this.warningLightMat);
    this.warningLight.position.set(0, 0.95, -deckLen + 0.2);
    this.deckPivot.add(this.warningLight);
  }

  _buildValveStation() {
    // Valve mechanism station located cleanly on the south riverbank beside the curved patika road
    const valveZ = this.z + RIVER_CONFIG.HALF_WIDTH + 2.6;
    const valveRoadX = getRoadCenterX(valveZ);
    const valveHalfW = getTrailHalfWidth(valveZ);
    const valveX = valveRoadX + valveHalfW + 2.6;
    const valveY = getTerrainHeight(valveX, valveZ);

    this.valvePos = new THREE.Vector3(valveX, valveY, valveZ);

    this.valveGroup = new THREE.Group();
    this.valveGroup.position.copy(this.valvePos);
    this.group.add(this.valveGroup);

    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.6,
      metalness: 0.5,
      flatShading: true,
    });
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xd97706, // Warm industrial orange
      roughness: 0.7,
      flatShading: true,
    });
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626, // Bright industrial red valve wheel
      roughness: 0.45,
      metalness: 0.4,
      flatShading: true,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      flatShading: true,
    });

    // Concrete base pedestal
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.5, 8), pipeMat);
    base.position.y = 0.25;
    base.receiveShadow = true;
    this.valveGroup.add(base);

    // Industrial gear drive housing
    const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.75, 0.65), boxMat);
    gearbox.position.y = 0.85;
    gearbox.castShadow = true;
    this.valveGroup.add(gearbox);

    // Hydraulic pipe connecting toward bridge abutment
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.8, 6), pipeMat);
    pipe.position.set(-1.2, 0.4, -1.0);
    pipe.rotation.z = Math.PI / 2;
    pipe.rotation.y = 0.6;
    this.valveGroup.add(pipe);

    // Rotating valve handwheel (Red wheel facing up/angled)
    this.valveWheelPivot = new THREE.Group();
    this.valveWheelPivot.position.set(0, 1.32, 0);
    this.valveWheelPivot.rotation.x = 0.35; // Tilted toward player for easy visibility
    this.valveGroup.add(this.valveWheelPivot);

    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 8), pipeMat);
    wheelHub.rotation.x = Math.PI / 2;
    this.valveWheelPivot.add(wheelHub);

    // Torus-like octagonal handwheel rim + spokes
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 6, 12), wheelMat);
    this.valveWheelPivot.add(wheelRim);

    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.8, 0.05), wheelMat);
      spoke.rotation.z = (i * Math.PI) / 4;
      this.valveWheelPivot.add(spoke);
    }

    // Floating pulse beacon marker above valve station so player spots it immediately!
    this.valveBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), beaconMat);
    this.valveBeacon.position.set(0, 2.35, 0);
    this.valveGroup.add(this.valveBeacon);

    // Collider for the valve station pedestal
    this.colliders.push({
      x: this.valvePos.x,
      z: this.valvePos.z,
      radius: 0.95,
      type: 'valve_station',
    });
  }

  // Check if player (on foot) is near the valve
  isPlayerNearValve(playerPos, radius = 4.2) {
    if (this.isLowered || this.isLowering) return false;
    const distSq = (playerPos.x - this.valvePos.x) ** 2 + (playerPos.z - this.valvePos.z) ** 2;
    return distSq <= radius * radius;
  }

  // Check if vehicle is approaching the raised bridge
  isVehicleNearBridge(vehiclePos, distThreshold = 28) {
    if (this.isLowered || this.isLowering) return false;
    const dz = vehiclePos.z - (this.z + RIVER_CONFIG.HALF_WIDTH);
    const localRoadX = getRoadCenterX(vehiclePos.z);
    return dz > 0 && dz < distThreshold && Math.abs(vehiclePos.x - localRoadX) < this.halfW + 5;
  }

  // Trigger turning the valve to lower the bridge
  startLowering(onBridgeSettled) {
    if (this.isLowered || this.isLowering) return false;
    this.isLowering = true;
    this.targetAngle = this.loweredAngle;
    this.valveSpinSpeed = 16.0; // Rapid mechanical rotation
    this.onBridgeSettled = onBridgeSettled;
    return true;
  }

  // Instant toggle helper (used by Map Lab & reset)
  setInstantState(lowered) {
    this.isLowering = false;
    this.isLowered = Boolean(lowered);
    this.deckAngle = this.isLowered ? this.loweredAngle : this.raisedAngle;
    this.targetAngle = this.deckAngle;
    this.deckPivot.rotation.x = this.deckAngle;
    this.valveSpinSpeed = 0;
    this.onBridgeSettled = null;
    setBridgeLowered(this.isLowered);

    if (this.barrierCollider) {
      this.barrierCollider.radius = this.isLowered ? 0 : this.barrierOrigRadius;
    }
    if (this.valveBeacon) {
      this.valveBeacon.visible = !this.isLowered;
    }
    if (this.warningLightMat) {
      if (this.isLowered) {
        this.warningLightMat.color.setHex(0x10b981);
        this.warningLightMat.emissive.setHex(0x10b981);
        this.warningLightMat.emissiveIntensity = 1.0;
      } else {
        this.warningLightMat.color.setHex(0xef4444);
        this.warningLightMat.emissive.setHex(0xdc2626);
        this.warningLightMat.emissiveIntensity = 1.8;
      }
    }
  }

  reset() {
    this.valveSpin = 0;
    this.valveWheelPivot.rotation.z = 0;
    this.setInstantState(false);
  }

  update(dt, time, particles, sound) {
    this.waterTime += dt;

    // Skip visual-only water/beacon/light updates when river chunk is frustum-culled!
    if (this.group.visible) {
      // 1. Water surface wave & current ripples (flatShading uses screen-space dFdx/dFdy normals,
      //    so computeVertexNormals() is completely unnecessary!)
      const pos = this.waterMesh.geometry.attributes.position;
      const baseY = this.waterBaseY;
      const t1 = this.waterTime * 2.8;
      const t2 = this.waterTime * 2.1;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const wave =
          Math.sin(vx * 0.35 + t1) * 0.08 +
          Math.cos(vz * 0.65 - t2) * 0.06;
        pos.setY(i, baseY[i] + wave);
      }
      pos.needsUpdate = true;

      // 2. Beacon idle bobbing & rotating
      if (this.valveBeacon) {
        if (this.isLowered) {
          this.valveBeacon.visible = false;
        } else {
          this.valveBeacon.visible = true;
          this.valveBeacon.position.y = 2.35 + Math.sin(time * 3.5) * 0.12;
          this.valveBeacon.rotation.y += dt * 2.2;
        }
      }

      // 3. Warning light blinking while bridge is raised
      if (this.warningLightMat && !this.isLowered) {
        const blink = Math.sin(time * 7) > 0 ? 1.8 : 0.2;
        this.warningLightMat.emissiveIntensity = blink;
      }
    }

    // 4. Valve rotation & bridge deck lowering animation
    if (this.isLowering) {
      this.valveSpin += this.valveSpinSpeed * dt;
      this.valveWheelPivot.rotation.z = this.valveSpin;

      // Smoothly lower bridge deck toward targetAngle
      this.deckAngle = THREE.MathUtils.lerp(this.deckAngle, this.targetAngle, Math.min(1, dt * 1.55));
      this.deckPivot.rotation.x = this.deckAngle;

      // When settled within threshold
      if (Math.abs(this.deckAngle - this.targetAngle) <= 0.02) {
        this.deckAngle = this.targetAngle;
        this.deckPivot.rotation.x = this.targetAngle;
        this.isLowering = false;
        this.isLowered = true;
        this.valveSpinSpeed = 0;

        if (this.valveBeacon) this.valveBeacon.visible = false;
        if (this.warningLightMat) {
          this.warningLightMat.color.setHex(0x10b981);
          this.warningLightMat.emissive.setHex(0x10b981);
          this.warningLightMat.emissiveIntensity = 1.0;
        }

        // Bridge officially lowered: update terrain height logic!
        setBridgeLowered(true);

        // Remove barrier collider so player & car can cross
        if (this.barrierCollider) {
          this.barrierCollider.radius = 0;
        }

        // Bridge landing sound & dust burst
        if (sound) sound.playBridgeSettle();
        if (particles) {
          const northZ = this.z - RIVER_CONFIG.HALF_WIDTH - 0.5;
          const northX = getRoadCenterX(northZ);
          const impactPos = new THREE.Vector3(northX, getTerrainHeight(northX, northZ), northZ);
          particles.spawnDust(impactPos, 6, 0x9ca3af);
        }

        if (this.onBridgeSettled) {
          this.onBridgeSettled();
          this.onBridgeSettled = null;
        }
      }
    }
  }

  dispose() {
    if (this.group) {
      if (this.group.parent) {
        this.group.parent.remove(this.group);
      }
      disposeObject3D(this.group);
    }
    this.waterBaseY = null;
    this.onBridgeSettled = null;
    this.colliders = null;
    setBridgeLowered(false);
  }
}
