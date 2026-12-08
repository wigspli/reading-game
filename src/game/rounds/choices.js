// Headline Desk and bonus words: read, then pick one choice.
// The choice buttons are shared by both.

import { icon } from '../icons.js';
import { esc } from '../ui.js';
import { HEADLINE_QUESTION, vocabQuestion } from '../../pack/items.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function choiceState(text, answer) {
  if (!answer) return '';
  const isRight = text === answer.right;
  const picked = answer.choice === text;
  if (isRight && picked) return 'proof picked';
  if (isRight) return 'proof';
  if (picked) return 'wrong-pick';
  return 'faded';
}

function badge(state, rightLabel) {
  if (state === 'proof picked') return `<span class="badge badge-proof">${icon('check')}<span>You got it</span></span>`;
  if (state === 'proof') return `<span class="badge badge-proof">${icon('check')}<span>${rightLabel}</span></span>`;
  if (state === 'wrong-pick') return `<span class="badge badge-wrong">${icon('x')}<span>Your pick</span></span>`;
  return '';
}

function choiceGrid(choices, answer, rightLabel) {
  return `<div class="choice-grid">${choices
    .map((text, i) => {
      const state = choiceState(text, answer);
      return `<button class="choice-card ${state}" data-action="choose" data-index="${i}" ${answer ? 'disabled' : ''}>
        <span class="letter" aria-hidden="true">${LETTERS[i]}</span>
        <span class="text">${esc(text)}</span>
        ${badge(state, rightLabel)}
      </button>`;
    })
    .join('')}</div>`;
}

function readButton(readAloud) {
  return readAloud ? `<button class="read-aloud" data-action="read">${icon('speaker')}<span>Read aloud</span></button>` : '';
}

export function headlineView(item, pack, answer, work, { readAloud }) {
  const p = pack.passages[item.passage.id];
  const question = item.question ? item.question.text : HEADLINE_QUESTION;
  return {
    top: `<div class="round-band">
        <span class="round-name">${icon('news')}<span>Headline Desk</span></span>
        <span class="round-task">${esc(question)}</span>
      </div>`,
    body: `<div class="choice-body fit-area" data-fit-max="48" data-fit-min="40">
        <div class="story">${p.sentences.map(s => `<span class="story-sentence" data-say="${esc(s.text)}">${esc(s.text)}</span>`).join(' ')}</div>
        ${choiceGrid(work.choices, answer, 'Best headline')}
      </div>`,
    action: '',
    readButton: readButton(readAloud),
    instruction: 'Read the whole story. Then tap the headline that fits it best.',
  };
}

// Put the key word in bold and underlined inside its sentence.
function markTerm(sentence, term) {
  const i = sentence.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return esc(sentence);
  return `${esc(sentence.slice(0, i))}<strong class="term">${esc(sentence.slice(i, i + term.length))}</strong>${esc(sentence.slice(i + term.length))}`;
}

export function vocabView(item, pack, answer, work, { readAloud }) {
  const term = item.term.text;
  const question = item.question ? item.question.text : vocabQuestion(term);
  return {
    top: `<div class="round-band bonus">
        <span class="round-name">${icon('star')}<span>Bonus word</span></span>
        <span class="round-task">Read the sentence. Use it to figure out the word.</span>
      </div>`,
    body: `<div class="choice-body vocab fit-area" data-fit-max="64" data-fit-min="48">
        <blockquote class="vocab-sentence" data-say="${esc(item.sentence.text)}">“${markTerm(item.sentence.text, term)}”</blockquote>
        <div class="vocab-question">${esc(question)}</div>
        ${choiceGrid(work.choices, answer, 'Right meaning')}
      </div>`,
    action: '',
    readButton: readButton(readAloud),
    instruction: 'Tap the meaning that fits this sentence.',
  };
}

const HEADLINE_TIP = 'A good headline fits the whole story, not just one part.';

export function headlineFeedback(item, answer) {
  const why = item.why?.text || '';
  if (answer.correct) return { kind: 'right', headline: 'Yes! That headline fits the whole story.', why };
  if (answer.timedOut) return { kind: 'reveal', headline: "Time's up. The best headline is marked.", why: why || HEADLINE_TIP };
  if (answer.revealed) return { kind: 'reveal', headline: 'Here is the best headline.', why: why || HEADLINE_TIP };
  return { kind: 'wrong', headline: 'Not quite. The best headline is marked.', why: why || HEADLINE_TIP };
}

export function vocabFeedback(item, answer) {
  const meaning = `Here, “${item.term.text}” means ${item.correct.text}.`;
  if (answer.correct) return { kind: 'right', headline: `Yes! ${meaning}`, why: item.why?.text || '' };
  if (answer.timedOut) return { kind: 'reveal', headline: `Time's up. ${meaning}`, why: item.why?.text || '' };
  if (answer.revealed) return { kind: 'reveal', headline: meaning, why: item.why?.text || '' };
  return { kind: 'wrong', headline: `Not quite. ${meaning}`, why: item.why?.text || '' };
}
