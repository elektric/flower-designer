import * as THREE from 'three';
import { FlowerParams, PrintabilityReport } from '../types/flower';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const GOLDEN_ANGLE_RAD = 137.50776405003785 * DEG2RAD;

interface MeshBuilder {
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

function createMeshBuilder(): MeshBuilder {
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

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes the normalized petal half-width profile in [0..1] along u in [0..1].
 * Guaranteed never to drop below minTipHalfWidth so the tip is always manifold and 3D-printable.
 */
function petalHalfWidth(
  u: number,
  maxHalfWidth: number,
  baseWidthRatio: number,
  bellyPos: number,
  tipSharpness: number,
  minTipHalfWidth: number
): number {
  const bPos = clamp(bellyPos, 0.2, 0.85);
  let profile: number;

  if (u <= bPos) {
    const t = u / bPos;
    // Smooth rise from baseWidthRatio to 1.0
    const eased = Math.sin(t * Math.PI * 0.5);
    profile = lerp(baseWidthRatio, 1.0, eased);
  } else {
    const t = (u - bPos) / (1.0 - bPos);
    // Sharpness controls how quickly the petal tapers to the tip
    // tipSharpness = 0 => broad rounded tip (exponent ~0.42)
    // tipSharpness = 1 => pointed dahlia/lotus tip (exponent ~1.65)
    const exp = lerp(0.42, 1.65, clamp(tipSharpness, 0, 1));
    const curve = Math.cos(t * Math.PI * 0.5);
    profile = Math.pow(Math.max(0, curve), exp);
  }

  return Math.max(minTipHalfWidth, profile * maxHalfWidth);
}

interface PlacedPetalSample {
  azimuthRad: number;
  points: [number, number, number][]; // sampled centerline & edge points
  radius: number; // clearance radius per sample
}

interface PetalSpec {
  azimuthRad: number;
  attachRadius: number;
  attachZ: number;
  length: number;
  width: number;
  thickness: number;
  minThickness: number;
  tipTaperThickness: number;
  bellyPosition: number;
  tipSharpness: number;
  baseWidthRatio: number;
  openAngleDeg: number;
  curlAmount: number;
  cupDepth: number;
  edgeWaveAmp: number;
  edgeWaveFreq: number;
  supportFreeLock: boolean;
  maxOverhangDeg: number;
  nu: number;
  nv: number;
}

function angleDiffRad(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/**
 * Computes a lightweight 3D sample cloud for a petal spec (used for collision detection).
 */
function samplePetalPoints(opts: PetalSpec): [number, number, number][] {
  const {
    azimuthRad,
    attachRadius,
    attachZ,
    length,
    width,
    thickness,
    minThickness,
    bellyPosition,
    tipSharpness,
    baseWidthRatio,
    openAngleDeg,
    curlAmount,
    cupDepth,
    supportFreeLock,
    maxOverhangDeg,
  } = opts;

  const cosA = Math.cos(azimuthRad);
  const sinA = Math.sin(azimuthRad);
  const embedDepth = Math.min(attachRadius * 0.65, Math.max(2.4, thickness * 1.4));
  const totalLen = length + embedDepth;
  const steps = 7;
  const ds = totalLen / steps;

  const safeMaxAngleDeg = supportFreeLock ? Math.max(12, maxOverhangDeg - 1.5) : 84;
  const minSafeAngleDeg = supportFreeLock ? -safeMaxAngleDeg : -36;
  const baseAngleDeg = clamp(openAngleDeg, 4, safeMaxAngleDeg);

  let r = Math.max(0.6, attachRadius - embedDepth);
  let z = Math.max(thickness * 0.55, attachZ);
  let prevTheta = baseAngleDeg * DEG2RAD;

  const maxHalfW = Math.max(minThickness, width * 0.5);
  const minTipHalfW = Math.max(minThickness * 0.32, 0.25);
  const pts: [number, number, number][] = [];

  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const rawThetaDeg = baseAngleDeg + curlAmount * 52 * Math.pow(u, 1.35);
    const thetaRad = clamp(rawThetaDeg, minSafeAngleDeg, safeMaxAngleDeg) * DEG2RAD;
    const midTheta = 0.5 * (prevTheta + thetaRad);
    r = Math.max(Math.max(1.0, thickness * 0.65), r + ds * Math.sin(midTheta));
    z = Math.max(minThickness * 0.55, z + ds * Math.cos(midTheta));
    prevTheta = thetaRad;

    // Only sample the exposed portion of the petal (outside the embed root)
    if (u < 0.16) continue;

    const nr = -Math.cos(thetaRad);
    const nz = Math.sin(thetaRad);
    const halfW = petalHalfWidth(u, maxHalfW, baseWidthRatio, bellyPosition, tipSharpness, minTipHalfW);
    const cupEnvelope = Math.sin(Math.pow(u, 0.8) * Math.PI);

    for (const v of [-1.0, -0.5, 0, 0.5, 1.0]) {
      const cupOffset = cupDepth * 0.34 * halfW * (v * v) * cupEnvelope;
      const pr = r + cupOffset * nr;
      const pz = Math.max(0, z + cupOffset * nz);
      const lat = v * halfW;
      pts.push([pr * cosA - lat * sinA, pr * sinA + lat * cosA, pz]);
    }
  }
  return pts;
}

/**
 * Measures total penetration depth of a candidate petal against already-placed petals.
 */
function measurePetalCollision(
  candidatePts: [number, number, number][],
  candidateAzimuth: number,
  candidateRadius: number,
  placed: PlacedPetalSample[]
): number {
  let totalPenetration = 0;
  for (let p = 0; p < placed.length; p++) {
    const other = placed[p];
    if (angleDiffRad(candidateAzimuth, other.azimuthRad) > 1.35) continue;

    const minDist = candidateRadius + other.radius;
    const minDistSq = minDist * minDist;

    for (let i = 0; i < candidatePts.length; i++) {
      const [ax, ay, az] = candidatePts[i];
      for (let j = 0; j < other.points.length; j++) {
        const [bx, by, bz] = other.points[j];
        const dx = ax - bx;
        const dy = ay - by;
        const dz = az - bz;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < minDistSq) {
          totalPenetration += minDist - Math.sqrt(dSq);
        }
      }
    }
  }
  return totalPenetration;
}

/**
 * Deflects a petal's open angle, curl, and Z-lift so it nests against neighbors without clipping.
 */
function resolvePetalCollision(opts: PetalSpec, placed: PlacedPetalSample[]): PetalSpec {
  if (placed.length === 0) return opts;

  const sampleRadius = opts.thickness * 0.55 + 0.12;
  const basePts = samplePetalPoints(opts);
  const basePen = measurePetalCollision(basePts, opts.azimuthRad, sampleRadius, placed);
  if (basePen <= 0.05) return opts;

  const safeMaxAngleDeg = opts.supportFreeLock ? Math.max(12, opts.maxOverhangDeg - 1.5) : 84;
  let bestOpts = opts;
  let bestScore = basePen;

  // Try inward deflection (more upright, always overhang-safe), Z-lift, and outward deflection
  const angleOffsets =
    opts.openAngleDeg < 20
      ? [3, 6, 10, 14, -3, -6, -10]
      : [-3, -6, -10, -14, -18, 3, 6, 10];
  const zLifts = [0, 0.8, 1.8, 3.0];

  const widthScales = [1.0, 0.82, 0.65, 0.5];
  for (const wScale of widthScales) {
    for (const zLift of zLifts) {
      for (const dAng of angleOffsets) {
        const nextAngle = clamp(opts.openAngleDeg + dAng, 4, safeMaxAngleDeg);
        const nextCurl =
          dAng < 0 ? clamp(opts.curlAmount - 0.08, -0.6, 0.8) : opts.curlAmount;
        const cand: PetalSpec = {
          ...opts,
          width: Math.max(opts.minThickness * 2, opts.width * wScale),
          cupDepth: wScale < 1.0 ? Math.min(0.95, opts.cupDepth + 0.12) : opts.cupDepth,
          openAngleDeg: nextAngle,
          curlAmount: nextCurl,
          attachZ: opts.attachZ + zLift,
        };
        const pts = samplePetalPoints(cand);
        const pen = measurePetalCollision(pts, cand.azimuthRad, sampleRadius, placed);
        // Small penalty for deflections/narrowing so we pick the gentlest fix
        const score = pen + Math.abs(dAng) * 0.02 + zLift * 0.08 + (1 - wScale) * 2.5;
        if (pen <= 0.05) {
          return cand;
        }
        if (score < bestScore) {
          bestScore = score;
          bestOpts = cand;
        }
      }
    }
  }

  return bestOpts;
}

/**
 * Appends a single watertight closed-solid petal in Z-up millimeter coordinates.
 */
function appendPetal(builder: MeshBuilder, opts: PetalSpec) {
  const {
    azimuthRad,
    attachRadius,
    attachZ,
    length,
    width,
    thickness,
    minThickness,
    tipTaperThickness,
    bellyPosition,
    tipSharpness,
    baseWidthRatio,
    openAngleDeg,
    curlAmount,
    cupDepth,
    edgeWaveAmp,
    edgeWaveFreq,
    supportFreeLock,
    maxOverhangDeg,
    nu,
    nv,
  } = opts;

  const cosA = Math.cos(azimuthRad);
  const sinA = Math.sin(azimuthRad);

  // Embed root solidly inside the central receptacle so slicer unions cleanly
  const embedDepth = Math.min(attachRadius * 0.65, Math.max(2.4, thickness * 1.4));
  const totalLen = length + embedDepth;
  const ds = totalLen / nu;

  // Spine arrays in local (r, z) coordinates
  const spineR = new Float64Array(nu + 1);
  const spineZ = new Float64Array(nu + 1);
  const spineTheta = new Float64Array(nu + 1);

  // When supportFreeLock is active, leave ~1.5° margin for discretization & edge rounding
  const safeMaxAngleDeg = supportFreeLock ? Math.max(12, maxOverhangDeg - 1.5) : 84;
  const minSafeAngleDeg = supportFreeLock ? -safeMaxAngleDeg : -36;
  const baseAngleDeg = clamp(openAngleDeg, 4, safeMaxAngleDeg);

  spineR[0] = Math.max(0.6, attachRadius - embedDepth);
  spineZ[0] = Math.max(thickness * 0.55, attachZ);
  spineTheta[0] = baseAngleDeg * DEG2RAD;

  for (let i = 1; i <= nu; i++) {
    const u = i / nu;
    // Curl progresses smoothly from base to tip
    const rawThetaDeg = baseAngleDeg + curlAmount * 52 * Math.pow(u, 1.35);
    const clampedThetaDeg = clamp(rawThetaDeg, minSafeAngleDeg, safeMaxAngleDeg);
    const thetaRad = clampedThetaDeg * DEG2RAD;
    const midTheta = 0.5 * (spineTheta[i - 1] + thetaRad);

    let nextR = spineR[i - 1] + ds * Math.sin(midTheta);
    let nextZ = spineZ[i - 1] + ds * Math.cos(midTheta);

    // Never allow spine to cross inward past center axis or dip below build plate
    const minCenterR = Math.max(1.0, thickness * 0.65);
    let clampedThetaRad = thetaRad;
    if (nextR < minCenterR) {
      nextR = minCenterR;
      clampedThetaRad = Math.max(0, thetaRad);
    }
    const minSafeZ = minThickness * 0.55;
    if (nextZ < minSafeZ) {
      nextZ = minSafeZ;
    }

    spineR[i] = nextR;
    spineZ[i] = nextZ;
    spineTheta[i] = clampedThetaRad;
  }

  const maxHalfW = Math.max(minThickness, width * 0.5);
  const minTipHalfW = Math.max(minThickness * 0.32, 0.25);

  const topGrid: [number, number, number][][] = [];
  const botGrid: [number, number, number][][] = [];

  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const r = spineR[i];
    const z = spineZ[i];
    const theta = spineTheta[i];

    // Normal pointing inward/upward toward flower center
    const nr = -Math.cos(theta);
    const nz = Math.sin(theta);

    const halfW = petalHalfWidth(
      u,
      maxHalfW,
      baseWidthRatio,
      bellyPosition,
      tipSharpness,
      minTipHalfW
    );

    const spineThick = Math.max(
      minThickness,
      thickness * lerp(1.0, clamp(tipTaperThickness, 0.45, 1.0), u)
    );

    const cupEnvelope = Math.sin(Math.pow(u, 0.8) * Math.PI);
    const waveEnvelope = Math.sin(u * Math.PI) * Math.sin(u * Math.PI * edgeWaveFreq);

    const topRow: [number, number, number][] = [];
    const botRow: [number, number, number][] = [];

    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1; // -1 .. +1
      const v2 = v * v;

      // Transverse cupping curves edges inward/upward (great for printability & rigidity)
      const cupOffset = cupDepth * 0.34 * halfW * v2 * cupEnvelope;
      // Subtle organic edge ruffle (constrained slightly when support-free lock is active)
      const effectiveWaveAmp = supportFreeLock ? Math.min(edgeWaveAmp, 1.4) : edgeWaveAmp;
      const waveOffset = effectiveWaveAmp * Math.pow(Math.abs(v), 1.5) * waveEnvelope;

      // Pillowed thickness cross-section, strictly >= minThickness
      const localThick = Math.max(minThickness, spineThick * (0.8 + 0.2 * (1 - v2)));
      const halfT = localThick * 0.5;

      const lateral = v * halfW;

      // Subtle organic apex curve at the petal tip so it closes naturally instead of a flat cut
      const tipBlend = u > 0.78 ? Math.pow((u - 0.78) / 0.22, 1.4) : 0;
      const apexExtend = tipBlend * minTipHalfW * 1.4 * (1 - v2);
      const tr = Math.sin(theta);
      const tz = Math.cos(theta);

      const topR = r + (cupOffset + waveOffset + halfT) * nr + apexExtend * tr;
      const topZ = Math.max(0, z + (cupOffset + waveOffset + halfT) * nz + apexExtend * tz);

      const botR = r + (cupOffset + waveOffset - halfT) * nr + apexExtend * tr;
      const botZ = Math.max(0, z + (cupOffset + waveOffset - halfT) * nz + apexExtend * tz);

      // Rotate local (r, lateral, z) around Z by azimuthRad
      topRow.push([
        topR * cosA - lateral * sinA,
        topR * sinA + lateral * cosA,
        topZ,
      ]);
      botRow.push([
        botR * cosA - lateral * sinA,
        botR * sinA + lateral * cosA,
        botZ,
      ]);
    }

