import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { checkPack } from '../src/pack/index.js';
import { assignPositions, makeRandom, spreadOut } from '../src/quiz/random.js';
import { buildQuiz, LETTERS } from '../src/quiz/build.js';
import { buildCards, cardsHtml } from '../src/quiz/cards.js';
import { answerKeyHtml } from '../src/quiz/answerKey.js';
import { generateGs } from '../src/quiz/gs.js';
import { quizText } from '../src/quiz/textPreview.js';
import { HEADER, PASSAGE } from './helpers.js';

const SAMPLES = ['packs/ss6-qin-han.md', 'packs/ss7-constitution-preamble.md'];
const load = file => checkPack(readFileSync(file, 'utf8'), { fileName: file }).pack;
const fromText = text => {
  const r = checkPack(text);
  assert.equal(r.errors.length, 0, r.errors.map(e => `Line ${e.line}: ${e.message}`).join('\n'));
  return r.pack;
};

function longestRun(letters) {
  let best = letters.length ? 1 : 0;
  let run = 1;
  for (let i = 1; i < letters.length; i++) {
    run = letters[i] === letters[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

function spread(letters, k) {
  const counts = new Array(k).fill(0);
  for (const l of letters) counts[l] += 1;
  return Math.max(...counts) - Math.min(...counts);
}

// ---------------------------------------------------------------------------
// Answer position randomization

test('positions: balanced and never 3 in a row, across thousands of seeds', () => {
  for (const [n, k] of [[5, 4], [8, 4], [12, 4], [20, 4], [30, 4], [12, 3]]) {
    for (let s = 0; s < 1500; s++) {
      const pos = assignPositions(Array.from({ length: n }, () => ({ size: k })), makeRandom(`seed-${s}-${n}-${k}`));
      assert.ok(longestRun(pos) <= 2, `run of 3 with seed ${s}: ${pos}`);
      assert.ok(spread(pos, k) <= 2, `unbalanced with seed ${s}: ${pos}`);
    }
  }
});

test('positions: the same seed always gives the same answer', () => {
  const slots = Array.from({ length: 12 }, () => ({ size: 4 }));
  assert.deepEqual(assignPositions(slots, makeRandom('ss6-qin-han:regular')), assignPositions(slots, makeRandom('ss6-qin-han:regular')));
  assert.notDeepEqual(assignPositions(slots, makeRandom('ss6-qin-han:regular')), assignPositions(slots, makeRandom('ss7-constitution-preamble:regular')));
});

test('positions: not every answer is the same letter', () => {
  const pos = assignPositions(Array.from({ length: 12 }, () => ({ size: 4 })), makeRandom('x'));
  assert.ok(new Set(pos).size === 4);
});

test('positions: set spots are kept, and the tool works around them', () => {
  for (let s = 0; s < 1000; s++) {
    const slots = [{ size: 4 }, { fixed: 1 }, { fixed: 1 }, { size: 4 }, { size: 4 }, { fixed: 0 }, { size: 4 }];
    const pos = assignPositions(slots, makeRandom(`fixed-${s}`));
    assert.equal(pos[1], 1);
    assert.equal(pos[2], 1);
    assert.equal(pos[5], 0);
    assert.ok(longestRun(pos) <= 2, `run of 3 with seed ${s}: ${pos}`);
  }
});

test('spreadOut: sort cards never land 3 in a row in the same group when avoidable', () => {
  const cards = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].map(id => ({ id, group: id[0] }));
  for (let s = 0; s < 500; s++) {
    const out = spreadOut(cards, c => c.group, makeRandom(`spread-${s}`));
    assert.equal(out.length, 6);
    assert.ok(longestRun(out.map(c => c.group)) <= 2);
  }
});

for (const file of SAMPLES) {
  test(`${file}: quiz letters are balanced, no 3 in a row, and the same every time`, () => {
    const pack = load(file);
    const a = buildQuiz(pack);
    const b = buildQuiz(load(file));
    assert.deepEqual(a, b, 'building the quiz twice gave different results');
    for (const v of [a.regular, a.sped]) {
      const pos = v.questions.map(q => q.correct);
      const k = Math.max(...v.questions.map(q => q.choices.length));
      assert.ok(longestRun(pos) <= 2, `${v.key}: ${pos}`);
      assert.ok(spread(pos, k) <= 2, `${v.key}: ${pos}`);
    }
  });
}

// ---------------------------------------------------------------------------
// Quiz contents

for (const file of SAMPLES) {
  test(`${file}: every correct answer index points at the right text`, () => {
    const pack = load(file);
    const quiz = buildQuiz(pack);
    for (const v of [quiz.regular, quiz.sped]) {
      for (const q of v.questions) {
        assert.equal(q.choices[q.correct], q.correctText);
        assert.equal(q.letter, LETTERS[q.correct]);
        assert.equal(new Set(q.choices).size, q.choices.length, `repeated choice in ${q.itemId}`);
      }
    }
    // Spot check against the pack itself.
    for (const q of quiz.regular.questions) {
      const item = pack.items.find(i => i.id === q.itemId);
      if (item.type === 'question' || item.type === 'headline' || item.type === 'vocab') {
        assert.equal(q.correctText, item.correct.text);
      }
    }
  });

  test(`${file}: regular has 4 choices, SPED has 3, same items in the same order`, () => {
    const quiz = buildQuiz(load(file));
    assert.deepEqual(quiz.regular.questions.map(q => q.itemId), quiz.sped.questions.map(q => q.itemId));
    for (const q of quiz.regular.questions) assert.equal(q.choices.length, 4, q.itemId);
    for (const q of quiz.sped.questions) assert.equal(q.choices.length, 3, q.itemId);
  });
}

test('SPED drops the [drop-for-sped] choice, or the last wrong choice if none is marked', () => {
  const pack = fromText(`${HEADER}
## Question q1
question: Marked?
correct: Right
wrong: Keep one
wrong: Drop me [drop-for-sped]
wrong: Keep two
card: c

## Question q2
question: Not marked?
correct: Right
wrong: Keep one
wrong: Keep two
wrong: Last one
card: c
`);
  const { sped } = buildQuiz(pack);
  assert.deepEqual([...sped.questions[0].choices].sort(), ['Keep one', 'Keep two', 'Right']);
  assert.deepEqual([...sped.questions[1].choices].sort(), ['Keep one', 'Keep two', 'Right']);
});

test('SPED uses sped-question, sped-correct, and sped-wrong when written', () => {
  const pack = fromText(`${HEADER}
## Question q1
question: What is the long, hard version of this question?
sped-question: What is the short question?
correct: The long right answer
sped-correct: Short right
wrong: Long wrong one
wrong: Long wrong two
wrong: Long wrong three
sped-wrong: Short wrong one
sped-wrong: Short wrong two
card: c
`);
  const { regular, sped } = buildQuiz(pack);
  assert.equal(regular.questions[0].title, 'What is the long, hard version of this question?');
  assert.equal(sped.questions[0].title, 'What is the short question?');
  assert.equal(sped.questions[0].correctText, 'Short right');
  assert.deepEqual([...sped.questions[0].choices].sort(), ['Short right', 'Short wrong one', 'Short wrong two']);
});

test('evidence on the quiz: numbered passage, "No evidence" choice, SPED passage and sped-answer', () => {
  const pack = fromText(`${HEADER}${PASSAGE}
## SPED Passage p1
The river flooded.
Farmers planted rice in wet dirt.
The rice grew.

## Evidence e1
passage: p1
claim: Rice needed wet ground.
answer: 2
sped-answer: 2
quiz: yes

## Evidence e2
passage: p1
claim: Farmers sold rice to other towns.
answer: none
quiz: yes
card: The farmers kept and shared their rice.
`);
  const { regular, sped } = buildQuiz(pack);
  const [r1, r2] = regular.questions;
  assert.match(r1.help, /^Read the passage/);
  assert.match(r1.help, /\n1\. The river flooded every spring\.\n2\. Farmers planted rice/);
  assert.equal(r1.correctText, 'Sentence 2: Farmers planted rice in the wet soil.');
  assert.ok(r1.choices.includes('No evidence'));
  assert.equal(r2.correctText, 'No evidence');
  const [s1, s2] = sped.questions;
  assert.equal(s1.correctText, 'Sentence 2: Farmers planted rice in wet dirt.');
  assert.match(s1.help, /1\. The river flooded\.\n2\. Farmers planted rice in wet dirt\.\n3\. The rice grew\./);
  assert.equal(s2.correctText, 'No evidence');
  assert.equal(s1.choices.length, 3);
});

test('sorts on the quiz: each card becomes a question, order sorts become one question', () => {
  const pack = fromText(`${HEADER}
## Sort s1: Qin or Han?
column: Qin
column: Han
Qin: Burned books
Qin: Same coins
Qin: Joined walls
Han: Silk Road
Han: Paper
Han: Tests for workers
quiz: yes

## Order s2: In order
step: First
step: Second
step: Third
step: Fourth
quiz: yes
`);
  const { regular, sped } = buildQuiz(pack);
  const sortQs = regular.questions.filter(q => q.itemId === 's1');
  assert.equal(sortQs.length, 6);
  for (const q of sortQs) {
    assert.deepEqual(q.choices, ['Qin', 'Han'], 'columns stay in the order you wrote them');
    assert.match(q.title, /^Which group does this belong in\?/);
  }
  assert.ok(longestRun(sortQs.map(q => q.correct)) <= 2, 'same group 3 times in a row');
  const order = regular.questions.find(q => q.itemId === 's2');
  assert.equal(order.correctText, 'First  →  Second  →  Third  →  Fourth');
  assert.equal(order.choices.length, 4);
  assert.equal(sped.questions.find(q => q.itemId === 's2').choices.length, 3);
  // All 7 questions point at the 2 study cards.
  assert.deepEqual([...new Set(regular.questions.map(q => q.cardNumber))], [1, 2]);
});

test('the SPED form title never says SPED', () => {
  for (const file of SAMPLES) {
    const quiz = buildQuiz(load(file));
    assert.ok(!/sped/i.test(quiz.sped.formTitle), quiz.sped.formTitle);
    assert.match(quiz.sped.formTitle, /\(Version B\)$/);
  }
});

// ---------------------------------------------------------------------------
// Study cards

for (const file of SAMPLES) {
  test(`${file}: one study card for every quiz item, in quiz order`, () => {
    const pack = load(file);
    const quiz = buildQuiz(pack);
    const cards = buildCards(pack);
    const quizItemIds = [...new Set(quiz.regular.questions.map(q => q.itemId))];
    assert.deepEqual(cards.map(c => c.itemId), quizItemIds);
    for (const q of quiz.regular.questions) {
      assert.equal(cards[q.cardNumber - 1].itemId, q.itemId);
    }
    for (const card of cards) {
      assert.notEqual(card.kind, 'missing', `card for ${card.itemId} is missing text`);
      assert.ok(card.plain.length > 0);
    }
  });

  test(`${file}: cards teach ideas, not the answer key`, () => {
    const pack = load(file);
    const cards = buildCards(pack);
    const text = cards.map(c => [c.main, c.sub, c.plain].filter(Boolean).join(' ')).join('\n');
    assert.ok(!/question\s*\d/i.test(text), 'cards mention question numbers');
    assert.ok(!/\banswer\b/i.test(text), 'cards mention answers');
    assert.ok(!/(^|\s)[A-D]\)/.test(text), 'cards show answer letters');
  });
}

// ---------------------------------------------------------------------------
// The Google Apps Script file

// A pretend Google Forms that records what the script asks for.
function fakeGoogle() {
  const forms = [];
  const logs = [];
  const makeItem = (kind, form) => {
    const item = { kind, choices: [], required: false };
    const api = {
      setTitle(t) { item.title = t; return api; },
      setHelpText(t) { item.help = t; return api; },
      setRequired(r) { item.required = r; return api; },
      setPoints(p) { item.points = p; return api; },
      createChoice(text, isCorrect) { return { text, isCorrect }; },
      setChoices(list) { item.choices = list; return api; },
      setFeedbackForIncorrect(f) { item.feedback = f; return api; },
    };
    form.items.push(item);
    return api;
  };
  const FormApp = {
    create(title) {
      const form = { title, items: [], isQuiz: false, shuffle: null };
      forms.push(form);
      return {
        setIsQuiz(v) { form.isQuiz = v; },
        setDescription(d) { form.description = d; },
        setShuffleQuestions(v) { form.shuffle = v; },
        addTextItem() { return makeItem('text', form); },
        addMultipleChoiceItem() { return makeItem('choice', form); },
        getEditUrl() { return `https://docs.google.com/forms/d/${forms.length}/edit`; },
        getPublishedUrl() { return `https://docs.google.com/forms/d/e/${forms.length}/viewform`; },
      };
    },
    createFeedback() {
      const fb = {};
      return { setText(t) { fb.text = t; return this; }, build() { return fb; } };
    },
  };
  const Logger = { log: msg => logs.push(String(msg)) };
  return { FormApp, Logger, forms, logs };
}

for (const file of SAMPLES) {
  test(`${file}: the .gs file is valid JavaScript and builds both quizzes correctly`, () => {
    const pack = load(file);
    const quiz = buildQuiz(pack);
    const gs = generateGs(quiz, buildCards(pack));

    assert.doesNotThrow(() => new vm.Script(gs, { filename: 'quiz.gs' }), 'the .gs file has a syntax error');

    const google = fakeGoogle();
    const context = vm.createContext({ FormApp: google.FormApp, Logger: google.Logger });
    vm.runInContext(`${gs}\ncreateQuizzes();`, context);

    // The script ran in a sandbox. Copy its results out so they compare normally.
    google.forms.splice(0, google.forms.length, ...JSON.parse(JSON.stringify(google.forms)));
    assert.equal(google.forms.length, 2);
    const versions = [quiz.regular, quiz.sped];
    google.forms.forEach((form, i) => {
      const v = versions[i];
      assert.equal(form.title, v.formTitle);
      assert.equal(form.isQuiz, true);
      assert.equal(form.shuffle, false);
      assert.deepEqual(
        { kind: form.items[0].kind, title: form.items[0].title, required: form.items[0].required },
        { kind: 'text', title: 'Your name', required: true }
      );
      const qs = form.items.slice(1);
      assert.equal(qs.length, v.questions.length);
      qs.forEach((item, j) => {
        const q = v.questions[j];
        assert.equal(item.title, q.title);
        assert.deepEqual(item.choices.map(c => c.text), q.choices);
        assert.deepEqual(item.choices.map(c => c.isCorrect), q.choices.map((_, k) => k === q.correct));
        assert.equal(item.points, 1);
        assert.equal(item.required, true);
      });
    });
    assert.ok(google.logs.some(l => l.includes('Edit link (for you): https://docs.google.com/forms/d/1/edit')));
    assert.ok(google.logs.some(l => l.includes('Student link (for Classroom): https://docs.google.com/forms/d/e/2/viewform')));
  });

  test(`${file}: the .gs file starts with step-by-step instructions`, () => {
    const pack = load(file);
    const gs = generateGs(buildQuiz(pack), buildCards(pack));
    assert.match(gs, /^\/\*\*\n \* QUIZ FACTORY/);
    for (const phrase of ['script.google.com', 'Review permissions', 'Advanced', 'Allow', 'createQuizzes', 'Execution log']) {
      assert.ok(gs.includes(phrase), `instructions should mention ${phrase}`);
    }
    assert.ok(gs.indexOf('function createQuizzes') < gs.indexOf('function buildQuizForm_'), 'createQuizzes must come first so it is picked by default');
  });
}

// ---------------------------------------------------------------------------
// No long dashes in anything the tools make

for (const file of SAMPLES) {
  test(`${file}: no em dashes or double hyphens in generated output`, () => {
    const pack = load(file);
    const quiz = buildQuiz(pack);
    const cards = buildCards(pack);
    const outputs = {
      'quiz.gs': generateGs(quiz, cards),
      'study cards': cardsHtml(cards, pack),
      'answer key': answerKeyHtml(quiz),
      'quiz preview': quizText(quiz),
    };
    for (const [name, text] of Object.entries(outputs)) {
      assert.ok(!/—|–|―/.test(text), `${name} has a long dash`);
      // Look for "--" in words, but skip the font data inside the pages.
      const words = text.replace(/url\(data:[^)]*\)/g, '');
      assert.ok(!/--/.test(words), `${name} has a double hyphen`);
    }
  });
}
