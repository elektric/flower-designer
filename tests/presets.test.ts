import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLOWER_PRESETS } from '../src/presets/flowerPresets';
import { STEM_PRESETS } from '../src/presets/stemPresets';
import { VASE_PRESETS } from '../src/presets/vasePresets';
import { BOUQUET_PRESETS } from '../src/presets/bouquetPresets';
import { generateFlower } from '../src/geometry/flowerGenerator';
import { generateStem } from '../src/geometry/stemGenerator';
import { generateVase } from '../src/geometry/vaseGenerator';
import { generateConnectorPin } from '../src/geometry/pinGenerator';
import { PrintabilityReport } from '../src/types/flower';

function assertValidFiniteWatertight(
  geometry: THREE.BufferGeometry,
  report: PrintabilityReport,
  label: string
): void {
  expect(report.isWatertight, `${label} should be watertight`).toBe(true);

  const pos = geometry.getAttribute('position');
  expect(pos, `${label} should have a position attribute`).toBeDefined();
  expect(pos.count, `${label} should have vertices`).toBeGreaterThan(0);

  const arr = pos.array as ArrayLike<number>;
  for (let i = 0; i < arr.length; i++) {
    expect(Number.isFinite(arr[i]), `${label} vertex coord[${i}] should be finite`).toBe(true);
  }

  geometry.computeBoundingBox();
  expect(geometry.boundingBox, `${label} should have boundingBox`).not.toBeNull();
  expect(
    geometry.boundingBox!.min.z,
    `${label} minZ should be >= -0.05`
  ).toBeGreaterThanOrEqual(-0.05);
}

describe('Presets geometry generation', () => {
  it('has expected preset counts', () => {
    expect(FLOWER_PRESETS).toHaveLength(14);
    expect(STEM_PRESETS).toHaveLength(4);
    expect(VASE_PRESETS.length).toBeGreaterThanOrEqual(4);
    expect(BOUQUET_PRESETS.length).toBeGreaterThanOrEqual(4);
  });

  it.each(FLOWER_PRESETS)(
    'generates valid, finite, watertight geometry for flower preset "$id"',
    (preset) => {
      const { geometry, report } = generateFlower(preset.params);
      try {
        assertValidFiniteWatertight(geometry, report, `Flower preset "${preset.id}"`);
      } finally {
        geometry.dispose();
      }
    },
    15000
  );

  it.each(STEM_PRESETS)(
    'generates valid, finite, watertight geometry for stem preset "$id"',
    (preset) => {
      const { geometry, report } = generateStem(preset.params, FLOWER_PRESETS[0].params, true);
      try {
        assertValidFiniteWatertight(geometry, report, `Stem preset "${preset.id}"`);
      } finally {
        geometry.dispose();
      }
    },
    15000
  );

  it.each(VASE_PRESETS)(
    'generates valid, finite, watertight geometry for vase preset "$id"',
    (preset) => {
      const { geometry, report } = generateVase(preset.params);
      try {
        assertValidFiniteWatertight(geometry, report, `Vase preset "${preset.id}"`);
      } finally {
        geometry.dispose();
      }
    },
    15000
  );

  it.each(BOUQUET_PRESETS)(
    'generates valid, finite, watertight geometries for bouquet preset "$id"',
    (bp) => {
      const flowerPreset = FLOWER_PRESETS.find((f) => f.id === bp.activeFlowerPresetId);
      const stemPreset = STEM_PRESETS.find((s) => s.id === bp.stemPresetId);
      const vasePreset = VASE_PRESETS.find((v) => v.id === bp.vasePresetId);

      expect(flowerPreset, `Missing flower preset ${bp.activeFlowerPresetId}`).toBeDefined();
      expect(stemPreset, `Missing stem preset ${bp.stemPresetId}`).toBeDefined();
      expect(vasePreset, `Missing vase preset ${bp.vasePresetId}`).toBeDefined();

      const flower = generateFlower(flowerPreset!.params);
      const stem = generateStem(stemPreset!.params, flowerPreset!.params, true);
      const vase = generateVase(vasePreset!.params);
      const pin = generateConnectorPin(flowerPreset!.params, stemPreset!.params.snapToleranceMm);

      try {
        assertValidFiniteWatertight(flower.geometry, flower.report, `Bouquet "${bp.id}" flower`);
        assertValidFiniteWatertight(stem.geometry, stem.report, `Bouquet "${bp.id}" stem`);
        assertValidFiniteWatertight(vase.geometry, vase.report, `Bouquet "${bp.id}" vase`);
        assertValidFiniteWatertight(pin.geometry, pin.report, `Bouquet "${bp.id}" pin`);
      } finally {
        flower.geometry.dispose();
        stem.geometry.dispose();
        vase.geometry.dispose();
        pin.geometry.dispose();
      }
    },
    15000
  );
});
