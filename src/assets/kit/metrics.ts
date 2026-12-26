import * as THREE from 'three';
import type { AssetBudgetIssue, AssetStats } from '../types';

/**
 * Computes exact rendered statistics for a standalone asset hierarchy.
 * Accounts for indexed, non-indexed, and InstancedMesh geometries, plus
 * world-space bounding box and NaN checks.
 */
export function computeAssetStats(root: THREE.Object3D): AssetStats {
  root.updateMatrixWorld(true);

  let triangles = 0;
  let vertices = 0;
  let drawCalls = 0;
  let instancedMeshes = 0;
  let hasNaN = false;

  const uniqueGeoms = new Set<THREE.BufferGeometry>();
  const uniqueMatUuids = new Set<string>();

  const box = new THREE.Box3();
  const tempBox = new THREE.Box3();
  const instMatrix = new THREE.Matrix4();
  const meshWorld = new THREE.Matrix4();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!obj.visible) return;

    const geom = obj.geometry as THREE.BufferGeometry;
    const pos = geom.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;

    drawCalls += 1;
    uniqueGeoms.add(geom);

    const rawMat: unknown = obj.material;
    if (Array.isArray(rawMat)) {
      for (const m of rawMat) {
        if (m instanceof THREE.Material) uniqueMatUuids.add(m.uuid);
      }
    } else if (rawMat instanceof THREE.Material) {
      uniqueMatUuids.add(rawMat.uuid);
    }

    const triPerMesh = geom.index ? geom.index.count / 3 : pos.count / 3;
    const instanceCount = obj instanceof THREE.InstancedMesh ? obj.count : 1;
    if (obj instanceof THREE.InstancedMesh) {
      instancedMeshes += 1;
    }

    triangles += Math.round(triPerMesh * instanceCount);
    vertices += pos.count * instanceCount;

    // Check positions & normals for NaN/Infinity.
    if (!hasNaN) {
      for (let i = 0; i < pos.count; i += 1) {
        if (
          !Number.isFinite(pos.getX(i)) ||
          !Number.isFinite(pos.getY(i)) ||
          !Number.isFinite(pos.getZ(i))
        ) {
          hasNaN = true;
          break;
        }
      }
      const norm = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
      if (!hasNaN && norm) {
        for (let i = 0; i < norm.count; i += 1) {
          if (
            !Number.isFinite(norm.getX(i)) ||
            !Number.isFinite(norm.getY(i)) ||
            !Number.isFinite(norm.getZ(i))
          ) {
            hasNaN = true;
            break;
          }
        }
      }
    }

    // Expand world-space bounds accurately (including InstancedMesh transforms).
    if (!geom.boundingBox) geom.computeBoundingBox();
    if (geom.boundingBox) {
      if (obj instanceof THREE.InstancedMesh) {
        for (let i = 0; i < obj.count; i += 1) {
          obj.getMatrixAt(i, instMatrix);
          meshWorld.multiplyMatrices(obj.matrixWorld, instMatrix);
          tempBox.copy(geom.boundingBox).applyMatrix4(meshWorld);
          box.union(tempBox);
        }
      } else {
        tempBox.copy(geom.boundingBox).applyMatrix4(obj.matrixWorld);
        box.union(tempBox);
      }
    }
  });

  if (box.isEmpty()) {
    box.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0));
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  return {
    triangles,
    vertices,
    drawCalls,
    uniqueGeometries: uniqueGeoms.size,
    uniqueMaterials: uniqueMatUuids.size,
    instancedMeshes,
    hasNaN,
    bounds: {
      width: round3(size.x),
      height: round3(size.y),
      depth: round3(size.z),
      minY: round3(box.min.y),
      maxY: round3(box.max.y),
      center: { x: round3(center.x), y: round3(center.y), z: round3(center.z) },
    },
  };
}

export function validateAssetBudgets(
  stats: AssetStats,
  options: {
    triBudget: number;
    maxDrawCalls: number;
    targetHeightMeters?: number;
    allowSubmergedBase?: boolean;
  },
): AssetBudgetIssue[] {
  const issues: AssetBudgetIssue[] = [];

  if (stats.hasNaN) {
    issues.push({
      level: 'error',
      code: 'nan-geometry',
      message: 'Geometry contains NaN or infinite vertex positions/normals.',
    });
  }

  if (stats.triangles > options.triBudget) {
    issues.push({
      level: 'warn',
      code: 'over-budget',
      message: `Triangles ${stats.triangles.toLocaleString()} exceed budget ${options.triBudget.toLocaleString()}.`,
    });
  }

  if (stats.drawCalls > options.maxDrawCalls) {
    issues.push({
      level: 'warn',
      code: 'draw-calls',
      message: `Draw calls (${stats.drawCalls}) exceed target (${options.maxDrawCalls}).`,
    });
  }

  if (stats.uniqueMaterials > 6) {
    issues.push({
      level: 'warn',
      code: 'materials',
      message: `Uses ${stats.uniqueMaterials} unique materials (shared bucket target: ≤ 5–6).`,
    });
  }

  if (!options.allowSubmergedBase && Math.abs(stats.bounds.minY) > 0.08) {
    issues.push({
      level: 'warn',
      code: 'grounding',
      message: `Base minY is ${stats.bounds.minY.toFixed(2)} m (expected near 0.00 m).`,
    });
  }

  if (options.targetHeightMeters !== undefined && options.targetHeightMeters > 0) {
    const ratio = stats.bounds.height / options.targetHeightMeters;
    if (ratio < 0.72 || ratio > 1.32) {
      issues.push({
        level: 'warn',
        code: 'height',
        message: `Height ${stats.bounds.height.toFixed(2)} m deviates from target ${options.targetHeightMeters.toFixed(2)} m.`,
      });
    }
  }

  return issues;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
