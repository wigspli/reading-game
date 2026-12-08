// Evidence Hunt: read the passage, then tap the sentence that proves the claim.
// The only way to answer is to pick a sentence, so reading is the move.

import { icon } from '../icons.js';
import { esc } from '../ui.js';

export const NO_EVIDENCE_LABEL = 'No evidence';

export function evidencePassage(item, pack) {
  return pack.passages[item.passage.id];
}

function sentenceState(n, answer) {
  if (!answer) return '';
  const isProof = answer.right === n;
  const picked = answer.choice === n;
  if (isProof && picked) return 'proof picked';
  if (isProof) return 'proof';
  if (picked) return 'wrong-pick';
  return 'faded';
}

function badge(state) {
  if (state === 'proof picked') return `<span class="badge badge-proof">${icon('check')}<span>You found it</span></span>`;
  if (state === 'proof') return `<span class="badge badge-proof">${icon('check')}<span>Proof</span></span>`;
  if (state === 'wrong-pick') return `<span class="badge badge-wrong">${icon('x')}<span>Your pick</span></span>`;
  return '';
}

export function evidenceHtml(item, pack, answer, { readAloud, board = false }) {
  const p = evidencePassage(item, pack);
  const columns = p.sentences.length >= 5 ? 2 : 1;
  const perColumn = Math.ceil(p.sentences.length / columns);
  const sentenceButtons = p.sentences
    .map(s => {
      const state = sentenceState(s.n, answer);
      return `<button class="sentence ${state}" data-action="pick" data-choice="${s.n}" data-say="${esc(s.text)}" ${answer ? 'disabled' : ''}>
        <span class="num" aria-hidden="true">${s.n}</span>
        <span class="text"><span class="sr">Sentence ${s.n}. </span>${esc(s.text)}</span>
        ${badge(state)}
      </button>`;
    });
  // Sentences run down the first column, then the second, in reading order.
  const sentences = Array.from({ length: columns }, (_, c) =>
    `<div class="col">${sentenceButtons.slice(c * perColumn, (c + 1) * perColumn).join('')}</div>`
  ).join('');

  const noneState = sentenceState('none', answer);
  return {
    claim: `<div class="claim" role="region" aria-label="Claim">
        <div class="claim-label">${icon('search')}<span>Claim</span></div>
        <div class="claim-text">${esc(item.claim.text)}</div>
      </div>`,
    // On the board, the passage gets every bit of room: no title row, and the
    // read-aloud button moves up to the top bar.
    readButton: readAloud ? `<button class="read-aloud" data-action="read">${icon('speaker')}<span>Read aloud</span></button>` : '',
    passage: `<div class="passage-wrap">
        ${board ? '' : `<div class="passage-head">
          <span class="passage-title">${esc(p.title || 'Read the passage')}</span>
          ${readAloud ? `<button class="read-aloud" data-action="read">${icon('speaker')}<span>Read aloud</span></button>` : ''}
        </div>`}
        <div class="passage cols-${columns} fit-area" data-fit-max="50" data-fit-min="40">${sentences}</div>
      </div>`,
    noEvidence: `<button class="no-evidence ${noneState}" data-action="pick" data-choice="none" ${answer ? 'disabled' : ''}>
        ${icon('none')}<span>${NO_EVIDENCE_LABEL}</span>${badge(noneState)}
      </button>`,
    sentenceTexts: p.sentences.map(s => s.text),
  };
}

// The words a student sees after answering. Every miss teaches.
export function evidenceFeedback(item, answer) {
  const rightText = answer.right === 'none' ? 'No sentence proves this claim.' : `Sentence ${answer.right} proves it.`;
  let headline;
  let kind;
  if (answer.correct) {
    headline = answer.right === 'none' ? 'Yes! No sentence proves this claim.' : `Yes! Sentence ${answer.right} proves it.`;
    kind = 'right';
  } else if (answer.timedOut) {
    headline = `Time's up. ${rightText}`;
    kind = 'reveal';
  } else if (answer.revealed) {
    headline = `Here's the answer. ${rightText}`;
    kind = 'reveal';
  } else {
    headline = `Not quite. ${rightText}`;
    kind = 'wrong';
  }
  return { kind, headline, why: item.why ? item.why.text : '' };
}

// The shared shape every round returns to the game screen.
export function evidenceView(item, pack, answer, work, opts) {
  const parts = evidenceHtml(item, pack, answer, opts);
  return {
    top: parts.claim,
    body: parts.passage,
    action: parts.noEvidence,
    readButton: parts.readButton,
    instruction: 'Tap the sentence that proves the claim. If no sentence proves it, tap <strong>No evidence</strong>.',
  };
}
