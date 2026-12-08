// Study cards: one card for every item on the quiz, in quiz order.
// Cards teach the idea a question tests. They never show letters or
// "the answer to question 3."

import { proofSentence, itemPassage, sentencesText } from '../pack/items.js';
import { fontFaceCss } from './fonts.js';

export function buildCards(pack) {
  const quizItems = pack.items.filter(i => i.quiz);
  return quizItems.map((item, index) => ({
    number: index + 1,
    total: quizItems.length,
    itemId: item.id,
    ...cardContent(item, pack),
  }));
}

function cardContent(item, pack) {
  const card = item.card ? item.card.text : null;

  if (item.type === 'vocab') {
    const term = item.term.text;
    return {
      kind: 'vocab',
      label: 'Key word',
      term,
      main: card || `“${term}” means ${item.correct.text}.`,
      sub: item.sentence.text,
      plain: card || `"${term}" means ${item.correct.text}.`,
    };
  }

  if (item.type === 'sort') {
    const title = item.title ? item.title.text : 'Sort these';
    if (item.kind === 'order') {
      return {
        kind: 'order',
        label: 'In order',
        main: title,
        steps: item.steps.map(s => s.text),
        plain: item.steps.map((s, i) => `${i + 1}. ${s.text}`).join(' '),
      };
    }
    return {
      kind: 'sort',
      label: 'Groups',
      main: title,
      columns: item.columns.map(c => ({
        label: c.label,
        cards: item.cards.filter(x => x.column === c.label).map(x => x.text),
      })),
      plain: item.columns
        .map(c => `${c.label}: ${item.cards.filter(x => x.column === c.label).map(x => x.text).join('; ')}`)
        .join('. '),
    };
  }

  if (card) {
    return { kind: 'fact', label: 'Remember', main: card, plain: card };
  }

  if (item.type === 'evidence') {
    const proof = proofSentence(item, pack);
    const p = itemPassage(item, pack);
    if (proof) {
      // The idea in big type, and the sentence that proves it underneath.
      return {
        kind: 'evidence',
        label: 'Remember',
        main: item.claim.text,
        sub: proof.text,
        source: p.title || null,
        plain: `${item.claim.text} The reading says: "${proof.text}"`,
      };
    }
  }

  if (item.type === 'headline') {
    const p = itemPassage(item, pack);
    return {
      kind: 'quote',
      label: 'From the reading',
      main: sentencesText(p.sentences),
      sub: p.title || null,
      plain: sentencesText(p.sentences),
    };
  }

  return {
    kind: 'missing',
    label: 'Card text missing',
    main: `Add a card: line to ${item.id} in the pack, then run the quiz command again.`,
    plain: '',
  };
}

