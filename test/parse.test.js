import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePack } from '../src/pack/parse.js';
import { HEADER, PASSAGE } from './helpers.js';

test('reads pack info', () => {
  const p = parsePack(HEADER);
  assert.equal(p.course, 'SS6');
  assert.equal(p.id, 'test-pack');
  assert.equal(p.title, 'Test Pack');
});

test('course is forgiving: "ss 7" and "SS-8" work', () => {
  assert.equal(parsePack('# Pack\ncourse: ss 7\nid: a\ntitle: b').course, 'SS7');
  assert.equal(parsePack('# Pack\ncourse: SS-8\nid: a\ntitle: b').course, 'SS8');
});

test('numbers sentences, with or without hand-written numbers', () => {
  const p = parsePack(`${HEADER}
## Passage p1: Numbered
1. One.
2. Two.
3. Three.

## Passage p2: Plain
One.
Two.
Three.
`);
  assert.deepEqual(p.passages.p1.sentences.map(s => [s.n, s.text]), [[1, 'One.'], [2, 'Two.'], [3, 'Three.']]);
  assert.deepEqual(p.passages.p2.sentences.map(s => [s.n, s.text]), [[1, 'One.'], [2, 'Two.'], [3, 'Three.']]);
  assert.equal(p.passages.p1.title, 'Numbered');
});

test('warns when hand-written sentence numbers are out of order', () => {
  const p = parsePack(`${HEADER}
## Passage p1
1. One.
3. Two.
`);
  assert.ok(p.problems.some(x => /numbered 3, but it is sentence 2/.test(x.message)));
});

test('keys ignore capitals and extra spaces; Windows line endings work', () => {
  const text = `${HEADER}${PASSAGE}
## Evidence e1
Passage :  P1
CLAIM:   Farmers   grew rice.
Answer: Sentence 2
Quiz: Yes
`.replace(/\n/g, '\r\n');
  const p = parsePack(text);
  const e = p.items[0];
  assert.equal(e.passage.id, 'p1');
  assert.equal(e.claim.text, 'Farmers grew rice.');
  assert.equal(e.answer.n, 2);
  assert.equal(e.quiz, true);
});

test('"none" and "no evidence" both mean no evidence', () => {
  for (const word of ['none', 'None', 'no evidence', 'No Evidence']) {
    const p = parsePack(`${HEADER}${PASSAGE}\n## Evidence e1\npassage: p1\nclaim: x\nanswer: ${word}\n`);
    assert.equal(p.items[0].answer.none, true, word);
  }
});

test('comments, blank lines, and Google Docs invisible characters are ignored', () => {
  const p = parsePack(`${HEADER}
// a note to myself
## Passage p1​

1. One.
2. Two.
3. Three.
`);
  assert.equal(p.passages.p1.sentences.length, 3);
  assert.equal(p.passages.p1.sentences[0].text, 'One.');
  assert.equal(p.problems.length, 0);
});

test('reads choices, the drop tag, and SPED overrides', () => {
  const p = parsePack(`${HEADER}
## Question q1
question: Who?
sped-question: Who is it?
correct: Right
wrong: Wrong A
wrong: Wrong B [drop-for-sped]
wrong: Wrong C
card: Teach it.
`);
  const q = p.items[0];
  assert.equal(q.type, 'question');
  assert.equal(q.correct.text, 'Right');
  assert.deepEqual(q.wrong.map(w => [w.text, w.drop]), [['Wrong A', false], ['Wrong B', true], ['Wrong C', false]]);
  assert.equal(q.spedQuestion.text, 'Who is it?');
  assert.equal(q.quiz, true);
  assert.equal(q.game, false);
});

test('default flags: game items are game-only, questions are quiz-only', () => {
  const p = parsePack(`${HEADER}${PASSAGE}
## Evidence e1
passage: p1
claim: x
answer: 1

## Question q1
question: y?
correct: a
wrong: b
wrong: c
`);
  assert.deepEqual([p.items[0].quiz, p.items[0].game], [false, true]);
  assert.deepEqual([p.items[1].quiz, p.items[1].game], [true, false]);
});

test('items without IDs get numbered automatically, around written IDs', () => {
  const p = parsePack(`${HEADER}${PASSAGE}
## Evidence
passage: p1
claim: x
answer: 1

## Evidence e1
passage: p1
claim: y
answer: 2
`);
  assert.deepEqual(p.items.map(i => i.id), ['e2', 'e1']);
});

test('sorts: declared columns, inferred columns, and order sorts', () => {
  const p = parsePack(`${HEADER}
## Sort s1: Qin or Han?
column: Qin
column: Han
qin: Burned books
Han: Silk Road

## Sort s2
Land: Mountain
Water: River

## Order s3: In order
step: First
step: Second
step: Third
`);
  const [s1, s2, s3] = p.items;
  assert.equal(s1.kind, 'columns');
  assert.equal(s1.title.text, 'Qin or Han?');
  assert.deepEqual(s1.cards.map(c => [c.column, c.text]), [['Qin', 'Burned books'], ['Han', 'Silk Road']]);
  assert.deepEqual(s2.columns.map(c => c.label), ['Land', 'Water']);
  assert.equal(s3.kind, 'order');
  assert.deepEqual(s3.steps.map(s => s.text), ['First', 'Second', 'Third']);
});

test('vocab can point to a sentence by number', () => {
  const p = parsePack(`${HEADER}${PASSAGE}
## Vocab v1
term: harvest
passage: p1
sentence: 4
correct: crops that are gathered
wrong: a kind of boat
wrong: a big storm
`);
  assert.equal(p.items[0].sentence.text, 'Families shared the harvest in the fall.');
});

test('attaches SPED passages', () => {
  const p = parsePack(`${HEADER}${PASSAGE}
## SPED Passage p1
The river flooded.
Farmers planted rice.
`);
  assert.equal(p.passages.p1.sped.sentences.length, 2);
});

test('unknown keys get a "did you mean" suggestion', () => {
  const p = parsePack(`${HEADER}
## Question q1
question: Who?
corect: Right
`);
  const msg = p.problems.find(x => x.level === 'error').message;
  assert.match(msg, /I don't know "corect:"/);
  assert.match(msg, /Did you mean "correct:"\?/);
});

test('unknown headings are errors with the list of allowed headings', () => {
  const p = parsePack(`${HEADER}\n## Reading p1\nOne.\n`);
  assert.ok(p.problems.some(x => x.level === 'error' && /Headings can be/.test(x.message)));
});

test('a value line without a colon is an error', () => {
  const p = parsePack(`${HEADER}\n## Question q1\nquestion: Who?\nthis line has no colon\n`);
  assert.ok(p.problems.some(x => x.level === 'error' && x.line === 8 && /can't read this line/.test(x.message)));
});

test('a key written twice is an error', () => {
  const p = parsePack(`${HEADER}\n## Question q1\nquestion: A?\nquestion: B?\n`);
  assert.ok(p.problems.some(x => x.level === 'error' && /written twice/.test(x.message)));
});
