import './studio.css';
import { AssetStudio } from './AssetStudio';

function hasWebGL2(): boolean {
  try {
    const test = document.createElement('canvas');
    return Boolean(test.getContext('webgl2'));
  } catch {
    return false;
  }
}

const canvas = document.getElementById('studio-canvas');
const errorEl = document.getElementById('studio-error');

if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Asset Studio canvas element missing.');
}

if (!hasWebGL2()) {
  if (errorEl) {
    errorEl.textContent = 'WebGL2 is required to run the Asset Studio 3D viewport.';
    errorEl.classList.remove('hidden');
  }
} else {
  const studio = new AssetStudio(canvas);
  window.addEventListener('beforeunload', () => {
    studio.dispose();
  });
}
