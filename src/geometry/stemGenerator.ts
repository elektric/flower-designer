import * as THREE from 'three';
import { FlowerParams, PrintabilityReport } from '../types/flower';
import { StemParams } from '../types/stem';
import { getFlowerSocketMetrics } from './flowerGenerator';
import {
  buildAnalyzedGeometry,
  clamp,
  createMeshBuilder,
  DEG2RAD,
  GOLDEN_ANGLE_RAD,
  lerp,
  MeshBuilder,
} from './meshUtils';

export interface GeneratedStem {
  geometry: THREE.BufferGeometry;
  report: PrintabilityReport;
  uprightLengthMm: number;
  collarRadiusMm: number;
  collarPosition: [number, number, number];
  collarRotation: [number, number, number];
}

/**
 * Appends a watertight curved tube along a 3D spine with variable radius.
 */
function appendVariableTube(
  builder: MeshBuilder,
  centers: [number, number, number][],
  radii: number[],
  radialSegs: number,
  capBottom: boolean,
  capTop: boolean,
  topSocket?: { socketRadius: number; socketDepth: number }
) {
  const n = centers.length;
  const rings: [number, number, number][][] = [];

  for (let i = 0; i < n; i++) {
    const [cx, cy, cz] = centers[i];
    const prev = centers[Math.max(0, i - 1)];
    const next = centers[Math.min(n - 1, i + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    let tz = next[2] - prev[2];
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;

    // Reference vector (Y axis) to build local orthonormal frame (B, N)
    let bx = -tz;
    let by = 0;
    let bz = tx;
    const bLen = Math.hypot(bx, by, bz);
    if (bLen < 1e-4) {
      bx = 1;
      by = 0;
      bz = 0;
    } else {
      bx /= bLen;
      bz /= bLen;
    }
    const nx = ty * bz - tz * by;
    const ny = tz * bx - tx * bz;
    const nz = tx * by - ty * bx;

    const r = radii[i];
    const ring: [number, number, number][] = [];
    for (let s = 0; s < radialSegs; s++) {
      const phi = (s / radialSegs) * Math.PI * 2;
      const c = Math.cos(phi);
      const sn = Math.sin(phi);
      ring.push([
        cx + r * (c * bx + sn * nx),
        cy + r * (c * by + sn * ny),
        cz + r * (c * bz + sn * nz),
      ]);
    }
    rings.push(ring);
  }

  if (capBottom) {
    const botCenter = centers[0];
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      builder.addTri(botCenter, rings[0][next], rings[0][s]);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      builder.addQuad(rings[i][s], rings[i][next], rings[i + 1][next], rings[i + 1][s]);
    }
  }

  if (topSocket) {
    const topC = centers[n - 1];
    const topZ = topC[2];
    const sr = topSocket.socketRadius;
    const sd = topSocket.socketDepth;
    const coneStartZ = Math.max(1.2, sd - sr * 0.72);
    const socketProfile: [number, number][] = [
      [sr + 0.35, topZ],
      [sr, topZ - 0.45],
      [sr + 0.28, topZ - sd * 0.48],
      [sr * 0.92, topZ - coneStartZ],
    ];
    // Match the exact (bx, nx) orientation of rings[n - 1] (at vertical top, bx = -1, ny = -1)
    const sRings: [number, number, number][][] = [rings[n - 1]];
    for (const [r, z] of socketProfile) {
      const ring: [number, number, number][] = [];
      for (let s = 0; s < radialSegs; s++) {
        const phi = (s / radialSegs) * Math.PI * 2;
        ring.push([topC[0] - r * Math.cos(phi), topC[1] - r * Math.sin(phi), z]);
      }
      sRings.push(ring);
    }
    for (let k = 0; k < sRings.length - 1; k++) {
      for (let s = 0; s < radialSegs; s++) {
        const next = (s + 1) % radialSegs;
        builder.addQuad(sRings[k][s], sRings[k][next], sRings[k + 1][next], sRings[k + 1][s], k > 0);
      }
    }
    const lastSRing = sRings[sRings.length - 1];
    const socketPole: [number, number, number] = [topC[0], topC[1], topZ - sd];
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      builder.addTri(lastSRing[s], lastSRing[next], socketPole, true);
    }
  } else if (capTop) {
    const topCenter = centers[n - 1];
    const lastRing = rings[n - 1];
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      builder.addTri(lastRing[s], lastRing[next], topCenter);
    }
  }
}

