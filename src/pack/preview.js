// A readable printout of a pack, with numbered sentences, so you can
// check your answer numbers by eye.

import { TYPE_NAMES } from './parse.js';
import { droppedWrongIndex, itemPassage, questionText } from './items.js';

const INDENT = '    ';

function where(item) {
  const on = [];
  if (item.quiz) on.push('quiz');
  if (item.game && item.type !== 'question') on.push('game');
  return on.length ? `on: ${on.join(' + ')}` : 'on: nothing yet';
}

function sentenceRef(passage, answer, sped = false) {
  if (!answer) return '(missing)';
  if (answer.none) return 'none (No evidence)';
  const list = sped ? passage?.sped?.sentences : passage?.sentences;
  const s = list ? list[answer.n - 1] : null;
  return s ? `sentence ${answer.n}: "${s.text}"` : `sentence ${answer.n} (not found!)`;
}

export function formatPreview(pack) {
  const out = [];
  const bar = '='.repeat(64);
  out.push(bar);
  out.push(`${pack.course || '???'}  |  ${pack.id || '(no id)'}`);
  out.push(pack.title || '(no title)');
  out.push(bar);

  for (const id of pack.passageOrder) {
    const p = pack.passages[id];
    out.push('');
    out.push(`PASSAGE ${p.id}${p.title ? `: ${p.title}` : ''}   (line ${p.line})`);
    for (const s of p.sentences) out.push(`${INDENT}${String(s.n).padStart(2)}  ${s.text}`);
    if (p.sped) {
      out.push(`${INDENT}SPED version (line ${p.sped.line}):`);
      for (const s of p.sped.sentences) out.push(`${INDENT}${String(s.n).padStart(2)}  ${s.text}`);
    }
  }

  for (const item of pack.items) {
    out.push('');
    const label = item.type === 'sort' && item.kind === 'order' ? 'ORDER SORT' : TYPE_NAMES[item.type].replace(' item', '').toUpperCase();
    out.push(`${label} ${item.id}   ${where(item)}   (line ${item.line})`);

    if (item.type === 'evidence') {
      const p = itemPassage(item, pack);
      out.push(`${INDENT}Passage: ${item.passage ? item.passage.id : '(missing)'}`);
      out.push(`${INDENT}Claim:   ${item.claim ? item.claim.text : '(missing)'}`);
      if (item.spedClaim) out.push(`${INDENT}SPED claim: ${item.spedClaim.text}`);
      out.push(`${INDENT}Answer:  ${sentenceRef(p, item.answer)}`);
      if (p?.sped) {
        const a = item.spedAnswer || (item.answer?.none ? item.answer : null);
        out.push(`${INDENT}SPED:    ${sentenceRef(p, a, true)}`);
      }
    }

    if (item.type === 'headline' || item.type === 'vocab' || item.type === 'question') {
      if (item.type === 'headline') out.push(`${INDENT}Passage: ${item.passage ? item.passage.id : '(missing)'}`);
      if (item.type === 'vocab') {
        out.push(`${INDENT}Term:     ${item.term ? item.term.text : '(missing)'}`);
        out.push(`${INDENT}Sentence: ${item.sentence ? item.sentence.text : '(missing)'}`);
      }
      out.push(`${INDENT}Q: ${questionText(item) || '(missing)'}`);
      if (item.spedQuestion) out.push(`${INDENT}SPED Q: ${item.spedQuestion.text}`);
      out.push(`${INDENT}[correct] ${item.correct ? item.correct.text : '(missing)'}`);
      if (item.spedCorrect) out.push(`${INDENT}[SPED correct] ${item.spedCorrect.text}`);
      const drop = item.spedWrong.length ? -1 : droppedWrongIndex(item);
      item.wrong.forEach((w, i) => out.push(`${INDENT}[wrong]   ${w.text}${i === drop ? '   (cut on SPED)' : ''}`));
      item.spedWrong.forEach(w => out.push(`${INDENT}[SPED wrong] ${w.text}`));
    }

    if (item.type === 'sort') {
      if (item.title) out.push(`${INDENT}Title: ${item.title.text}`);
      if (item.kind === 'order') {
        item.steps.forEach((s, i) => out.push(`${INDENT}${String(i + 1).padStart(2)}  ${s.text}`));
      } else {
        for (const col of item.columns) {
          out.push(`${INDENT}${col.label}:`);
          for (const c of item.cards.filter(c => c.column === col.label)) out.push(`${INDENT}${INDENT}- ${c.text}`);
        }
      }
    }

    if (item.why) out.push(`${INDENT}Why:  ${item.why.text}`);
    if (item.card) out.push(`${INDENT}Card: ${item.card.text}`);
  }

  out.push('');
  out.push('-'.repeat(64));
  out.push(formatSummary(pack));
  return out.join('\n');
}

export function formatSummary(pack) {
  const count = type => pack.items.filter(i => i.type === type).length;
  const none = pack.items.filter(i => i.type === 'evidence' && i.answer?.none).length;
  const quiz = pack.items.filter(i => i.quiz).length;
  const game = pack.items.filter(i => i.game && i.type !== 'question').length;
  return [
    `${pack.passageOrder.length} passages | ${count('evidence')} evidence (${none} "no evidence") | ${count('headline')} headline | ${count('vocab')} vocab | ${count('sort')} sort | ${count('question')} questions`,
    `On the quiz: ${quiz} items     In the game: ${game} items`,
  ].join('\n');
}

export function formatProblems(problems) {
  if (!problems.length) return 'No problems found.';
  return problems
    .map(p => `${p.level === 'error' ? 'ERROR  ' : 'warning'}  Line ${p.line}: ${p.message}`)
    .join('\n');
}
