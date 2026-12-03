// ============================================================================
// 👹 CEHENNEM DÜŞMANLARI, CERBERUS, MELEK BOSS VE ÖZEL SALDIRILAR (enemies.js)
// Mini Boss Cerberus, Düşmüş Melek Boss ve Dash gerektiren kırmızı tehlike uyarıları!
// ============================================================================

import * as THREE from 'three';
import { ARENA_RADIUS } from './arena.js';

class Enemy {
    constructor(type, spawnPos, floorConfig, scene) {
        this.type = type;
        this.scene = scene;
        this.mesh = new THREE.Group();
        this.mesh.position.copy(spawnPos);

        const hpMult = floorConfig.hpMultiplier || 1.0;
        const dmgMult = floorConfig.damageMultiplier || 1.0;
        const spdMult = floorConfig.speedMultiplier || 1.0;

        this.isBossType = false;
        this.isArmored = false; // Vurunca demir sesi çıkması için
        this.hasShield = false;
        this.shieldBrokenTimer = 0;
        this.shieldMesh = null;
        this.freezeTimer = 0; // Ayaz Kılıcı ile tamamen donma süresi
        this.burnTimer = 0;   // Köz Kılıcı ile yanma süresi
        this.burnTick = 0;
        this.fuseTimer = 0;
        this.dodgeTimer = 1.5 + Math.random();
        this.phase = 1;       // Final Boss 2. faz takibi!

        // Boss / Mini-Boss özel saldırı (Dash gerektiren!) değişkenleri
        this.specialState = 'idle'; // 'idle' | 'telegraph_charge' | 'charging' | 'telegraph_ring'
        this.specialTimer = 0;
        this.specialCooldown = 4.0 + Math.random() * 2;
        this.chargeDir = new THREE.Vector3();
        this.telegraphMesh = null;
        this.wings = [];
        this.baseY = 0;

        if (type === 'imp') {
            this.name = 'Küçük İblis';
            this.maxHealth = Math.round(35 * hpMult);
            this.speed = 9.5 * spdMult;
            this.damage = Math.round(10 * dmgMult);
            this.goldReward = 10;
            this.hitRadius = 0.8;
            this._buildHumanoid(0xd32f2f, 0xffeb3b, 0.75);
        } else if (type === 'skeleton') {
            this.name = 'İskelet Savaşçı';
            this.maxHealth = Math.round(62 * hpMult);
            this.speed = 6.5 * spdMult;
            this.damage = Math.round(13 * dmgMult);
            this.goldReward = 14;
            this.hitRadius = 0.9;
            this._buildHumanoid(0xe0e0e0, 0xff1744, 1.0);
        } else if (type === 'skeleton_archer') {
            this.name = 'İskelet Okçu';
            this.maxHealth = Math.round(48 * hpMult);
            this.speed = 5.6 * spdMult;
            this.damage = Math.round(12 * dmgMult);
            this.goldReward = 18;
            this.hitRadius = 0.85;
            this._buildHumanoid(0xd7ccc8, 0x76ff03, 0.95);
        } else if (type === 'lizard') {
            this.name = 'Cehennem Kertenkelesi';
            this.maxHealth = Math.round(55 * hpMult);
            this.speed = 8.8 * spdMult;
            this.damage = Math.round(14 * dmgMult);
            this.goldReward = 16;
            this.hitRadius = 1.0;
            this._buildLizard();
        } else if (type === 'hellhound') {
            this.name = 'Cehennem Kurdu';
            this.maxHealth = Math.round(45 * hpMult);
            this.speed = 11.2 * spdMult;
            this.damage = Math.round(15 * dmgMult);
            this.goldReward = 17;
            this.hitRadius = 0.95;
            this._buildLizard(0x211010, 0xff1744, 0.85);
        } else if (type === 'shielded') {
            this.name = 'Kalkanlı Şövalye';
            this.maxHealth = Math.round(90 * hpMult);
            this.speed = 5.0 * spdMult;
            this.damage = Math.round(16 * dmgMult);
            this.goldReward = 28;
            this.hitRadius = 1.05;
            this.hasShield = true;
            this.isArmored = true;
            this._buildHumanoid(0x455a64, 0xff9100, 1.18, true, true);
        } else if (type === 'mage') {
            this.name = 'Ateş Büyücüsü';
            this.maxHealth = Math.round(52 * hpMult);
            this.speed = 4.8 * spdMult;
            this.damage = Math.round(12 * dmgMult);
            this.goldReward = 20;
            this.hitRadius = 0.9;
            this._buildHumanoid(0x6a1b9a, 0x00e5ff, 1.05, true);
        } else if (type === 'bomber') {
            this.name = 'Patlayıcı İblis';
            this.maxHealth = Math.round(30 * hpMult);
            this.speed = 10.5 * spdMult;
            this.damage = Math.round(28 * dmgMult);
            this.goldReward = 18;
            this.hitRadius = 0.85;
            this._buildHumanoid(0xff6d00, 0xffffff, 0.9);
        } else if (type === 'assassin') {
            this.name = 'Gölge Suikastçısı';
            this.maxHealth = Math.round(58 * hpMult);
            this.speed = 9.2 * spdMult;
            this.damage = Math.round(16 * dmgMult);
            this.goldReward = 24;
            this.hitRadius = 0.85;
            this._buildHumanoid(0x212121, 0xd500f9, 0.98, true);
        } else if (type === 'brute') {
            this.name = 'Dev Cehennem Golemi';
            this.maxHealth = Math.round(150 * hpMult);
            this.speed = 4.2 * spdMult;
            this.damage = Math.round(22 * dmgMult);
            this.goldReward = 40;
            this.hitRadius = 1.45;
            this.isArmored = true;
            this._buildHumanoid(0x4e342e, 0xff6d00, 1.68, true);
        } else if (type === 'cerberus') {
            // --- MİNİ BOSS: ÜÇ BAŞLI CEHENNEM KÖPEĞİ CERBERUS ---
            this.name = '🔥 CERBERUS (Üç Başlı Tazı)';
            this.isBossType = true;
            this.maxHealth = Math.round(1600 * hpMult);
            this.speed = 7.4 * spdMult;
            this.damage = Math.round(24 * dmgMult);
            this.goldReward = 130;
            this.hitRadius = 1.9;
            this._buildCerberus();
        } else if (type === 'fallen_cherub') {
            // --- MİNİ BOSS: KARANLIK MELEK MUHAFIZI ---
            this.name = '⚔️ KARANLIK MELEK MUHAFIZI';
            this.isBossType = true;
            this.isArmored = true;
            this.maxHealth = Math.round(2000 * hpMult);
            this.speed = 6.5 * spdMult;
            this.damage = Math.round(22 * dmgMult);
            this.goldReward = 150;
            this.hitRadius = 1.6;
            this.baseY = 0.7;
            this._buildAngel(0x37474f, 0xd500f9, 1.55);
        } else if (type === 'dragon_boss') {
            // --- 5-7. KATLAR ARASINDA RASTGELE ÇIKAN EJDERHA BOSSU! ---
            this.name = '🐉 CEHENNEM EJDERHASI (BOSS)';
            this.isBossType = true;
            this.isArmored = true;
            this.maxHealth = Math.round(2000 * hpMult);
            this.speed = 7.0 * spdMult;
            this.damage = Math.round(25 * dmgMult);
            this.goldReward = 240;
            this.hitRadius = 2.2;
            this.baseY = 1.5;
            this._buildDragon();
        } else if (type === 'seraph_boss') {
            // --- 7. KAT FİNAL BOSS: DÜŞMÜŞ BAŞMELEK SERAFİM ---
            this.name = '👑 DÜŞMÜŞ BAŞMELEK SERAFİM';
            this.isBossType = true;
            this.isArmored = true;
            this.maxHealth = Math.round(4000 * hpMult);
            this.speed = 6.8 * spdMult;
            this.damage = Math.round(26 * dmgMult);
            this.goldReward = 300;
            this.hitRadius = 2.1;
            this.baseY = 1.0;
            this._buildAngel(0xfafafa, 0xff1744, 2.2);
        }

        this.health = this.maxHealth;
        this.attackCooldown = 0;
        this.fireballCooldown = 1.8 + Math.random();
        this.flashTimer = 0;
        this.animTime = Math.random() * 10;

        this.scene.add(this.mesh);
    }

