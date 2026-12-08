// Checks a pack that parse.js has read, and explains problems in plain
// English with the line number.
//
// Errors must be fixed before the tools will use the pack.
// Warnings are things worth a second look.

import { TYPE_NAMES } from './parse.js';
import {
  HEADLINE_QUESTION,
  itemPassage,
  questionText,
  sentencesText,
  vocabQuestion,
} from './items.js';
import {
  keywords,
  longestCommonRun,
  looksLikeMoreThanOneSentence,
  normalize,
  wordCount,
} from './text.js';

const CARD_WORD_LIMIT = 30;
const COPY_RUN_LIMIT = 6;

export function validatePack(pack) {
  const problems = [];
  const error = (line, message) => problems.push({ level: 'error', line, message });
  const warning = (line, message) => problems.push({ level: 'warning', line, message });
  const name = item => `${TYPE_NAMES[item.type]} ${item.id}`;

  checkInfo(pack, error, warning);
  checkPassages(pack, error, warning);

  // Item IDs must be unique.
  const seen = new Map();
  for (const item of pack.items) {
    if (seen.has(item.id)) {
      error(item.line, `Two items are named ${item.id} (lines ${seen.get(item.id)} and ${item.line}). Give this one a new name.`);
    } else {
      seen.set(item.id, item.line);
    }
  }

  for (const item of pack.items) {
    if (item.type === 'evidence') checkEvidence(item, pack, error, warning, name);
    if (item.type === 'headline' || item.type === 'vocab' || item.type === 'question') {
      checkChoices(item, pack, error, warning, name);
    }
    if (item.type === 'sort') checkSort(item, error, warning, name);

    if (item.type === 'question' && item.game) {
      warning(item.gameLine ?? item.line, `Questions can't go in the game. The game uses evidence, headline, vocab, and sort items. ${item.id} will stay on the quiz only.`);
    }
    if (item.card && wordCount(item.card.text) > CARD_WORD_LIMIT) {
      warning(item.card.line, `The card for ${item.id} has ${wordCount(item.card.text)} words. Cards get read from the back row, so try to keep them under ${CARD_WORD_LIMIT}.`);
    }
  }

  const quizItems = pack.items.filter(i => i.quiz);
  const gameItems = pack.items.filter(i => i.game && i.type !== 'question');
  if (pack.items.length && !quizItems.length) {
    warning(pack.infoLine ?? 1, 'No items are on the quiz yet. Add "quiz: yes" to the items you want on it.');
  }
  if (pack.items.length && !gameItems.length) {
    warning(pack.infoLine ?? 1, 'No items are in the game yet. Evidence, headline, vocab, and sort items go in the game unless they say "game: no".');
  }

  checkGiveAways(quizItems, pack, warning);

  // Passages nobody uses.
  const used = new Set(pack.items.filter(i => i.passage).map(i => i.passage.id));
  for (const id of pack.passageOrder) {
    if (!used.has(id)) warning(pack.passages[id].line, `Passage ${id} isn't used by any item yet.`);
  }

  return problems;
}

function checkInfo(pack, error, warning) {
  const line = pack.infoLine ?? 1;
  if (!pack.info.course && !pack.info.id && !pack.info.title) {
    error(line, 'The pack needs a "# Pack" section at the top with course:, id:, and title: lines.');
    return;
  }
  for (const key of ['course', 'id', 'title']) {
    if (!pack.info[key]) error(line, `The Pack section is missing its ${key}: line.`);
  }
  if (pack.info.course && !pack.course) {
    error(pack.info.course.line, `The course "${pack.info.course.text}" should be SS6, SS7, or SS8.`);
  }
  if (pack.info.id && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(pack.id)) {
    error(pack.info.id.line, `The pack id "${pack.info.id.text}" can only use lowercase letters, numbers, and single hyphens, like ss6-qin-han.`);
  }
  if (pack.id && pack.fileName) {
    const base = pack.fileName.split(/[\\/]/).pop().replace(/\.(md|txt)$/i, '');
    if (base && base !== pack.id && !base.startsWith('_')) {
      warning(pack.info.id.line, `The pack id is "${pack.id}", but the file is named "${base}". Making them match keeps things easy to find.`);
    }
  }
}

function checkPassages(pack, error, warning) {
  for (const id of pack.passageOrder) {
    const p = pack.passages[id];
    const n = p.sentences.length;
    if (n && (n < 3 || n > 8)) {
      warning(p.line, `Passage ${id} has ${n} sentence${n === 1 ? '' : 's'}. Passages work best with 3 to 8.`);
    }
    for (const s of p.sentences) {
      if (looksLikeMoreThanOneSentence(s.text)) {
        warning(s.line, `This line in passage ${id} may hold more than one sentence. Put each sentence on its own line so students can tap it.`);
      }
    }
    if (p.sped) {
      if (p.sped.sentences.length < 2) {
        error(p.sped.line, `The SPED passage for ${id} needs at least 2 sentences.`);
      }
      for (const s of p.sped.sentences) {
        if (looksLikeMoreThanOneSentence(s.text)) {
          warning(s.line, `This line in the SPED passage for ${id} may hold more than one sentence. Put each sentence on its own line.`);
        }
      }
    }
  }
}

