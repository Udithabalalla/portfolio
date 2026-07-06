import * as THREE from "three";
import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { createScene, applyCamera } from "./three/scene.js";
import { buildLayers } from "./three/layers.js";
import { lerp } from "./three/rng.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
import { buildTree } from "./three/tree.js";
import { createInkMaterials } from "./three/inkFlow.js";
import { buildDots } from "./three/dots.js";
import { buildBlossoms } from "./three/blossoms.js";
import { buildPetals } from "./three/petals.js";
import { buildDrift } from "./three/drift.js";
import { buildScatter } from "./three/scatter.js";
import { approachQuotes, journey, skills, projects, contact } from "./content.js";

gsap.registerPlugin(ScrollToPlugin);

/* ══════════════ DOM content ══════════════ */

document.getElementById("timeline").innerHTML = journey
  .map(
    (j) => `<li>
      <span class="t-year">${j.year}</span>
      <h3>${j.title}</h3>
      <p>${j.text}</p>
    </li>`
  )
  .join("");

document.getElementById("skill-groups").innerHTML = skills
  .map(
    (g) => `<div class="skill-group">
      <h3>${g.group}</h3>
      <div class="skill-tags">${g.items.map((s) => `<span>${s}</span>`).join("")}</div>
    </div>`
  )
  .join("");

document.getElementById("project-cards").innerHTML = projects
  .map(
    (p, i) => `<article class="project-card" data-index="${i}">
      <span class="p-index">0${i + 1}</span>
      <h3>${p.title}</h3>
      <p class="p-tag">${p.tag}</p>
      <p class="p-desc">${p.desc}</p>
      <a href="${p.link}" target="_blank" rel="noreferrer">view project</a>
    </article>`
  )
  .join("");

document.getElementById("contact-links").innerHTML = contact
  .map((c) => `<a href="${c.href}" target="_blank" rel="noreferrer">${c.label}</a>`)
  .join("");

const KANJI_NUMS = ["一", "二", "三", "四", "五"];
document.getElementById("quotes").innerHTML = approachQuotes
  .map(
    (q, i) => `<figure class="quote">
      <p class="q-stage">— ${q.stage} —</p>
      <p class="q-idx">${KANJI_NUMS[i]}<span> ／ 五</span></p>
      <p class="q-jp ink-reveal">${q.jp}</p>
      <span class="q-mark"></span>
      <p class="q-en">${q.en}</p>
    </figure>`
  )
  .join("");

/* ══════════════ three.js world ══════════════ */

const canvas = document.getElementById("scene");
const { renderer, scene, camera } = createScene(canvas);

// the painted world as depth layers inside the scene — one camera
// moves painting, mist, birds and tree together
const layers = buildLayers();
scene.add(layers.group);

// travelling-ink materials: one shared uProgress clock
const inkMats = createInkMaterials();
if (reducedMotion) inkMats.setWind(0); // calm for reduced-motion visitors

const { group: tree, tips, clusters } = buildTree(20260703, inkMats.main);
scene.add(tree);

// water mirror: tree meshes share geometry AND the ink clock, so the
// reflection paints in sync — its shader adds shimmer + depth fade
const treeMirror = new THREE.Group();
tree.traverse((o) => {
  if (o.isMesh) {
    const c = o.clone();
    c.material = inkMats.reflection;
    treeMirror.add(c);
  }
});
treeMirror.scale.y = -0.72;
treeMirror.position.y = -0.18;
scene.add(treeMirror);

const dots = buildDots(tips); // ink-splatter foliage
scene.add(dots.mesh);

const { cloud, nodes } = buildBlossoms(tips, clusters, projects.length);
scene.add(cloud.mesh);
nodes.forEach((n) => scene.add(n));

