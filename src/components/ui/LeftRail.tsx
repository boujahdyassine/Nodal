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
  return (
    <div className="fixed left-3 top-1/2 -translate-y-1/2 z-40 flex items-center gap-2.5">
      <nav
        aria-label="Tools"
        className="glass-bar w-[56px] py-2.5 px-2 rounded-[20px] flex flex-col items-center gap-1.5"
      >
        <IconButton
          label="Select (V)"
          active={toolMode === 'select'}
          tooltipSide="right"
          onClick={() => onSelectTool('select')}
        >
          <MousePointer2 className="w-[19px] h-[19px]" strokeWidth={1.6} />
        </IconButton>
        <IconButton
          label="Pan (H / Space)"
          active={toolMode === 'pan'}
          tooltipSide="right"
          onClick={() => onSelectTool('pan')}
        >
          <Hand className="w-[19px] h-[19px]" strokeWidth={1.6} />
        </IconButton>
        <IconButton
          label="Text / Edit Node (T)"
          active={toolMode === 'text'}
          tooltipSide="right"
          onClick={() => onSelectTool('text')}
        >
          <Type className="w-[19px] h-[19px]" strokeWidth={1.7} />
        </IconButton>
        <IconButton
          label="Add Node (A)"
          active={toolMode === 'add'}
          tooltipSide="right"
          showTooltip={!(toolMode === 'add' && !inspectorSection)}
          onClick={() => onSelectTool('add')}
        >
          <PlusSquare className="w-[19px] h-[19px]" strokeWidth={1.6} />
        </IconButton>
        <IconButton
          label="Link Nodes (L)"
          active={toolMode === 'link'}
          tooltipSide="right"
          onClick={() => onSelectTool('link')}
        >
          <Link2 className="w-[19px] h-[19px]" strokeWidth={1.6} />
        </IconButton>

        <div className="w-6 h-px bg-[var(--border-hairline)] my-1" />

        <IconButton
          label="Layout"
          active={inspectorSection === 'layout'}
          tooltipSide="right"
          onClick={() => onToggleInspector('layout')}
        >
          <GitFork className="w-[19px] h-[19px]" strokeWidth={1.6} />
        </IconButton>
        <IconButton
          label="Style"
          active={inspectorSection === 'style'}
          tooltipSide="right"
          onClick={() => onToggleInspector('style')}
        >
          <Palette className="w-[19px] h-[19px]" strokeWidth={1.6} />
        </IconButton>
        <IconButton
          label="Search (Ctrl+F)"
          tooltipSide="right"
          onClick={onOpenSearch}
        >
          <Search className="w-[19px] h-[19px]" strokeWidth={1.6} />
        </IconButton>

        <div className="w-6 h-px bg-[var(--border-hairline)] my-1" />

        <IconButton
          label={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          tooltipSide="right"
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? (
            <Sun className="w-[18px] h-[18px]" strokeWidth={1.6} />
          ) : (
            <Moon className="w-[18px] h-[18px]" strokeWidth={1.6} />
          )}
        </IconButton>
        <IconButton
          label="Settings"
          active={inspectorSection === 'settings'}
          tooltipSide="right"
          onClick={() => onToggleInspector('settings')}
        >
          <Settings className="w-[18px] h-[18px]" strokeWidth={1.6} />
        </IconButton>
        <IconButton
          label="Shortcuts (?)"
          tooltipSide="right"
          onClick={onOpenHelp}
        >
          <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.6} />
        </IconButton>
      </nav>

      {/* Compact node-type picker appears cleanly when Add Node tool is active */}
      {toolMode === 'add' && !inspectorSection && (
        <div
          role="radiogroup"
          aria-label="Node type"
          className="glass-bar p-1.5 rounded-[16px] flex flex-col gap-1 min-w-[126px] animate-node-in"
        >
          <div className="px-2 pt-1 pb-0.5 text-[10.5px] font-medium text-[var(--text-muted)]">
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
                className={`h-[30px] px-2.5 rounded-[10px] flex items-center gap-2 text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
          <div className="px-2 pt-1 pb-0.5 text-[10px] text-[var(--text-muted)] border-t border-[var(--border-hairline)] mt-0.5">
            Click canvas to place
          </div>
        </div>
      )}
    </div>
  );
}
