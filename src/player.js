// ============================================================================
// 🏃 BİRİNCİ ŞAHIS OYUNCU KONTROLÜ (player.js)
// Hızlı FPS hareketi, zıplama, Dash, Sağ Tık / Q (Yetenek) ve E (Tüccar) kontrolü.
// ============================================================================

import * as THREE from 'three';
import { ARENA_RADIUS } from './arena.js';

export class FirstPersonPlayer {
    constructor(camera) {
        this.camera = camera;

        this.position = new THREE.Vector3(0, 1.8, 18);
        this.checkpointPosition = new THREE.Vector3(0, 1.8, 18);
        this.velocityY = 0;
        this.isGrounded = true;

        this.yaw = 0;
        this.pitch = 0;
        this.mouseSensitivity = 0.0022; // Ayarlardan değiştirilebilir fare hassasiyeti

        // Oynanış istatistikleri (Altın ve Yetenek bekleme çarpanı eklendi)
        this.stats = {
            health: 200,
            maxHealth: 200,
            gold: 0,
            moveSpeed: 15,
            dashCooldown: 1.1,
            damageBonus: 1.0,
            attackSpeedBonus: 1.0,
            skillCooldownBonus: 1.0,
            killHeal: 0,
        };

        this.dashTimer = 0;
        this.dashCooldownTimer = 0;
        this.dashDirection = new THREE.Vector3();
        this.invulnerableTimer = 0;

        this.keys = {};
        this.isPointerLocked = false;
        this.isMoving = false;
        this.leftClickPressed = false;
        this.skillPressed = false;    // Sağ Tık veya Q
        this.interactPressed = false; // E tuşu (Tüccarla konuş)
        this.onDash = null;           // Dash sesi için callback

        this._setupControls();
    }

