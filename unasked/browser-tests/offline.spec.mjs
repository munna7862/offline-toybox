import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { SAMPLES } from '../examples/worlds.js';
import { SLOT, pack } from '../web/discovery.js';
import { analyze, answer, validateWorld } from '../src/engine/index.js';
const source=pathToFileURL(resolve('dist/unasked.html')).href;
const expectedStatus=(d)=>`${d.survivors.count.toLocaleString('en-US')} ${d.complete?'surviving':'retained surviving'} rule-worlds`;
async function prepare({page,context}) {
 const requests=[],errors=[];page.on('request',request=>requests.push(request.url()));page.on('pageerror',error=>errors.push(error.message));
 await context.setOffline(true);await page.goto(source);
 await expect(page.getByRole('heading',{name:'The Moon Garden'})).toBeVisible();
 await expect(page.locator('#question-panel')).toBeVisible();
 return {finish(){expect(requests.filter(url=>!url.startsWith('file:')&&!url.startsWith('blob:')&&!url.startsWith('data:'))).toEqual([]);expect(errors).toEqual([]);}};
}
async function exported(page,id) {
 const waiting=page.waitForEvent('download');await page.locator(id).click();const download=await waiting;return readFile(await download.path(),'utf8');
}

test('offline playable mystery, key answer strictly shrinks candidates and undo restores',async({page,context})=>{
 const check=await prepare({page,context});
 const w=validateWorld(SAMPLES[0].world),initial=analyze(w);await expect(page.locator('#status')).toContainText(expectedStatus(initial));
 expect(initial.question.optimal).toBe(true);
 await expect(page.locator('#world-cards article')).toHaveCount(2);
 for(const prediction of w.outcome.values)await expect(page.locator('#world-cards').getByRole('heading',{name:prediction,exact:true})).toBeVisible();
 const first=page.getByRole('button',{name:`Record ${w.outcome.values[0]} for the question`});await first.focus();await page.keyboard.press('Enter');
 const next=analyze(answer(w,initial.question.row,w.outcome.values[0]));expect(next.survivors.count).toBeLessThan(initial.survivors.count);
 await expect(page.locator('#status')).toContainText(expectedStatus(next));await expect(page.locator('#evidence-count')).toContainText('5 observations stored');
 await page.getByRole('button',{name:'Undo'}).click();await expect(page.locator('#status')).toContainText(expectedStatus(initial));await expect(page.locator('#evidence-count')).toContainText('4 observations stored');
 check.finish();
});

