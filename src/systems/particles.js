import * as THREE from 'three';

const MAX_DUST = 240;
const MAX_STAR = 240;
const MAX_TRACKS = 160;
const MAX_RINGS = 16;

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.rings = [];

    this.dustGeo = new THREE.DodecahedronGeometry(0.32, 0);
    this.starGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.ringGeo = new THREE.RingGeometry(0.85, 1.0, 28);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.trackGeo = new THREE.PlaneGeometry(0.46, 1.12);
    this.trackGeo.rotateX(-Math.PI / 2);

    this._dustMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this._starMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
    });
    this._trackMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this._dustInst = new THREE.InstancedMesh(this.dustGeo, this._dustMat, MAX_DUST);
    this._dustInst.frustumCulled = false;
    this._dustInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._dustInst.count = 0;

    this._starInst = new THREE.InstancedMesh(this.starGeo, this._starMat, MAX_STAR);
    this._starInst.frustumCulled = false;
    this._starInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._starInst.count = 0;

    this._trackInst = new THREE.InstancedMesh(this.trackGeo, this._trackMat, MAX_TRACKS);
    this._trackInst.frustumCulled = false;
    this._trackInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._trackInst.count = 0;

    // Pre-allocate instanceColor buffers once so WebGL shaders never recompile on first spawn
    const initColor = new THREE.Color(0xffffff);
    this._dustInst.setColorAt(0, initColor);
    this._starInst.setColorAt(0, initColor);
    this._trackInst.setColorAt(0, initColor);

    this.scene.add(this._dustInst, this._starInst, this._trackInst);

    this._dustPool = this._makePool(MAX_DUST);
    this._dustCount = 0;
    this._starPool = this._makePool(MAX_STAR);
    this._starCount = 0;

    this._tracks = [];
    this._trackCursor = 0;

    this._dummy = new THREE.Object3D();
    this._tmpColor = new THREE.Color();
    this._tmpDir = new THREE.Vector3();
  }

  _makePool(size) {
    const arr = new Array(size);
    for (let i = 0; i < size; i++) {
      arr[i] = {
        px: 0, py: 0, pz: 0,
        rx: 0, ry: 0,
        vx: 0, vy: 0, vz: 0,
        scale: 1,
        life: 0,
        maxLife: 1,
        grow: 0,
        spin: 0,
        gravity: 0,
        color: 0xffffff,
      };
    }
    return arr;
  }

  _emit(isStar, px, py, pz, vx, vy, vz, scale, life, maxLife, grow, spin, gravity, color) {
    const pool = isStar ? this._starPool : this._dustPool;
    const cap = isStar ? MAX_STAR : MAX_DUST;
    let count = isStar ? this._starCount : this._dustCount;
    let slot;
    if (count < cap) {
      slot = pool[count];
      if (isStar) this._starCount = count + 1;
      else this._dustCount = count + 1;
    } else {
      // Overwrite oldest entry cleanly when pool is saturated
      slot = pool[0];
    }
    slot.px = px; slot.py = py; slot.pz = pz;
    slot.rx = 0; slot.ry = Math.random() * Math.PI * 2;
    slot.vx = vx; slot.vy = vy; slot.vz = vz;
    slot.scale = scale;
    slot.life = life;
    slot.maxLife = maxLife;
    slot.grow = grow;
    slot.spin = spin;
    slot.gravity = gravity;
    slot.color = color;
  }

  spawnDust(pos, count = 2, color = 0xe6d7ba) {
    for (let i = 0; i < count; i++) {
      this._emit(
        false,
        pos.x + (Math.random() - 0.5) * 1.1,
        pos.y + 0.35,
        pos.z + (Math.random() - 0.5) * 1.1,
        (Math.random() - 0.5) * 1.6,
        1.2 + Math.random() * 1.2,
        (Math.random() - 0.5) * 1.6,
        0.65 + Math.random() * 0.7,
        0.55 + Math.random() * 0.25,
        0.8,
        1.5,
        2.0,
        0,
        color
      );
    }
  }

  // Dark cartoon engine smoke rising from a broken-down pickup hood (or cabin chimney!)
  spawnSmoke(pos, dark = true) {
    this._emit(
      false,
      pos.x + (Math.random() - 0.5) * 0.45,
      pos.y,
      pos.z + (Math.random() - 0.5) * 0.45,
      (Math.random() - 0.5) * 0.6,
      2.2 + Math.random() * 1.1,
      (Math.random() - 0.5) * 0.6,
      0.55 + Math.random() * 0.35,
      1.05,
      1.05,
      1.65,
      1.4,
      0,
      dark ? 0x4b5258 : 0xd6d2c7
    );
  }

  // Heavy mud clods spraying off tires in boggy mud pits
  spawnMudSplash(pos, count = 3) {
    for (let i = 0; i < count; i++) {
      this._emit(
        false,
        pos.x + (Math.random() - 0.5) * 1.4,
        pos.y + 0.28,
        pos.z + (Math.random() - 0.5) * 1.2,
        (Math.random() - 0.5) * 4.2,
        2.6 + Math.random() * 2.2,
        (Math.random() - 0.5) * 4.2,
        0.45 + Math.random() * 0.45,
        0.55 + Math.random() * 0.2,
        0.75,
        -0.35,
        7.5,
        11.0,
        i % 2 === 0 ? 0x523b26 : 0x3f2d1d
      );
    }
  }

  // Clean cartoon cloud poof when a knocked-out zombie vanishes
  spawnKoPoof(pos) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this._emit(
        i % 2 !== 0,
        pos.x + Math.cos(a) * 0.35,
        pos.y + 0.45,
        pos.z + Math.sin(a) * 0.35,
        Math.cos(a) * 2.6,
        2.2 + Math.random() * 1.4,
        Math.sin(a) * 2.6,
        0.85,
        0.55,
        0.55,
        1.1,
        5.5,
        0,
        i % 2 === 0 ? 0xf5efe2 : 0xfacc15
      );
    }
  }

  // Playful non-gory cartoon stars on bumper bonk or pickup!
  spawnBurst(pos, color = 0xfacc15, count = 7) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 3.2 + Math.random() * 3.5;
      this._emit(
        true,
        pos.x,
        pos.y + 1.2,
        pos.z,
        Math.cos(angle) * spd,
        3.8 + Math.random() * 2.5,
        Math.sin(angle) * spd,
        1.0,
        0.65,
        0.65,
        -0.6,
        8.5,
        9.5,
        color
      );
    }
  }

  // Nitro exhaust flame sparks (cyan core + hot orange tail)
  spawnNitroFlame(pos, backwardDir, count = 2, dualExhaust = false) {
    for (let i = 0; i < count; i++) {
      const hot = i % 2 === 0;
      const color = hot ? (dualExhaust ? 0x38f2ff : 0x60a5fa) : 0xf97316;
      const sc = dualExhaust ? 0.8 + Math.random() * 0.45 : 0.6 + Math.random() * 0.35;
      const speed = 7 + Math.random() * 5;
      this._emit(
        true,
        pos.x + (Math.random() - 0.5) * 0.14,
        pos.y + (Math.random() - 0.5) * 0.12,
        pos.z + (Math.random() - 0.5) * 0.14,
        backwardDir.x * speed + (Math.random() - 0.5) * 1.4,
        0.5 + Math.random() * 1.1,
        backwardDir.z * speed + (Math.random() - 0.5) * 1.4,
        sc,
        0.18 + Math.random() * 0.12,
        0.28,
        -1.4,
        8,
        0,
        color
      );
    }
  }

  // White-grey tire rubber smoke for launches, nitro launches & drifting
  spawnTireSmoke(pos, count = 1, nitroLaunch = false) {
    for (let i = 0; i < count; i++) {
      const s = nitroLaunch ? 0.75 + Math.random() * 0.5 : 0.55 + Math.random() * 0.4;
      this._emit(
        false,
        pos.x + (Math.random() - 0.5) * 0.32,
        pos.y + 0.16,
        pos.z + (Math.random() - 0.5) * 0.32,
        (Math.random() - 0.5) * 1.4,
        0.95 + Math.random() * 0.85,
        (Math.random() - 0.5) * 1.4,
        s,
        nitroLaunch ? 0.65 : 0.52,
        nitroLaunch ? 0.65 : 0.52,
        1.85,
        2.4,
        0,
        nitroLaunch ? (i % 2 === 0 ? 0xf1f5f9 : 0xbae6fd) : 0xe5e7eb
      );
    }
  }

  // Flat tire skid / mud track decal on terrain (pooled in single InstancedMesh)
  spawnTireTrack(pos, yaw, isMud = false) {
    const color = isMud ? 0x3b2a1a : 0x1b1d20;
    if (this._tracks.length < MAX_TRACKS) {
      this._tracks.push({
        px: pos.x,
        py: pos.y + 0.04,
        pz: pos.z,
        yaw,
        life: 5.5,
        maxLife: 5.5,
        color,
      });
    } else {
      const tr = this._tracks[this._trackCursor];
      this._trackCursor = (this._trackCursor + 1) % MAX_TRACKS;
      tr.px = pos.x;
      tr.py = pos.y + 0.04;
      tr.pz = pos.z;
      tr.yaw = yaw;
      tr.life = 5.5;
      tr.maxLife = 5.5;
      tr.color = color;
    }
  }

  // Cyan sonic repulsor ring wave
  spawnSonicRing(pos, maxRadius = 13.5, color = 0x38f2ff) {
    if (this.rings.length >= MAX_RINGS) {
      const old = this.rings.shift();
      this.scene.remove(old.mesh);
      old.mesh.material.dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(pos.x, pos.y + 0.55, pos.z);
    mesh.scale.setScalar(1.2);
    this.scene.add(mesh);

    this.rings.push({
      mesh,
      life: 0.55,
      maxLife: 0.55,
      maxRadius,
    });
  }

  // Wood splinters and green foliage chunks burst when a tree snaps
  spawnWoodSplinters(pos, count = 14) {
    const colors = [0x5c3c28, 0x825433, 0x945d36, 0x7fa030, 0x9fc435];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.5;
      this._emit(
        i % 2 !== 0,
        pos.x + (Math.random() - 0.5) * 0.8,
        pos.y + 0.8 + Math.random() * 1.5,
        pos.z + (Math.random() - 0.5) * 0.8,
        Math.cos(angle) * spd,
        3.5 + Math.random() * 4.0,
        Math.sin(angle) * spd,
        0.35 + Math.random() * 0.45,
        0.75 + Math.random() * 0.35,
        1.1,
        -0.2,
        10.0,
        12.0,
        colors[i % colors.length]
      );
    }
  }

  // Şişe kırılması cam parçacıkları
  spawnGlassShatter(pos, count = 8) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 2.8 + Math.random() * 3.4;
      this._emit(
        true,
        pos.x,
        Math.max(0.25, pos.y + 0.35),
        pos.z,
        Math.cos(angle) * spd,
        3.2 + Math.random() * 2.4,
        Math.sin(angle) * spd,
        0.5 + Math.random() * 0.45,
        0.52,
        0.52,
        -0.45,
        11.0,
        13.5,
        i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe
      );
    }
  }

  // Cyan and white river water droplet splash
  spawnWaterSplash(pos, count = 8) {
    for (let i = 0; i < count; i++) {
      this._emit(
        false,
        pos.x + (Math.random() - 0.5) * 1.2,
        pos.y + 0.15,
        pos.z + (Math.random() - 0.5) * 1.2,
        (Math.random() - 0.5) * 3.5,
        2.5 + Math.random() * 3.0,
        (Math.random() - 0.5) * 3.5,
        0.28 + Math.random() * 0.32,
        0.55 + Math.random() * 0.25,
        0.8,
        -0.2,
        6.0,
        11.5,
        i % 2 === 0 ? 0x62b6e8 : 0xebf8ff
      );
    }
  }

  // Ateş çemberi yükselen sıcak kıvılcımlar
  spawnEmber(pos) {
    this._emit(
      true,
      pos.x + (Math.random() - 0.5) * 0.35,
      pos.y,
      pos.z + (Math.random() - 0.5) * 0.35,
      (Math.random() - 0.5) * 0.65,
      1.8 + Math.random() * 1.4,
      (Math.random() - 0.5) * 0.65,
      0.35 + Math.random() * 0.25,
      0.75,
      0.75,
      -0.28,
      4.5,
      0,
      Math.random() < 0.5 ? 0xfb923c : 0xfde047
    );
  }

  // Çamur veya bataklık adım sıçraması
  spawnFootSplash(pos, color = 0x523b26, count = 2) {
    for (let i = 0; i < count; i++) {
      this._emit(
        false,
        pos.x + (Math.random() - 0.5) * 0.45,
        pos.y + 0.14,
        pos.z + (Math.random() - 0.5) * 0.45,
        (Math.random() - 0.5) * 2.0,
        1.8 + Math.random() * 1.1,
        (Math.random() - 0.5) * 2.0,
        0.32 + Math.random() * 0.22,
        0.42,
        0.42,
        -0.35,
        5.0,
        9.5,
        color
      );
    }
  }

  // Pyro zombi alev püskürtme jeti (fromPos -> toPos)
  spawnFlameJet(fromPos, toPos, count = 14) {
    const dir = this._tmpDir.set(
      toPos.x - fromPos.x,
      (toPos.y + 0.7) - (fromPos.y + 1.35),
      toPos.z - fromPos.z
    );
    const dist = Math.max(1.5, dir.length());
    dir.normalize();
    const colors = [0xff4500, 0xf97316, 0xfacc15, 0xdc2626];

    for (let i = 0; i < count; i++) {
      const t = (i / count) * 0.35;
      const spd = Math.min(20, dist * 1.9) + Math.random() * 3.5;
      this._emit(
        i % 3 !== 0,
        fromPos.x + dir.x * t * dist + (Math.random() - 0.5) * 0.25,
        fromPos.y + 1.35 + dir.y * t * dist + (Math.random() - 0.5) * 0.2,
        fromPos.z + dir.z * t * dist + (Math.random() - 0.5) * 0.25,
        dir.x * spd + (Math.random() - 0.5) * 1.8,
        dir.y * spd + 0.6 + Math.random() * 1.2,
        dir.z * spd + (Math.random() - 0.5) * 1.8,
        0.55 + Math.random() * 0.45,
        0.42 + Math.random() * 0.22,
        0.64,
        1.15,
        8.0,
        0,
        colors[i % colors.length]
      );
    }
  }

  // Yanan araç kaputu alev + koyu duman parçacıkları
  spawnVehicleFire(pos, count = 3) {
    const colors = [0xff4500, 0xf97316, 0xfde047];
    for (let i = 0; i < count; i++) {
      const isSmoke = i === count - 1 && Math.random() < 0.65;
      this._emit(
        !isSmoke,
        pos.x + (Math.random() - 0.5) * 1.05,
        pos.y + 0.2 + Math.random() * 0.35,
        pos.z + (Math.random() - 0.5) * 1.05,
        (Math.random() - 0.5) * 1.1,
        (isSmoke ? 2.8 : 2.3) + Math.random() * 1.6,
        (Math.random() - 0.5) * 1.1,
        isSmoke ? 0.68 : 0.5 + Math.random() * 0.45,
        isSmoke ? 0.9 : 0.48 + Math.random() * 0.22,
        isSmoke ? 0.9 : 0.7,
        isSmoke ? 1.5 : -0.45,
        6.5,
        0,
        isSmoke ? 0x2b2d30 : colors[Math.floor(Math.random() * 3)]
      );
    }
  }

  // Yangın söndürme tüpü beyaz CO2 köpük püskürtmesi
  spawnExtinguisherFoam(fromPos, toPos, count = 6) {
    const dir = this._tmpDir
      .set(toPos.x - fromPos.x, (toPos.y + 0.4) - (fromPos.y + 1.15), toPos.z - fromPos.z)
      .normalize();
    for (let i = 0; i < count; i++) {
      const spd = 6.5 + Math.random() * 3.5;
      this._emit(
        false,
        fromPos.x + dir.x * 0.55 + (Math.random() - 0.5) * 0.18,
        fromPos.y + 1.12 + (Math.random() - 0.5) * 0.14,
        fromPos.z + dir.z * 0.55 + (Math.random() - 0.5) * 0.18,
        dir.x * spd + (Math.random() - 0.5) * 1.6,
        dir.y * spd + 0.4 + Math.random() * 0.9,
        dir.z * spd + (Math.random() - 0.5) * 1.6,
        0.35 + Math.random() * 0.28,
        0.42 + Math.random() * 0.18,
        0.6,
        1.9,
        4.5,
        0,
        i % 2 === 0 ? 0xf8fafc : 0xe0f2fe
      );
    }
  }

  _updateInstancedPool(pool, count, inst, dt) {
    const dummy = this._dummy;
    const tmpColor = this._tmpColor;
    let i = 0;
    while (i < count) {
      const p = pool[i];
      p.life -= dt;
      if (p.life <= 0) {
        count--;
        if (i < count) {
          pool[i] = pool[count];
          pool[count] = p;
        }
        continue;
      }
      if (p.gravity) p.vy -= p.gravity * dt;
      p.px += p.vx * dt;
      p.py += p.vy * dt;
      p.pz += p.vz * dt;
      p.ry += p.spin * dt;
      p.rx += p.spin * 0.7 * dt;
      p.scale = Math.max(0.06, p.scale + p.grow * dt);
      const t = p.life / p.maxLife;
      // Smooth shrink fade on tail end since InstancedMesh shares 1 opacity
      const visScale = p.scale * (t < 0.35 ? t / 0.35 : 1);

      dummy.position.set(p.px, p.py, p.pz);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.setScalar(Math.max(0.01, visScale));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(p.color);
      inst.setColorAt(i, tmpColor);
      i++;
    }
    inst.count = count;
    if (count > 0) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }
    return count;
  }

  update(dt) {
    if (this._dustCount > 0 || this._dustInst.count > 0) {
      this._dustCount = this._updateInstancedPool(this._dustPool, this._dustCount, this._dustInst, dt);
    }
    if (this._starCount > 0 || this._starInst.count > 0) {
      this._starCount = this._updateInstancedPool(this._starPool, this._starCount, this._starInst, dt);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const rad = 1.2 + progress * r.maxRadius;
      r.mesh.scale.set(rad, rad, 1);
      r.mesh.material.opacity = (1 - progress) * 0.85;
    }

    if (this._tracks.length > 0 || this._trackInst.count > 0) {
      const dummy = this._dummy;
      const tmpColor = this._tmpColor;
      let write = 0;
      for (let i = 0; i < this._tracks.length; i++) {
        const tr = this._tracks[i];
        tr.life -= dt;
        if (tr.life <= 0) continue;
        const fade = Math.min(1, tr.life / (tr.maxLife * 0.35));
        dummy.position.set(tr.px, tr.py, tr.pz);
        dummy.rotation.set(0, tr.yaw, 0);
        dummy.scale.set(fade, 1, fade);
        dummy.updateMatrix();
        this._trackInst.setMatrixAt(write, dummy.matrix);
        tmpColor.setHex(tr.color);
        this._trackInst.setColorAt(write, tmpColor);
        this._tracks[write] = tr;
        write++;
      }
      this._tracks.length = write;
      this._trackInst.count = write;
      if (write > 0) {
        this._trackInst.instanceMatrix.needsUpdate = true;
        if (this._trackInst.instanceColor) this._trackInst.instanceColor.needsUpdate = true;
      }
    }
  }

  clear() {
    this._dustCount = 0;
    this._starCount = 0;
    this._tracks.length = 0;
    this._trackCursor = 0;
    this._dustInst.count = 0;
    this._starInst.count = 0;
    this._trackInst.count = 0;
    for (let i = 0; i < this.rings.length; i++) {
      this.scene.remove(this.rings[i].mesh);
      this.rings[i].mesh.material.dispose();
    }
    this.rings.length = 0;
  }

  dispose() {
    this.clear();
    if (this.scene) {
      this.scene.remove(this._dustInst, this._starInst, this._trackInst);
    }
    this._dustInst.dispose();
    this._starInst.dispose();
    this._trackInst.dispose();
    this._dustMat.dispose();
    this._starMat.dispose();
    this._trackMat.dispose();
    this.dustGeo.dispose();
    this.starGeo.dispose();
    this.ringGeo.dispose();
    this.trackGeo.dispose();
  }
}
