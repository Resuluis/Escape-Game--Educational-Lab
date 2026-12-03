// ============================================================================
// ⚔️ KILIÇ, 3D KESİK EFEKTLERİ VE 7 BENZERSİZ YETENEK (weapons.js)
// Her kılıcın Sağ Tık / Q ile çalışan tamamen farklı bir özel yeteneği vardır!
// ============================================================================

import * as THREE from 'three';

export class SwordController {
    constructor(camera, scene) {
        this.camera = camera;
        this.scene = scene;

        this.handGroup = new THREE.Group();
        this.handGroup.position.set(0.65, -0.52, -0.95);
        this.camera.add(this.handGroup);

        this.swordMesh = null;
        this.currentSword = null;

        this.attackCooldown = 0;
        this.skillCooldownTimer = 0;
        this.swingTimer = 0;
        this.swingDuration = 0.22;
        this.swingMaxDuration = 0.22;
        this.swingSide = 1;

        this.sparks = [];
        this.swordAuraParticles = []; // Kılıcın etrafından sürekli çıkan efekt parçacıkları!
        this.projectiles = [];  // Dikey alev kesiği vb.
        this.shockwaves = [];   // Genişleyen halkalar
        this.tempEffects = [];  // Kesik izleri, buz dikenleri, gökten inen yıldırımlar
        this.meteors = [];      // Cehennem Büyük Kılıcı meteorları
        this.bloodOrbs = [];    // Kan Biçen'in oyuncuya uçan kan küreleri
        this.orbitBlades = [];  // Ruh Biçen'in etrafta dönen mor bıçakları
        this.orbitTimer = 0;

        this.sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    }

