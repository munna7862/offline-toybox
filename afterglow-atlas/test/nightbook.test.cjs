const test = require("node:test"), assert = require("node:assert/strict");
const A = require("../src/core");
const entry = (name, sky=A.empty()) => ({name, sky});

test("independent named snapshots with repeated sections", () => {
  const one = entry("A", A.add(A.empty(), 2, 3));
  const b = A.nightbook({...A.emptyBook(), skies:[one], sections:[one,one]});
  assert.deepEqual(A.parseBook(JSON.stringify(b)), b);
  b.skies[0].sky.stars[0].size = 3;
  b.sections[0].sky.stars.length = 0;
  assert.equal(b.sections[1].sky.stars.length, 1);
  assert.equal(b.sections[1].sky.stars[0].size, one.sky.stars[0].size);
});

test("book rejects stale formats, invalid children, unsafe names and excess data", () => {
  for(const data of [A.empty(), {...A.emptyBook(),version:2}, {...A.emptyBook(),sections:[entry("A",{})]},
    {...A.emptyBook(),skies:[entry("A"),entry(" A ")]}, {...A.emptyBook(),skies:[entry("a\u202eb")]},
    {...A.emptyBook(),skies:Array.from({length:9},(_,i)=>entry(String(i)))},
    {...A.emptyBook(),sections:Array(13).fill(entry("X"))}]) assert.throws(()=>A.nightbook(data));
  assert.throws(()=>A.parseBook("🪐".repeat(40000)), /128/);
  assert.throws(()=>A.parseBook("{"));
});

test("transport crosses section boundaries at each sky's tempo and wraps", () => {
  const sections=[entry("A"),entry("B",{...A.empty(),tempo:160})];
  let tick=0;
  for(let i=0;i<32;i++){
    const f=A.frame(sections,tick);
    assert.equal(f.tempo,i<16?92:160);
    assert.equal(f.index,i<16?0:1);
    assert.equal(f.step,i%16);
    tick=f.next;
  }
  assert.equal(tick,0);
  assert.throws(()=>A.frame([],0));
});

test("echoes stay inside a section",()=>{
  const sky=A.link(A.add(A.add(A.empty(),15,5),3,5),"s1","s2");
  assert.equal(A.eventsAt(sky,0).length,1);
  assert.deepEqual(A.frame([entry("A",sky)],0).events,[]);
});
