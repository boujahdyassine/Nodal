import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileCode2,
  FileJson,
  FileText,
  Home,
  Image as ImageIcon,
  Redo2,
  Undo2,
  Upload,
} from 'lucide-react';
import { IconButton } from '../widgets/CustomWidgets';

interface TopBarProps {
  title: string;
  canUndo: boolean;
  canRedo: boolean;
  onRename: (title: string) => void;
  onOpenHome: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onExportJson: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
  onExportMarkdown: () => void;
  onImportFile: () => void;
}

export function TopBar({
  title,
  canUndo,
  canRedo,
  onRename,
  onOpenHome,
  onUndo,
  onRedo,
  onExportJson,
  onExportSvg,
  onExportPng,
  onExportMarkdown,
  onImportFile,
}: TopBarProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [exportOpen, setExportOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(title);
  }, [title]);

  useEffect(() => {
    if (editing) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [editing]);

  useEffect(() => {
    if (!exportOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [exportOpen]);

  const commitTitle = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== title) {
      onRename(trimmed);
    } else {
      setDraft(title);
    }
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[56px] px-3 sm:px-4 flex items-center justify-between gap-4">
      {/* Left breadcrumb pill */}
      <div className="pointer-events-auto glass-bar h-[42px] pl-1.5 pr-3.5 rounded-full flex items-center gap-1.5 min-w-0 max-w-[360px]">
        <IconButton
          size="sm"
          label="Maps & Templates"
          onClick={onOpenHome}
          showTooltip={false}
          className="rounded-full"
        >
          <Home className="w-[16px] h-[16px]" strokeWidth={1.7} />
        </IconButton>
        <span className="text-[12px] text-[var(--text-muted)] shrink-0">Home</span>
        <span className="text-[12px] text-[var(--text-muted)] shrink-0">/</span>
        {editing ? (
          <input
            ref={inputRef}
            type="text"
            aria-label="Map name"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setDraft(title);
                setEditing(false);
              }
            }}
            className="bg-[var(--bg-input)] text-[13px] font-display font-medium text-[var(--text-primary)] px-2 py-0.5 rounded-md outline-none ring-1 ring-[var(--accent)] min-w-[100px] max-w-[200px]"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Click to rename map"
            className="text-[13px] font-display font-medium text-[var(--text-primary)] truncate hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            {title}
          </button>
        )}
      </div>

      {/* Right actions */}
      <div className="pointer-events-auto flex items-center gap-2 shrink-0">
        <div className="glass-bar h-[42px] px-1 rounded-full flex items-center gap-0.5">
          <IconButton
            size="sm"
            label="Undo (Ctrl+Z)"
            disabled={!canUndo}
            onClick={onUndo}
            className="rounded-full"
          >
            <Undo2 className="w-[15px] h-[15px]" strokeWidth={1.7} />
          </IconButton>
          <IconButton
            size="sm"
            label="Redo (Ctrl+Y)"
            disabled={!canRedo}
            onClick={onRedo}
            className="rounded-full"
          >
            <Redo2 className="w-[15px] h-[15px]" strokeWidth={1.7} />
          </IconButton>
        </div>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            aria-expanded={exportOpen}
            aria-haspopup="menu"
            onClick={() => setExportOpen((o) => !o)}
            className="h-[40px] px-4 rounded-full bg-[#0A84FF] hover:bg-[#3395FF] text-white text-[13px] font-medium flex items-center gap-1.5 shadow-[0_6px_18px_rgba(10,132,255,0.34)] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <Download className="w-[14px] h-[14px]" strokeWidth={2.1} />
            <span>Export</span>
            <ChevronDown className="w-[13px] h-[13px] opacity-80" strokeWidth={2} />
          </button>

          {exportOpen && (
            <div
              role="menu"
              className="glass-panel absolute right-0 top-[48px] w-[224px] p-1.5 rounded-[18px] z-50"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onExportJson();
                }}
                className="w-full px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <FileJson className="w-4 h-4 text-[var(--accent)]" />
                <span>Save Map (.mmap)</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onImportFile();
                }}
                className="w-full px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>Open .mmap / Markdown</span>
              </button>
              <div className="h-px bg-[var(--border-hairline)] my-1.5 mx-2" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onExportSvg();
                }}
                className="w-full px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <FileCode2 className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>Export Vector SVG</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onExportPng();
                }}
                className="w-full px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>Export PNG Image</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onExportMarkdown();
                }}
                className="w-full px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>Export Markdown Outline</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
