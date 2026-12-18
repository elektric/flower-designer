import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Download,
  Flower2,
  Sprout,
  Cylinder,
  Layers,
  Package,
  Puzzle,
  Eye,
  Maximize,
  Sparkles,
} from 'lucide-react';
import {
  BouquetParams,
  BouquetSlotOverride,
  BouquetViewMode,
  CombinedExportMode,
  PrinterBedSizeMm,
} from '../types/studio';
import { FlowerPreset } from '../types/flower';
import { FILAMENT_SWATCHES, FLOWER_PRESETS } from '../presets/flowerPresets';
import { BOUQUET_PRESETS } from '../presets/bouquetPresets';
import { InfoTooltip, Section, SliderRow } from './FormControls';

interface BouquetControlPanelProps {
  bouquet: BouquetParams;
  activeBouquetPresetId: string | null;
  bouquetViewMode: BouquetViewMode;
  exportMode: CombinedExportMode;
  bedSizeMm: PrinterBedSizeMm;
  plateWidthMm: number;
  plateDepthMm: number;
  snapFitEnabled: boolean;
  activeFlowerColor: string;
  customFlowers: FlowerPreset[];
  spiralVaseMode: boolean;
  warnings: string[];
  onChangeBouquet: <K extends keyof BouquetParams>(key: K, value: BouquetParams[K]) => void;
  onSelectBouquetPreset: (presetId: string) => void;
  onChangeBouquetViewMode: (mode: BouquetViewMode) => void;
  onChangeExportMode: (mode: CombinedExportMode) => void;
  onChangeBedSize: (size: PrinterBedSizeMm) => void;
  onUpdateSlotOverride: (slotIndex: number, override: BouquetSlotOverride | null) => void;
  onExportPart: (part: 'flower' | 'stem' | 'vase' | 'pin') => void;
  onExportCombined: () => void;
  onExport3MF: () => void;
}

