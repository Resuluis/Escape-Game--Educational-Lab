import * as THREE from 'three';
import { TRADER_NPC, TRADER_OUTPOSTS } from '../config.js';
import { getRoadCenterX, getTerrainHeight } from '../world/terrain.js';
import { createTraderOutpost } from '../world/props.js';
import { createTraderMeshParts } from './characterMeshes.js';
import { disposeObject3D } from '../utils/dispose.js';

export class TraderManager {
  constructor(scene, colliders) {
    this.scene = scene;
    this.colliders = colliders || [];
    this.outposts = [];
    this.spawnAll(true);
  }

  spawnAll(registerColliders = false) {
    for (let i = 0; i < this.outposts.length; i++) {
      const op = this.outposts[i];
      this.scene.remove(op.group);
      disposeObject3D(op.group);
    }
    this.outposts = [];

    TRADER_OUTPOSTS.forEach((cfg, idx) => {
      const group = new THREE.Group();
      const x = getRoadCenterX(cfg.z) + cfg.sideOffset;
      const y = getTerrainHeight(x, cfg.z);
      // Local +Z faces toward the valley trail
      const facingYaw = cfg.sideOffset > 0 ? -Math.PI / 2 : Math.PI / 2;

      group.position.set(x, y, cfg.z);
      group.rotation.y = facingYaw;

      const stall = createTraderOutpost();
      group.add(stall.group);

      // Stylized low-poly Hurdacı Kaya standing behind the counter facing +Z
      const npc = createTraderMeshParts(TRADER_NPC.coatColor, TRADER_NPC.hatColor, 1.04);
      npc.group.position.set(0, 0.24, 0.28);
      group.add(npc.group);

      if (registerColliders) {
        this.colliders.push({ x, z: cfg.z, radius: 3.2 });
      }

      this.scene.add(group);

      const dirToRoad = cfg.sideOffset > 0 ? -1 : 1;
      const interactPos = new THREE.Vector3(x + dirToRoad * 3.8, y, cfg.z);

      this.outposts.push({
        cfg,
        index: idx,
        group,
        facingYaw,
        pos: new THREE.Vector3(x, y, cfg.z),
        interactPos,
        calloutPos: new THREE.Vector3(x, y + 4.9, cfg.z),
        npc,
        beaconOrb: stall.beaconOrb,
        flame: stall.flame,
        visited: false,
      });
    });
  }

  update(dt, time, focusPos = null, activeInspectOutpost = null) {
    for (const op of this.outposts) {
      const isInspecting = activeInspectOutpost === op;
      if (!isInspecting && focusPos && Math.abs(focusPos.z - op.pos.z) > 105) continue;
      if (op.beaconOrb) {
        op.beaconOrb.rotation.y += dt * 2.1;
        op.beaconOrb.position.y = 5.55 + Math.sin(time * 3.2 + op.index) * 0.14;
      }
      if (op.flame) {
        op.flame.scale.y = 0.86 + Math.sin(time * 12 + op.index * 2.3) * 0.22;
        op.flame.rotation.y += dt * 2.6;
      }

      // Live NPC AI: Hurdacı Kaya tracks approaching player & lowers arm cleanly during 1st-person dialogue!
      let playerNear = isInspecting;
      let targetHeadYaw = Math.sin(time * 1.1 + op.index) * 0.24;
      if (isInspecting) {
        targetHeadYaw = Math.sin(time * 2.0) * 0.06;
      } else if (focusPos) {
        const dx = focusPos.x - op.pos.x;
        const dz = focusPos.z - op.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 56) {
          playerNear = true;
          const worldAngle = Math.atan2(dx, dz);
          let relYaw = worldAngle - op.facingYaw;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          targetHeadYaw = THREE.MathUtils.clamp(relYaw, -0.82, 0.82);
        }
      }

      if (op.npc.headGroup) {
        op.npc.headGroup.rotation.y = THREE.MathUtils.lerp(
          op.npc.headGroup.rotation.y,
          targetHeadYaw,
          Math.min(1, dt * 8)
        );
        op.npc.headGroup.rotation.x = playerNear ? Math.sin(time * 3.8) * 0.04 : 0;
      }

      const targetArmRZ = isInspecting ? 0.22 : playerNear ? 2.3 + Math.sin(time * 6.8 + op.index) * 0.36 : 0.22;
      op.npc.armR.rotation.z = THREE.MathUtils.lerp(op.npc.armR.rotation.z, targetArmRZ, Math.min(1, dt * 8));
      op.npc.armL.rotation.x = -0.44 + Math.sin(time * 2.6 + op.index) * 0.14;
    }
  }

  findNearbyOutpost(pos, radius = 15.5) {
    for (const op of this.outposts) {
      const d = Math.hypot(pos.x - op.interactPos.x, pos.z - op.interactPos.z);
      if (d < radius) return op;
    }
    return null;
  }

  getNextOutpostAhead(z) {
    let best = null;
    for (const op of this.outposts) {
      if (op.pos.z < z - 8) {
        if (!best || op.pos.z > best.pos.z) best = op;
      }
    }
    return best;
  }

  getFirstPersonInspectPose(op, phase = 'talk') {
    op.group.updateMatrixWorld(true);
    const headWorld = new THREE.Vector3();
    if (op.npc && op.npc.headGroup) {
      op.npc.headGroup.getWorldPosition(headWorld);
    } else {
      headWorld.copy(op.pos).add(new THREE.Vector3(0, 1.7, 0));
    }
    const fwd = new THREE.Vector3(Math.sin(op.facingYaw), 0, Math.cos(op.facingYaw)).normalize();
    // Right-handed Three.js: screen-RIGHT = (-fwd) x up = (fwd.z, 0, -fwd.x)
    const camRight = new THREE.Vector3(fwd.z, 0, -fwd.x).normalize();
    const isDecide = phase === 'decide';
    const eye = headWorld
      .clone()
      .addScaledVector(fwd, isDecide ? 2.38 : 2.15)
      .add(new THREE.Vector3(0, isDecide ? 0.06 : 0.08, 0));
    const look = headWorld
      .clone()
      .addScaledVector(camRight, isDecide ? 0.78 : 0.0)
      .add(new THREE.Vector3(0, isDecide ? -0.1 : -0.24, 0));
    return { eye, look };
  }

  dispose() {
    for (let i = 0; i < this.outposts.length; i++) {
      const op = this.outposts[i];
      if (op.group) {
        this.scene.remove(op.group);
        disposeObject3D(op.group);
      }
    }
    this.outposts = [];
  }
}