function requirePassage(item, pack, error, name) {
  if (!item.passage) {
    error(item.line, `${name(item)} needs a passage: line, like "passage: p1".`);
    return null;
  }
  const p = pack.passages[item.passage.id];
  if (!p) {
    const list = pack.passageOrder.join(', ') || 'none yet';
    error(item.passage.line, `${name(item)} uses passage ${item.passage.id}, but there is no passage with that name. Passages in this pack: ${list}.`);
    return null;
  }
  return p;
}

function checkEvidence(item, pack, error, warning, name) {
  const p = requirePassage(item, pack, error, name);
  if (!item.claim) error(item.line, `${name(item)} needs a claim: line.`);
  if (!item.answer && !item.answerInvalid) {
    error(item.line, `${name(item)} needs an answer: line with a sentence number, or the word none.`);
  }

  const answerOk = p && item.answer && (item.answer.none || inRange(item.answer.n, p.sentences.length));
  if (p && item.answer && !item.answer.none && !answerOk) {
    error(item.answer.line, `Evidence item ${item.id} points to sentence ${item.answer.n}, but passage ${p.id} only has ${p.sentences.length} sentences.`);
  }

  if (p && p.sped) {
    if (item.spedAnswer && !item.spedAnswer.none && !inRange(item.spedAnswer.n, p.sped.sentences.length)) {
      error(item.spedAnswer.line, `Evidence item ${item.id} has sped-answer ${item.spedAnswer.n}, but the SPED passage for ${p.id} only has ${p.sped.sentences.length} sentences.`);
    } else if (!item.spedAnswer && item.quiz && item.answer && !item.answer.none) {
      error(item.line, `${name(item)} is on the quiz, and passage ${p.id} has a SPED version, so it needs a sped-answer: line. Use the sentence number from the SPED passage, or none.`);
    }
  } else if (p && item.spedAnswer) {
    warning(item.spedAnswer.line, `The sped-answer for ${item.id} won't be used, because passage ${p.id} has no SPED passage.`);
  }

  // The claim should not copy its proof sentence word for word.
  if (answerOk && item.claim && !item.answer.none) {
    const proof = p.sentences[item.answer.n - 1];
    const run = longestCommonRun(item.claim.text, proof.text);
    if (run.length >= COPY_RUN_LIMIT) {
      warning(item.claim.line, `The claim for ${item.id} copies ${run.length} words in a row from sentence ${proof.n} ("${run.words.join(' ')}"). Reword it so students have to read, not just match words.`);
    }
  }
  if (p && p.sped && item.spedAnswer && !item.spedAnswer.none && inRange(item.spedAnswer.n, p.sped.sentences.length)) {
    const claim = item.spedClaim || item.claim;
    const proof = p.sped.sentences[item.spedAnswer.n - 1];
    const run = claim ? longestCommonRun(claim.text, proof.text) : { length: 0 };
    if (run.length >= COPY_RUN_LIMIT) {
      warning(claim.line, `The claim for ${item.id} copies ${run.length} words in a row from sentence ${proof.n} of the SPED passage ("${run.words.join(' ')}"). Reword it so students have to read.`);
    }
  }

  if (item.quiz && !item.card && item.answer && item.answer.none) {
    warning(item.line, `${item.id} is on the quiz but has no card: line, and "none" answers have no proof sentence to show. Add a card: line that teaches the idea, or its study card will be blank.`);
  }
}

