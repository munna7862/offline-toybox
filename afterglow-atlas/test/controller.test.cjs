// Controller contract test with tiny deterministic DOM/audio doubles; real browser coverage is separate.
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const A=require("../src/core");
class Node {
 constructor(tag="div"){this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.value="";this.events={};this.classes=new Set();this.classList={toggle:(k,v)=>v?this.classes.add(k):this.classes.delete(k)};}
 set textContent(v){this._text=v;this.children=[];}get textContent(){return this._text||"";}
 append(...nodes){this.children.push(...nodes);}replaceChildren(){this.children=[];}
 setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,fn){this.events[k]=fn;}
 focus(){this.events.focus?.();}click(){return this.onclick?.()??this.events.click?.();}
}
function setup(saved,confirm=()=>false){
 const nodes=new Map(),storage=new Map(saved?[["afterglow-atlas-v1",saved]]:[]);
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);};
 for(const [id,value] of Object.entries({volume:"40",x:"1",y:"5",size:"2",preset:"First light"}))get(id).value=value;
 let oscillators=0,stops=0,timers=[],docEvents={};
 const gain=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}});
 class Audio {constructor(){this.state="running";this.currentTime=0;this.destination={};}createGain(){return {gain:gain(),connect(){},disconnect(){}};}createOscillator(){oscillators++;return {frequency:{},connect(){},disconnect(){},start(){},stop(){stops++;}};}async resume(){}}
 const document={hidden:false,getElementById:get,createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),addEventListener:(event,fn)=>docEvents[event]=fn};
 const env={TextDecoder,window:{confirm,Atlas:A,AudioContext:Audio},document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout(){},Blob,URL};
 vm.runInNewContext(fs.readFileSync("src/app.js","utf8"),env);
 return {get,storage,document,docEvents,timers,counts:()=>({oscillators,stops}),song:()=>JSON.parse(storage.get("afterglow-atlas-v1"))};
}
test("controller editing, linking, export state, undo",()=>{
 const t=setup(),g=t.get;assert.equal(g("grid").children.length,144);
 g("blank").click();assert.equal(t.song().stars.length,0);
 g("grid").children[0].click();g("grid").children[34].click();assert.equal(t.song().stars.length,2);
 g("selected").value="s1";g("selected").onchange();g("target").value="s2";g("link").click();
 assert.deepEqual(t.song().links,[{from:"s1",to:"s2"}]);g("delete").click();assert.equal(t.song().links.length,0);
 g("undo").click();assert.equal(t.song().stars.length,2);assert.equal(t.song().links.length,1);
});
test("keyboard focus moves within grid and has one tab stop",()=>{
 const t=setup(),cells=t.get("grid").children;assert.equal(cells.filter(c=>c.tabIndex===0).length,1);
 cells[0].events.keydown({key:"ArrowRight",preventDefault(){}});assert.equal(cells[1].tabIndex,0);
 cells[1].events.keydown({key:"ArrowDown",preventDefault(){}});assert.equal(cells[17].tabIndex,0);
 assert.equal(cells.filter(c=>c.tabIndex===0).length,1);
});
test("play starts audio only on request; pause invalidates pending timer",async()=>{
 const t=setup(),g=t.get;assert.equal(t.counts().oscillators,0);
 await g("play").click();assert.ok(t.counts().oscillators>=1);assert.equal(g("play").attrs["aria-pressed"],"true");
 const previous=t.counts().oscillators, callback=t.timers.at(-1);await g("play").click();callback();
 assert.equal(t.counts().oscillators,previous);assert.equal(g("play").attrs["aria-pressed"],"false");
});
test("visibility pause and import refusal preserve state",async()=>{
 const t=setup(),g=t.get;await g("play").click();t.document.hidden=true;t.docEvents.visibilitychange();assert.equal(g("play").attrs["aria-pressed"],"false");
 g("blank").click();const s=t.song();g("file").files=[{size:2,arrayBuffer:async()=>Buffer.from("{}")}];await g("file").onchange();assert.deepEqual(t.song(),s);assert.match(g("status").textContent,/Unsupported/);
 const good=A.seeded("tiny");g("file").files=[{size:100,arrayBuffer:async()=>Buffer.from(JSON.stringify(good))}];await g("file").onchange();assert.deepEqual(t.song(),good);
});