// ripple rings where petals meet the water
const ripplePool = [];
for (let i = 0; i < 10; i++) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1, 40),
    new THREE.MeshBasicMaterial({
      color: 0x5c544a,
      transparent: true,
      opacity: 0,
      fog: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.visible = false;
  scene.add(ring);
  ripplePool.push(ring);
}

function splash(x, z) {
  const ring = ripplePool.find((r) => !r.visible);
  if (!ring) return;
  ring.visible = true;
  ring.position.x = x;
  ring.position.z = z;
  ring.scale.setScalar(0.22);
  ring.material.opacity = 0.3;
  gsap.to(ring.scale, { x: 1.9, y: 1.9, z: 1.9, duration: 1.7, ease: "power1.out" });
  gsap.to(ring.material, {
    opacity: 0, duration: 1.7, ease: "power1.out",
    onComplete: () => { ring.visible = false; },
  });
}

const petals = buildPetals(140, splash);
scene.add(petals.mesh);

// lens-drift petals: near-foreground life, strongest on the still hero
const drift = buildDrift();
scene.add(drift.group);

// cursor-scatter: petals/leaves flicked off the tree when stirred
const scatter = buildScatter();
scene.add(scatter.group);

/* ══════════════ scroll bands ══════════════ */

const SCROLL_VH = 1800;
document.getElementById("scroll-space").style.height = `${SCROLL_VH}vh`;

// p 0 → 0.52 is the approach across the water (5 lingering quote
// stops while the tree materialises from the mist), then the chapters.
const BANDS = {
  hero:     [0.0, 0.025],
  journey:  [0.6, 0.67],
  skills:   [0.7, 0.76],
  projects: [0.81, 0.895],
  contact:  [0.93, 1.01],
};

// scroll-scrubbed story beats
const BEATS = {
  storyBranch: [0.53, 0.6],   // the chosen branch grows as we zoom in
  leaves:      [0.665, 0.73], // ink foliage splatters in
  bloom:       [0.755, 0.85], // red arrives
};

// approach quote slots — long holds so each proverb lingers
const QUOTE_START = 0.075;
const QUOTE_STEP = 0.085;
const QUOTE_HOLD = 0.062;
const QUOTE_FADE = 0.016;
const FADE = 0.05;

const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

function bandAlpha(key, p) {
  const [a, b] = BANDS[key];
  const rise = key === "hero" ? 1 : smoothstep(a - FADE, a, p);
  const fall = 1 - smoothstep(b, b + FADE, p);
  return Math.min(rise, fall);
}

const panels = {};
document.querySelectorAll(".panel").forEach((el) => (panels[el.dataset.key] = el));

// headers get a brush-written reveal when their chapter arrives
const revealTargets = {};
const prevVisible = {};
for (const key in panels) {
  revealTargets[key] = panels[key].querySelectorAll(".over-title, h1, h2");
  revealTargets[key].forEach((el) => el.classList.add("ink-reveal"));
  prevVisible[key] = false;
}
let introPlayed = false;

function playReveal(key) {
  const dur = reducedMotion ? 0.01 : 1.3;
  gsap.fromTo(
    revealTargets[key],
    { backgroundPosition: "100% 0%" },
    { backgroundPosition: "0% 0%", duration: dur, ease: "power2.inOut", stagger: reducedMotion ? 0 : 0.18 }
  );
}
function resetReveal(key) {
  gsap.killTweensOf(revealTargets[key]);
  gsap.set(revealTargets[key], { backgroundPosition: "100% 0%" });
}

// signature + hanko stamp: one prebuilt timeline, played when the
// contact chapter is on screen and rewound when it fully leaves —
// state-driven, so it can never be stranded mid-flight
const stampTl = gsap.timeline({ paused: true });
stampTl
  .fromTo(
    ".signature",
    { backgroundPosition: "100% 0%" },
    { backgroundPosition: "0% 0%", duration: 1.2, ease: "power2.inOut" },
    0.5
  )
  .fromTo(
    ".seal",
    { scale: 2.3, autoAlpha: 0, rotation: -18 },
    { scale: 1, autoAlpha: 1, rotation: -3, duration: 0.3, ease: "power4.in" },
    1.5
  )
  .to(".seal", { scale: 0.93, duration: 0.09 }, 1.82)
  .to(".seal", { scale: 1, duration: 0.18 }, 1.91);
if (reducedMotion) stampTl.timeScale(100);

// approach quotes: brush-written as each stop is reached
const quoteEls = [...document.querySelectorAll("#quotes .quote")];
const prevQuoteVis = quoteEls.map(() => false);

function quoteAlpha(i, p) {
  const a = QUOTE_START + i * QUOTE_STEP;
  const b = a + QUOTE_HOLD;
  return Math.min(smoothstep(a - QUOTE_FADE, a, p), 1 - smoothstep(b, b + QUOTE_FADE, p));
}
let landNow = 0; // how present the painted world is this frame
let deepMistNow = 0; // whiteout at the middle of the crossing
let bloomNow = 0; // canopy bloom progress (drives the petal hand-off)
let birdsTookOff = false;
const scrollHint = document.getElementById("scroll-hint");
const waypointBtns = [...document.querySelectorAll("#waypoints button")];

let targetP = 0;
let currentP = 0;
let flowersVisNow = 0; // how present the interactive project flowers are
const landIntro = { f: 0 }; // landscape fades in with the intro

function readScroll() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  targetP = max > 0 ? window.scrollY / max : 0;
}
window.addEventListener("scroll", readScroll, { passive: true });

