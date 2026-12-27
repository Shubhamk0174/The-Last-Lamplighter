import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { sampleIslandHeight } from './islandLayout';

export type NpcId = 'bram' | 'nila' | 'pip' | 'elian';

export interface NpcPlacementDef {
  id: NpcId;
  name: string;
  assetId: string;
  position: { x: number; y: number; z: number };
  defaultYawRad: number;
  colliderRadius: number;
  colliderHeight: number;
  cameraFocusHeight: number;
  /** Whether the NPC is visible from the start of the game. */
  initiallyVisible: boolean;
}

export const NPC_PLACEMENTS: readonly NpcPlacementDef[] = [
  {
    id: 'bram',
    name: 'Govind Kaka',
    assetId: 'CHAR_FERRYMAN',
    position: { x: 0.9, y: 0.7, z: 47.4 },
    defaultYawRad: Math.PI, // Facing south down pier towards Meera
    colliderRadius: 0.36,
    colliderHeight: 1.72,
    cameraFocusHeight: 1.32,
    initiallyVisible: true,
  },
  {
    id: 'nila',
    name: 'Kavita Didi',
    assetId: 'CHAR_BAKER',
    position: { x: 4.4, y: 1.6, z: 27.6 },
    defaultYawRad: -Math.PI * 0.72, // Open Village Square cobblestones, facing well & arriving Meera
    colliderRadius: 0.36,
    colliderHeight: 1.65,
    cameraFocusHeight: 1.28,
    initiallyVisible: true,
  },
  {
    id: 'pip',
    name: 'Karan',
    assetId: 'CHAR_BOY',
    position: { x: -27.8, y: 1.85, z: 1.15 },
    defaultYawRad: 0.6, // Clear of Orchard Shed corner, facing lane & player
    colliderRadius: 0.3,
    colliderHeight: 1.3,
    cameraFocusHeight: 1.0,
    initiallyVisible: true,
  },
  {
    id: 'elian',
    name: 'Hari Dada',
    assetId: 'CHAR_KEEPER_GHOST',
    position: { x: -4.5, y: 12.0, z: -42.5 },
    defaultYawRad: 0.12, // Clear of Lighthouse & Keeper Cottage, facing approaching stairs
    colliderRadius: 0.36,
    colliderHeight: 1.72,
    cameraFocusHeight: 1.35,
    initiallyVisible: false, // Appears after Usha Lamp (L5) is lit in Chapter 5
  },
];

interface LoadedNpcInstance {
  def: NpcPlacementDef;
  root: THREE.Group;
  collider: RAPIER.Collider;
  mixer: THREE.AnimationMixer | null;
  idleAction: THREE.AnimationAction | null;
  talkAction: THREE.AnimationAction | null;
  currentYaw: number;
  talking: boolean;
  visible: boolean;
  worldPos: { x: number; y: number; z: number };
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

/**
 * Loads and places the 4 rigged NPC GLBs (`CHAR_FERRYMAN`, `CHAR_BAKER`, `CHAR_BOY`,
 * `CHAR_KEEPER_GHOST`) with collision cylinders, `Idle`/`Talk` animation blending,
 * and smooth facing toward Mira.
 */
export class NpcManager {
  private readonly loader = new GLTFLoader();
  private readonly group = new THREE.Group();
  private readonly npcs = new Map<NpcId, LoadedNpcInstance>();
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly unsafeHandles: Set<number>;
  private activeTalkingId: NpcId | null = null;
  private disposed = false;

  constructor(scene: THREE.Scene, physics: PhysicsWorld, unsafeHandles: Set<number>) {
    this.group.name = 'IslandNpcLayer';
    this.unsafeHandles = unsafeHandles;
    scene.add(this.group);

    // Pre-create colliders immediately so NPCs block movement even while GLBs stream in.
    for (const def of NPC_PLACEMENTS) {
      const groundY =
        def.id === 'bram' ? def.position.y : sampleIslandHeight(def.position.x, def.position.z);
      const worldPos = { x: def.position.x, y: groundY, z: def.position.z };
      const root = new THREE.Group();
      root.name = `NPC_${def.id}`;
      root.position.set(worldPos.x, worldPos.y, worldPos.z);
      root.rotation.y = def.defaultYawRad;
      root.visible = def.initiallyVisible;
      this.group.add(root);

      const collider = physics.createStaticCylinder(def.colliderRadius, def.colliderHeight * 0.5, {
        x: worldPos.x,
        y: worldPos.y + def.colliderHeight * 0.5,
        z: worldPos.z,
      });
      collider.setEnabled(def.initiallyVisible);
      this.unsafeHandles.add(collider.handle);

      this.npcs.set(def.id, {
        def,
        root,
        collider,
        mixer: null,
        idleAction: null,
        talkAction: null,
        currentYaw: def.defaultYawRad,
        talking: false,
        visible: def.initiallyVisible,
        worldPos,
      });
    }
  }

