import { getChildrenIds, getHiddenNodeIds, getRootIds } from './graph';
import type { Camera, LayoutMode, MindMap, NodeId, Point, Rect, Size } from './types';

export type PositionMap = Record<NodeId, Point>;

/**
 * Compute visible children for layout so collapsed subtrees stay compact.
 */
function visibleChildren(map: MindMap, id: NodeId): NodeId[] {
  const node = map.nodes[id];
  if (!node || node.collapsed) return [];
  return getChildrenIds(map, id).filter((cid) => Boolean(map.nodes[cid]));
}

export function layoutTreeLR(
  map: MindMap,
  hGap = map.view.horizontalSpacing,
  vGap = map.view.verticalSpacing,
): PositionMap {
  const positions: PositionMap = {};
  const roots = getRootIds(map).filter((id) => Boolean(map.nodes[id]));
  const subtreeHeights = new Map<NodeId, number>();

  const measure = (id: NodeId, seen: Set<NodeId>): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    const node = map.nodes[id];
    const children = visibleChildren(map, id);
    if (children.length === 0) {
      subtreeHeights.set(id, node.size.height);
      return node.size.height;
    }
    const childrenTotal =
      children.reduce((acc, cid) => acc + measure(cid, seen), 0) +
      Math.max(0, children.length - 1) * vGap;
    const h = Math.max(node.size.height, childrenTotal);
    subtreeHeights.set(id, h);
    return h;
  };

  const place = (id: NodeId, x: number, centerY: number, seen: Set<NodeId>) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = map.nodes[id];
    positions[id] = { x, y: Math.round(centerY - node.size.height / 2) };
    const children = visibleChildren(map, id);
    if (children.length === 0) return;

    const totalH =
      children.reduce((acc, cid) => acc + (subtreeHeights.get(cid) ?? map.nodes[cid].size.height), 0) +
      Math.max(0, children.length - 1) * vGap;
    let cursorY = centerY - totalH / 2;
    const childX = x + node.size.width + hGap;

    for (const cid of children) {
      const ch = subtreeHeights.get(cid) ?? map.nodes[cid].size.height;
      place(cid, childX, cursorY + ch / 2, seen);
      cursorY += ch + vGap;
    }
  };

  for (const r of roots) measure(r, new Set());
  const totalRootH =
    roots.reduce((acc, r) => acc + (subtreeHeights.get(r) ?? map.nodes[r].size.height), 0) +
    Math.max(0, roots.length - 1) * (vGap * 2.2);
  let yCursor = -totalRootH / 2;
  for (const r of roots) {
    const rh = subtreeHeights.get(r) ?? map.nodes[r].size.height;
    place(r, -280, yCursor + rh / 2, new Set());
    yCursor += rh + vGap * 2.2;
  }

  return positions;
}

export function layoutTreeTD(
  map: MindMap,
  hGap = Math.max(28, map.view.verticalSpacing),
  vGap = Math.max(60, map.view.horizontalSpacing),
): PositionMap {
  const positions: PositionMap = {};
  const roots = getRootIds(map).filter((id) => Boolean(map.nodes[id]));
  const subtreeWidths = new Map<NodeId, number>();

  const measure = (id: NodeId, seen: Set<NodeId>): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    const node = map.nodes[id];
    const children = visibleChildren(map, id);
    if (children.length === 0) {
      subtreeWidths.set(id, node.size.width);
      return node.size.width;
    }
    const childrenTotal =
      children.reduce((acc, cid) => acc + measure(cid, seen), 0) +
      Math.max(0, children.length - 1) * hGap;
    const w = Math.max(node.size.width, childrenTotal);
    subtreeWidths.set(id, w);
    return w;
  };

  const place = (id: NodeId, centerX: number, y: number, seen: Set<NodeId>) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = map.nodes[id];
    positions[id] = { x: Math.round(centerX - node.size.width / 2), y };
    const children = visibleChildren(map, id);
    if (children.length === 0) return;

    const totalW =
      children.reduce((acc, cid) => acc + (subtreeWidths.get(cid) ?? map.nodes[cid].size.width), 0) +
      Math.max(0, children.length - 1) * hGap;
    let cursorX = centerX - totalW / 2;
    const childY = y + node.size.height + vGap;

    for (const cid of children) {
      const cw = subtreeWidths.get(cid) ?? map.nodes[cid].size.width;
      place(cid, cursorX + cw / 2, childY, seen);
      cursorX += cw + hGap;
    }
  };

  for (const r of roots) measure(r, new Set());
  const totalRootW =
    roots.reduce((acc, r) => acc + (subtreeWidths.get(r) ?? map.nodes[r].size.width), 0) +
    Math.max(0, roots.length - 1) * (hGap * 2);
  let xCursor = -totalRootW / 2;
  for (const r of roots) {
    const rw = subtreeWidths.get(r) ?? map.nodes[r].size.width;
    place(r, xCursor + rw / 2, -220, new Set());
    xCursor += rw + hGap * 2;
  }

  return positions;
}

