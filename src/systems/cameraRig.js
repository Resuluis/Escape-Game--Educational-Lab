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

    // 1st-person driver head look angles (radians relative to vehicle forward)
    this.headYaw = 0;
    this.headPitch = 0;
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
  }

  shake(intensity = 0.45, duration = 0.25) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(dt, { inVehicle, vehicle, player, overridePose = null }) {
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    const nitroOn = !!(inVehicle && vehicle && vehicle.nitroActive);
    const targetFov = this.mode === 'fp' && inVehicle ? (nitroOn ? 72 : 64) : nitroOn ? 60 : 54;
    const targetNear = this.mode === 'fp' ? 0.08 : 0.2;
    let projDirty = false;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8));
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
      const pose = inVehicle
        ? vehicle.getCockpitPose(this.headYaw, this.headPitch)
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

      desiredPos.set(
        vehicle.position.x + offsetX * 0.72,
        vehicle.position.y + height,
        vehicle.position.z + offsetZ
      );
      desiredLook.set(
        vehicle.position.x + fwdX * (5.2 + speedLook),
        vehicle.position.y + 1.0,
        vehicle.position.z + fwdZ * (5.2 + speedLook) - 2.0
      );
    } else {
      desiredPos.set(player.position.x, player.position.y + 13.5, player.position.z + 11.8);
      desiredLook.set(player.position.x, player.position.y + 1.0, player.position.z - 2.2);
    }

    if (!this.initialized || (this.mode === 'fp' && inVehicle)) {
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
      this.initialized = true;
    } else {
      const lerpFactor = this.mode === 'fp' ? Math.min(1, dt * 18) : Math.min(1, dt * 6.2);
      this.currentPos.lerp(desiredPos, lerpFactor);
      this.currentLook.lerp(desiredLook, Math.min(1, dt * 8.5));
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
