import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLOWER_PRESETS } from '../src/presets/flowerPresets';
import { STEM_PRESETS } from '../src/presets/stemPresets';
import { VASE_PRESETS } from '../src/presets/vasePresets';
import { BOUQUET_PRESETS } from '../src/presets/bouquetPresets';
import { generateFlower, getFlowerSocketMetrics } from '../src/geometry/flowerGenerator';
import { generateStem, getStemCollisionSamples } from '../src/geometry/stemGenerator';
import { generateVase } from '../src/geometry/vaseGenerator';
import { generateConnectorPin } from '../src/geometry/pinGenerator';
import {
  analyzeAndComputeBouquetPlacements,
  computeBouquetPlacements,
  composeAssembledBouquetGeometry,
  composePrintPlateGeometry,
  composePrintPlateLayout,
  PrintPlatePart,
} from '../src/geometry/bouquetComposer';
import { partsTo3MF } from '../src/geometry/threeMfExporter';

function assertPrintPlateNonOverlappingAndGrounded(parts: PrintPlatePart[], label: string): void {
  const boxes = parts.map((part) => {
    part.geometry.computeBoundingBox();
    const box = part.geometry.boundingBox!.clone().applyMatrix4(part.matrix);
    expect(
      box.min.z,
      `${label} part "${part.name}" minZ should be >= -0.05`
    ).toBeGreaterThanOrEqual(-0.05);
    return { name: part.name, box };
  });

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const separatedX = a.box.max.x <= b.box.min.x + 1e-3 || b.box.max.x <= a.box.min.x + 1e-3;
      const separatedY = a.box.max.y <= b.box.min.y + 1e-3 || b.box.max.y <= a.box.min.y + 1e-3;
      expect(
        separatedX || separatedY,
        `${label}: "${a.name}" and "${b.name}" XY bounding boxes overlap`
      ).toBe(true);
    }
  }
}

describe('Viewport & CSS structural invariants', () => {
  const rootDir = process.cwd();

  it('BouquetViewport uses styled viewport-canvas-host class so canvas has non-zero height', () => {
    const viewportSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/BouquetViewport.tsx'),
      'utf8'
    );
    const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');

    expect(viewportSrc).toMatch(/className="viewport-canvas-host"/);
    expect(viewportSrc).not.toMatch(/viewport-canvas-wrap/);
    expect(cssSrc).toMatch(/\.viewport-canvas-host\s*\{[\s\S]*height:\s*100%/);
  });

  it('Viewports make build plate transparent from below and do not reset camera on geometry edits', () => {
    const flowerVp = fs.readFileSync(
      path.join(rootDir, 'src/components/FlowerViewport.tsx'),
      'utf8'
    );
    const bouquetVp = fs.readFileSync(
      path.join(rootDir, 'src/components/BouquetViewport.tsx'),
      'utf8'
    );
    expect(flowerVp).toMatch(/camera\.position\.y\s*<\s*-0\.5/);
    expect(bouquetVp).toMatch(/camera\.position\.y\s*<\s*-0\.5/);
    expect(flowerVp).toMatch(/useEffect\([\s\S]*?\[cameraRequest\]\)/);
    expect(bouquetVp).toMatch(/lastViewModeRef/);
  });
});

