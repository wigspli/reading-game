import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { checkPack } from '../src/pack/index.js';
import { formatPreview, formatProblems } from '../src/pack/preview.js';
import { LONG_DASH } from '../src/pack/text.js';

const packFiles = readdirSync('packs').filter(f => f.endsWith('.md') && !f.startsWith('_'));

test('both sample packs are present', () => {
  assert.ok(packFiles.includes('ss6-qin-han.md'));
  assert.ok(packFiles.includes('ss7-constitution-preamble.md'));
});

// Every pack must have no errors, or the game would leave it out.
// Warnings never block publishing; they show up when you run the check.
for (const file of packFiles) {
  const result = checkPack(readFileSync(`packs/${file}`, 'utf8'), { fileName: file });
  test(`${file}: no errors`, () => {
    assert.equal(result.errors.length, 0, formatProblems(result.errors));
  });
}

// The two sample packs are held to a higher bar: they show off every feature.
const SAMPLES = ['ss6-qin-han.md', 'ss7-constitution-preamble.md'];
for (const file of SAMPLES) {
  const result = checkPack(readFileSync(`packs/${file}`, 'utf8'), { fileName: file });
  const { pack } = result;

  test(`${file}: no warnings either`, () => {
    assert.equal(result.problems.length, 0, formatProblems(result.problems));
  });

  test(`${file}: has every item type in the amounts the spec asks for`, () => {
    const count = type => pack.items.filter(i => i.type === type).length;
    assert.ok(pack.passageOrder.length >= 3, 'at least 3 passages');
    assert.ok(count('evidence') >= 6, 'at least 6 evidence items');
    assert.ok(pack.items.some(i => i.type === 'evidence' && i.answer.none), 'at least 1 "no evidence" item');
    assert.ok(count('headline') >= 2, 'at least 2 headline items');
    assert.ok(count('vocab') >= 2, 'at least 2 vocab items');
    assert.ok(count('sort') >= 1, 'at least 1 sort');
    assert.ok(count('question') >= 8, 'at least 8 quiz questions');
    assert.ok(pack.items.filter(i => i.quiz).length >= 8, 'at least 8 items on the quiz');
  });

  test(`${file}: passages are 3 to 8 sentences`, () => {
    for (const id of pack.passageOrder) {
      const n = pack.passages[id].sentences.length;
      assert.ok(n >= 3 && n <= 8, `${id} has ${n}`);
    }
  });

  test(`${file}: no long dashes anywhere in the pack or its preview`, () => {
    const text = readFileSync(`packs/${file}`, 'utf8');
    assert.ok(!LONG_DASH.test(text), 'pack text has a long dash');
    assert.ok(!/—|–/.test(formatPreview(pack)), 'preview has a long dash');
  });
}

test('the blank template only has expected problems', () => {
  const result = checkPack(readFileSync('packs/_template.md', 'utf8'), { fileName: '_template.md' });
  assert.equal(result.errors.length, 0, formatProblems(result.errors));
});
