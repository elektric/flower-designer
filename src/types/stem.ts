import { MeshResolution, NozzleDiameter } from './flower';

export type StemOrientation = 'upright' | 'collar_down' | 'flat';
export type StemLeafArrangement = 'alternating' | 'spiral' | 'opposite';

export interface StemLeafOverride {
  enabled?: boolean;
  heightRatio?: number; // 0.18..0.82 along stem
  azimuthOffsetDeg?: number; // -180..180 deg offset from arrangement angle
  length?: number; // mm (8..55)
  width?: number; // mm (4..28)
  angleDeg?: number; // 12..65 deg
  curl?: number; // -0.4..0.5
}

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
  leafOverrides?: (StemLeafOverride | null)[];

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
