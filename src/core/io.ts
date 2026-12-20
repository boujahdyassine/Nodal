import {
  DEFAULT_VIEW_SETTINGS,
  addEdge,
  addNode,
  createEmptyMap,
  getChildrenIds,
  getDepthMap,
  getHiddenNodeIds,
  getRootIds,
} from './graph';
import { computeBounds } from './layout';
import { getDepthColors } from './theme';
import {
  FORMAT_VERSION,
  type ConnectorStyle,
  type HandleSide,
  type MindMap,
  type NodeId,
  type Point,
  type Size,
} from './types';

export function serializeMap(map: MindMap): string {
  return JSON.stringify(map, null, 2);
}

/**
 * Validate and migrate serialized `.mmap` JSON payloads across versions.
 */
export function deserializeMap(raw: string): MindMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('File is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Map data must be a JSON object.');
  }

  const obj = parsed as Partial<MindMap> & { version?: number; title?: string };
  const version = obj.metadata?.formatVersion ?? obj.version ?? 0;

  if (version > FORMAT_VERSION) {
    throw new Error(`Unsupported format version ${version}.`);
  }

  const now = new Date().toISOString();
  const base: MindMap = {
    id: typeof obj.id === 'string' && obj.id ? obj.id : `map_${Date.now()}`,
    metadata: {
      formatVersion: FORMAT_VERSION,
      title: obj.metadata?.title ?? obj.title ?? 'Imported Map',
      createdAt: obj.metadata?.createdAt ?? now,
      updatedAt: obj.metadata?.updatedAt ?? now,
    },
    nextNodeId: typeof obj.nextNodeId === 'number' && obj.nextNodeId > 0 ? obj.nextNodeId : 1,
    nextEdgeId: typeof obj.nextEdgeId === 'number' && obj.nextEdgeId > 0 ? obj.nextEdgeId : 1,
    nodes: obj.nodes && typeof obj.nodes === 'object' ? obj.nodes : {},
    edges: obj.edges && typeof obj.edges === 'object' ? obj.edges : {},
    view: {
      ...DEFAULT_VIEW_SETTINGS,
      ...(obj.view ?? {}),
    },
    camera: {
      x: obj.camera?.x ?? 0,
      y: obj.camera?.y ?? 0,
      zoom: obj.camera?.zoom ?? 1,
    },
  };

  // Ensure monotonic counters stay ahead of existing IDs after migration
  for (const id of Object.keys(base.nodes)) {
    const m = /^n(\d+)$/.exec(id);
    if (m) base.nextNodeId = Math.max(base.nextNodeId, Number(m[1]) + 1);
  }
  for (const id of Object.keys(base.edges)) {
    const m = /^e(\d+)$/.exec(id);
    if (m) base.nextEdgeId = Math.max(base.nextEdgeId, Number(m[1]) + 1);
  }

  return base;
}

export function exportToMarkdown(map: MindMap): string {
  const lines: string[] = [];
  const roots = getRootIds(map);

  const walk = (id: NodeId, depth: number, seen: Set<NodeId>) => {
    if (seen.has(id) || !map.nodes[id]) return;
    seen.add(id);
    const node = map.nodes[id];
    const title = node.content.title.trim() || 'Untitled';
    if (depth === 0) {
      lines.push(`# ${title}`);
    } else {
      lines.push(`${'  '.repeat(depth - 1)}- ${title}`);
    }
    if (node.kind === 'note' && node.content.body?.trim()) {
      lines.push(`${'  '.repeat(Math.max(0, depth))}  ${node.content.body.trim().replace(/\n/g, ' ')}`);
    }
    if (node.kind === 'checklist' && node.content.checklist?.length) {
      for (const item of node.content.checklist) {
        lines.push(`${'  '.repeat(Math.max(0, depth))}- [${item.done ? 'x' : ' '}] ${item.text}`);
      }
    }
    if (node.kind === 'link' && node.content.url?.trim()) {
      lines.push(`${'  '.repeat(Math.max(0, depth))}  ${node.content.url.trim()}`);
    }
    for (const childId of getChildrenIds(map, id)) {
      walk(childId, depth + 1, seen);
    }
  };

  roots.forEach((rootId, idx) => {
    if (idx > 0) lines.push('');
    walk(rootId, 0, new Set());
  });

  return lines.join('\n');
}

