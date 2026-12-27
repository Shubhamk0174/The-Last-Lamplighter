import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface StoryPickupProxyHandle {
  readonly group: THREE.Group;
  readonly position: { x: number; y: number; z: number };
  setVisible: (visible: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export interface StoryPickupOptions {
  name: string;
  glbUrl: string;
  position: { x: number; y: number; z: number };
  yawRad?: number;
  scale?: number;
  ringColor?: number;
  ringRadius?: number;
  showRing?: boolean;
  /** Gentle hover/bob amplitude in meters (0 for resting flat on altar/deck). */
  bobAmp?: number;
  /** Slow idle spin speed in rad/s (0 for resting flat). */
  spinSpeed?: number;
  /** Optional emissive tint boost (e.g. warm ember orange vs golden oil). */
  emissiveTintHex?: number;
  emissiveIntensity?: number;
}

/**
 * Reusable GLB pickup / story clue prop loader with soft pulsing ground halo.
 */
export function createStoryPickupProxy(
  scene: THREE.Scene,
  opts: StoryPickupOptions,
): StoryPickupProxyHandle {
  const group = new THREE.Group();
  group.name = opts.name;
  group.position.set(opts.position.x, opts.position.y, opts.position.z);
  group.rotation.y = opts.yawRad ?? 0;

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const showRing = opts.showRing ?? true;
  const rInner = (opts.ringRadius ?? 0.38) * 0.8;
  const rOuter = opts.ringRadius ?? 0.38;
  const ringGeom = new THREE.RingGeometry(rInner, rOuter, 24);
  ringGeom.rotateX(-Math.PI * 0.5);
  ownedGeometries.push(ringGeom);
  const ringMat = new THREE.MeshBasicMaterial({
    color: opts.ringColor ?? 0xffcf70,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ownedMaterials.push(ringMat);
  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.position.y = 0.025;
  ring.visible = showRing;
  group.add(ring);

  scene.add(group);

  let modelRoot: THREE.Group | null = null;
  let visible = true;
  let disposed = false;
  let t = 0;

  const loader = new GLTFLoader();
  void loader
    .loadAsync(opts.glbUrl)
    .then((gltf) => {
      if (disposed) {
        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          (obj.geometry as THREE.BufferGeometry).dispose();
          const m: unknown = obj.material;
          if (Array.isArray(m)) {
            m.forEach((mat) => {
              if (mat instanceof THREE.Material) mat.dispose();
            });
          } else if (m instanceof THREE.Material) {
            m.dispose();
          }
        });
        return;
      }

      const model = gltf.scene;
      model.scale.setScalar(opts.scale ?? 1);
      model.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = false;
        obj.receiveShadow = true;
        ownedGeometries.push(obj.geometry as THREE.BufferGeometry);
        const rawMat: unknown = obj.material;
        const mats: unknown[] = Array.isArray(rawMat) ? rawMat : [rawMat];
        for (const mat of mats) {
          if (mat instanceof THREE.Material) {
            const safeMat = mat as THREE.Material;
            ownedMaterials.push(safeMat);
            if (
              opts.emissiveTintHex !== undefined &&
              safeMat instanceof THREE.MeshStandardMaterial &&
              (safeMat.emissive.r > 0.01 ||
                safeMat.emissive.g > 0.01 ||
                safeMat.emissive.b > 0.01)
            ) {
              safeMat.emissive.setHex(opts.emissiveTintHex);
              safeMat.emissiveIntensity = opts.emissiveIntensity ?? 1.8;
            }
          }
        }
      });

      modelRoot = model;
      modelRoot.visible = visible;
      ring.visible = showRing && visible;
      group.add(model);
    })
    .catch((err: unknown) => {
      console.warn(`[StoryPickupProxy] Failed to load ${opts.glbUrl}:`, err);
    });

  return {
    group,
    position: { ...opts.position },
    setVisible(next: boolean): void {
      visible = next;
      if (modelRoot) modelRoot.visible = next;
      ring.visible = showRing && next;
    },
    update(dt: number): void {
      if (!visible) return;
      t += dt;
      if (showRing) {
        const pulse = 1 + Math.sin(t * 2.5) * 0.08;
        ring.scale.set(pulse, pulse, 1);
        ringMat.opacity = 0.34 + Math.sin(t * 2.5) * 0.16;
      }
      if (modelRoot) {
        if (opts.bobAmp) {
          modelRoot.position.y = Math.sin(t * 2.2) * opts.bobAmp;
        }
        if (opts.spinSpeed) {
          modelRoot.rotation.y += opts.spinSpeed * dt;
        }
      }
    },
    dispose(): void {
      disposed = true;
      group.parent?.remove(group);
      for (const g of ownedGeometries) g.dispose();
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
