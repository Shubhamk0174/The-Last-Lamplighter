import * as THREE from 'three';

interface MistPuff {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  baseScale: number;
}

interface BurstEffect {
  ring?: THREE.Mesh;
  ringMat?: THREE.MeshBasicMaterial;
  outerRing?: THREE.Mesh;
  outerRingMat?: THREE.MeshBasicMaterial;
  sparks?: THREE.Points;
  sparkMat?: THREE.PointsMaterial;
  velocities?: Float32Array;
  flash?: THREE.Sprite;
  flashMat?: THREE.SpriteMaterial;
  puffs?: {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    vx: number;
    vy: number;
    vz: number;
    baseScale: number;
  }[];
  age: number;
  duration: number;
}

/**
 * Lightweight atmospheric VFX for Sagar Deep:
 *  - Orchard mist banks hovering over L2 (cleared once the windmill spins!)
 *  - Golden fireflies over Sagar Taal Marsh Lake all night (before & after L3)
 *  - Rich 3D event bursts: Lamp ignition flares, Mist barrier dispersals,
 *    Windmill wake gusts, and puzzle-completion spark pulses.
 */
export class WorldVfx {
  readonly group = new THREE.Group();
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly mistPuffs: MistPuff[] = [];
  private readonly mistMat: THREE.SpriteMaterial;
  private readonly mistTex: THREE.CanvasTexture | null;
  private readonly glowTex: THREE.CanvasTexture | null;
  private readonly fireflies: THREE.Points;
  private readonly fireflyMat: THREE.PointsMaterial;
  private readonly fireflyBase: Float32Array;
  private readonly burstRingGeom: THREE.RingGeometry;
  private readonly bursts: BurstEffect[] = [];

  private mistOpacity = 0.42;
  private mistTargetOpacity = 0.42;
  private firefliesActive = true;
  private fireflyAlpha = 0.88;
  private elapsed = 0;

  constructor() {
    this.group.name = 'WorldAtmosphereVfx';

    // 1. Soft radial mist puff texture
    const mistCanvas = document.createElement('canvas');
    mistCanvas.width = 128;
    mistCanvas.height = 128;
    const mCtx = mistCanvas.getContext('2d');
    let mistTex: THREE.CanvasTexture | null = null;
    if (mCtx) {
      const g = mCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
      g.addColorStop(0.0, 'rgba(182, 204, 224, 0.55)');
      g.addColorStop(0.45, 'rgba(156, 184, 212, 0.25)');
      g.addColorStop(1.0, 'rgba(140, 170, 202, 0.0)');
      mCtx.fillStyle = g;
      mCtx.fillRect(0, 0, 128, 128);
      mistTex = new THREE.CanvasTexture(mistCanvas);
      this.ownedTextures.push(mistTex);
    }
    this.mistTex = mistTex;

    this.mistMat = new THREE.SpriteMaterial({
      map: mistTex,
      color: 0xc2d6e8,
      transparent: true,
      opacity: this.mistOpacity,
      depthWrite: false,
    });

    const mistSpots: [number, number, number, number][] = [
      [-28.5, 3.3, 5.4, 11.5],
      [-32.5, 3.6, 2.2, 13.0],
      [-25.5, 3.1, 3.2, 10.5],
      [-31.0, 4.1, -1.8, 12.0],
      [-35.8, 5.6, -2.5, 11.0],
      [-27.2, 2.9, 8.2, 10.0],
      [-34.0, 3.2, 7.6, 12.5],
      [-23.2, 2.8, 0.4, 9.5],
    ];
    mistSpots.forEach(([x, y, z, scale], i) => {
      const sprite = new THREE.Sprite(this.mistMat);
      sprite.position.set(x, y, z);
      sprite.scale.set(scale * 1.45, scale * 0.65, 1);
      this.group.add(sprite);
      this.mistPuffs.push({
        sprite,
        baseX: x,
        baseY: y,
        baseZ: z,
        phase: i * 1.13,
        baseScale: scale,
      });
    });

    // 2. Soft golden firefly/flare glow sprite
    const ffCanvas = document.createElement('canvas');
    ffCanvas.width = 64;
    ffCanvas.height = 64;
    const fCtx = ffCanvas.getContext('2d');
    let ffTex: THREE.CanvasTexture | null = null;
    if (fCtx) {
      const g = fCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(255, 248, 204, 1.0)');
      g.addColorStop(0.32, 'rgba(255, 208, 92, 0.72)');
      g.addColorStop(1.0, 'rgba(255, 175, 52, 0.0)');
      fCtx.fillStyle = g;
      fCtx.fillRect(0, 0, 64, 64);
      ffTex = new THREE.CanvasTexture(ffCanvas);
      this.ownedTextures.push(ffTex);
    }
    this.glowTex = ffTex;

    // Fireflies dance exclusively over Chapter 3 Sagar Taal Marsh Lake ALL night (before AND after L3!)
    const count = 88;
    const positions = new Float32Array(count * 3);
    this.fireflyBase = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r1 = Math.sin(i * 12.9898 + 4.14) * 43758.5453;
      const r2 = Math.sin(i * 78.233 + 1.71) * 43758.5453;
      const r3 = Math.sin(i * 39.425 + 9.23) * 43758.5453;
      const u = r1 - Math.floor(r1);
      const v = r2 - Math.floor(r2);
      const w = r3 - Math.floor(r3);
      let x: number;
      let y: number;
      let z: number;
      if (i < 58) {
        x = 24.5 + u * 19.5;
        z = -9.2 + v * 19.4;
        y = 0.55 + w * 2.15;
      } else {
        const safeStops: [number, number][] = [
          [38.2, 7.2],
          [40.6, 2.6],
          [37.8, -2.0],
          [36.6, -7.2],
        ];
        const stop = safeStops[i % safeStops.length] ?? [36.6, -7.2];
        x = stop[0] + (u - 0.5) * 2.8;
        z = stop[1] + (v - 0.5) * 2.8;
        y = 0.5 + w * 1.4;
      }
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.fireflyBase[i * 3] = x;
      this.fireflyBase[i * 3 + 1] = y;
      this.fireflyBase[i * 3 + 2] = z;
    }

