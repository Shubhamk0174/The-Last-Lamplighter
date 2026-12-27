import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface CrankHandleProxyHandle {
  readonly group: THREE.Group;
  readonly position: { x: number; y: number; z: number };
  setVisible: (visible: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Loads the Blender-authored `PROP_CRANK_HANDLE.glb` (slatted orchard apple crate +
 * articulated forged `Pickup_Crank` iron square socket & twine-wrapped wooden grip).
 * Once picked up, only `Pickup_Crank` and the soft pickup halo hide so the solid crate remains!
 */
export function createCrankHandleProxy(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number,
): CrankHandleProxyHandle {
  const group = new THREE.Group();
  group.name = 'CrankHandlePickup';
  group.position.set(x, y, z);

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const ringGeom = new THREE.RingGeometry(0.46, 0.58, 28);
  ringGeom.rotateX(-Math.PI * 0.5);
  ownedGeometries.push(ringGeom);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffd070,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ownedMaterials.push(ringMat);
  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.position.y = 0.03;
  group.add(ring);

  scene.add(group);

  let pickupMesh: THREE.Object3D | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let pendingVisible = true;
  let disposed = false;
  let t = 0;

  const loader = new GLTFLoader();
  void loader
    .loadAsync('./assets/models/PROP_CRANK_HANDLE.glb')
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
      model.traverse((obj) => {
        if (obj.name.startsWith('Pickup_Crank')) {
          pickupMesh = obj;
        }
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = false;
        obj.receiveShadow = true;
        ownedGeometries.push(obj.geometry as THREE.BufferGeometry);
        const rawMat: unknown = obj.material;
        const mats: unknown[] = Array.isArray(rawMat) ? rawMat : [rawMat];
        for (const mat of mats) {
          if (mat instanceof THREE.Material) ownedMaterials.push(mat as THREE.Material);
        }
      });

      if (pickupMesh) {
        pickupMesh.visible = pendingVisible;
      }
      ring.visible = pendingVisible;
      group.add(model);

      if (gltf.animations.length > 0) {
        const clip =
          gltf.animations.find((c) => c.name === 'IdleFloat') ?? gltf.animations[0];
        if (clip) {
          mixer = new THREE.AnimationMixer(model);
          const action = mixer.clipAction(clip);
          action.setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY);
          action.play();
        }
      }
    })
    .catch((err: unknown) => {
      console.warn('[CrankHandleProxy] Failed to load PROP_CRANK_HANDLE.glb:', err);
    });

  return {
    group,
    position: { x, y, z },
    setVisible(visible: boolean): void {
      pendingVisible = visible;
      ring.visible = visible;
      if (pickupMesh) {
        pickupMesh.visible = visible;
      }
    },
    update(dt: number): void {
      if (!pendingVisible) return;
      t += dt;
      mixer?.update(dt);
      const pulse = 1 + Math.sin(t * 2.6) * 0.08;
      ring.scale.set(pulse, pulse, 1);
      ringMat.opacity = 0.34 + Math.sin(t * 2.6) * 0.16;
    },
    dispose(): void {
      disposed = true;
      mixer?.stopAllAction();
      group.parent?.remove(group);
      for (const g of ownedGeometries) g.dispose();
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