export function layoutRadial(map: MindMap): PositionMap {
  const positions: PositionMap = {};
  const roots = getRootIds(map).filter((id) => Boolean(map.nodes[id]));
  if (roots.length === 0) return positions;

  const leafCount = new Map<NodeId, number>();
  const countLeaves = (id: NodeId, seen: Set<NodeId>): number => {
    if (seen.has(id)) return 1;
    seen.add(id);
    const children = visibleChildren(map, id);
    if (children.length === 0) {
      leafCount.set(id, 1);
      return 1;
    }
    const sum = children.reduce((acc, c) => acc + countLeaves(c, seen), 0);
    leafCount.set(id, sum);
    return sum;
  };

  const placeSubtree = (
    id: NodeId,
    originX: number,
    originY: number,
    depth: number,
    startAngle: number,
    endAngle: number,
    seen: Set<NodeId>,
  ) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = map.nodes[id];
    const radius = depth === 0 ? 0 : 185 + (depth - 1) * 165;
    const midAngle = (startAngle + endAngle) / 2;
    const cx = originX + Math.cos(midAngle) * radius;
    const cy = originY + Math.sin(midAngle) * radius;
    positions[id] = {
      x: Math.round(cx - node.size.width / 2),
      y: Math.round(cy - node.size.height / 2),
    };

    const children = visibleChildren(map, id);
    if (children.length === 0) return;

    const totalWeight = children.reduce((acc, c) => acc + (leafCount.get(c) ?? 1), 0);
    let angleCursor = startAngle;
    for (const cid of children) {
      const weight = leafCount.get(cid) ?? 1;
      const span = ((endAngle - startAngle) * weight) / Math.max(1, totalWeight);
      placeSubtree(cid, originX, originY, depth + 1, angleCursor, angleCursor + span, seen);
      angleCursor += span;
    }
  };

  const spread = 680;
  roots.forEach((rootId, idx) => {
    countLeaves(rootId, new Set());
    const offsetX = (idx - (roots.length - 1) / 2) * spread;
    placeSubtree(rootId, offsetX, 0, 0, -Math.PI, Math.PI, new Set());
  });

  return positions;
}

export function computeLayout(map: MindMap, mode: LayoutMode): PositionMap {
  if (mode === 'tree-lr') return layoutTreeLR(map);
  if (mode === 'tree-td') return layoutTreeTD(map);
  if (mode === 'radial') return layoutRadial(map);
  const out: PositionMap = {};
  for (const node of Object.values(map.nodes)) {
    out[node.id] = { ...node.position };
  }
  return out;
}

export function applyPositions(map: MindMap, positions: PositionMap): void {
  for (const [id, pos] of Object.entries(positions)) {
    if (map.nodes[id]) {
      map.nodes[id].position = { x: Math.round(pos.x), y: Math.round(pos.y) };
    }
  }
  map.metadata.updatedAt = new Date().toISOString();
}

