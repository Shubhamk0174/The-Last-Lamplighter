import * as THREE from 'three';

/**
 * Beat 1 Finale VFX: dissolves Hari Dada peacefully into a spiraling rising column
 * of glowing golden spirit motes ascending into heaven above the Lighthouse.
 */
export class SoulAscensionVfx {
  private readonly group = new THREE.Group();
  private readonly motes: THREE.Points;
  private readonly moteMat: THREE.PointsMaterial;
  private readonly moteSeeds: { angle: number; radius: number; speed: number; delay: number }[] = [];
  private readonly pillar: THREE.Mesh;
  private readonly pillarMat: THREE.MeshBasicMaterial;
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ownedTextures: THREE.Texture[] = [];

  private origin = new THREE.Vector3(-4.5, 12.0, -42.5);
  private running = false;
  private age = 0;
  readonly durationSec = 5.0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'SoulAscensionVfx';

    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    let tex: THREE.CanvasTexture | null = null;
    if (ctx) {
      const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
      g.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
      g.addColorStop(0.32, 'rgba(255, 224, 130, 0.85)');
      g.addColorStop(0.75, 'rgba(255, 182, 72, 0.25)');
      g.addColorStop(1.0, 'rgba(255, 160, 48, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
      tex = new THREE.CanvasTexture(canvas);
      this.ownedTextures.push(tex);
    }

    const count = 120;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r1 = Math.sin(i * 19.31 + 1.1) * 43758.5453;
      const r2 = Math.sin(i * 47.77 + 3.7) * 43758.5453;
      const r3 = Math.sin(i * 83.13 + 7.9) * 43758.5453;
      const u = r1 - Math.floor(r1);
      const v = r2 - Math.floor(r2);
      const w = r3 - Math.floor(r3);
      this.moteSeeds.push({
        angle: u * Math.PI * 2,
        radius: 0.2 + v * 0.9,
        speed: 3.2 + w * 3.8,
        delay: (i / count) * 1.45,
      });
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.moteMat = new THREE.PointsMaterial({
      map: tex,
      color: 0xffebb2,
      size: 0.36,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(mg, this.moteMat);
    this.motes.frustumCulled = false;

    const pillarGeom = new THREE.CylinderGeometry(1.1, 0.65, 28, 16, 1, true);
    pillarGeom.translate(0, 14, 0);
    this.pillarMat = new THREE.MeshBasicMaterial({
      color: 0xffe29a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.pillar = new THREE.Mesh(pillarGeom, this.pillarMat);
    this.pillar.frustumCulled = false;

    const ringGeom = new THREE.RingGeometry(0.45, 0.85, 32);
    ringGeom.rotateX(-Math.PI * 0.5);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffdf8c,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ring = new THREE.Mesh(ringGeom, this.ringMat);

    this.group.add(this.pillar, this.ring, this.motes);
    this.group.visible = false;
    scene.add(this.group);
  }

  start(origin: { x: number; y: number; z: number }): void {
    this.origin.set(origin.x, origin.y, origin.z);
    this.pillar.position.copy(this.origin);
    this.ring.position.set(origin.x, origin.y + 0.14, origin.z);
    this.ring.scale.setScalar(1);
    this.age = 0;
    this.running = true;
    this.group.visible = true;
  }

  stop(): void {
    this.running = false;
    this.group.visible = false;
  }

  get progress(): number {
    return Math.max(0, Math.min(1, this.age / this.durationSec));
  }

  get isActive(): boolean {
    return this.running;
  }

  update(dt: number): boolean {
    if (!this.running) return false;
    this.age += dt;
    const p = this.progress;

    // Gentle bell curve on light column
    const pillarEnv = Math.sin(p * Math.PI);
    this.pillarMat.opacity = pillarEnv * 0.14;

    // Expanding ground blessing ring
    const ringT = Math.min(1, this.age / 2.6);
    this.ring.scale.setScalar(1 + ringT * 7.5);
    this.ringMat.opacity = (1 - ringT) * (1 - ringT) * 0.72;

    // Spiraling golden motes climbing smoothly towards heaven
    const attr = this.motes.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.moteSeeds.length; i += 1) {
      const s = this.moteSeeds[i];
      if (!s) continue;
      const localT = Math.max(0, this.age - s.delay);
      const y = this.origin.y + 0.3 + localT * s.speed + Math.pow(localT, 1.35) * 1.1;
      const swirl = s.angle + localT * 1.65;
      const r = s.radius * (1 + localT * 0.32);
      attr.setXYZ(i, this.origin.x + Math.cos(swirl) * r, y, this.origin.z + Math.sin(swirl) * r);
    }
    attr.needsUpdate = true;
    const moteFadeIn = Math.min(1, this.age / 0.5);
    const moteFadeOut = 1 - Math.max(0, (p - 0.65) / 0.35);
    this.moteMat.opacity = moteFadeIn * moteFadeOut * 0.95;

    if (this.age >= this.durationSec) {
      this.running = false;
      this.group.visible = false;
      return true; // finished!
    }
    return false;
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    this.motes.geometry.dispose();
    this.moteMat.dispose();
    this.pillar.geometry.dispose();
    this.pillarMat.dispose();
    this.ring.geometry.dispose();
    this.ringMat.dispose();
    for (const t of this.ownedTextures) t.dispose();
    this.ownedTextures.length = 0;
  }
}
