// Reads a content pack (a plain text file) into a JavaScript object.
// The checker, the quiz tools, and the game all use this one reader,
// so they always agree on what a pack says.
//
// This file only reads. It reports problems it finds while reading
// (unknown keys, a line it can't understand). The rest of the checking
// lives in validate.js.

import { cleanLine, cleanValue, closest, LONG_DASH } from './text.js';

export const TYPE_NAMES = {
  evidence: 'Evidence item',
  headline: 'Headline item',
  vocab: 'Vocab item',
  sort: 'Sort item',
  question: 'Question',
};

const TYPE_WORDS = {
  evidence: 'evidence',
  headline: 'headline',
  vocab: 'vocab',
  vocabulary: 'vocab',
  sort: 'sort',
  order: 'sort',
  question: 'question',
  'quiz question': 'question',
  'multiple choice': 'question',
  mc: 'question',
};

const ID_PREFIX = { evidence: 'e', headline: 'h', vocab: 'v', sort: 's', question: 'q' };

const CHOICE_TYPES = new Set(['headline', 'vocab', 'question']);

const COMMON_KEYS = ['quiz', 'game', 'why'];

const ALLOWED_KEYS = {
  evidence: ['passage', 'claim', 'sped-claim', 'answer', 'sped-answer', 'card'],
  headline: ['passage', 'question', 'sped-question', 'correct', 'sped-correct', 'wrong', 'sped-wrong', 'card'],
  vocab: ['term', 'sentence', 'passage', 'question', 'sped-question', 'correct', 'sped-correct', 'wrong', 'sped-wrong', 'card'],
  sort: ['title', 'kind', 'column', 'step'],
  question: ['question', 'sped-question', 'correct', 'sped-correct', 'wrong', 'sped-wrong', 'card'],
};
for (const type of Object.keys(ALLOWED_KEYS)) ALLOWED_KEYS[type] = new Set([...ALLOWED_KEYS[type], ...COMMON_KEYS]);

const MULTI_KEYS = new Set(['wrong', 'sped-wrong', 'column', 'step']);

const PACK_KEYS = new Set(['course', 'id', 'title']);

const KEY_ALIASES = {
  'wrong-answer': 'wrong',
  'wrong-choice': 'wrong',
  incorrect: 'wrong',
  distractor: 'wrong',
  'correct-answer': 'correct',
  'correct-choice': 'correct',
  right: 'correct',
  'right-answer': 'correct',
  'sped-wrong-answer': 'sped-wrong',
  'sped-distractor': 'sped-wrong',
  'sped-correct-answer': 'sped-correct',
  word: 'term',
  'vocab-word': 'term',
  'study-card': 'card',
  'card-text': 'card',
  columns: 'column',
  group: 'column',
  category: 'column',
  steps: 'step',
  type: 'kind',
  explanation: 'why',
  because: 'why',
  'sped-version-answer': 'sped-answer',
  'lesson-id': 'id',
  'pack-id': 'id',
  lesson: 'id',
  name: 'title',
  class: 'course',
};

const DROP_TAG = /\s*[[(]\s*drop[\s-]*for[\s-]*sped\s*[\])]\s*/i;

function canonicalKey(raw, type) {
  let key = raw.toLowerCase().trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
  key = KEY_ALIASES[key] ?? key;
  if (CHOICE_TYPES.has(type)) {
    if (key === 'answer') key = 'correct';
    if (key === 'sped-answer') key = 'sped-correct';
  }
  return key;
}

// Split "key: value". Returns null when the line isn't shaped like that.
function splitKeyValue(text) {
  const at = text.indexOf(':');
  if (at <= 0) return null;
  const key = text.slice(0, at).trim();
  if (!key || key.length > 40) return null;
  return { key, value: cleanValue(text.slice(at + 1)) };
}