test("snapshot arrangements, editor independence and undo/redo",async()=>{
 const t=setup(),g=t.get;
 g("blank").click();g("grid").children[0].click();
 g("sky-name").value="A";g("capture").click();g("append").click();
 g("blank").click();g("grid").children[1].click();
 g("sky-name").value="B";g("capture").click();g("append").click();
 const saved=()=>JSON.parse(t.storage.get("afterglow-nightbook-v1"));
 assert.deepEqual(saved().sections.map(x=>x.name),["A","B"]);
 g("earlier").click();assert.deepEqual(saved().sections.map(x=>x.name),["B","A"]);
 g("book-undo").click();g("book-redo").click();
 g("remove-sky").click();assert.equal(saved().sections.length,2);
 g("sections").value="1";g("cue").click();
 assert.equal(t.counts().oscillators,0);
 await g("step").click();assert.equal(t.counts().oscillators,1);
 assert.match(g("now").textContent,/2 of 2 · A/);
 for(let i=0;i<16;i++)await g("step").click();
 assert.match(g("now").textContent,/1 of 2 · B/);
 assert.equal(t.song().stars[0].step,1);
 g("blank").click();g("undo").click();assert.equal(t.song().stars.length,1);
 g("redo").click();assert.equal(t.song().stars.length,0);
});

test("pending sound requests cannot start after visibility loss or pause",async()=>{
 const t=setup(),g=t.get;
 const pending=g("step").click();t.document.hidden=true;t.docEvents.visibilitychange();
 await pending;t.document.hidden=false;t.docEvents.visibilitychange();
 assert.equal(t.counts().oscillators,0);
 const start=g("play").click();g("play").click();await start;
 assert.equal(t.counts().oscillators,0);
});

test("pending file reads lose to a later edit",async()=>{
 const t=setup(),g=t.get;
 let finish;
 g("file").files=[{size:100,arrayBuffer:()=>new Promise(resolve=>{finish=resolve;})}];
 const pending=g("file").onchange();g("blank").click();
 finish(Buffer.from(JSON.stringify(A.seeded("test"))));await pending;
 assert.equal(t.song().stars.length,0);
});

test("invalid or future saves remain intact during edits",()=>{
 for(const raw of ["{",'{"version":2}',""]){
   const t=setup(raw),g=t.get;
   if(raw==="")t.storage.set("afterglow-atlas-v1",raw);
   g("blank").click();
   assert.equal(t.storage.get("afterglow-atlas-v1"),raw);
   assert.equal(g("sky-recovery").hidden,false);
   g("use-stored").click();
   assert.match(g("sky-warning").textContent,/invalid/);
   assert.equal(t.storage.get("afterglow-atlas-v1"),raw);
 }
});
test("stale writes and external deletions pause autosave, including on undo",()=>{
 const key="afterglow-atlas-v1",t=setup(),g=t.get;
 g("blank").click();
 const other=JSON.stringify(A.seeded("test"));
 t.storage.set(key,other);g("grid").children[0].click();
 assert.equal(t.storage.get(key),other);
 t.storage.delete(key);g("undo").click();assert(!t.storage.has(key));
 g("use-stored").click();
 assert.match(g("sky-warning").textContent,/No stored/);
});

test("confirmed recovery invalidates older import reads",async()=>{
 const t=setup("{",()=>true),g=t.get;
 g("blank").click();
 let finish;
 g("file").files=[{size:100,arrayBuffer:()=>new Promise(resolve=>{finish=resolve;})}];
 const pending=g("file").onchange();
 g("use-editor").click();g("use-editor").click();
 finish(Buffer.from(JSON.stringify(A.seeded("test"))));await pending;
 assert.equal(t.song().stars.length,0);
 assert.equal(g("sky-recovery").hidden,true);
});
test("storage changing between explicit recovery clicks prevents replacement",()=>{
 const t=setup("{"),g=t.get,key="afterglow-atlas-v1";
 g("blank").click();
 g("use-editor").click();
 assert.equal(t.storage.get(key),"{");
 assert.equal(g("use-editor").textContent,"Confirm editor replacement");
 t.storage.set(key,"newer");
 g("use-editor").click();
 assert.equal(t.storage.get(key),"newer");
 assert.equal(g("sky-recovery").hidden,false);
 assert.equal(g("cancel-recovery").hidden,true);
 assert.match(g("recovery-confirmation").textContent,/changed during recovery/);
});
test("opening a stored sky rechecks raw storage and does not change undo until confirmed",()=>{
 const key="afterglow-atlas-v1",t=setup("{"),g=t.get;
 g("blank").click();
 const first=JSON.stringify({...A.empty(),tempo:101}),newer=JSON.stringify({...A.empty(),tempo:103});
 t.storage.set(key,first);
 g("use-stored").click();
 assert.equal(g("use-stored").textContent,"Confirm opening stored sky");
 t.storage.set(key,newer);
 g("use-stored").click();
 assert.equal(t.storage.get(key),newer);
 assert.equal(Number(g("tempo").value),92);
 assert.equal(g("sky-recovery").hidden,false);
 g("use-stored").click();g("cancel-recovery").click();
 assert.equal(Number(g("tempo").value),92);
 g("use-stored").click();g("use-stored").click();
 assert.equal(Number(g("tempo").value),103);
 assert.equal(g("sky-recovery").hidden,true);
 g("undo").click();
 assert.equal(Number(g("tempo").value),92);
 assert.equal(t.song().tempo,92);
 assert.equal(t.song().stars.length,0);
});
test("an editor edit or new editor import cancels pending recovery",async()=>{
 const t=setup("{"),g=t.get,key="afterglow-atlas-v1";
 g("blank").click();
 g("use-editor").click();
 g("tempo").value="101";g("tempo").onchange();
 assert.equal(g("use-editor").textContent,"Save this editor instead");
 assert.equal(t.storage.get(key),"{");
 g("use-editor").click();
 g("file").files=[{size:100,arrayBuffer:async()=>Buffer.from(JSON.stringify({...A.empty(),tempo:102}))}];await g("file").onchange();
 assert.equal(g("use-editor").textContent,"Save this editor instead");
 assert.equal(t.storage.get(key),"{");
 assert.equal(Number(g("tempo").value),102);
});

