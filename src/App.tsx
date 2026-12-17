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
} from 'lucide-react';
import { FlowerParams } from './types/flower';
import { StemParams } from './types/stem';
import { VaseParams } from './types/vase';
import { BouquetParams, CombinedExportMode, StudioView } from './types/studio';
import { FILAMENT_SWATCHES, FLOWER_PRESETS } from './presets/flowerPresets';
import { STEM_PRESETS } from './presets/stemPresets';
import { VASE_PRESETS } from './presets/vasePresets';
import { generateFlower } from './geometry/flowerGenerator';
import { generateStem, getStemCollisionSamples } from './geometry/stemGenerator';
import { generateVase } from './geometry/vaseGenerator';
import { generateConnectorPin } from './geometry/pinGenerator';
import {
  analyzeAndComputeBouquetPlacements,
  composeAssembledBouquetGeometry,
  composePrintPlateGeometry,
} from './geometry/bouquetComposer';
import { downloadSTL } from './geometry/stlExporter';
import { CameraPreset, FlowerViewport, ViewMode } from './components/FlowerViewport';
import { ControlPanel } from './components/ControlPanel';
import { StemControlPanel } from './components/StemControlPanel';
import { VaseControlPanel } from './components/VaseControlPanel';
import { BouquetControlPanel } from './components/BouquetControlPanel';
import { BouquetViewport } from './components/BouquetViewport';
import { PrintabilityHUD } from './components/PrintabilityHUD';
import { HomePage } from './components/HomePage';

const FLOW_ORDER: StudioView[] = ['flower', 'stem', 'vase', 'bouquet'];

