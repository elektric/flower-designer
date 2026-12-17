export type NozzleDiameter = 0.2 | 0.4 | 0.6 | 0.8;
export type CenterStyle = 'dome' | 'seeds' | 'spiral_bud' | 'minimal';
export type ArrangementMode =
  | 'golden_angle'
  | 'fibonacci_spiral'
  | 'fibonacci_layers'
  | 'alternating'
  | 'spiral';
export type MeshResolution = 'draft' | 'standard' | 'high' | 'ultra_high';

export interface FlowerParams {
  // 3D Printer & Printability Constraints
  nozzleDiameter: NozzleDiameter;
  supportFreeLock: boolean;
  maxOverhangDeg: number; // degrees from vertical (e.g. 45 = 45° overhang)
  elephantsFootChamfer: number; // mm
  resolution: MeshResolution;

  // Base & Center Core
  baseDiameter: number; // mm (flat bed contact diameter)
  baseHeight: number; // mm
  snapFit: boolean; // recessed snap-fit socket in bottom of flower base
  snapToleranceMm: number; // 0.1..0.4 mm clearance
  centerStyle: CenterStyle;
  centerDiameter: number; // mm
  centerHeight: number; // mm
  seedCount: number; // for 'seeds' style

  // Layer Arrangement
  layerCount: number; // 1..6
  petalsPerLayer: number; // 3..16
  layerCountTaper: number; // -0.4..0.5 (inner layers have fewer petals when positive)
  arrangement: ArrangementMode;
  layerTwistDeg: number; // 0..90
  innerScale: number; // 0.35..0.95
  layerSpacingZ: number; // 0..4 mm
  preventClipping: boolean;

  // Petal Shape & Curvature
  petalLength: number; // mm
  petalWidth: number; // mm
  petalThickness: number; // mm (clamped >= 2 * nozzleDiameter)
  tipTaperThickness: number; // 0.5..1.0 ratio
  bellyPosition: number; // 0.25..0.85
  tipSharpness: number; // 0..1
  baseWidthRatio: number; // 0.25..0.85
  outerOpenAngle: number; // deg from vertical
  innerOpenAngle: number; // deg from vertical
  curlAmount: number; // -0.6..0.8
  cupDepth: number; // 0..1
  edgeWaveAmp: number; // 0..2.5 mm
  edgeWaveFreq: number; // 1..5

  // Overall Scale & Preview Appearance
  scale: number; // 0.5..2.0
  filamentColor: string;
}

export interface PrintabilityReport {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  triangleCount: number;
  maxOverhangDeg: number;
  overhangWarningPct: number; // % of triangles exceeding maxOverhangDeg
  minPetalThicknessMm: number;
  minAllowedThicknessMm: number;
  baseContactAreaMm2: number;
  volumeCm3: number;
  estimatedPlAGrams: number;
  isSupportFree: boolean;
  isBaseAdequate: boolean;
  isThicknessSafe: boolean;
  isWatertight: boolean;
  overallStatus: 'ready' | 'caution' | 'needs_supports';
  warnings: string[];
}

export interface FlowerPreset {
  id: string;
  name: string;
  tagline: string;
  params: FlowerParams;
}
