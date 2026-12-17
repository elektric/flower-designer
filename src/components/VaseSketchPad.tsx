import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, X } from 'lucide-react';

interface VaseSketchPadProps {
  samples: number[];
  onChange: (samples: number[]) => void;
}

const BIN_COUNT = 64;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Converts a freehand closed pointer stroke into 64 normalized radial multipliers around 0..2pi.
 */
function strokeToRadialSamples(points: [number, number][]): number[] {
  if (points.length < 4) return Array(BIN_COUNT).fill(1);

  let cx = 0;
  let cy = 0;
  for (const [x, y] of points) {
    cx += x;
    cy += y;
  }
  cx /= points.length;
  cy /= points.length;

  const sums = new Float64Array(BIN_COUNT);
  const counts = new Int32Array(BIN_COUNT);

  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    const segLen = Math.hypot(bx - ax, by - ay);
    const subSteps = Math.max(1, Math.ceil(segLen / 3));
    for (let s = 0; s < subSteps; s++) {
      const t = s / subSteps;
      const px = ax + (bx - ax) * t - cx;
      const py = ay + (by - ay) * t - cy;
      const r = Math.hypot(px, py);
      let ang = Math.atan2(py, px);
      if (ang < 0) ang += Math.PI * 2;
      const bin = Math.min(BIN_COUNT - 1, Math.floor((ang / (Math.PI * 2)) * BIN_COUNT));
      sums[bin] += r;
      counts[bin]++;
    }
  }

  const raw = new Float64Array(BIN_COUNT);
  const populated: number[] = [];
  for (let i = 0; i < BIN_COUNT; i++) {
    if (counts[i] > 0) {
      raw[i] = sums[i] / counts[i];
      populated.push(i);
    }
  }
  if (populated.length === 0) return Array(BIN_COUNT).fill(1);

  for (let i = 0; i < BIN_COUNT; i++) {
    if (counts[i] > 0) continue;
    let prev = populated[populated.length - 1];
    let next = populated[0];
    for (let p = 0; p < populated.length; p++) {
      if (populated[p] > i) {
        next = populated[p];
        prev = populated[(p - 1 + populated.length) % populated.length];
        break;
      }
    }
    const span = (next - prev + BIN_COUNT) % BIN_COUNT || 1;
    const dist = (i - prev + BIN_COUNT) % BIN_COUNT;
    const frac = dist / span;
    raw[i] = raw[prev] + (raw[next] - raw[prev]) * frac;
  }

  let mean = 0;
  for (let i = 0; i < BIN_COUNT; i++) mean += raw[i];
  mean = mean / BIN_COUNT || 1;

  const normalized = new Array<number>(BIN_COUNT);
  for (let i = 0; i < BIN_COUNT; i++) {
    const prev = raw[(i - 1 + BIN_COUNT) % BIN_COUNT];
    const next = raw[(i + 1) % BIN_COUNT];
    const smoothed = (prev + raw[i] * 2 + next) / 4;
    normalized[i] = Number(clamp(smoothed / mean, 0.48, 1.55).toFixed(3));
  }
  return normalized;
}

function makePresetShape(kind: 'circle' | 'star' | 'scallop' | 'rounded_sq'): number[] {
  const out: number[] = [];
  for (let i = 0; i < BIN_COUNT; i++) {
    const phi = (i / BIN_COUNT) * Math.PI * 2;
    if (kind === 'star') {
      out.push(Number((1.0 + 0.28 * Math.cos(5 * phi)).toFixed(3)));
    } else if (kind === 'scallop') {
      out.push(Number((0.96 + 0.14 * Math.abs(Math.sin(4 * phi))).toFixed(3)));
    } else if (kind === 'rounded_sq') {
      const c = Math.abs(Math.cos(phi));
      const s = Math.abs(Math.sin(phi));
      const r = 1 / Math.pow(Math.pow(c, 3.2) + Math.pow(s, 3.2), 1 / 3.2);
      out.push(Number(clamp(r * 0.9, 0.65, 1.35).toFixed(3)));
    } else {
      out.push(1.0);
    }
  }
  return out;
}

interface SketchCanvasProps {
  size: number;
  samples: number[];
  onChange: (samples: number[]) => void;
}

