import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  ExternalLink,
  GitMerge,
  Image as ImageIcon,
  Link2,
  Pencil,
  Plus,
  Scissors,
  Upload,
  X,
} from 'lucide-react';
import { readImageFileAsDataUrl } from './readImageFile';
import { countHiddenDescendants, getChildrenIds, getDepthMap, getHiddenNodeIds } from '../../core/graph';
import {
  buildConnectorPath,
  getClosestPointOnConnector,
  getConnectorMidpoint,
  getNearestEdgeSide,
  getNearestSide,
  getPortPoint,
} from '../../core/io';
import { computeSmartGuides, type SmartGuide } from '../../core/layout';
import { getDepthColors, hexWithAlpha, isLightHex } from '../../core/theme';
import type {
  Camera,
  EdgeId,
  EdgeKind,
  HandleSide,
  MindEdge,
  MindMap,
  MindNode,
  NodeId,
  Point,
  ToolMode,
} from '../../core/types';

interface MindMapCanvasProps {
  map: MindMap;
  selectedNodeIds: NodeId[];
  selectedEdgeId: EdgeId | null;
  editingNodeId: NodeId | null;
  toolMode: ToolMode;
  linkKind: EdgeKind;
  onCameraChange: (camera: Camera) => void;
  onSelectNodes: (ids: NodeId[], additive?: boolean) => void;
  onSelectEdge: (edgeId: EdgeId | null) => void;
  onStartEdit: (nodeId: NodeId) => void;
  onFinishEdit: (nodeId: NodeId, newTitle: string) => void;
  onCancelEdit: () => void;
  onMoveNodesStart: () => void;
  onMoveNodes: (deltas: Record<NodeId, Point>) => void;
  onResizeNode: (nodeId: NodeId, width: number, height: number) => void;
  onToggleCollapse: (nodeId: NodeId) => void;
  onCreateFreeNode: (worldPos: Point, kindOverride?: MindNode['kind']) => void;
  onAddChild: (parentId: NodeId, side?: HandleSide) => void;
  onCreateEdge: (
    from: NodeId,
    to: NodeId,
    kind: EdgeKind,
    sides?: { fromSide?: HandleSide; toSide?: HandleSide },
  ) => void;
  onDeleteEdge: (edgeId: EdgeId) => void;
  onBranchEdge: (edgeId: EdgeId, targetNodeId?: NodeId, midPoint?: Point) => void;
  onJoinEdge: (edgeId: EdgeId, sourceNodeId: NodeId, hitPoint: Point, fromSide?: HandleSide) => void;
  onUniteNodes: (nodeIds: NodeId[]) => void;
  onToggleChecklistItem: (nodeId: NodeId, itemId: string) => void;
  onAddChecklistItem: (nodeId: NodeId, afterItemId?: string) => string;
  onUpdateChecklistItem: (nodeId: NodeId, itemId: string, text: string, recordUndo?: boolean) => void;
  onDeleteChecklistItem: (nodeId: NodeId, itemId: string) => void;
  onUpdateNodeContent: (
    nodeId: NodeId,
    patch: Partial<{ title: string; body: string; url: string; imageUrl: string }>,
  ) => void;
  onCanvasContextMenu?: () => void;
}

interface LinkDragState {
  fromId: NodeId;
  fromSide?: HandleSide;
  pointerWorld: Point;
  startClient: Point;
  originAnchor?: Point;
  fromPlus?: boolean;
  branchFromEdgeId?: EdgeId;
  branchMidPoint?: Point;
  moved: boolean;
  shiftKey: boolean;
  hoverTargetId: NodeId | null;
  hoverTargetSide: HandleSide | null;
  hoverEdgeId: EdgeId | null;
  hoverEdgePoint: Point | null;
}

interface BoxSelectState {
  startScreen: Point;
  currScreen: Point;
  additive: boolean;
}

