import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { getDepthMap } from '../../core/graph';
import { getDepthColors } from '../../core/theme';
import type { MindMap, NodeId } from '../../core/types';

interface SearchModalProps {
  open: boolean;
  map: MindMap;
  onClose: () => void;
  onJumpToNode: (nodeId: NodeId) => void;
}

export function SearchModal({ open, map, onClose, onJumpToNode }: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const depths = useMemo(() => getDepthMap(map), [map]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = Object.values(map.nodes);
    if (!q) return list;
    return list.filter((n) => {
      const hay = [
        n.content.title,
        n.content.body ?? '',
        n.content.url ?? '',
        ...(n.content.checklist?.map((i) => i.text) ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [map.nodes, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-[14vh] px-4 bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Search nodes"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel squircle-panel motion-enter w-full max-w-[460px] rounded-[22px] overflow-hidden">
        <div className="flex items-center gap-3 px-4 h-[52px] border-b border-[var(--border-hairline)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            placeholder="Jump to node..."
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(results.length - 1, i + 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              }
              if (e.key === 'Enter' && results[activeIdx]) {
                onJumpToNode(results[activeIdx].id);
                onClose();
              }
            }}
            className="flex-1 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="nodal-scroll max-h-[300px] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-8 text-center text-[12.5px] text-[var(--text-muted)]">
              No matching nodes found
            </div>
          ) : (
            results.map((node, idx) => {
              const dc = getDepthColors(map.view.palette, depths[node.id] ?? 0, map.view.theme);
              const active = idx === activeIdx;
              return (
                <button
                  key={node.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onJumpToNode(node.id);
                    onClose();
                  }}
                  className={`w-full px-3 py-2.5 rounded-[10px] flex items-center justify-between gap-3 text-left cursor-pointer ${
                    active ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                  style={{ transition: 'background-color var(--ui-feedback)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: node.style.color ?? dc.border }}
                    />
                    <span className="text-[13px] font-medium truncate text-[var(--text-primary)]">
                      {node.content.title.trim() || 'Untitled'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] text-[var(--text-muted)]">
                    <span className="capitalize">{node.kind}</span>
                    {active && <CornerDownLeft className="w-3 h-3 text-[var(--accent)]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