  async loadAll(): Promise<void> {
    await Promise.all(
      NPC_PLACEMENTS.map(async (def) => {
        try {
          const gltf = await this.loader.loadAsync(`./assets/models/${def.assetId}.glb`);
          if (this.disposed) return;

          const entry = this.npcs.get(def.id);
          if (!entry) return;

          const model = gltf.scene;
          model.traverse((node) => {
            if (!(node instanceof THREE.Mesh)) return;
            // Keep main character body casting crisp grounded shadows; skip tiny secondary atlas/accessory primitives.
            const isSecondaryPrim = /_Mesh_\d+$/.test(node.name);
            node.castShadow = !isSecondaryPrim;
            node.receiveShadow = true;
            this.ownedGeometries.push(node.geometry as THREE.BufferGeometry);
            const rawMat: unknown = node.material;
            const mats: unknown[] = Array.isArray(rawMat) ? rawMat : [rawMat];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                this.ownedMaterials.push(m);
                if (m.transparent) {
                  m.depthWrite = false;
                  node.castShadow = false;
                }
                for (const t of [
                  m.map,
                  m.normalMap,
                  m.roughnessMap,
                  m.metalnessMap,
                  m.emissiveMap,
                ]) {
                  if (t) this.ownedTextures.push(t);
                }
              }
            }
          });

          entry.root.add(model);

          if (gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(model);
            const idleClip =
              gltf.animations.find((c) => c.name.toLowerCase() === 'idle') ?? gltf.animations[0];
            const talkClip =
              gltf.animations.find((c) => c.name.toLowerCase() === 'talk') ?? idleClip;
            const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
            const talkAction = talkClip ? mixer.clipAction(talkClip) : null;
            if (idleAction) {
              idleAction.setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY);
              idleAction.play();
            }
            if (talkAction) {
              talkAction.setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY);
              talkAction.play();
              talkAction.setEffectiveWeight(0);
            }
            entry.mixer = mixer;
            entry.idleAction = idleAction;
            entry.talkAction = talkAction;
          }
        } catch (err) {
          console.warn(`[NpcManager] Failed to load ${def.assetId}.glb:`, err);
        }
      }),
    );
  }

  getInfo(id: NpcId): {
    position: { x: number; y: number; z: number };
    colliderHandle: number;
    cameraFocusHeight: number;
    name: string;
    visible: boolean;
  } | null {
    const entry = this.npcs.get(id);
    if (!entry) return null;
    return {
      position: { ...entry.worldPos },
      colliderHandle: entry.collider.handle,
      cameraFocusHeight: entry.def.cameraFocusHeight,
      name: entry.def.name,
      visible: entry.visible,
    };
  }

  setVisible(id: NpcId, visible: boolean): void {
    const entry = this.npcs.get(id);
    if (!entry || entry.visible === visible) return;
    entry.visible = visible;
    entry.root.visible = visible;
    entry.collider.setEnabled(visible);
  }

  setOpacity(id: NpcId, opacity: number): void {
    const entry = this.npcs.get(id);
    if (!entry) return;
    const clamped = Math.max(0, Math.min(1, opacity));
    entry.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.transparent = clamped < 0.99;
          m.opacity = clamped;
        }
      }
    });
  }

  setTalking(id: NpcId | null): void {
    this.activeTalkingId = id;
    for (const [npcId, entry] of this.npcs) {
      entry.talking = npcId === id;
    }
  }

  get activeSpeakerId(): NpcId | null {
    return this.activeTalkingId;
  }

  update(dt: number, playerFeetPos: { x: number; y: number; z: number }): void {
    const blendStep = Math.min(1, dt * 6.5);
    const turnStep = Math.min(1, dt * 5.2);

    for (const entry of this.npcs.values()) {
      if (!entry.visible) continue;
      // Hide distant orchard boy Karan behind the orchard hedgerow when outside view range (zero degradation!).
      const dx = playerFeetPos.x - entry.worldPos.x;
      const dz = playerFeetPos.z - entry.worldPos.z;
      const dist = Math.hypot(dx, dz);
      if (entry.def.id === 'pip') {
        entry.root.visible = dist < 48 || entry.talking;
        if (!entry.root.visible) continue;
      } else {
        entry.root.visible = true;
      }

      if (entry.mixer) {
        entry.mixer.update(dt);
        if (entry.idleAction && entry.talkAction && entry.idleAction !== entry.talkAction) {
          const targetTalk = entry.talking ? 1 : 0;
          const curTalk = entry.talkAction.getEffectiveWeight();
          const nextTalk = curTalk + (targetTalk - curTalk) * blendStep;
          entry.talkAction.setEffectiveWeight(nextTalk);
          entry.idleAction.setEffectiveWeight(1 - nextTalk);
        }
      }

      // Smoothly turn to face Mira when talking or standing nearby.
      // NPC GLBs face +Z forward: yaw = atan2(dx, dz).
      const targetYaw = entry.talking || dist < 4.5 ? Math.atan2(dx, dz) : entry.def.defaultYawRad;
      entry.currentYaw = lerpAngle(entry.currentYaw, targetYaw, turnStep);
      entry.root.rotation.y = entry.currentYaw;
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const entry of this.npcs.values()) {
      entry.mixer?.stopAllAction();
      this.unsafeHandles.delete(entry.collider.handle);
    }
    this.npcs.clear();
    this.group.parent?.remove(this.group);
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
    this.ownedTextures.length = 0;
  }
}
