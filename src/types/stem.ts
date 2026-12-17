import { MeshResolution, NozzleDiameter } from './flower';

export type StemOrientation = 'upright' | 'collar_down' | 'flat';
export type StemLeafArrangement = 'alternating' | 'spiral' | 'opposite';

export interface StemParams {
  // Printability
  nozzleDiameter: NozzleDiameter;
  supportFreeLock: boolean;
  maxOverhangDeg: number;
  resolution: MeshResolution;
  printOrientation: StemOrientation;

  // Core Stem Dimensions
  length: number; // mm (60..220)
  stemDiameter: number; // mm (4..12)
  matchFlowerBase: boolean; // auto-sync top collar to flower baseDiameter
  topCollarDiameter: number; // mm
  curveAmount: number; // -0.5..0.5

  // Snap-Together Joint
  snapFit: boolean;
  snapToleranceMm: number; // 0.1..0.4 mm

  // Leaves
  leafCount: number; // 0..8
  leafLength: number; // mm (12..45)
  leafWidth: number; // mm (6..22)
  leafAngleDeg: number; // deg from vertical (18..65)
  leafCurl: number; // -0.3..0.4
  leafArrangement: StemLeafArrangement;

  // Thorns
  thornCount: number; // 0..24
  thornSize: number; // mm (2..8)
  thornSharpness: number; // 0.3..1.0

  // Appearance
  filamentColor: string;
}

export interface StemPreset {
  id: string;
  name: string;
  tagline: string;
  params: StemParams;
}
