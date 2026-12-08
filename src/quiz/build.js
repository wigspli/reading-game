// Turns a checked pack into two quizzes: regular and SPED.
// Both quizzes have the same items in the same order. Every question
// knows which pack item it came from, so study cards can match it.

import { NO_EVIDENCE, droppedWrongIndex, itemPassage, questionText, sentencesText } from '../pack/items.js';
import { assignPositions, makeRandom, pickSome, shuffle, spreadOut } from './random.js';

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const SPED_VERSION_NAME = 'Version B';

const ORDER_JOIN = '  →  ';

function sentenceChoice(s) {
  return `Sentence ${s.n}: ${s.text}`;
}

function numberedPassage(sentences) {
  return sentences.map(s => `${s.n}. ${s.text}`).join('\n');
}

// Raw question: the right answer and the wrong ones, before shuffling.
// { itemId, title, help, correct, wrong[], fixedChoices?, fixedCorrect?, feedback }

function evidenceRaw(item, pack, sped, random) {
  const p = itemPassage(item, pack);
  const useSped = sped && p.sped;
  const sentences = useSped ? p.sped.sentences : p.sentences;
  const answer = useSped ? item.spedAnswer || (item.answer.none ? item.answer : null) : item.answer;
  const claim = (sped && item.spedClaim ? item.spedClaim : item.claim).text;
  const wrongCount = sped ? 2 : 3;

  let correct;
  let wrong;
  if (answer.none) {
    correct = NO_EVIDENCE;
    wrong = pickSome(sentences, wrongCount, random).sort((a, b) => a.n - b.n).map(sentenceChoice);
  } else {
    const proof = sentences[answer.n - 1];
    correct = sentenceChoice(proof);
    const others = pickSome(sentences.filter(s => s.n !== answer.n), wrongCount - 1, random);
    wrong = [NO_EVIDENCE, ...others.sort((a, b) => a.n - b.n).map(sentenceChoice)];
  }
  return {
    title: `Which sentence proves this claim? “${claim}”`,
    help: `Read the passage. Then pick the sentence that proves the claim. If no sentence proves it, pick "${NO_EVIDENCE}."\n\n${numberedPassage(sentences)}`,
    correct,
    wrong,
  };
}

function choiceRaw(item, pack, sped) {
  let wrong;
  if (sped) {
    if (item.spedWrong.length) {
      wrong = item.spedWrong.slice(0, 2).map(w => w.text);
    } else {
      const drop = droppedWrongIndex(item);
      const keep = item.wrong.filter((_, i) => i !== (drop >= 0 ? drop : item.wrong.length - 1));
      wrong = keep.map(w => w.text);
    }
  } else {
    wrong = item.wrong.map(w => w.text);
  }
  const correct = (sped && item.spedCorrect ? item.spedCorrect : item.correct).text;
  let help = null;
  if (item.type === 'headline') {
    const p = itemPassage(item, pack);
    help = `Read the passage.\n\n${sentencesText(sped && p.sped ? p.sped.sentences : p.sentences)}`;
  }
  if (item.type === 'vocab') {
    help = `“${item.sentence.text}”`;
  }
  return { title: questionText(item, { sped }), help, correct, wrong };
}

function sortRaws(item, sped, random) {
  if (item.kind === 'columns') {
    const labels = item.columns.map(c => c.label);
    return spreadOut(item.cards, c => c.column, random).map(card => ({
      title: `Which group does this belong in? “${card.text}”`,
      help: item.title ? item.title.text : null,
      fixedChoices: labels,
      fixedCorrect: labels.indexOf(card.column),
      correct: card.column,
      wrong: labels.filter(l => l !== card.column),
    }));
  }
  // Put-in-order sort: one question, "which list is in the right order?"
  const steps = item.steps.map(s => s.text);
  const right = steps.join(ORDER_JOIN);
  const wanted = sped ? 2 : 3;
  const wrong = new Set();
  let guard = 0;
  while (wrong.size < wanted && guard++ < 500) {
    const order = shuffle(steps, random).join(ORDER_JOIN);
    if (order !== right) wrong.add(order);
  }
  return [{
    title: item.title ? `${item.title.text}: Which list shows the right order?` : 'Which list shows the right order?',
    help: null,
    correct: right,
    wrong: [...wrong],
  }];
}

function buildVersion(pack, sped) {
  const random = makeRandom(`${pack.id}:${sped ? 'sped' : 'regular'}`);
  const quizItems = pack.items.filter(i => i.quiz);

  // 1. Raw questions, in quiz order.
  const raws = [];
  quizItems.forEach((item, itemIndex) => {
    let list;
    if (item.type === 'evidence') list = [evidenceRaw(item, pack, sped, random)];
    else if (item.type === 'sort') list = sortRaws(item, sped, random);
    else list = [choiceRaw(item, pack, sped)];
    for (const raw of list) raws.push({ ...raw, itemId: item.id, itemType: item.type, cardNumber: itemIndex + 1 });
  });

  // 2. Where each correct answer goes.
  const positions = assignPositions(
    raws.map(r => (r.fixedChoices ? { fixed: r.fixedCorrect } : { size: r.wrong.length + 1 })),
    random
  );

  // 3. Fill in the choices.
  const questions = raws.map((raw, i) => {
    let choices;
    if (raw.fixedChoices) {
      choices = raw.fixedChoices;
    } else {
      const wrong = shuffle(raw.wrong, random);
      choices = [];
      for (let slot = 0; slot < raw.wrong.length + 1; slot++) {
        choices.push(slot === positions[i] ? raw.correct : wrong.shift());
      }
    }
    return {
      number: i + 1,
      itemId: raw.itemId,
      itemType: raw.itemType,
      cardNumber: raw.cardNumber,
      title: raw.title,
      help: raw.help,
      choices,
      correct: positions[i],
      letter: LETTERS[positions[i]],
      correctText: choices[positions[i]],
      points: 1,
    };
  });

  return {
    key: sped ? 'sped' : 'regular',
    label: sped ? 'SPED' : 'Regular',
    formTitle: `${pack.course} Quiz: ${pack.title}${sped ? ` (${SPED_VERSION_NAME})` : ''}`,
    description: 'Read each question carefully. Then pick the best answer.',
    questions,
  };
}

export function buildQuiz(pack) {
  return {
    packId: pack.id,
    course: pack.course,
    title: pack.title,
    regular: buildVersion(pack, false),
    sped: buildVersion(pack, true),
  };
}
