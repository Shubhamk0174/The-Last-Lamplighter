import * as THREE from 'three';
import type { GameConfig } from '../config/gameConfig';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { createGridTexture, createSignTexture } from './gridTexture';

interface BoxSpec {
  width: number;
  height: number;
  depth: number;
  x: number;
  y: number;
  z: number;
  material: THREE.Material;
  castShadow?: boolean;
  receiveShadow?: boolean;
  name?: string;
}

/**
 * Builds the Phase 1 greybox movement test course:
 * - 1 m gridded flat deck with an open respawn pit
 * - Ramps at 20°, 35°, 45°, and 60° (exact right-triangle wedges)
 * - Stairs with 0.15 m and 0.30 m steps
 * - 0.50 m ledge (requires jump)
 * - Gaps (1.0 m, 1.6 m, 2.2 m)
 * - Narrow path (0.60 m wide)
 * - Low tunnel (1.85 m ceiling, 3.0 m wide)
 * - Tight corners (1.30 m corridor zigzag)
 * - Clear signage, soft directional shadow, hemisphere fill, and light fog
 */
export class TestCourse {
  private readonly group = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly lights: THREE.Light[] = [];

  constructor(scene: THREE.Scene, physics: PhysicsWorld, config: GameConfig) {
    this.group.name = 'TestCourse';
    scene.add(this.group);

    this.setupAtmosphereAndLights(scene, config);

    const floorMat = (w: number, d: number, hex = '#a2aaaf'): THREE.MeshStandardMaterial => {
      const tex = createGridTexture(hex, '#556068', '#8c959b', w, d);
      this.textures.push(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.9,
        metalness: 0.0,
      });
      this.materials.push(mat);
      return mat;
    };

