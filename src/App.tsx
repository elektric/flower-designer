import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { ReleaseNotesModal } from './components/ReleaseNotesModal';
import { StudioHeader } from './components/StudioHeader';
import { ViewportToolbar } from './components/ViewportToolbar';
import { ViewportErrorBoundary } from './components/ViewportErrorBoundary';
import { useHistory } from './hooks/useHistory';
import { useStudioGeometries } from './hooks/useStudioGeometries';
import { useStudioExports } from './hooks/useStudioExports';
import { FlowerParams, FlowerPreset } from './types/flower';
import { StemParams } from './types/stem';
import { VaseParams } from './types/vase';
import { BouquetParams, BouquetSlotOverride, BouquetViewMode, CombinedExportMode, PrinterBedSizeMm, StudioView } from './types/studio';
import { FILAMENT_SWATCHES, FLOWER_PRESETS } from './presets/flowerPresets';
import { STEM_PRESETS } from './presets/stemPresets';
import { VASE_PRESETS } from './presets/vasePresets';
import { BOUQUET_PRESETS } from './presets/bouquetPresets';
import { buildShareUrlAsync, loadSharedSessionFromUrlAsync, loadStudioSession, saveStudioSession } from './utils/studioStorage';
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
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

interface StudioParamsSnapshot {
  flowerParams: FlowerParams;
  stemParams: StemParams;
  vaseParams: VaseParams;
  bouquetParams: BouquetParams;
}

