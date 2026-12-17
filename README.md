# FloraCAD — Parametric 3D-Printable Flower, Stem & Vase Studio

FloraCAD is an interactive, browser-based parametric CAD studio for designing **3D-printable flowers, stems, vases, and full bouquets**. Built with React, TypeScript, and Three.js, it lets you sculpt each component in real time while automatically tracking FDM printability constraints—such as overhang angles, minimum wall thickness, and bed contact area—and exporting ready-to-slice **Binary STL** files individually or as a single combined plate.

![FloraCAD Studio — Bouquet Preview](docs/screenshots/bouquet-preview.png)

## Screenshots

| Studio Home Page | Stem Designer (Leaves, Thorns & Snap Socket) |
| --- | --- |
| ![FloraCAD Home Page](docs/screenshots/home-page.png) | ![Stem Designer](docs/screenshots/stem-designer.png) |

| Vase Designer (Sculpted & Spiral Ribs) | Overhang Inspection Heatmap |
| --- | --- |
| ![Vase Designer](docs/screenshots/vase-designer.png) | ![Overhang Inspection Mode](docs/screenshots/overhang-inspection.png) |

## Features

- **Home Page & Guided Flow**
  - Launch directly into **Flower Designer**, **Stem Designer**, **Vase Designer**, or **Bouquet & Export**, or start the **Guided Flow** (`Flower → Stem → Vase → Bouquet`) with session state shared across every step.
- **Flower Designer**
  - Configure layer count, petals per layer, radial taper, inner/outer opening angles, and vertical spacing.
  - Choose between **Golden Angle (137.5°)**, **Alternating**, and **Spiral** petal arrangements.
  - Fine-tune petal length, width, thickness, tip taper, belly position, tip sharpness, cupping, curl, and organic edge waves.
  - Select center core styles: **Fibonacci Seeds**, **Spiral Bud**, **Dome**, or **Minimal**.
  - Toggle **Snap-Fit Base Socket** (with configurable clearance) to carve a support-free conical socket into the flower's bottom.
  - Start from 6 curated presets (*Lotus Bloom*, *Spiral Rose*, *Geometric Dahlia*, *Sculptural Tulip*, *Ceramic Camellia*, *Sunburst Daisy*) or use **Randomize**.
- **Stem Designer**
  - Auto-matches the top collar diameter to your current flower's base (`Match Flower Base`), with a matching **female snap-fit socket** on top.
  - Customize length, shaft diameter, organic curve, **leaves** (count, arrangement, dimensions, angle, curl), and **thorns** (count, size, sharpness).
  - Switch between **Upright** and **Flat on Bed** print orientations.
  - Includes 4 stem presets (*Thorny Rose Stem*, *Smooth Tulip Stem*, *Sturdy Stalk*, *Clean Minimal Stem*).
- **Vase Designer**
  - Sculpt vase height, base, belly, neck, rim flare, and wall thickness.
  - Toggle **Spiral Vase Mode** (solid outer shell for slicer *Spiralize Outer Contour*) vs. watertight thick-walled hollow vessels.
  - Choose from 5 surface styles: **Smooth**, **Spiral Ribs**, **Wavy**, **Voronoi**, and **Draw Shape** (interactive freehand closed-loop sketch pad with a **Pop Out** 420×420 canvas and quick-starter shapes).
  - Enable **Smooth Remesh** (1-to-4 subdivision + Taubin smoothing) to soften sharp edges and facets.
  - Includes 5 vase presets (*Twisted Fluted*, *Classic Amphora*, *Organic Ripple*, *Voronoi Cellular*, *Spiral Bud Vase*).
- **Separate Printable Snap Pin**
  - Generates a double-ended split-prong snap pin laid flat on `Z = 0` so PLA layer lines run lengthwise for strength and flexibility.
- **Bouquet Preview (1–6 Flowers) & Multi-Part STL Export**
  - Preview **1 to 6** of your designed flowers & stems arranged inside your vase with spread and height-variation controls.
  - Export **Flower**, **Stem**, **Vase**, or **Snap Pin** STLs individually, or export a single combined STL in **Print Plate (Z=0)** or **Assembled 3D** layout.
- **FDM Printability Intelligence & Viewport**
  - Configure nozzle diameter (`0.2`–`0.8 mm`), elephant's-foot chamfer, **Support-Free Overhang Lock**, and mesh resolution (**Draft**, **Standard**, **High**, and **Ultra High**).
  - Live **Printability HUD** reports dimensions, triangle count, max overhang angle, wall safety, base contact area, volume, and estimated PLA weight.
  - Build plate automatically turns transparent when viewing from underneath (`Base` camera preset or orbiting below `Z = 0`).

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v24 or newer recommended)
- npm (included with Node.js)

### Run Locally

1. **Clone the repository**

   ```bash
   git clone git@github.com:elektric/flower-designer.git
   cd flower-designer
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Start the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:5173](http://localhost:5173) in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server with hot module replacement |
| `npm run build` | Type-check with TypeScript and build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run geometry, viewport, and bouquet composition regression tests |

## Tech Stack

- **UI:** React 19, TypeScript, Lucide Icons
- **3D Rendering & Geometry:** Three.js (procedural `BufferGeometry` generation + Binary STL serialization)
- **Build Tool:** Vite

## Project Structure

```text
src/
├── components/
│   ├── BouquetControlPanel.tsx # Bouquet count/spread & individual/combined STL export
│   ├── BouquetViewport.tsx     # Multi-part 3D bouquet scene
│   ├── ControlPanel.tsx        # Flower preset selector and parametric sliders
│   ├── FlowerViewport.tsx      # Single-part 3D scene, build plate, camera controls
│   ├── HomePage.tsx            # Studio landing page & guided flow launcher
│   ├── PrintabilityHUD.tsx     # Live printability metrics and warnings
│   ├── StemControlPanel.tsx    # Stem, leaf, thorn & print orientation controls
│   ├── VaseControlPanel.tsx    # Vase silhouette, texture & remesh controls
│   └── VaseSketchPad.tsx       # Inline & pop-out closed-loop drawing pad
├── geometry/
│   ├── bouquetComposer.ts      # 1–6 flower placement & Print Plate / Assembled merger
│   ├── flowerGenerator.ts      # Procedural flower mesh & snap-socket generator
│   ├── meshUtils.ts            # Shared MeshBuilder & printability analyzer
│   ├── pinGenerator.ts         # Separate flat-printable split-prong snap pin
│   ├── stemGenerator.ts        # Procedural stem, leaves, thorns & female socket
│   ├── stlExporter.ts          # Z-up millimeter Binary STL serializer & downloader
│   └── vaseGenerator.ts        # Procedural vase, Voronoi, Draw Shape & Taubin remesh
├── presets/
│   ├── flowerPresets.ts        # Curated flower presets and filament swatches
│   ├── stemPresets.ts          # Curated stem presets
│   └── vasePresets.ts          # Curated vase presets
├── types/
│   ├── flower.ts               # Flower & printability interfaces
│   ├── stem.ts                 # Stem parameters & presets
│   ├── studio.ts               # Studio navigation, bouquet & export types
│   └── vase.ts                 # Vase parameters & presets
└── App.tsx                     # Shared studio state, guided flow & workspace
```
