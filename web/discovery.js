import { LIMITS, validateWorld, rowInput, rowIndex } from '../src/engine/world.js';
import { MAX_IMPORT_BYTES } from './session.js';

export const SLOT = 'unasked.discovery';
const FORMAT = 'unasked-discovery';

function checkSize(text) {
  if (typeof text !== 'string' || text.length > MAX_IMPORT_BYTES ||
      new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) {
    throw new Error('A saved discovery must fit in 256 KiB.');
  }
}

export function pack(world) {
  const normalized = validateWorld(world);
  // Keep the full input domain once. Row ordinals use this embedded order.
  // Duplicates and conflicts are meaningful for replay and must not collapse.
  const observations = normalized.examples.map(({input, outcome}) =>
    [rowIndex(normalized, input), normalized.outcome.values.indexOf(outcome)]);
  const text = JSON.stringify({
    format: FORMAT, version: 2, world: { ...normalized, examples: [] }, observations,
  });
  checkSize(text);
  return text;
}

export function unpack(text) {
  checkSize(text);
  const saved = JSON.parse(text);
  if (saved?.format !== FORMAT ||
      !Array.isArray(saved.world?.examples)) throw new Error('Unsupported discovery.');
  const world = validateWorld(saved.world);
  const keys = Object.keys(saved);
  if (saved.version === 1 && keys.length === 3) return world;
  if (saved.version !== 2 || keys.length !== 4 || world.examples.length ||
      !Array.isArray(saved.observations) || saved.observations.length > LIMITS.maxExamples) {
    throw new Error('Invalid discovery or unsupported version.');
  }
  const examples = saved.observations.map(pair => {
    if (!Array.isArray(pair) || pair.length !== 2 || (pair[1] !== 0 && pair[1] !== 1)) {
      throw new Error('Invalid discovery observation.');
    }
    return {input: rowInput(world, pair[0]), outcome: world.outcome.values[pair[1]]};
  });
  return validateWorld({...world, examples});
}

export function prefix(world, count) {
  if (!Number.isInteger(count) || count < 0 || count > world.examples.length) {
    throw new Error('Unknown replay step.');
  }
  return validateWorld({ ...world, examples: world.examples.slice(0, count) });
}

// Evaluate the engine's public trees. The first outcome is the true branch.
export function trace(tree, input, variables) {
  const { op } = tree;
  if (op === 'const') return { pass: tree.value, reason: tree.value ? 'Always' : 'Never' };
  if (op === 'eq' || op === 'ne') {
    const actual = input[tree.var];
    const label = variables.find(v => v.id === tree.var).label;
    const pass = op === 'eq' ? actual === tree.value : actual !== tree.value;
    const test = op === 'eq' ? 'must equal' : 'must differ from';
    return { pass, reason: label + ' is ' + JSON.stringify(actual) + ', ' + test + ' ' + JSON.stringify(tree.value) };
  }
  if (op !== 'and' && op !== 'or') throw new Error('Unknown rule.');
  const parts = tree.args.map(t => trace(t, input, variables));
  const pass = op === 'and' ? parts.every(p => p.pass) : parts.some(p => p.pass);
  return { pass, reason: op === 'and' ? 'AND needs every check' : 'OR needs at least one check', parts };
}