export function importFromMarkdown(markdown: string, title = 'Imported Outline'): MindMap {
  const map = createEmptyMap(title);
  // Remove placeholder node
  map.nodes = {};
  map.edges = {};
  map.nextNodeId = 1;
  map.nextEdgeId = 1;

  const lines = markdown
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, '  '))
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return createEmptyMap(title);
  }

  const stack: Array<{ depth: number; id: NodeId }> = [];

  for (const raw of lines) {
    const headingMatch = /^(#+)\s+(.*)$/.exec(raw.trim());
    const bulletMatch = /^(\s*)[-*+]\s+(.*)$/.exec(raw);

    let depth = 0;
    let text = raw.trim();
    if (headingMatch) {
      depth = headingMatch[1].length - 1;
      text = headingMatch[2].trim();
    } else if (bulletMatch) {
      depth = Math.floor(bulletMatch[1].length / 2) + 1;
      text = bulletMatch[2].trim();
    }

    const node = addNode(map, {
      title: text,
      position: { x: depth * 220, y: Object.keys(map.nodes).length * 64 },
    });

    while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
      stack.pop();
    }
    if (stack.length > 0) {
      addEdge(map, stack[stack.length - 1].id, node.id, 'Hierarchy');
    }
    stack.push({ depth, id: node.id });
  }

  return map;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getPortPoint(pos: Point, size: Size, side: HandleSide): Point {
  switch (side) {
    case 'left':
      return { x: pos.x, y: pos.y + size.height / 2 };
    case 'right':
      return { x: pos.x + size.width, y: pos.y + size.height / 2 };
    case 'top':
      return { x: pos.x + size.width / 2, y: pos.y };
    case 'bottom':
      return { x: pos.x + size.width / 2, y: pos.y + size.height };
  }
}

