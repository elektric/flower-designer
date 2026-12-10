# FloraCAD — Parametric 3D-Printable Flower Designer

FloraCAD is an interactive, browser-based parametric CAD studio for designing **3D-printable flower heads**. Built with React, TypeScript, and Three.js, it lets you sculpt layered floral geometry in real time while automatically tracking FDM printability constraints—such as overhang angles, minimum wall thickness, and bed contact area—and exporting ready-to-slice **Binary STL** files.

![FloraCAD Studio — Lotus Bloom Preset](docs/screenshots/lotus-bloom.png)

## Screenshots

| Geometric Dahlia Preset (PLA Shaded) | Overhang Inspection Heatmap |
| --- | --- |
| ![Geometric Dahlia Preset](docs/screenshots/geometric-dahlia.png) | ![Overhang Inspection Mode](docs/screenshots/overhang-inspection.png) |

## Features

- **Parametric Floral Geometry**
  - Configure layer count, petals per layer, radial taper, inner/outer opening angles, and vertical spacing.
  - Choose between **Golden Angle (phyllotaxis)**, **Alternating**, and **Spiral** petal arrangements.
  - Fine-tune petal length, width, thickness, tip taper, belly position, tip sharpness, cupping, curl, and organic edge waves.
  - Select center core styles: **Fibonacci Seeds**, **Spiral Bud**, **Dome**, or **Minimal**.
- **Built-In Presets & Exploration**
  - Start from 6 curated, print-tested presets: *Lotus Bloom*, *Spiral Rose*, *Geometric Dahlia*, *Sculptural Tulip*, *Ceramic Camellia*, and *Sunburst Daisy*.
  - Use **Randomize** to generate new 3D-printable variations within your current print constraints.
- **FDM Printability Intelligence**
  - Configure nozzle diameter (`0.2`, `0.4`, `0.6`, or `0.8 mm`), elephant's-foot chamfer, and an optional **Support-Free Lock** tied to your max overhang angle.
  - Live **Printability HUD** reports bounding dimensions (mm), triangle count, maximum overhang angle, thickness safety, base contact area, volume, and estimated PLA filament weight.
  - Toggle between **PLA Filament Shaded** view (with filament color swatches) and an **Overhang Inspection** heatmap.
- **Interactive 3D Viewport**
  - Orbit, zoom, and jump to **Iso**, **Side**, **Top**, and **Base** camera presets.
  - Toggle wireframe overlay, auto-rotate, and a 220 mm reference build plate.
- **Slicer-Ready STL Export**
  - One-click **Export Binary STL** outputs a Z-up, millimeter-scale mesh compatible with PrusaSlicer, Bambu Studio, OrcaSlicer, and Cura.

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

## Tech Stack

- **UI:** React 19, TypeScript, Lucide Icons
- **3D Rendering & Geometry:** Three.js (procedural `BufferGeometry` generation + Binary STL serialization)
- **Build Tool:** Vite

## Project Structure

```text
src/
├── components/
│   ├── ControlPanel.tsx     # Preset selector and parametric sliders
│   ├── FlowerViewport.tsx   # Three.js scene, lighting, build plate, camera controls
│   └── PrintabilityHUD.tsx  # Live printability metrics and warnings
├── geometry/
│   ├── flowerGenerator.ts   # Procedural flower mesh generator & printability analyzer
│   └── stlExporter.ts       # Z-up millimeter Binary STL serializer & downloader
├── presets/
│   └── flowerPresets.ts     # Curated flower presets and filament color swatches
├── types/
│   └── flower.ts            # TypeScript interfaces for parameters & printability reports
└── App.tsx                  # Main studio workspace and state management
```