export function MindMapCanvas({
  map,
  selectedNodeIds,
  selectedEdgeId,
  editingNodeId,
  toolMode,
  linkKind,
  onCameraChange,
  onSelectNodes,
  onSelectEdge,
  onStartEdit,
  onFinishEdit,
  onCancelEdit,
  onMoveNodesStart,
  onMoveNodes,
  onResizeNode,
  onToggleCollapse,
  onCreateFreeNode,
  onAddChild,
  onCreateEdge,
  onDeleteEdge,
  onBranchEdge,
  onJoinEdge,
  onUniteNodes,
  onToggleChecklistItem,
  onAddChecklistItem,
  onUpdateChecklistItem,
  onDeleteChecklistItem,
  onUpdateNodeContent,
}: MindMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<NodeId | null>(null);
  const [hoveredPort, setHoveredPort] = useState<{ nodeId: NodeId; side: HandleSide } | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<EdgeId | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [editingItem, setEditingItem] = useState<{ nodeId: NodeId; itemId: string } | null>(null);
  const [editingItemValue, setEditingItemValue] = useState('');
  const itemInputRef = useRef<HTMLInputElement>(null);
  const skipItemBlurRef = useRef<boolean>(false);
  const pendingItemSelectRef = useRef<boolean>(false);
  const [editingLinkNodeId, setEditingLinkNodeId] = useState<NodeId | null>(null);
  const [editingLinkValue, setEditingLinkValue] = useState('');
  const linkInputRef = useRef<HTMLInputElement>(null);
  const skipLinkBlurRef = useRef<boolean>(false);
  const [editingImageNodeId, setEditingImageNodeId] = useState<NodeId | null>(null);
  const [editingImageValue, setEditingImageValue] = useState('');
  const imageInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const imageUploadTargetRef = useRef<NodeId | null>(null);
  const skipImageBlurRef = useRef<boolean>(false);
  const [linkDrag, setLinkDrag] = useState<LinkDragState | null>(null);
  const [boxSelect, setBoxSelect] = useState<BoxSelectState | null>(null);
  const [smartGuides, setSmartGuides] = useState<SmartGuide[]>([]);

  // Smooth spring-interpolated display positions so layout transitions glide smoothly
  const [displayPos, setDisplayPos] = useState<Record<NodeId, Point>>(() => {
    const out: Record<NodeId, Point> = {};
    for (const n of Object.values(map.nodes)) out[n.id] = { ...n.position };
    return out;
  });
  const displayPosRef = useRef<Record<NodeId, Point>>(displayPos);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{
    nodeIds: NodeId[];
    startWorld: Point;
    origins: Record<NodeId, Point>;
    started: boolean;
  } | null>(null);
  const panRef = useRef<{ startClient: Point; startCam: Camera } | null>(null);
  const resizeRef = useRef<{
    nodeId: NodeId;
    startWorld: Point;
    startW: number;
    startH: number;
  } | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const editStartedAtRef = useRef<number>(0);
  const prevEditingIdRef = useRef<NodeId | null>(null);
  const pendingSelectRef = useRef<boolean>(false);
  const mapNodesRef = useRef(map.nodes);
  mapNodesRef.current = map.nodes;

  const camera = map.camera;
  const theme = map.view.theme;
  const vertical = map.view.layoutMode === 'tree-td';
  const lowDetail = camera.zoom < 0.45;
  const minimalDetail = camera.zoom < 0.25;

  const depths = useMemo(() => getDepthMap(map), [map]);
  const hiddenIds = useMemo(() => getHiddenNodeIds(map), [map]);
  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);

  const isSingleBlankNode = useMemo(() => {
    const list = Object.values(map.nodes);
    return list.length === 1 && !list[0].content.title.trim();
  }, [map.nodes]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - rect.width / 2) / camera.zoom + camera.x,
        y: (sy - rect.height / 2) / camera.zoom + camera.y,
      };
    },
    [camera],
  );

  // Sync displayPos smoothly toward map.nodes[id].position (instant when dragging or reduceMotion)
  useEffect(() => {
    const animate = () => {
      const prev = displayPosRef.current;
      const next: Record<NodeId, Point> = {};
      let moving = false;

      for (const node of Object.values(map.nodes)) {
        const cur = prev[node.id] ?? node.position;
        const target = node.position;
        if (map.view.reduceMotion || dragRef.current?.nodeIds.includes(node.id)) {
          next[node.id] = { ...target };
        } else {
          const dx = target.x - cur.x;
          const dy = target.y - cur.y;
          if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
            next[node.id] = { ...target };
          } else {
            next[node.id] = { x: cur.x + dx * 0.36, y: cur.y + dy * 0.36 };
            moving = true;
          }
        }
      }

      displayPosRef.current = next;
      setDisplayPos(next);
      if (moving) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        rafRef.current = null;
      }
    };

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [map.nodes, map.view.reduceMotion]);

  // Focus inline edit input only when entering edit mode for a node (never reset while typing)
  useEffect(() => {
    if (editingNodeId && editingNodeId !== prevEditingIdRef.current) {
      const targetNode = mapNodesRef.current[editingNodeId];
      if (targetNode) {
        prevEditingIdRef.current = editingNodeId;
        editStartedAtRef.current = Date.now();
        pendingSelectRef.current = true;
        setEditValue(targetNode.content.title);
        const focusInput = () => {
          const el = editInputRef.current;
          if (!el) return;
          el.focus({ preventScroll: true });
          if (pendingSelectRef.current && el.value === targetNode.content.title) {
            el.select();
            pendingSelectRef.current = false;
          }
        };
        focusInput();
        const raf = requestAnimationFrame(focusInput);
        return () => cancelAnimationFrame(raf);
      }
    } else if (!editingNodeId) {
      prevEditingIdRef.current = null;
      pendingSelectRef.current = false;
    }
  }, [editingNodeId]);

  // Focus & select inline checklist item input cleanly when opened
  useEffect(() => {
    if (!editingItem) return;
    const el = itemInputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (pendingItemSelectRef.current) {
      pendingItemSelectRef.current = false;
      el.select();
    }
  }, [editingItem]);

  useEffect(() => {
    if (!editingLinkNodeId) return;
    const el = linkInputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.select();
  }, [editingLinkNodeId]);

  useEffect(() => {
    if (!editingImageNodeId) return;
    const el = imageInputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.select();
  }, [editingImageNodeId]);

  const startEditChecklistItem = (nodeId: NodeId, itemId: string, initialText: string) => {
    onCancelEdit();
    setEditingLinkNodeId(null);
    setEditingImageNodeId(null);
    onSelectEdge(null);
    onSelectNodes([nodeId], false);
    skipItemBlurRef.current = false;
    pendingItemSelectRef.current = initialText === 'First item';
    setEditingItemValue(initialText);
    setEditingItem({ nodeId, itemId });
  };

  const commitChecklistItem = (
    nodeId: NodeId,
    itemId: string,
    text: string,
    options?: { addNext?: boolean; deleteIfEmpty?: boolean },
  ) => {
    const trimmed = text.trim();
    const node = mapNodesRef.current[nodeId];
    const totalItems = node?.content.checklist?.length ?? 0;

    if (!trimmed && options?.deleteIfEmpty && totalItems > 1) {
      onDeleteChecklistItem(nodeId, itemId);
      setEditingItem(null);
      return;
    }

    onUpdateChecklistItem(nodeId, itemId, trimmed, true);

    if (options?.addNext) {
      if (!trimmed && totalItems > 1) {
        onDeleteChecklistItem(nodeId, itemId);
        setEditingItem(null);
        return;
      }
      const nextId = onAddChecklistItem(nodeId, itemId);
      pendingItemSelectRef.current = false;
      skipItemBlurRef.current = false;
      setEditingItemValue('');
      setEditingItem({ nodeId, itemId: nextId });
      return;
    }

    setEditingItem(null);
  };

  const openImageFilePicker = (nodeId: NodeId) => {
    imageUploadTargetRef.current = nodeId;
    if (imageFileInputRef.current) {
      imageFileInputRef.current.value = '';
      imageFileInputRef.current.click();
    }
  };

  const handleImageFileSelected = async (file: File | undefined, nodeId: NodeId | null) => {
    if (!file || !nodeId) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      onUpdateNodeContent(nodeId, { imageUrl: dataUrl });
      setEditingImageNodeId(null);
    } catch {
      // Silently ignore invalid files
    }
  };

  // Once React flushes the initial editValue to the input DOM, select all text once
  useEffect(() => {
    if (editingNodeId && pendingSelectRef.current && editInputRef.current) {
      const targetNode = mapNodesRef.current[editingNodeId];
      if (targetNode && editInputRef.current.value === targetNode.content.title) {
        editInputRef.current.focus({ preventScroll: true });
        editInputRef.current.select();
        pendingSelectRef.current = false;
      }
    }
  }, [editingNodeId, editValue]);

  // Track Spacebar for temporary pan tool
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.code === 'Space' && !inInput) {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Wheel pan + cursor-anchored zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.008);
        const nextZoom = Math.min(3, Math.max(0.16, camera.zoom * factor));
        const sx = e.clientX - rect.left - rect.width / 2;
        const sy = e.clientY - rect.top - rect.height / 2;
        const worldX = sx / camera.zoom + camera.x;
        const worldY = sy / camera.zoom + camera.y;
        onCameraChange({
          zoom: Number(nextZoom.toFixed(3)),
          x: worldX - sx / nextZoom,
          y: worldY - sy / nextZoom,
        });
      } else {
        // Trackpad/mouse wheel pan
        onCameraChange({
          ...camera,
          x: camera.x + e.deltaX / camera.zoom,
          y: camera.y + e.deltaY / camera.zoom,
        });
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [camera, onCameraChange]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only handle direct canvas clicks (not propagated from nodes)
    const isMiddle = e.button === 1;
    const shouldPan = isMiddle || spaceDown || toolMode === 'pan';

    if (shouldPan) {
      e.preventDefault();
      setIsPanning(true);
      panRef.current = { startClient: { x: e.clientX, y: e.clientY }, startCam: { ...camera } };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0) return;

    if (toolMode === 'add') {
      e.preventDefault();
      const world = screenToWorld(e.clientX, e.clientY);
      onCreateFreeNode({ x: Math.round(world.x - 74), y: Math.round(world.y - 22) });
      return;
    }

    if (toolMode === 'text') {
      e.preventDefault();
      const world = screenToWorld(e.clientX, e.clientY);
      onCreateFreeNode({ x: Math.round(world.x - 74), y: Math.round(world.y - 22) }, 'text');
      return;
    }

    // Start box-select on empty canvas
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (!e.shiftKey) {
      onSelectNodes([]);
      onSelectEdge(null);
    }
    setBoxSelect({
      startScreen: { x: e.clientX - rect.left, y: e.clientY - rect.top },
      currScreen: { x: e.clientX - rect.left, y: e.clientY - rect.top },
      additive: e.shiftKey,
    });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.canvasBg) return;
    if (editingNodeId || toolMode !== 'select') return;
    e.preventDefault();
    const world = screenToWorld(e.clientX, e.clientY);
    onCreateFreeNode({ x: Math.round(world.x - 74), y: Math.round(world.y - 22) }, 'text');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panRef.current) {
      const dx = (e.clientX - panRef.current.startClient.x) / camera.zoom;
      const dy = (e.clientY - panRef.current.startClient.y) / camera.zoom;
      onCameraChange({
        ...camera,
        x: panRef.current.startCam.x - dx,
        y: panRef.current.startCam.y - dy,
      });
      return;
    }

    if (resizeRef.current) {
      const world = screenToWorld(e.clientX, e.clientY);
      const r = resizeRef.current;
      const nw = Math.max(112, Math.min(460, Math.round(r.startW + (world.x - r.startWorld.x))));
      const nh = Math.max(40, Math.min(320, Math.round(r.startH + (world.y - r.startWorld.y))));
      onResizeNode(r.nodeId, nw, nh);
      return;
    }

    if (linkDrag) {
      const world = screenToWorld(e.clientX, e.clientY);
      const dist = Math.hypot(e.clientX - linkDrag.startClient.x, e.clientY - linkDrag.startClient.y);
      const moved = linkDrag.moved || dist >= 6;
      const branchEdge = linkDrag.branchFromEdgeId ? map.edges[linkDrag.branchFromEdgeId] : undefined;
      const hoverTargetNode = moved
        ? Object.values(map.nodes).find((n) => {
            if (hiddenIds.has(n.id) || n.id === linkDrag.fromId) return false;
            if (branchEdge && (n.id === branchEdge.from || n.id === branchEdge.to)) return false;
            const p = displayPos[n.id] ?? n.position;
            return (
              world.x >= p.x - 20 &&
              world.x <= p.x + n.size.width + 20 &&
              world.y >= p.y - 20 &&
              world.y <= p.y + n.size.height + 20
            );
          }) ?? null
        : null;
      const hoverTargetSide = hoverTargetNode
        ? getNearestSide(displayPos[hoverTargetNode.id] ?? hoverTargetNode.position, hoverTargetNode.size, world)
        : null;

      let hoverEdgeId: EdgeId | null = null;
      let hoverEdgePoint: Point | null = null;
      if (moved && !linkDrag.branchFromEdgeId && !hoverTargetNode) {
        const edgeSnapThreshold = Math.min(28, Math.max(16, 20 / Math.max(0.5, camera.zoom)));
        let bestDist = edgeSnapThreshold;
        for (const edge of visibleEdges) {
          if (edge.from === linkDrag.fromId || edge.to === linkDrag.fromId) continue;
          const ef = map.nodes[edge.from];
          const et = map.nodes[edge.to];
          if (!ef || !et) continue;
          const { sx, sy, tx, ty, isVert } = getEdgeAnchors(ef, et, edge);
          const connStyle = edge.style?.style ?? map.view.connectorStyle;
          const hit = getClosestPointOnConnector(
            world,
            sx,
            sy,
            tx,
            ty,
            connStyle,
            isVert,
            edge.kind === 'CrossLink',
            edge.fromSide,
            edge.toSide,
          );
          if (hit.dist < bestDist) {
            bestDist = hit.dist;
            hoverEdgeId = edge.id;
            hoverEdgePoint = hit.point;
          }
        }
      }

      setLinkDrag({
        ...linkDrag,
        pointerWorld: world,
        moved,
        shiftKey: e.shiftKey,
        hoverTargetId: hoverTargetNode?.id ?? null,
        hoverTargetSide,
        hoverEdgeId,
        hoverEdgePoint,
      });
      return;
    }

    if (dragRef.current) {
      const world = screenToWorld(e.clientX, e.clientY);
      const dx = world.x - dragRef.current.startWorld.x;
      const dy = world.y - dragRef.current.startWorld.y;
      if (!dragRef.current.started && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        dragRef.current.started = true;
        onMoveNodesStart();
      }
      if (dragRef.current.started) {
        const nextPositions: Record<NodeId, Point> = {};
        for (const id of dragRef.current.nodeIds) {
          const orig = dragRef.current.origins[id];
          let x = orig.x + dx;
          let y = orig.y + dy;
          if (map.view.snapToGrid) {
            const g = map.view.gridSize || 20;
            x = Math.round(x / g) * g;
            y = Math.round(y / g) * g;
          }
          nextPositions[id] = { x: Math.round(x), y: Math.round(y) };
        }

        // Gentle Illustrator-style alignment snap (hold Alt to temporarily bypass)
        if (!e.altKey && !map.view.snapToGrid && dragRef.current.nodeIds.length === 1) {
          const dragId = dragRef.current.nodeIds[0];
          const dragNode = map.nodes[dragId];
          if (dragNode) {
            const raw = nextPositions[dragId];
            const others = visibleNodes
              .filter((n) => n.id !== dragId)
              .map((n) => {
                const p = displayPos[n.id] ?? n.position;
                return { x: p.x, y: p.y, width: n.size.width, height: n.size.height };
              });
            const threshold = Math.min(9, Math.max(4, 6 / Math.max(0.4, camera.zoom)));
            const { snappedPos, guides } = computeSmartGuides(
              { x: raw.x, y: raw.y, width: dragNode.size.width, height: dragNode.size.height },
              others,
              threshold,
            );
            nextPositions[dragId] = snappedPos;
            setSmartGuides(guides);
          }
        } else {
          setSmartGuides((prev) => (prev.length === 0 ? prev : []));
        }

        onMoveNodes(nextPositions);
      }
      return;
    }

    if (boxSelect) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setBoxSelect({
        ...boxSelect,
        currScreen: { x: e.clientX - rect.left, y: e.clientY - rect.top },
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panRef.current) {
      panRef.current = null;
      setIsPanning(false);
    }

    if (resizeRef.current) {
      resizeRef.current = null;
    }

    if (linkDrag) {
      if (linkDrag.branchFromEdgeId) {
        if (!linkDrag.moved) {
          e.preventDefault();
          onBranchEdge(linkDrag.branchFromEdgeId, undefined, linkDrag.branchMidPoint);
          setHoveredEdgeId(null);
          setLinkDrag(null);
          return;
        }
        const world = screenToWorld(e.clientX, e.clientY);
        const edge = map.edges[linkDrag.branchFromEdgeId];
        const target = Object.values(map.nodes).find((n) => {
          if (hiddenIds.has(n.id)) return false;
          if (edge && (n.id === edge.from || n.id === edge.to)) return false;
          const p = displayPos[n.id] ?? n.position;
          return (
            world.x >= p.x - 20 &&
            world.x <= p.x + n.size.width + 20 &&
            world.y >= p.y - 20 &&
            world.y <= p.y + n.size.height + 20
          );
        });
        if (target) {
          onBranchEdge(linkDrag.branchFromEdgeId, target.id, linkDrag.branchMidPoint);
          setHoveredEdgeId(null);
        }
        setLinkDrag(null);
        return;
      }
      if (linkDrag.fromPlus && !linkDrag.moved) {
        // Short click on "+" creates a new child node on that exact side and focuses it for typing
        e.preventDefault();
        onAddChild(linkDrag.fromId, linkDrag.fromSide);
        setLinkDrag(null);
        return;
      }
      const world = screenToWorld(e.clientX, e.clientY);
      const target = Object.values(map.nodes).find((n) => {
        if (hiddenIds.has(n.id) || n.id === linkDrag.fromId) return false;
        const p = displayPos[n.id] ?? n.position;
        return (
          world.x >= p.x - 20 &&
          world.x <= p.x + n.size.width + 20 &&
          world.y >= p.y - 20 &&
          world.y <= p.y + n.size.height + 20
        );
      });
      if (target) {
        const fromNode = map.nodes[linkDrag.fromId];
        const fp = fromNode ? displayPos[fromNode.id] ?? fromNode.position : null;
        const tp = displayPos[target.id] ?? target.position;
        const inferredToSide = getNearestSide(tp, target.size, world);
        let inferredFromSide: HandleSide | undefined = linkDrag.fromSide;
        if (!inferredFromSide && fromNode && fp) {
          const fcx = fp.x + fromNode.size.width / 2;
          const fcy = fp.y + fromNode.size.height / 2;
          const tcx = tp.x + target.size.width / 2;
          const tcy = tp.y + target.size.height / 2;
          if (Math.abs(tcx - fcx) >= Math.abs(tcy - fcy)) {
            inferredFromSide = tcx >= fcx ? 'right' : 'left';
          } else {
            inferredFromSide = tcy >= fcy ? 'bottom' : 'top';
          }
        }
        onCreateEdge(linkDrag.fromId, target.id, linkDrag.shiftKey ? 'CrossLink' : linkKind, {
          fromSide: inferredFromSide,
          toSide: inferredToSide,
        });
      } else if (linkDrag.hoverEdgeId && linkDrag.hoverEdgePoint) {
        onJoinEdge(linkDrag.hoverEdgeId, linkDrag.fromId, linkDrag.hoverEdgePoint, linkDrag.fromSide);
      }
      setLinkDrag(null);
    }

    if (dragRef.current) {
      dragRef.current = null;
      setSmartGuides((prev) => (prev.length === 0 ? prev : []));
    }

    if (boxSelect) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const minX = Math.min(boxSelect.startScreen.x, boxSelect.currScreen.x);
        const maxX = Math.max(boxSelect.startScreen.x, boxSelect.currScreen.x);
        const minY = Math.min(boxSelect.startScreen.y, boxSelect.currScreen.y);
        const maxY = Math.max(boxSelect.startScreen.y, boxSelect.currScreen.y);

        if (maxX - minX > 6 || maxY - minY > 6) {
          const wMinX = (minX - rect.width / 2) / camera.zoom + camera.x;
          const wMaxX = (maxX - rect.width / 2) / camera.zoom + camera.x;
          const wMinY = (minY - rect.height / 2) / camera.zoom + camera.y;
          const wMaxY = (maxY - rect.height / 2) / camera.zoom + camera.y;

          const hits: NodeId[] = [];
          for (const n of Object.values(map.nodes)) {
            if (hiddenIds.has(n.id)) continue;
            const p = displayPos[n.id] ?? n.position;
            const overlap =
              p.x < wMaxX && p.x + n.size.width > wMinX && p.y < wMaxY && p.y + n.size.height > wMinY;
            if (overlap) hits.push(n.id);
          }
          onSelectNodes(hits, boxSelect.additive);
        }
      }
      setBoxSelect(null);
    }
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: MindNode) => {
    if (editingNodeId === node.id) return;
    if (e.button === 1 || spaceDown || toolMode === 'pan') return;
    e.stopPropagation();

    if (toolMode === 'text') {
      e.preventDefault();
      onSelectEdge(null);
      onSelectNodes([node.id], false);
      onStartEdit(node.id);
      return;
    }

    if (toolMode === 'link') {
      const world = screenToWorld(e.clientX, e.clientY);
      const np = displayPos[node.id] ?? node.position;
      const startSide = getNearestSide(np, node.size, world);
      setLinkDrag({
        fromId: node.id,
        fromSide: startSide,
        originAnchor: getPortPoint(np, node.size, startSide),
        pointerWorld: world,
        startClient: { x: e.clientX, y: e.clientY },
        moved: true,
        shiftKey: e.shiftKey,
        hoverTargetId: null,
        hoverTargetSide: null,
        hoverEdgeId: null,
        hoverEdgePoint: null,
      });
      containerRef.current?.setPointerCapture(e.pointerId);
      return;
    }

    onSelectEdge(null);
    const additive = e.shiftKey;
    const isAlreadySelected = selectedSet.has(node.id);
    let nextSelected: NodeId[];
    if (additive) {
      nextSelected = isAlreadySelected
        ? selectedNodeIds.filter((id) => id !== node.id)
        : [...selectedNodeIds, node.id];
      onSelectNodes(nextSelected, false);
    } else if (!isAlreadySelected) {
      nextSelected = [node.id];
      onSelectNodes(nextSelected, false);
    } else {
      nextSelected = selectedNodeIds;
    }

    const origins: Record<NodeId, Point> = {};
    for (const id of nextSelected) {
      if (map.nodes[id]) origins[id] = { ...map.nodes[id].position };
    }
    dragRef.current = {
      nodeIds: nextSelected,
      startWorld: screenToWorld(e.clientX, e.clientY),
      origins,
      started: false,
    };
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const startLinkFromHandle = (
    e: React.PointerEvent,
    nodeId: NodeId,
    options?: { fromPlus?: boolean; fromSide?: HandleSide; originAnchor?: Point },
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const world = screenToWorld(e.clientX, e.clientY);
    const fromNode = map.nodes[nodeId];
    const fp = fromNode ? displayPos[nodeId] ?? fromNode.position : null;
    const anchor =
      options?.originAnchor ??
      (fromNode && fp && options?.fromSide ? getPortPoint(fp, fromNode.size, options.fromSide) : undefined);
    setLinkDrag({
      fromId: nodeId,
      fromSide: options?.fromSide,
      pointerWorld: world,
      startClient: { x: e.clientX, y: e.clientY },
      originAnchor: anchor,
      fromPlus: options?.fromPlus,
      moved: !options?.fromPlus,
      shiftKey: e.shiftKey,
      hoverTargetId: null,
      hoverTargetSide: null,
      hoverEdgeId: null,
      hoverEdgePoint: null,
    });
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const startResize = (e: React.PointerEvent, node: MindNode) => {
    e.stopPropagation();
    e.preventDefault();
    onMoveNodesStart();
    resizeRef.current = {
      nodeId: node.id,
      startWorld: screenToWorld(e.clientX, e.clientY),
      startW: node.size.width,
      startH: node.size.height,
    };
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const visibleNodes = useMemo(
    () => Object.values(map.nodes).filter((n) => !hiddenIds.has(n.id)),
    [map.nodes, hiddenIds],
  );

  const visibleEdges = useMemo(
    () => Object.values(map.edges).filter((e) => !hiddenIds.has(e.from) && !hiddenIds.has(e.to)),
    [map.edges, hiddenIds],
  );

  // Subtle dot grid fades cleanly when zooming far out
  const gridOpacity = map.view.showGrid
    ? Math.max(0, Math.min(1, (camera.zoom - 0.22) / 0.55))
    : 0;
  const gridSpacing = (map.view.gridSize || 20) * camera.zoom * 1.5;
  const gridOffsetX = -(camera.x * camera.zoom) % gridSpacing;
  const gridOffsetY = -(camera.y * camera.zoom) % gridSpacing;

  const cursorClass = isPanning
    ? 'cursor-grabbing'
    : spaceDown || toolMode === 'pan'
      ? 'cursor-grab'
      : toolMode === 'text'
        ? 'cursor-text'
        : toolMode === 'add' || linkDrag
          ? 'cursor-crosshair'
          : 'cursor-default';

  const getEdgeAnchors = (from: MindNode, to: MindNode, edge: MindEdge) => {
    const fp = displayPos[from.id] ?? from.position;
    const tp = displayPos[to.id] ?? to.position;
    const fcx = fp.x + from.size.width / 2;
    const fcy = fp.y + from.size.height / 2;
    const tcx = tp.x + to.size.width / 2;
    const tcy = tp.y + to.size.height / 2;

    if (map.view.layoutMode === 'radial') {
      return { sx: fcx, sy: fcy, tx: tcx, ty: tcy, isVert: false };
    }
    // Honor explicit side ports chosen by dragging (e.g. Ali right → Fati left stays horizontal!)
    if (edge.fromSide && edge.toSide) {
      const sp = getPortPoint(fp, from.size, edge.fromSide);
      const tpPort = getPortPoint(tp, to.size, edge.toSide);
      return {
        sx: sp.x,
        sy: sp.y,
        tx: tpPort.x,
        ty: tpPort.y,
        isVert: edge.fromSide === 'top' || edge.fromSide === 'bottom',
      };
    }
    if (edge.kind === 'CrossLink') {
      if (Math.abs(tcx - fcx) < 90) {
        return {
          sx: fp.x + from.size.width,
          sy: fcy,
          tx: tp.x + to.size.width,
          ty: tcy,
          isVert: false,
        };
      }
      const right = tcx >= fcx;
      return {
        sx: right ? fp.x + from.size.width : fp.x,
        sy: fcy,
        tx: right ? tp.x : tp.x + to.size.width,
        ty: tcy,
        isVert: false,
      };
    }
    if (vertical) {
      return {
        sx: fcx,
        sy: fp.y + from.size.height,
        tx: tcx,
        ty: tp.y,
        isVert: true,
      };
    }
    const right = tp.x >= fp.x;
    return {
      sx: right ? fp.x + from.size.width : fp.x,
      sy: fcy,
      tx: right ? tp.x : tp.x + to.size.width,
      ty: tcy,
      isVert: false,
    };
  };

  return (
    <div
      ref={containerRef}
      data-testid="nodal-canvas"
      data-node-count={Object.keys(map.nodes).length}
      data-zoom={camera.zoom.toFixed(2)}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleCanvasDoubleClick}
      className={`relative w-full h-full overflow-hidden touch-none ${cursorClass}`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        backgroundImage: 'var(--vignette)',
      }}
    >
      {/* Subtle zoom-fading dot grid */}
      {gridOpacity > 0.02 && (
        <div
          data-canvas-bg="1"
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: gridOpacity,
            backgroundImage: 'radial-gradient(circle, var(--grid-dot) 1.15px, transparent 1.15px)',
            backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
            backgroundPosition: `calc(50% + ${gridOffsetX}px) calc(50% + ${gridOffsetY}px)`,
          }}
        />
      )}

      {/* World transform layer */}
      <div
        data-canvas-bg="1"
        className="absolute left-1/2 top-1/2 will-change-transform origin-top-left"
        style={{
          transform: `scale(${camera.zoom}) translate(${-camera.x}px, ${-camera.y}px)`,
        }}
      >
        {/* SVG Connector layer */}
        <svg
          aria-hidden="true"
          className="absolute overflow-visible pointer-events-none"
          style={{ left: 0, top: 0, width: 1, height: 1 }}
        >
          <defs>
            {visibleEdges.map((edge) => {
              const from = map.nodes[edge.from];
              const to = map.nodes[edge.to];
              if (!from || !to) return null;
              const { sx, sy, tx, ty } = getEdgeAnchors(from, to, edge);
              const c1 = from.style.color ?? getDepthColors(map.view.palette, depths[from.id] ?? 0, theme).line;
              const c2 = to.style.color ?? getDepthColors(map.view.palette, depths[to.id] ?? 0, theme).line;
              return (
                <linearGradient
                  key={`g-${edge.id}`}
                  id={`edge-grad-${edge.id}`}
                  gradientUnits="userSpaceOnUse"
                  x1={sx}
                  y1={sy}
                  x2={tx}
                  y2={ty}
                >
                  <stop offset="0%" stopColor={c1} stopOpacity={edge.kind === 'CrossLink' ? 0.78 : 0.92} />
                  <stop offset="100%" stopColor={c2} stopOpacity={edge.kind === 'CrossLink' ? 0.78 : 0.92} />
                </linearGradient>
              );
            })}
            <marker
              id="nodal-arrow"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="currentColor" />
            </marker>
            <marker
              id="nodal-arrow-accent"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0A84FF" />
            </marker>
          </defs>

          {visibleEdges.map((edge) => {
            const from = map.nodes[edge.from];
            const to = map.nodes[edge.to];
            if (!from || !to) return null;
            const { sx, sy, tx, ty, isVert } = getEdgeAnchors(from, to, edge);
            const connStyle = edge.style?.style ?? map.view.connectorStyle;
            const isCross = edge.kind === 'CrossLink';
            const d = buildConnectorPath(
              sx,
              sy,
              tx,
              ty,
              connStyle,
              isVert,
              isCross,
              edge.fromSide,
              edge.toSide,
            );
            const isSelected = selectedEdgeId === edge.id;
            const isHovered = hoveredEdgeId === edge.id;
            const thickness = edge.style?.thickness ?? map.view.lineThickness;
            const color = edge.style?.color ?? `url(#edge-grad-${edge.id})`;
            const showArrow = edge.style?.arrow ?? map.view.arrowheads;

            return (
              <g key={edge.id} style={{ color: edge.style?.color ?? getDepthColors(map.view.palette, depths[to.id] ?? 0, theme).line }}>
                {/* Wide invisible hit target for easy edge selection (uses pointerDown so canvas capture doesn't swallow clicks) */}
                <path
                  d={d}
                  data-testid={`edge-hit-${edge.id}`}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={20}
                  className="pointer-events-auto cursor-pointer"
                  onMouseEnter={() => setHoveredEdgeId(edge.id)}
                  onMouseLeave={() => setHoveredEdgeId(null)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onSelectNodes([]);
                    onSelectEdge(edge.id);
                  }}
                />
                {(isSelected || isHovered || linkDrag?.hoverEdgeId === edge.id) && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#0A84FF"
                    strokeOpacity={linkDrag?.hoverEdgeId === edge.id ? 0.42 : isSelected ? 0.36 : 0.22}
                    strokeWidth={linkDrag?.hoverEdgeId === edge.id ? thickness + 7.5 : thickness + 6}
                    strokeLinecap="round"
                  />
                )}
                <path
                  d={d}
                  fill="none"
                  stroke={isSelected ? '#0A84FF' : color}
                  strokeWidth={isSelected ? thickness + 0.6 : thickness}
                  strokeLinecap="round"
                  strokeDasharray={(!(from.junction || to.junction) && isCross) || edge.style?.dashed ? '6 5' : undefined}
                  markerEnd={showArrow ? (isSelected ? 'url(#nodal-arrow-accent)' : 'url(#nodal-arrow)') : undefined}
                  opacity={!(from.junction || to.junction) && isCross && !isSelected && !isHovered ? 0.72 : 0.94}
                />
              </g>
            );
          })}

          {/* Live link-drag preview wire (works from node handles AND from an edge midpoint branch!) */}
          {linkDrag && linkDrag.moved && (linkDrag.branchMidPoint || map.nodes[linkDrag.fromId]) && (() => {
            const from = map.nodes[linkDrag.fromId];
            const fp = from ? displayPos[from.id] ?? from.position : null;
            const fromSide: HandleSide = linkDrag.fromSide ?? (vertical ? 'bottom' : 'right');
            const origin =
              linkDrag.originAnchor ??
              linkDrag.branchMidPoint ??
              (from && fp ? getPortPoint(fp, from.size, fromSide) : linkDrag.pointerWorld);
            const sx = origin.x;
            const sy = origin.y;
            const targetNode = linkDrag.hoverTargetId ? map.nodes[linkDrag.hoverTargetId] : null;
            const tp = targetNode ? displayPos[targetNode.id] ?? targetNode.position : null;
            const toSide: HandleSide | undefined =
              targetNode && tp
                ? linkDrag.hoverTargetSide ?? getNearestSide(tp, targetNode.size, linkDrag.pointerWorld)
                : undefined;
            const targetPort =
              targetNode && tp && toSide ? getPortPoint(tp, targetNode.size, toSide) : null;
            const edgeSnapPoint = !targetPort ? linkDrag.hoverEdgePoint : null;
            const tx = targetPort ? targetPort.x : edgeSnapPoint ? edgeSnapPoint.x : linkDrag.pointerWorld.x;
            const ty = targetPort ? targetPort.y : edgeSnapPoint ? edgeSnapPoint.y : linkDrag.pointerWorld.y;
            const snapToSide: HandleSide | undefined = edgeSnapPoint
              ? Math.abs(tx - sx) >= Math.abs(ty - sy)
                ? tx >= sx
                  ? 'left'
                  : 'right'
                : ty >= sy
                  ? 'top'
                  : 'bottom'
              : toSide;
            const d = buildConnectorPath(
              sx,
              sy,
              tx,
              ty,
              map.view.connectorStyle,
              vertical,
              false,
              linkDrag.branchMidPoint ? undefined : snapToSide ? fromSide : undefined,
              linkDrag.branchMidPoint ? undefined : snapToSide,
            );
            return (
              <g>
                {linkDrag.branchMidPoint && (
                  <circle cx={sx} cy={sy} r={6} fill="#0A84FF" opacity={0.95} />
                )}
                <path
                  d={d}
                  fill="none"
                  stroke="#0A84FF"
                  strokeOpacity={0.25}
                  strokeWidth={7}
                  strokeLinecap="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke="#0A84FF"
                  strokeWidth={2.2}
                  strokeDasharray={!linkDrag.branchMidPoint && !edgeSnapPoint && (linkDrag.shiftKey || linkKind === 'CrossLink') ? '6 5' : undefined}
                  strokeLinecap="round"
                  opacity={0.96}
                />
                {(targetPort || edgeSnapPoint) && (
                  <circle
                    cx={tx}
                    cy={ty}
                    r={edgeSnapPoint ? 10 : 8}
                    fill={edgeSnapPoint ? 'rgba(10,132,255,0.26)' : 'rgba(10,132,255,0.2)'}
                    stroke="#0A84FF"
                    strokeWidth={2}
                  />
                )}
                <circle cx={tx} cy={ty} r={edgeSnapPoint ? 5.5 : 4.5} fill="#0A84FF" />
              </g>
            );
          })()}
        </svg>

        {/* Crisp hairline smart alignment guides (Illustrator-style gentle snap, behind nodes so text stays spotless) */}
        {smartGuides.length > 0 && (
          <svg
            aria-hidden="true"
            data-testid="smart-guides"
            className="absolute overflow-visible pointer-events-none"
            style={{ left: 0, top: 0, width: 1, height: 1, zIndex: 0 }}
          >
            {smartGuides.map((g, i) => {
              const sw = 1.2 / camera.zoom;
              const dash = `${4 / camera.zoom} ${3 / camera.zoom}`;
              const r = 2.8 / camera.zoom;
              return g.axis === 'y' ? (
                <g key={`sg-${i}`}>
                  <line
                    x1={g.from}
                    y1={g.position}
                    x2={g.to}
                    y2={g.position}
                    stroke="#0A84FF"
                    strokeOpacity={0.9}
                    strokeWidth={sw}
                    strokeDasharray={dash}
                  />
                  <circle cx={g.from} cy={g.position} r={r} fill="#0A84FF" />
                  <circle cx={g.to} cy={g.position} r={r} fill="#0A84FF" />
                </g>
              ) : (
                <g key={`sg-${i}`}>
                  <line
                    x1={g.position}
                    y1={g.from}
                    x2={g.position}
                    y2={g.to}
                    stroke="#0A84FF"
                    strokeOpacity={0.9}
                    strokeWidth={sw}
                    strokeDasharray={dash}
                  />
                  <circle cx={g.position} cy={g.from} r={r} fill="#0A84FF" />
                  <circle cx={g.position} cy={g.to} r={r} fill="#0A84FF" />
                </g>
              );
            })}
          </svg>
        )}

        {/* Nodes layer */}
        {visibleNodes.map((node) => {
          const pos = displayPos[node.id] ?? node.position;
          const depth = depths[node.id] ?? 0;
          const dc = getDepthColors(map.view.palette, depth, theme);
          const customColor = node.style.color;
          const bg = customColor
            ? node.style.filled !== false
              ? customColor
              : hexWithAlpha(customColor, theme === 'dark' ? 0.24 : 0.14)
            : dc.bg;
          const border = customColor ?? dc.border;
          const textColor =
            node.style.textColor ??
            (customColor && node.style.filled !== false
              ? isLightHex(customColor)
                ? '#1D1D1F'
                : '#FFFFFF'
              : dc.text);
          const isSelected = selectedSet.has(node.id);
          const isDropTarget = linkDrag?.moved && linkDrag.hoverTargetId === node.id;
          const isHovered = hoveredNodeId === node.id;
          const isEditing = editingNodeId === node.id;
          const childrenIds = getChildrenIds(map, node.id);
          const hasChildren = childrenIds.length > 0;
          const hiddenCount = node.collapsed ? countHiddenDescendants(map, node.id) : 0;
          const radius =
            node.style.shape === 'pill'
              ? 9999
              : node.style.shape === 'sharp'
                ? 4
                : node.style.cornerRadius ?? map.view.nodeCornerRadius;
          const padX = node.style.paddingX ?? map.view.nodePaddingX;
          const padY = node.style.paddingY ?? map.view.nodePaddingY;
          const fontSize = node.style.fontSize ?? (depth === 0 ? 15 : 13.5);

          // Compact draggable circular junction dot for united multi-parent links
          if (node.junction) {
            return (
              <div
                key={node.id}
                data-testid={`node-${node.id}`}
                data-junction="true"
                data-selected={isSelected ? 'true' : 'false'}
                title="Junction dot — drag to move · click + to pull a united link"
                style={{
                  transform: `translate(${pos.x}px, ${pos.y}px)`,
                  width: node.size.width,
                  height: node.size.height,
                  boxShadow:
                    isDropTarget || isSelected
                      ? '0 0 0 3px rgba(10,132,255,0.35), 0 4px 12px rgba(10,132,255,0.4)'
                      : isHovered
                        ? '0 0 0 4px rgba(10,132,255,0.24)'
                        : '0 2px 8px rgba(0,0,0,0.4)',
                }}
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                className="group absolute left-0 top-0 rounded-full bg-[#0A84FF] border-2 border-[var(--bg-canvas)] cursor-grab active:cursor-grabbing z-20 animate-node-in"
              >
                {(isHovered || isSelected || toolMode === 'link') && (
                  <button
                    type="button"
                    data-testid={`plus-handle-${node.id}`}
                    aria-label="Pull another united link from junction"
                    title="Click to add child · Drag to link to another node"
                    onPointerDown={(e) => {
                      const side: HandleSide = vertical ? 'right' : 'bottom';
                      const anchor = getPortPoint(pos, node.size, side);
                      startLinkFromHandle(e, node.id, { fromPlus: true, fromSide: side, originAnchor: anchor });
                    }}
                    style={
                      vertical
                        ? { right: -22, top: '50%', transform: 'translateY(-50%)' }
                        : { bottom: -22, left: '50%', transform: 'translateX(-50%)' }
                    }
                    className="absolute w-[18px] h-[18px] rounded-full bg-[#0A84FF] text-white border border-white/30 flex items-center justify-center shadow-[0_2px_8px_rgba(10,132,255,0.5)] hover:scale-110 active:scale-95 transition-transform cursor-crosshair"
                  >
                    <Plus className="w-3 h-3" strokeWidth={2.8} />
                  </button>
                )}
              </div>
            );
          }

          return (
            <div
              key={node.id}
              data-testid={`node-${node.id}`}
              data-selected={isSelected ? 'true' : 'false'}
              style={{
                transform: `translate(${pos.x}px, ${pos.y}px)`,
                width: node.size.width,
                minHeight: node.size.height,
                borderRadius: radius,
                backgroundColor: bg,
                borderColor: isDropTarget || isSelected ? '#0A84FF' : hexWithAlpha(border, isHovered ? 0.92 : 0.56),
                color: textColor,
                boxShadow: minimalDetail
                  ? undefined
                  : isDropTarget
                    ? `0 0 0 2.5px #0A84FF, 0 0 0 9px rgba(10,132,255,0.32), 0 12px 28px rgba(0,0,0,0.34)`
                    : isSelected
                      ? `0 0 0 2px #0A84FF, 0 0 0 6px var(--accent-glow), 0 12px 28px rgba(0,0,0,0.34)`
                      : isHovered && !lowDetail
                        ? `0 0 0 1px ${hexWithAlpha(border, 0.35)}, 0 10px 26px rgba(0,0,0,0.32)`
                        : undefined,
              }}
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onStartEdit(node.id);
              }}
              onMouseEnter={() => setHoveredNodeId(node.id)}
              onMouseMove={(e) => {
                if (lowDetail || isEditing || node.collapsed) return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const side = getNearestEdgeSide(
                  (e.clientX - rect.left) / rect.width,
                  (e.clientY - rect.top) / rect.height,
                );
                if (!side) return;
                setHoveredPort((prev) =>
                  prev?.nodeId === node.id && prev.side === side ? prev : { nodeId: node.id, side },
                );
              }}
              onMouseLeave={() => {
                setHoveredNodeId(null);
                setHoveredPort((prev) => (prev?.nodeId === node.id ? null : prev));
              }}
              className={`group absolute left-0 top-0 border select-none animate-node-in ${
                !lowDetail ? 'nodal-node-shadow' : ''
              } transition-[box-shadow,border-color] duration-150 ${
                toolMode === 'link'
                  ? 'cursor-crosshair'
                  : isEditing || toolMode === 'text'
                    ? 'cursor-text'
                    : 'cursor-grab active:cursor-grabbing'
              }`}
            >
              {/* Content */}
              {!minimalDetail ? (
                <div
                  className="flex flex-col justify-center gap-1.5"
                  style={{ padding: `${padY}px ${padX}px` }}
                >
                  {isEditing ? (
                    <input
                      ref={editInputRef}
                      data-testid={`node-input-${node.id}`}
                      type="text"
                      autoFocus
                      value={editValue}
                      placeholder="Type your idea..."
                      onChange={(e) => setEditValue(e.target.value)}
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          onFinishEdit(node.id, editValue);
                        } else if (e.key === 'Tab') {
                          e.preventDefault();
                          onFinishEdit(node.id, editValue);
                          onAddChild(node.id);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          onCancelEdit();
                        }
                      }}
                      onBlur={() => {
                        if (Date.now() - editStartedAtRef.current < 180) {
                          requestAnimationFrame(() => editInputRef.current?.focus({ preventScroll: true }));
                          return;
                        }
                        onFinishEdit(node.id, editValue);
                      }}
                      className="w-full bg-transparent outline-none font-display font-medium text-center"
                      style={{ fontSize, color: textColor }}
                    />
                  ) : (
                    <div
                      className={`font-display leading-snug text-center break-words ${
                        depth === 0 ? 'font-semibold tracking-[-0.01em]' : 'font-medium'
                      }`}
                      style={{ fontSize }}
                    >
                      {node.content.title.trim() ? (
                        node.content.title
                      ) : (
                        <span className="inline-flex items-center gap-1 opacity-55">
                          <span className="inline-block w-[1.5px] h-[14px] bg-[var(--accent)] animate-caret-pulse rounded-full" />
                          <span>{isSingleBlankNode ? 'Type your first idea' : 'Untitled'}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Rich kinds */}
                  {!lowDetail && node.kind === 'note' && (node.content.body || isSelected) && (
                    <div
                      className="text-[11.5px] leading-relaxed text-center whitespace-pre-wrap"
                      style={{ opacity: node.content.body ? 0.72 : 0.45 }}
                    >
                      {node.content.body || 'Add note details in Style → Content'}
                    </div>
                  )}

                  {!lowDetail && node.kind === 'checklist' && (
                    <div
                      className="space-y-1 pt-0.5 text-left"
                      onPointerDown={(e) => {
                        if (editingItem?.nodeId === node.id) e.stopPropagation();
                      }}
                    >
                      {(node.content.checklist ?? []).map((item, idx) => {
                        const isItemEditing =
                          editingItem?.nodeId === node.id && editingItem.itemId === item.id;
                        const canDelete = (node.content.checklist?.length ?? 0) > 0;
                        return (
                          <div
                            key={item.id}
                            data-testid={`checklist-item-${node.id}-${item.id}`}
                            className="group/item flex items-center gap-1.5 min-h-[21px] text-[11.5px] leading-tight"
                          >
                            <button
                              type="button"
                              aria-label={item.done ? 'Mark item incomplete' : 'Mark item complete'}
                              data-testid={`checklist-toggle-${node.id}-${item.id}`}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleChecklistItem(node.id, item.id);
                              }}
                              className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                item.done
                                  ? 'bg-[#0A84FF] border-[#0A84FF] text-white'
                                  : 'border-current/45 hover:border-[#0A84FF]'
                              }`}
                            >
                              {item.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                            </button>

                            {isItemEditing ? (
                              <input
                                ref={itemInputRef}
                                data-testid={`checklist-input-${node.id}-${item.id}`}
                                type="text"
                                autoFocus
                                value={editingItemValue}
                                placeholder={idx === 0 ? 'First item...' : 'New item...'}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditingItemValue(val);
                                  onUpdateChecklistItem(node.id, item.id, val, false);
                                }}
                                onPointerDown={(e) => e.stopPropagation()}
                                onMouseDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onClick={(e) => e.stopPropagation()}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    skipItemBlurRef.current = true;
                                    commitChecklistItem(node.id, item.id, editingItemValue, {
                                      addNext: true,
                                    });
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    skipItemBlurRef.current = true;
                                    commitChecklistItem(node.id, item.id, editingItemValue, {
                                      deleteIfEmpty: true,
                                    });
                                  } else if (e.key === 'Backspace' && editingItemValue === '') {
                                    if ((node.content.checklist?.length ?? 0) > 1) {
                                      e.preventDefault();
                                      skipItemBlurRef.current = true;
                                      onDeleteChecklistItem(node.id, item.id);
                                      setEditingItem(null);
                                    }
                                  }
                                }}
                                onBlur={() => {
                                  if (skipItemBlurRef.current) {
                                    skipItemBlurRef.current = false;
                                    return;
                                  }
                                  commitChecklistItem(node.id, item.id, editingItemValue, {
                                    deleteIfEmpty: true,
                                  });
                                }}
                                className="flex-1 min-w-0 bg-black/18 border border-[#0A84FF]/60 rounded-[4px] px-1 py-0.5 text-[11.5px] leading-tight outline-none"
                                style={{ color: textColor }}
                              />
                            ) : (
                              <button
                                type="button"
                                data-testid={`checklist-text-${node.id}-${item.id}`}
                                title="Click to edit item"
                                onPointerDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  startEditChecklistItem(node.id, item.id, item.text);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEditChecklistItem(node.id, item.id, item.text);
                                }}
                                className={`flex-1 min-w-0 text-left px-1 py-0.5 rounded-[4px] truncate cursor-text hover:bg-white/8 transition-colors ${
                                  item.done ? 'line-through opacity-65' : item.text ? 'opacity-94' : 'opacity-45 italic'
                                }`}
                              >
                                {item.text || (idx === 0 ? 'First item...' : 'New item...')}
                              </button>
                            )}

                            {canDelete && (
                              <button
                                type="button"
                                aria-label="Remove checklist item"
                                data-testid={`checklist-delete-${node.id}-${item.id}`}
                                title="Remove item"
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isItemEditing) {
                                    skipItemBlurRef.current = true;
                                    setEditingItem(null);
                                  }
                                  onDeleteChecklistItem(node.id, item.id);
                                }}
                                className={`w-4 h-4 rounded flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:text-[#FF453A] ${
                                  isItemEditing
                                    ? 'opacity-65 hover:opacity-100'
                                    : 'opacity-0 group-hover/item:opacity-65 hover:!opacity-100'
                                }`}
                              >
                                <X className="w-2.5 h-2.5" strokeWidth={2.5} />
                              </button>
                            )}
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        data-testid={`checklist-add-${node.id}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          const newId = onAddChecklistItem(node.id);
                          startEditChecklistItem(node.id, newId, '');
                        }}
                        className={`w-full flex items-center gap-1.5 px-0.5 py-0.5 mt-0.5 rounded-[5px] text-[11px] font-medium transition-opacity cursor-pointer hover:bg-white/8 ${
                          isSelected || isHovered || (node.content.checklist?.length ?? 0) === 0
                            ? 'opacity-72 hover:opacity-100'
                            : 'opacity-45 hover:opacity-100'
                        }`}
                        style={{ color: textColor }}
                      >
                        <Plus className="w-3 h-3 shrink-0" strokeWidth={2.4} />
                        <span>Add item</span>
                      </button>
                    </div>
                  )}

                  {!lowDetail && node.kind === 'link' && (() => {
                    const isEditingUrl = editingLinkNodeId === node.id;
                    const commitUrl = (raw: string) => {
                      onUpdateNodeContent(node.id, { url: raw.trim() });
                      setEditingLinkNodeId(null);
                    };
                    if (isEditingUrl) {
                      return (
                        <input
                          ref={linkInputRef}
                          data-testid={`link-input-${node.id}`}
                          type="url"
                          autoFocus
                          value={editingLinkValue}
                          placeholder="https://example.com"
                          onChange={(e) => setEditingLinkValue(e.target.value)}
                          onPointerDown={(e) => e.stopPropagation()}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              skipLinkBlurRef.current = true;
                              commitUrl(editingLinkValue);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              skipLinkBlurRef.current = true;
                              setEditingLinkNodeId(null);
                            }
                          }}
                          onBlur={() => {
                            if (skipLinkBlurRef.current) {
                              skipLinkBlurRef.current = false;
                              return;
                            }
                            commitUrl(editingLinkValue);
                          }}
                          className="w-full h-7 px-2 rounded-[6px] bg-black/22 border border-[#0A84FF]/70 text-[11.5px] outline-none"
                          style={{ color: textColor }}
                        />
                      );
                    }
                    return node.content.url ? (
                      <div className="flex items-center justify-center gap-1 min-w-0">
                        <a
                          data-testid={`link-anchor-${node.id}`}
                          href={
                            node.content.url.startsWith('http')
                              ? node.content.url
                              : `https://${node.content.url}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] font-medium opacity-84 hover:opacity-100 underline decoration-current/35 truncate min-w-0"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {node.content.url.replace(/^https?:\/\//, '')}
                          </span>
                        </a>
                        {(isSelected || isHovered) && (
                          <button
                            type="button"
                            data-testid={`link-edit-${node.id}`}
                            aria-label="Edit link URL"
                            title="Edit URL"
                            onPointerDown={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onCancelEdit();
                              setEditingItem(null);
                              setEditingImageNodeId(null);
                              skipLinkBlurRef.current = false;
                              setEditingLinkValue(node.content.url ?? '');
                              setEditingLinkNodeId(node.id);
                            }}
                            className="w-5 h-5 rounded-[5px] flex items-center justify-center shrink-0 opacity-72 hover:opacity-100 hover:bg-white/12 transition-opacity cursor-pointer"
                          >
                            <Pencil className="w-2.5 h-2.5" strokeWidth={2.2} />
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-testid={`link-add-${node.id}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onCancelEdit();
                          setEditingItem(null);
                          setEditingImageNodeId(null);
                          onSelectEdge(null);
                          onSelectNodes([node.id], false);
                          skipLinkBlurRef.current = false;
                          setEditingLinkValue('');
                          setEditingLinkNodeId(node.id);
                        }}
                        className="w-full h-7 rounded-[7px] border border-dashed border-current/30 hover:border-[#0A84FF] hover:bg-white/6 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium opacity-72 hover:opacity-100 transition-all cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 shrink-0" />
                        <span>Add URL</span>
                      </button>
                    );
                  })()}

                  {!lowDetail && node.kind === 'image' && (() => {
                    const isEditingImgUrl = editingImageNodeId === node.id;
                    const commitImgUrl = (raw: string) => {
                      const trimmed = raw.trim();
                      if (trimmed) onUpdateNodeContent(node.id, { imageUrl: trimmed });
                      setEditingImageNodeId(null);
                    };
                    return (
                      <div
                        className="group/img relative mt-0.5 w-full h-[98px] rounded-[9px] overflow-hidden bg-black/22 border border-white/12 flex items-center justify-center"
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const file = e.dataTransfer.files?.[0];
                          void handleImageFileSelected(file, node.id);
                        }}
                      >
                        {isEditingImgUrl ? (
                          <div
                            className="w-full h-full px-2.5 flex flex-col items-center justify-center gap-1.5"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <input
                              ref={imageInputRef}
                              data-testid={`image-url-input-${node.id}`}
                              type="url"
                              autoFocus
                              value={editingImageValue}
                              placeholder="Paste image URL (https://...)"
                              onChange={(e) => setEditingImageValue(e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  skipImageBlurRef.current = true;
                                  commitImgUrl(editingImageValue);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  skipImageBlurRef.current = true;
                                  setEditingImageNodeId(null);
                                }
                              }}
                              onBlur={() => {
                                if (skipImageBlurRef.current) {
                                  skipImageBlurRef.current = false;
                                  return;
                                }
                                commitImgUrl(editingImageValue);
                              }}
                              className="w-full h-7 px-2 rounded-[6px] bg-black/30 border border-[#0A84FF]/70 text-[11px] outline-none"
                              style={{ color: textColor }}
                            />
                            <button
                              type="button"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                openImageFilePicker(node.id);
                              }}
                              className="text-[10.5px] font-medium opacity-75 hover:opacity-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Upload className="w-2.5 h-2.5" />
                              <span>or upload from device</span>
                            </button>
                          </div>
                        ) : node.content.imageUrl ? (
                          <>
                            <img
                              data-testid={`image-preview-${node.id}`}
                              src={node.content.imageUrl}
                              alt={node.content.title || 'Node image'}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <div
                              className={`absolute top-1.5 right-1.5 flex items-center gap-1 p-0.5 rounded-lg bg-black/62 backdrop-blur-md border border-white/15 transition-opacity ${
                                isSelected || isHovered ? 'opacity-100' : 'opacity-0'
                              }`}
                            >
                              <button
                                type="button"
                                data-testid={`image-replace-${node.id}`}
                                aria-label="Upload replacement image"
                                title="Upload image"
                                onPointerDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openImageFilePicker(node.id);
                                }}
                                className="w-5 h-5 rounded-md text-white/90 hover:bg-white/18 flex items-center justify-center cursor-pointer"
                              >
                                <Upload className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                data-testid={`image-edit-url-${node.id}`}
                                aria-label="Edit image URL"
                                title="Edit image URL"
                                onPointerDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  skipImageBlurRef.current = false;
                                  setEditingImageValue(
                                    node.content.imageUrl?.startsWith('data:')
                                      ? ''
                                      : node.content.imageUrl ?? '',
                                  );
                                  setEditingImageNodeId(node.id);
                                }}
                                className="w-5 h-5 rounded-md text-white/90 hover:bg-white/18 flex items-center justify-center cursor-pointer"
                              >
                                <Link2 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                data-testid={`image-clear-${node.id}`}
                                aria-label="Remove image"
                                title="Remove image"
                                onPointerDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateNodeContent(node.id, { imageUrl: '' });
                                }}
                                className="w-5 h-5 rounded-md text-white/90 hover:text-[#FF453A] hover:bg-white/18 flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-2 px-2">
                            <ImageIcon className="w-5 h-5 opacity-48" />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                data-testid={`image-upload-${node.id}`}
                                onPointerDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCancelEdit();
                                  onSelectEdge(null);
                                  onSelectNodes([node.id], false);
                                  openImageFilePicker(node.id);
                                }}
                                className="h-6 px-2.5 rounded-md bg-[#0A84FF] text-white text-[10.5px] font-medium inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                              >
                                <Upload className="w-2.5 h-2.5" strokeWidth={2.4} />
                                <span>Upload</span>
                              </button>
                              <button
                                type="button"
                                data-testid={`image-add-url-${node.id}`}
                                onPointerDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCancelEdit();
                                  setEditingItem(null);
                                  setEditingLinkNodeId(null);
                                  onSelectEdge(null);
                                  onSelectNodes([node.id], false);
                                  skipImageBlurRef.current = false;
                                  setEditingImageValue('');
                                  setEditingImageNodeId(node.id);
                                }}
                                className="h-6 px-2.5 rounded-md bg-white/10 hover:bg-white/18 border border-white/15 text-[10.5px] font-medium inline-flex items-center gap-1 transition-all cursor-pointer"
                              >
                                <Link2 className="w-2.5 h-2.5" strokeWidth={2.4} />
                                <span>URL</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="w-full h-full" />
              )}

              {/* Only show compact expand badge when a branch is actually collapsed (resting "<" icon removed) */}
              {node.collapsed && hiddenCount > 0 && !minimalDetail && (() => {
                const outgoingHier = Object.values(map.edges).find(
                  (e) => e.from === node.id && e.kind === 'Hierarchy',
                );
                const collapseVert = outgoingHier?.fromSide
                  ? outgoingHier.fromSide === 'bottom' || outgoingHier.fromSide === 'top'
                  : vertical;
                return (
                  <button
                    type="button"
                    aria-label={`Expand ${node.content.title || 'branch'}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleCollapse(node.id);
                    }}
                    style={{
                      borderColor: hexWithAlpha(border, 0.72),
                      backgroundColor: border,
                      color: '#FFFFFF',
                      ...(collapseVert
                        ? { bottom: -11, left: '50%', transform: 'translateX(-50%)' }
                        : { right: -11, top: '50%', transform: 'translateY(-50%)' }),
                    }}
                    className="absolute z-20 h-[22px] min-w-[22px] px-1 rounded-full border flex items-center justify-center text-[10px] font-mono-nums font-semibold shadow-[0_2px_8px_rgba(0,0,0,0.3)] hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                  >
                    <span className="flex items-center gap-0.5">
                      <span>{hiddenCount}</span>
                      <ChevronRight className="w-2.5 h-2.5" strokeWidth={2.5} />
                    </span>
                  </button>
                );
              })()}

              {/* 4-side port dots: hovering any dot smoothly moves the single blue "+" button onto that exact side */}
              {!lowDetail && !isEditing && !node.collapsed && (() => {
                const showPorts = isHovered || isSelected || toolMode === 'link';
                const defaultPlusSide: HandleSide = vertical ? 'bottom' : 'right';
                const activePlusSide: HandleSide =
                  hoveredPort?.nodeId === node.id ? hoveredPort.side : defaultPlusSide;
                const sides: Array<{ side: HandleSide; posClass: string; stripClass: string }> = [
                  {
                    side: 'top',
                    posClass: 'top-0 left-1/2 -translate-x-1/2 -translate-y-1/2',
                    stripClass: 'top-[-18px] left-2 right-2 h-[20px]',
                  },
                  {
                    side: 'right',
                    posClass: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2',
                    stripClass: 'right-[-18px] top-2 bottom-2 w-[20px]',
                  },
                  {
                    side: 'bottom',
                    posClass: 'bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2',
                    stripClass: 'bottom-[-18px] left-2 right-2 h-[20px]',
                  },
                  {
                    side: 'left',
                    posClass: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2',
                    stripClass: 'left-[-18px] top-2 bottom-2 w-[20px]',
                  },
                ];
                return sides.map(({ side, posClass, stripClass }) => {
                  const isPlusHere = activePlusSide === side;
                  return (
                    <div key={side} className="contents">
                      {/* Full-side hover strip just outside each edge so moving near any side brings the + button there */}
                      <div
                        aria-hidden="true"
                        data-testid={`edge-strip-${side}-${node.id}`}
                        onMouseMove={(e) => e.stopPropagation()}
                        onMouseEnter={() => {
                          setHoveredNodeId(node.id);
                          setHoveredPort({ nodeId: node.id, side });
                        }}
                        className={`absolute z-10 ${stripClass} ${
                          showPorts ? 'pointer-events-auto' : 'pointer-events-none'
                        }`}
                      />
                      <div
                        data-testid={`port-zone-${side}-${node.id}`}
                        onMouseMove={(e) => e.stopPropagation()}
                        onMouseEnter={() => {
                          setHoveredNodeId(node.id);
                          setHoveredPort({ nodeId: node.id, side });
                        }}
                        className={`absolute z-20 w-[30px] h-[30px] flex items-center justify-center ${posClass} ${
                          showPorts ? 'pointer-events-auto' : 'pointer-events-none'
                        }`}
                      >
                      {isPlusHere ? (
                        <button
                          type="button"
                          data-testid={`plus-handle-${node.id}`}
                          data-side={side}
                          aria-label={`Add child or drag to link from ${side}`}
                          title={`Click to add node on ${side} · Drag to link`}
                          onPointerDown={(e) => {
                            const anchor = getPortPoint(pos, node.size, side);
                            startLinkFromHandle(e, node.id, {
                              fromPlus: true,
                              fromSide: side,
                              originAnchor: anchor,
                            });
                          }}
                          className={`w-[22px] h-[22px] rounded-full bg-[#0A84FF] text-white flex items-center justify-center shadow-[0_3px_10px_rgba(10,132,255,0.52)] hover:scale-110 active:scale-95 transition-all duration-150 cursor-crosshair ${
                            showPorts ? 'opacity-100 scale-100' : 'opacity-0 scale-75 pointer-events-none'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" strokeWidth={2.7} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid={`handle-${side}-${node.id}`}
                          aria-label={`Drag to link from ${side}`}
                          title={`Hover to move + here · Drag to link from ${side}`}
                          onPointerDown={(e) => startLinkFromHandle(e, node.id, { fromSide: side })}
                          className={`w-[11px] h-[11px] rounded-full bg-[var(--bg-panel-solid)] border-2 border-[#0A84FF] transition-all duration-150 cursor-crosshair ${
                            showPorts ? 'opacity-100' : 'opacity-0 pointer-events-none'
                          }`}
                        />
                      )}
                      </div>
                    </div>
                  );
                });
              })()}

              {/* Subtle resize grip bottom-right when selected */}
              {isSelected && !lowDetail && !isEditing && (
                <div
                  onPointerDown={(e) => startResize(e, node)}
                  title="Drag to resize"
                  className="absolute right-[2px] bottom-[2px] w-3 h-3 cursor-nwse-resize opacity-60 hover:opacity-100 flex items-end justify-end p-[1px]"
                >
                  <span className="w-1.5 h-1.5 border-r-[1.5px] border-b-[1.5px] border-current rounded-br-[2px]" />
                </div>
              )}
            </div>
          );
        })}

        {/* Floating edge labels rendered above nodes so they never clip behind boxes in tree layouts */}
        {map.view.showLabels && !lowDetail && map.view.layoutMode !== 'radial' && (
          <svg
            aria-hidden="true"
            className="absolute overflow-visible pointer-events-none z-30"
            style={{ left: 0, top: 0, width: 1, height: 1 }}
          >
            {visibleEdges.map((edge) => {
              if (!edge.label) return null;
              const from = map.nodes[edge.from];
              const to = map.nodes[edge.to];
              if (!from || !to) return null;
              const { sx, sy, tx, ty, isVert } = getEdgeAnchors(from, to, edge);
              const isSelected = selectedEdgeId === edge.id;
              const isCross = edge.kind === 'CrossLink';
              const connStyle = edge.style?.style ?? map.view.connectorStyle;
              const mid = getConnectorMidpoint(sx, sy, tx, ty, connStyle, isVert, isCross, edge.fromSide, edge.toSide);
              return (
                <g key={`lbl-${edge.id}`} transform={`translate(${mid.x}, ${mid.y})`}>
                  <rect
                    x={-edge.label.length * 3.5 - 8}
                    y={-10}
                    width={edge.label.length * 7 + 16}
                    height={20}
                    rx={10}
                    fill={theme === 'dark' ? '#17171C' : '#FFFFFF'}
                    stroke={isSelected ? '#0A84FF' : theme === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)'}
                    strokeWidth={1}
                  />
                  <text
                    textAnchor="middle"
                    y={3.5}
                    fontSize={10.5}
                    fontWeight={500}
                    fontFamily="Plus Jakarta Sans, sans-serif"
                    fill={theme === 'dark' ? '#D6D6DC' : '#3A3A3C'}
                  >
                    {edge.label}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {/* Inline midpoint controls: Cut link (scissors) + Unite/Branch (+) */}
        {!lowDetail && !linkDrag && visibleEdges.map((edge) => {
          const isSelected = selectedEdgeId === edge.id;
          const isHovered = hoveredEdgeId === edge.id;
          if (!isSelected && !isHovered) return null;
          const from = map.nodes[edge.from];
          const to = map.nodes[edge.to];
          if (!from || !to) return null;
          const { sx, sy, tx, ty, isVert } = getEdgeAnchors(from, to, edge);
          const connStyle = edge.style?.style ?? map.view.connectorStyle;
          const mid = getConnectorMidpoint(
            sx,
            sy,
            tx,
            ty,
            connStyle,
            isVert,
            edge.kind === 'CrossLink',
            edge.fromSide,
            edge.toSide,
          );
          const offsetY = edge.label && map.view.showLabels ? -24 : 0;
          const canBranch = !from.junction && !to.junction;
          return (
            <div
              key={`edge-actions-${edge.id}`}
              onMouseEnter={() => setHoveredEdgeId(edge.id)}
              onMouseLeave={() => setHoveredEdgeId(null)}
              style={{
                left: mid.x,
                top: mid.y + offsetY,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute z-40 flex items-center gap-1.5"
            >
              <button
                type="button"
                data-testid={`cut-edge-${edge.id}`}
                aria-label="Cut link"
                title="Cut / remove link (Delete)"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setHoveredEdgeId(null);
                  onDeleteEdge(edge.id);
                }}
                className="w-[26px] h-[26px] rounded-full bg-[#FF453A] text-white border border-white/25 shadow-[0_4px_14px_rgba(255,69,58,0.45)] flex items-center justify-center hover:scale-110 active:scale-95 transition-transform cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" strokeWidth={2.2} />
              </button>
              {canBranch && (
                <button
                  type="button"
                  data-testid={`branch-edge-${edge.id}`}
                  aria-label="Branch united link from midpoint"
                  title="Click to branch a united link · Drag to connect both nodes to a target"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    const world = screenToWorld(e.clientX, e.clientY);
                    setLinkDrag({
                      fromId: edge.from,
                      pointerWorld: world,
                      startClient: { x: e.clientX, y: e.clientY },
                      branchFromEdgeId: edge.id,
                      branchMidPoint: mid,
                      moved: false,
                      shiftKey: e.shiftKey,
                      hoverTargetId: null,
                      hoverTargetSide: null,
                      hoverEdgeId: null,
                      hoverEdgePoint: null,
                    });
                    containerRef.current?.setPointerCapture(e.pointerId);
                  }}
                  className="w-[26px] h-[26px] rounded-full bg-[#0A84FF] text-white border border-white/25 shadow-[0_4px_14px_rgba(10,132,255,0.45)] flex items-center justify-center hover:scale-110 active:scale-95 transition-transform cursor-crosshair"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.6} />
                </button>
              )}
            </div>
          );
        })}

        {/* Floating "Unite & Link" pill when 2+ real nodes are selected together */}
        {!lowDetail && !linkDrag && (() => {
          const selNodes = selectedNodeIds
            .map((id) => map.nodes[id])
            .filter((n): n is MindNode => Boolean(n && !n.junction && !hiddenIds.has(n.id)));
          if (selNodes.length < 2) return null;
          let sumX = 0;
          let maxY = -Infinity;
          for (const n of selNodes) {
            const p = displayPos[n.id] ?? n.position;
            sumX += p.x + n.size.width / 2;
            maxY = Math.max(maxY, p.y + n.size.height);
          }
          const cx = sumX / selNodes.length;
          return (
            <button
              type="button"
              data-testid="unite-selected-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
              onClick={(e) => {
                e.stopPropagation();
                onUniteNodes(selNodes.map((n) => n.id));
              }}
              style={{
                left: cx,
                top: maxY + 34,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute z-40 h-[32px] px-3.5 rounded-full bg-[#0A84FF] text-white border border-white/25 shadow-[0_6px_20px_rgba(10,132,255,0.45)] flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              <GitMerge className="w-3.5 h-3.5" strokeWidth={2.3} />
              <span>Unite &amp; Link ({selNodes.length})</span>
            </button>
          );
        })()}
      </div>

      {/* Rubber-band box selection overlay */}
      {boxSelect && (() => {
        const left = Math.min(boxSelect.startScreen.x, boxSelect.currScreen.x);
        const top = Math.min(boxSelect.startScreen.y, boxSelect.currScreen.y);
        const width = Math.abs(boxSelect.currScreen.x - boxSelect.startScreen.x);
        const height = Math.abs(boxSelect.currScreen.y - boxSelect.startScreen.y);
        if (width < 4 && height < 4) return null;
        return (
          <div
            aria-hidden="true"
            className="absolute pointer-events-none rounded-[6px] border border-[#0A84FF] bg-[#0A84FF]/12"
            style={{ left, top, width, height }}
          />
        );
      })()}

      {/* Shared hidden image file picker for direct on-canvas image node uploads */}
      <input
        ref={imageFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          void handleImageFileSelected(file, imageUploadTargetRef.current);
        }}
      />

      {/* Gentle onboarding hint on completely blank single-node start */}
      {isSingleBlankNode && (
        <div className="pointer-events-none hidden sm:flex absolute left-1/2 bottom-[92px] -translate-x-1/2 items-center gap-3 text-[12px] text-[var(--text-muted)] whitespace-nowrap">
          <span>Double-click node to edit</span>
          <span aria-hidden="true">·</span>
          <span>Tab to add child</span>
          <span aria-hidden="true">·</span>
          <span>Double-click canvas for free node</span>
        </div>
      )}
    </div>
  );
}