export function getNearestSide(pos: Point, size: Size, target: Point): HandleSide {
  const sides: HandleSide[] = ['left', 'right', 'top', 'bottom'];
  let best: HandleSide = 'left';
  let bestDist = Infinity;
  for (const s of sides) {
    const p = getPortPoint(pos, size, s);
    const d = Math.hypot(p.x - target.x, p.y - target.y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

/**
 * Maps a normalized cursor position (0..1 across width & height) to the nearest
 * edge of a node. Returns null inside the dead center so active buttons stay calm.
 */
export function getNearestEdgeSide(normX: number, normY: number): HandleSide | null {
  const nx = Math.max(0, Math.min(1, normX));
  const ny = Math.max(0, Math.min(1, normY));
  if (nx > 0.36 && nx < 0.64 && ny > 0.36 && ny < 0.64) return null;
  const dLeft = nx;
  const dRight = 1 - nx;
  const dTop = ny;
  const dBottom = 1 - ny;
  const minDist = Math.min(dLeft, dRight, dTop, dBottom);
  if (minDist === dLeft) return 'left';
  if (minDist === dTop) return 'top';
  if (minDist === dBottom) return 'bottom';
  return 'right';
}

function getSideNormal(side: HandleSide): Point {
  switch (side) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'top':
      return { x: 0, y: -1 };
    case 'bottom':
      return { x: 0, y: 1 };
  }
}

export function buildConnectorPath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  style: ConnectorStyle,
  vertical = false,
  isCrossLink = false,
  fromSide?: HandleSide,
  toSide?: HandleSide,
): string {
  if (style === 'straight') {
    return `M ${sx} ${sy} L ${tx} ${ty}`;
  }
  if (style === 'orthogonal') {
    const fromVert = fromSide ? fromSide === 'top' || fromSide === 'bottom' : vertical;
    if (fromVert) {
      const midY = (sy + ty) / 2;
      return `M ${sx} ${sy} L ${sx} ${midY} L ${tx} ${midY} L ${tx} ${ty}`;
    }
    const midX = (sx + tx) / 2;
    return `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ty} L ${tx} ${ty}`;
  }
  if (fromSide && toSide) {
    const fn = getSideNormal(fromSide);
    const tn = getSideNormal(toSide);
    const dx = tx - sx;
    const dy = ty - sy;
    const sameHorizontal =
      ((fromSide === 'right' && toSide === 'left') || (fromSide === 'left' && toSide === 'right')) &&
      Math.abs(dy) < 2;
    if (sameHorizontal) {
      return `M ${sx} ${sy} L ${tx} ${ty}`;
    }
    const sameVertical =
      ((fromSide === 'bottom' && toSide === 'top') || (fromSide === 'top' && toSide === 'bottom')) &&
      Math.abs(dx) < 2;
    if (sameVertical) {
      return `M ${sx} ${sy} L ${tx} ${ty}`;
    }
    const dist = Math.hypot(dx, dy);
    const handle = Math.min(130, Math.max(44, dist * 0.42));
    return `M ${sx} ${sy} C ${sx + fn.x * handle} ${sy + fn.y * handle}, ${tx + tn.x * handle} ${ty + tn.y * handle}, ${tx} ${ty}`;
  }
  if (isCrossLink) {
    // Bow cross-links gracefully outward so they don't cut straight behind stacked sibling nodes
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.hypot(dx, dy);
    const sameColumn = Math.abs(dx) < 90;
    if (sameColumn) {
      const bow = Math.min(130, Math.max(72, dist * 0.34));
      return `M ${sx} ${sy} C ${sx + bow} ${sy}, ${tx + bow} ${ty}, ${tx} ${ty}`;
    }
    const arc = Math.min(120, Math.max(54, Math.abs(dx) * 0.42));
    return `M ${sx} ${sy} C ${sx + arc} ${sy + dy * 0.12}, ${tx - arc * 0.55} ${ty}, ${tx} ${ty}`;
  }
  if (vertical) {
    const dy = Math.max(38, Math.abs(ty - sy) * 0.5);
    return `M ${sx} ${sy} C ${sx} ${sy + dy}, ${tx} ${ty - dy}, ${tx} ${ty}`;
  }
  const dx = Math.max(48, Math.abs(tx - sx) * 0.5);
  const dir = tx >= sx ? 1 : -1;
  return `M ${sx} ${sy} C ${sx + dx * dir} ${sy}, ${tx - dx * dir} ${ty}, ${tx} ${ty}`;
}

export function getConnectorMidpoint(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  style: ConnectorStyle,
  vertical = false,
  isCrossLink = false,
  fromSide?: HandleSide,
  toSide?: HandleSide,
): Point {
  if (style === 'straight' || style === 'orthogonal') {
    return { x: (sx + tx) / 2, y: (sy + ty) / 2 };
  }
  if (fromSide && toSide) {
    const fn = getSideNormal(fromSide);
    const tn = getSideNormal(toSide);
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.hypot(dx, dy);
    const handle = Math.min(130, Math.max(44, dist * 0.42));
    const c1x = sx + fn.x * handle;
    const c1y = sy + fn.y * handle;
    const c2x = tx + tn.x * handle;
    const c2y = ty + tn.y * handle;
    return {
      x: 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * tx,
      y: 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ty,
    };
  }
  if (isCrossLink) {
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.hypot(dx, dy);
    if (Math.abs(dx) < 90) {
      const bow = Math.min(130, Math.max(72, dist * 0.34));
      return { x: (sx + tx) / 2 + bow * 0.75, y: (sy + ty) / 2 };
    }
    const arc = Math.min(120, Math.max(54, Math.abs(dx) * 0.42));
    return {
      x: 0.125 * sx + 0.375 * (sx + arc) + 0.375 * (tx - arc * 0.55) + 0.125 * tx,
      y: 0.125 * sy + 0.375 * (sy + dy * 0.12) + 0.375 * ty + 0.125 * ty,
    };
  }
  if (vertical) {
    return { x: (sx + tx) / 2, y: (sy + ty) / 2 };
  }
  return { x: (sx + tx) / 2, y: (sy + ty) / 2 };
}

/**
 * Samples a connector curve and returns the closest point on that wire to `target`
 * along with its Euclidean distance. Used for dropping a link onto an existing wire
 * to automatically create a middle-point junction dot.
 */
export function getClosestPointOnConnector(
  target: Point,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  style: ConnectorStyle,
  vertical = false,
  isCrossLink = false,
  fromSide?: HandleSide,
  toSide?: HandleSide,
): { point: Point; dist: number } {
  let c1x = sx;
  let c1y = sy;
  let c2x = tx;
  let c2y = ty;
  let isCubic = style === 'bezier';

  if (isCubic) {
    if (fromSide && toSide) {
      const fn = getSideNormal(fromSide);
      const tn = getSideNormal(toSide);
      const dist = Math.hypot(tx - sx, ty - sy);
      const handle = Math.min(130, Math.max(44, dist * 0.42));
      c1x = sx + fn.x * handle;
      c1y = sy + fn.y * handle;
      c2x = tx + tn.x * handle;
      c2y = ty + tn.y * handle;
    } else if (isCrossLink) {
      const dx = tx - sx;
      const dy = ty - sy;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) < 90) {
        const bow = Math.min(130, Math.max(72, dist * 0.34));
        c1x = sx + bow;
        c1y = sy;
        c2x = tx + bow;
        c2y = ty;
      } else {
        const arc = Math.min(120, Math.max(54, Math.abs(dx) * 0.42));
        c1x = sx + arc;
        c1y = sy + dy * 0.12;
        c2x = tx - arc * 0.55;
        c2y = ty;
      }
    } else if (vertical) {
      const dy = Math.max(38, Math.abs(ty - sy) * 0.5);
      c1x = sx;
      c1y = sy + dy;
      c2x = tx;
      c2y = ty - dy;
    } else {
      const dx = Math.max(48, Math.abs(tx - sx) * 0.5);
      const dir = tx >= sx ? 1 : -1;
      c1x = sx + dx * dir;
      c1y = sy;
      c2x = tx - dx * dir;
      c2y = ty;
    }
  }

  let bestPoint: Point = { x: (sx + tx) / 2, y: (sy + ty) / 2 };
  let bestDist = Infinity;

  if (style === 'orthogonal') {
    const fromVert = fromSide ? fromSide === 'top' || fromSide === 'bottom' : vertical;
    const pts: Point[] = fromVert
      ? [
          { x: sx, y: sy },
          { x: sx, y: (sy + ty) / 2 },
          { x: tx, y: (sy + ty) / 2 },
          { x: tx, y: ty },
        ]
      : [
          { x: sx, y: sy },
          { x: (sx + tx) / 2, y: sy },
          { x: (sx + tx) / 2, y: ty },
          { x: tx, y: ty },
        ];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const lenSq = vx * vx + vy * vy || 1;
      const t = Math.max(0.08, Math.min(0.92, ((target.x - a.x) * vx + (target.y - a.y) * vy) / lenSq));
      const px = a.x + vx * t;
      const py = a.y + vy * t;
      const d = Math.hypot(px - target.x, py - target.y);
      if (d < bestDist) {
        bestDist = d;
        bestPoint = { x: Math.round(px), y: Math.round(py) };
      }
    }
    return { point: bestPoint, dist: bestDist };
  }

  const samples = 20;
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const mt = 1 - t;
    let px: number;
    let py: number;
    if (isCubic) {
      px = mt * mt * mt * sx + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * tx;
      py = mt * mt * mt * sy + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * ty;
    } else {
      px = sx + (tx - sx) * t;
      py = sy + (ty - sy) * t;
    }
    const d = Math.hypot(px - target.x, py - target.y);
    if (d < bestDist) {
      bestDist = d;
      bestPoint = { x: Math.round(px), y: Math.round(py) };
    }
  }
  return { point: bestPoint, dist: bestDist };
}

