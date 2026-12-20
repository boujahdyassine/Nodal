import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addEdge,
  addNode,
  branchFromEdge,
  canAddEdge,
  copySubtrees,
  createDemoMap,
  createEmptyMap,
  estimateNodeSize,
  getChildrenIds,
  getDepthMap,
  getHiddenNodeIds,
  joinEdgeWithNode,
  pasteClipboard,
  uniteNodes,
} from './graph';
import { createHistory, recordSnapshot, redo, undo } from './commands';
import { buildUiSpringEasing, computePointerPull, criticallyDampedSpringValue } from './uiMotion';
import {
  alignNodes,
  computeSmartGuides,
  distributeNodes,
  layoutRadial,
  layoutTreeLR,
  layoutTreeTD,
} from './layout';
import {
  buildConnectorPath,
  deserializeMap,
  exportToMarkdown,
  exportToSvg,
  getClosestPointOnConnector,
  getConnectorMidpoint,
  getNearestEdgeSide,
  getNearestSide,
  getPortPoint,
  importFromMarkdown,
  serializeMap,
} from './io';

test('hierarchy forest prevents self-loops, second parents, and cycles', () => {
  const map = createEmptyMap('Test');
  const root = Object.values(map.nodes)[0];
  const a = addNode(map, { title: 'A', position: { x: 200, y: 0 } });
  const b = addNode(map, { title: 'B', position: { x: 400, y: 0 } });

  assert.equal(canAddEdge(map, root.id, root.id, 'Hierarchy').ok, false);
  assert.equal(addEdge(map, root.id, a.id, 'Hierarchy').ok, true);
  assert.equal(addEdge(map, a.id, b.id, 'Hierarchy').ok, true);

  // Second parent rejected for Hierarchy
  assert.equal(addEdge(map, root.id, b.id, 'Hierarchy').ok, false);
  // Cycle rejected for Hierarchy
  assert.equal(addEdge(map, b.id, root.id, 'Hierarchy').ok, false);
  // CrossLink allows cycles and multiple incoming edges
  assert.equal(addEdge(map, b.id, root.id, 'CrossLink', 'loops back').ok, true);
});

test('depth map and collapse hiding work consistently', () => {
  const map = createEmptyMap('Depth');
  const root = Object.values(map.nodes)[0];
  const child = addNode(map, { title: 'Child', position: { x: 200, y: 0 } });
  const grand = addNode(map, { title: 'Grand', position: { x: 400, y: 0 } });
  addEdge(map, root.id, child.id, 'Hierarchy');
  addEdge(map, child.id, grand.id, 'Hierarchy');

  const depths = getDepthMap(map);
  assert.equal(depths[root.id], 0);
  assert.equal(depths[child.id], 1);
  assert.equal(depths[grand.id], 2);

  map.nodes[child.id].collapsed = true;
  const hidden = getHiddenNodeIds(map);
  assert.equal(hidden.has(grand.id), true);
  assert.equal(hidden.has(child.id), false);
  assert.equal(hidden.has(root.id), false);
});

test('undo and redo restore full graph snapshots cleanly', () => {
  let map = createEmptyMap('History');
  let history = createHistory();
  const initialCount = Object.keys(map.nodes).length;

  history = recordSnapshot(history, map);
  addNode(map, { title: 'Second', position: { x: 100, y: 100 } });
  assert.equal(Object.keys(map.nodes).length, initialCount + 1);

  const undone = undo(history, map);
  assert.ok(undone);
  map = undone.map;
  history = undone.history;
  assert.equal(Object.keys(map.nodes).length, initialCount);

  const redone = redo(history, map);
  assert.ok(redone);
  map = redone.map;
  assert.equal(Object.keys(map.nodes).length, initialCount + 1);
});

test('copy and paste remap IDs while preserving subtree links', () => {
  const map = createEmptyMap('Clip');
  const root = Object.values(map.nodes)[0];
  const c1 = addNode(map, { title: 'C1', position: { x: 200, y: 0 } });
  const c2 = addNode(map, { title: 'C2', position: { x: 200, y: 80 } });
  addEdge(map, root.id, c1.id, 'Hierarchy');
  addEdge(map, root.id, c2.id, 'Hierarchy');

  const clip = copySubtrees(map, [root.id]);
  const { newIds, newRootIds } = pasteClipboard(map, clip, { x: 0, y: 300 });
  assert.equal(newIds.length, 3);
  assert.equal(newRootIds.length, 1);
  assert.notEqual(newRootIds[0], root.id);
  assert.equal(getChildrenIds(map, newRootIds[0]).length, 2);
});

