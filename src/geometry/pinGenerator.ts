import * as THREE from 'three';
import { FlowerParams, MeshResolution, NozzleDiameter, PrintabilityReport } from '../types/flower';
import { getFlowerSocketMetrics } from './flowerGenerator';
import {
  buildAnalyzedGeometry,
  clamp,
  createMeshBuilder,
  lerp,
  MeshBuilder,
} from './meshUtils';

export interface GeneratedPin {
  geometry: THREE.BufferGeometry;
  report: PrintabilityReport;
  pegRadiusMm: number;
  totalLengthMm: number;
}

function appendProngHalf(
  builder: MeshBuilder,
  zSteps: { z: number; r: number }[],
  gapHalf: number,
  halfSegs: number,
  avgR: number
) {
  for (const side of [-1, 1]) {
    const rings: [number, number, number][][] = [];
    for (const step of zSteps) {
      const ring: [number, number, number][] = [];
      const r = step.r;
      const xFlat = side * gapHalf;
      const maxAngle = Math.acos(clamp(gapHalf / Math.max(gapHalf + 0.1, r), 0, 0.95));
      for (let s = 0; s <= halfSegs; s++) {
        const frac = s / halfSegs;
        const ang =
          side > 0
            ? lerp(-maxAngle, maxAngle, frac)
            : lerp(Math.PI - maxAngle, Math.PI + maxAngle, frac);
        ring.push([r * Math.cos(ang), r * Math.sin(ang), step.z]);
      }
      ring.push([xFlat, ring[ring.length - 1][1], step.z]);
      ring.push([xFlat, ring[0][1], step.z]);
      rings.push(ring);
    }

    const m = rings[0].length;
    for (let k = 0; k < rings.length - 1; k++) {
      for (let s = 0; s < m; s++) {
        const next = (s + 1) % m;
        builder.addQuad(rings[k][s], rings[k][next], rings[k + 1][next], rings[k + 1][s]);
      }
    }

    const botC: [number, number, number] = [side * (gapHalf + avgR * 0.4), 0, zSteps[0].z];
    const topC: [number, number, number] = [
      side * (gapHalf + avgR * 0.32),
      0,
      zSteps[zSteps.length - 1].z,
    ];
    for (let s = 0; s < m; s++) {
      const next = (s + 1) % m;
      builder.addTri(botC, rings[0][next], rings[0][s]);
      builder.addTri(rings[rings.length - 1][s], rings[rings.length - 1][next], topC);
    }
  }
}

/**
 * Generates a separate double-ended split-prong snap-fit pin, laid flat on Z = 0
 * so PLA layer lines run lengthwise for maximum prong flexibility.
 */
export function generateConnectorPin(
  flowerParams: FlowerParams,
  snapToleranceMm: number,
  nozzleDiameter: NozzleDiameter = 0.4,
  resolution: MeshResolution = 'standard'
): GeneratedPin {
  const { socketRadius, socketDepth } = getFlowerSocketMetrics(flowerParams);
  const pegR = Math.max(1.35, socketRadius - snapToleranceMm);
  const halfLen = Math.max(2.6, socketDepth - 0.35);
  const collarHalfH = 0.55;
  const collarR = Math.max(pegR + 0.15, socketRadius - snapToleranceMm * 0.4);
  const gapHalf = clamp(pegR * 0.16, 0.35, 0.65);

  const radialSegs =
    resolution === 'draft'
      ? 32
      : resolution === 'ultra_high'
        ? 960
        : resolution === 'high'
          ? 64
          : 48;
  const halfSegs = Math.max(6, Math.floor(radialSegs / 2));

  const builder = createMeshBuilder();

  // Center solid stop-collar from z = -collarHalfH to +collarHalfH
  const botRing: [number, number, number][] = [];
  const topRing: [number, number, number][] = [];
  for (let s = 0; s < radialSegs; s++) {
    const phi = (s / radialSegs) * Math.PI * 2;
    botRing.push([collarR * Math.cos(phi), collarR * Math.sin(phi), -collarHalfH]);
    topRing.push([collarR * Math.cos(phi), collarR * Math.sin(phi), collarHalfH]);
  }
  const botPole: [number, number, number] = [0, 0, -collarHalfH];
  const topPole: [number, number, number] = [0, 0, collarHalfH];
  for (let s = 0; s < radialSegs; s++) {
    const next = (s + 1) % radialSegs;
    builder.addTri(botPole, botRing[next], botRing[s]);
    builder.addQuad(botRing[s], botRing[next], topRing[next], topRing[s]);
    builder.addTri(topRing[s], topRing[next], topPole);
  }

  // +Z split-prong end (inserts into flower base socket)
  appendProngHalf(
    builder,
    [
      { z: collarHalfH - 0.2, r: pegR * 0.94 },
      { z: collarHalfH + halfLen * 0.22, r: pegR * 0.94 },
      { z: collarHalfH + halfLen * 0.48, r: pegR + 0.24 },
      { z: collarHalfH + halfLen * 0.74, r: pegR * 0.92 },
      { z: collarHalfH + halfLen, r: pegR * 0.62 },
    ],
    gapHalf,
    halfSegs,
    pegR
  );

  // -Z split-prong end (inserts into stem top socket)
  appendProngHalf(
    builder,
    [
      { z: -collarHalfH - halfLen, r: pegR * 0.62 },
      { z: -collarHalfH - halfLen * 0.74, r: pegR * 0.92 },
      { z: -collarHalfH - halfLen * 0.48, r: pegR + 0.24 },
      { z: -collarHalfH - halfLen * 0.22, r: pegR * 0.94 },
      { z: -collarHalfH + 0.2, r: pegR * 0.94 },
    ],
    gapHalf,
    halfSegs,
    pegR
  );

  // Lay pin flat on its side (Z >= 0) so layer lines run lengthwise for strong flexing
  let minZ = Infinity;
  for (let i = 0; i < builder.positions.length; i += 3) {
    const y = builder.positions[i + 1];
    const z = builder.positions[i + 2];
    builder.positions[i + 1] = -z;
    builder.positions[i + 2] = y;
    if (y < minZ) minZ = y;
  }
  const shiftZ = -minZ;
  for (let i = 2; i < builder.positions.length; i += 3) {
    builder.positions[i] += shiftZ;
  }

  const totalLen = (collarHalfH + halfLen) * 2;
  const { geometry, report } = buildAnalyzedGeometry(builder, {
    maxOverhangDeg: 60,
    nozzleDiameter,
    minWallMm: pegR,
    flatBaseRadiusMm: pegR,
    supportFreeLock: false,
  });

  return {
    geometry,
    report,
    pegRadiusMm: pegR,
    totalLengthMm: Number(totalLen.toFixed(1)),
  };
}
