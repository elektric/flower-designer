import { BouquetParams } from '../types/studio';

export interface BouquetPreset {
  id: string;
  name: string;
  tagline: string;
  accentColor: string;
  stemPresetId: string;
  vasePresetId: string;
  activeFlowerPresetId: string;
  params: BouquetParams;
}

export const BOUQUET_PRESETS: BouquetPreset[] = [
  {
    id: 'classic_rose_trio',
    name: 'Classic Rose Trio',
    tagline: 'Three spiral roses in blush, coral, and ivory on thorny stems',
    accentColor: '#d66d84',
    stemPresetId: 'rose_stem',
    vasePresetId: 'twisted_fluted',
    activeFlowerPresetId: 'rose',
    params: {
      flowerCount: 3,
      spread: 0.65,
      heightVariation: 0.55,
      slotOverrides: [
        { presetId: 'rose', filamentColor: '#d66d84' },
        { presetId: 'rose', filamentColor: '#e86f52' },
        { presetId: 'rose', filamentColor: '#efeae0' },
      ],
    },
  },
  {
    id: 'sunflower_meadow',
    name: 'Golden Harvest',
    tagline: 'Sunflowers, daisies, and marigolds in warm gold tones',
    accentColor: '#f4b942',
    stemPresetId: 'sunflower_stalk',
    vasePresetId: 'classic_amphora',
    activeFlowerPresetId: 'sunflower',
    params: {
      flowerCount: 5,
      spread: 0.78,
      heightVariation: 0.65,
      slotOverrides: [
        { presetId: 'sunflower', filamentColor: '#f4b942' },
        { presetId: 'sunburst', filamentColor: '#efeae0' },
        { presetId: 'marigold', filamentColor: '#e3a84f' },
        { presetId: 'sunburst', filamentColor: '#f4b942' },
        { presetId: 'marigold', filamentColor: '#d97b66' },
      ],
    },
  },
  {
    id: 'spring_tulips',
    name: 'Spring Tulip Bundle',
    tagline: 'Four sculptural tulips with clean stems in a rippled vase',
    accentColor: '#e86f52',
    stemPresetId: 'tulip_stem',
    vasePresetId: 'organic_ripple',
    activeFlowerPresetId: 'tulip',
    params: {
      flowerCount: 4,
      spread: 0.6,
      heightVariation: 0.5,
      slotOverrides: [
        { presetId: 'tulip', filamentColor: '#e86f52' },
        { presetId: 'tulip', filamentColor: '#f4b942' },
        { presetId: 'tulip', filamentColor: '#d66d84' },
        { presetId: 'tulip', filamentColor: '#efeae0' },
      ],
    },
  },
  {
    id: 'zen_lotus',
    name: 'Zen Lotus & Camellia',
    tagline: 'Minimalist ivory lotus flanked by wisteria camellias',
    accentColor: '#9c84b8',
    stemPresetId: 'minimal_stem',
    vasePresetId: 'voronoi_modern',
    activeFlowerPresetId: 'lotus',
    params: {
      flowerCount: 3,
      spread: 0.7,
      heightVariation: 0.45,
      slotOverrides: [
        { presetId: 'lotus', filamentColor: '#efeae0' },
        { presetId: 'camellia', filamentColor: '#9c84b8' },
        { presetId: 'camellia', filamentColor: '#d66d84' },
      ],
    },
  },
  {
    id: 'wildflower_garden',
    name: 'Wildflower Meadow',
    tagline: 'Six varied botanical blooms in vibrant meadow colors',
    accentColor: '#4a78c2',
    stemPresetId: 'tulip_stem',
    vasePresetId: 'classic_amphora',
    activeFlowerPresetId: 'echinacea',
    params: {
      flowerCount: 6,
      spread: 0.85,
      heightVariation: 0.75,
      slotOverrides: [
        { presetId: 'echinacea', filamentColor: '#c75b90' },
        { presetId: 'bachelor_button', filamentColor: '#4a78c2' },
        { presetId: 'sunburst', filamentColor: '#f4b942' },
        { presetId: 'lilac', filamentColor: '#9c84b8' },
        { presetId: 'grape_hyacinth', filamentColor: '#5c54a4' },
        { presetId: 'marigold', filamentColor: '#e86f52' },
      ],
    },
  },
  {
    id: 'peony_dahlia',
    name: 'Peony & Dahlia',
    tagline: 'Lush geometric dahlias and peonies in a fluted vase',
    accentColor: '#c75b90',
    stemPresetId: 'rose_stem',
    vasePresetId: 'twisted_fluted',
    activeFlowerPresetId: 'peony',
    params: {
      flowerCount: 4,
      spread: 0.72,
      heightVariation: 0.6,
      slotOverrides: [
        { presetId: 'peony', filamentColor: '#d66d84' },
        { presetId: 'dahlia', filamentColor: '#9c84b8' },
        { presetId: 'peony', filamentColor: '#efeae0' },
        { presetId: 'dahlia', filamentColor: '#c75b90' },
      ],
    },
  },
];
