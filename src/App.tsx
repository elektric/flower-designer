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
} from 'lucide-react';
import { FlowerParams } from './types/flower';
import { FILAMENT_SWATCHES, FLOWER_PRESETS } from './presets/flowerPresets';
import { generateFlower } from './geometry/flowerGenerator';
import { downloadSTL } from './geometry/stlExporter';
import { CameraPreset, FlowerViewport, ViewMode } from './components/FlowerViewport';
import { ControlPanel } from './components/ControlPanel';
import { PrintabilityHUD } from './components/PrintabilityHUD';

export const App: React.FC = () => {
  const [activePresetId, setActivePresetId] = useState<string | null>(FLOWER_PRESETS[0].id);
  const [params, setParams] = useState<FlowerParams>({ ...FLOWER_PRESETS[0].params });

  const [viewMode, setViewMode] = useState<ViewMode>('shaded');
  const [showWireframe, setShowWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showBuildPlate, setShowBuildPlate] = useState(true);
  const [cameraRequest, setCameraRequest] = useState<{ preset: CameraPreset; seq: number } | null>(
    null
  );
  const [exportToast, setExportToast] = useState<string | null>(null);
  const prevGeoRef = useRef<ReturnType<typeof generateFlower>['geometry'] | null>(null);

  const generated = useMemo(() => generateFlower(params), [params]);

  // Clean up previous Three.js BufferGeometry to prevent GPU memory leaks
  useEffect(() => {
    const prev = prevGeoRef.current;
    if (prev && prev !== generated.geometry) {
      prev.dispose();
    }
    prevGeoRef.current = generated.geometry;
  }, [generated.geometry]);

  useEffect(() => {
    return () => {
      prevGeoRef.current?.dispose();
    };
  }, []);

  const handleParamChange = useCallback(
    <K extends keyof FlowerParams>(key: K, value: FlowerParams[K]) => {
      setParams((prev) => {
        const next = { ...prev, [key]: value };
        // Keep innerOpenAngle <= outerOpenAngle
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
      setActivePresetId(null);
    },
    []
  );

  const handleSelectPreset = useCallback((presetId: string) => {
    const found = FLOWER_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setParams({ ...found.params });
    setActivePresetId(found.id);
  }, []);

  const handleReset = useCallback(() => {
    const fallback = FLOWER_PRESETS.find((p) => p.id === activePresetId) ?? FLOWER_PRESETS[0];
    setParams({ ...fallback.params });
    setActivePresetId(fallback.id);
  }, [activePresetId]);

  const handleRandomize = useCallback(() => {
    const rand = (min: number, max: number) => min + Math.random() * (max - min);
    const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    setParams((prev) => {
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

  const handleExportSTL = useCallback(() => {
    const presetSlug = activePresetId ?? 'custom-flower';
    const filename = `floracad-${presetSlug}-${Math.round(generated.report.widthMm)}mm.stl`;
    const byteLength = downloadSTL(generated.geometry, filename);
    const sizeKb = (byteLength / 1024).toFixed(0);
    setExportToast(`Exported ${filename} (${sizeKb} KB · Z-up mm)`);
    window.setTimeout(() => setExportToast(null), 4200);
  }, [activePresetId, generated.geometry, generated.report.widthMm]);

  const requestCamera = useCallback((preset: CameraPreset) => {
    setCameraRequest((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  return (
    <div className="app-shell">
      {/* Top Studio Header */}
      <header className="top-bar">
        <div className="brand">
          <div className="brand-icon">
            <Flower2 size={18} />
          </div>
          <div className="brand-text">
            <h1>FloraCAD</h1>
            <span className="brand-sub">Parametric 3D-Printable Flower Head Studio</span>
          </div>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleRandomize}
            title="Generate a random 3D-printable flower"
          >
            <Shuffle size={14} />
            <span>Randomize</span>
          </button>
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
            onClick={handleExportSTL}
            data-testid="export-stl-btn"
          >
            <Download size={15} />
            <span>Export Binary STL</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="workspace">
        <ControlPanel
          params={params}
          activePresetId={activePresetId}
          onChange={handleParamChange}
          onSelectPreset={handleSelectPreset}
        />

        <section className="viewport-area">
          <FlowerViewport
            geometry={generated.geometry}
            filamentColor={params.filamentColor}
            viewMode={viewMode}
            showWireframe={showWireframe}
            autoRotate={autoRotate}
            showBuildPlate={showBuildPlate}
            cameraRequest={cameraRequest}
          />

          {/* Live Printability Analysis HUD */}
          <PrintabilityHUD
            report={generated.report}
            maxOverhangLimit={params.maxOverhangDeg}
            nozzleDiameter={params.nozzleDiameter}
            viewMode={viewMode}
          />

          {/* Export Confirmation Toast */}
          {exportToast && (
            <div className="export-toast" role="status">
              <Check size={14} />
              <span>{exportToast}</span>
            </div>
          )}

          {/* Floating Viewport Controls */}
          <div className="viewport-toolbar">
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

            <div className="toolbar-group">
              <button
                type="button"
                className={`tool-btn ${showWireframe ? 'active' : ''}`}
                onClick={() => setShowWireframe((v) => !v)}
                title="Toggle Mesh Wireframe"
              >
                <Grid3x3 size={14} />
              </button>
              <button
                type="button"
                className={`tool-btn ${showBuildPlate ? 'active' : ''}`}
                onClick={() => setShowBuildPlate((v) => !v)}
                title="Toggle 220mm Build Plate"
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
    </div>
  );
};

export default App;