function matchHeading(text) {
  const m = text.match(/^#{1,6}\s*(.*)$/);
  return m ? m[1].replace(/\s*#+\s*$/, '').trim() : null;
}

function classifyHeading(text) {
  if (/^pack(\s+info)?$/i.test(text)) return { kind: 'pack' };

  let m = text.match(/^sped[\s-]*(?:passage|version)(?:\s+(?:of\s+)?(?:passage\s+)?([^\s:]+))?\s*(?::.*)?$/i);
  if (m) return { kind: 'sped-passage', id: m[1] ? m[1].toLowerCase() : null };

  m = text.match(/^passage(?:\s+([^\s:]+))?\s*(?::\s*(.*)|\s+(.*))?$/i);
  if (m) return { kind: 'passage', id: m[1] ? m[1].toLowerCase() : null, title: (m[2] ?? m[3] ?? '').trim() };

  m = text.match(/^(evidence|headline|vocabulary|vocab|sort|order|quiz\s+question|multiple[\s-]choice|question|mc)\b\s*(.*)$/i);
  if (m) {
    const word = m[1].toLowerCase().replace(/[\s-]+/g, ' ');
    const type = TYPE_WORDS[word];
    const rest = m[2].trim();
    let id = null;
    let label = '';
    if (rest.startsWith(':')) {
      label = rest.slice(1).trim();
    } else if (rest) {
      const mm = rest.match(/^([^\s:]+)\s*(?::\s*(.*)|\s+(.*))?$/);
      if (mm && /\d/.test(mm[1])) {
        id = mm[1].toLowerCase();
        label = (mm[2] ?? mm[3] ?? '').trim();
      } else {
        label = rest;
      }
    }
    return { kind: 'item', type, id, label, order: word === 'order' };
  }
  return { kind: 'unknown', text };
}

function parseYesNo(field, fallback, error) {
  if (!field) return fallback;
  const v = field.value.toLowerCase();
  if (['yes', 'y', 'true', 'on', 'x'].includes(v)) return true;
  if (['no', 'n', 'false', 'off'].includes(v)) return false;
  error(field.line, `"${field.value}" should be yes or no.`);
  return fallback;
}

function parsePassageRef(field) {
  if (!field) return null;
  const id = field.value.toLowerCase().replace(/^passage\s+/, '').split(/\s+/)[0];
  return { id, line: field.line };
}

const NONE_WORDS = /^(none|no evidence|no|n\/a|na|not in (the )?passage|not supported|nothing)\.?$/i;

function parseAnswer(field, error) {
  if (!field) return { answer: null, invalid: false };
  if (NONE_WORDS.test(field.value)) return { answer: { none: true, line: field.line }, invalid: false };
  const m = field.value.match(/\d+/);
  if (m) return { answer: { none: false, n: Number(m[0]), line: field.line }, invalid: false };
  error(field.line, `The answer "${field.value}" should be a sentence number, like 3, or the word none.`);
  return { answer: null, invalid: true };
}

function textField(fields, key) {
  const f = fields[key];
  return f ? { text: f.value, line: f.line } : null;
}

function choiceList(fields, key, error, allowDrop) {
  return (fields[key] || []).map(f => {
    const drop = DROP_TAG.test(f.value);
    if (drop && !allowDrop) error(f.line, 'The [drop-for-sped] tag only goes on regular wrong: lines.');
    return { text: cleanValue(f.value.replace(DROP_TAG, ' ')), line: f.line, drop: allowDrop && drop };
  });
}

export function parsePack(text, { fileName = '' } = {}) {
  const problems = [];
  const error = (line, message) => problems.push({ level: 'error', line, message });
  const warning = (line, message) => problems.push({ level: 'warning', line, message });

  const pack = {
    fileName,
    info: {},
    infoLine: null,
    course: null,
    id: null,
    title: null,
    passages: {},
    passageOrder: [],
    items: [],
    problems,
  };

  const lines = String(text).replace(/^﻿/, '').split(/\r\n|\r|\n/).map(cleanLine);

  // First pass: collect IDs written in headings, so automatic IDs never clash.
  const usedIds = new Set();
  for (const line of lines) {
    const h = matchHeading(line.trim());
    if (h === null) continue;
    const c = classifyHeading(h);
    if (c.kind === 'item' && c.id) usedIds.add(c.id);
  }
  const counters = {};
  const autoId = type => {
    let n = counters[type] || 0;
    let id;
    do {
      n += 1;
      id = ID_PREFIX[type] + n;
    } while (usedIds.has(id));
    counters[type] = n;
    usedIds.add(id);
    return id;
  };

  const spedPassages = [];
  let section = null;

  const startSection = (heading, line) => {
    if (heading.kind === 'pack') {
      if (pack.infoLine) error(line, `There is already a Pack section on line ${pack.infoLine}. A pack has only one.`);
      else pack.infoLine = line;
      return { kind: 'pack', line };
    }
    if (heading.kind === 'passage' || heading.kind === 'sped-passage') {
      const sped = heading.kind === 'sped-passage';
      if (!heading.id) {
        error(line, sped
          ? 'This SPED passage needs the name of its passage, like "## SPED Passage p1".'
          : 'This passage needs a name, like "## Passage p1: The First Emperor".');
        return { kind: 'skip' };
      }
      if (!sped && pack.passages[heading.id]) {
        error(line, `There is already a passage named ${heading.id} on line ${pack.passages[heading.id].line}. Give this one a new name, like p${pack.passageOrder.length + 1}.`);
        return { kind: 'skip' };
      }
      const s = { kind: heading.kind, id: heading.id, title: heading.title || '', line, sentences: [], numbered: false };
      if (!sped) {
        pack.passages[s.id] = s;
        pack.passageOrder.push(s.id);
      }
      return s;
    }
    if (heading.kind === 'item') {
      return {
        kind: 'item',
        type: heading.type,
        id: heading.id || autoId(heading.type),
        label: heading.label,
        presetOrder: heading.order,
        line,
        fields: {},
        loose: [],
      };
    }
    error(line, `I don't know what kind of section "${heading.text}" is. Headings can be: Pack, Passage, SPED Passage, Evidence, Headline, Vocab, Sort, Order, or Question.`);
    return { kind: 'skip' };
  };

  const addSentence = (s, text, line) => {
    if (!s.sentences.length && s.kind === 'passage') {
      const kv = splitKeyValue(text);
      if (kv && kv.key.toLowerCase() === 'title') {
        s.title = kv.value;
        return;
      }
    }
    let t = text.replace(/^[•●◦*-]\s+/, '');
    const num = t.match(/^(\d{1,2})\s*[.)]\s+(.*)$/);
    const position = s.sentences.length + 1;
    if (num) {
      t = num[2];
      s.numbered = true;
      const written = Number(num[1]);
      if (written !== position) {
        const where = s.kind === 'passage' ? `passage ${s.id}` : `the SPED passage for ${s.id}`;
        warning(line, `This sentence is numbered ${written}, but it is sentence ${position} in ${where}. I'll count it as ${position}.`);
      }
    }
    s.sentences.push({ n: position, text: cleanValue(t), line });
  };

  const addItemLine = (s, text, line) => {
    const kv = splitKeyValue(text);
    const name = `${TYPE_NAMES[s.type]} ${s.id}`;
    if (!kv) {
      error(line, `I can't read this line in ${name}. Item lines look like "key: value" (for example, "claim: ..."). If it belongs with the line above, join them into one line.`);
      return;
    }
    const key = canonicalKey(kv.key, s.type);
    if (!ALLOWED_KEYS[s.type].has(key)) {
      if (s.type === 'sort') {
        s.loose.push({ rawKey: kv.key, key, value: kv.value, line });
        return;
      }
      const guess = closest(key, ALLOWED_KEYS[s.type]);
      error(line, `I don't know "${kv.key}:" in ${name}.${guess ? ` Did you mean "${guess}:"?` : ''}`);
      return;
    }
    if (!kv.value) {
      warning(line, `"${kv.key}:" has nothing after it, so I'm skipping it.`);
      return;
    }
    if (MULTI_KEYS.has(key)) {
      (s.fields[key] ||= []).push({ value: kv.value, line });
    } else if (s.fields[key]) {
      error(line, `"${key}:" is written twice in ${name} (first on line ${s.fields[key].line}). Keep just one.`);
    } else {
      s.fields[key] = { value: kv.value, line };
    }
  };

  const addPackLine = (s, text, line) => {
    const kv = splitKeyValue(text);
    if (!kv) {
      error(line, 'I can\'t read this line in the Pack section. It should look like "course: SS6", "id: ss6-qin-han", or "title: ...".');
      return;
    }
    const key = canonicalKey(kv.key, 'pack');
    if (!PACK_KEYS.has(key)) {
      const guess = closest(key, PACK_KEYS);
      error(line, `I don't know "${kv.key}:" in the Pack section. Use course:, id:, and title:.${guess ? ` Did you mean "${guess}:"?` : ''}`);
      return;
    }
    if (pack.info[key]) {
      error(line, `"${key}:" is written twice in the Pack section (first on line ${pack.info[key].line}). Keep just one.`);
      return;
    }
    pack.info[key] = { text: kv.value, line };
  };

  const finishSection = s => {
    if (!s) return;
    if (s.kind === 'passage' && !s.sentences.length) {
      error(s.line, `Passage ${s.id} has no sentences. Put one sentence on each line under the heading.`);
    }
    if (s.kind === 'sped-passage') spedPassages.push(s);
    if (s.kind === 'item') pack.items.push(buildItem(s, error));
  };

  lines.forEach((line, index) => {
    const lineNo = index + 1;
    const t = line.trim();
    if (!t || t.startsWith('//')) return;
    if (LONG_DASH.test(t)) {
      warning(lineNo, 'This line has a long dash or a double hyphen. Student text should not use them. Try a comma or a period instead.');
    }
    const heading = matchHeading(t);
    if (heading !== null) {
      finishSection(section);
      section = startSection(classifyHeading(heading), lineNo);
      return;
    }
    if (!section) section = { kind: 'pack', line: lineNo, implicit: true };
    if (section.kind === 'pack') addPackLine(section, t, lineNo);
    else if (section.kind === 'passage' || section.kind === 'sped-passage') addSentence(section, t, lineNo);
    else if (section.kind === 'item') addItemLine(section, t, lineNo);
  });
  finishSection(section);

  // Attach each SPED passage to its regular passage.
  for (const sp of spedPassages) {
    const p = pack.passages[sp.id];
    if (!p) {
      error(sp.line, `This SPED passage is for ${sp.id}, but there is no passage named ${sp.id}.`);
    } else if (p.sped) {
      error(sp.line, `Passage ${sp.id} already has a SPED version on line ${p.sped.line}.`);
    } else if (!sp.sentences.length) {
      error(sp.line, `The SPED passage for ${sp.id} has no sentences.`);
    } else {
      p.sped = { line: sp.line, sentences: sp.sentences };
    }
  }
  for (const id of pack.passageOrder) {
    const p = pack.passages[id];
    p.sped ??= null;
    delete p.kind;
  }

  // Vocab items can point at a sentence by number: "sentence: 2" plus "passage: p1".
  for (const item of pack.items) {
    if (item.type !== 'vocab' || !item.sentence) continue;
    const num = item.sentence.text.match(/^(?:sentence\s*)?(\d{1,2})$/i);
    if (!num) continue;
    const p = item.passage && pack.passages[item.passage.id];
    if (!p) {
      error(item.sentence.line, `Vocab item ${item.id} uses sentence ${num[1]}, so it needs a passage: line saying which passage.`);
      continue;
    }
    const s = p.sentences[Number(num[1]) - 1];
    if (!s) {
      error(item.sentence.line, `Vocab item ${item.id} points to sentence ${num[1]}, but passage ${p.id} only has ${p.sentences.length} sentences.`);
      continue;
    }
    item.sentence = { text: s.text, line: item.sentence.line, n: s.n };
  }

  // Pack info, tidied up.
  if (pack.info.course) {
    const m = pack.info.course.text.match(/^(?:ss|social\s*studies)\s*-?\s*([678])$/i);
    pack.course = m ? `SS${m[1]}` : null;
  }
  if (pack.info.id) pack.id = pack.info.id.text.trim().toLowerCase();
  if (pack.info.title) pack.title = pack.info.title.text;

  return pack;
}

function buildItem(s, error) {
  const f = s.fields;
  const item = {
    type: s.type,
    id: s.id,
    line: s.line,
    quiz: parseYesNo(f.quiz, s.type === 'question', error),
    game: parseYesNo(f.game, s.type !== 'question', error),
    quizLine: f.quiz?.line ?? null,
    gameLine: f.game?.line ?? null,
    why: textField(f, 'why'),
  };

  if (s.type === 'evidence') {
    item.passage = parsePassageRef(f.passage);
    item.claim = textField(f, 'claim');
    item.spedClaim = textField(f, 'sped-claim');
    const a = parseAnswer(f.answer, error);
    item.answer = a.answer;
    item.answerInvalid = a.invalid;
    const sa = parseAnswer(f['sped-answer'], error);
    item.spedAnswer = sa.answer;
    item.card = textField(f, 'card');
  }

  if (CHOICE_TYPES.has(s.type)) {
    item.question = textField(f, 'question');
    item.spedQuestion = textField(f, 'sped-question');
    item.correct = textField(f, 'correct');
    if (item.correct && DROP_TAG.test(item.correct.text)) {
      error(item.correct.line, 'The [drop-for-sped] tag goes on a wrong: line, not the correct: line.');
      item.correct.text = cleanValue(item.correct.text.replace(DROP_TAG, ' '));
    }
    item.spedCorrect = textField(f, 'sped-correct');
    item.wrong = choiceList(f, 'wrong', error, true);
    item.spedWrong = choiceList(f, 'sped-wrong', error, false);
    item.card = textField(f, 'card');
    if (s.label && !item.question && s.type === 'question') item.question = { text: s.label, line: s.line };
  }

  if (s.type === 'headline') item.passage = parsePassageRef(f.passage);

  if (s.type === 'vocab') {
    item.term = textField(f, 'term');
    item.sentence = textField(f, 'sentence');
    item.passage = parsePassageRef(f.passage);
  }

  if (s.type === 'sort') buildSort(item, s, error);

  return item;
}

function buildSort(item, s, error) {
  const f = s.fields;
  item.title = textField(f, 'title') || (s.label ? { text: s.label, line: s.line } : null);
  let kind = s.presetOrder ? 'order' : null;
  if (f.kind) {
    const v = f.kind.value.toLowerCase();
    if (/^(order|in order|put in order|sequence|timeline|steps)$/.test(v)) kind = 'order';
    else if (/^(columns?|groups?|sort|categories)$/.test(v)) kind = 'columns';
    else error(f.kind.line, `"${f.kind.value}" isn't a kind of sort I know. Use "kind: columns" or "kind: order".`);
  }
  if (!kind) kind = f.step && !f.column ? 'order' : 'columns';
  item.kind = kind;
  item.columns = (f.column || []).map(c => ({ label: c.value, line: c.line }));
  item.steps = (f.step || []).map(st => ({ text: st.value, line: st.line }));
  item.cards = [];
  item.columnsInferred = false;

  const name = `Sort item ${item.id}`;
  const known = new Map(item.columns.map(c => [c.label.toLowerCase().replace(/\s+/g, ' '), c.label]));
  const declared = item.columns.length > 0;

  for (const loose of s.loose) {
    const label = loose.rawKey.replace(/\s+/g, ' ').trim();
    const match = known.get(label.toLowerCase());
    if (match) {
      item.cards.push({ column: match, text: loose.value, line: loose.line });
      continue;
    }
    const guessKey = closest(loose.key, ALLOWED_KEYS.sort);
    if (kind === 'order') {
      error(loose.line, `I don't know "${loose.rawKey}:" in ${name}. In a put-in-order sort, write each card on a step: line.${guessKey ? ` Did you mean "${guessKey}:"?` : ''}`);
      continue;
    }
    if (declared) {
      const guessCol = closest(label.toLowerCase(), [...known.keys()]);
      const suggestion = guessCol ? ` Did you mean "${known.get(guessCol)}"?` : guessKey ? ` Did you mean "${guessKey}:"?` : '';
      error(loose.line, `"${loose.rawKey}" isn't one of the columns in ${name}. The columns are: ${item.columns.map(c => c.label).join(', ')}.${suggestion}`);
      continue;
    }
    if (guessKey) {
      error(loose.line, `I don't know "${loose.rawKey}:" in ${name}. Did you mean "${guessKey}:"?`);
      continue;
    }
    // No column: lines were written, so the card labels become the columns.
    if (!loose.value) continue;
    item.columnsInferred = true;
    known.set(label.toLowerCase(), label);
    item.columns.push({ label, line: loose.line });
    item.cards.push({ column: label, text: loose.value, line: loose.line });
  }
}
