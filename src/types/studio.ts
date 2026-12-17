export type StudioView = 'home' | 'flower' | 'stem' | 'vase' | 'bouquet';
export type CombinedExportMode = 'print_plate' | 'assembled';
export type BouquetViewMode = 'assembled' | 'print_plate';
export type PrinterBedSizeMm = 180 | 220 | 256 | 300;

export interface BouquetSlotOverride {
  presetId: string; // 'active' or a FLOWER_PRESETS id
  filamentColor: string;
}

export interface BouquetParams {
  flowerCount: number; // 1..6
  spread: number; // 0.2..1.0
  heightVariation: number; // 0..1.0
  slotOverrides?: (BouquetSlotOverride | null)[];
}
