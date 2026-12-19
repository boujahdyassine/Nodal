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
import { FORMAT_VERSION, type ConnectorStyle, type MindMap, type NodeId } from './types';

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

export function buildConnectorPath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  style: ConnectorStyle,
  vertical = false,
  isCrossLink = false,
): string {
  if (style === 'straight') {
    return `M ${sx} ${sy} L ${tx} ${ty}`;
  }
  if (style === 'orthogonal') {
    if (vertical) {
      const midY = (sy + ty) / 2;
      return `M ${sx} ${sy} L ${sx} ${midY} L ${tx} ${midY} L ${tx} ${ty}`;
    }
    const midX = (sx + tx) / 2;
    return `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ty} L ${tx} ${ty}`;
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
  return `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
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
    const sx = vertical ? from.position.x + from.size.width / 2 : from.position.x + from.size.width;
    const sy = vertical ? from.position.y + from.size.height : from.position.y + from.size.height / 2;
    const tx = vertical ? to.position.x + to.size.width / 2 : to.position.x;
    const ty = vertical ? to.position.y : to.position.y + to.size.height / 2;
    const style = edge.style?.style ?? map.view.connectorStyle;
    const d = buildConnectorPath(sx, sy, tx, ty, style, vertical);
    const c1 = from.style.color ?? getDepthColors(map.view.palette, depths[from.id] ?? 0, theme).line;
    const c2 = to.style.color ?? getDepthColors(map.view.palette, depths[to.id] ?? 0, theme).line;
    const gradId = `g_${edge.id}`;
    defs.push(
      `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`,
    );
    const dash = edge.kind === 'CrossLink' || edge.style?.dashed ? ' stroke-dasharray="6 5"' : '';
    const stroke = edge.style?.color ?? `url(#${gradId})`;
    edgeEls.push(
      `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${edge.style?.thickness ?? map.view.lineThickness}" stroke-linecap="round"${dash} opacity="0.88"/>`,
    );
  }

  for (const node of Object.values(map.nodes)) {
    if (hidden.has(node.id)) continue;
    const dc = getDepthColors(map.view.palette, depths[node.id] ?? 0, theme);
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