const SketchCanvas: React.FC<SketchCanvasProps> = ({ size, samples, onChange }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [rawStroke, setRawStroke] = useState<[number, number][]>([]);

  const center = size / 2;
  const refR = size * 0.29;
  const activeSamples = samples.length >= 3 ? samples : Array(BIN_COUNT).fill(1);

  const polygonPoints = useMemo(() => {
    return activeSamples
      .map((mult, idx) => {
        const phi = (idx / activeSamples.length) * Math.PI * 2;
        const r = clamp(mult, 0.45, 1.65) * refR;
        return `${(center + r * Math.cos(phi)).toFixed(1)},${(center + r * Math.sin(phi)).toFixed(1)}`;
      })
      .join(' ');
  }, [activeSamples, center, refR]);

  const rawPath = useMemo(() => {
    if (rawStroke.length < 2) return '';
    return rawStroke
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
      .join(' ');
  }, [rawStroke]);

  const getLocalPt = (e: React.PointerEvent<SVGSVGElement>): [number, number] => {
    const rect = svgRef.current!.getBoundingClientRect();
    return [
      clamp(e.clientX - rect.left, 4, size - 4),
      clamp(e.clientY - rect.top, 4, size - 4),
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLocalPt(e);
    setDrawing(true);
    setRawStroke([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawing) return;
    const pt = getLocalPt(e);
    setRawStroke((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 3) return prev;
      return [...prev, pt];
    });
  };

  const handlePointerUp = () => {
    if (!drawing) return;
    setDrawing(false);
    if (rawStroke.length >= 6) {
      onChange(strokeToRadialSamples(rawStroke));
    }
    setRawStroke([]);
  };

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="sketch-pad-svg"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <line x1={center} y1={8} x2={center} y2={size - 8} className="sketch-axis" />
      <line x1={8} y1={center} x2={size - 8} y2={center} className="sketch-axis" />
      <circle cx={center} cy={center} r={refR} className="sketch-ref-circle" />
      <polygon points={polygonPoints} className="sketch-shape-fill" />
      {rawPath && <path d={rawPath} className="sketch-live-stroke" />}
    </svg>
  );
};

export const VaseSketchPad: React.FC<VaseSketchPadProps> = ({ samples, onChange }) => {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const quickButtons = (
    <div className="sketch-quick-row">
      <button type="button" className="seg-btn" onClick={() => onChange(makePresetShape('circle'))}>
        Circle
      </button>
      <button type="button" className="seg-btn" onClick={() => onChange(makePresetShape('star'))}>
        Star
      </button>
      <button type="button" className="seg-btn" onClick={() => onChange(makePresetShape('scallop'))}>
        Scallop
      </button>
      <button
        type="button"
        className="seg-btn"
        onClick={() => onChange(makePresetShape('rounded_sq'))}
      >
        Square
      </button>
    </div>
  );

  return (
    <>
      <div className="sketch-pad-wrap">
        <div className="sketch-toolbar">
          <span className="param-label">Cross-Section Sketch</span>
          <button
            type="button"
            className="btn-secondary sketch-expand-btn"
            onClick={() => setExpanded(true)}
            title="Pop out larger drawing pad"
          >
            <Maximize2 size={12} />
            <span>Pop Out</span>
          </button>
        </div>

        <SketchCanvas size={188} samples={samples} onChange={onChange} />
        {quickButtons}

        <div className="param-hint">
          Draw a closed loop around the center (or pick a starter) to extrude your vase.
        </div>
      </div>

      {expanded && (
        <div
          className="sketch-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Vase Cross-Section Sketch Pad"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
        >
          <div className="sketch-modal">
            <div className="sketch-modal-header">
              <span>Draw Vase Cross-Section</span>
              <button
                type="button"
                className="btn-secondary sketch-close-btn"
                onClick={() => setExpanded(false)}
              >
                <X size={14} />
                <span>Done</span>
              </button>
            </div>
            <SketchCanvas size={420} samples={samples} onChange={onChange} />
            {quickButtons}
            <div className="param-hint">
              Draw any closed shape around the center. Changes update the 3D vase live.
            </div>
          </div>
        </div>
      )}
    </>
  );
};
