import * as THREE from 'three';

export interface CrankHandleProxyHandle {
  readonly group: THREE.Group;
  readonly position: { x: number; y: number; z: number };
  setVisible: (visible: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Simple procedural proxy for the missing windmill crank handle tucked beside
 * the Orchard Shed crates before Mira picks it up in Chapter 2 (`has_crank_handle = false`).
 */
export function createCrankHandleProxy(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number,
): CrankHandleProxyHandle {
  const group = new THREE.Group();
  group.name = 'CrankHandlePickupProxy';
  group.position.set(x, y, z);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x8c5b32,
    roughness: 0.78,
    metalness: 0.05,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x454d54,
    roughness: 0.45,
    metalness: 0.65,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    emissive: 0xffae42,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.55,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffd070,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  materials.push(woodMat, ironMat, brassMat, ringMat);

  // Floating L-shaped crank assembly resting low above a subtle pickup halo
  const holder = new THREE.Group();
  holder.position.y = 0.48;
  group.add(holder);

  const socketGeom = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  geometries.push(socketGeom);
  const socket = new THREE.Mesh(socketGeom, ironMat);
  socket.castShadow = true;
  holder.add(socket);

  const armGeom = new THREE.BoxGeometry(0.46, 0.07, 0.08);
  geometries.push(armGeom);
  const arm = new THREE.Mesh(armGeom, ironMat);
  arm.position.set(0.22, 0, 0);
  arm.castShadow = true;
  holder.add(arm);

  const gripGeom = new THREE.CylinderGeometry(0.055, 0.06, 0.28, 8);
  gripGeom.rotateX(Math.PI * 0.5);
  geometries.push(gripGeom);
  const grip = new THREE.Mesh(gripGeom, woodMat);
  grip.position.set(0.42, 0, 0.16);
  grip.castShadow = true;
  holder.add(grip);

  const collarGeom = new THREE.CylinderGeometry(0.068, 0.068, 0.05, 8);
  collarGeom.rotateX(Math.PI * 0.5);
  geometries.push(collarGeom);
  const collar = new THREE.Mesh(collarGeom, brassMat);
  collar.position.set(0.42, 0, 0.04);
  holder.add(collar);

  // Crate plinth tucked under the floating crank handle so it reads cleanly in the orchard
  const crateGeom = new THREE.BoxGeometry(0.56, 0.34, 0.52);
  geometries.push(crateGeom);
  const crate = new THREE.Mesh(crateGeom, woodMat);
  crate.position.y = 0.17;
  crate.castShadow = true;
  crate.receiveShadow = true;
  group.add(crate);

  const ringGeom = new THREE.RingGeometry(0.38, 0.5, 24);
  ringGeom.rotateX(-Math.PI * 0.5);
  geometries.push(ringGeom);
  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.position.y = 0.03;
  group.add(ring);

  scene.add(group);
  let t = 0;

  return {
    group,
    position: { x, y, z },
    setVisible(visible: boolean): void {
      group.visible = visible;
    },
    update(dt: number): void {
      if (!group.visible) return;
      t += dt;
      holder.position.y = 0.52 + Math.sin(t * 2.4) * 0.06;
      holder.rotation.y = t * 0.9;
      brassMat.emissiveIntensity = 0.4 + Math.sin(t * 3.2) * 0.25;
      const pulse = 1 + Math.sin(t * 2.6) * 0.09;
      ring.scale.set(pulse, pulse, 1);
      ringMat.opacity = 0.36 + Math.sin(t * 2.6) * 0.16;
    },
    dispose(): void {
      group.parent?.remove(group);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
