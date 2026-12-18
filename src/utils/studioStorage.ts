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

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function toBase64Url(str: string): string {
  return bytesToBase64Url(new TextEncoder().encode(str));
}

function fromBase64Url(b64: string): string {
  return new TextDecoder().decode(base64UrlToBytes(b64));
}

async function runStreamTransform(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(bytes as unknown as BufferSource).then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    totalLen += value.length;
  }
  await writePromise;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function prepareSharePayload(data: StudioSessionData): StudioSessionData {
  if (!data.customFlowers || data.customFlowers.length === 0) {
    const { customFlowers: _unused, ...rest } = data;
    return rest;
  }
  const usedIds = new Set(
    (data.bouquetParams.slotOverrides ?? [])
      .map((ov) => ov?.presetId)
      .filter((id): id is string => Boolean(id && id !== 'active'))
  );
  const filtered = data.customFlowers.filter((f) => usedIds.has(f.id));
  if (filtered.length === 0) {
    const { customFlowers: _unused, ...rest } = data;
    return rest;
  }
  return { ...data, customFlowers: filtered };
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
    if (shared && !shared.startsWith('v2.')) {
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

export async function loadSharedSessionFromUrlAsync(): Promise<LoadedStudioSession | null> {
  try {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('share');
    if (!shared) return null;

    let jsonStr: string;
    if (shared.startsWith('v2.')) {
      if (typeof DecompressionStream === 'undefined') return null;
      const compressed = base64UrlToBytes(shared.slice(3));
      const decompressed = await runStreamTransform(
        compressed,
        new DecompressionStream('deflate-raw')
      );
      jsonStr = new TextDecoder().decode(decompressed);
    } else {
      jsonStr = fromBase64Url(shared);
    }

    const parsed = JSON.parse(jsonStr);
    if (parsed && typeof parsed === 'object') {
      return { ...(parsed as Partial<StudioSessionData>), fromShareLink: true };
    }
  } catch {
    // Ignore malformed or unsupported share payloads
  }
  return null;
}

export function buildShareUrl(data: StudioSessionData): string {
  const payload = prepareSharePayload(data);
  const encoded = toBase64Url(JSON.stringify(payload));
  return `${window.location.origin}${window.location.pathname}?share=${encoded}`;
}

export async function buildShareUrlAsync(data: StudioSessionData): Promise<string> {
  const payload = prepareSharePayload(data);
  const json = JSON.stringify(payload);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressed = await runStreamTransform(
        new TextEncoder().encode(json),
        new CompressionStream('deflate-raw')
      );
      const encoded = `v2.${bytesToBase64Url(compressed)}`;
      return `${window.location.origin}${window.location.pathname}?share=${encoded}`;
    } catch {
      // Fall back to uncompressed format if deflate-raw is unsupported
    }
  }
  return buildShareUrl(payload);
}
