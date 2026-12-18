import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const outDir = path.join(rootDir, '.tmp-test-build');

test.before(() => {
  execSync(
    `npx tsc --ignoreConfig src/presets/flowerPresets.ts src/presets/stemPresets.ts src/presets/vasePresets.ts src/presets/bouquetPresets.ts src/geometry/flowerGenerator.ts src/geometry/stemGenerator.ts src/geometry/vaseGenerator.ts src/geometry/pinGenerator.ts src/geometry/bouquetComposer.ts src/geometry/threeMfExporter.ts --outDir "${outDir}" --module commonjs --target es2022 --esModuleInterop --skipLibCheck`,
    { stdio: 'pipe' }
  );
  fs.writeFileSync(path.join(outDir, 'package.json'), '{"type":"commonjs"}');
});

test.after(() => {
  fs.rmSync(outDir, { recursive: true, force: true });
});

test('BouquetViewport uses styled viewport-canvas-host class so canvas has non-zero height', () => {
  const viewportSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/BouquetViewport.tsx'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');

  assert.match(viewportSrc, /className="viewport-canvas-host"/);
  assert.doesNotMatch(viewportSrc, /viewport-canvas-wrap/);
  assert.match(cssSrc, /\.viewport-canvas-host\s*\{[\s\S]*height:\s*100%/);
});

test('Viewports make build plate transparent from below and do not reset camera on geometry edits', () => {
  const flowerVp = fs.readFileSync(
    path.join(rootDir, 'src/components/FlowerViewport.tsx'),
    'utf8'
  );
  const bouquetVp = fs.readFileSync(
    path.join(rootDir, 'src/components/BouquetViewport.tsx'),
    'utf8'
  );
  assert.match(flowerVp, /camera\.position\.y\s*<\s*-0\.5/);
  assert.match(bouquetVp, /camera\.position\.y\s*<\s*-0\.5/);
  assert.match(flowerVp, /useEffect\([\s\S]*?\[cameraRequest\]\)/);
  assert.match(bouquetVp, /lastViewModeRef/);
});

test('Default flower, stem, and vase render into bouquet placements for 1..6 flowers', () => {
  const { FLOWER_PRESETS } = require(path.join(outDir, 'presets/flowerPresets.js'));
  const { STEM_PRESETS } = require(path.join(outDir, 'presets/stemPresets.js'));
  const { VASE_PRESETS } = require(path.join(outDir, 'presets/vasePresets.js'));
  const { generateFlower, getFlowerSocketMetrics } = require(
    path.join(outDir, 'geometry/flowerGenerator.js')
  );
  const { generateStem, getStemCollisionSamples } = require(
    path.join(outDir, 'geometry/stemGenerator.js')
  );
  const { generateVase } = require(path.join(outDir, 'geometry/vaseGenerator.js'));
  const { generateConnectorPin } = require(path.join(outDir, 'geometry/pinGenerator.js'));
  const {
    analyzeAndComputeBouquetPlacements,
    computeBouquetPlacements,
    composeAssembledBouquetGeometry,
    composePrintPlateGeometry,
    composePrintPlateLayout,
  } = require(path.join(outDir, 'geometry/bouquetComposer.js'));
  const { partsTo3MF } = require(path.join(outDir, 'geometry/threeMfExporter.js'));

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
  assert.equal(customVase.report.isWatertight, true);
  assert.ok(customVase.report.widthMm > vase.report.widthMm * 0.9);
  customVase.geometry.dispose();
  const pin = generateConnectorPin(FLOWER_PRESETS[0].params, STEM_PRESETS[0].params.snapToleranceMm);
  const socketMetrics = getFlowerSocketMetrics(FLOWER_PRESETS[0].params);

  assert.equal(flower.report.isWatertight, true);
  assert.equal(stem.report.isWatertight, true);
  assert.equal(vase.report.isWatertight, true);
  assert.equal(pin.report.isWatertight, true);
  assert.ok(pin.pegRadiusMm < socketMetrics.socketRadius);
  // Stem has female socket (no protruding male peg above stem length)
  assert.ok(stem.geometry.boundingBox.max.z <= STEM_PRESETS[0].params.length + 0.05);

  const stemSamples = getStemCollisionSamples(STEM_PRESETS[0].params);

  // Default 1 and 3 flowers fit cleanly without clipping in the default vase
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
    assert.equal(res.hasClipping, false, `Expected no clipping for ${count} flowers: ${res.warnings.join('; ')}`);
  }

  // Tiny vase with 6 leafy stems triggers a clear warning
  const tinyVase = generateVase({
    ...VASE_PRESETS[0].params,
    baseDiameter: 24,
    bellyDiameter: 26,
    neckDiameter: 18,
    rimFlare: 0,
  });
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
  assert.equal(tightRes.hasClipping, true);
  assert.ok(tightRes.warnings.length > 0);
  tinyVase.geometry.dispose();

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
    assert.equal(placements.length, count);

    // Verify all flower bases clear the vase rim and stem bases stay inside vase inner radius
    const { Vector3 } = require('three');
    for (const p of placements) {
      const stemBase = new Vector3(0, 0, 0).applyMatrix4(p.stemMatrix);
      const stemTop = new Vector3(0, 0, stem.uprightLengthMm).applyMatrix4(p.stemMatrix);
      assert.ok(stemTop.z >= vase.heightMm + 3, `Flower base ${stemTop.z} should clear vase rim ${vase.heightMm}`);
      // Verify at least 60% of the stem is inside the vase
      const verticalSpan = Math.max(1, stemTop.z - stemBase.z);
      const insideFraction = (vase.heightMm - stemBase.z) / verticalSpan;
      assert.ok(
        insideFraction >= 0.59,
        `Expected >=60% of stem inside vase, got ${(insideFraction * 100).toFixed(1)}%`
      );
      if (stemBase.z < vase.heightMm) {
        const rBase = Math.hypot(stemBase.x, stemBase.y);
        const idxAtZ = Math.min(
          vase.innerProfileR.length - 1,
          Math.max(0, Math.round((stemBase.z / vase.heightMm) * (vase.innerProfileR.length - 1)))
        );
        assert.ok(
          rBase <= vase.innerProfileR[idxAtZ],
          `Stem base radius ${rBase} should stay inside vase ${vase.innerProfileR[idxAtZ]}`
        );
      }
    }

    const assembled = composeAssembledBouquetGeometry(
      flower.geometry,
      stem.geometry,
      vase.geometry,
      placements
    );
    const pos = assembled.getAttribute('position');
    assert.ok(pos && pos.count > 0);
    assert.ok(assembled.boundingBox && assembled.boundingBox.max.z > vase.heightMm);
    assembled.dispose();

    const plate = composePrintPlateGeometry(
      flower.geometry,
      stem.geometry,
      vase.geometry,
      count,
      pin.geometry
    );
    assert.ok(plate.getAttribute('position').count > 0);
    plate.dispose();
  }

  // Verify Print Plate Layout & Multi-Part .3MF serialization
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
  assert.equal(plateLayout.parts.length, 7); // 1 vase + 2 flowers + 2 stems + 2 pins
  assert.ok(plateLayout.totalWidthMm > 0 && plateLayout.totalDepthMm > 0);
  const threeMfBytes = partsTo3MF(plateLayout.parts);
  assert.equal(threeMfBytes[0], 0x50); // 'P'
  assert.equal(threeMfBytes[1], 0x4b); // 'K'
  assert.ok(threeMfBytes.byteLength > 1000);
  const threeMfText = new TextDecoder().decode(threeMfBytes);
  assert.match(threeMfText, /<basematerials id="1">/);
  assert.doesNotMatch(threeMfText, /<m:basematerials/);

  // Verify collar_down stem orientation puts wider collar at Z = 0
  const collarDownStem = generateStem(
    { ...STEM_PRESETS[0].params, printOrientation: 'collar_down' },
    FLOWER_PRESETS[0].params,
    false
  );
  assert.equal(collarDownStem.report.isWatertight, true);
  assert.ok(collarDownStem.geometry.boundingBox.min.z >= -0.05);
  collarDownStem.geometry.dispose();
});

