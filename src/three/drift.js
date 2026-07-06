import * as THREE from "three";
import { makeRng, lerp } from "./rng.js";
import { petalTexture } from "./textures.js";

// ─────────────────────────────────────────────────────────
//  Lens-drift petals: a few sakura petals that always float
//  CLOSE to the camera, blowing slowly across the view. They
//  live in camera space, so wherever the story is they read as
//  near-foreground — giving the still hero immediate life and
//  a sense of depth against the far painting. Cheap: ~16 sprites.
// ─────────────────────────────────────────────────────────

export function buildDrift(count = 16) {
  const rng = makeRng(7);
  const tex = petalTexture();
  const group = new THREE.Group();
  const petals = [];

  const SPAN_X = 22; // how wide the drifting field is, in camera space
  const SPAN_Y = 14;

  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false, // always over the painting; they're "on the lens"
      fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.renderOrder = 50;
    group.add(s);
    petals.push({
      sprite: s,
      lx: lerp(-SPAN_X / 2, SPAN_X / 2, rng()),
      ly: lerp(-SPAN_Y / 2, SPAN_Y / 2, rng()),
      lz: lerp(9, 17, rng()), // distance in front of the lens
      fall: lerp(0.5, 1.3, rng()),
      driftX: lerp(0.15, 0.5, rng()),
      swayAmp: lerp(0.5, 1.3, rng()),
      swayFreq: lerp(0.5, 1.2, rng()),
      phase: rng() * Math.PI * 2,
      spin: lerp(0.4, 1.2, rng()) * (rng() > 0.5 ? 1 : -1),
      scale: lerp(0.12, 0.32, rng()),
    });
  }

  const local = new THREE.Vector3();

  // amount 0..1 — how present the drift is (faded out once real petals bloom)
  function update(t, camera, amount) {
    for (const p of petals) {
      // slow diagonal drift, wrapping around the field
      let ly = p.ly - ((t * p.fall) % SPAN_Y);
      if (ly < -SPAN_Y / 2) ly += SPAN_Y;
      let lx = p.lx - ((t * p.driftX) % SPAN_X) + Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
      if (lx < -SPAN_X / 2) lx += SPAN_X;

      // camera-space → world (camera looks down its local -z)
      local.set(lx, ly, -p.lz).applyMatrix4(camera.matrixWorld);
      p.sprite.position.copy(local);

      p.sprite.scale.setScalar(p.scale);
      p.sprite.material.rotation = t * p.spin + p.phase;
      // fade near the edges of the field so nothing pops in/out
      const edge =
        Math.min(1, (SPAN_X / 2 - Math.abs(lx)) / 3) *
        Math.min(1, (SPAN_Y / 2 - Math.abs(ly)) / 3);
      p.sprite.material.opacity = 0.85 * amount * Math.max(0, edge);
    }
  }

  return { group, update };
}