    equipSword(swordData) {
        this.currentSword = swordData;
        this.skillCooldownTimer = 0;
        if (this.swordMesh) this.handGroup.remove(this.swordMesh);

        const sword = new THREE.Group();

        const handle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.04, 0.32, 8),
            new THREE.MeshStandardMaterial({ color: 0x3e2723 })
        );
        handle.position.y = -0.15;
        sword.add(handle);

        const guard = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.06, 0.08),
            new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.6, roughness: 0.3 })
        );
        guard.position.y = 0.02;
        sword.add(guard);

        const blade = new THREE.Mesh(
            new THREE.BoxGeometry(0.09, swordData.length, 0.03),
            new THREE.MeshStandardMaterial({
                color: swordData.bladeColor,
                emissive: swordData.glowColor,
                emissiveIntensity: 0.6,
                metalness: 0.75,
                roughness: 0.2,
            })
        );
        blade.position.y = 0.02 + swordData.length / 2;
        sword.add(blade);

        // Kılıç namlusunun etrafında parlayan yarı saydam enerji aurası!
        const aura = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, swordData.length + 0.08, 0.08),
            new THREE.MeshBasicMaterial({
                color: swordData.bladeColor,
                transparent: true,
                opacity: 0.25,
            })
        );
        aura.position.y = 0.02 + swordData.length / 2;
        sword.add(aura);

        sword.rotation.set(-0.35, -0.25, 0.25);
        this.swordMesh = sword;
        this.handGroup.add(sword);
    }

    spawnPillarEffect(pos, color, height = 2.8, radius = 0.45, life = 0.9) {
        const mesh = new THREE.Mesh(
            new THREE.ConeGeometry(radius, height, 6),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88 })
        );
        mesh.position.set(pos.x, height * 0.45, pos.z);
        this.scene.add(mesh);
        this.tempEffects.push({ mesh, parent: this.scene, life, maxLife: life, rise: 0.5 });
    }

    // Gökten yere inen dikey Yıldırım Sütunu efekti
    spawnLightningBolt(pos) {
        const bolt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.45, 28, 6),
            new THREE.MeshBasicMaterial({ color: 0x40c4ff, transparent: true, opacity: 0.95 })
        );
        bolt.position.set(pos.x, 14, pos.z);
        this.scene.add(bolt);
        this.tempEffects.push({ mesh: bolt, parent: this.scene, life: 0.32, maxLife: 0.32, rise: 0 });
    }

    spawnHitSparks(worldPos, color = 0xff9100) {
        for (let i = 0; i < 8; i++) {
            const spark = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color }));
            spark.position.copy(worldPos);
            spark.position.y += 1.0;
            spark.userData = {
                velocity: new THREE.Vector3((Math.random() - 0.5) * 10, 2 + Math.random() * 6, (Math.random() - 0.5) * 10),
                life: 0.35,
            };
            this.scene.add(spark);
            this.sparks.push(spark);
        }
    }

    spawnShockwave(centerPos, color, maxRadius) {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.6, 1.0, 28),
            new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(centerPos.x, 0.2, centerPos.z);
        this.scene.add(ring);
        this.shockwaves.push({ mesh: ring, radius: 1, maxRadius, life: 0.45 });
    }

    trySwing(playerPos, playerForward, playerStats, enemies, fireballs, onHitCallback) {
        if (this.attackCooldown > 0 || !this.currentSword) return false;

        this.attackCooldown = this.currentSword.cooldown * playerStats.attackSpeedBonus;
        this.swingTimer = this.swingDuration;
        this.swingMaxDuration = this.swingDuration;
        this.swingSide *= -1;

        const range = this.currentSword.range;
        const damage = Math.round(this.currentSword.damage * playerStats.damageBonus);
        let hitCount = 0;
        let anyMetallic = false;

        for (const enemy of enemies) {
            if (enemy.health <= 0) continue;

            const toEnemy = new THREE.Vector3().subVectors(enemy.mesh.position, playerPos);
            toEnemy.y = 0;
            const distance = toEnemy.length();

            if (distance <= range + (enemy.hitRadius || 0.8)) {
                toEnemy.normalize();
                if (playerForward.dot(toEnemy) > 0.2 || distance < 1.8) {
                    const result = enemy.takeDamage(damage, toEnemy, false);
                    if (result.metallicHit) anyMetallic = true;
                    this.spawnHitSparks(enemy.mesh.position, result.blocked ? 0x90a4ae : this.currentSword.bladeColor);
                    hitCount++;

                    if (!result.blocked && this.currentSword.lifesteal > 0) {
                        playerStats.health = Math.min(playerStats.maxHealth, playerStats.health + this.currentSword.lifesteal);
                    }
                }
            }
        }

        for (const fb of fireballs) {
            if (playerPos.distanceTo(fb.mesh.position) <= range + 1.2) {
                fb.reflected = true;
                fb.velocity.copy(playerForward).multiplyScalar(28);
                fb.mesh.material.color.setHex(0x00e5ff);
                this.spawnHitSparks(fb.mesh.position, 0x00e5ff);
                anyMetallic = true;
                hitCount++;
            }
        }

        if (onHitCallback) onHitCallback(hitCount, anyMetallic);
        return true;
    }

    // === 7 FARKLI SİLAHIN BİRBİRİNDEN TAMAMEN FARKLI ÖZEL YETENEKLERİ ===
    trySkill(player, enemies, onSkillUsed) {
        if (this.skillCooldownTimer > 0 || !this.currentSword) return false;

        const sw = this.currentSword;
        this.skillCooldownTimer = sw.skillCooldown * player.stats.skillCooldownBonus;
        this.swingTimer = 0.28;
        this.swingMaxDuration = 0.28;

        const pPos = player.position;
        const forward = player.getForwardVector();
        const baseDmg = Math.round(sw.damage * player.stats.damageBonus);

        if (sw.skillId === 'shield_break') {
            // 1) 🗡️ PASLI DEMİR KILIÇ: Zırh Kıran Ağır Yatay Kesik Dalgası
            const wave = new THREE.Mesh(
                new THREE.BoxGeometry(3.4, 0.35, 0.9),
                new THREE.MeshBasicMaterial({ color: 0xeceff1 })
            );
            wave.position.copy(pPos).setY(1.3);
            wave.lookAt(pPos.x + forward.x * 10, 1.3, pPos.z + forward.z * 10);
            this.scene.add(wave);
            this.projectiles.push({
                mesh: wave,
                velocity: forward.clone().multiplyScalar(24),
                damage: baseDmg * 2,
                piercing: true,
                hitSet: new Set(),
                color: 0xffffff,
                life: 0.45, // Kısa menzilli ağır darbe!
            });

        } else if (sw.skillId === 'fire_slash') {
            // 2) 🔥 KÖZ KILICI: İleri doğru dev DİKEY ALEV KESİĞİ (Delip geçer ve yakar!)
            const slashGroup = new THREE.Group();
            slashGroup.add(new THREE.Mesh(
                new THREE.BoxGeometry(0.22, 4.0, 1.5),
                new THREE.MeshBasicMaterial({ color: 0xff5722 })
            ));
            slashGroup.add(new THREE.Mesh(
                new THREE.BoxGeometry(0.30, 3.4, 0.8),
                new THREE.MeshBasicMaterial({ color: 0xffeb3b })
            ));
            slashGroup.position.copy(pPos).setY(2.0);
            slashGroup.lookAt(pPos.x + forward.x * 10, 2.0, pPos.z + forward.z * 10);
            this.scene.add(slashGroup);

            this.projectiles.push({
                mesh: slashGroup,
                velocity: forward.clone().multiplyScalar(29),
                damage: Math.round(baseDmg * 1.9),
                piercing: true,
                burnDuration: 3.0,
                hitSet: new Set(),
                color: 0xff5722,
                life: 1.3,
            });

        } else if (sw.skillId === 'frost_freeze') {
            // 3) ❄️ AYAZ KILICI: Etrafı BUZ DİKENLERİ ile 2.6 sn TAMAMEN DONDURUR!
            this.spawnShockwave(pPos, 0x00e5ff, 10.5);
            for (let k = 0; k < 12; k++) {
                const a = (k / 12) * Math.PI * 2;
                const d = 3 + (k % 3) * 2.5;
                this.spawnPillarEffect(
                    new THREE.Vector3(pPos.x + Math.cos(a) * d, 0, pPos.z + Math.sin(a) * d),
                    0x80deea, 2.6, 0.55, 1.6
                );
            }
            for (const e of enemies) {
                const toE = new THREE.Vector3().subVectors(e.mesh.position, pPos).setY(0);
                if (toE.length() <= 10.5) {
                    e.freezeTimer = 2.6;
                    e.takeDamage(Math.round(baseDmg * 1.4), toE.normalize(), true);
                    this.spawnHitSparks(e.mesh.position, 0x80deea);
                }
            }

        } else if (sw.skillId === 'thunder_chain') {
            // 4) ⚡ ŞİMŞEK KATANASI: En yakın 5 düşmana GÖKTEN ZİNCİRLEME YILDIRIM düşürür!
            const sorted = [...enemies]
                .filter(e => e.health > 0)
                .sort((a, b) => a.mesh.position.distanceTo(pPos) - b.mesh.position.distanceTo(pPos))
                .slice(0, 5);

            sorted.forEach(e => {
                this.spawnLightningBolt(e.mesh.position);
                this.spawnShockwave(e.mesh.position, 0x40c4ff, 3.5);
                e.breakShield();
                const push = new THREE.Vector3().subVectors(e.mesh.position, pPos).setY(0).normalize();
                e.takeDamage(Math.round(baseDmg * 2.1), push, true);
                this.spawnHitSparks(e.mesh.position, 0x40c4ff);
            });

        } else if (sw.skillId === 'blood_siphon') {
            // 5) 🩸 KAN BİÇEN: Düşmanlara kan darbesi vurup SANA DOĞRU UÇAN CAN KÜRELERİ çeker!
            this.spawnShockwave(pPos, 0xe53935, 11.0);
            for (const e of enemies) {
                const toE = new THREE.Vector3().subVectors(e.mesh.position, pPos).setY(0);
                if (toE.length() <= 11.0) {
                    e.takeDamage(Math.round(baseDmg * 1.4), toE.normalize(), true);
                    this.spawnHitSparks(e.mesh.position, 0xe53935);

                    // Düşmandan oyuncuya doğru uçan parlak kırmızı kan küresi oluştur!
                    const orb = new THREE.Mesh(
                        new THREE.SphereGeometry(0.32, 8, 8),
                        new THREE.MeshBasicMaterial({ color: 0xff1744 })
                    );
                    orb.position.copy(e.mesh.position).setY(1.4);
                    this.scene.add(orb);
                    this.bloodOrbs.push({ mesh: orb, heal: 10 });
                }
            }

        } else if (sw.skillId === 'meteor_rain') {
            // 6) ☀️ CEHENNEM BÜYÜK KILICI: Gökyüzünden 5 adet DEV YANAN METEOR indirir!
            for (let m = 0; m < 5; m++) {
                // Düşman varsa onun tepesine, yoksa önündeki alana düşsün
                let targetPos;
                if (enemies.length > 0 && m < enemies.length) {
                    targetPos = enemies[m].mesh.position.clone();
                } else {
                    targetPos = pPos.clone().addScaledVector(forward, 6 + m * 3);
                    targetPos.x += (Math.random() - 0.5) * 10;
                    targetPos.z += (Math.random() - 0.5) * 10;
                }
                const meteor = new THREE.Mesh(
                    new THREE.DodecahedronGeometry(1.15, 0),
                    new THREE.MeshBasicMaterial({ color: 0xff9100 })
                );
                meteor.position.set(targetPos.x + (Math.random() - 0.5) * 4, 18 + m * 3, targetPos.z + (Math.random() - 0.5) * 4);
                this.scene.add(meteor);
                this.meteors.push({
                    mesh: meteor,
                    target: targetPos.setY(0),
                    damage: Math.round(baseDmg * 2.0),
                    speed: 26,
                });
            }

        } else if (sw.skillId === 'soul_orbit') {
            // 7) 🌌 RUH BİÇEN: 6 saniye boyunca etrafında dönen 4 MOR RUH BIÇAĞI çağırır!
            for (const b of this.orbitBlades) this.scene.remove(b.mesh);
            this.orbitBlades = [];
            this.orbitTimer = 6.0;

            for (let k = 0; k < 4; k++) {
                const blade = new THREE.Mesh(
                    new THREE.BoxGeometry(0.25, 0.15, 1.8),
                    new THREE.MeshBasicMaterial({ color: 0xe040fb })
                );
                this.scene.add(blade);
                this.orbitBlades.push({
                    mesh: blade,
                    angleOffset: (k / 4) * Math.PI * 2,
                    hitCooldownMap: new Map(),
                    damage: Math.round(baseDmg * 0.9),
                });
            }
        }

        if (onSkillUsed) onSkillUsed();
        return true;
    }

    update(dt, isMoving, time, enemies, player) {
        if (this.attackCooldown > 0) this.attackCooldown -= dt;
        if (this.skillCooldownTimer > 0) this.skillCooldownTimer = Math.max(0, this.skillCooldownTimer - dt);

        if (this.swordMesh) {
            if (this.swingTimer > 0) {
                this.swingTimer -= dt;
                const progress = Math.max(0, 1 - (this.swingTimer / this.swingMaxDuration));
                const eased = 1 - Math.pow(1 - progress, 3);
                const arc = Math.sin(eased * Math.PI);
                const startAngle = this.swingSide * 1.05;
                const endAngle = -this.swingSide * 1.05;

                this.handGroup.position.set(0.65, -0.52, -0.95);
                this.handGroup.position.x += this.swingSide * Math.sin(eased * Math.PI) * 0.16;
                this.handGroup.position.y += arc * 0.08;
                this.swordMesh.rotation.set(
                    -0.35 - arc * 0.85,
                    -0.25 - this.swingSide * arc * 0.35,
                    startAngle + (endAngle - startAngle) * eased
                );
                this.handGroup.rotation.z = this.swingSide * arc * 0.12;
            } else {
                const bobX = isMoving ? Math.sin(time * 12) * 0.03 : 0;
                const bobY = isMoving ? Math.abs(Math.cos(time * 12)) * 0.03 : Math.sin(time * 2) * 0.01;
                this.handGroup.position.set(0.65 + bobX, -0.52 + bobY, -0.95);
                this.swordMesh.rotation.set(-0.35, -0.25, 0.25);
                this.handGroup.rotation.set(0, 0, 0);
            }

            // ✨ Kılıcın etrafından sürekli yükselen enerji/ateş/buz/yıldırım parçacıkları!
            if (this.handGroup.visible && this.currentSword && Math.random() < 0.55) {
                const p = new THREE.Mesh(
                    new THREE.BoxGeometry(0.04, 0.04, 0.04),
                    new THREE.MeshBasicMaterial({ color: this.currentSword.bladeColor, transparent: true, opacity: 0.9 })
                );
                p.position.set(
                    (Math.random() - 0.5) * 0.18,
                    0.2 + Math.random() * this.currentSword.length,
                    (Math.random() - 0.5) * 0.14
                );
                this.swordMesh.add(p);
                this.swordAuraParticles.push({
                    mesh: p,
                    vx: (Math.random() - 0.5) * 0.3,
                    vy: 0.5 + Math.random() * 0.7,
                    life: 0.4,
                });
            }
        }

        // Kılıç aura parçacıklarını güncelle
        for (let i = this.swordAuraParticles.length - 1; i >= 0; i--) {
            const ap = this.swordAuraParticles[i];
            ap.life -= dt;
            ap.mesh.position.x += ap.vx * dt;
            ap.mesh.position.y += ap.vy * dt;
            ap.mesh.material.opacity = Math.max(0, ap.life * 2.2);
            if (ap.life <= 0) {
                if (ap.mesh.parent) ap.mesh.parent.remove(ap.mesh);
                ap.mesh.geometry.dispose();
                ap.mesh.material.dispose();
                this.swordAuraParticles.splice(i, 1);
            }
        }

        // 1) Delici mermileri (Dikey Alev Kesiği, Zırh Kıran Dalga) güncelle
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.mesh.position.addScaledVector(p.velocity, dt);
            p.life -= dt;

            for (const e of enemies) {
                if (e.health <= 0) continue;
                if (p.hitSet && p.hitSet.has(e)) continue;
                const dist = Math.hypot(p.mesh.position.x - e.mesh.position.x, p.mesh.position.z - e.mesh.position.z);
                if (dist < e.hitRadius + 1.6) {
                    if (p.hitSet) p.hitSet.add(e);
                    e.breakShield();
                    if (p.burnDuration) e.burnTimer = p.burnDuration;
                    e.takeDamage(p.damage, p.velocity.clone().normalize(), true);
                    this.spawnHitSparks(e.mesh.position, p.color);
                }
            }
            if (p.life <= 0) {
                this.scene.remove(p.mesh);
                this.projectiles.splice(i, 1);
            }
        }

        // 2) Gökten Düşen Meteorları (Cehennem Büyük Kılıcı) güncelle
        for (let i = this.meteors.length - 1; i >= 0; i--) {
            const m = this.meteors[i];
            const dir = new THREE.Vector3().subVectors(m.target, m.mesh.position).normalize();
            m.mesh.position.addScaledVector(dir, m.speed * dt);
            m.mesh.rotation.x += dt * 6;
            m.mesh.rotation.y += dt * 6;

            if (m.mesh.position.y <= 0.6) {
                // Yere çarptı -> Dev patlama!
                this.spawnShockwave(m.target, 0xffd54f, 6.5);
                this.spawnPillarEffect(m.target, 0xff5722, 4.5, 0.8, 0.7);
                for (const e of enemies) {
                    const toE = new THREE.Vector3().subVectors(e.mesh.position, m.target).setY(0);
                    if (toE.length() <= 6.5) {
                        e.breakShield();
                        e.burnTimer = 2.5;
                        e.takeDamage(m.damage, toE.normalize(), true);
                        this.spawnHitSparks(e.mesh.position, 0xffd54f);
                    }
                }
                this.scene.remove(m.mesh);
                m.mesh.geometry.dispose();
                m.mesh.material.dispose();
                this.meteors.splice(i, 1);
            }
        }

        // 3) Oyuncuya Uçan Kan Kürelerini (Kan Biçen) güncelle
        if (player) {
            for (let i = this.bloodOrbs.length - 1; i >= 0; i--) {
                const orb = this.bloodOrbs[i];
                const toPlayer = new THREE.Vector3().subVectors(player.position, orb.mesh.position);
                const dist = toPlayer.length();
                if (dist < 1.3) {
                    player.stats.health = Math.min(player.stats.maxHealth, player.stats.health + orb.heal);
                    this.scene.remove(orb.mesh);
                    orb.mesh.geometry.dispose();
                    orb.mesh.material.dispose();
                    this.bloodOrbs.splice(i, 1);
                } else {
                    orb.mesh.position.addScaledVector(toPlayer.normalize(), 22 * dt);
                }
            }
        }

        // 4) Etrafta Dönen Ruh Bıçaklarını (Ruh Biçen) güncelle
        if (this.orbitTimer > 0 && player) {
            this.orbitTimer -= dt;
            for (const b of this.orbitBlades) {
                const angle = time * 4.5 + b.angleOffset;
                const bx = player.position.x + Math.cos(angle) * 3.6;
                const bz = player.position.z + Math.sin(angle) * 3.6;
                b.mesh.position.set(bx, 1.35, bz);
                b.mesh.rotation.y = -angle;

                for (const e of enemies) {
                    if (e.health <= 0) continue;
                    const lastHit = b.hitCooldownMap.get(e) || 0;
                    if (time - lastHit > 0.45) {
                        if (Math.hypot(bx - e.mesh.position.x, bz - e.mesh.position.z) < e.hitRadius + 1.2) {
                            b.hitCooldownMap.set(e, time);
                            const push = new THREE.Vector3().subVectors(e.mesh.position, player.position).setY(0).normalize();
                            e.takeDamage(b.damage, push, true);
                            this.spawnHitSparks(e.mesh.position, 0xe040fb);
                        }
                    }
                }
            }
            if (this.orbitTimer <= 0) {
                for (const b of this.orbitBlades) this.scene.remove(b.mesh);
                this.orbitBlades = [];
            }
        }

        // 5) Kısa ömürlü efektler, şok dalgaları ve kıvılcımlar
        for (let i = this.tempEffects.length - 1; i >= 0; i--) {
            const fx = this.tempEffects[i];
            fx.life -= dt;
            if (fx.rise) fx.mesh.position.y += fx.rise * dt;
            if (fx.mesh.material) fx.mesh.material.opacity = Math.max(0, (fx.life / fx.maxLife) * 0.85);
            if (fx.life <= 0) {
                fx.parent.remove(fx.mesh);
                fx.mesh.geometry.dispose();
                fx.mesh.material.dispose();
                this.tempEffects.splice(i, 1);
            }
        }

        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const sw = this.shockwaves[i];
            sw.life -= dt;
            const t = 1 - (sw.life / 0.45);
            const scale = 1 + t * sw.maxRadius;
            sw.mesh.scale.set(scale, scale, 1);
            sw.mesh.material.opacity = Math.max(0, sw.life * 2);
            if (sw.life <= 0) {
                this.scene.remove(sw.mesh);
                sw.mesh.material.dispose();
                this.shockwaves.splice(i, 1);
            }
        }

        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.position.addScaledVector(s.userData.velocity, dt);
            s.userData.velocity.y -= 18 * dt;
            s.userData.life -= dt;
            s.scale.setScalar(Math.max(0.01, s.userData.life * 2.5));
            if (s.userData.life <= 0) {
                this.scene.remove(s);
                s.material.dispose();
                this.sparks.splice(i, 1);
            }
        }
    }

    clearEffects() {
        for (const p of this.projectiles) this.scene.remove(p.mesh);
        this.projectiles = [];
        for (const m of this.meteors) { this.scene.remove(m.mesh); m.mesh.geometry.dispose(); m.mesh.material.dispose(); }
        this.meteors = [];
        for (const o of this.bloodOrbs) { this.scene.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh.material.dispose(); }
        this.bloodOrbs = [];
        for (const b of this.orbitBlades) this.scene.remove(b.mesh);
        this.orbitBlades = [];
        this.orbitTimer = 0;
        for (const sw of this.shockwaves) { this.scene.remove(sw.mesh); sw.mesh.material.dispose(); }
        this.shockwaves = [];
        for (const fx of this.tempEffects) { fx.parent.remove(fx.mesh); fx.mesh.geometry.dispose(); fx.mesh.material.dispose(); }
        this.tempEffects = [];
    }
}