    _setupControls() {
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;

            if (e.code === 'Space' && this.isGrounded && this.isPointerLocked) {
                this.velocityY = 11.5;
                this.isGrounded = false;
            }
            if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && this.isPointerLocked) {
                this.tryDash();
            }
            if (e.code === 'KeyQ' && this.isPointerLocked) {
                this.skillPressed = true;
            }
            if (e.code === 'KeyE' && this.isPointerLocked) {
                this.interactPressed = true;
            }
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isPointerLocked) return;
            const sensitivity = this.mouseSensitivity;
            this.yaw -= e.movementX * sensitivity;
            this.pitch -= e.movementY * sensitivity;
            const maxPitch = Math.PI / 2 - 0.1;
            this.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.pitch));
        });

        window.addEventListener('mousedown', (e) => {
            if (!this.isPointerLocked) return;
            if (e.button === 0) this.leftClickPressed = true;
            if (e.button === 2) this.skillPressed = true; // Sağ tık = Özel Yetenek!
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.leftClickPressed = false;
        });

        // Sağ tık menüsünü engelle
        window.addEventListener('contextmenu', (e) => e.preventDefault());

        document.addEventListener('pointerlockchange', () => {
            this.isPointerLocked = (document.pointerLockElement !== null);
        });
    }

    tryDash() {
        if (this.dashCooldownTimer > 0 || this.dashTimer > 0) return;

        const moveDir = this.getMoveDirection();
        this.dashDirection.copy(moveDir.lengthSq() > 0 ? moveDir : this.getForwardVector());

        this.dashTimer = 0.16;
        this.dashCooldownTimer = this.stats.dashCooldown;
        this.invulnerableTimer = 1.0;
        if (this.onDash) this.onDash();
    }

    getForwardVector() {
        return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    }

    getRightVector() {
        return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
    }

    getMoveDirection() {
        const forward = this.getForwardVector();
        const right = this.getRightVector();
        const dir = new THREE.Vector3();

        if (this.keys['KeyW'] || this.keys['ArrowUp']) dir.add(forward);
        if (this.keys['KeyS'] || this.keys['ArrowDown']) dir.sub(forward);
        if (this.keys['KeyD'] || this.keys['ArrowRight']) dir.add(right);
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) dir.sub(right);

        if (dir.lengthSq() > 0) dir.normalize();
        return dir;
    }

    takeDamage(amount) {
        if (this.invulnerableTimer > 0) return false;
        this.stats.health = Math.max(0, this.stats.health - amount);
        this.invulnerableTimer = 0.45;
        return true;
    }

    resetPositionForNewFloor(startPosition = new THREE.Vector3(0, 0, 26), yaw = 0) {
        this.position.set(startPosition.x, 1.8, startPosition.z);
        this.checkpointPosition.copy(this.position);
        this.velocityY = 0;
        this.isGrounded = true;
        this.yaw = yaw;
        this.pitch = 0;
        this.mouseSensitivity = 0.0022; // Ayarlardan değiştirilebilir fare hassasiyeti
        this.skillPressed = false;
        this.interactPressed = false;
    }

    resetAll() {
        this.resetPositionForNewFloor();
        this.stats = {
            health: 200,
            maxHealth: 200,
            gold: 0,
            moveSpeed: 15,
            dashCooldown: 1.1,
            damageBonus: 1.0,
            attackSpeedBonus: 1.0,
            skillCooldownBonus: 1.0,
            killHeal: 0,
        };
        this.dashTimer = 0;
        this.dashCooldownTimer = 0;
        this.invulnerableTimer = 0;
    }

    update(dt, pillars, arena) {
        if (this.dashCooldownTimer > 0) this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
        if (this.invulnerableTimer > 0) this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
        const previousFootY = this.position.y - 1.8;

        if (this.dashTimer > 0) {
            this.dashTimer -= dt;
            const dashSpeed = this.stats.moveSpeed * 4.5;
            this.position.addScaledVector(this.dashDirection, dashSpeed * dt);
            this.isMoving = true;
        } else {
            const moveDir = this.getMoveDirection();
            this.isMoving = moveDir.lengthSq() > 0;
            this.position.addScaledVector(moveDir, this.stats.moveSpeed * dt);
        }

        this.velocityY -= 28 * dt;
        this.position.y += this.velocityY * dt;

        let landedOnPlatform = false;
        for (const platform of arena.parkourPlatforms) {
            const feetY = this.position.y - 1.8;
            const overlaps = Math.abs(this.position.x - platform.x) <= platform.halfWidth
                && Math.abs(this.position.z - platform.z) <= platform.halfDepth;
            if (overlaps && this.velocityY <= 0 && previousFootY >= platform.topY - 0.05 && feetY <= platform.topY) {
                this.position.y = platform.topY + 1.8;
                this.velocityY = 0;
                this.isGrounded = true;
                this.checkpointPosition.copy(this.position);
                landedOnPlatform = true;
                break;
            }
        }

        if (!landedOnPlatform && !arena.isOverChasm(this.position) && this.position.y <= 1.8) {
            this.position.y = 1.8;
            this.velocityY = 0;
            this.isGrounded = true;
        }

        if (this.position.y < -5) {
            this.takeDamage(35);
            this.position.copy(this.checkpointPosition);
            this.velocityY = 0;
            this.isGrounded = true;
            this.dashTimer = 0;
        }

        const distFromCenter = Math.hypot(this.position.x, this.position.z);
        const maxAllowed = ARENA_RADIUS - 1.2;
        if (distFromCenter > maxAllowed) {
            const ratio = maxAllowed / distFromCenter;
            this.position.x *= ratio;
            this.position.z *= ratio;
        }

        for (const p of pillars) {
            const dx = this.position.x - p.x;
            const dz = this.position.z - p.z;
            const dist = Math.hypot(dx, dz);
            const minDist = p.radius + 0.6;
            if (dist < minDist && dist > 0.001) {
                this.position.x = p.x + (dx / dist) * minDist;
                this.position.z = p.z + (dz / dist) * minDist;
            }
        }

        this.camera.position.copy(this.position);
        const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
        this.camera.quaternion.setFromEuler(euler);
    }
}
