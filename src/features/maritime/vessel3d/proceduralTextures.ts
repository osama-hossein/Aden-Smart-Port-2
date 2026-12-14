import * as THREE from 'three';

export interface ProceduralVesselTextures {
  containerBump: THREE.CanvasTexture;
  containerAlbedo: THREE.CanvasTexture;
  hullPlating: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates 100% procedural CanvasTextures with proper SRGBColorSpace for albedo
 * and linear space for bump/normal maps. Zero external image dependencies.
 */
export function createProceduralVesselTextures(maxAnisotropy = 4): ProceduralVesselTextures {
  // 1. Corrugated shipping container bump & subtle shading map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 128;
  const bCtx = bumpCanvas.getContext('2d');
  if (bCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 128);
    // Vertical corrugated steel ribs
    for (let x = 14; x < 242; x += 12) {
      const grad = bCtx.createLinearGradient(x, 0, x + 10, 0);
      grad.addColorStop(0, '#444444');
      grad.addColorStop(0.35, '#efefef');
      grad.addColorStop(0.65, '#efefef');
      grad.addColorStop(1, '#3d3d3d');
      bCtx.fillStyle = grad;
      bCtx.fillRect(x, 12, 10, 104);
    }
    // Top and bottom steel rail frame
    bCtx.fillStyle = '#d8d8d8';
    bCtx.fillRect(0, 0, 256, 11);
    bCtx.fillRect(0, 117, 256, 11);
    bCtx.fillRect(0, 0, 12, 128);
    bCtx.fillRect(244, 0, 12, 128);
  }
  const containerBump = new THREE.CanvasTexture(bumpCanvas);
  containerBump.wrapS = THREE.ClampToEdgeWrapping;
  containerBump.wrapT = THREE.ClampToEdgeWrapping;
  containerBump.anisotropy = maxAnisotropy;

  // 2. Subtle neutral container albedo multiplier (adds structural frame shading & ISO label stripe)
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = 256;
  albedoCanvas.height = 128;
  const aCtx = albedoCanvas.getContext('2d');
  if (aCtx) {
    aCtx.fillStyle = '#ffffff';
    aCtx.fillRect(0, 0, 256, 128);
    // Subtle vertical rib shading
    for (let x = 14; x < 242; x += 12) {
      aCtx.fillStyle = 'rgba(0,0,0,0.08)';
      aCtx.fillRect(x, 12, 3, 104);
      aCtx.fillStyle = 'rgba(255,255,255,0.07)';
      aCtx.fillRect(x + 4, 12, 4, 104);
    }
    // Corner castings & frame darkening
    aCtx.strokeStyle = 'rgba(0,0,0,0.22)';
    aCtx.lineWidth = 6;
    aCtx.strokeRect(3, 3, 250, 122);
    // Crisp white ISO stencil plate hint in upper right
    aCtx.fillStyle = 'rgba(255,255,255,0.78)';
    aCtx.fillRect(184, 22, 46, 7);
    aCtx.fillRect(198, 33, 32, 5);
  }
  const containerAlbedo = new THREE.CanvasTexture(albedoCanvas);
  containerAlbedo.colorSpace = THREE.SRGBColorSpace;
  containerAlbedo.anisotropy = maxAnisotropy;

  // 3. Hull steel plate seam texture
  const hullCanvas = document.createElement('canvas');
  hullCanvas.width = 512;
  hullCanvas.height = 128;
  const hCtx = hullCanvas.getContext('2d');
  if (hCtx) {
    hCtx.fillStyle = '#d4dae4';
    hCtx.fillRect(0, 0, 512, 128);
    hCtx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
    hCtx.lineWidth = 2;
    for (let y = 0; y < 128; y += 32) {
      hCtx.beginPath();
      hCtx.moveTo(0, y);
      hCtx.lineTo(512, y);
      hCtx.stroke();
    }
    for (let x = 0; x < 512; x += 64) {
      hCtx.beginPath();
      hCtx.moveTo(x, 0);
      hCtx.lineTo(x, 128);
      hCtx.stroke();
    }
  }
  const hullPlating = new THREE.CanvasTexture(hullCanvas);
  hullPlating.colorSpace = THREE.SRGBColorSpace;
  hullPlating.wrapS = THREE.RepeatWrapping;
  hullPlating.wrapT = THREE.RepeatWrapping;
  hullPlating.repeat.set(4, 1);
  hullPlating.anisotropy = maxAnisotropy;

  // 4. Procedural ocean ripple bump/normal texture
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
  waterNormal.repeat.set(16, 16);
  waterNormal.anisotropy = maxAnisotropy;

  return {
    containerBump,
    containerAlbedo,
    hullPlating,
    waterNormal,
    dispose: () => {
      containerBump.dispose();
      containerAlbedo.dispose();
      hullPlating.dispose();
      waterNormal.dispose();
    },
  };
}
