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

function buildZip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORED
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    localParts.push(new Uint8Array(localHeader), entry.data);

    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    centralParts.push(new Uint8Array(centralHeader));
    offset += 30 + nameBytes.length + size;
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
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function normalizeColor(hex: string): string {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  return '#E3A84F';
}

/**
 * Serializes multiple named, colored BufferGeometries into a standard .3MF archive
 * compatible with Bambu Studio, PrusaSlicer, OrcaSlicer, and Cura.
 */
export function partsTo3MF(parts: ThreeMfPart[]): Uint8Array {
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
  lines.push('  <metadata name="Application">BambuStudio-01.09.00.00</metadata>');
  lines.push('  <metadata name="BambuStudio:3mfVersion">1</metadata>');
  lines.push('  <resources>');
  lines.push('    <basematerials id="1">');
  colors.forEach((c, idx) => {
    lines.push(`      <base name="Filament_${idx + 1}" displaycolor="${c}" />`);
  });
  lines.push('    </basematerials>');

  const v = new THREE.Vector3();
  const buildIds: number[] = [];
  const modelSettingsObjects: string[] = [];
  const plateInstances: string[] = [];

  parts.forEach((part, idx) => {
    const pos = part.geometry.getAttribute('position');
    if (!pos) return;

    const objId = idx + 2;
    buildIds.push(objId);
    const pIdx = colorIndexMap.get(normalizeColor(part.colorHex)) ?? 0;
    const extruder = pIdx + 1;

    modelSettingsObjects.push(
      `  <object id="${objId}">`,
      `    <metadata key="name" value="${escapeXml(part.name)}"/>`,
      `    <metadata key="extruder" value="${extruder}"/>`,
      '  </object>'
    );
    plateInstances.push(
      '    <model_instance>',
      `      <metadata key="object_id" value="${objId}"/>`,
      '      <metadata key="instance_id" value="0"/>',
      '    </model_instance>'
    );

    lines.push(
      `    <object id="${objId}" name="${escapeXml(part.name)}" type="model" pid="1" pindex="${pIdx}">`
    );
    lines.push('      <mesh>');
    lines.push('        <vertices>');

    // Weld vertices per object for compact 3MF size
    const vertMap = new Map<string, number>();
    const triIndices: number[] = [];
    let nextVert = 0;

    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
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
    '  <Default Extension="config" ContentType="text/xml" />\n' +
    '</Types>\n';
  const relsXml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2015/02/3dmodel" />\n' +
    '</Relationships>\n';

  const modelSettingsXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<config>',
    ...modelSettingsObjects,
    '  <plate>',
    '    <metadata key="platter_id" value="1"/>',
    '    <metadata key="platter_name" value="FloraCAD Plate"/>',
    ...plateInstances,
    '  </plate>',
    '</config>',
  ].join('\n');

  const projectSettingsJson = JSON.stringify(
    {
      filament_colour: colors,
      filament_type: colors.map(() => 'PLA'),
      version: '01.09.00.00',
    },
    null,
    2
  );

  return buildZip([
    { name: '[Content_Types].xml', data: enc.encode(contentTypesXml) },
    { name: '_rels/.rels', data: enc.encode(relsXml) },
    { name: '3D/3dmodel.model', data: enc.encode(lines.join('\n')) },
    { name: 'Metadata/model_settings.config', data: enc.encode(modelSettingsXml) },
    { name: 'Metadata/project_settings.config', data: enc.encode(projectSettingsJson) },
  ]);
}

export function download3MF(parts: ThreeMfPart[], filename: string): number {
  const bytes = partsTo3MF(parts);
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