function updateOverlays(p) {
  for (const key in panels) {
    const a = bandAlpha(key, p);
    const el = panels[key];
    el.style.opacity = a.toFixed(3);
    el.style.visibility = a > 0.01 ? "visible" : "hidden";
    el.classList.toggle("visible", a > 0.5);
    el.style.transform = `translateY(${(1 - a) * 28}px)`;

    // ink-writing on chapter entry, rewound when the chapter leaves
    const vis = introPlayed && a > 0.35;
    if (vis && !prevVisible[key]) playReveal(key);
    else if (!vis && prevVisible[key]) resetReveal(key);
    prevVisible[key] = vis;
  }

  // the closing stamp follows the contact band's state directly
  const ca = bandAlpha("contact", p);
  if (introPlayed && ca > 0.35) {
    if (stampTl.progress() === 0 && !stampTl.isActive()) stampTl.play(0);
  } else if (ca < 0.02 && stampTl.progress() > 0) {
    stampTl.pause(0);
  }

  // approach quotes: written in ink as each stop is reached
  quoteEls.forEach((el, i) => {
    const qa = quoteAlpha(i, p);
    el.style.opacity = qa.toFixed(3);
    el.style.visibility = qa > 0.01 ? "visible" : "hidden";
    el.style.transform = `translateY(${(1 - qa) * 20}px)`;
    const vis = introPlayed && qa > 0.3;
    const parts = [
      el.querySelector(".q-stage"),
      el.querySelector(".q-idx"),
      el.querySelector(".q-mark"),
      el.querySelector(".q-en"),
    ];
    if (vis && !prevQuoteVis[i]) {
      gsap.fromTo(
        el.querySelector(".q-jp"),
        { backgroundPosition: "100% 0%" },
        { backgroundPosition: "0% 0%", duration: 1.5, ease: "power2.inOut" }
      );
      gsap.fromTo(
        parts,
        { autoAlpha: 0, y: 14 },
        { autoAlpha: 1, y: 0, duration: 0.9, delay: 0.55, stagger: 0.15, ease: "power2.out" }
      );
    } else if (!vis && prevQuoteVis[i]) {
      gsap.killTweensOf([el.querySelector(".q-jp"), ...parts]);
      gsap.set(el.querySelector(".q-jp"), { backgroundPosition: "100% 0%" });
      gsap.set(parts, { autoAlpha: 0 });
    }
    prevQuoteVis[i] = vis;
  });

  // the painting carries the whole approach, recedes to a ghost for
  // the tree chapters (never a hard cut), and returns at the close
  const land =
    Math.max(1 - smoothstep(0.54, 0.62, p), smoothstep(0.88, 0.94, p), 0.1) * landIntro.f;
  landNow = land; // layers.update() applies it to every painted plane

  // the crossing's physical beat: a whiteout at the middle proverb
  deepMistNow = smoothstep(0.2, 0.27, p) * (1 - smoothstep(0.3, 0.38, p));

  // landfall: birds startle from the canopy as the ink completes
  if (!birdsTookOff && p > 0.5) {
    birdsTookOff = true;
    if (!reducedMotion) layers.takeOff();
  }

  scrollHint.style.opacity = String(Math.max(0, 1 - p * 14));

  // waypoint highlighting
  let active = "hero";
  for (const key in BANDS) if (p >= BANDS[key][0] - FADE) active = key;
  waypointBtns.forEach((b) => b.classList.toggle("active", b.dataset.to === active));

  // ── scroll-scrubbed story beats ──
  // ink climbs the tree across the approach (0→1), then the
  // story branch is painted on its own beat (1→2)
  const inkMain = smoothstep(0.06, 0.5, p);
  const inkStory = smoothstep(...BEATS.storyBranch, p);
  inkMats.setProgress(inkMain + inkStory);

  dots.setProgress(smoothstep(...BEATS.leaves, p));
  const bloom = smoothstep(...BEATS.bloom, p);
  bloomNow = bloom;
  cloud.setProgress(bloom);

  // petals only fall once the tree has bloomed
  petals.state.density =
    bloom * (0.4 + smoothstep(0.88, 0.97, p) * 0.55) * (reducedMotion ? 0.35 : 1);

  // the three project flowers live with the tree chapters: they bloom
  // in as the ink nears the canopy, and fade out again when you leave —
  // gone in the hero/approach, gone in the closing scene, so they never
  // linger where they don't belong
  flowersVisNow = Math.min(smoothstep(0.42, 0.52, p), 1 - smoothstep(0.9, 0.965, p));
  nodes.forEach((n, i) => {
    // a gentle per-flower stagger on the way in
    const vis = smoothstep(0.42 + i * 0.02, 0.53 + i * 0.02, p) *
      (1 - smoothstep(0.9, 0.965, p));
    n.userData.revealK = vis;
    n.material.opacity = vis;
    n.userData.tag.material.opacity = vis;
  });
}

