import * as THREE from "three";
import * as BufferGeometryUtils from "three/addons/utils/BufferGeometryUtils.js";
import { makeRng, lerp } from "./rng.js";

// ─────────────────────────────────────────────────────────
//  Procedural sumi-e tree, revealed by travelling ink.
//
//  Geometry is unchanged from before (tapered tubes along
//  jittered curves) — what changed is the reveal: instead of
//  drawRange, every branch carries an ink SCHEDULE baked into
//  a per-vertex attribute (aInk), and the whole tree merges
//  into a single geometry drawn by the ink-reveal shader.
//
//  Schedule = a branching river, at constant ink speed:
//    · roots start at t=0 (the pulse begins at the ground)
//    · the trunk starts as the root pulse fades
//    · a child branch starts exactly when the ink reaches
//      its junction on the parent (start + dur · tJunction)
//    · end-splits get a small random stagger so forks never
//      feel mechanical
//  Times are in "length units" (dur = branch length), then
//  normalised: main tree → [0,1], story branch → [1.02,1.95].
// ─────────────────────────────────────────────────────────

const MAX_DEPTH = 4;

export function buildTree(seed = 20260703, material) {
  const rng = makeRng(seed);
  const group = new THREE.Group();
  const mainParts = [];  // { geo, startRaw, durRaw, ghost, seedVal }
  const storyParts = [];
  const tips = [];       // { position, story, endRaw → order }  branch ends
  const clusters = [];   // { position, story, endRaw → order }  mid-branch blossom clumps
  let trunkCurve = null;

  function randDir(spread) {
    return new THREE.Vector3(
      (rng() - 0.5) * spread,
      (rng() - 0.5) * spread,
      (rng() - 0.5) * spread
    );
  }

  // tapered tube — identical look to the previous build
  function tube(curve, tubularSegs, radius, endRatio) {
    const radialSegs = 6;
    const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
    const pos = geo.attributes.position;
    const ringSize = radialSegs + 1;
    const center = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / ringSize);
      const t = Math.min(ring / tubularSegs, 1);
      curve.getPointAt(t, center);
      v.fromBufferAttribute(pos, i).sub(center).multiplyScalar(lerp(1, endRatio, t)).add(center);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    return geo;
  }

  function grow(start, dir, len, radius, depth, story, startRaw) {
    const steps = depth === 0 ? 7 : 5;
    const pts = [start.clone()];
    const d = dir.clone().normalize();
    const p = start.clone();
    for (let i = 1; i <= steps; i++) {
      d.add(randDir(depth === 0 ? 0.85 : 0.7)).normalize();
      if (depth === 0) {
        d.y = Math.abs(d.y) * 0.7 + 0.5;
        d.normalize();
      } else {
        const lift = i / steps;
        d.y += lerp(0.02, 0.3, lift);
        d.normalize();
      }
      p.addScaledVector(d, len / steps);
      pts.push(p.clone());
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    if (depth === 0 && !story) trunkCurve = curve;

    const geo = tube(curve, depth === 0 ? 36 : 20, radius, depth >= 2 ? 0.04 : 0.3);
    const durRaw = len; // constant ink speed: long limbs take longer
    (story ? storyParts : mainParts).push({
      geo,
      startRaw,
      durRaw,
      ghost: depth === 0 && !story ? 1 : 0,
      seedVal: rng() * 10,
    });

    const end = pts[pts.length - 1];
    const endDir = end.clone().sub(pts[pts.length - 2]).normalize();

    // blossom CLUSTERS along the finer branches — fewer, so the inner
    // branch structure shows through like the bonsai reference (the
    // outer tips still carry the dense rounded canopy pads)
    if (depth >= 2) {
      const nC = 1 + Math.floor(rng() * 2);
      for (let k = 0; k < nC; k++) {
        const tt = lerp(0.45, 0.96, rng());
        clusters.push({
          position: curve.getPointAt(tt),
          story: !!story,
          endRaw: startRaw + durRaw * tt,
        });
      }
    }

    if (depth >= MAX_DEPTH) {
      tips.push({ position: end.clone(), story: !!story, endRaw: startRaw + durRaw });
      return;
    }

    // ink reaches the branch END, then the fork splits —
    // each child slightly staggered so forks feel organic
    const nEnd = depth === 0 ? 4 : 2 + Math.floor(rng() * 2);
    for (let i = 0; i < nEnd; i++) {
      const spreadAngle = lerp(0.5, 1.2, rng());
      const around = rng() * Math.PI * 2;
      const axis = new THREE.Vector3(Math.cos(around), 0.2, Math.sin(around)).normalize();
      const childDir = endDir.clone().applyAxisAngle(axis, spreadAngle);
      if (depth === 0) childDir.y = Math.max(childDir.y, 0.3);
      grow(
        end, childDir,
        len * lerp(0.6, 0.78, rng()), radius * 0.45,
        depth + 1, story,
        startRaw + durRaw + rng() * 0.15 * len
      );
    }

    // side twigs sprout as the ink passes — more of them for a fuller crown
    const nSide = depth >= 1 ? (rng() > 0.4 ? 2 : 1) : 0;
    for (let sTwig = 0; sTwig < nSide; sTwig++) {
      const t = lerp(0.4, 0.85, rng());
      const at = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const around = rng() * Math.PI * 2;
      const axis = new THREE.Vector3(Math.cos(around), 0.1, Math.sin(around)).normalize();
      const sideDir = tangent.clone().applyAxisAngle(axis, lerp(0.8, 1.3, rng()));
      grow(
        at, sideDir,
        len * lerp(0.35, 0.5, rng()), radius * 0.35,
        depth + 1, story,
        startRaw + durRaw * t
      );
    }
  }

  // ── the pulse begins at the roots ──
  const TRUNK_START = 0.9;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.6;
    const dir = new THREE.Vector3(Math.cos(a), -0.35, Math.sin(a));
    const pts = [
      new THREE.Vector3(0, 0.32, 0),
      new THREE.Vector3(dir.x * 0.55, 0.12, dir.z * 0.55),
      new THREE.Vector3(dir.x * lerp(1.0, 1.5, rng()), -0.06, dir.z * lerp(1.0, 1.5, rng())),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    mainParts.push({
      geo: tube(curve, 10, 0.09, 0.12),
      startRaw: rng() * 0.25,
      durRaw: 1.3,
      ghost: 0,
      seedVal: rng() * 10,
    });
  }

  // gnarled trunk, rising as the root pulse fades
  grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.22, 1, 0.05), 6.0, 0.26, 0, false, TRUNK_START);

  // limbs reaching left over the water — ink reaches their
  // junctions halfway / three-quarters up the trunk
  grow(trunkCurve.getPointAt(0.5), new THREE.Vector3(-0.95, 0.35, 0.12), 3.1, 0.16, 1, false, TRUNK_START + 6.0 * 0.5);
  grow(trunkCurve.getPointAt(0.78), new THREE.Vector3(-0.65, 0.7, -0.2), 2.5, 0.13, 1, false, TRUNK_START + 6.0 * 0.78);

  // the story branch: its own ink clock, driven after arrival
  grow(trunkCurve.getPointAt(0.48), new THREE.Vector3(0.9, 0.55, 0.3), 3.4, 0.13, 1, true, 0);

  // ── normalise schedules and bake the aInk attribute ──
  function bake(parts, mapStart, mapDur) {
    for (const part of parts) {
      const n = part.geo.attributes.position.count;
      const arr = new Float32Array(n * 4);
      const s = mapStart(part.startRaw);
      const d = mapDur(part.durRaw);
      for (let i = 0; i < n; i++) {
        arr[i * 4] = s;
        arr[i * 4 + 1] = d;
        arr[i * 4 + 2] = part.seedVal;
        arr[i * 4 + 3] = part.ghost;
      }
      part.geo.setAttribute("aInk", new THREE.BufferAttribute(arr, 4));
    }
  }

  let maxEnd = 0;
  for (const part of mainParts) maxEnd = Math.max(maxEnd, part.startRaw + part.durRaw);
  bake(mainParts, (s) => s / maxEnd, (d) => d / maxEnd);

  let maxEndS = 0;
  for (const part of storyParts) maxEndS = Math.max(maxEndS, part.startRaw + part.durRaw);
  bake(storyParts, (s) => 1.02 + (0.93 * s) / maxEndS, (d) => (0.93 * d) / maxEndS);

  // blossom/foliage ordering follows the ink: branches painted first
  // bloom first — same mapping for tips and mid-branch clusters
  const orderOf = (site) =>
    site.story
      ? Math.min(1, 0.25 + (0.7 * site.endRaw) / maxEndS)
      : Math.min(1, 0.05 + (0.85 * site.endRaw) / maxEnd);
  for (const tip of tips) tip.order = orderOf(tip);
  for (const cl of clusters) cl.order = orderOf(cl);

  const mainMesh = new THREE.Mesh(
    BufferGeometryUtils.mergeGeometries(mainParts.map((p) => p.geo), false),
    material
  );
  const storyMesh = new THREE.Mesh(
    BufferGeometryUtils.mergeGeometries(storyParts.map((p) => p.geo), false),
    material
  );
  group.add(mainMesh);
  group.add(storyMesh);

  return { group, tips, clusters, trunkCurve };
}