    const solidMat = (hex: number, roughness = 0.85): THREE.MeshStandardMaterial => {
      const mat = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.02 });
      this.materials.push(mat);
      return mat;
    };

    const rampWalkableMat = solidMat(0x6fa18b);
    const rampLimitMat = solidMat(0xd6a656);
    const rampSteepMat = solidMat(0xc96453);
    const stairMat = solidMat(0x7c97b0);
    const ledgeMat = solidMat(0x9b86b5);
    const wallMat = solidMat(0x7a838a);
    const hazardMat = solidMat(0xcf6a4f);
    const platformMat = solidMat(0x88a68e);
    const darkPostMat = solidMat(0x3a434a, 0.7);

    // -------------------------------------------------------------------------
    // 1. Main ground deck with 1 m grid & an 8 m × 8 m open respawn pit
    //    Pit opening spans x ∈ [6, 14], z ∈ [4, 12]
    // -------------------------------------------------------------------------
    const slabH = 1.0;
    const slabY = -slabH * 0.5;
    // North deck: x ∈ [-22, 22], z ∈ [-26, 4]
    this.addBox(physics, {
      width: 44,
      height: slabH,
      depth: 30,
      x: 0,
      y: slabY,
      z: -11,
      material: floorMat(44, 30),
      castShadow: false,
      receiveShadow: true,
      name: 'GroundNorth',
    });
    // South-West deck: x ∈ [-22, 6], z ∈ [4, 14]
    this.addBox(physics, {
      width: 28,
      height: slabH,
      depth: 10,
      x: -8,
      y: slabY,
      z: 9,
      material: floorMat(28, 10),
      castShadow: false,
      receiveShadow: true,
      name: 'GroundSouthWest',
    });
    // South-East deck: x ∈ [14, 22], z ∈ [4, 14]
    this.addBox(physics, {
      width: 8,
      height: slabH,
      depth: 10,
      x: 18,
      y: slabY,
      z: 9,
      material: floorMat(8, 10),
      castShadow: false,
      receiveShadow: true,
      name: 'GroundSouthEast',
    });
    // South rim closing the pit: x ∈ [6, 14], z ∈ [12, 14]
    this.addBox(physics, {
      width: 8,
      height: slabH,
      depth: 2,
      x: 10,
      y: slabY,
      z: 13,
      material: floorMat(8, 2),
      castShadow: false,
      receiveShadow: true,
      name: 'GroundPitRimSouth',
    });

    // Visual-only hazard framing flush at ground level around the pit opening.
    this.addVisualStrip(8.4, 0.25, 10, 0.015, 3.88, hazardMat);
    this.addVisualStrip(8.4, 0.25, 10, 0.015, 12.12, hazardMat);
    this.addVisualStrip(0.25, 8.4, 5.88, 0.015, 8, hazardMat);
    this.addVisualStrip(0.25, 8.4, 14.12, 0.015, 8, hazardMat);
    this.addSign('RESPAWN PIT', 'Drop < -8m', 10, 3.2, 0, darkPostMat);

    // Subtle spawn pad marker at (0, 0, 0).
    const spawnPadGeom = new THREE.CylinderGeometry(0.9, 0.95, 0.03, 24);
    this.geometries.push(spawnPadGeom);
    const spawnPadMat = solidMat(0xe6b566, 0.7);
    const spawnPad = new THREE.Mesh(spawnPadGeom, spawnPadMat);
    spawnPad.position.set(0, 0.015, 0);
    spawnPad.receiveShadow = true;
    this.group.add(spawnPad);

    // -------------------------------------------------------------------------
    // 2. Ramps: 20°, 35°, 45°, and 60°
    // -------------------------------------------------------------------------
    const rampConfigs = [
      { deg: 20, x: -16, run: 4.5, width: 3.0, mat: rampWalkableMat, note: 'Walkable' },
      { deg: 35, x: -11.5, run: 4.0, width: 3.0, mat: rampWalkableMat, note: 'Walkable' },
      { deg: 45, x: -7.0, run: 3.5, width: 3.0, mat: rampLimitMat, note: 'Max Climb' },
      { deg: 60, x: -2.5, run: 2.2, width: 3.0, mat: rampSteepMat, note: 'Slide!' },
    ];
    const rampStartZ = -4.5;

    for (const rc of rampConfigs) {
      const rise = rc.run * Math.tan((rc.deg * Math.PI) / 180);
      this.addRampWedge(physics, rc.x, rampStartZ, rc.width, rc.run, rise, rc.mat, `Ramp${rc.deg}`);
      if (rc.deg <= 45) {
        // Add flat landing deck at top of walkable ramps to inspect downhill snap-to-ground.
        this.addBox(physics, {
          width: rc.width,
          height: rise,
          depth: 2.2,
          x: rc.x,
          y: rise * 0.5,
          z: rampStartZ - rc.run - 1.1,
          material: rc.mat,
          name: `RampLanding${rc.deg}`,
        });
      }
      this.addSign(
        `RAMP ${rc.deg}°`,
        rc.note,
        rc.x - rc.width * 0.5 + 0.1,
        rampStartZ + 0.65,
        0,
        darkPostMat,
      );
    }

    // -------------------------------------------------------------------------
    // 3. Stairs: 0.15 m and 0.30 m steps
    // -------------------------------------------------------------------------
    this.addStaircase(physics, 3.5, -4.5, 3.0, 0.15, 0.45, 10, stairMat, 'Stairs015');
    this.addSign('STAIRS 0.15m', '10 steps', 2.0, -3.85, 0, darkPostMat);

    this.addStaircase(physics, 8.5, -4.5, 3.0, 0.3, 0.55, 6, stairMat, 'Stairs030');
    this.addSign('STAIRS 0.30m', 'Max autostep', 7.0, -3.85, 0, darkPostMat);

    // -------------------------------------------------------------------------
    // 4. 0.50 m Ledge (too tall to autostep; requires jump)
    // -------------------------------------------------------------------------
    this.addBox(physics, {
      width: 3.2,
      height: 0.5,
      depth: 3.0,
      x: 14.0,
      y: 0.25,
      z: -6.0,
      material: ledgeMat,
      name: 'Ledge050',
    });
    this.addSign('LEDGE 0.50m', 'Jump required', 12.5, -3.85, 0, darkPostMat);

    // -------------------------------------------------------------------------
    // 5. Gaps (1.0 m, 1.6 m, 2.2 m) on elevated stepping blocks (top y = 0.9 m)
    // -------------------------------------------------------------------------
    const gapY = 0.9;
    const gapZ = 8.0;
    const gapDepth = 2.6;
    const blockLen = 2.4;
    // Entry steps on the right side (going left toward -X).
    this.addBox(physics, {
      width: 0.8,
      height: 0.3,
      depth: gapDepth,
      x: 1.6,
      y: 0.15,
      z: gapZ,
      material: platformMat,
      name: 'GapStep1',
    });
    this.addBox(physics, {
      width: 0.8,
      height: 0.6,
      depth: gapDepth,
      x: 0.8,
      y: 0.3,
      z: gapZ,
      material: platformMat,
      name: 'GapStep2',
    });

    // Block 0 (start), gap 1.0, Block 1, gap 1.6, Block 2, gap 2.2, Block 3.
    const blockCenters: { x: number; gapAfter?: number }[] = [
      { x: -0.8, gapAfter: 1.0 },
      { x: -4.2, gapAfter: 1.6 },
      { x: -8.2, gapAfter: 2.2 },
      { x: -12.8 },
    ];
    blockCenters.forEach((b, idx) => {
      this.addBox(physics, {
        width: blockLen,
        height: gapY,
        depth: gapDepth,
        x: b.x,
        y: gapY * 0.5,
        z: gapZ,
        material: platformMat,
        name: `GapBlock${idx}`,
      });
      if (b.gapAfter !== undefined) {
        this.addSign(
          `GAP ${b.gapAfter.toFixed(1)}m`,
          'Jump',
          b.x - blockLen * 0.5 - b.gapAfter * 0.5,
          gapZ - 1.9,
          Math.PI,
          darkPostMat,
        );
      }
    });

    // -------------------------------------------------------------------------
    // 6. Narrow Path (0.60 m wide elevated beam)
    // -------------------------------------------------------------------------
    const npX = 18.0;
    const npH = 0.6;
    this.addBox(physics, {
      width: 0.6,
      height: npH,
      depth: 8.0,
      x: npX,
      y: npH * 0.5,
      z: -16.0,
      material: rampLimitMat,
      name: 'NarrowPathBeam',
    });
    // Entry steps on both ends so Mira can walk straight onto it.
    this.addBox(physics, {
      width: 1.2,
      height: 0.3,
      depth: 0.6,
      x: npX,
      y: 0.15,
      z: -11.7,
      material: rampLimitMat,
      name: 'NarrowStepSouth',
    });
    this.addBox(physics, {
      width: 1.2,
      height: 0.3,
      depth: 0.6,
      x: npX,
      y: 0.15,
      z: -20.3,
      material: rampLimitMat,
      name: 'NarrowStepNorth',
    });
    this.addSign('NARROW PATH', 'Width 0.60m', npX - 1.4, -10.9, 0, darkPostMat);

    // -------------------------------------------------------------------------
    // 7. Tunnel (low ceiling 1.85 m, open ends along X for camera + head test)
    // -------------------------------------------------------------------------
    const tunX = -12.0;
    const tunZ = -18.5;
    const tunLen = 7.0;
    const tunInnerW = 3.0;
    const tunWallT = 0.4;
    const tunH = 1.85;
    const tunRoofT = 0.35;

    this.addBox(physics, {
      width: tunLen,
      height: tunH,
      depth: tunWallT,
      x: tunX,
      y: tunH * 0.5,
      z: tunZ - tunInnerW * 0.5 - tunWallT * 0.5,
      material: wallMat,
      name: 'TunnelWallNorth',
    });
    this.addBox(physics, {
      width: tunLen,
      height: tunH,
      depth: tunWallT,
      x: tunX,
      y: tunH * 0.5,
      z: tunZ + tunInnerW * 0.5 + tunWallT * 0.5,
      material: wallMat,
      name: 'TunnelWallSouth',
    });
    this.addBox(physics, {
      width: tunLen,
      height: tunRoofT,
      depth: tunInnerW + tunWallT * 2,
      x: tunX,
      y: tunH + tunRoofT * 0.5,
      z: tunZ,
      material: wallMat,
      name: 'TunnelRoof',
    });
    this.addSign(
      'TUNNEL',
      'H=1.85m W=3.0m',
      tunX + tunLen * 0.5 + 0.8,
      tunZ,
      Math.PI * 0.5,
      darkPostMat,
    );

    // -------------------------------------------------------------------------
    // 8. Tight Corners (zigzag corridor for camera clipping & wall sliding)
    // -------------------------------------------------------------------------
    const tcWallH = 2.4;
    const tcWallT = 0.35;
    const tcX = 4.0;
    const tcZ = -18.5;
    // Outer corridor frame
    this.addBox(physics, {
      width: 9.0,
      height: tcWallH,
      depth: tcWallT,
      x: tcX,
      y: tcWallH * 0.5,
      z: tcZ - 3.0,
      material: wallMat,
      name: 'CornerOuterNorth',
    });
    this.addBox(physics, {
      width: 9.0,
      height: tcWallH,
      depth: tcWallT,
      x: tcX,
      y: tcWallH * 0.5,
      z: tcZ + 3.0,
      material: wallMat,
      name: 'CornerOuterSouth',
    });
    // Interior staggered baffles leaving ~1.3–1.6 m tight turns.
    this.addBox(physics, {
      width: tcWallT,
      height: tcWallH,
      depth: 4.3,
      x: tcX - 2.3,
      y: tcWallH * 0.5,
      z: tcZ - 0.85,
      material: wallMat,
      name: 'CornerBaffle1',
    });
    this.addBox(physics, {
      width: tcWallT,
      height: tcWallH,
      depth: 4.3,
      x: tcX,
      y: tcWallH * 0.5,
      z: tcZ + 0.85,
      material: wallMat,
      name: 'CornerBaffle2',
    });
    this.addBox(physics, {
      width: tcWallT,
      height: tcWallH,
      depth: 4.3,
      x: tcX + 2.3,
      y: tcWallH * 0.5,
      z: tcZ - 0.85,
      material: wallMat,
      name: 'CornerBaffle3',
    });
    this.addSign('TIGHT CORNERS', 'Zigzag 1.3m', tcX, tcZ + 4.3, 0, darkPostMat);
  }

  private setupAtmosphereAndLights(scene: THREE.Scene, config: GameConfig): void {
    const r = config.renderer;
    scene.background = new THREE.Color(r.skyColor);
    scene.fog = new THREE.Fog(r.skyColor, r.fogNear, r.fogFar);

    const hemi = new THREE.HemisphereLight(r.hemiSkyColor, r.hemiGroundColor, r.hemiIntensity);
    hemi.position.set(0, 30, 0);
    scene.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(r.sunColor, r.sunIntensity);
    sun.position.set(18, 28, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(r.shadowMapSize, r.shadowMapSize);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 90;
    const d = 28;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.radius = 2.5;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    scene.add(sun);
    this.lights.push(sun);
  }

  private addBox(physics: PhysicsWorld, spec: BoxSpec): void {
    const geom = new THREE.BoxGeometry(spec.width, spec.height, spec.depth);
    this.geometries.push(geom);
    const mesh = new THREE.Mesh(geom, spec.material);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.castShadow = spec.castShadow ?? true;
    mesh.receiveShadow = spec.receiveShadow ?? true;
    if (spec.name) mesh.name = spec.name;
    this.group.add(mesh);

    physics.createStaticBox({
      halfExtents: {
        x: spec.width * 0.5,
        y: spec.height * 0.5,
        z: spec.depth * 0.5,
      },
      position: { x: spec.x, y: spec.y, z: spec.z },
    });
  }

  private addVisualStrip(
    width: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
  ): void {
    const geom = new THREE.BoxGeometry(width, 0.03, depth);
    this.geometries.push(geom);
    const mesh = new THREE.Mesh(geom, material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /**
   * Builds a solid right-triangle ramp wedge starting flush at y = 0 at zStart
   * and climbing toward -Z over `run` meters to height `rise`.
   */
  private addRampWedge(
    physics: PhysicsWorld,
    centerX: number,
    zStart: number,
    width: number,
    run: number,
    rise: number,
    material: THREE.Material,
    name: string,
  ): void {
    const xL = centerX - width * 0.5;
    const xR = centerX + width * 0.5;
    const z0 = zStart;
    const z1 = zStart - run;

    // 6 unique vertices of the triangular prism.
    const vertices = new Float32Array([
      // 0: bottom front left
      xL,
      0,
      z0,
      // 1: bottom front right
      xR,
      0,
      z0,
      // 2: bottom back right
      xR,
      0,
      z1,
      // 3: bottom back left
      xL,
      0,
      z1,
      // 4: top back right
      xR,
      rise,
      z1,
      // 5: top back left
      xL,
      rise,
      z1,
    ]);

    // Counter-clockwise outward triangles.
    const indices = new Uint32Array([
      // Sloped top face (+Y/+Z normal)
      0, 1, 4, 0, 4, 5,
      // Back vertical face (-Z normal)
      2, 3, 5, 2, 5, 4,
      // Bottom face (-Y normal)
      0, 3, 2, 0, 2, 1,
      // Left side (-X normal)
      0, 5, 3,
      // Right side (+X normal)
      1, 2, 4,
    ]);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geom.setIndex(new THREE.BufferAttribute(indices, 1));
    const visualGeom = geom.toNonIndexed();
    visualGeom.computeVertexNormals();
    geom.dispose();
    this.geometries.push(visualGeom);

    const mesh = new THREE.Mesh(visualGeom, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = name;
    this.group.add(mesh);

    physics.createStaticTrimesh(vertices, indices);
  }

  private addStaircase(
    physics: PhysicsWorld,
    centerX: number,
    zStart: number,
    width: number,
    stepHeight: number,
    stepDepth: number,
    stepCount: number,
    material: THREE.Material,
    name: string,
  ): void {
    for (let i = 0; i < stepCount; i += 1) {
      const h = (i + 1) * stepHeight;
      const zCenter = zStart - i * stepDepth - stepDepth * 0.5;
      this.addBox(physics, {
        width,
        height: h,
        depth: stepDepth,
        x: centerX,
        y: h * 0.5,
        z: zCenter,
        material,
        name: `${name}_Step${i + 1}`,
      });
    }
    const topH = stepCount * stepHeight;
    const landingDepth = 2.2;
    this.addBox(physics, {
      width,
      height: topH,
      depth: landingDepth,
      x: centerX,
      y: topH * 0.5,
      z: zStart - stepCount * stepDepth - landingDepth * 0.5,
      material,
      name: `${name}_Landing`,
    });
  }

  private addSign(
    title: string,
    subtitle: string,
    x: number,
    z: number,
    rotY: number,
    postMat: THREE.Material,
  ): void {
    const signGroup = new THREE.Group();
    signGroup.position.set(x, 0, z);
    signGroup.rotation.y = rotY;

    const postGeom = new THREE.BoxGeometry(0.07, 0.56, 0.06);
    this.geometries.push(postGeom);
    const post = new THREE.Mesh(postGeom, postMat);
    post.position.set(0, 0.28, 0);
    post.castShadow = true;
    signGroup.add(post);

    const tex = createSignTexture(title, subtitle);
    this.textures.push(tex);
    const boardGeom = new THREE.BoxGeometry(1.45, 0.45, 0.05);
    this.geometries.push(boardGeom);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    this.materials.push(faceMat);

    // Double-sided readable signage seated cleanly on top of the post.
    const board = new THREE.Mesh(boardGeom, [postMat, postMat, postMat, postMat, faceMat, faceMat]);
    board.position.set(0, 0.78, 0);
    board.castShadow = true;
    signGroup.add(board);

    this.group.add(signGroup);
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    for (const light of this.lights) {
      light.parent?.remove(light);
    }
    for (const geom of this.geometries) {
      geom.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    for (const tex of this.textures) {
      tex.dispose();
    }
  }
}
