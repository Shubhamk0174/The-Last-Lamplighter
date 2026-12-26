import * as THREE from 'three';

export interface LampPoleProxyHandle {
  readonly group: THREE.Group;
  readonly position: { x: number; y: number; z: number };
  setVisible: (visible: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Simple procedural proxy for Elian's lamp pole pickup resting beside the Village Square well
 * before Mira picks it up in Chapter 1 (`has_lamp_pole = false`).
 */
export function createLampPoleProxy(scene: THREE.Scene, x: number, y: number, z: number): LampPoleProxyHandle {
  const group = new THREE.Group();
  group.name = 'LampPolePickupProxy';
  group.position.set(x, y, z);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4b2c, roughness: 0.88, metalness: 0.04 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.55, metalness: 0.45 });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffae42,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  const beaconRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd070,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  materials.push(woodMat, ironMat, emberMat, beaconRingMat);

  // Tilted wooden shepherd's-crook staff leaning slightly against the well edge
  const staffHolder = new THREE.Group();
  staffHolder.rotation.z = 0.22;
  group.add(staffHolder);

  const shaftGeom = new THREE.CylinderGeometry(0.025, 0.032, 1.55, 7);
  geometries.push(shaftGeom);
  const shaft = new THREE.Mesh(shaftGeom, woodMat);
  shaft.position.y = 0.775;
  shaft.castShadow = true;
  staffHolder.add(shaft);

  const armGeom = new THREE.BoxGeometry(0.28, 0.036, 0.036);
  geometries.push(armGeom);
  const arm = new THREE.Mesh(armGeom, woodMat);
  arm.position.set(0.11, 1.48, 0);
  arm.castShadow = true;
  staffHolder.add(arm);

  const capGeom = new THREE.ConeGeometry(0.1, 0.075, 4);
  geometries.push(capGeom);
  const cap = new THREE.Mesh(capGeom, ironMat);
  cap.position.set(0.22, 1.38, 0);
  cap.rotation.y = Math.PI * 0.25;
  staffHolder.add(cap);

  const bulbGeom = new THREE.OctahedronGeometry(0.068, 0);
  geometries.push(bulbGeom);
  const bulb = new THREE.Mesh(bulbGeom, emberMat);
  bulb.position.set(0.22, 1.29, 0);
  staffHolder.add(bulb);

  const ringGeom = new THREE.RingGeometry(0.32, 0.42, 24);
  ringGeom.rotateX(-Math.PI * 0.5);
  geometries.push(ringGeom);
  const ring = new THREE.Mesh(ringGeom, beaconRingMat);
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
      emberMat.emissiveIntensity = 1.35 + Math.sin(t * 3.4) * 0.3;
      const pulse = 1 + Math.sin(t * 2.5) * 0.08;
      ring.scale.set(pulse, pulse, 1);
      beaconRingMat.opacity = 0.38 + Math.sin(t * 2.5) * 0.14;
    },
    dispose(): void {
      group.parent?.remove(group);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
