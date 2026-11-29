/**
 * Safe Three.js GPU resource disposal utilities.
 *
 * Module-level shared geometries, materials, and textures should be marked via
 * `markShared(...)` so traversing an Object3D tree for cleanup never disposes
 * shared caches still used by other instances or future level builds.
 */

export function markShared(resource) {
  if (!resource || typeof resource !== 'object') return resource;
  if (!resource.userData) resource.userData = {};
  resource.userData.shared = true;
  return resource;
}

export function markSharedMap(mapObj) {
  if (!mapObj || typeof mapObj !== 'object') return mapObj;
  for (const key of Object.keys(mapObj)) {
    markShared(mapObj[key]);
  }
  return mapObj;
}

const TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'specularMap',
  'gradientMap',
];

export function disposeMaterial(mat, opts = null) {
  if (!mat) return;
  const skipSet = opts?.skipTextures || null;
  const skipMats = opts?.skipMaterials || null;
  if (mat.userData?.shared) return;
  if (skipMats && skipMats.has(mat)) return;

  for (let i = 0; i < TEXTURE_KEYS.length; i++) {
    const tex = mat[TEXTURE_KEYS[i]];
    if (tex && typeof tex.dispose === 'function') {
      if (!tex.userData?.shared && !(skipSet && skipSet.has(tex))) {
        tex.dispose();
      }
    }
  }
  if (typeof mat.dispose === 'function') {
    mat.dispose();
  }
}

/**
 * Traverse an Object3D subtree and dispose every non-shared BufferGeometry,
 * Material (and its non-shared textures), and InstancedMesh buffer.
 *
 * @param {import('three').Object3D} root
 * @param {{ skipTextures?: Set<any>, skipMaterials?: Set<any>, skipGeometries?: Set<any>, keepRoot?: boolean }} [opts]
 */
export function disposeObject3D(root, opts = null) {
  if (!root) return;
  const skipGeos = opts?.skipGeometries || null;
  const skipMats = opts?.skipMaterials || null;
  const seenGeos = new Set();
  const seenMats = new Set();

  root.traverse((obj) => {
    if (opts?.keepRoot && obj === root) return;

    if (obj.isInstancedMesh && typeof obj.dispose === 'function') {
      obj.dispose();
    }

    const geo = obj.geometry;
    if (geo && !seenGeos.has(geo)) {
      seenGeos.add(geo);
      if (!geo.userData?.shared && !(skipGeos && skipGeos.has(geo))) {
        if (typeof geo.dispose === 'function') geo.dispose();
      }
    }

    const mat = obj.material;
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i++) {
        const m = mat[i];
        if (m && !seenMats.has(m)) {
          seenMats.add(m);
          disposeMaterial(m, opts);
        }
      }
    } else if (mat && !seenMats.has(mat)) {
      seenMats.add(mat);
      disposeMaterial(mat, opts);
    }

    if (obj.shadow && obj.shadow.map && typeof obj.shadow.map.dispose === 'function') {
      obj.shadow.map.dispose();
      obj.shadow.map = null;
    }
  });
}

/**
 * Remove and dispose all direct children of a Group/Object3D.
 */
export function clearAndDisposeGroup(group, opts = null) {
  if (!group) return;
  while (group.children.length > 0) {
    const child = group.children[group.children.length - 1];
    group.remove(child);
    disposeObject3D(child, opts);
  }
}
