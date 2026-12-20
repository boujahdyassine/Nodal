import { useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Copy,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { readImageFileAsDataUrl } from '../canvas/readImageFile';
import type { AlignMode, DistributeMode } from '../../core/layout';
import { PALETTES, SWATCH_COLORS } from '../../core/theme';
import type {
  ConnectorStyle,
  EdgeId,
  EdgeKind,
  LayoutMode,
  MindEdge,
  MindMap,
  NodeId,
  NodeKind,
  NodeShape,
  PaletteId,
  ViewSettings,
} from '../../core/types';
import {
  ColorSwatchGrid,
  IconButton,
  PillToggle,
  SegmentedControl,
  ThickSlider,
} from '../widgets/CustomWidgets';
import type { InspectorSection } from './LeftRail';

interface InspectorPanelProps {
  section: InspectorSection;
  map: MindMap;
  selectedNodeIds: NodeId[];
  selectedEdge: MindEdge | null;
  linkKind: EdgeKind;
  onClose: () => void;
  onChangeLinkKind: (kind: EdgeKind) => void;
  onUpdateView: (patch: Partial<ViewSettings>) => void;
  onApplyLayout: (mode: LayoutMode) => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (mode: DistributeMode) => void;
  onUpdateSelectedNodes: (patch: {
    color?: string | undefined;
    shape?: NodeShape;
    fontSize?: number;
    cornerRadius?: number;
    paddingX?: number;
    paddingY?: number;
    filled?: boolean;
    kind?: NodeKind;
  }) => void;
  onUpdateNodeContent: (
    nodeId: NodeId,
    patch: Partial<{ title: string; body: string; url: string; imageUrl: string; checklist: Array<{ id: string; text: string; done: boolean }> }>,
  ) => void;
  onUpdateEdge: (edgeId: EdgeId, patch: Partial<MindEdge>) => void;
  onDeleteEdge: (edgeId: EdgeId) => void;
  onDeleteSelectedNodes: () => void;
  onDuplicateSelectedNodes: () => void;
  onAddChild: (nodeId: NodeId) => void;
  onOpenDesignGallery: () => void;
}

export function InspectorPanel({
  section,
  map,
  selectedNodeIds,
  selectedEdge,
  linkKind,
  onClose,
  onChangeLinkKind,
  onUpdateView,
  onApplyLayout,
  onAlign,
  onDistribute,
  onUpdateSelectedNodes,
  onUpdateNodeContent,
  onUpdateEdge,
  onDeleteEdge,
  onDeleteSelectedNodes,
  onDuplicateSelectedNodes,
  onAddChild,
  onOpenDesignGallery,
}: InspectorPanelProps) {
  const [tab, setTab] = useState<'color' | 'shape' | 'content'>('color');
  const [advanced, setAdvanced] = useState(false);
  const [newCheckItem, setNewCheckItem] = useState('');

  if (!section) return null;

  const primaryNode = selectedNodeIds.length > 0 ? map.nodes[selectedNodeIds[0]] : null;
  const multi = selectedNodeIds.length > 1;

  const heading = selectedEdge
    ? 'Connector'
    : primaryNode
      ? multi
        ? `${selectedNodeIds.length} Nodes`
        : 'Node Style'
      : section === 'layout'
        ? 'Layout'
        : section === 'settings'
          ? 'Settings'
          : 'Map Style';

  return (
    <aside
      aria-label={heading}
      className="glass-panel squircle-panel motion-enter fixed left-[76px] top-[68px] bottom-[84px] w-[312px] max-w-[calc(100vw-92px)] rounded-[24px] z-35 flex flex-col overflow-hidden"
    >
      {/* Header matching Recordly floating inspector card */}
      <div className="h-[52px] px-5 flex items-center justify-between border-b border-[var(--border-hairline)] shrink-0">
        <h2 className="font-display text-[15px] font-semibold text-[var(--text-primary)] truncate">
          {heading}
        </h2>
        <div className="flex items-center gap-2.5 shrink-0">
          {section === 'style' && !selectedEdge && (
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                Advanced
              </span>
              <PillToggle
                checked={advanced}
                onChange={setAdvanced}
                ariaLabel="Toggle advanced controls"
              />
            </label>
          )}
          <IconButton size="sm" label="Close panel" onClick={onClose} showTooltip={false} className="rounded-full">
            <X className="w-4 h-4" />
          </IconButton>
        </div>
      </div>

      <div key={`${section}-${selectedEdge?.id ?? (primaryNode ? primaryNode.id : 'map')}`} className="nodal-scroll motion-enter flex-1 overflow-y-auto p-5 space-y-5">
        {/* Selected Edge Editor */}
        {selectedEdge && (
          <>
            <div className="space-y-2">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                Edge Label
              </label>
              <input
                type="text"
                value={selectedEdge.label ?? ''}
                placeholder="Optional label..."
                onChange={(e) => onUpdateEdge(selectedEdge.id, { label: e.target.value })}
                className="recordly-field w-full h-9 px-3 rounded-[10px] text-[13px]"
              />
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">Link Kind</div>
              <SegmentedControl<EdgeKind>
                value={selectedEdge.kind}
                onChange={(k) => onUpdateEdge(selectedEdge.id, { kind: k })}
                options={[
                  { value: 'Hierarchy', label: 'Hierarchy' },
                  { value: 'CrossLink', label: 'Cross-Link' },
                ]}
              />
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">Curve Style</div>
              <SegmentedControl<ConnectorStyle>
                value={selectedEdge.style?.style ?? map.view.connectorStyle}
                onChange={(style) =>
                  onUpdateEdge(selectedEdge.id, {
                    style: { ...(selectedEdge.style ?? {}), style },
                  })
                }
                options={[
                  { value: 'bezier', label: 'Bézier' },
                  { value: 'straight', label: 'Straight' },
                  { value: 'orthogonal', label: 'Elbow' },
                ]}
              />
            </div>

            <PillToggle
              label="Arrowhead"
              checked={selectedEdge.style?.arrow ?? map.view.arrowheads}
              onChange={(arrow) =>
                onUpdateEdge(selectedEdge.id, {
                  style: { ...(selectedEdge.style ?? {}), arrow },
                })
              }
            />

            <ThickSlider
              label="Thickness"
              value={selectedEdge.style?.thickness ?? map.view.lineThickness}
              min={1}
              max={6}
              step={0.25}
              unit=" px"
              onChange={(thickness) =>
                onUpdateEdge(selectedEdge.id, {
                  style: { ...(selectedEdge.style ?? {}), thickness },
                })
              }
            />

            <div className="pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => onDeleteEdge(selectedEdge.id)}
                className="w-full h-9 rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] font-medium flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Connector</span>
              </button>
            </div>
          </>
        )}

        {/* Selected Node(s) Editor */}
        {!selectedEdge && primaryNode && section === 'style' && (
          <>
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: 'color', label: 'Color' },
                { value: 'shape', label: 'Shape' },
                { value: 'content', label: 'Content' },
              ]}
            />

            {tab === 'color' && (
              <div className="space-y-5">
                <div className="space-y-2.5">
                  <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                    Color Override
                  </div>
                  <ColorSwatchGrid
                    colors={SWATCH_COLORS.slice(0, 15)}
                    value={primaryNode.style.color}
                    onChange={(color) => onUpdateSelectedNodes({ color })}
                  />
                </div>
                <PillToggle
                  label="Solid Fill"
                  description="Fill background with swatch color"
                  checked={primaryNode.style.filled !== false}
                  onChange={(filled) => onUpdateSelectedNodes({ filled })}
                />
                <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
                  <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                    Map Depth Palette
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {Object.values(PALETTES).map((p) => {
                      const active = map.view.palette === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onUpdateView({ palette: p.id as PaletteId })}
                          className={`squircle-control flex items-center justify-between px-3 py-2 rounded-[10px] cursor-pointer ${
                            active
                              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[inset_0_0_0_1px_rgba(0,111,238,0.28)]'
                              : 'bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                          style={{ transition: 'color var(--ui-feedback), background-color var(--ui-feedback)' }}
                        >
                          <span className="text-[12px] font-medium">{p.name}</span>
                          <span className="flex items-center gap-1">
                            {p.preview.map((hex) => (
                              <span
                                key={hex}
                                className="w-3.5 h-3.5 rounded-[5px]"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'shape' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-[var(--text-secondary)]">Shape</div>
                  <SegmentedControl<NodeShape>
                    value={primaryNode.style.shape ?? 'rounded'}
                    onChange={(shape) => onUpdateSelectedNodes({ shape })}
                    options={[
                      { value: 'rounded', label: 'Rounded' },
                      { value: 'pill', label: 'Pill' },
                      { value: 'sharp', label: 'Sharp' },
                    ]}
                  />
                </div>
                <ThickSlider
                  label="Corner Radius"
                  value={primaryNode.style.cornerRadius ?? map.view.nodeCornerRadius}
                  min={2}
                  max={28}
                  unit=" px"
                  onChange={(cornerRadius) => onUpdateSelectedNodes({ cornerRadius })}
                />
                <ThickSlider
                  label="Font Size"
                  value={primaryNode.style.fontSize ?? 14}
                  min={11}
                  max={24}
                  unit=" px"
                  onChange={(fontSize) => onUpdateSelectedNodes({ fontSize })}
                />
                <ThickSlider
                  label="Horizontal Padding"
                  value={primaryNode.style.paddingX ?? map.view.nodePaddingX}
                  min={8}
                  max={34}
                  unit=" px"
                  onChange={(paddingX) => onUpdateSelectedNodes({ paddingX })}
                />
                <div className="motion-reveal" aria-hidden={!advanced}>
                  <div className={advanced ? 'pt-1' : ''}>
                    <ThickSlider
                      label="Vertical Padding"
                      value={primaryNode.style.paddingY ?? map.view.nodePaddingY}
                      min={6}
                      max={26}
                      unit=" px"
                      onChange={(paddingY) => onUpdateSelectedNodes({ paddingY })}
                    />
                  </div>
                </div>
              </div>
            )}

            {tab === 'content' && !multi && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-[var(--text-secondary)]">Node Kind</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['text', 'note', 'checklist', 'link', 'image'] as NodeKind[]).map((kind) => {
                      const active = primaryNode.kind === kind;
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => onUpdateSelectedNodes({ kind })}
                          className={`h-8 rounded-lg text-[11.5px] font-medium capitalize border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                              : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {kind}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--text-secondary)]">Title</label>
                  <input
                    type="text"
                    value={primaryNode.content.title}
                    onChange={(e) => onUpdateNodeContent(primaryNode.id, { title: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[13px] text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>

                {primaryNode.kind === 'note' && (
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--text-secondary)]">Note</label>
                    <textarea
                      rows={3}
                      value={primaryNode.content.body ?? ''}
                      placeholder="Write details..."
                      onChange={(e) => onUpdateNodeContent(primaryNode.id, { body: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[12.5px] text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none"
                    />
                  </div>
                )}

                {primaryNode.kind === 'link' && (
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--text-secondary)]">URL</label>
                    <input
                      type="url"
                      value={primaryNode.content.url ?? ''}
                      placeholder="https://..."
                      onChange={(e) => onUpdateNodeContent(primaryNode.id, { url: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[12.5px] text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                  </div>
                )}

                {primaryNode.kind === 'image' && (
                  <div className="space-y-2">
                    <label className="text-[12px] font-medium text-[var(--text-secondary)]">Image</label>
                    <input
                      type="url"
                      value={primaryNode.content.imageUrl?.startsWith('data:') ? '' : primaryNode.content.imageUrl ?? ''}
                      placeholder={primaryNode.content.imageUrl?.startsWith('data:') ? 'Uploaded local image' : 'https://...'}
                      onChange={(e) => onUpdateNodeContent(primaryNode.id, { imageUrl: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[12.5px] text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                    <label className="w-full h-8 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload image file</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const dataUrl = await readImageFileAsDataUrl(file);
                            onUpdateNodeContent(primaryNode.id, { imageUrl: dataUrl });
                          } catch {
                            // Ignore unreadable/non-image files
                          }
                        }}
                      />
                    </label>
                  </div>
                )}

                {primaryNode.kind === 'checklist' && (
                  <div className="space-y-2">
                    <div className="text-[12px] font-medium text-[var(--text-secondary)]">Items</div>
                    <div className="space-y-1.5">
                      {(primaryNode.content.checklist ?? []).map((item) => (
                        <div key={item.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={item.text}
                            onChange={(e) => {
                              const next = (primaryNode.content.checklist ?? []).map((it) =>
                                it.id === item.id ? { ...it, text: e.target.value } : it,
                              );
                              onUpdateNodeContent(primaryNode.id, { checklist: next });
                            }}
                            className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-primary)] outline-none focus:ring-1 focus:ring-[var(--accent)]"
                          />
                          <button
                            type="button"
                            aria-label="Remove checklist item"
                            onClick={() => {
                              const next = (primaryNode.content.checklist ?? []).filter((it) => it.id !== item.id);
                              onUpdateNodeContent(primaryNode.id, { checklist: next });
                            }}
                            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newCheckItem}
                        placeholder="Add item..."
                        onChange={(e) => setNewCheckItem(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newCheckItem.trim()) {
                            const next = [
                              ...(primaryNode.content.checklist ?? []),
                              { id: `ck_${Date.now()}`, text: newCheckItem.trim(), done: false },
                            ];
                            onUpdateNodeContent(primaryNode.id, { checklist: next });
                            setNewCheckItem('');
                          }
                        }}
                        className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-primary)] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newCheckItem.trim()) return;
                          const next = [
                            ...(primaryNode.content.checklist ?? []),
                            { id: `ck_${Date.now()}`, text: newCheckItem.trim(), done: false },
                          ];
                          onUpdateNodeContent(primaryNode.id, { checklist: next });
                          setNewCheckItem('');
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[var(--accent)] text-white text-[12px] font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quick actions for selected nodes */}
            <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center gap-2">
              {!multi && (
                <button
                  type="button"
                  onClick={() => onAddChild(primaryNode.id)}
                  className="flex-1 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-[12px] font-medium flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Child</span>
                </button>
              )}
              <IconButton size="sm" label="Duplicate (Ctrl+D)" showTooltip={false} onClick={onDuplicateSelectedNodes}>
                <Copy className="w-4 h-4" />
              </IconButton>
              <IconButton size="sm" label="Delete (Del)" danger showTooltip={false} onClick={onDeleteSelectedNodes}>
                <Trash2 className="w-4 h-4" />
              </IconButton>
            </div>
          </>
        )}

        {/* Map-level Style Inspector (when no node selected) */}
        {!selectedEdge && !primaryNode && section === 'style' && (
          <div className="space-y-5">
            <div className="space-y-2.5">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">Depth Palette</div>
              <div className="grid grid-cols-1 gap-2">
                {Object.values(PALETTES).map((p) => {
                  const active = map.view.palette === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onUpdateView({ palette: p.id as PaletteId })}
                      className={`squircle-control flex items-center justify-between px-3 py-2 rounded-[10px] cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[inset_0_0_0_1px_rgba(0,111,238,0.28)]'
                          : 'bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                      style={{ transition: 'color var(--ui-feedback), background-color var(--ui-feedback)' }}
                    >
                      <span className="text-[12px] font-medium">{p.name}</span>
                      <span className="flex items-center gap-1">
                        {p.preview.map((hex) => (
                          <span
                            key={hex}
                            className="w-3.5 h-3.5 rounded-[5px]"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">Connectors</div>
              <SegmentedControl<ConnectorStyle>
                value={map.view.connectorStyle}
                onChange={(connectorStyle) => onUpdateView({ connectorStyle })}
                options={[
                  { value: 'bezier', label: 'Bézier' },
                  { value: 'straight', label: 'Straight' },
                  { value: 'orthogonal', label: 'Elbow' },
                ]}
              />
            </div>

            <ThickSlider
              label="Line Thickness"
              value={map.view.lineThickness}
              min={1}
              max={5}
              step={0.25}
              unit=" px"
              onChange={(lineThickness) => onUpdateView({ lineThickness })}
            />
            <ThickSlider
              label="Node Corner Radius"
              value={map.view.nodeCornerRadius}
              min={4}
              max={24}
              unit=" px"
              onChange={(nodeCornerRadius) => onUpdateView({ nodeCornerRadius })}
            />
            <div className="motion-reveal" aria-hidden={!advanced}>
              <div className="space-y-4 pt-1">
                <ThickSlider
                  label="Node Padding X"
                  value={map.view.nodePaddingX}
                  min={10}
                  max={28}
                  unit=" px"
                  onChange={(nodePaddingX) => onUpdateView({ nodePaddingX })}
                />
                <ThickSlider
                  label="Node Padding Y"
                  value={map.view.nodePaddingY}
                  min={6}
                  max={20}
                  unit=" px"
                  onChange={(nodePaddingY) => onUpdateView({ nodePaddingY })}
                />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
              <PillToggle
                label="Arrowheads"
                checked={map.view.arrowheads}
                onChange={(arrowheads) => onUpdateView({ arrowheads })}
              />
              <PillToggle
                label="Connector Labels"
                checked={map.view.showLabels}
                onChange={(showLabels) => onUpdateView({ showLabels })}
              />
            </div>
          </div>
        )}

        {/* Layout Inspector */}
        {section === 'layout' && (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">Layout Mode</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'tree-lr', label: 'Tree →' },
                    { id: 'tree-td', label: 'Tree ↓' },
                    { id: 'radial', label: 'Radial' },
                    { id: 'manual', label: 'Manual' },
                  ] as Array<{ id: LayoutMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onApplyLayout(m.id)}
                    className={`squircle-control h-9 rounded-[10px] text-[12.5px] font-medium cursor-pointer ${
                      map.view.layoutMode === m.id
                        ? 'bg-[var(--accent)] text-white shadow-[0_2px_8px_rgba(0,111,238,0.28)]'
                        : 'bg-[var(--bg-input)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                    style={{ transition: 'color var(--ui-feedback), background-color var(--ui-feedback)' }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">Default Drag Link</div>
              <SegmentedControl<EdgeKind>
                value={linkKind}
                onChange={onChangeLinkKind}
                options={[
                  { value: 'Hierarchy', label: 'Hierarchy' },
                  { value: 'CrossLink', label: 'Cross-Link' },
                ]}
              />
            </div>

            <ThickSlider
              label="Horizontal Spacing"
              value={map.view.horizontalSpacing}
              min={40}
              max={140}
              unit=" px"
              onChange={(horizontalSpacing) => onUpdateView({ horizontalSpacing })}
            />
            <ThickSlider
              label="Vertical Spacing"
              value={map.view.verticalSpacing}
              min={12}
              max={72}
              unit=" px"
              onChange={(verticalSpacing) => onUpdateView({ verticalSpacing })}
            />

            <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[var(--text-secondary)]">Align & Distribute</span>
                <span className="text-[10.5px] text-[var(--text-muted)]">
                  {selectedNodeIds.length} selected
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <IconButton size="sm" label="Align left" disabled={selectedNodeIds.length < 2} onClick={() => onAlign('left')} showTooltip={false}>
                  <AlignStartVertical className="w-4 h-4" />
                </IconButton>
                <IconButton size="sm" label="Align center X" disabled={selectedNodeIds.length < 2} onClick={() => onAlign('centerX')} showTooltip={false}>
                  <AlignCenterVertical className="w-4 h-4" />
                </IconButton>
                <IconButton size="sm" label="Align right" disabled={selectedNodeIds.length < 2} onClick={() => onAlign('right')} showTooltip={false}>
                  <AlignEndVertical className="w-4 h-4" />
                </IconButton>
                <IconButton size="sm" label="Distribute H" disabled={selectedNodeIds.length < 3} onClick={() => onDistribute('horizontal')} showTooltip={false}>
                  <AlignHorizontalSpaceAround className="w-4 h-4" />
                </IconButton>
                <IconButton size="sm" label="Align top" disabled={selectedNodeIds.length < 2} onClick={() => onAlign('top')} showTooltip={false}>
                  <AlignStartHorizontal className="w-4 h-4" />
                </IconButton>
                <IconButton size="sm" label="Align center Y" disabled={selectedNodeIds.length < 2} onClick={() => onAlign('centerY')} showTooltip={false}>
                  <AlignCenterHorizontal className="w-4 h-4" />
                </IconButton>
                <IconButton size="sm" label="Align bottom" disabled={selectedNodeIds.length < 2} onClick={() => onAlign('bottom')} showTooltip={false}>
                  <AlignEndHorizontal className="w-4 h-4" />
                </IconButton>
                <IconButton size="sm" label="Distribute V" disabled={selectedNodeIds.length < 3} onClick={() => onDistribute('vertical')} showTooltip={false}>
                  <AlignVerticalSpaceAround className="w-4 h-4" />
                </IconButton>
              </div>
            </div>
          </div>
        )}

        {/* Settings Inspector */}
        {section === 'settings' && (
          <div className="space-y-4">
            <PillToggle
              label="Dot Grid"
              description="Show subtle canvas dots"
              checked={map.view.showGrid}
              onChange={(showGrid) => onUpdateView({ showGrid })}
            />
            <PillToggle
              label="Snap to Grid"
              description="Snap dragged nodes to 20 px"
              checked={map.view.snapToGrid}
              onChange={(snapToGrid) => onUpdateView({ snapToGrid })}
            />
            <PillToggle
              label="Minimap"
              checked={map.view.showMinimap}
              onChange={(showMinimap) => onUpdateView({ showMinimap })}
            />
            <PillToggle
              label="Branch Strip"
              description="Quick-jump chips above toolbar"
              checked={map.view.showOutlineStrip}
              onChange={(showOutlineStrip) => onUpdateView({ showOutlineStrip })}
            />
            <PillToggle
              label="Reduce Motion"
              description="Instant layout & panel updates"
              checked={map.view.reduceMotion}
              onChange={(reduceMotion) => onUpdateView({ reduceMotion })}
            />
            <div className="pt-3 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={onOpenDesignGallery}
                className="w-full h-9 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                Open Design Gallery (Ctrl+Shift+G)
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