test('tree LR, tree TD, and radial layouts place all visible nodes cleanly', () => {
  const map = createDemoMap('dark');
  const count = Object.keys(map.nodes).length;

  const lr = layoutTreeLR(map);
  const td = layoutTreeTD(map);
  const rad = layoutRadial(map);

  assert.equal(Object.keys(lr).length, count);
  assert.equal(Object.keys(td).length, count);
  assert.equal(Object.keys(rad).length, count);

  const rootId = Object.keys(map.nodes)[0];
  const childId = getChildrenIds(map, rootId)[0];
  assert.ok(lr[childId].x > lr[rootId].x);
  assert.ok(td[childId].y > td[rootId].y);
});

test('align and distribute adjust node positions accurately', () => {
  const map = createEmptyMap('Align');
  const n1 = Object.values(map.nodes)[0];
  n1.position = { x: 0, y: 0 };
  n1.size = { width: 100, height: 40 };
  const n2 = addNode(map, { title: 'Two', position: { x: 180, y: 40 } });
  n2.size = { width: 100, height: 40 };
  const n3 = addNode(map, { title: 'Three', position: { x: 500, y: 80 } });
  n3.size = { width: 100, height: 40 };

  const aligned = alignNodes(map, [n1.id, n2.id, n3.id], 'top');
  assert.equal(aligned[n1.id].y, 0);
  assert.equal(aligned[n2.id].y, 0);
  assert.equal(aligned[n3.id].y, 0);

  const dist = distributeNodes(map, [n1.id, n2.id, n3.id], 'horizontal');
  assert.equal(dist[n2.id].x, 250);
});

test('JSON serialization, version migration, markdown, and SVG export round-trip', () => {
  const demo = createDemoMap('dark');
  const json = serializeMap(demo);
  const restored = deserializeMap(json);
  assert.equal(restored.metadata.title, demo.metadata.title);
  assert.equal(Object.keys(restored.nodes).length, Object.keys(demo.nodes).length);

  // Legacy migration test (missing metadata/view)
  const legacy = deserializeMap(JSON.stringify({ title: 'Old Map', nodes: { n1: { id: 'n1', kind: 'text', content: { title: 'Legacy' }, position: { x: 0, y: 0 }, size: { width: 120, height: 44 }, style: {}, collapsed: false } }, edges: {} }));
  assert.equal(legacy.metadata.formatVersion, 1);
  assert.equal(legacy.nextNodeId, 2);

  const md = exportToMarkdown(demo);
  assert.ok(md.includes('# Spatial Canvas'));
  const imported = importFromMarkdown(md, 'Roundtrip');
  assert.ok(Object.keys(imported.nodes).length >= 5);

  const svg = exportToSvg(demo);
  assert.ok(svg.startsWith('<?xml'));
  assert.ok(svg.includes('<svg'));
});

test('side-to-side ports keep horizontal links dead level and serialize cleanly', () => {
  const map = createEmptyMap('Ali & Fati');
  const ali = Object.values(map.nodes)[0];
  ali.content.title = 'Ali';
  ali.position = { x: 0, y: 100 };
  ali.size = { width: 120, height: 48 };
  const fati = addNode(map, { title: 'Fati', position: { x: 260, y: 100 } });
  fati.size = { width: 120, height: 48 };

  const fromSide = getNearestSide(ali.position, ali.size, { x: 140, y: 124 });
  const toSide = getNearestSide(fati.position, fati.size, { x: 250, y: 124 });
  assert.equal(fromSide, 'right');
  assert.equal(toSide, 'left');

  const res = addEdge(map, ali.id, fati.id, 'Hierarchy', undefined, { fromSide, toSide });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.value.fromSide, 'right');
  assert.equal(res.value.toSide, 'left');

  const sp = getPortPoint(ali.position, ali.size, fromSide);
  const tp = getPortPoint(fati.position, fati.size, toSide);
  assert.equal(sp.y, tp.y);

  const path = buildConnectorPath(sp.x, sp.y, tp.x, tp.y, 'bezier', false, false, fromSide, toSide);
  assert.equal(path, `M ${sp.x} ${sp.y} L ${tp.x} ${tp.y}`);

  const mid = getConnectorMidpoint(sp.x, sp.y, tp.x, tp.y, 'bezier', false, false, fromSide, toSide);
  assert.equal(mid.x, (sp.x + tp.x) / 2);
  assert.equal(mid.y, sp.y);

  const restored = deserializeMap(serializeMap(map));
  assert.equal(restored.edges[res.value.id].fromSide, 'right');
  assert.equal(restored.edges[res.value.id].toSide, 'left');
});