    _buildHumanoid(bodyColor, eyeColor, scale, hasHorns = false, hasShield = false) {
        this.bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.7 });

        const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.55), this.bodyMat);
        body.position.y = 1.1;
        body.castShadow = true;
        this.mesh.add(body);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), this.bodyMat);
        head.position.y = 2.05;
        this.mesh.add(head);

        const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });
        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
        eyeL.position.set(-0.14, 2.1, 0.34);
        this.mesh.add(eyeL);
        const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
        eyeR.position.set(0.14, 2.1, 0.34);
        this.mesh.add(eyeR);

        if (hasHorns || this.type === 'imp' || this.type === 'brute') {
            const hornMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
            const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 5), hornMat);
            hornL.position.set(-0.25, 2.45, 0);
            hornL.rotation.z = 0.4;
            this.mesh.add(hornL);
            const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 5), hornMat);
            hornR.position.set(0.25, 2.45, 0);
            hornR.rotation.z = -0.4;
            this.mesh.add(hornR);
        }

        if (hasShield) {
            const shieldMesh = new THREE.Mesh(
                new THREE.BoxGeometry(1.15, 1.5, 0.16),
                new THREE.MeshStandardMaterial({ color: 0x78909c, metalness: 0.85, roughness: 0.25 })
            );
            shieldMesh.position.set(0, 1.15, 0.55);
            this.mesh.add(shieldMesh);
            this.shieldMesh = shieldMesh;
        }

        const legGeo = new THREE.BoxGeometry(0.28, 0.7, 0.28);
        this.legL = new THREE.Mesh(legGeo, this.bodyMat);
        this.legL.position.set(-0.22, 0.35, 0);
        this.mesh.add(this.legL);
        this.legR = new THREE.Mesh(legGeo, this.bodyMat);
        this.legR.position.set(0.22, 0.35, 0);
        this.mesh.add(this.legR);

        this.mesh.scale.setScalar(scale);
    }

    // --- 3 BAŞLI CERBERUS MODELİ ---
    _buildCerberus() {
        this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a0808, roughness: 0.65 });
        const maneMat = new THREE.MeshBasicMaterial({ color: 0xff3d00 });

        // Uzun dört ayaklı köpek gövdesi
        const torso = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.2, 2.9), this.bodyMat);
        torso.position.y = 1.25;
        torso.castShadow = true;
        this.mesh.add(torso);

        // 3 Ayrı Baş (Orta, Sol, Sağ)
        const headOffsets = [
            { x: 0, y: 1.95, z: 1.75, scale: 1.1 },
            { x: -0.75, y: 1.75, z: 1.55, scale: 0.9 },
            { x: 0.75, y: 1.75, z: 1.55, scale: 0.9 },
        ];
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });

        headOffsets.forEach(h => {
            const hGroup = new THREE.Group();
            hGroup.position.set(h.x, h.y, h.z);
            hGroup.scale.setScalar(h.scale);

            const skull = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.58, 0.85), this.bodyMat);
            hGroup.add(skull);

            const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
            eyeL.position.set(-0.18, 0.12, 0.42);
            hGroup.add(eyeL);
            const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
            eyeR.position.set(0.18, 0.12, 0.42);
            hGroup.add(eyeR);

            // Yele ateşi
            const mane = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.5, 5), maneMat);
            mane.position.set(0, 0.42, -0.1);
            hGroup.add(mane);

            this.mesh.add(hGroup);
        });

        // 4 Bacak
        const legGeo = new THREE.BoxGeometry(0.35, 0.9, 0.35);
        this.legL = new THREE.Mesh(legGeo, this.bodyMat);
        this.legL.position.set(-0.6, 0.45, 1.0);
        this.mesh.add(this.legL);

        this.legR = new THREE.Mesh(legGeo, this.bodyMat);
        this.legR.position.set(0.6, 0.45, 1.0);
        this.mesh.add(this.legR);

        const backL = new THREE.Mesh(legGeo, this.bodyMat);
        backL.position.set(-0.6, 0.45, -1.0);
        this.mesh.add(backL);

        const backR = new THREE.Mesh(legGeo, this.bodyMat);
        backR.position.set(0.6, 0.45, -1.0);
        this.mesh.add(backR);

        // Alevli Kuyruk
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 6), maneMat);
        tail.position.set(0, 1.6, -1.7);
        tail.rotation.x = -0.7;
        this.mesh.add(tail);

        this.mesh.scale.setScalar(1.25);
    }

    // --- CEHENNEM KERTENKELESİ & KURT MODELİ ---
    _buildLizard(color = 0x33691e, eyeColor = 0xff9100, scale = 1.0) {
        this.bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
        const spineMat = new THREE.MeshBasicMaterial({ color: eyeColor });

        // Uzun sürüngen gövde
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 1.9), this.bodyMat);
        body.position.y = 0.55;
        body.castShadow = true;
        this.mesh.add(body);

        // Kafa & Çene
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.8), this.bodyMat);
        head.position.set(0, 0.72, 1.15);
        this.mesh.add(head);

        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), spineMat);
        eyeL.position.set(-0.22, 0.85, 1.35);
        this.mesh.add(eyeL);
        const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), spineMat);
        eyeR.position.set(0.22, 0.85, 1.35);
        this.mesh.add(eyeR);

        // Sırt dikenleri
        for (let k = -0.5; k <= 0.5; k += 0.5) {
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 4), spineMat);
            spike.position.set(0, 0.98, k);
            this.mesh.add(spike);
        }

        // Uzun kuyruk
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.5, 5), this.bodyMat);
        tail.position.set(0, 0.55, -1.6);
        tail.rotation.x = -Math.PI / 2;
        this.mesh.add(tail);

        const legGeo = new THREE.BoxGeometry(0.25, 0.45, 0.25);
        this.legL = new THREE.Mesh(legGeo, this.bodyMat);
        this.legL.position.set(-0.55, 0.22, 0.6);
        this.mesh.add(this.legL);
        this.legR = new THREE.Mesh(legGeo, this.bodyMat);
        this.legR.position.set(0.55, 0.22, 0.6);
        this.mesh.add(this.legR);

        this.mesh.scale.setScalar(scale);
    }

    // --- DEV CEHENNEM EJDERHASI BOSS MODELİ ---
    _buildDragon() {
        this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x7f0000, roughness: 0.55, metalness: 0.2 });
        const bellyMat = new THREE.MeshStandardMaterial({ color: 0xff6f00, roughness: 0.7 });
        const wingMat = new THREE.MeshStandardMaterial({ color: 0x260808, emissive: 0xaa0000, emissiveIntensity: 0.25, side: THREE.DoubleSide });
        const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });

        // Büyük Ejderha Gövdesi
        const torso = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.6, 3.6), this.bodyMat);
        torso.position.y = 1.6;
        torso.castShadow = true;
        this.mesh.add(torso);

        // Uzun Boyun & Baş
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.9), this.bodyMat);
        neck.position.set(0, 2.7, 2.0);
        neck.rotation.x = 0.45;
        this.mesh.add(neck);

        const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.6), this.bodyMat);
        head.position.set(0, 3.55, 2.9);
        this.mesh.add(head);

        // Ejderha Boynuzları & Gözler
        [-0.4, 0.4].forEach(hx => {
            const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.1, 6), bellyMat);
            horn.position.set(hx, 4.15, 2.4);
            horn.rotation.x = -0.5;
            this.mesh.add(horn);

            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), glowMat);
            eye.position.set(hx * 0.9, 3.65, 3.55);
            this.mesh.add(eye);
        });

        // Dev Çırpan Ejderha Kanatları
        [-1, 1].forEach(side => {
            const wingGroup = new THREE.Group();
            wingGroup.position.set(side * 0.9, 2.2, 0.2);

            const membrane = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 2.2), wingMat);
            membrane.position.set(side * 2.1, 0.5, -0.3);
            membrane.rotation.z = side * 0.25;
            wingGroup.add(membrane);

            this.mesh.add(wingGroup);
            this.wings.push({ group: wingGroup, side });
        });

        // Uzun Ejderha Kuyruğu
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.8, 6), this.bodyMat);
        tail.position.set(0, 1.5, -3.5);
        tail.rotation.x = -Math.PI / 2 - 0.15;
        this.mesh.add(tail);

        this.legL = new THREE.Object3D();
        this.legR = new THREE.Object3D();
        this.mesh.scale.setScalar(1.35);
    }

    // --- DÜŞMÜŞ MELEK / SERAFİM MODELİ ---
    _buildAngel(armorColor, glowColor, scale) {
        this.bodyMat = new THREE.MeshStandardMaterial({
            color: armorColor,
            metalness: 0.6,
            roughness: 0.3,
        });
        const wingMat = new THREE.MeshStandardMaterial({
            color: armorColor,
            emissive: glowColor,
            emissiveIntensity: 0.35,
            side: THREE.DoubleSide,
        });
        const glowMat = new THREE.MeshBasicMaterial({ color: glowColor });

        // Zırhlı Gövde & Cübbe
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 1.8, 8), this.bodyMat);
        body.position.y = 1.3;
        body.castShadow = true;
        this.mesh.add(body);

        // Baş & Parlayan Gözler
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), this.bodyMat);
        head.position.y = 2.45;
        this.mesh.add(head);

        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), glowMat);
        eyeL.position.set(-0.13, 2.48, 0.32);
        this.mesh.add(eyeL);
        const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), glowMat);
        eyeR.position.set(0.13, 2.48, 0.32);
        this.mesh.add(eyeR);

        // Başının üstünde Parlayan Hale (Halo)
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.06, 8, 24), glowMat);
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 3.05;
        this.mesh.add(halo);

        // Çift Katlı Dev Melek Kanatları!
        [-1, 1].forEach(side => {
            const wingGroup = new THREE.Group();
            wingGroup.position.set(side * 0.4, 1.8, -0.35);

            const upperWing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 0.08), wingMat);
            upperWing.position.set(side * 1.1, 0.45, 0);
            upperWing.rotation.z = side * 0.35;
            wingGroup.add(upperWing);

            const lowerWing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 0.08), wingMat);
            lowerWing.position.set(side * 0.85, -0.25, -0.05);
            lowerWing.rotation.z = side * -0.2;
            wingGroup.add(lowerWing);

            this.mesh.add(wingGroup);
            this.wings.push({ group: wingGroup, side });
        });

        // Elindeki Parlayan Melek Mızrağı
        const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), glowMat);
        spear.position.set(0.85, 1.5, 0.55);
        spear.rotation.x = Math.PI / 3;
        this.mesh.add(spear);

        // Sahte bacak referansı (animasyon hatası olmasın diye)
        this.legL = new THREE.Object3D();
        this.legR = new THREE.Object3D();

        this.mesh.scale.setScalar(scale);
    }

    // Yerde kırmızı uyarı şekli (şerit veya halka) çıkarır
    showTelegraph(kind, directionOrRadius) {
        this.clearTelegraph();
        const mat = new THREE.MeshBasicMaterial({
            color: 0xff1744,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
        });

        if (kind === 'line') {
            const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 22), mat);
            strip.rotation.x = -Math.PI / 2;
            strip.position.copy(this.mesh.position).setY(0.12);
            strip.position.addScaledVector(directionOrRadius, 11);
            strip.lookAt(
                this.mesh.position.x + directionOrRadius.x * 25,
                0.12,
                this.mesh.position.z + directionOrRadius.z * 25
            );
            strip.rotateX(-Math.PI / 2);
            this.scene.add(strip);
            this.telegraphMesh = strip;
        } else {
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, directionOrRadius, 32), mat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(this.mesh.position.x, 0.14, this.mesh.position.z);
            ring.scale.setScalar(0.1);
            this.scene.add(ring);
            this.telegraphMesh = ring;
        }
    }

    clearTelegraph() {
        if (this.telegraphMesh) {
            this.scene.remove(this.telegraphMesh);
            this.telegraphMesh.geometry.dispose();
            this.telegraphMesh.material.dispose();
            this.telegraphMesh = null;
        }
    }

    breakShield() {
        if (!this.hasShield) return;
        this.shieldBrokenTimer = 4.0;
        if (this.shieldMesh) this.shieldMesh.visible = false;
    }

    takeDamage(amount, pushDirection, ignoreShield = false) {
        let finalDamage = amount;
        let blocked = false;

        if (this.hasShield && this.shieldBrokenTimer <= 0 && !ignoreShield) {
            const enemyFacing = new THREE.Vector3(0, 0, 1).applyQuaternion(this.mesh.quaternion);
            if (enemyFacing.dot(pushDirection) < -0.15) {
                finalDamage = Math.max(2, Math.round(amount * 0.25));
                blocked = true;
            }
        }

        this.health -= finalDamage;
        this.flashTimer = 0.12;
        this.bodyMat.emissive.setHex(blocked ? 0x90a4ae : 0xffffff);
        this.bodyMat.emissiveIntensity = 0.85;

        const knockback = (this.isBossType || blocked) ? 0.35 : 1.5;
        this.mesh.position.addScaledVector(pushDirection, knockback);

        // Demir sesi: Zırhlı/kalkanlıya vurunca veya kalkan bloklayınca!
        return { blocked, finalDamage, metallicHit: blocked || this.isArmored };
    }

    destroy() {
        this.clearTelegraph();
        this.scene.remove(this.mesh);
    }
}

