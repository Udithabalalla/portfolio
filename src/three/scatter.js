import * as THREE from "three";
import { petalTexture } from "./textures.js";

// ─────────────────────────────────────────────────────────
//  Cursor-scatter: a small POOL of sprites (recycled, never
//  allocated per-frame) flicked off the tree when the viewer
//  stirs the canopy. Pink petals on the blossom/canopy stages,
//  dark ink leaves on the leaves stage. They fall and drift on
//  the same wind as the tree, then fade and return to the pool.
// ─────────────────────────────────────────────────────────

function leafTexture(size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(46, 42, 36, 0.92)";
  // a small ink leaf — two curved halves around a midrib
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.1);
  ctx.quadraticCurveTo(size * 0.9, size * 0.4, size * 0.5, size * 0.9);
  ctx.quadraticCurveTo(size * 0.1, size * 0.4, size * 0.5, size * 0.1);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildScatter(count = 40) {
  const petalTex = petalTexture();
  const leafTex = leafTexture();
  const group = new THREE.Group();
  const items = [];

  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: petalTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: true,
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    group.add(s);
    items.push({
      sprite: s,
      active: false,
      vx: 0, vy: 0, vz: 0,
      spin: 0,
      life: 0,
      maxLife: 1,
      sway: 0,
      phase: 0,
    });
  }

  let cursor = 0;

  // fling a petal/leaf from a world point. kind: "petal" | "leaf"
  function spawn(x, y, z, kind) {
    // find a free one (round-robin, so we never scan the whole pool)
    let it = null;
    for (let n = 0; n < count; n++) {
      const cand = items[(cursor + n) % count];
      if (!cand.active) { it = cand; cursor = (cursor + n + 1) % count; break; }
    }
    if (!it) return; // pool exhausted — silently skip, keeps perf flat

    const petal = kind === "petal";
    it.sprite.material.map = petal ? petalTex : leafTex;
    it.sprite.material.color.set(petal ? 0xffffff : 0xffffff);
    it.sprite.material.needsUpdate = true;
    const sc = petal ? 0.2 + Math.random() * 0.14 : 0.16 + Math.random() * 0.12;
    it.sprite.scale.set(sc, sc, 1);
    it.sprite.position.set(x, y, z);
    it.sprite.visible = true;

    it.active = true;
    it.vx = (Math.random() - 0.5) * 0.9;
    it.vy = -(0.6 + Math.random() * 0.7);
    it.vz = (Math.random() - 0.5) * 0.5;
    it.spin = (Math.random() - 0.5) * 3.5;
    it.maxLife = 3.5 + Math.random() * 2.5;
    it.life = it.maxLife;
    it.sway = 0.5 + Math.random() * 1.1;
    it.phase = Math.random() * Math.PI * 2;
  }

  // windX: the tree's current sway, so scatter drifts on the same breeze
  function update(t, dt, windX) {
    for (const it of items) {
      if (!it.active) continue;
      it.life -= dt;
      if (it.life <= 0 || it.sprite.position.y < -1.2) {
        it.active = false;
        it.sprite.visible = false;
        it.sprite.material.opacity = 0;
        continue;
      }
      const s = it.sprite;
      s.position.x += (it.vx + windX * 2.2 + Math.sin(t * it.sway + it.phase) * 0.4) * dt;
      s.position.y += it.vy * dt;
      s.position.z += it.vz * dt;
      s.material.rotation += it.spin * dt;
      // ease in, then fade out over the last third of life
      const k = it.life / it.maxLife;
      s.material.opacity = 0.9 * Math.min(1, (1 - k) * 6) * Math.min(1, k * 3);
    }
  }

  return { group, spawn, update };
}
