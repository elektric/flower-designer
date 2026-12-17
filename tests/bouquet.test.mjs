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
    `npx tsc --ignoreConfig src/presets/flowerPresets.ts src/presets/stemPresets.ts src/presets/vasePresets.ts src/geometry/flowerGenerator.ts src/geometry/stemGenerator.ts src/geometry/vaseGenerator.ts src/geometry/pinGenerator.ts src/geometry/bouquetComposer.ts --outDir "${outDir}" --module commonjs --target es2022 --esModuleInterop --skipLibCheck`,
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
  assert.match(bouquetVp, /hasFittedRef/);
});

test('Default flower, stem, and vase render into bouquet placements for 1..6 flowers', () => {
  const { FLOWER_PRESETS } = require(path.join(outDir, 'presets/flowerPresets.js'));
  const { STEM_PRESETS } = require(path.join(outDir, 'presets/stemPresets.js'));
  const { VASE_PRESETS } = require(path.join(outDir, 'presets/vasePresets.js'));
  const { generateFlower, getFlowerSocketMetrics } = require(
    path.join(outDir, 'geometry/flowerGenerator.js')
  );
  const { generateStem } = require(path.join(outDir, 'geometry/stemGenerator.js'));
  const { generateVase } = require(path.join(outDir, 'geometry/vaseGenerator.js'));
  const { generateConnectorPin } = require(path.join(outDir, 'geometry/pinGenerator.js'));
  const {
    computeBouquetPlacements,
    composeAssembledBouquetGeometry,
    composePrintPlateGeometry,
  } = require(path.join(outDir, 'geometry/bouquetComposer.js'));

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

  for (const count of [1, 3, 6]) {
    const placements = computeBouquetPlacements(
      { flowerCount: count, spread: 0.65, heightVariation: 0.5 },
      vase.heightMm,
      vase.neckInnerRadiusMm,
      stem.uprightLengthMm
    );
    assert.equal(placements.length, count);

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
});
