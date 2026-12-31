(function(){
"use strict";
const A=window.Atlas, $=id=>document.getElementById(id), key="afterglow-atlas-v1";
let song=A.preset("First light"),selected="",history=[],step=0,playing=false,timer=null,ctx=null,master=null,voices=new Set(),run=0;
const bookKey="afterglow-nightbook-v1";
let book=A.emptyBook(),past=[],future=[],redo=[],tick=0,revision=0,bookRevision=0;
let skyWarning="",bookWarning="",bookSource=null,bookPending=null;
const readBook=()=>localStorage.getItem(bookKey)??null;
const staleBookMessage="Stored Nightbook changed or was removed. Autosave paused. This tab keeps its library and arrangement.";
const blockedBookMessage="Nightbook changes are in memory only. Autosave paused. Check browser storage or export Nightbook.";
const readSky=()=>localStorage.getItem(key)??null;
const staleMessage="The stored sky changed or was removed. Autosave paused. This tab keeps its own edits.";
let skySource, recoveryPending=null;
try {
  const raw=readSky();
  if(raw!==null) song=A.parse(raw);
  skySource=raw;
} catch {
  skyWarning="Saved sky unavailable or invalid. Editing starts from First light. Autosave paused.";
}
function persist(){
  try{
    if(skyWarning)return false;
    if(readSky()!==skySource){
      skyWarning=staleMessage;
      return false;
    }
    const text=JSON.stringify(song);
    localStorage.setItem(key,text);
    skySource=text;
    skyWarning="";
    return true;
  }catch{
    skyWarning="Editor changes are in memory only. Autosave paused. Check browser storage or export JSON.";
    return false;
  }finally{storageNotice();}
}
function recoveryControls(){
  $("use-editor").textContent=recoveryPending?.action==="use-editor"?"Confirm editor replacement":"Save this editor instead";
  $("use-stored").textContent=recoveryPending?.action==="use-stored"?"Confirm opening stored sky":"Open stored sky";
  $("cancel-recovery").hidden=!recoveryPending;
}
function cancelRecovery(message=""){
  if(!recoveryPending)return;
  const action=recoveryPending.action;
  const restoreFocus=document.activeElement===$("cancel-recovery");
  recoveryPending=null;
  recoveryControls();
  $("recovery-confirmation").textContent=message;
  if(restoreFocus)$(action).focus();
}
function finishRecovery(message){
  storageNotice();
  cells[focusCell].focus();
  announce(message);
}
function commitRecovery(pending){
  cancelRecovery();
  if(revision!==pending.revision){
    $("recovery-confirmation").textContent="The editor changed. Recovery cancelled. Choose an action again.";
    return;
  }
  // Read in a separate user-event turn, not immediately after a blocking
  // native confirm. A paused renderer may still see an obsolete slot.
  // localStorage has no atomic compare-and-set; simultaneous writes may race.
  if(readSky()!==pending.raw){
    skyWarning=staleMessage;
    storageNotice();
    $("recovery-confirmation").textContent="Stored sky changed during recovery. Nothing was recovered. Choose an action again.";
    return;
  }
  if(pending.action==="use-editor"){
    localStorage.setItem(key,pending.text);
    skySource=pending.text;
    skyWarning="";
    revision++;
    finishRecovery("Editor sky saved. Autosave resumed.");
  }else{
    skySource=pending.raw;skyWarning="";
    history.push(song);if(history.length>40)history.shift();
    redo=[];revision++;selected="";song=pending.next;
    resetTransport();
    render();
    finishRecovery("Stored sky opened. Autosave resumed.");
  }
}
function recover(action){
  try{
    if(recoveryPending?.action===action)return commitRecovery(recoveryPending);
    cancelRecovery();
    $("recovery-confirmation").textContent="";
    const raw=readSky();
    if(action==="use-stored" && raw===null){
      skyWarning="No stored sky found. The editor is unchanged and autosave remains paused.";
      return storageNotice();
    }
    recoveryPending={action,raw,revision,...(action==="use-editor"?{text:JSON.stringify(song)}:{next:A.parse(raw)})};
    recoveryControls();
    $("recovery-confirmation").textContent=action==="use-editor"
      ?"Confirm saving this editor instead, or cancel. This overwrites even an unreadable stored sky."
      :"Confirm opening the stored sky, or cancel. Undo restores your current edits and writes them to storage.";
  }catch{
    cancelRecovery();
    skyWarning=action==="use-editor"
      ?"Editor changes are in memory only. Autosave paused. Check browser storage or export JSON."
      :"Stored sky unavailable or invalid. Editor unchanged. Autosave paused.";
    storageNotice();
  }
}
$("use-editor").onclick=()=>recover("use-editor");
$("use-stored").onclick=()=>recover("use-stored");
$("cancel-recovery").onclick=()=>cancelRecovery("Recovery cancelled. Nothing was changed.");
// Events are only an early warning. Always check again on the write path.
window.addEventListener?.("storage", event=>{
  if(event.key!==null && event.key!==key)return;
  try{
    if(readSky()!==skySource)skyWarning=staleMessage;
  }catch{skyWarning="Storage unavailable. Autosave paused.";}
  storageNotice();
});
try {
  bookSource=readBook();
  if(bookSource!==null) book=A.parseBook(bookSource);
} catch { bookWarning="Saved Nightbook unavailable or invalid. Autosave paused. Export includes only the current in-memory copy."; }
function storageNotice(){
  if($("storage").textContent!==bookWarning)$("storage").textContent=bookWarning;
  $("book-recovery").hidden=!bookWarning;
  $("sky-recovery").hidden=!skyWarning;
  if($("sky-warning").textContent!==skyWarning)$("sky-warning").textContent=skyWarning;
}
function saveBook(){
  try {
    if(bookWarning)return false;
    if(readBook()!==bookSource){bookWarning=staleBookMessage;return false;}
    const text=JSON.stringify(book);
    localStorage.setItem(bookKey,text);
    bookSource=text;
    return true;
  } catch {bookWarning=blockedBookMessage;return false;}
  finally{storageNotice();}
}
function bookActions(){
  $("use-book-editor").textContent=bookPending?.action==="use-book-editor"?"Confirm Nightbook replacement":"Save this Nightbook instead";
  $("use-book-stored").textContent=bookPending?.action==="use-book-stored"?"Confirm opening stored Nightbook":"Open stored Nightbook";
  $("confirm-book-import").hidden=bookPending?.action!=="import";
  $("cancel-book-action").hidden=!bookPending;
}
function cancelBookAction(message=""){
  if(!bookPending)return;
  const action=bookPending.action;
  const restoreFocus=[ $("cancel-book-action"),$("confirm-book-import") ].includes(document.activeElement);
  bookPending=null;
  bookActions();
  $("book-confirmation").textContent=message;
  if(restoreFocus)$(action==="import"?"book-import":action).focus();
}
function beginBookAction(pending,message){
  bookPending=pending;
  bookActions();
  $("book-confirmation").textContent=message;
}
function finishBookRecovery(message){
  storageNotice();
  $("book-export").focus();
  announce(message);
}
function commitBookRecovery(pending){
  cancelBookAction();
  if(bookRevision!==pending.revision){
    $("book-confirmation").textContent="Nightbook changed. Recovery cancelled. Choose an action again.";
    return;
  }
  // Recheck in a separate user event, not after a blocking native dialog.
  // localStorage offers no atomic compare-and-set; simultaneous writes may race.
  if(readBook()!==pending.raw){
    bookWarning=staleBookMessage;
    storageNotice();
    $("book-confirmation").textContent="Stored Nightbook changed during recovery. Nothing was recovered. Choose an action again.";
    return;
  }
  if(pending.action==="use-book-editor"){
    localStorage.setItem(bookKey,pending.text);
    bookSource=pending.text;
    bookWarning="";
    bookRevision++;
    finishBookRecovery("Nightbook saved. Autosave resumed.");
  }else{
    bookSource=pending.raw;bookWarning="";
    past.push(book);if(past.length>40)past.shift();
    future=[];
    applyBook(pending.next,0,0,false);
    finishBookRecovery("Stored Nightbook opened. Autosave resumed.");
  }
}
function recoverBook(action){
  try{
    if(bookPending?.action===action)return commitBookRecovery(bookPending);
    cancelBookAction();
    $("book-confirmation").textContent="";
    const ticket=++bookRevision;
    const raw=readBook();
    if(action==="use-book-stored"&&raw===null){
      bookWarning="No stored Nightbook found. Library and arrangement unchanged. Autosave paused.";
      return storageNotice();
    }
    beginBookAction({action,raw,revision:ticket,...(action==="use-book-editor"?{text:JSON.stringify(book)}:{next:A.parseBook(raw)})},
      action==="use-book-editor"
      ?"Confirm saving this Nightbook instead, or cancel. This overwrites even an unreadable stored Nightbook."
      :"Confirm opening the stored Nightbook, or cancel. Undo restores your current library and arrangement and writes them to storage.");
  }catch{
    cancelBookAction();
    bookWarning=action==="use-book-editor"?blockedBookMessage:"Stored Nightbook unavailable or invalid. Library and arrangement unchanged. Autosave paused.";
    storageNotice();
  }
}
$("use-book-editor").onclick=()=>recoverBook("use-book-editor");
$("use-book-stored").onclick=()=>recoverBook("use-book-stored");
$("cancel-book-action").onclick=()=>cancelBookAction("Action cancelled. Nothing was changed.");
$("confirm-book-import").onclick=()=>{
  const pending=bookPending;
  if(pending?.action!=="import")return;
  cancelBookAction();
  if(bookRevision!==pending.revision){
    $("book-confirmation").textContent="Nightbook changed. Import cancelled. Choose a file again.";
    return;
  }
  changeBook(b=>Object.assign(b,pending.next),"Nightbook imported.",0,0);
};
window.addEventListener?.("storage",event=>{
  if(event.key!==null&&event.key!==bookKey)return;
  try{if(readBook()!==bookSource)bookWarning=staleBookMessage;}
  catch{bookWarning=blockedBookMessage;}
  storageNotice();
});
function selection(id){
  const select=$(id);
  return select.selectedIndex<0 || select.value==="" ? -1 : Number(select.value);
}
function fill(id,items,index){
  const select=$(id);
  select.replaceChildren();
  if(!items.length){
    const empty=document.createElement("option");
    empty.value="-1";empty.textContent="Empty";
    select.append(empty);
  }
  items.forEach(({name,sky},i)=>{
    const option=document.createElement("option");
    option.value=String(i);
    option.textContent=(i+1)+" · "+name+" · "+sky.tempo+" BPM · "+sky.scale;
    select.append(option);
  });
  select.disabled=!items.length;
  select.value=String(Math.min(items.length-1,Math.max(0,index||0)));
}
function controls(){
  const skies=book.skies.length, sections=book.sections.length;
  const hasSky=skies>0 && selection("skies")>=0;
  const index=selection("sections");
  const hasSection=sections>0 && index>=0;
  for(const id of ["pick","remove-sky"]) $(id).disabled=!hasSky;
  $("capture").disabled=skies>=A.MAX_SKIES;
  $("append").disabled=!hasSky||sections>=A.MAX_SECTIONS;
  $("arrange-option").disabled=!sections;
  for(const id of ["cue","open-section","remove-section"]) $(id).disabled=!hasSection;
  $("earlier").disabled=!hasSection||index<=0;
  $("later").disabled=!hasSection||index>=sections-1;
  $("book-undo").disabled=!past.length;
  $("book-redo").disabled=!future.length;
}
function drawBook(sky,section){
  fill("skies",book.skies,sky);
  fill("sections",book.sections,section);
  controls();
}
function applyBook(next,sky,section,persistChanges=true){
  cancelBookAction("Nightbook changed. Action cancelled.");
  book=next;
  bookRevision++;
  if(!book.sections.length)$("mode").value="sky";
  drawBook(sky,section);
  resetTransport();
  if(persistChanges)saveBook();
}
function changeBook(update,message,sky=selection("skies"),section=selection("sections")){
  try{
    const draft=A.nightbook(book);
    update(draft);
    const next=A.nightbook(draft);
    past.push(book);
    if(past.length>40)past.shift();
    future=[];
    applyBook(next,sky,section);
    announce(message);
  }catch(e){announce(e.message);}
}
function guardSelection(id,buttons){
  for(const button of buttons){
    const action=$(button).onclick;
    $(button).onclick=()=>{
      if(selection(id)<0){controls();announce("Select an entry first.");return;}
      action();
    };
  }
}
function reorder(delta){
  const i=selection("sections");
  changeBook(b=>{
    const [item]=b.sections.splice(i,1);
    b.sections.splice(i+delta,0,item);
  },"Section moved to "+(i+delta+1)+".",selection("skies"),i+delta);
  $("sections").focus();
}
$("skies").onchange=$("sections").onchange=controls;
$("capture").onclick=()=>changeBook(b=>{
  b.skies.push({name:$("sky-name").value,sky:song});
},"Sky added to library.",book.skies.length);
$("append").onclick=()=>changeBook(b=>{
  b.sections.push(b.skies[selection("skies")]);
},"Snapshot added to arrangement.",selection("skies"),book.sections.length);
$("remove-sky").onclick=()=>changeBook(b=>b.skies.splice(selection("skies"),1),"Sky removed. Sections keep their copies.");
$("remove-section").onclick=()=>changeBook(b=>b.sections.splice(selection("sections"),1),"Section removed.");
$("earlier").onclick=()=>reorder(-1);
$("later").onclick=()=>reorder(1);
$("pick").onclick=()=>edit(()=>book.skies[selection("skies")].sky,"Library copy opened.");
$("open-section").onclick=()=>edit(()=>book.sections[selection("sections")].sky,"Section copy opened.");
$("book-undo").onclick=()=>{
  if(!past.length)return;
  future.push(book);applyBook(past.pop(),0,0);announce("Nightbook change undone.");
};
$("book-redo").onclick=()=>{
  if(!future.length)return;
  past.push(book);applyBook(future.pop(),0,0);announce("Nightbook change restored.");
};

const cells=[];let focusCell=0;
const announce=s=>{$("status").textContent=s;};
for(let lane=0;lane<A.LANES;lane++)for(let col=0;col<A.STEPS;col++){
  const b=document.createElement("button");b.className="cell";b.type="button";b.dataset.step=col;b.dataset.lane=lane;
  b.tabIndex=cells.length===0?0:-1;
  b.addEventListener("focus",()=>{cells[focusCell].tabIndex=-1;focusCell=lane*A.STEPS+col;b.tabIndex=0;});
  b.addEventListener("keydown",e=>{const delta={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];if(!delta)return;e.preventDefault();const nextLane=Math.max(0,Math.min(A.LANES-1,lane+delta[0])),nextCol=Math.max(0,Math.min(A.STEPS-1,col+delta[1]));cells[nextLane*A.STEPS+nextCol].focus();});
  b.addEventListener("click",()=>{const s=song.stars.find(s=>s.step===col&&s.lane===lane);if(s){selected=s.id;render();announce("Selected "+s.id);}else edit(()=>{const next=A.add(song,col,lane);selected=next.stars.at(-1).id;return next;},"Star added");});
  $("grid").append(b);cells.push(b);
}
function setSky(next,msg){
  cancelRecovery("The editor changed. Recovery cancelled.");
  revision++;
  song=next;
  if(!song.stars.some(s=>s.id===selected))selected="";
  render();persist();announce(msg);
}
function edit(fn,msg){
  try{
    const next=A.normalize(fn());
    history.push(song);if(history.length>40)history.shift();
    redo=[];
    setSky(next,msg);
  }catch(e){announce(e.message);}
}
function options(el,items,val,placeholder){el.replaceChildren();const o=document.createElement("option");o.value="";o.textContent=placeholder;el.append(o);for(const s of items){const opt=document.createElement("option");opt.value=s.id;opt.textContent=s.id+" · step "+(s.step+1)+" / lane "+(s.lane+1);el.append(opt);}el.value=val;}
function render(){
  $("tempo").value=song.tempo;$("bpm").value=song.tempo+" BPM";$("scale").value=song.scale;
  for(const b of cells){const s=song.stars.find(s=>s.step===+b.dataset.step&&s.lane===+b.dataset.lane);b.textContent="";b.classList.toggle("selected",!!s&&s.id===selected);b.dataset.size=s?s.size:"";b.setAttribute("aria-label","Step "+(+b.dataset.step+1)+", pitch lane "+(+b.dataset.lane+1)+(s?", "+s.id:" , empty"));b.setAttribute("aria-pressed",String(!!s&&s.id===selected));if(s){let sp=document.createElement("span");sp.className="dot";sp.textContent="✦";sp.setAttribute("aria-hidden","true");b.append(sp);}}
  const sel=song.stars.find(s=>s.id===selected);
  options($("selected"),song.stars,selected,"None");const old=$("target").value;options($("target"),song.stars.filter(s=>s.id!==selected),old,"Choose another star");
  if(sel){$("x").value=sel.step+1;$("y").value=sel.lane+1;$("size").value=sel.size;}
  for(const id of ["move","delete","link"])$(id).disabled=!sel;$("undo").disabled=!history.length;$("redo").disabled=!redo.length;
  $("lines").replaceChildren();$("edges").replaceChildren();
  const ns="http://www.w3.org/2000/svg";
  const defs=document.createElementNS(ns,"defs"),marker=document.createElementNS(ns,"marker"),arrow=document.createElementNS(ns,"path");
  for(const [k,v] of Object.entries({id:"arrow",viewBox:"0 0 10 10",refX:"9",refY:"5",markerWidth:"7",markerHeight:"7",orient:"auto-start-reverse"}))marker.setAttribute(k,v);
  arrow.setAttribute("d","M 0 0 L 10 5 L 0 10 z");arrow.setAttribute("fill","#b4a9ea");marker.append(arrow);defs.append(marker);$("lines").append(defs);
  for(const l of song.links){const a=song.stars.find(s=>s.id===l.from),b=song.stars.find(s=>s.id===l.to);
    const dx=(b.step-a.step)*100,dy=(b.lane-a.lane)*100,ratio=24/Math.hypot(dx,dy);
    const line=document.createElementNS(ns,"line");for(const [k,v] of Object.entries({x1:a.step*100+50+dx*ratio,y1:a.lane*100+50+dy*ratio,x2:b.step*100+50-dx*ratio,y2:b.lane*100+50-dy*ratio,stroke:"#b4a9ea","stroke-opacity":".6","stroke-width":"5","stroke-dasharray":"12 10","marker-end":"url(#arrow)"}))line.setAttribute(k,v);$("lines").append(line);
    const li=document.createElement("li");li.textContent=l.from+" → "+l.to;$("edges").append(li);
  }
}
function highlight(index,events=[]){$("position").textContent=String(index+1).padStart(2,"0")+" / 16";for(const b of cells){b.classList.toggle("cursor",+b.dataset.step===index);b.classList.toggle("sounding",events.some(s=>s.step===+b.dataset.step&&s.lane===+b.dataset.lane));}}
async function audio(){if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error("Audio unavailable; you can still compose visually.");ctx=new C();master=ctx.createGain();master.gain.value=Number($("volume").value)/100*.35;master.connect(ctx.destination);}if(ctx.state==="suspended")await ctx.resume();}
function sound(events){if(!ctx||ctx.state!=="running")return;const t=ctx.currentTime;const mix=1/Math.max(1,events.length/5);
  for(const s of events){const o=ctx.createOscillator(),g=ctx.createGain(),duration=s.echo ? .24 : .43; o.type=s.size===3?"triangle":"sine";o.frequency.value=A.frequency(s.midi);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime((s.echo ? .08 : .14)*s.size/3*mix,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(master);voices.add(o);o.onended=()=>{voices.delete(o);o.disconnect();g.disconnect();};o.start(t);o.stop(t+duration+.02);}
}
function arranging(){return $("mode").value==="arrangement" && book.sections.length>0;}
// Keep the same focusable buttons when playback moves between sections.
const beatButtons=[];
let shownSection=null,shownIndex=0;
for(let i=0;i<A.STEPS;i++){
  const button=document.createElement("button");
  button.type="button";
  button.tabIndex=i===0?0:-1;
  button.addEventListener("focus",()=>{
    for(const other of beatButtons)other.tabIndex=other===button?0:-1;
  });
  button.addEventListener("keydown",event=>{
    const target={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:A.STEPS-1}[event.key];
    if(!Number.isInteger(target))return;
    event.preventDefault();
    beatButtons[Math.min(A.STEPS-1,Math.max(0,target))].focus();
  });
  button.addEventListener("click",()=>cueBeat(shownIndex,i));
  $("beats").append(button);
  beatButtons.push(button);
}
function cueBeat(index,beat){
  if(!arranging())return;
  resetTransport(index*A.STEPS+beat);
  announce("Section "+(index+1)+", step "+(beat+1)+" cued. Play or Step to listen.");
}
function navigateSection(delta){
  const length=book.sections.length;
  if(length)cueBeat((shownIndex+length+delta)%length,0);
}
$("prev-bar").onclick=()=>navigateSection(-1);
$("next-bar").onclick=()=>navigateSection(1);
function drawSection(index){
  shownSection=book.sections[index];
  shownIndex=index;
  $("prev-bar").disabled=$("next-bar").disabled=book.sections.length<2;
  beatButtons.forEach((button,i)=>{
    const {events}=A.frame(book.sections,index*A.STEPS+i);
    const labels=[];
    button.replaceChildren();
    for(let lane=0;lane<A.LANES;lane++){
      const sounds=events.filter(e=>e.lane===lane);
      const star=sounds.find(e=>!e.echo);
      const echoes=sounds.length-(star?1:0);
      const mark=document.createElement("span");
      mark.setAttribute("aria-hidden","true");
      if(star){
        const note=document.createElement("i");
        note.className="note";
        note.dataset.size=star.size;
        mark.append(note);
        labels.push("star in lane "+(lane+1));
      }
      if(echoes){
        const diamond=document.createElement("i");
        diamond.className="echo";
        mark.append(diamond);
        if(echoes>1){
          const count=document.createElement("small");
          count.textContent=String(echoes);
          mark.append(count);
        }
        labels.push((echoes===1?"echo":echoes+" echoes")+" in lane "+(lane+1));
      }
      button.append(mark);
    }
    const number=document.createElement("b");
    number.textContent=String(i+1);
    button.append(number);
    button.setAttribute("aria-label","Step "+(i+1)+", section "+(index+1)+", "+(labels.join(", ")||"rest"));
  });
}
function showBeat(index,beat,cued){
  if(shownSection!==book.sections[index] || index!==shownIndex)drawSection(index);
  $("beat-text").textContent=(cued?"Cued":"Played")+" · Step "+(beat+1)+" of "+A.STEPS;
  beatButtons.forEach((button,i)=>{
    const current=i===beat?"step":"false";
    if(button.dataset.current!==current){
      button.dataset.current=current;
      button.setAttribute("aria-current",current);
    }
  });
}

function readout(index,position){
  $("strip").hidden=!arranging();
  $("position").hidden=arranging();
  const text=arranging() ? "Section "+(index+1)+" of "+book.sections.length+" · "+book.sections[index].name+
    " · "+book.sections[index].sky.tempo+" BPM · grid shows editor" : "Editor sky";
  if($("now").textContent!==text)$("now").textContent=text;
  $("progress").max=arranging()?book.sections.length*16:16;
  $("progress").value=position;
}
function resetTransport(start=0){
  stop();step=0;tick=start;
  const index=Math.floor(start/A.STEPS);
  highlight(arranging()?-1:0);
  readout(index,start);
  if(arranging())showBeat(index,start%A.STEPS,true);
}
function pulse(){
  if(arranging()){
    const frame=A.frame(book.sections,tick);
    readout(frame.index,tick+1);
    showBeat(frame.index,frame.step,false);
    sound(frame.events);
    tick=frame.next;
    return frame.tempo;
  }
  const events=A.eventsAt(song,step);
  highlight(step,events);readout(0,step+1);sound(events);
  step=(step+1)%16;
  return song.tempo;
}
function loop(token){
  if(!playing||token!==run||document.hidden)return;
  const tempo=pulse();
  timer=setTimeout(()=>loop(token),30000/tempo);
}
function stop(){
  playing=false;run++;clearTimeout(timer);
  for(const o of voices)try{o.stop();}catch{}
  voices.clear();$("play").textContent="▶ Play";$("play").setAttribute("aria-pressed","false");
}
async function start(once){
  stop();
  if(document.hidden)return;
  const token=run;
  if(!once){
    playing=true;$("play").textContent="Ⅱ Pause";$("play").setAttribute("aria-pressed","true");
  }
  try{await audio();}catch(e){if(token===run)announce(e.message);}
  if(token!==run||document.hidden)return;
  if(once)pulse();else loop(token);
}
$("play").onclick=()=>{if(playing){stop();announce("Paused.");return;}return start(false);};
$("step").onclick=()=>start(true);
$("rewind").onclick=()=>{resetTransport();announce("Rewound.");};
$("mode").onchange=()=>resetTransport();
$("cue").onclick=()=>{
  $("mode").value="arrangement";
  resetTransport(selection("sections")*16);
  $("play").focus();
  announce("Section cued. Play or step to listen.");
};
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){stop();announce("Paused in background.");}
});

