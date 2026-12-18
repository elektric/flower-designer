import * as THREE from 'three';
import { PrintabilityReport } from '../types/flower';

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const GOLDEN_ANGLE_RAD = 137.50776405003785 * DEG2RAD;

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface MeshBuilder {
  positions: number[];
  isInternalTri: boolean[];
  addTri: (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    internal?: boolean
  ) => void;
  addQuad: (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    internal?: boolean
  ) => void;
}

export function createMeshBuilder(): MeshBuilder {
  const positions: number[] = [];
  const isInternalTri: boolean[] = [];
  const addTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    internal = false
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    isInternalTri.push(internal);
  };
  const addQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    internal = false
  ) => {
    addTri(a, b, c, internal);
    addTri(a, c, d, internal);
  };
  return { positions, isInternalTri, addTri, addQuad };
}

export interface AnalyzeGeometryOptions {
  maxOverhangDeg: number;
  nozzleDiameter: number;
  minWallMm: number;
  flatBaseRadiusMm: number;
  supportFreeLock: boolean;
  shouldIgnoreOverhangTri?: (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number
  ) => boolean;
}

const EDGE_STRIDE = 67108864; // 2^26, safe for u * EDGE_STRIDE + v within IEEE-754 integer precision

function getQuantizedVertexId(
  x: number,
  y: number,
  z: number,
  vertMap: Map<string, number>
): number {
  const key = `${Math.round(x * 1000)}_${Math.round(y * 1000)}_${Math.round(z * 1000)}`;
  let id = vertMap.get(key);
  if (id === undefined) {
    id = vertMap.size;
    vertMap.set(key, id);
  }
  return id;
}

function addDirectedEdge(edges: Map<number, number>, u: number, v: number): void {
  if (u === v) return;
  const key = u * EDGE_STRIDE + v;
  edges.set(key, (edges.get(key) ?? 0) + 1);
}

/**
 * Welds duplicate vertices within toleranceMm into an indexed BufferGeometry with smooth vertex normals.
 */
