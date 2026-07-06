import * as THREE from "three";
import gsap from "gsap";

// ─────────────────────────────────────────────────────────
//  The painted world — ONE painting (assets/bg.png):
//
//    scene.webp   z -60  the full landscape: sky, mountains,
//                        waterfall, banks, continuous water.
//                        Its centre island is INPAINTED OUT.
//    island.webp  z +0.55 that same island, cropped from the
//                        same painting, placed at the tree's
//                        feet — the stage the story grows on.
//    boat.webp    z -18  the boatman, drifting on the water.
//
//  Because the island crop comes from the very painting behind
//  it, tone, style and water are identical by construction —
//  no seams, no separate-material feeling. Mist sprites drift
//  between painting and tree; brush birds cross the sky.
// ─────────────────────────────────────────────────────────

const WASH_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The shared ink-wash pipeline for multiply-blended cutouts:
//   uWhite      normalises the crop's paper tone to a no-op
//   uOpacity    fades ink toward white (invisible under multiply)
//   uHaze       global-fog-driven atmospheric fade
//   uEdge       noise-eroded borders — never a straight cut
//   uWaterline  texture-space y where land meets water
//   uShoreGhost ink surviving below the waterline
const WASH_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uHaze;
  uniform vec3 uWhite; // the crop's own paper/water tone → maps to pure white
  uniform float uEdge;
  uniform float uWaterline;
  uniform float uShoreGhost;
  uniform float uSeed;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec3 c = texture2D(uMap, vUv).rgb;
    c = clamp(c / uWhite, 0.0, 1.0);

    float n = noise(vUv * vec2(9.0, 5.0) + uSeed) * 0.65
            + noise(vUv * vec2(23.0, 13.0) + uSeed * 1.73) * 0.35;

    float e = uEdge * (0.55 + 0.9 * n);
    float ex = smoothstep(0.0, e, vUv.x) * smoothstep(1.0, 1.0 - e, vUv.x);
    float ey = smoothstep(0.0, e, vUv.y) * smoothstep(1.0, 1.0 - e, vUv.y);

    float shore = smoothstep(uWaterline - 0.14 - 0.1 * n, uWaterline + 0.05 + 0.07 * n, vUv.y);
    float wet = mix(uShoreGhost, 1.0, shore);

    float nearWater = 1.0 - smoothstep(0.0, 0.2, abs(vUv.y - uWaterline));
    c = mix(c, vec3(1.0), nearWater * 0.25 * (0.7 + 0.6 * n));

    c = mix(c, vec3(1.0), uHaze);
    c = mix(vec3(1.0), c, uOpacity * ex * ey * wet);
    gl_FragColor = vec4(c, 1.0);
  }