test('branchFromEdge and uniteNodes create draggable junctions with one united outgoing link', () => {
  // 1. Branch from an existing edge (Ali ↔ Fati)
  const map = createEmptyMap('United Edge');
  const ali = Object.values(map.nodes)[0];
  ali.content.title = 'Ali';
  ali.position = { x: 0, y: 100 };
  ali.size = { width: 120, height: 48 };
  const fati = addNode(map, { title: 'Fati', position: { x: 260, y: 100 } });
  fati.size = { width: 120, height: 48 };
  const edgeRes = addEdge(map, ali.id, fati.id, 'Hierarchy', undefined, {
    fromSide: 'right',
    toSide: 'left',
  });
  assert.equal(edgeRes.ok, true);
  if (!edgeRes.ok) return;

  const branched = branchFromEdge(map, edgeRes.value.id);
  assert.ok(branched);
  assert.equal(map.nodes[branched.junctionId].junction, true);
  assert.equal(map.edges[edgeRes.value.id], undefined);
  assert.equal(map.view.layoutMode, 'manual');
  const outFromJunction = Object.values(map.edges).filter((e) => e.from === branched.junctionId);
  assert.equal(outFromJunction.length, 1);
  assert.equal(outFromJunction[0].to, branched.targetId);
  assert.equal(outFromJunction[0].fromSide, 'bottom');

  // 2. Unite two unlinked nodes (Node A + Node B) into a shared junction
  const map2 = createEmptyMap('Unite Multi');
  const a = Object.values(map2.nodes)[0];
  a.position = { x: 0, y: 0 };
  a.size = { width: 120, height: 48 };
  const b = addNode(map2, { title: 'B', position: { x: 260, y: 0 } });
  b.size = { width: 120, height: 48 };
  const united = uniteNodes(map2, [a.id, b.id]);
  assert.ok(united);
  assert.equal(map2.nodes[united.junctionId].junction, true);
  const intoJunction = Object.values(map2.edges).filter((e) => e.to === united.junctionId);
  assert.equal(intoJunction.length, 2);
  const outUnited = Object.values(map2.edges).filter((e) => e.from === united.junctionId);
  assert.equal(outUnited.length, 1);
  assert.equal(outUnited[0].to, united.targetId);
});

test('joinEdgeWithNode splits ali→ayoube with a junction dot when fatim drops onto the wire', () => {
  const map = createEmptyMap('TD Join');
  map.view.layoutMode = 'tree-td';
  const ali = Object.values(map.nodes)[0];
  ali.content.title = 'ali';
  ali.position = { x: 0, y: 0 };
  ali.size = { width: 120, height: 48 };
  const ayoube = addNode(map, { title: 'ayoube', position: { x: 0, y: 180 } });
  ayoube.size = { width: 120, height: 48 };
  const fatim = addNode(map, { title: 'fatim', position: { x: 200, y: 0 } });
  fatim.size = { width: 120, height: 48 };

  const edgeRes = addEdge(map, ali.id, ayoube.id, 'Hierarchy', undefined, {
    fromSide: 'bottom',
    toSide: 'top',
  });
  assert.equal(edgeRes.ok, true);
  if (!edgeRes.ok) return;

  // Reject joining an edge with one of its own endpoints
  assert.equal(joinEdgeWithNode(map, edgeRes.value.id, ali.id), null);
  assert.equal(joinEdgeWithNode(map, edgeRes.value.id, ayoube.id), null);

  const hit = { x: 60, y: 114 };
  const res = joinEdgeWithNode(map, edgeRes.value.id, fatim.id, {
    hitPoint: hit,
    fromSide: 'bottom',
  });
  assert.ok(res);
  assert.equal(map.edges[edgeRes.value.id], undefined);
  assert.equal(map.nodes[res.junctionId].junction, true);
  assert.equal(map.view.layoutMode, 'manual');

  const edges = Object.values(map.edges);
  assert.equal(edges.length, 3);
  assert.ok(edges.some((e) => e.from === ali.id && e.to === res.junctionId));
  assert.ok(edges.some((e) => e.from === fatim.id && e.to === res.junctionId));
  assert.ok(edges.some((e) => e.from === res.junctionId && e.to === ayoube.id));
});