/**
 * Appends a watertight 3D cupped leaf attached at (ax, ay, az) pointing outward at azimuthRad.
 */
function appendStemLeaf(
  builder: MeshBuilder,
  opts: {
    ax: number;
    ay: number;
    az: number;
    azimuthRad: number;
    length: number;
    width: number;
    thickness: number;
    angleDeg: number;
    curl: number;
    supportFreeLock: boolean;
    maxOverhangDeg: number;
    nu: number;
    nv: number;
  }
) {
  const {
    ax,
    ay,
    az,
    azimuthRad,
    length,
    width,
    thickness,
    angleDeg,
    curl,
    supportFreeLock,
    maxOverhangDeg,
    nu,
    nv,
  } = opts;

  const cosA = Math.cos(azimuthRad);
  const sinA = Math.sin(azimuthRad);
  const safeMax = supportFreeLock ? Math.max(15, maxOverhangDeg - 1.5) : 80;
  const baseAngle = clamp(angleDeg, 12, safeMax);
  const ds = length / nu;

  const spineR = new Float64Array(nu + 1);
  const spineZ = new Float64Array(nu + 1);
  const spineTheta = new Float64Array(nu + 1);
  spineR[0] = 0;
  spineZ[0] = az;
  spineTheta[0] = baseAngle * DEG2RAD;

  for (let i = 1; i <= nu; i++) {
    const u = i / nu;
    const thetaDeg = clamp(baseAngle + curl * 45 * Math.pow(u, 1.3), -safeMax, safeMax);
    const thetaRad = thetaDeg * DEG2RAD;
    const midTheta = 0.5 * (spineTheta[i - 1] + thetaRad);
    spineR[i] = spineR[i - 1] + ds * Math.sin(midTheta);
    spineZ[i] = Math.max(0.4, spineZ[i - 1] + ds * Math.cos(midTheta));
    spineTheta[i] = thetaRad;
  }

  const maxHalfW = width * 0.5;
  const topGrid: [number, number, number][][] = [];
  const botGrid: [number, number, number][][] = [];

  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const r = spineR[i];
    const z = spineZ[i];
    const theta = spineTheta[i];
    const nr = -Math.cos(theta);
    const nz = Math.sin(theta);

    // Leaf profile: narrow petiole at u=0, belly at u=0.4, pointed tip at u=1
    const halfW = Math.max(
      thickness * 0.4,
      maxHalfW * Math.sin(Math.pow(u, 0.72) * Math.PI) * (0.25 + 0.75 * (1 - u * 0.2))
    );
    const halfT = thickness * 0.5 * lerp(1.0, 0.65, u);
    const cupEnv = Math.sin(u * Math.PI);

    const topRow: [number, number, number][] = [];
    const botRow: [number, number, number][] = [];
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1;
      const cup = 0.22 * halfW * v * v * cupEnv;
      const lat = v * halfW;
      const tr = r + (cup + halfT) * nr;
      const tz = Math.max(0, z + (cup + halfT) * nz);
      const br = r + (cup - halfT) * nr;
      const bz = Math.max(0, z + (cup - halfT) * nz);

      topRow.push([ax + tr * cosA - lat * sinA, ay + tr * sinA + lat * cosA, tz]);
      botRow.push([ax + br * cosA - lat * sinA, ay + br * sinA + lat * cosA, bz]);
    }
    topGrid.push(topRow);
    botGrid.push(botRow);
  }

  // Uniform per-row overhang check
  if (supportFreeLock) {
    const tanLimit = Math.tan(Math.max(12, maxOverhangDeg - 1.5) * DEG2RAD);
    for (let i = 1; i <= nu; i++) {
      let rowShift = 0;
      for (let j = 0; j <= nv; j++) {
        const dH = Math.hypot(
          botGrid[i][j][0] - botGrid[i - 1][j][0],
          botGrid[i][j][1] - botGrid[i - 1][j][1]
        );
        const minZ = botGrid[i - 1][j][2] + dH / tanLimit;
        if (botGrid[i][j][2] + rowShift < minZ) {
          rowShift = minZ - botGrid[i][j][2];
        }
      }
      if (rowShift > 0) {
        for (let j = 0; j <= nv; j++) {
          botGrid[i][j][2] += rowShift;
          topGrid[i][j][2] += rowShift;
        }
      }
    }
  }

  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      builder.addQuad(topGrid[i][j], topGrid[i + 1][j], topGrid[i + 1][j + 1], topGrid[i][j + 1]);
      builder.addQuad(botGrid[i][j], botGrid[i][j + 1], botGrid[i + 1][j + 1], botGrid[i + 1][j]);
    }
  }
  for (let i = 0; i < nu; i++) {
    builder.addQuad(topGrid[i][0], botGrid[i][0], botGrid[i + 1][0], topGrid[i + 1][0]);
    builder.addQuad(topGrid[i][nv], topGrid[i + 1][nv], botGrid[i + 1][nv], botGrid[i][nv]);
  }
  for (let j = 0; j < nv; j++) {
    builder.addQuad(botGrid[nu][j], botGrid[nu][j + 1], topGrid[nu][j + 1], topGrid[nu][j]);
    builder.addQuad(botGrid[0][j], topGrid[0][j], topGrid[0][j + 1], botGrid[0][j + 1], true);
  }
}