test('two-person reveal stays independent; local exports and validated edits',async({page,context})=>{
 const check=await prepare({page,context});
 await page.getByRole('button',{name:'Play the two-person reveal'}).click();
 await page.locator('#reveal-choices').getByRole('button',{name:'Blooms'}).click();
 await expect(page.locator('#reveal-text')).toContainText('Person 2: choose independently');await expect(page.locator('#reveal-text')).not.toContainText('Blooms');
 await page.locator('#reveal-choices').getByRole('button',{name:'Sleeps'}).click();
 await expect(page.locator('#reveal-text')).toContainText('You chose different worlds');await expect(page.locator('#evidence-count')).toContainText('4 observations stored');
 const world=JSON.parse(await exported(page,'#export-json'));expect(world.title).toBe('The Moon Garden');expect(world.examples).toHaveLength(4);
 expect(await exported(page,'#export-csv')).toContain('Moon,Soil,Seed,What happens?');expect(await exported(page,'#export-md')).toContain('| Moon | Soil | Seed | What happens? |');
 await page.getByRole('button',{name:'Edit / import world'}).click();await page.getByLabel('World JSON').fill('{broken');await page.getByRole('button',{name:'Apply world'}).click();await expect(page.getByRole('alert')).toContainText('not valid JSON');await expect(page.getByRole('heading',{name:'The Moon Garden'})).toBeVisible();
 const edited={...world,title:'<img src="https://example.invalid/x">'};await page.getByLabel('World JSON').fill(JSON.stringify(edited));await page.getByRole('button',{name:'Apply world'}).click();await expect(page.locator('#world-title')).toHaveText(edited.title);expect(await page.locator('#world-title img').count()).toBe(0);
 await page.locator('#world-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from([0xff,0xfe])});await expect(page.getByRole('alert')).toContainText('World file is not valid UTF-8.');
 await page.locator('#world-file').setInputFiles({name:'huge.json',mimeType:'application/json',buffer:Buffer.alloc(262145,65)});await expect(page.getByRole('alert')).toContainText('256 KiB');
 check.finish();
});

test('latest world wins, mobile layout fits and explicit contradictory input is surfaced',async({page,context})=>{
 await page.setViewportSize({width:390,height:844});const check=await prepare({page,context});
 await page.locator('#sample').selectOption('workshop');await page.locator('#sample').selectOption('museum');
 const outcome=analyze(SAMPLES[1].world);await expect(page.locator('#world-title')).toHaveText('The Midnight Museum');await expect(page.locator('#status')).toContainText(expectedStatus(outcome));
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Edit / import world'}).click();const w=structuredClone(SAMPLES[1].world);w.examples.push({...w.examples[0],outcome:w.outcome.values[1]});
 await page.getByLabel('World JSON').fill(JSON.stringify(w));await page.getByRole('button',{name:'Apply world'}).click();await expect(page.getByRole('heading',{name:'Two observations collide'})).toBeVisible();await expect(page.locator('#question-panel')).toBeHidden();await expect(page.locator('#conflicts')).toContainText('Opens and Stays shut');
 check.finish();
});

test('inspect another row and replay only explicitly saved observations offline',async({page,context})=>{
  await page.setViewportSize({width:360,height:740});
  const check=await prepare({page,context});
  await page.locator('#sample').selectOption('ferry');
  await expect(page.locator('#status')).toContainText(expectedStatus(analyze(SAMPLES[3].world)));
  await page.locator('#why-row').focus();
  await expect(page.locator('#why-row')).toHaveValue('1');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#why-row')).toHaveValue('2');
  await expect(page.locator('#why-input')).toContainText('Sound: silent · Ticket ink: blue');
  await expect(page.locator('#traces h3')).toHaveText(['World A → Waits','World B → Boards']);
  await expect(page.locator('#traces')).toContainText('must');
  await expect(page.locator('#traces')).toContainText('Pass');
  await expect(page.locator('#traces')).toContainText('Fail');
  await page.locator('#answer-buttons button').first().click();
  await expect(page.locator('#evidence-count')).toContainText('5 observations');
  expect(JSON.parse(await exported(page,'#export-json')).examples.at(-1).input)
    .toEqual(analyze(SAMPLES[3].world).question.input);
  await page.locator('.discovery summary').press('Enter');
  await page.locator('#save').press('Enter');
  await expect(page.locator('#save-status')).toContainText('Saved locally');
  await page.reload();
  await page.locator('.discovery summary').click();
  await page.locator('#replay').click();
  await expect(page.locator('#saved-step')).toContainText('Step 0 of 5');
  await page.locator('#forward').press('Enter');
  await expect(page.locator('#saved-step')).toContainText('Boards');
  await page.locator('#back').press('Enter');
  await expect(page.locator('#forward')).toBeFocused();
  await expect(page.locator('#world-title')).toHaveText('The Moon Garden');
  page.once('dialog',d=>d.accept());
  await page.locator('#restore').click();
  await expect(page.locator('#world-title')).toHaveText(SAMPLES[3].world.title);
  expect(JSON.parse(await exported(page,'#export-json')).examples).toHaveLength(0);
  await page.locator('#undo').click();
  await expect(page.locator('#world-title')).toHaveText('The Moon Garden');
  await page.locator('#last').press('Enter');
  await expect(page.locator('#back')).toBeFocused();
  page.once('dialog',d=>d.accept());
  await page.locator('#restore').click();
  expect(JSON.parse(await exported(page,'#export-json')).examples).toHaveLength(5);
  await page.locator('#sample').selectOption('post');
  await expect(page.locator('#status')).toContainText(expectedStatus(analyze(SAMPLES[4].world)));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  check.finish();
});

test('invalid and unavailable local slots leave the current world intact', async({page,context})=>{
  const check=await prepare({page,context});
  await page.locator('.discovery summary').click();
  await page.evaluate(()=>localStorage.setItem('unasked.discovery','{'));
  await page.locator('#replay').click();
  await expect(page.locator('#preview')).toBeHidden();
  await expect(page.locator('#save-status')).toContainText('Cannot');
  await page.evaluate(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked');}}));
  await page.locator('#save').click();
  await expect(page.locator('#save-status')).toContainText('Cannot');
  await expect(page.locator('#world-title')).toHaveText('The Moon Garden');
  check.finish();
});

test.describe('touch',()=>{
  test.use({hasTouch:true,viewport:{width:360,height:720}});
  test('save and preview on touch without changing the world',async({page,context})=>{
    const check=await prepare({page,context});
    await page.locator('.discovery summary').tap();
    for(const id of ['save','replay','forward'])await page.locator('#'+id).tap();
    await expect(page.locator('#saved-step')).toContainText('Step 1 of 4');
    await expect(page.locator('#evidence-count')).toContainText('4 observations');
    await page.locator('#save').tap();
    await expect(page.locator('#save')).toHaveText('Confirm replacement');
    await expect(page.locator('#cancel-slot')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.locator('#cancel-slot').tap();
    await expect(page.locator('#cancel-slot')).toBeHidden();
    await expect(page.locator('#saved-step')).toContainText('Step 1 of 4');
    await page.getByRole('button',{name:'Edit example 4',exact:true}).tap();
    await expect(page.locator('#outcome-select')).toHaveValue('Sleeps');
    await page.locator('#reveal-toggle').tap();
    await page.locator('#reveal-choices button').last().tap();
    await expect(page.locator('#reveal-text')).toBeFocused();
    await expect(page.locator('#reveal-text')).not.toContainText('Sleeps');
    check.finish();
  });
});

test('journal previews an inspected case without recording until submit',async({page,context})=>{
  const check=await prepare({page,context});
  const world=SAMPLES[3].world;
  await page.locator('#sample').selectOption('ferry');
  await expect(page.locator('#status')).toContainText(expectedStatus(analyze(world)));
  await page.locator('#why-row').selectOption('2');
  await page.locator('#inspect-journal').press('Enter');
  const row=page.locator('#row-select'),impact=page.locator('#impact');
  await expect(row).toBeFocused();
  await expect(row).toHaveValue('2');
  await expect(impact).toContainText('Row 3');
  for(const label of world.outcome.values){
    const next=analyze(answer(world,2,label));
    await expect(impact).toContainText(label+' → keep '+next.survivors.count+' · rule out '+(8-next.survivors.count));
  }
  await expect(page.locator('#evidence-count')).toContainText('4 observations');
  await row.selectOption('0');
  await expect(impact).toBeHidden();
  await row.selectOption('2');
  await page.locator('#outcome-select').selectOption('Waits');
  await page.locator('#add-answer').click();
  await expect(page.locator('#status')).toContainText(expectedStatus(analyze(answer(world,2,'Waits'))));
  await expect(impact).toBeHidden();
  await page.locator('#undo').click();
  await expect(impact).toContainText('Row 3');
  check.finish();
});

test('journal edit retains the actual label and resolving a conflict requires a choice',async({page,context})=>{
  const check=await prepare({page,context});
  const edit=page.getByRole('button',{name:'Edit example 4',exact:true});
  await edit.press('Enter');
  const picker=page.locator('#outcome-select'), submit=page.locator('#add-answer');
  await expect(picker).toBeFocused();
  await expect(picker).toHaveValue('Sleeps');
  await expect(submit).toHaveAccessibleName('Replace label(s) for row 4');
  await submit.press('Enter');
  await expect(page.locator('#evidence-count')).toContainText('4 observations');
  const w=structuredClone(SAMPLES[0].world);
  w.outcome.values[1]='<img src=x>';
  for(const entry of w.examples)if(entry.outcome==='Sleeps')entry.outcome=w.outcome.values[1];
  w.examples.push({...w.examples[0],outcome:w.outcome.values[1]});
  await page.locator('#edit-toggle').click();
  await page.locator('#world-json').fill(JSON.stringify(w));
  await page.locator('#apply-world').click();
  await expect(page.locator('#terminal-heading')).toHaveText('Two observations collide');
  await expect(picker).toHaveValue('');
  await expect(submit).toBeDisabled();
  await picker.selectOption('<img src=x>');
  await submit.press('Enter');
  await expect(picker).toHaveValue('<img src=x>');
  await expect(page.locator('#evidence-count')).toContainText('4 observations');
  expect(await page.locator('img').count()).toBe(0);
  await page.getByRole('button',{name:'Remove all labels from row 1',exact:true}).press('Enter');
  await expect(page.locator('#row-select')).toBeFocused();
  await expect(submit).toHaveAccessibleName('Record for row 1');
  await expect(page.locator('#evidence-count')).toContainText('3 observations');
  check.finish();
});

test('keyboard handoff lands on a neutral prompt, then the verdict',async({page,context})=>{
  const check=await prepare({page,context});
  const prompt=page.locator('#reveal-text');
  await page.locator('#reveal-toggle').press('Enter');
  await expect(prompt).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(prompt).toBeFocused();
  await expect(prompt).not.toContainText('Blooms');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(prompt).toBeFocused();
  await expect(prompt).toContainText('You chose different worlds');
  await expect(page.locator('#evidence-count')).toContainText('4 observations');
  check.finish();
});

test('portable discovery preserves the slot and needs confirmation to load',async({page,context})=>{
  const check=await prepare({page,context});
  const slot=()=>page.evaluate(()=>localStorage.getItem('unasked.discovery'));
  await page.locator('.discovery summary').click();
  await page.locator('#save').click();
  const initial=await slot();
  await page.locator('#sample').selectOption('post');
  const text=await exported(page,'#export-discovery');
  expect(JSON.parse(text).observations).toHaveLength(5);
  await page.locator('#sample').selectOption('garden');
  const upload=buffer=>page.locator('#discovery-file').setInputFiles({name:'discovery.json',mimeType:'application/json',buffer});
  await upload(Buffer.from(text));
  await expect(page.locator('#saved-title')).toContainText('Imported file · The Cloud Post');
  await page.locator('#last').click();
  for(const invalid of [Buffer.alloc(262145),Buffer.from([255]),Buffer.from('{"version":3}')]){
    await upload(invalid);
    await expect(page.locator('#save-status')).toContainText('Import failed');
    await expect(page.locator('#saved-step')).toContainText('Step 5 of 5');
  }
  page.once('dialog',d=>d.dismiss());
  await page.locator('#restore').click();
  await expect(page.locator('#world-title')).toHaveText('The Moon Garden');
  page.once('dialog',d=>d.accept());
  await page.locator('#restore').press('Enter');
  await expect(page.locator('#world-title')).toHaveText('The Cloud Post');
  expect(await slot()).toBe(initial);
  await page.locator('#undo').click();
  await expect(page.locator('#world-title')).toHaveText('The Moon Garden');
  check.finish();
});

test('a full multilingual journal can travel even when world JSON is too large',async({page,context})=>{
  const check=await prepare({page,context});
  const world=validateWorld({
    title:'<img src=x>',
    variables:[4,4,2,2,2,2].map((n,i)=>({
      id:'f'.repeat(39)+i,values:Array.from({length:n},(_,j)=>'水'.repeat(39)+j)
    })),
    outcome:{label:'Result',values:['雲'.repeat(40),'yes']},settings:{maxLiterals:1}
  });
  const data={format:'unasked-discovery',version:2,world,observations:Array.from({length:256},(_,i)=>[255-i,0])};
  await page.locator('.discovery summary').click();
  await page.locator('#discovery-file').setInputFiles({name:'full.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await expect(page.locator('#saved-title')).toContainText('<img src=x>');
  await expect(page.locator('#saved-title img')).toHaveCount(0);
  await page.locator('#last').click();
  page.once('dialog',d=>d.accept());
  await page.locator('#restore').click();
  await expect(page.locator('#world-size')).toBeVisible();
  await expect(page.locator('#evidence-count')).toContainText('256 observations');
  const text=await exported(page,'#export-discovery');
  expect(Buffer.byteLength(text)).toBeLessThan(262144);
  expect(JSON.parse(text)).toEqual(data);
  await page.locator('#save').click();
  await page.locator('#replay').click();
  await expect(page.locator('#saved-step')).toContainText('Step 0 of 256');
  check.finish();
});


for (const action of ['save', 'forget']) {
  test('local slot changes during ' + action + ' confirmation are not overwritten', async ({page,context})=>{
    const check=await prepare({page,context});
    const other=await context.newPage();
    const otherCheck=await prepare({page:other,context});
    const slot=()=>other.evaluate(key=>localStorage.getItem(key),SLOT);
    const setSlot=value=>other.evaluate(({key,value})=>value===null
      ? localStorage.removeItem(key) : localStorage.setItem(key,value),{key:SLOT,value});
    const control=page.locator('#'+action), cancel=page.locator('#cancel-slot');
    const confirmAction=async ({mutate,accept=true}={})=>{
      const before=await slot();
      await control.press('Enter');
      await expect(control).toHaveText(action==='save'?'Confirm replacement':'Confirm deletion');
      await expect(cancel).toBeVisible();
      expect(await slot()).toBe(before);
      if(mutate) await mutate();
      if(accept) await control.press('Enter');
      else {
        await cancel.press('Enter');
        await expect(control).toBeFocused();
      }
      await expect(cancel).toBeHidden();
    };

    await page.locator('.discovery summary').click();
    await page.locator('#save').click();
    const initial=await slot(), newer=pack(SAMPLES[1].world);
    expect(initial).not.toBe(newer);
    await page.locator('#replay').click();
    await page.locator('#forward').click();
    const previewTitle=await page.locator('#saved-title').innerText();
    const previewStep=await page.locator('#saved-step').innerText();

    await confirmAction({mutate:()=>setSlot(newer)});
    expect(await slot()).toBe(newer);
    await expect(page.locator('#save-status')).toContainText('saved discovery changed');
    await expect(page.locator('#world-title')).toHaveText('The Moon Garden');
    await expect(page.locator('#saved-title')).toHaveText(previewTitle);
    await expect(page.locator('#saved-step')).toHaveText(previewStep);

    await confirmAction({mutate:()=>setSlot(null)});
    expect(await slot()).toBeNull();
    await expect(page.locator('#save-status')).toContainText('saved discovery changed');
    await expect(page.locator('#saved-step')).toHaveText(previewStep);

    if(action==='forget'){
      await control.click();
      await expect(cancel).toBeHidden();
      await expect(control).toHaveText('Delete save');
      expect(await slot()).toBeNull();
      await expect(page.locator('#save-status')).toContainText('No saved discovery');
      await expect(page.locator('#saved-step')).toHaveText(previewStep);
    }

    // An unchanged malformed record is still only replaced/deleted explicitly.
    await setSlot('{');
    await confirmAction({accept:false});
    expect(await slot()).toBe('{');
    await expect(page.locator('#saved-step')).toHaveText(previewStep);
    await confirmAction();
    expect(await slot()).toBe(action==='save' ? initial : null);
    await expect(page.locator('#preview')).toBeHidden();
    await expect(page.locator('#world-title')).toHaveText('The Moon Garden');
    check.finish();otherCheck.finish();
    await other.close();
  });
}


test('a save does not overwrite a slot created between null observation and write',async({page,context})=>{
  const check=await prepare({page,context});
  await page.locator('.discovery summary').click();
  const newer=pack(SAMPLES[1].world);
  // Deterministically interleave another writer immediately after the first
  // missing-slot read (the no-modal path has no event-loop suspension).
  await page.evaluate(({key,newer})=>{
    const get=Storage.prototype.getItem;
    Storage.prototype.getItem=function(name){
      const result=get.call(this,name);
      if(name===key&&result===null){
        this.setItem(key,newer);
        Storage.prototype.getItem=get;
      }
      return result;
    };
  },{key:SLOT,newer});
  await page.locator('#save').press('Enter');
  expect(await page.evaluate(key=>localStorage.getItem(key),SLOT)).toBe(newer);
  await expect(page.locator('#save-status')).toContainText('saved discovery changed');
  await expect(page.locator('#cancel-slot')).toBeHidden();
  await expect(page.locator('#world-title')).toHaveText('The Moon Garden');
  check.finish();
});

test('changing the active world cancels a pending replacement; blocked confirmation is harmless',async({page,context})=>{
  const check=await prepare({page,context});
  await page.locator('.discovery summary').click();
  await page.locator('#save').click();
  const initial=await page.evaluate(key=>localStorage.getItem(key),SLOT);
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('Confirm replacement');
  await page.locator('#sample').selectOption('museum');
  await expect(page.locator('#cancel-slot')).toBeHidden();
  await expect(page.locator('#save')).toHaveText('Save discovery');
  await expect(page.locator('#save-status')).toContainText('Pending save action cancelled');
  expect(await page.evaluate(key=>localStorage.getItem(key),SLOT)).toBe(initial);
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('Confirm replacement');
  await page.evaluate(key=>{
    const get=Storage.prototype.getItem;
    // Storage becomes inaccessible after the first click.
    Storage.prototype.getItem=function(name){
      if(name===key) throw Error('blocked');
      return get.call(this,name);
    };
    window.restoreStorageGetter=()=>{Storage.prototype.getItem=get;};
  },SLOT);
  await page.locator('#save').click();
  await expect(page.locator('#cancel-slot')).toBeHidden();
  await expect(page.locator('#save-status')).toContainText('Cannot access');
  await page.evaluate(()=>window.restoreStorageGetter());
  expect(await page.evaluate(key=>localStorage.getItem(key),SLOT)).toBe(initial);
  await expect(page.locator('#world-title')).toHaveText('The Midnight Museum');
  check.finish();
});
