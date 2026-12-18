import * as THREE from 'three';
import { BouquetParams } from '../types/studio';
import { evalStemCenterX, StemCollisionPoint } from './stemGenerator';
import { clamp, DEG2RAD, GOLDEN_ANGLE_RAD } from './meshUtils';

export interface BouquetPlacement {
  stemMatrix: THREE.Matrix4;
  flowerMatrix: THREE.Matrix4;
}

export interface BouquetLayoutResult {
  placements: BouquetPlacement[];
  hasClipping: boolean;
  warnings: string[];
}

export interface BouquetPlacementOptions {
  vaseHeightMm: number;
  neckInnerRadiusMm: number;
  innerProfileR?: number[];
  stemLengthMm: number;
  stemRadiusMm?: number;
  stemCurveAmount?: number;
  stemSamples?: StemCollisionPoint[];
  flowerRadiusMm?: number;
  flowerHeightMm?: number;
  slotFlowerRadiiMm?: number[];
  slotFlowerHeightsMm?: number[];
}

function sampleVaseInnerRadius(
  z: number,
  vaseHeightMm: number,
  neckInnerRadiusMm: number,
  innerProfileR?: number[]
): number {
  if (!innerProfileR || innerProfileR.length === 0) return neckInnerRadiusMm;
  const t = clamp(z / Math.max(1, vaseHeightMm), 0, 1);
  const pos = t * (innerProfileR.length - 1);
  const i0 = Math.floor(pos);
  const i1 = Math.min(innerProfileR.length - 1, i0 + 1);
  const frac = pos - i0;
  return innerProfileR[i0] + (innerProfileR[i1] - innerProfileR[i0]) * frac;
}

interface StemPose {
  az: number;
  spin: number;
  tiltRad: number;
  neckOffsetR: number;
  tangentOffset: number;
  extraZ: number;
}

const _scratchStemMat = new THREE.Matrix4();
const _scratchTransMat = new THREE.Matrix4();
const _scratchRotZMat = new THREE.Matrix4();
const _scratchRotYMat = new THREE.Matrix4();
const _scratchRotSpinMat = new THREE.Matrix4();
const _scratchVec = new THREE.Vector3();

function buildStemMatrix(
  pose: StemPose,
  vaseHeightMm: number,
  stemLengthMm: number,
  flowerRadiusMm: number,
  outMatrix: THREE.Matrix4 = new THREE.Matrix4()
): {
  stemMatrix: THREE.Matrix4;
  baseX: number;
  baseY: number;
  baseZ: number;
  cosA: number;
  sinA: number;
  cosT: number;
  sinT: number;
  topZ: number;
} {
  const vaseFloorZ = 5;
  const cosT = Math.cos(pose.tiltRad);
  const sinT = Math.sin(pose.tiltRad);

  // At least 60% of the stem must stay inside the vase (z <= vaseHeightMm)
  const maxBaseZFor60Pct = Math.max(vaseFloorZ, vaseHeightMm - 0.6 * stemLengthMm * cosT);
  const minRimClearZ = vaseHeightMm + flowerRadiusMm * sinT + 4;
  const minTopZ = Math.max(minRimClearZ, vaseFloorZ + stemLengthMm * cosT);
  const rawBaseZ = minTopZ - stemLengthMm * cosT + pose.extraZ;
  const baseZ = clamp(rawBaseZ, vaseFloorZ, maxBaseZFor60Pct);
  const topZ = baseZ + stemLengthMm * cosT;

  const zNeck = vaseHeightMm * 0.9;
  const sNeck = clamp((zNeck - baseZ) / Math.max(0.1, cosT), 0, stemLengthMm);
  const baseR = pose.neckOffsetR - sNeck * sinT;

  const cosA = Math.cos(pose.az);
  const sinA = Math.sin(pose.az);
  const baseX = baseR * cosA - pose.tangentOffset * sinA;
  const baseY = baseR * sinA + pose.tangentOffset * cosA;

  outMatrix
    .identity()
    .multiply(_scratchTransMat.makeTranslation(baseX, baseY, baseZ))
    .multiply(_scratchRotZMat.makeRotationZ(pose.az))
    .multiply(_scratchRotYMat.makeRotationY(pose.tiltRad))
    .multiply(_scratchRotSpinMat.makeRotationZ(pose.spin));

  return { stemMatrix: outMatrix, baseX, baseY, baseZ, cosA, sinA, cosT, sinT, topZ };
}