export const BouquetControlPanel: React.FC<BouquetControlPanelProps> = ({
  bouquet,
  activeBouquetPresetId,
  bouquetViewMode,
  exportMode,
  bedSizeMm,
  plateWidthMm,
  plateDepthMm,
  snapFitEnabled,
  activeFlowerColor,
  customFlowers,
  spiralVaseMode,
  warnings,
  onChangeBouquet,
  onSelectBouquetPreset,
  onChangeBouquetViewMode,
  onChangeExportMode,
  onChangeBedSize,
  onUpdateSlotOverride,
  onExportPart,
  onExportCombined,
  onExport3MF,
}) => {
  const [presetsOpen, setPresetsOpen] = useState(true);
  const bedSizes: { size: PrinterBedSizeMm; label: string }[] = [
    { size: 180, label: '180mm' },
    { size: 220, label: '220mm' },
    { size: 256, label: '256mm' },
    { size: 300, label: '300mm' },
  ];

  const plateOverflowsBed = plateWidthMm > bedSizeMm || plateDepthMm > bedSizeMm;
  const slots = bouquet.slotOverrides ?? [];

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
            <span>Premade Bouquets</span>
          </div>
          <span className="section-badge">
            {BOUQUET_PRESETS.find((p) => p.id === activeBouquetPresetId)?.name ?? 'Custom'}
          </span>
        </button>
        {presetsOpen && (
          <div className="presets-grid" style={{ marginBottom: 10 }}>
            {BOUQUET_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`preset-chip ${activeBouquetPresetId === preset.id ? 'active' : ''}`}
                onClick={() => onSelectBouquetPreset(preset.id)}
                title={preset.tagline}
              >
                <span
                  className="preset-dot"
                  style={{ backgroundColor: preset.accentColor }}
                />
                <span>{preset.name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="param-row" style={{ marginBottom: 0 }}>
          <div className="param-header">
            <span className="param-label">
              <Eye size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              3D Preview Mode
              <InfoTooltip text="Switch between the assembled bouquet in your vase and the flat Z=0 print plate layout (including snap pins)." />
            </span>
          </div>
          <div className="segmented-group">
            <button
              type="button"
              className={`seg-btn ${bouquetViewMode === 'assembled' ? 'active' : ''}`}
              onClick={() => onChangeBouquetViewMode('assembled')}
            >
              Assembled Vase
            </button>
            <button
              type="button"
              className={`seg-btn ${bouquetViewMode === 'print_plate' ? 'active' : ''}`}
              onClick={() => onChangeBouquetViewMode('print_plate')}
            >
              Print Plate (Z=0)
            </button>
          </div>
        </div>
      </div>

      <div className="controls-scroll">
        <Section title="Arrangement & Fit" icon={<Layers size={14} />} defaultOpen={true}>
          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Flowers in Vase
                <InfoTooltip text="How many flowers and stems to arrange in your vase (1 to 6)." />
              </span>
              <span className="param-value">{bouquet.flowerCount}</span>
            </div>
            <div className="segmented-group">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`seg-btn ${bouquet.flowerCount === n ? 'active' : ''}`}
                  onClick={() => onChangeBouquet('flowerCount', n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <SliderRow
            label="Bouquet Spread"
            value={bouquet.spread}
            min={0.2}
            max={1.0}
            step={0.05}
            tooltip="How wide the outer flowers fan outward from the vase neck."
            onChange={(v) => onChangeBouquet('spread', v)}
          />
          <SliderRow
            label="Height Variation"
            value={bouquet.heightVariation}
            min={0}
            max={1.0}
            step={0.05}
            tooltip="Staggers flower heights between center and outer stems for a natural florist dome."
            onChange={(v) => onChangeBouquet('heightVariation', v)}
          />

          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                <Maximize size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Printer Bed Size
                <InfoTooltip text="Resizes the 3D build plate and checks whether your combined Print Plate fits in one print job." />
              </span>
              <span className="param-value">
                {bedSizeMm}×{bedSizeMm} mm
              </span>
            </div>
            <div className="segmented-group">
              {bedSizes.map((b) => (
                <button
                  key={b.size}
                  type="button"
                  className={`seg-btn ${bedSizeMm === b.size ? 'active' : ''}`}
                  onClick={() => onChangeBedSize(b.size)}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {(warnings.length > 0 || plateOverflowsBed || spiralVaseMode) && (
            <div className="hud-warnings" style={{ marginTop: 8 }}>
              {spiralVaseMode && (
                <div className="hud-info-item">
                  <span>
                    <strong>Spiral Vase Mode:</strong> Bouquet preview shows an open shell so stems are visible inside, while exported STL / .3MF files remain solid for your slicer&apos;s Vase Mode.
                  </span>
                </div>
              )}
              {warnings.map((w, idx) => (
                <div key={idx} className="hud-warning-item">
                  <AlertTriangle size={13} />
                  <span>{w}</span>
                </div>
              ))}
              {plateOverflowsBed && (
                <div className="hud-warning-item">
                  <AlertTriangle size={13} />
                  <span>
                    Print Plate ({plateWidthMm} × {plateDepthMm} mm) exceeds your {bedSizeMm}×
                    {bedSizeMm} mm bed. Export parts separately or choose a larger printer bed.
                  </span>
                </div>
              )}
            </div>
          )}
        </Section>

        <Section
          title="Mix & Match Flowers"
          icon={<Sparkles size={14} />}
          badge={`${bouquet.flowerCount} slots`}
          defaultOpen={false}
        >
          <div className="param-hint" style={{ marginTop: 0, marginBottom: 8 }}>
            Customize each flower slot&apos;s preset and PLA filament color, or leave on Active Design.
          </div>
          {Array.from({ length: bouquet.flowerCount }, (_, idx) => {
            const ov = slots[idx] ?? null;
            const currentPreset = ov?.presetId ?? 'active';
            const currentColor = ov?.filamentColor ?? activeFlowerColor;
            return (
              <div key={idx} className="slot-override-row">
                <span className="slot-label">#{idx + 1}</span>
                <select
                  className="slot-select"
                  value={currentPreset}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'active' && currentColor === activeFlowerColor) {
                      onUpdateSlotOverride(idx, null);
                    } else {
                      const presetObj = [...FLOWER_PRESETS, ...customFlowers].find((p) => p.id === val);
                      onUpdateSlotOverride(idx, {
                        presetId: val,
                        filamentColor: presetObj ? presetObj.params.filamentColor : currentColor,
                      });
                    }
                  }}
                >
                  <option value="active">Active Flower Design</option>
                  {customFlowers.length > 0 && (
                    <optgroup label="My Saved Flowers">
                      {customFlowers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Built-In Presets">
                    {FLOWER_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
                <select
                  className="slot-color-select"
                  value={currentColor}
                  style={{ borderLeft: `8px solid ${currentColor}` }}
                  onChange={(e) =>
                    onUpdateSlotOverride(idx, {
                      presetId: currentPreset,
                      filamentColor: e.target.value,
                    })
                  }
                >
                  {FILAMENT_SWATCHES.map((sw) => (
                    <option key={sw.hex} value={sw.hex}>
                      {sw.name}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </Section>

        <Section title="Export 3D Print Files" icon={<Package size={14} />} defaultOpen={true}>
          <div className="param-row">
            <div className="param-header">
              <span className="param-label">
                Combined Layout
                <InfoTooltip text="Print Plate (Z=0) lays all parts flat for slicing; Assembled 3D exports the bouquet standing inside the vase." />
              </span>
            </div>
            <div className="segmented-group">
              <button
                type="button"
                className={`seg-btn ${exportMode === 'print_plate' ? 'active' : ''}`}
                onClick={() => onChangeExportMode('print_plate')}
              >
                Print Plate (Z=0)
              </button>
              <button
                type="button"
                className={`seg-btn ${exportMode === 'assembled' ? 'active' : ''}`}
                onClick={() => onChangeExportMode('assembled')}
              >
                Assembled 3D
              </button>
            </div>

            <button
              type="button"
              className="btn-primary export-full-btn"
              onClick={onExport3MF}
            >
              <Download size={15} />
              <span>Export Multi-Color .3MF</span>
            </button>
            <div className="param-hint">
              Requires Bambu Studio 2.9.x+ (or PrusaSlicer / OrcaSlicer) — keeps every part separate and colored.
            </div>

            <button
              type="button"
              className="btn-secondary export-full-btn"
              onClick={onExportCombined}
            >
              <Download size={15} />
              <span>Export Combined Binary STL</span>
            </button>
          </div>

          <div className="param-row" style={{ marginTop: 12 }}>
            <div className="param-header">
              <span className="param-label">
                Export Individual STLs
                <InfoTooltip text="Download each part separately if you want to print flowers, stems, pins, and the vase in different batches or filaments." />
              </span>
            </div>
            <div className="export-parts-col">
              <button
                type="button"
                className="btn-secondary export-part-btn"
                onClick={() => onExportPart('flower')}
              >
                <Flower2 size={14} />
                <span>Export Flower STL</span>
              </button>
              <button
                type="button"
                className="btn-secondary export-part-btn"
                onClick={() => onExportPart('stem')}
              >
                <Sprout size={14} />
                <span>Export Stem STL</span>
              </button>
              <button
                type="button"
                className="btn-secondary export-part-btn"
                onClick={() => onExportPart('vase')}
              >
                <Cylinder size={14} />
                <span>Export Vase STL</span>
              </button>
              {snapFitEnabled && (
                <button
                  type="button"
                  className="btn-secondary export-part-btn"
                  onClick={() => onExportPart('pin')}
                >
                  <Puzzle size={14} />
                  <span>Export Snap Pin STL</span>
                </button>
              )}
            </div>
          </div>
        </Section>
      </div>
    </aside>
  );
};
