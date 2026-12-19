import { FilePlus2, GitFork, Network, Trash2, Upload, X } from 'lucide-react';
import type { MindMap } from '../../core/types';
import { IconButton } from '../widgets/CustomWidgets';

interface HomeDrawerProps {
  open: boolean;
  maps: MindMap[];
  activeMapId: string;
  onClose: () => void;
  onSelectMap: (id: string) => void;
  onCreateBlank: () => void;
  onCreateTemplate: (kind: 'mindmap' | 'shader') => void;
  onDeleteMap: (id: string) => void;
  onImportFile: () => void;
}

export function HomeDrawer({
  open,
  maps,
  activeMapId,
  onClose,
  onSelectMap,
  onCreateBlank,
  onCreateTemplate,
  onDeleteMap,
  onImportFile,
}: HomeDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/50 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Maps and templates"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel w-full max-w-[660px] rounded-[24px] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[var(--text-primary)]">
              Workspace
            </h2>
            <p className="text-[12px] text-[var(--text-muted)]">
              Saved locally in your browser · .mmap JSON compatible
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onImportFile();
              }}
              className="h-9 px-3.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>
            <IconButton size="sm" label="Close workspace" onClick={onClose} showTooltip={false} className="rounded-full">
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        </div>

        <div className="nodal-scroll max-h-[72vh] overflow-y-auto p-6 space-y-6">
          <div className="space-y-2.5">
            <div className="text-[12px] font-medium text-[var(--text-secondary)]">Create New</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => {
                  onCreateBlank();
                  onClose();
                }}
                className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] text-left space-y-2 transition-all cursor-pointer"
              >
                <FilePlus2 className="w-5 h-5 text-[var(--accent)]" strokeWidth={1.7} />
                <div>
                  <div className="text-[13px] font-semibold text-[var(--text-primary)]">Blank Canvas</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Start with one centered node</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCreateTemplate('mindmap');
                  onClose();
                }}
                className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] text-left space-y-2 transition-all cursor-pointer"
              >
                <GitFork className="w-5 h-5 text-[#3CA89A]" strokeWidth={1.7} />
                <div>
                  <div className="text-[13px] font-semibold text-[var(--text-primary)]">Hybrid Mind Map</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Tree branches plus cross-links</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCreateTemplate('shader');
                  onClose();
                }}
                className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] text-left space-y-2 transition-all cursor-pointer"
              >
                <Network className="w-5 h-5 text-[#927BD0]" strokeWidth={1.7} />
                <div>
                  <div className="text-[13px] font-semibold text-[var(--text-primary)]">Shader Node Graph</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Free-form labeled wiring</div>
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-[12px] font-medium text-[var(--text-secondary)]">Your Maps</div>
            <div className="space-y-1.5">
              {maps.map((m) => {
                const active = m.id === activeMapId;
                const nodeCount = Object.keys(m.nodes).length;
                const edgeCount = Object.keys(m.edges).length;
                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/35'
                        : 'bg-[var(--bg-input)] border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectMap(m.id);
                        onClose();
                      }}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                        {m.metadata.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono-nums">
                        {nodeCount} nodes · {edgeCount} links · {m.view.layoutMode}
                      </div>
                    </button>
                    {maps.length > 1 && (
                      <IconButton
                        size="sm"
                        danger
                        showTooltip={false}
                        label={`Delete ${m.metadata.title}`}
                        onClick={() => onDeleteMap(m.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </IconButton>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
