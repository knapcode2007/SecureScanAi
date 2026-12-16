import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorGrid: THREE.CanvasTexture;
  brushedBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(
  _maxAnisotropy: number,
): ProceduralTextureSet {
  // 1. Pixelated pure-black radar & pixel-grid floor texture (SRGBColorSpace, NearestFilter)
  const floorSize = 128;
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = floorSize;
  floorCanvas.height = floorSize;
  const fCtx = floorCanvas.getContext('2d');
  if (fCtx) {
    fCtx.imageSmoothingEnabled = false;
    fCtx.fillStyle = '#000000';
    fCtx.fillRect(0, 0, floorSize, floorSize);

    // Subtle Bayer-like pixel dither dots on pure black
    for (let y = 0; y < floorSize; y += 2) {
      for (let x = 0; x < floorSize; x += 2) {
        const dx = x - 64;
        const dy = y - 64;
        const dist = Math.hypot(dx, dy);
        if (dist < 58 && (x + y) % 4 === 0) {
          fCtx.fillStyle = dist < 24 ? '#171717' : '#0c0c0c';
          fCtx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Crisp 1px pixel grid lines
    fCtx.fillStyle = '#141414';
    for (let i = 0; i < floorSize; i += 8) {
      fCtx.fillRect(i, 0, 1, floorSize);
      fCtx.fillRect(0, i, floorSize, 1);
    }

    // Pixelated concentric radar rings (stepped pixel circle)
    const drawPixelRing = (radius: number, color: string) => {
      fCtx.fillStyle = color;
      const steps = Math.max(48, Math.floor(radius * 8));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const px = Math.round(64 + Math.cos(a) * radius);
        const py = Math.round(64 + Math.sin(a) * radius);
        if (px >= 0 && px < floorSize && py >= 0 && py < floorSize) {
          fCtx.fillRect(px, py, 1, 1);
        }
      }
    };

    drawPixelRing(16, '#3f3f46');
    drawPixelRing(28, '#52525b');
    drawPixelRing(40, '#3f3f46');
    drawPixelRing(52, '#27272a');

    // Cardinal pixel crosshairs
    fCtx.fillStyle = '#27272a';
    for (let i = 10; i <= 118; i += 2) {
      if (Math.abs(i - 64) > 8) {
        fCtx.fillRect(i, 64, 1, 1);
        fCtx.fillRect(64, i, 1, 1);
      }
    }
  }

  const floorGrid = new THREE.CanvasTexture(floorCanvas);
  floorGrid.colorSpace = THREE.SRGBColorSpace;
  floorGrid.magFilter = THREE.NearestFilter;
  floorGrid.minFilter = THREE.NearestFilter;
  floorGrid.generateMipmaps = false;
  floorGrid.needsUpdate = true;

  // 2. Pixelated stepped bump map (NoColorSpace, NearestFilter)
  const bumpSize = 64;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpSize;
  bumpCanvas.height = bumpSize;
  const bCtx = bumpCanvas.getContext('2d');
  if (bCtx) {
    bCtx.imageSmoothingEnabled = false;
    for (let y = 0; y < bumpSize; y += 2) {
      for (let x = 0; x < bumpSize; x += 2) {
        const lum = 96 + (((x * 13 + y * 29) % 5) * 14);
        bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
        bCtx.fillRect(x, y, 2, 2);
      }
    }
  }

  const brushedBump = new THREE.CanvasTexture(bumpCanvas);
  brushedBump.wrapS = THREE.RepeatWrapping;
  brushedBump.wrapT = THREE.RepeatWrapping;
  brushedBump.repeat.set(4, 4);
  brushedBump.magFilter = THREE.NearestFilter;
  brushedBump.minFilter = THREE.NearestFilter;
  brushedBump.generateMipmaps = false;
  brushedBump.needsUpdate = true;

  // 3. Pixel-stepped radial contact shadow texture
  const shadowSize = 64;
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowSize;
  shadowCanvas.height = shadowSize;
  const sCtx = shadowCanvas.getContext('2d');
  if (sCtx) {
    sCtx.clearRect(0, 0, shadowSize, shadowSize);
    for (let y = 0; y < shadowSize; y++) {
      for (let x = 0; x < shadowSize; x++) {
        const dist = Math.hypot(x - 32, y - 32) / 30;
        if (dist < 1) {
          const steppedAlpha =
            Math.floor((1 - dist) * 5) / 5;
          if (steppedAlpha > 0) {
            sCtx.fillStyle = `rgba(0, 0, 0, ${steppedAlpha * 0.92})`;
            sCtx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
  }

  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.magFilter = THREE.NearestFilter;
  contactShadow.minFilter = THREE.NearestFilter;
  contactShadow.generateMipmaps = false;
  contactShadow.needsUpdate = true;

  return {
    floorGrid,
    brushedBump,
    contactShadow,
    dispose: () => {
      floorGrid.dispose();
      brushedBump.dispose();
      contactShadow.dispose();
    },
  };
}
