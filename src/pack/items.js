// Helpers that describe items the same way everywhere: the checker,
// the quiz, the study cards, and the game.

export const HEADLINE_QUESTION = 'Which headline fits this passage best?';
export const NO_EVIDENCE = 'No evidence';

export function vocabQuestion(term) {
  return `In this sentence, what does \u201C${term}\u201D mean?`;
}

export function evidenceQuestion(claim) {
  return `Which sentence proves this claim? ${claim}`;
}

// The passage an item shows, or null.
export function itemPassage(item, pack) {
  return item.passage ? pack.passages[item.passage.id] || null : null;
}

// The question text a student reads for an item (regular version).
export function questionText(item, { sped = false } = {}) {
  const pick = (spedField, field) => (sped && spedField ? spedField.text : field ? field.text : '');
  switch (item.type) {
    case 'question':
      return pick(item.spedQuestion, item.question);
    case 'headline':
      return pick(item.spedQuestion, item.question) || HEADLINE_QUESTION;
    case 'vocab':
      return pick(item.spedQuestion, item.question) || (item.term ? vocabQuestion(item.term.text) : '');
    case 'evidence':
      return evidenceQuestion(pick(item.spedClaim, item.claim));
    case 'sort':
      return item.title ? item.title.text : '';
    default:
      return '';
  }
}

// Which wrong choice the SPED version leaves out: the one marked
// [drop-for-sped], or else the last one.
export function droppedWrongIndex(item) {
  if (!item.wrong || item.wrong.length < 3) return -1;
  const marked = item.wrong.findIndex(w => w.drop);
  return marked >= 0 ? marked : item.wrong.length - 1;
}

// Proof sentence for an evidence item, or null for "none".
export function proofSentence(item, pack, { sped = false } = {}) {
  const p = itemPassage(item, pack);
  if (!p) return null;
  if (sped && p.sped) {
    const a = item.spedAnswer || (item.answer && item.answer.none ? item.answer : null);
    if (!a || a.none) return null;
    return p.sped.sentences[a.n - 1] || null;
  }
  if (!item.answer || item.answer.none) return null;
  return p.sentences[item.answer.n - 1] || null;
}

export function sentencesText(sentences) {
  return sentences.map(s => s.text).join(' ');
}
