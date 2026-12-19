import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ExternalLink, Image as ImageIcon, Plus } from 'lucide-react';
import { countHiddenDescendants, getChildrenIds, getDepthMap, getHiddenNodeIds } from '../../core/graph';
import { buildConnectorPath } from '../../core/io';
import { getDepthColors, hexWithAlpha, isLightHex } from '../../core/theme';
import type {
  Camera,
  EdgeId,
  EdgeKind,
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
  onCreateFreeNode: (worldPos: Point) => void;
  onAddChild: (parentId: NodeId) => void;
  onCreateEdge: (from: NodeId, to: NodeId, kind: EdgeKind) => void;
  onToggleChecklistItem: (nodeId: NodeId, itemId: string) => void;
  onCanvasContextMenu?: () => void;
}

interface LinkDragState {
  fromId: NodeId;
  pointerWorld: Point;
  startClient: Point;
  originAnchor?: Point;
  fromPlus?: boolean;
  moved: boolean;
  shiftKey: boolean;
  hoverTargetId: NodeId | null;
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
  onToggleChecklistItem,
}: MindMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<NodeId | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<EdgeId | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [linkDrag, setLinkDrag] = useState<LinkDragState | null>(null);
  const [boxSelect, setBoxSelect] = useState<BoxSelectState | null>(null);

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

  // Focus inline edit input when entering edit mode
  useEffect(() => {
    if (editingNodeId && map.nodes[editingNodeId]) {
      setEditValue(map.nodes[editingNodeId].content.title);
      requestAnimationFrame(() => {
        editInputRef.current?.focus();
        editInputRef.current?.select();
      });
    }
  }, [editingNodeId, map.nodes]);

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
      const world = screenToWorld(e.clientX, e.clientY);
      onCreateFreeNode({ x: Math.round(world.x - 74), y: Math.round(world.y - 22) });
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
    if (editingNodeId) return;
    const world = screenToWorld(e.clientX, e.clientY);
    onCreateFreeNode({ x: Math.round(world.x - 74), y: Math.round(world.y - 22) });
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
      const hoverTarget = moved
        ? Object.values(map.nodes).find((n) => {
            if (hiddenIds.has(n.id) || n.id === linkDrag.fromId) return false;
            const p = displayPos[n.id] ?? n.position;
            return (
              world.x >= p.x - 14 &&
              world.x <= p.x + n.size.width + 14 &&
              world.y >= p.y - 14 &&
              world.y <= p.y + n.size.height + 14
            );
          })?.id ?? null
        : null;
      setLinkDrag({
        ...linkDrag,
        pointerWorld: world,
        moved,
        shiftKey: e.shiftKey,
        hoverTargetId: hoverTarget,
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
      if (linkDrag.fromPlus && !linkDrag.moved) {
        // Short click on "+" creates a new child node as before
        onAddChild(linkDrag.fromId);
        setLinkDrag(null);
        return;
      }
      const world = screenToWorld(e.clientX, e.clientY);
      const target = Object.values(map.nodes).find((n) => {
        if (hiddenIds.has(n.id) || n.id === linkDrag.fromId) return false;
        const p = displayPos[n.id] ?? n.position;
        return (
          world.x >= p.x - 14 &&
          world.x <= p.x + n.size.width + 14 &&
          world.y >= p.y - 14 &&
          world.y <= p.y + n.size.height + 14
        );
      });
      if (target) {
        onCreateEdge(linkDrag.fromId, target.id, linkDrag.shiftKey ? 'CrossLink' : linkKind);
      }
      setLinkDrag(null);
    }

    if (dragRef.current) {
      dragRef.current = null;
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

    if (toolMode === 'link') {
      const world = screenToWorld(e.clientX, e.clientY);
      setLinkDrag({
        fromId: node.id,
        pointerWorld: world,
        startClient: { x: e.clientX, y: e.clientY },
        moved: true,
        shiftKey: e.shiftKey,
        hoverTargetId: null,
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
    options?: { fromPlus?: boolean; originAnchor?: Point },
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const world = screenToWorld(e.clientX, e.clientY);
    setLinkDrag({
      fromId: nodeId,
      pointerWorld: world,
      startClient: { x: e.clientX, y: e.clientY },
      originAnchor: options?.originAnchor,
      fromPlus: options?.fromPlus,
      moved: !options?.fromPlus,
      shiftKey: e.shiftKey,
      hoverTargetId: null,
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
              const c1 = from.style.color ?? getDepthColors(map.view.palette, depths[from.id] ?? 0, theme).line;
              const c2 = to.style.color ?? getDepthColors(map.view.palette, depths[to.id] ?? 0, theme).line;
              return (
                <linearGradient key={`g-${edge.id}`} id={`edge-grad-${edge.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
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
            const d = buildConnectorPath(sx, sy, tx, ty, connStyle, isVert, isCross);
            const isSelected = selectedEdgeId === edge.id;
            const isHovered = hoveredEdgeId === edge.id;
            const thickness = edge.style?.thickness ?? map.view.lineThickness;
            const color = edge.style?.color ?? `url(#edge-grad-${edge.id})`;
            const showArrow = edge.style?.arrow ?? map.view.arrowheads;

            return (
              <g key={edge.id} style={{ color: edge.style?.color ?? getDepthColors(map.view.palette, depths[to.id] ?? 0, theme).line }}>
                {/* Wide invisible hit target for easy edge selection */}
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  className="pointer-events-auto cursor-pointer"
                  onMouseEnter={() => setHoveredEdgeId(edge.id)}
                  onMouseLeave={() => setHoveredEdgeId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNodes([]);
                    onSelectEdge(edge.id);
                  }}
                />
                {(isSelected || isHovered) && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#0A84FF"
                    strokeOpacity={isSelected ? 0.35 : 0.2}
                    strokeWidth={thickness + 6}
                    strokeLinecap="round"
                  />
                )}
                <path
                  d={d}
                  fill="none"
                  stroke={isSelected ? '#0A84FF' : color}
                  strokeWidth={isSelected ? thickness + 0.6 : thickness}
                  strokeLinecap="round"
                  strokeDasharray={isCross || edge.style?.dashed ? '6 5' : undefined}
                  markerEnd={showArrow ? (isSelected ? 'url(#nodal-arrow-accent)' : 'url(#nodal-arrow)') : undefined}
                  opacity={isCross && !isSelected && !isHovered ? 0.72 : 0.94}
                />
              </g>
            );
          })}

          {/* Live link-drag preview wire */}
          {linkDrag && linkDrag.moved && map.nodes[linkDrag.fromId] && (() => {
            const from = map.nodes[linkDrag.fromId];
            const fp = displayPos[from.id] ?? from.position;
            const sx = linkDrag.originAnchor?.x ?? fp.x + from.size.width;
            const sy = linkDrag.originAnchor?.y ?? fp.y + from.size.height / 2;
            const targetNode = linkDrag.hoverTargetId ? map.nodes[linkDrag.hoverTargetId] : null;
            const tp = targetNode ? displayPos[targetNode.id] ?? targetNode.position : null;
            const tx = targetNode && tp ? tp.x : linkDrag.pointerWorld.x;
            const ty = targetNode && tp ? tp.y + targetNode.size.height / 2 : linkDrag.pointerWorld.y;
            const d = buildConnectorPath(
              sx,
              sy,
              tx,
              ty,
              map.view.connectorStyle,
              vertical,
            );
            return (
              <g>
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
                  strokeDasharray={linkDrag.shiftKey || linkKind === 'CrossLink' ? '6 5' : undefined}
                  strokeLinecap="round"
                  opacity={0.96}
                />
                <circle cx={tx} cy={ty} r={4.5} fill="#0A84FF" />
              </g>
            );
          })()}
        </svg>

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
              onMouseLeave={() => setHoveredNodeId(null)}
              className={`group absolute left-0 top-0 border select-none animate-node-in ${
                !lowDetail ? 'nodal-node-shadow' : ''
              } transition-[box-shadow,border-color] duration-150 ${
                toolMode === 'link' ? 'cursor-crosshair' : isEditing ? 'cursor-text' : 'cursor-grab active:cursor-grabbing'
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
                      type="text"
                      value={editValue}
                      placeholder="Type your idea..."
                      onChange={(e) => setEditValue(e.target.value)}
                      onPointerDown={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          onFinishEdit(node.id, editValue);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          onCancelEdit();
                        }
                      }}
                      onBlur={() => onFinishEdit(node.id, editValue)}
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
                  {!lowDetail && node.kind === 'note' && node.content.body && (
                    <div
                      className="text-[11.5px] leading-relaxed text-center whitespace-pre-wrap"
                      style={{ opacity: 0.72 }}
                    >
                      {node.content.body}
                    </div>
                  )}

                  {!lowDetail && node.kind === 'checklist' && (node.content.checklist?.length ?? 0) > 0 && (
                    <div className="space-y-1 pt-0.5 text-left">
                      {node.content.checklist!.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleChecklistItem(node.id, item.id);
                          }}
                          className="w-full flex items-center gap-2 text-[11.5px] leading-tight cursor-pointer hover:opacity-100 transition-opacity"
                          style={{ opacity: item.done ? 0.72 : 0.94 }}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                              item.done
                                ? 'bg-[#0A84FF] border-[#0A84FF] text-white'
                                : 'border-current/40'
                            }`}
                          >
                            {item.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                          </span>
                          <span className={`truncate ${item.done ? 'line-through' : ''}`}>
                            {item.text}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {!lowDetail && node.kind === 'link' && node.content.url && (
                    <a
                      href={node.content.url.startsWith('http') ? node.content.url : `https://${node.content.url}`}
                      target="_blank"
                      rel="noreferrer"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center justify-center gap-1 text-[11px] font-medium opacity-80 hover:opacity-100 underline decoration-current/35 truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {node.content.url.replace(/^https?:\/\//, '')}
                      </span>
                    </a>
                  )}

                  {!lowDetail && node.kind === 'image' && (
                    <div className="mt-0.5 w-full h-[96px] rounded-[9px] overflow-hidden bg-black/20 border border-white/10 flex items-center justify-center">
                      {node.content.imageUrl ? (
                        <img
                          src={node.content.imageUrl}
                          alt={node.content.title || 'Node image'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-[11px] opacity-55">
                          <ImageIcon className="w-5 h-5" />
                          <span>Add image URL</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full h-full" />
              )}

              {/* Circular collapse button (like the reference "<" button) */}
              {hasChildren && !minimalDetail && (
                <button
                  type="button"
                  aria-label={node.collapsed ? `Expand ${node.content.title || 'branch'}` : `Collapse ${node.content.title || 'branch'}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCollapse(node.id);
                  }}
                  style={{
                    borderColor: hexWithAlpha(border, 0.72),
                    backgroundColor: node.collapsed
                      ? border
                      : theme === 'dark'
                        ? '#141418'
                        : '#FFFFFF',
                    color: node.collapsed ? '#FFFFFF' : textColor,
                    ...(vertical
                      ? { bottom: -11, left: '50%', transform: 'translateX(-50%)' }
                      : { right: -11, top: '50%', transform: 'translateY(-50%)' }),
                  }}
                  className="absolute z-20 h-[22px] min-w-[22px] px-1 rounded-full border flex items-center justify-center text-[10px] font-mono-nums font-semibold shadow-[0_2px_8px_rgba(0,0,0,0.3)] hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                >
                  {node.collapsed ? (
                    <span className="flex items-center gap-0.5">
                      <span>{hiddenCount}</span>
                      <ChevronRight className="w-2.5 h-2.5" strokeWidth={2.5} />
                    </span>
                  ) : (
                    <ChevronLeft className="w-3 h-3" strokeWidth={2.4} />
                  )}
                </button>
              )}

              {/* Invisible hover bridge so moving from mother node to collapse "<" and "+" never drops hover */}
              {!lowDetail && (isHovered || isSelected || toolMode === 'link') && !isEditing && (
                <div
                  aria-hidden="true"
                  className="absolute pointer-events-auto"
                  style={
                    vertical
                      ? { bottom: hasChildren ? -50 : -24, left: '50%', transform: 'translateX(-50%)', width: 42, height: hasChildren ? 52 : 26 }
                      : { right: hasChildren ? -50 : -24, top: '50%', transform: 'translateY(-50%)', width: hasChildren ? 52 : 26, height: 40 }
                  }
                />
              )}

              {/* "+" action handle on EVERY node: click to add child, drag to link to any other node */}
              {!lowDetail && (isHovered || isSelected || toolMode === 'link') && !isEditing && (
                <button
                  type="button"
                  data-testid={`plus-handle-${node.id}`}
                  aria-label={`Add child or drag to link from ${node.content.title || 'node'}`}
                  title="Click to add child · Drag to link to another node"
                  onPointerDown={(e) => {
                    const anchor: Point = vertical
                      ? { x: pos.x + node.size.width / 2, y: pos.y + node.size.height }
                      : { x: pos.x + node.size.width, y: pos.y + node.size.height / 2 };
                    startLinkFromHandle(e, node.id, { fromPlus: true, originAnchor: anchor });
                  }}
                  style={
                    vertical
                      ? {
                          bottom: hasChildren ? -36 : -11,
                          left: '50%',
                          transform: 'translateX(-50%)',
                        }
                      : {
                          right: hasChildren ? -36 : -11,
                          top: '50%',
                          transform: 'translateY(-50%)',
                        }
                  }
                  className="absolute z-20 w-[22px] h-[22px] rounded-full bg-[#0A84FF] text-white flex items-center justify-center shadow-[0_3px_10px_rgba(10,132,255,0.5)] hover:scale-110 active:scale-95 transition-transform cursor-crosshair"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.7} />
                </button>
              )}

              {/* Connection drag handles fade in on hover */}
              {!lowDetail && !isEditing && (
                <>
                  <button
                    type="button"
                    aria-label="Drag to link from left"
                    title="Drag to connect (Shift = Cross-link)"
                    onPointerDown={(e) => startLinkFromHandle(e, node.id)}
                    className={`absolute left-[-5px] top-1/2 -translate-y-1/2 w-[10px] h-[10px] rounded-full bg-[var(--bg-panel-solid)] border-2 border-[#0A84FF] transition-opacity duration-150 cursor-crosshair hover:scale-125 ${
                      isHovered || isSelected || toolMode === 'link' ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label="Drag to link from top"
                    title="Drag to connect (Shift = Cross-link)"
                    onPointerDown={(e) => startLinkFromHandle(e, node.id)}
                    className={`absolute top-[-5px] left-1/2 -translate-x-1/2 w-[10px] h-[10px] rounded-full bg-[var(--bg-panel-solid)] border-2 border-[#0A84FF] transition-opacity duration-150 cursor-crosshair hover:scale-125 ${
                      isHovered || toolMode === 'link' ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  />
                </>
              )}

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
              const { sx, sy, tx, ty } = getEdgeAnchors(from, to, edge);
              const isSelected = selectedEdgeId === edge.id;
              const isCross = edge.kind === 'CrossLink';
              const dx = tx - sx;
              const dy = ty - sy;
              const dist = Math.hypot(dx, dy);
              // Approximate cubic midpoint (t=0.5) for bowed cross-links
              let lx = (sx + tx) / 2;
              let ly = (sy + ty) / 2;
              if (isCross && Math.abs(dx) < 90) {
                const bow = Math.min(130, Math.max(72, dist * 0.34));
                lx = (sx + tx) / 2 + bow * 0.75;
              } else if (isCross) {
                const arc = Math.min(120, Math.max(54, Math.abs(dx) * 0.42));
                lx = 0.125 * sx + 0.375 * (sx + arc) + 0.375 * (tx - arc * 0.55) + 0.125 * tx;
                ly = 0.125 * sy + 0.375 * (sy + dy * 0.12) + 0.375 * ty + 0.125 * ty;
              }
              return (
                <g key={`lbl-${edge.id}`} transform={`translate(${lx}, ${ly})`}>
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
