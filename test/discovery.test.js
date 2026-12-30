import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLES } from '../examples/worlds.js';
import { analyze, validateWorld } from '../src/engine/index.js';
import { rows, rowInput } from '../src/engine/world.js';
import { pack, unpack, trace, prefix } from '../web/discovery.js';

for (const { id, world } of SAMPLES) test(id + ': explanations agree with engine witnesses', () => {
  const w = validateWorld(world);
  const data = analyze(w);
  assert.ok(data.complete && data.survivors.count > 1 && data.question);
  const differences = [];
  for (let i = 0; i < rows(w).length; i++) {
    const input = rowInput(w, i);
    const answers = data.worlds.map(({ rule }) =>
      w.outcome.values[trace(rule.tree, input, w.variables).pass ? 0 : 1]);
    if (answers[0] !== answers[1]) differences.push(i);
    if (i === data.question.row) assert.deepEqual(answers, data.worlds.map(r => r.prediction));
  }
  assert.deepEqual(differences, data.differingRows.rows);
  const restored = unpack(pack(w));
  assert.deepEqual(prefix(restored, 0).examples, []);
  assert.deepEqual(prefix(restored, w.examples.length), w);
});

test('nested groups and negation', () => {
  const leaf = { op: 'ne', var: 'key', value: 'red' };
  const tree = { op: 'and', args: [leaf, { op: 'or', args: [leaf, { op: 'const', value: false }] }] };
  for (const key of ['red', 'blue']) {
    const t = trace(tree, { key }, [{ id: 'key', label: 'Key' }]);
    assert.equal(t.pass, key === 'blue');
    assert.equal(t.parts[1].pass, t.pass);
  }
});

test('reject stale, malformed and oversized discoveries', () => {
  const good = JSON.parse(pack(SAMPLES[0].world));
  for (const value of [null, {}, { ...good, version: 2 }, { ...good, world: {} },
    { ...good, world: { ...good.world, examples: [{}] } }, { ...good, extra: 'x' }]) {
    assert.throws(() => unpack(JSON.stringify(value)));
  }
  assert.throws(() => unpack('🌱'.repeat(70000)), /256 KiB/);
  assert.throws(() => prefix(good.world, -1));
});
