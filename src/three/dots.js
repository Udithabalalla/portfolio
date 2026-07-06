import * as THREE from "three";
import { makeRng, lerp } from "./rng.js";
import { buildScrubInstances } from "./scrub.js";

// Ink-splatter foliage — the flicked dots of a sumi-e brush,
// scattered around branch tips. A portion appears with the intro;
// the rest splatter in across the "leaves" (skills) chapter.

const INK = 0x26262a;

export function buildDots(tips, seed = 555) {
  const rng = makeRng(seed);
  const geo = new THREE.CircleGeometry(1, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: INK,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: true,
  });

  const items = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const tip of tips) {
    const n = 3 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k++) {
      e.set(rng() * 0.6 - 0.3, rng() * 0.6 - 0.3, rng() * Math.PI * 2);
      q.setFromEuler(e);
      items.push({
        pos: tip.position.clone().add(
          new THREE.Vector3((rng() - 0.5) * 1.2, (rng() - 0.5) * 0.9, (rng() - 0.5) * 1.2)
        ),
        quat: q.clone(),
        scale: lerp(0.025, 0.1, rng() * rng()), // mostly small, a few bold
        // splatter follows the ink's painting order through the canopy
        order: Math.min(1, Math.max(0, tip.order + (rng() - 0.5) * 0.3)),
      });
    }
  }

  return buildScrubInstances(geo, mat, items);
}
