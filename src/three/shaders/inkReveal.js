// ─────────────────────────────────────────────────────────
//  Ink-reveal shader: a travelling ink front paints each
//  branch from base to tip along its UV.x axis.
//
//  Per-vertex attribute aInk:
//    x — when this branch's ink starts (global progress units)
//    y — how long it takes to paint (∝ branch length)
//    z — per-branch noise seed
//    w — ghost flag (1 = trunk: visible as faint silhouette
//        before the ink arrives)
//
//  One uniform (uProgress) drives the whole tree, so the
//  entire reveal is a single GPU pass — no per-frame CPU work.
// ─────────────────────────────────────────────────────────

export const inkVertex = /* glsl */ `
  attribute vec4 aInk;
  uniform float uTime;
  uniform float uWobble;
  uniform float uWind;  // gentle ambient sway amplitude
  uniform float uGust;  // extra shake when the viewer stirs the tree
  varying vec2 vUv;
  varying vec4 vInk;
  varying float vWorldY;
  #include <fog_pars_vertex>

  void main() {
    vUv = uv;
    vInk = aInk;

    // wind flexes the tree by height: the trunk stays rooted, the
    // twigs sway most. Uses LOCAL height so the mirrored reflection
    // sways identically. Two octaves = a soft, non-uniform breeze.
    float h = position.y;
    float hf = smoothstep(0.5, 7.0, h);
    float sway = sin(uTime * 1.05 + h * 0.35) * (uWind + uGust)
               + sin(uTime * 2.30 + h * 0.70) * (uWind + uGust) * 0.4
               + uGust * sin(uTime * 9.0 + h * 1.3) * 0.5; // quick tremble on gust

    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    worldPos.x += sway * hf;
    worldPos.z += sway * hf * 0.3;

    // water wobble: reflections shimmer more the deeper they go
    worldPos.x += sin(worldPos.y * 2.3 + uTime * 0.9) * uWobble
                * clamp(-worldPos.y * 0.55, 0.0, 1.0);
    vWorldY = worldPos.y;
    vec4 mvPosition = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

export const inkFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uProgress;
  uniform float uOpacity;
  uniform float uGhostAlpha;
  uniform float uFeather;   // edge softness: tight for ink, wide for the bleed halo
  uniform float uReflFade;  // 1 = fade with depth below the waterline
  varying vec2 vUv;
  varying vec4 vInk;
  varying float vWorldY;
  #include <fog_pars_fragment>

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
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
    // how far the ink has travelled along THIS branch (0..1)
    float local = clamp((uProgress - vInk.x) / max(vInk.y, 1e-4), 0.0, 1.0);

    // the front is never a clean line — bristle turbulence
    float bristle = noise(vec2(vUv.x * 26.0 + vInk.z * 13.1, vUv.y * 5.0 + vInk.z)) - 0.5;
    float d = local - vUv.x + bristle * 0.055;

    // feathered edge, like ink bleeding into rice paper
    float painted = smoothstep(-uFeather, uFeather * 0.5, d);

    // hand-pressure variation along the stroke
    float body = 0.88 + 0.12 * noise(vec2(vUv.x * 5.0 + vInk.z * 3.7, vUv.y * 2.0));

    // wet, darker ink pooled at the travelling front;
    // dries back to body colour once the branch is finished
    float wet = (1.0 - smoothstep(0.0, 0.16, d)) * smoothstep(1.0, 0.85, local) * step(0.001, local);
    vec3 col = mix(uColor, uColor * 0.5, wet * 0.7);

    float alpha = painted * body;

    // the trunk pre-exists as a faint silhouette
    alpha = max(alpha, vInk.w * uGhostAlpha);

    // reflections dissolve into the water with depth
    alpha *= mix(1.0, smoothstep(-7.5, -0.15, vWorldY), uReflFade);

    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha * uOpacity);
    #include <fog_fragment>
  }
`;
