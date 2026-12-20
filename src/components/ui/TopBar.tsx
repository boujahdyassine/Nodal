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
  windowControlsVisible?: boolean;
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
  windowControlsVisible = false,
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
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
      {/* Left breadcrumb surface (Recordly Home / Title style) */}
      <div className="pointer-events-auto glass-bar squircle-bar h-[38px] pl-1 pr-3 rounded-[12px] flex items-center gap-1 min-w-0 max-w-[360px]">
        <IconButton
          size="sm"
          label="Maps & Templates"
          onClick={onOpenHome}
          showTooltip={false}
          className="rounded-[9px]"
        >
          <Home className="w-[15px] h-[15px]" strokeWidth={1.75} />
        </IconButton>
        <span className="text-[12.5px] text-[var(--text-muted)] shrink-0">Home</span>
        <span className="text-[12px] text-[var(--text-muted)]/70 shrink-0 mx-0.5">/</span>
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
            className="recordly-field text-[12.5px] font-display font-medium px-2 py-0.5 rounded-[7px] min-w-[100px] max-w-[200px]"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Click to rename map"
            className="text-[12.5px] font-display font-medium text-[var(--text-primary)] truncate hover:text-[var(--accent)] cursor-pointer whitespace-nowrap"
            style={{ transition: 'color var(--ui-feedback)' }}
          >
            {title}
          </button>
        )}
      </div>

      {/* Right actions — glide down smoothly when Zen auto-hiding window controls appear */}
      <div
        className={`pointer-events-auto flex items-center gap-2 shrink-0 ${
          windowControlsVisible ? 'translate-y-[34px]' : 'translate-y-0'
        }`}
        style={{ transition: 'transform var(--ui-spring)' }}
      >
        <div className="glass-bar squircle-bar h-[38px] px-1 rounded-[12px] flex items-center gap-0.5">
          <IconButton
            size="sm"
            label="Undo (Ctrl+Z)"
            disabled={!canUndo}
            onClick={onUndo}
            className="rounded-[9px]"
          >
            <Undo2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </IconButton>
          <IconButton
            size="sm"
            label="Redo (Ctrl+Y)"
            disabled={!canRedo}
            onClick={onRedo}
            className="rounded-[9px]"
          >
            <Redo2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </IconButton>
        </div>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            data-recordly-btn=""
            aria-expanded={exportOpen}
            aria-haspopup="menu"
            onClick={() => setExportOpen((o) => !o)}
            className="h-[36px] px-3.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12.5px] font-medium flex items-center gap-1.5 shadow-[0_2px_10px_rgba(0,111,238,0.28)] active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]"
            style={{
              transition:
                'background-color var(--ui-feedback), transform var(--ui-pointer), box-shadow var(--ui-feedback)',
            }}
          >
            <Download className="w-[13.5px] h-[13.5px]" strokeWidth={2.1} />
            <span>Export</span>
            <ChevronDown
              className={`w-[13px] h-[13px] opacity-85 ${exportOpen ? 'rotate-180' : ''}`}
              strokeWidth={2}
              style={{ transition: 'rotate var(--ui-spring)' }}
            />
          </button>

          {/* Recordly-style floating Export popover card */}
          {exportOpen && (
            <div
              role="menu"
              className="glass-panel squircle-card motion-enter absolute right-0 top-[46px] w-[264px] rounded-[20px] z-50 overflow-hidden"
            >
              <div className="px-4 pt-3.5 pb-2.5 border-b border-[var(--border-hairline)]">
                <div className="font-display text-[13.5px] font-semibold text-[var(--text-primary)]">
                  Export Map
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                  {title}
                </div>
              </div>

              <div className="p-1.5 space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onExportSvg();
                  }}
                  className="w-full px-2.5 py-2 rounded-[10px] flex items-center gap-2.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ transition: 'background-color var(--ui-feedback)' }}
                >
                  <FileCode2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)] leading-tight">
                      Vector SVG
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Scalable sharp graphics</div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onExportPng();
                  }}
                  className="w-full px-2.5 py-2 rounded-[10px] flex items-center gap-2.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ transition: 'background-color var(--ui-feedback)' }}
                >
                  <ImageIcon className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)] leading-tight">
                      PNG Image
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">2× high-resolution raster</div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onExportMarkdown();
                  }}
                  className="w-full px-2.5 py-2 rounded-[10px] flex items-center gap-2.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ transition: 'background-color var(--ui-feedback)' }}
                >
                  <FileText className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)] leading-tight">
                      Markdown Outline
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Nested text hierarchy</div>
                  </div>
                </button>

                <div className="h-px bg-[var(--border-hairline)] my-1.5 mx-2" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onImportFile();
                  }}
                  className="w-full px-2.5 py-2 rounded-[10px] flex items-center gap-2.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ transition: 'background-color var(--ui-feedback)' }}
                >
                  <Upload className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                  <span className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Open .mmap / Markdown
                  </span>
                </button>
              </div>

              <div className="p-3 pt-2.5 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onExportJson();
                  }}
                  className="w-full h-[34px] rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12.5px] font-medium flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
                  style={{
                    transition: 'background-color var(--ui-feedback), transform var(--ui-pointer)',
                  }}
                >
                  <FileJson className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Save Map (.mmap)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