export function computeBounds(map: MindMap, includeHidden = false): Rect | null {
  const hidden = includeHidden ? new Set<NodeId>() : getHiddenNodeIds(map);
  const nodes = Object.values(map.nodes).filter((n) => !hidden.has(n.id));
  if (nodes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.position.x);
    minY = Math.min(minY, n.position.y);
    maxX = Math.max(maxX, n.position.x + n.size.width);
    maxY = Math.max(maxY, n.position.y + n.size.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function fitCameraToBounds(
  bounds: Rect,
  viewport: Size,
  padding = { top: 96, right: 96, bottom: 112, left: 110 },
): Camera {
  const availW = Math.max(120, viewport.width - padding.left - padding.right);
  const availH = Math.max(120, viewport.height - padding.top - padding.bottom);
  const scaleX = availW / Math.max(1, bounds.width);
  const scaleY = availH / Math.max(1, bounds.height);
  const zoom = Math.min(1.25, Math.max(0.18, Math.min(scaleX, scaleY)));
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  // Screen-space center offset for asymmetric floating panels (e.g. left rail/inspector)
  const targetScreenCenterX = padding.left + availW / 2;
  const targetScreenCenterY = padding.top + availH / 2;
  const screenMidX = viewport.width / 2;
  const screenMidY = viewport.height / 2;
  const x = Math.round(centerX - (targetScreenCenterX - screenMidX) / zoom);
  const y = Math.round(centerY - (targetScreenCenterY - screenMidY) / zoom);
  return { x, y, zoom };
}

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export type DistributeMode = 'horizontal' | 'vertical';

export function alignNodes(map: MindMap, ids: NodeId[], mode: AlignMode): PositionMap {
  const targets = ids.map((id) => map.nodes[id]).filter(Boolean);
  const out: PositionMap = {};
  if (targets.length < 2) return out;

  const minX = Math.min(...targets.map((n) => n.position.x));
  const maxX = Math.max(...targets.map((n) => n.position.x + n.size.width));
  const midX = (minX + maxX) / 2;
  const minY = Math.min(...targets.map((n) => n.position.y));
  const maxY = Math.max(...targets.map((n) => n.position.y + n.size.height));
  const midY = (minY + maxY) / 2;

  for (const n of targets) {
    let x = n.position.x;
    let y = n.position.y;
    if (mode === 'left') x = minX;
    if (mode === 'centerX') x = midX - n.size.width / 2;
    if (mode === 'right') x = maxX - n.size.width;
    if (mode === 'top') y = minY;
    if (mode === 'centerY') y = midY - n.size.height / 2;
    if (mode === 'bottom') y = maxY - n.size.height;
    out[n.id] = { x: Math.round(x), y: Math.round(y) };
  }
  return out;
}

export function distributeNodes(map: MindMap, ids: NodeId[], mode: DistributeMode): PositionMap {
  const targets = ids.map((id) => map.nodes[id]).filter(Boolean);
  const out: PositionMap = {};
  if (targets.length < 3) return out;

  if (mode === 'horizontal') {
    const sorted = [...targets].sort((a, b) => a.position.x - b.position.x);
    const start = sorted[0].position.x;
    const end = sorted[sorted.length - 1].position.x + sorted[sorted.length - 1].size.width;
    const totalWidths = sorted.reduce((acc, n) => acc + n.size.width, 0);
    const gap = (end - start - totalWidths) / (sorted.length - 1);
    let cursor = start;
    for (const n of sorted) {
      out[n.id] = { x: Math.round(cursor), y: n.position.y };
      cursor += n.size.width + gap;
    }
  } else {
    const sorted = [...targets].sort((a, b) => a.position.y - b.position.y);
    const start = sorted[0].position.y;
    const end = sorted[sorted.length - 1].position.y + sorted[sorted.length - 1].size.height;
    const totalHeights = sorted.reduce((acc, n) => acc + n.size.height, 0);
    const gap = (end - start - totalHeights) / (sorted.length - 1);
    let cursor = start;
    for (const n of sorted) {
      out[n.id] = { x: n.position.x, y: Math.round(cursor) };
      cursor += n.size.height + gap;
    }
  }
  return out;
}

export interface SmartGuide {
  axis: 'x' | 'y';
  position: number;
  from: number;
  to: number;
}

/**
 * Gentle Illustrator-style alignment snap against nearby node centers and edges.
 * Uses a low threshold so nodes align smoothly when close and break free effortlessly.
 */
export function computeSmartGuides(
  dragRect: Rect,
  others: Rect[],
  threshold = 6,
): { snappedPos: Point; guides: SmartGuide[] } {
  let bestDx = threshold + 0.001;
  let bestSnapX: number | null = null;
  let bestXGuide: SmartGuide | null = null;

  let bestDy = threshold + 0.001;
  let bestSnapY: number | null = null;
  let bestYGuide: SmartGuide | null = null;

  const dragXs = [
    { val: dragRect.x, offset: 0, priority: 1 },
    { val: dragRect.x + dragRect.width / 2, offset: dragRect.width / 2, priority: 0 },
    { val: dragRect.x + dragRect.width, offset: dragRect.width, priority: 1 },
  ];
  const dragYs = [
    { val: dragRect.y, offset: 0, priority: 1 },
    { val: dragRect.y + dragRect.height / 2, offset: dragRect.height / 2, priority: 0 },
    { val: dragRect.y + dragRect.height, offset: dragRect.height, priority: 1 },
  ];

  for (const o of others) {
    const otherXs = [
      { val: o.x, priority: 1 },
      { val: o.x + o.width / 2, priority: 0 },
      { val: o.x + o.width, priority: 1 },
    ];
    for (const d of dragXs) {
      for (const t of otherXs) {
        const diff = Math.abs(d.val - t.val);
        if (diff <= threshold && (diff < bestDx - 0.1 || (Math.abs(diff - bestDx) <= 0.1 && d.priority === 0 && t.priority === 0))) {
          bestDx = diff;
          bestSnapX = t.val - d.offset;
          bestXGuide = {
            axis: 'x',
            position: t.val,
            from: Math.min(dragRect.y, o.y) - 24,
            to: Math.max(dragRect.y + dragRect.height, o.y + o.height) + 24,
          };
        }
      }
    }

    const otherYs = [
      { val: o.y, priority: 1 },
      { val: o.y + o.height / 2, priority: 0 },
      { val: o.y + o.height, priority: 1 },
    ];
    for (const d of dragYs) {
      for (const t of otherYs) {
        const diff = Math.abs(d.val - t.val);
        if (diff <= threshold && (diff < bestDy - 0.1 || (Math.abs(diff - bestDy) <= 0.1 && d.priority === 0 && t.priority === 0))) {
          bestDy = diff;
          bestSnapY = t.val - d.offset;
          bestYGuide = {
            axis: 'y',
            position: t.val,
            from: Math.min(dragRect.x, o.x) - 24,
            to: Math.max(dragRect.x + dragRect.width, o.x + o.width) + 24,
          };
        }
      }
    }
  }

  const guides: SmartGuide[] = [];
  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  return {
    snappedPos: {
      x: Math.round(bestSnapX ?? dragRect.x),
      y: Math.round(bestSnapY ?? dragRect.y),
    },
    guides,
  };
}
