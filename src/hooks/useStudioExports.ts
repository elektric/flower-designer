import { useCallback } from 'react';
import * as THREE from 'three';
import { CombinedExportMode } from '../types/studio';
import { GeneratedFlower } from '../geometry/flowerGenerator';
import { GeneratedStem } from '../geometry/stemGenerator';
import { GeneratedVase } from '../geometry/vaseGenerator';
import { GeneratedPin } from '../geometry/pinGenerator';
import {
  BouquetPlacement,
  composeAssembledBouquetGeometry,
  mergeTransformedGeometries,
  PrintPlateLayout,
} from '../geometry/bouquetComposer';
import { downloadSTL } from '../geometry/stlExporter';
import { download3MFAsync, ThreeMfPart } from '../geometry/threeMfExporter';

export interface UseStudioExportsOptions {
  activePresetId: string | null;
  activeStemPresetId: string | null;
  activeVasePresetId: string | null;
  stemLength: number;
  stemFilamentColor: string;
  vaseHeight: number;
  vaseFilamentColor: string;
  flowerCount: number;
  combinedExportMode: CombinedExportMode;
  generatedFlower: GeneratedFlower;
  generatedStem: GeneratedStem;
  generatedVase: GeneratedVase;
  generatedPin: GeneratedPin;
  uprightStemForBouquet: GeneratedStem;
  slotFlowerGeometries: THREE.BufferGeometry[];
  slotFlowerColors: string[];
  bouquetPlacements: BouquetPlacement[];
  printPlateLayout: PrintPlateLayout;
  showToast: (msg: string) => void;
}

export function useStudioExports({
  activePresetId,
  activeStemPresetId,
  activeVasePresetId,
  stemLength,
  stemFilamentColor,
  vaseHeight,
  vaseFilamentColor,
  flowerCount,
  combinedExportMode,
  generatedFlower,
  generatedStem,
  generatedVase,
  generatedPin,
  uprightStemForBouquet,
  slotFlowerGeometries,
  slotFlowerColors,
  bouquetPlacements,
  printPlateLayout,
  showToast,
}: UseStudioExportsOptions) {
  const handleExportPart = useCallback(
    (part: 'flower' | 'stem' | 'vase' | 'pin') => {
      if (part === 'flower') {
        const slug = activePresetId ?? 'custom-flower';
        const filename = `floracad-${slug}-${Math.round(generatedFlower.report.widthMm)}mm.stl`;
        const bytes = downloadSTL(generatedFlower.geometry, filename);
        showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB)`);
      } else if (part === 'stem') {
        const slug = activeStemPresetId ?? 'custom-stem';
        const filename = `floracad-${slug}-${Math.round(stemLength)}mm.stl`;
        const bytes = downloadSTL(generatedStem.geometry, filename);
        showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB)`);
      } else if (part === 'vase') {
        const slug = activeVasePresetId ?? 'custom-vase';
        const filename = `floracad-${slug}-${Math.round(vaseHeight)}mm.stl`;
        const bytes = downloadSTL(generatedVase.geometry, filename);
        showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB)`);
      } else {
        const filename = `floracad-snap-pin-${generatedPin.totalLengthMm}mm.stl`;
        const bytes = downloadSTL(generatedPin.geometry, filename);
        showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB)`);
      }
    },
    [
      activePresetId,
      activeStemPresetId,
      activeVasePresetId,
      generatedFlower,
      generatedStem,
      generatedVase,
      generatedPin,
      stemLength,
      vaseHeight,
      showToast,
    ]
  );

  const handleExportCombined = useCallback(() => {
    const combinedGeo =
      combinedExportMode === 'print_plate'
        ? mergeTransformedGeometries(
            printPlateLayout.parts.map((p) => ({ geometry: p.geometry, matrix: p.matrix }))
          )
        : composeAssembledBouquetGeometry(
            slotFlowerGeometries,
            uprightStemForBouquet.geometry,
            generatedVase.geometry,
            bouquetPlacements
          );

    const filename =
      combinedExportMode === 'print_plate'
        ? `floracad-print-plate-${flowerCount}x.stl`
        : `floracad-bouquet-assembled-${flowerCount}x.stl`;
    const bytes = downloadSTL(combinedGeo, filename);
    combinedGeo.dispose();
    showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB · Z-up mm)`);
  }, [
    combinedExportMode,
    printPlateLayout,
    slotFlowerGeometries,
    uprightStemForBouquet.geometry,
    generatedVase.geometry,
    flowerCount,
    bouquetPlacements,
    showToast,
  ]);

  const handleExport3MF = useCallback(async () => {
    let parts: ThreeMfPart[];
    if (combinedExportMode === 'print_plate') {
      parts = printPlateLayout.parts.map((p) => ({
        name: p.name,
        geometry: p.geometry,
        matrix: p.matrix,
        colorHex: p.colorHex,
      }));
    } else {
      parts = [
        {
          name: 'Vase',
          geometry: generatedVase.geometry,
          colorHex: vaseFilamentColor,
        },
      ];
      bouquetPlacements.forEach((p, idx) => {
        parts.push({
          name: `Stem_${idx + 1}`,
          geometry: uprightStemForBouquet.geometry,
          matrix: p.stemMatrix,
          colorHex: stemFilamentColor,
        });
        parts.push({
          name: `Flower_${idx + 1}`,
          geometry: slotFlowerGeometries[idx] ?? slotFlowerGeometries[0],
          matrix: p.flowerMatrix,
          colorHex: slotFlowerColors[idx] ?? slotFlowerColors[0],
        });
      });
    }
    const filename =
      combinedExportMode === 'print_plate'
        ? `floracad-print-plate-${flowerCount}x.3mf`
        : `floracad-bouquet-${flowerCount}x.3mf`;
    const bytes = await download3MFAsync(parts, filename);
    showToast(`Exported ${filename} (${(bytes / 1024).toFixed(0)} KB · Multi-Part .3MF)`);
  }, [
    combinedExportMode,
    printPlateLayout,
    generatedVase.geometry,
    vaseFilamentColor,
    bouquetPlacements,
    uprightStemForBouquet.geometry,
    stemFilamentColor,
    slotFlowerGeometries,
    slotFlowerColors,
    flowerCount,
    showToast,
  ]);

  return {
    handleExportPart,
    handleExportCombined,
    handleExport3MF,
  };
}
