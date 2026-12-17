import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Lock,
  Unlock,
  ShieldCheck,
  Leaf,
  Puzzle,
  Palette,
  Sparkles,
} from 'lucide-react';
import { MeshResolution, NozzleDiameter } from '../types/flower';
import { StemLeafArrangement, StemOrientation, StemParams } from '../types/stem';
import { FILAMENT_SWATCHES } from '../presets/flowerPresets';
import { STEM_PRESETS } from '../presets/stemPresets';

interface StemControlPanelProps {
  params: StemParams;
  flowerBaseDiameter: number;
  activePresetId: string | null;
  onChange: <K extends keyof StemParams>(key: K, value: StemParams[K]) => void;
  onSelectPreset: (presetId: string) => void;
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  hint?: string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  hint,
  onChange,
}) => {
  const displayVal = Number.isInteger(step) ? value.toFixed(0) : value.toFixed(step < 0.1 ? 2 : 1);
  return (
    <div className="param-row">
      <div className="param-header">
        <span className="param-label">{label}</span>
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

const Section: React.FC<{
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string;
  children: React.ReactNode;
}> = ({ title, icon, defaultOpen = true, badge, children }) => {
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

export const StemControlPanel: React.FC<StemControlPanelProps> = ({
  params,
  flowerBaseDiameter,
  activePresetId,
  onChange,
  onSelectPreset,
}) => {
  const [presetsOpen, setPresetsOpen] = useState(true);
  const nozzles: NozzleDiameter[] = [0.2, 0.4, 0.6, 0.8];
  const resolutions: { value: MeshResolution; label: string }[] = [
    { value: 'draft', label: 'Draft' },
    { value: 'standard', label: 'Standard' },
    { value: 'high', label: 'High' },
    { value: 'ultra_high', label: 'Ultra High' },
  ];
  const orientations: { value: StemOrientation; label: string }[] = [
    { value: 'upright', label: 'Upright' },
    { value: 'flat', label: 'Flat on Bed' },
  ];
  const leafArrangements: { value: StemLeafArrangement; label: string }[] = [
    { value: 'alternating', label: 'Alternating' },
    { value: 'spiral', label: 'Spiral' },
    { value: 'opposite', label: 'Opposite' },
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
            <span>Stem Presets</span>
          </div>
          <span className="section-badge">
            {STEM_PRESETS.find((p) => p.id === activePresetId)?.name ?? 'Custom'}
          </span>
        </button>
        {presetsOpen && (
          <div className="presets-grid">
            {STEM_PRESETS.map((preset) => (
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
          title="Print Orientation & Safety"
          icon={<ShieldCheck size={14} />}
          badge={params.printOrientation === 'flat' ? 'Flat' : 'Upright'}
          defaultOpen={true}
        >
          <div className="param-row">
            <div className="param-header">
              <span className="param-label">Print Orientation</span>
            </div>
            <div className="segmented-group">
              {orientations.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  className={`seg-btn ${params.printOrientation === o.value ? 'active' : ''}`}
                  onClick={() => onChange('printOrientation', o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <div className="param-hint">
              Flat on Bed prevents wobble on tall stems; Upright prints in one vertical pass.
            </div>
          </div>

          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                {params.supportFreeLock ? <Lock size={13} /> : <Unlock size={13} />}
                <span>Support-Free Overhang Lock</span>
              </div>
              <p className="constraint-toggle-desc">
                Keeps collar flare, leaves, and thorns within your overhang limit.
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
            onChange={(v) => onChange('maxOverhangDeg', v)}
          />

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">Nozzle Diameter</span>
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
              <span className="param-label">Mesh Resolution</span>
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

        <Section title="Stem & Snap Joint" icon={<Puzzle size={14} />} defaultOpen={true}>
          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Match Flower Base ({flowerBaseDiameter} mm)</span>
              </div>
              <p className="constraint-toggle-desc">
                Auto-sizes the top collar to match your current flower&apos;s base.
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={params.matchFlowerBase}
                onChange={(e) => onChange('matchFlowerBase', e.target.checked)}
              />
              <span className="switch-track" />
            </label>
          </div>

          {!params.matchFlowerBase && (
            <SliderRow
              label="Top Collar Diameter"
              value={params.topCollarDiameter}
              min={12}
              max={50}
              step={1}
              unit=" mm"
              onChange={(v) => onChange('topCollarDiameter', v)}
            />
          )}

          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Snap-Together Joint</span>
              </div>
              <p className="constraint-toggle-desc">
                Carves a female snap-fit socket into the top of the stem to pair with the separate snap pin.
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
              hint="0.20 mm fits most FDM printers snugly without glue."
              onChange={(v) => onChange('snapToleranceMm', v)}
            />
          )}

          <SliderRow
            label="Stem Length"
            value={params.length}
            min={60}
            max={220}
            step={5}
            unit=" mm"
            onChange={(v) => onChange('length', v)}
          />
          <SliderRow
            label="Stem Diameter"
            value={params.stemDiameter}
            min={4}
            max={12}
            step={0.5}
            unit=" mm"
            onChange={(v) => onChange('stemDiameter', v)}
          />
          <SliderRow
            label="Organic Curve"
            value={params.curveAmount}
            min={-0.5}
            max={0.5}
            step={0.02}
            onChange={(v) => onChange('curveAmount', v)}
          />
        </Section>

        <Section
          title="Leaves & Thorns"
          icon={<Leaf size={14} />}
          badge={`${params.leafCount}L · ${params.thornCount}T`}
          defaultOpen={true}
        >
          <SliderRow
            label="Leaf Count"
            value={params.leafCount}
            min={0}
            max={8}
            step={1}
            onChange={(v) => onChange('leafCount', v)}
          />
          {params.leafCount > 0 && (
            <>
              <div className="param-row">
                <div className="param-header">
                  <span className="param-label">Leaf Arrangement</span>
                </div>
                <div className="segmented-group">
                  {leafArrangements.map((a) => (
                    <button
                      key={a.value}
                      type="button"
                      className={`seg-btn ${params.leafArrangement === a.value ? 'active' : ''}`}
                      onClick={() => onChange('leafArrangement', a.value)}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
              <SliderRow
                label="Leaf Length"
                value={params.leafLength}
                min={12}
                max={45}
                step={1}
                unit=" mm"
                onChange={(v) => onChange('leafLength', v)}
              />
              <SliderRow
                label="Leaf Width"
                value={params.leafWidth}
                min={6}
                max={22}
                step={0.5}
                unit=" mm"
                onChange={(v) => onChange('leafWidth', v)}
              />
              <SliderRow
                label="Leaf Angle"
                value={params.leafAngleDeg}
                min={18}
                max={params.supportFreeLock ? Math.max(20, params.maxOverhangDeg) : 65}
                step={1}
                unit="°"
                onChange={(v) => onChange('leafAngleDeg', v)}
              />
              <SliderRow
                label="Leaf Curl"
                value={params.leafCurl}
                min={-0.3}
                max={0.4}
                step={0.02}
                onChange={(v) => onChange('leafCurl', v)}
              />
            </>
          )}

          <SliderRow
            label="Thorn Count"
            value={params.thornCount}
            min={0}
            max={24}
            step={1}
            onChange={(v) => onChange('thornCount', v)}
          />
          {params.thornCount > 0 && (
            <>
              <SliderRow
                label="Thorn Size"
                value={params.thornSize}
                min={2}
                max={8}
                step={0.5}
                unit=" mm"
                onChange={(v) => onChange('thornSize', v)}
              />
              <SliderRow
                label="Thorn Sharpness"
                value={params.thornSharpness}
                min={0.3}
                max={1.0}
                step={0.05}
                onChange={(v) => onChange('thornSharpness', v)}
              />
            </>
          )}
        </Section>

        <Section title="Filament Preview" icon={<Palette size={14} />} defaultOpen={false}>
          <div className="param-row">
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