export function weldGeometryVertices(
  geometry: THREE.BufferGeometry,
  toleranceMm = 0.001
): THREE.BufferGeometry {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) {
    throw new Error('Geometry has no position attribute.');
  }
  const colorAttr = geometry.getAttribute('color');
  const srcIndex = geometry.getIndex();
  const invTol = 1 / Math.max(1e-6, toleranceMm);

  const vertMap = new Map<string, number>();
  const weldedPos: number[] = [];
  const weldedCol: number[] = [];
  const indices: number[] = [];

  const totalRefs = srcIndex ? srcIndex.count : posAttr.count;
  for (let i = 0; i < totalRefs; i++) {
    const srcIdx = srcIndex ? srcIndex.getX(i) : i;
    const x = posAttr.getX(srcIdx);
    const y = posAttr.getY(srcIdx);
    const z = posAttr.getZ(srcIdx);
    const key = `${Math.round(x * invTol)}_${Math.round(y * invTol)}_${Math.round(z * invTol)}`;
    let vi = vertMap.get(key);
    if (vi === undefined) {
      vi = vertMap.size;
      vertMap.set(key, vi);
      weldedPos.push(x, y, z);
      if (colorAttr) {
        weldedCol.push(colorAttr.getX(srcIdx), colorAttr.getY(srcIdx), colorAttr.getZ(srcIdx));
      }
    }
    indices.push(vi);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(weldedPos, 3));
  if (colorAttr) {
    out.setAttribute('color', new THREE.Float32BufferAttribute(weldedCol, 3));
  }
  out.setIndex(indices);
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function buildAnalyzedGeometry(
  builder: MeshBuilder,
  opts: AnalyzeGeometryOptions
): { geometry: THREE.BufferGeometry; report: PrintabilityReport } {
  const posArr = new Float32Array(builder.positions);
  const vertexCount = posArr.length / 3;
  const triCount = vertexCount / 3;
  const colorArr = new Float32Array(vertexCount * 3);

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;

  let signedVolumeMm3 = 0;
  let maxOverhangFound = 0;
  let overhangWarnTris = 0;
  let checkedDownwardTris = 0;
  let hasNaN = false;

  const safeColor = new THREE.Color('#64748b');
  const warnColor = new THREE.Color('#f59e0b');
  const dangerColor = new THREE.Color('#ef4444');
  const bedColor = new THREE.Color('#10b981');

  const vertMap = new Map<string, number>();
  const directedEdges = new Map<number, number>();

  for (let t = 0; t < triCount; t++) {
    const idx = t * 9;
    const ax = posArr[idx],
      ay = posArr[idx + 1],
      az = posArr[idx + 2];
    const bx = posArr[idx + 3],
      by = posArr[idx + 4],
      bz = posArr[idx + 5];
    const cx = posArr[idx + 6],
      cy = posArr[idx + 7],
      cz = posArr[idx + 8];

    if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) {
      hasNaN = true;
      continue;
    }

    minX = Math.min(minX, ax, bx, cx);
    maxX = Math.max(maxX, ax, bx, cx);
    minY = Math.min(minY, ay, by, cy);
    maxY = Math.max(maxY, ay, by, cy);
    minZ = Math.min(minZ, az, bz, cz);
    maxZ = Math.max(maxZ, az, bz, cz);

    const abx = bx - ax,
      aby = by - ay,
      abz = bz - az;
    const acx = cx - ax,
      acy = cy - ay,
      acz = cz - az;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz);

    signedVolumeMm3 +=
      (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;

    const va = getQuantizedVertexId(ax, ay, az, vertMap);
    const vb = getQuantizedVertexId(bx, by, bz, vertMap);
    const vc = getQuantizedVertexId(cx, cy, cz, vertMap);
    addDirectedEdge(directedEdges, va, vb);
    addDirectedEdge(directedEdges, vb, vc);
    addDirectedEdge(directedEdges, vc, va);

    let col = safeColor;
    const triMinZ = Math.min(az, bz, cz);
    const triMaxZ = Math.max(az, bz, cz);

    if (triMaxZ <= 0.15) {
      col = bedColor;
    } else if (!builder.isInternalTri[t] && len > 1e-8) {
      const unitNz = nz / len;
      if (
        unitNz < -0.02 &&
        triMinZ > 0.35 &&
        !opts.shouldIgnoreOverhangTri?.(ax, ay, az, bx, by, bz, cx, cy, cz)
      ) {
        const overhangDeg = Math.asin(clamp(-unitNz, 0, 1)) * RAD2DEG;
        checkedDownwardTris++;
        if (overhangDeg > maxOverhangFound) {
          maxOverhangFound = overhangDeg;
        }
        if (overhangDeg > opts.maxOverhangDeg + 1.5) {
          overhangWarnTris++;
          col = dangerColor;
        } else if (overhangDeg > opts.maxOverhangDeg - 6.0) {
          col = warnColor;
        }
      }
    }

    for (let v = 0; v < 3; v++) {
      const ci = t * 9 + v * 3;
      colorArr[ci] = col.r;
      colorArr[ci + 1] = col.g;
      colorArr[ci + 2] = col.b;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const widthMm = Number((maxX - minX).toFixed(1));
  const depthMm = Number((maxY - minY).toFixed(1));
  const heightMm = Number((maxZ - minZ).toFixed(1));
  const volumeCm3 = Math.max(0, signedVolumeMm3 / 1000);
  const estimatedPlAGrams = Number((volumeCm3 * 1.24 * 0.72).toFixed(1));
  const baseContactAreaMm2 = Math.round(Math.PI * opts.flatBaseRadiusMm * opts.flatBaseRadiusMm);
  const minAllowedThickness = Number((opts.nozzleDiameter * 2).toFixed(2));

  const overhangWarningPct =
    checkedDownwardTris > 0
      ? Number(((overhangWarnTris / triCount) * 100).toFixed(1))
      : 0;

  let openEdgeCount = 0;
  for (const [edgeKey, count] of directedEdges) {
    const u = Math.floor(edgeKey / EDGE_STRIDE);
    const v = edgeKey - u * EDGE_STRIDE;
    const revKey = v * EDGE_STRIDE + u;
    if ((directedEdges.get(revKey) ?? 0) !== count) {
      openEdgeCount++;
    }
  }

  const isSupportFree = overhangWarnTris === 0 || maxOverhangFound <= opts.maxOverhangDeg + 2.0;
  const maxSpan = Math.max(widthMm, depthMm);
  const isBaseAdequate = opts.flatBaseRadiusMm * 2 >= Math.max(10, maxSpan * 0.16);
  const isThicknessSafe = opts.minWallMm >= minAllowedThickness;
  const isWatertight = openEdgeCount === 0 && !hasNaN && signedVolumeMm3 > 10 && minZ >= -0.05;

  const warnings: string[] = [];
  if (!isSupportFree) {
    warnings.push(
      `Steep overhangs detected (${maxOverhangFound.toFixed(0)}° > ${opts.maxOverhangDeg}° limit).`
    );
  }
  if (!isThicknessSafe) {
    warnings.push(
      `Thin wall (${opts.minWallMm.toFixed(1)} mm < 2× nozzle ${minAllowedThickness} mm).`
    );
  }

  let overallStatus: PrintabilityReport['overallStatus'] = 'ready';
  if (!isSupportFree) {
    overallStatus = 'needs_supports';
  } else if (warnings.length > 0) {
    overallStatus = 'caution';
  }

  const report: PrintabilityReport = {
    widthMm,
    depthMm,
    heightMm,
    triangleCount: triCount,
    maxOverhangDeg: Number(maxOverhangFound.toFixed(1)),
    overhangWarningPct,
    minPetalThicknessMm: Number(opts.minWallMm.toFixed(2)),
    minAllowedThicknessMm: minAllowedThickness,
    baseContactAreaMm2,
    volumeCm3: Number(volumeCm3.toFixed(1)),
    estimatedPlAGrams,
    isSupportFree,
    isBaseAdequate,
    isThicknessSafe,
    isWatertight,
    overallStatus,
    warnings,
  };

  return { geometry, report };
}
