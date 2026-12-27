import * as THREE from 'three';
import { ISLAND_LAMPS, type LampId } from './islandLayout';

interface StreamEntry {
  lampId: LampId;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  uTime: { value: number };
  uFade: { value: number };
  geom: THREE.BufferGeometry;
  mote: THREE.Sprite;
  curve: THREE.CatmullRomCurve3;
  active: boolean;
  fade: number;
  phase: number;
}

/**
 * Renders 5 glowing curved golden spirit/energy ribbons arcing across the night sky
 * from each lit Great Lamp (L1..L5) directly into the Lighthouse Fresnel lantern room.
 */
export class EnergyStreams {
  readonly group = new THREE.Group();
  private readonly entries = new Map<LampId, StreamEntry>();
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly moteMat: THREE.SpriteMaterial;
  private allHidden = false;
  private elapsed = 0;

  constructor(targetPos: THREE.Vector3) {
    this.group.name = 'EnergyStreams_PanchDeepam';

    // Soft golden radial sprite texture for traveling energy motes
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    let tex: THREE.CanvasTexture | null = null;
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
      grad.addColorStop(0.0, 'rgba(255, 248, 210, 1.0)');
      grad.addColorStop(0.28, 'rgba(255, 200, 96, 0.72)');
      grad.addColorStop(0.7, 'rgba(255, 148, 48, 0.16)');
      grad.addColorStop(1.0, 'rgba(255, 128, 32, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      tex = new THREE.CanvasTexture(canvas);
      this.ownedTextures.push(tex);
    }

    this.moteMat = new THREE.SpriteMaterial({
      map: tex,
      color: 0xffd782,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    ISLAND_LAMPS.forEach((lamp, idx) => {
      const start = new THREE.Vector3(
        lamp.position.x,
        lamp.position.y + lamp.height - 0.55,
        lamp.position.z,
      );
      const mid1 = new THREE.Vector3().lerpVectors(start, targetPos, 0.34);
      const mid2 = new THREE.Vector3().lerpVectors(start, targetPos, 0.72);
      const arcBoost = lamp.id === 'L5' ? 2.2 : 3.2 + (idx % 2) * 1.1;
      mid1.y = Math.max(start.y + 3.5, THREE.MathUtils.lerp(start.y, targetPos.y, 0.42)) + arcBoost;
      mid2.y = THREE.MathUtils.lerp(start.y, targetPos.y, 0.85) + arcBoost * 0.65;
      // Gently bow laterally so overlapping streams fan like celestial ribbons
      const bow = (idx - 2) * 2.1;
      mid1.x += bow;
      mid2.x += bow * 0.45;

      const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, targetPos.clone()]);
      const geom = new THREE.TubeGeometry(curve, 36, lamp.id === 'L5' ? 0.12 : 0.095, 6, false);
      const uTime = { value: 0 };
      const uFade = { value: 0 };
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime,
          uFade,
          uPhase: { value: idx * 1.17 },
          uColorCore: { value: new THREE.Color(0xffe7a3) },
          uColorEdge: { value: new THREE.Color(0xff9f38) },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uFade;
          uniform float uPhase;
          uniform vec3 uColorCore;
          uniform vec3 uColorEdge;
          varying vec2 vUv;
          void main() {
            float flow = fract(vUv.x * 2.2 - uTime * 0.48 + uPhase);
            float pulse = smoothstep(0.0, 0.35, flow) * (1.0 - smoothstep(0.45, 0.92, flow));
            float endFade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
            float alpha = (0.08 + pulse * 0.36) * endFade * uFade;
            vec3 col = mix(uColorEdge, uColorCore, pulse);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;

      const mote = new THREE.Sprite(this.moteMat);
      mote.scale.set(1.85, 1.85, 1.0);
      mote.visible = false;
      this.group.add(mesh, mote);

      this.entries.set(lamp.id, {
        lampId: lamp.id,
        mesh,
        mat,
        uTime,
        uFade,
        geom,
        mote,
        curve,
        active: false,
        fade: 0,
        phase: idx * 0.21,
      });
    });
  }

  setLampLit(lampId: LampId, lit: boolean, instant = false): void {
    const entry = this.entries.get(lampId);
    if (!entry) return;
    entry.active = lit;
    if (instant) {
      entry.fade = lit ? 1 : 0;
      entry.uFade.value = entry.fade;
      entry.mesh.visible = entry.fade > 0.01;
      entry.mote.visible = entry.fade > 0.01;
    }
  }

  setAllHidden(hidden: boolean): void {
    this.allHidden = hidden;
    if (hidden) {
      for (const entry of this.entries.values()) {
        entry.fade = 0;
        entry.uFade.value = 0;
        entry.mesh.visible = false;
        entry.mote.visible = false;
      }
    }
  }

  update(dt: number, atmosphereProgress = 0): void {
    this.elapsed += dt;
    // Fade the 5 spirit streams completely out once morning finishes (no beams lingering in daylight!)
    const dayScale = this.allHidden
      ? 0
      : 1.0 - Math.max(0, Math.min(1, (atmosphereProgress - 0.88) / 0.11));
    for (const entry of this.entries.values()) {
      const target = entry.active ? dayScale : 0;
      entry.fade += (target - entry.fade) * Math.min(1, dt * 2.2);
      const visible = !this.allHidden && entry.fade > 0.01;
      entry.mesh.visible = visible;
      entry.mote.visible = visible;
      if (!visible) continue;

      entry.uTime.value = this.elapsed;
      entry.uFade.value = entry.fade;

      const u = (this.elapsed * 0.24 + entry.phase) % 1.0;
      entry.curve.getPointAt(u, entry.mote.position);
      const pulseScale = 1.4 + Math.sin(u * Math.PI) * 0.9;
      entry.mote.scale.set(pulseScale, pulseScale, 1.0);
    }
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    for (const entry of this.entries.values()) {
      entry.geom.dispose();
      entry.mat.dispose();
    }
    this.entries.clear();
    this.moteMat.dispose();
    for (const t of this.ownedTextures) t.dispose();
    this.ownedTextures.length = 0;
  }
}
