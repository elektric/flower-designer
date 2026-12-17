export type StudioView = 'home' | 'flower' | 'stem' | 'vase' | 'bouquet';
export type CombinedExportMode = 'print_plate' | 'assembled';

export interface BouquetParams {
  flowerCount: number; // 1..6
  spread: number; // 0.2..1.0
  heightVariation: number; // 0..1.0
}
