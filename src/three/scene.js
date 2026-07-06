import * as THREE from "three";

const PAPER = 0xefe9dc;

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true, // CSS washi paper shows through
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  // clear to PAPER, not transparent: the multiply-blended painting
  // layers need paper in the framebuffer to soak into — multiplying
  // against transparent black renders nothing
  renderer.setClearColor(PAPER, 1);

  const scene = new THREE.Scene();
  // white-ish fog = branches fade to pale wash with distance (sumi-e depth)
  scene.fog = new THREE.Fog(PAPER, 16, 46);

  const fovFor = (aspect) => (aspect < 0.75 ? 56 : 42); // wider on phones

  const camera = new THREE.PerspectiveCamera(
    fovFor(window.innerWidth / window.innerHeight),
    window.innerWidth / window.innerHeight,
    0.1,
    200
  );

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = fovFor(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { renderer, scene, camera };
}

// ── camera journey: a long approach across the water,
//    then the chapters climb the tree ──
const KEYS = [
  // approach: camera rides high, looking out over the water, so the
  // island projects LOW in frame (~77% down) — standing in the lake
  // exactly where the painting places it, with open water in front
  { p: 0.0,  pos: [0, 5.0, 78],      look: [0, 16, 0] },     // far shore: island small, in the lake
  { p: 0.14, pos: [-1.2, 4.8, 63],   look: [0, 12, 0] },     // drifting closer…
  { p: 0.27, pos: [1.4, 4.4, 49],    look: [0, 10, 0] },
  { p: 0.4,  pos: [-1.2, 4.0, 36],   look: [0, 7.5, 0] },
  { p: 0.52, pos: [0, 3.4, 25],      look: [0, 4.6, 0] },    // arrival: whole scene + water
  { p: 0.585, pos: [-1.6, 3.2, 13],  look: [0.4, 3.4, 0] },  // zoom toward the story branch
  { p: 0.63, pos: [-3.1, 1.9, 14],   look: [-2.0, 2.2, 0] }, // journey: pulled back — roots + lower canopy
  { p: 0.73, pos: [4.1, 5.2, 13.3],  look: [5.8, 6.0, 0] },  // skills: pulled back — the leaf-laden canopy reads
  { p: 0.85, pos: [2.0, 8.0, 12.6],  look: [0.5, 8.8, 0] },  // projects: pulled back — the blossoms are appreciable
  { p: 1.0,  pos: [-2.3, 5.6, 22],   look: [-6.4, 6.6, 0] }, // contact: zoomed in a little more, canopy up-right
];

const smooth = (t) => t * t * (3 - 2 * t);

const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

export function applyCamera(camera, p, parallax) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const k0 = KEYS[i], k1 = KEYS[i + 1];
  const t = smooth(THREE.MathUtils.clamp((p - k0.p) / (k1.p - k0.p), 0, 1));

  _a.fromArray(k0.pos); _b.fromArray(k1.pos);
  _pos.lerpVectors(_a, _b, t);
  _a.fromArray(k0.look); _b.fromArray(k1.look);
  _look.lerpVectors(_a, _b, t);

  if (parallax) {
    // slight orbit around the look target as the mouse moves
    _pos.x += parallax.x;
    _pos.y += parallax.y;
  }

  camera.position.copy(_pos);
  camera.lookAt(_look);
}
