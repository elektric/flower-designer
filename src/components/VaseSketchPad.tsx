import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, RotateCcw, Undo2, Check, X } from 'lucide-react';

interface VaseSketchPadProps {
  samples: number[];
  onChange: (samples: number[]) => void;
}

type SketchMode = 'freehand' | 'curves';

const BIN_COUNT = 64;
const HANDLE_COUNT = 12;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Converts a closed pointer stroke or polygon into 64 normalized radial multipliers around 0..2pi.
 */
function strokeToRadialSamples(points: [number, number][]): number[] {
  if (points.length < 3) return Array(BIN_COUNT).fill(1);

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

/**
 * Pulls a smooth cosine curve around a target bin index so dragging a handle deforms neighboring bins organically.
 */
function deformCurveAtBin(
  baseSamples: number[],
  targetBin: number,
  newMultiplier: number
): number[] {
  const n = baseSamples.length;
  const influenceRadius = Math.max(4, Math.round(n / HANDLE_COUNT) * 1.35);
  const currentAtTarget = baseSamples[targetBin] ?? 1;
  const delta = clamp(newMultiplier, 0.48, 1.55) - currentAtTarget;

  return baseSamples.map((val, idx) => {
    let dist = Math.abs(idx - targetBin);
    if (dist > n / 2) dist = n - dist;
    if (dist >= influenceRadius) return val;
    const weight = 0.5 * (1 + Math.cos((dist / influenceRadius) * Math.PI));
    return Number(clamp(val + delta * weight, 0.48, 1.55).toFixed(3));
  });
}

interface SketchCanvasProps {
  size: number;
  mode: SketchMode;
  samples: number[];
  onCommit: (nextSamples: number[], pushHistory?: boolean) => void;
}

const SketchCanvas: React.FC<SketchCanvasProps> = ({ size, mode, samples, onCommit }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [rawStroke, setRawStroke] = useState<[number, number][]>([]);
  const [pendingPoints, setPendingPoints] = useState<[number, number][]>([]);
  const [dragHandleIdx, setDragHandleIdx] = useState<number | null>(null);
  const dragStartSamplesRef = useRef<number[] | null>(null);
  const pointerDownPtRef = useRef<[number, number] | null>(null);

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
    const pts = pendingPoints.length > 0 ? pendingPoints : rawStroke;
    if (pts.length < 2) return '';
    return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  }, [rawStroke, pendingPoints]);

  const handles = useMemo(() => {
    if (mode !== 'curves') return [];
    return Array.from({ length: HANDLE_COUNT }, (_, hIdx) => {
      const bin = Math.round((hIdx / HANDLE_COUNT) * activeSamples.length) % activeSamples.length;
      const phi = (bin / activeSamples.length) * Math.PI * 2;
      const r = clamp(activeSamples[bin], 0.48, 1.55) * refR;
      return {
        hIdx,
        bin,
        x: center + r * Math.cos(phi),
        y: center + r * Math.sin(phi),
      };
    });
  }, [mode, activeSamples, center, refR]);

  const getLocalPt = (e: React.PointerEvent<SVGSVGElement>): [number, number] => {
    const rect = svgRef.current!.getBoundingClientRect();
    return [
      clamp(e.clientX - rect.left, 4, size - 4),
      clamp(e.clientY - rect.top, 4, size - 4),
    ];
  };

  const finalizePendingPoints = (pts: [number, number][]) => {
    if (pts.length >= 3) {
      onCommit(strokeToRadialSamples(pts), true);
    }
    setPendingPoints([]);
    setRawStroke([]);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getLocalPt(e);
    if (mode === 'curves') {
      // Find nearest control handle within hit radius
      let bestIdx = -1;
      let bestDist = 18;
      for (const h of handles) {
        const d = Math.hypot(pt[0] - h.x, pt[1] - h.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = h.hIdx;
        }
      }
      if (bestIdx >= 0) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragStartSamplesRef.current = [...activeSamples];
        setDragHandleIdx(bestIdx);
      }
      return;
    }

    // Freehand / click-to-place mode
    if (pendingPoints.length >= 3) {
      const [sx, sy] = pendingPoints[0];
      if (Math.hypot(pt[0] - sx, pt[1] - sy) <= 12) {
        finalizePendingPoints(pendingPoints);
        return;
      }
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    pointerDownPtRef.current = pt;
    setDrawing(true);
    setRawStroke([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getLocalPt(e);
    if (mode === 'curves' && dragHandleIdx !== null && dragStartSamplesRef.current) {
      const h = handles[dragHandleIdx];
      if (!h) return;
      const dist = Math.hypot(pt[0] - center, pt[1] - center);
      const mult = clamp(dist / refR, 0.48, 1.55);
      const updated = deformCurveAtBin(dragStartSamplesRef.current, h.bin, mult);
      onCommit(updated, false);
      return;
    }

    if (!drawing) return;
    setRawStroke((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 3) return prev;
      return [...prev, pt];
    });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode === 'curves') {
      if (dragHandleIdx !== null && dragStartSamplesRef.current) {
        onCommit(activeSamples, true);
      }
      setDragHandleIdx(null);
      dragStartSamplesRef.current = null;
      return;
    }

    if (!drawing) return;
    setDrawing(false);
    const downPt = pointerDownPtRef.current;
    const upPt = getLocalPt(e);
    const movedDist = downPt ? Math.hypot(upPt[0] - downPt[0], upPt[1] - downPt[1]) : 0;

    if (rawStroke.length >= 6 && movedDist >= 10) {
      // Continuous freehand drag stroke -> finalize immediately
      onCommit(strokeToRadialSamples(rawStroke), true);
      setPendingPoints([]);
    } else if (downPt) {
      // Short click -> add point to click-to-finalize polygon
      setPendingPoints((prev) => [...prev, downPt]);
    }
    setRawStroke([]);
    pointerDownPtRef.current = null;
  };

  return (
    <div className="sketch-canvas-wrap">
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
        {pendingPoints.map(([px, py], i) => (
          <circle
            key={i}
            cx={px}
            cy={py}
            r={i === 0 ? 5.5 : 3.5}
            fill={i === 0 ? '#6fc98b' : '#f3c478'}
            stroke="#0f1216"
            strokeWidth={1.5}
          />
        ))}
        {handles.map((h) => (
          <circle
            key={h.hIdx}
            cx={h.x}
            cy={h.y}
            r={dragHandleIdx === h.hIdx ? 6.5 : 4.8}
            className={`sketch-curve-handle ${dragHandleIdx === h.hIdx ? 'active' : ''}`}
          />
        ))}
      </svg>

      {mode === 'freehand' && pendingPoints.length > 0 && (
        <div className="sketch-finalize-bar">
          <span className="sketch-pts-count">{pendingPoints.length} pts</span>
          <button
            type="button"
            className="btn-primary sketch-finalize-btn"
            disabled={pendingPoints.length < 3}
            onClick={() => finalizePendingPoints(pendingPoints)}
            title="Close loop and apply drawn shape"
          >
            <Check size={12} />
            <span>Finalize Shape</span>
          </button>
          <button
            type="button"
            className="btn-secondary sketch-finalize-btn"
            onClick={() => setPendingPoints([])}
            title="Discard pending points"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
};

export const VaseSketchPad: React.FC<VaseSketchPadProps> = ({ samples, onChange }) => {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<SketchMode>('freehand');
  const [history, setHistory] = useState<number[][]>([]);
  const modalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const container = modalRef.current;

    if (container) {
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setExpanded(false);
        return;
      }
      if (e.key === 'Tab' && container) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !container.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !container.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [expanded]);

  const activeSamples = samples.length >= 3 ? samples : Array(BIN_COUNT).fill(1);

  const commitSamples = (next: number[], pushHistory = true) => {
    if (pushHistory) {
      setHistory((prev) => [...prev.slice(-14), activeSamples]);
    }
    onChange(next);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    onChange(prev);
  };

  const handleReset = () => {
    commitSamples(makePresetShape('circle'), true);
  };

  const modeAndActionsBar = (
    <div className="sketch-mode-bar">
      <div className="segmented-group" style={{ flex: 1 }}>
        <button
          type="button"
          className={`seg-btn ${mode === 'freehand' ? 'active' : ''}`}
          onClick={() => setMode('freehand')}
          title="Drag to draw freehand, or click points and press Finalize"
        >
          Freehand / Click
        </button>
        <button
          type="button"
          className={`seg-btn ${mode === 'curves' ? 'active' : ''}`}
          onClick={() => setMode('curves')}
          title="Drag 12 smooth control handles around the cross-section"
        >
          Drag Curves
        </button>
      </div>
      <button
        type="button"
        className="btn-secondary sketch-icon-btn"
        onClick={handleUndo}
        disabled={history.length === 0}
        title="Undo last sketch change"
      >
        <Undo2 size={12} />
      </button>
      <button
        type="button"
        className="btn-secondary sketch-icon-btn"
        onClick={handleReset}
        title="Reset cross-section to circle"
      >
        <RotateCcw size={12} />
      </button>
    </div>
  );

  const quickButtons = (
    <div className="sketch-quick-row">
      <button
        type="button"
        className="seg-btn"
        onClick={() => commitSamples(makePresetShape('circle'), true)}
      >
        Circle
      </button>
      <button
        type="button"
        className="seg-btn"
        onClick={() => commitSamples(makePresetShape('star'), true)}
      >
        Star
      </button>
      <button
        type="button"
        className="seg-btn"
        onClick={() => commitSamples(makePresetShape('scallop'), true)}
      >
        Scallop
      </button>
      <button
        type="button"
        className="seg-btn"
        onClick={() => commitSamples(makePresetShape('rounded_sq'), true)}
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

        {modeAndActionsBar}
        <SketchCanvas size={188} mode={mode} samples={samples} onCommit={commitSamples} />
        {quickButtons}

        <div className="param-hint">
          {mode === 'freehand'
            ? 'Drag a closed loop, or click points and click Finalize (or the green start dot).'
            : 'Drag any of the 12 curve handles to sculpt the vase cross-section smoothly.'}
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
          <div ref={modalRef} className="sketch-modal" tabIndex={-1}>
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
            {modeAndActionsBar}
            <SketchCanvas size={420} mode={mode} samples={samples} onCommit={commitSamples} />
            {quickButtons}
            <div className="param-hint">
              {mode === 'freehand'
                ? 'Drag a loop or click points then click Finalize Shape. Changes update the 3D vase live.'
                : 'Drag any curve handle to smoothly sculpt the vase wall.'}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
