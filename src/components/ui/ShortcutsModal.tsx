import { X } from 'lucide-react';
import { IconButton } from '../widgets/CustomWidgets';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const GROUPS = [
  {
    title: 'Editing',
    items: [
      { keys: ['Tab'], desc: 'Add child node' },
      { keys: ['Enter'], desc: 'Add sibling / confirm edit' },
      { keys: ['Double-Click'], desc: 'Edit node or add free node' },
      { keys: ['F2'], desc: 'Edit selected node text' },
      { keys: ['Delete'], desc: 'Delete selected nodes or edge' },
      { keys: ['Ctrl', 'Z'], desc: 'Undo' },
      { keys: ['Ctrl', 'Y'], desc: 'Redo' },
      { keys: ['Ctrl', 'C / V'], desc: 'Copy / paste subtree' },
      { keys: ['Ctrl', 'D'], desc: 'Duplicate selection' },
    ],
  },
  {
    title: 'Navigation & View',
    items: [
      { keys: ['Space', 'Drag'], desc: 'Pan canvas' },
      { keys: ['Ctrl', 'Scroll'], desc: 'Zoom toward cursor' },
      { keys: ['F'], desc: 'Fit map to view' },
      { keys: ['Ctrl', '0'], desc: 'Reset zoom to 100%' },
      { keys: ['Ctrl', 'F'], desc: 'Search nodes' },
      { keys: ['Ctrl', 'Shift', 'G'], desc: 'Open Design Gallery' },
      { keys: ['?'], desc: 'Show this help overlay' },
    ],
  },
  {
    title: 'Tools',
    items: [
      { keys: ['V'], desc: 'Select tool' },
      { keys: ['H'], desc: 'Pan tool' },
      { keys: ['T'], desc: 'Text / Edit node tool' },
      { keys: ['A'], desc: 'Add node tool (choose type)' },
      { keys: ['L'], desc: 'Link tool' },
      { keys: ['Shift', 'Drag Handle'], desc: 'Create cross-link' },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel squircle-panel motion-enter w-full max-w-[620px] rounded-[24px] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <h2 className="font-display text-[16px] font-semibold text-[var(--text-primary)]">
            Keyboard Shortcuts
          </h2>
          <IconButton size="sm" label="Close shortcuts" onClick={onClose} showTooltip={false} className="rounded-full">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <div className="nodal-scroll max-h-[70vh] overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
          {GROUPS.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <div className="text-[12px] font-semibold text-[var(--text-secondary)]">
                {group.title}
              </div>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div key={item.desc} className="flex items-center justify-between gap-3 py-1">
                    <span className="text-[12.5px] text-[var(--text-primary)]">{item.desc}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-hairline)] font-mono-nums text-[10.5px] text-[var(--text-secondary)]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
