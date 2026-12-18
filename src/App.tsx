import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Flower2,
  Flame,
  Grid3x3,
  RotateCcw,
  RefreshCw,
  Shuffle,
  Eye,
  Box,
  Check,
  Home,
  Sprout,
  Cylinder,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Share2,
  History,
} from 'lucide-react';
import { APP_VERSION } from './data/changelog';
import { ReleaseNotesModal } from './components/ReleaseNotesModal';
import { FlowerParams, FlowerPreset } from './types/flower';
import { StemParams } from './types/stem';
import { VaseParams } from './types/vase';
import {
  BouquetParams,
  BouquetSlotOverride,
  BouquetViewMode,
  CombinedExportMode,
  PrinterBedSizeMm,
  StudioView,
} from './types/studio';
import { FILAMENT_SWATCHES, FLOWER_PRESETS } from './presets/flowerPresets';
import { STEM_PRESETS } from './presets/stemPresets';
import { VASE_PRESETS } from './presets/vasePresets';
import { BOUQUET_PRESETS } from './presets/bouquetPresets';
import { generateFlower, GeneratedFlower } from './geometry/flowerGenerator';
import { generateStem, getStemCollisionSamples } from './geometry/stemGenerator';
import { generateVase } from './geometry/vaseGenerator';
import { generateConnectorPin } from './geometry/pinGenerator';
import {
  analyzeAndComputeBouquetPlacements,
  composeAssembledBouquetGeometry,
  composePrintPlateLayout,
  mergeTransformedGeometries,
} from './geometry/bouquetComposer';
import { downloadSTL } from './geometry/stlExporter';
import { download3MF, ThreeMfPart } from './geometry/threeMfExporter';
import { buildShareUrl, loadStudioSession, saveStudioSession } from './utils/studioStorage';
import { CameraPreset, FlowerViewport, ViewMode } from './components/FlowerViewport';
import { ControlPanel } from './components/ControlPanel';
import { StemControlPanel } from './components/StemControlPanel';
import { VaseControlPanel } from './components/VaseControlPanel';
import { BouquetControlPanel } from './components/BouquetControlPanel';
import { BouquetViewport } from './components/BouquetViewport';
import { PrintabilityHUD } from './components/PrintabilityHUD';
import { MeshQualityWidget } from './components/MeshQualityWidget';
import { HomePage } from './components/HomePage';

const FLOW_ORDER: StudioView[] = ['flower', 'stem', 'vase', 'bouquet'];

