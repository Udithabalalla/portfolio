import * as THREE from "three";
import { makeRng, lerp } from "./rng.js";
import { blossomTexture, tanzakuTexture } from "./textures.js";
import { buildScrubInstances } from "./scrub.js";

// The tree begins as monochrome ink; pink arrives only when the
// story reaches the blossom (projects) chapter.
//   cloud — scroll-scrubbed bloom across the canopy
//   nodes — larger interactive flowers marking each project

export function buildBlossoms(tips, clusters, projectCount, seed = 777) {
  const rng = makeRng(seed);
  const tex = blossomTexture();
  const flowerGeo = new THREE.PlaneGeometry(1, 1);

  // ── canopy bloom (scrubbed by scroll) ──
  const cloudMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });

  const items = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  // a full sakura: dense clumps at the tips AND all along the branches
  const bloomAt = (site, count, spread) => {
    for (let k = 0; k < count; k++) {
      // spin freely around the plane normal only — shallow X/Y tilts
      // so no instance is ever seen edge-on as a streak
      e.set(rng() * 0.5 - 0.25, rng() * 0.9 - 0.45, rng() * Math.PI * 2);
      q.setFromEuler(e);
      items.push({
        pos: site.position.clone().add(
          new THREE.Vector3(
            (rng() - 0.5) * spread,
            (rng() - 0.5) * spread * 0.75,
            (rng() - 0.5) * spread
          )
        ),
        quat: q.clone(),
        scale: lerp(0.18, 0.4, rng()),
        // bloom follows the ink: branches painted first bloom first
        order: Math.min(1, Math.max(0, site.order + (rng() - 0.5) * 0.22)),
      });
    }
  };
  // ~7.5/10 of the previous density: outer tips stay full (rounded
  // canopy pads), interior clusters thinned so branches read through
  for (const tip of tips) bloomAt(tip, tip.story ? 7 : 5, 0.85);
  for (const cl of clusters) bloomAt(cl, cl.story ? 4 : 3, 0.62);
  const cloud = buildScrubInstances(flowerGeo, cloudMat, items);

  // ── interactive node blossoms (projects) ──
  const sorted = [...tips].sort(
    (a, b) => (b.story ? 1 : 0) - (a.story ? 1 : 0) || b.position.y - a.position.y
  );
  const chosen = [];
  for (const tip of sorted) {
    if (chosen.length >= projectCount) break;
    if (chosen.every((c) => c.position.distanceTo(tip.position) > 2.2)) chosen.push(tip);
  }

  const nodes = chosen.map((tip, idx) => {
    const mesh = new THREE.Mesh(
      flowerGeo,
      new THREE.MeshBasicMaterial({
        map: tex,
        // deeper crimson than the canopy's dusty pink — these three
        // must read as different at a glance
        color: 0xc9776a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false, // node flowers stay vivid
      })
    );
    mesh.position.copy(tip.position);
    mesh.scale.setScalar(0.001);
    mesh.userData.projectIndex = idx;
    mesh.userData.baseScale = 0.8;
    mesh.userData.revealK = 0; // animated 0→1 when the flowers first bloom
    mesh.userData.hoverK = 1;  // pulsed by pointer hover

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.8, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.userData.projectIndex = idx;
    mesh.add(hit);

    // numbered tanzaku tag hanging beneath the flower — the signpost
    // that says "this blossom opens"
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 1),
      new THREE.MeshBasicMaterial({
        map: tanzakuTexture(`0${idx + 1}`),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      })
    );
    tag.position.set(0, -0.95, 0.02);
    tag.userData.projectIndex = idx;
    mesh.userData.tag = tag;
    mesh.add(tag);

    return mesh;
  });

  return { cloud, nodes };
}
