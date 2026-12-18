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
import { NozzleDiameter } from '../types/flower';
import { StemLeafArrangement, StemLeafOverride, StemOrientation, StemParams } from '../types/stem';
import { FILAMENT_SWATCHES } from '../presets/flowerPresets';
import { STEM_PRESETS } from '../presets/stemPresets';
import { InfoTooltip, Section, SliderRow } from './FormControls';

interface StemControlPanelProps {
  params: StemParams;
  flowerBaseDiameter: number;
  activePresetId: string | null;
  showFlowerPreview: boolean;
  onToggleFlowerPreview: (show: boolean) => void;
  onChange: <K extends keyof StemParams>(key: K, value: StemParams[K]) => void;
  onSelectPreset: (presetId: string) => void;
}

export const StemControlPanel: React.FC<StemControlPanelProps> = ({
  params,
  flowerBaseDiameter,
  activePresetId,
  showFlowerPreview,
  onToggleFlowerPreview,
  onChange,
  onSelectPreset,
}) => {
  const [presetsOpen, setPresetsOpen] = useState(true);
  const [selectedLeafIdx, setSelectedLeafIdx] = useState<number | null>(null);
  const nozzles: NozzleDiameter[] = [0.2, 0.4, 0.6, 0.8];
  const orientations: { value: StemOrientation; label: string }[] = [
    { value: 'upright', label: 'Upright' },
    { value: 'collar_down', label: 'Collar Down' },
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
          badge={
            params.printOrientation === 'flat'
              ? 'Flat'
              : params.printOrientation === 'collar_down'
                ? 'Collar Down'
                : 'Upright'
          }
          defaultOpen={true}
        >
          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Print Orientation
                <InfoTooltip text="Collar Down prints the larger top collar face-down for strong bed adhesion; Flat on Bed lays the stem sideways; Upright previews standing up (Print Plate auto-flips vertical stems collar-down)." />
              </span>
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
                <InfoTooltip text="Keeps the top collar flare, leaves, and thorns tilted upright enough to print without plastic supports." />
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
            tooltip="The steepest outward tilt allowed from straight up. 45° is safe on most FDM printers without supports."
            onChange={(v) => onChange('maxOverhangDeg', v)}
          />

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Nozzle Diameter
                <InfoTooltip text="The width of your 3D printer's nozzle. Leaves and walls stay at least twice this thick for solid printing." />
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
        </Section>

        <Section title="Stem & Snap Joint" icon={<Puzzle size={14} />} defaultOpen={true}>
          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Preview Flower on Stem</span>
                <InfoTooltip text="Shows a translucent preview of your active flower mounted on the stem collar so you can check proportions and leaf clearance." />
              </div>
              <p className="constraint-toggle-desc">
                Displays your active flower on the collar (preview only, not included in Stem STL).
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={showFlowerPreview}
                onChange={(e) => onToggleFlowerPreview(e.target.checked)}
              />
              <span className="switch-track" />
            </label>
          </div>

          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Match Flower Base ({flowerBaseDiameter} mm)</span>
                <InfoTooltip text="Automatically sizes the top of the stem to match the bottom diameter of your current flower." />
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
              tooltip="Manual width of the flared cup at the top of the stem where the flower rests."
              onChange={(v) => onChange('topCollarDiameter', v)}
            />
          )}

          <div className="constraint-toggle-card">
            <div className="constraint-toggle-info">
              <div className="constraint-toggle-title">
                <span>Snap-Together Joint</span>
                <InfoTooltip text="Carves a matching recessed socket into the top of the stem so a separate snap pin locks the flower and stem together." />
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
              tooltip="Small gap left around the snap pin so it slides in snugly without needing glue. Increase slightly if your printer over-extrudes."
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
            tooltip="Total height of the stem from bottom tip to top collar."
            onChange={(v) => onChange('length', v)}
          />
          <SliderRow
            label="Stem Diameter"
            value={params.stemDiameter}
            min={4}
            max={12}
            step={0.5}
            unit=" mm"
            tooltip="Thickness of the main stem stalk. Thicker stems feel sturdier and print more reliably upright."
            onChange={(v) => onChange('stemDiameter', v)}
          />
          <SliderRow
            label="Organic Curve"
            value={params.curveAmount}
            min={-0.5}
            max={0.5}
            step={0.02}
            tooltip="Adds a gentle natural bend along the middle of the stem while keeping both ends straight."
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
            tooltip="How many leaves grow along the stem. Set to 0 for a bare stem."
            onChange={(v) => onChange('leafCount', v)}
          />
          {params.leafCount > 0 && (
            <>
              <div className="param-row">
                <div className="param-header">
                  <span className="param-label">
                    Leaf Arrangement
                    <InfoTooltip text="How leaves are spaced around the stem: Alternating zig-zags up, Spiral winds evenly, Opposite pairs leaves across from each other." />
                  </span>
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
                tooltip="How long each leaf grows from the stem to its tip."
                onChange={(v) => onChange('leafLength', v)}
              />
              <SliderRow
                label="Leaf Width"
                value={params.leafWidth}
                min={6}
                max={22}
                step={0.5}
                unit=" mm"
                tooltip="How wide each leaf is at its broadest point."
                onChange={(v) => onChange('leafWidth', v)}
              />
              <SliderRow
                label="Leaf Angle"
                value={params.leafAngleDeg}
                min={18}
                max={params.supportFreeLock ? Math.max(20, params.maxOverhangDeg) : 65}
                step={1}
                unit="°"
                tooltip="How far outward each leaf leans from the stem. Smaller angles tuck closer to the stem (and fit narrower vases)."
                onChange={(v) => onChange('leafAngleDeg', v)}
              />
              <SliderRow
                label="Leaf Curl"
                value={params.leafCurl}
                min={-0.3}
                max={0.4}
                step={0.02}
                tooltip="Bends the leaf tip upward (negative) or outward/drooping (positive)."
                onChange={(v) => onChange('leafCurl', v)}
              />

              <div className="individual-leaf-box">
                <div className="param-header">
                  <span className="param-label">
                    Edit Individual Leaf
                    <InfoTooltip text="Select any leaf (#1–#N) to customize its height, rotation, size, angle, or hide it independently." />
                  </span>
                  {params.leafOverrides && params.leafOverrides.some(Boolean) && (
                    <button
                      type="button"
                      className="text-action-btn"
                      onClick={() => {
                        onChange('leafOverrides', []);
                        setSelectedLeafIdx(null);
                      }}
                    >
                      Reset All
                    </button>
                  )}
                </div>
                <div className="leaf-selector-row">
                  {Array.from({ length: params.leafCount }, (_, idx) => {
                    const ov = params.leafOverrides?.[idx];
                    const isCustom = Boolean(ov && Object.keys(ov).length > 0);
                    const isHidden = ov?.enabled === false;
                    return (
                      <button
                        key={idx}
                        type="button"
                        className={`seg-btn leaf-pill ${selectedLeafIdx === idx ? 'active' : ''} ${isCustom ? 'customized' : ''} ${isHidden ? 'disabled-leaf' : ''}`}
                        onClick={() => setSelectedLeafIdx(selectedLeafIdx === idx ? null : idx)}
                        title={`Customize Leaf ${idx + 1}${isHidden ? ' (Hidden)' : isCustom ? ' (Customized)' : ''}`}
                      >
                        L{idx + 1}
                      </button>
                    );
                  })}
                </div>

                {selectedLeafIdx !== null && selectedLeafIdx < params.leafCount && (() => {
                  const idx = selectedLeafIdx;
                  const frac = (idx + 0.6) / (params.leafCount + 0.4);
                  const defaultHeightPct = Math.round((0.24 + (0.72 - 0.24) * frac) * 100);
                  const defaultLen = Number((params.leafLength * (1.05 + (0.78 - 1.05) * frac)).toFixed(1));
                  const defaultWidth = Number((params.leafWidth * (1.05 + (0.8 - 1.05) * frac)).toFixed(1));
                  const ov = params.leafOverrides?.[idx] ?? {};

                  const updateLeaf = (patch: Partial<StemLeafOverride>) => {
                    const next = [...(params.leafOverrides ?? [])];
                    next[idx] = { ...(next[idx] ?? {}), ...patch };
                    onChange('leafOverrides', next);
                  };
                  const resetLeaf = () => {
                    const next = [...(params.leafOverrides ?? [])];
                    next[idx] = null;
                    onChange('leafOverrides', next);
                  };

                  return (
                    <div className="leaf-override-panel">
                      <div className="leaf-override-header">
                        <span>Leaf #{idx + 1}</span>
                        <div className="leaf-override-actions">
                          <label className="leaf-enable-toggle">
                            <input
                              type="checkbox"
                              checked={ov.enabled !== false}
                              onChange={(e) => updateLeaf({ enabled: e.target.checked })}
                            />
                            <span>Visible</span>
                          </label>
                          <button type="button" className="text-action-btn" onClick={resetLeaf}>
                            Reset
                          </button>
                        </div>
                      </div>
                      {ov.enabled !== false && (
                        <>
                          <SliderRow
                            label="Height on Stem"
                            value={Math.round((ov.heightRatio ?? defaultHeightPct / 100) * 100)}
                            min={16}
                            max={84}
                            step={2}
                            unit="%"
                            onChange={(v) => updateLeaf({ heightRatio: v / 100 })}
                          />
                          <SliderRow
                            label="Rotation Offset"
                            value={ov.azimuthOffsetDeg ?? 0}
                            min={-180}
                            max={180}
                            step={5}
                            unit="°"
                            onChange={(v) => updateLeaf({ azimuthOffsetDeg: v })}
                          />
                          <SliderRow
                            label="Leaf Length"
                            value={ov.length ?? defaultLen}
                            min={8}
                            max={55}
                            step={1}
                            unit=" mm"
                            onChange={(v) => updateLeaf({ length: v })}
                          />
                          <SliderRow
                            label="Leaf Width"
                            value={ov.width ?? defaultWidth}
                            min={4}
                            max={28}
                            step={0.5}
                            unit=" mm"
                            onChange={(v) => updateLeaf({ width: v })}
                          />
                          <SliderRow
                            label="Leaf Angle"
                            value={ov.angleDeg ?? params.leafAngleDeg}
                            min={15}
                            max={params.supportFreeLock ? Math.max(20, params.maxOverhangDeg) : 65}
                            step={1}
                            unit="°"
                            onChange={(v) => updateLeaf({ angleDeg: v })}
                          />
                          <SliderRow
                            label="Leaf Curl"
                            value={ov.curl ?? params.leafCurl}
                            min={-0.3}
                            max={0.4}
                            step={0.02}
                            onChange={(v) => updateLeaf({ curl: v })}
                          />
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            </>
          )}

          <SliderRow
            label="Thorn Count"
            value={params.thornCount}
            min={0}
            max={24}
            step={1}
            tooltip="How many small thorns spiral up the stem shaft."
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
                tooltip="How far each thorn sticks out from the stem."
                onChange={(v) => onChange('thornSize', v)}
              />
              <SliderRow
                label="Thorn Sharpness"
                value={params.thornSharpness}
                min={0.3}
                max={1.0}
                step={0.05}
                tooltip="Narrows the thorn base for a sleeker, sharper point."
                onChange={(v) => onChange('thornSharpness', v)}
              />
            </>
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
