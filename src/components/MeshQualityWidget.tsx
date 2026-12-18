import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Sparkles, SlidersHorizontal } from 'lucide-react';
import { MeshResolution } from '../types/flower';
import { InfoTooltip, SliderRow } from './FormControls';

interface MeshQualityWidgetProps {
  resolution: MeshResolution;
  onChangeResolution: (res: MeshResolution) => void;
  showSmoothRemesh?: boolean;
  smoothRemesh?: boolean;
  smoothPasses?: number;
  onChangeSmoothRemesh?: (enabled: boolean) => void;
  onChangeSmoothPasses?: (passes: number) => void;
}

export const MeshQualityWidget: React.FC<MeshQualityWidgetProps> = ({
  resolution,
  onChangeResolution,
  showSmoothRemesh = false,
  smoothRemesh = false,
  smoothPasses = 2,
  onChangeSmoothRemesh,
  onChangeSmoothPasses,
}) => {
  const [open, setOpen] = useState(true);
  const resolutions: { value: MeshResolution; label: string }[] = [
    { value: 'standard', label: 'Standard' },
    { value: 'high', label: 'High' },
    { value: 'ultra_high', label: 'Ultra' },
  ];

  const isStandard = resolution === 'standard';

  return (
    <div className="mesh-quality-hud">
      <button
        type="button"
        className="mesh-quality-header"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <div className="section-toggle-left">
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <SlidersHorizontal size={12} />
          <span>Mesh Resolution</span>
        </div>
        <span className="section-badge">
          {resolutions.find((r) => r.value === resolution)?.label ?? 'Standard'}
        </span>
      </button>

      {open && (
        <div className="mesh-quality-body">
          <div className="segmented-group">
            {resolutions.map((r) => (
              <button
                key={r.value}
                type="button"
                className={`seg-btn ${resolution === r.value ? 'active' : ''}`}
                onClick={() => onChangeResolution(r.value)}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="mesh-quality-hint">
            Design on <strong>Standard</strong> for fast performance; remesh higher quality for final export.
          </div>

          {isStandard && (
            <button
              type="button"
              className="btn-secondary mesh-remesh-high-btn"
              onClick={() => onChangeResolution('high')}
              title="Switch to High resolution for final export"
            >
              <Sparkles size={12} />
              <span>Remesh High Quality</span>
            </button>
          )}

          {showSmoothRemesh && onChangeSmoothRemesh && (
            <div className="mesh-smooth-block">
              <div className="constraint-toggle-card" style={{ marginBottom: 0 }}>
                <div className="constraint-toggle-info">
                  <div className="constraint-toggle-title">
                    <span>Smooth Remesh</span>
                    <InfoTooltip text="Subdivides and Taubin-smooths the 3D mesh without shrinking it, softening sharp corners on drawn shapes or Voronoi cells." />
                  </div>
                  <p className="constraint-toggle-desc">
                    Subdivides &amp; smooths sharp edges and facets.
                  </p>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={smoothRemesh}
                    onChange={(e) => onChangeSmoothRemesh(e.target.checked)}
                  />
                  <span className="switch-track" />
                </label>
              </div>

              {smoothRemesh && onChangeSmoothPasses && (
                <div style={{ marginTop: 8 }}>
                  <SliderRow
                    label="Smoothing Passes"
                    value={smoothPasses}
                    min={1}
                    max={5}
                    step={1}
                    tooltip="More passes produce softer, rounder transitions."
                    onChange={onChangeSmoothPasses}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
