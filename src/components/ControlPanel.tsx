import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Lock,
  Unlock,
  ShieldCheck,
  Layers,
  Flower2,
  CircleDot,
  Palette,
  Sparkles,
  HelpCircle,
} from 'lucide-react';
import {
  ArrangementMode,
  CenterStyle,
  FlowerParams,
  MeshResolution,
  NozzleDiameter,
} from '../types/flower';
import { FILAMENT_SWATCHES, FLOWER_PRESETS } from '../presets/flowerPresets';

interface ControlPanelProps {
  params: FlowerParams;
  activePresetId: string | null;
  onChange: <K extends keyof FlowerParams>(key: K, value: FlowerParams[K]) => void;
  onSelectPreset: (presetId: string) => void;
}

interface InfoTooltipProps {
  text: string;
}

const InfoTooltip: React.FC<InfoTooltipProps> = ({ text }) => (
  <span className="info-tip-wrap" tabIndex={0} aria-label={text}>
    <HelpCircle size={12} className="info-tip-icon" />
    <span className="info-tip-bubble" role="tooltip">
      {text}
    </span>
  </span>
);

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  hint?: string;
  tooltip?: string;
  locked?: boolean;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  hint,
  tooltip,
  locked = false,
  onChange,
}) => {
  const displayVal = Number.isInteger(step) ? value.toFixed(0) : value.toFixed(step < 0.1 ? 2 : 1);
  return (
    <div className="param-row">
      <div className="param-header">
        <span className="param-label">
          {label}
          {locked && <Lock size={11} className="inline-lock-icon" />}
          {tooltip && <InfoTooltip text={tooltip} />}
        </span>
        <span className="param-value">
          {displayVal}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="param-slider"
      />
      {hint && <div className="param-hint">{hint}</div>}
    </div>
  );
};

