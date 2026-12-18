import { describe, expect, it } from 'vitest';
import { buildAnalyzedGeometry, createMeshBuilder, MeshBuilder } from '../src/geometry/meshUtils';

function addClosedBox(builder: MeshBuilder, size = 20): void {
  const h = size * 0.5;
  const p000: [number, number, number] = [-h, -h, 0];
  const p100: [number, number, number] = [h, -h, 0];
  const p110: [number, number, number] = [h, h, 0];
  const p010: [number, number, number] = [-h, h, 0];
  const p001: [number, number, number] = [-h, -h, size];
  const p101: [number, number, number] = [h, -h, size];
  const p111: [number, number, number] = [h, h, size];
  const p011: [number, number, number] = [-h, h, size];

  // Bottom (Z = 0, outward normal -Z)
  builder.addQuad(p000, p010, p110, p100);
  // Top (Z = size, outward normal +Z)
  builder.addQuad(p001, p101, p111, p011);
  // Front (-Y)
  builder.addQuad(p000, p100, p101, p001);
  // Back (+Y)
  builder.addQuad(p110, p010, p011, p111);
  // Left (-X)
  builder.addQuad(p010, p000, p001, p011);
  // Right (+X)
  builder.addQuad(p100, p110, p111, p101);
}

const DEFAULT_ANALYZE_OPTS = {
  maxOverhangDeg: 45,
  nozzleDiameter: 0.4,
  minWallMm: 1.2,
  flatBaseRadiusMm: 10,
  supportFreeLock: false,
};

describe('buildAnalyzedGeometry', () => {
  it('returns isWatertight: true on a closed solid', () => {
    const builder = createMeshBuilder();
    addClosedBox(builder, 20);

    const { geometry, report } = buildAnalyzedGeometry(builder, DEFAULT_ANALYZE_OPTS);
    try {
      expect(report.isWatertight).toBe(true);
      expect(report.triangleCount).toBe(12);
      expect(report.volumeCm3).toBeCloseTo(8.0, 1);
      expect(geometry.boundingBox?.min.z).toBeGreaterThanOrEqual(-0.05);
    } finally {
      geometry.dispose();
    }
  });

  it('returns isWatertight: false on a mesh with a missing face (open boundary edge)', () => {
    const builder = createMeshBuilder();
    addClosedBox(builder, 20);
    // Remove the last triangle (9 floats = 3 vertices) to create an open boundary
    builder.positions.splice(builder.positions.length - 9, 9);
    builder.isInternalTri.pop();

    const { geometry, report } = buildAnalyzedGeometry(builder, DEFAULT_ANALYZE_OPTS);
    try {
      expect(report.isWatertight).toBe(false);
      expect(report.triangleCount).toBe(11);
    } finally {
      geometry.dispose();
    }
  });
});