test("section monitor follows actual notes and echoes and cues silently",async()=>{
 const t=setup(),g=t.get;
 g("blank").click();g("grid").children[0].click();g("grid").children[34].click();
 g("selected").value="s1";g("selected").onchange();g("target").value="s2";g("link").click();
 g("sky-name").value="Sky";g("capture").click();g("append").click();
 g("blank").click();g("sky-name").value="Empty";g("capture").click();g("append").click();
 g("sections").value="0";g("cue").click();
 const bars=g("beats").children;
 assert.equal(bars.length,16);
 assert.match(bars[0].attrs["aria-label"],/star in lane 1/);
 assert.match(bars[1].attrs["aria-label"],/echo in lane 3/);
 assert.match(bars[2].attrs["aria-label"],/star in lane 3/);
 assert.match(bars[3].attrs["aria-label"],/rest/);
 assert.equal(g("grid").children.filter(b=>b.classes.has("cursor")).length,0);
 bars[1].click();assert.equal(t.counts().oscillators,0);
 await g("step").click();
 assert.equal(t.counts().oscillators,1);assert.equal(bars[1].attrs["aria-current"],"step");
 bars[15].click();await g("step").click();await g("step").click();
 assert.equal(bars[0].attrs["aria-current"],"step");
 assert.match(bars[0].attrs["aria-label"],/section 2, rest/);
 assert.equal(t.counts().oscillators,1);
 g("next-bar").click();assert.match(g("now").textContent,/1 of 2/);
 await g("play").click();const callback=t.timers.at(-1);
 g("prev-bar").click();callback();
 assert.equal(g("play").attrs["aria-pressed"],"false");
 assert.match(g("beat-text").textContent,/Cued/);
 assert.equal(t.counts().oscillators,2);
});

test("a natural note and several echoes can share a lane and step",async()=>{
 const t=setup(),g=t.get;
 g("blank").click();
 for(const cell of [0,33,34,35])g("grid").children[cell].click();
 g("selected").value="s1";g("selected").onchange();
 for(const target of ["s3","s4"]){g("target").value=target;g("link").click();}
 g("sky-name").value="Overlap";g("capture").click();g("append").click();g("cue").click();
 const beat=g("beats").children[1],marks=beat.children[2].children;
 assert.match(beat.attrs["aria-label"],/star in lane 3, 2 echoes in lane 3/);
 assert.equal(marks[0].className,"note");
 assert.equal(marks[1].className,"echo");
 assert.equal(marks[2].textContent,"2");
 beat.click();await g("step").click();assert.equal(t.counts().oscillators,3);
});

