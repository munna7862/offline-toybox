'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const D = require('../src/drafts');
const E = require('../src/engine');
const levels = require('../levels/levels');

test('each current street has its own bounded draft key and explicit empty or partial seating round-trips', () => {
  const keys = new Set();
  for (const level of levels) {
    keys.add(D.key(level));
    const empty = E.emptyPlan(level);
    assert.deepEqual(D.decode(level, D.encode(level, empty)), { kind: 'valid', plan: empty });
    const p = E.emptyPlan(level);
    const firstLane = p.shared.length ? p.shared : p.branches[0];
    firstLane[0] = level.cards[0];
    const raw = D.encode(level, p);
    assert(raw.length < D.maxChars);
    const restored = D.decode(level, raw);
    assert.deepEqual(restored, { kind: 'valid', plan: p });
    restored.plan.branches[0][0] = 'changed';
    assert.deepEqual(D.decode(level, raw).plan, p);
    const other = levels.find(l => l.id !== level.id);
    assert.deepEqual(D.decode(other, raw), { kind: 'invalid' });
  }
  assert.equal(keys.size, levels.length);
});

test('missing, malformed, oversized, version and arbitrary extra fields never deserialize', () => {
  const l = levels[0];
  const base = { version: 1, street: l.id, plan: E.emptyPlan(l) };
  assert.deepEqual(D.decode(l, null), { kind: 'missing' });
  for (const raw of [
    undefined, '', '{', 'null', 'false', '[]', ' '.repeat(D.maxChars + 1),
    JSON.stringify({ ...base, version: 2 }),
    JSON.stringify({ ...base, street: 'elsewhere' }),
    JSON.stringify({ ...base, arbitrary: 'private' }),
    JSON.stringify({ ...base, plan: { ...base.plan, note: 'private' } }),
    JSON.stringify({ ...base, plan: null }),
    JSON.stringify({ ...base, plan: { shared: [], branches: [] } }),
  ]) assert.deepEqual(D.decode(l, raw), { kind: 'invalid' });
});

test('bad shape, unknown seats, out-of-street cards, duplicates and non-explicit nulls are rejected', () => {
  const l = levels[0];
  for (const plan of [
    { shared: [], branches: [['ilse']] },
    { shared: [], branches: null },
    { shared: [], branches: [['toString', null]] },
    { shared: [], branches: [['pip', null]] },
    { shared: [], branches: [['ilse', 'ilse']] },
    { shared: [], branches: [[17, null]] },
    { shared: [], branches: [[undefined, null]] },
    { shared: [], branches: [new Array(2)] },
  ]) {
    assert.throws(() => D.encode(l, plan), /Invalid seating draft/);
    if (plan.branches && !plan.branches.flat().some(s => s === undefined) && !plan.branches[0]?.includes(undefined)) {
      assert.deepEqual(D.decode(l, JSON.stringify({ version: 1, street: l.id, plan })), { kind: 'invalid' });
    }
  }
  const fork = levels[5];
  const plan = E.emptyPlan(fork);
  plan.shared[0] = fork.cards[0];
  plan.branches[1][0] = fork.cards[0];
  assert.throws(() => D.encode(fork, plan), /Invalid seating draft/);
  assert.deepEqual(D.decode(fork, JSON.stringify({ version: 1, street: fork.id, plan })), { kind: 'invalid' });
});
