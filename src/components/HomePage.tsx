import React from 'react';
import {
  Flower2,
  Sprout,
  Cylinder,
  Sparkles,
  ArrowRight,
  Layers,
  Download,
  Puzzle,
} from 'lucide-react';
import { StudioView } from '../types/studio';

interface HomePageProps {
  onSelectView: (view: StudioView, guidedFlow?: boolean) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onSelectView }) => {
  return (
    <div className="home-page">
      <div className="home-hero">
        <div className="home-badge">
          <Sparkles size={13} />
          <span>3D Printable Botanical Studio</span>
        </div>
        <h1 className="home-title">Design &amp; 3D Print Custom Flowers, Stems &amp; Vases</h1>
        <p className="home-subtitle">
          Parametric CAD in your browser. Design a bloom, match a thorny or leafy snap-fit stem to
          its base, sculpt a vase, and export individual parts or a single print-ready plate.
        </p>

        <div className="home-cta-row">
          <button
            type="button"
            className="btn-primary home-flow-btn"
            onClick={() => onSelectView('flower', true)}
          >
            <Layers size={16} />
            <span className="home-flow-label">Start Guided Flow</span>
            <span className="home-flow-steps">Flower · Stem · Vase · Bouquet</span>
          </button>
        </div>

        <div className="home-feature-pills">
          <span>
            <Puzzle size={13} /> Snap-Together Joints
          </span>
          <span>
            <Download size={13} /> Individual or Combined STL
          </span>
          <span>
            <Sparkles size={13} /> 1–6 Flower Bouquet Preview
          </span>
        </div>
      </div>

      <div className="home-cards-grid">
        <button
          type="button"
          className="home-card"
          onClick={() => onSelectView('flower', false)}
        >
          <div className="home-card-icon flower">
            <Flower2 size={22} />
          </div>
          <div className="home-card-title">Flower Designer</div>
          <p className="home-card-desc">
            Sculpt layered petals, seed domes, spiral buds, and optional snap-fit base sockets.
          </p>
          <span className="home-card-link">
            Open Designer <ArrowRight size={13} />
          </span>
        </button>

        <button
          type="button"
          className="home-card"
          onClick={() => onSelectView('stem', false)}
        >
          <div className="home-card-icon stem">
            <Sprout size={22} />
          </div>
          <div className="home-card-title">Stem Designer</div>
          <p className="home-card-desc">
            Auto-matches your flower&apos;s base with parametric curves, leaves, thorns, and flat/upright print modes.
          </p>
          <span className="home-card-link">
            Open Designer <ArrowRight size={13} />
          </span>
        </button>

        <button
          type="button"
          className="home-card"
          onClick={() => onSelectView('vase', false)}
        >
          <div className="home-card-icon vase">
            <Cylinder size={22} />
          </div>
          <div className="home-card-title">Vase Designer</div>
          <p className="home-card-desc">
            Create smooth, spiral-ribbed, wavy, or Voronoi vases with hollow walls or Spiralize Vase Mode.
          </p>
          <span className="home-card-link">
            Open Designer <ArrowRight size={13} />
          </span>
        </button>

        <button
          type="button"
          className="home-card"
          onClick={() => onSelectView('bouquet', false)}
        >
          <div className="home-card-icon bouquet">
            <Sparkles size={22} />
          </div>
          <div className="home-card-title">Bouquet &amp; Export</div>
          <p className="home-card-desc">
            Preview 1 to 6 flowers arranged in your vase and export individual STLs or a combined plate.
          </p>
          <span className="home-card-link">
            Open Preview <ArrowRight size={13} />
          </span>
        </button>
      </div>
    </div>
  );
};