const BOOK_KEY="afterglow-nightbook-v1";
const bookWith=(...names)=>A.nightbook({...A.emptyBook(),skies:names.map(name=>({name,sky:A.empty()}))});
const namesFromUI=g=>g("skies").children.filter(o=>o.value!=="-1").map(o=>o.textContent.split(" · ")[1]);
const capture=(g,name)=>{g("sky-name").value=name;g("capture").click();};
const importFile=next=>({size:100,arrayBuffer:async()=>Buffer.from(JSON.stringify(next))});
test("Nightbook stale autosave pauses while multiple edits, arrangement and undo/redo stay in memory",()=>{
 const t=setup(),g=t.get;
 g("blank").click();capture(g,"First");
 const newer=JSON.stringify(bookWith("First","Other"));
 t.storage.set(BOOK_KEY,newer);capture(g,"Local");capture(g,"Another");
 assert.deepEqual(namesFromUI(g),["First","Local","Another"]);
 assert.match(g("storage").textContent,/Autosave paused/);
 assert.equal(t.storage.get(BOOK_KEY),newer);
 g("append").click();g("book-undo").click();g("book-undo").click();g("book-redo").click();
 assert.deepEqual(namesFromUI(g),["First","Local","Another"]);
 assert.equal(t.storage.get(BOOK_KEY),newer);
 assert.equal(g("sky-recovery").hidden,true);
 assert.equal(g("book-recovery").hidden,false);
});
test("Nightbook recovery compares exact raw twice; changed, missing and newly created copies are not overwritten",()=>{
 const t=setup(),g=t.get;
 g("blank").click();capture(g,"Local");
 const first=JSON.stringify(bookWith("Other")),newer=JSON.stringify(bookWith("Newer"));
 t.storage.set(BOOK_KEY,first);capture(g,"Edit");
 const assertLocal=()=>assert.deepEqual(namesFromUI(g),["Local","Edit"]);
 g("use-book-editor").click();assert.equal(t.storage.get(BOOK_KEY),first);
 t.storage.set(BOOK_KEY,newer);g("use-book-editor").click();assertLocal();
 assert.equal(t.storage.get(BOOK_KEY),newer);
 assert.match(g("book-confirmation").textContent,/changed during recovery/);
 g("use-book-stored").click();t.storage.delete(BOOK_KEY);g("use-book-stored").click();
 assertLocal();assert.equal(t.storage.has(BOOK_KEY),false);
 g("use-book-editor").click();t.storage.set(BOOK_KEY,first);g("use-book-editor").click();
 assertLocal();assert.equal(t.storage.get(BOOK_KEY),first);
 g("use-book-stored").click();g("cancel-book-action").click();assertLocal();
 g("use-book-stored").click();g("use-book-stored").click();
 assert.deepEqual(namesFromUI(g),["Other"]);assert.equal(t.storage.get(BOOK_KEY),first);
 g("book-undo").click();assertLocal();assert.deepEqual(JSON.parse(t.storage.get(BOOK_KEY)).skies.map(s=>s.name),["Local","Edit"]);
});
test("Nightbook import confirmation is undoable, stays memory-only on stale storage and loses to newer edits or recovery",async()=>{
 const t=setup(),g=t.get;
 g("blank").click();capture(g,"Local");
 const original=t.storage.get(BOOK_KEY),imported=bookWith("Imported"),newer=JSON.stringify(bookWith("Other"));
 const importBook=async()=>{g("book-file").files=[importFile(imported)];await g("book-file").onchange();};
 await importBook();assert.equal(g("confirm-book-import").hidden,false);assert.equal(t.storage.get(BOOK_KEY),original);
 g("cancel-book-action").click();assert.deepEqual(namesFromUI(g),["Local"]);
 await importBook();t.storage.set(BOOK_KEY,newer);g("confirm-book-import").click();
 assert.deepEqual(namesFromUI(g),["Imported"]);assert.equal(t.storage.get(BOOK_KEY),newer);
 assert.match(g("storage").textContent,/Autosave paused/);
 g("book-undo").click();assert.deepEqual(namesFromUI(g),["Local"]);
 await importBook();capture(g,"New edit");assert.equal(g("confirm-book-import").hidden,true);
 assert.deepEqual(namesFromUI(g),["Local","New edit"]);
 let finish;
 g("book-file").files=[{size:100,arrayBuffer:()=>new Promise(resolve=>{finish=resolve;})}];
 const pending=g("book-file").onchange();
 g("use-book-editor").click();
 finish(Buffer.from(JSON.stringify(imported)));await pending;
 assert.equal(g("confirm-book-import").hidden,true);
 g("use-book-editor").click();
 assert.deepEqual(JSON.parse(t.storage.get(BOOK_KEY)).skies.map(s=>s.name),["Local","New edit"]);
 assert.equal(g("book-recovery").hidden,true);
});

test("slow Nightbook import preserves unrelated focus while normal picker focus moves to confirmation",async()=>{
 const t=setup(),g=t.get;
 const imported=bookWith("Imported");
 const focus=(id)=>{t.document.activeElement=g(id);};
 g("confirm-book-import").focus=()=>focus("confirm-book-import");
 focus("book-import");
 let finish;
 g("book-file").files=[{size:100,arrayBuffer:()=>new Promise(resolve=>{finish=resolve;})}];
 const pending=g("book-file").onchange();
 focus("tempo");
 finish(Buffer.from(JSON.stringify(imported)));await pending;
 assert.equal(t.document.activeElement,g("tempo"));
 assert.equal(g("confirm-book-import").hidden,false);
 g("cancel-book-action").click();
 focus("book-import");
 g("book-file").files=[importFile(imported)];await g("book-file").onchange();
 assert.equal(t.document.activeElement,g("confirm-book-import"));
});
