import * as THREE from 'three';
import { PrintabilityReport } from '../types/flower';
import { VaseParams } from '../types/vase';
import {
  buildAnalyzedGeometry,
  clamp,
  createMeshBuilder,
  DEG2RAD,
  GOLDEN_ANGLE_RAD,
  lerp,
} from './meshUtils';

export interface GeneratedVase {
  geometry: THREE.BufferGeometry;
  report: PrintabilityReport;
  neckInnerRadiusMm: number;
  heightMm: number;
  innerProfileR: number[]; // minimum inner radius at each zStep from 0..heightMm
}

interface VoronoiSeed {
  phi: number;
  zNorm: number;
}

function createVoronoiSeeds(count: number): VoronoiSeed[] {
  const seeds: VoronoiSeed[] = [];
  for (let i = 0; i < count; i++) {
    const zNorm = (i + 0.5) / count;
    const phi = (i * GOLDEN_ANGLE_RAD) % (Math.PI * 2);
    seeds.push({ phi, zNorm });
  }
  return seeds;
}

function voronoiRelief(
  phi: number,
  zNorm: number,
  seeds: VoronoiSeed[],
  aspectRatio: number
): number {
  let d1 = Infinity;
  let d2 = Infinity;
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i];
    let dPhi = Math.abs(phi - s.phi);
    if (dPhi > Math.PI) dPhi = Math.PI * 2 - dPhi;
    const dz = (zNorm - s.zNorm) * aspectRatio;
    const d = Math.hypot(dPhi, dz);
    if (d < d1) {
      d2 = d1;
      d1 = d;
    } else if (d < d2) {
      d2 = d;
    }
  }
  // 0 on cell boundaries (ridges), 1 inside cell centers (recessed)
  const edge = clamp((d2 - d1) / 0.24, 0, 1);
  return 1 - edge * edge * (3 - 2 * edge);
}

function sampleCrossSection(samples: number[], angleRad: number): number {
  const n = samples.length;
  if (n === 0) return 1;
  const twoPi = Math.PI * 2;
  const wrapped = ((angleRad % twoPi) + twoPi) % twoPi;
  const pos = (wrapped / twoPi) * n;
  const i0 = Math.floor(pos) % n;
  const i1 = (i0 + 1) % n;
  const frac = pos - Math.floor(pos);
  return lerp(samples[i0], samples[i1], frac);
}

/**
 * Evaluates the smooth base silhouette radius R(t) for t in [0..1].
 */
function evalBaseProfile(t: number, params: VaseParams): number {
  const baseR = params.baseDiameter * 0.5;
  const bellyR = params.bellyDiameter * 0.5;
  const neckR = params.neckDiameter * 0.5;
  const rimR = neckR + params.rimFlare;
  const bellyT = clamp(params.bellyHeightRatio, 0.2, 0.75);
  const neckT = 0.86;

  if (t <= bellyT) {
    const f = t / bellyT;
    const ease = f * f * (3 - 2 * f);
    return lerp(baseR, bellyR, ease);
  } else if (t <= neckT) {
    const f = (t - bellyT) / (neckT - bellyT);
    const ease = f * f * (3 - 2 * f);
    return lerp(bellyR, neckR, ease);
  } else {
    const f = (t - neckT) / (1 - neckT);
    const ease = f * f * (3 - 2 * f);
    return lerp(neckR, rimR, ease);
  }
}