export const App: React.FC = () => {
  const initialSession = useMemo(() => loadStudioSession(), []);

  const [activeView, setActiveView] = useState<StudioView>(
    initialSession?.fromShareLink ? 'bouquet' : 'home'
  );
  const [guidedFlow, setGuidedFlow] = useState(false);

  // Flower state
  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialSession?.flowerParams ? null : FLOWER_PRESETS[0].id
  );
  const [flowerParams, setFlowerParams] = useState<FlowerParams>(
    () => ({ ...FLOWER_PRESETS[0].params, ...initialSession?.flowerParams })
  );
  const [customFlowers, setCustomFlowers] = useState<FlowerPreset[]>(
    () => initialSession?.customFlowers ?? []
  );

  // Stem state
  const [activeStemPresetId, setActiveStemPresetId] = useState<string | null>(
    initialSession?.stemParams ? null : STEM_PRESETS[0].id
  );
  const [stemParams, setStemParams] = useState<StemParams>(
    () => ({ ...STEM_PRESETS[0].params, ...initialSession?.stemParams })
  );

  // Vase state
  const [activeVasePresetId, setActiveVasePresetId] = useState<string | null>(
    initialSession?.vaseParams ? null : VASE_PRESETS[0].id
  );
  const [vaseParams, setVaseParams] = useState<VaseParams>(
    () => ({ ...VASE_PRESETS[0].params, ...initialSession?.vaseParams })
  );

  // Bouquet, bed & export state
  const [bouquetParams, setBouquetParams] = useState<BouquetParams>(
    () =>
      initialSession?.bouquetParams ?? {
        flowerCount: 3,
        spread: 0.65,
        heightVariation: 0.5,
        slotOverrides: [],
      }
  );
  const [bedSizeMm, setBedSizeMm] = useState<PrinterBedSizeMm>(
    initialSession?.bedSizeMm ?? 220
  );
  const [bouquetViewMode, setBouquetViewMode] = useState<BouquetViewMode>('assembled');
  const [combinedExportMode, setCombinedExportMode] = useState<CombinedExportMode>('print_plate');

  // Viewport state
  const [viewMode, setViewMode] = useState<ViewMode>('shaded');
  const [showWireframe, setShowWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showBuildPlate, setShowBuildPlate] = useState(true);
  const [cameraRequest, setCameraRequest] = useState<{ preset: CameraPreset; seq: number } | null>(
    null
  );
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [showFlowerPreviewOnStem, setShowFlowerPreviewOnStem] = useState(true);
  const [activeBouquetPresetId, setActiveBouquetPresetId] = useState<string | null>(null);
  const [panelWidth, setPanelWidth] = useState<number>(380);
  const [isResizingPanel, setIsResizingPanel] = useState(false);

  const handlePanelResizeStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = panelWidth;
      setIsResizingPanel(true);

      const onMove = (ev: PointerEvent) => {
        const maxW = Math.max(320, Math.min(580, window.innerWidth - 340));
        const nextW = Math.round(Math.min(maxW, Math.max(280, startWidth + (ev.clientX - startX))));
        setPanelWidth(nextW);
      };

      const onUp = () => {
        setIsResizingPanel(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [panelWidth]
  );

  // Auto-save active session to localStorage
  useEffect(() => {
    saveStudioSession({
      flowerParams,
      stemParams,
      vaseParams,
      bouquetParams,
      bedSizeMm,
      customFlowers,
    });
  }, [flowerParams, stemParams, vaseParams, bouquetParams, bedSizeMm, customFlowers]);

  // Generated geometries
  const generatedFlower = useMemo(() => generateFlower(flowerParams), [flowerParams]);

  // Generate override flower geometries for mixed bouquets
  const overrideFlowerMap = useMemo(() => {
    const map = new Map<string, GeneratedFlower>();
    const overrides = bouquetParams.slotOverrides ?? [];
    for (let i = 0; i < bouquetParams.flowerCount; i++) {
      const ov = overrides[i];
      if (!ov || ov.presetId === 'active' || map.has(ov.presetId)) continue;
      const preset = [...FLOWER_PRESETS, ...customFlowers].find((p) => p.id === ov.presetId);
      if (!preset) continue;
      map.set(
        ov.presetId,
        generateFlower({
          ...preset.params,
          baseDiameter: flowerParams.baseDiameter,
          snapFit: flowerParams.snapFit,
          snapToleranceMm: flowerParams.snapToleranceMm,
          resolution: flowerParams.resolution,
          nozzleDiameter: flowerParams.nozzleDiameter,
        })
      );
    }
    return map;
  }, [
    bouquetParams.slotOverrides,
    bouquetParams.flowerCount,
    flowerParams.baseDiameter,
    flowerParams.snapFit,
    flowerParams.snapToleranceMm,
    flowerParams.resolution,
    flowerParams.nozzleDiameter,
    customFlowers,
  ]);

  const slotFlowerGeometries = useMemo(() => {
    const overrides = bouquetParams.slotOverrides ?? [];
    return Array.from({ length: bouquetParams.flowerCount }, (_, i) => {
      const ov = overrides[i];
      if (ov && ov.presetId !== 'active') {
        const hit = overrideFlowerMap.get(ov.presetId);
        if (hit) return hit.geometry;
      }
      return generatedFlower.geometry;
    });
  }, [bouquetParams.slotOverrides, bouquetParams.flowerCount, overrideFlowerMap, generatedFlower]);

  const slotFlowerColors = useMemo(() => {
    const overrides = bouquetParams.slotOverrides ?? [];
    return Array.from({ length: bouquetParams.flowerCount }, (_, i) => {
      return overrides[i]?.filamentColor ?? flowerParams.filamentColor;
    });
  }, [bouquetParams.slotOverrides, bouquetParams.flowerCount, flowerParams.filamentColor]);

  const generatedStem = useMemo(
    () => generateStem(stemParams, flowerParams, false),
    [stemParams, flowerParams]
  );
  const uprightStemForBouquet = useMemo(
    () =>
      stemParams.printOrientation === 'upright'
        ? generatedStem
        : generateStem(stemParams, flowerParams, true),
    [stemParams, flowerParams, generatedStem]
  );
  const generatedVase = useMemo(() => generateVase(vaseParams), [vaseParams]);
  const bouquetPreviewVase = useMemo(
    () =>
      vaseParams.spiralVaseMode
        ? generateVase({ ...vaseParams, spiralVaseMode: false })
        : generatedVase,
    [vaseParams, generatedVase]
  );
  const generatedPin = useMemo(
    () =>
      generateConnectorPin(
        flowerParams,
        stemParams.snapToleranceMm,
        stemParams.nozzleDiameter,
        stemParams.resolution
      ),
    [flowerParams, stemParams.snapToleranceMm, stemParams.nozzleDiameter, stemParams.resolution]
  );

  const stemCollisionSamples = useMemo(() => getStemCollisionSamples(stemParams), [stemParams]);

  const maxSlotFlowerRadius = useMemo(() => {
    let maxR = Math.max(generatedFlower.report.widthMm, generatedFlower.report.depthMm) * 0.5;
    for (const g of overrideFlowerMap.values()) {
      maxR = Math.max(maxR, Math.max(g.report.widthMm, g.report.depthMm) * 0.5);
    }
    return maxR;
  }, [generatedFlower.report, overrideFlowerMap]);

  const slotFlowerMetrics = useMemo(() => {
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
  }, [bouquetParams.slotOverrides, bouquetParams.flowerCount, overrideFlowerMap, generatedFlower.report]);

  const bouquetLayout = useMemo(
    () =>
      analyzeAndComputeBouquetPlacements(bouquetParams, {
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
      }),
    [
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
    ]
  );
  const bouquetPlacements = bouquetLayout.placements;

  const printPlateLayout = useMemo(
    () =>
      composePrintPlateLayout({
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
      }),
    [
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
    ]
  );

  // Dispose previous geometries on change
  const prevGeosRef = useRef<{
    flower?: ReturnType<typeof generateFlower>['geometry'];
    stem?: ReturnType<typeof generateStem>['geometry'];
    uprightStem?: ReturnType<typeof generateStem>['geometry'];
    vase?: ReturnType<typeof generateVase>['geometry'];
    previewVase?: ReturnType<typeof generateVase>['geometry'];
    pin?: ReturnType<typeof generateConnectorPin>['geometry'];
    overrides?: ReturnType<typeof generateFlower>['geometry'][];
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

  const showToast = useCallback((msg: string) => {
    setExportToast(msg);
    window.setTimeout(() => setExportToast(null), 4200);
  }, []);

  const handleCopyShareLink = useCallback(async () => {
    const url = buildShareUrl({
      flowerParams,
      stemParams,
      vaseParams,
      bouquetParams,
      bedSizeMm,
      customFlowers,
    });
    try {
      await navigator.clipboard.writeText(url);
      showToast('Copied shareable design link to clipboard!');
    } catch {
      window.history.replaceState(null, '', url);
      showToast('Updated URL with your current design!');
    }
  }, [flowerParams, stemParams, vaseParams, bouquetParams, bedSizeMm, showToast]);

  // Flower handlers
  const handleFlowerChange = useCallback(
    <K extends keyof FlowerParams>(key: K, value: FlowerParams[K]) => {
      setFlowerParams((prev) => {
        const next = { ...prev, [key]: value };
        if (key === 'outerOpenAngle' && typeof value === 'number' && next.innerOpenAngle > value) {
          next.innerOpenAngle = value;
        }
        return next;
      });
      if (key === 'snapFit' && typeof value === 'boolean') {
        setStemParams((prev) => ({ ...prev, snapFit: value }));
      }
      if (key === 'snapToleranceMm' && typeof value === 'number') {
        setStemParams((prev) => ({ ...prev, snapToleranceMm: value }));
      }
      setActivePresetId(null);
    },
    []
  );

  const handleSelectFlowerPreset = useCallback(
    (presetId: string) => {
      const found = [...FLOWER_PRESETS, ...customFlowers].find((p) => p.id === presetId);
      if (!found) return;
      setFlowerParams({ ...found.params });
      setActivePresetId(found.id);
    },
    [customFlowers]
  );

  const handleSaveCustomFlower = useCallback(
    (name: string) => {
      const id = `custom-${Date.now()}`;
      const newPreset: FlowerPreset = {
        id,
        name,
        tagline: 'Saved custom flower design',
        params: { ...flowerParams },
      };
      setCustomFlowers((prev) => [...prev, newPreset]);
      setActivePresetId(id);
      showToast(`Saved "${name}" to Flower Library`);
    },
    [flowerParams, showToast]
  );

  const handleDeleteCustomFlower = useCallback((presetId: string) => {
    setCustomFlowers((prev) => prev.filter((p) => p.id !== presetId));
    setActivePresetId((prev) => (prev === presetId ? null : prev));
    setBouquetParams((prev) => ({
      ...prev,
      slotOverrides: (prev.slotOverrides ?? []).map((ov) =>
        ov?.presetId === presetId ? null : ov
      ),
    }));
  }, []);

  // Stem handlers
  const handleStemChange = useCallback(
    <K extends keyof StemParams>(key: K, value: StemParams[K]) => {
      setStemParams((prev) => ({ ...prev, [key]: value }));
      if (key === 'snapFit' && typeof value === 'boolean') {
        setFlowerParams((prev) => ({ ...prev, snapFit: value }));
      }
      if (key === 'snapToleranceMm' && typeof value === 'number') {
        setFlowerParams((prev) => ({ ...prev, snapToleranceMm: value }));
      }
      setActiveStemPresetId(null);
    },
    []
  );

  const handleSelectStemPreset = useCallback((presetId: string) => {
    const found = STEM_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setStemParams({ ...found.params });
    setActiveStemPresetId(found.id);
  }, []);

  // Vase handlers
  const handleVaseChange = useCallback(
    <K extends keyof VaseParams>(key: K, value: VaseParams[K]) => {
      setVaseParams((prev) => ({ ...prev, [key]: value }));
      setActiveVasePresetId(null);
    },
    []
  );

  const handleSelectVasePreset = useCallback((presetId: string) => {
    const found = VASE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setVaseParams({ ...found.params });
    setActiveVasePresetId(found.id);
  }, []);

  const handleBouquetChange = useCallback(
    <K extends keyof BouquetParams>(key: K, value: BouquetParams[K]) => {
      setBouquetParams((prev) => ({ ...prev, [key]: value }));
      setActiveBouquetPresetId(null);
    },
    []
  );

  const handleSelectBouquetPreset = useCallback((presetId: string) => {
    const found = BOUQUET_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setBouquetParams({
      ...found.params,
      slotOverrides: found.params.slotOverrides?.map((s) => (s ? { ...s } : null)) ?? [],
    });
    setActiveBouquetPresetId(found.id);

    const flowerPreset = FLOWER_PRESETS.find((p) => p.id === found.activeFlowerPresetId);
    if (flowerPreset) {
      setFlowerParams({ ...flowerPreset.params });
      setActivePresetId(flowerPreset.id);
    }
    const stemPreset = STEM_PRESETS.find((p) => p.id === found.stemPresetId);
    if (stemPreset) {
      setStemParams({ ...stemPreset.params });
      setActiveStemPresetId(stemPreset.id);
    }
    const vasePreset = VASE_PRESETS.find((p) => p.id === found.vasePresetId);
    if (vasePreset) {
      setVaseParams({ ...vasePreset.params });
      setActiveVasePresetId(vasePreset.id);
    }
  }, []);

  const handleUpdateSlotOverride = useCallback(
    (slotIndex: number, override: BouquetSlotOverride | null) => {
      setBouquetParams((prev) => {
        const nextSlots = [...(prev.slotOverrides ?? [])];
        nextSlots[slotIndex] = override;
        return { ...prev, slotOverrides: nextSlots };
      });
      setActiveBouquetPresetId(null);
    },
    []
  );

  const handleSelectView = useCallback((view: StudioView, startGuided = false) => {
    setActiveView(view);
    setGuidedFlow(startGuided);
    setCameraRequest(null);
  }, []);

  const handleReset = useCallback(() => {
    if (activeView === 'flower') {
      const fallback = FLOWER_PRESETS.find((p) => p.id === activePresetId) ?? FLOWER_PRESETS[0];
      setFlowerParams({ ...fallback.params });
      setActivePresetId(fallback.id);
    } else if (activeView === 'stem') {
      const fallback = STEM_PRESETS.find((p) => p.id === activeStemPresetId) ?? STEM_PRESETS[0];
      setStemParams({ ...fallback.params });
      setActiveStemPresetId(fallback.id);
    } else if (activeView === 'vase') {
      const fallback = VASE_PRESETS.find((p) => p.id === activeVasePresetId) ?? VASE_PRESETS[0];
      setVaseParams({ ...fallback.params });
      setActiveVasePresetId(fallback.id);
    }
  }, [activeView, activePresetId, activeStemPresetId, activeVasePresetId]);

  const handleRandomizeFlower = useCallback(() => {
    const rand = (min: number, max: number) => min + Math.random() * (max - min);
    const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    setFlowerParams((prev) => {
      const maxAngle = prev.supportFreeLock ? prev.maxOverhangDeg : 60;
      const outerAngle = Math.round(rand(28, maxAngle));
      const innerAngle = Math.round(rand(8, Math.min(28, outerAngle - 6)));
      const minThick = Number((prev.nozzleDiameter * 2).toFixed(2));
      return {
        ...prev,
        layerCount: randInt(2, 5),
        petalsPerLayer: randInt(5, 13),
        layerCountTaper: Number(rand(0, 0.35).toFixed(2)),
        arrangement: pick([
          'golden_angle',
          'fibonacci_spiral',
          'fibonacci_layers',
          'alternating',
          'spiral',
        ]),
        layerTwistDeg: randInt(0, 35),
        innerScale: Number(rand(0.42, 0.72).toFixed(2)),
        layerSpacingZ: Number(rand(0.8, 2.2).toFixed(1)),
        petalLength: randInt(24, 46),
        petalWidth: Number(rand(10, 24).toFixed(1)),
        petalThickness: Number(Math.max(minThick, rand(1.4, 2.4)).toFixed(1)),
        bellyPosition: Number(rand(0.38, 0.68).toFixed(2)),
        tipSharpness: Number(rand(0.08, 0.92).toFixed(2)),
        baseWidthRatio: Number(rand(0.4, 0.65).toFixed(2)),
        outerOpenAngle: outerAngle,
        innerOpenAngle: innerAngle,
        curlAmount: Number(rand(-0.35, prev.supportFreeLock ? 0.2 : 0.4).toFixed(2)),
        cupDepth: Number(rand(0.3, 0.8).toFixed(2)),
        edgeWaveAmp: Number(rand(0, 1.0).toFixed(1)),
        edgeWaveFreq: randInt(1, 3),
        centerStyle: pick(['seeds', 'dome', 'spiral_bud', 'minimal']),
        baseDiameter: randInt(22, 34),
        filamentColor: pick(FILAMENT_SWATCHES).hex,
      };
    });
    setActivePresetId(null);
  }, []);

  const handleRandomizeStem = useCallback(() => {
    const rand = (min: number, max: number) => min + Math.random() * (max - min);
    const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    setStemParams((prev) => ({
      ...prev,
      length: randInt(95, 195),
      stemDiameter: Number(rand(5, 9).toFixed(1)),
      curveAmount: Number(rand(-0.28, 0.28).toFixed(2)),
      leafCount: randInt(0, 6),
      leafLength: randInt(16, 36),
      leafWidth: Number(rand(8, 17).toFixed(1)),
      leafAngleDeg: randInt(24, prev.supportFreeLock ? Math.max(26, prev.maxOverhangDeg - 2) : 55),
      leafCurl: Number(rand(-0.15, 0.28).toFixed(2)),
      leafArrangement: pick(['alternating', 'spiral', 'opposite']),
      leafOverrides: [],
      thornCount: randInt(0, 14),
      thornSize: Number(rand(2.5, 5.5).toFixed(1)),
      thornSharpness: Number(rand(0.45, 0.9).toFixed(2)),
      filamentColor: pick(['#7fa18b', '#5d826b', '#4d6f5b', '#6c7a89', '#efeae0']),
    }));
    setActiveStemPresetId(null);
  }, []);

  const handleRandomizeVase = useCallback(() => {
    const rand = (min: number, max: number) => min + Math.random() * (max - min);
    const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    const baseDiameter = randInt(48, 84);
    const bellyDiameter = randInt(Math.max(baseDiameter + 10, 68), 116);
    const neckDiameter = randInt(34, Math.min(72, bellyDiameter - 10));

    setVaseParams((prev) => ({
      ...prev,
      height: randInt(115, 200),
      baseDiameter,
      bellyDiameter,
      bellyHeightRatio: Number(rand(0.28, 0.62).toFixed(2)),
      neckDiameter,
      rimFlare: randInt(2, 14),
      surfaceStyle: pick(['smooth', 'spiral_ribs', 'wavy', 'voronoi']),
      ribCount: randInt(8, 22),
      ribDepth: Number(rand(1.0, 3.4).toFixed(1)),
      twistDeg: randInt(-135, 135),
      waveAmp: Number(rand(1.2, 4.2).toFixed(1)),
      waveFreq: randInt(2, 5),
      voronoiCells: randInt(20, 48),
      voronoiDepth: Number(rand(1.2, 2.8).toFixed(1)),
      filamentColor: pick(FILAMENT_SWATCHES).hex,
    }));
    setActiveVasePresetId(null);
  }, []);

  const handleRandomizeActive = useCallback(() => {
    if (activeView === 'flower') handleRandomizeFlower();
    else if (activeView === 'stem') handleRandomizeStem();
    else if (activeView === 'vase') handleRandomizeVase();
  }, [activeView, handleRandomizeFlower, handleRandomizeStem, handleRandomizeVase]);

  const handleExportPart = useCallback(
    (part: 'flower' | 'stem' | 'vase' | 'pin') => {
      if (part === 'flower') {
        const slug = activePresetId ?? 'custom-flower';
        const filename = `floracad-${slug}-${Math.round(generatedFlower.report.widthMm)}mm.stl`;
        const bytes = downloadSTL(generatedFlower.geometry, filename);
        showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB)`);
      } else if (part === 'stem') {
        const slug = activeStemPresetId ?? 'custom-stem';
        const filename = `floracad-${slug}-${Math.round(stemParams.length)}mm.stl`;
        const bytes = downloadSTL(generatedStem.geometry, filename);
        showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB)`);
      } else if (part === 'vase') {
        const slug = activeVasePresetId ?? 'custom-vase';
        const filename = `floracad-${slug}-${Math.round(vaseParams.height)}mm.stl`;
        const bytes = downloadSTL(generatedVase.geometry, filename);
        showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB)`);
      } else {
        const filename = `floracad-snap-pin-${generatedPin.totalLengthMm}mm.stl`;
        const bytes = downloadSTL(generatedPin.geometry, filename);
        showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB)`);
      }
    },
    [
      activePresetId,
      activeStemPresetId,
      activeVasePresetId,
      generatedFlower,
      generatedStem,
      generatedVase,
      generatedPin,
      stemParams.length,
      vaseParams.height,
      showToast,
    ]
  );

  const handleExportCombined = useCallback(() => {
    const combinedGeo =
      combinedExportMode === 'print_plate'
        ? mergeTransformedGeometries(
            printPlateLayout.parts.map((p) => ({ geometry: p.geometry, matrix: p.matrix }))
          )
        : composeAssembledBouquetGeometry(
            slotFlowerGeometries,
            uprightStemForBouquet.geometry,
            generatedVase.geometry,
            bouquetPlacements
          );

    const filename =
      combinedExportMode === 'print_plate'
        ? `floracad-print-plate-${bouquetParams.flowerCount}x.stl`
        : `floracad-bouquet-assembled-${bouquetParams.flowerCount}x.stl`;
    const bytes = downloadSTL(combinedGeo, filename);
    combinedGeo.dispose();
    showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB · Z-up mm)`);
  }, [
    combinedExportMode,
    printPlateLayout,
    slotFlowerGeometries,
    uprightStemForBouquet.geometry,
    generatedVase.geometry,
    bouquetParams.flowerCount,
    bouquetPlacements,
    showToast,
  ]);

  const handleExport3MF = useCallback(() => {
    let parts: ThreeMfPart[];
    if (combinedExportMode === 'print_plate') {
      parts = printPlateLayout.parts.map((p) => ({
        name: p.name,
        geometry: p.geometry,
        matrix: p.matrix,
        colorHex: p.colorHex,
      }));
    } else {
      parts = [
        {
          name: 'Vase',
          geometry: generatedVase.geometry,
          colorHex: vaseParams.filamentColor,
        },
      ];
      bouquetPlacements.forEach((p, idx) => {
        parts.push({
          name: `Stem_${idx + 1}`,
          geometry: uprightStemForBouquet.geometry,
          matrix: p.stemMatrix,
          colorHex: stemParams.filamentColor,
        });
        parts.push({
          name: `Flower_${idx + 1}`,
          geometry: slotFlowerGeometries[idx] ?? slotFlowerGeometries[0],
          matrix: p.flowerMatrix,
          colorHex: slotFlowerColors[idx] ?? slotFlowerColors[0],
        });
      });
    }
    const filename =
      combinedExportMode === 'print_plate'
        ? `floracad-print-plate-${bouquetParams.flowerCount}x.3mf`
        : `floracad-bouquet-${bouquetParams.flowerCount}x.3mf`;
    const bytes = download3MF(parts, filename);
    showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB · Multi-Part .3MF)`);
  }, [
    combinedExportMode,
    printPlateLayout,
    generatedVase.geometry,
    vaseParams.filamentColor,
    bouquetPlacements,
    uprightStemForBouquet.geometry,
    stemParams.filamentColor,
    slotFlowerGeometries,
    slotFlowerColors,
    bouquetParams.flowerCount,
    showToast,
  ]);

  const requestCamera = useCallback((preset: CameraPreset) => {
    setCameraRequest((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const flowIndex = FLOW_ORDER.indexOf(activeView);
  const nextView = flowIndex >= 0 && flowIndex < FLOW_ORDER.length - 1 ? FLOW_ORDER[flowIndex + 1] : null;
  const prevView = flowIndex > 0 ? FLOW_ORDER[flowIndex - 1] : null;

  const activeSingleGeometry =
    activeView === 'stem'
      ? generatedStem.geometry
      : activeView === 'vase'
        ? generatedVase.geometry
        : generatedFlower.geometry;

  const activeSingleReport =
    activeView === 'stem'
      ? generatedStem.report
      : activeView === 'vase'
        ? generatedVase.report
        : generatedFlower.report;

  const activeSingleColor =
    activeView === 'stem'
      ? stemParams.filamentColor
      : activeView === 'vase'
        ? vaseParams.filamentColor
        : flowerParams.filamentColor;

  const activeMaxOverhang =
    activeView === 'stem'
      ? stemParams.maxOverhangDeg
      : activeView === 'vase'
        ? vaseParams.maxOverhangDeg
        : flowerParams.maxOverhangDeg;

  const activeNozzle =
    activeView === 'stem'
      ? stemParams.nozzleDiameter
      : activeView === 'vase'
        ? vaseParams.nozzleDiameter
        : flowerParams.nozzleDiameter;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand" onClick={() => handleSelectView('home', false)} style={{ cursor: 'pointer' }}>
          <div className="brand-icon">
            <Flower2 size={18} />
          </div>
          <div className="brand-text">
            <h1>FloraCAD</h1>
            <span className="brand-sub">3D-Printable Flower, Stem &amp; Vase Studio</span>
          </div>
        </div>

        <nav className="studio-nav" aria-label="Studio Navigation">
          <button
            type="button"
            className={`nav-tab ${activeView === 'home' ? 'active' : ''}`}
            onClick={() => handleSelectView('home', false)}
          >
            <Home size={13} />
            <span>Home</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeView === 'flower' ? 'active' : ''}`}
            onClick={() => handleSelectView('flower', guidedFlow)}
          >
            <Flower2 size={13} />
            <span>{guidedFlow ? '1. Flower' : 'Flower'}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeView === 'stem' ? 'active' : ''}`}
            onClick={() => handleSelectView('stem', guidedFlow)}
          >
            <Sprout size={13} />
            <span>{guidedFlow ? '2. Stem' : 'Stem'}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeView === 'vase' ? 'active' : ''}`}
            onClick={() => handleSelectView('vase', guidedFlow)}
          >
            <Cylinder size={13} />
            <span>{guidedFlow ? '3. Vase' : 'Vase'}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeView === 'bouquet' ? 'active' : ''}`}
            onClick={() => handleSelectView('bouquet', guidedFlow)}
          >
            <Sparkles size={13} />
            <span>{guidedFlow ? '4. Bouquet' : 'Bouquet'}</span>
          </button>
        </nav>

        <div className="top-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setReleaseNotesOpen(true)}
            title="View version history & release notes"
          >
            <History size={14} />
            <span>{APP_VERSION}</span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleCopyShareLink}
            title="Copy shareable link with your current Flower, Stem, Vase & Bouquet design"
          >
            <Share2 size={14} />
            <span>Share</span>
          </button>
          {guidedFlow && prevView && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => handleSelectView(prevView, true)}
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>
          )}
          {guidedFlow && nextView && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => handleSelectView(nextView, true)}
            >
              <span>Next: {nextView.charAt(0).toUpperCase() + nextView.slice(1)}</span>
              <ArrowRight size={14} />
            </button>
          )}
          {(activeView === 'flower' || activeView === 'stem' || activeView === 'vase') && (
            <button
              type="button"
              className="btn-secondary"
              onClick={handleRandomizeActive}
              title={`Generate a random 3D-printable ${activeView}`}
            >
              <Shuffle size={14} />
              <span>Randomize</span>
            </button>
          )}
          {(activeView === 'flower' || activeView === 'stem' || activeView === 'vase') && (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleReset}
                title="Reset parameters"
              >
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleExportPart(activeView)}
                data-testid="export-stl-btn"
              >
                <Download size={15} />
                <span>Export {activeView.charAt(0).toUpperCase() + activeView.slice(1)} STL</span>
              </button>
            </>
          )}
        </div>
      </header>

      {activeView === 'home' ? (
        <HomePage onSelectView={handleSelectView} />
      ) : (
        <main
          className={`workspace ${isResizingPanel ? 'is-resizing' : ''}`}
          style={{ '--panel-width': `${panelWidth}px` } as React.CSSProperties}
        >
          {activeView === 'flower' && (
            <ControlPanel
              params={flowerParams}
              activePresetId={activePresetId}
              customFlowers={customFlowers}
              onChange={handleFlowerChange}
              onSelectPreset={handleSelectFlowerPreset}
              onSaveCustomFlower={handleSaveCustomFlower}
              onDeleteCustomFlower={handleDeleteCustomFlower}
            />
          )}
          {activeView === 'stem' && (
            <StemControlPanel
              params={stemParams}
              flowerBaseDiameter={flowerParams.baseDiameter}
              activePresetId={activeStemPresetId}
              showFlowerPreview={showFlowerPreviewOnStem}
              onToggleFlowerPreview={setShowFlowerPreviewOnStem}
              onChange={handleStemChange}
              onSelectPreset={handleSelectStemPreset}
            />
          )}
          {activeView === 'vase' && (
            <VaseControlPanel
              params={vaseParams}
              activePresetId={activeVasePresetId}
              onChange={handleVaseChange}
              onSelectPreset={handleSelectVasePreset}
            />
          )}
          {activeView === 'bouquet' && (
            <BouquetControlPanel
              bouquet={bouquetParams}
              activeBouquetPresetId={activeBouquetPresetId}
              bouquetViewMode={bouquetViewMode}
              exportMode={combinedExportMode}
              bedSizeMm={bedSizeMm}
              plateWidthMm={printPlateLayout.totalWidthMm}
              plateDepthMm={printPlateLayout.totalDepthMm}
              snapFitEnabled={flowerParams.snapFit && stemParams.snapFit}
              activeFlowerColor={flowerParams.filamentColor}
              customFlowers={customFlowers}
              spiralVaseMode={vaseParams.spiralVaseMode}
              warnings={bouquetLayout.warnings}
              onChangeBouquet={handleBouquetChange}
              onSelectBouquetPreset={handleSelectBouquetPreset}
              onChangeBouquetViewMode={setBouquetViewMode}
              onChangeExportMode={setCombinedExportMode}
              onChangeBedSize={setBedSizeMm}
              onUpdateSlotOverride={handleUpdateSlotOverride}
              onExportPart={handleExportPart}
              onExportCombined={handleExportCombined}
              onExport3MF={handleExport3MF}
            />
          )}

          <div
            className="panel-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize left control panel"
            title="Drag to resize panel (double-click to reset)"
            onPointerDown={handlePanelResizeStart}
            onDoubleClick={() => setPanelWidth(380)}
          />

          <section className="viewport-area">
            {activeView === 'bouquet' ? (
              <BouquetViewport
                flowerGeometries={slotFlowerGeometries}
                flowerColors={slotFlowerColors}
                uprightStemGeometry={uprightStemForBouquet.geometry}
                vaseGeometry={bouquetPreviewVase.geometry}
                stemColor={stemParams.filamentColor}
                vaseColor={vaseParams.filamentColor}
                placements={bouquetPlacements}
                bouquetViewMode={bouquetViewMode}
                printPlateParts={printPlateLayout.parts}
                showBuildPlate={showBuildPlate}
                bedSizeMm={bedSizeMm}
                autoRotate={autoRotate}
                cameraRequest={cameraRequest}
              />
            ) : (
              <>
                <FlowerViewport
                  geometry={activeSingleGeometry}
                  filamentColor={activeSingleColor}
                  viewMode={viewMode}
                  showWireframe={showWireframe}
                  autoRotate={autoRotate}
                  showBuildPlate={showBuildPlate}
                  cameraRequest={cameraRequest}
                  designerKey={activeView}
                  bedSizeMm={bedSizeMm}
                  previewGeometry={
                    activeView === 'stem' && showFlowerPreviewOnStem
                      ? generatedFlower.geometry
                      : undefined
                  }
                  previewColor={flowerParams.filamentColor}
                  previewPosition={generatedStem.collarPosition}
                  previewRotation={generatedStem.collarRotation}
                />
                <MeshQualityWidget
                  resolution={
                    activeView === 'flower'
                      ? flowerParams.resolution
                      : activeView === 'stem'
                        ? stemParams.resolution
                        : vaseParams.resolution
                  }
                  onChangeResolution={(res) => {
                    if (activeView === 'flower') handleFlowerChange('resolution', res);
                    else if (activeView === 'stem') handleStemChange('resolution', res);
                    else if (activeView === 'vase') handleVaseChange('resolution', res);
                  }}
                  showSmoothRemesh={activeView === 'vase'}
                  smoothRemesh={vaseParams.smoothRemesh}
                  smoothPasses={vaseParams.smoothPasses}
                  onChangeSmoothRemesh={(v) => handleVaseChange('smoothRemesh', v)}
                  onChangeSmoothPasses={(v) => handleVaseChange('smoothPasses', v)}
                />
                <PrintabilityHUD
                  report={activeSingleReport}
                  maxOverhangLimit={activeMaxOverhang}
                  nozzleDiameter={activeNozzle}
                  viewMode={viewMode}
                />
              </>
            )}

            {exportToast && (
              <div className="export-toast" role="status">
                <Check size={14} />
                <span>{exportToast}</span>
              </div>
            )}

            <div className="viewport-toolbar">
              {activeView !== 'bouquet' && (
                <>
                  <div className="toolbar-group">
                    <button
                      type="button"
                      className={`tool-btn ${viewMode === 'shaded' ? 'active' : ''}`}
                      onClick={() => setViewMode('shaded')}
                      title="PLA Filament Shaded View"
                    >
                      <Eye size={14} />
                      <span>PLA</span>
                    </button>
                    <button
                      type="button"
                      className={`tool-btn ${viewMode === 'overhang' ? 'active warning' : ''}`}
                      onClick={() => setViewMode('overhang')}
                      title="Inspect Overhang Angles"
                    >
                      <Flame size={14} />
                      <span>Overhangs</span>
                    </button>
                  </div>
                  <div className="toolbar-divider" />
                </>
              )}

              <div className="toolbar-group">
                {activeView !== 'bouquet' && (
                  <button
                    type="button"
                    className={`tool-btn ${showWireframe ? 'active' : ''}`}
                    onClick={() => setShowWireframe((v) => !v)}
                    title="Toggle Mesh Wireframe"
                  >
                    <Grid3x3 size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className={`tool-btn ${showBuildPlate ? 'active' : ''}`}
                  onClick={() => setShowBuildPlate((v) => !v)}
                  title={`Toggle ${bedSizeMm}mm Build Plate`}
                >
                  <Box size={14} />
                </button>
                <button
                  type="button"
                  className={`tool-btn ${autoRotate ? 'active' : ''}`}
                  onClick={() => setAutoRotate((v) => !v)}
                  title="Toggle Auto-Rotate"
                >
                  <RefreshCw size={14} />
                </button>
              </div>

              <div className="toolbar-divider" />
              <div className="toolbar-group">
                <button
                  type="button"
                  className="tool-btn cam-btn"
                  onClick={() => requestCamera('iso')}
                >
                  Iso
                </button>
                <button
                  type="button"
                  className="tool-btn cam-btn"
                  onClick={() => requestCamera('front')}
                >
                  Side
                </button>
                <button
                  type="button"
                  className="tool-btn cam-btn"
                  onClick={() => requestCamera('top')}
                >
                  Top
                </button>
                <button
                  type="button"
                  className="tool-btn cam-btn"
                  onClick={() => requestCamera('bottom')}
                >
                  Base
                </button>
              </div>
            </div>
          </section>
        </main>
      )}
      <ReleaseNotesModal open={releaseNotesOpen} onClose={() => setReleaseNotesOpen(false)} />
    </div>
  );
};

export default App;
