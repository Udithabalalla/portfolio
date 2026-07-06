import * as THREE from "three";

// An InstancedMesh whose instances pop in one by one as a 0..1
// progress value advances — used for ink-splatter leaves and the
// blossom bloom, both driven by scroll.
//
// items: [{ pos: Vector3, quat: Quaternion, scale: number, order: 0..1 }]

export function buildScrubInstances(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.frustumCulled = false;

  const m = new THREE.Matrix4();
  const s = new THREE.Vector3();
  let lastF = -1;

  function setProgress(f) {
    if (Math.abs(f - lastF) < 0.002 && f !== 0 && f !== 1) return;
    lastF = f;
    const window = 0.18; // how long each instance takes to scale up
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const t = Math.min(Math.max((f - it.order * (1 - window)) / window, 0), 1);
      const eased = t * t * (3 - 2 * t);
      const k = it.scale * eased;
      s.set(k, k, k);
      m.compose(it.pos, it.quat, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  setProgress(0);
  return { mesh, setProgress };
}
