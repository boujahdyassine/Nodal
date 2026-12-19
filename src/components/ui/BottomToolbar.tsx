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
  return (
    <div className="glass-bar fixed bottom-4 left-1/2 -translate-x-1/2 z-40 h-[48px] px-2 rounded-full flex items-center gap-1">
      <IconButton size="sm" label="Zoom out" tooltipSide="top" onClick={onZoomOut} className="rounded-full">
        <Minus className="w-4 h-4" />
      </IconButton>
      <button
        type="button"
        onClick={onResetZoom}
        title="Reset zoom to 100% (Ctrl+0)"
        className="px-2 h-8 min-w-[52px] rounded-full text-[12px] font-mono-nums font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        {Math.round(zoom * 100)}%
      </button>
      <IconButton size="sm" label="Zoom in" tooltipSide="top" onClick={onZoomIn} className="rounded-full">
        <Plus className="w-4 h-4" />
      </IconButton>

      <div className="w-px h-5 bg-[var(--border-hairline)] mx-1" />

      <IconButton size="sm" label="Fit to view (F)" tooltipSide="top" onClick={onFitView} className="rounded-full">
        <Maximize2 className="w-[15px] h-[15px]" />
      </IconButton>

      <div className="w-px h-5 bg-[var(--border-hairline)] mx-1 hidden sm:block" />

      <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-hairline)]">
        {LAYOUT_OPTIONS.map((opt) => {
          const active = layoutMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
              aria-pressed={active}
              onClick={() => onChangeLayout(opt.id)}
              className={`h-[30px] px-2.5 rounded-full flex items-center gap-1.5 text-[11.5px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? 'bg-[#0A84FF] text-white shadow-[0_2px_8px_rgba(10,132,255,0.35)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt.icon}
              <span>{opt.short}</span>
            </button>
          );
        })}
      </div>

      <div className="w-px h-5 bg-[var(--border-hairline)] mx-1 hidden md:block" />

      <span className="hidden md:inline-flex">
        <IconButton
          size="sm"
          label="Branch strip"
          tooltipSide="top"
          active={showOutlineStrip}
          onClick={onToggleOutlineStrip}
          className="rounded-full"
        >
          <ListTree className="w-[15px] h-[15px]" />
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
          <MapIcon className="w-[15px] h-[15px]" />
        </IconButton>
      </span>
    </div>
  );
}
