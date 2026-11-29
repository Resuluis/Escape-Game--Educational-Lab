import * as THREE from 'three';
import { getRoadCenterX, getTerrainHeight, isInWaterFeature } from '../world/terrain.js';
import { createSpikedBatMesh, createSurvivorMeshParts } from './characterMeshes.js';
import { generateNpcPhenotype } from '../systems/npcGenerator.js';
import { disposeObject3D } from '../utils/dispose.js';

const HELPER_NAMES = [
  'Gezgin Barış',
  'Eski İzci Turan',
  'Avcı Zehra',
  'Korucu Mert',
  'Dağcı İpek',
  'Bekçi Halil',
];

const HELPER_QUOTES = [
  'Şansın yaver gitti dostum! Bu çivili sopayı 10 saniyeliğine al, sürüyü dağıt!',
  'Tam zamanında denk geldik! Şu çivili sopayı kap, önündekileri savurup geç!',
  'Buralar kaynıyor! Al bu çivili sopayı, 10 saniye boyunca zombileri yaklaştırmazsın!',
];

const POOL_EARLY = [
  { z: -182, sideOffset: 9.8 },
  { z: -332, sideOffset: -9.8 },
  { z: -518, sideOffset: -9.8 },
];

const POOL_LATE = [
  { z: -668, sideOffset: 10.2 },
  { z: -768, sideOffset: -10.2 },
  { z: -935, sideOffset: 10.2 },
];

export class LuckyHelperManager {
  constructor(scene) {
    this.scene = scene;
    this.helpers = [];
    this._spawnHelpers();
  }

  _spawnHelpers() {
    this.dispose();

    const spotA = POOL_EARLY[Math.floor(Math.random() * POOL_EARLY.length)];
    const spotB = POOL_LATE[Math.floor(Math.random() * POOL_LATE.length)];
    const chosenSpots = [spotA, spotB];
    const names = [...HELPER_NAMES].sort(() => Math.random() - 0.5);

    chosenSpots.forEach((spot, idx) => {
      let sideOff = spot.sideOffset;
      let x = getRoadCenterX(spot.z) + sideOff;
      if (isInWaterFeature(x, spot.z, 3.0)) {
        sideOff = -sideOff;
        x = getRoadCenterX(spot.z) + sideOff;
      }
      const y = getTerrainHeight(x, spot.z);

      const group = new THREE.Group();
      group.position.set(x, y, spot.z);

      const hName = names[idx % names.length];
      const hGender = hName.includes('Zehra') || hName.includes('İpek') ? 'female' : 'male';
      const phenotype = generateNpcPhenotype(hGender, 'helper', idx + 3);
      const fig = createSurvivorMeshParts(phenotype.coatHex || 0x15803d, 0xfacc15, 1.02, 'stand', 'helper', false, phenotype);
      const dirToRoad = sideOff > 0 ? -1 : 1;
      const facingYaw = dirToRoad > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      fig.group.rotation.y = facingYaw;
      group.add(fig.group);

      // Sağ elde tutulan 3D Çivili Sopa
      const batMesh = createSpikedBatMesh();
      batMesh.position.set(0, -0.45, 0.14);
      batMesh.rotation.set(-0.6, 0, 0);
      fig.armR.add(batMesh);

      // Zümrüt yeşili işaret fişeği ve zemin halkası (şanslı yardımcı olduğunu belli eder)
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.12, 22), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      group.add(ring);

      const flareMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 2.0,
        flatShading: true,
      });
      const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.32, 6), flareMat);
      flare.position.set(dirToRoad * 0.75, 0.16, 0.4);
      group.add(flare);

      this.scene.add(group);

      this.helpers.push({
        id: `lucky-helper-${idx}`,
        name: names[idx % names.length],
        quote: HELPER_QUOTES[(idx + Math.floor(Math.random() * HELPER_QUOTES.length)) % HELPER_QUOTES.length],
        pos: new THREE.Vector3(x, y, spot.z),
        sideOffset: spot.sideOffset,
        facingYaw,
        group,
        fig,
        batMesh,
        ring,
        ringMat,
        flareMat,
        claimed: false,
        phase: Math.random() * Math.PI * 2,
      });
    });
  }

  reset() {
    this._spawnHelpers();
  }

  getNearestAvailable(pos, maxDist = 8.5) {
    let best = null;
    let bestD = maxDist;
    for (const h of this.helpers) {
      if (h.claimed) continue;
      const d = Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best;
  }

  getFirstPersonInspectPose(helper, phase = 'talk') {
    helper.group.updateMatrixWorld(true);
    const headWorld = new THREE.Vector3();
    if (helper.fig && helper.fig.headGroup) {
      helper.fig.headGroup.getWorldPosition(headWorld);
    } else {
      headWorld.copy(helper.pos).add(new THREE.Vector3(0, 1.5, 0));
    }
    const fwd = new THREE.Vector3(Math.sin(helper.facingYaw), 0, Math.cos(helper.facingYaw)).normalize();
    const camRight = new THREE.Vector3(fwd.z, 0, -fwd.x).normalize();
    const isDecide = phase === 'decide';
    const eye = headWorld
      .clone()
      .addScaledVector(fwd, isDecide ? 2.18 : 2.02)
      .add(new THREE.Vector3(0, isDecide ? 0.02 : 0.05, 0));
    const look = headWorld
      .clone()
      .addScaledVector(camRight, isDecide ? 0.58 : 0.0)
      .add(new THREE.Vector3(0, isDecide ? -0.1 : -0.24, 0));
    return { eye, look };
  }

  claimBat(helper) {
    if (!helper || helper.claimed) return null;
    helper.claimed = true;
    helper.batMesh.visible = false;
    helper.ring.visible = false;
    return {
      duration: 10.0,
      helperName: helper.name,
    };
  }

  update(dt, time, playerPos, activeInspectHelper = null) {
    for (const h of this.helpers) {
      const isInspecting = activeInspectHelper === h;
      if (!isInspecting && playerPos && Math.abs(h.pos.z - playerPos.z) > 105) continue;
      const dist = Math.hypot(h.pos.x - playerPos.x, h.pos.z - playerPos.z);
      if (isInspecting) {
        h.fig.group.rotation.y = h.facingYaw;
        h.fig.armR.rotation.z = THREE.MathUtils.lerp(h.fig.armR.rotation.z, 0.35, Math.min(1, dt * 8));
        h.fig.armL.rotation.z = THREE.MathUtils.lerp(h.fig.armL.rotation.z, -0.18, Math.min(1, dt * 8));
      } else if (!h.claimed) {
        h.fig.armR.rotation.z = 2.15 + Math.sin(time * 6.5 + h.phase) * 0.38;
        h.ringMat.opacity = 0.45 + Math.sin(time * 4.5 + h.phase) * 0.3;
        h.flareMat.emissiveIntensity = 1.5 + Math.sin(time * 9 + h.phase) * 0.7;
        if (dist < 16) {
          const yaw = Math.atan2(playerPos.x - h.pos.x, playerPos.z - h.pos.z);
          h.fig.group.rotation.y = yaw;
        }
      } else {
        h.fig.armR.rotation.z = 2.45 + Math.sin(time * 4.0 + h.phase) * 0.22;
        h.flareMat.emissiveIntensity = 0.4;
      }
    }
  }

  dispose() {
    for (let i = 0; i < this.helpers.length; i++) {
      const h = this.helpers[i];
      if (h.group) {
        this.scene.remove(h.group);
        disposeObject3D(h.group);
      }
    }
    this.helpers = [];
  }
}
