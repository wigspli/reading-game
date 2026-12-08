import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEADER, PASSAGE, has, messages, pack } from './helpers.js';

const evidence = (body) => `${HEADER}${PASSAGE}\n## Evidence e1\npassage: p1\n${body}\n`;

test('the example from the spec: sentence number past the end of the passage', () => {
  const text = `${HEADER}
## Passage p2: Short
1. One.
2. Two.
3. Three.
4. Four.
5. Five.

## Evidence e3
passage: p2
claim: Something true.
answer: 7
`;
  const r = pack(text);
  const answerLine = text.replace(/^\n/, '').split('\n').findIndex(l => l.startsWith('answer: 7')) + 1;
  assert.ok(
    messages(r, 'error').includes(`Line ${answerLine}: Evidence item e3 points to sentence 7, but passage p2 only has 5 sentences.`),
    messages(r).join('\n')
  );
});

test('a clean pack has no errors', () => {
  const r = pack(evidence('claim: Rice needed wet ground.\nanswer: 2'));
  assert.equal(r.errors.length, 0, messages(r).join('\n'));
});

test('missing pack info is an error', () => {
  const r = pack(`# Pack\ncourse: SS6\n`);
  assert.ok(has(r, 'error', /missing its id: line/));
  assert.ok(has(r, 'error', /missing its title: line/));
});

test('a bad course is an error', () => {
  const r = pack(`# Pack\ncourse: Math 6\nid: a\ntitle: b\n`);
  assert.ok(has(r, 'error', /should be SS6, SS7, or SS8/));
});

test('a bad pack id is an error', () => {
  const r = pack(`# Pack\ncourse: SS6\nid: My Pack!\ntitle: b\n`);
  assert.ok(has(r, 'error', /can only use lowercase letters/));
});

test('evidence needs a passage that exists', () => {
  const r = pack(`${HEADER}${PASSAGE}\n## Evidence e1\npassage: p9\nclaim: x\nanswer: 1\n`);
  assert.ok(has(r, 'error', /uses passage p9, but there is no passage with that name. Passages in this pack: p1\./));
});

test('evidence needs a claim and an answer', () => {
  const r = pack(evidence(''));
  assert.ok(has(r, 'error', /needs a claim: line/));
  assert.ok(has(r, 'error', /needs an answer: line/));
});

test('an answer that is not a number or none is an error', () => {
  const r = pack(evidence('claim: x\nanswer: the second one'));
  assert.ok(has(r, 'error', /should be a sentence number, like 3, or the word none/));
});

test('claim that copies 6+ words in a row from its proof sentence gets a warning', () => {
  const r = pack(evidence('claim: Families shared the harvest in the fall each year.\nanswer: 4'));
  assert.ok(has(r, 'warning', /copies \d+ words in a row from sentence 4/), messages(r).join('\n'));
});

test('claim that copies 5 words is fine', () => {
  const r = pack(evidence('claim: Families shared the harvest in autumn.\nanswer: 4'));
  assert.ok(!has(r, 'warning', /copies/), messages(r).join('\n'));
});

test('quiz evidence on a passage with a SPED version needs a sped-answer', () => {
  const base = `${HEADER}${PASSAGE}\n## SPED Passage p1\nThe river flooded.\nFarmers planted rice.\n\n## Evidence e1\npassage: p1\nclaim: Rice needed wet ground.\nanswer: 2\nquiz: yes\n`;
  assert.ok(has(pack(base), 'error', /needs a sped-answer: line/));
  assert.equal(pack(base + 'sped-answer: 2\n').errors.length, 0);
  assert.ok(has(pack(base + 'sped-answer: 5\n'), 'error', /sped-answer 5, but the SPED passage for p1 only has 2 sentences/));
});

test('choices: too few wrong answers, duplicates, two drop tags', () => {
  const r = pack(`${HEADER}
## Question q1
question: Who?
correct: A
wrong: B
card: x

## Question q2
question: What?
correct: A
wrong: a
wrong: C
card: x

## Question q3
question: Where?
correct: A
wrong: B [drop-for-sped]
wrong: C [drop-for-sped]
wrong: D
card: x
`);
  assert.ok(has(r, 'error', /Question q1 has 1 wrong choice\./));
  assert.ok(has(r, 'error', /"a" is listed twice in q2/));
  assert.ok(has(r, 'error', /Only one wrong choice in q3 can be marked/));
});

test('quiz items without card content get a warning', () => {
  const r = pack(`${HEADER}\n## Question q1\nquestion: Who?\ncorrect: A\nwrong: B\nwrong: C\nwrong: D\n`);
  assert.ok(has(r, 'warning', /q1 is on the quiz but has no card: line/));
});

test('vocab and evidence quiz items do not need a card line', () => {
  const r = pack(`${HEADER}${PASSAGE}
## Vocab v1
term: harvest
passage: p1
sentence: 4
correct: crops that are gathered
wrong: a kind of boat
wrong: a big storm
wrong: a song
quiz: yes

## Evidence e1
passage: p1
claim: Rice needed wet ground.
answer: 2
quiz: yes
`);
  assert.ok(!has(r, 'warning', /no card: line/), messages(r).join('\n'));
});

