import {
  GitFork,
  Hand,
  HelpCircle,
  Link2,
  MousePointer2,
  Palette,
  PlusSquare,
  Search,
  Settings,
  Sun,
  Moon,
} from 'lucide-react';
import type { ThemeMode, ToolMode } from '../../core/types';
import { IconButton } from '../widgets/CustomWidgets';

export type InspectorSection = 'style' | 'layout' | 'settings' | null;

interface LeftRailProps {
  toolMode: ToolMode;
  inspectorSection: InspectorSection;
  theme: ThemeMode;
  onSelectTool: (tool: ToolMode) => void;
  onToggleInspector: (section: Exclude<InspectorSection, null>) => void;
  onOpenSearch: () => void;
  onOpenHelp: () => void;
  onToggleTheme: () => void;
}

export function LeftRail({
  toolMode,
  inspectorSection,
  theme,
  onSelectTool,
  onToggleInspector,
  onOpenSearch,
  onOpenHelp,
  onToggleTheme,
}: LeftRailProps) {
  return (
    <nav
      aria-label="Tools"
      className="glass-bar fixed left-3 top-1/2 -translate-y-1/2 z-40 w-[56px] py-2.5 px-2 rounded-[20px] flex flex-col items-center gap-1.5"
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
        label="Add Node (A)"
        active={toolMode === 'add'}
        tooltipSide="right"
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
  );
}
