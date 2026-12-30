import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLES } from '../examples/worlds.js';
import { analyzeCases } from '../src/engine/analyze.js';
import { analyze, rows, validateWorld } from '../src/engine/index.js';

for (const {id,world} of SAMPLES) test(id + ': both choices match reanalysis on every row', () => {
  const w = validateWorld(world);
  const {result, firstCounts} = analyzeCases(w, {maxListed: 0});
  assert.equal(result.complete, true);
  assert.deepEqual(result, analyze(w, {maxListed: 0}));
  assert.equal(firstCounts.length, rows(w).length);
  for (const { row, input } of rows(w)) {
    for (const [i,label] of w.outcome.values.entries()) {
      const remaining = i ? result.survivors.count - firstCounts[row] : firstCounts[row];
      const next = analyze({...w,examples:[...w.examples,{input,outcome:label}]});
      assert.equal(next.survivors.count,remaining);
    }
  }
});

test('conflicts and no fits have no counts', () => {
  const w = validateWorld(SAMPLES[0].world);
  const conflict = {...w,examples:[...w.examples,{...w.examples[0],outcome:'Sleeps'}]};
  assert.equal(analyzeCases(conflict).firstCounts,null);
  const impossible = {...w,settings:{maxLiterals:1},examples:rows(w).map(({input,row})=>({
    input,outcome:row===0?'Blooms':'Sleeps'
  }))};
  assert.equal(analyzeCases(impossible).firstCounts,null);
});

test('truncated counts are for retained behaviors, never a proof', () => {
  const w = {...SAMPLES[0].world,examples:[]};
  const {result, firstCounts} = analyzeCases(w,{maxWork:1});
  assert.equal(result.complete,false);
  assert.equal(result.question.optimal,false);
  assert.equal(firstCounts[result.question.row],result.question.split[0].count);
});
