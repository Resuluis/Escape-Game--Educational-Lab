// ============================================================================
// 🌋 İLAHİ KOMEDYA 9 KATMANLI ARENA, DOKULAR & EPİK TÜCCAR NPC (arena.js)
// Her katın dokusu, sıvısı ve çevredeki dev yapıları birbirinden tamamen farklıdır!
// ============================================================================

import * as THREE from 'three';
import { createStoneTexture, createLiquidTexture } from './textures.js';

export const ARENA_RADIUS = 36;

export class HellArena {
    constructor(scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.scene.add(this.group);

        this.portalMesh = null;
        this.portalActive = false;
        this.portalPosition = new THREE.Vector3();
        this.routeAxis = 'z';
        this.routeDirection = new THREE.Vector3(0, 0, -1);
        this.routeStart = new THREE.Vector3(0, 0, 26);
        this.parkourPlatforms = [];
        this.parkourGapHalfWidth = 8;

        this.traderMesh = null;
        this.traderActive = false;
        this.traderPosition = new THREE.Vector3(10, 0, 20);
        this.traderRings = [];

        this.pillars = [];
        this.torches = [];
        this.embers = null;
        this.particleTheme = 'limbo';
        this.liquidTex = null;
    }

    buildFloor(floorConfig) {
        const geometries = new Set();
        const materials = new Set();
        const textures = new Set();
        this.group.traverse(object => {
            if (object.geometry) geometries.add(object.geometry);
            if (object.material) {
                for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
                    materials.add(material);
                    if (material.map) textures.add(material.map);
                }
            }
        });
        for (const geometry of geometries) geometry.dispose();
        for (const material of materials) material.dispose();
        for (const texture of textures) texture.dispose();
        while (this.group.children.length > 0) {
            this.group.remove(this.group.children[0]);
        }
        this.pillars = [];
        this.torches = [];
        this.traderRings = [];
        this.portalActive = false;
        this.traderActive = false;
        this.traderMesh = null;
        this.parkourPlatforms = [];

        const isIceFloor = floorConfig.theme === 'treachery';
        this.particleTheme = floorConfig.theme;
        this.routeAxis = floorConfig.floor % 2 === 0 ? 'x' : 'z';
        this.routeDirection.set(this.routeAxis === 'z' ? 0 : 1, 0, this.routeAxis === 'z' ? -1 : 0);
        this.routeStart.set(this.routeAxis === 'z' ? 0 : -26, 0, this.routeAxis === 'z' ? 26 : 0);
        this.portalPosition.set(this.routeAxis === 'z' ? 0 : 29, 0, this.routeAxis === 'z' ? -29 : 0);
        this.traderPosition.set(
            this.routeAxis === 'z' ? 10 : -20,
            0,
            this.routeAxis === 'z' ? 20 : 10
        );

