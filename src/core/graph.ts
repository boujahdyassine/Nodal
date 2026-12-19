import {
  FORMAT_VERSION,
  type ClipboardData,
  type EdgeId,
  type EdgeKind,
  type MindEdge,
  type MindMap,
  type MindNode,
  type NodeContent,
  type NodeId,
  type NodeKind,
  type Point,
  type Size,
  type ViewSettings,
} from './types';

export type GraphResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export const DEFAULT_VIEW_SETTINGS: ViewSettings = {
  palette: 'studio',
  connectorStyle: 'bezier',
  layoutMode: 'tree-lr',
  lineThickness: 1.75,
  arrowheads: false,
  showLabels: true,
  showGrid: true,
  snapToGrid: false,
  gridSize: 20,
  nodeCornerRadius: 14,
  nodePaddingX: 16,
  nodePaddingY: 11,
  horizontalSpacing: 72,
  verticalSpacing: 26,
  showMinimap: true,
  showOutlineStrip: true,
  reduceMotion: false,
  autoLayout: false,
  theme: 'dark',
};

export function cloneMap(map: MindMap): MindMap {
  return structuredClone(map);
}

export function estimateNodeSize(
  kind: NodeKind,
  content: NodeContent,
  paddingX = 16,
  paddingY = 11,
  fontSize = 14,
): Size {
  const titleLen = Math.max(content.title.trim().length, 6);
  const charWidth = fontSize * 0.57;
  let width = Math.min(280, Math.max(128, Math.round(titleLen * charWidth + paddingX * 2 + 12)));
  let height = Math.max(44, Math.round(fontSize * 1.45 + paddingY * 2));

  if (kind === 'note') {
    const body = content.body ?? '';
    const lines = Math.min(5, Math.max(1, Math.ceil(body.length / 28) || body.split('\n').length));
    width = Math.max(width, 210);
    height += body ? lines * 18 + 8 : 22;
  } else if (kind === 'checklist') {
    const items = content.checklist ?? [];
    width = Math.max(width, 200);
    height += Math.max(1, items.length) * 22 + 8;
  } else if (kind === 'link') {
    width = Math.max(width, 196);
    height += 20;
  } else if (kind === 'image') {
    width = Math.max(width, 216);
    height += 116;
  }

  return { width, height };
}

export function allocNodeId(map: MindMap): NodeId {
  const id = `n${map.nextNodeId}`;
  map.nextNodeId += 1;
  return id;
}

export function allocEdgeId(map: MindMap): EdgeId {
  const id = `e${map.nextEdgeId}`;
  map.nextEdgeId += 1;
  return id;
}

export function getParentEdge(map: MindMap, nodeId: NodeId): MindEdge | undefined {
  return Object.values(map.edges).find((e) => e.kind === 'Hierarchy' && e.to === nodeId);
}

export function getParentId(map: MindMap, nodeId: NodeId): NodeId | undefined {
  return getParentEdge(map, nodeId)?.from;
}

export function getChildEdges(map: MindMap, nodeId: NodeId): MindEdge[] {
  return Object.values(map.edges)
    .filter((e) => e.kind === 'Hierarchy' && e.from === nodeId)
    .sort((a, b) => a.order - b.order);
}

export function getChildrenIds(map: MindMap, nodeId: NodeId): NodeId[] {
  return getChildEdges(map, nodeId).map((e) => e.to);
}

export function getRootIds(map: MindMap): NodeId[] {
  const hasParent = new Set<NodeId>();
  for (const edge of Object.values(map.edges)) {
    if (edge.kind === 'Hierarchy') {
      hasParent.add(edge.to);
    }
  }
  return Object.keys(map.nodes).filter((id) => !hasParent.has(id));
}

export function isDescendant(map: MindMap, candidateDescendant: NodeId, ancestor: NodeId): boolean {
  let curr: NodeId | undefined = candidateDescendant;
  const visited = new Set<NodeId>();
  while (curr && !visited.has(curr)) {
    visited.add(curr);
    if (curr === ancestor) return true;
    curr = getParentId(map, curr);
  }
  return false;
}

