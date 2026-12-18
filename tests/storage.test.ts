import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLOWER_PRESETS } from '../src/presets/flowerPresets';
import { STEM_PRESETS } from '../src/presets/stemPresets';
import { VASE_PRESETS } from '../src/presets/vasePresets';
import {
  buildShareUrl,
  buildShareUrlAsync,
  loadSharedSessionFromUrlAsync,
  loadStudioSession,
  saveStudioSession,
  StudioSessionData,
} from '../src/utils/studioStorage';

function createMockWindow(initialSearch = '') {
  const store = new Map<string, string>();
  const mockWindow = {
    location: {
      origin: 'https://floracad.test',
      pathname: '/studio',
      search: initialSearch,
    },
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    },
  };
  return mockWindow;
}

function makeSampleSession(overrides?: Partial<StudioSessionData>): StudioSessionData {
  return {
    flowerParams: FLOWER_PRESETS[0].params,
    stemParams: STEM_PRESETS[0].params,
    vaseParams: VASE_PRESETS[0].params,
    bouquetParams: {
      flowerCount: 3,
      spread: 0.65,
      heightVariation: 0.5,
      slotOverrides: [{ presetId: 'custom_used' }],
    },
    bedSizeMm: 220,
    ...overrides,
  };
}

describe('studioStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trips session data via localStorage', () => {
    const win = createMockWindow();
    vi.stubGlobal('window', win);

    const session = makeSampleSession();
    saveStudioSession(session);
    const loaded = loadStudioSession();

    expect(loaded).not.toBeNull();
    expect(loaded?.fromShareLink).toBeUndefined();
    expect(loaded?.bedSizeMm).toBe(220);
    expect(loaded?.bouquetParams?.flowerCount).toBe(3);
  });

  it('round-trips buildShareUrl and loadStudioSession', () => {
    const win = createMockWindow();
    vi.stubGlobal('window', win);

    const session = makeSampleSession();
    const url = buildShareUrl(session);
    expect(url.startsWith('https://floracad.test/studio?share=')).toBe(true);

    win.location.search = new URL(url).search;
    const loaded = loadStudioSession();

    expect(loaded).not.toBeNull();
    expect(loaded?.fromShareLink).toBe(true);
    expect(loaded?.bedSizeMm).toBe(220);
    expect(loaded?.flowerParams?.petalCount).toBe(session.flowerParams.petalCount);
  });

  it('round-trips buildShareUrlAsync and loadSharedSessionFromUrlAsync', async () => {
    const win = createMockWindow();
    vi.stubGlobal('window', win);

    const session = makeSampleSession();
    const url = await buildShareUrlAsync(session);
    expect(url.startsWith('https://floracad.test/studio?share=')).toBe(true);

    win.location.search = new URL(url).search;
    const loaded = await loadSharedSessionFromUrlAsync();

    expect(loaded).not.toBeNull();
    expect(loaded?.fromShareLink).toBe(true);
    expect(loaded?.bedSizeMm).toBe(220);
    expect(loaded?.vaseParams?.height).toBe(session.vaseParams.height);
  });

  it('filters customFlowers to only those referenced by bouquetParams.slotOverrides', async () => {
    const win = createMockWindow();
    vi.stubGlobal('window', win);

    const usedFlower = {
      ...FLOWER_PRESETS[0],
      id: 'custom_used',
      name: 'Used Custom',
    };
    const unusedFlower = {
      ...FLOWER_PRESETS[1],
      id: 'custom_unused',
      name: 'Unused Custom',
    };

    const session = makeSampleSession({
      customFlowers: [usedFlower, unusedFlower],
    });

    const syncUrl = buildShareUrl(session);
    win.location.search = new URL(syncUrl).search;
    const syncLoaded = loadStudioSession();
    expect(syncLoaded?.customFlowers?.map((f) => f.id)).toEqual(['custom_used']);

    const asyncUrl = await buildShareUrlAsync(session);
    win.location.search = new URL(asyncUrl).search;
    const asyncLoaded = await loadSharedSessionFromUrlAsync();
    expect(asyncLoaded?.customFlowers?.map((f) => f.id)).toEqual(['custom_used']);

    const noSlotSession = makeSampleSession({
      bouquetParams: { flowerCount: 2, spread: 0.5, heightVariation: 0.4, slotOverrides: [] },
      customFlowers: [unusedFlower],
    });
    const noCustomUrl = buildShareUrl(noSlotSession);
    win.location.search = new URL(noCustomUrl).search;
    const noCustomLoaded = loadStudioSession();
    expect(noCustomLoaded?.customFlowers).toBeUndefined();
  });

  it('falls back cleanly on malformed ?share= parameters', async () => {
    const win = createMockWindow('?share=!!!not-valid-base64!!!');
    vi.stubGlobal('window', win);

    // Without localStorage, returns null without throwing
    expect(loadStudioSession()).toBeNull();
    expect(await loadSharedSessionFromUrlAsync()).toBeNull();

    // With localStorage populated, loadStudioSession falls back to saved session
    const saved = makeSampleSession({ bedSizeMm: 256 });
    saveStudioSession(saved);
    const fallback = loadStudioSession();
    expect(fallback?.fromShareLink).toBeUndefined();
    expect(fallback?.bedSizeMm).toBe(256);

    // Malformed v2 compressed payload also returns null safely
    win.location.search = '?share=v2.!!!invalid-deflate!!!';
    expect(await loadSharedSessionFromUrlAsync()).toBeNull();
  });
});
