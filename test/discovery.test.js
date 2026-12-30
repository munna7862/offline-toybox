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
  for (const value of [null, {}, { ...good, version: 3 }, { ...good, world: {} },
    { ...good, world: { ...good.world, examples: [{}] } }, { ...good, extra: 'x' }]) {
    assert.throws(() => unpack(JSON.stringify(value)));
  }
  assert.throws(() => unpack('🌱'.repeat(70000)), /256 KiB/);
  assert.throws(() => prefix(good.world, -1));
});

test('compact discovery fits even when expanded JSON exceeds the browser cap', () => {
  for (const char of ['水','\u0001']) {
    const base = validateWorld({
      title: char.repeat(80), description: char.repeat(500),
      variables: [4,4,2,2,2,2].map((length,i)=>({
        id:'a'.repeat(39)+i, label: char.repeat(80),
        values:Array.from({length},(_,j)=>char.repeat(39)+j)
      })),
      outcome:{label:char.repeat(80),values:[char.repeat(40),'other']},
      settings:{maxLiterals:1},
    });
    const examples = rows(base).reverse().map(({input})=>({input,outcome:base.outcome.values[0]}));
    const world = {...base, examples};
    assert.ok(Buffer.byteLength(JSON.stringify(world))>262144);
    const compact = pack(world);
    assert.ok(Buffer.byteLength(compact)<262144);
    assert.deepEqual(unpack(compact), world);
    assert.deepEqual(unpack(compact.padEnd(compact.length+262144-Buffer.byteLength(compact))), world);
    assert.throws(()=>unpack(compact.padEnd(compact.length+262145-Buffer.byteLength(compact))));
  }
});

test('v1 migration preserves repeated and conflicting observations in order', () => {
  const w = validateWorld(SAMPLES[0].world);
  w.examples.push(w.examples[0], {...w.examples[0],outcome:'Sleeps'});
  const old = JSON.stringify({format:'unasked-discovery',version:1,world:w});
  assert.deepEqual(unpack(pack(unpack(old))), w);
});

test('compact tuples reject coercion, extra data and out-of-range values', () => {
  const valid = JSON.parse(pack(SAMPLES[0].world));
  for (const observations of [Array(257).fill([0,0]), [[12,1]], [['0',1]], [[-1,0]],
    [[0.5,0]], [[0,'1']], [[0,2]], [[0,0,1]], [null], {}, [[0,false]]]) {
    assert.throws(()=>unpack(JSON.stringify({...valid,observations})));
  }
});
