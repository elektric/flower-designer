import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronRight, HelpCircle, Lock } from 'lucide-react';

export const InfoTooltip: React.FC<{ text: string }> = ({ text }) => {
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; placeAbove: boolean } | null>(null);

  const show = () => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const bubbleW = 240;
    const margin = 12;
    const left = Math.min(
      Math.max(margin, rect.left - 8),
      window.innerWidth - bubbleW - margin
    );
    const placeAbove = rect.bottom + 110 > window.innerHeight;
    const top = placeAbove ? rect.top - 8 : rect.bottom + 6;
    setPos({ left, top, placeAbove });
  };

  const hide = () => setPos(null);

  return (
    <span
      ref={wrapRef}
      className="info-tip-wrap"
      tabIndex={0}
      aria-label={text}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      <HelpCircle size={12} className="info-tip-icon" />
      {pos && (
        <span
          className={`info-tip-bubble visible ${pos.placeAbove ? 'above' : ''}`}
          role="tooltip"
          style={{
            left: `${pos.left}px`,
            top: `${pos.top}px`,
          }}
        >
          {text}
        </span>
      )}
    </span>
  );
};

export interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  hint?: string;
  tooltip?: string;
  locked?: boolean;
  onChange: (val: number) => void;
}

export const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  hint,
  tooltip,
  locked = false,
  onChange,
}) => {
  const decimals = Number.isInteger(step) ? 0 : step < 0.1 ? 2 : 1;
  const displayVal = value.toFixed(decimals);
  const clampStep = (next: number) => {
    const clamped = Math.min(max, Math.max(min, next));
    return Number(clamped.toFixed(Math.max(decimals, 2)));
  };
  return (
    <div className="param-row">
      <div className="param-header">
        <span className="param-label">
          {label}
          {locked && <Lock size={11} className="inline-lock-icon" />}
          {tooltip && <InfoTooltip text={tooltip} />}
        </span>
        <span className="param-value">
          {displayVal}
          {unit}
        </span>
      </div>
      <div className="slider-stepper-row">
        <button
          type="button"
          className="slider-step-btn"
          onClick={() => onChange(clampStep(value - step))}
          disabled={value <= min + 1e-9}
          title={`Decrease ${label} by ${step}${unit}`}
          aria-label={`Decrease ${label}`}
        >
          −
        </button>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={Math.min(max, Math.max(min, value))}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="param-slider"
        />
        <button
          type="button"
          className="slider-step-btn"
          onClick={() => onChange(clampStep(value + step))}
          disabled={value >= max - 1e-9}
          title={`Increase ${label} by ${step}${unit}`}
          aria-label={`Increase ${label}`}
        >
          +
        </button>
      </div>
      {hint && <div className="param-hint">{hint}</div>}
    </div>
  );
};

export interface SectionProps {
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string;
  children: React.ReactNode;
}

export const Section: React.FC<SectionProps> = ({
  title,
  icon,
  defaultOpen = true,
  badge,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="control-section">
      <button
        type="button"
        className="section-toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <div className="section-toggle-left">
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          <span className="section-icon">{icon}</span>
          <span className="section-title">{title}</span>
        </div>
        {badge && <span className="section-badge">{badge}</span>}
      </button>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
};
