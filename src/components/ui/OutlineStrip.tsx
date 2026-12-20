import { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { countHiddenDescendants, getChildrenIds, getRootIds } from '../../core/graph';
import type { MindMap, NodeId } from '../../core/types';

interface OutlineStripProps {
  map: MindMap;
  selectedNodeIds: NodeId[];
  onJumpToNode: (nodeId: NodeId) => void;
}

export function OutlineStrip({ map, selectedNodeIds, onJumpToNode }: OutlineStripProps) {
  const chips = useMemo(() => {
    const roots = getRootIds(map);
    const items: Array<{ id: NodeId; label: string; collapsed: boolean; count: number; isRoot: boolean }> = [];
    for (const r of roots) {
      const rn = map.nodes[r];
      if (!rn || rn.junction) continue;
      items.push({
        id: r,
        label: rn.content.title.trim() || 'Root',
        collapsed: rn.collapsed,
        count: rn.collapsed ? countHiddenDescendants(map, r) : getChildrenIds(map, r).length,
        isRoot: true,
      });
      if (!rn.collapsed) {
        for (const c of getChildrenIds(map, r)) {
          const cn = map.nodes[c];
          if (!cn || cn.junction) continue;
          items.push({
            id: c,
            label: cn.content.title.trim() || 'Branch',
            collapsed: cn.collapsed,
            count: cn.collapsed ? countHiddenDescendants(map, c) : getChildrenIds(map, c).length,
            isRoot: false,
          });
        }
      }
    }
    return items.slice(0, 10);
  }, [map]);

  if (chips.length < 2) return null;

  return (
    <div
      aria-label="Branch quick jump"
      className="fixed bottom-[70px] left-1/2 -translate-x-1/2 z-30 max-w-[min(780px,calc(100vw-160px))] hidden md:flex items-center gap-1 px-1.5 py-1.5 rounded-full glass-bar overflow-x-auto nodal-scroll"
    >
      {chips.map((chip) => {
        const selected = selectedNodeIds.includes(chip.id);
        return (
          <button
            key={chip.id}
            type="button"
            onClick={() => onJumpToNode(chip.id)}
            className={`h-[26px] px-3 rounded-full flex items-center gap-1.5 text-[11.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              selected || chip.collapsed
                ? 'bg-[var(--accent)] text-white shadow-[0_2px_8px_rgba(0,111,238,0.28)]'
                : 'bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
            style={{ transition: 'color var(--ui-feedback), background-color var(--ui-feedback)' }}
          >
            <span className="truncate max-w-[120px]">{chip.label}</span>
            {chip.collapsed && chip.count > 0 && (
              <span className="inline-flex items-center font-mono-nums text-[10px] opacity-90">
                {chip.count}
                <ChevronRight className="w-2.5 h-2.5" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