function checkChoices(item, pack, error, warning, name) {
  if (item.type === 'headline') requirePassage(item, pack, error, name);
  if (item.type === 'question' && !item.question) {
    error(item.line, `${name(item)} needs a question: line.`);
  }
  if (item.type === 'vocab') {
    if (item.passage && !pack.passages[item.passage.id]) requirePassage(item, pack, error, name);
    if (!item.term) error(item.line, `${name(item)} needs a term: line with the word students will figure out.`);
    if (!item.sentence) error(item.line, `${name(item)} needs a sentence: line with the sentence the word appears in.`);
    if (item.term && item.sentence) {
      const sentenceWords = ` ${normalize(item.sentence.text)} `;
      if (!sentenceWords.includes(` ${normalize(item.term.text)} `)) {
        warning(item.term.line, `The word "${item.term.text}" doesn't appear in the sentence for ${item.id}. Check the spelling, or use the form of the word that is in the sentence.`);
      }
      const p = itemPassage(item, pack);
      if (p && item.sentence.n === undefined) {
        const inPassage = p.sentences.some(s => normalize(s.text) === normalize(item.sentence.text));
        if (!inPassage) {
          warning(item.sentence.line, `The sentence for ${item.id} doesn't match any sentence in passage ${p.id}. Copy it exactly, or write "sentence: 2" to use sentence 2.`);
        }
      }
    }
  }

  if (!item.correct) error(item.line, `${name(item)} needs a correct: line.`);
  const w = item.wrong.length;
  if (w < 2) {
    error(item.line, `${name(item)} has ${w} wrong choice${w === 1 ? '' : 's'}. Add wrong: lines so there are 2 or 3.`);
  } else if (w > 3) {
    error(item.wrong[3].line, `${name(item)} has ${w} wrong choices. Use 2 or 3, so there are 3 or 4 choices in all.`);
  }
  const marked = item.wrong.filter(x => x.drop);
  if (marked.length > 1) error(marked[1].line, `Only one wrong choice in ${item.id} can be marked [drop-for-sped].`);
  if (marked.length === 1 && w < 3) {
    warning(marked[0].line, `${item.id} only has ${w} wrong choices, so nothing gets dropped for SPED. The tag won't do anything.`);
  }
  if (item.spedWrong.length === 1 || item.spedWrong.length > 3) {
    error(item.spedWrong[0].line, `${name(item)} has ${item.spedWrong.length} sped-wrong lines. The SPED version shows 3 choices, so write 2 sped-wrong lines (or 3, and the last one gets dropped).`);
  }
  if (item.quiz && w === 2 && !item.spedWrong.length) {
    warning(item.line, `${name(item)} has only 3 choices, so its SPED version will show 2. Add one more wrong: line to keep SPED at 3.`);
  }

  // No choice listed twice.
  const all = [item.correct, ...item.wrong].filter(Boolean);
  const seen = new Map();
  for (const c of all) {
    const key = normalize(c.text);
    if (seen.has(key)) error(c.line, `"${c.text}" is listed twice in ${item.id} (also on line ${seen.get(key)}).`);
    else seen.set(key, c.line);
  }

  if (item.quiz && !item.card && item.type !== 'vocab') {
    warning(item.line, `${item.id} is on the quiz but has no card: line, so its study card will be blank. Add a card: line that teaches the idea the question tests.`);
  }
}

function checkSort(item, error, warning, name) {
  if (item.kind === 'order') {
    if (item.steps.length < 3) {
      error(item.line, `${name(item)} is a put-in-order sort, so it needs at least 3 step: lines, written in the correct order.`);
    } else if (item.steps.length > 8) {
      warning(item.line, `${name(item)} has ${item.steps.length} steps. More than 8 gets hard to read on the board.`);
    }
    if (item.columns.length) warning(item.columns[0].line, `${name(item)} is a put-in-order sort, so its column: lines won't be used.`);
  } else {
    const n = item.columns.length;
    if (n < 2 || n > 3) {
      error(item.line, `${name(item)} has ${n} column${n === 1 ? '' : 's'}. Use 2 or 3 column: lines.`);
    }
    for (const col of item.columns) {
      const count = item.cards.filter(c => c.column === col.label).length;
      if (count === 0) error(col.line, `Column "${col.label}" in sort ${item.id} has no cards. Add lines like "${col.label}: card text".`);
      else if (count === 1) warning(col.line, `Column "${col.label}" in sort ${item.id} has only 1 card. Two or more works better.`);
    }
    if (item.steps.length) warning(item.steps[0].line, `${name(item)} sorts into columns, so its step: lines won't be used. Add "kind: order" if you meant a put-in-order sort.`);
  }
  const seen = new Map();
  for (const c of [...item.cards, ...item.steps]) {
    const key = normalize(c.text);
    if (seen.has(key)) error(c.line, `The card "${c.text}" is listed twice in sort ${item.id} (also on line ${seen.get(key)}).`);
    else seen.set(key, c.line);
  }
}

function inRange(n, length) {
  return Number.isInteger(n) && n >= 1 && n <= length;
}

// ---------------------------------------------------------------------------
// Give-away check: no quiz item's answer should show up in another quiz item.

