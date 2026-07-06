import * as THREE from "three";
import { makeRng, lerp } from "./rng.js";

// The islet the tree grows from — dark ink mound, a paler wash
// behind it, and calligraphic grass blades — plus a faded mirror
// of the whole tree in the water, like the reference painting.

const INK = 0x2e2a24;

export function buildBase(seed = 99) {
  const rng = makeRng(seed);
  const group = new THREE.Group();

  const inkMat = new THREE.MeshBasicMaterial({ color: INK, fog: true });

  // islet mound: squashed sphere with a jittered, organic edge
  const moundGeo = new THREE.SphereGeometry(1.7, 28, 14);
  {
    const pos = moundGeo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).multiplyScalar(1 + (rng() - 0.5) * 0.07);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
  }
  const mound = new THREE.Mesh(moundGeo, inkMat);
  mound.scale.set(1.5, 0.2, 0.95);
  mound.position.y = -0.1;
  group.add(mound);

  // pale wash behind — mist / far bank
  const wash = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 20, 10),
    new THREE.MeshBasicMaterial({ color: 0xaea491, transparent: true, opacity: 0.22, fog: true })
  );
  wash.scale.set(1.6, 0.16, 1);
  wash.position.set(0.8, -0.28, -1.4);
  group.add(wash);

  // grass: thin ink blades leaning every which way
  const bladeGeo = new THREE.ConeGeometry(0.018, 1, 4);
  bladeGeo.translate(0, 0.5, 0); // pivot at the root
  const blades = 90;
  const grass = new THREE.InstancedMesh(bladeGeo, inkMat, blades);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let i = 0; i < blades; i++) {
    // cluster around the trunk and at the islet's edges
    const cluster = rng();
    const a = rng() * Math.PI * 2;
    const r = cluster < 0.55 ? lerp(0.25, 0.8, rng()) : lerp(1.2, 1.9, rng());
    p.set(Math.cos(a) * r * 1.2, 0.02 + Math.max(0, 0.28 - r * 0.15), Math.sin(a) * r * 0.8);
    e.set((rng() - 0.5) * 1.1, rng() * Math.PI * 2, (rng() - 0.5) * 1.1);
    q.setFromEuler(e);
    const h = lerp(0.35, 1.05, rng());
    s.set(1, h, 1);
    m.compose(p, q, s);
    grass.setMatrixAt(i, m);
  }
  group.add(grass);

  return { group };
}

// Faded upside-down copy of the tree + islet — the water reflection.
// Cloned meshes share geometry, so drawRange growth (intro and the
// scroll-grown story branch) is mirrored for free.
export function buildReflection(sources) {
  const mirror = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0x877e6e,
    transparent: true,
    opacity: 0.16,
    fog: true,
  });
  for (const src of sources) {
    src.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) {
        const c = o.clone();
        c.material = mat;
        // bake world transform, since the clone lives in a new group
        o.updateWorldMatrix(true, false);
        c.applyMatrix4(o.matrixWorld);
        mirror.add(c);
      }
    });
  }
  mirror.scale.y = -0.72; // reflections foreshorten
  mirror.position.y = -0.18;
  return mirror;
}