/* ══════════════ waypoint navigation ══════════════ */

waypointBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const [a, b] = BANDS[btn.dataset.to];
    const mid = btn.dataset.to === "hero" ? 0 : (a + b) / 2;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    gsap.to(window, { scrollTo: mid * max, duration: 1.8, ease: "power2.inOut" });
  });
});

/* ══════════════ quote snap ══════════════ */

// when scrolling settles near a proverb, dock it to centre screen
let snapTimer = null;
window.addEventListener(
  "scroll",
  () => {
    if (reducedMotion) return;
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max <= 0) return;
      const p = window.scrollY / max;
      const approachEnd = QUOTE_START + (approachQuotes.length - 1) * QUOTE_STEP + QUOTE_HOLD;
      if (p < QUOTE_START - 0.03 || p > approachEnd + 0.02) return;
      let best = null;
      let bestD = Infinity;
      for (let i = 0; i < approachQuotes.length; i++) {
        const pc = QUOTE_START + i * QUOTE_STEP + QUOTE_HOLD / 2;
        const d = Math.abs(p - pc);
        if (d < bestD) { bestD = d; best = pc; }
      }
      // already docked, or too far to grab — leave the user alone
      if (bestD < 0.002 || bestD > QUOTE_STEP * 0.5) return;
      gsap.to(window, { scrollTo: best * max, duration: 0.7, ease: "power2.inOut", overwrite: "auto" });
    }, 240);
  },
  { passive: true }
);

/* ══════════════ ink brush cursor ══════════════ */

