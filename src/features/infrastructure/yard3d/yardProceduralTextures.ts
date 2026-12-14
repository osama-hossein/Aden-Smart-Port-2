import * as THREE from 'three';

export interface ProceduralYardTextures {
  tarmacAlbedo: THREE.CanvasTexture;
  containerBump: THREE.CanvasTexture;
  containerAlbedo: THREE.CanvasTexture;
  bulkCrateAlbedo: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  blockSignTextures: Record<string, THREE.CanvasTexture>;
  dispose: () => void;
}

function makeBlockPadSignTexture(
  code: string,
  subtitle: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Weathered concrete yard pad
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 512, 256);

    // Subtle concrete joint grid
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Safety perimeter paint line
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 236);

    // Painted slot corner ticks
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
    ctx.lineWidth = 3;
    for (let bay = 1; bay < 4; bay++) {
      const bx = Math.round((512 / 4) * bay);
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(bx, 20);
      ctx.lineTo(bx, 236);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Stenciled Block ID along seaward edge
    ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`BLOCK ${code}`, 24, 224);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(subtitle, 488, 224);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates 100% procedural CanvasTextures for the 3D Port Terminal & Yard scene.
 * Zero external image/URL dependencies; full SRGBColorSpace & disposal support.
 */
export function createProceduralYardTextures(maxAnisotropy = 4): ProceduralYardTextures {
  // 1. Port concrete & asphalt apron tarmac
  const tarmacCanvas = document.createElement('canvas');
  tarmacCanvas.width = 512;
  tarmacCanvas.height = 512;
  const tCtx = tarmacCanvas.getContext('2d');
  if (tCtx) {
    tCtx.fillStyle = '#293548';
    tCtx.fillRect(0, 0, 512, 512);

    // Subtle aggregate speckle
    for (let i = 0; i < 900; i++) {
      const x = (i * 73) % 512;
      const y = (i * 139) % 512;
      tCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
      tCtx.fillRect(x, y, 3, 3);
    }

    // Concrete slab seams
    tCtx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    tCtx.lineWidth = 2;
    for (let p = 0; p < 512; p += 64) {
      tCtx.beginPath();
      tCtx.moveTo(p, 0);
      tCtx.lineTo(p, 512);
      tCtx.stroke();
      tCtx.beginPath();
      tCtx.moveTo(0, p);
      tCtx.lineTo(512, p);
      tCtx.stroke();
    }
  }
  const tarmacAlbedo = new THREE.CanvasTexture(tarmacCanvas);
  tarmacAlbedo.colorSpace = THREE.SRGBColorSpace;
  tarmacAlbedo.wrapS = THREE.RepeatWrapping;
  tarmacAlbedo.wrapT = THREE.RepeatWrapping;
  tarmacAlbedo.repeat.set(14, 8);
  tarmacAlbedo.anisotropy = maxAnisotropy;

  // 2. Corrugated ISO container bump map (linear space)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 128;
  const bCtx = bumpCanvas.getContext('2d');
  if (bCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 128);
    for (let x = 14; x < 242; x += 12) {
      const grad = bCtx.createLinearGradient(x, 0, x + 10, 0);
      grad.addColorStop(0, '#454545');
      grad.addColorStop(0.35, '#ececec');
      grad.addColorStop(0.65, '#ececec');
      grad.addColorStop(1, '#3c3c3c');
      bCtx.fillStyle = grad;
      bCtx.fillRect(x, 12, 10, 104);
    }
    bCtx.fillStyle = '#d4d4d4';
    bCtx.fillRect(0, 0, 256, 11);
    bCtx.fillRect(0, 117, 256, 11);
    bCtx.fillRect(0, 0, 12, 128);
    bCtx.fillRect(244, 0, 12, 128);
  }
  const containerBump = new THREE.CanvasTexture(bumpCanvas);
  containerBump.anisotropy = maxAnisotropy;

  // 3. Neutral ISO container albedo multiplier (tinted per-instance via setColorAt)
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = 256;
  albedoCanvas.height = 128;
  const aCtx = albedoCanvas.getContext('2d');
  if (aCtx) {
    aCtx.fillStyle = '#ffffff';
    aCtx.fillRect(0, 0, 256, 128);
    for (let x = 14; x < 242; x += 12) {
      aCtx.fillStyle = 'rgba(0,0,0,0.09)';
      aCtx.fillRect(x, 12, 3, 104);
      aCtx.fillStyle = 'rgba(255,255,255,0.08)';
      aCtx.fillRect(x + 4, 12, 4, 104);
    }
    aCtx.strokeStyle = 'rgba(0,0,0,0.24)';
    aCtx.lineWidth = 6;
    aCtx.strokeRect(3, 3, 250, 122);
    // ISO stencil strip hint
    aCtx.fillStyle = 'rgba(255,255,255,0.82)';
    aCtx.fillRect(184, 20, 46, 7);
    aCtx.fillRect(198, 31, 32, 5);
  }
  const containerAlbedo = new THREE.CanvasTexture(albedoCanvas);
  containerAlbedo.colorSpace = THREE.SRGBColorSpace;
  containerAlbedo.anisotropy = maxAnisotropy;

  // 4. Bulk warehouse cargo crate / palletized stack texture (tinted per-instance)
  const bulkCanvas = document.createElement('canvas');
  bulkCanvas.width = 256;
  bulkCanvas.height = 128;
  const kCtx = bulkCanvas.getContext('2d');
  if (kCtx) {
    kCtx.fillStyle = '#f8fafc';
    kCtx.fillRect(0, 0, 256, 128);
    // Wooden slat / strapping bands
    kCtx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    kCtx.fillRect(0, 104, 256, 24); // pallet base
    kCtx.fillStyle = 'rgba(15, 23, 42, 0.12)';
    for (let y = 20; y < 100; y += 26) {
      kCtx.fillRect(0, y, 256, 4);
    }
    // Cargo tie-down straps
    kCtx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    kCtx.fillRect(58, 0, 10, 108);
    kCtx.fillRect(188, 0, 10, 108);
    kCtx.strokeStyle = 'rgba(0,0,0,0.2)';
    kCtx.lineWidth = 4;
    kCtx.strokeRect(2, 2, 252, 124);
  }
  const bulkCrateAlbedo = new THREE.CanvasTexture(bulkCanvas);
  bulkCrateAlbedo.colorSpace = THREE.SRGBColorSpace;
  bulkCrateAlbedo.anisotropy = maxAnisotropy;

  // 5. Harbor water ripple texture (linear space)
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 256;
  waterCanvas.height = 256;
  const wCtx = waterCanvas.getContext('2d');
  if (wCtx) {
    wCtx.fillStyle = '#808080';
    wCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i++) {
      const cx = (i * 53) % 256;
      const cy = (i * 97) % 256;
      const rx = 18 + (i % 24);
      const ry = 4 + (i % 7);
      const grad = wCtx.createRadialGradient(cx, cy, 1, cx, cy, rx);
      grad.addColorStop(0, 'rgba(210,225,245,0.22)');
      grad.addColorStop(1, 'rgba(128,128,128,0)');
      wCtx.fillStyle = grad;
      wCtx.beginPath();
      wCtx.ellipse(cx, cy, rx, ry, 0.25, 0, Math.PI * 2);
      wCtx.fill();
    }
  }
  const waterNormal = new THREE.CanvasTexture(waterCanvas);
  waterNormal.wrapS = THREE.RepeatWrapping;
  waterNormal.wrapT = THREE.RepeatWrapping;
  waterNormal.repeat.set(20, 20);
  waterNormal.anisotropy = maxAnisotropy;

  // 6. Block A–F ground stencil pads
  const blockSignTextures: Record<string, THREE.CanvasTexture> = {
    A: makeBlockPadSignTexture('A', 'IMPORT DRY', '#c8ab6f', maxAnisotropy),
    B: makeBlockPadSignTexture('B', 'MACHINERY', '#34d399', maxAnisotropy),
    C: makeBlockPadSignTexture('C', 'REEFER C2', '#38bdf8', maxAnisotropy),
    D: makeBlockPadSignTexture('D', 'TRANSIT', '#c8ab6f', maxAnisotropy),
    E: makeBlockPadSignTexture('E', 'EMPTY / GEN', '#fbbf24', maxAnisotropy),
    F: makeBlockPadSignTexture('F', 'HAZMAT / MW', '#f87171', maxAnisotropy),
  };

  return {
    tarmacAlbedo,
    containerBump,
    containerAlbedo,
    bulkCrateAlbedo,
    waterNormal,
    blockSignTextures,
    dispose: () => {
      tarmacAlbedo.dispose();
      containerBump.dispose();
      containerAlbedo.dispose();
      bulkCrateAlbedo.dispose();
      waterNormal.dispose();
      Object.values(blockSignTextures).forEach((tex) => tex.dispose());
    },
  };
}