$("volume").oninput=()=>{if(master)master.gain.setTargetAtTime(Number($("volume").value)/100*.35,ctx.currentTime,.02);};
$("tempo").onchange=()=>edit(()=>({...song,tempo:+$("tempo").value}),"Tempo changed");
$("tempo").oninput=()=>$("bpm").value=$("tempo").value+" BPM";
$("scale").onchange=()=>edit(()=>({...song,scale:$("scale").value}),"Scale changed");
$("selected").onchange=()=>{selected=$("selected").value;render();};
$("add").onclick=()=>edit(()=>{const next=A.add(song,+$("x").value-1,+$("y").value-1,+$("size").value);selected=next.stars.at(-1).id;return next;},"Star added");
$("move").onclick=()=>edit(()=>A.resize(A.move(song,selected,+$("x").value-1,+$("y").value-1),selected,+$("size").value),"Star updated");
$("delete").onclick=()=>edit(()=>A.remove(song,selected),"Star removed");
$("link").onclick=()=>edit(()=>A.link(song,selected,$("target").value),"Echo link toggled");
$("load").onclick=()=>edit(()=>A.preset($("preset").value),"Preset loaded");
$("blank").onclick=()=>edit(()=>A.empty(),"Blank sky. Undo restores your previous sky.");
$("generate").onclick=()=>{const seed=$("seed").value.trim();if(!seed){announce("Enter a seed word first.");return;}edit(()=>A.seeded(seed),"Seeded sky generated.");};
$("undo").onclick=()=>{if(!history.length)return;redo.push(song);selected="";setSky(history.pop(),"Undone.");};
$("redo").onclick=()=>{if(!redo.length)return;history.push(song);selected="";setSky(redo.pop(),"Redone.");};
function download(value,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$("save").onclick=()=>{download(song,"afterglow-atlas.json");announce("Constellation exported.");};
$("book-export").onclick=()=>{download(book,"nightbook.json");announce("Nightbook exported.");};
$("open").onclick=()=>$("file").click();
$("book-import").onclick=()=>{
  cancelBookAction("Import selection started. Action cancelled.");
  bookRevision++;
  $("book-file").click();
};
function importer(id,isBook){
  const input=$(id);
  input.onchange=async()=>{
    const file=input.files[0];input.value="";
    if(!file)return;
    if(isBook)cancelBookAction("Import started. Action cancelled.");
    else cancelRecovery("Import started. Recovery cancelled.");
    const ticket=isBook?++bookRevision:++revision;
    const importFocus=document.activeElement;
    const pickerFocus=el=>[input,$("book-import"),document.body,document.documentElement].includes(el);
    const current=()=>ticket===(isBook?bookRevision:revision);
    if(file.size>(isBook?A.MAX_BOOK_BYTES:30000)){announce("File too large.");return;}
    try{
      const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if(!current())return;
      if(isBook){
        const next=A.parseBook(text);
        beginBookAction({action:"import",revision:ticket,next},
          "Confirm replacing the whole library and arrangement, or cancel. You can undo this change. Export Nightbook first to keep a backup.");
        // A slow read must not pull focus away from a different control
        // the person has started using while the file was loading.
        if(pickerFocus(importFocus)&&pickerFocus(document.activeElement))$("confirm-book-import").focus();
      }else{
        const next=A.parse(text);
        edit(()=>next,"Constellation imported.");
      }
    }catch(e){if(current())announce(e.message);}
  };
}
guardSelection("sections",["cue","earlier","later","remove-section","open-section"]);
guardSelection("skies",["pick","append","remove-sky"]);
importer("file",false);importer("book-file",true);
drawBook(0,0);storageNotice();readout(0,0);
render();highlight(0);$("play").setAttribute("aria-pressed","false");
})();