const cursorEl = document.getElementById("cursor");
const TRAIL_N = 12;
const trailEls = [];
const trailHist = [];
const customCursor = window.matchMedia("(hover: hover)").matches && !reducedMotion;

if (customCursor) {
  document.body.classList.add("no-cursor");
  for (let i = 0; i < TRAIL_N; i++) {
    const s = document.createElement("span");
    s.className = "c-trail";
    s.style.opacity = "0";
    document.body.appendChild(s);
    trailEls.push(s);
  }
}

const cur = { x: -100, y: -100 };

function updateCursor(mx, my) {
  cur.x += (mx - cur.x) * 0.3;
  cur.y += (my - cur.y) * 0.3;
  cursorEl.style.opacity = mx < 0 ? "0" : "1";
  cursorEl.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0)`;

  trailHist.unshift({ x: cur.x, y: cur.y });
  if (trailHist.length > TRAIL_N * 2) trailHist.pop();
  trailEls.forEach((s, i) => {
    const h = trailHist[Math.min(i * 2 + 2, trailHist.length - 1)];
    if (!h) return;
    const f = 1 - i / TRAIL_N;
    s.style.opacity = (f * 0.28).toFixed(2);
    s.style.transform = `translate3d(${h.x}px, ${h.y}px, 0) scale(${(f * 0.9 + 0.1).toFixed(2)})`;
  });
}

let domHot = false;
window.addEventListener("pointerover", (e) => {
  domHot = !!e.target.closest("a, button, .project-card, #waypoints");
});

/* ══════════════ blossom interaction ══════════════ */

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-2, -2);
let hovered = null;

const mousePx = { x: -100, y: -100 };
let stir = 0;          // cursor-motion energy → shake + scatter rate
let lastMx = -100, lastMy = -100;
window.addEventListener("pointermove", (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  mousePx.x = e.clientX;
  mousePx.y = e.clientY;
  // accumulate movement — faster/more motion builds more energy
  if (lastMx > -50) {
    const d = Math.hypot(e.clientX - lastMx, e.clientY - lastMy);
    stir = Math.min(stir + d * 0.006, 1.6);
  }
  lastMx = e.clientX;
  lastMy = e.clientY;
});

// ── blossom modal: a flower unfolds into its project ──
const modal = document.getElementById("bloom-modal");
const modalCard = modal.querySelector(".bm-card");
let modalOpen = false;

function openBloom(idx) {
  const p = projects[idx];
  modal.querySelector(".bm-index").textContent = `0${idx + 1} ／ 0${projects.length}`;
  modal.querySelector(".bm-title").textContent = p.title;
  modal.querySelector(".bm-tag").textContent = p.tag;
  modal.querySelector(".bm-desc").textContent = p.desc;
  modal.querySelector(".bm-link").href = p.link;
  modalOpen = true;
  modal.setAttribute("aria-hidden", "false");
  gsap.to(modal, { autoAlpha: 1, duration: 0.35, ease: "power2.out" });
  gsap.fromTo(
    modalCard,
    { scale: 0.2, rotation: -10, y: 40, autoAlpha: 0 },
    { scale: 1, rotation: 0, y: 0, autoAlpha: 1, duration: reducedMotion ? 0.01 : 0.65, ease: "back.out(1.6)" }
  );
}

function closeBloom() {
  if (!modalOpen) return;
  modalOpen = false;
  modal.setAttribute("aria-hidden", "true");
  gsap.to(modalCard, { scale: 0.6, autoAlpha: 0, duration: 0.28, ease: "power2.in" });
  gsap.to(modal, { autoAlpha: 0, duration: 0.3, delay: 0.08 });
}

modal.querySelector(".bm-close").addEventListener("click", closeBloom);
modal.addEventListener("click", (e) => { if (e.target === modal) closeBloom(); });
window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeBloom(); });

window.addEventListener("click", () => {
  if (hovered === null || modalOpen) return;
  openBloom(hovered);
});

function pickBlossom() {
  if (flowersVisNow < 0.6 || modalOpen) {
    if (hovered !== null) {
      gsap.to(nodes[hovered].userData, { hoverK: 1, duration: 0.3 });
      hovered = null;
      document.body.style.cursor = "";
    }
    return;
  }
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(nodes, true);
  const idx = hits.length ? hits[0].object.userData.projectIndex : null;
  if (idx !== hovered) {
    if (hovered !== null) {
      gsap.to(nodes[hovered].userData, { hoverK: 1, duration: 0.4 });
    }
    if (idx !== null && idx !== undefined) {
      gsap.to(nodes[idx].userData, { hoverK: 1.3, duration: 0.4, ease: "back.out(3)" });
    }
    hovered = idx ?? null;
    document.body.style.cursor = hovered !== null ? "pointer" : "";
  }
}

/* ══════════════ intro: the ink draws the tree ══════════════ */

function playIntro() {
  const tl = gsap.timeline();

  // the tree needs no intro — it waits as a faint trunk
  // silhouette until the scroll sends ink up from the roots
  tl.to("#loader", { autoAlpha: 0, duration: 0.7, ease: "power2.out" }, 0.2);
  tl.call(() => { introPlayed = true; }, [], 1.1); // unlock the header ink reveals
  tl.from("#chrome", { y: -24, autoAlpha: 0, duration: 0.8 }, "<");
  tl.from(".hero-inner > *", { y: 26, autoAlpha: 0, stagger: 0.14, duration: 0.9, ease: "power2.out" }, "<0.2");
  tl.to(landIntro, { f: 1, duration: 1.4 }, "<");
}

/* ══════════════ ambient motion ══════════════ */

// slow permanent ripples where the islet meets the water
if (!reducedMotion) {
  ripplePool.slice(0, 2).forEach((ring, i) => {
    ring.visible = true;
    ring.position.set(0.3 - i * 0.5, 0.02, 0.4 + i * 0.3);
    const tl = gsap.timeline({ repeat: -1, delay: i * 3.2 });
    tl.fromTo(ring.scale, { x: 2.1, y: 2.1, z: 2.1 }, { x: 3.6, y: 3.6, z: 3.6, duration: 6.5, ease: "sine.out" }, 0)
      .fromTo(ring.material, { opacity: 0.11 }, { opacity: 0, duration: 6.5, ease: "sine.out" }, 0);
  });
}

/* ══════════════ render loop ══════════════ */

const clock = new THREE.Clock();
const par = { x: 0, y: 0 }; // smoothed mouse parallax
const TREE_CENTER = new THREE.Vector3(0, 5, 0);
const CANOPY = new THREE.Vector3(0, 6, 0); // cursor-interaction target
const _spawn = new THREE.Vector3();
let gustNow = 0;   // smoothed shake driven into the shader
let spawnAcc = 0;  // fractional scatter-spawn accumulator

gsap.ticker.add(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();

  currentP += (targetP - currentP) * (1 - Math.exp(-dt * 5.5));

  // slight camera drift toward the mouse + a slow breathing sway
  const k = 1 - Math.exp(-dt * 3.5);
  if (pointer.x >= -1) {
    par.x += (pointer.x * 0.9 - par.x) * k;
    par.y += (pointer.y * 0.5 - par.y) * k;
  }
  const breath = {
    x: par.x + Math.sin(t * 0.22) * 0.09,
    y: par.y + Math.sin(t * 0.31) * 0.05,
  };
  applyCamera(camera, currentP, breath);

  // fog tracks camera distance; slightly heavier at the far shore
  // so the ghost trunk reads as a silhouette in the haze — the ink
  // painting must stay visible while the reveal happens
  // once arrived, the band hugs the tree so only its own depth fades —
  // otherwise the whole tree washes pale against the darker painting
  const dist = camera.position.distanceTo(TREE_CENTER);
  const lift = smoothstep(0.03, 0.3, currentP);
  // the deep-mist beat closes the fog back in for a near-whiteout
  const mistDip = 1 - deepMistNow * 0.3;
  scene.fog.near = Math.max(lerp(4, 10, lift), dist * lerp(0.36, 0.9, lift)) * (1 - deepMistNow * 0.2);
  scene.fog.far = Math.max(lerp(12, 42, lift), dist * lerp(1.35, 2.3, lift)) * mistDip;

  updateOverlays(currentP);


  // gentle wind
  tree.rotation.z = Math.sin(t * 0.4) * 0.008;
  cloud.mesh.rotation.z = Math.sin(t * 0.4) * 0.012;

  // node blossoms face the viewer; from far away they scale up a
  // little so the three red flowers read across the water.
  // A soft breathing pulse + swaying tanzaku tag mark them as alive.
  nodes.forEach((n, i) => {
    n.lookAt(camera.position);
    const d = camera.position.distanceTo(n.position);
    const comp = Math.min(Math.max(d / 25, 1), 2.4);
    const pulse = 1 + 0.055 * Math.sin(t * 1.9 + i * 2.1);
    n.scale.setScalar(
      Math.max(n.userData.baseScale * comp * pulse * n.userData.revealK * n.userData.hoverK, 0.001)
    );
    n.userData.tag.rotation.z = 0.13 * Math.sin(t * 1.25 + i * 1.7);
  });

  // ── wind + cursor interaction (leaves / blossoms / canopy) ──
  inkMats.setTime(t);          // advance the shared ink clock first
  stir *= Math.exp(-dt * 1.8); // energy fades when the cursor rests
  const interactive = !reducedMotion && !modalOpen && currentP > 0.66;
  let onCanopy = false;
  if (interactive && pointer.x >= -1) {
    raycaster.setFromCamera(pointer, camera);
    onCanopy = raycaster.ray.distanceToPoint(CANOPY) < 6.5;
  }
  // gentle gust — kept small on purpose; grows with how much you stir
  const gustTarget = onCanopy ? Math.min(stir * 0.055, 0.085) : 0;
  gustNow += (gustTarget - gustNow) * (1 - Math.exp(-dt * 4));
  inkMats.setGust(gustNow);

  const windX = inkMats.windPhase(); // the tree's current sway

  // scatter petals (blossoms/canopy) or ink leaves (leaves stage) —
  // more cursor motion → more scatter, and it drifts on the wind
  if (onCanopy && stir > 0.08) {
    const leafStage = currentP < 0.79;
    spawnAcc += stir * dt * 14;
    while (spawnAcc >= 1) {
      spawnAcc -= 1;
      raycaster.ray.at(camera.position.distanceTo(CANOPY), _spawn);
      scatter.spawn(
        _spawn.x + (Math.random() - 0.5) * 1.8,
        _spawn.y + (Math.random() - 0.5) * 1.8,
        _spawn.z + (Math.random() - 0.5) * 1.6,
        leafStage ? "leaf" : "petal"
      );
    }
  } else {
    spawnAcc = 0;
  }
  scatter.update(t, dt, windX);

  petals.update(t, windX);
  // lens petals lead the still hero, then hand off to the bloom petals
  drift.update(t, camera, landIntro.f * (1 - bloomNow) * (reducedMotion ? 0.4 : 1));
  layers.update(t, camera, { land: landNow, deepMist: deepMistNow }, scene.fog);
  pickBlossom();

  if (customCursor) {
    updateCursor(mousePx.x, mousePx.y);
    cursorEl.classList.toggle("is-hot", hovered !== null || domHot);
  }

  renderer.render(scene, camera);
});

/* ══════════════ boot ══════════════ */

// a story should restart from the shore — never resume mid-river
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.scrollTo(0, 0);

readScroll();
applyCamera(camera, 0);

if (document.fonts?.ready) {
  document.fonts.ready.then(() => setTimeout(playIntro, 600));
} else {
  setTimeout(playIntro, 900);
}
