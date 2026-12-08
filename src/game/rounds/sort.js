// Sort It: put cards into groups, or put them in order.
// Every card can be dragged, or tapped and then dropped with a second tap,
// because dragging is unreliable on Smart Boards.

import { icon } from '../icons.js';
import { attr, esc } from '../ui.js';

// Where each card is right now. After answering, show the student's sort
// with marks. After a reveal, show the right sort.
function layout(item, answer, work) {
  if (answer && !answer.choice) {
    return item.kind === 'order' ? { slots: answer.right } : { placements: answer.right };
  }
  if (answer) return answer.choice;
  return item.kind === 'order' ? { slots: work.slots } : { placements: work.placements };
}

function cardButton(item, i, work, answer, mark) {
  const text = item.kind === 'order' ? item.steps[i].text : item.cards[i].text;
  const selected = !answer && work.selected === i;
  let badge = '';
  let state = '';
  if (answer && mark === true) {
    state = 'proof';
    badge = `<span class="badge badge-proof">${icon('check')}<span>Right</span></span>`;
  } else if (answer && mark === false) {
    state = 'wrong-pick';
    const goes = item.kind === 'order' ? `Goes in spot ${i + 1}` : `Goes in: ${item.cards[i].column}`;
    badge = `<span class="badge badge-wrong">${icon('x')}<span>${esc(goes)}</span></span>`;
  } else if (selected) {
    state = 'selected';
    badge = `<span class="badge badge-selected">${icon('hand')}<span>Picked</span></span>`;
  }
  return `<button class="sort-card ${state}" data-action="card" data-card="${i}" ${answer ? 'disabled' : `data-drag="${i}"`}>
    <span class="text">${esc(text)}</span>${badge}
  </button>`;
}

function trayHtml(cards, work, answer, item) {
  const order = work.trayOrder.filter(i => cards.includes(i));
  return `<div class="tray ${answer ? 'done' : ''}" data-action="drop" data-target="tray">
    <div class="area-label">${icon('cards')}<span>${order.length ? 'Cards to sort' : answer ? 'All sorted' : 'All cards are placed. Tap Check when you are ready.'}</span></div>
    <div class="tray-cards">${order.map(i => cardButton(item, i, work, answer, null)).join('')}</div>
  </div>`;
}

export function sortView(item, pack, answer, work) {
  const now = layout(item, answer, work);
  const marks = answer && answer.choice ? answer.marks : null;
  const title = item.title ? item.title.text : item.kind === 'order' ? 'Put these in order' : 'Sort these cards';
  const task = item.kind === 'order'
    ? 'Tap a card. Then tap the spot where it goes. Or drag it.'
    : 'Tap a card. Then tap the group where it belongs. Or drag it.';

  let body;
  let allPlaced;
  if (item.kind === 'order') {
    const placed = new Set(now.slots.filter(c => c !== null));
    const loose = item.steps.map((_, i) => i).filter(i => !placed.has(i));
    allPlaced = loose.length === 0;
    body = `<div class="sort-body order fit-area" data-fit-max="40" data-fit-min="32">
      ${trayHtml(loose, work, answer, item)}
      <ol class="slots">${now.slots
        .map((card, s) => `<li class="slot ${card === null ? 'empty' : ''}" data-action="drop" data-target="slot:${s}">
          <span class="slot-num" aria-hidden="true">${s + 1}</span>
          ${card === null ? '<span class="slot-empty">Empty spot</span>' : cardButton(item, card, work, answer, marks ? marks[s] : null)}
        </li>`)
        .join('')}</ol>
    </div>`;
  } else {
    const loose = item.cards.map((_, i) => i).filter(i => now.placements[i] === null);
    allPlaced = loose.length === 0;
    body = `<div class="sort-body columns-${item.columns.length} fit-area" data-fit-max="40" data-fit-min="32">
      ${trayHtml(loose, work, answer, item)}
      <div class="groups">${item.columns
        .map(col => `<div class="group" data-action="drop" data-target="col:${attr(col.label)}">
          <div class="group-label">${esc(col.label)}</div>
          <div class="group-cards">${item.cards
            .map((_, i) => i)
            .filter(i => now.placements[i] === col.label)
            .map(i => cardButton(item, i, work, answer, marks ? marks[i] : null))
            .join('')}</div>
        </div>`)
        .join('')}</div>
    </div>`;
  }

  return {
    top: `<div class="round-band">
        <span class="round-name">${icon('cards')}<span>Sort It</span></span>
        <span class="round-task"><strong>${esc(title)}</strong></span>
      </div>`,
    body,
    action: answer
      ? ''
      : `<button class="check-btn" data-action="check-sort" ${allPlaced ? '' : 'disabled'}>${icon('check')}<span>Check</span></button>`,
    readButton: '',
    instruction: allPlaced ? 'All set. Tap Check to see how you did.' : task,
  };
}

export function sortFeedback(item, answer) {
  const what = item.kind === 'order' ? 'Everything is in the right order.' : 'Every card is in the right group.';
  const why = item.why?.text || '';
  if (answer.correct) return { kind: 'right', headline: `Yes! ${what}`, why };
  if (answer.timedOut) return { kind: 'reveal', headline: "Time's up. Here is where every card goes.", why };
  if (answer.revealed) return { kind: 'reveal', headline: 'Here is where every card goes.', why };
  return {
    kind: 'wrong',
    headline: `You got ${answer.rightCount} of ${answer.total} right.`,
    why: why || 'Look at the cards with an X to see where they go.',
  };
}

// Move the picked card. target is "tray", "col:<label>", or "slot:<n>".
export function placeCard(item, work, card, target) {
  if (item.kind === 'order') {
    const from = work.slots.indexOf(card);
    if (target === 'tray') {
      if (from >= 0) work.slots[from] = null;
      return;
    }
    const to = Number(target.slice(5));
    const occupant = work.slots[to];
    if (from >= 0) work.slots[from] = occupant !== null && occupant !== card ? occupant : null;
    work.slots[to] = card;
    return;
  }
  work.placements[card] = target === 'tray' ? null : target.slice(4);
}

// A fresh start for one sort item.
export function newSortWork(item, random = Math.random) {
  const n = item.kind === 'order' ? item.steps.length : item.cards.length;
  let order = shuffleIndexes(n, random);
  // Never start an order sort already in the right order.
  if (item.kind === 'order') {
    let guard = 0;
    while (order.every((v, i) => v === i) && guard++ < 20) order = shuffleIndexes(n, random);
  }
  return {
    selected: null,
    trayOrder: order,
    placements: item.kind === 'order' ? null : new Array(n).fill(null),
    slots: item.kind === 'order' ? new Array(n).fill(null) : null,
  };
}

function shuffleIndexes(n, random) {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function sortChoice(item, work) {
  return item.kind === 'order' ? { slots: [...work.slots] } : { placements: [...work.placements] };
}
