import * as THREE from 'three';

/**
 * Generates a tileable 1 m x 1 m procedural greybox grid texture.
 * Major lines mark 1 m cells; subtle sub-lines mark 0.25 m increments for scale checks.
 */
export function createGridTexture(
  baseHex = '#9ea6ab',
  majorLineHex = '#59636b',
  minorLineHex = '#889197',
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle quarter-meter subdivisions.
    ctx.strokeStyle = minorLineHex;
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i += 1) {
      const p = (size / 4) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Crisp 1 m border line.
    ctx.strokeStyle = majorLineHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a crisp signboard texture for labeling greybox test course stations.
 */
export function createSignTexture(title: string, subtitle?: string): THREE.CanvasTexture {
  const width = 512;
  const height = 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#1f2830';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#f0b865';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, width - 12, height - 12);

    ctx.fillStyle = '#f2f5f7';
    ctx.font = 'bold 46px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, width / 2, subtitle ? height * 0.42 : height * 0.5);

    if (subtitle) {
      ctx.fillStyle = '#f0b865';
      ctx.font = '600 30px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(subtitle, width / 2, height * 0.75);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
