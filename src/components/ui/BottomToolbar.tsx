import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  CircleDot,
  ListTree,
  Map as MapIcon,
  Maximize2,
  Minus,
  Move,
  Plus,
} from 'lucide-react';
import type { LayoutMode } from '../../core/types';
import { IconButton } from '../widgets/CustomWidgets';

interface BottomToolbarProps {
  zoom: number;
  layoutMode: LayoutMode;
  showMinimap: boolean;
  showOutlineStrip: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitView: () => void;
  onChangeLayout: (mode: LayoutMode) => void;
  onToggleMinimap: () => void;
  onToggleOutlineStrip: () => void;
}

const LAYOUT_OPTIONS: Array<{ id: LayoutMode; label: string; short: string; icon: React.ReactNode }> = [
  { id: 'manual', label: 'Manual positioning', short: 'Manual', icon: <Move className="w-3.5 h-3.5" /> },
  { id: 'tree-lr', label: 'Tree left-to-right', short: 'LR', icon: <ArrowRight className="w-3.5 h-3.5" /> },
  { id: 'tree-td', label: 'Tree top-down', short: 'TD', icon: <ArrowDown className="w-3.5 h-3.5" /> },
  { id: 'radial', label: 'Radial mind map', short: 'Radial', icon: <CircleDot className="w-3.5 h-3.5" /> },
];

export function BottomToolbar({
  zoom,
  layoutMode,
  showMinimap,
  showOutlineStrip,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitView,
  onChangeLayout,
  onToggleMinimap,
  onToggleOutlineStrip,
}: BottomToolbarProps) {
  const segRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({ left: 3, width: 0 });

  useLayoutEffect(() => {
    const active = btnRefs.current[layoutMode];
    const container = segRef.current;
    if (active && container) {
      const cRect = container.getBoundingClientRect();
      const aRect = active.getBoundingClientRect();
      setIndicator({ left: aRect.left - cRect.left, width: aRect.width });
    }
  }, [layoutMode]);

  useEffect(() => {
    const onResize = () => {
      const active = btnRefs.current[layoutMode];
      const container = segRef.current;
      if (active && container) {
        const cRect = container.getBoundingClientRect();
        const aRect = active.getBoundingClientRect();
        setIndicator({ left: aRect.left - cRect.left, width: aRect.width });
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [layoutMode]);

  return (
    <div className="glass-bar fixed bottom-4 left-1/2 -translate-x-1/2 z-40 h-[44px] px-1.5 rounded-full flex items-center gap-0.5">
      <IconButton size="sm" label="Zoom out" tooltipSide="top" onClick={onZoomOut} className="rounded-full">
        <Minus className="w-3.5 h-3.5" />
      </IconButton>
      <button
        type="button"
        onClick={onResetZoom}
        title="Reset zoom to 100% (Ctrl+0)"
        className="px-2 h-7 min-w-[50px] rounded-full text-[12px] font-mono-nums font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        style={{ transition: 'background-color var(--ui-feedback)' }}
      >
        {Math.round(zoom * 100)}%
      </button>
      <IconButton size="sm" label="Zoom in" tooltipSide="top" onClick={onZoomIn} className="rounded-full">
        <Plus className="w-3.5 h-3.5" />
      </IconButton>

      <div className="w-px h-4 bg-[var(--border-hairline)] mx-1" />

      <IconButton size="sm" label="Fit to view (F)" tooltipSide="top" onClick={onFitView} className="rounded-full">
        <Maximize2 className="w-[14px] h-[14px]" />
      </IconButton>

      <div className="w-px h-4 bg-[var(--border-hairline)] mx-1 hidden sm:block" />

      {/* Layout segmented control with Recordly spring sliding active pill */}
      <div
        ref={segRef}
        className="relative hidden sm:flex items-center gap-0.5 p-[3px] rounded-full bg-[var(--bg-input)]"
      >
        {indicator.width > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-[3px] bottom-[3px] rounded-full bg-[var(--accent)] shadow-[0_2px_8px_rgba(0,111,238,0.28)]"
            style={{
              width: indicator.width,
              transform: `translateX(${indicator.left - 3}px)`,
              transition: 'transform var(--ui-spring), width var(--ui-spring)',
            }}
          />
        )}
        {LAYOUT_OPTIONS.map((opt) => {
          const active = layoutMode === opt.id;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                btnRefs.current[opt.id] = el;
              }}
              type="button"
              title={opt.label}
              aria-pressed={active}
              onClick={() => onChangeLayout(opt.id)}
              className={`relative z-10 h-[28px] px-2.5 rounded-full flex items-center gap-1.5 text-[11.5px] font-medium whitespace-nowrap cursor-pointer ${
                active
                  ? 'text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              style={{ transition: 'color var(--ui-feedback)' }}
            >
              {opt.icon}
              <span>{opt.short}</span>
            </button>
          );
        })}
      </div>

      <div className="w-px h-4 bg-[var(--border-hairline)] mx-1 hidden md:block" />

      <span className="hidden md:inline-flex">
        <IconButton
          size="sm"
          label="Branch strip"
          tooltipSide="top"
          active={showOutlineStrip}
          onClick={onToggleOutlineStrip}
          className="rounded-full"
        >
          <ListTree className="w-[14px] h-[14px]" />
        </IconButton>
      </span>
      <span className="hidden sm:inline-flex">
        <IconButton
          size="sm"
          label="Minimap"
          tooltipSide="top"
          active={showMinimap}
          onClick={onToggleMinimap}
          className="rounded-full"
        >
          <MapIcon className="w-[14px] h-[14px]" />
        </IconButton>
      </span>
    </div>
  );
}
