/* Whisper Lane's bounded, explicit seating draft format (classic script / Node). */
(function (root) {
  'use strict';
  const engine = typeof module === 'object' && module.exports ? require('./engine') : root.WhisperEngine;
  const maxChars = 4096;
  const key = level => 'whisper-lane.draft.v1.' + level.id;

  function exactKeys(value, keys) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).length === keys.length &&
      keys.every(k => Object.prototype.hasOwnProperty.call(value, k));
  }

  function validPlan(level, plan) {
    if (!exactKeys(plan, ['shared', 'branches'])) return false;
    function laneValid(lane, size) {
      if (!Array.isArray(lane) || lane.length !== size) return false;
      for (let i = 0; i < lane.length; i++) {
        if (!Object.prototype.hasOwnProperty.call(lane, i)) return false;
        const id = lane[i];
        if (id !== null && (typeof id !== 'string' || !level.cards.includes(id))) return false;
      }
      return true;
    }
    if (!laneValid(plan.shared, level.shared || 0) ||
        !Array.isArray(plan.branches) || plan.branches.length !== level.branches.length) return false;
    for (let i = 0; i < level.branches.length; i++) {
      if (!laneValid(plan.branches[i], level.branches[i].benches)) return false;
    }
    return engine.validatePlan(level, plan).ok;
  }

  function copyPlan(plan) {
    return { shared: plan.shared.slice(), branches: plan.branches.map(lane => lane.slice()) };
  }

  function encode(level, plan) {
    if (!validPlan(level, plan)) throw new Error('Invalid seating draft.');
    const raw = JSON.stringify({ version: 1, street: level.id, plan: copyPlan(plan) });
    if (raw.length > maxChars) throw new Error('Seating draft is too large.');
    return raw;
  }

  function decode(level, raw) {
    if (raw === null) return { kind: 'missing' };
    if (typeof raw !== 'string' || raw.length > maxChars) return { kind: 'invalid' };
    try {
      const data = JSON.parse(raw);
      if (!exactKeys(data, ['version', 'street', 'plan']) ||
          data.version !== 1 || data.street !== level.id || !validPlan(level, data.plan)) {
        return { kind: 'invalid' };
      }
      return { kind: 'valid', plan: copyPlan(data.plan) };
    } catch {
      return { kind: 'invalid' };
    }
  }

  const drafts = Object.freeze({ key, encode, decode, maxChars });
  if (typeof module === 'object' && module.exports) module.exports = drafts;
  else root.WhisperDrafts = drafts;
})(typeof globalThis !== 'undefined' ? globalThis : this);