interface SectionProps {
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string;
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({
  title,
  icon,
  defaultOpen = true,
  badge,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="control-section">
      <button
        type="button"
        className="section-toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <div className="section-toggle-left">
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          <span className="section-icon">{icon}</span>
          <span className="section-title">{title}</span>
        </div>
        {badge && <span className="section-badge">{badge}</span>}
      </button>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
};

export const ControlPanel: React.FC<ControlPanelProps> = ({
  params,
  activePresetId,
  onChange,
  onSelectPreset,
}) => {
  const [presetsOpen, setPresetsOpen] = useState(true);
  const minThickness = Number((params.nozzleDiameter * 2).toFixed(2));
  const maxOuterAngle = params.supportFreeLock ? Math.max(15, params.maxOverhangDeg) : 78;
  const maxCurl = params.supportFreeLock ? 0.35 : 0.8;
  const activePresetName =
    FLOWER_PRESETS.find((p) => p.id === activePresetId)?.name ?? 'Custom';

  const nozzles: NozzleDiameter[] = [0.2, 0.4, 0.6, 0.8];
  const resolutions: { value: MeshResolution; label: string }[] = [
    { value: 'draft', label: 'Draft' },
    { value: 'standard', label: 'Standard' },
    { value: 'high', label: 'High' },
    { value: 'ultra_high', label: 'Ultra High' },
  ];
  const arrangements: { value: ArrangementMode; label: string }[] = [
    { value: 'golden_angle', label: 'Golden 137.5°' },
    { value: 'fibonacci_spiral', label: 'Fib. Spiral' },
    { value: 'fibonacci_layers', label: 'Fib. Layers' },
    { value: 'alternating', label: 'Alternating' },
    { value: 'spiral', label: 'Spiral' },
  ];
  const centerStyles: { value: CenterStyle; label: string }[] = [
    { value: 'seeds', label: 'Seed Dome' },
    { value: 'dome', label: 'Smooth' },
    { value: 'spiral_bud', label: 'Spiral Bud' },
    { value: 'minimal', label: 'Minimal' },
  ];

  return (
    <aside className="control-panel">
      {/* Presets */}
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
            <span>Botanical Presets</span>
          </div>
          <span className="section-badge">{activePresetName}</span>
        </button>
        {presetsOpen && (
          <div className="presets-grid">
            {FLOWER_PRESETS.map((preset) => (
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
        {/* 1. 3D Printing Constraints */}
        <Section
          title="3D Printer Constraints"
          icon={<ShieldCheck size={14} />}
          badge={params.supportFreeLock ? `${params.maxOverhangDeg}° Lock` : 'Unlocked'}
          defaultOpen={true}
        >
          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                {params.supportFreeLock ? <Lock size={13} /> : <Unlock size={13} />}
                <span>Support-Free Overhang Lock</span>
                <InfoTooltip text="Keeps petals angled upright enough that your 3D printer can build them without plastic support scaffolding." />
              </div>
              <p className="constraint-toggle-desc">
                Constrains petal pitch &amp; curl so the flower prints cleanly without supports.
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
            tooltip="The steepest outward tilt allowed (measured from straight up). Lowering this makes the flower easier to print cleanly; raising it lets petals flare wider."
            hint="45° is universally safe on most FDM printers without supports."
            onChange={(v) => onChange('maxOverhangDeg', v)}
          />

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Nozzle Diameter
                <InfoTooltip text="The width of your 3D printer's nozzle. Petals are automatically kept at least twice this thick so the slicer prints solid walls." />
              </span>
              <span className="param-value">{params.nozzleDiameter} mm</span>
            </div>
            <div className="segmented-group">
              {nozzles.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`seg-btn ${params.nozzleDiameter === n ? 'active' : ''}`}
                  onClick={() => {
                    onChange('nozzleDiameter', n);
                    const nextMin = Number((n * 2).toFixed(2));
                    if (params.petalThickness < nextMin) {
                      onChange('petalThickness', nextMin);
                    }
                  }}
                >
                  {n}mm
                </button>
              ))}
            </div>
            <div className="param-hint">
              Enforces minimum wall thickness ≥ {minThickness} mm (2 perimeters).
            </div>
          </div>

          <SliderRow
            label="Elephant's Foot Chamfer"
            value={params.elephantsFootChamfer}
            min={0}
            max={1.2}
            step={0.1}
            unit=" mm"
            tooltip="Adds a tiny beveled edge around the very bottom so the first layer doesn't squish outward and stick too wide on the print bed."
            hint="45° bottom bevel prevents first-layer flare on the build plate."
            onChange={(v) => onChange('elephantsFootChamfer', v)}
          />

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Mesh Resolution
                <InfoTooltip text="Controls how smooth the 3D model is. Higher resolution makes rounder curves and takes slightly longer to generate." />
              </span>
              <span className="param-value">{params.resolution}</span>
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

        {/* 2. Layers & Phyllotaxis */}
        <Section
          title="Layers & Arrangement"
          icon={<Layers size={14} />}
          badge={`${params.layerCount}L × ${params.petalsPerLayer}P`}
          defaultOpen={true}
        >
          <SliderRow
            label="Petal Layers"
            value={params.layerCount}
            min={1}
            max={6}
            step={1}
            tooltip="How many rings of petals stack from the outside toward the center. More layers create a fuller, denser flower."
            onChange={(v) => onChange('layerCount', v)}
          />
          <SliderRow
            label="Petals (Outer Layer)"
            value={params.petalsPerLayer}
            min={3}
            max={16}
            step={1}
            tooltip="How many petals are in the outermost ring. Inner rings scale down from this number."
            onChange={(v) => onChange('petalsPerLayer', v)}
          />
          <SliderRow
            label="Inner Layer Count Taper"
            value={params.layerCountTaper}
            min={-0.3}
            max={0.5}
            step={0.05}
            tooltip="Reduces the number of petals on inner rings so the center doesn't get overcrowded. Negative values add more inner petals instead."
            onChange={(v) => onChange('layerCountTaper', v)}
          />

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Phyllotaxis Mode
                <InfoTooltip text="How petals are spaced around the flower: Golden 137.5° offsets each ring by nature's spiral angle; Fib. Spiral winds petals in one continuous spiral; Fib. Layers uses Fibonacci counts (13, 8, 5, 3); Alternating tucks inner petals between outer gaps; Spiral rotates each ring steadily." />
              </span>
            </div>
            <div className="segmented-group segmented-wrap">
              {arrangements.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  className={`seg-btn ${params.arrangement === a.value ? 'active' : ''}`}
                  onClick={() => onChange('arrangement', a.value)}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Prevent Petal Clipping</span>
                <InfoTooltip text="Automatically nudges and nests petals into open space so they layer naturally instead of passing through each other." />
              </div>
              <p className="constraint-toggle-desc">
                Deflects &amp; nests colliding petals into open space instead of passing through.
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={params.preventClipping}
                onChange={(e) => onChange('preventClipping', e.target.checked)}
              />
              <span className="switch-track" />
            </label>
          </div>

          <SliderRow
            label="Layer Twist Offset"
            value={params.layerTwistDeg}
            min={0}
            max={90}
            step={1}
            unit="°"
            tooltip="Adds extra rotation between each ring of petals, creating a pinwheel or swirled look."
            onChange={(v) => onChange('layerTwistDeg', v)}
          />
          <SliderRow
            label="Inner Petal Scale"
            value={params.innerScale}
            min={0.35}
            max={0.95}
            step={0.02}
            tooltip="How big the innermost petals are compared to the outer ones. Lower values make a tight, layered bud in the middle."
            onChange={(v) => onChange('innerScale', v)}
          />
          <SliderRow
            label="Layer Z Rise"
            value={params.layerSpacingZ}
            min={0}
            max={4}
            step={0.2}
            unit=" mm"
            tooltip="How much higher each inner ring sits above the ring outside it. Higher values build a taller, stacked cone or spire."
            onChange={(v) => onChange('layerSpacingZ', v)}
          />
        </Section>

        {/* 3. Petal Geometry */}
        <Section
          title="Petal Shape & Curvature"
          icon={<Flower2 size={14} />}
          defaultOpen={true}
        >
          <SliderRow
            label="Petal Length"
            value={params.petalLength}
            min={14}
            max={72}
            step={1}
            unit=" mm"
            tooltip="How long each outer petal grows from the base to its tip."
            onChange={(v) => onChange('petalLength', v)}
          />
          <SliderRow
            label="Petal Width"
            value={params.petalWidth}
            min={6}
            max={38}
            step={0.5}
            unit=" mm"
            tooltip="How wide each outer petal is at its broadest point."
            onChange={(v) => onChange('petalWidth', v)}
          />
          <SliderRow
            label="Petal Thickness"
            value={Math.max(minThickness, params.petalThickness)}
            min={minThickness}
            max={4.5}
            step={0.1}
            unit=" mm"
            tooltip="How thick each petal is from front to back. Thicker petals feel sturdier and print more reliably."
            hint={`Min ${minThickness} mm for ${params.nozzleDiameter} mm nozzle`}
            onChange={(v) => onChange('petalThickness', Math.max(minThickness, v))}
          />
          <SliderRow
            label="Tip Thickness Taper"
            value={params.tipTaperThickness}
            min={0.5}
            max={1.0}
            step={0.05}
            tooltip="Thins the petal gradually toward its tip (0.7 means the tip is 70% as thick as the base) for a delicate look."
            onChange={(v) => onChange('tipTaperThickness', v)}
          />
          <SliderRow
            label="Outer Opening Angle"
            value={Math.min(maxOuterAngle, params.outerOpenAngle)}
            min={12}
            max={maxOuterAngle}
            step={1}
            unit="°"
            tooltip="How wide the outermost petals flare open. Smaller angles look like a closed bud; larger angles look wide open."
            locked={params.supportFreeLock}
            onChange={(v) => onChange('outerOpenAngle', v)}
          />
          <SliderRow
            label="Inner Opening Angle"
            value={Math.min(params.outerOpenAngle, params.innerOpenAngle)}
            min={5}
            max={Math.min(55, maxOuterAngle)}
            step={1}
            unit="°"
            tooltip="How upright the innermost petals stand. Keeping this smaller than the outer angle makes the center cup inward."
            onChange={(v) => onChange('innerOpenAngle', v)}
          />
          <SliderRow
            label="Vertical Curl (In ↔ Out)"
            value={Math.min(maxCurl, params.curlAmount)}
            min={-0.6}
            max={maxCurl}
            step={0.02}
            tooltip="Bends petals lengthwise as they grow: negative values curl tips inward like a tulip; positive values flare tips outward."
            locked={params.supportFreeLock}
            onChange={(v) => onChange('curlAmount', v)}
          />
          <SliderRow
            label="Transverse Cupping"
            value={params.cupDepth}
            min={0}
            max={1.0}
            step={0.02}
            tooltip="Curves each petal from side to side like a spoon. Cupped petals look more natural and resist drooping while 3D printing."
            hint="Cupped petals self-stiffen and resist warping during printing."
            onChange={(v) => onChange('cupDepth', v)}
          />
          <SliderRow
            label="Tip Sharpness"
            value={params.tipSharpness}
            min={0}
            max={1}
            step={0.02}
            tooltip="Shapes the petal tip from broad and rounded (0) to a sharp, pointed spear (1)."
            onChange={(v) => onChange('tipSharpness', v)}
          />
          <SliderRow
            label="Belly Position"
            value={params.bellyPosition}
            min={0.25}
            max={0.82}
            step={0.02}
            tooltip="Moves the widest part of the petal closer to the base (low values) or closer to the tip (high values, like a teardrop)."
            onChange={(v) => onChange('bellyPosition', v)}
          />
          <SliderRow
            label="Base Width Ratio"
            value={params.baseWidthRatio}
            min={0.25}
            max={0.85}
            step={0.02}
            tooltip="How wide the petal is where it attaches to the flower center compared to its widest point."
            onChange={(v) => onChange('baseWidthRatio', v)}
          />
          <SliderRow
            label="Edge Ruffle Amplitude"
            value={params.edgeWaveAmp}
            min={0}
            max={2.2}
            step={0.1}
            unit=" mm"
            tooltip="Adds wavy ripples along the side edges of each petal for a crinkled or ruffled look."
            onChange={(v) => onChange('edgeWaveAmp', v)}
          />
          <SliderRow
            label="Edge Ruffle Cycles"
            value={params.edgeWaveFreq}
            min={1}
            max={5}
            step={1}
            tooltip="How many waves or ripples appear along the length of each petal edge."
            onChange={(v) => onChange('edgeWaveFreq', v)}
          />
        </Section>

        {/* 4. Base & Center */}
        <Section
          title="Base & Flower Center"
          icon={<CircleDot size={14} />}
          defaultOpen={false}
        >
          <SliderRow
            label="Flat Base Diameter"
            value={params.baseDiameter}
            min={14}
            max={54}
            step={1}
            unit=" mm"
            tooltip="The width of the flat bottom that sits on your 3D printer bed. A wider base helps tall or wide flowers stick without tipping."
            hint="Wider flat base improves build-plate adhesion without a brim."
            onChange={(v) => onChange('baseDiameter', v)}
          />
          <SliderRow
            label="Receptacle Height"
            value={params.baseHeight}
            min={4}
            max={18}
            step={0.5}
            unit=" mm"
            tooltip="The height of the solid cup-shaped base underneath the petals."
            onChange={(v) => onChange('baseHeight', v)}
          />

          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Snap-Fit Base Socket</span>
              </div>
              <p className="constraint-toggle-desc">
                Carves a support-free snap socket into the base to lock onto matching stems.
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={params.snapFit}
                onChange={(e) => onChange('snapFit', e.target.checked)}
              />
              <span className="switch-track" />
            </label>
          </div>

          {params.snapFit && (
            <SliderRow
              label="Snap Fit Clearance"
              value={params.snapToleranceMm}
              min={0.1}
              max={0.4}
              step={0.02}
              unit=" mm"
              onChange={(v) => onChange('snapToleranceMm', v)}
            />
          )}

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Center Core Style
                <InfoTooltip text="What fills the middle of the flower: Seed Dome adds tiny spiral seeds (like a sunflower), Smooth is a clean dome, Spiral Bud tucks tiny folded petals inside, and Minimal leaves a shallow dish." />
              </span>
            </div>
            <div className="segmented-group">
              {centerStyles.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={`seg-btn ${params.centerStyle === c.value ? 'active' : ''}`}
                  onClick={() => onChange('centerStyle', c.value)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <SliderRow
            label="Center Diameter"
            value={params.centerDiameter}
            min={8}
            max={34}
            step={1}
            unit=" mm"
            tooltip="How wide the flower's middle dome or seed head is."
            onChange={(v) => onChange('centerDiameter', v)}
          />
          <SliderRow
            label="Center Dome Height"
            value={params.centerHeight}
            min={2}
            max={20}
            step={0.5}
            unit=" mm"
            tooltip="How tall the middle dome rises above the base. Higher values create a prominent cone (like a coneflower)."
            onChange={(v) => onChange('centerHeight', v)}
          />
          {params.centerStyle === 'seeds' && (
            <SliderRow
              label="Fibonacci Seed Count"
              value={params.seedCount}
              min={13}
              max={89}
              step={1}
              tooltip="How many little seed bumps are arranged in a natural spiral across the center dome."
              onChange={(v) => onChange('seedCount', v)}
            />
          )}
        </Section>

        {/* 5. Global Scale & Filament */}
        <Section
          title="Scale & Filament Preview"
          icon={<Palette size={14} />}
          defaultOpen={false}
        >
          <SliderRow
            label="Overall Scale"
            value={params.scale}
            min={0.5}
            max={2.0}
            step={0.05}
            unit="×"
            tooltip="Resizes the entire flower model up or down while still keeping walls thick enough to print."
            onChange={(v) => onChange('scale', v)}
          />
          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Preview PLA Filament
                <InfoTooltip text="Changes the screen preview color to match common 3D printer filament colors (does not affect the exported STL)." />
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