        // 1) Prosedürel dokulu arena zemini; yarıkta köprü taşları için boşluk bırakılır.
        const stoneTex = createStoneTexture(floorConfig.floorColor, floorConfig.lavaColor);
        const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 3, 2, 48, 1, true);
        const floorMat = new THREE.MeshStandardMaterial({
            map: stoneTex,
            roughness: isIceFloor ? 0.12 : 0.85,
            metalness: isIceFloor ? 0.35 : 0.15,
        });
        const floorMesh = new THREE.Mesh(floorGeo, floorMat);
        floorMesh.position.y = -1;
        floorMesh.receiveShadow = true;
        this.group.add(floorMesh);
        this.group.add(this._buildFloorSurface(stoneTex));

        // 2) Akan Sıvı Denizi (Ruh Suyu / Asit / Erimiş Altın / Kan / Buz)
        this.liquidTex = createLiquidTexture(floorConfig.lavaColor);
        const lavaGeo = new THREE.PlaneGeometry(700, 700);
        lavaGeo.rotateX(-Math.PI / 2);
        const lavaMesh = new THREE.Mesh(
            lavaGeo,
            new THREE.MeshBasicMaterial({ map: this.liquidTex })
        );
        lavaMesh.position.y = -3.0;
        this.group.add(lavaMesh);

        // 3) Arena Sınır Halkası
        const ringGeo = new THREE.RingGeometry(ARENA_RADIUS - 0.6, ARENA_RADIUS, 48);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMesh = new THREE.Mesh(
            ringGeo,
            new THREE.MeshBasicMaterial({ color: floorConfig.lavaColor, side: THREE.DoubleSide })
        );
        ringMesh.position.y = 0.03;
        this.group.add(ringMesh);

        // 4) Arena İçi Sütunlar (Tema uyumlu)
        const pillarCount = 8;
        const pillarColor = isIceFloor ? 0x80deea
            : floorConfig.theme === 'greed' ? 0x8d6e63
                : floorConfig.theme === 'gluttony' ? 0x46552a
                    : floorConfig.theme === 'limbo' ? 0x607d8b
                        : floorConfig.theme === 'fraud' ? 0x30213f
                            : 0x381a1b;
        const pillarMat = new THREE.MeshStandardMaterial({
            color: pillarColor,
            roughness: isIceFloor ? 0.15 : 0.8,
            metalness: floorConfig.theme === 'greed' ? 0.7 : 0.2,
            transparent: isIceFloor,
            opacity: isIceFloor ? 0.85 : 1.0,
        });
        const flameMat = new THREE.MeshBasicMaterial({ color: floorConfig.lavaColor });

        for (let i = 0; i < pillarCount; i++) {
            const angle = (i / pillarCount) * Math.PI * 2;
            const dist = ARENA_RADIUS - 4.5;
            const px = Math.cos(angle) * dist;
            const pz = Math.sin(angle) * dist;

            let pillarGeometry;
            if (isIceFloor || floorConfig.theme === 'violence' || floorConfig.theme === 'wrath') {
                pillarGeometry = new THREE.ConeGeometry(isIceFloor ? 1.5 : 2.1, 12, 6);
            } else if (floorConfig.theme === 'limbo') {
                pillarGeometry = new THREE.CylinderGeometry(1.35, 1.8, 11, 9);
            } else if (floorConfig.theme === 'greed') {
                pillarGeometry = new THREE.ConeGeometry(2.0, 11, 4);
            } else if (floorConfig.theme === 'gluttony') {
                pillarGeometry = new THREE.CylinderGeometry(1.5, 2.1, 11, 7);
            } else if (floorConfig.theme === 'fraud') {
                pillarGeometry = new THREE.ConeGeometry(2.0, 11, 5);
            } else {
                pillarGeometry = new THREE.BoxGeometry(2.2, 11, 2.2);
            }
            const pillar = new THREE.Mesh(pillarGeometry, pillarMat);
            pillar.position.set(px, 5.5, pz);
            if (floorConfig.theme === 'fraud' || floorConfig.theme === 'lust') pillar.rotation.z = (i % 2 ? 1 : -1) * 0.12;
            pillar.castShadow = true;
            this.group.add(pillar);

            const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), flameMat);
            flame.position.set(px * 0.89, 3.6, pz * 0.89);
            this.group.add(flame);
            this.torches.push(flame);

            this.pillars.push({ x: px, z: pz, radius: 1.5 });
        }

        // 5) KATMANA ÖZEL EPİK ÇEVRE MANZARASI
        this._buildThemeScenery(floorConfig);
        this._buildDescentRoute(floorConfig);

        // 6) Havada Süzülen Atmosferik Parçacıklar (Kül, Kar, Altın Tozu, Asit Buharı)
        const emberCount = 300;
        const emberGeo = new THREE.BufferGeometry();
        const emberPos = new Float32Array(emberCount * 3);
        for (let i = 0; i < emberCount; i++) {
            emberPos[i * 3] = (Math.random() - 0.5) * 140;
            emberPos[i * 3 + 1] = Math.random() * 35;
            emberPos[i * 3 + 2] = (Math.random() - 0.5) * 140;
        }
        emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
        this.embers = new THREE.Points(
            emberGeo,
            new THREE.PointsMaterial({
                color: floorConfig.lavaColor,
                size: isIceFloor ? 0.22 : 0.32,
                transparent: true,
                opacity: 0.8,
                depthWrite: false,
            })
        );
        this.group.add(this.embers);

        const centerLight = new THREE.PointLight(floorConfig.lavaColor, 4.2, 65);
        centerLight.position.set(0, 9, 0);
        this.group.add(centerLight);

        // 7) Aşağı İniş Portalı
        const portalGroup = new THREE.Group();
        portalGroup.position.copy(this.portalPosition);
        portalGroup.rotation.y = this.routeAxis === 'x' ? Math.PI / 2 : 0;

        const portalRing = new THREE.Mesh(
            new THREE.TorusGeometry(2.5, 0.3, 12, 32),
            new THREE.MeshBasicMaterial({ color: 0x00e5ff })
        );
        portalRing.position.y = 2.4;
        portalGroup.add(portalRing);

        const portalCore = new THREE.Mesh(
            new THREE.CircleGeometry(2.3, 24),
            new THREE.MeshBasicMaterial({ color: 0x00b0ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
        );
        portalCore.position.y = 2.4;
        portalGroup.add(portalCore);

        const portalLight = new THREE.PointLight(0x00e5ff, 6, 24);
        portalLight.position.y = 2.4;
        portalGroup.add(portalLight);

        portalGroup.visible = false;
        this.group.add(portalGroup);
        this.portalMesh = portalGroup;
    }

    _buildFloorSurface(texture) {
        const positions = [];
        const uvs = [];
        const cellSize = 2;

        for (let x = -ARENA_RADIUS; x < ARENA_RADIUS; x += cellSize) {
            for (let z = -ARENA_RADIUS; z < ARENA_RADIUS; z += cellSize) {
                const centerX = x + cellSize / 2;
                const centerZ = z + cellSize / 2;
                if (Math.hypot(centerX, centerZ) > ARENA_RADIUS - 1 || Math.abs(this.routeAxis === 'z' ? centerZ : centerX) < this.parkourGapHalfWidth) continue;

                const x1 = x + cellSize;
                const z1 = z + cellSize;
                const corners = [
                    [x, z], [x, z1], [x1, z],
                    [x1, z], [x, z1], [x1, z1],
                ];
                for (const [px, pz] of corners) {
                    positions.push(px, 0, pz);
                    uvs.push((px + ARENA_RADIUS) / (ARENA_RADIUS * 2), (pz + ARENA_RADIUS) / (ARENA_RADIUS * 2));
                }
            }
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geometry.computeVertexNormals();
        return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
            map: texture,
            roughness: this.particleTheme === 'treachery' ? 0.12 : 0.85,
            metalness: this.particleTheme === 'treachery' ? 0.35 : 0.15,
            side: THREE.DoubleSide,
        }));
    }

    _buildDescentRoute(floorConfig) {
        const themeColor = floorConfig.lavaColor;
        const direction = this.routeDirection;
        const side = new THREE.Vector3(-direction.z, 0, direction.x);
        const isZRoute = this.routeAxis === 'z';
        const stoneMat = new THREE.MeshStandardMaterial({
            color: floorConfig.floorColor,
            roughness: 0.72,
            metalness: floorConfig.theme === 'greed' ? 0.55 : 0.18,
            emissive: themeColor,
            emissiveIntensity: 0.08,
        });
        const runeMat = new THREE.MeshBasicMaterial({ color: themeColor });
        const chasmMat = new THREE.MeshBasicMaterial({ color: 0x08070b, side: THREE.DoubleSide });
        const chasm = new THREE.Mesh(
            isZRoute
                ? new THREE.PlaneGeometry(ARENA_RADIUS * 2, this.parkourGapHalfWidth * 2)
                : new THREE.PlaneGeometry(this.parkourGapHalfWidth * 2, ARENA_RADIUS * 2),
            chasmMat
        );
        chasm.rotation.x = -Math.PI / 2;
        chasm.position.set(0, -0.03, 0);
        this.group.add(chasm);

        const lava = new THREE.Mesh(
            isZRoute
                ? new THREE.PlaneGeometry(ARENA_RADIUS * 2, this.parkourGapHalfWidth * 2)
                : new THREE.PlaneGeometry(this.parkourGapHalfWidth * 2, ARENA_RADIUS * 2),
            new THREE.MeshBasicMaterial({ map: this.liquidTex, side: THREE.DoubleSide })
        );
        lava.rotation.x = -Math.PI / 2;
        lava.position.set(0, -2.15, 0);
        this.group.add(lava);

        const wallGeometry = new THREE.BoxGeometry(ARENA_RADIUS * 2, 2.8, 0.65);
        const wallMat = new THREE.MeshStandardMaterial({ color: floorConfig.floorColor, roughness: 0.9 });
        for (const edge of [-1, 1]) {
            const wall = new THREE.Mesh(wallGeometry, wallMat);
            wall.position.set(0, -0.95, edge * (this.parkourGapHalfWidth + 0.1));
            if (!isZRoute) {
                wall.rotation.y = Math.PI / 2;
                wall.position.set(edge * (this.parkourGapHalfWidth + 0.1), -0.95, 0);
            }
            this.group.add(wall);

            const warningLine = new THREE.Mesh(
                new THREE.BoxGeometry(ARENA_RADIUS * 2, 0.08, 0.12),
                runeMat
            );
            warningLine.position.set(0, 0.08, edge * this.parkourGapHalfWidth);
            if (!isZRoute) {
                warningLine.rotation.y = Math.PI / 2;
                warningLine.position.set(edge * this.parkourGapHalfWidth, 0.08, 0);
            }
            this.group.add(warningLine);
        }

        for (const distance of [5, 0, -5]) {
            const center = direction.clone().multiplyScalar(distance);
            const platform = new THREE.Mesh(
                new THREE.BoxGeometry(isZRoute ? 5.2 : 4.2, 0.9, isZRoute ? 4.2 : 5.2),
                stoneMat
            );
            platform.position.copy(center);
            platform.position.y = 0.02;
            platform.castShadow = true;
            platform.receiveShadow = true;
            this.group.add(platform);
            this.parkourPlatforms.push({
                x: center.x,
                z: center.z,
                halfWidth: isZRoute ? 2.6 : 2.1,
                halfDepth: isZRoute ? 2.1 : 2.6,
                topY: 0.47,
            });

            const rune = new THREE.Mesh(
                new THREE.BoxGeometry(isZRoute ? 2.6 : 0.08, 0.05, isZRoute ? 0.08 : 2.6),
                runeMat
            );
            rune.position.set(center.x, 0.5, center.z);
            this.group.add(rune);
        }

        for (const routePosition of [-24, -16, 16, 24]) {
            const center = direction.clone().multiplyScalar(routePosition);
            for (const sign of [-1, 1]) {
                const position = center.clone().addScaledVector(side, sign * 6.5);
                const obelisk = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.35, 0.8, 5 + (Math.abs(routePosition) % 3), 6),
                    stoneMat
                );
                obelisk.position.set(position.x, 2.4, position.z);
                obelisk.castShadow = true;
                this.group.add(obelisk);
                const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), runeMat);
                rune.position.set(position.x, 5.2, position.z);
                this.group.add(rune);
                this.torches.push(rune);
            }
        }

        const gate = this.portalPosition.clone();
        for (const sign of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(1.5, 8, 1.8), stoneMat);
            const position = gate.clone().addScaledVector(side, sign * 3.5);
            post.position.set(position.x, 4, position.z);
            post.castShadow = true;
            this.group.add(post);
            const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), runeMat);
            crown.position.set(position.x, 8.6, position.z);
            this.group.add(crown);
            this.torches.push(crown);
        }
        const lintel = new THREE.Mesh(
            isZRoute ? new THREE.BoxGeometry(9, 1.5, 2) : new THREE.BoxGeometry(2, 1.5, 9),
            stoneMat
        );
        lintel.position.set(gate.x, 8, gate.z);
        lintel.castShadow = true;
        this.group.add(lintel);

        const seal = new THREE.Mesh(
            new THREE.TorusGeometry(3.1, 0.08, 8, 40),
            new THREE.MeshBasicMaterial({ color: themeColor })
        );
        seal.position.set(gate.x, 4.2, gate.z);
        if (!isZRoute) seal.rotation.y = Math.PI / 2;
        this.group.add(seal);
        this.torches.push(seal);
    }

    // Her katmana özel siluetler, atmosferin uzaktan bile ayırt edilmesini sağlar.
    _buildThemeScenery(floorConfig) {
        const theme = floorConfig.theme;
        const glowMat = new THREE.MeshBasicMaterial({ color: floorConfig.lavaColor });
        const mountainColor = theme === 'treachery' ? 0x26c6da
            : theme === 'greed' ? 0x5d4037
                : theme === 'gluttony' ? 0x25321c
                    : theme === 'lust' ? 0x35143d
                        : theme === 'fraud' ? 0x171126
                            : theme === 'limbo' ? 0x303944
                                : 0x2a1014;
        const rockMat = new THREE.MeshStandardMaterial({
            color: mountainColor,
            roughness: theme === 'treachery' ? 0.2 : 0.9,
            metalness: theme === 'greed' ? 0.5 : 0.1,
        });

        for (let i = 0; i < 24; i++) {
            const angle = (i / 24) * Math.PI * 2 + Math.random() * 0.15;
            const dist = 75 + Math.random() * 110;
            const height = 40 + Math.random() * 65;
            const radius = 15 + Math.random() * 20;
            const sides = theme === 'greed' ? 4 : theme === 'treachery' ? 5 : 7;
            const peak = new THREE.Mesh(new THREE.ConeGeometry(radius, height, sides), rockMat);
            peak.position.set(Math.cos(angle) * dist, height * 0.45 - 5, Math.sin(angle) * dist);
            peak.rotation.y = Math.random() * Math.PI;
            this.group.add(peak);
        }

        // Yakın çevredeki anıtlar her katta farklı bir siluet oluşturur.
        for (let i = 0; i < 6; i++) {
            const angle = (i / 6) * Math.PI * 2 + 0.3;
            const dist = 54;
            const tx = Math.cos(angle) * dist;
            const tz = Math.sin(angle) * dist;

            if (theme === 'greed') {
                const pyr = new THREE.Mesh(
                    new THREE.ConeGeometry(11, 28, 4),
                    new THREE.MeshStandardMaterial({ color: 0xffb300, metalness: 0.85, roughness: 0.2 })
                );
                pyr.position.set(tx, 11, tz);
                this.group.add(pyr);
            } else if (theme === 'treachery') {
                const ice = new THREE.Mesh(
                    new THREE.OctahedronGeometry(9, 0),
                    new THREE.MeshStandardMaterial({ color: 0x80deea, roughness: 0.1, transparent: true, opacity: 0.78 })
                );
                ice.scale.set(0.8, 3.2, 0.8);
                ice.position.set(tx, 18, tz);
                this.group.add(ice);
            } else if (theme === 'limbo') {
                const col = new THREE.Mesh(
                    new THREE.CylinderGeometry(3.2, 3.8, 32 + (i % 3) * 6, 12),
                    new THREE.MeshStandardMaterial({ color: 0x607d8b, roughness: 0.8 })
                );
                col.position.set(tx, 14, tz);
                this.group.add(col);
                const capital = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 8), rockMat);
                capital.position.set(tx, 31, tz);
                this.group.add(capital);
            } else if (theme === 'lust') {
                const funnel = new THREE.Mesh(
                    new THREE.ConeGeometry(9 + (i % 2) * 3, 38, 9, 1, true),
                    new THREE.MeshStandardMaterial({ color: 0x4a1955, roughness: 0.55, side: THREE.DoubleSide })
                );
                funnel.position.set(tx, 18, tz);
                funnel.rotation.z = Math.PI;
                this.group.add(funnel);
                const stormRing = new THREE.Mesh(
                    new THREE.TorusGeometry(8, 0.45, 8, 32),
                    glowMat
                );
                stormRing.position.set(tx, 16 + (i % 2) * 8, tz);
                stormRing.rotation.x = Math.PI / 2;
                this.group.add(stormRing);
                this.torches.push(stormRing);
            } else if (theme === 'gluttony') {
                const stalk = new THREE.Mesh(
                    new THREE.CylinderGeometry(1.2, 2.4, 17, 7),
                    new THREE.MeshStandardMaterial({ color: 0x536b32, roughness: 0.95 })
                );
                stalk.position.set(tx, 8, tz);
                this.group.add(stalk);
                const cap = new THREE.Mesh(
                    new THREE.SphereGeometry(7 + (i % 3), 9, 6),
                    new THREE.MeshStandardMaterial({ color: 0x728b35, roughness: 0.8, emissive: 0x263b0b })
                );
                cap.scale.y = 0.48;
                cap.position.set(tx, 17, tz);
                this.group.add(cap);
                const spore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), glowMat);
                spore.position.set(tx, 22, tz);
                this.group.add(spore);
                this.torches.push(spore);
            } else if (theme === 'wrath') {
                const statue = new THREE.Mesh(
                    new THREE.ConeGeometry(6, 34, 5),
                    new THREE.MeshStandardMaterial({ color: 0x51151b, roughness: 0.9 })
                );
                statue.position.set(tx, 14, tz);
                this.group.add(statue);
                const chain = new THREE.Mesh(
                    new THREE.TorusGeometry(9, 0.32, 6, 28),
                    new THREE.MeshStandardMaterial({ color: 0x5d4037, metalness: 0.8, roughness: 0.4 })
                );
                chain.position.set(tx, 9, tz);
                chain.rotation.x = Math.PI / 2;
                this.group.add(chain);
            } else if (theme === 'heresy') {
                const tomb = new THREE.Mesh(
                    new THREE.BoxGeometry(8, 17, 6),
                    new THREE.MeshStandardMaterial({ color: 0x4e2118, roughness: 0.85 })
                );
                tomb.position.set(tx, 8, tz);
                tomb.rotation.y = angle;
                this.group.add(tomb);
                const lid = new THREE.Mesh(new THREE.BoxGeometry(9, 1.4, 7), rockMat);
                lid.position.set(tx, 17, tz);
                lid.rotation.y = angle;
                this.group.add(lid);
                const graveFlame = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), glowMat);
                graveFlame.position.set(tx, 20, tz);
                this.group.add(graveFlame);
                this.torches.push(graveFlame);
            } else if (theme === 'violence') {
                const tree = new THREE.Mesh(
                    new THREE.CylinderGeometry(1.3, 3.5, 28, 6),
                    new THREE.MeshStandardMaterial({ color: 0x3e181a, roughness: 0.95 })
                );
                tree.position.set(tx, 12, tz);
                tree.rotation.z = Math.sin(i * 3) * 0.22;
                this.group.add(tree);
                for (let branch = 0; branch < 3; branch++) {
                    const limb = new THREE.Mesh(new THREE.ConeGeometry(1.3, 13, 5), rockMat);
                    limb.position.set(tx + (branch - 1) * 3.5, 22 + branch * 2, tz);
                    limb.rotation.z = (branch - 1) * 0.65;
                    this.group.add(limb);
                }
            } else if (theme === 'fraud') {
                const pit = new THREE.Mesh(
                    new THREE.CylinderGeometry(10, 7, 24, 10, 1, true),
                    new THREE.MeshStandardMaterial({ color: 0x211432, side: THREE.DoubleSide, roughness: 0.75 })
                );
                pit.position.set(tx, 10, tz);
                this.group.add(pit);
                const bridge = new THREE.Mesh(
                    new THREE.BoxGeometry(20, 1.2, 3.2),
                    new THREE.MeshStandardMaterial({ color: 0x49365d, roughness: 0.8 })
                );
                bridge.position.set(tx, 16 + (i % 2) * 3, tz);
                bridge.rotation.y = angle;
                this.group.add(bridge);
            } else {
                const tower = new THREE.Mesh(
                    new THREE.CylinderGeometry(2.5, 5.5, 48, 6),
                    new THREE.MeshStandardMaterial({ color: 0x221014, roughness: 0.8 })
                );
                tower.position.set(tx, 18, tz);
                this.group.add(tower);

                const crown = new THREE.Mesh(new THREE.OctahedronGeometry(3.0, 0), glowMat);
                crown.position.set(tx, 45, tz);
                this.group.add(crown);
                this.torches.push(crown);
            }
        }
    }

    openPortal() {
        if (this.portalMesh) {
            this.portalActive = true;
            this.portalMesh.visible = true;
        }
    }

    isOverChasm(position) {
        const axisPosition = this.routeAxis === 'z' ? position.z : position.x;
        return Math.abs(axisPosition) < this.parkourGapHalfWidth;
    }

    // === EPİK CEHENNEM TACİRİ (TRADER) NPC ===
    // Taçlı, pelerinli, büyülü dönen rün halkalı, asalı ve pazar tezgahlı görkemli NPC!
    spawnTrader() {
        if (this.traderMesh) return;

        const trader = new THREE.Group();
        trader.position.copy(this.traderPosition);

        const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.85, roughness: 0.2 });
        const robeMat = new THREE.MeshStandardMaterial({ color: 0x4a148c, roughness: 0.65 });
        const glowMat = new THREE.MeshBasicMaterial({ color: 0xe040fb });
        const mantleMat = new THREE.MeshStandardMaterial({ color: 0x210b32, roughness: 0.82 });

        // Katmanlı Mor & Altın Cübbe
        const robe = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.6, 10), robeMat);
        robe.position.y = 1.3;
        trader.add(robe);
        const mantle = new THREE.Mesh(new THREE.ConeGeometry(1.32, 2.9, 10), mantleMat);
        mantle.position.set(0, 1.28, -0.18);
        trader.add(mantle);
        const belt = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.09, 8, 18), goldMat);
        belt.position.y = 0.82;
        belt.rotation.x = Math.PI / 2;
        trader.add(belt);
        const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat);
        chestGem.position.set(0, 1.92, 0.55);
        trader.add(chestGem);

        for (const side of [-1, 1]) {
            const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.43, 8, 6), goldMat);
            pauldron.scale.set(1.3, 0.55, 1);
            pauldron.position.set(side * 0.78, 2.12, 0);
            trader.add(pauldron);
        }

        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.14, 8, 16), goldMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 2.3;
        trader.add(collar);

        // Kapüşon & Parlayan Altın Gözler
        const hood = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 10), new THREE.MeshStandardMaterial({ color: 0x1a0b2e }));
        hood.position.y = 2.75;
        trader.add(hood);

        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
        eyeL.position.set(-0.15, 2.78, 0.42);
        trader.add(eyeL);
        const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
        eyeR.position.set(0.15, 2.78, 0.42);
        trader.add(eyeR);

        // Boynuzlu Altın Taç
        [-0.25, 0.25].forEach(hx => {
            const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.6, 5), goldMat);
            horn.position.set(hx, 3.28, 0);
            horn.rotation.z = hx > 0 ? -0.35 : 0.35;
            trader.add(horn);
        });

        // Büyülü Asa
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.2, 6), goldMat);
        staff.position.set(1.1, 1.6, 0.3);
        trader.add(staff);
        const staffOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), glowMat);
        staffOrb.position.set(1.1, 3.3, 0.3);
        trader.add(staffOrb);

        // Önünde Büyülü Pazar Tezgahı / Halı
        const rug = new THREE.Mesh(
            new THREE.CylinderGeometry(2.4, 2.4, 0.08, 16),
            new THREE.MeshBasicMaterial({ color: 0x6a1b9a, transparent: true, opacity: 0.7 })
        );
        rug.position.y = 0.05;
        trader.add(rug);

        // Etrafında dönen 2 Büyük Rün Halkası (Çok Epik Görünür!)
        for (let r = 0; r < 2; r++) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6 + r * 0.4, 0.05, 8, 32), r === 0 ? goldMat : glowMat);
            ring.position.y = 1.8;
            trader.add(ring);
            this.traderRings.push(ring);
        }

        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
        marker.position.y = 4.2;
        trader.add(marker);
        trader.userData.marker = marker;

        const light = new THREE.PointLight(0xe040fb, 6, 22);
        light.position.y = 2.8;
        trader.add(light);
        const halo = new THREE.Mesh(
            new THREE.TorusGeometry(1.45, 0.07, 8, 32),
            new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.8 })
        );
        halo.position.y = 3.65;
        halo.rotation.x = Math.PI / 2.4;
        trader.add(halo);
        trader.userData.halo = halo;
        trader.userData.chestGem = chestGem;

        this.group.add(trader);
        this.traderMesh = trader;
        this.traderActive = true;
    }

    update(dt, time, playerPos) {
        // Sıvı denizini yavaşça akıt!
        if (this.liquidTex) {
            this.liquidTex.offset.x += dt * 0.04;
            this.liquidTex.offset.y += dt * 0.025;
        }

        for (let i = 0; i < this.torches.length; i++) {
            const flame = this.torches[i];
            flame.rotation.y += dt * 2.5;
            flame.scale.y = 0.9 + Math.sin(time * 8 + i) * 0.22;
        }

        if (this.embers) {
            const pos = this.embers.geometry.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                let y = pos.getY(i);
                let x = pos.getX(i);
                let z = pos.getZ(i);
                if (this.particleTheme === 'treachery') {
                    y -= dt * 2.8;
                    x += Math.sin(time + i) * dt * 0.25;
                    if (y < 0) y = 35;
                } else if (this.particleTheme === 'lust') {
                    const angle = dt * (0.18 + (i % 5) * 0.025);
                    const nextX = x * Math.cos(angle) - z * Math.sin(angle);
                    z = x * Math.sin(angle) + z * Math.cos(angle);
                    x = nextX;
                    y += Math.sin(time * 2 + i) * dt * 0.6;
                } else if (this.particleTheme === 'fraud') {
                    x += dt * (i % 2 === 0 ? 1.6 : -1.6);
                    y += Math.sin(time + i) * dt * 0.35;
                } else {
                    y += dt * (this.particleTheme === 'gluttony' ? 1.2 : 3.5);
                    x += Math.sin(time * 0.7 + i) * dt * 0.3;
                    if (y > 35) y = 0;
                }
                if (x > 70) x = -70;
                if (x < -70) x = 70;
                if (z > 70) z = -70;
                if (z < -70) z = 70;
                pos.setX(i, x);
                pos.setY(i, y);
                pos.setZ(i, z);
            }
            pos.needsUpdate = true;
        }

        if (this.portalActive && this.portalMesh) {
            this.portalMesh.rotation.y += dt * 2.5;
            this.portalMesh.position.y = 0.15 + Math.sin(time * 4) * 0.12;
        }

        if (this.traderActive && this.traderMesh) {
            this.traderMesh.position.y = Math.sin(time * 2.2) * 0.12;
            this.traderMesh.lookAt(playerPos.x, 0, playerPos.z);
            const marker = this.traderMesh.userData.marker;
            if (marker) {
                marker.rotation.y += dt * 3;
                marker.position.y = 4.2 + Math.sin(time * 4) * 0.18;
            }
            if (this.traderRings.length >= 2) {
                this.traderRings[0].rotation.x = time * 1.4;
                this.traderRings[0].rotation.y = time * 0.8;
                this.traderRings[1].rotation.x = -time * 1.1;
                this.traderRings[1].rotation.z = time * 1.2;
            }
            const halo = this.traderMesh.userData.halo;
            if (halo) halo.rotation.y = time * 0.8;
            const gem = this.traderMesh.userData.chestGem;
            if (gem) gem.rotation.y = time * 2.5;
        }
    }
}
