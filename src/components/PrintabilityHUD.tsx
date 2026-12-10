import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Box,
  Layers,
  Scale,
  Compass,
  Shield,
} from 'lucide-react';
import { PrintabilityReport } from '../types/flower';

interface PrintabilityHUDProps {
  report: PrintabilityReport;
  maxOverhangLimit: number;
  nozzleDiameter: number;
  viewMode: 'shaded' | 'overhang';
}

export const PrintabilityHUD: React.FC<PrintabilityHUDProps> = ({
  report,
  maxOverhangLimit,
  nozzleDiameter,
  viewMode,
}) => {
  const statusConfig =
    report.overallStatus === 'ready'
      ? {
          label: 'Support-Free Ready',
          className: 'status-ready',
          icon: <CheckCircle2 size={14} />,
        }
      : report.overallStatus === 'caution'
        ? {
            label: 'Printable (Check Notes)',
            className: 'status-caution',
            icon: <AlertTriangle size={14} />,
          }
        : {
            label: 'Needs Supports',
            className: 'status-danger',
            icon: <XCircle size={14} />,
          };

  return (
    <div className="print-hud">
      <div className="hud-top-row">
        <div className={`status-pill ${statusConfig.className}`}>
          {statusConfig.icon}
          <span>{statusConfig.label}</span>
        </div>
        <div className={`manifold-pill ${report.isWatertight ? 'ok' : 'bad'}`}>
          <Shield size={12} />
          <span>{report.isWatertight ? 'Watertight Solid' : 'Check Mesh'}</span>
        </div>
      </div>

      <div className="hud-metrics-grid">
        <div className="hud-metric">
          <div className="hud-metric-label">
            <Box size={11} /> Dimensions
          </div>
          <div className="hud-metric-val">
            {report.widthMm} × {report.depthMm} × {report.heightMm} <small>mm</small>
          </div>
        </div>

        <div className="hud-metric">
          <div className="hud-metric-label">
            <Compass size={11} /> Max Overhang
          </div>
          <div
            className={`hud-metric-val ${
              report.maxOverhangDeg > maxOverhangLimit + 1.5 ? 'text-danger' : 'text-ok'
            }`}
          >
            {report.maxOverhangDeg}° <small>/ {maxOverhangLimit}°</small>
          </div>
        </div>

        <div className="hud-metric">
          <div className="hud-metric-label">
            <Layers size={11} /> Min Wall
          </div>
          <div className="hud-metric-val">
            {report.minPetalThicknessMm} <small>mm ({(report.minPetalThicknessMm / nozzleDiameter).toFixed(1)}×)</small>
          </div>
        </div>

        <div className="hud-metric">
          <div className="hud-metric-label">
            <Scale size={11} /> Est. PLA
          </div>
          <div className="hud-metric-val">
            ~{report.estimatedPlAGrams} <small>g · {report.triangleCount.toLocaleString()} tris</small>
          </div>
        </div>
      </div>

      {viewMode === 'overhang' && (
        <div className="heatmap-legend">
          <span className="legend-item">
            <i className="dot bed" /> Flat Bed (Z=0)
          </span>
          <span className="legend-item">
            <i className="dot safe" /> Safe
          </span>
          <span className="legend-item">
            <i className="dot warn" /> Near Limit
          </span>
          <span className="legend-item">
            <i className="dot danger" /> &gt;{maxOverhangLimit}° Overhang
          </span>
        </div>
      )}

      {report.warnings.length > 0 && (
        <div className="hud-warnings">
          {report.warnings.map((w, idx) => (
            <div key={idx} className="hud-warning-item">
              <AlertTriangle size={12} />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
