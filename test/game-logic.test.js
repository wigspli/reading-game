import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkPack } from '../src/pack/index.js';
import {
  buildRound, checkAnswer, checkChoice, checkEvidence, checkSort, missedItems, newBoardGame, newSoloGame,
  nextIsAttachedBonus, pickItems, playableItems, recordAnswer, revealAnswer, roundSize, score,
  undoLastPoint, winner, isLastItem,
} from '../src/game/logic.js';
import { newSortWork, placeCard, sortChoice } from '../src/game/rounds/sort.js';
import { makeRandom } from '../src/quiz/random.js';

const pack = checkPack(readFileSync('packs/ss6-qin-han.md', 'utf8')).pack;
const evidence = playableItems(pack, 'evidence');
const rightChoice = item => (item.answer.none ? 'none' : item.answer.n);
const wrongChoice = item => (item.answer.none ? 1 : 'none');

test('each round plays only its own item types; mix plays them all', () => {
  assert.ok(evidence.length >= 6);
  assert.ok(evidence.every(i => i.type === 'evidence' && i.game));
  assert.deepEqual(new Set(playableItems(pack, 'headline').map(i => i.type)), new Set(['headline', 'vocab']));
  assert.deepEqual(new Set(playableItems(pack, 'sort').map(i => i.type)), new Set(['sort']));
  assert.deepEqual(new Set(playableItems(pack, 'mix').map(i => i.type)), new Set(['evidence', 'headline', 'vocab', 'sort']));
  assert.ok(playableItems(pack, 'mix').every(i => i.game));
});

test('bonus words follow the headline for the same passage, and do not count toward the total', () => {
  for (let s = 0; s < 50; s++) {
    const { items, attached } = buildRound(pack, 'headline', 'all', makeRandom(`round-${s}`));
    items.forEach((item, i) => {
      if (attached[i]) {
        assert.equal(item.type, 'vocab');
        const before = items.slice(0, i).reverse().find(x => x.type !== 'vocab');
        assert.equal(before.type, 'headline');
        assert.equal(before.passage.id, item.passage.id);
      }
    });
    assert.equal(items.length - attached.filter(Boolean).length, roundSize(pack, 'headline'));
  }
  // v1 (passage p1) has no headline for p1, so it stands on its own.
  const { items, attached } = buildRound(pack, 'headline', 'all', makeRandom('x'));
  assert.equal(attached[items.findIndex(i => i.id === 'v1')], false);
  assert.equal(attached[items.findIndex(i => i.id === 'v2')], true);
});

test('board: a bonus word stays with the same team', () => {
  const { items, attached } = buildRound(pack, 'headline', 'all', makeRandom('bonus'));
  const game = newBoardGame(items, attached);
  game.index = items.findIndex(i => i.id === 'h2');
  assert.equal(nextIsAttachedBonus(game), true);
});

test('checkChoice: headline and vocab answers', () => {
  const h = pack.items.find(i => i.id === 'h1');
  assert.equal(checkChoice(h, h.correct.text).correct, true);
  assert.equal(checkChoice(h, h.wrong[0].text).correct, false);
  assert.equal(checkAnswer(h, h.correct.text).right, h.correct.text);
});

test('sorts: tap a card, tap a group; Check marks each card', () => {
  const s1 = pack.items.find(i => i.id === 's1');
  const work = newSortWork(s1, makeRandom('s1'));
  s1.cards.forEach((card, i) => placeCard(s1, work, i, `col:${card.column}`));
  assert.equal(checkSort(s1, sortChoice(s1, work)).correct, true);
  placeCard(s1, work, 0, 'col:Han');
  const r = checkSort(s1, sortChoice(s1, work));
  assert.equal(r.correct, false);
  assert.equal(r.rightCount, s1.cards.length - 1);
  assert.equal(r.marks[0], false);
  placeCard(s1, work, 0, 'tray');
  assert.equal(work.placements[0], null);
});

test('order sorts: spots swap, and the start is never already in order', () => {
  const s2 = pack.items.find(i => i.id === 's2');
  for (let k = 0; k < 30; k++) {
    const w = newSortWork(s2, makeRandom(`order-${k}`));
    assert.ok(!w.trayOrder.every((v, i) => v === i));
  }
  const work = newSortWork(s2, makeRandom('o'));
  placeCard(s2, work, 1, 'slot:0');
  placeCard(s2, work, 0, 'slot:1');
  placeCard(s2, work, 0, 'slot:0'); // swap: card 1 moves to spot 1
  assert.deepEqual(work.slots.slice(0, 2), [0, 1]);
  placeCard(s2, work, 2, 'slot:2');
  placeCard(s2, work, 3, 'slot:3');
  assert.equal(checkSort(s2, sortChoice(s2, work)).correct, true);
  placeCard(s2, work, 3, 'tray');
  assert.equal(work.slots[3], null);
});

test('pickItems: 5, 10, or all, with no repeats', () => {
  assert.equal(pickItems(evidence, 5).length, 5);
  assert.equal(pickItems(evidence, 'all').length, evidence.length);
  assert.equal(pickItems(evidence, 10).length, Math.min(10, evidence.length));
  assert.equal(new Set(pickItems(evidence, 'all').map(i => i.id)).size, evidence.length);
});

test('checkEvidence: sentence numbers and "none"', () => {
  const withProof = evidence.find(i => !i.answer.none);
  const noProof = evidence.find(i => i.answer.none);
  assert.equal(checkEvidence(withProof, withProof.answer.n).correct, true);
  assert.equal(checkEvidence(withProof, 'none').correct, false);
  assert.equal(checkEvidence(noProof, 'none').correct, true);
  assert.equal(checkEvidence(noProof, 1).correct, false);
});

test('board: right answers score for the team whose turn it is; undo takes it back', () => {
  const game = newBoardGame(evidence.slice(0, 4));
  recordAnswer(game, rightChoice(game.items[0]), checkEvidence);
  assert.equal(game.teams[0].score, 1);
  game.index = 1; game.turn = 1; game.answer = null;
  recordAnswer(game, wrongChoice(game.items[1]), checkEvidence);
  assert.equal(game.teams[1].score, 0);
  assert.equal(winner(game).id, 'sun');
  assert.equal(undoLastPoint(game).id, 'sun');
  assert.equal(game.teams[0].score, 0);
  assert.equal(undoLastPoint(game), null, 'nothing left to undo');
  assert.equal(winner(game), null, 'tie');
});

test('board: reveal shows the answer and gives no point', () => {
  const game = newBoardGame(evidence.slice(0, 2));
  revealAnswer(game, checkEvidence);
  assert.equal(game.answer.revealed, true);
  assert.equal(game.answer.right, rightChoice(game.items[0]));
  assert.equal(game.teams[0].score, 0);
});

test('device: score, missed items, and retry', () => {
  const items = evidence.slice(0, 4);
  const game = newSoloGame(items);
  items.forEach((item, i) => {
    game.index = i; game.answer = null;
    recordAnswer(game, i % 2 ? wrongChoice(item) : rightChoice(item), checkEvidence);
  });
  assert.equal(score(game), 2);
  assert.ok(isLastItem(game));
  assert.deepEqual(missedItems(game).map(i => i.id), [items[1].id, items[3].id]);
  const retry = newSoloGame(missedItems(game), 2);
  assert.equal(retry.items.length, 2);
  assert.equal(retry.attempt, 2);
});
