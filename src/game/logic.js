// Game rules that don't touch the screen, so they can be tested.

export const COURSE_NAMES = {
  SS6: '6th Grade Social Studies',
  SS7: '7th Grade Social Studies',
  SS8: '8th Grade Social Studies',
};

// Round types, in the order they show on the home screen.
export const ROUNDS = [
  { id: 'evidence', name: 'Evidence Hunt', blurb: 'Find the sentence that proves it.', types: ['evidence'], ready: true },
  { id: 'headline', name: 'Headline Desk', blurb: 'Pick the best headline.', types: ['headline', 'vocab'], ready: true },
  { id: 'sort', name: 'Sort It', blurb: 'Put cards where they belong.', types: ['sort'], ready: true },
];

export const TEAMS = [
  { id: 'sun', name: 'Team Sun', icon: 'sun' },
  { id: 'moon', name: 'Team Moon', icon: 'moon' },
];

export function readyRounds() {
  return ROUNDS.filter(r => r.ready);
}

// Items from a pack that can be played in the chosen round ("mix" = all ready rounds).
export function playableItems(pack, roundId) {
  const rounds = roundId === 'mix' ? readyRounds() : ROUNDS.filter(r => r.id === roundId && r.ready);
  const types = new Set(rounds.flatMap(r => r.types));
  return pack.items.filter(item => item.game && types.has(item.type));
}

export function shuffled(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pickItems(items, count, random = Math.random) {
  const all = shuffled(items, random);
  return count === 'all' ? all : all.slice(0, count);
}

// Put a round together.
// Vocab items are bonus questions. A vocab item that shares a passage with a
// headline item comes right after that headline, for the same team, and does
// not count toward the number of items. Other vocab items stand on their own.
export function buildRound(pack, roundId, count, random = Math.random) {
  const items = playableItems(pack, roundId);
  const headlinePassages = new Set(items.filter(i => i.type === 'headline').map(i => i.passage.id));
  const attachable = v => v.type === 'vocab' && v.passage && headlinePassages.has(v.passage.id);
  const main = pickItems(items.filter(i => !attachable(i)), count, random);
  const out = [];
  const attached = [];
  for (const item of main) {
    out.push(item);
    attached.push(false);
    if (item.type === 'headline') {
      for (const v of items.filter(i => attachable(i) && i.passage.id === item.passage.id)) {
        out.push(v);
        attached.push(true);
      }
    }
  }
  return { items: out, attached };
}

// How many items a round will have (not counting attached bonus words).
export function roundSize(pack, roundId) {
  const items = playableItems(pack, roundId);
  const headlinePassages = new Set(items.filter(i => i.type === 'headline').map(i => i.passage.id));
  return items.filter(i => !(i.type === 'vocab' && i.passage && headlinePassages.has(i.passage.id))).length;
}

// ---------------------------------------------------------------------------
// Checking answers

// Evidence Hunt. choice is a sentence number or 'none'.
export function checkEvidence(item, choice) {
  const right = item.answer.none ? 'none' : item.answer.n;
  return { correct: choice === right, right };
}

// Headline Desk and bonus words. choice is the text of the picked choice.
export function checkChoice(item, choice) {
  const right = item.correct.text;
  return { correct: choice === right, right };
}

// Sort It, columns. choice.placements[i] is the column picked for card i.
// Sort It, order. choice.slots[s] is the card (by its correct position) put in spot s.
export function checkSort(item, choice) {
  if (item.kind === 'order') {
    const right = item.steps.map((_, i) => i);
    if (!choice) return { correct: false, right, marks: null };
    const marks = choice.slots.map((card, slot) => card === slot);
    return { correct: marks.every(Boolean), right, marks, rightCount: marks.filter(Boolean).length, total: marks.length };
  }
  const right = item.cards.map(c => c.column);
  if (!choice) return { correct: false, right, marks: null };
  const marks = choice.placements.map((col, i) => col === right[i]);
  return { correct: marks.every(Boolean), right, marks, rightCount: marks.filter(Boolean).length, total: marks.length };
}

export function checkAnswer(item, choice) {
  if (item.type === 'evidence') return checkEvidence(item, choice);
  if (item.type === 'sort') return checkSort(item, choice);
  return checkChoice(item, choice);
}

// ---------------------------------------------------------------------------
// Games

export function newBoardGame(items, attached = items.map(() => false)) {
  return {
    mode: 'board',
    items,
    attached,
    index: 0,
    answer: null,
    results: [],
    teams: TEAMS.map(t => ({ ...t, score: 0 })),
    turn: 0,
    awards: [],
  };
}

export function newSoloGame(items, attempt = 1, attached = items.map(() => false)) {
  return { mode: 'device', items, attached, index: 0, answer: null, results: [], attempt };
}

// Record an answer. Returns the updated game.
export function recordAnswer(game, choice, check = checkAnswer) {
  const item = game.items[game.index];
  const result = check(item, choice);
  game.answer = { choice, ...result };
  game.results.push({ itemId: item.id, item, correct: result.correct });
  if (game.mode === 'board' && result.correct) {
    game.teams[game.turn].score += 1;
    game.awards.push(game.turn);
  }
  return game;
}

// Teacher shows the answer. No points.
export function revealAnswer(game, check = checkAnswer) {
  const item = game.items[game.index];
  const result = check(item, null);
  game.answer = { ...result, choice: null, revealed: true, correct: false };
  game.results.push({ itemId: item.id, item, correct: false, revealed: true });
  return game;
}

export function timeUp(game, check = checkAnswer) {
  revealAnswer(game, check);
  game.answer.timedOut = true;
  game.answer.revealed = false;
  return game;
}

// Take back the last point given. Returns the team that lost it, or null.
export function undoLastPoint(game) {
  if (!game.awards.length) return null;
  const t = game.awards.pop();
  game.teams[t].score = Math.max(0, game.teams[t].score - 1);
  return game.teams[t];
}

export function isLastItem(game) {
  return game.index >= game.items.length - 1;
}

// Is the next item a bonus word for the same team?
export function nextIsAttachedBonus(game) {
  return !isLastItem(game) && !!game.attached[game.index + 1];
}

export function winner(game) {
  const [a, b] = game.teams;
  if (a.score === b.score) return null;
  return a.score > b.score ? a : b;
}

export function score(game) {
  return game.results.filter(r => r.correct).length;
}

export function missedItems(game) {
  const seen = new Set();
  return game.results
    .filter(r => !r.correct)
    .map(r => r.item)
    .filter(item => (seen.has(item.id) ? false : seen.add(item.id)));
}