function remeshAndSmoothBuilder(builder: ReturnType<typeof createMeshBuilder>, passes: number) {
  const rawPos = builder.positions;
  const rawInternal = builder.isInternalTri;
  const rawTriCount = Math.floor(rawPos.length / 9);
  if (rawTriCount === 0) return;

  // 1. Weld coincident vertices into an indexed mesh
  const vertMap = new Map<string, number>();
  const verts: [number, number, number][] = [];
  const tris: [number, number, number][] = [];
  const triInternals: boolean[] = [];

  const getOrAddVert = (x: number, y: number, z: number): number => {
    const key = `${Math.round(x * 500)}_${Math.round(y * 500)}_${Math.round(z * 500)}`;
    const existing = vertMap.get(key);
    if (existing !== undefined) return existing;
    const idx = verts.length;
    verts.push([x, y, z]);
    vertMap.set(key, idx);
    return idx;
  };

  for (let t = 0; t < rawTriCount; t++) {
    const i = t * 9;
    const a = getOrAddVert(rawPos[i], rawPos[i + 1], rawPos[i + 2]);
    const b = getOrAddVert(rawPos[i + 3], rawPos[i + 4], rawPos[i + 5]);
    const c = getOrAddVert(rawPos[i + 6], rawPos[i + 7], rawPos[i + 8]);
    tris.push([a, b, c]);
    triInternals.push(Boolean(rawInternal[t]));
  }

  // 2. Subdivide 1-to-4 if mesh is modest in size for a visibly smoother remesh
  let activeTris = tris;
  let activeInternals = triInternals;
  if (rawTriCount <= 40000) {
    const midCache = new Map<string, number>();
    const getMid = (u: number, v: number): number => {
      const key = u < v ? `${u}_${v}` : `${v}_${u}`;
      const cached = midCache.get(key);
      if (cached !== undefined) return cached;
      const va = verts[u];
      const vb = verts[v];
      const idx = verts.length;
      verts.push([(va[0] + vb[0]) * 0.5, (va[1] + vb[1]) * 0.5, (va[2] + vb[2]) * 0.5]);
      midCache.set(key, idx);
      return idx;
    };

    const subTris: [number, number, number][] = [];
    const subInternals: boolean[] = [];
    for (let t = 0; t < tris.length; t++) {
      const [a, b, c] = tris[t];
      const internal = triInternals[t];
      const ab = getMid(a, b);
      const bc = getMid(b, c);
      const ca = getMid(c, a);
      subTris.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
      subInternals.push(internal, internal, internal, internal);
    }
    activeTris = subTris;
    activeInternals = subInternals;
  }

  // 3. Build vertex adjacency for Taubin (lambda / mu) smoothing
  const adj: Set<number>[] = Array.from({ length: verts.length }, () => new Set<number>());
  for (const [a, b, c] of activeTris) {
    adj[a].add(b);
    adj[a].add(c);
    adj[b].add(a);
    adj[b].add(c);
    adj[c].add(a);
    adj[c].add(b);
  }

  const pinnedBase = verts.map((v) => v[2] <= 0.05);
  const nextVerts: [number, number, number][] = verts.map((v) => [v[0], v[1], v[2]]);

  const stepTaubin = (factor: number) => {
    for (let i = 0; i < verts.length; i++) {
      const neighbors = adj[i];
      if (neighbors.size === 0) continue;
      let sx = 0,
        sy = 0,
        sz = 0;
      for (const n of neighbors) {
        sx += verts[n][0];
        sy += verts[n][1];
        sz += verts[n][2];
      }
      const inv = 1 / neighbors.size;
      const dx = sx * inv - verts[i][0];
      const dy = sy * inv - verts[i][1];
      const dz = sz * inv - verts[i][2];
      nextVerts[i][0] = verts[i][0] + factor * dx;
      nextVerts[i][1] = verts[i][1] + factor * dy;
      nextVerts[i][2] = pinnedBase[i] ? 0 : Math.max(0, verts[i][2] + factor * dz);
    }
    for (let i = 0; i < verts.length; i++) {
      verts[i][0] = nextVerts[i][0];
      verts[i][1] = nextVerts[i][1];
      verts[i][2] = nextVerts[i][2];
    }
  };

  const count = Math.round(clamp(passes, 1, 5));
  for (let p = 0; p < count; p++) {
    stepTaubin(0.52);
    stepTaubin(-0.54);
  }

  // 4. Write smoothed triangles back into builder
  builder.positions.length = 0;
  builder.isInternalTri.length = 0;
  for (let t = 0; t < activeTris.length; t++) {
    const [a, b, c] = activeTris[t];
    builder.addTri(verts[a], verts[b], verts[c], activeInternals[t]);
  }
}