export const App: React.FC = () => {
  const [activeView, setActiveView] = useState<StudioView>('home');
  const [guidedFlow, setGuidedFlow] = useState(false);

  // Flower state
  const [activePresetId, setActivePresetId] = useState<string | null>(FLOWER_PRESETS[0].id);
  const [flowerParams, setFlowerParams] = useState<FlowerParams>({ ...FLOWER_PRESETS[0].params });

  // Stem state
  const [activeStemPresetId, setActiveStemPresetId] = useState<string | null>(STEM_PRESETS[0].id);
  const [stemParams, setStemParams] = useState<StemParams>({ ...STEM_PRESETS[0].params });

  // Vase state
  const [activeVasePresetId, setActiveVasePresetId] = useState<string | null>(VASE_PRESETS[0].id);
  const [vaseParams, setVaseParams] = useState<VaseParams>({ ...VASE_PRESETS[0].params });

  // Bouquet & export state
  const [bouquetParams, setBouquetParams] = useState<BouquetParams>({
    flowerCount: 3,
    spread: 0.65,
    heightVariation: 0.5,
  });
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

  // Generated geometries
  const generatedFlower = useMemo(() => generateFlower(flowerParams), [flowerParams]);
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
        flowerRadiusMm: Math.max(generatedFlower.report.widthMm, generatedFlower.report.depthMm) * 0.5,
        flowerHeightMm: generatedFlower.report.heightMm,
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
      generatedFlower.report.widthMm,
      generatedFlower.report.depthMm,
      generatedFlower.report.heightMm,
    ]
  );
  const bouquetPlacements = bouquetLayout.placements;

  // Dispose previous geometries on change
  const prevGeosRef = useRef<{
    flower?: ReturnType<typeof generateFlower>['geometry'];
    stem?: ReturnType<typeof generateStem>['geometry'];
    uprightStem?: ReturnType<typeof generateStem>['geometry'];
    vase?: ReturnType<typeof generateVase>['geometry'];
    pin?: ReturnType<typeof generateConnectorPin>['geometry'];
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
    if (prev.pin && prev.pin !== generatedPin.geometry) prev.pin.dispose();

    prevGeosRef.current = {
      flower: generatedFlower.geometry,
      stem: generatedStem.geometry,
      uprightStem: uprightStemForBouquet.geometry,
      vase: generatedVase.geometry,
      pin: generatedPin.geometry,
    };
  }, [
    generatedFlower.geometry,
    generatedStem.geometry,
    uprightStemForBouquet.geometry,
    generatedVase.geometry,
    generatedPin.geometry,
  ]);

  useEffect(() => {
    return () => {
      prevGeosRef.current.flower?.dispose();
      prevGeosRef.current.stem?.dispose();
      if (prevGeosRef.current.uprightStem !== prevGeosRef.current.stem) {
        prevGeosRef.current.uprightStem?.dispose();
      }
      prevGeosRef.current.vase?.dispose();
      prevGeosRef.current.pin?.dispose();
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setExportToast(msg);
    window.setTimeout(() => setExportToast(null), 4200);
  }, []);

  // Flower handlers
  const handleFlowerChange = useCallback(
    <K extends keyof FlowerParams>(key: K, value: FlowerParams[K]) => {
      setFlowerParams((prev) => {
        const next = { ...prev, [key]: value };
        if (key === 'outerOpenAngle' && typeof value === 'number' && next.innerOpenAngle > value) {
          next.innerOpenAngle = value;
        }
        // Keep open angles within maxOverhangDeg when supportFreeLock is active
        if (key === 'maxOverhangDeg' && typeof value === 'number' && next.supportFreeLock) {
          const clampedMax = Math.max(15, value);
          if (next.outerOpenAngle > clampedMax) next.outerOpenAngle = clampedMax;
          if (next.innerOpenAngle > clampedMax) next.innerOpenAngle = clampedMax;
        }
        if (key === 'supportFreeLock' && value === true) {
          const clampedMax = Math.max(15, next.maxOverhangDeg);
          if (next.outerOpenAngle > clampedMax) next.outerOpenAngle = clampedMax;
          if (next.innerOpenAngle > clampedMax) next.innerOpenAngle = clampedMax;
          if (next.curlAmount > 0.35) next.curlAmount = 0.35;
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

  const handleSelectFlowerPreset = useCallback((presetId: string) => {
    const found = FLOWER_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setFlowerParams({ ...found.params });
    setActivePresetId(found.id);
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
    },
    []
  );

  const handleSelectView = useCallback((view: StudioView, startGuided = false) => {
    setActiveView(view);
    setGuidedFlow(startGuided);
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
        preventClipping: Math.random() > 0.4,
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
    const usePins = flowerParams.snapFit && stemParams.snapFit;
    const combinedGeo =
      combinedExportMode === 'print_plate'
        ? composePrintPlateGeometry(
            generatedFlower.geometry,
            generatedStem.geometry,
            generatedVase.geometry,
            bouquetParams.flowerCount,
            usePins ? generatedPin.geometry : undefined
          )
        : composeAssembledBouquetGeometry(
            generatedFlower.geometry,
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
    flowerParams.snapFit,
    stemParams.snapFit,
    generatedFlower.geometry,
    generatedStem.geometry,
    uprightStemForBouquet.geometry,
    generatedVase.geometry,
    generatedPin.geometry,
    bouquetParams.flowerCount,
    bouquetPlacements,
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
          {activeView === 'flower' && (
            <button
              type="button"
              className="btn-secondary"
              onClick={handleRandomizeFlower}
              title="Generate a random 3D-printable flower"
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
        <main className="workspace">
          {activeView === 'flower' && (
            <ControlPanel
              params={flowerParams}
              activePresetId={activePresetId}
              onChange={handleFlowerChange}
              onSelectPreset={handleSelectFlowerPreset}
            />
          )}
          {activeView === 'stem' && (
            <StemControlPanel
              params={stemParams}
              flowerBaseDiameter={flowerParams.baseDiameter}
              activePresetId={activeStemPresetId}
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
              exportMode={combinedExportMode}
              snapFitEnabled={flowerParams.snapFit && stemParams.snapFit}
              warnings={bouquetLayout.warnings}
              onChangeBouquet={handleBouquetChange}
              onChangeExportMode={setCombinedExportMode}
              onExportPart={handleExportPart}
              onExportCombined={handleExportCombined}
            />
          )}

          <section className="viewport-area">
            {activeView === 'bouquet' ? (
              <BouquetViewport
                flowerGeometry={generatedFlower.geometry}
                uprightStemGeometry={uprightStemForBouquet.geometry}
                vaseGeometry={generatedVase.geometry}
                flowerColor={flowerParams.filamentColor}
                stemColor={stemParams.filamentColor}
                vaseColor={vaseParams.filamentColor}
                placements={bouquetPlacements}
                showBuildPlate={showBuildPlate}
                autoRotate={autoRotate}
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
                  title="Toggle Build Plate"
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

              {activeView !== 'bouquet' && (
                <>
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
                </>
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
};

export default App;