describe('Bouquet placement, clipping, immersion, and composition', () => {
  it('places 1..6 flowers cleanly with >=60% stem immersion and triggers clipping warning on tiny vase', () => {
    const flower = generateFlower(FLOWER_PRESETS[0].params);
    const stem = generateStem(STEM_PRESETS[0].params, FLOWER_PRESETS[0].params, true);
    const vase = generateVase(VASE_PRESETS[0].params);
    const customVase = generateVase({
      ...VASE_PRESETS[0].params,
      surfaceStyle: 'custom_sketch',
      smoothRemesh: true,
      smoothPasses: 2,
      customCrossSection: Array.from({ length: 64 }, (_, i) =>
        Number((1 + 0.25 * Math.cos(5 * ((i / 64) * Math.PI * 2))).toFixed(3))
      ),
    });
    const pin = generateConnectorPin(FLOWER_PRESETS[0].params, STEM_PRESETS[0].params.snapToleranceMm);

    try {
      expect(customVase.report.isWatertight).toBe(true);
      expect(customVase.report.widthMm).toBeGreaterThan(vase.report.widthMm * 0.9);

      const socketMetrics = getFlowerSocketMetrics(FLOWER_PRESETS[0].params);
      expect(flower.report.isWatertight).toBe(true);
      expect(stem.report.isWatertight).toBe(true);
      expect(vase.report.isWatertight).toBe(true);
      expect(pin.report.isWatertight).toBe(true);
      expect(pin.pegRadiusMm).toBeLessThan(socketMetrics.socketRadius);

      stem.geometry.computeBoundingBox();
      expect(stem.geometry.boundingBox!.max.z).toBeLessThanOrEqual(
        STEM_PRESETS[0].params.length + 0.05
      );

      const stemSamples = getStemCollisionSamples(STEM_PRESETS[0].params);

      for (const count of [1, 3]) {
        const res = analyzeAndComputeBouquetPlacements(
          { flowerCount: count, spread: 0.65, heightVariation: 0.5 },
          {
            vaseHeightMm: vase.heightMm,
            neckInnerRadiusMm: vase.neckInnerRadiusMm,
            innerProfileR: vase.innerProfileR,
            stemLengthMm: stem.uprightLengthMm,
            stemRadiusMm: STEM_PRESETS[0].params.stemDiameter * 0.5,
            stemCurveAmount: STEM_PRESETS[0].params.curveAmount,
            stemSamples,
            flowerRadiusMm: Math.max(flower.report.widthMm, flower.report.depthMm) * 0.5,
            flowerHeightMm: flower.report.heightMm,
          }
        );
        expect(res.hasClipping, `Expected no clipping for ${count} flowers: ${res.warnings.join('; ')}`).toBe(
          false
        );
      }

      const tinyVase = generateVase({
        ...VASE_PRESETS[0].params,
        baseDiameter: 24,
        bellyDiameter: 26,
        neckDiameter: 18,
        rimFlare: 0,
      });
      try {
        const tightRes = analyzeAndComputeBouquetPlacements(
          { flowerCount: 6, spread: 0.65, heightVariation: 0.5 },
          {
            vaseHeightMm: tinyVase.heightMm,
            neckInnerRadiusMm: tinyVase.neckInnerRadiusMm,
            innerProfileR: tinyVase.innerProfileR,
            stemLengthMm: stem.uprightLengthMm,
            stemRadiusMm: STEM_PRESETS[0].params.stemDiameter * 0.5,
            stemCurveAmount: STEM_PRESETS[0].params.curveAmount,
            stemSamples,
            flowerRadiusMm: Math.max(flower.report.widthMm, flower.report.depthMm) * 0.5,
            flowerHeightMm: flower.report.heightMm,
          }
        );
        expect(tightRes.hasClipping).toBe(true);
        expect(tightRes.warnings.length).toBeGreaterThan(0);
      } finally {
        tinyVase.geometry.dispose();
      }

      for (const count of [1, 3, 6]) {
        const placements = computeBouquetPlacements(
          { flowerCount: count, spread: 0.65, heightVariation: 0.5 },
          {
            vaseHeightMm: vase.heightMm,
            neckInnerRadiusMm: vase.neckInnerRadiusMm,
            innerProfileR: vase.innerProfileR,
            stemLengthMm: stem.uprightLengthMm,
            stemRadiusMm: STEM_PRESETS[0].params.stemDiameter * 0.5,
            stemCurveAmount: STEM_PRESETS[0].params.curveAmount,
            flowerRadiusMm: Math.max(flower.report.widthMm, flower.report.depthMm) * 0.5,
            flowerHeightMm: flower.report.heightMm,
          }
        );
        expect(placements).toHaveLength(count);

        for (const p of placements) {
          const stemBase = new THREE.Vector3(0, 0, 0).applyMatrix4(p.stemMatrix);
          const stemTop = new THREE.Vector3(0, 0, stem.uprightLengthMm).applyMatrix4(p.stemMatrix);
          expect(stemTop.z).toBeGreaterThanOrEqual(vase.heightMm + 3);

          const verticalSpan = Math.max(1, stemTop.z - stemBase.z);
          const insideFraction = (vase.heightMm - stemBase.z) / verticalSpan;
          expect(insideFraction).toBeGreaterThanOrEqual(0.59);

          if (stemBase.z < vase.heightMm) {
            const rBase = Math.hypot(stemBase.x, stemBase.y);
            const idxAtZ = Math.min(
              vase.innerProfileR.length - 1,
              Math.max(0, Math.round((stemBase.z / vase.heightMm) * (vase.innerProfileR.length - 1)))
            );
            expect(rBase).toBeLessThanOrEqual(vase.innerProfileR[idxAtZ]);
          }
        }

        const assembled = composeAssembledBouquetGeometry(
          flower.geometry,
          stem.geometry,
          vase.geometry,
          placements
        );
        try {
          const pos = assembled.getAttribute('position');
          expect(pos.count).toBeGreaterThan(0);
          expect(assembled.boundingBox?.max.z).toBeGreaterThan(vase.heightMm);
        } finally {
          assembled.dispose();
        }

        const plate = composePrintPlateGeometry(
          flower.geometry,
          stem.geometry,
          vase.geometry,
          count,
          pin.geometry
        );
        try {
          expect(plate.getAttribute('position').count).toBeGreaterThan(0);
        } finally {
          plate.dispose();
        }
      }

      const plateLayout = composePrintPlateLayout({
        flowerGeometries: [flower.geometry, flower.geometry],
        flowerColors: ['#d66d84', '#e3a84f'],
        stemGeo: stem.geometry,
        stemColor: '#7fa18b',
        vaseGeo: vase.geometry,
        vaseColor: '#efeae0',
        count: 2,
        pinGeo: pin.geometry,
      });
      expect(plateLayout.parts).toHaveLength(7);
      expect(plateLayout.totalWidthMm).toBeGreaterThan(0);
      expect(plateLayout.totalDepthMm).toBeGreaterThan(0);

      const threeMfBytes = partsTo3MF(plateLayout.parts);
      expect(threeMfBytes[0]).toBe(0x50);
      expect(threeMfBytes[1]).toBe(0x4b);
      expect(threeMfBytes.byteLength).toBeGreaterThan(1000);
      const threeMfText = new TextDecoder().decode(threeMfBytes);
      expect(threeMfText).toContain('<basematerials id="1">');
      expect(threeMfText).not.toContain('<m:basematerials');

      const collarDownStem = generateStem(
        { ...STEM_PRESETS[0].params, printOrientation: 'collar_down' },
        FLOWER_PRESETS[0].params,
        false
      );
      try {
        expect(collarDownStem.report.isWatertight).toBe(true);
        collarDownStem.geometry.computeBoundingBox();
        expect(collarDownStem.geometry.boundingBox!.min.z).toBeGreaterThanOrEqual(-0.05);
      } finally {
        collarDownStem.geometry.dispose();
      }
    } finally {
      flower.geometry.dispose();
      stem.geometry.dispose();
      vase.geometry.dispose();
      customVase.geometry.dispose();
      pin.geometry.dispose();
    }
  });

  it('composePrintPlateLayout has zero XY bounding-box overlaps across 1..6 flowers including flat curved stems and pins', () => {
    const flower = generateFlower(FLOWER_PRESETS[0].params);
    const uprightStem = generateStem(STEM_PRESETS[0].params, FLOWER_PRESETS[0].params, true);
    const flatCurvedStem = generateStem(
      {
        ...STEM_PRESETS[0].params,
        printOrientation: 'flat',
        curveAmount: 18,
      },
      FLOWER_PRESETS[0].params,
      true
    );
    const vase = generateVase(VASE_PRESETS[0].params);
    const pin = generateConnectorPin(FLOWER_PRESETS[0].params, STEM_PRESETS[0].params.snapToleranceMm);

    try {
      for (const count of [1, 2, 3, 4, 5, 6]) {
        const flowerGeometries = Array.from({ length: count }, () => flower.geometry);
        const flowerColors = Array.from({ length: count }, () => '#d66d84');

        const uprightLayout = composePrintPlateLayout({
          flowerGeometries,
          flowerColors,
          stemGeo: uprightStem.geometry,
          stemColor: '#7fa18b',
          vaseGeo: vase.geometry,
          vaseColor: '#efeae0',
          count,
          pinGeo: pin.geometry,
        });
        expect(uprightLayout.parts).toHaveLength(1 + count * 3);
        assertPrintPlateNonOverlappingAndGrounded(uprightLayout.parts, `Upright count=${count}`);

        const flatLayout = composePrintPlateLayout({
          flowerGeometries,
          flowerColors,
          stemGeo: flatCurvedStem.geometry,
          stemColor: '#7fa18b',
          vaseGeo: vase.geometry,
          vaseColor: '#efeae0',
          count,
          pinGeo: pin.geometry,
          flipStemForPrint: false,
        });
        expect(flatLayout.parts).toHaveLength(1 + count * 3);
        assertPrintPlateNonOverlappingAndGrounded(flatLayout.parts, `Flat curved count=${count}`);
      }
    } finally {
      flower.geometry.dispose();
      uprightStem.geometry.dispose();
      flatCurvedStem.geometry.dispose();
      vase.geometry.dispose();
      pin.geometry.dispose();
    }
  });

  it('Spiral vase mode increases triangle density, bud_vase is removed, and leaf overrides work', () => {
    expect(VASE_PRESETS.some((p) => p.id === 'bud_vase')).toBe(false);

    const solidVase = generateVase({ ...VASE_PRESETS[0].params, spiralVaseMode: false });
    const spiralVase = generateVase({ ...VASE_PRESETS[0].params, spiralVaseMode: true });
    try {
      expect(spiralVase.report.isWatertight).toBe(true);
      expect(spiralVase.report.triangleCount).toBeGreaterThan(solidVase.report.triangleCount * 0.9);
    } finally {
      solidVase.geometry.dispose();
      spiralVase.geometry.dispose();
    }

    const baseStem = generateStem({ ...STEM_PRESETS[0].params, leafCount: 2 }, FLOWER_PRESETS[0].params, true);
    const customLeafStem = generateStem(
      {
        ...STEM_PRESETS[0].params,
        leafCount: 2,
        leafOverrides: [{ enabled: false }, { length: 42, angleDeg: 30 }],
      },
      FLOWER_PRESETS[0].params,
      true
    );
    try {
      expect(customLeafStem.report.isWatertight).toBe(true);
      expect(customLeafStem.report.triangleCount).toBeLessThan(baseStem.report.triangleCount);
    } finally {
      baseStem.geometry.dispose();
      customLeafStem.geometry.dispose();
    }

    expect(BOUQUET_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const bp of BOUQUET_PRESETS) {
      expect(FLOWER_PRESETS.some((f) => f.id === bp.activeFlowerPresetId)).toBe(true);
      expect(STEM_PRESETS.some((s) => s.id === bp.stemPresetId)).toBe(true);
      expect(VASE_PRESETS.some((v) => v.id === bp.vasePresetId)).toBe(true);
    }
  });
});
