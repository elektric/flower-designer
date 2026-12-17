# FloraCAD — Parametric 3D-Printable Flower, Stem & Vase Studio

FloraCAD is an interactive, browser-based parametric CAD studio for designing **3D-printable flowers, stems, vases, and full bouquets**. Built with React, TypeScript, and Three.js, it lets you sculpt each component in real time while automatically tracking FDM printability constraints—such as overhang angles, minimum wall thickness, and bed fit—and exporting ready-to-slice **Multi-Color `.3MF`** and **Binary STL** files.

![FloraCAD Studio — Bouquet Preview](docs/screenshots/bouquet-preview.png)

## Workflow Screenshots

| 1. Studio Home Page & Guided Flow | 2. Flower Designer |
| --- | --- |
| ![FloraCAD Home Page](docs/screenshots/home-page.png) | ![Flower Designer](docs/screenshots/flower-designer.png) |

| 3. Stem Designer (Leaves, Thorns & Female Socket) | 4. Vase Designer (Custom Sketch & Textures) |
| --- | --- |
| ![Stem Designer](docs/screenshots/stem-designer.png) | ![Vase Designer](docs/screenshots/vase-designer.png) |

| 5. Bouquet Preview (1–6 Mixed Flowers) | 6. Print Plate (Z=0) Preview & Export |
| --- | --- |
| ![Bouquet Preview](docs/screenshots/bouquet-preview.png) | ![Print Plate Preview](docs/screenshots/print-plate.png) |

## Features

- **Home Page, Guided Flow & Release Notes**
  - Launch directly into **Flower Designer**, **Stem Designer**, **Vase Designer**, or **Bouquet & Export**, or start the **Guided Flow** (`Flower → Stem → Vase → Bouquet`) with session state shared across every step.
  - Auto-saves your active design to `localStorage`, supports **Share** links (`?share=` opening directly in Bouquet view), and includes an in-app **Release Notes** modal (`v1.4.0`).
- **Flower Designer**
  - Configure layer count, petals per layer, radial taper, inner/outer opening angles, and vertical spacing.
  - Choose from **Golden 137.5°**, **Fib. Spiral**, **Fib. Layers**, **Alternating**, and **Spiral** petal arrangements, with toggleable **Prevent Petal Clipping**.
  - Fine-tune petal length, width, thickness, tip taper, belly position, tip sharpness, cupping, curl, and organic edge waves.
  - Select center core styles: **Seed Dome**, **Smooth**, **Spiral Bud**, or **Minimal**, plus **Snap-Fit Base Socket**.
  - Includes **14 built-in presets** (*Lotus Bloom*, *Spiral Rose*, *Geometric Dahlia*, *Sculptural Tulip*, *Ceramic Camellia*, *Sunburst Daisy*, *Sunflower*, *Echinacea*, *Bachelor Button*, *Peony*, *Star Lily*, *Marigold*, *Lilac Spire*, *Grape Hyacinth*), **Save Flower to Library**, and **Randomize**.
- **Stem Designer**
  - Auto-matches the top collar diameter to your current flower's base (`Match Flower Base`), with a matching **female snap-fit socket** on top.
  - Customize length, shaft diameter, organic curve, **leaves** (count, arrangement, dimensions, angle, curl), and **thorns** (count, size, sharpness).
  - Switch between **Upright** and **Flat on Bed** print orientations.
  - Includes 4 stem presets (*Thorny Rose Stem*, *Smooth Tulip Stem*, *Sturdy Stalk*, *Clean Minimal Stem*).
- **Vase Designer**
  - **Draw Custom Vase Shape** at the top of the panel: sketch a closed top-down outline (or pick Circle, Star, Scallop, Square) with a **Pop Out** 420×420 canvas and **Extrusion Twist**.
  - Sculpt vase height, base, belly, neck, rim flare, and wall thickness.
  - Toggle **Spiral Vase Mode** (solid outer shell for slicer *Spiralize Outer Contour*—rendered as an open shell in Bouquet preview) vs. watertight thick-walled hollow vessels.
  - Choose from **Smooth**, **Spiral Ribs**, **Wavy**, and **Voronoi** surface styles, plus **Smooth Remesh** (1-to-4 subdivision + Taubin smoothing) and 5 vase presets.
