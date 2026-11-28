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
  }

  toggleMode() {
    this.mode = this.mode === 'top3p' ? 'fp' : 'top3p';
    this.initialized = false; // Snap crisply when switching camera mode
    return this.mode;
  }

  shake(intensity = 0.45, duration = 0.25) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(dt, { inVehicle, vehicle, player }) {
    let desiredPos = new THREE.Vector3();
    let desiredLook = new THREE.Vector3();

    if (this.mode === 'fp') {
      const pose = inVehicle ? vehicle.getCockpitPose() : player.getFirstPersonPose();
      desiredPos.copy(pose.eye);
      desiredLook.copy(pose.look);
    } else if (inVehicle) {
      // Stylized elevated 3rd-person valley view (angled top-down showing road ahead & pursuing zombies!)
      const fwdX = -Math.sin(vehicle.yaw);
      const fwdZ = -Math.cos(vehicle.yaw);
      const speedLook = Math.min(6.5, Math.max(0, vehicle.speed) * 0.26);

      // Blend smoothly between heading-behind and valley-south-up so sharp patika turns stay clear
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
      // Cozy closer elevated 3rd-person view when exploring camps on foot
      desiredPos.set(player.position.x, player.position.y + 13.5, player.position.z + 11.8);
      desiredLook.set(player.position.x, player.position.y + 1.0, player.position.z - 2.2);
    }

    if (!this.initialized) {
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