function transformSamples(
  samples: StemCollisionPoint[],
  mat: THREE.Matrix4
): { x: number; y: number; z: number; r: number }[] {
  return samples.map((s) => {
    _scratchVec.set(s.x, s.y, s.z).applyMatrix4(mat);
    return { x: _scratchVec.x, y: _scratchVec.y, z: _scratchVec.z, r: s.r };
  });
}

function defaultShaftSamples(stemLen: number, stemR: number, stemCurve: number): StemCollisionPoint[] {
  const pts: StemCollisionPoint[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push({
      x: evalStemCenterX(t, stemLen, stemCurve),
      y: 0,
      z: t * stemLen,
      r: stemR,
    });
  }
  return pts;
}

/**
 * Optimizes 1..6 stem+flower orientations inside the vase to minimize all clipping,
 * and reports warnings if the vase is too small for a collision-free fit.
 */
export function analyzeAndComputeBouquetPlacements(
  bouquet: BouquetParams,
  opts: BouquetPlacementOptions
): BouquetLayoutResult {
  const count = Math.round(clamp(bouquet.flowerCount, 1, 6));
  const vaseH = opts.vaseHeightMm;
  const neckInnerR = opts.neckInnerRadiusMm;
  const stemLen = opts.stemLengthMm;
  const stemR = opts.stemRadiusMm ?? 3.5;
  const stemCurve = opts.stemCurveAmount ?? 0;
  const flowerR = opts.flowerRadiusMm ?? 30;
  const flowerH = opts.flowerHeightMm ?? 34;
  const slotRadii = Array.from(
    { length: count },
    (_, i) => opts.slotFlowerRadiiMm?.[i] ?? flowerR
  );
  const slotHeights = Array.from(
    { length: count },
    (_, i) => opts.slotFlowerHeightsMm?.[i] ?? flowerH
  );
  const localSamples = opts.stemSamples ?? defaultShaftSamples(stemLen, stemR, stemCurve);

  const maxTiltRad = (16 + 26 * bouquet.spread) * DEG2RAD;
  const hardMaxTiltRad = Math.max(maxTiltRad, 48 * DEG2RAD);
  const maxNeckR = Math.max(0, neckInnerR - stemR - 1.2);
  const hasCenter = count >= 4;

  // 1. Initial gravity-settled poses (stems rest on vase floor and lean naturally toward neck)
  const poses: StemPose[] = [];
  for (let i = 0; i < count; i++) {
    if (count === 1) {
      // Single dropped flower leans gently against the neck or sits near center
      const naturalTilt = Math.min(maxTiltRad * 0.25, 6 * bouquet.spread * DEG2RAD);
      poses.push({ az: 0.4, spin: 0, tiltRad: naturalTilt, neckOffsetR: 0, tangentOffset: 0, extraZ: 0 });
      continue;
    }
    const isCenter = hasCenter && i === 0;
    const ringCount = hasCenter ? count - 1 : count;
    const ringIdx = hasCenter ? i - 1 : i;

    const az = isCenter ? 0 : (ringIdx / ringCount) * Math.PI * 2 + GOLDEN_ANGLE_RAD * 0.25;
    // Gravity pulls outer stems to lean against the neck rim while center sits higher & more upright
    const tiltRad = isCenter ? 2 * bouquet.spread * DEG2RAD : maxTiltRad * 0.72;
    const neckOffsetR = isCenter ? 0 : Math.min(maxNeckR * 0.72, Math.max(stemR + 1.5, maxNeckR * 0.52));
    const tangentOffset = isCenter
      ? 0
      : Math.min(maxNeckR * 0.45, Math.max(stemR * 1.65, 5.5));
    const hi = slotHeights[i];
    const extraZ = isCenter
      ? Math.min(vaseH * 0.22, hi * (0.45 + 0.3 * bouquet.heightVariation))
      : (ringIdx % 2) * Math.min(vaseH * 0.14, hi * 0.22 * bouquet.heightVariation);

    poses.push({
      az,
      spin: i * GOLDEN_ANGLE_RAD,
      tiltRad,
      neckOffsetR,
      tangentOffset,
      extraZ,
    });
  }

  // Allow at most ~8% radial overlap (5-10% tolerance) between neighboring flower heads
  const overlapFactor = 0.92;
  const vertFactor = 0.44;

  // 2. Optimize each stem's self-spin (12 angles) to tuck leaves away from vase walls
  for (let i = 0; i < count; i++) {
    let bestSpin = poses[i].spin;
    let bestPen = Infinity;
    for (let k = 0; k < 12; k++) {
      const candSpin = (k / 12) * Math.PI * 2;
      const tf = buildStemMatrix({ ...poses[i], spin: candSpin }, vaseH, stemLen, slotRadii[i], _scratchStemMat);
      const pts = transformSamples(localSamples, tf.stemMatrix);
      let pen = 0;
      for (const pt of pts) {
        if (pt.z >= vaseH - 1) continue;
        const allowed =
          sampleVaseInnerRadius(pt.z, vaseH, neckInnerR, opts.innerProfileR) - pt.r - 0.5;
        const r = Math.hypot(pt.x, pt.y);
        if (r > allowed) pen += r - allowed;
      }
      if (pen < bestPen) {
        bestPen = pen;
        bestSpin = candSpin;
      }
    }
    poses[i].spin = bestSpin;
  }

  const shaftOnly = defaultShaftSamples(stemLen, stemR, stemCurve);

  // 3. Iterative collision solver
  const iters = count === 1 ? 6 : 56;
  for (let iter = 0; iter < iters; iter++) {
    // (a) Separate overlapping flower heads (enforce <= 5-10% radial overlap)
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const ri = slotRadii[i];
        const rj = slotRadii[j];
        const hi = slotHeights[i];
        const hj = slotHeights[j];
        const reqHorizDist = (ri + rj) * overlapFactor;
        const reqVertDist = (hi + hj) * vertFactor;

        const ti = buildStemMatrix(poses[i], vaseH, stemLen, ri, _scratchStemMat);
        const ciX = ti.baseX + (stemLen + hi * 0.42) * ti.sinT * ti.cosA;
        const ciY = ti.baseY + (stemLen + hi * 0.42) * ti.sinT * ti.sinA;
        const ciZ = ti.baseZ + (stemLen + hi * 0.42) * ti.cosT;

        const tj = buildStemMatrix(poses[j], vaseH, stemLen, rj, _scratchStemMat);
        const cjX = tj.baseX + (stemLen + hj * 0.42) * tj.sinT * tj.cosA;
        const cjY = tj.baseY + (stemLen + hj * 0.42) * tj.sinT * tj.sinA;
        const cjZ = tj.baseZ + (stemLen + hj * 0.42) * tj.cosT;

        const horizDist = Math.hypot(cjX - ciX, cjY - ciY);
        const vertDist = Math.abs(cjZ - ciZ);

        if (horizDist < reqHorizDist && vertDist < reqVertDist) {
          const deficitRatio = clamp((reqHorizDist - horizDist) / Math.max(1, reqHorizDist), 0.05, 1);
          const tiltStep = 0.018 + 0.024 * deficitRatio;
          if (!(hasCenter && i === 0)) {
            poses[i].tiltRad = Math.min(hardMaxTiltRad, poses[i].tiltRad + tiltStep);
            poses[i].neckOffsetR = Math.min(maxNeckR, poses[i].neckOffsetR + 0.45);
          }
          poses[j].tiltRad = Math.min(hardMaxTiltRad, poses[j].tiltRad + tiltStep * 1.1);
          poses[j].neckOffsetR = Math.min(maxNeckR, poses[j].neckOffsetR + 0.5);

          // Push azimuths slightly apart if both are outer stems
          if (!(hasCenter && i === 0)) {
            let dAz = poses[j].az - poses[i].az;
            while (dAz > Math.PI) dAz -= Math.PI * 2;
            while (dAz < -Math.PI) dAz += Math.PI * 2;
            const pushSign = dAz >= 0 ? 1 : -1;
            poses[i].az -= pushSign * 0.02 * deficitRatio;
            poses[j].az += pushSign * 0.02 * deficitRatio;
          }

          if (hasCenter && i === 0) {
            poses[i].extraZ += 2.2;
          } else if (cjZ >= ciZ) {
            poses[j].extraZ += 1.8;
          } else {
            poses[i].extraZ += 1.8;
          }
        }
      }
    }

    // (b) Separate colliding stem shafts (maintaining a consistent spiral-bundle tangent)
    const shaftClouds = poses.map((p, i) => {
      const tf = buildStemMatrix(p, vaseH, stemLen, slotRadii[i], _scratchStemMat);
      return transformSamples(shaftOnly, tf.stemMatrix);
    });

    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const ptsI = shaftClouds[i];
        const ptsJ = shaftClouds[j];
        let minClearance = Infinity;
        let overlapZ = 0;

        for (let a = 0; a < ptsI.length; a++) {
          for (let b = 0; b < ptsJ.length; b++) {
            const d = Math.hypot(
              ptsJ[b].x - ptsI[a].x,
              ptsJ[b].y - ptsI[a].y,
              ptsJ[b].z - ptsI[a].z
            );
            const req = ptsI[a].r + ptsJ[b].r + 0.6;
            const clr = d - req;
            if (clr < minClearance) {
              minClearance = clr;
              overlapZ = ptsI[a].z;
            }
          }
        }

        if (minClearance < 0) {
          if (!(hasCenter && i === 0)) {
            poses[i].tangentOffset = Math.min(maxNeckR * 0.65, poses[i].tangentOffset + 0.5);
            poses[i].neckOffsetR = Math.min(maxNeckR, poses[i].neckOffsetR + 0.4);
          }
          poses[j].tangentOffset = Math.min(maxNeckR * 0.65, poses[j].tangentOffset + 0.5);
          poses[j].neckOffsetR = Math.min(maxNeckR, poses[j].neckOffsetR + 0.4);
          if (overlapZ > vaseH * 0.4) {
            poses[j].extraZ += 0.8;
          }
        }
      }
    }

    // (c) Enforce stem + leaf containment inside the vase's inner wall
    for (let i = 0; i < count; i++) {
      const p = poses[i];
      const ri = slotRadii[i];
      for (let pass = 0; pass < 5; pass++) {
        const tf = buildStemMatrix(p, vaseH, stemLen, ri, _scratchStemMat);
        const pts = transformSamples(localSamples, tf.stemMatrix);
        let maxOver = 0;
        let worstZ = 0;
        for (const pt of pts) {
          if (pt.z >= vaseH - 1) continue;
          const allowed =
            sampleVaseInnerRadius(pt.z, vaseH, neckInnerR, opts.innerProfileR) - pt.r - 0.6;
          const over = Math.hypot(pt.x, pt.y) - allowed;
          if (over > maxOver) {
            maxOver = over;
            worstZ = pt.z;
          }
        }
        if (maxOver <= 0) break;

        // First try rotating stem spin so leaves tuck inward away from the wall
        let improvedSpin = false;
        for (let k = 0; k < 8; k++) {
          const candSpin = (k / 8) * Math.PI * 2;
          const candTf = buildStemMatrix({ ...p, spin: candSpin }, vaseH, stemLen, ri, _scratchStemMat);
          const candPts = transformSamples(localSamples, candTf.stemMatrix);
          let candOver = 0;
          for (const pt of candPts) {
            if (pt.z >= vaseH - 1) continue;
            const allowed =
              sampleVaseInnerRadius(pt.z, vaseH, neckInnerR, opts.innerProfileR) - pt.r - 0.6;
            candOver = Math.max(candOver, Math.hypot(pt.x, pt.y) - allowed);
          }
          if (candOver < maxOver - 0.3) {
            p.spin = candSpin;
            maxOver = candOver;
            improvedSpin = true;
          }
        }
        if (maxOver <= 0) break;
        if (improvedSpin && maxOver < 1.0) continue;

        p.tiltRad = Math.max(0, p.tiltRad * 0.85);
        p.neckOffsetR = Math.max(0, p.neckOffsetR * 0.82);
        if (Math.abs(p.tangentOffset) > maxNeckR * 0.55) {
          p.tangentOffset *= 0.88;
        }
        if (worstZ > vaseH * 0.45) {
          p.extraZ += Math.min(4, maxOver * 0.8);
        }
      }
    }
  }

  // 4. Build final transforms & audit for any remaining unavoidable clipping
  const placements: BouquetPlacement[] = [];
  const finalClouds: { x: number; y: number; z: number; r: number }[][] = [];
  const finalShaftClouds: { x: number; y: number; z: number; r: number }[][] = [];
  const flowerCenters: { x: number; y: number; z: number }[] = [];

  for (let i = 0; i < count; i++) {
    const p = poses[i];
    const ri = slotRadii[i];
    const hi = slotHeights[i];
    const tf = buildStemMatrix(p, vaseH, stemLen, ri);
    finalClouds.push(transformSamples(localSamples, tf.stemMatrix));
    finalShaftClouds.push(transformSamples(shaftOnly, tf.stemMatrix));

    flowerCenters.push({
      x: tf.baseX + (stemLen + hi * 0.42) * tf.sinT * tf.cosA,
      y: tf.baseY + (stemLen + hi * 0.42) * tf.sinT * tf.sinA,
      z: tf.baseZ + (stemLen + hi * 0.42) * tf.cosT,
    });

    const flowerMatrix = new THREE.Matrix4()
      .copy(tf.stemMatrix)
      .multiply(_scratchTransMat.makeTranslation(0, 0, stemLen))
      .multiply(_scratchRotSpinMat.makeRotationZ(i * GOLDEN_ANGLE_RAD));

    placements.push({ stemMatrix: tf.stemMatrix, flowerMatrix });
  }

  let hasVaseClip = false;
  let hasStemClip = false;
  let hasFlowerClip = false;

  for (let i = 0; i < count; i++) {
    for (const pt of finalClouds[i]) {
      if (pt.z >= vaseH - 1) continue;
      const allowed = sampleVaseInnerRadius(pt.z, vaseH, neckInnerR, opts.innerProfileR) - pt.r;
      if (Math.hypot(pt.x, pt.y) > allowed + 0.5) {
        hasVaseClip = true;
        break;
      }
    }
    for (let j = i + 1; j < count; j++) {
      for (const a of finalShaftClouds[i]) {
        for (const b of finalShaftClouds[j]) {
          if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < a.r + b.r - 0.3) {
            hasStemClip = true;
            break;
          }
        }
        if (hasStemClip) break;
      }
      const hDist = Math.hypot(
        flowerCenters[j].x - flowerCenters[i].x,
        flowerCenters[j].y - flowerCenters[i].y
      );
      const vDist = Math.abs(flowerCenters[j].z - flowerCenters[i].z);
      const maxOverlapAllowedDist = (slotRadii[i] + slotRadii[j]) * 0.90;
      const maxOverlapVertDist = (slotHeights[i] + slotHeights[j]) * 0.42;
      if (hDist < maxOverlapAllowedDist && vDist < maxOverlapVertDist) {
        hasFlowerClip = true;
      }
    }
  }

  const warnings: string[] = [];
  if (hasVaseClip) {
    warnings.push(
      'Stems or leaves clip through the vase wall. Make the vase neck/belly wider, shorten leaves, or reduce the number of flowers.'
    );
  }
  if (hasStemClip || hasFlowerClip) {
    warnings.push(
      'Too many stems/flowers for this vase opening to fit without overlap. Make the vase larger or reduce Flowers in Vase.'
    );
  }

  return {
    placements,
    hasClipping: warnings.length > 0,
    warnings,
  };
}