export function exportToSvg(map: MindMap): string {
  const bounds = computeBounds(map) ?? { x: -100, y: -100, width: 200, height: 200 };
  const pad = 64;
  const vbX = bounds.x - pad;
  const vbY = bounds.y - pad;
  const vbW = bounds.width + pad * 2;
  const vbH = bounds.height + pad * 2;
  const theme = map.view.theme;
  const bg = theme === 'dark' ? '#0B0B0D' : '#F5F5F7';
  const depths = getDepthMap(map);
  const hidden = getHiddenNodeIds(map);

  const defs: string[] = [];
  const edgeEls: string[] = [];
  const nodeEls: string[] = [];

  for (const edge of Object.values(map.edges)) {
    if (hidden.has(edge.from) || hidden.has(edge.to)) continue;
    const from = map.nodes[edge.from];
    const to = map.nodes[edge.to];
    if (!from || !to) continue;
    const vertical = map.view.layoutMode === 'tree-td';
    const sp = edge.fromSide
      ? getPortPoint(from.position, from.size, edge.fromSide)
      : vertical
        ? { x: from.position.x + from.size.width / 2, y: from.position.y + from.size.height }
        : { x: from.position.x + from.size.width, y: from.position.y + from.size.height / 2 };
    const tp = edge.toSide
      ? getPortPoint(to.position, to.size, edge.toSide)
      : vertical
        ? { x: to.position.x + to.size.width / 2, y: to.position.y }
        : { x: to.position.x, y: to.position.y + to.size.height / 2 };
    const style = edge.style?.style ?? map.view.connectorStyle;
    const d = buildConnectorPath(
      sp.x,
      sp.y,
      tp.x,
      tp.y,
      style,
      vertical,
      edge.kind === 'CrossLink',
      edge.fromSide,
      edge.toSide,
    );
    const c1 = from.style.color ?? getDepthColors(map.view.palette, depths[from.id] ?? 0, theme).line;
    const c2 = to.style.color ?? getDepthColors(map.view.palette, depths[to.id] ?? 0, theme).line;
    const gradId = `g_${edge.id}`;
    defs.push(
      `<linearGradient id="${gradId}" gradientUnits="userSpaceOnUse" x1="${sp.x}" y1="${sp.y}" x2="${tp.x}" y2="${tp.y}"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`,
    );
    const touchesJunction = Boolean(from.junction || to.junction);
    const dash = (!touchesJunction && edge.kind === 'CrossLink') || edge.style?.dashed ? ' stroke-dasharray="6 5"' : '';
    const stroke = edge.style?.color ?? `url(#${gradId})`;
    edgeEls.push(
      `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${edge.style?.thickness ?? map.view.lineThickness}" stroke-linecap="round"${dash} opacity="0.88"/>`,
    );
  }

  for (const node of Object.values(map.nodes)) {
    if (hidden.has(node.id)) continue;
    const dc = getDepthColors(map.view.palette, depths[node.id] ?? 0, theme);
    if (node.junction) {
      const cx = node.position.x + node.size.width / 2;
      const cy = node.position.y + node.size.height / 2;
      nodeEls.push(
        `<circle cx="${cx}" cy="${cy}" r="${node.size.width / 2 - 2}" fill="#006FEE" stroke="${bg}" stroke-width="2.5"/>`,
      );
      continue;
    }
    const fill = node.style.color ?? dc.bg;
    const stroke = node.style.color ? node.style.color : dc.border;
    const text = node.style.textColor ?? dc.text;
    const radius = node.style.shape === 'pill' ? node.size.height / 2 : node.style.shape === 'sharp' ? 4 : node.style.cornerRadius ?? map.view.nodeCornerRadius;
    nodeEls.push(
      `<g><rect x="${node.position.x}" y="${node.position.y}" width="${node.size.width}" height="${node.size.height}" rx="${radius}" fill="${fill}" stroke="${stroke}" stroke-opacity="0.7" stroke-width="1.25"/><text x="${node.position.x + node.size.width / 2}" y="${node.position.y + node.size.height / 2 + 5}" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="${node.style.fontSize ?? 14}" font-weight="500" fill="${text}">${escapeXml(node.content.title || 'Untitled')}</text></g>`,
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${Math.round(vbW)}" height="${Math.round(vbH)}">
  <defs>${defs.join('')}</defs>
  <rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="${bg}"/>
  <g>${edgeEls.join('\n  ')}</g>
  <g>${nodeEls.join('\n  ')}</g>
</svg>`;
}
