import * as THREE from 'three';

interface ColorKeyframe {
  t: number;
  skyZenith: number;
  skyMid: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  oceanColor: number;
  oceanRoughness: number;
  oceanMetalness: number;
  cloudColor: number;
  cloudEmissive: number;
  cloudEmissiveIntensity: number;
  exposure: number;
  starsAlpha: number;
  moonAlpha: number;
  sunAlpha: number;
  beamOpacityScale: number;
  chapelCore: number;
  chapelSheath: number;
}

const KEYFRAMES: readonly ColorKeyframe[] = [
  // 0.00 — Misty Midnight Indigo (0/5 lamps): atmospheric, moonlit & readable (never pitch black!)
  {
    t: 0.0,
    skyZenith: 0x0c172e,
    skyMid: 0x162b4f,
    skyHorizon: 0x264169,
    fogColor: 0x1d314d,
    fogDensity: 0.0148,
    hemiSky: 0x6288bf,
    hemiGround: 0x334154,
    hemiIntensity: 1.05,
    keyColor: 0xa6caf5,
    keyIntensity: 1.32,
    oceanColor: 0x102840,
    oceanRoughness: 0.25,
    oceanMetalness: 0.34,
    cloudColor: 0x3b4f6e,
    cloudEmissive: 0x1f314c,
    cloudEmissiveIntensity: 0.24,
    exposure: 1.08,
    starsAlpha: 1.0,
    moonAlpha: 1.0,
    sunAlpha: 0.0,
    beamOpacityScale: 1.0,
    chapelCore: 0xeef6ff,
    chapelSheath: 0x9ecaff,
  },
  // 0.20 — L1 Village Hearth Wakes (1/5)
  {
    t: 0.2,
    skyZenith: 0x0f1d38,
    skyMid: 0x1b335c,
    skyHorizon: 0x2f4b75,
    fogColor: 0x233856,
    fogDensity: 0.0124,
    hemiSky: 0x678ac0,
    hemiGround: 0x2d3744,
    hemiIntensity: 0.98,
    keyColor: 0xabcbf2,
    keyIntensity: 1.24,
    oceanColor: 0x13304b,
    oceanRoughness: 0.24,
    oceanMetalness: 0.3,
    cloudColor: 0x455b7a,
    cloudEmissive: 0x263956,
    cloudEmissiveIntensity: 0.26,
    exposure: 1.09,
    starsAlpha: 0.92,
    moonAlpha: 0.95,
    sunAlpha: 0.0,
    beamOpacityScale: 0.96,
    chapelCore: 0xf2f7ff,
    chapelSheath: 0xaed2ff,
  },
  // 0.40 — L2 Orchard Cleared (2/5)
  {
    t: 0.4,
    skyZenith: 0x142442,
    skyMid: 0x233e69,
    skyHorizon: 0x3b5880,
    fogColor: 0x2b4160,
    fogDensity: 0.0102,
    hemiSky: 0x7497c9,
    hemiGround: 0x35404a,
    hemiIntensity: 1.04,
    keyColor: 0xb8d1ef,
    keyIntensity: 1.32,
    oceanColor: 0x163956,
    oceanRoughness: 0.24,
    oceanMetalness: 0.27,
    cloudColor: 0x526785,
    cloudEmissive: 0x2d415d,
    cloudEmissiveIntensity: 0.28,
    exposure: 1.1,
    starsAlpha: 0.78,
    moonAlpha: 0.85,
    sunAlpha: 0.0,
    beamOpacityScale: 0.92,
    chapelCore: 0xf6f8ff,
    chapelSheath: 0xc2dafc,
  },
  // 0.60 — L3 Marsh Crossed (3/5)
  {
    t: 0.6,
    skyZenith: 0x1a2d52,
    skyMid: 0x314b78,
    skyHorizon: 0x5b5d85,
    fogColor: 0x3c4b6e,
    fogDensity: 0.0084,
    hemiSky: 0x889ec9,
    hemiGround: 0x424a4c,
    hemiIntensity: 1.08,
    keyColor: 0xc9d0e8,
    keyIntensity: 1.4,
    oceanColor: 0x1a4463,
    oceanRoughness: 0.24,
    oceanMetalness: 0.24,
    cloudColor: 0x6b6f8f,
    cloudEmissive: 0x404463,
    cloudEmissiveIntensity: 0.3,
    exposure: 1.1,
    starsAlpha: 0.55,
    moonAlpha: 0.65,
    sunAlpha: 0.08,
    beamOpacityScale: 0.86,
    chapelCore: 0xfff8ea,
    chapelSheath: 0xd9d2f5,
  },
  // 0.80 — L4 Pre-Dawn Twilight Rose (4/5)
  {
    t: 0.8,
    skyZenith: 0x21365f,
    skyMid: 0x4f5682,
    skyHorizon: 0xc77d72,
    fogColor: 0x7a6573,
    fogDensity: 0.0066,
    hemiSky: 0xb1a4c4,
    hemiGround: 0x585348,
    hemiIntensity: 1.14,
    keyColor: 0xe8c4b5,
    keyIntensity: 1.62,
    oceanColor: 0x235270,
    oceanRoughness: 0.23,
    oceanMetalness: 0.21,
    cloudColor: 0xc4958e,
    cloudEmissive: 0x7c575c,
    cloudEmissiveIntensity: 0.34,
    exposure: 1.09,
    starsAlpha: 0.22,
    moonAlpha: 0.32,
    sunAlpha: 0.38,
    beamOpacityScale: 0.72,
    chapelCore: 0xfff2dc,
    chapelSheath: 0xf5c493,
  },
  // 0.90 — L5 Beacon Lit / Apricot First Light (5/5 before Sunrise finishes)
  {
    t: 0.9,
    skyZenith: 0x34649c,
    skyMid: 0x7e96bd,
    skyHorizon: 0xf0a66e,
    fogColor: 0xbd9d91,
    fogDensity: 0.0046,
    hemiSky: 0xc9cce0,
    hemiGround: 0x706c52,
    hemiIntensity: 1.22,
    keyColor: 0xffd5a1,
    keyIntensity: 1.92,
    oceanColor: 0x276a89,
    oceanRoughness: 0.23,
    oceanMetalness: 0.19,
    cloudColor: 0xebd0be,
    cloudEmissive: 0xb88b76,
    cloudEmissiveIntensity: 0.38,
    exposure: 1.08,
    starsAlpha: 0.0,
    moonAlpha: 0.08,
    sunAlpha: 0.78,
    beamOpacityScale: 0.55,
    chapelCore: 0xfff4cf,
    chapelSheath: 0xffcb78,
  },
  // 1.00 — Golden Sunrise Complete (Morning of Sagar Deep!)
  {
    t: 1.0,
    skyZenith: 0x4f93d0,
    skyMid: 0x89c2e6,
    skyHorizon: 0xfae1b8,
    fogColor: 0xdbe9f0,
    fogDensity: 0.0024,
    hemiSky: 0xcde7ff,
    hemiGround: 0x8a8c59,
    hemiIntensity: 1.3,
    keyColor: 0xffe4b5,
    keyIntensity: 2.22,
    oceanColor: 0x297f9f,
    oceanRoughness: 0.22,
    oceanMetalness: 0.16,
    cloudColor: 0xfff7ec,
    cloudEmissive: 0xf2dfd0,
    cloudEmissiveIntensity: 0.42,
    exposure: 1.06,
    starsAlpha: 0.0,
    moonAlpha: 0.0,
    sunAlpha: 1.0,
    beamOpacityScale: 0.28,
    chapelCore: 0xfff6d4,
    chapelSheath: 0xffcc6e,
  },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface AtmosphereSceneRefs {
  scene: THREE.Scene;
  hemi: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  fog: THREE.FogExp2;
  oceanMat: THREE.MeshStandardMaterial | null;
  cloudMat: THREE.MeshStandardMaterial | null;
  barrierFogMat?: THREE.MeshBasicMaterial | null;
}

export interface AtmosphereStateInfo {
  progress: number;
  beamOpacityScale: number;
  chapelCoreHex: number;
  chapelSheathHex: number;
  windowGlowLevel: number;
}

/**
 * Controls the continuous night-to-sunrise sky dome shader, moon/sun arcs,
 * fog density, lighting colors, ocean/cloud tinting, and glowing village windows.
 */
export class AtmosphereController {
  readonly skyDome: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly skyGeom: THREE.BufferGeometry;
  private readonly uniforms: {
    uTime: { value: number };
    uMoonDir: { value: THREE.Vector3 };
    uSunDir: { value: THREE.Vector3 };
    uZenithColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uMoonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uStarsAlpha: { value: number };
    uMoonAlpha: { value: number };
    uSunAlpha: { value: number };
  };
  private readonly refs: AtmosphereSceneRefs;

  private readonly tmpA = new THREE.Color();
  private readonly tmpB = new THREE.Color();
  private readonly outColor = new THREE.Color();
  private readonly moonDir = new THREE.Vector3(0.22, 0.74, -0.63).normalize();
  private readonly sunDir = new THREE.Vector3(0.88, 0.18, -0.44).normalize();

  private readonly windowGlowMats: THREE.MeshStandardMaterial[] = [];
  private readonly porchLightMats: THREE.MeshStandardMaterial[] = [];
  private readonly pathLanternMats: THREE.MeshStandardMaterial[] = [];
  private readonly harborShipLanternMats: THREE.MeshStandardMaterial[] = [];

  private currentProgress = 0;
  private targetProgress = 0;
  private overrideProgress: number | null = null;
  private lampsLitCount = 0;
  private elapsed = 0;
  private lastBeamOpacityScale = 1.0;
  private lastChapelCore = 0xeef6ff;
  private lastChapelSheath = 0x9ecaff;
  private lastWindowGlow = 0;

  constructor(refs: AtmosphereSceneRefs) {
    this.refs = refs;

    this.uniforms = {
      uTime: { value: 0 },
      uMoonDir: { value: this.moonDir.clone() },
      uSunDir: { value: this.sunDir.clone() },
      uZenithColor: { value: new THREE.Color(0x0c172e) },
      uMidColor: { value: new THREE.Color(0x162b4f) },
      uHorizonColor: { value: new THREE.Color(0x264169) },
      uMoonColor: { value: new THREE.Color(0xeef5ff) },
      uSunColor: { value: new THREE.Color(0xffdfa3) },
      uStarsAlpha: { value: 1.0 },
      uMoonAlpha: { value: 1.0 },
      uSunAlpha: { value: 0.0 },
    };

    this.skyGeom = new THREE.SphereGeometry(290, 36, 22);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.uniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uMoonDir;
        uniform vec3 uSunDir;
        uniform vec3 uZenithColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uMoonColor;
        uniform vec3 uSunColor;
        uniform float uStarsAlpha;
        uniform float uMoonAlpha;
        uniform float uSunAlpha;
        varying vec3 vWorldDir;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uZenithColor, smoothstep(0.24, 0.85, h));

          // Crisp pinpoint twinkling starfield (smooth circular dots inside jittered cells!)
          if (uStarsAlpha > 0.01 && dir.y > 0.03) {
            float scale = 88.0;
            vec3 scaled = dir * scale;
            vec3 cell = floor(scaled);
            vec3 f = fract(scaled) - 0.5;
            float seed = hash31(cell);
            if (seed > 0.94) {
              vec3 jitter = (vec3(
                hash31(cell + vec3(1.7, 3.1, 5.3)),
                hash31(cell + vec3(4.2, 1.3, 2.9)),
                hash31(cell + vec3(7.1, 2.7, 6.4))
              ) - 0.5) * 0.55;
              float dist = length(f - jitter);
              float radius = mix(0.045, 0.11, smoothstep(0.94, 0.998, seed));
              float dotShape = smoothstep(radius, radius * 0.18, dist);
              float twinkle = 0.62 + 0.38 * sin(uTime * 2.1 + seed * 95.0);
              float starMask = smoothstep(0.04, 0.28, dir.y) * uStarsAlpha;
              vec3 starTint = mix(vec3(0.82, 0.91, 1.0), vec3(1.0, 0.92, 0.78), fract(seed * 47.0));
              col += starTint * dotShape * twinkle * starMask * 1.1;
            }
          }

          // Moon disc & soft silver coastal halo framed behind the island (uMoonDir is pre-normalized on CPU)
          if (uMoonAlpha > 0.01) {
            float mDot = max(dot(dir, uMoonDir), 0.0);
            float mHalo = pow(mDot, 10.0) * 0.22 + pow(mDot, 56.0) * 0.36;
            float mDisc = smoothstep(0.9974, 0.9988, mDot);
            col += uMoonColor * (mHalo + mDisc * 1.05) * uMoonAlpha;
          }

          // Rising golden sun orb & warm horizon bloom (uSunDir is pre-normalized on CPU)
          if (uSunAlpha > 0.01) {
            float sDot = max(dot(dir, uSunDir), 0.0);
            float sGlow = pow(sDot, 8.0) * 0.30 + pow(sDot, 48.0) * 0.42;
            float sDisc = smoothstep(0.9962, 0.9984, sDot);
            col += uSunColor * (sGlow + sDisc * 1.15) * uSunAlpha;
          }

          if (dir.y < 0.0) {
            col = mix(uHorizonColor, uHorizonColor * 0.68, clamp(-dir.y * 3.0, 0.0, 1.0));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyDome = new THREE.Mesh(this.skyGeom, this.skyMat);
    this.skyDome.name = 'DynamicSkyDome';
    this.skyDome.frustumCulled = false;

    this.applyAtProgress(0);
  }

  registerDynamicMaterials(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        if (m.name.includes('WindowGlow')) {
          if (!this.windowGlowMats.includes(m)) {
            m.emissive.setHex(0xffb14a);
            this.windowGlowMats.push(m);
          }
        } else if (m.name.includes('HarborShip_Lantern')) {
          if (!this.harborShipLanternMats.includes(m)) {
            m.emissive.setHex(0xffbe63);
            this.harborShipLanternMats.push(m);
          }
        } else if (
          (m.name.includes('BLD_BAKERY_Emissive') ||
            m.name.includes('BLD_ORCHARD_SHED_Emissive') ||
            m.name.includes('BLD_KEEPER_COTTAGE_Emissive')) &&
          !this.porchLightMats.includes(m)
        ) {
          m.emissive.setHex(0xffb85c);
          this.porchLightMats.push(m);
        }
      }
    });
  }

  registerPathLanternMaterials(mats: THREE.MeshStandardMaterial[]): void {
    for (const m of mats) {
      if (!this.pathLanternMats.includes(m)) {
        m.emissive.setHex(0xffb855);
        this.pathLanternMats.push(m);
      }
    }
  }

  /**
   * Maps lit Great Lamps (`0..5`) to story atmosphere progress:
   *  - 0..4 lamps -> 0.0, 0.2, 0.4, 0.6, 0.8 (pre-dawn twilight rose)
   *  - 5 lamps    -> 0.90 (first light; final 1.00 reserved for post-ascension Sunrise finale!)
   */
  setLampProgress(litCount: number, instant = false): void {
    this.lampsLitCount = Math.max(0, Math.min(5, Math.round(litCount)));
    if (this.overrideProgress !== null) return;
    this.targetProgress = this.lampsLitCount >= 5 ? 0.9 : this.lampsLitCount * 0.2;
    if (instant) {
      this.currentProgress = this.targetProgress;
      this.applyAtProgress(this.currentProgress);
    }
  }

  /** Overrides atmosphere progress directly (Debug Panel slider or Phase 5 Sunrise finale). */
  setOverride(progress: number | null, instant = false): void {
    this.overrideProgress = progress === null ? null : clamp01(progress);
    this.targetProgress =
      this.overrideProgress ?? (this.lampsLitCount >= 5 ? 0.9 : this.lampsLitCount * 0.2);
    if (instant) {
      this.currentProgress = this.targetProgress;
      this.applyAtProgress(this.currentProgress);
    }
  }

  get progress(): number {
    return this.currentProgress;
  }

  get overrideValue(): number | null {
    return this.overrideProgress;
  }

  getStateInfo(): AtmosphereStateInfo {
    return {
      progress: this.currentProgress,
      beamOpacityScale: this.lastBeamOpacityScale,
      chapelCoreHex: this.lastChapelCore,
      chapelSheathHex: this.lastChapelSheath,
      windowGlowLevel: this.lastWindowGlow,
    };
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.uniforms.uTime.value = this.elapsed;

    const diff = this.targetProgress - this.currentProgress;
    if (Math.abs(diff) > 0.0005) {
      this.currentProgress += diff * Math.min(1, dt * 1.15);
      this.applyAtProgress(this.currentProgress);
    } else if (this.windowGlowMats.length > 0 || this.pathLanternMats.length > 0) {
      // Gentle living candle flicker on lit cottage windows & path lanterns
      this.updateEmissives(this.currentProgress);
    }
  }

  dispose(): void {
    this.skyDome.parent?.remove(this.skyDome);
    this.skyGeom.dispose();
    this.skyMat.dispose();
    this.windowGlowMats.length = 0;
    this.porchLightMats.length = 0;
    this.pathLanternMats.length = 0;
    this.harborShipLanternMats.length = 0;
  }

  private lerpHex(hexA: number, hexB: number, t: number, target?: THREE.Color): THREE.Color {
    this.tmpA.setHex(hexA);
    this.tmpB.setHex(hexB);
    const dest = target ?? this.outColor;
    return dest.copy(this.tmpA).lerp(this.tmpB, t);
  }

  private applyAtProgress(pRaw: number): void {
    const p = clamp01(pRaw);
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[KEYFRAMES.length - 1];
    for (let i = 0; i < KEYFRAMES.length - 1; i += 1) {
      const a = KEYFRAMES[i];
      const b = KEYFRAMES[i + 1];
      if (a && b && p >= a.t && p <= b.t) {
        k0 = a;
        k1 = b;
        break;
      }
    }
    if (!k0 || !k1) return;
    const span = Math.max(1e-5, k1.t - k0.t);
    const t = clamp01((p - k0.t) / span);

    // Sky gradient uniforms + scene background
    const zCol = this.lerpHex(k0.skyZenith, k1.skyZenith, t, this.uniforms.uZenithColor.value);
    this.lerpHex(k0.skyMid, k1.skyMid, t, this.uniforms.uMidColor.value);
    this.lerpHex(k0.skyHorizon, k1.skyHorizon, t, this.uniforms.uHorizonColor.value);
    if (this.refs.scene.background instanceof THREE.Color) {
      this.refs.scene.background.copy(zCol);
    }

    // Stars, Moon, and Rising Sun orb elevation
    this.uniforms.uStarsAlpha.value = lerp(k0.starsAlpha, k1.starsAlpha, t);
    this.uniforms.uMoonAlpha.value = lerp(k0.moonAlpha, k1.moonAlpha, t);
    this.uniforms.uSunAlpha.value = lerp(k0.sunAlpha, k1.sunAlpha, t);

    const sunT = clamp01((p - 0.55) / 0.45);
    this.sunDir
      .set(lerp(0.92, 0.78, sunT), lerp(-0.04, 0.36, sunT), lerp(-0.34, -0.22, sunT))
      .normalize();
    this.uniforms.uSunDir.value.copy(this.sunDir);

    // Fog dissipation: misty midnight indigo -> crystal golden morning
    this.lerpHex(k0.fogColor, k1.fogColor, t, this.refs.fog.color);
    this.refs.fog.density = lerp(k0.fogDensity, k1.fogDensity, t);

    // Key light (Moonlight from readable front-right-up -> golden low eastern sunrise)
    this.lerpHex(k0.hemiSky, k1.hemiSky, t, this.refs.hemi.color);
    this.lerpHex(k0.hemiGround, k1.hemiGround, t, this.refs.hemi.groundColor);
    this.refs.hemi.intensity = lerp(k0.hemiIntensity, k1.hemiIntensity, t);

    this.lerpHex(k0.keyColor, k1.keyColor, t, this.refs.keyLight.color);
    this.refs.keyLight.intensity = lerp(k0.keyIntensity, k1.keyIntensity, t);
    const keyArc = clamp01((p - 0.7) / 0.3);
    this.refs.keyLight.position.set(
      lerp(32, 62, keyArc),
      lerp(46, 36, keyArc),
      lerp(34, 24, keyArc),
    );

    // Ocean & cloud mood tinting
    if (this.refs.oceanMat) {
      this.lerpHex(k0.oceanColor, k1.oceanColor, t, this.refs.oceanMat.color);
      this.refs.oceanMat.roughness = lerp(k0.oceanRoughness, k1.oceanRoughness, t);
      this.refs.oceanMat.metalness = lerp(k0.oceanMetalness, k1.oceanMetalness, t);
    }
    if (this.refs.cloudMat) {
      this.lerpHex(k0.cloudColor, k1.cloudColor, t, this.refs.cloudMat.color);
      this.lerpHex(k0.cloudEmissive, k1.cloudEmissive, t, this.refs.cloudMat.emissive);
      this.refs.cloudMat.emissiveIntensity = lerp(
        k0.cloudEmissiveIntensity,
        k1.cloudEmissiveIntensity,
        t,
      );
    }
    if (this.refs.barrierFogMat) {
      // Tint unlit barrier mist curtains to match scene fog (prevents bright white slabs at night!)
      this.refs.barrierFogMat.color
        .copy(this.refs.fog.color)
        .lerp(this.tmpB.setHex(0xadc6dc), 0.32);
      this.refs.barrierFogMat.opacity = lerp(0.56, 0.62, p);
    }

    this.lastBeamOpacityScale = lerp(k0.beamOpacityScale, k1.beamOpacityScale, t);
    this.lastChapelCore = this.lerpHex(k0.chapelCore, k1.chapelCore, t).getHex();
    this.lastChapelSheath = this.lerpHex(k0.chapelSheath, k1.chapelSheath, t).getHex();

    this.updateEmissives(p);
  }

  private updateEmissives(p: number): void {
    const flicker =
      0.93 + Math.sin(this.elapsed * 3.1) * 0.04 + Math.cos(this.elapsed * 5.7) * 0.03;
    const isVillageWarm = this.lampsLitCount >= 1 || p >= 0.18;
    const morningDim = 1.0 - clamp01((p - 0.85) / 0.15) * 0.78;
    const winLevel = isVillageWarm ? 1.55 * morningDim * flicker : 0.06;
    this.lastWindowGlow = winLevel;

    for (const m of this.windowGlowMats) {
      m.emissiveIntensity = winLevel;
    }
    const porchIntensity = (isVillageWarm ? 1.6 : 0.45) * Math.max(0.25, morningDim) * flicker;
    for (const m of this.porchLightMats) {
      m.emissiveIntensity = porchIntensity;
    }
    // Path lanterns always cast a warm guiding amber glow through the night fog
    const pathGlow = (0.32 + (1 - clamp01((p - 0.82) / 0.18)) * 1.15) * flicker;
    for (const m of this.pathLanternMats) {
      m.emissiveIntensity = pathGlow;
    }
    // Lost offshore ship's lanterns glow steadily in the mist
    const shipGlow = (0.45 + (1 - clamp01((p - 0.85) / 0.15)) * 1.45) * flicker;
    for (const m of this.harborShipLanternMats) {
      m.emissiveIntensity = shipGlow;
    }
  }
}
