/* Shared benches first, then each crier in order. Tests compare this small
 * index with exhaustive search so playing never needs to run the solver. */
(function (root) {
  'use strict';
  const entries = {
    'duck-truck': ['Which word could rhyme with the final word?', ['ilse bram']],
    market: ['Two cards can change STOLE. Which change would prevent the other?', [
      'bram pip ilse', 'pip ilse bram', 'pip bram ilse'
    ]],
    ferry: ['Which word needs to reach the end before it can rhyme?', [
      'juno ilse bram', 'ilse juno bram'
    ]],
    'tea-garden': ['Track the last word before and after the swap. When is there room for AGAIN?', [
      'bram juno wren nell', 'bram juno nell wren', 'bram wren juno nell', 'wren bram juno nell'
    ]],
    'two-headlines': ['Compare the two headlines. Which animal appears in both?', [
      'ilse bram nell hal bea', 'ilse bram nell bea hal'
    ]],
    harbour: ['Work backwards from NETTED. What verb does the ferryman need to hear?', [
      'pip hal ilse bram juno mo'
    ]],
    crown: ['Count from the front. Which word is second before and after the date disappears?', [
      'mo juno ilse bram pip hal'
    ]]
  };

  function suggest(id, seats) {
    const wins = entries[id][1].map(s => s.split(' ')).filter(row =>
      seats.every((card, i) => card === null || row[i] === card));
    if (!wins.length) return { kind: 'conflict' };
    const first = seats.indexOf(null);
    if (first < 0) return { kind: 'ready' };
    const forced = seats.findIndex((card, i) =>
      card === null && wins.every(row => row[i] === wins[0][i]));
    const index = forced < 0 ? first : forced;
    return { kind: forced < 0 ? 'possible' : 'required', index, card: wins[0][index] };
  }

  if (typeof module === 'object' && module.exports) module.exports = { entries, suggest };
  else root.WhisperHints = { clue: id => entries[id][0], suggest };
})(globalThis);