export function computeBouquetPlacements(
  bouquet: BouquetParams,
  vaseHeightOrOpts: number | BouquetPlacementOptions,
  neckInnerRadiusArg = 24,
  stemLengthArg = 145
): BouquetPlacement[] {
  const opts: BouquetPlacementOptions =
    typeof vaseHeightOrOpts === 'number'
      ? {
          vaseHeightMm: vaseHeightOrOpts,
          neckInnerRadiusMm: neckInnerRadiusArg,
          stemLengthMm: stemLengthArg,
        }
      : vaseHeightOrOpts;
  return analyzeAndComputeBouquetPlacements(bouquet, opts).placements;
}

/**
 * Merges an array of transformed BufferGeometries (indexed or non-indexed) into a single BufferGeometry.
 */
export function mergeTransformedGeometries(
  items: { geometry: THREE.BufferGeometry; matrix?: THREE.Matrix4 }[]
): THREE.BufferGeometry {
  let totalVerts = 0;
  for (const item of items) {
    const pos = item.geometry.getAttribute('position');
    if (!pos) continue;
    const index = item.geometry.getIndex();
    totalVerts += index ? index.count : pos.count;
  }

  const mergedPos = new Float32Array(totalVerts * 3);
  const v = new THREE.Vector3();
  let offset = 0;

  for (const item of items) {
    const pos = item.geometry.getAttribute('position');
    if (!pos) continue;
    const index = item.geometry.getIndex();
    const len = index ? index.count : pos.count;
    const mat = item.matrix;
    for (let i = 0; i < len; i++) {
      const srcIdx = index ? index.getX(i) : i;
      v.set(pos.getX(srcIdx), pos.getY(srcIdx), pos.getZ(srcIdx));
      if (mat) v.applyMatrix4(mat);
      mergedPos[offset++] = v.x;
      mergedPos[offset++] = v.y;
      mergedPos[offset++] = v.z;
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function getBounds(geo: THREE.BufferGeometry): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  width: number;
  depth: number;
  height: number;
} {
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  return {
    minX: b.min.x,
    maxX: b.max.x,
    minY: b.min.y,
    maxY: b.max.y,
    minZ: b.min.z,
    maxZ: b.max.z,
    width: b.max.x - b.min.x,
    depth: b.max.y - b.min.y,
    height: b.max.z - b.min.z,
  };
}

export interface PrintPlatePart {
  name: string;
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  colorHex: string;
}

export interface PrintPlateLayout {
  parts: PrintPlatePart[];
  totalWidthMm: number;
  totalDepthMm: number;
}

interface PlatePartSpec {
  name: string;
  geometry: THREE.BufferGeometry;
  colorHex: string;
  flipX: boolean;
  rawBox: THREE.Box3;
  baseWidth: number;
  baseDepth: number;
  isElongated: boolean;
}

interface PackedSlot {
  spec: PlatePartSpec;
  targetX: number;
  targetY: number;
  width: number;
  depth: number;
  rotZ90: boolean;
}

interface ShelfPackingResult {
  slots: PackedSlot[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  totalWidth: number;
  totalDepth: number;
}

function packShelfRows(
  specs: PlatePartSpec[],
  maxRowWidth: number,
  gap: number
): ShelfPackingResult {
  const slots: PackedSlot[] = [];
  let rowItems: { spec: PlatePartSpec; x: number; w: number; d: number; rotZ90: boolean }[] = [];
  let rowWidth = 0;
  let rowDepth = 0;
  let curY = 0;

  const flushRow = () => {
    if (rowItems.length === 0) return;
    const rowCenterY = curY + rowDepth * 0.5;
    for (const item of rowItems) {
      slots.push({
        spec: item.spec,
        targetX: item.x,
        targetY: rowCenterY,
        width: item.w,
        depth: item.d,
        rotZ90: item.rotZ90,
      });
    }
    curY += rowDepth + gap;
    rowItems = [];
    rowWidth = 0;
    rowDepth = 0;
  };

  for (const spec of specs) {
    let w = spec.baseWidth;
    let d = spec.baseDepth;
    let rotZ90 = false;

    if (spec.isElongated) {
      const landscapeRot = spec.baseDepth > spec.baseWidth;
      const wL = Math.max(spec.baseWidth, spec.baseDepth);
      const dL = Math.min(spec.baseWidth, spec.baseDepth);
      const wP = dL;
      const dP = wL;

      if (rowItems.length > 0) {
        if (rowWidth + gap + wL <= maxRowWidth) {
          w = wL;
          d = dL;
          rotZ90 = landscapeRot;
        } else if (rowWidth + gap + wP <= maxRowWidth) {
          w = wP;
          d = dP;
          rotZ90 = !landscapeRot;
        } else {
          flushRow();
          if (wL <= maxRowWidth) {
            w = wL;
            d = dL;
            rotZ90 = landscapeRot;
          } else {
            w = wP;
            d = dP;
            rotZ90 = !landscapeRot;
          }
        }
      } else if (wL <= maxRowWidth) {
        w = wL;
        d = dL;
        rotZ90 = landscapeRot;
      } else {
        w = wP;
        d = dP;
        rotZ90 = !landscapeRot;
      }
    } else if (rowItems.length > 0 && rowWidth + gap + w > maxRowWidth) {
      flushRow();
    }

    const startX = rowItems.length === 0 ? 0 : rowWidth + gap;
    rowItems.push({ spec, x: startX + w * 0.5, w, d, rotZ90 });
    rowWidth = startX + w;
    rowDepth = Math.max(rowDepth, d);
  }

  flushRow();

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const s of slots) {
    minX = Math.min(minX, s.targetX - s.width * 0.5);
    maxX = Math.max(maxX, s.targetX + s.width * 0.5);
    minY = Math.min(minY, s.targetY - s.depth * 0.5);
    maxY = Math.max(maxY, s.targetY + s.depth * 0.5);
  }

  return {
    slots,
    minX,
    maxX,
    minY,
    maxY,
    totalWidth: maxX - minX,
    totalDepth: maxY - minY,
  };
}

/**
 * Computes centered Z = 0 Print Plate transforms for vase, flower(s), stem(s), and optional snap pin(s)
 * using 2D shelf bin-packing and exact post-rotation bounding-box centering.
 */
export function composePrintPlateLayout(opts: {
  flowerGeometries: THREE.BufferGeometry[];
  flowerColors: string[];
  stemGeo: THREE.BufferGeometry;
  stemColor: string;
  vaseGeo: THREE.BufferGeometry;
  vaseColor: string;
  count: number;
  pinGeo?: THREE.BufferGeometry;
  pinColor?: string;
  flipStemForPrint?: boolean;
  bedSizeMm?: number;
}): PrintPlateLayout {
  const n = Math.round(clamp(opts.count, 1, 6));
  const gap = 10;
  const specs: PlatePartSpec[] = [];

  const makeSpec = (
    name: string,
    geometry: THREE.BufferGeometry,
    colorHex: string,
    flipX = false
  ): PlatePartSpec => {
    geometry.computeBoundingBox();
    const rawBox = geometry.boundingBox!.clone();
    const flipBox = flipX
      ? rawBox.clone().applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI))
      : rawBox;
    const baseWidth = flipBox.max.x - flipBox.min.x;
    const baseDepth = flipBox.max.y - flipBox.min.y;
    const minSide = Math.max(0.1, Math.min(baseWidth, baseDepth));
    const maxSide = Math.max(baseWidth, baseDepth);
    return {
      name,
      geometry,
      colorHex,
      flipX,
      rawBox,
      baseWidth,
      baseDepth,
      isElongated: maxSide > minSide * 1.35,
    };
  };

  specs.push(makeSpec('Vase', opts.vaseGeo, opts.vaseColor, false));

  for (let i = 0; i < n; i++) {
    const geo = opts.flowerGeometries[i] ?? opts.flowerGeometries[0];
    const color = opts.flowerColors[i] ?? opts.flowerColors[0];
    specs.push(makeSpec(`Flower_${i + 1}`, geo, color, false));
  }

  const stemB = getBounds(opts.stemGeo);
  const shouldFlipStem =
    opts.flipStemForPrint ?? stemB.height > Math.max(stemB.width, stemB.depth) * 1.4;
  for (let i = 0; i < n; i++) {
    specs.push(makeSpec(`Stem_${i + 1}`, opts.stemGeo, opts.stemColor, shouldFlipStem));
  }

  if (opts.pinGeo) {
    for (let i = 0; i < n; i++) {
      specs.push(
        makeSpec(`Snap_Pin_${i + 1}`, opts.pinGeo, opts.pinColor ?? opts.stemColor, false)
      );
    }
  }

  // Sort parts by largest footprint span descending (then area descending) for tight shelf packing
  const sortedSpecs = [...specs].sort((a, b) => {
    const maxA = Math.max(a.baseWidth, a.baseDepth);
    const maxB = Math.max(b.baseWidth, b.baseDepth);
    if (Math.abs(maxB - maxA) > 1e-3) return maxB - maxA;
    return b.baseWidth * b.baseDepth - a.baseWidth * a.baseDepth;
  });

  let bestPacking: ShelfPackingResult;
  if (opts.bedSizeMm && opts.bedSizeMm > 0) {
    bestPacking = packShelfRows(sortedSpecs, opts.bedSizeMm, gap);
  } else {
    let totalArea = 0;
    let minRequiredWidth = 0;
    for (const s of sortedSpecs) {
      totalArea += (s.baseWidth + gap) * (s.baseDepth + gap);
      const minFit = s.isElongated ? Math.min(s.baseWidth, s.baseDepth) : s.baseWidth;
      minRequiredWidth = Math.max(minRequiredWidth, minFit);
    }
    const sqrtSide = Math.sqrt(totalArea);
    const candidateWidths = [
      Math.max(minRequiredWidth, sqrtSide * 0.9),
      Math.max(minRequiredWidth, sqrtSide * 1.1),
      Math.max(minRequiredWidth, sqrtSide * 1.35),
    ];

    bestPacking = packShelfRows(sortedSpecs, candidateWidths[0], gap);
    let bestScore =
      Math.max(bestPacking.totalWidth, bestPacking.totalDepth) +
      0.1 * Math.abs(bestPacking.totalWidth - bestPacking.totalDepth);

    for (let i = 1; i < candidateWidths.length; i++) {
      const cand = packShelfRows(sortedSpecs, candidateWidths[i], gap);
      const score =
        Math.max(cand.totalWidth, cand.totalDepth) +
        0.1 * Math.abs(cand.totalWidth - cand.totalDepth);
      if (score < bestScore) {
        bestScore = score;
        bestPacking = cand;
      }
    }
  }

  const cx = (bestPacking.minX + bestPacking.maxX) * 0.5;
  const cy = (bestPacking.minY + bestPacking.maxY) * 0.5;

  const parts: PrintPlatePart[] = bestPacking.slots.map((slot) => {
    const rotMat = new THREE.Matrix4();
    if (slot.spec.flipX) {
      rotMat.multiply(new THREE.Matrix4().makeRotationX(Math.PI));
    }
    if (slot.rotZ90) {
      rotMat.premultiply(new THREE.Matrix4().makeRotationZ(Math.PI * 0.5));
    }

    const postRotBox = slot.spec.rawBox.clone().applyMatrix4(rotMat);
    const dx = slot.targetX - cx - (postRotBox.min.x + postRotBox.max.x) * 0.5;
    const dy = slot.targetY - cy - (postRotBox.min.y + postRotBox.max.y) * 0.5;
    const dz = -postRotBox.min.z;

    const mat = new THREE.Matrix4().makeTranslation(dx, dy, dz).multiply(rotMat);
    return {
      name: slot.spec.name,
      geometry: slot.spec.geometry,
      matrix: mat,
      colorHex: slot.spec.colorHex,
    };
  });

  return {
    parts,
    totalWidthMm: Number(bestPacking.totalWidth.toFixed(1)),
    totalDepthMm: Number(bestPacking.totalDepth.toFixed(1)),
  };
}