/**
 * Appends a watertight thorn (angled upward for support-free printing).
 */
function appendThorn(
  builder: MeshBuilder,
  ax: number,
  ay: number,
  az: number,
  azimuthRad: number,
  size: number,
  sharpness: number,
  supportFreeLock: boolean,
  maxOverhangDeg: number
) {
  const cosA = Math.cos(azimuthRad);
  const sinA = Math.sin(azimuthRad);
  const safeMax = supportFreeLock ? Math.max(15, maxOverhangDeg - 2) : 72;
  const angleRad = clamp(42, 18, safeMax) * DEG2RAD;

  const baseR = lerp(size * 0.45, size * 0.28, sharpness);
  const tipR = size * Math.sin(angleRad);
  const tipZ = az + size * Math.cos(angleRad);

  const baseRing: [number, number, number][] = [];
  const segs = 6;
  for (let s = 0; s < segs; s++) {
    const phi = (s / segs) * Math.PI * 2;
    const localR = baseR * Math.cos(phi) * 0.5;
    const localLat = baseR * Math.sin(phi) * 0.7;
    const localZ = az + baseR * Math.cos(phi) * 0.85;
    baseRing.push([
      ax + localR * cosA - localLat * sinA,
      ay + localR * sinA + localLat * cosA,
      localZ,
    ]);
  }
  const baseCenter: [number, number, number] = [ax, ay, az];
  const tip: [number, number, number] = [ax + tipR * cosA, ay + tipR * sinA, tipZ];

  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    builder.addTri(baseCenter, baseRing[next], baseRing[s], true);
    builder.addTri(baseRing[s], baseRing[next], tip);
  }
}

export interface StemCollisionPoint {
  x: number;
  y: number;
  z: number;
  r: number;
}

/**
 * Returns local upright collision spheres along the stem shaft and leaves.
 */
export function getStemCollisionSamples(params: StemParams): StemCollisionPoint[] {
  const length = clamp(params.length, 50, 240);
  const stemR = Math.max(params.nozzleDiameter * 2, params.stemDiameter * 0.5);
  const pts: StemCollisionPoint[] = [];

  // Shaft samples
  const shaftSteps = 8;
  for (let i = 0; i <= shaftSteps; i++) {
    const t = i / shaftSteps;
    const curveT = clamp((t - 0.05) / 0.9, 0, 1);
    const sCurve = Math.sin(curveT * Math.PI);
    const x = params.curveAmount * length * 0.14 * sCurve * sCurve;
    pts.push({ x, y: 0, z: t * length, r: stemR });
  }

  // Leaf samples (base, mid, tip)
  const leafCount = Math.round(clamp(params.leafCount, 0, 8));
  const safeMax = params.supportFreeLock ? Math.max(15, params.maxOverhangDeg - 1.5) : 80;

  for (let l = 0; l < leafCount; l++) {
    const ov = params.leafOverrides?.[l];
    if (ov && ov.enabled === false) continue;

    const frac = (l + 0.6) / (leafCount + 0.4);
    const t = clamp(ov?.heightRatio ?? lerp(0.24, 0.72, frac), 0.16, 0.84);
    const curveT = clamp((t - 0.05) / 0.9, 0, 1);
    const sCurve = Math.sin(curveT * Math.PI);
    const cx = params.curveAmount * length * 0.14 * sCurve * sCurve;
    const cz = t * length;

    let az = 0;
    if (params.leafArrangement === 'opposite') {
      az = (l % 2) * Math.PI + Math.floor(l / 2) * 0.6;
    } else if (params.leafArrangement === 'spiral') {
      az = l * GOLDEN_ANGLE_RAD;
    } else {
      az = l * Math.PI + l * 0.35;
    }
    az += (ov?.azimuthOffsetDeg ?? 0) * DEG2RAD;

    const lLen = ov?.length ?? params.leafLength * lerp(1.05, 0.78, frac);
    const lWidth = ov?.width ?? params.leafWidth * lerp(1.05, 0.8, frac);
    const lAngleRad = clamp(ov?.angleDeg ?? params.leafAngleDeg, 12, safeMax) * DEG2RAD;
    for (const u of [0.45, 0.85]) {
      const distR = lLen * u * Math.sin(lAngleRad);
      const dz = lLen * u * Math.cos(lAngleRad);
      pts.push({
        x: cx + (stemR + distR) * Math.cos(az),
        y: (stemR + distR) * Math.sin(az),
        z: cz + dz,
        r: Math.max(1.5, lWidth * 0.32),
      });
    }
  }

  return pts;
}