export function canAddEdge(
  map: MindMap,
  from: NodeId,
  to: NodeId,
  kind: EdgeKind,
): GraphResult<true> {
  if (!map.nodes[from] || !map.nodes[to]) {
    return { ok: false, error: 'Both nodes must exist.' };
  }
  if (from === to) {
    return { ok: false, error: 'Cannot link a node to itself.' };
  }
  const duplicate = Object.values(map.edges).some(
    (e) => e.from === from && e.to === to && e.kind === kind,
  );
  if (duplicate) {
    return { ok: false, error: 'That connection already exists.' };
  }
  if (kind === 'Hierarchy') {
    const existingParent = getParentId(map, to);
    if (existingParent) {
      return { ok: false, error: 'Target node already has a hierarchy parent. Use a cross-link instead.' };
    }
    if (isDescendant(map, from, to)) {
      return { ok: false, error: 'Hierarchy edges cannot form cycles. Use a cross-link instead.' };
    }
  }
  return { ok: true, value: true };
}

export function addEdge(
  map: MindMap,
  from: NodeId,
  to: NodeId,
  kind: EdgeKind,
  label?: string,
): GraphResult<MindEdge> {
  const check = canAddEdge(map, from, to, kind);
  if (!check.ok) return check;
  const siblingEdges = kind === 'Hierarchy' ? getChildEdges(map, from) : [];
  const nextOrder = siblingEdges.length > 0 ? Math.max(...siblingEdges.map((e) => e.order)) + 1 : 0;
  const edge: MindEdge = {
    id: allocEdgeId(map),
    from,
    to,
    kind,
    order: nextOrder,
    label,
  };
  map.edges[edge.id] = edge;
  map.metadata.updatedAt = new Date().toISOString();
  return { ok: true, value: edge };
}

export function addNode(
  map: MindMap,
  options: {
    title?: string;
    kind?: NodeKind;
    position: Point;
    content?: Partial<NodeContent>;
    style?: MindNode['style'];
  },
): MindNode {
  const kind = options.kind ?? 'text';
  const content: NodeContent = {
    title: options.title ?? '',
    ...options.content,
  };
  const size = estimateNodeSize(
    kind,
    content,
    options.style?.paddingX ?? map.view.nodePaddingX,
    options.style?.paddingY ?? map.view.nodePaddingY,
    options.style?.fontSize ?? 14,
  );
  const node: MindNode = {
    id: allocNodeId(map),
    kind,
    content,
    position: { ...options.position },
    size,
    style: { ...(options.style ?? {}) },
    collapsed: false,
  };
  map.nodes[node.id] = node;
  map.metadata.updatedAt = new Date().toISOString();
  return node;
}

export function getDepthMap(map: MindMap): Record<NodeId, number> {
  const depths: Record<NodeId, number> = {};
  const roots = getRootIds(map);

  const visit = (id: NodeId, depth: number, seen: Set<NodeId>) => {
    if (seen.has(id)) return;
    seen.add(id);
    depths[id] = depth;
    for (const childId of getChildrenIds(map, id)) {
      visit(childId, depth + 1, seen);
    }
  };

  for (const rootId of roots) {
    visit(rootId, 0, new Set());
  }
  for (const id of Object.keys(map.nodes)) {
    if (depths[id] === undefined) depths[id] = 0;
  }
  return depths;
}

export function getSubtreeIds(map: MindMap, rootId: NodeId): NodeId[] {
  const result: NodeId[] = [];
  const seen = new Set<NodeId>();
  const walk = (id: NodeId) => {
    if (seen.has(id) || !map.nodes[id]) return;
    seen.add(id);
    result.push(id);
    for (const child of getChildrenIds(map, id)) {
      walk(child);
    }
  };
  walk(rootId);
  return result;
}

export function getHiddenNodeIds(map: MindMap): Set<NodeId> {
  const hidden = new Set<NodeId>();
  const hideChildren = (id: NodeId) => {
    for (const child of getChildrenIds(map, id)) {
      if (!hidden.has(child)) {
        hidden.add(child);
        hideChildren(child);
      }
    }
  };
  for (const node of Object.values(map.nodes)) {
    if (node.collapsed) {
      hideChildren(node.id);
    }
  }
  return hidden;
}

export function countHiddenDescendants(map: MindMap, nodeId: NodeId): number {
  const subtree = getSubtreeIds(map, nodeId);
  return Math.max(0, subtree.length - 1);
}

