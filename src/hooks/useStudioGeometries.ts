import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { FlowerParams, FlowerPreset, PrintabilityReport } from '../types/flower';
import { StemParams } from '../types/stem';
import { VaseParams } from '../types/vase';
import { BouquetParams, StudioView } from '../types/studio';
import { FLOWER_PRESETS } from '../presets/flowerPresets';
import { generateFlower, GeneratedFlower } from '../geometry/flowerGenerator';
import {
  generateStem,
  GeneratedStem,
  getStemCollisionSamples,
} from '../geometry/stemGenerator';
import { generateVase, GeneratedVase } from '../geometry/vaseGenerator';
import { generateConnectorPin, GeneratedPin } from '../geometry/pinGenerator';
import {
  analyzeAndComputeBouquetPlacements,
  BouquetLayoutResult,
  composePrintPlateLayout,
  PrintPlateLayout,
} from '../geometry/bouquetComposer';
import type {
  GeometryWorkerPayload,
  GeometryWorkerResponse,
  SerializedGeometryBuffers,
} from '../workers/geometryWorker';

export interface UseStudioGeometriesParams {
  activeView: StudioView;
  flowerParams: FlowerParams;
  stemParams: StemParams;
  vaseParams: VaseParams;
  bouquetParams: BouquetParams;
  customFlowers: FlowerPreset[];
  showFlowerPreviewOnStem: boolean;
}

export interface StudioGeometriesResult {
  generatedFlower: GeneratedFlower;
  generatedStem: GeneratedStem;
  uprightStemForBouquet: GeneratedStem;
  generatedVase: GeneratedVase;
  bouquetPreviewVase: GeneratedVase;
  generatedPin: GeneratedPin;
  slotFlowerGeometries: THREE.BufferGeometry[];
  slotFlowerColors: string[];
  bouquetLayout: BouquetLayoutResult;
  printPlateLayout: PrintPlateLayout;
}

const EMPTY_REPORT: PrintabilityReport = {
  widthMm: 0,
  depthMm: 0,
  heightMm: 0,
  triangleCount: 0,
  maxOverhangDeg: 0,
  overhangWarningPct: 0,
  minPetalThicknessMm: 0,
  minAllowedThicknessMm: 0,
  baseContactAreaMm2: 0,
  volumeCm3: 0,
  estimatedPlAGrams: 0,
  isSupportFree: true,
  isBaseAdequate: true,
  isThicknessSafe: true,
  isWatertight: true,
  overallStatus: 'ready',
  warnings: [],
};

function createPlaceholderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const zeros = new Float32Array(9);
  geo.setAttribute('position', new THREE.BufferAttribute(zeros, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createPlaceholderFlower(): GeneratedFlower {
  return { geometry: createPlaceholderGeometry(), report: EMPTY_REPORT };
}

function createPlaceholderStem(): GeneratedStem {
  return {
    geometry: createPlaceholderGeometry(),
    report: EMPTY_REPORT,
    uprightLengthMm: 120,
    collarRadiusMm: 10,
    collarPosition: [0, 0, 120],
    collarRotation: [0, 0, 0],
  };
}

function createPlaceholderVase(): GeneratedVase {
  return {
    geometry: createPlaceholderGeometry(),
    report: EMPTY_REPORT,
    neckInnerRadiusMm: 22,
    heightMm: 140,
    innerProfileR: [22],
  };
}

function createPlaceholderPin(): GeneratedPin {
  return {
    geometry: createPlaceholderGeometry(),
    report: EMPTY_REPORT,
    pegRadiusMm: 4,
    totalLengthMm: 20,
  };
}

function deserializeGeometry(buffers: SerializedGeometryBuffers): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(buffers.position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(buffers.normal, 3));
  if (buffers.color) {
    geometry.setAttribute('color', new THREE.BufferAttribute(buffers.color, 3));
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function buildOverrideFlowerParams(preset: FlowerPreset, activeFlower: FlowerParams): FlowerParams {
  return {
    ...preset.params,
    baseDiameter: activeFlower.baseDiameter,
    snapFit: activeFlower.snapFit,
    snapToleranceMm: activeFlower.snapToleranceMm,
    resolution: activeFlower.resolution,
    nozzleDiameter: activeFlower.nozzleDiameter,
  };
}

export function useStudioGeometries({
  activeView,
  flowerParams,
  stemParams,
  vaseParams,
  bouquetParams,
  customFlowers,
  showFlowerPreviewOnStem,
}: UseStudioGeometriesParams): StudioGeometriesResult {
  const needFlower =
    activeView === 'flower' ||
    activeView === 'bouquet' ||
    (activeView === 'stem' && showFlowerPreviewOnStem);
  const needStem = activeView === 'stem' || activeView === 'bouquet';
  const needUprightStem =
    activeView === 'bouquet' && stemParams.printOrientation !== 'upright';
  const needVase = activeView === 'vase' || activeView === 'bouquet';
  const needPreviewVase = activeView === 'bouquet' && vaseParams.spiralVaseMode;
  const needPin = activeView === 'bouquet';
  const needOverrides = activeView === 'bouquet';

  // Synchronous initial seeding for the active view (or lightweight placeholders on 'home')
  const [generatedFlower, setGeneratedFlower] = useState<GeneratedFlower>(() =>
    needFlower ? generateFlower(flowerParams) : createPlaceholderFlower()
  );
  const [generatedStem, setGeneratedStem] = useState<GeneratedStem>(() =>
    needStem ? generateStem(stemParams, flowerParams, false) : createPlaceholderStem()
  );
  const [uprightStemState, setUprightStemState] = useState<GeneratedStem>(() =>
    needUprightStem ? generateStem(stemParams, flowerParams, true) : createPlaceholderStem()
  );
  const [generatedVase, setGeneratedVase] = useState<GeneratedVase>(() =>
    needVase ? generateVase(vaseParams) : createPlaceholderVase()
  );
  const [previewVaseState, setPreviewVaseState] = useState<GeneratedVase>(() =>
    needPreviewVase
      ? generateVase({ ...vaseParams, spiralVaseMode: false })
      : createPlaceholderVase()
  );
  const [generatedPin, setGeneratedPin] = useState<GeneratedPin>(() =>
    needPin
      ? generateConnectorPin(
          flowerParams,
          stemParams.snapToleranceMm,
          stemParams.nozzleDiameter,
          stemParams.resolution
        )
      : createPlaceholderPin()
  );

  const [overrideFlowerMap, setOverrideFlowerMap] = useState<Map<string, GeneratedFlower>>(() => {
    const map = new Map<string, GeneratedFlower>();
    if (!needOverrides) return map;
    const overrides = bouquetParams.slotOverrides ?? [];
    for (let i = 0; i < bouquetParams.flowerCount; i++) {
      const ov = overrides[i];
      if (!ov || ov.presetId === 'active' || map.has(ov.presetId)) continue;
      const preset = [...FLOWER_PRESETS, ...customFlowers].find((p) => p.id === ov.presetId);
      if (!preset) continue;
      map.set(ov.presetId, generateFlower(buildOverrideFlowerParams(preset, flowerParams)));
    }
    return map;
  });

  // Track whether each slot has been computed for real params (vs placeholder)
  const seededRef = useRef({
    flower: needFlower,
    stem: needStem,
    uprightStem: needUprightStem,
    vase: needVase,
    previewVase: needPreviewVase,
    pin: needPin,
  });

  // Track last param keys computed per slot so switching away and back skips redundant work
  const lastKeyRef = useRef<{
    flower?: string;
    stem?: string;
    uprightStem?: string;
    vase?: string;
    previewVase?: string;
    pin?: string;
    overrides: Map<string, string>;
  }>({
    flower: needFlower ? JSON.stringify(flowerParams) : undefined,
    stem: needStem ? JSON.stringify([stemParams, flowerParams]) : undefined,
    uprightStem: needUprightStem ? JSON.stringify([stemParams, flowerParams]) : undefined,
    vase: needVase ? JSON.stringify(vaseParams) : undefined,
    previewVase: needPreviewVase ? JSON.stringify(vaseParams) : undefined,
    pin: needPin
      ? JSON.stringify([
          flowerParams,
          stemParams.snapToleranceMm,
          stemParams.nozzleDiameter,
          stemParams.resolution,
        ])
      : undefined,
    overrides: new Map(),
  });

  // Worker lifecycle + latest-wins requestId tracking
  const workerRef = useRef<Worker | null>(null);
  const nextRequestIdRef = useRef(1);
  const latestRequestBySlotRef = useRef<Map<string, number>>(new Map());
  const pendingRequestsRef = useRef<Map<number, string>>(new Map());

  useEffect(() => {
    if (typeof Worker === 'undefined') return;
    const worker = new Worker(new URL('../workers/geometryWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<GeometryWorkerResponse>) => {
      const data = event.data;
      const slot = pendingRequestsRef.current.get(data.requestId);
      pendingRequestsRef.current.delete(data.requestId);
      if (!slot) return;
      if (latestRequestBySlotRef.current.get(slot) !== data.requestId) return;
      if (data.type === 'error') {
        console.error(`Geometry worker error (${slot}):`, data.message);
        return;
      }

      const geometry = deserializeGeometry(data.buffers);
      if (data.type === 'flower') {
        if (slot === 'flower') {
          setGeneratedFlower({ geometry, report: data.report });
        } else if (slot.startsWith('override:')) {
          const presetId = slot.slice('override:'.length);
          setOverrideFlowerMap((prev) => {
            const next = new Map(prev);
            next.set(presetId, { geometry, report: data.report });
            return next;
          });
        }
      } else if (data.type === 'stem') {
        const stemResult: GeneratedStem = {
          geometry,
          report: data.report,
          uprightLengthMm: data.uprightLengthMm,
          collarRadiusMm: data.collarRadiusMm,
          collarPosition: data.collarPosition,
          collarRotation: data.collarRotation,
        };
        if (slot === 'stem') {
          setGeneratedStem(stemResult);
        } else if (slot === 'uprightStem') {
          setUprightStemState(stemResult);
        }
      } else if (data.type === 'vase') {
        const vaseResult: GeneratedVase = {
          geometry,
          report: data.report,
          neckInnerRadiusMm: data.neckInnerRadiusMm,
          heightMm: data.heightMm,
          innerProfileR: data.innerProfileR,
        };
        if (slot === 'vase') {
          setGeneratedVase(vaseResult);
        } else if (slot === 'previewVase') {
          setPreviewVaseState(vaseResult);
        }
      } else if (data.type === 'pin') {
        setGeneratedPin({
          geometry,
          report: data.report,
          pegRadiusMm: data.pegRadiusMm,
          totalLengthMm: data.totalLengthMm,
        });
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
      pendingRequestsRef.current.clear();
      latestRequestBySlotRef.current.clear();
    };
  }, []);

  const dispatchWorker = (
    slot: string,
    payload: GeometryWorkerPayload
  ) => {
    const worker = workerRef.current;
    if (!worker) return false;
    const requestId = nextRequestIdRef.current++;
    latestRequestBySlotRef.current.set(slot, requestId);
    pendingRequestsRef.current.set(requestId, slot);
    worker.postMessage({ ...payload, requestId });
    return true;
  };

  // Flower effect
  useEffect(() => {
    if (!needFlower) return;
    const key = JSON.stringify(flowerParams);
    if (lastKeyRef.current.flower === key && seededRef.current.flower) return;
    lastKeyRef.current.flower = key;

    if (!seededRef.current.flower || !workerRef.current) {
      seededRef.current.flower = true;
      setGeneratedFlower(generateFlower(flowerParams));
      return;
    }
    dispatchWorker('flower', { type: 'flower', flowerParams });
  }, [needFlower, flowerParams]);

  // Stem effect
  useEffect(() => {
    if (!needStem) return;
    const key = JSON.stringify([stemParams, flowerParams]);
    if (lastKeyRef.current.stem === key && seededRef.current.stem) return;
    lastKeyRef.current.stem = key;

    if (!seededRef.current.stem || !workerRef.current) {
      seededRef.current.stem = true;
      setGeneratedStem(generateStem(stemParams, flowerParams, false));
      return;
    }
    dispatchWorker('stem', {
      type: 'stem',
      stemParams,
      flowerParams,
      forceUpright: false,
    });
  }, [needStem, stemParams, flowerParams]);

  // Upright stem for bouquet effect
  useEffect(() => {
    if (!needUprightStem) return;
    const key = JSON.stringify([stemParams, flowerParams]);
    if (lastKeyRef.current.uprightStem === key && seededRef.current.uprightStem) return;
    lastKeyRef.current.uprightStem = key;

    if (!seededRef.current.uprightStem || !workerRef.current) {
      seededRef.current.uprightStem = true;
      setUprightStemState(generateStem(stemParams, flowerParams, true));
      return;
    }
    dispatchWorker('uprightStem', {
      type: 'stem',
      stemParams,
      flowerParams,
      forceUpright: true,
    });
  }, [needUprightStem, stemParams, flowerParams]);

  // Vase effect
  useEffect(() => {
    if (!needVase) return;
    const key = JSON.stringify(vaseParams);
    if (lastKeyRef.current.vase === key && seededRef.current.vase) return;
    lastKeyRef.current.vase = key;

    if (!seededRef.current.vase || !workerRef.current) {
      seededRef.current.vase = true;
      setGeneratedVase(generateVase(vaseParams));
      return;
    }
    dispatchWorker('vase', { type: 'vase', vaseParams });
  }, [needVase, vaseParams]);

  // Preview vase (non-spiral) for bouquet effect
  useEffect(() => {
    if (!needPreviewVase) return;
    const key = JSON.stringify(vaseParams);
    if (lastKeyRef.current.previewVase === key && seededRef.current.previewVase) return;
    lastKeyRef.current.previewVase = key;

    const previewParams: VaseParams = { ...vaseParams, spiralVaseMode: false };
    if (!seededRef.current.previewVase || !workerRef.current) {
      seededRef.current.previewVase = true;
      setPreviewVaseState(generateVase(previewParams));
      return;
    }
    dispatchWorker('previewVase', { type: 'vase', vaseParams: previewParams });
  }, [needPreviewVase, vaseParams]);

  // Connector pin effect
  useEffect(() => {
    if (!needPin) return;
    const key = JSON.stringify([
      flowerParams,
      stemParams.snapToleranceMm,
      stemParams.nozzleDiameter,
      stemParams.resolution,
    ]);
    if (lastKeyRef.current.pin === key && seededRef.current.pin) return;
    lastKeyRef.current.pin = key;

    if (!seededRef.current.pin || !workerRef.current) {
      seededRef.current.pin = true;
      setGeneratedPin(
        generateConnectorPin(
          flowerParams,
          stemParams.snapToleranceMm,
          stemParams.nozzleDiameter,
          stemParams.resolution
        )
      );
      return;
    }
    dispatchWorker('pin', {
      type: 'pin',
      flowerParams,
      snapToleranceMm: stemParams.snapToleranceMm,
      nozzleDiameter: stemParams.nozzleDiameter,
      resolution: stemParams.resolution,
    });
  }, [
    needPin,
    flowerParams,
    stemParams.snapToleranceMm,
    stemParams.nozzleDiameter,
    stemParams.resolution,
  ]);

  // Bouquet slot overrides effect
  useEffect(() => {
    if (!needOverrides) return;
    const overrides = bouquetParams.slotOverrides ?? [];
    const neededIds = new Set<string>();
    const allPresets = [...FLOWER_PRESETS, ...customFlowers];

    for (let i = 0; i < bouquetParams.flowerCount; i++) {
      const ov = overrides[i];
      if (!ov || ov.presetId === 'active') continue;
      neededIds.add(ov.presetId);
    }

    // Remove unused overrides
    for (const keyId of Array.from(lastKeyRef.current.overrides.keys())) {
      if (!neededIds.has(keyId)) {
        lastKeyRef.current.overrides.delete(keyId);
      }
    }
    setOverrideFlowerMap((prev) => {
      let changed = false;
      const next = new Map(prev);
      for (const keyId of prev.keys()) {
        if (!neededIds.has(keyId)) {
          next.delete(keyId);
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    for (const presetId of neededIds) {
      const preset = allPresets.find((p) => p.id === presetId);
      if (!preset) continue;
      const ovParams = buildOverrideFlowerParams(preset, flowerParams);
      const key = JSON.stringify(ovParams);
      if (lastKeyRef.current.overrides.get(presetId) === key) continue;
      lastKeyRef.current.overrides.set(presetId, key);

      if (!workerRef.current) {
        const result = generateFlower(ovParams);
        setOverrideFlowerMap((prev) => {
          const next = new Map(prev);
          next.set(presetId, result);
          return next;
        });
      } else {
        dispatchWorker(`override:${presetId}`, { type: 'flower', flowerParams: ovParams });
      }
    }
  }, [
    needOverrides,
    bouquetParams.slotOverrides,
    bouquetParams.flowerCount,
    flowerParams,
    customFlowers,
  ]);

  const uprightStemForBouquet =
    stemParams.printOrientation === 'upright' ? generatedStem : uprightStemState;
  const bouquetPreviewVase = vaseParams.spiralVaseMode ? previewVaseState : generatedVase;

  // Dispose replaced/stale geometries on update
  const prevGeosRef = useRef<{
    flower?: THREE.BufferGeometry;
    stem?: THREE.BufferGeometry;
    uprightStem?: THREE.BufferGeometry;
    vase?: THREE.BufferGeometry;
    previewVase?: THREE.BufferGeometry;
    pin?: THREE.BufferGeometry;
    overrides?: THREE.BufferGeometry[];
  }>({});

  useEffect(() => {
    const prev = prevGeosRef.current;
    if (prev.flower && prev.flower !== generatedFlower.geometry) prev.flower.dispose();
    if (prev.stem && prev.stem !== generatedStem.geometry) prev.stem.dispose();
    if (
      prev.uprightStem &&
      prev.uprightStem !== uprightStemForBouquet.geometry &&
      prev.uprightStem !== generatedStem.geometry
    ) {
      prev.uprightStem.dispose();
    }
    if (prev.vase && prev.vase !== generatedVase.geometry) prev.vase.dispose();
    if (
      prev.previewVase &&
      prev.previewVase !== bouquetPreviewVase.geometry &&
      prev.previewVase !== generatedVase.geometry
    ) {
      prev.previewVase.dispose();
    }
    if (prev.pin && prev.pin !== generatedPin.geometry) prev.pin.dispose();

    const currentOverrides = Array.from(overrideFlowerMap.values()).map((f) => f.geometry);
    if (prev.overrides) {
      for (const oldGeo of prev.overrides) {
        if (!currentOverrides.includes(oldGeo)) oldGeo.dispose();
      }
    }

    prevGeosRef.current = {
      flower: generatedFlower.geometry,
      stem: generatedStem.geometry,
      uprightStem: uprightStemForBouquet.geometry,
      vase: generatedVase.geometry,
      previewVase: bouquetPreviewVase.geometry,
      pin: generatedPin.geometry,
      overrides: currentOverrides,
    };
  }, [
    generatedFlower.geometry,
    generatedStem.geometry,
    uprightStemForBouquet.geometry,
    generatedVase.geometry,
    bouquetPreviewVase.geometry,
    generatedPin.geometry,
    overrideFlowerMap,
  ]);

  useEffect(() => {
    return () => {
      prevGeosRef.current.flower?.dispose();
      prevGeosRef.current.stem?.dispose();
      if (prevGeosRef.current.uprightStem !== prevGeosRef.current.stem) {
        prevGeosRef.current.uprightStem?.dispose();
      }
      prevGeosRef.current.vase?.dispose();
      if (prevGeosRef.current.previewVase !== prevGeosRef.current.vase) {
        prevGeosRef.current.previewVase?.dispose();
      }
      prevGeosRef.current.pin?.dispose();
      prevGeosRef.current.overrides?.forEach((g) => g.dispose());
    };
  }, []);

  // Derived bouquet layout & print plate (computed only when in bouquet view)
  const slotFlowerGeometries = useMemo(() => {
    if (activeView !== 'bouquet') return [generatedFlower.geometry];
    const overrides = bouquetParams.slotOverrides ?? [];
    return Array.from({ length: bouquetParams.flowerCount }, (_, i) => {
      const ov = overrides[i];
      if (ov && ov.presetId !== 'active') {
        const hit = overrideFlowerMap.get(ov.presetId);
        if (hit) return hit.geometry;
      }
      return generatedFlower.geometry;
    });
  }, [
    activeView,
    bouquetParams.slotOverrides,
    bouquetParams.flowerCount,
    overrideFlowerMap,
    generatedFlower.geometry,
  ]);

  const slotFlowerColors = useMemo(() => {
    const overrides = bouquetParams.slotOverrides ?? [];
    return Array.from({ length: bouquetParams.flowerCount }, (_, i) => {
      return overrides[i]?.filamentColor ?? flowerParams.filamentColor;
    });
  }, [bouquetParams.slotOverrides, bouquetParams.flowerCount, flowerParams.filamentColor]);

  const stemCollisionSamples = useMemo(
    () => (activeView === 'bouquet' ? getStemCollisionSamples(stemParams) : []),
    [activeView, stemParams]
  );

  const maxSlotFlowerRadius = useMemo(() => {
    let maxR = Math.max(generatedFlower.report.widthMm, generatedFlower.report.depthMm) * 0.5;
    for (const g of overrideFlowerMap.values()) {
      maxR = Math.max(maxR, Math.max(g.report.widthMm, g.report.depthMm) * 0.5);
    }
    return maxR;
  }, [generatedFlower.report, overrideFlowerMap]);

  const slotFlowerMetrics = useMemo(() => {
    if (activeView !== 'bouquet') return [];
    const overrides = bouquetParams.slotOverrides ?? [];
    return Array.from({ length: bouquetParams.flowerCount }, (_, i) => {
      const ov = overrides[i];
      if (ov && ov.presetId !== 'active') {
        const hit = overrideFlowerMap.get(ov.presetId);
        if (hit) {
          return {
            radius: Math.max(hit.report.widthMm, hit.report.depthMm) * 0.5,
            height: hit.report.heightMm,
          };
        }
      }
      return {
        radius: Math.max(generatedFlower.report.widthMm, generatedFlower.report.depthMm) * 0.5,
        height: generatedFlower.report.heightMm,
      };
    });
  }, [
    activeView,
    bouquetParams.slotOverrides,
    bouquetParams.flowerCount,
    overrideFlowerMap,
    generatedFlower.report,
  ]);

  const bouquetLayout = useMemo<BouquetLayoutResult>(() => {
    if (activeView !== 'bouquet') {
      return { placements: [], hasClipping: false, warnings: [] };
    }
    return analyzeAndComputeBouquetPlacements(bouquetParams, {
      vaseHeightMm: generatedVase.heightMm,
      neckInnerRadiusMm: generatedVase.neckInnerRadiusMm,
      innerProfileR: generatedVase.innerProfileR,
      stemLengthMm: uprightStemForBouquet.uprightLengthMm,
      stemRadiusMm: stemParams.stemDiameter * 0.5,
      stemCurveAmount: stemParams.curveAmount,
      stemSamples: stemCollisionSamples,
      flowerRadiusMm: maxSlotFlowerRadius,
      flowerHeightMm: generatedFlower.report.heightMm,
      slotFlowerRadiiMm: slotFlowerMetrics.map((m) => m.radius),
      slotFlowerHeightsMm: slotFlowerMetrics.map((m) => m.height),
    });
  }, [
    activeView,
    bouquetParams,
    generatedVase.heightMm,
    generatedVase.neckInnerRadiusMm,
    generatedVase.innerProfileR,
    uprightStemForBouquet.uprightLengthMm,
    stemParams.stemDiameter,
    stemParams.curveAmount,
    stemCollisionSamples,
    maxSlotFlowerRadius,
    generatedFlower.report.heightMm,
    slotFlowerMetrics,
  ]);

  const printPlateLayout = useMemo<PrintPlateLayout>(() => {
    if (activeView !== 'bouquet') {
      return { parts: [], totalWidthMm: 0, totalDepthMm: 0 };
    }
    return composePrintPlateLayout({
      flowerGeometries: slotFlowerGeometries,
      flowerColors: slotFlowerColors,
      stemGeo: generatedStem.geometry,
      stemColor: stemParams.filamentColor,
      vaseGeo: generatedVase.geometry,
      vaseColor: vaseParams.filamentColor,
      count: bouquetParams.flowerCount,
      pinGeo: flowerParams.snapFit && stemParams.snapFit ? generatedPin.geometry : undefined,
      pinColor: stemParams.filamentColor,
      flipStemForPrint: stemParams.printOrientation === 'upright',
    });
  }, [
    activeView,
    slotFlowerGeometries,
    slotFlowerColors,
    generatedStem.geometry,
    stemParams.filamentColor,
    generatedVase.geometry,
    vaseParams.filamentColor,
    bouquetParams.flowerCount,
    flowerParams.snapFit,
    stemParams.snapFit,
    generatedPin.geometry,
    stemParams.printOrientation,
  ]);

  return {
    generatedFlower,
    generatedStem,
    uprightStemForBouquet,
    generatedVase,
    bouquetPreviewVase,
    generatedPin,
    slotFlowerGeometries,
    slotFlowerColors,
    bouquetLayout,
    printPlateLayout,
  };
}
