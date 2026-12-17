import React, { useState } from 'react';
import { ChevronDown, ChevronRight, HelpCircle, Lock } from 'lucide-react';

export const InfoTooltip: React.FC<{ text: string }> = ({ text }) => (
  <span className="info-tip-wrap" tabIndex={0} aria-label={text}>
    <HelpCircle size={12} className="info-tip-icon" />
    <span className="info-tip-bubble" role="tooltip">
      {text}
    </span>
  </span>
);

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
  const displayVal = Number.isInteger(step) ? value.toFixed(0) : value.toFixed(step < 0.1 ? 2 : 1);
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
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="param-slider"
      />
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
