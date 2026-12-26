import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  AssetComposer,
  bakeVertexAOAndColor,
  catenaryPoints,
  gearShape,
} from '../../src/assets/kit/geometryKit';
import { computeAssetStats, validateAssetBudgets } from '../../src/assets/kit/metrics';
import { ASSET_REGISTRY } from '../../src/assets/registry';

describe('Asset Kit & Optimization Metrics', () => {
  it('bakes deterministic flat-shaded vertex colors with AO darkening at base', () => {
    const raw = new THREE.BoxGeometry(1, 2, 1);
    const a = bakeVertexAOAndColor(raw, 0xc8b89a, {
      seed: 42,
      jitter: 0.03,
      aoBaseY: -1,
      aoHeight: 1.5,
      aoStrength: 0.35,
    });
    const b = bakeVertexAOAndColor(raw, 0xc8b89a, {
      seed: 42,
      jitter: 0.03,
      aoBaseY: -1,
      aoHeight: 1.5,
      aoStrength: 0.35,
    });
    raw.dispose();

    const colA = a.getAttribute('color');
    const colB = b.getAttribute('color');
    expect(colA.count).toBe(colB.count);
    expect(Array.from(colA.array)).toEqual(Array.from(colB.array));
    expect(a.getAttribute('uv')).toBeUndefined();

    // Average luminance at bottom vertices should be lower than top vertices due to AO.
    const pos = a.getAttribute('position');
    let botSum = 0;
    let botCount = 0;
    let topSum = 0;
    let topCount = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const lum = colA.getX(i) + colA.getY(i) + colA.getZ(i);
      if (pos.getY(i) < -0.9) {
        botSum += lum;
        botCount += 1;
      } else if (pos.getY(i) > 0.9) {
        topSum += lum;
        topCount += 1;
      }
    }
    expect(botSum / botCount).toBeLessThan(topSum / topCount);

    a.dispose();
    b.dispose();
  });

  it('merges static parts into one draw call per material bucket', () => {
    const c = new AssetComposer('TEST_BATCH', 'Batch Test');
    c.box(1, 1, 1, 0xaaaaaa, { bucket: 'matte', position: [0, 0.5, 0] });
    c.cyl(0.2, 0.25, 0.8, 8, 0x888888, { bucket: 'matte', position: [1, 0.4, 0] });
    c.beveledBox(0.6, 0.4, 0.6, 0.04, 0xc89a47, { bucket: 'metal', position: [-1, 0.2, 0] });
    c.extrude(gearShape(0.3, 0.22, 8, 0.08), 0.08, 0x393e45, {
      bucket: 'metal',
      position: [0, 1.2, 0],
    });
    c.tube(catenaryPoints([-1, 1, 0], [1, 1, 0], 0.2, 6), 0.03, 8, 5, 0xb7996c, {
      bucket: 'matte',
    });

    const handle = c.finalize();
    expect(handle.stats.drawCalls).toBe(2);
    expect(handle.stats.uniqueMaterials).toBe(2);
    expect(handle.stats.hasNaN).toBe(false);
    expect(handle.stats.bounds.minY).toBeCloseTo(0, 2);
    handle.dispose();
  });

  it('counts InstancedMesh triangles accurately and flags budget violations', () => {
    const group = new THREE.Group();
    const geom = new THREE.BoxGeometry(1, 1, 1); // 12 triangles
    const mat = new THREE.MeshBasicMaterial();
    const inst = new THREE.InstancedMesh(geom, mat, 5);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 5; i += 1) {
      m.makeTranslation(i * 2, 0.5, 0);
      inst.setMatrixAt(i, m);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);

    const stats = computeAssetStats(group);
    expect(stats.triangles).toBe(60);
    expect(stats.instancedMeshes).toBe(1);
    expect(stats.drawCalls).toBe(1);

    const issues = validateAssetBudgets(stats, {
      triBudget: 40,
      maxDrawCalls: 1,
      targetHeightMeters: 1,
    });
    expect(issues.some((i) => i.code === 'over-budget')).toBe(true);

    geom.dispose();
    mat.dispose();
  });

  it('validates every registered procedural asset meets budget, grounding, and NaN safety', () => {
    for (const def of ASSET_REGISTRY) {
      if (!def.create) continue;
      const handle = def.create();
      const issues = validateAssetBudgets(handle.stats, {
        triBudget: def.triBudget,
        maxDrawCalls: def.maxDrawCalls,
        targetHeightMeters: def.targetHeightMeters,
      });
      expect(handle.stats.hasNaN, `${def.id} has NaN`).toBe(false);
      expect(issues, `${def.id} issues: ${JSON.stringify(issues)}`).toEqual([]);
      handle.dispose();
    }
  });
});
