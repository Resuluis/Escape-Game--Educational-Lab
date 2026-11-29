import * as THREE from 'three';
import { getTerrainHeight, getTerrainNormal } from '../world/terrain.js';

const SURFACE_COLORS = {
  trail: 0x5e4832,
  mud: 0x2b1c11,
  offroad: 0x3d4722,
  rocky: 0x54504b,
  water: 0x2c4b57,
};

// Realistic low-poly tire track ribbon segment pool — rendered in 1 single InstancedMesh draw call!
export class TireTrackManager {
  constructor(scene, maxSegments = 280) {
    this.scene = scene;
    this.maxSegments = maxSegments;
    this.segments = [];
    this.currentIndex = 0;

    // Shared plane geometry for tire tread stamp
    this.geom = new THREE.PlaneGeometry(0.44, 0.72);
    this.geom.rotateX(-Math.PI / 2); // Flat on ground

    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.instMesh = new THREE.InstancedMesh(this.geom, this.material, this.maxSegments);
    this.instMesh.frustumCulled = false;
    this.instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instMesh.count = 0;
    this.instMesh.setColorAt(0, new THREE.Color(SURFACE_COLORS.trail));
    this.scene.add(this.instMesh);

    for (let i = 0; i < this.maxSegments; i++) {
      this.segments.push({
        pos: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        color: SURFACE_COLORS.trail,
        life: 0,
        maxLife: 22.0,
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
    this._tmpScale = new THREE.Vector3();
    this._tmpMatrix = new THREE.Matrix4();
    this._tmpColor = new THREE.Color();
    this._wheelPosScratch = { left: { x: 0, z: 0 }, right: { x: 0, z: 0 } };
  }

  // Calculate world positions of rear wheels (adapts to all vehicle models)
  _getRearWheelPositions(vehicle) {
    const out = this._wheelPosScratch;
    if (typeof vehicle.getRearWheelWorldPositions === 'function') {
      const rw = vehicle.getRearWheelWorldPositions();
      if (rw && rw.length >= 2) {
        out.left.x = rw[0].x;
        out.left.z = rw[0].z;
        out.right.x = rw[1].x;
        out.right.z = rw[1].z;
        return out;
      }
    }

    const cos = Math.cos(vehicle.yaw);
    const sin = Math.sin(vehicle.yaw);
    const lOffX = -1.14;
    const rOffX = 1.14;
    const rearZ = 1.54;

    out.left.x = vehicle.position.x + lOffX * cos + rearZ * sin;
    out.left.z = vehicle.position.z - lOffX * sin + rearZ * cos;
    out.right.x = vehicle.position.x + rOffX * cos + rearZ * sin;
    out.right.z = vehicle.position.z - rOffX * sin + rearZ * cos;
    return out;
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

    seg.pos.set(x, y, z);
    seg.quat.copy(this._tmpQuat);
    seg.color = SURFACE_COLORS[surface] ?? SURFACE_COLORS.trail;
    seg.life = seg.maxLife;
    seg.active = true;
  }

  update(dt, vehicle) {
    // 1. Fade and pack active segments into single InstancedMesh
    let activeCount = 0;
    for (let i = 0; i < this.maxSegments; i++) {
      const seg = this.segments[i];
      if (!seg.active) continue;

      seg.life -= dt;
      if (seg.life <= 0) {
        seg.active = false;
        continue;
      }
      // Smoothly taper width/length over the last 30% of lifetime
      const ratio = Math.min(1, seg.life / (seg.maxLife * 0.3));
      this._tmpScale.set(ratio, 1, ratio);
      this._tmpMatrix.compose(seg.pos, seg.quat, this._tmpScale);
      this.instMesh.setMatrixAt(activeCount, this._tmpMatrix);
      this._tmpColor.setHex(seg.color);
      this.instMesh.setColorAt(activeCount, this._tmpColor);
      activeCount++;
    }

    if (activeCount > 0 || this.instMesh.count > 0) {
      this.instMesh.count = activeCount;
      if (activeCount > 0) {
        this.instMesh.instanceMatrix.needsUpdate = true;
        if (this.instMesh.instanceColor) this.instMesh.instanceColor.needsUpdate = true;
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
      this.segments[i].active = false;
    }
    this.instMesh.count = 0;
    this.hasLastPos = false;
  }

  dispose() {
    this.clear();
    if (this.scene && this.instMesh) {
      this.scene.remove(this.instMesh);
    }
    this.instMesh?.dispose?.();
    this.geom?.dispose?.();
    this.material?.dispose?.();
  }
}
