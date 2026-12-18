export interface ReleaseEntry {
  version: string;
  date: string;
  title: string;
  features: string[];
  fixes: string[];
}

export const APP_VERSION = 'v1.5.1';

export const RELEASE_NOTES: ReleaseEntry[] = [
  {
    version: 'v1.5.1',
    date: '2026-12-18',
    title: 'Camera Auto-Fit Fix, Unified Scrollbars & New Vase Presets',
    features: [
      'Added 4 new classic vase presets: Modern Cylinder, Hourglass, Ginger Jar, and Trumpet Vase.',
      'Unified scrollbars across the entire app to match the thin amber Botanical Presets scrollbar style.',
    ],
    fixes: [
      'Fixed Flower and Stem designers loading overly zoomed in and aimed at the base when waiting for Web Worker geometry; camera now waits for non-empty bounds and centers at half the object height.',
    ],
  },
  {
    version: 'v1.5.0',
    date: '2026-12-17',
    title: 'Web Worker Geometry, 2D Print Plate Packing, Undo/Redo & Polish',
    features: [
      'Offloaded flower, stem, vase, and snap-pin generation to a background Web Worker with latest-wins cancellation and lazy per-view computation.',
      'Upgraded Print Plate (Z=0) layout to 2D shelf bin-packing with optional 90° part rotation and exact post-rotation bounding-box centering.',
      'Added bounded Undo/Redo history (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y), camera hotkeys (1–4), and clickable direct numeric input on all sliders.',
      'Added DEFLATE compression for multi-color .3MF exports and compact v2 share links, plus responsive tablet/mobile CSS layouts and modal focus trapping.',
      'Unified Three.js viewports with on-demand rendering, ViewportErrorBoundary, real boundary-edge watertight verification, and Vite chunk splitting.',
      'Migrated test suite to Vitest (43 tests across presets, bouquet solver, exporters, meshUtils, and storage) and added PR CI workflow.',
    ],
    fixes: [
      'Fixed ultra_high pin tessellation typo (960 -> 96 radial segments) and calibrated ultra_high mesh densities across all generators.',
      'Fixed BouquetViewport shadow camera frustum, shared material disposal leaks, and redundant build-plate texture rebuilds.',
      'Fixed App.tsx share-link customFlowers stale closure, toast timer race, and debounced localStorage auto-save.',
      'Fixed incomplete NaN coordinate checks, preserved internal-triangle flags during vase Smooth Remesh, and added complete XML escaping in .3MF exports.',
      'Updated page title, meta description, SVG favicon, and README mesh resolution docs.',
    ],
  },
  {
    version: 'v1.4.0',
    date: '2026-12-17',
    title: 'Mixed Bouquets, .3MF Multi-Color Export & Studio Polish',
    features: [
      'Added Mix & Match Flowers in Bouquet & Export so each of the 1–6 slots can use a different flower preset and PLA color.',
      'Added Save Flower to Library in the Flower Designer so custom-sculpted flowers can be saved, shared, and mixed into bouquets.',
      'Added multi-part, multi-color .3MF export (requires Bambu Studio 2.9.x or higher, PrusaSlicer, or OrcaSlicer).',
      'Added 3D Print Plate (Z=0) preview toggle alongside Iso/Side/Top/Base camera presets in Bouquet view.',
      'Added a 3D vertical Height Ruler and Build Plate Width/Length markings across all viewports.',
      'Added Printer Bed Size selector (180mm, 220mm, 256mm, 300mm) with Print Plate overflow warnings.',
      'Added automatic localStorage session persistence and a Share button for URL-encoded designs (opening directly in Bouquet view).',
      'Added a Release Notes / Changelog modal and plain-English ? tooltips across Stem, Vase, and Bouquet controls.',
      'Promoted Draw Custom Vase Shape to the top of Vase Designer and redesigned the Start Guided Flow CTA.',
    ],
    fixes: [
      'Bouquet view now renders an open shell when Spiral Vase Mode is active while keeping exported STL / .3MF files solid for slicing.',
      'Fixed Bouquet initial Iso camera framing and damping snap so the full object is visible on load.',
      'Extracted shared FormControls to keep slider, section, and tooltip behavior consistent across all designers.',
    ],
  },
  {
    version: 'v1.3.0',
    date: '2026-12-17',
    title: 'Gravity-Settled Bouquet Collision Solver',
    features: [
      'Enforced at least 60% stem immersion inside the vase across all bouquet arrangements.',
      'Added spiral-bundle tangential offsets and 12-angle stem self-spin optimization to tuck leaves away from vase walls.',
      'Added live Bouquet Fit warnings when a vase is too narrow for the requested flower count.',
    ],
    fixes: [
      'Prevented stems from crossing through the center axis or pushing leaves through the vase wall.',
    ],
  },
  {
    version: 'v1.2.0',
    date: '2026-12-17',
    title: 'Stem & Vase Designers, Snap-Fit Pin & Custom Vase Sketching',
    features: [
      'Added Studio Home Page and sequential Guided Flow (Flower → Stem → Vase → Bouquet).',
      'Added Stem Designer with auto-matched flower base collar, leaves, thorns, and Upright vs. Flat-on-Bed orientation.',
      'Added Vase Designer with Smooth, Spiral Ribs, Wavy, Voronoi, Draw Shape (with Pop Out modal), Smooth Remesh, and Spiral Vase Mode.',
      'Converted both flower and stem joints to female sockets paired with a separate flat-printable snap pin.',
      'Doubled Draft/Standard/High polygon counts and added Ultra High mesh resolution.',
    ],
    fixes: [
      'Fixed BouquetViewport container height, underside transparent build plate, stem top socket winding, and per-designer camera auto-fit.',
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026-12-16',
    title: 'Fibonacci Modes, Collision Deflection & New Flower Presets',
    features: [
      'Added Fib. Spiral and Fib. Layers phyllotaxis arrangement modes.',
      'Added toggleable Prevent Petal Clipping collision deflection.',
      'Added 8 new presets: Sunflower, Echinacea, Bachelor Button, Peony, Star Lily, Marigold, Lilac Spire, and Grape Hyacinth.',
      'Made Botanical Presets collapsible and added plain-English tooltips to Flower Designer.',
    ],
    fixes: [
      'Fixed max overhang compliance on receptacle smoothstep walls, chamfers, and petal cupping, and eliminated notched petal tips.',
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-12-15',
    title: 'Initial FloraCAD Flower Designer',
    features: [
      'Parametric 3D-printable flower head generator with live Printability HUD, Overhang Heatmap, and Binary STL export.',
    ],
    fixes: [],
  },
];