export function generateStem(
  params: StemParams,
  flowerParams?: FlowerParams,
  forceUpright = false
): GeneratedStem {
  const minAllowed = Number((params.nozzleDiameter * 2).toFixed(2));
  const length = clamp(params.length, 50, 240);
  const stemR = Math.max(minAllowed, params.stemDiameter * 0.5);

  const socketMetrics = flowerParams ? getFlowerSocketMetrics(flowerParams) : null;
  const collarRadius =
    params.matchFlowerBase && socketMetrics
      ? socketMetrics.collarRadius
      : Math.max(stemR + 1, params.topCollarDiameter * 0.5);

  const res =
    params.resolution === 'ultra_high'
      ? { segs: 175, steps: 218, leafNu: 76, leafNv: 43 }
      : params.resolution === 'high'
        ? { segs: 45, steps: 57, leafNu: 20, leafNv: 11 }
        : { segs: 34, steps: 40, leafNu: 14, leafNv: 8 };

  const builder = createMeshBuilder();
  const centers: [number, number, number][] = [];
  const radii: number[] = [];

  // Collar flare length respects maxOverhangDeg (accounting for smoothstep 1.5x peak slope)
  const collarGrowth = Math.max(0, collarRadius - stemR);
  const minCollarRun = params.supportFreeLock
    ? (collarGrowth * 1.55) / Math.tan(Math.max(15, params.maxOverhangDeg - 2) * DEG2RAD)
    : collarGrowth * 0.8;
  const collarStartT = clamp(1 - Math.max(10, minCollarRun) / length, 0.6, 0.92);

  for (let i = 0; i <= res.steps; i++) {
    const t = i / res.steps;
    const z = t * length;
    // Smooth curve with flat vertical ends so base sits flat at Z=0 and top collar seats flush
    const curveT = clamp((t - 0.05) / 0.9, 0, 1);
    const sCurve = Math.sin(curveT * Math.PI);
    const x = params.curveAmount * length * 0.14 * sCurve * sCurve;
    centers.push([x, 0, z]);

    let r = stemR;
    if (t < 0.08 && params.printOrientation === 'upright' && !forceUpright) {
      // Slight flared foot for upright bed stability
      const f = 1 - t / 0.08;
      r = lerp(stemR, stemR * 1.45, f * f);
    } else if (t >= collarStartT) {
      const f = (t - collarStartT) / (1 - collarStartT);
      const ease = f * f * (3 - 2 * f);
      r = lerp(stemR, collarRadius, ease);
    }
    radii.push(r);
  }

  const sr = socketMetrics ? socketMetrics.socketRadius : clamp(collarRadius * 0.36, 2.4, 4.4);
  const sd = socketMetrics ? socketMetrics.socketDepth : 4.2;
  const useFemaleSocket = params.snapFit && collarRadius > sr + 1.2;

  appendVariableTube(
    builder,
    centers,
    radii,
    res.segs,
    true,
    !useFemaleSocket,
    useFemaleSocket ? { socketRadius: sr, socketDepth: sd } : undefined
  );

  // Leaves
  const leafCount = Math.round(clamp(params.leafCount, 0, 8));
  const leafThick = Math.max(minAllowed, 1.4);
  for (let l = 0; l < leafCount; l++) {
    const ov = params.leafOverrides?.[l];
    if (ov && ov.enabled === false) continue;

    const frac = (l + 0.6) / (leafCount + 0.4);
    const t = clamp(ov?.heightRatio ?? lerp(0.24, 0.72, frac), 0.16, 0.84);
    const idx = Math.min(res.steps, Math.round(t * res.steps));
    const [cx, cy, cz] = centers[idx];
    const rAtZ = radii[idx];

    let az = 0;
    if (params.leafArrangement === 'opposite') {
      az = (l % 2) * Math.PI + Math.floor(l / 2) * 0.6;
    } else if (params.leafArrangement === 'spiral') {
      az = l * GOLDEN_ANGLE_RAD;
    } else {
      az = l * Math.PI + l * 0.35;
    }
    az += (ov?.azimuthOffsetDeg ?? 0) * DEG2RAD;

    appendStemLeaf(builder, {
      ax: cx + rAtZ * 0.7 * Math.cos(az),
      ay: cy + rAtZ * 0.7 * Math.sin(az),
      az: cz,
      azimuthRad: az,
      length: ov?.length ?? params.leafLength * lerp(1.05, 0.78, frac),
      width: ov?.width ?? params.leafWidth * lerp(1.05, 0.8, frac),
      thickness: leafThick,
      angleDeg: ov?.angleDeg ?? params.leafAngleDeg,
      curl: ov?.curl ?? params.leafCurl,
      supportFreeLock: params.supportFreeLock,
      maxOverhangDeg: params.maxOverhangDeg,
      nu: res.leafNu,
      nv: res.leafNv,
    });
  }

  // Thorns
  const thornCount = Math.round(clamp(params.thornCount, 0, 24));
  for (let k = 0; k < thornCount; k++) {
    const t = lerp(0.14, 0.82, (k + 0.5) / thornCount);
    const idx = Math.min(res.steps, Math.round(t * res.steps));
    const [cx, cy, cz] = centers[idx];
    const rAtZ = radii[idx];
    const az = k * GOLDEN_ANGLE_RAD + 0.4;
    appendThorn(
      builder,
      cx + rAtZ * 0.82 * Math.cos(az),
      cy + rAtZ * 0.82 * Math.sin(az),
      cz,
      az,
      params.thornSize,
      params.thornSharpness,
      params.supportFreeLock,
      params.maxOverhangDeg
    );
  }

  let collarPosition: [number, number, number] = [0, 0, length];
  let collarRotation: [number, number, number] = [0, 0, 0];

  // Rotate for printing orientation (flat on bed or inverted collar-down for better adhesion)
  if (!forceUpright && params.printOrientation === 'flat') {
    let minZ = Infinity;
    for (let i = 0; i < builder.positions.length; i += 3) {
      const y = builder.positions[i + 1];
      const z = builder.positions[i + 2];
      // Rotate -90 deg around X: (x, y, z) -> (x, -z, y)
      builder.positions[i + 1] = -z;
      builder.positions[i + 2] = y;
      if (y < minZ) minZ = y;
    }
    const shiftZ = -minZ;
    for (let i = 2; i < builder.positions.length; i += 3) {
      builder.positions[i] += shiftZ;
    }
    collarPosition = [0, -length, shiftZ];
    collarRotation = [-Math.PI / 2, 0, 0];
  } else if (!forceUpright && params.printOrientation === 'collar_down') {
    let minZ = Infinity;
    for (let i = 0; i < builder.positions.length; i += 3) {
      const y = builder.positions[i + 1];
      const z = builder.positions[i + 2];
      // Rotate 180 deg around X: (x, y, z) -> (x, -y, -z)
      builder.positions[i + 1] = -y;
      builder.positions[i + 2] = -z;
      if (-z < minZ) minZ = -z;
    }
    const shiftZ = -minZ;
    for (let i = 2; i < builder.positions.length; i += 3) {
      builder.positions[i] += shiftZ;
    }
    collarPosition = [0, 0, -length + shiftZ];
    collarRotation = [Math.PI, 0, 0];
  }

  const { geometry, report } = buildAnalyzedGeometry(builder, {
    maxOverhangDeg: params.maxOverhangDeg,
    nozzleDiameter: params.nozzleDiameter,
    minWallMm: Math.min(stemR * 2, leafThick),
    flatBaseRadiusMm: params.printOrientation === 'flat' && !forceUpright ? stemR * 2.5 : stemR * 1.4,
    supportFreeLock: params.supportFreeLock,
  });

  return {
    geometry,
    report,
    uprightLengthMm: length,
    collarRadiusMm: collarRadius,
    collarPosition,
    collarRotation,
  };
}
