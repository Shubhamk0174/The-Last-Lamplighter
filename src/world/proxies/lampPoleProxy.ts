import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LampPoleProxyHandle {
  readonly group: THREE.Group;
  readonly position: { x: number; y: number; z: number };
  setVisible: (visible: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Loads the Blender-authored `PROP_LAMP_POLE.glb` (Hari Dada's ash wood lamp pole with
 * helical leather grip, brass collars, S-scroll bracket & swaying diya cage) leaning
 * beside the Village Square well until Meera picks it up in Chapter 1.
 */
export function createLampPoleProxy(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number,
): LampPoleProxyHandle {
  const group = new THREE.Group();
  group.name = 'LampPolePickup';
  group.position.set(x, y, z);

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const ringGeom = new THREE.RingGeometry(0.32, 0.44, 24);
  ringGeom.rotateX(-Math.PI * 0.5);
  ownedGeometries.push(ringGeom);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffd070,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ownedMaterials.push(ringMat);
  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.position.y = 0.03;
  group.add(ring);

  const tiltHolder = new THREE.Group();
  tiltHolder.rotation.z = 0.14;
  group.add(tiltHolder);

  scene.add(group);

  let mixer: THREE.AnimationMixer | null = null;
  let emberMats: THREE.MeshStandardMaterial[] = [];
  let disposed = false;
  let t = 0;

  const loader = new GLTFLoader();
  void loader
    .loadAsync('./assets/models/PROP_LAMP_POLE.glb')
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
      emberMats = [];
      model.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = false;
        obj.receiveShadow = true;
        ownedGeometries.push(obj.geometry as THREE.BufferGeometry);
        const rawMat: unknown = obj.material;
        const mats: unknown[] = Array.isArray(rawMat) ? rawMat : [rawMat];
        for (const mat of mats) {
          if (mat instanceof THREE.Material) ownedMaterials.push(mat as THREE.Material);
          if (mat instanceof THREE.MeshStandardMaterial && mat.emissive.getHex() !== 0) {
            emberMats.push(mat);
          }
        }
      });

      tiltHolder.add(model);

      if (gltf.animations.length > 0) {
        const clip =
          gltf.animations.find((c) => c.name === 'IdleSway') ?? gltf.animations[0];
        if (clip) {
          mixer = new THREE.AnimationMixer(model);
          const action = mixer.clipAction(clip);
          action.setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY);
          action.play();
        }
      }
    })
    .catch((err: unknown) => {
      console.warn('[LampPoleProxy] Failed to load PROP_LAMP_POLE.glb:', err);
    });

  return {
    group,
    position: { x, y, z },
    setVisible(visible: boolean): void {
      group.visible = visible;
    },
    update(dt: number): void {
      if (!group.visible) return;
      t += dt;
      mixer?.update(dt);
      const glow = 1.35 + Math.sin(t * 3.4) * 0.28;
      for (const em of emberMats) {
        em.emissiveIntensity = glow;
      }
      const pulse = 1 + Math.sin(t * 2.5) * 0.08;
      ring.scale.set(pulse, pulse, 1);
      ringMat.opacity = 0.36 + Math.sin(t * 2.5) * 0.14;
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
