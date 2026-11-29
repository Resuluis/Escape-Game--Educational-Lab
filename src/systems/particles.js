import * as THREE from 'three';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.rings = [];
    this.tracks = [];

    this.dustGeo = new THREE.DodecahedronGeometry(0.32, 0);
    this.starGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.ringGeo = new THREE.RingGeometry(0.85, 1.0, 28);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.trackGeo = new THREE.PlaneGeometry(0.46, 1.12);
    this.trackGeo.rotateX(-Math.PI / 2);
  }

  spawnDust(pos, count = 2, color = 0xe6d7ba) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.1,
        pos.y + 0.35,
        pos.z + (Math.random() - 0.5) * 1.1
      );
      const s = 0.65 + Math.random() * 0.7;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 1.6),
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        grow: 1.5,
        spin: 2.0,
      });
    }
  }

  // Dark cartoon engine smoke rising from a broken-down pickup hood (or cabin chimney!)
  spawnSmoke(pos, dark = true) {
    const mat = new THREE.MeshBasicMaterial({
      color: dark ? 0x4b5258 : 0xd6d2c7,
      transparent: true,
      opacity: dark ? 0.72 : 0.52,
    });
    const mesh = new THREE.Mesh(this.dustGeo, mat);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.45,
      pos.y,
      pos.z + (Math.random() - 0.5) * 0.45
    );
    mesh.scale.setScalar(0.55 + Math.random() * 0.35);
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 2.2 + Math.random() * 1.1, (Math.random() - 0.5) * 0.6),
      life: 1.05,
      maxLife: 1.05,
      grow: 1.65,
      spin: 1.4,
    });
  }

  // Heavy mud clods spraying off tires in boggy mud pits
  spawnMudSplash(pos, count = 3) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x523b26 : 0x3f2d1d,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.4,
        pos.y + 0.28,
        pos.z + (Math.random() - 0.5) * 1.2
      );
      mesh.scale.setScalar(0.45 + Math.random() * 0.45);
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4.2,
          2.6 + Math.random() * 2.2,
          (Math.random() - 0.5) * 4.2
        ),
        life: 0.55 + Math.random() * 0.2,
        maxLife: 0.75,
        grow: -0.35,
        spin: 7.5,
        gravity: 11.0,
      });
    }
  }

  // Clean cartoon cloud poof when a knocked-out zombie vanishes
  spawnKoPoof(pos) {
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf5efe2 : 0xfacc15,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(i % 2 === 0 ? this.dustGeo : this.starGeo, mat);
      const a = (i / 6) * Math.PI * 2;
      mesh.position.set(pos.x + Math.cos(a) * 0.35, pos.y + 0.45, pos.z + Math.sin(a) * 0.35);
      mesh.scale.setScalar(0.85);
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * 2.6, 2.2 + Math.random() * 1.4, Math.sin(a) * 2.6),
        life: 0.55,
        maxLife: 0.55,
        grow: 1.1,
        spin: 5.5,
      });
    }
  }

  // Playful non-gory cartoon stars on bumper bonk or pickup!
  spawnBurst(pos, color = 0xfacc15, count = 7) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1.0,
      });
      const mesh = new THREE.Mesh(this.starGeo, mat);
      mesh.position.set(pos.x, pos.y + 1.2, pos.z);
      this.scene.add(mesh);

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 3.2 + Math.random() * 3.5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 3.8 + Math.random() * 2.5, Math.sin(angle) * spd),
        life: 0.65,
        maxLife: 0.65,
        grow: -0.6,
        spin: 8.5,
        gravity: 9.5,
      });
    }
  }

  // Nitro exhaust flame sparks (cyan core + hot orange tail)
  spawnNitroFlame(pos, backwardDir, count = 2, dualExhaust = false) {
    for (let i = 0; i < count; i++) {
      const hot = i % 2 === 0;
      const color = hot ? (dualExhaust ? 0x38f2ff : 0x60a5fa) : 0xf97316;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.starGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.14,
        pos.y + (Math.random() - 0.5) * 0.12,
        pos.z + (Math.random() - 0.5) * 0.14
      );
      const sc = dualExhaust ? 0.8 + Math.random() * 0.45 : 0.6 + Math.random() * 0.35;
      mesh.scale.setScalar(sc);
      this.scene.add(mesh);

      const speed = 7 + Math.random() * 5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          backwardDir.x * speed + (Math.random() - 0.5) * 1.4,
          0.5 + Math.random() * 1.1,
          backwardDir.z * speed + (Math.random() - 0.5) * 1.4
        ),
        gravity: 0,
        life: 0.18 + Math.random() * 0.12,
        maxLife: 0.28,
        grow: -1.4,
        spin: 8,
      });
    }
  }

  // White-grey tire rubber smoke for launches, nitro launches & drifting
  spawnTireSmoke(pos, count = 1, nitroLaunch = false) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: nitroLaunch ? (i % 2 === 0 ? 0xf1f5f9 : 0xbae6fd) : 0xe5e7eb,
        transparent: true,
        opacity: nitroLaunch ? 0.72 : 0.56,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.32,
        pos.y + 0.16,
        pos.z + (Math.random() - 0.5) * 0.32
      );
      const s = nitroLaunch ? 0.75 + Math.random() * 0.5 : 0.55 + Math.random() * 0.4;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.4,
          0.95 + Math.random() * 0.85,
          (Math.random() - 0.5) * 1.4
        ),
        life: nitroLaunch ? 0.65 : 0.52,
        maxLife: nitroLaunch ? 0.65 : 0.52,
        grow: 1.85,
        spin: 2.4,
      });
    }
  }

  // Flat tire skid / mud track decal on terrain
  spawnTireTrack(pos, yaw, isMud = false) {
    if (this.tracks.length >= 240) {
      const old = this.tracks.shift();
      this.scene.remove(old.mesh);
      old.mesh.material.dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color: isMud ? 0x3b2a1a : 0x1b1d20,
      transparent: true,
      opacity: isMud ? 0.52 : 0.42,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.trackGeo, mat);
    mesh.position.set(pos.x, pos.y + 0.04, pos.z);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);

    this.tracks.push({
      mesh,
      life: 5.5,
      maxLife: 5.5,
      baseOpacity: mat.opacity,
    });
  }

  // Cyan sonic repulsor ring wave
  spawnSonicRing(pos, maxRadius = 13.5, color = 0x38f2ff) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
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
      const c = colors[i % colors.length];
      const mat = new THREE.MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity: 0.95,
      });
      const geo = i % 2 === 0 ? this.dustGeo : this.starGeo;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.8,
        pos.y + 0.8 + Math.random() * 1.5,
        pos.z + (Math.random() - 0.5) * 0.8
      );
      const s = 0.35 + Math.random() * 0.45;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * spd,
          3.5 + Math.random() * 4.0,
          Math.sin(angle) * spd
        ),
        life: 0.75 + Math.random() * 0.35,
        maxLife: 1.1,
        grow: -0.2,
        spin: 10.0,
        gravity: 12.0,
      });
    }
  }

  // Şişe kırılması cam parçacıkları
  spawnGlassShatter(pos, count = 8) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.starGeo, mat);
      mesh.position.set(pos.x, Math.max(0.25, pos.y + 0.35), pos.z);
      mesh.scale.setScalar(0.5 + Math.random() * 0.45);
      this.scene.add(mesh);

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 2.8 + Math.random() * 3.4;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 3.2 + Math.random() * 2.4, Math.sin(angle) * spd),
        life: 0.52,
        maxLife: 0.52,
        grow: -0.45,
        spin: 11.0,
        gravity: 13.5,
      });
    }
  }

  // Cyan and white river water droplet splash
  spawnWaterSplash(pos, count = 8) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x62b6e8 : 0xebf8ff,
        transparent: true,
        opacity: 0.88,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.2,
        pos.y + 0.15,
        pos.z + (Math.random() - 0.5) * 1.2
      );
      mesh.scale.setScalar(0.28 + Math.random() * 0.32);
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.5,
          2.5 + Math.random() * 3.0,
          (Math.random() - 0.5) * 3.5
        ),
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        grow: -0.2,
        spin: 6.0,
        gravity: 11.5,
      });
    }
  }

  // Ateş çemberi yükselen sıcak kıvılcımlar
  spawnEmber(pos) {
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() < 0.5 ? 0xfb923c : 0xfde047,
      transparent: true,
      opacity: 0.92,
    });
    const mesh = new THREE.Mesh(this.starGeo, mat);
    mesh.position.set(pos.x + (Math.random() - 0.5) * 0.35, pos.y, pos.z + (Math.random() - 0.5) * 0.35);
    mesh.scale.setScalar(0.35 + Math.random() * 0.25);
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.65, 1.8 + Math.random() * 1.4, (Math.random() - 0.5) * 0.65),
      life: 0.75,
      maxLife: 0.75,
      grow: -0.28,
      spin: 4.5,
    });
  }

  // Çamur veya bataklık adım sıçraması
  spawnFootSplash(pos, color = 0x523b26, count = 2) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.position.set(pos.x + (Math.random() - 0.5) * 0.45, pos.y + 0.14, pos.z + (Math.random() - 0.5) * 0.45);
      mesh.scale.setScalar(0.32 + Math.random() * 0.22);
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.0, 1.8 + Math.random() * 1.1, (Math.random() - 0.5) * 2.0),
        life: 0.42,
        maxLife: 0.42,
        grow: -0.35,
        spin: 5.0,
        gravity: 9.5,
      });
    }
  }

  // Pyro zombi alev püskürtme jeti (fromPos -> toPos)
  spawnFlameJet(fromPos, toPos, count = 14) {
    const dir = new THREE.Vector3(toPos.x - fromPos.x, (toPos.y + 0.7) - (fromPos.y + 1.35), toPos.z - fromPos.z);
    const dist = Math.max(1.5, dir.length());
    dir.normalize();
    const colors = [0xff4500, 0xf97316, 0xfacc15, 0xdc2626];

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(i % 3 === 0 ? this.dustGeo : this.starGeo, mat);
      const t = (i / count) * 0.35;
      mesh.position.set(
        fromPos.x + dir.x * t * dist + (Math.random() - 0.5) * 0.25,
        fromPos.y + 1.35 + dir.y * t * dist + (Math.random() - 0.5) * 0.2,
        fromPos.z + dir.z * t * dist + (Math.random() - 0.5) * 0.25
      );
      mesh.scale.setScalar(0.55 + Math.random() * 0.45);
      this.scene.add(mesh);

      const spd = Math.min(20, dist * 1.9) + Math.random() * 3.5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          dir.x * spd + (Math.random() - 0.5) * 1.8,
          dir.y * spd + 0.6 + Math.random() * 1.2,
          dir.z * spd + (Math.random() - 0.5) * 1.8
        ),
        life: 0.42 + Math.random() * 0.22,
        maxLife: 0.64,
        grow: 1.15,
        spin: 8.0,
      });
    }
  }

  // Yanan araç kaputu alev + koyu duman parçacıkları
  spawnVehicleFire(pos, count = 3) {
    const colors = [0xff4500, 0xf97316, 0xfde047, 0x262626];
    for (let i = 0; i < count; i++) {
      const isSmoke = i === count - 1 && Math.random() < 0.65;
      const mat = new THREE.MeshBasicMaterial({
        color: isSmoke ? 0x2b2d30 : colors[Math.floor(Math.random() * 3)],
        transparent: true,
        opacity: isSmoke ? 0.68 : 0.94,
      });
      const mesh = new THREE.Mesh(isSmoke ? this.dustGeo : this.starGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.05,
        pos.y + 0.2 + Math.random() * 0.35,
        pos.z + (Math.random() - 0.5) * 1.05
      );
      mesh.scale.setScalar(isSmoke ? 0.68 : 0.5 + Math.random() * 0.45);
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.1,
          (isSmoke ? 2.8 : 2.3) + Math.random() * 1.6,
          (Math.random() - 0.5) * 1.1
        ),
        life: isSmoke ? 0.9 : 0.48 + Math.random() * 0.22,
        maxLife: isSmoke ? 0.9 : 0.7,
        grow: isSmoke ? 1.5 : -0.45,
        spin: 6.5,
      });
    }
  }

  // Yangın söndürme tüpü beyaz CO2 köpük püskürtmesi
  spawnExtinguisherFoam(fromPos, toPos, count = 6) {
    const dir = new THREE.Vector3(toPos.x - fromPos.x, (toPos.y + 0.4) - (fromPos.y + 1.15), toPos.z - fromPos.z).normalize();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf8fafc : 0xe0f2fe,
        transparent: true,
        opacity: 0.88,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.position.set(
        fromPos.x + dir.x * 0.55 + (Math.random() - 0.5) * 0.18,
        fromPos.y + 1.12 + (Math.random() - 0.5) * 0.14,
        fromPos.z + dir.z * 0.55 + (Math.random() - 0.5) * 0.18
      );
      mesh.scale.setScalar(0.35 + Math.random() * 0.28);
      this.scene.add(mesh);

      const spd = 6.5 + Math.random() * 3.5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          dir.x * spd + (Math.random() - 0.5) * 1.6,
          dir.y * spd + 0.4 + Math.random() * 0.9,
          dir.z * spd + (Math.random() - 0.5) * 1.6
        ),
        life: 0.42 + Math.random() * 0.18,
        maxLife: 0.6,
        grow: 1.9,
        spin: 4.5,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      if (p.gravity) p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.y += p.spin * dt;
      p.mesh.rotation.x += p.spin * 0.7 * dt;
      const t = p.life / p.maxLife;
      p.mesh.material.opacity = t;
      const s = Math.max(0.08, p.mesh.scale.x + p.grow * dt);
      p.mesh.scale.setScalar(s);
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

    for (let i = this.tracks.length - 1; i >= 0; i--) {
      const tr = this.tracks[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        tr.mesh.material.dispose();
        this.tracks.splice(i, 1);
        continue;
      }
      tr.mesh.material.opacity = tr.baseOpacity * (tr.life / tr.maxLife);
    }
  }
}
