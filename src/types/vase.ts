import { MeshResolution, NozzleDiameter } from './flower';

export type VaseSurfaceStyle = 'smooth' | 'spiral_ribs' | 'wavy' | 'voronoi' | 'custom_sketch';

export interface VaseParams {
  // Printability
  nozzleDiameter: NozzleDiameter;
  supportFreeLock: boolean;
  maxOverhangDeg: number;
  resolution: MeshResolution;
  wallThickness: number; // mm (>= 2 * nozzleDiameter)
  spiralVaseMode: boolean; // solid outer shell for slicer Spiralize Outer Contour
  smoothRemesh: boolean; // subdivide & Taubin-smooth the vase mesh
  smoothPasses: number; // 1..5 smoothing iterations

  // Profile
  height: number; // mm (80..240)
  baseDiameter: number; // mm (35..120)
  bellyDiameter: number; // mm (40..140)
  bellyHeightRatio: number; // 0.2..0.75
  neckDiameter: number; // mm (22..95)
  rimFlare: number; // mm (0..18)

  // Surface Pattern
  surfaceStyle: VaseSurfaceStyle;
  ribCount: number; // 6..24
  ribDepth: number; // mm (0.5..5.0)
  twistDeg: number; // -180..180
  waveAmp: number; // mm (0.5..6.0)
  waveFreq: number; // 1..6
  voronoiCells: number; // 16..64
  voronoiDepth: number; // mm (0.5..3.5)
  customCrossSection: number[]; // normalized radial multipliers around 0..2pi

  // Appearance
  filamentColor: string;
}

export interface VasePreset {
  id: string;
  name: string;
  tagline: string;
  params: VaseParams;
}