    const ffGeom = new THREE.BufferGeometry();
    ffGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      map: ffTex,
      color: 0xffe882,
      size: 0.54,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireflies = new THREE.Points(ffGeom, this.fireflyMat);
    this.fireflies.visible = true;
    this.group.add(this.fireflies);

    this.burstRingGeom = new THREE.RingGeometry(0.58, 0.72, 36);
    this.burstRingGeom.rotateX(-Math.PI * 0.5);
  }

  setOrchardMistCleared(cleared: boolean): void {
    this.mistTargetOpacity = cleared ? 0.0 : 0.42;
  }

  setFirefliesActive(active: boolean): void {
    this.firefliesActive = active;
  }

  /** Rich golden flare, double expanding ring & rising ember fountain on Great Lamp ignition. */
  triggerLampIgnitionBurst(pos: { x: number; y: number; z: number }): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd270,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this.burstRingGeom, ringMat);
    ring.position.set(pos.x, pos.y + 0.15, pos.z);
    this.group.add(ring);

    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c2,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerRing = new THREE.Mesh(this.burstRingGeom, outerRingMat);
    outerRing.position.set(pos.x, pos.y - 0.9, pos.z);
    this.group.add(outerRing);

    const flashMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flash = new THREE.Sprite(flashMat);
    flash.position.set(pos.x, pos.y + 0.1, pos.z);
    flash.scale.setScalar(1.4);
    this.group.add(flash);

    const n = 38;
    const pArr = new Float32Array(n * 3);
    const velocities = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 1.4 + Math.random() * 2.8;
      pArr[i * 3] = pos.x + Math.cos(a) * 0.2;
      pArr[i * 3 + 1] = pos.y + (Math.random() - 0.3) * 0.35;
      pArr[i * 3 + 2] = pos.z + Math.sin(a) * 0.2;
      velocities[i * 3] = Math.cos(a) * spd;
      velocities[i * 3 + 1] = 2.6 + Math.random() * 3.4;
      velocities[i * 3 + 2] = Math.sin(a) * spd;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const sparkMat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: 0xffe8a8,
      size: 0.44,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sparks = new THREE.Points(sg, sparkMat);
    this.group.add(sparks);

    this.bursts.push({
      ring,
      ringMat,
      outerRing,
      outerRingMat,
      flash,
      flashMat,
      sparks,
      sparkMat,
      velocities,
      age: 0,
      duration: 1.9,
    });
  }

  /** Billowing cool-mist & golden-mote dispersal when a fog barrier lifts. */
  triggerMistDispersalBurst(
    pos: { x: number; y: number; z: number },
    yawRad: number,
    width: number,
  ): void {
    const cx = Math.cos(yawRad);
    const sx = Math.sin(yawRad);
    const puffs: NonNullable<BurstEffect['puffs']> = [];
    const puffCount = 10;
    for (let i = 0; i < puffCount; i += 1) {
      const u = i / (puffCount - 1) - 0.5;
      const mat = new THREE.SpriteMaterial({
        map: this.mistTex,
        color: i % 3 === 0 ? 0xf2dfc0 : 0xd2e4f0,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        pos.x + cx * u * width * 0.95,
        pos.y - 0.6 + (i % 3) * 0.75,
        pos.z - sx * u * width * 0.95,
      );
      const baseScale = 2.6 + (i % 3) * 0.85;
      sprite.scale.set(baseScale * 1.2, baseScale * 0.9, 1);
      this.group.add(sprite);
      puffs.push({
        sprite,
        mat,
        vx: cx * u * 2.8 + (Math.random() - 0.5) * 0.9,
        vy: 1.8 + Math.random() * 1.5,
        vz: -sx * u * 2.8 + (Math.random() - 0.5) * 0.9,
        baseScale,
      });
    }

    // Subtle rising shimmer motes marking the cleared doorway
    const n = 20;
    const pArr = new Float32Array(n * 3);
    const velocities = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const u = Math.random() - 0.5;
      pArr[i * 3] = pos.x + cx * u * width * 0.85;
      pArr[i * 3 + 1] = pos.y - 1.2 + Math.random() * 2.4;
      pArr[i * 3 + 2] = pos.z - sx * u * width * 0.85;
      velocities[i * 3] = cx * u * 1.6;
      velocities[i * 3 + 1] = 1.6 + Math.random() * 1.8;
      velocities[i * 3 + 2] = -sx * u * 1.6;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const sparkMat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: 0xffebba,
      size: 0.34,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sparks = new THREE.Points(sg, sparkMat);
    this.group.add(sparks);

    this.bursts.push({ puffs, sparks, sparkMat, velocities, age: 0, duration: 2.1 });
  }

  /** Swirling breeze puffs drifting eastward from the Orchard Windmill as sails spin up. */
  triggerWindmillWakeBurst(pos: { x: number; y: number; z: number }): void {
    const puffs: NonNullable<BurstEffect['puffs']> = [];
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      const mat = new THREE.SpriteMaterial({
        map: this.mistTex,
        color: i % 2 === 0 ? 0xeef2e6 : 0xcce0ee,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(pos.x + Math.cos(a) * 1.8, pos.y + 4.4 + Math.sin(a) * 1.8, pos.z + 2.2);
      const baseScale = 2.8 + (i % 3) * 0.9;
      sprite.scale.setScalar(baseScale);
      this.group.add(sprite);
      puffs.push({
        sprite,
        mat,
        vx: 4.5 + Math.random() * 3.0,
        vy: Math.sin(a) * 0.8 + 0.6,
        vz: Math.cos(a) * 1.2 + 0.8,
        baseScale,
      });
    }
    this.bursts.push({ puffs, age: 0, duration: 2.4 });
  }

  /** Crisp local golden spark burst (Chapel beam connect, L5 brass valve turn). */
  triggerSparkPulse(pos: { x: number; y: number; z: number }, colorHex = 0xffe49c): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this.burstRingGeom, ringMat);
    ring.position.set(pos.x, pos.y, pos.z);
    this.group.add(ring);

    const n = 22;
    const pArr = new Float32Array(n * 3);
    const velocities = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const spd = 1.2 + Math.random() * 1.9;
      pArr[i * 3] = pos.x;
      pArr[i * 3 + 1] = pos.y;
      pArr[i * 3 + 2] = pos.z;
      velocities[i * 3] = Math.cos(a) * spd;
      velocities[i * 3 + 1] = 1.5 + Math.random() * 2.0;
      velocities[i * 3 + 2] = Math.sin(a) * spd;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const sparkMat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: colorHex,
      size: 0.36,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sparks = new THREE.Points(sg, sparkMat);
    this.group.add(sparks);

    this.bursts.push({ ring, ringMat, sparks, sparkMat, velocities, age: 0, duration: 1.25 });
  }

  update(
    dt: number,
    atmosphereProgress: number,
    playerPos?: { x: number; y: number; z: number },
  ): void {
    this.elapsed += dt;
    const t = this.elapsed;

    // 1. Orchard mist banks gently drift & disperse eastward once windmill turns
    this.mistOpacity += (this.mistTargetOpacity - this.mistOpacity) * Math.min(1, dt * 0.95);
    const mistVisible = this.mistOpacity > 0.01;
    this.mistMat.opacity = this.mistOpacity;
    const driftClear = (0.42 - this.mistOpacity) / 0.42;
    for (const p of this.mistPuffs) {
      p.sprite.visible = mistVisible;
      if (!mistVisible) continue;
      p.sprite.position.set(
        p.baseX + Math.sin(t * 0.25 + p.phase) * 1.4 + driftClear * 14.0,
        p.baseY + Math.cos(t * 0.18 + p.phase) * 0.25 + driftClear * 2.6,
        p.baseZ + Math.cos(t * 0.22 + p.phase) * 0.9,
      );
    }

    // 2. Marsh lake fireflies stay bright all night (before AND after L3), fading out only in full morning sun
    const nightMask = 1.0 - Math.max(0, Math.min(1, (atmosphereProgress - 0.86) / 0.12));
    const targetFf = this.firefliesActive ? 0.96 * nightMask : 0;
    this.fireflyAlpha += (targetFf - this.fireflyAlpha) * Math.min(1, dt * 1.6);
    this.fireflies.visible = this.fireflyAlpha > 0.01;
    if (this.fireflies.visible) {
      this.fireflyMat.opacity = this.fireflyAlpha * (0.78 + Math.sin(t * 2.4) * 0.2);
      // Skip 88-vertex CPU trig + bufferSubData upload when player is far from Sagar Taal Marsh.
      const nearMarsh = !playerPos || Math.hypot(playerPos.x - 34.0, playerPos.z - 0.5) < 36.0;
      if (nearMarsh) {
        const posAttr = this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i += 1) {
          const bx = this.fireflyBase[i * 3] ?? 0;
          const by = this.fireflyBase[i * 3 + 1] ?? 2;
          const bz = this.fireflyBase[i * 3 + 2] ?? 0;
          posAttr.setXYZ(
            i,
            bx + Math.sin(t * 0.65 + i * 0.9) * 0.85,
            by + Math.sin(t * 1.15 + i * 1.3) * 0.42,
            bz + Math.cos(t * 0.58 + i * 1.1) * 0.85,
          );
        }
        posAttr.needsUpdate = true;
      }
    }

    // 3. Advance active event bursts
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const b = this.bursts[i];
      if (!b) continue;
      b.age += dt;
      const k = Math.min(1, b.age / b.duration);
      const easeOut = 1 - (1 - k) * (1 - k);
      const inv = 1 - k;

      if (b.ring && b.ringMat) {
        b.ring.scale.setScalar(1 + easeOut * 6.8);
        b.ringMat.opacity = inv * inv * 0.95;
      }
      if (b.outerRing && b.outerRingMat) {
        b.outerRing.scale.setScalar(1 + easeOut * 9.5);
        b.outerRingMat.opacity = inv * 0.72;
      }
      if (b.flash && b.flashMat) {
        b.flash.scale.setScalar(1.4 + easeOut * 6.2);
        b.flashMat.opacity = Math.pow(inv, 2.1) * 0.95;
      }
      if (b.sparks && b.sparkMat && b.velocities) {
        const attr = b.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let j = 0; j < attr.count; j += 1) {
          attr.setXYZ(
            j,
            attr.getX(j) + (b.velocities[j * 3] ?? 0) * dt,
            attr.getY(j) + (b.velocities[j * 3 + 1] ?? 0) * dt,
            attr.getZ(j) + (b.velocities[j * 3 + 2] ?? 0) * dt,
          );
          b.velocities[j * 3 + 1] = (b.velocities[j * 3 + 1] ?? 0) - 2.1 * dt;
        }
        attr.needsUpdate = true;
        b.sparkMat.opacity = inv * 0.95;
      }
      if (b.puffs) {
        for (const p of b.puffs) {
          p.sprite.position.x += p.vx * dt;
          p.sprite.position.y += p.vy * dt;
          p.sprite.position.z += p.vz * dt;
          p.sprite.scale.setScalar(p.baseScale * (1 + easeOut * 1.15));
          p.mat.opacity = inv * inv * 0.68;
        }
      }

      if (b.age >= b.duration) {
        if (b.ring && b.ringMat) {
          b.ring.parent?.remove(b.ring);
          b.ringMat.dispose();
        }
        if (b.outerRing && b.outerRingMat) {
          b.outerRing.parent?.remove(b.outerRing);
          b.outerRingMat.dispose();
        }
        if (b.flash && b.flashMat) {
          b.flash.parent?.remove(b.flash);
          b.flashMat.dispose();
        }
        if (b.sparks && b.sparkMat) {
          b.sparks.parent?.remove(b.sparks);
          b.sparks.geometry.dispose();
          b.sparkMat.dispose();
        }
        if (b.puffs) {
          for (const p of b.puffs) {
            p.sprite.parent?.remove(p.sprite);
            p.mat.dispose();
          }
        }
        this.bursts.splice(i, 1);
      }
    }
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    this.mistMat.dispose();
    this.fireflies.geometry.dispose();
    this.fireflyMat.dispose();
    this.burstRingGeom.dispose();
    for (const b of this.bursts) {
      b.ringMat?.dispose();
      b.outerRingMat?.dispose();
      b.flashMat?.dispose();
      b.sparks?.geometry.dispose();
      b.sparkMat?.dispose();
      if (b.puffs) {
        for (const p of b.puffs) p.mat.dispose();
      }
    }
    this.bursts.length = 0;
    for (const t of this.ownedTextures) t.dispose();
    this.ownedTextures.length = 0;
  }
}
