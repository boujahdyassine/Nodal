import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { DESIGN_TOKENS, isLightHex } from '../../core/theme';

/* ── Recordly Pill Toggle Switch with Spring Thumb ───────────────── */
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
            <div className="text-[12.5px] font-medium text-[var(--text-primary)] leading-tight truncate">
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
        className={`relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-panel-solid)] disabled:opacity-45 cursor-pointer transition-colors duration-[150ms] ${
          checked
            ? 'bg-[var(--accent)]'
            : 'bg-[var(--bg-surface-3)] shadow-[inset_0_0_0_1px_var(--border-hairline)]'
        }`}
      >
        <span
          className="absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.22),0_0_0_0.5px_rgba(0,0,0,0.06)]"
          style={{
            transform: checked ? 'translateX(16px)' : 'translateX(0px)',
            transition: 'transform var(--ui-spring), background-color var(--ui-feedback)',
          }}
        />
      </button>
    </div>
  );
}

/* ── Recordly Segmented Control with Spring Sliding Highlight ────── */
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
  tone?: 'neutral' | 'accent';
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  tone = 'neutral',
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
  const indicatorBg =
    tone === 'accent'
      ? 'bg-[var(--accent-soft)] shadow-[inset_0_0_0_1px_rgba(0,111,238,0.22)]'
      : 'bg-[var(--bg-surface-3)] dark:bg-[#2d2d32] shadow-[0_1px_2px_rgba(0,0,0,0.08)]';

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative flex items-center p-[3px] rounded-[11px] bg-[var(--bg-input)] squircle-control ${hClass}`}
    >
      {indicator.width > 0 && (
        <span
          aria-hidden="true"
          className={`absolute top-[3px] bottom-[3px] rounded-[8px] ${indicatorBg}`}
          style={{
            transform: `translateX(${indicator.left - 3}px)`,
            width: indicator.width,
            transition: 'transform var(--ui-spring), width var(--ui-spring)',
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
            className={`relative z-10 flex-1 flex items-center justify-center gap-1.5 h-full px-2 rounded-[8px] text-[12px] font-medium whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              active
                ? tone === 'accent'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
            style={{ transition: 'color var(--ui-feedback)' }}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Recordly 5px Slider with 26×17px White Capsule Thumb ────────── */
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
  const [dragging, setDragging] = useState(false);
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
        data-dragging={dragging ? 'true' : undefined}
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
          setDragging(true);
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
          setDragging(false);
          updateFromClientX(e.clientX, true);
        }}
        className="recordly-slider relative h-[20px] flex items-center cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-full mx-[11px]"
      >
        {/* Full hit area extending over capsule end caps */}
        <div className="absolute -inset-x-[11px] inset-y-0" />
        <div className="relative w-full h-[5px] rounded-full bg-[var(--bg-surface-3)] overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div
          className="recordly-slider-thumb absolute top-1/2 w-[24px] h-[16px] -translate-y-1/2 -translate-x-1/2 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.22),inset_0_0_0_1px_rgba(0,0,0,0.08)] pointer-events-none"
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/* ── Recordly 36px Icon Button with Subtle Magnetic Surface Pull ─── */
interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  label: string;
  size?: 'sm' | 'md';
  danger?: boolean;
  tooltipSide?: 'right' | 'top' | 'bottom';
  showTooltip?: boolean;
  magnetic?: boolean;
}

export function IconButton({
  active = false,
  label,
  size = 'md',
  danger = false,
  tooltipSide = 'bottom',
  showTooltip = true,
  magnetic = true,
  className = '',
  children,
  ...rest
}: IconButtonProps) {
  const dim = size === 'sm' ? 'w-8 h-8 rounded-[9px]' : 'w-9 h-9 rounded-[10px]';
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
      data-recordly-btn={magnetic ? '' : undefined}
      className={`group relative inline-flex items-center justify-center shrink-0 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${dim} ${
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
          : danger
            ? 'text-[var(--danger)] hover:bg-[var(--danger-soft)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
      } ${className}`}
      style={{
        transition:
          'color var(--ui-feedback), background-color var(--ui-feedback), transform var(--ui-pointer)',
      }}
      {...rest}
    >
      {children}
      {showTooltip && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-[8px] px-2 py-1 text-[11px] font-medium bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-[var(--shadow-2)] opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 ${tipPos}`}
          style={{
            transition: 'opacity var(--ui-feedback), transform var(--ui-feedback)',
          }}
        >
          {label}
        </span>
      )}
    </button>
  );
}

/* ── Recordly 5-Column Glass-Rim Swatch Grid ─────────────────────── */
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
      <div className="grid grid-cols-5 gap-2">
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
              className={`recordly-glass-rim squircle-swatch relative aspect-[4/3] w-full flex items-center justify-center hover:scale-[1.04] active:scale-[0.95] cursor-pointer focus-visible:outline-none ${
                selected
                  ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-panel-solid)]'
                  : ''
              }`}
              title={hex}
            >
              {selected && (
                <Check
                  className="w-3.5 h-3.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]"
                  style={{ color: light ? '#252527' : '#FFFFFF' }}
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