export const App: React.FC = () => {
  const initialSession = useMemo(() => loadStudioSession(), []);
  const [activeView, setActiveView] = useState<StudioView>(initialSession?.fromShareLink ? 'bouquet' : 'home');
  const [guidedFlow, setGuidedFlow] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string | null>(initialSession?.flowerParams ? null : FLOWER_PRESETS[0].id);
  const [customFlowers, setCustomFlowers] = useState<FlowerPreset[]>(() => initialSession?.customFlowers ?? []);
  const [activeStemPresetId, setActiveStemPresetId] = useState<string | null>(initialSession?.stemParams ? null : STEM_PRESETS[0].id);
  const [activeVasePresetId, setActiveVasePresetId] = useState<string | null>(initialSession?.vaseParams ? null : VASE_PRESETS[0].id);

  const { state: studioParams, setState: setStudioParams, undo, redo, canUndo, canRedo } =
    useHistory<StudioParamsSnapshot>(() => ({
      flowerParams: { ...FLOWER_PRESETS[0].params, ...initialSession?.flowerParams },
      stemParams: { ...STEM_PRESETS[0].params, ...initialSession?.stemParams },
      vaseParams: { ...VASE_PRESETS[0].params, ...initialSession?.vaseParams },
      bouquetParams: initialSession?.bouquetParams ?? { flowerCount: 3, spread: 0.65, heightVariation: 0.5, slotOverrides: [] },
    }));

  const { flowerParams, stemParams, vaseParams, bouquetParams } = studioParams;
  const [bedSizeMm, setBedSizeMm] = useState<PrinterBedSizeMm>(initialSession?.bedSizeMm ?? 220);

  useEffect(() => {
    let cancelled = false;
    if (!new URLSearchParams(window.location.search).get('share')?.startsWith('v2.')) return;
    loadSharedSessionFromUrlAsync().then((loaded) => {
      if (cancelled || !loaded) return;
      setStudioParams((prev) => ({
        flowerParams: { ...FLOWER_PRESETS[0].params, ...loaded.flowerParams },
        stemParams: { ...STEM_PRESETS[0].params, ...loaded.stemParams },
        vaseParams: { ...VASE_PRESETS[0].params, ...loaded.vaseParams },
        bouquetParams: loaded.bouquetParams ?? prev.bouquetParams,
      }), { coalesce: false });
      if (loaded.customFlowers) setCustomFlowers(loaded.customFlowers);
      if (loaded.bedSizeMm) setBedSizeMm(loaded.bedSizeMm);
      if (loaded.flowerParams) setActivePresetId(null);
      if (loaded.stemParams) setActiveStemPresetId(null);
      if (loaded.vaseParams) setActiveVasePresetId(null);
      setActiveView('bouquet');
    });
    return () => { cancelled = true; };
  }, [setStudioParams]);

  const [bouquetViewMode, setBouquetViewMode] = useState<BouquetViewMode>('assembled');
  const [combinedExportMode, setCombinedExportMode] = useState<CombinedExportMode>('print_plate');
  const [viewMode, setViewMode] = useState<ViewMode>('shaded');
  const [showWireframe, setShowWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showBuildPlate, setShowBuildPlate] = useState(true);
  const [cameraRequest, setCameraRequest] = useState<{ preset: CameraPreset; seq: number } | null>(null);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [showFlowerPreviewOnStem, setShowFlowerPreviewOnStem] = useState(true);
  const [activeBouquetPresetId, setActiveBouquetPresetId] = useState<string | null>(null);
  const [panelWidth, setPanelWidth] = useState<number>(380);
  const [isResizingPanel, setIsResizingPanel] = useState(false);

  const handlePanelResizeStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = panelWidth;
    setIsResizingPanel(true);
    const onMove = (ev: PointerEvent) => setPanelWidth(Math.round(Math.min(Math.max(320, Math.min(580, window.innerWidth - 340)), Math.max(280, startWidth + (ev.clientX - startX)))));
    const onUp = () => {
      setIsResizingPanel(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, [panelWidth]);

  useEffect(() => {
    const timer = window.setTimeout(() => saveStudioSession({ flowerParams, stemParams, vaseParams, bouquetParams, bedSizeMm, customFlowers }), 350);
    return () => window.clearTimeout(timer);
  }, [flowerParams, stemParams, vaseParams, bouquetParams, bedSizeMm, customFlowers]);

  const {
    generatedFlower, generatedStem, uprightStemForBouquet, generatedVase, bouquetPreviewVase,
    generatedPin, slotFlowerGeometries, slotFlowerColors, bouquetLayout, printPlateLayout,
  } = useStudioGeometries({ activeView, flowerParams, stemParams, vaseParams, bouquetParams, customFlowers, showFlowerPreviewOnStem });

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setExportToast(msg);
    toastTimerRef.current = window.setTimeout(() => { toastTimerRef.current = null; setExportToast(null); }, 4200);
  }, []);

  useEffect(() => () => { if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current); }, []);

  const { handleExportPart, handleExportCombined, handleExport3MF } = useStudioExports({
    activePresetId, activeStemPresetId, activeVasePresetId, stemLength: stemParams.length,
    stemFilamentColor: stemParams.filamentColor, vaseHeight: vaseParams.height, vaseFilamentColor: vaseParams.filamentColor,
    flowerCount: bouquetParams.flowerCount, combinedExportMode, generatedFlower, generatedStem, generatedVase,
    generatedPin, uprightStemForBouquet, slotFlowerGeometries, slotFlowerColors, bouquetPlacements: bouquetLayout.placements,
    printPlateLayout, showToast,
  });

  const handleCopyShareLink = useCallback(async () => {
    const url = await buildShareUrlAsync({ flowerParams, stemParams, vaseParams, bouquetParams, bedSizeMm, customFlowers });
    const warn = url.length > 4000 ? ' (URL is long; some browsers may truncate it)' : '';
    try { await navigator.clipboard.writeText(url); showToast(`Copied shareable design link to clipboard!${warn}`); }
    catch { window.history.replaceState(null, '', url); showToast(`Updated URL with your current design!${warn}`); }
  }, [flowerParams, stemParams, vaseParams, bouquetParams, bedSizeMm, customFlowers, showToast]);

  const handleFlowerChange = useCallback(<K extends keyof FlowerParams>(key: K, value: FlowerParams[K]) => {
    setStudioParams((prev) => {
      const nextFlower = { ...prev.flowerParams, [key]: value };
      if (key === 'outerOpenAngle' && typeof value === 'number' && nextFlower.innerOpenAngle > value) nextFlower.innerOpenAngle = value;
      const nextStem = key === 'snapFit' && typeof value === 'boolean' ? { ...prev.stemParams, snapFit: value } : key === 'snapToleranceMm' && typeof value === 'number' ? { ...prev.stemParams, snapToleranceMm: value } : prev.stemParams;
      return { ...prev, flowerParams: nextFlower, stemParams: nextStem };
    });
    setActivePresetId(null);
  }, [setStudioParams]);

  const handleStemChange = useCallback(<K extends keyof StemParams>(key: K, value: StemParams[K]) => {
    setStudioParams((prev) => {
      const nextFlower = key === 'snapFit' && typeof value === 'boolean' ? { ...prev.flowerParams, snapFit: value } : key === 'snapToleranceMm' && typeof value === 'number' ? { ...prev.flowerParams, snapToleranceMm: value } : prev.flowerParams;
      return { ...prev, stemParams: { ...prev.stemParams, [key]: value }, flowerParams: nextFlower };
    });
    setActiveStemPresetId(null);
  }, [setStudioParams]);

  const handleVaseChange = useCallback(<K extends keyof VaseParams>(key: K, value: VaseParams[K]) => {
    setStudioParams((prev) => ({ ...prev, vaseParams: { ...prev.vaseParams, [key]: value } }));
    setActiveVasePresetId(null);
  }, [setStudioParams]);

  const handleBouquetChange = useCallback(<K extends keyof BouquetParams>(key: K, value: BouquetParams[K]) => {
    setStudioParams((prev) => ({ ...prev, bouquetParams: { ...prev.bouquetParams, [key]: value } }));
    setActiveBouquetPresetId(null);
  }, [setStudioParams]);

  const handleSelectFlowerPreset = useCallback((id: string) => { const f = [...FLOWER_PRESETS, ...customFlowers].find((p) => p.id === id); if (f) { setStudioParams((p) => ({ ...p, flowerParams: { ...f.params } }), { coalesce: false }); setActivePresetId(f.id); } }, [customFlowers, setStudioParams]);
  const handleSelectStemPreset = useCallback((id: string) => { const f = STEM_PRESETS.find((p) => p.id === id); if (f) { setStudioParams((p) => ({ ...p, stemParams: { ...f.params } }), { coalesce: false }); setActiveStemPresetId(f.id); } }, [setStudioParams]);
  const handleSelectVasePreset = useCallback((id: string) => { const f = VASE_PRESETS.find((p) => p.id === id); if (f) { setStudioParams((p) => ({ ...p, vaseParams: { ...f.params } }), { coalesce: false }); setActiveVasePresetId(f.id); } }, [setStudioParams]);

  const handleSaveCustomFlower = useCallback((name: string) => {
    const id = `custom-${Date.now()}`;
    setCustomFlowers((prev) => [...prev, { id, name, tagline: 'Saved custom flower design', params: { ...flowerParams } }]);
    setActivePresetId(id); showToast(`Saved "${name}" to Flower Library`);
  }, [flowerParams, showToast]);

  const handleDeleteCustomFlower = useCallback((presetId: string) => {
    setCustomFlowers((prev) => prev.filter((p) => p.id !== presetId));
    setActivePresetId((prev) => (prev === presetId ? null : prev));
    setStudioParams((prev) => ({ ...prev, bouquetParams: { ...prev.bouquetParams, slotOverrides: (prev.bouquetParams.slotOverrides ?? []).map((ov) => (ov?.presetId === presetId ? null : ov)) } }), { coalesce: false });
  }, [setStudioParams]);

  const handleSelectBouquetPreset = useCallback((presetId: string) => {
    const found = BOUQUET_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    const fp = FLOWER_PRESETS.find((p) => p.id === found.activeFlowerPresetId);
    const sp = STEM_PRESETS.find((p) => p.id === found.stemPresetId);
    const vp = VASE_PRESETS.find((p) => p.id === found.vasePresetId);
    setStudioParams((prev) => ({
      flowerParams: fp ? { ...fp.params } : prev.flowerParams, stemParams: sp ? { ...sp.params } : prev.stemParams, vaseParams: vp ? { ...vp.params } : prev.vaseParams,
      bouquetParams: { ...found.params, slotOverrides: found.params.slotOverrides?.map((s) => (s ? { ...s } : null)) ?? [] },
    }), { coalesce: false });
    setActiveBouquetPresetId(found.id);
    if (fp) setActivePresetId(fp.id);
    if (sp) setActiveStemPresetId(sp.id);
    if (vp) setActiveVasePresetId(vp.id);
  }, [setStudioParams]);

  const handleUpdateSlotOverride = useCallback((slotIndex: number, override: BouquetSlotOverride | null) => {
    setStudioParams((prev) => {
      const nextSlots = [...(prev.bouquetParams.slotOverrides ?? [])];
      nextSlots[slotIndex] = override;
      return { ...prev, bouquetParams: { ...prev.bouquetParams, slotOverrides: nextSlots } };
    }, { coalesce: false });
    setActiveBouquetPresetId(null);
  }, [setStudioParams]);

  const handleSelectView = useCallback((view: StudioView, startGuided = false) => { setActiveView(view); setGuidedFlow(startGuided); setCameraRequest(null); }, []);

  const handleReset = useCallback(() => {
    if (activeView === 'flower') handleSelectFlowerPreset((FLOWER_PRESETS.find((p) => p.id === activePresetId) ?? FLOWER_PRESETS[0]).id);
    else if (activeView === 'stem') handleSelectStemPreset((STEM_PRESETS.find((p) => p.id === activeStemPresetId) ?? STEM_PRESETS[0]).id);
    else if (activeView === 'vase') handleSelectVasePreset((VASE_PRESETS.find((p) => p.id === activeVasePresetId) ?? VASE_PRESETS[0]).id);
  }, [activeView, activePresetId, activeStemPresetId, activeVasePresetId, handleSelectFlowerPreset, handleSelectStemPreset, handleSelectVasePreset]);

  const handleRandomizeActive = useCallback(() => {
    if (activeView === 'flower') {
      setStudioParams((prev) => {
        const fp = prev.flowerParams;
        const outer = Math.round(rand(28, fp.supportFreeLock ? fp.maxOverhangDeg : 60));
        return {
          ...prev, flowerParams: {
            ...fp, layerCount: randInt(2, 5), petalsPerLayer: randInt(5, 13), layerCountTaper: Number(rand(0, 0.35).toFixed(2)),
            arrangement: pick(['golden_angle', 'fibonacci_spiral', 'fibonacci_layers', 'alternating', 'spiral']), layerTwistDeg: randInt(0, 35),
            innerScale: Number(rand(0.42, 0.72).toFixed(2)), layerSpacingZ: Number(rand(0.8, 2.2).toFixed(1)), petalLength: randInt(24, 46),
            petalWidth: Number(rand(10, 24).toFixed(1)), petalThickness: Number(Math.max(Number((fp.nozzleDiameter * 2).toFixed(2)), rand(1.4, 2.4)).toFixed(1)),
            bellyPosition: Number(rand(0.38, 0.68).toFixed(2)), tipSharpness: Number(rand(0.08, 0.92).toFixed(2)), baseWidthRatio: Number(rand(0.4, 0.65).toFixed(2)),
            outerOpenAngle: outer, innerOpenAngle: Math.round(rand(8, Math.min(28, outer - 6))), curlAmount: Number(rand(-0.35, fp.supportFreeLock ? 0.2 : 0.4).toFixed(2)),
            cupDepth: Number(rand(0.3, 0.8).toFixed(2)), edgeWaveAmp: Number(rand(0, 1.0).toFixed(1)), edgeWaveFreq: randInt(1, 3),
            centerStyle: pick(['seeds', 'dome', 'spiral_bud', 'minimal']), baseDiameter: randInt(22, 34), filamentColor: pick(FILAMENT_SWATCHES).hex,
          },
        };
      }, { coalesce: false });
      setActivePresetId(null);
    } else if (activeView === 'stem') {
      setStudioParams((prev) => ({ ...prev, stemParams: { ...prev.stemParams, length: randInt(95, 195), stemDiameter: Number(rand(5, 9).toFixed(1)), curveAmount: Number(rand(-0.28, 0.28).toFixed(2)), leafCount: randInt(0, 6), leafLength: randInt(16, 36), leafWidth: Number(rand(8, 17).toFixed(1)), leafAngleDeg: randInt(24, prev.stemParams.supportFreeLock ? Math.max(26, prev.stemParams.maxOverhangDeg - 2) : 55), leafCurl: Number(rand(-0.15, 0.28).toFixed(2)), leafArrangement: pick(['alternating', 'spiral', 'opposite']), leafOverrides: [], thornCount: randInt(0, 14), thornSize: Number(rand(2.5, 5.5).toFixed(1)), thornSharpness: Number(rand(0.45, 0.9).toFixed(2)), filamentColor: pick(['#7fa18b', '#5d826b', '#4d6f5b', '#6c7a89', '#efeae0']) } }), { coalesce: false });
      setActiveStemPresetId(null);
    } else if (activeView === 'vase') {
      const baseDiameter = randInt(48, 84); const bellyDiameter = randInt(Math.max(baseDiameter + 10, 68), 116);
      setStudioParams((prev) => ({ ...prev, vaseParams: { ...prev.vaseParams, height: randInt(115, 200), baseDiameter, bellyDiameter, bellyHeightRatio: Number(rand(0.28, 0.62).toFixed(2)), neckDiameter: randInt(34, Math.min(72, bellyDiameter - 10)), rimFlare: randInt(2, 14), surfaceStyle: pick(['smooth', 'spiral_ribs', 'wavy', 'voronoi']), ribCount: randInt(8, 22), ribDepth: Number(rand(1.0, 3.4).toFixed(1)), twistDeg: randInt(-135, 135), waveAmp: Number(rand(1.2, 4.2).toFixed(1)), waveFreq: randInt(2, 5), voronoiCells: randInt(20, 48), voronoiDepth: Number(rand(1.2, 2.8).toFixed(1)), filamentColor: pick(FILAMENT_SWATCHES).hex } }), { coalesce: false });
      setActiveVasePresetId(null);
    }
  }, [activeView, setStudioParams]);

  const requestCamera = useCallback((preset: CameraPreset) => setCameraRequest((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 })), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || releaseNotesOpen) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && !e.altKey) {
        if (key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
        if ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) { e.preventDefault(); redo(); return; }
      }
      if (!mod && !e.altKey && activeView !== 'home') {
        if (e.key === '1') requestCamera('iso'); else if (e.key === '2') requestCamera('front');
        else if (e.key === '3') requestCamera('top'); else if (e.key === '4') requestCamera('bottom');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, releaseNotesOpen, undo, redo, requestCamera]);

  const flowIndex = FLOW_ORDER.indexOf(activeView);
  const nextView = flowIndex >= 0 && flowIndex < FLOW_ORDER.length - 1 ? FLOW_ORDER[flowIndex + 1] : null;
  const prevView = flowIndex > 0 ? FLOW_ORDER[flowIndex - 1] : null;
  const activeSingleGeometry = activeView === 'stem' ? generatedStem.geometry : activeView === 'vase' ? generatedVase.geometry : generatedFlower.geometry;
  const activeSingleReport = activeView === 'stem' ? generatedStem.report : activeView === 'vase' ? generatedVase.report : generatedFlower.report;
  const activeSingleColor = activeView === 'stem' ? stemParams.filamentColor : activeView === 'vase' ? vaseParams.filamentColor : flowerParams.filamentColor;
  const activeMaxOverhang = activeView === 'stem' ? stemParams.maxOverhangDeg : activeView === 'vase' ? vaseParams.maxOverhangDeg : flowerParams.maxOverhangDeg;
  const activeNozzle = activeView === 'stem' ? stemParams.nozzleDiameter : activeView === 'vase' ? vaseParams.nozzleDiameter : flowerParams.nozzleDiameter;

  return (
    <div className="app-shell">
      <StudioHeader activeView={activeView} guidedFlow={guidedFlow} canUndo={canUndo} canRedo={canRedo} prevView={prevView} nextView={nextView} onSelectView={handleSelectView} onUndo={undo} onRedo={redo} onOpenReleaseNotes={() => setReleaseNotesOpen(true)} onCopyShareLink={handleCopyShareLink} onRandomizeActive={handleRandomizeActive} onReset={handleReset} onExportPart={handleExportPart} />
      {activeView === 'home' ? (
        <HomePage onSelectView={handleSelectView} />
      ) : (
        <main className={`workspace ${isResizingPanel ? 'is-resizing' : ''}`} style={{ '--panel-width': `${panelWidth}px` } as React.CSSProperties}>
          {activeView === 'flower' && <ControlPanel params={flowerParams} activePresetId={activePresetId} customFlowers={customFlowers} onChange={handleFlowerChange} onSelectPreset={handleSelectFlowerPreset} onSaveCustomFlower={handleSaveCustomFlower} onDeleteCustomFlower={handleDeleteCustomFlower} />}
          {activeView === 'stem' && <StemControlPanel params={stemParams} flowerBaseDiameter={flowerParams.baseDiameter} activePresetId={activeStemPresetId} showFlowerPreview={showFlowerPreviewOnStem} onToggleFlowerPreview={setShowFlowerPreviewOnStem} onChange={handleStemChange} onSelectPreset={handleSelectStemPreset} />}
          {activeView === 'vase' && <VaseControlPanel params={vaseParams} activePresetId={activeVasePresetId} onChange={handleVaseChange} onSelectPreset={handleSelectVasePreset} />}
          {activeView === 'bouquet' && (
            <BouquetControlPanel
              bouquet={bouquetParams} activeBouquetPresetId={activeBouquetPresetId} bouquetViewMode={bouquetViewMode} exportMode={combinedExportMode} bedSizeMm={bedSizeMm}
              plateWidthMm={printPlateLayout.totalWidthMm} plateDepthMm={printPlateLayout.totalDepthMm} snapFitEnabled={flowerParams.snapFit && stemParams.snapFit}
              activeFlowerColor={flowerParams.filamentColor} customFlowers={customFlowers} spiralVaseMode={vaseParams.spiralVaseMode} warnings={bouquetLayout.warnings}
              onChangeBouquet={handleBouquetChange} onSelectBouquetPreset={handleSelectBouquetPreset} onChangeBouquetViewMode={setBouquetViewMode} onChangeExportMode={setCombinedExportMode}
              onChangeBedSize={setBedSizeMm} onUpdateSlotOverride={handleUpdateSlotOverride} onExportPart={handleExportPart} onExportCombined={handleExportCombined} onExport3MF={handleExport3MF}
            />
          )}
          <div className="panel-resizer" role="separator" aria-orientation="vertical" aria-label="Resize left control panel" title="Drag to resize panel (double-click to reset)" onPointerDown={handlePanelResizeStart} onDoubleClick={() => setPanelWidth(380)} />
          <section className="viewport-area">
            <ViewportErrorBoundary resetKey={activeView}>
              {activeView === 'bouquet' ? (
                <BouquetViewport
                  flowerGeometries={slotFlowerGeometries} flowerColors={slotFlowerColors} uprightStemGeometry={uprightStemForBouquet.geometry}
                  vaseGeometry={bouquetPreviewVase.geometry} stemColor={stemParams.filamentColor} vaseColor={vaseParams.filamentColor}
                  placements={bouquetLayout.placements} bouquetViewMode={bouquetViewMode} printPlateParts={printPlateLayout.parts}
                  showBuildPlate={showBuildPlate} bedSizeMm={bedSizeMm} autoRotate={autoRotate} cameraRequest={cameraRequest}
                />
              ) : (
                <>
                  <FlowerViewport
                    geometry={activeSingleGeometry} filamentColor={activeSingleColor} viewMode={viewMode} showWireframe={showWireframe} autoRotate={autoRotate}
                    showBuildPlate={showBuildPlate} cameraRequest={cameraRequest} designerKey={activeView} bedSizeMm={bedSizeMm}
                    previewGeometry={activeView === 'stem' && showFlowerPreviewOnStem ? generatedFlower.geometry : undefined}
                    previewColor={flowerParams.filamentColor} previewPosition={generatedStem.collarPosition} previewRotation={generatedStem.collarRotation}
                  />
                  <MeshQualityWidget
                    resolution={activeView === 'flower' ? flowerParams.resolution : activeView === 'stem' ? stemParams.resolution : vaseParams.resolution}
                    onChangeResolution={(res) => { if (activeView === 'flower') handleFlowerChange('resolution', res); else if (activeView === 'stem') handleStemChange('resolution', res); else if (activeView === 'vase') handleVaseChange('resolution', res); }}
                    showSmoothRemesh={activeView === 'vase'} smoothRemesh={vaseParams.smoothRemesh} smoothPasses={vaseParams.smoothPasses}
                    onChangeSmoothRemesh={(v) => handleVaseChange('smoothRemesh', v)} onChangeSmoothPasses={(v) => handleVaseChange('smoothPasses', v)}
                  />
                  <PrintabilityHUD report={activeSingleReport} maxOverhangLimit={activeMaxOverhang} nozzleDiameter={activeNozzle} viewMode={viewMode} />
                </>
              )}
            </ViewportErrorBoundary>
            {exportToast && <div className="export-toast" role="status"><Check size={14} /><span>{exportToast}</span></div>}
            <ViewportToolbar activeView={activeView} viewMode={viewMode} showWireframe={showWireframe} showBuildPlate={showBuildPlate} bedSizeMm={bedSizeMm} autoRotate={autoRotate} onChangeViewMode={setViewMode} onToggleWireframe={() => setShowWireframe((v) => !v)} onToggleBuildPlate={() => setShowBuildPlate((v) => !v)} onToggleAutoRotate={() => setAutoRotate((v) => !v)} onRequestCamera={requestCamera} />
          </section>
        </main>
      )}
      <ReleaseNotesModal open={releaseNotesOpen} onClose={() => setReleaseNotesOpen(false)} />
    </div>
  );
};

export default App;
