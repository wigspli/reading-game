// Game rules that don't touch the screen, so they can be tested.

export const COURSE_NAMES = {
  SS6: '6th Grade Social Studies',
  SS7: '7th Grade Social Studies',
  SS8: '8th Grade Social Studies',
};

// Round types, in the order they show on the home screen.
export const ROUNDS = [
  { id: 'evidence', name: 'Evidence Hunt', blurb: 'Find the sentence that proves it.', types: ['evidence'], ready: true },
  { id: 'headline', name: 'Headline Desk', blurb: 'Pick the best headline.', types: ['headline', 'vocab'], ready: false },
  { id: 'sort', name: 'Sort It', blurb: 'Put cards where they belong.', types: ['sort'], ready: false },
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

// Check an Evidence Hunt answer. choice is a sentence number or 'none'.
export function checkEvidence(item, choice) {
  const right = item.answer.none ? 'none' : item.answer.n;
  return { correct: choice === right, right };
}

export function newBoardGame(items) {
  return {
    mode: 'board',
    items,
    index: 0,
    answer: null,
    results: [],
    teams: TEAMS.map(t => ({ ...t, score: 0 })),
    turn: 0,
    awards: [],
  };
}

export function newSoloGame(items, attempt = 1) {
  return { mode: 'device', items, index: 0, answer: null, results: [], attempt };
}

// Record an answer. Returns the updated game.
export function recordAnswer(game, choice, check) {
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
export function revealAnswer(game, check) {
  const item = game.items[game.index];
  const result = check(item, null);
  game.answer = { choice: null, revealed: true, correct: false, right: result.right };
  game.results.push({ itemId: item.id, item, correct: false, revealed: true });
  return game;
}

export function timeUp(game, check) {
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
