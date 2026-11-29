import * as THREE from 'three';
import { createScientistMeshParts } from '../entities/characterMeshes.js';
import { disposeObject3D } from '../utils/dispose.js';
import { BASE_BAY_POS, BASE_CABIN_DOOR_POS } from '../base/garageScene.js';

// ============================================================================
// Last Pulse — Base Discovery Cinematic (End of Level 1)
// Plays inside the real 3D GarageBaseScene right after completing Level 1:
// 1. Vehicle arrives from the valley through the North Gate into the hidden clearing
// 2. Curves around the sunlit yard and parks inside the Lv.1 Makeshift Garage Bay
// 3. Player steps out -> Dr. Selin emerges from the Bilim Kulübesi porch & greets you
// 4. Hero establishing crane shot -> seamless handoff into playable Base Mode!
// ============================================================================

const TOTAL_DURATION = 14.8;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smooth01(v) {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(v) {
  const t = clamp01(v);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(v) {
  const t = clamp01(v);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function seg(t, a, b) {
  return clamp01((t - a) / Math.max(0.0001, b - a));
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class BaseDiscoveryCinematic {
  constructor({ garageBase, sound, onComplete }) {
    this.garageBase = garageBase;
    this.sound = sound;
    this.onComplete = onComplete;

    this.active = false;
    this.finished = false;
    this.time = 0;
    this.firedEvents = new Set();
    this.lastStepTime = -1;
    this.lastDustTime = -1;

    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 180);
    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();

    // Smooth obstacle-free arrival spline from outside North Gate -> South clearing -> Garage Bay!
    this.driveCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 0, -33.0),
        new THREE.Vector3(0.0, 0, -21.0),
        new THREE.Vector3(0.2, 0, -10.0),
        new THREE.Vector3(0.8, 0, 1.0),
        new THREE.Vector3(2.8, 0, 6.2),
        new THREE.Vector3(4.5, 0, 5.4),
        new THREE.Vector3(BASE_BAY_POS.x, 0, 1.4),
        new THREE.Vector3(BASE_BAY_POS.x, 0, BASE_BAY_POS.z),
      ],
      false,
      'catmullrom',
      0.35
    );

    // Reusable DOM overlay (shared with IntroCinematic)
    this.overlayEl = document.getElementById('intro-overlay');
    this.badgeTextEl = document.getElementById('intro-badge-text');
    this.sfxLayer = document.getElementById('intro-sfx-layer');
    this.notesLayer = document.getElementById('intro-notes-layer');
    this.fadeEl = document.getElementById('intro-fade');
    this.progressBarEl = document.getElementById('intro-progress-fill');
    this.captionEl = document.getElementById('intro-caption');

    this.floatingSfx = [];
    this.scientist = null;
    this._savedAtmosphere = null;
    this._defaultBadgeText = this.badgeTextEl ? this.badgeTextEl.textContent : 'GİRİŞ SİNEMATİĞİ — SABAH 05:45';
    this._lastVehPos = new THREE.Vector3();
  }

  get scene() {
    return this.garageBase.scene;
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  start() {
    this.active = true;
    this.finished = false;
    this.time = 0;
    this.firedEvents.clear();
    this.lastStepTime = -1;
    this.lastDustTime = -1;
    this._clearFloatingSfx();

    const gb = this.garageBase;
    // Save base scene atmosphere so we can tint warmly for golden-hour discovery and restore cleanly
    this._savedAtmosphere = {
      bgHex: gb.scene.background ? gb.scene.background.getHex() : 0x5c6e7e,
      fogHex: gb.scene.fog ? gb.scene.fog.color.getHex() : 0x5c6e7e,
      sunColorHex: gb.sunLight.color.getHex(),
      sunIntensity: gb.sunLight.intensity,
      hemiIntensity: gb.hemiLight.intensity,
    };

    // Hide interactive rings during cinematic for clean film framing
    if (gb._doorRingMesh) gb._doorRingMesh.visible = false;
    if (gb._garageBenchRingMesh) gb._garageBenchRingMesh.visible = false;

    // Spawn temporary Dr. Selin actor on cabin porch (removed cleanly on finish)
    this._removeScientist();
    this.scientist = createScientistMeshParts();
    this.scientist.group.position.set(BASE_CABIN_DOOR_POS.x - 1.35, 0.2, BASE_CABIN_DOOR_POS.z);
    this.scientist.group.rotation.y = Math.PI / 2; // +Z local faces +X courtyard
    this.scientist.group.visible = false;
    gb.scene.add(this.scientist.group);

    // Prepare vehicle at start of north approach road with driver inside & headlights illuminated
    gb.vehicle.setDriverVisible(true);
    gb.vehicle.setHandsVisible(false);
    gb.vehicle.setEnvironmentTime(0.42, 0.8, true);
    gb.vehicle.setPose(0, -33.0, Math.PI);
    this._lastVehPos.copy(gb.vehicle.position);

    // Keep player hidden inside vehicle until Beat 3
    gb.player.resetState();
    gb.player.hideInVehicle();
    gb.player.group.visible = false;

    if (this.badgeTextEl) {
      this._defaultBadgeText = this.badgeTextEl.textContent || this._defaultBadgeText;
      this.badgeTextEl.textContent = 'BÖLÜM 1 SONU — YENİ ANA ÜS KEŞFİ';
    }
    if (this.overlayEl) this.overlayEl.classList.remove('hidden');
    if (this.notesLayer) this.notesLayer.innerHTML = '';
    if (this.fadeEl) {
      this.fadeEl.style.background = '#14191f';
      this.fadeEl.style.opacity = '1';
    }
    if (this.progressBarEl) this.progressBarEl.style.width = '0%';
    if (this.captionEl) this.captionEl.textContent = '';

    if (this.sound) {
      this.sound.unlock();
      this.sound.setBgmActive(false);
      this.sound.updateEngine(0.32, true, false);
    }

    this._applyTimeline(0, 0.016);
  }

  skip() {
    if (!this.active || this.finished) return;
    this._finish();
  }

  stop() {
    this.active = false;
    this._cleanupScene();
    if (this.overlayEl) this.overlayEl.classList.add('hidden');
  }

  _finish() {
    if (this.finished) return;
    this.finished = true;
    this.active = false;
    this._cleanupScene();
    if (this.overlayEl) this.overlayEl.classList.add('hidden');
    if (this.onComplete) this.onComplete();
  }

  _removeScientist() {
    if (this.scientist && this.scientist.group) {
      this.garageBase.scene.remove(this.scientist.group);
      disposeObject3D(this.scientist.group);
    }
    this.scientist = null;
  }

  _cleanupScene() {
    const gb = this.garageBase;
    this._removeScientist();
    this._clearFloatingSfx();

    if (this.sound) {
      this.sound.updateEngine(0, false, false);
    }
    if (this.badgeTextEl && this._defaultBadgeText) {
      this.badgeTextEl.textContent = this._defaultBadgeText;
    }
    if (gb._doorRingMesh) gb._doorRingMesh.visible = true;
    if (gb._garageBenchRingMesh) gb._garageBenchRingMesh.visible = true;

    if (this._savedAtmosphere) {
      gb.scene.background?.setHex(this._savedAtmosphere.bgHex);
      gb.scene.fog?.color.setHex(this._savedAtmosphere.fogHex);
      gb.sunLight.color.setHex(this._savedAtmosphere.sunColorHex);
      gb.sunLight.intensity = this._savedAtmosphere.sunIntensity;
      gb.hemiLight.intensity = this._savedAtmosphere.hemiIntensity;
      this._savedAtmosphere = null;
    }

    gb.vehicle.setEnvironmentTime(0, 1.0, false);
    gb.resetVehicleToBay();
    gb.spawnPlayerInYard();
  }

  _clearFloatingSfx() {
    this.floatingSfx.forEach((s) => s.el.remove());
    this.floatingSfx = [];
    if (this.sfxLayer) this.sfxLayer.innerHTML = '';
  }

  _fireOnce(id, fn) {
    if (this.firedEvents.has(id)) return;
    this.firedEvents.add(id);
    fn();
  }

  _setCaption(text) {
    if (this.captionEl && this.captionEl.textContent !== text) {
      this.captionEl.textContent = text;
    }
  }

  _spawnComicSfx(worldPos, text, variant = 'warm', screenOverride = null) {
    if (!this.sfxLayer) return;
    const el = document.createElement('div');
    el.className = `intro-sfx intro-sfx-${variant}`;
    el.textContent = text;
    this.sfxLayer.appendChild(el);
    this.floatingSfx.push({
      el,
      worldPos: worldPos ? worldPos.clone() : null,
      screenOverride,
      age: 0,
      life: variant === 'go' ? 1.8 : 1.35,
    });
  }

  _updateFloatingSfx(dt) {
    for (let i = this.floatingSfx.length - 1; i >= 0; i--) {
      const s = this.floatingSfx[i];
      s.age += dt;
      if (s.age >= s.life) {
        s.el.remove();
        this.floatingSfx.splice(i, 1);
        continue;
      }
      const p = s.age / s.life;
      let sx = window.innerWidth * 0.5;
      let sy = window.innerHeight * 0.34;
      if (s.screenOverride) {
        sx = s.screenOverride.x;
        sy = s.screenOverride.y - p * 26;
      } else if (s.worldPos) {
        this._v1.copy(s.worldPos).project(this.camera);
        if (this._v1.z > 1) {
          s.el.style.opacity = '0';
          continue;
        }
        sx = (this._v1.x * 0.5 + 0.5) * window.innerWidth;
        sy = (-this._v1.y * 0.5 + 0.5) * window.innerHeight - p * 34;
      }
      const scale = p < 0.18 ? 0.55 + (p / 0.18) * 0.55 : 1.1 - (p - 0.18) * 0.14;
      const alpha = p < 0.72 ? 1 : 1 - (p - 0.72) / 0.28;
      s.el.style.left = `${sx.toFixed(1)}px`;
      s.el.style.top = `${sy.toFixed(1)}px`;
      s.el.style.opacity = `${clamp01(alpha).toFixed(3)}`;
      s.el.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    }
  }

  _animatePlayerWalk(player, phase, stride = 0.55) {
    const s = Math.sin(phase);
    if (player.legL) player.legL.rotation.x = s * stride;
    if (player.legR) player.legR.rotation.x = -s * stride;
    if (player.armL) player.armL.rotation.x = -s * stride * 0.72;
    if (player.armR) player.armR.rotation.x = s * stride * 0.72;
  }

  _resetPlayerLimbs(player) {
    if (player.legL) player.legL.rotation.x = 0;
    if (player.legR) player.legR.rotation.x = 0;
    if (player.armL) player.armL.rotation.x = 0;
    if (player.armR) {
      player.armR.rotation.x = 0;
      player.armR.rotation.z = 0;
    }
  }

  update(dt) {
    if (!this.active || this.finished) return;

    this.time += dt;
    const t = this.time;

    if (this.progressBarEl) {
      this.progressBarEl.style.width = `${Math.min(100, (t / TOTAL_DURATION) * 100).toFixed(1)}%`;
    }

    // Smooth fade-in at start & fade-out into playable Base at end
    if (this.fadeEl) {
      let fadeAlpha = 0;
      if (t < 0.85) {
        fadeAlpha = 1 - smooth01(t / 0.85);
      } else if (t > TOTAL_DURATION - 0.85) {
        fadeAlpha = smooth01((t - (TOTAL_DURATION - 0.85)) / 0.85);
      }
      this.fadeEl.style.opacity = fadeAlpha.toFixed(3);
    }

    this.garageBase._tickAmbient(dt);
    this._applyTimeline(t, dt);
    this._updateFloatingSfx(dt);

    if (t >= TOTAL_DURATION) {
      this._finish();
    }
  }

  _applyTimeline(t, dt) {
    const gb = this.garageBase;
    const veh = gb.vehicle;
    const ply = gb.player;

    // Warm golden-hour sunset tint that eases smoothly into the Base's normal Stage 1 sky
    if (this._savedAtmosphere) {
      const settle = smooth01(seg(t, 10.5, 14.0));
      const duskSky = new THREE.Color(0x6d697a);
      const baseSky = new THREE.Color(this._savedAtmosphere.bgHex);
      duskSky.lerp(baseSky, settle);
      gb.scene.background.copy(duskSky);
      gb.scene.fog.color.copy(duskSky);

      const warmSun = new THREE.Color(0xffcfa0);
      const baseSun = new THREE.Color(this._savedAtmosphere.sunColorHex);
      warmSun.lerp(baseSun, settle);
      gb.sunLight.color.copy(warmSun);
      gb.sunLight.intensity = THREE.MathUtils.lerp(1.18, this._savedAtmosphere.sunIntensity, settle);
      gb.hemiLight.intensity = THREE.MathUtils.lerp(0.66, this._savedAtmosphere.hemiIntensity, settle);
    }

    // -----------------------------------------------------------------------
    // BEAT 1 & 2 (0.0s – 7.2s): ARRIVE THROUGH NORTH GATE & PARK IN GARAGE BAY
    // -----------------------------------------------------------------------
    if (t < 7.2) {
      const driveU = easeOutCubic(seg(t, 0.0, 7.0));
      this.driveCurve.getPointAt(driveU, this._v1);
      const lookAheadU = Math.min(1, driveU + 0.015);
      this.driveCurve.getPointAt(lookAheadU, this._v2);

      // Compute forward yaw matching EscapeVehicle (-Z forward when yaw = 0)
      const dx = this._v2.x - this._v1.x;
      const dz = this._v2.z - this._v1.z;
      let targetYaw = 0;
      if (Math.hypot(dx, dz) > 0.001) {
        targetYaw = Math.atan2(-dx, -dz);
      }
      // Smoothly straighten into exact bay alignment (yaw = 0) at final parking moment
      if (driveU > 0.9) {
        targetYaw = lerpAngle(targetYaw, 0, smooth01((driveU - 0.9) / 0.1));
      }

      const stepDist = this._v1.distanceTo(this._lastVehPos);
      this._lastVehPos.copy(this._v1);
      const approxSpeed = dt > 0.0001 ? stepDist / dt : 0;

      veh.setPose(this._v1.x, this._v1.z, targetYaw);
      // Spin visual wheels smoothly as the truck rolls into the yard
      if (veh.wheelMeshes && veh.wheelMeshes.length > 0) {
        const wRad = Math.max(0.32, veh.currentWheelRadius || 0.44);
        veh.wheelSpin = (veh.wheelSpin || 0) + stepDist / wRad;
        for (let i = 0; i < veh.wheelMeshes.length; i++) {
          veh.wheelMeshes[i].rotation.x = -veh.wheelSpin;
        }
      }

      // Soft gravel dust puffs behind tires while moving
      if (approxSpeed > 1.8 && t - this.lastDustTime > 0.22) {
        this.lastDustTime = t;
        gb.particles.spawnSmoke(
          new THREE.Vector3(this._v1.x, 0.22, this._v1.z),
          false
        );
      }

      if (this.sound) {
        const engLoad = t < 6.8 ? Math.max(0.12, Math.min(0.52, approxSpeed / 20)) : 0;
        this.sound.updateEngine(engLoad, t < 6.9, false);
      }

      if (t < 3.6) {
        this._setCaption('Vadi hattını aştıktan sonra ormanın derinliklerinde gizli bir sığınak beliriyor...');
        const p = smooth01(seg(t, 0.0, 3.6));
        this._camPos.set(
          THREE.MathUtils.lerp(-7.2, -5.8, p),
          THREE.MathUtils.lerp(2.4, 3.5, p),
          THREE.MathUtils.lerp(-14.5, -5.5, p)
        );
        this._camLook.set(this._v1.x, 1.35, this._v1.z);
      } else {
        this._setCaption('Paslı bir sundurma, sıcacık bir kamp ateşi ve terk edilmemiş bir kulübe...');
        const p = easeInOutQuad(seg(t, 3.6, 7.2));
        this._camPos.set(
          THREE.MathUtils.lerp(-5.8, 9.8, p),
          THREE.MathUtils.lerp(3.5, 4.1, p),
          THREE.MathUtils.lerp(-5.5, 10.6, p)
        );
        this._camLook.set(
          THREE.MathUtils.lerp(this._v1.x, 1.4, p),
          THREE.MathUtils.lerp(1.3, 1.5, p),
          THREE.MathUtils.lerp(this._v1.z, -1.0, p)
        );
      }

      if (t >= 1.5) {
        this._fireOnce('gatePass', () => {
          if (this.sound) this.sound.playPickup();
        });
      }
      if (t >= 6.85) {
        this._fireOnce('parkStop', () => {
          if (this.sound) this.sound.updateEngine(0, false, false);
          this._spawnComicSfx(
            new THREE.Vector3(BASE_BAY_POS.x, 2.5, BASE_BAY_POS.z),
            'PARK EDİLDİ!',
            'warm'
          );
        });
      }
    }

    // -----------------------------------------------------------------------
    // BEAT 3 (7.2s – 11.4s): STEP OUT & MEET DR. SELIN AT THE CABIN PORCH
    // -----------------------------------------------------------------------
    else if (t < 11.4) {
      veh.setPose(BASE_BAY_POS.x, BASE_BAY_POS.z, 0);
      veh.setDriverVisible(false);
      veh.setEnvironmentTime(0.18, 0.9, false);

      this._fireOnce('doorExit', () => {
        if (this.sound) {
          this.sound.updateEngine(0, false, false);
          this.sound.playDoorToggle(false);
        }
        ply.group.visible = true;
        if (ply.headGroup) ply.headGroup.visible = true;
        ply.spawnAt(new THREE.Vector3(1.6, 0, -1.5), Math.PI * 0.55);
      });

      // Player walks from beside truck (1.6, 0, -1.5) into courtyard (-1.4, 0, 1.2) facing Cabin
      const walkU = easeInOutQuad(seg(t, 7.35, 9.25));
      const px = THREE.MathUtils.lerp(1.6, -1.4, walkU);
      const pz = THREE.MathUtils.lerp(-1.5, 1.2, walkU);
      const faceCabinYaw = Math.atan2(-(BASE_CABIN_DOOR_POS.x - px), -(BASE_CABIN_DOOR_POS.z - pz));
      ply.position.set(px, 0, pz);
      ply.yaw = faceCabinYaw;
      ply.group.position.set(px, 0, pz);
      ply.group.rotation.y = faceCabinYaw;

      if (t < 9.25) {
        this._animatePlayerWalk(ply, (t - 7.35) * 9.0, 0.52);
        if (t - this.lastStepTime > 0.38) {
          this.lastStepTime = t;
          if (this.sound) this.sound.playFootstep(false);
        }
      } else {
        this._resetPlayerLimbs(ply);
      }

      // Dr. Selin opens cabin door, steps onto the lit porch, and waves warmly!
      if (t >= 7.8 && this.scientist) {
        this._fireOnce('selinAppear', () => {
          this.scientist.group.visible = true;
          if (this.sound) this.sound.playCabinDoorCreak();
        });
        const sWalk = easeOutCubic(seg(t, 7.8, 9.1));
        const sx = THREE.MathUtils.lerp(BASE_CABIN_DOOR_POS.x - 1.2, BASE_CABIN_DOOR_POS.x + 0.55, sWalk);
        const sy = sWalk < 0.6 ? 0.2 : THREE.MathUtils.lerp(0.2, 0.0, (sWalk - 0.6) / 0.4);
        const sz = BASE_CABIN_DOOR_POS.z + 0.15;
        this.scientist.group.position.set(sx, sy, sz);
        // Face toward the player in the courtyard (+Z local -> world angle)
        const sYaw = Math.atan2(px - sx, pz - sz);
        this.scientist.group.rotation.y = sYaw;

        if (t >= 8.7) {
          this._fireOnce('selinGreet', () => {
            if (this.sound) this.sound.playRescue();
            this._spawnComicSfx(new THREE.Vector3(sx, 2.35, sz), 'HOŞ GELDİN!', 'go');
          });
          // Warm right-hand wave!
          this.scientist.armR.rotation.x = -2.45;
          this.scientist.armR.rotation.z = 0.35 + Math.sin((t - 8.7) * 9.5) * 0.36;
          this.scientist.headGroup.rotation.z = Math.sin((t - 8.7) * 4.0) * 0.08;
        }
      }

      if (t < 9.4) {
        this._setCaption("Dr. Selin: 'Başardın! Vadiyi geçip bu sığınağa ulaşabilen ilk kişisin!'");
      } else {
        this._setCaption("Dr. Selin: 'Burası artık Ana Üssümüz. Ganimetlerinle üssü ve aracını güçlendirelim!'");
      }

      // Smooth over-the-shoulder two-shot framing player and Dr. Selin on the lit cabin porch
      const camU = smooth01(seg(t, 7.2, 11.4));
      this._camPos.set(
        THREE.MathUtils.lerp(4.6, 1.9, camU),
        THREE.MathUtils.lerp(2.7, 2.15, camU),
        THREE.MathUtils.lerp(4.8, 4.1, camU)
      );
      this._camLook.set(
        THREE.MathUtils.lerp(-2.5, BASE_CABIN_DOOR_POS.x + 0.4, camU),
        THREE.MathUtils.lerp(1.45, 1.55, camU),
        THREE.MathUtils.lerp(-0.5, BASE_CABIN_DOOR_POS.z, camU)
      );
    }

    // -----------------------------------------------------------------------
    // BEAT 4 (11.4s – 14.8s): HERO ESTABLISHING CRANE SHOT OF THE ENTIRE BASE
    // -----------------------------------------------------------------------
    else {
      this._resetPlayerLimbs(ply);
      ply.position.set(-1.4, 0, 1.8);
      ply.yaw = 0;
      ply.group.position.set(-1.4, 0, 1.8);
      ply.group.rotation.y = 0;

      if (this.scientist) {
        this.scientist.armR.rotation.x = -2.2;
        this.scientist.armR.rotation.z = 0.3 + Math.sin(t * 7.5) * 0.25;
      }

      this._fireOnce('baseUnlockedBanner', () => {
        if (this.sound) this.sound.playVictory();
        gb.spawnUpgradeCelebration();
        this._spawnComicSfx(null, 'ANA ÜS KEŞFEDİLDİ!', 'go', {
          x: window.innerWidth * 0.5,
          y: window.innerHeight * 0.3,
        });
      });

      this._setCaption('ANA ÜS AÇILDI: Derme Çatma Baraka — Artık seferler arasında üssünü ve garajını yönetebilirsin!');

      const craneU = easeInOutQuad(seg(t, 11.4, 14.8));
      this._camPos.set(
        THREE.MathUtils.lerp(1.9, 9.6, craneU),
        THREE.MathUtils.lerp(2.15, 7.2, craneU),
        THREE.MathUtils.lerp(4.1, 14.8, craneU)
      );
      this._camLook.set(
        THREE.MathUtils.lerp(-3.5, -0.6, craneU),
        THREE.MathUtils.lerp(1.55, 1.6, craneU),
        THREE.MathUtils.lerp(-2.0, -2.5, craneU)
      );
    }

    // Keep sun shadows centered nicely on the compound
    gb.sunLight.position.set(16, 26, 20);
    gb.sunLight.target.position.set(-1, 0, -2);
    gb.sunLight.target.updateMatrixWorld();

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
  }
}
