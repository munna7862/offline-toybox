import { validateWorld } from '../src/engine/world.js';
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
  const text = JSON.stringify({ format: FORMAT, version: 1, world: validateWorld(world) });
  checkSize(text);
  return text;
}

export function unpack(text) {
  checkSize(text);
  const saved = JSON.parse(text);
  if (saved?.format !== FORMAT || saved.version !== 1 || Object.keys(saved).length !== 3 ||
      !Array.isArray(saved.world?.examples)) throw new Error('Unsupported discovery.');
  return validateWorld(saved.world);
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