export function generateVase(params: VaseParams): GeneratedVase {
  const minAllowedWall = Number((params.nozzleDiameter * 2).toFixed(2));
  const wallThickness = Math.max(minAllowedWall, params.wallThickness);
  const height = clamp(params.height, 60, 260);

  const baseRes =
    params.resolution === 'ultra_high'
      ? { zSteps: 160, radialSegs: 192 }
      : params.resolution === 'high'
        ? { zSteps: 102, radialSegs: 119 }
        : { zSteps: 68, radialSegs: 85 };

  // Spiralize / Vase Mode prints a single continuous outer contour, so boost mesh density for smoother curves
  const vaseBoost = params.spiralVaseMode ? 1.45 : 1.0;
  const zSteps = Math.round(baseRes.zSteps * vaseBoost);
  const radialSegs = Math.round(baseRes.radialSegs * vaseBoost);

  // 1. Compute base profile radii and enforce support-free overhang slope
  const baseProfileR = new Float64Array(zSteps + 1);
  const dz = height / zSteps;
  const maxStepDr = params.supportFreeLock
    ? dz * Math.tan(Math.max(15, params.maxOverhangDeg - 2.0) * DEG2RAD)
    : Infinity;

  baseProfileR[0] = Math.max(12, params.baseDiameter * 0.5);
  for (let i = 1; i <= zSteps; i++) {
    const t = i / zSteps;
    let r = Math.max(10, evalBaseProfile(t, params));
    if (params.supportFreeLock) {
      const dr = r - baseProfileR[i - 1];
      if (dr > maxStepDr) {
        r = baseProfileR[i - 1] + maxStepDr;
      } else if (dr < -maxStepDr) {
        r = baseProfileR[i - 1] - maxStepDr;
      }
    }
    baseProfileR[i] = r;
  }

  const voronoiSeeds =
    params.surfaceStyle === 'voronoi'
      ? createVoronoiSeeds(Math.round(clamp(params.voronoiCells, 12, 72)))
      : [];
  const aspectRatio = height / Math.max(20, params.bellyDiameter * 0.5);

  const builder = createMeshBuilder();
  const outerRings: [number, number, number][][] = [];
  const innerRings: [number, number, number][][] = [];

  const twistRad = params.twistDeg * DEG2RAD;
  const maxReliefSlopeDr = params.supportFreeLock ? maxStepDr * 0.85 : Infinity;

  // Track previous ring's radius per angle to enforce overhang on surface patterns too
  const prevOuterR = new Float64Array(radialSegs);
  for (let s = 0; s < radialSegs; s++) {
    prevOuterR[s] = baseProfileR[0];
  }

  for (let i = 0; i <= zSteps; i++) {
    const t = i / zSteps;
    const z = t * height;
    const baseR = baseProfileR[i];
    // Fade surface pattern smoothly at bottom (t<0.06) and top rim (t>0.94)
    const env = Math.sin(clamp((t - 0.03) / 0.94, 0, 1) * Math.PI);

    const outerRing: [number, number, number][] = [];
    const innerRing: [number, number, number][] = [];

    for (let s = 0; s < radialSegs; s++) {
      const phi = (s / radialSegs) * Math.PI * 2;
      let offset = 0;
      let rOut = baseR;
      let rIn = Math.max(4, baseR - wallThickness);

      if (params.surfaceStyle === 'custom_sketch' && params.customCrossSection.length > 2) {
        const mult = clamp(
          sampleCrossSection(params.customCrossSection, phi + t * twistRad),
          0.45,
          1.65
        );
        rOut = Math.max(8, baseR * mult);
        rIn = Math.max(4, rOut - wallThickness);
      } else {
        if (params.surfaceStyle === 'spiral_ribs') {
          const ribPhase = params.ribCount * (phi + t * twistRad);
          offset = params.ribDepth * 0.5 * (1 + Math.cos(ribPhase)) * env;
        } else if (params.surfaceStyle === 'wavy') {
          const wave = Math.sin(t * params.waveFreq * Math.PI * 2);
          const lobe = 0.7 + 0.3 * Math.cos(3 * phi + t * twistRad);
          offset = params.waveAmp * wave * lobe * env;
        } else if (params.surfaceStyle === 'voronoi') {
          const ridge = voronoiRelief(phi, t, voronoiSeeds, aspectRatio);
          offset = params.voronoiDepth * ridge * env;
        }
        rOut = Math.max(8, baseR + offset);
        rIn = Math.max(4, baseR - wallThickness + offset * 0.25);
      }

      if (i > 0 && params.supportFreeLock) {
        const dr = rOut - prevOuterR[s];
        if (dr > maxReliefSlopeDr) rOut = prevOuterR[s] + maxReliefSlopeDr;
        else if (dr < -maxReliefSlopeDr) rOut = prevOuterR[s] - maxReliefSlopeDr;
        if (params.surfaceStyle === 'custom_sketch') {
          rIn = Math.max(4, rOut - wallThickness);
        }
      }
      prevOuterR[s] = rOut;

      outerRing.push([rOut * Math.cos(phi), rOut * Math.sin(phi), z]);
      innerRing.push([rIn * Math.cos(phi), rIn * Math.sin(phi), z]);
    }

    outerRings.push(outerRing);
    innerRings.push(innerRing);
  }

  // Bottom face at Z = 0
  const botPole: [number, number, number] = [0, 0, 0];
  for (let s = 0; s < radialSegs; s++) {
    const next = (s + 1) % radialSegs;
    builder.addTri(botPole, outerRings[0][next], outerRings[0][s]);
  }

  // Outer wall
  for (let i = 0; i < zSteps; i++) {
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      builder.addQuad(
        outerRings[i][s],
        outerRings[i][next],
        outerRings[i + 1][next],
        outerRings[i + 1][s]
      );
    }
  }

  if (params.spiralVaseMode) {
    // Solid flat top cap for slicer Spiralize / Vase Mode
    const topPole: [number, number, number] = [0, 0, height];
    const topRing = outerRings[zSteps];
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      builder.addTri(topRing[s], topRing[next], topPole);
    }
  } else {
    // Hollow interior: rim ring + inner wall + solid floor
    const floorThick = Math.max(2.4, wallThickness);
    const floorIdx = Math.max(1, Math.min(zSteps - 2, Math.round(floorThick / dz)));

    // Top rim connecting outerRings[zSteps] to innerRings[zSteps]
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      builder.addQuad(
        outerRings[zSteps][s],
        outerRings[zSteps][next],
        innerRings[zSteps][next],
        innerRings[zSteps][s]
      );
    }

    // Inner wall (inward-facing normals)
    for (let i = floorIdx; i < zSteps; i++) {
      for (let s = 0; s < radialSegs; s++) {
        const next = (s + 1) % radialSegs;
        builder.addQuad(
          innerRings[i][next],
          innerRings[i][s],
          innerRings[i + 1][s],
          innerRings[i + 1][next],
          true
        );
      }
    }

    // Inner floor pole (+Z normal)
    const floorPole: [number, number, number] = [0, 0, floorIdx * dz];
    const floorRing = innerRings[floorIdx];
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      builder.addTri(floorRing[s], floorRing[next], floorPole, true);
    }
  }

  if (params.smoothRemesh) {
    remeshAndSmoothBuilder(builder, params.smoothPasses);
  }

  // Find minimum neck inner radius & per-height inner profile for bouquet fitting
  let minNeckR = Infinity;
  for (let i = Math.floor(zSteps * 0.65); i <= zSteps; i++) {
    const r = baseProfileR[i] - wallThickness;
    if (r < minNeckR) minNeckR = r;
  }

  const innerProfileR: number[] = [];
  for (let i = 0; i <= zSteps; i++) {
    let minRAtZ = Infinity;
    for (let s = 0; s < radialSegs; s++) {
      const [ix, iy] = innerRings[i][s];
      const r = Math.hypot(ix, iy);
      if (r < minRAtZ) minRAtZ = r;
    }
    innerProfileR.push(Math.max(4, minRAtZ));
  }

  const { geometry, report } = buildAnalyzedGeometry(builder, {
    maxOverhangDeg: params.maxOverhangDeg,
    nozzleDiameter: params.nozzleDiameter,
    minWallMm: wallThickness,
    flatBaseRadiusMm: baseProfileR[0],
    supportFreeLock: params.supportFreeLock,
  });

  return {
    geometry,
    report,
    neckInnerRadiusMm: Math.max(8, minNeckR),
    heightMm: height,
    innerProfileR,
  };
}