export class EnemyManager {
    constructor(scene) {
        this.scene = scene;
        this.enemies = [];
        this.fireballs = [];
        this.coins = [];
        this.chests = []; // Yere düşen hazine sandıkları!

        this.fireballGeo = new THREE.SphereGeometry(0.36, 8, 8);
        this.coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12);
        this.coinMat = new THREE.MeshStandardMaterial({
            color: 0xffd700,
            emissive: 0xffa000,
            emissiveIntensity: 0.6,
            metalness: 0.8,
            roughness: 0.2,
        });
    }

    spawnFloorWave(floorConfig, routeStart, routeDirection) {
        this.clearAll();
        this.routeStart = routeStart.clone();
        this.routeDirection = routeDirection.clone();

        const count = floorConfig.enemyCount;
        const types = floorConfig.enemyTypes;
        const side = new THREE.Vector3(-routeDirection.z, 0, routeDirection.x);

        for (let i = 0; i < count; i++) {
            const type = types[i % types.length];
            const forward = 9 + Math.random() * 5;
            const lateral = (count === 1 ? 0 : (i / (count - 1) - 0.5) * 24) + (Math.random() - 0.5) * 1.5;
            const pos = routeStart.clone()
                .addScaledVector(routeDirection, forward)
                .addScaledVector(side, lateral);
            this.enemies.push(new Enemy(type, pos, floorConfig, this.scene));
        }

        if (floorConfig.miniBoss) {
            const bossPos = routeStart.clone().addScaledVector(routeDirection, 13);
            this.enemies.push(new Enemy(floorConfig.miniBoss, bossPos, floorConfig, this.scene));
        }
    }

    getActiveBoss() {
        return this.enemies.find(e => e.isBossType) || null;
    }

    spawnCoin(position, amount) {
        const coin = new THREE.Mesh(this.coinGeo, this.coinMat);
        coin.position.set(position.x, 0.8, position.z);
        coin.rotation.x = Math.PI / 2;
        this.scene.add(coin);
        this.coins.push({ mesh: coin, amount, age: 0 });
    }

    spawnFireball(origin, direction, damage = 14, color = 0xff5722) {
        const mat = new THREE.MeshBasicMaterial({ color });
        const mesh = new THREE.Mesh(this.fireballGeo, mat);
        mesh.position.copy(origin);
        mesh.position.y = 1.7;

        this.scene.add(mesh);
        this.fireballs.push({
            mesh,
            velocity: direction.clone().multiplyScalar(18),
            damage,
            reflected: false,
            life: 4.0,
        });
    }

    update(dt, player, callbacks) {
        const playerPos = player.position;
        const { onPlayerHit, onGoldCollected, onBossWarning, onBossRingExplode, onBossPhase2, onChestOpened } = callbacks;

        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];

            if (e.health <= 0) {
                this.spawnCoin(e.mesh.position, e.goldReward);
                // Normal düşman %20 şansla, Mini-Boss/Ejderha/Boss %100 şansla SANDIK düşürür!
                if (e.isBossType || Math.random() < 0.05) {
                    this.spawnChest(e.mesh.position, e.isBossType);
                }
                e.destroy();
                this.enemies.splice(i, 1);
                continue;
            }

            // 🔥 SON BOSS 2. FAZ GEÇİŞİ (Canı %50'nin altına düştüğünde!)
            if (e.type === 'seraph_boss' && e.phase === 1 && e.health <= e.maxHealth * 0.5) {
                e.phase = 2;
                e.name = '👑🔥 DÜŞMÜŞ BAŞMELEK (2. FAZ - ÖFKELİ!)';
                e.speed *= 1.32;
                e.specialCooldown = 1.5;
                e.mesh.scale.setScalar(2.6);
                e.bodyMat.color.setHex(0x4a0000);
                e.bodyMat.emissive.setHex(0xff1744);
                e.bodyMat.emissiveIntensity = 0.6;
                if (onBossPhase2) onBossPhase2(e.mesh.position);
            }

            if (e.flashTimer > 0) {
                e.flashTimer -= dt;
                if (e.flashTimer <= 0) {
                    e.bodyMat.emissive.setHex(e.phase === 2 ? 0xff1744 : 0x000000);
                    e.bodyMat.emissiveIntensity = e.phase === 2 ? 0.5 : 0;
                }
            }

            // 🔥 Yanma Hasarı (Köz Kılıcı)
            if (e.burnTimer > 0) {
                e.burnTimer -= dt;
                e.burnTick += dt;
                if (e.burnTick >= 0.5) {
                    e.burnTick = 0;
                    e.health -= 12;
                    e.bodyMat.emissive.setHex(0xff5722);
                    e.bodyMat.emissiveIntensity = 0.7;
                    e.flashTimer = 0.12;
                }
            }

            // ❄️ Donma Durumu (Ayaz Kılıcı) — Donmuş düşman hareket edemez ve saldıramaz!
            if (e.freezeTimer > 0) {
                e.freezeTimer -= dt;
                e.bodyMat.emissive.setHex(0x00e5ff);
                e.bodyMat.emissiveIntensity = 0.75;
                if (e.freezeTimer <= 0) {
                    e.bodyMat.emissive.setHex(e.phase === 2 ? 0xff1744 : 0x000000);
                    e.bodyMat.emissiveIntensity = e.phase === 2 ? 0.5 : 0;
                }
                continue; // Donmuşken hiçbir şey yapamaz!
            }

            if (e.shieldBrokenTimer > 0) {
                e.shieldBrokenTimer -= dt;
                if (e.shieldBrokenTimer <= 0 && e.shieldMesh) e.shieldMesh.visible = true;
            }
            if (e.attackCooldown > 0) e.attackCooldown -= dt;
            if (e.fireballCooldown > 0) e.fireballCooldown -= dt;

            e.animTime += dt * 7;
            if (e.wings.length > 0) {
                e.mesh.position.y = e.baseY + Math.sin(e.animTime * 0.6) * 0.35;
                e.wings.forEach(w => {
                    w.group.rotation.y = w.side * Math.sin(e.animTime * 1.1) * 0.35;
                });
            }

            const toPlayer = new THREE.Vector3().subVectors(playerPos, e.mesh.position);
            toPlayer.y = 0;
            const dist = toPlayer.length();
            if (dist > 0.01) toPlayer.normalize();

            const effectiveSpeed = e.speed;

            // === BOSS VE MİNİ-BOSS ÖZEL SALDIRILARI (DASH GEREKTİREN!) ===
            if (e.isBossType) {
                if (e.specialState === 'telegraph_charge') {
                    // Kırmızı şerit uyarısı boyunca yerinde bekler
                    e.specialTimer -= dt;
                    if (e.specialTimer <= 0) {
                        e.clearTelegraph();
                        e.specialState = 'charging';
                        e.specialTimer = 0.55; // 0.55 sn boyunca roket gibi atılır!
                    }
                    continue;
                }

                if (e.specialState === 'charging') {
                    e.specialTimer -= dt;
                    e.mesh.position.addScaledVector(e.chargeDir, 36 * dt);
                    if (e.mesh.position.distanceTo(playerPos) < e.hitRadius + 1.4) {
                        if (player.takeDamage(e.damage * 1.4)) onPlayerHit(e.damage * 1.4);
                    }
                    if (e.specialTimer <= 0) {
                        e.specialState = 'idle';
                        e.specialCooldown = 4.2;
                    }
                    this._clampArena(e);
                    continue;
                }

                if (e.specialState === 'telegraph_ring') {
                    // Meleğin yerdeki kırmızı halkası büyür -> tam dolunca patlar!
                    e.specialTimer -= dt;
                    const progress = 1 - (e.specialTimer / 1.15);
                    if (e.telegraphMesh) {
                        e.telegraphMesh.scale.setScalar(Math.max(0.1, progress));
                    }
                    if (e.specialTimer <= 0) {
                        e.clearTelegraph();
                        e.specialState = 'idle';
                        e.specialCooldown = 4.5;
                        if (onBossRingExplode) onBossRingExplode(e.mesh.position);

                        // Oyuncu yerdeyse ve 13 birim içindeyse hasar alır! (Zıplarsa veya Dash atarsa kurtulur!)
                        if (dist < 13 && player.position.y < 2.9) {
                            if (player.takeDamage(e.damage * 1.5)) onPlayerHit(e.damage * 1.5);
                        }
                    }
                    continue;
                }

                // Yeni özel saldırı tetikleme
                e.specialCooldown -= dt;
                if (e.specialCooldown <= 0) {
                    if (onBossWarning) onBossWarning(e.name);
                    if (e.type === 'cerberus' || Math.random() < 0.45) {
                        // Hücum Saldırısı!
                        e.chargeDir.copy(toPlayer);
                        e.mesh.lookAt(playerPos.x, e.mesh.position.y, playerPos.z);
                        e.showTelegraph('line', e.chargeDir);
                        e.specialState = 'telegraph_charge';
                        e.specialTimer = 0.95; // Oyuncuya yana Dash atması için 0.95 saniye süre!
                    } else {
                        // Melek Halka Patlaması!
                        e.showTelegraph('ring', 13);
                        e.specialState = 'telegraph_ring';
                        e.specialTimer = 1.15;
                    }
                    continue;
                }
            }

            e.mesh.lookAt(playerPos.x, e.mesh.position.y, playerPos.z);

            // Normal hareket ve saldırılar
            if (e.type === 'bomber') {
                if (dist < 2.6 || e.fuseTimer > 0) {
                    e.fuseTimer += dt;
                    e.bodyMat.emissive.setHex(Math.floor(e.fuseTimer * 15) % 2 === 0 ? 0xffeb3b : 0xff0000);
                    e.bodyMat.emissiveIntensity = 1.0;
                    if (e.fuseTimer >= 0.55) {
                        if (dist < 4.5 && player.takeDamage(e.damage)) onPlayerHit(e.damage);
                        e.destroy();
                        this.enemies.splice(i, 1);
                        continue;
                    }
                } else {
                    e.mesh.position.addScaledVector(toPlayer, effectiveSpeed * dt);
                }
            } else {
                const preferredDist = (e.type === 'mage' || e.type === 'skeleton_archer') ? 14 : (e.hitRadius + 1.2);
                if (dist > preferredDist) {
                    e.mesh.position.addScaledVector(toPlayer, effectiveSpeed * dt);
                    e.legL.rotation.x = Math.sin(e.animTime) * 0.6;
                    e.legR.rotation.x = -Math.sin(e.animTime) * 0.6;
                } else if ((e.type === 'mage' || e.type === 'skeleton_archer') && dist < 8) {
                    e.mesh.position.addScaledVector(toPlayer, -effectiveSpeed * 0.7 * dt);
                }

                if (e.type === 'assassin') {
                    e.dodgeTimer -= dt;
                    if (e.dodgeTimer <= 0) {
                        const side = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x);
                        e.mesh.position.addScaledVector(side, (Math.random() > 0.5 ? 1 : -1) * 3.5);
                        e.dodgeTimer = 1.8 + Math.random();
                    }
                }

                if (e.type === 'imp') e.mesh.position.y = Math.abs(Math.sin(e.animTime)) * 0.55;

                if (dist <= e.hitRadius + 1.7 && e.attackCooldown <= 0) {
                    if (player.takeDamage(e.damage)) onPlayerHit(e.damage);
                    e.attackCooldown = 0.9;
                }

                // Uzaktan ateş/ok/ışık saldırıları
                if ((e.type === 'mage' || e.type === 'skeleton_archer' || e.isBossType) && e.fireballCooldown <= 0) {
                    if (e.type === 'cerberus') {
                        for (let s = -0.22; s <= 0.22; s += 0.22) {
                            const dir = toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s);
                            this.spawnFireball(e.mesh.position, dir, e.damage * 0.7, 0xff5722);
                        }
                        e.fireballCooldown = 2.6;
                    } else if (e.type === 'dragon_boss') {
                        // Ejderha Bossu: 5'li Ateş Nefesi!
                        for (let s = -0.36; s <= 0.36; s += 0.18) {
                            const dir = toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s);
                            this.spawnFireball(e.mesh.position, dir, e.damage * 0.75, 0xff6d00);
                        }
                        e.fireballCooldown = 2.3;
                    } else if (e.type === 'seraph_boss') {
                        const rangeSpread = e.phase === 2 ? 0.6 : 0.4;
                        for (let s = -rangeSpread; s <= rangeSpread; s += 0.2) {
                            const dir = toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s);
                            this.spawnFireball(e.mesh.position, dir, e.damage * 0.7, 0xff1744);
                        }
                        e.fireballCooldown = e.phase === 2 ? 1.6 : 2.4;
                    } else if (e.type === 'fallen_cherub') {
                        for (let s = -0.18; s <= 0.18; s += 0.18) {
                            const dir = toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s);
                            this.spawnFireball(e.mesh.position, dir, e.damage * 0.7, 0xd500f9);
                        }
                        e.fireballCooldown = 2.5;
                    } else if (e.type === 'skeleton_archer') {
                        this.spawnFireball(e.mesh.position, toPlayer, e.damage, 0x76ff03);
                        e.fireballCooldown = 2.1;
                    } else {
                        this.spawnFireball(e.mesh.position, toPlayer, e.damage);
                        e.fireballCooldown = 2.7;
                    }
                }
            }

            this._clampArena(e);
        }

        // Ateş topları güncellemesi
        for (let i = this.fireballs.length - 1; i >= 0; i--) {
            const fb = this.fireballs[i];
            fb.mesh.position.addScaledVector(fb.velocity, dt);
            fb.life -= dt;
            let remove = fb.life <= 0;

            if (!fb.reflected) {
                if (fb.mesh.position.distanceTo(playerPos) < 1.2) {
                    if (player.takeDamage(fb.damage)) onPlayerHit(fb.damage);
                    remove = true;
                }
            } else {
                for (const e of this.enemies) {
                    if (fb.mesh.position.distanceTo(e.mesh.position) < e.hitRadius + 1.0) {
                        e.takeDamage(65, fb.velocity.clone().normalize(), true);
                        remove = true;
                        break;
                    }
                }
            }

            if (remove) {
                this.scene.remove(fb.mesh);
                fb.mesh.material.dispose();
                this.fireballs.splice(i, 1);
            }
        }

        // Altınları güncelle
        for (let i = this.coins.length - 1; i >= 0; i--) {
            const c = this.coins[i];
            c.age += dt;
            c.mesh.rotation.z += dt * 4;
            c.mesh.position.y = 0.8 + Math.sin(c.age * 5) * 0.15;

            const dx = playerPos.x - c.mesh.position.x;
            const dz = playerPos.z - c.mesh.position.z;
            const dist = Math.hypot(dx, dz);

            if (dist < 7.5 && dist > 0.01) {
                c.mesh.position.x += (dx / dist) * 19 * dt;
                c.mesh.position.z += (dz / dist) * 19 * dt;
            }

            if (dist < 1.6) {
                player.stats.gold += c.amount;
                if (onGoldCollected) onGoldCollected(c.amount);
                this.scene.remove(c.mesh);
                this.coins.splice(i, 1);
            }
        }

        // 4) Yere Düşen Hazine Sandıklarını Güncelle ve Açılma Animasyonunu Oynat
        for (let i = this.chests.length - 1; i >= 0; i--) {
            const ch = this.chests[i];
            ch.age += dt;
            if (ch.beacon) {
                ch.beacon.rotation.y += dt * 3;
                ch.beacon.position.y = 2.1 + Math.sin(ch.age * 4) * 0.2;
            }

            const dist = Math.hypot(playerPos.x - ch.group.position.x, playerPos.z - ch.group.position.z);
            if (!ch.opening && dist < 2.9) {
                ch.opening = true;
                ch.openTimer = 0.45;
                if (ch.beacon) ch.beacon.visible = false;
            }

            if (ch.opening) {
                ch.openTimer -= dt;
                const t = Math.min(1, 1 - ch.openTimer / 0.45);
                ch.lidGroup.rotation.x = -t * 1.9; // Sandık kapağı geriye açılır!
                ch.orb.visible = true;
                ch.orb.position.y = 0.8 + t * 1.8;

                if (ch.openTimer <= 0) {
                    const isBossChest = ch.isBossChest;
                    this.scene.remove(ch.group);
                    this.chests.splice(i, 1);
                    if (onChestOpened) onChestOpened(isBossChest);
                }
            }
        }
    }

    spawnChest(position, isBossChest = false) {
        const group = new THREE.Group();
        group.position.set(position.x, 0, position.z);

        const baseColor = isBossChest ? 0x4a148c : 0x5d4037;
        const trimColor = isBossChest ? 0xe040fb : 0xffd700;

        const base = new THREE.Mesh(
            new THREE.BoxGeometry(1.5, 0.85, 1.05),
            new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.6 })
        );
        base.position.y = 0.42;
        group.add(base);

        // Menteşeli Kapak (arkadan dönsün diye pivot grubu)
        const lidGroup = new THREE.Group();
        lidGroup.position.set(0, 0.85, -0.52);
        const lid = new THREE.Mesh(
            new THREE.BoxGeometry(1.54, 0.35, 1.08),
            new THREE.MeshStandardMaterial({ color: trimColor, metalness: 0.7, roughness: 0.25 })
        );
        lid.position.set(0, 0.17, 0.52);
        lidGroup.add(lid);
        group.add(lidGroup);

        // İçinden çıkan parlak güçlendirme küresi
        const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.35, 10, 10),
            new THREE.MeshBasicMaterial({ color: trimColor })
        );
        orb.position.set(0, 0.8, 0);
        orb.visible = false;
        group.add(orb);

        // Üstünde dönen elmas işaret
        const beacon = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.35, 0),
            new THREE.MeshBasicMaterial({ color: trimColor })
        );
        beacon.position.y = 2.1;
        group.add(beacon);

        const light = new THREE.PointLight(trimColor, 4, 12);
        light.position.y = 1.6;
        group.add(light);

        this.scene.add(group);
        this.chests.push({ group, lidGroup, orb, beacon, isBossChest, opening: false, openTimer: 0, age: 0 });
    }

    _clampArena(e) {
        const distCenter = Math.hypot(e.mesh.position.x, e.mesh.position.z);
        if (distCenter > ARENA_RADIUS - 1.6) {
            const ratio = (ARENA_RADIUS - 1.6) / distCenter;
            e.mesh.position.x *= ratio;
            e.mesh.position.z *= ratio;
        }
        const routeProgress = e.mesh.position.clone().sub(this.routeStart).dot(this.routeDirection);
        const safeEdge = 26 - 8.6;
        if (routeProgress > safeEdge) {
            e.mesh.position.addScaledVector(this.routeDirection, safeEdge - routeProgress);
        }
    }

    clearAll() {
        for (const e of this.enemies) e.destroy();
        this.enemies = [];
        for (const fb of this.fireballs) {
            this.scene.remove(fb.mesh);
            fb.mesh.material.dispose();
        }
        this.fireballs = [];
        for (const c of this.coins) this.scene.remove(c.mesh);
        this.coins = [];
        for (const ch of this.chests) this.scene.remove(ch.group);
        this.chests = [];
    }
}
