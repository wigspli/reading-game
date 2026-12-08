import { checkPack } from '../src/pack/index.js';

// Build a small pack from lines of text. Line 1 of the result is line 1 here.
export function pack(text) {
  return checkPack(text.replace(/^\n/, ''));
}

export const HEADER = `# Pack
course: SS6
id: test-pack
title: Test Pack
`;

export const PASSAGE = `## Passage p1: Test
1. The river flooded every spring.
2. Farmers planted rice in the wet soil.
3. The rice grew tall by summer.
4. Families shared the harvest in the fall.
5. Some rice was saved for winter.
`;

export function messages(result, level) {
  return result.problems.filter(p => !level || p.level === level).map(p => `Line ${p.line}: ${p.message}`);
}

export function has(result, level, pattern) {
  return result.problems.some(p => p.level === level && pattern.test(p.message));
}
