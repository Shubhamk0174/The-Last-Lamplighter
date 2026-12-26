import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AssetHandle } from '../types';
import { computeAssetStats } from './metrics';

export interface GlbTextureInfo {
  readonly count: number;
  readonly maxResolution: number;
  readonly estimatedBytes: number;
}

export interface GlbAssetHandle extends AssetHandle {
  readonly source: 'glb-url' | 'glb-file';
  readonly sourceLabel: string;
  readonly animationNames: readonly string[];
  readonly boneCount: number;
  readonly textures: GlbTextureInfo;
  readonly setAnimation: (clipName: string | null) => void;
}

const sharedLoader = new GLTFLoader();

/**
 * Probes whether a static `.glb` file exists in `public/assets/models/<ID>.glb`.
 * Vite serves `public/` at site root, so `/assets/models/<ID>.glb` works in both dev and build.
 */
export async function probeModelGlbUrl(assetId: string): Promise<string | null> {
  const url = `./assets/models/${assetId}.glb`;
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    // Vite SPA fallback can return text/html with 200 on missing files — reject HTML.
    if (contentType.includes('text/html')) return null;
    return url;
  } catch {
    return null;
  }
}

export async function loadGlbFromUrl(
  assetId: string,
  name: string,
  url: string,
): Promise<GlbAssetHandle> {
  const gltf = await sharedLoader.loadAsync(url);
  return wrapGltfAsset(assetId, name, gltf, 'glb-url', url);
}

export async function loadGlbFromFile(file: File): Promise<GlbAssetHandle> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const gltf = await sharedLoader.loadAsync(objectUrl);
    const stem = file.name.replace(/\.(glb|gltf)$/i, '');
    return wrapGltfAsset(stem.toUpperCase(), file.name, gltf, 'glb-file', file.name);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function wrapGltfAsset(
  id: string,
  name: string,
  gltf: GLTF,
  source: 'glb-url' | 'glb-file',
  sourceLabel: string,
): GlbAssetHandle {
  const root = new THREE.Group();
  root.name = `${id}_GLB`;
  root.add(gltf.scene);

  let boneCount = 0;
  const textureUuids = new Set<string>();
  const texturesToDispose: THREE.Texture[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const geomUuids = new Set<string>();
  const emissiveMaterials: { mat: THREE.MeshStandardMaterial; baseIntensity: number }[] = [];
  const matUuids = new Set<string>();
  let maxResolution = 0;
  let estimatedBytes = 0;

  const inspectTexture = (value: unknown): void => {
    if (!(value instanceof THREE.Texture)) return;
    const tex = value as THREE.Texture;
    if (textureUuids.has(tex.uuid)) return;
    textureUuids.add(tex.uuid);
    texturesToDispose.push(tex);
    const img: unknown = tex.image;
    if (img && typeof img === 'object' && 'width' in img && 'height' in img) {
      const w = Number((img as { width: unknown }).width) || 0;
      const h = Number((img as { height: unknown }).height) || 0;
      maxResolution = Math.max(maxResolution, w, h);
      // Rough RGBA8 + mipmap chain estimate
      estimatedBytes += Math.round(w * h * 4 * 1.33);
    }
  };

  gltf.scene.traverse((obj) => {
    if (obj instanceof THREE.Bone) {
      boneCount += 1;
    }
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const geom = obj.geometry as THREE.BufferGeometry;
    if (!geomUuids.has(geom.uuid)) {
      geomUuids.add(geom.uuid);
      geometriesToDispose.push(geom);
    }

    const rawMat: unknown = obj.material;
    const matList = Array.isArray(rawMat) ? rawMat : [rawMat];
    for (const m of matList) {
      if (!(m instanceof THREE.Material)) continue;
      const mat = m as THREE.Material;
      if (!matUuids.has(mat.uuid)) {
        matUuids.add(mat.uuid);
        materialsToDispose.push(mat);
      }
      if (mat instanceof THREE.MeshStandardMaterial) {
        if (mat.emissiveMap || mat.emissive.getHex() !== 0) {
          emissiveMaterials.push({ mat, baseIntensity: mat.emissiveIntensity || 1.2 });
        }
        inspectTexture(mat.map);
        inspectTexture(mat.normalMap);
        inspectTexture(mat.roughnessMap);
        inspectTexture(mat.metalnessMap);
        inspectTexture(mat.emissiveMap);
        inspectTexture(mat.aoMap);
      }
    }
  });

  const mixer = gltf.animations.length > 0 ? new THREE.AnimationMixer(gltf.scene) : null;
  let activeAction: THREE.AnimationAction | null = null;
  const animationNames = gltf.animations.map((clip, i) => clip.name || `Clip ${i + 1}`);

  const setAnimation = (clipName: string | null): void => {
    if (!mixer) return;
    activeAction?.stop();
    activeAction = null;
    if (!clipName) return;
    const clipIndex = animationNames.indexOf(clipName);
    const clip = clipIndex >= 0 ? gltf.animations[clipIndex] : undefined;
    if (clip) {
      activeAction = mixer.clipAction(clip);
      activeAction.reset().play();
    }
  };

  if (animationNames[0]) {
    setAnimation(animationNames[0]);
  }

  const stats = computeAssetStats(root);

  const handle: GlbAssetHandle = {
    id,
    name,
    group: root,
    stats,
    colliders: [],
    source,
    sourceLabel,
    animationNames,
    boneCount,
    textures: {
      count: texturesToDispose.length,
      maxResolution,
      estimatedBytes,
    },
    setAnimation,
    update(dt: number): void {
      mixer?.update(dt);
    },
    dispose(): void {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(gltf.scene);
      root.parent?.remove(root);
      for (const tex of texturesToDispose) tex.dispose();
      for (const geom of geometriesToDispose) geom.dispose();
      for (const mat of materialsToDispose) mat.dispose();
    },
  };
  if (emissiveMaterials.length > 0) {
    handle.setLit = (lit: boolean): void => {
      for (const entry of emissiveMaterials) {
        entry.mat.emissiveIntensity = lit ? entry.baseIntensity : 0.0;
      }
    };
  }
  return handle;
}
