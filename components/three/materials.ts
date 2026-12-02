import * as THREE from "three";

/** Procedural 2x2 twill carbon-fibre weave (no external images). */
export function carbonTexture(size = 256, tiles = 8): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const cell = size / tiles;
  g.fillStyle = "#0a0b0d";
  g.fillRect(0, 0, size, size);
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const horizontal = (x + y) % 4 < 2;
      const grad = horizontal
        ? g.createLinearGradient(x * cell, y * cell, x * cell, (y + 1) * cell)
        : g.createLinearGradient(x * cell, y * cell, (x + 1) * cell, y * cell);
      grad.addColorStop(0, "#121418");
      grad.addColorStop(0.45, horizontal ? "#3a3e46" : "#262a31");
      grad.addColorStop(0.55, horizontal ? "#2e323a" : "#1d2026");
      grad.addColorStop(1, "#0c0d10");
      g.fillStyle = grad;
      g.fillRect(x * cell + 0.6, y * cell + 0.6, cell - 1.2, cell - 1.2);
      // fibre strands
      g.strokeStyle = "rgba(255,255,255,0.05)";
      g.lineWidth = 0.6;
      for (let i = 1; i < 5; i++) {
        g.beginPath();
        if (horizontal) {
          g.moveTo(x * cell + 1, y * cell + (i * cell) / 5);
          g.lineTo((x + 1) * cell - 1, y * cell + (i * cell) / 5);
        } else {
          g.moveTo(x * cell + (i * cell) / 5, y * cell + 1);
          g.lineTo(x * cell + (i * cell) / 5, (y + 1) * cell - 1);
        }
        g.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function roseGoldMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#d9a48b"),
    metalness: 1,
    roughness: 0.26,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.25,
  });
}

export function obsidianMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#060608"),
    metalness: 0.2,
    roughness: 0.36,
    clearcoat: 0.7,
    clearcoatRoughness: 0.22,
    sheen: 0.2,
    sheenColor: new THREE.Color("#c9977e"),
    sheenRoughness: 0.6,
    envMapIntensity: 0.32,
  });
}

/** Soft round sprite used by every particle system (bokeh-like falloff). */
export const POINT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float core = smoothstep(0.5, 0.0, d);
    float a = pow(core, 1.8) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor * (0.7 + 0.6 * core), a);
  }
`;