/**
 * Arranges vase, flowers, and stems side-by-side at Z = 0 for a single-file Print Plate STL.
 */
export function composePrintPlateGeometry(
  flowerGeo: THREE.BufferGeometry,
  stemGeo: THREE.BufferGeometry,
  vaseGeo: THREE.BufferGeometry,
  count = 1,
  pinGeo?: THREE.BufferGeometry
): THREE.BufferGeometry {
  const layout = composePrintPlateLayout({
    flowerGeometries: [flowerGeo],
    flowerColors: ['#ffffff'],
    stemGeo,
    stemColor: '#ffffff',
    vaseGeo,
    vaseColor: '#ffffff',
    count,
    pinGeo,
  });
  return mergeTransformedGeometries(
    layout.parts.map((p) => ({ geometry: p.geometry, matrix: p.matrix }))
  );
}

/**
 * Merges vase + assembled stems + flowers in 3D space into one STL-ready geometry.
 */
export function composeAssembledBouquetGeometry(
  flowerGeoOrList: THREE.BufferGeometry | THREE.BufferGeometry[],
  uprightStemGeo: THREE.BufferGeometry,
  vaseGeo: THREE.BufferGeometry,
  placements: BouquetPlacement[]
): THREE.BufferGeometry {
  const list = Array.isArray(flowerGeoOrList) ? flowerGeoOrList : [flowerGeoOrList];
  const items: { geometry: THREE.BufferGeometry; matrix?: THREE.Matrix4 }[] = [
    { geometry: vaseGeo },
  ];
  placements.forEach((p, i) => {
    items.push({ geometry: uprightStemGeo, matrix: p.stemMatrix });
    items.push({ geometry: list[i] ?? list[0], matrix: p.flowerMatrix });
  });
  return mergeTransformedGeometries(items);
}
