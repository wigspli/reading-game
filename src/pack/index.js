// One place to read and check a pack.

import { parsePack } from './parse.js';
import { validatePack } from './validate.js';

export { parsePack } from './parse.js';
export { validatePack } from './validate.js';
export * from './items.js';

// Read and check a pack. Problems come back sorted by line number.
export function checkPack(text, options = {}) {
  const pack = parsePack(text, options);
  const problems = [...pack.problems, ...validatePack(pack)].sort(
    (a, b) => a.line - b.line || (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1)
  );
  const errors = problems.filter(p => p.level === 'error');
  const warnings = problems.filter(p => p.level === 'warning');
  return { pack, problems, errors, warnings, ok: errors.length === 0 };
}
