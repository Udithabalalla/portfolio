import * as THREE from "three";
import { makeRng, lerp } from "./rng.js";
import { petalTexture } from "./textures.js";

// Falling sakura petals — one InstancedMesh, animated on the CPU
// (a few hundred matrices per frame is cheap).

// onSplash(x, z) fires when a visible petal reaches the waterline.
export function buildPetals(count = 140, onSplash = null) {
  const rng = makeRng(42);
  const geo = new THREE.PlaneGeometry(0.22, 0.22);
  const mat = new THREE.MeshBasicMaterial({
    map: petalTexture(),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const petals = [];
  for (let i = 0; i < count; i++) {
    petals.push({
      x: lerp(-12, 12, rng()),
      y: lerp(0, 16, rng()),
      z: lerp(-7, 7, rng()),
      fall: lerp(0.35, 0.9, rng()),
      swayAmp: lerp(0.4, 1.4, rng()),
      swayFreq: lerp(0.4, 1.1, rng()),
      phase: rng() * Math.PI * 2,
      spinX: lerp(0.6, 2.2, rng()),
      spinZ: lerp(0.6, 2.2, rng()),
      scale: lerp(0.5, 1.1, rng()),
    });
  }

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();

  // density: 0..1 → how many petals are visible (contact scene turns it up)
  const state = { density: 0.35 };

  function update(t, windX = 0) {
    const visible = Math.floor(count * state.density);
    for (let i = 0; i < count; i++) {
      const pt = petals[i];
      if (i >= visible) {
        s.set(0, 0, 0);
        m.compose(p, q, s);
        mesh.setMatrixAt(i, m);
        continue;
      }
      let y = pt.y - ((t * pt.fall + pt.phase * 2) % 17);
      if (y < -1) y += 17;
      p.set(
        // drift on the same wind as the tree (taller petals catch more)
        pt.x + Math.sin(t * pt.swayFreq + pt.phase) * pt.swayAmp + windX * 3.0,
        y,
        pt.z + Math.cos(t * pt.swayFreq * 0.7 + pt.phase) * 0.5
      );
      // crossing the waterline → ripple
      if (onSplash && pt.lastY !== undefined && pt.lastY > 0.05 && y <= 0.05) {
        onSplash(p.x, p.z);
      }
      pt.lastY = y;
      e.set(t * pt.spinX + pt.phase, 0, t * pt.spinZ + pt.phase);
      q.setFromEuler(e);
      s.setScalar(pt.scale);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, update, state };
}
