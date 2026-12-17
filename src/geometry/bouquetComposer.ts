import * as THREE from 'three';
import { BouquetParams } from '../types/studio';
import { clamp, DEG2RAD, GOLDEN_ANGLE_RAD } from './meshUtils';

export interface BouquetPlacement {
  stemMatrix: THREE.Matrix4;
  flowerMatrix: THREE.Matrix4;
}

/**
 * Computes 3D transforms for 1..6 stem+flower pairs arranged inside the vase.
 */
export function computeBouquetPlacements(
  bouquet: BouquetParams,
  vaseHeightMm: number,
  neckInnerRadiusMm: number,
  stemLengthMm: number
): BouquetPlacement[] {
  const count = Math.round(clamp(bouquet.flowerCount, 1, 6));
  const placements: BouquetPlacement[] = [];

  // Base floor inside vase
  const vaseFloorZ = 5;
  const maxTiltDeg = 18 * bouquet.spread;

  for (let i = 0; i < count; i++) {
    const isCenter = count >= 4 && i === 0;
    const ringCount = count >= 4 ? count - 1 : count;
    const ringIdx = count >= 4 ? i - 1 : i;

    const az = isCenter ? 0 : (ringIdx / ringCount) * Math.PI * 2 + GOLDEN_ANGLE_RAD * 0.25;
    const tiltDeg = isCenter ? 2 * bouquet.spread : maxTiltDeg * (0.75 + 0.25 * ((ringIdx % 2) * 0.5));
    const tiltRad = tiltDeg * DEG2RAD;

    // Ensure stem stays inside the vase neck opening
    const neckR = isCenter ? 0 : Math.min(neckInnerRadiusMm * 0.55, 14 * bouquet.spread);
    const heightStep = isCenter
      ? 14 * bouquet.heightVariation
      : ((ringIdx % 3) - 1) * 9 * bouquet.heightVariation;

    // Position stem base inside the vase so flower head clears the rim nicely
    const targetTopZ = Math.max(vaseHeightMm + 18, vaseFloorZ + stemLengthMm) + heightStep;
    const baseZ = Math.max(vaseFloorZ, targetTopZ - stemLengthMm * Math.cos(tiltRad));

    const stemMatrix = new THREE.Matrix4();
    const rotZ = new THREE.Matrix4().makeRotationZ(az);
    const rotY = new THREE.Matrix4().makeRotationY(tiltRad);
    const trans = new THREE.Matrix4().makeTranslation(
      neckR * Math.cos(az) - Math.sin(tiltRad) * stemLengthMm * 0.45 * Math.cos(az),
      neckR * Math.sin(az) - Math.sin(tiltRad) * stemLengthMm * 0.45 * Math.sin(az),
      baseZ
    );
    stemMatrix.multiply(trans).multiply(rotZ).multiply(rotY);

    // Flower sits at the top of the stem (local (0, 0, stemLengthMm))
    const flowerLocalOffset = new THREE.Matrix4().makeTranslation(0, 0, stemLengthMm);
    const flowerSpin = new THREE.Matrix4().makeRotationZ(i * GOLDEN_ANGLE_RAD);
    const flowerMatrix = new THREE.Matrix4()
      .copy(stemMatrix)
      .multiply(flowerLocalOffset)
      .multiply(flowerSpin);

    placements.push({ stemMatrix, flowerMatrix });
  }

  return placements;
}

/**
 * Merges an array of transformed non-indexed BufferGeometries into a single BufferGeometry.
 */
export function mergeTransformedGeometries(
  items: { geometry: THREE.BufferGeometry; matrix?: THREE.Matrix4 }[]
): THREE.BufferGeometry {
  let totalVerts = 0;
  for (const item of items) {
    const pos = item.geometry.getAttribute('position');
    if (pos) totalVerts += pos.count;
  }

  const mergedPos = new Float32Array(totalVerts * 3);
  const v = new THREE.Vector3();
  let offset = 0;

  for (const item of items) {
    const pos = item.geometry.getAttribute('position');
    if (!pos) continue;
    const mat = item.matrix;
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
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
  width: number;
  depth: number;
} {
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  return {
    minX: b.min.x,
    maxX: b.max.x,
    minY: b.min.y,
    maxY: b.max.y,
    minZ: b.min.z,
    width: b.max.x - b.min.x,
    depth: b.max.y - b.min.y,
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
  const n = Math.round(clamp(count, 1, 6));
  const items: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[] = [];
  const gap = 12;

  const vaseB = getBounds(vaseGeo);
  const flowerB = getBounds(flowerGeo);
  const stemB = getBounds(stemGeo);

  // Place Vase on the left
  items.push({
    geometry: vaseGeo,
    matrix: new THREE.Matrix4().makeTranslation(0, 0, -vaseB.minZ),
  });

  // Place Flower(s) in a column to the right of the vase
  const flowerColX = vaseB.maxX + gap + flowerB.width * 0.5;
  for (let i = 0; i < n; i++) {
    const y = (i - (n - 1) * 0.5) * (flowerB.depth + gap);
    items.push({
      geometry: flowerGeo,
      matrix: new THREE.Matrix4().makeTranslation(flowerColX, y, -flowerB.minZ),
    });
  }

  // Place Stem(s) to the right of the flowers
  const stemColX = flowerColX + flowerB.width * 0.5 + gap + stemB.width * 0.5;
  for (let i = 0; i < n; i++) {
    const y = (i - (n - 1) * 0.5) * (stemB.depth + gap);
    items.push({
      geometry: stemGeo,
      matrix: new THREE.Matrix4().makeTranslation(stemColX, y, -stemB.minZ),
    });
  }

  // Place Snap Pin(s) to the right of the stems when snapFit is enabled
  if (pinGeo) {
    const pinB = getBounds(pinGeo);
    const pinColX = stemColX + stemB.width * 0.5 + gap + pinB.width * 0.5;
    for (let i = 0; i < n; i++) {
      const y = (i - (n - 1) * 0.5) * (pinB.depth + gap);
      items.push({
        geometry: pinGeo,
        matrix: new THREE.Matrix4().makeTranslation(pinColX, y, -pinB.minZ),
      });
    }
  }

  return mergeTransformedGeometries(items);
}

/**
 * Merges vase + assembled stems + flowers in 3D space into one STL-ready geometry.
 */
export function composeAssembledBouquetGeometry(
  flowerGeo: THREE.BufferGeometry,
  uprightStemGeo: THREE.BufferGeometry,
  vaseGeo: THREE.BufferGeometry,
  placements: BouquetPlacement[]
): THREE.BufferGeometry {
  const items: { geometry: THREE.BufferGeometry; matrix?: THREE.Matrix4 }[] = [
    { geometry: vaseGeo },
  ];
  for (const p of placements) {
    items.push({ geometry: uprightStemGeo, matrix: p.stemMatrix });
    items.push({ geometry: flowerGeo, matrix: p.flowerMatrix });
  }
  return mergeTransformedGeometries(items);
}
