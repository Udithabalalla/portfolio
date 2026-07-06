import * as THREE from "three";
import { inkVertex, inkFragment } from "./shaders/inkReveal.js";

// ─────────────────────────────────────────────────────────
//  Ink-flow animation logic.
//
//  createInkMaterials() returns the tree material, a pale
//  water-reflection variant, and setProgress(v) — the single
//  control the scroll choreography drives.
//
//  Progress axis:
//    0 → 1   main tree paints itself (roots → trunk → twigs)
//    1 → 2   the story branch paints (scroll beat after arrival)
//
//  Both materials share ONE uProgress uniform object, so the
//  reflection grows in perfect sync for free.
// ─────────────────────────────────────────────────────────

export function createInkMaterials() {
  const uProgress = { value: 0 };
  const uTime = { value: 0 };
  const uWind = { value: 0.03 }; // always a whisper of breeze
  const uGust = { value: 0 };    // cursor-driven shake

  function make(color, opacity, ghostAlpha, feather = 0.04, wobble = 0, reflFade = 0) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: inkVertex,
      fragmentShader: inkFragment,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide, // reflection is Y-mirrored
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uColor: { value: new THREE.Color(color) },
          uOpacity: { value: opacity },
          uGhostAlpha: { value: ghostAlpha },
          uFeather: { value: feather },
          uWobble: { value: wobble },
          uReflFade: { value: reflFade },
          uProgress: { value: 0 },
          uTime: { value: 0 },
          uWind: { value: 0 },
          uGust: { value: 0 },
        },
      ]),
    });
    mat.uniforms.uProgress = uProgress; // share the one clock
    mat.uniforms.uTime = uTime;
    mat.uniforms.uWind = uWind;         // one wind for tree + reflection
    mat.uniforms.uGust = uGust;
    return mat;
  }

  const main = make(0x2e2a24, 1.0, 0.12);
  // wet halo: same ink, wide feather, whisper opacity — the stroke
  // bleeding into the paper around the painted branches.
  // MUST not write depth, or its inflated shell occludes the real ink.
  const bleed = make(0x4a443c, 0.09, 0, 0.2);
  bleed.depthWrite = false;
  // reflection shimmers and dissolves with depth
  const reflection = make(0x877e6e, 0.17, 0.08, 0.05, 0.09, 1);
  reflection.depthWrite = false;

  return {
    main,
    bleed,
    reflection,
    setProgress(v) {
      uProgress.value = v;
    },
    setTime(t) {
      uTime.value = t;
    },
    setGust(v) {
      uGust.value = v;
    },
    setWind(v) {
      uWind.value = v;
    },
    windPhase() {
      // the exact horizontal sway of a mid-canopy branch, so petals
      // and scattered leaves drift on the SAME breeze as the tree
      const t = uTime.value;
      return (
        (Math.sin(t * 1.05 + 1.5) * (uWind.value + uGust.value) +
          Math.sin(t * 2.3 + 3.0) * (uWind.value + uGust.value) * 0.4) *
        1.0
      );
    },
  };
}