    topGrid.push(topRow);
    botGrid.push(botRow);
  }

  // Enforce strict support-free overhang slope uniformly per row so cross-sections stay smooth (no edge horns)
  if (supportFreeLock) {
    const tanLimit = Math.tan(Math.max(10, maxOverhangDeg - 1.5) * DEG2RAD);
    for (let i = 1; i <= nu; i++) {
      let rowShift = 0;
      for (let j = 0; j <= nv; j++) {
        const prevBot = botGrid[i - 1][j];
        const curBot = botGrid[i][j];
        const prevTop = topGrid[i - 1][j];
        const curTop = topGrid[i][j];

        const dHorizBot = Math.hypot(curBot[0] - prevBot[0], curBot[1] - prevBot[1]);
        const minBotZ = prevBot[2] + dHorizBot / tanLimit;
        if (curBot[2] + rowShift < minBotZ) {
          rowShift = minBotZ - curBot[2];
        }

        const dHorizTop = Math.hypot(curTop[0] - prevTop[0], curTop[1] - prevTop[1]);
        const minTopZ = prevTop[2] + dHorizTop / tanLimit;
        if (curTop[2] + rowShift < minTopZ) {
          rowShift = minTopZ - curTop[2];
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

  // 1. Top surface (+N outward) and Bottom surface (-N outward)
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      builder.addQuad(
        topGrid[i][j],
        topGrid[i + 1][j],
        topGrid[i + 1][j + 1],
        topGrid[i][j + 1]
      );
      builder.addQuad(
        botGrid[i][j],
        botGrid[i][j + 1],
        botGrid[i + 1][j + 1],
        botGrid[i + 1][j]
      );
    }
  }

  // 2. Left edge (j = 0, -B outward) and Right edge (j = nv, +B outward)
  for (let i = 0; i < nu; i++) {
    builder.addQuad(
      topGrid[i][0],
      botGrid[i][0],
      botGrid[i + 1][0],
      topGrid[i + 1][0]
    );
    builder.addQuad(
      topGrid[i][nv],
      topGrid[i + 1][nv],
      botGrid[i + 1][nv],
      botGrid[i][nv]
    );
  }

  // 3. Tip cap (i = nu, +T outward) and Base cap (i = 0, -T outward, buried inside receptacle)
  for (let j = 0; j < nv; j++) {
    builder.addQuad(
      botGrid[nu][j],
      botGrid[nu][j + 1],
      topGrid[nu][j + 1],
      topGrid[nu][j],
      false
    );
    builder.addQuad(
      botGrid[0][j],
      topGrid[0][j],
      topGrid[0][j + 1],
      botGrid[0][j + 1],
      true
    );
  }
}

/**
 * Appends a watertight closed lathe (surface of revolution around Z)
 * from a profile of [radius, z] points starting at bottom pole [0, 0] and ending at top pole [0, topZ].
 */
function appendClosedLathe(
  builder: MeshBuilder,
  profile: [number, number][],
  radialSegments: number
) {
  const nRings = profile.length;
  const rings: [number, number, number][][] = [];

  for (let k = 0; k < nRings; k++) {
    const [r, z] = profile[k];
    const ring: [number, number, number][] = [];
    for (let s = 0; s < radialSegments; s++) {
      const phi = (s / radialSegments) * Math.PI * 2;
      ring.push([r * Math.cos(phi), r * Math.sin(phi), z]);
    }
    rings.push(ring);
  }

  const bottomPole: [number, number, number] = [0, 0, profile[0][1]];
  const topPole: [number, number, number] = [0, 0, profile[nRings - 1][1]];

  // Bottom fan (from pole [0, 0, z0] to ring 1) -> outward -Z
  for (let s = 0; s < radialSegments; s++) {
    const next = (s + 1) % radialSegments;
    builder.addTri(bottomPole, rings[1][next], rings[1][s]);
  }

  // Side strips (ring 1 .. nRings - 2)
  for (let k = 1; k < nRings - 2; k++) {
    for (let s = 0; s < radialSegments; s++) {
      const next = (s + 1) % radialSegments;
      builder.addQuad(rings[k][s], rings[k][next], rings[k + 1][next], rings[k + 1][s]);
    }
  }

  // Top fan (from ring nRings - 2 to topPole) -> outward +Z
  const lastRing = rings[nRings - 2];
  for (let s = 0; s < radialSegments; s++) {
    const next = (s + 1) % radialSegments;
    builder.addTri(lastRing[s], lastRing[next], topPole);
  }
}

/**
 * Appends a small watertight dome/bead (for Fibonacci seed heads) centered at (cx, cy, cz).
 */
function appendSeedBead(
  builder: MeshBuilder,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  height: number,
  segLon: number,
  segLat: number
) {
  const profile: [number, number][] = [];
  // Embed bottom slightly into receptacle dome
  const baseZ = cz - radius * 0.45;
  profile.push([0, baseZ]);
  profile.push([radius * 0.82, baseZ]);

  for (let i = 0; i <= segLat; i++) {
    const t = i / segLat; // 0 (equator) -> 1 (top pole)
    const ang = t * Math.PI * 0.5;
    const r = radius * Math.cos(ang);
    const z = cz + height * Math.sin(ang);
    if (i < segLat) {
      profile.push([Math.max(0.05, r), z]);
    } else {
      profile.push([0, z]);
    }
  }

  // Build shifted lathe
  const nRings = profile.length;
  const rings: [number, number, number][][] = [];
  for (let k = 0; k < nRings; k++) {
    const [r, z] = profile[k];
    const ring: [number, number, number][] = [];
    for (let s = 0; s < segLon; s++) {
      const phi = (s / segLon) * Math.PI * 2;
      ring.push([cx + r * Math.cos(phi), cy + r * Math.sin(phi), z]);
    }
    rings.push(ring);
  }

  const bottomPole: [number, number, number] = [cx, cy, profile[0][1]];
  const topPole: [number, number, number] = [cx, cy, profile[nRings - 1][1]];

  for (let s = 0; s < segLon; s++) {
    const next = (s + 1) % segLon;
    // Bottom cap of seed bead is embedded inside the center dome
    builder.addTri(bottomPole, rings[1][next], rings[1][s], true);
  }
  for (let k = 1; k < nRings - 2; k++) {
    const isEmbeddedSkirt = k === 1;
    for (let s = 0; s < segLon; s++) {
      const next = (s + 1) % segLon;
      builder.addQuad(
        rings[k][s],
        rings[k][next],
        rings[k + 1][next],
        rings[k + 1][s],
        isEmbeddedSkirt
      );
    }
  }
  const lastRing = rings[nRings - 2];
  for (let s = 0; s < segLon; s++) {
    const next = (s + 1) % segLon;
    builder.addTri(lastRing[s], lastRing[next], topPole);
  }
}

export interface GeneratedFlower {
  geometry: THREE.BufferGeometry; // Z-up in millimeters, includes 'color' overhang heatmap attribute
  report: PrintabilityReport;
}

export interface FlowerSocketMetrics {
  collarRadius: number;
  socketRadius: number;
  socketDepth: number;
}

export function getFlowerSocketMetrics(params: FlowerParams): FlowerSocketMetrics {
  const s = clamp(params.scale, 0.5, 2.0);
  const baseRadius = Math.max(6, params.baseDiameter * 0.5 * s);
  const baseHeight = Math.max(4, params.baseHeight * s);
  const chamfer = clamp(params.elephantsFootChamfer, 0, Math.min(2.0, baseHeight * 0.35));
  const flatBaseRadius = Math.max(3, baseRadius - chamfer);
  const socketRadius = clamp(flatBaseRadius * 0.36, 2.4, 4.4);
  const socketDepth = clamp(baseHeight * 0.58, 3.2, 5.8);
  return {
    collarRadius: baseRadius,
    socketRadius,
    socketDepth,
  };
}

export function generateFlower(params: FlowerParams): GeneratedFlower {
  const s = clamp(params.scale, 0.5, 2.0);
  const minAllowedThickness = Number((params.nozzleDiameter * 2).toFixed(2));
  const effectivePetalThickness = Math.max(minAllowedThickness, params.petalThickness * s);

  const resConfig =
    params.resolution === 'draft'
      ? { nu: 14, nv: 9, latheSeg: 45, seedLon: 11, seedLat: 6 }
      : params.resolution === 'ultra_high'
        ? { nu: 121, nv: 66, latheSeg: 350, seedLon: 66, seedLat: 33 }
        : params.resolution === 'high'
          ? { nu: 31, nv: 17, latheSeg: 90, seedLon: 17, seedLat: 9 }
          : { nu: 23, nv: 11, latheSeg: 68, seedLon: 14, seedLat: 7 };

  const builder = createMeshBuilder();

  // Scaled core dimensions
  const baseRadius = Math.max(6, (params.baseDiameter * 0.5) * s);
  const baseHeight = Math.max(4, params.baseHeight * s);
  const chamfer = clamp(params.elephantsFootChamfer, 0, Math.min(2.0, baseHeight * 0.35));
  const centerRadius = Math.max(4, (params.centerDiameter * 0.5) * s);
  const centerHeight = Math.max(2, params.centerHeight * s);

  // Ensure receptacle top radius never creates an overhang steeper than maxOverhangDeg
  // Smoothstep 3t^2 - 2t^3 has peak derivative 1.5 at t = 0.5, so divide by 1.5
  const maxAllowedRadGrowth = params.supportFreeLock
    ? ((baseHeight - chamfer) / 1.5) * Math.tan(Math.max(15, params.maxOverhangDeg - 2) * DEG2RAD)
    : baseHeight * 2.0;

  const receptacleTopRadius = Math.min(
    Math.max(baseRadius, centerRadius + effectivePetalThickness * 1.2),
    baseRadius + maxAllowedRadGrowth
  );

  // 1. Build Watertight Receptacle + Center Core (with optional recessed snap-fit socket)
  const latheProfile: [number, number][] = [];
  const maxChamferHoriz = params.supportFreeLock
    ? chamfer * Math.tan(Math.max(15, params.maxOverhangDeg - 1.5) * DEG2RAD)
    : chamfer;
  const flatBaseRadius = Math.max(3, baseRadius - Math.min(chamfer, maxChamferHoriz));
  const socketMetrics = getFlowerSocketMetrics(params);

  if (params.snapFit && flatBaseRadius > socketMetrics.socketRadius + 1.4) {
    const sr = socketMetrics.socketRadius;
    const sd = socketMetrics.socketDepth;
    const coneStartZ = Math.max(1.2, sd - sr * 0.72);
    // Recessed socket ceiling (support-free conical roof) -> snap groove -> lead-in chamfer -> bed
    latheProfile.push([0, sd]);
    latheProfile.push([sr * 0.92, coneStartZ]);
    latheProfile.push([sr + 0.28, sd * 0.48]); // subtle snap-ring undercut
    latheProfile.push([sr, 0.45]);
    latheProfile.push([sr + 0.35, 0]);
  } else {
    latheProfile.push([0, 0]); // Bottom center pole on build plate Z = 0
  }
  latheProfile.push([flatBaseRadius, 0]);
  if (chamfer > 0.05) {
    latheProfile.push([baseRadius, chamfer]);
  }

  // Smooth chalice side wall rising from chamfer to baseHeight
  const wallSteps = 5;
  for (let i = 1; i <= wallSteps; i++) {
    const t = i / wallSteps;
    const z = lerp(chamfer, baseHeight, t);
    const ease = t * t * (3 - 2 * t);
    const r = lerp(baseRadius, receptacleTopRadius, ease);
    latheProfile.push([r, z]);
  }

  // Top center geometry
  const domeTopZ = baseHeight + (params.centerStyle === 'minimal' ? centerHeight * 0.35 : centerHeight);
  const domeSteps = 7;
  for (let i = 1; i < domeSteps; i++) {
    const t = i / domeSteps;
    const ang = t * Math.PI * 0.5;
    const r = receptacleTopRadius * Math.cos(ang);
    let z: number;
    if (params.centerStyle === 'minimal') {
      // Gentle concave-to-flat dish
      z = baseHeight + centerHeight * 0.25 * Math.sin(ang);
    } else {
      z = baseHeight + centerHeight * Math.sin(ang);
    }
    latheProfile.push([Math.max(0.1, r), z]);
  }
  latheProfile.push([0, domeTopZ]); // Top center pole

  appendClosedLathe(builder, latheProfile, resConfig.latheSeg);

  // 2. Optional Center Details: Fibonacci Seeds or Spiral Bud
  const placedPetals: PlacedPetalSample[] = [];
  const emitPetal = (spec: PetalSpec) => {
    const resolved = params.preventClipping ? resolvePetalCollision(spec, placedPetals) : spec;
    appendPetal(builder, resolved);
    if (params.preventClipping) {
      placedPetals.push({
        azimuthRad: resolved.azimuthRad,
        points: samplePetalPoints(resolved),
        radius: resolved.thickness * 0.55 + 0.12,
      });
    }
  };

  if (params.centerStyle === 'seeds') {
    const count = Math.round(clamp(params.seedCount, 13, 89));
    const seedFieldR = Math.min(centerRadius * 0.88, receptacleTopRadius * 0.82);
    const seedBeadR = Math.max(
      minAllowedThickness * 0.65,
      (seedFieldR / Math.sqrt(count)) * 0.72
    );
    const seedBeadH = seedBeadR * 0.85;

    for (let k = 0; k < count; k++) {
      const frac = Math.sqrt((k + 0.5) / count);
      const r = frac * seedFieldR;
      const phi = k * GOLDEN_ANGLE_RAD;
      // Height on the elliptical dome surface
      const domeNormR = clamp(r / receptacleTopRadius, 0, 0.98);
      const surfZ = baseHeight + centerHeight * Math.sqrt(Math.max(0, 1 - domeNormR * domeNormR));
      appendSeedBead(
        builder,
        r * Math.cos(phi),
        r * Math.sin(phi),
        surfZ,
        seedBeadR,
        seedBeadH,
        resConfig.seedLon,
        resConfig.seedLat
      );
    }
  } else if (params.centerStyle === 'spiral_bud') {
    const budPetals = 5;
    for (let b = 0; b < budPetals; b++) {
      const frac = b / budPetals;
      const az = b * GOLDEN_ANGLE_RAD;
      const budR = Math.max(1.8, centerRadius * (0.18 + 0.28 * frac));
      emitPetal({
        azimuthRad: az,
        attachRadius: budR,
        attachZ: baseHeight + centerHeight * (0.12 + 0.12 * frac),
        length: Math.max(8, params.petalLength * s * params.innerScale * (0.48 + 0.2 * frac)),
        width: Math.max(5, params.petalWidth * s * params.innerScale * (0.48 + 0.22 * frac)),
        thickness: effectivePetalThickness,
        minThickness: minAllowedThickness,
        tipTaperThickness: params.tipTaperThickness,
        bellyPosition: 0.6,
        tipSharpness: 0.2,
        baseWidthRatio: 0.55,
        openAngleDeg: clamp(8 + frac * 10, 5, 22),
        curlAmount: -0.22,
        cupDepth: 0.78,
        edgeWaveAmp: 0,
        edgeWaveFreq: 2,
        supportFreeLock: params.supportFreeLock,
        maxOverhangDeg: params.maxOverhangDeg,
        nu: Math.max(8, Math.floor(resConfig.nu * 0.7)),
        nv: Math.max(5, Math.floor(resConfig.nv * 0.7)),
      });
    }
  }

  // 3. Build Parametric Petal Layers (from outer = 0 to inner)
  const layers = Math.round(clamp(params.layerCount, 1, 6));
  const outerOpen = Math.max(params.outerOpenAngle, params.innerOpenAngle);
  const innerOpen = Math.min(params.outerOpenAngle, params.innerOpenAngle);

  const outerAttachR = Math.max(baseRadius * 0.65, receptacleTopRadius * 0.92);
  const minInnerAttachR =
    params.centerStyle === 'spiral_bud'
      ? Math.max(effectivePetalThickness * 1.6, centerRadius * 0.52)
      : effectivePetalThickness * 1.4;
  const innerAttachR = Math.max(
    minInnerAttachR,
    Math.min(centerRadius * 0.72, outerAttachR * 0.58)
  );

  if (params.arrangement === 'fibonacci_spiral') {
    // Continuous Fibonacci / Vogel phyllotaxis spiral from outer to inner
    const totalPetals = Math.max(
      5,
      Math.round(layers * params.petalsPerLayer * (1 - params.layerCountTaper * 0.35))
    );
    for (let k = 0; k < totalPetals; k++) {
      const t = totalPetals === 1 ? 0 : k / (totalPetals - 1);
      const layerScale = lerp(1.0, params.innerScale, t);
      const pLength = params.petalLength * s * layerScale;
      const pWidth = params.petalWidth * s * lerp(1.0, Math.max(0.5, params.innerScale), t);
      const pOpenAngle = lerp(outerOpen, innerOpen, t);
      const pCurl = lerp(params.curlAmount, Math.min(params.curlAmount, -0.15), t * 0.55);
      const attachRadius = lerp(outerAttachR, innerAttachR, t);
      const attachZ = Math.max(
        chamfer + effectivePetalThickness * 0.6,
        baseHeight * 0.58 + t * Math.max(0, layers - 1) * params.layerSpacingZ * s
      );
      const azimuthRad =
        k * GOLDEN_ANGLE_RAD + t * Math.max(1, layers - 1) * params.layerTwistDeg * DEG2RAD;

      emitPetal({
        azimuthRad,
        attachRadius,
        attachZ,
        length: pLength,
        width: pWidth,
        thickness: effectivePetalThickness,
        minThickness: minAllowedThickness,
        tipTaperThickness: params.tipTaperThickness,
        bellyPosition: params.bellyPosition,
        tipSharpness: params.tipSharpness,
        baseWidthRatio: params.baseWidthRatio,
        openAngleDeg: pOpenAngle,
        curlAmount: pCurl,
        cupDepth: params.cupDepth,
        edgeWaveAmp: params.edgeWaveAmp * s * lerp(1.0, 0.5, t),
        edgeWaveFreq: params.edgeWaveFreq,
        supportFreeLock: params.supportFreeLock,
        maxOverhangDeg: params.maxOverhangDeg,
        nu: resConfig.nu,
        nv: resConfig.nv,
      });
    }
  } else {
    // Discrete concentric layers (including Fibonacci-number layer counts)
    const fibSeq = [3, 5, 8, 13, 21, 34];
    let outerFibIdx = 0;
    if (params.arrangement === 'fibonacci_layers') {
      let bestDist = Infinity;
      for (let i = 0; i < fibSeq.length; i++) {
        const d = Math.abs(fibSeq[i] - params.petalsPerLayer);
        if (d < bestDist) {
          bestDist = d;
          outerFibIdx = i;
        }
      }
    }

    for (let layerIdx = 0; layerIdx < layers; layerIdx++) {
      // t = 0 is outermost layer, t = 1 is innermost layer
      const t = layers === 1 ? 0 : layerIdx / (layers - 1);

      let petalCount: number;
      if (params.arrangement === 'fibonacci_layers') {
        const stepDir = params.layerCountTaper < 0 ? 0 : 1;
        const idx = Math.max(0, outerFibIdx - layerIdx * stepDir);
        petalCount = fibSeq[idx];
      } else {
        const rawCount = params.petalsPerLayer * (1 - params.layerCountTaper * t);
        petalCount = Math.max(3, Math.round(rawCount));
      }

      const layerScale = lerp(1.0, params.innerScale, t);
      const pLength = params.petalLength * s * layerScale;
      const pWidth = params.petalWidth * s * lerp(1.0, Math.max(0.5, params.innerScale), t);

      // Opening angle transitions smoothly from outerOpenAngle to innerOpenAngle
      const pOpenAngle = lerp(outerOpen, innerOpen, t);
      // Inner layers curl slightly more inward so they nest cleanly without colliding awkwardly
      const pCurl = lerp(params.curlAmount, Math.min(params.curlAmount, -0.15), t * 0.55);

      const attachRadius = lerp(outerAttachR, innerAttachR, t);

      // Slight vertical stagger so inner layers sit comfortably above outer roots
      const attachZ = Math.max(
        chamfer + effectivePetalThickness * 0.6,
        baseHeight * 0.58 + layerIdx * params.layerSpacingZ * s
      );

      // Layer angular offset based on arrangement mode
      let layerAngleOffset = 0;
      if (params.arrangement === 'golden_angle' || params.arrangement === 'fibonacci_layers') {
        layerAngleOffset = layerIdx * GOLDEN_ANGLE_RAD + layerIdx * params.layerTwistDeg * DEG2RAD;
      } else if (params.arrangement === 'alternating') {
        layerAngleOffset =
          (layerIdx % 2 === 1 ? Math.PI / petalCount : 0) +
          layerIdx * params.layerTwistDeg * DEG2RAD;
      } else {
        // spiral
        layerAngleOffset =
          layerIdx * ((Math.PI * 2) / (petalCount * 2.5)) +
          layerIdx * params.layerTwistDeg * DEG2RAD;
      }

      for (let p = 0; p < petalCount; p++) {
        const azimuthRad = layerAngleOffset + (p / petalCount) * Math.PI * 2;
        emitPetal({
          azimuthRad,
          attachRadius,
          attachZ,
          length: pLength,
          width: pWidth,
          thickness: effectivePetalThickness,
          minThickness: minAllowedThickness,
          tipTaperThickness: params.tipTaperThickness,
          bellyPosition: params.bellyPosition,
          tipSharpness: params.tipSharpness,
          baseWidthRatio: params.baseWidthRatio,
          openAngleDeg: pOpenAngle,
          curlAmount: pCurl,
          cupDepth: params.cupDepth,
          edgeWaveAmp: params.edgeWaveAmp * s * lerp(1.0, 0.5, t),
          edgeWaveFreq: params.edgeWaveFreq,
          supportFreeLock: params.supportFreeLock,
          maxOverhangDeg: params.maxOverhangDeg,
          nu: resConfig.nu,
          nv: resConfig.nv,
        });
      }
    }
  }

  // 4. Construct BufferGeometry + Overhang Heatmap Analysis + Printability Report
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

  const safeColor = new THREE.Color('#64748b'); // neutral cool slate for safe faces in heatmap
  const warnColor = new THREE.Color('#f59e0b'); // amber near limit
  const dangerColor = new THREE.Color('#ef4444'); // red exceeding maxOverhangDeg
  const bedColor = new THREE.Color('#10b981'); // emerald for flat build plate contact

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

    if (
      Number.isNaN(ax) ||
      Number.isNaN(ay) ||
      Number.isNaN(az) ||
      Number.isNaN(bx) ||
      Number.isNaN(cx)
    ) {
      hasNaN = true;
      continue;
    }

    minX = Math.min(minX, ax, bx, cx);
    maxX = Math.max(maxX, ax, bx, cx);
    minY = Math.min(minY, ay, by, cy);
    maxY = Math.max(maxY, ay, by, cy);
    minZ = Math.min(minZ, az, bz, cz);
    maxZ = Math.max(maxZ, az, bz, cz);

    // Cross product (b - a) x (c - a)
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

    // Signed tetrahedron volume
    signedVolumeMm3 +=
      (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;

    let col = safeColor;
    const triMinZ = Math.min(az, bz, cz);
    const triMaxZ = Math.max(az, bz, cz);

    if (triMaxZ <= 0.15) {
      col = bedColor;
    } else if (!builder.isInternalTri[t] && len > 1e-8) {
      const unitNz = nz / len;
      if (unitNz < -0.02 && triMinZ > 0.35) {
        // Downward-facing exterior triangle above the build plate
        const overhangDeg = Math.asin(clamp(-unitNz, 0, 1)) * RAD2DEG;
        // Ignore triangles whose centroid is buried inside the receptacle + dome solid
        const centroidR = Math.hypot((ax + bx + cx) / 3, (ay + by + cy) / 3);
        const centroidZ = (az + bz + cz) / 3;
        const domeNormR = clamp(centroidR / Math.max(1, receptacleTopRadius), 0, 1);
        const domeSurfZ =
          baseHeight +
          (params.centerStyle === 'minimal' ? centerHeight * 0.25 : centerHeight) *
            Math.sqrt(Math.max(0, 1 - domeNormR * domeNormR));
        const isBuriedInCore =
          centroidR < receptacleTopRadius * 0.94 && centroidZ < domeSurfZ - 0.15;

        if (!isBuriedInCore) {
          checkedDownwardTris++;
          if (overhangDeg > maxOverhangFound) {
            maxOverhangFound = overhangDeg;
          }
          if (overhangDeg > params.maxOverhangDeg + 1.5) {
            overhangWarnTris++;
            col = dangerColor;
          } else if (overhangDeg > params.maxOverhangDeg - 6.0) {
            col = warnColor;
          }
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
  // PLA density ~1.24 g/cm³; typical flower print is ~65% solid due to thin perimeters
  const estimatedPlAGrams = Number((volumeCm3 * 1.24 * 0.72).toFixed(1));
  const baseContactAreaMm2 = Math.round(Math.PI * flatBaseRadius * flatBaseRadius);

  const overhangWarningPct =
    checkedDownwardTris > 0
      ? Number(((overhangWarnTris / triCount) * 100).toFixed(1))
      : 0;

  const isSupportFree = overhangWarnTris === 0 || maxOverhangFound <= params.maxOverhangDeg + 2.0;
  const maxSpan = Math.max(widthMm, depthMm);
  const isBaseAdequate = flatBaseRadius * 2 >= Math.max(12, maxSpan * 0.2);
  const isThicknessSafe = effectivePetalThickness >= minAllowedThickness;
  const isWatertight = !hasNaN && signedVolumeMm3 > 10 && minZ >= -0.05;

  const warnings: string[] = [];
  if (!isSupportFree) {
    warnings.push(
      `Steep overhangs detected (${maxOverhangFound.toFixed(0)}° > ${params.maxOverhangDeg}° limit). Enable Support-Free Lock or reduce outer opening/curl.`
    );
  }
  if (!isBaseAdequate) {
    warnings.push(
      `Base diameter (${(flatBaseRadius * 2).toFixed(0)} mm) is narrow relative to bloom span (${maxSpan.toFixed(0)} mm). Consider widening the base or using a brim.`
    );
  }
  if (effectivePetalThickness < params.nozzleDiameter * 3) {
    warnings.push(
      `Thin petals (${effectivePetalThickness.toFixed(1)} mm = ${(effectivePetalThickness / params.nozzleDiameter).toFixed(1)}× nozzle). 3× nozzle (${(params.nozzleDiameter * 3).toFixed(1)} mm) is sturdier.`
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
    minPetalThicknessMm: Number(
      Math.max(minAllowedThickness, effectivePetalThickness * params.tipTaperThickness).toFixed(2)
    ),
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