export function copySubtrees(map: MindMap, selectedIds: NodeId[]): ClipboardData {
  const expanded = new Set<NodeId>();
  for (const id of selectedIds) {
    if (!map.nodes[id]) continue;
    for (const subId of getSubtreeIds(map, id)) {
      expanded.add(subId);
    }
  }
  const nodes = Array.from(expanded).map((id) => structuredClone(map.nodes[id]));
  const edges = Object.values(map.edges)
    .filter((e) => expanded.has(e.from) && expanded.has(e.to))
    .map((e) => structuredClone(e));
  const rootIds = selectedIds.filter((id) => {
    const parent = getParentId(map, id);
    return map.nodes[id] && (!parent || !expanded.has(parent));
  });
  return { nodes, edges, rootIds };
}

export function pasteClipboard(
  map: MindMap,
  clip: ClipboardData,
  offset: Point = { x: 40, y: 40 },
): { newIds: NodeId[]; newRootIds: NodeId[] } {
  const idMap = new Map<NodeId, NodeId>();
  const newIds: NodeId[] = [];

  for (const oldNode of clip.nodes) {
    const newId = allocNodeId(map);
    idMap.set(oldNode.id, newId);
    map.nodes[newId] = {
      ...structuredClone(oldNode),
      id: newId,
      position: {
        x: oldNode.position.x + offset.x,
        y: oldNode.position.y + offset.y,
      },
    };
    newIds.push(newId);
  }

  for (const oldEdge of clip.edges) {
    const from = idMap.get(oldEdge.from);
    const to = idMap.get(oldEdge.to);
    if (!from || !to) continue;
    const edgeId = allocEdgeId(map);
    map.edges[edgeId] = {
      ...structuredClone(oldEdge),
      id: edgeId,
      from,
      to,
    };
  }

  map.metadata.updatedAt = new Date().toISOString();
  const newRootIds = clip.rootIds
    .map((oldId) => idMap.get(oldId))
    .filter((id): id is NodeId => Boolean(id));
  return { newIds, newRootIds };
}

