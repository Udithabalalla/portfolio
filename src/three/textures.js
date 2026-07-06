import * as THREE from "three";

// Canvas-painted textures keep the whole site asset-free.

// A five-petal sakura blossom, soft ink-wash pink.
export function blossomTexture(size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const cx = size / 2, cy = size / 2;
  const petalLen = size * 0.42;

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, 0, -petalLen);
    g.addColorStop(0, "rgba(168, 74, 64, 0.95)");
    g.addColorStop(1, "rgba(221, 165, 150, 0.9)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.06);
    ctx.bezierCurveTo(-size * 0.16, -petalLen * 0.45, -size * 0.13, -petalLen * 0.95, 0, -petalLen);
    ctx.bezierCurveTo(size * 0.13, -petalLen * 0.95, size * 0.16, -petalLen * 0.45, 0, -size * 0.06);
    ctx.fill();
    ctx.restore();
  }
  // stamen dots
  ctx.fillStyle = "rgba(94, 32, 26, 0.9)";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = size * 0.05;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r * 1.6, cy + Math.sin(a) * r * 1.6, size * 0.018, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A single drifting petal.
export function petalTexture(size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(size * 0.5, size, size * 0.5, 0);
  g.addColorStop(0, "rgba(184, 82, 74, 0.95)");
  g.addColorStop(1, "rgba(228, 178, 164, 0.9)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.92);
  ctx.bezierCurveTo(size * 0.08, size * 0.62, size * 0.16, size * 0.12, size * 0.42, size * 0.08);
  // sakura petals have a notched tip
  ctx.quadraticCurveTo(size * 0.5, size * 0.2, size * 0.58, size * 0.08);
  ctx.bezierCurveTo(size * 0.84, size * 0.12, size * 0.92, size * 0.62, size * 0.5, size * 0.92);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A tanzaku — the small paper tag hung from branches — numbered,
// so the three project blossoms are unmistakable among the bloom.
export function tanzakuTexture(label, w = 128, h = 256) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // hanging string
  ctx.strokeStyle = "rgba(46, 42, 36, 0.8)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h * 0.2);
  ctx.stroke();

  // paper slip, slightly tilted
  ctx.save();
  ctx.translate(w / 2, h * 0.58);
  ctx.rotate(-0.05);
  const pw = w * 0.56, ph = h * 0.72;
  ctx.fillStyle = "#f6efdf";
  ctx.strokeStyle = "#8e332c";
  ctx.lineWidth = 4;
  ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
  ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
  // number
  ctx.fillStyle = "#8e332c";
  ctx.font = `600 ${Math.floor(w * 0.42)}px "IBM Plex Mono", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, -ph * 0.12);
  // small blossom mark below the number
  ctx.font = `${Math.floor(w * 0.26)}px serif`;
  ctx.fillText("❀", 0, ph * 0.26);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft radial ink wash for the ground shadow.
export function inkWashTexture(size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(46, 42, 36, 0.30)");
  g.addColorStop(0.55, "rgba(46, 42, 36, 0.10)");
  g.addColorStop(1, "rgba(46, 42, 36, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
