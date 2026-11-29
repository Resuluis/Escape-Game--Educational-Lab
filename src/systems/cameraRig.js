import { getTerrainHeight } from '../world/terrain.js';
import * as THREE from 'three';

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'top3p'; // 'top3p' (elevated 3rd-person) | 'fp' (1st-person)
    this.currentPos = new THREE.Vector3();
    this.currentLook = new THREE.Vector3();
    this.initialized = false;
    this.shakeTime = 0;
    this.shakeIntensity = 0;

    // 1st-person driver head look angles & user-adjustable cockpit FOV (- / + keys)
    this.headYaw = 0;
    this.headPitch = 0;
    this.cockpitFov = 64;
  }

  toggleMode() {
    this.mode = this.mode === 'top3p' ? 'fp' : 'top3p';
    this.initialized = false;
    if (this.mode === 'fp') this.resetHeadLook();
    return this.mode;
  }

  resetHeadLook() {
    this.headYaw = 0;
    this.headPitch = 0;
  }

  adjustCockpitFov(delta) {
    this.cockpitFov = THREE.MathUtils.clamp(this.cockpitFov + delta, 46, 88);
    return Math.round(this.cockpitFov);
  }

  addHeadLook(dYaw, dPitch) {
    this.headYaw = THREE.MathUtils.clamp(this.headYaw + dYaw, -2.85, 2.85);
    this.headPitch = THREE.MathUtils.clamp(this.headPitch + dPitch, -0.68, 0.62);
  }

  updateHeadLookFromInput(dt, input) {
    if (!input) return;
    let dYaw = 0;
    let dPitch = 0;
    if (input.lookLeft) dYaw += 2.35 * dt;
    if (input.lookRight) dYaw -= 2.35 * dt;
    if (input.lookUp) dPitch += 1.65 * dt;
    if (input.lookDown) dPitch -= 1.65 * dt;
    if (dYaw !== 0 || dPitch !== 0) {
      this.addHeadLook(dYaw, dPitch);
    }
    if (input.fovOut) this.adjustCockpitFov(36 * dt);
    if (input.fovIn) this.adjustCockpitFov(-36 * dt);
  }

  shake(intensity = 0.45, duration = 0.25) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(dt, { inVehicle, vehicle, player, overridePose = null }) {
    if (!this._desiredPos) {
      this._desiredPos = new THREE.Vector3();
      this._desiredLook = new THREE.Vector3();
    }
    const desiredPos = this._desiredPos;
    const desiredLook = this._desiredLook;

    const nitroOn = !!(inVehicle && vehicle && vehicle.nitroActive);
    const fpBase = this.cockpitFov;
    const targetFov = this.mode === 'fp' && inVehicle ? (nitroOn ? Math.min(94, fpBase + 8) : fpBase) : nitroOn ? 60 : 54;
    const targetNear = this.mode === 'fp' ? 0.08 : 0.2;
    let projDirty = false;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 10));
      projDirty = true;
    }
    if (Math.abs(this.camera.near - targetNear) > 0.01) {
      this.camera.near = targetNear;
      projDirty = true;
    }
    if (projDirty) this.camera.updateProjectionMatrix();

    if (overridePose) {
      desiredPos.copy(overridePose.eye);
      desiredLook.copy(overridePose.look);
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
      this.camera.position.copy(desiredPos);
      this.camera.lookAt(desiredLook);
      return;
    }

    if (this.mode === 'fp') {
      const seatShiftZ = (this.cockpitFov - 64) * 0.0055; // Wider angle sits slightly back; zoomed sits slightly forward
      const pose = inVehicle
        ? vehicle.getCockpitPose(this.headYaw, this.headPitch, seatShiftZ)
        : player.getFirstPersonPose();
      desiredPos.copy(pose.eye);
      desiredLook.copy(pose.look);
    } else if (inVehicle) {
      const fwdX = -Math.sin(vehicle.yaw);
      const fwdZ = -Math.cos(vehicle.yaw);
      const speedLook = Math.min(6.5, Math.max(0, vehicle.speed) * 0.26);

      const offsetX = -fwdX * 11.2;
      const offsetZ = 14.8 + -fwdZ * 5.2;
      const height = 16.2 + Math.min(3.2, Math.abs(vehicle.speed) * 0.11);

      const lookX = vehicle.position.x + fwdX * (5.2 + speedLook);
      const lookZ = vehicle.position.z + fwdZ * (5.2 + speedLook) - 2.0;
      const lookGroundY = vehicle._getTerrainHeight ? vehicle._getTerrainHeight(lookX, lookZ) : getTerrainHeight(lookX, lookZ);
      const lookY = THREE.MathUtils.lerp(vehicle.position.y, lookGroundY, 0.55) + 1.0;

      desiredPos.set(
        vehicle.position.x + offsetX * 0.72,
        vehicle.position.y + height,
        vehicle.position.z + offsetZ
      );
      desiredLook.set(lookX, lookY, lookZ);
    } else {
      desiredPos.set(player.position.x, player.position.y + 13.5, player.position.z + 11.8);
      desiredLook.set(player.position.x, player.position.y + 1.0, player.position.z - 2.2);
    }

    if (!this.initialized || (this.mode === 'fp' && inVehicle)) {
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
      this.initialized = true;
    } else {
      const lerpFactor = this.mode === 'fp' ? Math.min(1, dt * 18) : Math.min(1, dt * 7.8);
      this.currentPos.lerp(desiredPos, lerpFactor);
      this.currentLook.lerp(desiredLook, Math.min(1, dt * 10.5));
    }

    this.camera.position.copy(this.currentPos);

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const mag = this.shakeIntensity * (this.shakeTime > 0 ? 1 : 0);
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.currentLook);
  }
}