- **Separate Printable Snap Pin**
  - Generates a double-ended split-prong snap pin laid flat on `Z = 0` so PLA layer lines run lengthwise for strength and flexibility.
- **Bouquet Preview (1–6 Flowers) & `.3MF` / STL Export**
  - Gravity-settled bouquet solver keeps **≥ 60%** of every stem inside the vase, optimizes stem self-spin to avoid leaf-vase clipping, and warns if the vase is too small.
  - **Mix & Match Flowers** lets each of the 1–6 slots use a different built-in preset, saved custom flower, and PLA filament color.
  - Toggle between **Assembled Vase** and **Print Plate (Z=0)** 3D preview, choose your **Printer Bed Size** (`180`, `220`, `256`, or `300 mm`) with overflow warnings, and export **Multi-Color `.3MF`** (requires Bambu Studio 2.9.x or higher, PrusaSlicer, or OrcaSlicer), **Combined Binary STL**, or individual STLs.
- **FDM Printability Intelligence & 3D Guides**
  - Configure nozzle diameter (`0.2`–`0.8 mm`), elephant's-foot chamfer, **Support-Free Overhang Lock**, and mesh resolution (**Draft**, **Standard**, **High**, **Ultra High**).
  - All viewports include a **3D Vertical Height Ruler**, **Build Plate Width/Length Markings**, transparent build plate when viewing from underneath, and **Iso / Side / Top / Base** camera presets.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or newer recommended)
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
| `npm test` | Run geometry, viewport, bouquet collision, and `.3MF` export tests |

## Tech Stack

- **UI:** React 19, TypeScript, Lucide Icons
- **3D Rendering & Geometry:** Three.js (procedural `BufferGeometry`, `.3MF` ZIP/XML + Binary STL serialization)
- **Build Tool:** Vite

## Project Structure

```text
src/
├── components/
│   ├── BouquetControlPanel.tsx # Bouquet mix & match, bed size, .3MF & STL export
│   ├── BouquetViewport.tsx     # Multi-part 3D bouquet & Print Plate scene
│   ├── ControlPanel.tsx        # Flower preset selector, custom library & sliders
│   ├── FlowerViewport.tsx      # Single-part 3D scene, build plate, camera controls
│   ├── FormControls.tsx        # Shared SliderRow, Section & plain-English InfoTooltip
│   ├── HomePage.tsx            # Studio landing page & guided flow launcher
│   ├── PrintabilityHUD.tsx     # Live printability metrics and warnings
│   ├── ReleaseNotesModal.tsx   # In-app version history & changelog modal
│   ├── StemControlPanel.tsx    # Stem, leaf, thorn & print orientation controls
│   ├── VaseControlPanel.tsx    # Custom sketch, vase silhouette, texture & remesh
│   └── VaseSketchPad.tsx       # Inline & pop-out closed-loop drawing pad
├── data/
│   └── changelog.ts            # App version & release notes entries
├── geometry/
│   ├── bouquetComposer.ts      # Gravity-settled bouquet solver & Print Plate layout
│   ├── flowerGenerator.ts      # Procedural flower mesh & snap-socket generator
│   ├── meshUtils.ts            # Shared MeshBuilder & printability analyzer
│   ├── pinGenerator.ts         # Separate flat-printable split-prong snap pin
│   ├── stemGenerator.ts        # Procedural stem, leaves, thorns & female socket
│   ├── stlExporter.ts          # Z-up millimeter Binary STL serializer
│   ├── threeMfExporter.ts      # Multi-part / multi-color .3MF archive exporter
│   └── vaseGenerator.ts        # Procedural vase, Voronoi, Draw Shape & Taubin remesh
├── presets/
│   ├── flowerPresets.ts        # 14 curated flower presets & filament swatches
│   ├── stemPresets.ts          # Curated stem presets
│   └── vasePresets.ts          # Curated vase presets
├── types/
│   ├── flower.ts               # Flower & printability interfaces
│   ├── stem.ts                 # Stem parameters & presets
│   ├── studio.ts               # Studio navigation, bouquet, bed & export types
│   └── vase.ts                 # Vase parameters & presets
├── utils/
│   ├── studioStorage.ts        # localStorage auto-save & ?share= URL encoder
│   └── viewportGuides.ts       # 3D height ruler & build plate W/L markings
└── App.tsx                     # Shared studio state, guided flow & workspace
```