// Straight quotes become curly quotes, which read better on a big screen.
export function smartQuotes(text) {
  return String(text)
    .replace(/(^|[\s([{\u2014-])"/g, '$1\u201C')
    .replace(/"/g, '\u201D')
    .replace(/(^|[\s([{])'/g, '$1\u2018')
    .replace(/'/g, '\u2019');
}

const esc = s =>
  smartQuotes(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Bold the key word inside its sentence (B&W safe: bold and underline, no color).
function markTerm(sentence, term) {
  const i = sentence.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return esc(sentence);
  return `${esc(sentence.slice(0, i))}<strong class="term-in-sentence">${esc(sentence.slice(i, i + term.length))}</strong>${esc(sentence.slice(i + term.length))}`;
}

function cardBody(card) {
  switch (card.kind) {
    case 'vocab':
      return `
        <div class="term">${esc(card.term)}</div>
        <div class="main fit">${esc(card.main)}</div>
        <div class="sub">“${markTerm(card.sub, card.term)}”</div>`;
    case 'evidence':
      return `
        <div class="main fit">${esc(card.main)}</div>
        <div class="sub">From the reading${card.source ? ` (${esc(card.source)})` : ''}: \u201C${esc(card.sub)}\u201D</div>`;
    case 'quote':
      return `
        <div class="main fit quote"><span class="mark">“</span>${esc(card.main)}”</div>
        ${card.sub ? `<div class="sub">${esc(card.sub)}</div>` : ''}`;
    case 'order':
      return `
        <div class="title">${esc(card.main)}</div>
        <ol class="steps fit">${card.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>`;
    case 'sort':
      return `
        <div class="title">${esc(card.main)}</div>
        <div class="columns fit">${card.columns
          .map(c => `<div class="column"><div class="column-label">${esc(c.label)}</div><ul>${c.cards.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`)
          .join('')}</div>`;
    default:
      return `<div class="main fit">${esc(card.main)}</div>`;
  }
}

// All cards as one web page. Each card is 1280 x 720 (16:9).
export function cardsHtml(cards, pack) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Study cards: ${esc(pack.title)}</title>
<style>
${fontFaceCss()}
@page { size: 1280px 720px; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { font-family: 'Atkinson Hyperlegible', Arial, sans-serif; color: #000; }
.card {
  width: 1280px; height: 720px; padding: 40px 64px 48px;
  display: flex; flex-direction: column; overflow: hidden;
  page-break-after: always; break-after: page; background: #fff;
}
.card:last-child { page-break-after: auto; break-after: auto; }
.top {
  display: flex; justify-content: space-between; align-items: baseline;
  font-size: 28px; font-weight: 700; padding-bottom: 14px; border-bottom: 6px solid #000;
}
.label { font-size: 34px; font-weight: 700; margin: 30px 0 10px; letter-spacing: 0.02em; }
.label::before { content: '■'; margin-right: 14px; }
.body { flex: 1; display: flex; flex-direction: column; justify-content: center; min-height: 0; }
.main { font-size: 92px; line-height: 1.18; font-weight: 700; }
.quote .mark { font-size: 1.1em; margin-right: 0.05em; }
.term { font-size: 96px; font-weight: 700; text-decoration: underline; text-decoration-thickness: 8px; text-underline-offset: 14px; margin-bottom: 28px; }
.sub { font-size: 38px; line-height: 1.3; margin-top: 28px; padding-left: 24px; border-left: 8px solid #000; }
.term-in-sentence { text-decoration: underline; text-decoration-thickness: 4px; }
.title { font-size: 52px; font-weight: 700; margin-bottom: 24px; }
.steps { font-size: 56px; line-height: 1.25; margin: 0; padding-left: 1.6em; font-weight: 700; }
.steps li { margin-bottom: 0.3em; padding-left: 0.2em; }
.columns { display: flex; gap: 36px; font-size: 44px; line-height: 1.25; }
.column { flex: 1; border: 6px solid #000; }
.column-label { font-weight: 700; padding: 14px 20px; border-bottom: 6px solid #000; font-size: 1.15em; }
.column ul { margin: 0; padding: 16px 20px 16px 1.4em; }
.column li { margin-bottom: 0.35em; }
</style>
</head>
<body>
${cards
  .map(
    card => `<section class="card" data-card="${card.number}">
  <div class="top"><span>${esc(pack.course)} · ${esc(pack.title)}</span><span>Card ${card.number} of ${card.total}</span></div>
  <div class="label">${esc(card.label)}</div>
  <div class="body">${cardBody(card)}</div>
</section>`
  )
  .join('\n')}
<script>
// Shrink the big text on any card until it fits.
window.fitCards = function () {
  var problems = [];
  document.querySelectorAll('.card').forEach(function (card) {
    var body = card.querySelector('.body');
    var fit = card.querySelector('.fit');
    if (!fit) return;
    var size = parseFloat(getComputedStyle(fit).fontSize);
    var min = 40;
    while (body.scrollHeight > body.clientHeight + 1 && size > min) {
      size -= 2;
      fit.style.fontSize = size + 'px';
    }
    if (body.scrollHeight > body.clientHeight + 1) problems.push(card.getAttribute('data-card'));
  });
  return problems;
};
</script>
</body>
</html>`;
}