test('computeSmartGuides gently snaps within threshold, prioritizes centers, and releases outside', () => {
  const ali = { x: 100, y: 100, width: 120, height: 48 }; // center y = 124, center x = 160

  // Slightly off horizontally by 4px -> snaps to exact centerline y=100 (center 124)
  const near = computeSmartGuides({ x: 300, y: 104, width: 120, height: 48 }, [ali], 6);
  assert.equal(near.snappedPos.y, 100);
  assert.equal(near.guides.length, 1);
  assert.equal(near.guides[0].axis, 'y');
  assert.equal(near.guides[0].position, 124);

  // Pull past threshold (12px off) -> releases effortlessly with no guides
  const far = computeSmartGuides({ x: 300, y: 112, width: 120, height: 48 }, [ali], 6);
  assert.equal(far.snappedPos.y, 112);
  assert.equal(far.guides.length, 0);

  // Vertical column alignment snaps x centers cleanly
  const col = computeSmartGuides({ x: 103, y: 260, width: 120, height: 48 }, [ali], 6);
  assert.equal(col.snappedPos.x, 100);
  assert.equal(col.guides.some((g) => g.axis === 'x' && g.position === 160), true);
});

test('getClosestPointOnConnector locates nearest point on bezier, straight, and orthogonal wires', () => {
  const hitBezier = getClosestPointOnConnector(
    { x: 100, y: 55 },
    0,
    0,
    200,
    100,
    'bezier',
    false,
    false,
    'right',
    'left',
  );
  assert.ok(hitBezier.dist < 10);
  assert.ok(hitBezier.point.x > 60 && hitBezier.point.x < 140);

  const hitStraight = getClosestPointOnConnector({ x: 100, y: 6 }, 0, 0, 200, 0, 'straight');
  assert.ok(Math.abs(hitStraight.dist - 6) < 0.5);
  assert.equal(hitStraight.point.y, 0);

  const hitOrtho = getClosestPointOnConnector(
    { x: 104, y: 50 },
    0,
    0,
    200,
    100,
    'orthogonal',
    false,
    false,
    'right',
    'left',
  );
  assert.ok(Math.abs(hitOrtho.dist - 4) < 0.5);
  assert.equal(hitOrtho.point.x, 100);
});

test('estimateNodeSize grows checklist dimensions cleanly for multiple and longer items', () => {
  const one = estimateNodeSize('checklist', {
    title: 'Tasks',
    checklist: [{ id: '1', text: 'Milk', done: false }],
  });
  const three = estimateNodeSize('checklist', {
    title: 'Tasks',
    checklist: [
      { id: '1', text: 'Buy groceries from the market', done: false },
      { id: '2', text: 'Call doctor', done: false },
      { id: '3', text: 'Ship app', done: true },
    ],
  });
  assert.ok(three.height > one.height + 40);
  assert.ok(three.width > one.width);
  assert.ok(three.width <= 300);
});

test('getNearestEdgeSide detects approached side anywhere along an edge and stays calm in center', () => {
  assert.equal(getNearestEdgeSide(0.08, 0.2), 'left');
  assert.equal(getNearestEdgeSide(0.92, 0.78), 'right');
  assert.equal(getNearestEdgeSide(0.45, 0.06), 'top');
  assert.equal(getNearestEdgeSide(0.55, 0.94), 'bottom');
  assert.equal(getNearestEdgeSide(0.5, 0.5), null);
});

test('criticallyDampedSpringValue settles smoothly from 0 to 1 without overshoot', () => {
  assert.equal(criticallyDampedSpringValue(0), 0);
  assert.equal(criticallyDampedSpringValue(1), 1);
  let prev = 0;
  for (let i = 1; i <= 20; i += 1) {
    const val = criticallyDampedSpringValue(i / 20);
    assert.ok(val >= prev && val <= 1);
    prev = val;
  }
  const easing = buildUiSpringEasing(12);
  assert.ok(easing.startsWith('linear(0, '));
  assert.ok(easing.endsWith(', 1)'));
});

test('computePointerPull bounds magnetic button translation within maxPull', () => {
  const box = { left: 100, top: 50, width: 80, height: 36 };
  const center = computePointerPull(box, 140, 68, 2);
  assert.equal(center.dx, 0);
  assert.equal(center.dy, 0);
  const corner = computePointerPull(box, 180, 86, 2);
  assert.ok(Math.hypot(corner.dx, corner.dy) <= 2.02);
  assert.ok(corner.dx > 0 && corner.dy > 0);
});