`;

function loadTex(url) {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function washMaterial(tex, white = 0xf7f7f7, edge = 0.08, waterline = -1, ghost = 1) {
  return new THREE.ShaderMaterial({
    vertexShader: WASH_VERT,
    fragmentShader: WASH_FRAG,
    uniforms: {
      uMap: { value: tex },
      uOpacity: { value: 0 },
      uHaze: { value: 0 },
      uWhite: { value: new THREE.Color(white) },
      uEdge: { value: edge },
      uWaterline: { value: waterline },
      uShoreGhost: { value: ghost },
      uSeed: { value: Math.random() * 40 },
    },
    blending: THREE.MultiplyBlending,
    transparent: true,
    depthWrite: false,
  });
}

function mistTexture(size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(243, 238, 229, 0.85)");
  g.addColorStop(0.6, "rgba(243, 238, 229, 0.4)");
  g.addColorStop(1, "rgba(243, 238, 229, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function birdTexture(size = 96) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  ctx.strokeStyle = "rgba(46, 42, 36, 0.9)";
  ctx.lineWidth = size * 0.045;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(size * 0.08, size * 0.55);
  ctx.quadraticCurveTo(size * 0.3, size * 0.28, size * 0.5, size * 0.52);
  ctx.quadraticCurveTo(size * 0.7, size * 0.28, size * 0.92, size * 0.55);
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildLayers() {
  const group = new THREE.Group();

  // ── the painting: one continuous landscape behind everything.
  //    Unit-sized plane, rescaled every frame to exactly fill the
  //    camera frustum at its fixed depth (see fitBackdrop below) —
  //    covers any aspect ratio / dolly distance with no guesswork,
  //    the way CSS background-size:cover does for a DOM image ──
  const sceneTex = loadTex("/bg/scene.webp");
  sceneTex.wrapS = sceneTex.wrapT = THREE.ClampToEdgeWrapping;
  const IMG_ASPECT = 1672 / 941;
  const sceneMat = new THREE.MeshBasicMaterial({
    map: sceneTex,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sceneMat);
  backdrop.position.set(0, 23, -60);
  backdrop.renderOrder = -6;
  group.add(backdrop);

  const _corner = new THREE.Vector3();
  const _ray = new THREE.Vector3();
  const NDC = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

  function fitBackdrop(camera) {
    // Exactly cover the frustum's footprint on the backdrop plane:
    // unproject the four view corners, intersect each ray with z=planeZ,
    // and fit an axis-aligned box to those points. Works at ANY camera
    // angle — a symmetric margin leaves a gap when the look is off-axis.
    camera.updateMatrixWorld();
    const planeZ = backdrop.position.z;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [nx, ny] of NDC) {
      _corner.set(nx, ny, 0.5).unproject(camera);
      _ray.copy(_corner).sub(camera.position);
      const tt = (planeZ - camera.position.z) / _ray.z;
      const x = camera.position.x + _ray.x * tt;
      const y = camera.position.y + _ray.y * tt;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const margin = 1.03;
    const w = (maxX - minX) * margin;
    const h = (maxY - minY) * margin;
    backdrop.position.x = (minX + maxX) / 2;
    backdrop.position.y = (minY + maxY) / 2;
    backdrop.scale.set(w, h, 1);

    // crop-not-stretch (object-fit: cover) to the covered box's aspect
    const boxAspect = w / h;
    if (boxAspect > IMG_ASPECT) {
      sceneTex.repeat.set(1, IMG_ASPECT / boxAspect);
      sceneTex.offset.set(0, (1 - sceneTex.repeat.y) / 2);
    } else {
      sceneTex.repeat.set(boxAspect / IMG_ASPECT, 1);
      sceneTex.offset.set((1 - sceneTex.repeat.x) / 2, 0);
    }
  }

  // ── the island, cut from that same painting, at the tree's feet.
  //    crop: x 470-1140, y 665-900 of 1672×941; waterline ≈ y 800
  //    → uv 0.4255 from the bottom ──
  const islandH = 6.4 * (235 / 670);
  // per-channel white point = the crop's measured water tone (238,228,215)
  const islandMat = washMaterial(loadTex("/bg/island.webp"), 0xeee4d7, 0.12, 0.4255, 0.7);
  islandMat.uniforms.uOpacity.value = 1; // the stage never fades
  const island = new THREE.Mesh(new THREE.PlaneGeometry(6.4, islandH), islandMat);
  island.position.set(0, islandH * (0.5 - 0.4255), 0.55);
  island.renderOrder = 2; // inked over the trunk base = natural occlusion
  group.add(island);

  // ── the boatman, drifting on the painted water ──
  const boatMat = washMaterial(loadTex("/bg/boat.webp"), 0xe4dccd, 0.3, 0.55, 0.8);
  const boat = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.27), boatMat);
  const boatY = 2.27 * (0.45 - 0.5) * -1;
  boat.position.set(-8, boatY, -18);
  boat.renderOrder = -4;
  group.add(boat);

  // ── mist banks drifting between painting and tree ──
  const mistTex = mistTexture();
  const mists = [];
  const mistDefs = [
    { x: -30, y: 7,   z: -45, w: 64, h: 18, speed: 0.021, amp: 9,   o: 0.5 },
    { x: 25,  y: 4.5, z: -28, w: 46, h: 13, speed: 0.03,  amp: 7,   o: 0.42 },
    { x: -8,  y: 1.6, z: -6,  w: 30, h: 8,  speed: 0.042, amp: 5,   o: 0.34 },
    { x: 6,   y: 0.7, z: 2.5, w: 17, h: 5,  speed: 0.055, amp: 3.5, o: 0.26 },
  ];
  for (const d of mistDefs) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(d.w, d.h),
      new THREE.MeshBasicMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
      })
    );
    m.position.set(d.x, d.y, d.z);
    m.renderOrder = d.z > 0 ? 3 : -1;
    m.userData = d;
    group.add(m);
    mists.push(m);
  }

  // ── brush-stroke birds (the painting has its own, far away) ──
  const birdTex = birdTexture();
  const birds = [];
  const birdDefs = [
    { y: 19, z: -32, speed: 1.6, dir: 1,  scale: 1.1,  phase: 0 },
    { y: 22, z: -38, speed: 1.2, dir: -1, scale: 1.4,  phase: 40 },
    { y: 16.5, z: -26, speed: 2.0, dir: 1, scale: 0.85, phase: 70 },
  ];
  for (const d of birdDefs) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: birdTex, transparent: true, opacity: 0, depthWrite: false })
    );
    s.scale.set(d.scale, d.scale, 1);
    s.position.set(0, d.y, d.z);
    s.userData = d;
    group.add(s);
    birds.push(s);
  }

  const v = new THREE.Vector3();

  // s: { land, deepMist } — how present the painted world is, and the
  // whiteout beat. fog: the scene fog, so every layer shares ONE
  // atmosphere with the tree.
  function update(t, camera, s, fog) {
    sceneMat.opacity = s.land;
    fitBackdrop(camera);

    const fogHaze = (mesh, cap = 0.85) => {
      const dist = camera.position.distanceTo(mesh.getWorldPosition(v));
      const f = (dist - fog.near) / Math.max(fog.far - fog.near, 1);
      return THREE.MathUtils.clamp(f, 0, cap);
    };
    islandMat.uniforms.uHaze.value = fogHaze(island, 0.55);
    boatMat.uniforms.uHaze.value = fogHaze(boat);

    boatMat.uniforms.uOpacity.value = s.land;
    boat.position.x = -8 + Math.sin(t * 0.05) * 2.5;
    boat.position.y = boatY + Math.sin(t * 0.55) * 0.045;
    boat.rotation.z = Math.sin(t * 0.5) * 0.025;

    for (const m of mists) {
      const d = m.userData;
      m.position.x = d.x + Math.sin(t * d.speed * 2 * Math.PI + d.x) * d.amp;
      m.material.opacity =
        d.o * (0.75 + 0.25 * Math.sin(t * 0.11 + d.y)) * s.land * (1 + s.deepMist * 1.4);
    }

    for (const b of birds) {
      const d = b.userData;
      const span = 110;
      let x = ((t * d.speed + d.phase) % span) - span / 2;
      b.position.x = x * d.dir;
      b.position.y = d.y + Math.sin(t * 0.7 + d.phase) * 0.6;
      b.scale.y = d.scale * (0.72 + 0.28 * Math.abs(Math.sin(t * 3.2 + d.phase)));
      b.material.opacity = 0.55 * s.land;
    }
  }

  // landfall: a small flock startles out of the canopy the moment
  // the ink finishes painting the tree
  function takeOff() {
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: birdTex, transparent: true, opacity: 0, depthWrite: false })
      );
      s.scale.set(0.7, 0.7, 1);
      s.position.set(1.2 + i * 0.5, 7.2 + i * 0.6, 1.5);
      group.add(s);
      const tl = gsap.timeline({ delay: i * 0.22, onComplete: () => group.remove(s) });
      tl.to(s.material, { opacity: 0.6, duration: 0.4 }, 0)
        .to(s.position, {
          x: `+=${14 + i * 3}`, y: `+=${6 + i * 1.5}`,
          duration: 3.6, ease: "power1.out",
        }, 0)
        .to(s.material, { opacity: 0, duration: 1.2 }, 2.4);
    }
  }

  return { group, update, takeOff };
}
