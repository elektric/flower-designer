import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Cylinder,
  Download,
  Flower2,
  History,
  Home,
  Redo2,
  RotateCcw,
  Share2,
  Shuffle,
  Sparkles,
  Sprout,
  Undo2,
} from 'lucide-react';
import { APP_VERSION } from '../data/changelog';
import { StudioView } from '../types/studio';

export interface StudioHeaderProps {
  activeView: StudioView;
  guidedFlow: boolean;
  canUndo: boolean;
  canRedo: boolean;
  prevView: StudioView | null;
  nextView: StudioView | null;
  onSelectView: (view: StudioView, startGuided?: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenReleaseNotes: () => void;
  onCopyShareLink: () => void;
  onRandomizeActive: () => void;
  onReset: () => void;
  onExportPart: (part: 'flower' | 'stem' | 'vase') => void;
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  activeView,
  guidedFlow,
  canUndo,
  canRedo,
  prevView,
  nextView,
  onSelectView,
  onUndo,
  onRedo,
  onOpenReleaseNotes,
  onCopyShareLink,
  onRandomizeActive,
  onReset,
  onExportPart,
}) => {
  return (
    <header className="top-bar">
      <button
        type="button"
        className="brand"
        onClick={() => onSelectView('home', false)}
      >
        <div className="brand-icon">
          <Flower2 size={18} />
        </div>
        <div className="brand-text">
          <h1>FloraCAD</h1>
          <span className="brand-sub">3D-Printable Flower, Stem &amp; Vase Studio</span>
        </div>
      </button>

      <nav className="studio-nav" aria-label="Studio Navigation">
        <button
          type="button"
          className={`nav-tab ${activeView === 'home' ? 'active' : ''}`}
          onClick={() => onSelectView('home', false)}
        >
          <Home size={13} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${activeView === 'flower' ? 'active' : ''}`}
          onClick={() => onSelectView('flower', guidedFlow)}
        >
          <Flower2 size={13} />
          <span>{guidedFlow ? '1. Flower' : 'Flower'}</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${activeView === 'stem' ? 'active' : ''}`}
          onClick={() => onSelectView('stem', guidedFlow)}
        >
          <Sprout size={13} />
          <span>{guidedFlow ? '2. Stem' : 'Stem'}</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${activeView === 'vase' ? 'active' : ''}`}
          onClick={() => onSelectView('vase', guidedFlow)}
        >
          <Cylinder size={13} />
          <span>{guidedFlow ? '3. Vase' : 'Vase'}</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${activeView === 'bouquet' ? 'active' : ''}`}
          onClick={() => onSelectView('bouquet', guidedFlow)}
        >
          <Sparkles size={13} />
          <span>{guidedFlow ? '4. Bouquet' : 'Bouquet'}</span>
        </button>
      </nav>

      <div className="top-actions">
        {activeView !== 'home' && (
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
            >
              <Redo2 size={14} />
            </button>
          </>
        )}
        <button
          type="button"
          className="btn-secondary"
          onClick={onOpenReleaseNotes}
          title="View version history & release notes"
        >
          <History size={14} />
          <span>{APP_VERSION}</span>
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={onCopyShareLink}
          title="Copy shareable link with your current Flower, Stem, Vase & Bouquet design"
        >
          <Share2 size={14} />
          <span>Share</span>
        </button>
        {guidedFlow && prevView && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onSelectView(prevView, true)}
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
        )}
        {guidedFlow && nextView && (
          <button
            type="button"
            className="btn-primary"
            onClick={() => onSelectView(nextView, true)}
          >
            <span>Next: {nextView.charAt(0).toUpperCase() + nextView.slice(1)}</span>
            <ArrowRight size={14} />
          </button>
        )}
        {(activeView === 'flower' || activeView === 'stem' || activeView === 'vase') && (
          <button
            type="button"
            className="btn-secondary"
            onClick={onRandomizeActive}
            title={`Generate a random 3D-printable ${activeView}`}
          >
            <Shuffle size={14} />
            <span>Randomize</span>
          </button>
        )}
        {(activeView === 'flower' || activeView === 'stem' || activeView === 'vase') && (
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={onReset}
              title="Reset parameters"
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => onExportPart(activeView)}
              data-testid="export-stl-btn"
            >
              <Download size={15} />
              <span>Export {activeView.charAt(0).toUpperCase() + activeView.slice(1)} STL</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};
