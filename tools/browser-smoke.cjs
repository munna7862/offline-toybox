/* Development smoke only: the game itself has no Playwright dependency. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const levels = require('../levels/levels');
const quirks = require('../src/quirks');
const drafts = require('../src/drafts');
const { solve } = require('./solve');

const entry = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const exactButton = (page, name) => page.getByRole('button', { name, exact: true });
const cardName = (id) => quirks.byId[id].villager;
const bench = (page, laneName, i, value = 'Empty') =>
  exactButton(page, laneName + ', bench ' + (i + 1) + ': ' + value);

async function keyboard(button) {
  await button.focus();
  await button.press('Enter');
}
async function seat(page, id, lane, i, useTouch = false) {
  const down = useTouch ? (b) => b.tap() : keyboard;
  await down(exactButton(page, cardName(id)));
  await down(bench(page, lane, i));
}
async function selectStreet(page, i) {
  await keyboard(page.getByRole('button', { name: new RegExp('^Street ' + (i + 1) + ':') }));
  assert.equal(await page.locator('#street-title').innerText(), levels[i].title);
}
async function expectHeadlines(page, level) {
  assert.deepEqual(await page.locator('#edition .print').allTextContents(), level.branches.map(b => b.target));
  assert.equal(await page.locator('#edition .headline.hit').count(), level.branches.length);
}
async function setup(browser, mobile = false) {
  const ctx = await browser.newContext({
    offline: true,
    reducedMotion: 'reduce',
    ...(mobile ? { viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true } : {}),
  });
  const page = await ctx.newPage();
  const errors = [];
  const network = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => {
    if (/^(https?|wss?):/i.test(req.url())) network.push(req.url());
  });
  await page.goto(entry);
  await page.locator('#street-title').waitFor({ state: 'visible' });
  return { ctx, page, errors, network };
}
function assertLocal(session) {
  assert.deepEqual(session.errors, [], 'no uncaught browser errors');
  assert.deepEqual(session.network, [], 'no network requests while playing');
}
async function draftSmoke(browser) {
  const session = await setup(browser);
  const { page } = session;
  const key = drafts.key(levels[0]);
  const marketKey = drafts.key(levels[1]);
  const stored = (p, k = key) => p.evaluate(k => localStorage.getItem(k), k);
  const click = (p, name) => keyboard(exactButton(p, name));
  const status = p => p.locator('#draft-status').textContent();
  const expectSlot = async (p, first, second = null) => {
    const raw = await stored(p);
    const decoded = drafts.decode(levels[0], raw);
    assert.equal(decoded.kind, 'valid');
    assert.deepEqual(decoded.plan.branches[0], [first, second]);
  };

  await seat(page, 'ilse', 'Main lane', 0);
  assert.equal(await stored(page), null, 'seating never autosaves');
  await click(page, 'Save seating draft');
  await expectSlot(page, 'ilse');
  assert.equal(await page.locator('.street[aria-label$="cleared"]').count(), 0);
  await seat(page, 'bram', 'Main lane', 1);
  await click(page, 'Step');
  assert.equal(await page.locator('#frames li').count(), 1);
  await click(page, 'Get a clue');
  await click(page, 'Resume saved draft');
  await bench(page, 'Main lane', 1).waitFor();
  assert.equal(await page.locator('#frames li').count(), 0);
  assert.equal(await page.locator('#clue').textContent(), '');
  assert.equal(await page.locator('.street[aria-label$="cleared"]').count(), 0);
  await click(page, 'Undo seating');
  await bench(page, 'Main lane', 1, cardName('bram')).waitFor();
  await expectSlot(page, 'ilse');

  await page.reload();
  await bench(page, 'Main lane', 0).waitFor();
  await click(page, 'Resume saved draft');
  await bench(page, 'Main lane', 0, cardName('ilse')).waitFor();
  await selectStreet(page, 1);
  await seat(page, 'pip', 'Main lane', 0);
  await click(page, 'Save seating draft');
  assert.equal(drafts.decode(levels[1], await stored(page, marketKey)).plan.branches[0][0], 'pip');
  await selectStreet(page, 0);
  await bench(page, 'Main lane', 0).waitFor();
  await click(page, 'Resume saved draft');

  // Two tabs: first replacement and a second replacement between the stale
  // tab's confirmation clicks must both preserve the newer saved value.
  const stale = await session.ctx.newPage();
  const staleErrors = [];
  const staleNetwork = [];
  stale.on('pageerror', e => staleErrors.push(e.message));
  stale.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) staleNetwork.push(r.url()); });
  await stale.goto(entry);
  await click(stale, 'Resume saved draft');
  await seat(stale, 'bram', 'Main lane', 1);
  await seat(page, 'bram', 'Main lane', 1);
  await click(page, 'Replace saved draft');
  assert.match(await status(page), /Confirm replacing/);
  await click(page, 'Confirm draft replacement');
  await expectSlot(page, 'ilse', 'bram');
  await click(stale, 'Replace saved draft');
  assert.match(await status(stale), /changed since this tab last checked/);
  await click(stale, 'Replace saved draft');
  assert.match(await status(stale), /Confirm replacing/);
  await click(page, 'Clear benches');
  await seat(page, 'bram', 'Main lane', 0);
  await click(page, 'Replace saved draft');
  await click(page, 'Confirm draft replacement');
  await click(stale, 'Confirm draft replacement');
  assert.match(await status(stale), /changed since this tab last checked/);
  await expectSlot(page, 'bram');
  await click(stale, 'Resume saved draft');
  await bench(stale, 'Main lane', 0, cardName('bram')).waitFor();
  await bench(stale, 'Main lane', 1).waitFor();
  await click(stale, 'Undo seating');
  await bench(stale, 'Main lane', 0, cardName('ilse')).waitFor();
  await bench(stale, 'Main lane', 1, cardName('bram')).waitFor();
  await expectSlot(page, 'bram');

  // A seating edit cancels a pending destructive action.
  await click(stale, 'Replace saved draft');
  await click(stale, 'Clear benches');
  assert.match(await status(stale), /cancelled/);
  assert.equal(await stale.locator('#draft-cancel').isVisible(), false);
  await click(stale, 'Forget saved draft');
  await click(stale, 'Cancel draft action');
  assert.equal(await stale.evaluate(() => document.activeElement.id), 'draft-forget');
  await expectSlot(page, 'bram');

  // Forget is explicit and doesn't erase this or another street's live board,
  // while a stale page cannot silently recreate a removed saved draft.
  await click(page, 'Forget saved draft');
  assert.notEqual(await stored(page), null);
  await click(page, 'Confirm forgetting draft');
  assert.equal(await stored(page), null);
  await bench(page, 'Main lane', 0, cardName('bram')).waitFor();
  assert.notEqual(await stored(page, marketKey), null);
  await click(stale, 'Replace saved draft');
  assert.match(await status(stale), /changed since this tab last checked/);
  assert.equal(await stored(stale), null);
  await stale.close();
  assert.deepEqual(staleErrors, []);
  assert.deepEqual(staleNetwork, []);

  for (const invalid of ['{"version":2,"secret":"private-raw"}', 'x'.repeat(drafts.maxChars + 1)]) {
    await page.evaluate(({key, invalid}) => localStorage.setItem(key, invalid), {key, invalid});
    await page.reload();
    await click(page, 'Resume saved draft');
    assert.match(await status(page), /invalid or incompatible/);
    assert.doesNotMatch(await page.locator('#draft-status').textContent(), /private-raw/);
    await bench(page, 'Main lane', 0).waitFor();
    await seat(page, 'ilse', 'Main lane', 0);
    await click(page, 'Replace saved draft');
    await click(page, 'Cancel draft action');
    assert.equal(await stored(page), invalid);
  }
  await click(page, 'Replace saved draft');
  await click(page, 'Confirm draft replacement');
  await expectSlot(page, 'ilse');

  await page.addInitScript(() => {
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k.startsWith('whisper-lane.draft.')) throw new Error('quota');
      return originalSet.call(this, k, v);
    };
    const originalRemove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (k) {
      if (k.startsWith('whisper-lane.draft.')) throw new Error('blocked');
      return originalRemove.call(this, k);
    };
  });
  await page.reload();
  await seat(page, 'bram', 'Main lane', 0);
  await click(page, 'Replace saved draft');
  await click(page, 'Confirm draft replacement');
  assert.match(await status(page), /Unable to save/);
  await expectSlot(page, 'ilse');
  await click(page, 'Forget saved draft');
  await click(page, 'Confirm forgetting draft');
  assert.match(await status(page), /Unable to forget/);
  await expectSlot(page, 'ilse');
  await bench(page, 'Main lane', 0, cardName('bram')).waitFor();
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new Error('blocked'); }
  }));
  await page.reload();
  await seat(page, 'ilse', 'Main lane', 0);
  await click(page, 'Save seating draft');
  assert.match(await status(page), /storage unavailable/);
  await click(page, 'Resume saved draft');
  await bench(page, 'Main lane', 0, cardName('ilse')).waitFor();
  assertLocal(session);
  await session.ctx.close();
}

async function focusSmoke(browser) {
  const session = await setup(browser, true);
  const { page } = session;
  const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.focusKey);
  const click = name => keyboard(exactButton(page, name));
  // A navigation control stays focused until its own action disables it.
  await click('Step');
  assert.equal(await active(), 'step');
  await click('Next frame');
  assert.equal(await active(), 'previous', 'last frame keeps focus in comic controls');
  await page.keyboard.press('Enter');
  assert.equal(await active(), 'previous', 'previous remains focused at interior frame');
  await page.keyboard.press('Enter');
  assert.equal(await active(), 'next-frame', 'first boundary keeps focus in comic controls');
  await page.keyboard.press('Enter');
  assert.equal(await active(), 'next-frame', 'next remains focused at interior frame');
  await page.keyboard.press('Enter');
  assert.equal(await active(), 'previous');
  assert.equal(await page.locator('#frames li').count(), 2);

  await seat(page, 'ilse', 'Main lane', 0);
  await seat(page, 'bram', 'Main lane', 1);
  await click('Undo seating');
  assert.equal(await active(), 'undo', 'multi-step undo keeps focus');
  await page.keyboard.press('Enter');
  assert.equal(await active(), 'bench-0-0', 'last undo returns to first bench');
  await page.keyboard.press('Tab');
  assert.equal(await active(), 'bench-0-1', 'keyboard can continue through the board');

  await seat(page, 'ilse', 'Main lane', 0);
  await click('Clear benches');
  assert.equal(await active(), 'bench-0-0');
  await seat(page, 'ilse', 'Main lane', 0);
  await click('Grandma Ilse');
  await click('Return selected villager to square');
  assert.equal(await active(), 'card-ilse');
  await bench(page, 'Main lane', 0).waitFor();

  // Programmatic activation of an action must not steal unrelated focus.
  await seat(page, 'ilse', 'Main lane', 0);
  await exactButton(page, 'Grandma Ilse').focus();
  await page.locator('#reset').evaluate(el => el.click());
  assert.equal(await active(), 'card-ilse');

  await click('Save seating draft');
  await click('Replace saved draft');
  await click('Cancel draft action');
  assert.equal(await active(), 'draft-save');
  await click('Forget saved draft');
  await click('Cancel draft action');
  assert.equal(await active(), 'draft-forget');
  assert.equal(await page.locator('#draft-cancel').isVisible(), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assertLocal(session);
  await session.ctx.close();
}

async function main() {
  const executablePath = process.env.WHISPER_CHROMIUM_PATH || undefined;
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const desktop = await setup(browser);
    const { page } = desktop;
    const stale = await desktop.ctx.newPage();
    await stale.goto(entry);
    const hint = page.locator('#clue');
    assert.equal(await hint.textContent(), '');
    await keyboard(exactButton(page, 'Get a clue'));
    assert.doesNotMatch(await hint.textContent(), /Ilse|Bram/);
    await keyboard(exactButton(page, 'Show one seat'));
    assert.match(await hint.textContent(), /Grandma Ilse at Main lane, bench 1/);
    await seat(page, 'bram', 'Main lane', 0);
    assert.equal(await hint.textContent(), '');
    await keyboard(exactButton(page, 'Get a clue'));
    await keyboard(exactButton(page, 'Show one seat'));
    assert.match(await hint.textContent(), /No solution/);
    await seat(page, 'ilse', 'Main lane', 1);
    await keyboard(exactButton(page, 'Send whisper'));
    assert.equal(await page.locator('#edition .print').innerText(), 'A DUCK');
    assert.equal(await page.locator('#edition .headline.miss').count(), 1);
    assert.equal(await page.locator('#frames li').count(), 2);
    assert.match(await page.locator('#frames').innerText(), /Bram found no rhyme/);

    await keyboard(exactButton(page, 'Grandma Ilse'));
    await keyboard(bench(page, 'Main lane', 0, cardName('bram')));
    assert.equal(await page.locator('#edition').isVisible(), false, 'old headline invalidated on seating edit');
    await keyboard(exactButton(page, 'Undo seating'));
    await bench(page, 'Main lane', 0, cardName('bram')).waitFor();
    await keyboard(exactButton(page, 'Clear benches'));
    await seat(page, 'ilse', 'Main lane', 0);
    await seat(page, 'bram', 'Main lane', 1);
    await keyboard(exactButton(page, 'Step'));
    assert.equal(await page.locator('#frames li').count(), 1);
    assert.equal(await page.locator('#edition').isVisible(), false);
    await keyboard(exactButton(page, 'Previous frame'));
    assert.equal(await page.locator('#frames li').count(), 0);
    await keyboard(exactButton(page, 'Next frame'));
    await keyboard(exactButton(page, 'Next frame'));
    await expectHeadlines(page, levels[0]);
    assert.equal(await page.getByRole('button', { name: /Street 1:.*cleared/ }).count(), 1);
    await keyboard(exactButton(page, 'Next street'));
    assert.equal(await page.locator('#street-title').innerText(), levels[1].title);

    for (let i = 1; i < levels.length; i++) {
      const l = levels[i];
      await selectStreet(page, i);
      const winner = solve(l).solutions[0];
      assert(winner, 'the level has a winning plan');
      for (let b = 0; b < winner.shared.length; b++) {
        if (winner.shared[b]) await seat(page, winner.shared[b], 'Shared lane', b);
      }
      for (let k = 0; k < winner.branches.length; k++) {
        for (let b = 0; b < winner.branches[k].length; b++) {
          const id = winner.branches[k][b];
          if (id) await seat(page, id, l.branches.length === 1 ? 'Main lane' : l.branches[k].crier, b);
        }
      }
      await keyboard(exactButton(page, 'Send whisper'));
      await expectHeadlines(page, l);
      await selectStreet(page, i);
      await expectHeadlines(page, l);
    }
    await selectStreet(stale, 6);
    await stale.close();
    await page.reload();
    assert.equal(await page.locator('#street-title').innerText(), levels[6].title);
    assert.equal(await page.locator('.street[aria-label$="cleared"]').count(), 7);
    await page.evaluate(() => localStorage.setItem('whisper-lane.progress.v1', '{'));
    await page.reload();
    assert.equal(await page.locator('#street-title').innerText(), levels[0].title);
    assert.equal(await page.locator('.street[aria-label$="cleared"]').count(), 0);
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
      get() { throw new Error('blocked'); }
    }));
    await page.reload();
    assert.match(await page.locator('#progress').textContent(), /unavailable/);
    // Re-selecting the current street intentionally preserves its solved seating.
    await selectStreet(page, 4);
    await seat(page, 'ilse', 'Shared lane', 0);
    await selectStreet(page, 4);
    await bench(page, 'Shared lane', 0, cardName('ilse')).waitFor();
    await keyboard(exactButton(page, 'Clear benches'));
    assert.equal(await page.locator('#edition').isVisible(), false);
    await seat(page, 'bram', 'Shared lane', 0);
    await seat(page, 'ilse', levels[4].branches[0].crier, 0);
    await seat(page, 'nell', levels[4].branches[0].crier, 1);
    await seat(page, 'bea', levels[4].branches[1].crier, 0);
    await seat(page, 'hal', levels[4].branches[1].crier, 1);
    await keyboard(exactButton(page, 'Send whisper'));
    assert.equal(await page.locator('#edition .headline.hit').count(), 1);
    assert.equal(await page.locator('#edition .headline.miss').count(), 1);
    assert.equal(await page.locator('#edition .headline.miss .print').innerText(), 'A DUKE TOWED THE BOAT');
    assertLocal(desktop);
    await desktop.ctx.close();

    await focusSmoke(browser);
    await draftSmoke(browser);

    const mobile = await setup(browser, true);
    await seat(mobile.page, 'ilse', 'Main lane', 0, true);
    await seat(mobile.page, 'bram', 'Main lane', 1, true);
    await exactButton(mobile.page, 'Save seating draft').tap();
    await exactButton(mobile.page, 'Clear benches').tap();
    await exactButton(mobile.page, 'Resume saved draft').tap();
    await bench(mobile.page, 'Main lane', 0, cardName('ilse')).waitFor();
    await exactButton(mobile.page, 'Send whisper').tap();
    await expectHeadlines(mobile.page, levels[0]);
    const mobileDraft = await mobile.page.evaluate(k => localStorage.getItem(k), drafts.key(levels[0]));
    assert.deepEqual(drafts.decode(levels[0], mobileDraft).plan.branches[0], ['ilse', 'bram']);
    assert.equal(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
      '360 px layout has no horizontal viewport overflow');
    await mobile.page.locator('.street').last().tap();
    await exactButton(mobile.page, 'Get a clue').tap();
    await exactButton(mobile.page, 'Show one seat').tap();
    assert.match(await mobile.page.locator('#clue').textContent(), /Shared lane, bench 1/);
    assert(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assertLocal(mobile);
    await mobile.ctx.close();
    console.log('Whisper Lane file:// smoke: keyboard, touch, all seven street wins, failure comic, stepping, undo, fork, explicit drafts, stale tabs, storage failures, keyboard boundary focus, and zero network requests passed.');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
