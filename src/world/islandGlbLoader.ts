import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface GlbPrimitivePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix: THREE.Matrix4;
}

export interface LoadedIslandAsset {
  id: string;
  scene: THREE.Group;
  parts: GlbPrimitivePart[];
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
}

/**
 * Shared GLB cache & GPU-instancing helper for Hollowmere Island.
 * Keeps geometries, materials, and textures deduplicated across clones & instances,
 * and disposes every GPU resource cleanly when the world unmounts.
 */
export class IslandGlbLibrary {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, LoadedIslandAsset>();
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private disposed = false;

  async loadAll(ids: readonly string[]): Promise<Map<string, LoadedIslandAsset>> {
    const unique = [...new Set(ids)];
    await Promise.all(
      unique.map(async (id) => {
        try {
          const asset = await this.loadOne(id);
          if (!this.disposed) {
            this.cache.set(id, asset);
          }
        } catch (err) {
          console.warn(`[IslandGlbLibrary] Could not load ./assets/models/${id}.glb:`, err);
        }
      }),
    );
    return this.cache;
  }

  get(id: string): LoadedIslandAsset | undefined {
    return this.cache.get(id);
  }

  /**
   * Instantiates a fresh Object3D sharing geometries/materials with the cached GLB.
   * For assets whose materials mutate per-instance (e.g. Great Lamps), pass `cloneMaterials=true`.
   */
  instantiate(id: string, cloneMaterials = false): THREE.Group | null {
    const asset = this.cache.get(id);
    if (!asset) return null;
    const copy = asset.scene.clone(true);
    copy.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      if (cloneMaterials) {
        const rawMat: unknown = node.material;
        if (Array.isArray(rawMat)) {
          node.material = rawMat.map((entry: unknown) => {
            if (entry instanceof THREE.MeshStandardMaterial) {
              const cm = entry.clone();
              this.ownedMaterials.push(cm);
              return cm;
            }
            if (entry instanceof THREE.MeshBasicMaterial) {
              const cm = entry.clone();
              this.ownedMaterials.push(cm);
              return cm;
            }
            return entry;
          });
        } else if (rawMat instanceof THREE.MeshStandardMaterial) {
          const cm = rawMat.clone();
          this.ownedMaterials.push(cm);
          node.material = cm;
        } else if (rawMat instanceof THREE.MeshBasicMaterial) {
          const cm = rawMat.clone();
          this.ownedMaterials.push(cm);
          node.material = cm;
        }
      }
    });
    return copy;
  }

  /**
   * Builds one `THREE.InstancedMesh` per primitive material slot of a cached GLB,
   * keeping draw calls ultra-low (typically 1–2 calls for dozens of trees/rocks/fences!).
   */
  createInstancedGroup(
    id: string,
    matrices: THREE.Matrix4[],
    castShadow = true,
    receiveShadow = true,
  ): THREE.Group | null {
    const asset = this.cache.get(id);
    if (!asset || matrices.length === 0) return null;

    const group = new THREE.Group();
    group.name = `Instanced_${id}`;
    const composed = new THREE.Matrix4();

    // Split larger scatter clusters into 4 spatial quadrants with exact bounding spheres
    // so Three.js frustum culling skips off-screen instances with ZERO asset degradation!
    const chunks: THREE.Matrix4[][] =
      matrices.length >= 6 ? [[], [], [], []] : [matrices];
    if (chunks.length === 4) {
      for (const m of matrices) {
        const e = m.elements;
        const qi = (e[12] >= 0 ? 1 : 0) + (e[14] >= 5 ? 2 : 0);
        chunks[qi]?.push(m);
      }
    }

    for (let ci = 0; ci < chunks.length; ci += 1) {
      const bucket = chunks[ci];
      if (!bucket || bucket.length === 0) continue;
      for (let pi = 0; pi < asset.parts.length; pi += 1) {
        const part = asset.parts[pi];
        if (!part) continue;
        const inst = new THREE.InstancedMesh(part.geometry, part.material, bucket.length);
        inst.castShadow = castShadow;
        inst.receiveShadow = receiveShadow;
        inst.name = `${id}_Q${ci}_Part${pi}`;
        for (let i = 0; i < bucket.length; i += 1) {
          const m = bucket[i];
          if (!m) continue;
          composed.multiplyMatrices(m, part.localMatrix);
          inst.setMatrixAt(i, composed);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        group.add(inst);
      }
    }

    return group;
  }

  /**
   * Collects every emissive material inside an instantiated lamp/moth object so
   * `IslandWorld.syncState` can smoothly toggle lit/unlit states.
   */
  collectEmissiveMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
    const list: THREE.MeshStandardMaterial[] = [];
    const seen = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
        const hasEmissiveMap = m.emissiveMap !== null;
        const hasEmissiveColor = m.emissive.r > 0.01 || m.emissive.g > 0.01 || m.emissive.b > 0.01;
        if (hasEmissiveMap || hasEmissiveColor) {
          seen.add(m);
          list.push(m);
        }
      }
    });
    return list;
  }

  dispose(): void {
    this.disposed = true;
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
    this.ownedTextures.length = 0;
    this.cache.clear();
  }

  private async loadOne(id: string): Promise<LoadedIslandAsset> {
    const gltf = await this.loader.loadAsync(`./assets/models/${id}.glb`);
    const root = gltf.scene;
    root.name = `GLB_${id}`;

    // Track resources and ensure clean shadow flags & crisp low-poly roughness response.
    const geomSet = new Set<THREE.BufferGeometry>();
    const matSet = new Set<THREE.Material>();
    const texSet = new Set<THREE.Texture>();

    root.updateMatrixWorld(true);
    const invRoot = root.matrixWorld.clone().invert();
    const parts: GlbPrimitivePart[] = [];

    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const geom = node.geometry as THREE.BufferGeometry;
      geomSet.add(geom);

      const rawMat: unknown = node.material;
      const mats: unknown[] = Array.isArray(rawMat) ? rawMat : [rawMat];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          matSet.add(m);
          if (m.transparent) {
            m.depthWrite = false;
            node.castShadow = false;
          }
          for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap]) {
            if (t) texSet.add(t);
          }
        } else if (m instanceof THREE.MeshBasicMaterial) {
          matSet.add(m);
        }
      }

      if (!Array.isArray(rawMat) && rawMat instanceof THREE.MeshStandardMaterial) {
        const localMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, node.matrixWorld);
        parts.push({ geometry: geom, material: rawMat, localMatrix });
      } else if (!Array.isArray(rawMat) && rawMat instanceof THREE.MeshBasicMaterial) {
        const localMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, node.matrixWorld);
        parts.push({ geometry: geom, material: rawMat, localMatrix });
      }
    });

    if (this.disposed) {
      for (const g of geomSet) g.dispose();
      for (const m of matSet) m.dispose();
      for (const t of texSet) t.dispose();
      throw new Error('Library disposed during load');
    }

    for (const g of geomSet) this.ownedGeometries.push(g);
    for (const m of matSet) this.ownedMaterials.push(m);
    for (const t of texSet) this.ownedTextures.push(t);

    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());

    return { id, scene: root, parts, animations: gltf.animations, size };
  }
}