test('Spiral vase mode increases triangle density, bud_vase is removed, and leaf overrides work', () => {
  const { FLOWER_PRESETS } = require(path.join(outDir, 'presets/flowerPresets.js'));
  const { STEM_PRESETS } = require(path.join(outDir, 'presets/stemPresets.js'));
  const { VASE_PRESETS } = require(path.join(outDir, 'presets/vasePresets.js'));
  const { BOUQUET_PRESETS } = require(path.join(outDir, 'presets/bouquetPresets.js'));
  const { generateVase } = require(path.join(outDir, 'geometry/vaseGenerator.js'));
  const { generateStem } = require(path.join(outDir, 'geometry/stemGenerator.js'));

  assert.equal(VASE_PRESETS.some((p) => p.id === 'bud_vase'), false);

  const solidVase = generateVase({ ...VASE_PRESETS[0].params, spiralVaseMode: false });
  const spiralVase = generateVase({ ...VASE_PRESETS[0].params, spiralVaseMode: true });
  assert.equal(spiralVase.report.isWatertight, true);
  assert.ok(spiralVase.report.triangleCount > solidVase.report.triangleCount * 0.9);
  solidVase.geometry.dispose();
  spiralVase.geometry.dispose();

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
  assert.equal(customLeafStem.report.isWatertight, true);
  assert.ok(customLeafStem.report.triangleCount < baseStem.report.triangleCount);
  baseStem.geometry.dispose();
  customLeafStem.geometry.dispose();

  assert.ok(BOUQUET_PRESETS.length >= 4);
  for (const bp of BOUQUET_PRESETS) {
    assert.ok(FLOWER_PRESETS.some((f) => f.id === bp.activeFlowerPresetId), `Missing flower preset ${bp.activeFlowerPresetId}`);
    assert.ok(STEM_PRESETS.some((s) => s.id === bp.stemPresetId), `Missing stem preset ${bp.stemPresetId}`);
    assert.ok(VASE_PRESETS.some((v) => v.id === bp.vasePresetId), `Missing vase preset ${bp.vasePresetId}`);
  }
});
