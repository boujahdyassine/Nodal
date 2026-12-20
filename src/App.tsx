import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addEdge,
  addNode,
  branchFromEdge,
  cloneMap,
  copySubtrees,
  createDemoMap,
  createEmptyMap,
  createShaderGraphTemplate,
  estimateNodeSize,
  getChildrenIds,
  getParentId,
  joinEdgeWithNode,
  pasteClipboard,
  uniteNodes,
} from './core/graph';
import { canRedo, canUndo, createHistory, recordSnapshot, redo, undo } from './core/commands';
import {
  alignNodes,
  applyPositions,
  computeBounds,
  computeLayout,
  distributeNodes,
  fitCameraToBounds,
  type AlignMode,
  type DistributeMode,
} from './core/layout';
import { deserializeMap, exportToMarkdown, exportToSvg, importFromMarkdown, serializeMap } from './core/io';
import type {
  Camera,
  ClipboardData,
  EdgeId,
  EdgeKind,
  HandleSide,
  LayoutMode,
  MindEdge,
  MindMap,
  NodeId,
  NodeKind,
  NodeShape,
  Point,
  ToolMode,
  ViewSettings,
} from './core/types';
import { MindMapCanvas } from './components/canvas/MindMapCanvas';
import { BottomToolbar } from './components/ui/BottomToolbar';
import { HomeDrawer } from './components/ui/HomeDrawer';
import { InspectorPanel } from './components/ui/InspectorPanel';
import { LeftRail, type InspectorSection } from './components/ui/LeftRail';
import { Minimap } from './components/ui/Minimap';
import { OutlineStrip } from './components/ui/OutlineStrip';
import { SearchModal } from './components/ui/SearchModal';
import { ShortcutsModal } from './components/ui/ShortcutsModal';
import { TopBar } from './components/ui/TopBar';
import { WindowControls } from './components/ui/WindowControls';
import { DesignGalleryModal } from './components/widgets/DesignGalleryModal';

const STORAGE_KEY = 'nodal_workspace_v1';

interface StoredWorkspace {
  activeMapId: string;
  maps: MindMap[];
}

