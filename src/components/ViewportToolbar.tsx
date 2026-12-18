import React from 'react';
import { Box, Eye, Flame, Grid3x3, RefreshCw } from 'lucide-react';
import { PrinterBedSizeMm, StudioView } from '../types/studio';
import { CameraPreset, ViewMode } from './FlowerViewport';

export interface ViewportToolbarProps {
  activeView: StudioView;
  viewMode: ViewMode;
  showWireframe: boolean;
  showBuildPlate: boolean;
  bedSizeMm: PrinterBedSizeMm;
  autoRotate: boolean;
  onChangeViewMode: (mode: ViewMode) => void;
  onToggleWireframe: () => void;
  onToggleBuildPlate: () => void;
  onToggleAutoRotate: () => void;
  onRequestCamera: (preset: CameraPreset) => void;
}

export const ViewportToolbar: React.FC<ViewportToolbarProps> = ({
  activeView,
  viewMode,
  showWireframe,
  showBuildPlate,
  bedSizeMm,
  autoRotate,
  onChangeViewMode,
  onToggleWireframe,
  onToggleBuildPlate,
  onToggleAutoRotate,
  onRequestCamera,
}) => {
  return (
    <div className="viewport-toolbar">
      {activeView !== 'bouquet' && (
        <>
          <div className="toolbar-group">
            <button
              type="button"
              className={`tool-btn ${viewMode === 'shaded' ? 'active' : ''}`}
              onClick={() => onChangeViewMode('shaded')}
              title="PLA Filament Shaded View"
            >
              <Eye size={14} />
              <span>PLA</span>
            </button>
            <button
              type="button"
              className={`tool-btn ${viewMode === 'overhang' ? 'active warning' : ''}`}
              onClick={() => onChangeViewMode('overhang')}
              title="Inspect Overhang Angles"
            >
              <Flame size={14} />
              <span>Overhangs</span>
            </button>
          </div>
          <div className="toolbar-divider" />
        </>
      )}

      <div className="toolbar-group">
        {activeView !== 'bouquet' && (
          <button
            type="button"
            className={`tool-btn ${showWireframe ? 'active' : ''}`}
            onClick={onToggleWireframe}
            title="Toggle Mesh Wireframe"
          >
            <Grid3x3 size={14} />
          </button>
        )}
        <button
          type="button"
          className={`tool-btn ${showBuildPlate ? 'active' : ''}`}
          onClick={onToggleBuildPlate}
          title={`Toggle ${bedSizeMm}mm Build Plate`}
        >
          <Box size={14} />
        </button>
        <button
          type="button"
          className={`tool-btn ${autoRotate ? 'active' : ''}`}
          onClick={onToggleAutoRotate}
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
          onClick={() => onRequestCamera('iso')}
        >
          Iso
        </button>
        <button
          type="button"
          className="tool-btn cam-btn"
          onClick={() => onRequestCamera('front')}
        >
          Side
        </button>
        <button
          type="button"
          className="tool-btn cam-btn"
          onClick={() => onRequestCamera('top')}
        >
          Top
        </button>
        <button
          type="button"
          className="tool-btn cam-btn"
          onClick={() => onRequestCamera('bottom')}
        >
          Base
        </button>
      </div>
    </div>
  );
};
