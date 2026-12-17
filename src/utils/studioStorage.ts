import { FlowerParams, FlowerPreset } from '../types/flower';
import { StemParams } from '../types/stem';
import { VaseParams } from '../types/vase';
import { BouquetParams, PrinterBedSizeMm } from '../types/studio';

const STORAGE_KEY = 'floracad_studio_session_v1';

export interface StudioSessionData {
  flowerParams: FlowerParams;
  stemParams: StemParams;
  vaseParams: VaseParams;
  bouquetParams: BouquetParams;
  bedSizeMm: PrinterBedSizeMm;
  customFlowers?: FlowerPreset[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function saveStudioSession(data: StudioSessionData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export interface LoadedStudioSession extends Partial<StudioSessionData> {
  fromShareLink?: boolean;
}

export function loadStudioSession(): LoadedStudioSession | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('share');
    if (shared) {
      const parsed = JSON.parse(fromBase64Url(shared));
      if (parsed && typeof parsed === 'object') {
        return { ...(parsed as Partial<StudioSessionData>), fromShareLink: true };
      }
    }
  } catch {
    // Fall back to localStorage if URL param is malformed
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Partial<StudioSessionData>) : null;
  } catch {
    return null;
  }
}

export function buildShareUrl(data: StudioSessionData): string {
  const encoded = toBase64Url(JSON.stringify(data));
  return `${window.location.origin}${window.location.pathname}?share=${encoded}`;
}