test('vocab term missing from its sentence gets a warning', () => {
  const r = pack(`${HEADER}\n## Vocab v1\nterm: unify\nsentence: He united the land.\ncorrect: join\nwrong: split\nwrong: sell\n`);
  assert.ok(has(r, 'warning', /"unify" doesn't appear in the sentence/));
});

test('sorts: one column is an error, unknown column label is an error', () => {
  const r = pack(`${HEADER}
## Sort s1
column: Qin
column: Han
Qin: Burned books
Qin: Same coins
Han: Silk Road
Hann: Paper
`);
  assert.ok(has(r, 'error', /"Hann" isn't one of the columns in Sort item s1\. The columns are: Qin, Han\. Did you mean "Han"\?/));
  const r2 = pack(`${HEADER}\n## Sort s1\ncolumn: Qin\nQin: a\nQin: b\n`);
  assert.ok(has(r2, 'error', /has 1 column\. Use 2 or 3/));
});

test('order sorts need at least 3 steps', () => {
  const r = pack(`${HEADER}\n## Order s1\nstep: one\nstep: two\n`);
  assert.ok(has(r, 'error', /needs at least 3 step: lines/));
});

test('duplicate item IDs are an error', () => {
  const r = pack(`${HEADER}\n## Question q1\nquestion: a?\ncorrect: x\nwrong: y\nwrong: z\n\n## Question q1\nquestion: b?\ncorrect: x\nwrong: y\nwrong: z\n`);
  assert.ok(has(r, 'error', /Two items are named q1/));
});

test('long dashes get a warning', () => {
  const r = pack(`${HEADER}\n## Question q1\nquestion: Who was first—really?\ncorrect: x\nwrong: y\nwrong: z\ncard: c\n`);
  assert.ok(has(r, 'warning', /long dash/));
  const r2 = pack(`${HEADER}\n## Question q1\nquestion: Who was first -- really?\ncorrect: x\nwrong: y\nwrong: z\ncard: c\n`);
  assert.ok(has(r2, 'warning', /long dash/));
});

test('two sentences on one passage line get a warning, but abbreviations do not', () => {
  const r = pack(`${HEADER}\n## Passage p1\nThe river flooded. Farmers planted rice.\nIn 221 B.C.E. China changed.\nGeorge W. Bush was president.\n`);
  const warnings = r.problems.filter(p => /more than one sentence/.test(p.message));
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].line, 7);
});

test('questions marked game: yes get a warning', () => {
  const r = pack(`${HEADER}\n## Question q1\nquestion: a?\ncorrect: x\nwrong: y\nwrong: z\ncard: c\ngame: yes\n`);
  assert.ok(has(r, 'warning', /Questions can't go in the game/));
});

// ---------------------------------------------------------------------------
// Give-away check

test('give-away: one answer appears as a choice in another question', () => {
  const r = pack(`${HEADER}
## Question q1
question: Whose teachings did Han rulers follow?
correct: Confucius
wrong: Aristotle
wrong: Hammurabi
card: c

## Question q2
question: Who started the Han dynasty?
correct: Liu Bang
wrong: Confucius
wrong: Julius Caesar
card: c
`);
  assert.ok(has(r, 'warning', /the answer to q1 \("Confucius"\) shows up in a choice in q2/), messages(r).join('\n'));
});

test('give-away: one answer appears in another question', () => {
  const r = pack(`${HEADER}
## Question q1
question: What did Shi Huangdi call himself?
correct: First emperor
wrong: Great builder
wrong: Son of the river
card: c

## Question q2
question: Why did the first emperor burn books?
correct: He wanted to control ideas
wrong: He was cold
wrong: He needed paper
card: c
`);
  assert.ok(has(r, 'warning', /the answer to q1 \("First emperor"\) shows up in the question for q2/), messages(r).join('\n'));
});

test('give-away: an answer appears in a passage another quiz item shows', () => {
  const r = pack(`${HEADER}${PASSAGE}
## Evidence e1
passage: p1
claim: Farmers planted in wet ground.
answer: 2
quiz: yes

## Question q1
question: What crop did the farmers plant?
correct: Rice
wrong: Wheat
wrong: Corn
card: c
`);
  assert.ok(has(r, 'warning', /the answer to q1 \("Rice"\) shows up in passage p1, which the quiz shows with e1/), messages(r).join('\n'));
});

test('give-away: key words from an answer appear in another question', () => {
  const r = pack(`${HEADER}
## Question q1
question: What did the farmers do in spring?
correct: Planted seeds in flooded fields
wrong: Built tall towers
wrong: Sailed to distant islands
card: c

## Question q2
question: Why were fields flooded when seeds were planted?
correct: Rice grows in water
wrong: To keep birds away
wrong: To clean the tools
card: c
`);
  assert.ok(has(r, 'warning', /key words from the answer to q1 .* show up in the question for q2/), messages(r).join('\n'));
});

test('give-away check ignores items that are not on the quiz', () => {
  const r = pack(`${HEADER}
## Question q1
question: Whose teachings did Han rulers follow?
correct: Confucius
wrong: Aristotle
wrong: Hammurabi
card: c

## Question q2
question: Who started the Han dynasty?
correct: Liu Bang
wrong: Confucius
wrong: Julius Caesar
card: c
quiz: no
`);
  assert.ok(!has(r, 'warning', /give-away/), messages(r).join('\n'));
});

test('no give-away when questions share only topic words', () => {
  const r = pack(`${HEADER}
## Question q1
question: Who ruled China first?
correct: Shi Huangdi
wrong: Liu Bang
wrong: Wudi
card: c

## Question q2
question: What did China trade on the Silk Road?
correct: Silk
wrong: Gold
wrong: Oil
card: c
`);
  assert.ok(!has(r, 'warning', /give-away/), messages(r).join('\n'));
});