export function createEmptyMap(title = 'Untitled Map', theme: 'dark' | 'light' = 'dark'): MindMap {
  const now = new Date().toISOString();
  const map: MindMap = {
    id: `map_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    metadata: {
      formatVersion: FORMAT_VERSION,
      title,
      createdAt: now,
      updatedAt: now,
    },
    nextNodeId: 1,
    nextEdgeId: 1,
    nodes: {},
    edges: {},
    view: {
      ...DEFAULT_VIEW_SETTINGS,
      theme,
    },
    camera: { x: 0, y: 0, zoom: 1 },
  };
  const root = addNode(map, {
    title: '',
    position: { x: -98, y: -25 },
  });
  root.size = { width: 196, height: 50 };
  return map;
}

export function createDemoMap(theme: 'dark' | 'light' = 'dark'): MindMap {
  const now = new Date().toISOString();
  const map: MindMap = {
    id: 'demo_product_roadmap',
    metadata: {
      formatVersion: FORMAT_VERSION,
      title: 'Product Architecture',
      createdAt: now,
      updatedAt: now,
    },
    nextNodeId: 1,
    nextEdgeId: 1,
    nodes: {},
    edges: {},
    view: {
      ...DEFAULT_VIEW_SETTINGS,
      theme,
      layoutMode: 'tree-lr',
    },
    camera: { x: 90, y: 0, zoom: 0.92 },
  };

  const root = addNode(map, { title: 'Spatial Canvas', position: { x: -420, y: -24 } });
  root.style.fontSize = 15;
  root.size = { width: 176, height: 50 };

  const b1 = addNode(map, { title: 'Graph Model', position: { x: -160, y: -180 } });
  const b2 = addNode(map, { title: 'Rendering Engine', position: { x: -160, y: -10 } });
  const b3 = addNode(map, { title: 'Design Language', position: { x: -160, y: 165 } });

  addEdge(map, root.id, b1.id, 'Hierarchy');
  addEdge(map, root.id, b2.id, 'Hierarchy');
  addEdge(map, root.id, b3.id, 'Hierarchy');

  const b1c1 = addNode(map, { title: 'Unified Nodes & Edges', position: { x: 100, y: -245 } });
  const b1c2 = addNode(map, { title: 'Command History', position: { x: 100, y: -185 } });
  const b1c3 = addNode(map, {
    title: 'Checklist',
    kind: 'checklist',
    position: { x: 100, y: -115 },
    content: {
      checklist: [
        { id: 'c1', text: 'Forest cycle guard', done: true },
        { id: 'c2', text: 'Cross-link support', done: true },
        { id: 'c3', text: 'JSON v1 migrations', done: true },
      ],
    },
  });
  addEdge(map, b1.id, b1c1.id, 'Hierarchy');
  addEdge(map, b1.id, b1c2.id, 'Hierarchy');
  addEdge(map, b1.id, b1c3.id, 'Hierarchy');

  const b2c1 = addNode(map, { title: 'Viewport Culling', position: { x: 100, y: -45 } });
  const b2c2 = addNode(map, { title: 'Spring Transitions', position: { x: 100, y: 18 } });
  const b2c3 = addNode(map, {
    title: 'Auto-Layout',
    kind: 'note',
    position: { x: 100, y: 80 },
    content: {
      body: 'Tree LR, Tree TD, Radial & Manual modes in one pass.',
    },
  });
  addEdge(map, b2.id, b2c1.id, 'Hierarchy');
  addEdge(map, b2.id, b2c2.id, 'Hierarchy');
  addEdge(map, b2.id, b2c3.id, 'Hierarchy');

  const b2c1a = addNode(map, { title: 'Level of Detail', position: { x: 355, y: -72 } });
  const b2c1b = addNode(map, { title: 'Curved Béziers', position: { x: 355, y: -16 } });
  addEdge(map, b2c1.id, b2c1a.id, 'Hierarchy');
  addEdge(map, b2c1.id, b2c1b.id, 'Hierarchy');

  const b3c1 = addNode(map, { title: 'Floating Glass Rail', position: { x: 100, y: 168 } });
  const b3c2 = addNode(map, { title: 'Depth Color Ramp', position: { x: 100, y: 226 } });
  addEdge(map, b3.id, b3c1.id, 'Hierarchy');
  addEdge(map, b3.id, b3c2.id, 'Hierarchy');

  // Subtle cross-link arcing cleanly on the right side from Depth Color Ramp to Curved Béziers
  addEdge(map, b3c2.id, b2c1b.id, 'CrossLink', 'gradient');
  // Cross-link connecting Level of Detail to Checklist cleanly across outer edge
  addEdge(map, b1c1.id, b2c1a.id, 'CrossLink', 'feeds');

  return map;
}

export function createShaderGraphTemplate(theme: 'dark' | 'light' = 'dark'): MindMap {
  const now = new Date().toISOString();
  const map: MindMap = {
    id: 'template_node_graph',
    metadata: {
      formatVersion: FORMAT_VERSION,
      title: 'Material Shader Graph',
      createdAt: now,
      updatedAt: now,
    },
    nextNodeId: 1,
    nextEdgeId: 1,
    nodes: {},
    edges: {},
    view: {
      ...DEFAULT_VIEW_SETTINGS,
      theme,
      layoutMode: 'manual',
      arrowheads: true,
      palette: 'ocean',
    },
    camera: { x: 20, y: 0, zoom: 0.96 },
  };

  const uv = addNode(map, { title: 'UV Coordinates', position: { x: -390, y: -60 } });
  const noise = addNode(map, {
    title: 'Perlin Noise',
    kind: 'note',
    position: { x: -130, y: -150 },
    content: { body: 'Scale: 12.4 · Detail: 6.0' },
  });
  const ramp = addNode(map, { title: 'Color Ramp', position: { x: 135, y: -140 } });
  const bump = addNode(map, { title: 'Bump Map', position: { x: 135, y: 35 } });
  const output = addNode(map, {
    title: 'Surface Output',
    position: { x: 390, y: -40 },
    style: { color: '#0A84FF' },
  });
  const rough = addNode(map, { title: 'Roughness Input', position: { x: -130, y: 80 } });

  addEdge(map, uv.id, noise.id, 'CrossLink', 'Vector');
  addEdge(map, noise.id, ramp.id, 'CrossLink', 'Fac');
  addEdge(map, noise.id, bump.id, 'CrossLink', 'Height');
  addEdge(map, ramp.id, output.id, 'CrossLink', 'Base Color');
  addEdge(map, bump.id, output.id, 'CrossLink', 'Normal');
  addEdge(map, rough.id, output.id, 'CrossLink', 'Roughness');

  return map;
}
