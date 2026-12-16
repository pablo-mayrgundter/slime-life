import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { nodes, edges, oats } = JSON.parse(readFileSync(new URL('../src/dish.json', import.meta.url)));

test('the petri dish network is one connected piece, oats included', () => {
  const adj = nodes.map(() => []); for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a) }
  const seen = new Set([0]), q = [0]; while (q.length) for (const n of adj[q.pop()]) if (!seen.has(n)) { seen.add(n); q.push(n) }
  assert.equal(seen.size, nodes.length); assert.ok(oats.every(o => seen.has(o[2])));
});
