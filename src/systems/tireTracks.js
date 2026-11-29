import * as THREE from 'three';
import { getTerrainHeight, getTerrainNormal } from '../world/terrain.js';

// Realistic low-poly tire track ribbon segment pool
export class TireTrackManager {
  constructor(scene, maxSegments = 280) {
    this.scene = scene;
    this.maxSegments = maxSegments;
    this.segments = [];
    this.currentIndex = 0;

    // Shared plane geometry for tire tread stamp
    this.geom = new THREE.PlaneGeometry(0.44, 0.72);
    this.geom.rotateX(-Math.PI / 2); // Flat on ground

    // Base materials for different terrain surfaces
    this.materials = {
      trail: new THREE.MeshBasicMaterial({
        color: 0x5e4832,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      mud: new THREE.MeshBasicMaterial({
        color: 0x2b1c11,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      offroad: new THREE.MeshBasicMaterial({
        color: 0x3d4722,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      rocky: new THREE.MeshBasicMaterial({
        color: 0x54504b,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      water: new THREE.MeshBasicMaterial({
        color: 0x2c4b57,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    };

    // Pre-instantiate pool meshes to avoid garbage collection stutter
    this.group = new THREE.Group();
    this.scene.add(this.group);

    for (let i = 0; i < this.maxSegments; i++) {
      const mesh = new THREE.Mesh(this.geom, this.materials.trail.clone());
      mesh.visible = false;
      this.group.add(mesh);
      this.segments.push({
        mesh,
        life: 0,
        maxLife: 22.0, // Stays visible for 22 seconds before fading out!
        baseOpacity: 0.65,
        active: false,
      });
    }

    this.lastLeftPos = new THREE.Vector3();
    this.lastRightPos = new THREE.Vector3();
    this.hasLastPos = false;
    this._tmpUp = new THREE.Vector3(0, 1, 0);
    this._tmpNorm = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._yawQuat = new THREE.Quaternion();
  }

  // Calculate world positions of rear wheels (adapts to all vehicle models)
  _getRearWheelPositions(vehicle) {
    if (typeof vehicle.getRearWheelWorldPositions === 'function') {
      const rw = vehicle.getRearWheelWorldPositions();
      if (rw && rw.length >= 2) {
        return {
          left: { x: rw[0].x, z: rw[0].z },
          right: { x: rw[1].x, z: rw[1].z },
        };
      }
    }

    const cos = Math.cos(vehicle.yaw);
    const sin = Math.sin(vehicle.yaw);

    // Rear wheel offsets fallback matching default pickup: x: +-1.14, z: +1.54
    const lOffX = -1.14;
    const rOffX = 1.14;
    const rearZ = 1.54;

    const lx = vehicle.position.x + lOffX * cos + rearZ * sin;
    const lz = vehicle.position.z - lOffX * sin + rearZ * cos;
    const rx = vehicle.position.x + rOffX * cos + rearZ * sin;
    const rz = vehicle.position.z - rOffX * sin + rearZ * cos;

    return {
      left: { x: lx, z: lz },
      right: { x: rx, z: rz },
    };
  }

  _spawnStamp(x, z, yaw, surface) {
    const seg = this.segments[this.currentIndex];
    this.currentIndex = (this.currentIndex + 1) % this.maxSegments;

    const y = getTerrainHeight(x, z) + 0.038;
    getTerrainNormal(x, z, this._tmpNorm);

    // Align track stamp to ground normal and vehicle yaw
    this._yawQuat.setFromAxisAngle(this._tmpUp, yaw);
    this._tmpQuat.setFromUnitVectors(this._tmpUp, this._tmpNorm);
    this._tmpQuat.multiply(this._yawQuat);

    seg.mesh.position.set(x, y, z);
    seg.mesh.quaternion.copy(this._tmpQuat);

    const baseMat = this.materials[surface] || this.materials.trail;
    seg.mesh.material.color.copy(baseMat.color);
    seg.baseOpacity = baseMat.opacity;
    seg.mesh.material.opacity = baseMat.opacity;

    seg.life = seg.maxLife;
    seg.active = true;
    seg.mesh.visible = true;
  }

  update(dt, vehicle) {
    // 1. Fade and recycle active segments
    for (let i = 0; i < this.maxSegments; i++) {
      const seg = this.segments[i];
      if (!seg.active) continue;

      seg.life -= dt;
      if (seg.life <= 0) {
        seg.active = false;
        seg.mesh.visible = false;
      } else {
        // Fade out over the last 30% of lifetime
        const ratio = Math.min(1, seg.life / (seg.maxLife * 0.3));
        seg.mesh.material.opacity = seg.baseOpacity * ratio;
      }
    }

    // 2. Drop new tire tracks when vehicle is rolling on ground (skip airborne, flipped, or underwater)
    if (
      !vehicle ||
      Math.abs(vehicle.speed) < 0.6 ||
      vehicle.currentSurface === 'water' ||
      (vehicle.airY && vehicle.airY > 0.08) ||
      vehicle.isFlipped
    ) {
      this.hasLastPos = false;
      return;
    }

    const wheels = this._getRearWheelPositions(vehicle);

    if (!this.hasLastPos) {
      this.lastLeftPos.set(wheels.left.x, 0, wheels.left.z);
      this.lastRightPos.set(wheels.right.x, 0, wheels.right.z);
      this.hasLastPos = true;
      return;
    }

    const distL = Math.hypot(wheels.left.x - this.lastLeftPos.x, wheels.left.z - this.lastLeftPos.z);
    const distR = Math.hypot(wheels.right.x - this.lastRightPos.x, wheels.right.z - this.lastRightPos.z);

    // Spawn new stamp every 0.58m traveled
    if (distL >= 0.58 || distR >= 0.58) {
      const surface = vehicle.currentSurface || 'trail';
      this._spawnStamp(wheels.left.x, wheels.left.z, vehicle.yaw, surface);
      this._spawnStamp(wheels.right.x, wheels.right.z, vehicle.yaw, surface);

      this.lastLeftPos.set(wheels.left.x, 0, wheels.left.z);
      this.lastRightPos.set(wheels.right.x, 0, wheels.right.z);
    }
  }

  clear() {
    for (let i = 0; i < this.maxSegments; i++) {
      const seg = this.segments[i];
      seg.active = false;
      seg.mesh.visible = false;
    }
    this.hasLastPos = false;
  }
}