function loadInitialWorkspace(): StoredWorkspace {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('empty') === '1') {
      const blank = createEmptyMap('Untitled Map', 'dark');
      return { activeMapId: blank.id, maps: [blank] };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredWorkspace;
      if (Array.isArray(parsed.maps) && parsed.maps.length > 0) {
        return {
          activeMapId: parsed.maps.some((m) => m.id === parsed.activeMapId)
            ? parsed.activeMapId
            : parsed.maps[0].id,
          maps: parsed.maps,
        };
      }
    }
  } catch {
    // Fallback to clean demo workspace
  }
  const demo = createDemoMap('dark');
  const layout = computeLayout(demo, demo.view.layoutMode);
  applyPositions(demo, layout);
  return { activeMapId: demo.id, maps: [demo] };
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const initial = useMemo(() => loadInitialWorkspace(), []);
  const [maps, setMaps] = useState<MindMap[]>(initial.maps);
  const [activeMapId, setActiveMapId] = useState<string>(initial.activeMapId);
  const [history, setHistory] = useState(() => createHistory(120));

  const [selectedNodeIds, setSelectedNodeIds] = useState<NodeId[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<EdgeId | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<NodeId | null>(null);
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [newNodeKind, setNewNodeKind] = useState<NodeKind>('text');
  const [linkKind, setLinkKind] = useState<EdgeKind>('Hierarchy');
  const [inspectorSection, setInspectorSection] = useState<InspectorSection>(null);
  const [clipboard, setClipboard] = useState<ClipboardData | null>(null);

  const [homeOpen, setHomeOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [windowControlsVisible, setWindowControlsVisible] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const map = useMemo(
    () => maps.find((m) => m.id === activeMapId) ?? maps[0],
    [maps, activeMapId],
  );
  const mapRef = useRef<MindMap>(map);
  mapRef.current = map;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Sync dark/light class & reduce-motion class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (map.view.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.classList.toggle('reduce-motion', map.view.reduceMotion);
  }, [map.view.theme, map.view.reduceMotion]);

  // Persist workspace cleanly in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ activeMapId, maps }));
    } catch {
      // Storage quota full — silently skip
    }
  }, [activeMapId, maps]);

  const replaceActiveMap = useCallback(
    (updater: (draft: MindMap) => void, recordUndo = true) => {
      setMaps((prev) =>
        prev.map((m) => {
          if (m.id !== activeMapId) return m;
          if (recordUndo) {
            setHistory((h) => recordSnapshot(h, m));
          }
          const next = cloneMap(m);
          updater(next);
          return next;
        }),
      );
    },
    [activeMapId],
  );

  const setActiveMapDirect = useCallback(
    (nextMap: MindMap) => {
      mapRef.current = nextMap;
      setMaps((prev) => prev.map((m) => (m.id === activeMapId ? nextMap : m)));
    },
    [activeMapId],
  );

  // Synchronous mutation helper avoids React 19 batched-updater side-effect bugs
  // and keeps back-to-back mutations (e.g. Tab = commit edit + add child) coherent.
  const commitMap = useCallback(
    <T,>(updater: (draft: MindMap) => T, recordUndo = true): T => {
      const current = mapRef.current;
      if (recordUndo) {
        setHistory((h) => recordSnapshot(h, current));
      }
      const next = cloneMap(current);
      const result = updater(next);
      mapRef.current = next;
      setMaps((prev) => prev.map((m) => (m.id === activeMapId ? next : m)));
      return result;
    },
    [activeMapId],
  );

  const handleCameraChange = useCallback(
    (camera: Camera) => {
      setMaps((prev) =>
        prev.map((m) => (m.id === activeMapId ? { ...m, camera } : m)),
      );
    },
    [activeMapId],
  );

  const handleFitView = useCallback(() => {
    const bounds = computeBounds(map);
    if (!bounds) return;
    const cam = fitCameraToBounds(
      bounds,
      { width: window.innerWidth, height: window.innerHeight },
      {
        top: 84,
        right: map.view.showMinimap ? 120 : 64,
        bottom: map.view.showOutlineStrip ? 136 : 96,
        left: inspectorSection ? 404 : 96,
      },
    );
    handleCameraChange(cam);
  }, [map, handleCameraChange, inspectorSection]);

  // Fit map cleanly on very first load for the demo map
  const didAutoFitRef = useRef(false);
  useEffect(() => {
    if (didAutoFitRef.current) return;
    didAutoFitRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('empty') === '1') {
      const firstId = Object.keys(map.nodes)[0];
      if (firstId) {
        setSelectedNodeIds([firstId]);
        setEditingNodeId(firstId);
      }
      return;
    }
    const bounds = computeBounds(map);
    if (bounds) {
      handleCameraChange(
        fitCameraToBounds(
          bounds,
          { width: window.innerWidth, height: window.innerHeight },
          { top: 88, right: 90, bottom: 132, left: 96 },
        ),
      );
    }
  }, []);

  const handleUndo = useCallback(() => {
    const res = undo(history, map);
    if (!res) return;
    setHistory(res.history);
    setActiveMapDirect(res.map);
    setSelectedEdgeId(null);
    showToast('Undone');
  }, [history, map, setActiveMapDirect, showToast]);

  const handleRedo = useCallback(() => {
    const res = redo(history, map);
    if (!res) return;
    setHistory(res.history);
    setActiveMapDirect(res.map);
    setSelectedEdgeId(null);
    showToast('Redone');
  }, [history, map, setActiveMapDirect, showToast]);

  const handleCreateFreeNode = useCallback(
    (worldPos: Point, kindOverride?: NodeKind) => {
      const kind = kindOverride ?? newNodeKind;
      const createdId = commitMap((draft) => {
        const defaultContent =
          kind === 'checklist'
            ? { checklist: [{ id: `ck_${Date.now()}`, text: '', done: false }] }
            : kind === 'note'
              ? { body: '' }
              : kind === 'link'
                ? { url: '' }
                : kind === 'image'
                  ? { imageUrl: '' }
                  : undefined;
        const node = addNode(draft, {
          title: '',
          kind,
          position: worldPos,
          content: defaultContent,
        });
        return node.id;
      });
      setSelectedNodeIds([createdId]);
      setSelectedEdgeId(null);
      setEditingNodeId(createdId);
      setToolMode('select');
    },
    [commitMap, newNodeKind],
  );

  const handleAddChild = useCallback(
    (parentId: NodeId, side?: HandleSide) => {
      const createdId = commitMap((draft) => {
        const parent = draft.nodes[parentId];
        if (!parent) return '';
        parent.collapsed = false;
        const siblings = getChildrenIds(draft, parentId);
        const effectiveSide: HandleSide =
          side ?? (draft.view.layoutMode === 'tree-td' ? 'bottom' : 'right');
        const gap = draft.view.horizontalSpacing || 64;
        const vGap = draft.view.verticalSpacing || 72;
        const defaultW = 148;
        const defaultH = 44;

        let childPos: Point;
        let toSide: HandleSide;
        if (effectiveSide === 'top') {
          childPos = {
            x: Math.round(parent.position.x + parent.size.width / 2 - defaultW / 2 + siblings.length * 165),
            y: Math.round(parent.position.y - vGap - defaultH),
          };
          toSide = 'bottom';
        } else if (effectiveSide === 'left') {
          childPos = {
            x: Math.round(parent.position.x - gap - defaultW),
            y: Math.round(parent.position.y + parent.size.height / 2 - defaultH / 2 + siblings.length * 58),
          };
          toSide = 'right';
        } else if (effectiveSide === 'bottom') {
          childPos = {
            x: Math.round(parent.position.x + parent.size.width / 2 - defaultW / 2 + siblings.length * 165),
            y: Math.round(parent.position.y + parent.size.height + vGap),
          };
          toSide = 'top';
        } else {
          childPos = {
            x: Math.round(parent.position.x + parent.size.width + gap),
            y: Math.round(parent.position.y + parent.size.height / 2 - defaultH / 2 + siblings.length * 58),
          };
          toSide = 'left';
        }

        const child = addNode(draft, { title: '', kind: 'text', position: childPos });
        addEdge(draft, parentId, child.id, 'Hierarchy', undefined, {
          fromSide: effectiveSide,
          toSide,
        });

        const matchesAutoLayout =
          (draft.view.layoutMode === 'tree-td' && effectiveSide === 'bottom') ||
          (draft.view.layoutMode === 'tree-lr' && effectiveSide === 'right');
        if (draft.view.layoutMode !== 'manual') {
          if (matchesAutoLayout) {
            applyPositions(draft, computeLayout(draft, draft.view.layoutMode));
          } else {
            draft.view.layoutMode = 'manual';
          }
        }
        return child.id;
      });
      if (createdId) {
        setSelectedNodeIds([createdId]);
        setSelectedEdgeId(null);
        setEditingNodeId(createdId);
      }
    },
    [commitMap],
  );

  const handleAddSibling = useCallback(
    (nodeId: NodeId) => {
      const current = mapRef.current;
      const parentId = getParentId(current, nodeId);
      if (parentId) {
        handleAddChild(parentId);
      } else {
        const node = current.nodes[nodeId];
        if (!node) return;
        handleCreateFreeNode({ x: node.position.x, y: node.position.y + node.size.height + 36 }, 'text');
      }
    },
    [handleAddChild, handleCreateFreeNode],
  );

  const handleFinishEdit = useCallback(
    (nodeId: NodeId, newTitle: string) => {
      setEditingNodeId((curr) => (curr === nodeId ? null : curr));
      const trimmed = newTitle.trim();
      const existing = mapRef.current.nodes[nodeId];
      if (!existing || existing.content.title === trimmed) return;
      commitMap((draft) => {
        const node = draft.nodes[nodeId];
        if (!node) return;
        node.content.title = trimmed;
        node.size = estimateNodeSize(
          node.kind,
          node.content,
          node.style.paddingX ?? draft.view.nodePaddingX,
          node.style.paddingY ?? draft.view.nodePaddingY,
          node.style.fontSize ?? 14,
        );
        if (draft.view.layoutMode !== 'manual') {
          applyPositions(draft, computeLayout(draft, draft.view.layoutMode));
        }
      });
    },
    [commitMap],
  );

  const handleCreateEdge = useCallback(
    (from: NodeId, to: NodeId, kind: EdgeKind, sides?: { fromSide?: HandleSide; toSide?: HandleSide }) => {
      const toastMsg = commitMap((draft): string | null => {
        const res = addEdge(draft, from, to, kind, undefined, sides);
        if (res.ok) {
          return kind === 'CrossLink' ? 'Cross-link created' : 'Linked';
        }
        // Automatically connect as a CrossLink if the target already has a parent or would create a cycle
        if (
          kind === 'Hierarchy' &&
          (res.error.includes('already has a hierarchy parent') || res.error.includes('cannot form cycles'))
        ) {
          const fallback = addEdge(draft, from, to, 'CrossLink', undefined, sides);
          if (fallback.ok) {
            return 'Linked as cross-link';
          }
          return fallback.error;
        }
        return res.error;
      });
      if (toastMsg) {
        showToast(toastMsg);
      }
    },
    [commitMap, showToast],
  );

  const handleDeleteEdge = useCallback(
    (edgeId: EdgeId) => {
      commitMap((draft) => {
        delete draft.edges[edgeId];
      });
      setSelectedEdgeId((curr) => (curr === edgeId ? null : curr));
      showToast('Link cut');
    },
    [commitMap, showToast],
  );

  const handleBranchEdge = useCallback(
    (edgeId: EdgeId, targetNodeId?: NodeId, midPoint?: Point) => {
      const res = commitMap((draft) => branchFromEdge(draft, edgeId, { targetNodeId, midPoint }));
      if (!res) return;
      setSelectedEdgeId(null);
      setSelectedNodeIds([res.targetId]);
      if (res.createdNewNode) {
        setEditingNodeId(res.targetId);
      }
      showToast(res.createdNewNode ? 'United link branched' : 'United link connected');
    },
    [commitMap, showToast],
  );

  const handleUniteNodes = useCallback(
    (nodeIds: NodeId[]) => {
      const res = commitMap((draft) => uniteNodes(draft, nodeIds));
      if (!res) return;
      setSelectedEdgeId(null);
      setSelectedNodeIds([res.targetId]);
      if (res.createdNewNode) {
        setEditingNodeId(res.targetId);
      }
      showToast('United link created');
    },
    [commitMap, showToast],
  );

  const handleJoinEdge = useCallback(
    (edgeId: EdgeId, sourceNodeId: NodeId, hitPoint: Point, fromSide?: HandleSide) => {
      const res = commitMap((draft) => joinEdgeWithNode(draft, edgeId, sourceNodeId, { hitPoint, fromSide }));
      if (!res) return;
      setSelectedEdgeId(null);
      setSelectedNodeIds([res.junctionId]);
      showToast('Joined into united link');
    },
    [commitMap, showToast],
  );

  const handleToggleChecklistItem = useCallback(
    (nodeId: NodeId, itemId: string) => {
      commitMap((draft) => {
        const node = draft.nodes[nodeId];
        if (!node?.content.checklist) return;
        node.content.checklist = node.content.checklist.map((it) =>
          it.id === itemId ? { ...it, done: !it.done } : it,
        );
      });
    },
    [commitMap],
  );

  const handleAddChecklistItem = useCallback(
    (nodeId: NodeId, afterItemId?: string): string => {
      const newItemId = `ck_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      commitMap((draft) => {
        const node = draft.nodes[nodeId];
        if (!node) return;
        const list = [...(node.content.checklist ?? [])];
        const newItem = { id: newItemId, text: '', done: false };
        if (afterItemId) {
          const idx = list.findIndex((it) => it.id === afterItemId);
          if (idx >= 0) list.splice(idx + 1, 0, newItem);
          else list.push(newItem);
        } else {
          list.push(newItem);
        }
        node.content.checklist = list;
        node.size = estimateNodeSize(
          node.kind,
          node.content,
          node.style.paddingX ?? draft.view.nodePaddingX,
          node.style.paddingY ?? draft.view.nodePaddingY,
          node.style.fontSize ?? 14,
        );
      });
      return newItemId;
    },
    [commitMap],
  );

  const handleUpdateChecklistItem = useCallback(
    (nodeId: NodeId, itemId: string, text: string, recordUndo = false) => {
      commitMap((draft) => {
        const node = draft.nodes[nodeId];
        if (!node?.content.checklist) return;
        node.content.checklist = node.content.checklist.map((it) =>
          it.id === itemId ? { ...it, text } : it,
        );
        node.size = estimateNodeSize(
          node.kind,
          node.content,
          node.style.paddingX ?? draft.view.nodePaddingX,
          node.style.paddingY ?? draft.view.nodePaddingY,
          node.style.fontSize ?? 14,
        );
      }, recordUndo);
    },
    [commitMap],
  );

  const handleDeleteChecklistItem = useCallback(
    (nodeId: NodeId, itemId: string) => {
      commitMap((draft) => {
        const node = draft.nodes[nodeId];
        if (!node?.content.checklist) return;
        node.content.checklist = node.content.checklist.filter((it) => it.id !== itemId);
        node.size = estimateNodeSize(
          node.kind,
          node.content,
          node.style.paddingX ?? draft.view.nodePaddingX,
          node.style.paddingY ?? draft.view.nodePaddingY,
          node.style.fontSize ?? 14,
        );
      });
    },
    [commitMap],
  );

  const handleUpdateNodeContent = useCallback(
    (
      nodeId: NodeId,
      patch: Partial<{ title: string; body: string; url: string; imageUrl: string }>,
    ) => {
      commitMap((draft) => {
        const node = draft.nodes[nodeId];
        if (!node) return;
        node.content = { ...node.content, ...patch };
        node.size = estimateNodeSize(
          node.kind,
          node.content,
          node.style.paddingX ?? draft.view.nodePaddingX,
          node.style.paddingY ?? draft.view.nodePaddingY,
          node.style.fontSize ?? 14,
        );
      });
    },
    [commitMap],
  );

  const handleDeleteSelection = useCallback(() => {
    if (selectedEdgeId) {
      commitMap((draft) => {
        delete draft.edges[selectedEdgeId];
      });
      setSelectedEdgeId(null);
      return;
    }
    if (selectedNodeIds.length === 0) return;
    const toRemove = new Set(selectedNodeIds);
    commitMap((draft) => {
      for (const id of toRemove) delete draft.nodes[id];
      for (const [eid, e] of Object.entries(draft.edges)) {
        if (toRemove.has(e.from) || toRemove.has(e.to)) {
          delete draft.edges[eid];
        }
      }
    });
    setEditingNodeId((curr) => (curr && toRemove.has(curr) ? null : curr));
    setSelectedNodeIds([]);
  }, [selectedEdgeId, selectedNodeIds, commitMap]);

  const handleCopy = useCallback(() => {
    if (selectedNodeIds.length === 0) return;
    setClipboard(copySubtrees(mapRef.current, selectedNodeIds));
    showToast(`Copied ${selectedNodeIds.length} node${selectedNodeIds.length > 1 ? 's' : ''}`);
  }, [selectedNodeIds, showToast]);

  const handlePaste = useCallback(() => {
    if (!clipboard || clipboard.nodes.length === 0) return;
    const newRoots = commitMap((draft) => pasteClipboard(draft, clipboard, { x: 48, y: 48 }).newRootIds);
    if (newRoots.length > 0) setSelectedNodeIds(newRoots);
    showToast('Pasted');
  }, [clipboard, commitMap, showToast]);

  const handleDuplicate = useCallback(() => {
    if (selectedNodeIds.length === 0) return;
    const clip = copySubtrees(mapRef.current, selectedNodeIds);
    const newRoots = commitMap((draft) => pasteClipboard(draft, clip, { x: 44, y: 52 }).newRootIds);
    if (newRoots.length > 0) setSelectedNodeIds(newRoots);
  }, [selectedNodeIds, commitMap]);

  const handleApplyLayout = useCallback(
    (mode: LayoutMode) => {
      setMaps((prev) =>
        prev.map((m) => {
          if (m.id !== activeMapId) return m;
          setHistory((h) => recordSnapshot(h, m));
          const next = cloneMap(m);
          next.view.layoutMode = mode;
          if (mode !== 'manual') {
            const pos = computeLayout(next, mode);
            applyPositions(next, pos);
            const bounds = computeBounds(next);
            if (bounds) {
              next.camera = fitCameraToBounds(
                bounds,
                { width: window.innerWidth, height: window.innerHeight },
                {
                  top: 84,
                  right: next.view.showMinimap ? 140 : 68,
                  bottom: next.view.showOutlineStrip ? 144 : 96,
                  left: inspectorSection ? 404 : 96,
                },
              );
            }
          }
          return next;
        }),
      );
    },
    [activeMapId, inspectorSection],
  );

  const handleUpdateView = useCallback(
    (patch: Partial<ViewSettings>) => {
      replaceActiveMap((draft) => {
        draft.view = { ...draft.view, ...patch };
        if (
          draft.view.layoutMode !== 'manual' &&
          (patch.horizontalSpacing !== undefined || patch.verticalSpacing !== undefined)
        ) {
          applyPositions(draft, computeLayout(draft, draft.view.layoutMode));
        }
      }, false);
    },
    [replaceActiveMap],
  );

  const handleToggleCollapse = useCallback(
    (nodeId: NodeId) => {
      replaceActiveMap((draft) => {
        const node = draft.nodes[nodeId];
        if (!node) return;
        node.collapsed = !node.collapsed;
        if (draft.view.layoutMode !== 'manual') {
          applyPositions(draft, computeLayout(draft, draft.view.layoutMode));
        }
      });
    },
    [replaceActiveMap],
  );

  const handleJumpToNode = useCallback(
    (nodeId: NodeId) => {
      const node = map.nodes[nodeId];
      if (!node) return;
      // Expand ancestors if hidden
      replaceActiveMap((draft) => {
        let p = getParentId(draft, nodeId);
        while (p && draft.nodes[p]) {
          draft.nodes[p].collapsed = false;
          p = getParentId(draft, p);
        }
      }, false);
      setSelectedNodeIds([nodeId]);
      setSelectedEdgeId(null);
      handleCameraChange({
        x: node.position.x + node.size.width / 2,
        y: node.position.y + node.size.height / 2,
        zoom: Math.max(0.85, map.camera.zoom),
      });
    },
    [map, replaceActiveMap, handleCameraChange],
  );

  const handleExportJson = useCallback(() => {
    const slug = map.metadata.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'mindmap';
    downloadBlob(serializeMap(map), `${slug}.mmap`, 'application/json');
    showToast('Saved .mmap file');
  }, [map, showToast]);

  const handleExportSvg = useCallback(() => {
    const slug = map.metadata.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'mindmap';
    downloadBlob(exportToSvg(map), `${slug}.svg`, 'image/svg+xml');
    showToast('Exported SVG');
  }, [map, showToast]);

  const handleExportPng = useCallback(() => {
    const svgStr = exportToSvg(map);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (!blob) return;
          const pngUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const slug = map.metadata.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'mindmap';
          a.href = pngUrl;
          a.download = `${slug}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
          showToast('Exported PNG');
        });
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, [map, showToast]);

  const handleExportMarkdown = useCallback(() => {
    const slug = map.metadata.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'mindmap';
    downloadBlob(exportToMarkdown(map), `${slug}.md`, 'text/markdown');
    showToast('Exported Markdown outline');
  }, [map, showToast]);

  const handleImportChosenFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      let imported: MindMap;
      if (file.name.endsWith('.md') || file.name.endsWith('.txt')) {
        imported = importFromMarkdown(text, file.name.replace(/\.(md|txt)$/, ''));
        applyPositions(imported, computeLayout(imported, 'tree-lr'));
      } else {
        imported = deserializeMap(text);
      }
      setMaps((prev) => [imported, ...prev]);
      setActiveMapId(imported.id);
      setHistory(createHistory());
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      showToast(`Opened "${imported.metadata.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open file');
    }
  };

  // Global keyboard shortcuts (Ctrl/Cmd agnostic)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setGalleryOpen((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleExportJson();
        return;
      }
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        handleCameraChange({ ...map.camera, zoom: 1 });
        return;
      }

      if (inInput) return;

      if (e.key === 'Escape') {
        setSearchOpen(false);
        setHelpOpen(false);
        setGalleryOpen(false);
        setHomeOpen(false);
        setToolMode('select');
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setHelpOpen((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        handleCopy();
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        handlePaste();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicate();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelection();
        return;
      }
      if (e.key === 'Tab' && selectedNodeIds.length === 1) {
        e.preventDefault();
        handleAddChild(selectedNodeIds[0]);
        return;
      }
      if (e.key === 'Enter' && selectedNodeIds.length === 1) {
        e.preventDefault();
        handleAddSibling(selectedNodeIds[0]);
        return;
      }
      if (e.key === 'F2' && selectedNodeIds.length === 1) {
        e.preventDefault();
        setEditingNodeId(selectedNodeIds[0]);
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        handleFitView();
        return;
      }
      if (e.key.toLowerCase() === 'v') setToolMode('select');
      if (e.key.toLowerCase() === 'h') setToolMode('pan');
      if (e.key.toLowerCase() === 't') setToolMode('text');
      if (e.key.toLowerCase() === 'a') setToolMode('add');
      if (e.key.toLowerCase() === 'l') setToolMode('link');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    map,
    selectedNodeIds,
    handleUndo,
    handleRedo,
    handleCopy,
    handlePaste,
    handleDuplicate,
    handleDeleteSelection,
    handleAddChild,
    handleAddSibling,
    handleFitView,
    handleExportJson,
    handleCameraChange,
  ]);

  const selectedEdge = selectedEdgeId ? map.edges[selectedEdgeId] ?? null : null;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".mmap,.json,.md,.txt"
        className="hidden"
        onChange={handleImportChosenFile}
      />

      <MindMapCanvas
        map={map}
        selectedNodeIds={selectedNodeIds}
        selectedEdgeId={selectedEdgeId}
        editingNodeId={editingNodeId}
        toolMode={toolMode}
        linkKind={linkKind}
        onCameraChange={handleCameraChange}
        onSelectNodes={(ids, additive) => {
          if (additive) {
            setSelectedNodeIds((prev) => Array.from(new Set([...prev, ...ids])));
          } else {
            setSelectedNodeIds(ids);
          }
        }}
        onSelectEdge={(eid) => {
          setSelectedEdgeId(eid);
          if (eid) setInspectorSection('style');
        }}
        onStartEdit={(id) => setEditingNodeId(id)}
        onFinishEdit={handleFinishEdit}
        onCancelEdit={() => setEditingNodeId(null)}
        onMoveNodesStart={() => setHistory((h) => recordSnapshot(h, map))}
        onMoveNodes={(nextPositions) => {
          setMaps((prev) =>
            prev.map((m) => {
              if (m.id !== activeMapId) return m;
              const nextNodes = { ...m.nodes };
              for (const [id, pos] of Object.entries(nextPositions)) {
                if (nextNodes[id]) nextNodes[id] = { ...nextNodes[id], position: pos };
              }
              return { ...m, nodes: nextNodes };
            }),
          );
        }}
        onResizeNode={(nodeId, width, height) => {
          setMaps((prev) =>
            prev.map((m) => {
              if (m.id !== activeMapId || !m.nodes[nodeId]) return m;
              return {
                ...m,
                nodes: {
                  ...m.nodes,
                  [nodeId]: { ...m.nodes[nodeId], size: { width, height } },
                },
              };
            }),
          );
        }}
        onToggleCollapse={handleToggleCollapse}
        onCreateFreeNode={handleCreateFreeNode}
        onAddChild={handleAddChild}
        onCreateEdge={handleCreateEdge}
        onDeleteEdge={handleDeleteEdge}
        onBranchEdge={handleBranchEdge}
        onJoinEdge={handleJoinEdge}
        onUniteNodes={handleUniteNodes}
        onToggleChecklistItem={handleToggleChecklistItem}
        onAddChecklistItem={handleAddChecklistItem}
        onUpdateChecklistItem={handleUpdateChecklistItem}
        onDeleteChecklistItem={handleDeleteChecklistItem}
        onUpdateNodeContent={handleUpdateNodeContent}
      />

      <TopBar
        title={map.metadata.title}
        canUndo={canUndo(history)}
        canRedo={canRedo(history)}
        onRename={(title) =>
          replaceActiveMap((draft) => {
            draft.metadata.title = title;
          })
        }
        onOpenHome={() => setHomeOpen(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onExportJson={handleExportJson}
        onExportSvg={handleExportSvg}
        onExportPng={handleExportPng}
        onExportMarkdown={handleExportMarkdown}
        onImportFile={() => fileInputRef.current?.click()}
        windowControlsVisible={windowControlsVisible}
      />

      <WindowControls
        visible={windowControlsVisible}
        onVisibilityChange={setWindowControlsVisible}
      />

      <LeftRail
        toolMode={toolMode}
        newNodeKind={newNodeKind}
        inspectorSection={inspectorSection}
        theme={map.view.theme}
        onSelectTool={(t) => setToolMode(t)}
        onSelectNewNodeKind={setNewNodeKind}
        onToggleInspector={(section) => {
          const next = inspectorSection === section ? null : section;
          setInspectorSection(next);
          const bounds = computeBounds(map);
          if (bounds) {
            handleCameraChange(
              fitCameraToBounds(
                bounds,
                { width: window.innerWidth, height: window.innerHeight },
                {
                  top: 84,
                  right: map.view.showMinimap ? 140 : 68,
                  bottom: map.view.showOutlineStrip ? 144 : 96,
                  left: next ? 404 : 96,
                },
              ),
            );
          }
        }}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onToggleTheme={() =>
          handleUpdateView({ theme: map.view.theme === 'dark' ? 'light' : 'dark' })
        }
      />

      <InspectorPanel
        section={inspectorSection}
        map={map}
        selectedNodeIds={selectedNodeIds}
        selectedEdge={selectedEdge}
        linkKind={linkKind}
        onClose={() => setInspectorSection(null)}
        onChangeLinkKind={setLinkKind}
        onUpdateView={handleUpdateView}
        onApplyLayout={handleApplyLayout}
        onAlign={(mode: AlignMode) =>
          replaceActiveMap((draft) => applyPositions(draft, alignNodes(draft, selectedNodeIds, mode)))
        }
        onDistribute={(mode: DistributeMode) =>
          replaceActiveMap((draft) =>
            applyPositions(draft, distributeNodes(draft, selectedNodeIds, mode)),
          )
        }
        onUpdateSelectedNodes={(patch) =>
          replaceActiveMap((draft) => {
            for (const id of selectedNodeIds) {
              const node = draft.nodes[id];
              if (!node) continue;
              if (patch.kind) {
                node.kind = patch.kind;
                if (patch.kind === 'checklist' && !node.content.checklist?.length) {
                  node.content.checklist = [{ id: `ck_${Date.now()}`, text: '', done: false }];
                }
              }
              if ('color' in patch) node.style.color = patch.color;
              if (patch.shape) node.style.shape = patch.shape;
              if (patch.fontSize !== undefined) node.style.fontSize = patch.fontSize;
              if (patch.cornerRadius !== undefined) node.style.cornerRadius = patch.cornerRadius;
              if (patch.paddingX !== undefined) node.style.paddingX = patch.paddingX;
              if (patch.paddingY !== undefined) node.style.paddingY = patch.paddingY;
              if (patch.filled !== undefined) node.style.filled = patch.filled;
              node.size = estimateNodeSize(
                node.kind,
                node.content,
                node.style.paddingX ?? draft.view.nodePaddingX,
                node.style.paddingY ?? draft.view.nodePaddingY,
                node.style.fontSize ?? 14,
              );
            }
          })
        }
        onUpdateNodeContent={(nodeId, patch) =>
          replaceActiveMap((draft) => {
            const node = draft.nodes[nodeId];
            if (!node) return;
            node.content = { ...node.content, ...patch };
            node.size = estimateNodeSize(
              node.kind,
              node.content,
              node.style.paddingX ?? draft.view.nodePaddingX,
              node.style.paddingY ?? draft.view.nodePaddingY,
              node.style.fontSize ?? 14,
            );
          }, false)
        }
        onUpdateEdge={(edgeId, patch) =>
          replaceActiveMap((draft) => {
            if (draft.edges[edgeId]) {
              draft.edges[edgeId] = { ...draft.edges[edgeId], ...patch };
            }
          })
        }
        onDeleteEdge={(edgeId) => {
          replaceActiveMap((draft) => {
            delete draft.edges[edgeId];
          });
          setSelectedEdgeId(null);
        }}
        onDeleteSelectedNodes={handleDeleteSelection}
        onDuplicateSelectedNodes={handleDuplicate}
        onAddChild={handleAddChild}
        onOpenDesignGallery={() => setGalleryOpen(true)}
      />

      {map.view.showOutlineStrip && (
        <OutlineStrip
          map={map}
          selectedNodeIds={selectedNodeIds}
          onJumpToNode={handleJumpToNode}
        />
      )}

      <BottomToolbar
        zoom={map.camera.zoom}
        layoutMode={map.view.layoutMode}
        showMinimap={map.view.showMinimap}
        showOutlineStrip={map.view.showOutlineStrip}
        onZoomIn={() =>
          handleCameraChange({ ...map.camera, zoom: Math.min(3, Number((map.camera.zoom * 1.18).toFixed(3))) })
        }
        onZoomOut={() =>
          handleCameraChange({ ...map.camera, zoom: Math.max(0.16, Number((map.camera.zoom / 1.18).toFixed(3))) })
        }
        onResetZoom={() => handleCameraChange({ ...map.camera, zoom: 1 })}
        onFitView={handleFitView}
        onChangeLayout={handleApplyLayout}
        onToggleMinimap={() => handleUpdateView({ showMinimap: !map.view.showMinimap })}
        onToggleOutlineStrip={() => handleUpdateView({ showOutlineStrip: !map.view.showOutlineStrip })}
      />

      {map.view.showMinimap && <Minimap map={map} onCameraChange={handleCameraChange} />}

      <HomeDrawer
        open={homeOpen}
        maps={maps}
        activeMapId={activeMapId}
        onClose={() => setHomeOpen(false)}
        onSelectMap={(id) => {
          setActiveMapId(id);
          setHistory(createHistory());
          setSelectedNodeIds([]);
          setSelectedEdgeId(null);
        }}
        onCreateBlank={() => {
          const blank = createEmptyMap('Untitled Map', map.view.theme);
          setMaps((prev) => [blank, ...prev]);
          setActiveMapId(blank.id);
          setHistory(createHistory());
          const rootId = Object.keys(blank.nodes)[0];
          setSelectedNodeIds(rootId ? [rootId] : []);
          setEditingNodeId(rootId ?? null);
          setSelectedEdgeId(null);
          setInspectorSection(null);
        }}
        onCreateTemplate={(kind) => {
          const tpl =
            kind === 'shader'
              ? createShaderGraphTemplate(map.view.theme)
              : createDemoMap(map.view.theme);
          tpl.id = `map_${Date.now()}`;
          if (kind === 'mindmap') {
            applyPositions(tpl, computeLayout(tpl, tpl.view.layoutMode));
          }
          setMaps((prev) => [tpl, ...prev]);
          setActiveMapId(tpl.id);
          setHistory(createHistory());
          setSelectedNodeIds([]);
          setSelectedEdgeId(null);
        }}
        onDeleteMap={(id) => {
          setMaps((prev) => {
            const next = prev.filter((m) => m.id !== id);
            if (id === activeMapId && next.length > 0) setActiveMapId(next[0].id);
            return next;
          });
        }}
        onImportFile={() => fileInputRef.current?.click()}
      />

      <SearchModal
        open={searchOpen}
        map={map}
        onClose={() => setSearchOpen(false)}
        onJumpToNode={handleJumpToNode}
      />

      <ShortcutsModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <DesignGalleryModal
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        theme={map.view.theme}
        onToggleTheme={() =>
          handleUpdateView({ theme: map.view.theme === 'dark' ? 'light' : 'dark' })
        }
      />

      {/* Quiet transient toast feedback */}
      {toast && (
        <div
          role="status"
          className="glass-bar motion-enter pointer-events-none fixed top-[64px] left-1/2 -translate-x-1/2 z-[110] px-4 py-2 rounded-full text-[12px] font-medium text-[var(--text-primary)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
