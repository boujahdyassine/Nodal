import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addEdge,
  addNode,
  canAddEdge,
  copySubtrees,
  createDemoMap,
  createEmptyMap,
  getChildrenIds,
  getDepthMap,
  getHiddenNodeIds,
  pasteClipboard,
} from './graph';
import { createHistory, recordSnapshot, redo, undo } from './commands';
import { alignNodes, distributeNodes, layoutRadial, layoutTreeLR, layoutTreeTD } from './layout';
import { deserializeMap, exportToMarkdown, exportToSvg, importFromMarkdown, serializeMap } from './io';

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
