import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Lock,
  Unlock,
  ShieldCheck,
  Cylinder,
  Sparkles,
  Palette,
  Waves,
} from 'lucide-react';
import { MeshResolution, NozzleDiameter } from '../types/flower';
import { VaseParams, VaseSurfaceStyle } from '../types/vase';
import { FILAMENT_SWATCHES } from '../presets/flowerPresets';
import { VASE_PRESETS } from '../presets/vasePresets';
import { VaseSketchPad } from './VaseSketchPad';
import { InfoTooltip, Section, SliderRow } from './FormControls';

interface VaseControlPanelProps {
  params: VaseParams;
  activePresetId: string | null;
  onChange: <K extends keyof VaseParams>(key: K, value: VaseParams[K]) => void;
  onSelectPreset: (presetId: string) => void;
}

export const VaseControlPanel: React.FC<VaseControlPanelProps> = ({
  params,
  activePresetId,
  onChange,
  onSelectPreset,
}) => {
  const [presetsOpen, setPresetsOpen] = useState(true);
  const minWall = Number((params.nozzleDiameter * 2).toFixed(2));
  const nozzles: NozzleDiameter[] = [0.2, 0.4, 0.6, 0.8];
  const resolutions: { value: MeshResolution; label: string }[] = [
    { value: 'draft', label: 'Draft' },
    { value: 'standard', label: 'Standard' },
    { value: 'high', label: 'High' },
    { value: 'ultra_high', label: 'Ultra High' },
  ];
  const surfaceStyles: { value: VaseSurfaceStyle; label: string }[] = [
    { value: 'smooth', label: 'Smooth' },
    { value: 'spiral_ribs', label: 'Spiral Ribs' },
    { value: 'wavy', label: 'Wavy' },
    { value: 'voronoi', label: 'Voronoi' },
    { value: 'custom_sketch', label: 'Draw Shape' },
  ];

  return (
    <aside className="control-panel">
      <div className="presets-block">
        <button
          type="button"
          className="presets-header-btn"
          onClick={() => setPresetsOpen(!presetsOpen)}
          aria-expanded={presetsOpen}
        >
          <div className="section-toggle-left">
            {presetsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <Sparkles size={13} />
            <span>Vase Presets</span>
          </div>
          <span className="section-badge">
            {VASE_PRESETS.find((p) => p.id === activePresetId)?.name ?? 'Custom'}
          </span>
        </button>
        {presetsOpen && (
          <div className="presets-grid">
            {VASE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`preset-chip ${activePresetId === preset.id ? 'active' : ''}`}
                onClick={() => onSelectPreset(preset.id)}
                title={preset.tagline}
              >
                <span
                  className="preset-dot"
                  style={{ backgroundColor: preset.params.filamentColor }}
                />
                <span>{preset.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="controls-scroll">
        <Section
          title="Custom Vase Outline (Draw)"
          icon={<Sparkles size={14} />}
          badge={params.surfaceStyle === 'custom_sketch' ? 'Drawing' : 'Round'}
          defaultOpen={true}
        >
          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Draw Custom Vase Shape</span>
                <InfoTooltip text="Instead of a standard round vase, draw any top-down outline (star, scallop, heart, or freehand loop) and extrude it into a 3D vase." />
              </div>
              <p className="constraint-toggle-desc">
                Sketch a top-down outline (like a star or freehand loop) to extrude into your vase shape.
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={params.surfaceStyle === 'custom_sketch'}
                onChange={(e) =>
                  onChange('surfaceStyle', e.target.checked ? 'custom_sketch' : 'smooth')
                }
              />
              <span className="switch-track" />
            </label>
          </div>

          {params.surfaceStyle === 'custom_sketch' && (
            <>
              <VaseSketchPad
                samples={params.customCrossSection}
                onChange={(samples) => onChange('customCrossSection', samples)}
              />
              <SliderRow
                label="Extrusion Twist"
                value={params.twistDeg}
                min={-180}
                max={180}
                step={5}
                unit="°"
                tooltip="Rotates your drawn outline smoothly from bottom to top as it extrudes."
                onChange={(v) => onChange('twistDeg', v)}
              />
            </>
          )}
        </Section>

        <Section
          title="3D Printing & Vase Mode"
          icon={<ShieldCheck size={14} />}
          badge={params.spiralVaseMode ? 'Spiralize' : `${params.wallThickness}mm Wall`}
          defaultOpen={true}
        >
          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Spiral Vase Mode (Solid Shell)</span>
                <InfoTooltip text="Outputs a solid outer shape for your slicer's 'Spiralize Outer Contour' / Vase Mode (prints a single continuous spiral wall). Turn off for sturdy thick walls." />
              </div>
              <p className="constraint-toggle-desc">
                Outputs a solid outer volume for slicer &ldquo;Spiralize Outer Contour&rdquo;. Turn off for thick hollow walls.
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={params.spiralVaseMode}
                onChange={(e) => onChange('spiralVaseMode', e.target.checked)}
              />
              <span className="switch-track" />
            </label>
          </div>

          {!params.spiralVaseMode && (
            <SliderRow
              label="Wall Thickness"
              value={Math.max(minWall, params.wallThickness)}
              min={minWall}
              max={5.0}
              step={0.2}
              unit=" mm"
              tooltip="Thickness of the hollow vase wall. Thicker walls are sturdier and less likely to leak."
              onChange={(v) => onChange('wallThickness', Math.max(minWall, v))}
            />
          )}

          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                {params.supportFreeLock ? <Lock size={13} /> : <Unlock size={13} />}
                <span>Support-Free Overhang Lock</span>
                <InfoTooltip text="Keeps the vase curves and surface patterns angled gently enough to print cleanly without support material." />
              </div>
              <p className="constraint-toggle-desc">
                Clamps vase wall &amp; pattern slopes so it prints without supports.
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={params.supportFreeLock}
                onChange={(e) => onChange('supportFreeLock', e.target.checked)}
              />
              <span className="switch-track" />
            </label>
          </div>

          <SliderRow
            label="Max Overhang Limit"
            value={params.maxOverhangDeg}
            min={30}
            max={60}
            step={1}
            unit="°"
            tooltip="Maximum outward or inward slope angle allowed from vertical."
            onChange={(v) => onChange('maxOverhangDeg', v)}
          />

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Nozzle Diameter
                <InfoTooltip text="Your 3D printer's nozzle size. Minimum wall thickness is kept at least twice this width." />
              </span>
              <span className="param-value">{params.nozzleDiameter} mm</span>
            </div>
            <div className="segmented-group">
              {nozzles.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`seg-btn ${params.nozzleDiameter === n ? 'active' : ''}`}
                  onClick={() => onChange('nozzleDiameter', n)}
                >
                  {n}mm
                </button>
              ))}
            </div>
          </div>

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Mesh Resolution
                <InfoTooltip text="Controls how smooth the exported 3D model is. Ultra High gives ultra-fine curves for large prints." />
              </span>
            </div>
            <div className="segmented-group">
              {resolutions.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  className={`seg-btn ${params.resolution === r.value ? 'active' : ''}`}
                  onClick={() => onChange('resolution', r.value)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </Section>

        <Section title="Vase Silhouette" icon={<Cylinder size={14} />} defaultOpen={true}>
          <SliderRow
            label="Vase Height"
            value={params.height}
            min={80}
            max={240}
            step={5}
            unit=" mm"
            tooltip="Total height of the vase from the print bed to the top rim."
            onChange={(v) => onChange('height', v)}
          />
          <SliderRow
            label="Base Diameter"
            value={params.baseDiameter}
            min={35}
            max={120}
            step={2}
            unit=" mm"
            tooltip="Width of the flat bottom that sits on the print bed. Wider bases prevent tall bouquets from tipping."
            onChange={(v) => onChange('baseDiameter', v)}
          />
          <SliderRow
            label="Belly Diameter"
            value={params.bellyDiameter}
            min={40}
            max={140}
            step={2}
            unit=" mm"
            tooltip="Width of the widest middle curve of the vase."
            onChange={(v) => onChange('bellyDiameter', v)}
          />
          <SliderRow
            label="Belly Height Position"
            value={params.bellyHeightRatio}
            min={0.2}
            max={0.75}
            step={0.02}
            tooltip="Moves the widest part closer to the bottom (low values) or higher toward the shoulder (high values)."
            onChange={(v) => onChange('bellyHeightRatio', v)}
          />
          <SliderRow
            label="Neck Diameter"
            value={params.neckDiameter}
            min={22}
            max={95}
            step={2}
            unit=" mm"
            tooltip="Width of the narrowest opening near the top. Make this wider to fit more flowers without stem clipping."
            onChange={(v) => onChange('neckDiameter', v)}
          />
          <SliderRow
            label="Rim Flare"
            value={params.rimFlare}
            min={0}
            max={18}
            step={1}
            unit=" mm"
            tooltip="How much the very top lip flares outward above the neck."
            onChange={(v) => onChange('rimFlare', v)}
          />
        </Section>

        <Section title="Surface Texture" icon={<Waves size={14} />} defaultOpen={true}>
          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Pattern Style
                <InfoTooltip text="Choose Smooth, Spiral Ribs, Wavy ripples, Voronoi cellular facets, or Draw Shape to sketch your own extruded cross-section." />
              </span>
            </div>
            <div className="segmented-group segmented-wrap">
              {surfaceStyles.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  className={`seg-btn ${params.surfaceStyle === st.value ? 'active' : ''}`}
                  onClick={() => onChange('surfaceStyle', st.value)}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {params.surfaceStyle === 'spiral_ribs' && (
            <>
              <SliderRow
                label="Rib Count"
                value={params.ribCount}
                min={6}
                max={24}
                step={1}
                tooltip="Number of vertical or twisted ridges around the vase."
                onChange={(v) => onChange('ribCount', v)}
              />
              <SliderRow
                label="Rib Depth"
                value={params.ribDepth}
                min={0.5}
                max={5.0}
                step={0.2}
                unit=" mm"
                tooltip="How deeply the ridges stand out from the vase wall."
                onChange={(v) => onChange('ribDepth', v)}
              />
              <SliderRow
                label="Spiral Twist"
                value={params.twistDeg}
                min={-180}
                max={180}
                step={5}
                unit="°"
                tooltip="Twists the ribs from bottom to top; 0° makes straight vertical flutes."
                onChange={(v) => onChange('twistDeg', v)}
              />
            </>
          )}

          {params.surfaceStyle === 'wavy' && (
            <>
              <SliderRow
                label="Wave Amplitude"
                value={params.waveAmp}
                min={0.5}
                max={6.0}
                step={0.2}
                unit=" mm"
                tooltip="How pronounced the horizontal ripples are."
                onChange={(v) => onChange('waveAmp', v)}
              />
              <SliderRow
                label="Wave Cycles"
                value={params.waveFreq}
                min={1}
                max={6}
                step={1}
                tooltip="Number of ripple waves from the bottom to the top of the vase."
                onChange={(v) => onChange('waveFreq', v)}
              />
              <SliderRow
                label="Wave Twist"
                value={params.twistDeg}
                min={-180}
                max={180}
                step={5}
                unit="°"
                tooltip="Twists the wave lobes around the vase as it rises."
                onChange={(v) => onChange('twistDeg', v)}
              />
            </>
          )}

          {params.surfaceStyle === 'voronoi' && (
            <>
              <SliderRow
                label="Voronoi Cells"
                value={params.voronoiCells}
                min={16}
                max={64}
                step={2}
                tooltip="Number of organic geometric cells across the outer surface."
                onChange={(v) => onChange('voronoiCells', v)}
              />
              <SliderRow
                label="Facet Depth"
                value={params.voronoiDepth}
                min={0.5}
                max={3.5}
                step={0.1}
                unit=" mm"
                tooltip="How deeply the cell centers recess relative to the ridges."
                onChange={(v) => onChange('voronoiDepth', v)}
              />
            </>
          )}

          {params.surfaceStyle === 'custom_sketch' && (
            <div className="param-hint" style={{ marginTop: 4 }}>
              Using your custom drawn outline above. Switch pattern here to return to a round pattern.
            </div>
          )}

          <div className="constraint-toggle-card" style={{ marginTop: 10 }}>
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Smooth Remesh</span>
                <InfoTooltip text="Subdivides and smooths the 3D mesh without shrinking it, softening sharp corners on drawn shapes or Voronoi cells." />
              </div>
              <p className="constraint-toggle-desc">
                Subdivides and Taubin-smooths the vase mesh to soften sharp edges and facets.
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={params.smoothRemesh}
                onChange={(e) => onChange('smoothRemesh', e.target.checked)}
              />
              <span className="switch-track" />
            </label>
          </div>

          {params.smoothRemesh && (
            <SliderRow
              label="Smoothing Passes"
              value={params.smoothPasses}
              min={1}
              max={5}
              step={1}
              tooltip="More passes produce softer, rounder transitions."
              onChange={(v) => onChange('smoothPasses', v)}
            />
          )}
        </Section>

        <Section title="Filament Preview" icon={<Palette size={14} />} defaultOpen={false}>
          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Preview PLA Filament
                <InfoTooltip text="Changes the on-screen preview color to match common PLA filament colors." />
              </span>
            </div>
            <div className="swatch-row">
              {FILAMENT_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  className={`swatch-btn ${params.filamentColor === sw.hex ? 'active' : ''}`}
                  style={{ backgroundColor: sw.hex }}
                  title={sw.name}
                  onClick={() => onChange('filamentColor', sw.hex)}
                />
              ))}
            </div>
          </div>
        </Section>
      </div>
    </aside>
  );
};
