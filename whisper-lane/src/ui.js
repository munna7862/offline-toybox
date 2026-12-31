/* Whisper Lane's offline, classic-script interface. */
(function () {
  'use strict';
  const E = globalThis.WhisperEngine;
  const Q = globalThis.WhisperQuirks;
  const levels = globalThis.WhisperLevels;
  const drafts = globalThis.WhisperDrafts;
  const $ = (id) => document.getElementById(id);
  if (!E || !Q || !drafts || !Array.isArray(levels) || !levels.length) {
    $('intro').textContent = 'The village files are missing. Keep index.html, styles.css, src, and levels together, then reopen index.html.';
    for (const id of ['run', 'step', 'undo', 'reset', 'return', 'draft-save', 'draft-resume', 'draft-forget', 'draft-cancel']) $(id).disabled = true;
    return;
  }

  let levelIndex = 0;
  let plan = E.emptyPlan(levels[0]);
  let selected = null;
  let history = [];
  let result = null;
  let visibleFrames = 0;
  const cleared = new Set();

  // Keep drafts independent of the badge/last-street record. A snapshot of
  // the observed value protects against ordinary stale tabs; localStorage has
  // no atomic compare-and-set, so simultaneous writes remain best effort.
  let draftObserved;
  let draftKind = 'unavailable';
  let draftPending = null;

  function draftMessage(message) {
    $('draft-status').textContent = message;
  }
  function draftDescription(kind) {
    if (kind === 'valid') return 'A seating draft is saved for this street.';
    if (kind === 'invalid') return 'The saved draft is invalid or incompatible. Resume is not available; replace or forget it explicitly.';
    if (kind === 'missing') return 'No saved draft for this street.';
    return 'Draft storage unavailable. Your current seating is unchanged.';
  }
  function updateDraftControls() {
    $('draft-save').textContent = draftPending === 'save' ? 'Confirm draft replacement' :
      draftKind === 'valid' || draftKind === 'invalid' ? 'Replace saved draft' : 'Save seating draft';
    $('draft-forget').textContent = draftPending === 'forget' ? 'Confirm forgetting draft' : 'Forget saved draft';
    $('draft-cancel').hidden = !draftPending;
  }
  function readDraft() {
    try {
      const raw = localStorage.getItem(drafts.key(current()));
      return { raw, ...drafts.decode(current(), raw) };
    } catch {
      return { raw: undefined, kind: 'unavailable' };
    }
  }
  function observeDraft(state) {
    draftObserved = state.raw;
    draftKind = state.kind;
    draftPending = null;
    updateDraftControls();
  }
  function openDraft() {
    observeDraft(readDraft());
    draftMessage(draftDescription(draftKind));
  }
  function cancelDraft(message) {
    if (!draftPending) return;
    const oldAction = draftPending;
    draftPending = null;
    const focused = actionFocus('draft-cancel');
    updateDraftControls();
    recoverActionFocus(focused, $(oldAction === 'save' ? 'draft-save' : 'draft-forget'), $('draft-title'));
    draftMessage(message || 'Draft action cancelled. ' + draftDescription(draftKind));
  }
  function changeDraft(action) {
    const state = readDraft();
    if (state.kind === 'unavailable') {
      observeDraft(state);
      draftMessage(draftDescription(state.kind));
      return;
    }
    if (state.raw !== draftObserved) {
      // Never silently replace a draft that changed since this tab read it.
      observeDraft(state);
      draftMessage('The saved draft changed since this tab last checked. Nothing was changed. ' +
        draftDescription(state.kind) + ' Resume the latest draft or choose your draft action again.');
      return;
    }
    if (action === 'forget' && state.kind === 'missing') {
      observeDraft(state);
      draftMessage('No saved draft to forget.');
      return;
    }
    // A stored draft (including an invalid record) requires confirmation for
    // either destructive action. Recheck the raw value on the second click.
    if (state.kind !== 'missing' && draftPending !== action) {
      draftPending = action;
      updateDraftControls();
      draftMessage(action === 'save'
        ? 'Confirm replacing the saved draft with the current benches, or cancel. The old draft will be overwritten.'
        : 'Confirm forgetting the saved draft, or cancel. Your current benches will not change.');
      return;
    }
    try {
      const key = drafts.key(current());
      if (action === 'save') {
        const raw = drafts.encode(current(), plan);
        localStorage.setItem(key, raw);
        observeDraft({ raw, kind: 'valid' });
        draftMessage('Seating draft saved in this browser.');
      } else {
        localStorage.removeItem(key);
        observeDraft({ raw: null, kind: 'missing' });
        draftMessage('Seating draft forgotten. Your current benches are unchanged.');
      }
    } catch {
      // In-memory plan and old draft remain available when writing fails.
      draftPending = null;
      updateDraftControls();
      draftMessage('Unable to ' + (action === 'save' ? 'save' : 'forget') + ' this draft. Your current benches are unchanged.');
    }
  }
  $('draft-save').addEventListener('click', () => changeDraft('save'));
  $('draft-forget').addEventListener('click', () => changeDraft('forget'));
  $('draft-cancel').addEventListener('click', () => cancelDraft());
  $('draft-resume').addEventListener('click', () => {
    const state = readDraft();
    observeDraft(state);
    if (state.kind !== 'valid') {
      draftMessage(draftDescription(state.kind));
      return;
    }
    remember();
    plan = state.plan;
    selected = null;
    clearComic();
    render();
    draftMessage('Saved seating resumed. Undo seating restores the previous benches.');
    announce('Saved seating resumed. Undo seating restores your previous benches.');
  });

  const storageKey = 'whisper-lane.progress.v1';
  function readProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved?.cleared)) {
        for (const level of levels) if (saved.cleared.includes(level.id)) cleared.add(level.id);
        return Math.max(0, levels.findIndex(level => level.id === saved.last));
      }
    } catch { /* Bad data or unavailable storage. Start fresh. */ }
    return 0;
  }

  function save() {
    readProgress(); // Keep badges another tab has already written.
    const message = cleared.size + ' of ' + levels.length + ' streets cleared. ';
    try {
      localStorage.setItem(storageKey, JSON.stringify({ last: current().id, cleared: [...cleared] }));
      $('progress').textContent = message + 'Badges and last street saved in this browser.';
    } catch {
      $('progress').textContent = message + 'Storage unavailable. Badges last this session.';
    }
  }

  const hints = globalThis.WhisperHints;
  $('hint').hidden = !hints;
  $('hint').addEventListener('click', () => {
    if (showingSeat) return hideHint();
    if (!$('clue').textContent) {
      $('clue').textContent = hints.clue(current().id);
      $('hint').textContent = 'Show one seat';
      return;
    }
    const lanes = [plan.shared, ...plan.branches];
    const hint = hints.suggest(current().id, lanes.flat());
    let text;
    if (hint.kind === 'conflict') text = 'No solution keeps every seated villager here. Try Undo or move someone.';
    else if (hint.kind === 'ready') text = 'Ready to send. Try the whisper!';
    else {
      let bench = hint.index;
      let i = 0;
      while (bench >= lanes[i].length) bench -= lanes[i++].length;
      text = (hint.kind === 'required' ? 'Needed with this seating: ' : 'One option: ') +
        Q.byId[hint.card].villager + ' at ' + seatName(i === 0 ? 'shared' : i - 1, bench) + '.';
    }
    $('clue').textContent = text;
    $('hint').textContent = 'Hide hint';
    showingSeat = true;
  });
  let showingSeat = false;
  function hideHint() {
    showingSeat = false;
    $('hint').textContent = 'Get a clue';
    $('clue').textContent = '';
  }

  function element(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function button(cls, key, onClick) {
    const el = element('button', cls);
    el.type = 'button';
    el.dataset.focusKey = key;
    el.addEventListener('click', onClick);
    return el;
  }
  function announce(message) {
    $('status').textContent = message;
  }
  function current() {
    return levels[levelIndex];
  }
  function clonePlan(p) {
    return { shared: p.shared.slice(), branches: p.branches.map((lane) => lane.slice()) };
  }
  function laneName(lane) {
    if (lane === 'shared') return 'Shared lane';
    return current().branches.length === 1 ? 'Main lane' : current().branches[lane].crier;
  }
  function seatName(lane, bench) {
    return laneName(lane) + ', bench ' + (bench + 1);
  }
  function seats(p, lane) {
    return lane === 'shared' ? p.shared : p.branches[lane];
  }
  function where(p, id) {
    let i = p.shared.indexOf(id);
    if (i >= 0) return { lane: 'shared', bench: i };
    for (let lane = 0; lane < p.branches.length; lane++) {
      i = p.branches[lane].indexOf(id);
      if (i >= 0) return { lane, bench: i };
    }
    return null;
  }
  function remember() {
    history.push(clonePlan(plan));
    if (history.length > 100) history.shift();
  }
  function clearComic() {
    cancelDraft('Seating changed. Draft action cancelled.');
    hideHint();
    result = null;
    visibleFrames = 0;
  }
  function select(id) {
    selected = id === selected ? null : id;
    renderYard();
    announce(selected ? Q.byId[selected].villager + ' selected. Choose a bench.' : 'Villager deselected.');
  }
  function chooseBench(lane, bench) {
    const occupied = seats(plan, lane)[bench];
    if (!selected) {
      if (occupied) select(occupied);
      else announce('Choose a villager in the village square, then choose this bench.');
      return;
    }
    if (selected === occupied) {
      select(occupied);
      return;
    }
    const origin = where(plan, selected);
    remember();
    if (origin) seats(plan, origin.lane)[origin.bench] = occupied;
    seats(plan, lane)[bench] = selected;
    const name = Q.byId[selected].villager;
    selected = null;
    clearComic();
    render();
    announce(name + ' seated at ' + seatName(lane, bench) +
      (occupied ? (origin ? '. Villagers swapped.' : '. Previous villager returned to the square.') : '.'));
  }
  function restoreFocus(key) {
    if (!key) return;
    const item = Array.from(document.querySelectorAll('[data-focus-key]')).find((el) => el.dataset.focusKey === key);
    if (item && !item.disabled && document.activeElement !== item) item.focus({ preventScroll: true });
  }
  // A focused button can disable or hide itself during the action. Capture
  // ownership before DOM changes, and recover only that lost focus. Do not
  // redirect another focused control (including a programmatic click).
  function actionFocus(id) {
    const control = $(id);
    return document.activeElement === control ? control : null;
  }
  function available(el) {
    return el && el.isConnected && !el.disabled && !el.closest('[hidden]');
  }
  function recoverActionFocus(control, preferred, heading) {
    if (!control || available(control)) return;
    const active = document.activeElement;
    if (active !== control && active !== document.body && active !== document.documentElement) return;
    if (available(preferred)) preferred.focus();
    else if (available(heading)) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }
  function firstBench() {
    return $('lanes').querySelector('button.bench');
  }
  function renderStreets() {
    const key = document.activeElement?.dataset.focusKey;
    const entries = levels.map((level, i) => {
      const li = element('li');
      const b = button('street', 'street-' + i, () => { if (i !== levelIndex) loadStreet(i, true); });
      const done = cleared.has(level.id);
      b.textContent = String(i + 1).padStart(2, '0') + ' · ' + level.title + (done ? ' ✓' : '');
      b.setAttribute('aria-label', 'Street ' + (i + 1) + ': ' + level.title + (done ? ', cleared' : ''));
      if (i === levelIndex) b.setAttribute('aria-current', 'step');
      li.append(b);
      return li;
    });
    $('streets').replaceChildren(...entries);
    restoreFocus(key);
  }
  function renderYard() {
    const key = document.activeElement?.dataset.focusKey;
    const level = current();
    const lanes = [];
    if (plan.shared.length) lanes.push('shared');
    level.branches.forEach((_, i) => lanes.push(i));
    $('lanes').replaceChildren(...lanes.map((lane) => {
      const group = element('section', 'lane' + (lane === 'shared' ? ' shared' : ''));
      const title = element('h3', null, lane === 'shared' ? 'Before the fork' : laneName(lane));
      title.id = 'lane-' + lane;
      group.setAttribute('aria-labelledby', title.id);
      const caption = element('p', 'target', lane === 'shared' ? 'Both criers hear this version.' : 'Wanted headline: ');
      if (lane !== 'shared') caption.append(element('strong', null, level.branches[lane].target));
      const row = element('div', 'benches');
      seats(plan, lane).forEach((id, bench) => {
        const b = button('bench', 'bench-' + lane + '-' + bench, () => chooseBench(lane, bench));
        const name = id ? Q.byId[id].villager : 'Empty';
        b.setAttribute('aria-label', seatName(lane, bench) + ': ' + name);
        b.setAttribute('aria-pressed', String(Boolean(id && id === selected)));
        b.append(element('span', null, 'Bench ' + (bench + 1)), element('span', null, name));
        row.append(b);
      });
      group.append(title, caption, row);
      return group;
    }));
    $('cards').replaceChildren(...level.cards.map((id) => {
      const q = Q.byId[id];
      const pos = where(plan, id);
      const b = button('card', 'card-' + id, () => select(id));
      const name = element('span', 'card-name');
      const seal = element('span', 'seal', q.villager[0]);
      seal.setAttribute('aria-hidden', 'true');
      name.append(seal, document.createTextNode(q.villager));
      const description = element('span', 'card-rule', q.card);
      description.id = 'rule-' + id;
      b.setAttribute('aria-label', q.villager);
      b.setAttribute('aria-describedby', description.id + ' seated-' + id);
      b.setAttribute('aria-pressed', String(selected === id));
      const location = element('span', 'card-seat', pos ? seatName(pos.lane, pos.bench) : 'In the square');
      location.id = 'seated-' + id;
      b.append(name, description, location);
      return b;
    }));
    $('bench-hint').textContent = selected
      ? Q.byId[selected].villager + ' selected. Choose a bench.'
      : 'Choose a villager from the square, then choose a bench.';
    $('return').disabled = !(selected && where(plan, selected));
    $('undo').disabled = history.length === 0;
    $('reset').disabled = !plan.shared.some(Boolean) && !plan.branches.some((lane) => lane.some(Boolean));
    restoreFocus(key);
  }
  function renderComic() {
    const final = result && result.ok && visibleFrames === result.steps.length;
    const frames = result && result.ok ? result.steps.slice(0, visibleFrames) : [];
    $('comic-intro').textContent = !result
      ? 'Send a whisper to see who said what. Wrong headlines make good comics too.'
      : !result.ok ? result.errors.map((e) => e.message).join(' ')
      : final ? (result.won ? 'Special edition! Every headline matches.' : 'A different edition! Read the trail, then try another seating.')
      : 'Frame ' + visibleFrames + ' of ' + result.steps.length + '.';
    $('frames').replaceChildren(...frames.map((f, i) => {
      const card = element('li', 'frame' + (i === frames.length - 1 ? ' active' : ''));
      card.append(element('span', 'kicker', String(i + 1).padStart(2, '0') + ' · ' + seatName(f.lane, f.bench)),
        element('h3', null, f.villager || 'An empty bench'),
        element('p', 'before', 'Heard: ' + E.text(f.before)));
      const bubble = element('p', 'bubble');
      bubble.append(document.createTextNode('Said: '));
      f.after.forEach((word, k) => {
        if (k) bubble.append(document.createTextNode(' '));
        bubble.append(f.changed.includes(k) ? element('mark', null, word) : document.createTextNode(word));
      });
      card.append(bubble, element('p', 'hint', f.note));
      return card;
    }));
    $('edition').hidden = !final;
    $('edition').replaceChildren(...(final ? result.headlines.map((words, i) => {
      const hit = result.solved[i];
      const sheet = element('article', 'headline ' + (hit ? 'hit' : 'miss'));
      sheet.append(element('span', 'kicker', hit ? 'Exact match' : 'Not quite the headline'),
        element('h3', null, current().branches[i].crier),
        element('p', 'print', E.text(words)),
        element('p', 'hint', 'Wanted: ' + current().branches[i].target));
      return sheet;
    }) : []));
    $('comic-nav').hidden = !(result && result.ok);
    $('previous').disabled = visibleFrames === 0;
    $('next-frame').disabled = !result || visibleFrames >= result.steps.length;
    $('next-street').hidden = !(final && result.won && levelIndex < levels.length - 1);
  }
  function render() {
    renderStreets();
    renderYard();
    renderComic();
  }
  function loadStreet(i, focusHeading) {
    levelIndex = i;
    save();
    plan = E.emptyPlan(current());
    selected = null;
    history = [];
    clearComic();
    openDraft();
    $('chapter').textContent = 'Street ' + (i + 1) + ' of ' + levels.length;
    $('street-title').textContent = current().title;
    $('intro').textContent = current().intro;
    $('first-whisper').textContent = current().start;
    render();
    if (focusHeading) {
      $('street-title').tabIndex = -1;
      $('street-title').focus();
      announce('Street ' + (i + 1) + ' opened.');
    }
  }
  function reveal(n) {
    if (!result) return;
    visibleFrames = Math.min(result.steps.length, Math.max(0, n));
    if (result.won && visibleFrames === result.steps.length) {
      cleared.add(current().id);
      save();
      renderStreets();
    }
    renderComic();
    if (!result.ok) announce('Invalid seating. ' + result.errors.map((e) => e.message).join(' '));
    else if (visibleFrames === result.steps.length) {
      const headlines = result.headlines.map((tokens, i) =>
        current().branches[i].crier + ': ' + E.text(tokens) + (result.solved[i] ? ', match' : ', not a match'));
      announce((result.won ? 'Street cleared. ' : 'Headline mismatch. ') + headlines.join('. '));
    } else if (visibleFrames > 0) {
      const f = result.steps[visibleFrames - 1];
      announce('Frame ' + visibleFrames + ': ' + (f.villager || 'Empty bench') + ' said ' + E.text(f.after) + '.');
    } else announce('Before the first bench: ' + current().start + '.');
  }

  $('run').addEventListener('click', () => {
    result = E.run(current(), plan);
    reveal(result.steps.length);
    $('comic-title').tabIndex = -1;
    $('comic-title').focus();
  });
  $('step').addEventListener('click', () => {
    if (!result) result = E.run(current(), plan);
    reveal(visibleFrames + 1);
  });
  function moveFrame(id, delta, other) {
    const focused = actionFocus(id);
    reveal(visibleFrames + delta);
    recoverActionFocus(focused, $(other), $('comic-title'));
  }
  $('previous').addEventListener('click', () => moveFrame('previous', -1, 'next-frame'));
  $('next-frame').addEventListener('click', () => moveFrame('next-frame', 1, 'previous'));
  $('next-street').addEventListener('click', () => loadStreet(levelIndex + 1, true));
  $('undo').addEventListener('click', () => {
    if (!history.length) return;
    const focused = actionFocus('undo');
    plan = history.pop();
    selected = null;
    clearComic();
    render();
    recoverActionFocus(focused, firstBench(), $('bench-title'));
    announce('Last seating change undone.');
  });
  $('reset').addEventListener('click', () => {
    const focused = actionFocus('reset');
    remember();
    plan = E.emptyPlan(current());
    selected = null;
    clearComic();
    render();
    recoverActionFocus(focused, firstBench(), $('bench-title'));
    announce('Benches cleared.');
  });
  $('return').addEventListener('click', () => {
    const pos = selected && where(plan, selected);
    if (!pos) return;
    const focused = actionFocus('return');
    const returned = selected;
    remember();
    seats(plan, pos.lane)[pos.bench] = null;
    const name = Q.byId[selected].villager;
    selected = null;
    clearComic();
    render();
    const card = Array.from($('cards').children).find(el => el.dataset.focusKey === 'card-' + returned);
    recoverActionFocus(focused, card, $('cards-title'));
    announce(name + ' returned to the square.');
  });
  loadStreet(readProgress(), false);
})();