// What a student sees for one quiz item, split into parts.
function quizView(item, pack) {
  const p = itemPassage(item, pack);
  const question = [questionText(item), item.spedQuestion?.text, item.spedClaim?.text];
  const choices = [];
  let passageText = '';
  if (item.type === 'question' || item.type === 'headline' || item.type === 'vocab') {
    choices.push(item.correct?.text, item.spedCorrect?.text, ...item.wrong.map(w => w.text), ...item.spedWrong.map(w => w.text));
  }
  if (item.type === 'headline') question.push(HEADLINE_QUESTION);
  if (item.type === 'vocab') {
    if (item.term) question.push(vocabQuestion(item.term.text));
    if (item.sentence) question.push(item.sentence.text);
  }
  if ((item.type === 'evidence' || item.type === 'headline') && p) {
    passageText = sentencesText(p.sentences) + (p.sped ? ' ' + sentencesText(p.sped.sentences) : '');
  }
  if (item.type === 'sort') {
    question.push(...item.columns.map(c => c.label));
    choices.push(...item.cards.map(c => c.text), ...item.steps.map(s => s.text));
  }
  return {
    question: question.filter(Boolean).join(' '),
    choices: choices.filter(Boolean),
    passageId: p ? p.id : null,
    passageText,
  };
}

// The answer a quiz item is testing, as text. Evidence and sort items
// answer with a position, not text, so they can't leak this way.
function answerTexts(item) {
  if (item.type === 'question' || item.type === 'headline' || item.type === 'vocab') {
    return [item.correct, item.spedCorrect].filter(Boolean);
  }
  return [];
}

function phrase(text) {
  return normalize(text).replace(/^(the|a|an|to)\s+/, '');
}

function containsPhrase(haystack, needle) {
  if (!needle) return false;
  return ` ${normalize(haystack)} `.includes(` ${needle} `);
}

// Every piece of text in an item, for counting how common a word is.
function allItemText(item) {
  const parts = [
    item.question?.text, item.spedQuestion?.text, item.claim?.text, item.spedClaim?.text,
    item.correct?.text, item.spedCorrect?.text, item.term?.text, item.sentence?.text,
    item.title?.text, item.card?.text, item.why?.text,
    ...(item.wrong || []).map(w => w.text), ...(item.spedWrong || []).map(w => w.text),
    ...(item.columns || []).map(c => c.label), ...(item.cards || []).map(c => c.text),
    ...(item.steps || []).map(s => s.text),
  ];
  return parts.filter(Boolean).join(' ');
}

// Topic words show up all over a pack ("China" in a China unit). Seeing
// them in another item gives nothing away, so the key-word check skips them.
function topicWords(pack) {
  const docs = [
    ...pack.passageOrder.map(id => sentencesText(pack.passages[id].sentences)),
    ...pack.items.map(allItemText),
    pack.title || '',
  ];
  const counts = new Map();
  for (const doc of docs) {
    for (const k of keywords(doc)) counts.set(k, (counts.get(k) || 0) + 1);
  }
  const limit = Math.max(3, Math.ceil(docs.length * 0.2));
  return new Set([...counts].filter(([, n]) => n >= limit).map(([k]) => k));
}

function checkGiveAways(quizItems, pack, warning) {
  const views = new Map(quizItems.map(i => [i.id, quizView(i, pack)]));
  const common = topicWords(pack);
  for (const a of quizItems) {
    const answers = answerTexts(a);
    if (!answers.length) continue;
    const own = new Set(keywords([a.question?.text, ...(a.wrong || []).map(w => w.text)].filter(Boolean).join(' ')));
    for (const ans of answers) {
      const ph = phrase(ans.text);
      const hasContent = keywords(ans.text).length > 0 || ph.length >= 3;
      const key = keywords(ans.text).filter(k => !own.has(k) && !common.has(k));
      for (const b of quizItems) {
        if (b === a) continue;
        const v = views.get(b.id);
        const samePassage = a.passage && v.passageId === a.passage.id;
        const places = [
          { text: v.question, where: `the question for ${b.id}` },
          ...v.choices.map(c => ({ text: c, where: `a choice in ${b.id}` })),
        ];
        if (v.passageText && !samePassage) {
          places.push({ text: v.passageText, where: `passage ${v.passageId}, which the quiz shows with ${b.id}` });
        }

        let reported = false;
        if (hasContent) {
          for (const place of places) {
            if (containsPhrase(place.text, ph)) {
              warning(ans.line, `Possible give-away: the answer to ${a.id} ("${ans.text}") shows up in ${place.where}.`);
              reported = true;
              break;
            }
          }
        }
        if (reported || !key.length) continue;

        // Key words: most of the answer's important words appear in what B shows.
        const shown = new Set(keywords(v.question + (v.passageText && !samePassage ? ' ' + v.passageText : '')));
        const hits = key.filter(k => shown.has(k));
        const needed = key.length <= 2 ? key.length : Math.ceil(key.length * 0.6);
        if (hits.length >= needed) {
          const where = v.passageText && !samePassage ? `${b.id} (its question or passage ${v.passageId})` : `the question for ${b.id}`;
          warning(ans.line, `Possible give-away: key words from the answer to ${a.id} (${hits.join(', ')}) show up in ${where}.`);
        }
      }
    }
  }
}
