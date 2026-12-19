import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { DESIGN_TOKENS, isLightHex } from '../../core/theme';

/* ── Pill Toggle Switch with Animated Knob ───────────────────────── */
interface PillToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function PillToggle({
  checked,
  onChange,
  label,
  description,
  disabled,
  ariaLabel,
}: PillToggleProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      {(label || description) && (
        <div className="min-w-0">
          {label && (
            <div className="text-[13px] font-medium text-[var(--text-primary)] leading-tight truncate">
              {label}
            </div>
          )}
          {description && (
            <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
              {description}
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel ?? label ?? 'Toggle'}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        style={{
          width: DESIGN_TOKENS.sizes.toggleW,
          height: DESIGN_TOKENS.sizes.toggleH,
        }}
        className={`relative shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] disabled:opacity-45 cursor-pointer ${
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--bg-input)] border border-[var(--border-hairline)]'
        }`}
      >
        <span
          className="absolute top-[2px] left-[2px] h-[20px] w-[20px] rounded-full bg-white shadow-[0_2px_5px_rgba(0,0,0,0.28)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            transform: checked ? 'translateX(16px)' : 'translateX(0px)',
          }}
        />
      </button>
    </div>
  );
}

/* ── Segmented Control with Sliding Indicator ────────────────────── */
export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 3,
    width: 0,
  });

  useLayoutEffect(() => {
    const active = btnRefs.current[value];
    const container = containerRef.current;
    if (active && container) {
      const cRect = container.getBoundingClientRect();
      const aRect = active.getBoundingClientRect();
      setIndicator({
        left: aRect.left - cRect.left,
        width: aRect.width,
      });
    }
  }, [value, options.length]);

  useEffect(() => {
    const handleResize = () => {
      const active = btnRefs.current[value];
      const container = containerRef.current;
      if (active && container) {
        const cRect = container.getBoundingClientRect();
        const aRect = active.getBoundingClientRect();
        setIndicator({ left: aRect.left - cRect.left, width: aRect.width });
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [value]);

  const hClass = size === 'sm' ? 'h-[30px]' : 'h-[34px]';

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative flex items-center p-[3px] rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] ${hClass}`}
    >
      {indicator.width > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-[3px] bottom-[3px] rounded-[9px] bg-[var(--bg-panel-solid)] shadow-[0_2px_8px_rgba(0,0,0,0.18)] border border-[var(--border-hairline)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            transform: `translateX(${indicator.left - 3}px)`,
            width: indicator.width,
          }}
        />
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 flex-1 flex items-center justify-center gap-1.5 h-full px-2 rounded-[9px] text-[12px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Thick Apple-Style Slider ────────────────────────────────────── */
interface ThickSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
}

export function ThickSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  onCommit,
}: ThickSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  const updateFromClientX = (clientX: number, commit = false) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const raw = min + ratio * (max - min);
    const snapped = Math.round(raw / step) * step;
    const clamped = Number(Math.min(max, Math.max(min, snapped)).toFixed(2));
    onChange(clamped);
    if (commit) onCommit?.(clamped);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-[var(--text-secondary)] font-medium">{label}</span>
        <span className="font-mono-nums text-[var(--text-primary)] text-[11px]">
          {Number.isInteger(step) ? Math.round(value) : value.toFixed(step < 0.25 ? 2 : 1)}
          {unit}
        </span>
      </div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            const next = Math.min(max, Number((value + step).toFixed(2)));
            onChange(next);
            onCommit?.(next);
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            const next = Math.max(min, Number((value - step).toFixed(2)));
            onChange(next);
            onCommit?.(next);
          }
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          draggingRef.current = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX, false);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientX(e.clientX, false);
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          updateFromClientX(e.clientX, true);
        }}
        className="relative h-[22px] flex items-center cursor-pointer touch-none group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-full"
      >
        <div className="relative w-full h-[6px] rounded-full bg-[var(--bg-input)] border border-[var(--border-hairline)] overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div
          className="absolute top-1/2 h-[18px] w-[18px] -translate-y-1/2 -translate-x-1/2 rounded-full bg-white border border-black/10 shadow-[0_2px_7px_rgba(0,0,0,0.35)] transition-transform duration-100 group-active:scale-110"
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/* ── Rounded 40px Icon Button with Press-Scale Feedback ──────────── */
interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  label: string;
  size?: 'sm' | 'md';
  danger?: boolean;
  tooltipSide?: 'right' | 'top' | 'bottom';
  showTooltip?: boolean;
}

export function IconButton({
  active = false,
  label,
  size = 'md',
  danger = false,
  tooltipSide = 'bottom',
  showTooltip = true,
  className = '',
  children,
  ...rest
}: IconButtonProps) {
  const dim = size === 'sm' ? 'w-8 h-8 rounded-[10px]' : 'w-10 h-10 rounded-[12px]';
  const tipPos =
    tooltipSide === 'right'
      ? 'left-full ml-3 top-1/2 -translate-y-1/2'
      : tooltipSide === 'top'
        ? 'bottom-full mb-2.5 left-1/2 -translate-x-1/2'
        : 'top-full mt-2 left-1/2 -translate-x-1/2';

  return (
    <button
      type="button"
      aria-label={label}
      title={!showTooltip ? label : undefined}
      className={`group relative inline-flex items-center justify-center shrink-0 transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${dim} ${
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25'
          : danger
            ? 'text-[var(--danger)] hover:bg-[var(--danger-soft)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
      } ${className}`}
      {...rest}
    >
      {children}
      {showTooltip && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-medium bg-[var(--bg-panel-solid)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-[var(--shadow-2)] opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 ${tipPos}`}
        >
          {label}
        </span>
      )}
    </button>
  );
}

/* ── Rounded Color Swatch Grid ───────────────────────────────────── */
interface ColorSwatchGridProps {
  colors: string[];
  value?: string;
  onChange: (color: string | undefined) => void;
  allowClear?: boolean;
}

export function ColorSwatchGrid({
  colors,
  value,
  onChange,
  allowClear = true,
}: ColorSwatchGridProps) {
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-6 gap-2">
        {colors.map((hex) => {
          const selected = value?.toLowerCase() === hex.toLowerCase();
          const light = isLightHex(hex);
          return (
            <button
              key={hex}
              type="button"
              aria-label={`Color ${hex}`}
              aria-pressed={selected}
              onClick={() => onChange(selected && allowClear ? undefined : hex)}
              style={{
                backgroundColor: hex,
                borderRadius: DESIGN_TOKENS.radii.swatch,
              }}
              className={`relative h-8 w-full flex items-center justify-center transition-transform duration-150 hover:scale-[1.06] active:scale-[0.95] cursor-pointer focus-visible:outline-none ${
                selected
                  ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-panel-solid)]'
                  : 'border border-white/10'
              }`}
            >
              {selected && (
                <Check
                  className="w-3.5 h-3.5"
                  style={{ color: light ? '#1D1D1F' : '#FFFFFF' }}
                  strokeWidth={2.5}
                />
              )}
            </button>
          );
        })}
      </div>
      {allowClear && value && (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
        >
          Reset to automatic depth color
        </button>
      )}
    </div>
  );
}
