import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  FileText,
  GitFork,
  Hand,
  HelpCircle,
  Image as ImageIcon,
  Link as LinkIcon,
  Link2,
  Moon,
  MousePointer2,
  Palette,
  PlusSquare,
  Search,
  Settings,
  Sun,
  Type,
} from 'lucide-react';
import type { NodeKind, ThemeMode, ToolMode } from '../../core/types';
import { IconButton } from '../widgets/CustomWidgets';

export type InspectorSection = 'style' | 'layout' | 'settings' | null;

const NODE_KIND_OPTIONS: Array<{ id: NodeKind; label: string; icon: React.ReactNode }> = [
  { id: 'text', label: 'Text', icon: <Type className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  { id: 'note', label: 'Note', icon: <FileText className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  { id: 'checklist', label: 'Checklist', icon: <CheckSquare className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  { id: 'link', label: 'Link', icon: <LinkIcon className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  { id: 'image', label: 'Image', icon: <ImageIcon className="w-3.5 h-3.5" strokeWidth={1.8} /> },
];

interface LeftRailProps {
  toolMode: ToolMode;
  newNodeKind: NodeKind;
  inspectorSection: InspectorSection;
  theme: ThemeMode;
  onSelectTool: (tool: ToolMode) => void;
  onSelectNewNodeKind: (kind: NodeKind) => void;
  onToggleInspector: (section: Exclude<InspectorSection, null>) => void;
  onOpenSearch: () => void;
  onOpenHelp: () => void;
  onToggleTheme: () => void;
}

export function LeftRail({
  toolMode,
  newNodeKind,
  inspectorSection,
  theme,
  onSelectTool,
  onSelectNewNodeKind,
  onToggleInspector,
  onOpenSearch,
  onOpenHelp,
  onToggleTheme,
}: LeftRailProps) {
  const navRef = useRef<HTMLElement>(null);
  const btnRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const activeKey = inspectorSection ? `sec:${inspectorSection}` : `tool:${toolMode}`;
  const [pill, setPill] = useState<{ top: number; height: number; left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const el = btnRefs.current[activeKey];
    const nav = navRef.current;
    if (!el || !nav) {
      setPill(null);
      return;
    }
    const nRect = nav.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    setPill({
      top: eRect.top - nRect.top,
      left: eRect.left - nRect.left,
      width: eRect.width,
      height: eRect.height,
    });
  }, [activeKey]);

  useEffect(() => {
    const update = () => {
      const el = btnRefs.current[activeKey];
      const nav = navRef.current;
      if (!el || !nav) return;
      const nRect = nav.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      setPill({
        top: eRect.top - nRect.top,
        left: eRect.left - nRect.left,
        width: eRect.width,
        height: eRect.height,
      });
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [activeKey]);

  const setSlot = (key: string) => (el: HTMLDivElement | null) => {
    btnRefs.current[key] = el;
  };

  return (
    <div className="fixed left-3 top-1/2 -translate-y-1/2 z-40 flex items-center gap-2.5">
      <nav
        ref={navRef}
        aria-label="Tools"
        className="relative glass-bar squircle-bar w-[52px] py-2 px-2 rounded-[18px] flex flex-col items-center gap-1"
      >
        {/* Shared Recordly spring sliding active pill */}
        {pill && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 rounded-[10px] bg-[var(--accent-soft)] z-0"
            style={{
              width: pill.width,
              height: pill.height,
              transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
              transition: 'transform var(--ui-spring), width var(--ui-spring), height var(--ui-spring)',
            }}
          />
        )}

        <div ref={setSlot('tool:select')} className="relative z-10">
          <IconButton
            label="Select (V)"
            active={!inspectorSection && toolMode === 'select'}
            tooltipSide="right"
            magnetic={false}
            className={!inspectorSection && toolMode === 'select' ? '!bg-transparent' : ''}
            onClick={() => onSelectTool('select')}
          >
            <MousePointer2 className="w-[18px] h-[18px]" strokeWidth={1.65} />
          </IconButton>
        </div>
        <div ref={setSlot('tool:pan')} className="relative z-10">
          <IconButton
            label="Pan (H / Space)"
            active={!inspectorSection && toolMode === 'pan'}
            tooltipSide="right"
            magnetic={false}
            className={!inspectorSection && toolMode === 'pan' ? '!bg-transparent' : ''}
            onClick={() => onSelectTool('pan')}
          >
            <Hand className="w-[18px] h-[18px]" strokeWidth={1.65} />
          </IconButton>
        </div>
        <div ref={setSlot('tool:text')} className="relative z-10">
          <IconButton
            label="Text / Edit Node (T)"
            active={!inspectorSection && toolMode === 'text'}
            tooltipSide="right"
            magnetic={false}
            className={!inspectorSection && toolMode === 'text' ? '!bg-transparent' : ''}
            onClick={() => onSelectTool('text')}
          >
            <Type className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </IconButton>
        </div>
        <div ref={setSlot('tool:add')} className="relative z-10">
          <IconButton
            label="Add Node (A)"
            active={!inspectorSection && toolMode === 'add'}
            tooltipSide="right"
            magnetic={false}
            className={!inspectorSection && toolMode === 'add' ? '!bg-transparent' : ''}
            showTooltip={!(toolMode === 'add' && !inspectorSection)}
            onClick={() => onSelectTool('add')}
          >
            <PlusSquare className="w-[18px] h-[18px]" strokeWidth={1.65} />
          </IconButton>
        </div>
        <div ref={setSlot('tool:link')} className="relative z-10">
          <IconButton
            label="Link Nodes (L)"
            active={!inspectorSection && toolMode === 'link'}
            tooltipSide="right"
            magnetic={false}
            className={!inspectorSection && toolMode === 'link' ? '!bg-transparent' : ''}
            onClick={() => onSelectTool('link')}
          >
            <Link2 className="w-[18px] h-[18px]" strokeWidth={1.65} />
          </IconButton>
        </div>

        <div className="w-5 h-px bg-[var(--border-hairline)] my-1 relative z-10" />

        <div ref={setSlot('sec:layout')} className="relative z-10">
          <IconButton
            label="Layout"
            active={inspectorSection === 'layout'}
            tooltipSide="right"
            magnetic={false}
            className={inspectorSection === 'layout' ? '!bg-transparent' : ''}
            onClick={() => onToggleInspector('layout')}
          >
            <GitFork className="w-[18px] h-[18px]" strokeWidth={1.65} />
          </IconButton>
        </div>
        <div ref={setSlot('sec:style')} className="relative z-10">
          <IconButton
            label="Style"
            active={inspectorSection === 'style'}
            tooltipSide="right"
            magnetic={false}
            className={inspectorSection === 'style' ? '!bg-transparent' : ''}
            onClick={() => onToggleInspector('style')}
          >
            <Palette className="w-[18px] h-[18px]" strokeWidth={1.65} />
          </IconButton>
        </div>
        <div className="relative z-10">
          <IconButton
            label="Search (Ctrl+F)"
            tooltipSide="right"
            onClick={onOpenSearch}
          >
            <Search className="w-[18px] h-[18px]" strokeWidth={1.65} />
          </IconButton>
        </div>

        <div className="w-5 h-px bg-[var(--border-hairline)] my-1 relative z-10" />

        <div className="relative z-10">
          <IconButton
            label={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            tooltipSide="right"
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? (
              <Sun className="w-[17px] h-[17px]" strokeWidth={1.65} />
            ) : (
              <Moon className="w-[17px] h-[17px]" strokeWidth={1.65} />
            )}
          </IconButton>
        </div>
        <div ref={setSlot('sec:settings')} className="relative z-10">
          <IconButton
            label="Settings"
            active={inspectorSection === 'settings'}
            tooltipSide="right"
            magnetic={false}
            className={inspectorSection === 'settings' ? '!bg-transparent' : ''}
            onClick={() => onToggleInspector('settings')}
          >
            <Settings className="w-[17px] h-[17px]" strokeWidth={1.65} />
          </IconButton>
        </div>
        <div className="relative z-10">
          <IconButton
            label="Shortcuts (?)"
            tooltipSide="right"
            onClick={onOpenHelp}
          >
            <HelpCircle className="w-[17px] h-[17px]" strokeWidth={1.65} />
          </IconButton>
        </div>
      </nav>

      {/* Compact Recordly node-type picker when Add Node tool is active */}
      {toolMode === 'add' && !inspectorSection && (
        <div
          role="radiogroup"
          aria-label="Node type"
          className="glass-bar squircle-card motion-enter p-1.5 rounded-[16px] flex flex-col gap-0.5 min-w-[132px]"
        >
          <div className="px-2 pt-1 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
            Node Type
          </div>
          {NODE_KIND_OPTIONS.map((opt) => {
            const active = newNodeKind === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectNewNodeKind(opt.id)}
                className={`h-[30px] px-2.5 rounded-[9px] flex items-center gap-2 text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
                style={{ transition: 'color var(--ui-feedback), background-color var(--ui-feedback)' }}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
          <div className="px-2 pt-1.5 pb-0.5 text-[10.5px] text-[var(--text-muted)] border-t border-[var(--border-hairline)] mt-1">
            Click canvas to place
          </div>
        </div>
      )}
    </div>
  );
}
