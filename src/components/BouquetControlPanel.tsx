import React from 'react';
import { AlertTriangle, Download, Flower2, Sprout, Cylinder, Layers, Package, Puzzle } from 'lucide-react';
import { BouquetParams, CombinedExportMode } from '../types/studio';

interface BouquetControlPanelProps {
  bouquet: BouquetParams;
  exportMode: CombinedExportMode;
  snapFitEnabled: boolean;
  warnings: string[];
  onChangeBouquet: <K extends keyof BouquetParams>(key: K, value: BouquetParams[K]) => void;
  onChangeExportMode: (mode: CombinedExportMode) => void;
  onExportPart: (part: 'flower' | 'stem' | 'vase' | 'pin') => void;
  onExportCombined: () => void;
}

export const BouquetControlPanel: React.FC<BouquetControlPanelProps> = ({
  bouquet,
  exportMode,
  snapFitEnabled,
  warnings,
  onChangeBouquet,
  onChangeExportMode,
  onExportPart,
  onExportCombined,
}) => {
  return (
    <aside className="control-panel">
      <div className="presets-block">
        <div className="presets-header">
          <Layers size={13} />
          <span>Bouquet Arrangement</span>
        </div>
        <p className="param-hint" style={{ marginTop: 0 }}>
          Preview how 1 to 6 of your designed flowers &amp; stems sit inside your vase.
        </p>
      </div>

      <div className="controls-scroll">
        <div className="control-section">
          <div className="section-body">
            <div className="param-row">
              <div className="param-header">
                <span className="param-label">Flowers in Vase</span>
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

            <div className="param-row">
              <div className="param-header">
                <span className="param-label">Bouquet Spread</span>
                <span className="param-value">{Math.round(bouquet.spread * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.0}
                step={0.05}
                value={bouquet.spread}
                onChange={(e) => onChangeBouquet('spread', parseFloat(e.target.value))}
                className="param-slider"
              />
            </div>

            <div className="param-row">
              <div className="param-header">
                <span className="param-label">Height Variation</span>
                <span className="param-value">{Math.round(bouquet.heightVariation * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.0}
                step={0.05}
                value={bouquet.heightVariation}
                onChange={(e) => onChangeBouquet('heightVariation', parseFloat(e.target.value))}
                className="param-slider"
              />
            </div>

            {warnings.length > 0 && (
              <div className="hud-warnings" style={{ marginTop: 10 }}>
                {warnings.map((w, idx) => (
                  <div key={idx} className="hud-warning-item">
                    <AlertTriangle size={13} />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="control-section">
          <div className="section-body">
            <div className="param-row">
              <div className="param-header">
                <span className="param-label">
                  <Package size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  Combined Single-File STL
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
              <div className="param-hint">
                {exportMode === 'print_plate'
                  ? `Lays out the vase, ${bouquet.flowerCount} flower(s), ${bouquet.flowerCount} stem(s)${snapFitEnabled ? `, and ${bouquet.flowerCount} snap pin(s)` : ''} flat on Z=0 for one print job.`
                  : 'Exports the assembled vase, stems, and flowers together in 3D space.'}
              </div>
              <button
                type="button"
                className="btn-primary export-full-btn"
                onClick={onExportCombined}
              >
                <Download size={15} />
                <span>Export Combined STL</span>
              </button>
            </div>

            <div className="param-row" style={{ marginTop: 14 }}>
              <div className="param-header">
                <span className="param-label">Export Separate STL Parts</span>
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
          </div>
        </div>
      </div>
    </aside>
  );
};
