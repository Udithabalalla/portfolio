import * as THREE from "three";

// The painted landscape lives INSIDE the 3D scene, on a huge plane
// far behind the tree. One camera moves both, so the dolly across
// the water, mouse parallax and breathing sway all stay in sync —
// the painting simply parallaxes less because it is farther away.

export function buildBackdrop() {
  const tex = new THREE.TextureLoader().load("/bg/canvas-2048.webp");
  tex.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0,      // driven by the scroll choreography
    fog: false,      // the painting carries its own mist
    depthWrite: false,
  });

  // plane sized so the image waterline meets the tree's waterline (y≈0)
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(240, 128), material);
  mesh.position.set(0, 13, -55);
  mesh.renderOrder = -1;

  return { mesh, material };
}
