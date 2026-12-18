import * as THREE from 'three';

export interface ThreeMfPart {
  name: string;
  geometry: THREE.BufferGeometry;
  matrix?: THREE.Matrix4;
  colorHex: string;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

interface ZipEntryInput {
  name: string;
  data: Uint8Array;
  compressedData?: Uint8Array;
  method?: 0 | 8;
}

function buildZip(entries: ZipEntryInput[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);
    const uncompressedSize = entry.data.length;
    const payload = entry.compressedData ?? entry.data;
    const compressedSize = payload.length;
    const method = entry.method ?? 0;

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, method, true); // 0 = STORED, 8 = DEFLATE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, compressedSize, true);
    lv.setUint32(22, uncompressedSize, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    localParts.push(new Uint8Array(localHeader), payload);

    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, compressedSize, true);
    cv.setUint32(24, uncompressedSize, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    centralParts.push(new Uint8Array(centralHeader));
    offset += 30 + nameBytes.length + compressedSize;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.length;

  const endRecord = new ArrayBuffer(22);
  const ev = new DataView(endRecord);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + 22;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const c of centralParts) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(new Uint8Array(endRecord), pos);
  return out;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeColor(hex: string): string {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  return '#E3A84F';
}

function build3MfEntries(parts: ThreeMfPart[]): { name: string; data: Uint8Array }[] {
  const colors: string[] = [];
  const colorIndexMap = new Map<string, number>();
  for (const p of parts) {
    const c = normalizeColor(p.colorHex);
    if (!colorIndexMap.has(c)) {
      colorIndexMap.set(c, colors.length);
      colors.push(c);
    }
  }

  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
  );
  lines.push('  <metadata name="Title">FloraCAD 3D Print</metadata>');
  lines.push('  <resources>');
  lines.push('    <basematerials id="1">');
  colors.forEach((c, idx) => {
    lines.push(`      <base name="Filament_${idx + 1}" displaycolor="${c}" />`);
  });
  lines.push('    </basematerials>');

  const v = new THREE.Vector3();
  const buildIds: number[] = [];

  parts.forEach((part, idx) => {
    const pos = part.geometry.getAttribute('position');
    if (!pos) return;

    const objId = idx + 2;
    buildIds.push(objId);
    const pIdx = colorIndexMap.get(normalizeColor(part.colorHex)) ?? 0;

    lines.push(
      `    <object id="${objId}" name="${escapeXml(part.name)}" type="model" pid="1" pindex="${pIdx}">`
    );
    lines.push('      <mesh>');
    lines.push('        <vertices>');

    // Weld vertices per object for compact 3MF size (supports both indexed and non-indexed geometry)
    const vertMap = new Map<string, number>();
    const triIndices: number[] = [];
    let nextVert = 0;
    const index = part.geometry.getIndex();
    const vertCount = index ? index.count : pos.count;

    for (let i = 0; i < vertCount; i++) {
      const srcIdx = index ? index.getX(i) : i;
      v.set(pos.getX(srcIdx), pos.getY(srcIdx), pos.getZ(srcIdx));
      if (part.matrix) v.applyMatrix4(part.matrix);
      const kx = Math.round(v.x * 1000);
      const ky = Math.round(v.y * 1000);
      const kz = Math.round(v.z * 1000);
      const key = `${kx}_${ky}_${kz}`;
      let vi = vertMap.get(key);
      if (vi === undefined) {
        vi = nextVert++;
        vertMap.set(key, vi);
        lines.push(`          <vertex x="${v.x.toFixed(4)}" y="${v.y.toFixed(4)}" z="${v.z.toFixed(4)}" />`);
      }
      triIndices.push(vi);
    }

    lines.push('        </vertices>');
    lines.push('        <triangles>');
    for (let t = 0; t + 2 < triIndices.length; t += 3) {
      lines.push(
        `          <triangle v1="${triIndices[t]}" v2="${triIndices[t + 1]}" v3="${triIndices[t + 2]}" />`
      );
    }
    lines.push('        </triangles>');
    lines.push('      </mesh>');
    lines.push('    </object>');
  });

  lines.push('  </resources>');
  lines.push('  <build>');
  for (const id of buildIds) {
    lines.push(`    <item objectid="${id}" />`);
  }
  lines.push('  </build>');
  lines.push('</model>');

  const enc = new TextEncoder();
  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n' +
    '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />\n' +
    '  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />\n' +
    '</Types>\n';
  const relsXml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2015/02/3dmodel" />\n' +
    '</Relationships>\n';

  return [
    { name: '[Content_Types].xml', data: enc.encode(contentTypesXml) },
    { name: '_rels/.rels', data: enc.encode(relsXml) },
    { name: '3D/3dmodel.model', data: enc.encode(lines.join('\n')) },
  ];
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const writePromise = writer.write(bytes as unknown as BufferSource).then(() => writer.close());
  const reader = cs.readable.getReader();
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

/**
 * Serializes multiple named, colored BufferGeometries into a standard .3MF archive
 * compatible with Bambu Studio, PrusaSlicer, OrcaSlicer, and Cura.
 */
export function partsTo3MF(parts: ThreeMfPart[]): Uint8Array {
  return buildZip(build3MfEntries(parts));
}

/**
 * Serializes multiple named, colored BufferGeometries into a DEFLATE-compressed .3MF archive
 * when CompressionStream('deflate-raw') is available, falling back to STORED otherwise.
 */
export async function partsTo3MFAsync(parts: ThreeMfPart[]): Promise<Uint8Array> {
  const entries = build3MfEntries(parts);
  if (typeof CompressionStream === 'undefined') {
    return buildZip(entries);
  }
  try {
    const compressedEntries: ZipEntryInput[] = await Promise.all(
      entries.map(async (entry) => ({
        name: entry.name,
        data: entry.data,
        compressedData: await deflateRaw(entry.data),
        method: 8 as const,
      }))
    );
    return buildZip(compressedEntries);
  } catch {
    return buildZip(entries);
  }
}

function trigger3MfDownload(bytes: Uint8Array, filename: string): number {
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.3mf') ? filename : `${filename}.3mf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return bytes.byteLength;
}

export function download3MF(parts: ThreeMfPart[], filename: string): number {
  return trigger3MfDownload(partsTo3MF(parts), filename);
}

export async function download3MFAsync(parts: ThreeMfPart[], filename: string): Promise<number> {
  const bytes = await partsTo3MFAsync(parts);
  return trigger3MfDownload(bytes, filename);
}
