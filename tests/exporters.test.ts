import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { geometryToBinarySTL } from '../src/geometry/stlExporter';
import { weldGeometryVertices } from '../src/geometry/meshUtils';
import { partsTo3MF, partsTo3MFAsync } from '../src/geometry/threeMfExporter';

function verifyBinaryStl(geometry: THREE.BufferGeometry, label: string): void {
  const index = geometry.getIndex();
  const posAttr = geometry.getAttribute('position');
  const expectedTris = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);

  const buffer = geometryToBinarySTL(geometry, label);
  expect(buffer.byteLength).toBe(84 + expectedTris * 50);

  const headerText = new TextDecoder().decode(new Uint8Array(buffer, 0, 80)).replace(/\0+$/, '');
  expect(headerText).toBe(label);

  const view = new DataView(buffer);
  expect(view.getUint32(80, true)).toBe(expectedTris);

  for (let t = 0; t < expectedTris; t++) {
    const offset = 84 + t * 50;
    const nx = view.getFloat32(offset, true);
    const ny = view.getFloat32(offset + 4, true);
    const nz = view.getFloat32(offset + 8, true);
    const len = Math.hypot(nx, ny, nz);
    expect(len).toBeCloseTo(1.0, 4);

    const ax = view.getFloat32(offset + 12, true);
    const ay = view.getFloat32(offset + 16, true);
    const az = view.getFloat32(offset + 20, true);
    const bx = view.getFloat32(offset + 24, true);
    const by = view.getFloat32(offset + 28, true);
    const bz = view.getFloat32(offset + 32, true);
    const cx = view.getFloat32(offset + 36, true);
    const cy = view.getFloat32(offset + 40, true);
    const cz = view.getFloat32(offset + 44, true);

    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const acx = cx - ax;
    const acy = cy - ay;
    const acz = cz - az;
    const cxn = aby * acz - abz * acy;
    const cyn = abz * acx - abx * acz;
    const czn = abx * acy - aby * acx;
    const clen = Math.hypot(cxn, cyn, czn);
    if (clen > 1e-6) {
      expect(nx).toBeCloseTo(cxn / clen, 4);
      expect(ny).toBeCloseTo(cyn / clen, 4);
      expect(nz).toBeCloseTo(czn / clen, 4);
    }
  }
}

async function readZipEntryText(zipBytes: Uint8Array, entryName: string): Promise<string | null> {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  let offset = 0;
  while (offset + 30 <= zipBytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const name = new TextDecoder().decode(zipBytes.subarray(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const payload = zipBytes.subarray(dataStart, dataStart + compSize);

    if (name === entryName) {
      if (method === 0) {
        return new TextDecoder().decode(payload);
      }
      if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        const writePromise = writer.write(payload as unknown as BufferSource).then(() => writer.close());
        const reader = ds.readable.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          total += value.length;
        }
        await writePromise;
        const out = new Uint8Array(total);
        let pos = 0;
        for (const c of chunks) {
          out.set(c, pos);
          pos += c.length;
        }
        return new TextDecoder().decode(out);
      }
      return null;
    }
    offset = dataStart + compSize;
  }
  return null;
}

describe('STL and 3MF exporters', () => {
  it('serializes non-indexed and indexed geometries to valid Binary STL', () => {
    const nonIndexed = new THREE.BoxGeometry(10, 10, 10).toNonIndexed();
    const indexed = weldGeometryVertices(nonIndexed);
    try {
      expect(nonIndexed.getIndex()).toBeNull();
      expect(indexed.getIndex()).not.toBeNull();

      verifyBinaryStl(nonIndexed, 'FloraCAD NonIndexed Test');
      verifyBinaryStl(indexed, 'FloraCAD Indexed Test');
    } finally {
      nonIndexed.dispose();
      indexed.dispose();
    }
  });

  it('serializes partsTo3MF and partsTo3MFAsync with PK header, basematerials, and XML escaping', async () => {
    const box = new THREE.BoxGeometry(10, 10, 10);
    const specialName = `Flower & "Stem" <1> 'Test'`;
    const parts = [
      {
        name: specialName,
        geometry: box,
        colorHex: '#d66d84',
      },
    ];

    try {
      const syncBytes = partsTo3MF(parts);
      expect(syncBytes[0]).toBe(0x50); // 'P'
      expect(syncBytes[1]).toBe(0x4b); // 'K'
      const syncModelXml = await readZipEntryText(syncBytes, '3D/3dmodel.model');
      expect(syncModelXml).not.toBeNull();
      expect(syncModelXml).toContain('<basematerials id="1">');
      expect(syncModelXml).not.toContain('<m:basematerials');
      expect(syncModelXml).toContain('Flower &amp; &quot;Stem&quot; &lt;1&gt; &apos;Test&apos;');

      const asyncBytes = await partsTo3MFAsync(parts);
      expect(asyncBytes[0]).toBe(0x50);
      expect(asyncBytes[1]).toBe(0x4b);
      const asyncModelXml = await readZipEntryText(asyncBytes, '3D/3dmodel.model');
      expect(asyncModelXml).not.toBeNull();
      expect(asyncModelXml).toContain('<basematerials id="1">');
      expect(asyncModelXml).toContain('Flower &amp; &quot;Stem&quot; &lt;1&gt; &apos;Test&apos;');
    } finally {
      box.dispose();
    }
  });
});
