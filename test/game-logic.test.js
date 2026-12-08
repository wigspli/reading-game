import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkPack } from '../src/pack/index.js';
import {
  checkEvidence, missedItems, newBoardGame, newSoloGame, pickItems, playableItems,
  recordAnswer, revealAnswer, score, undoLastPoint, winner, isLastItem,
} from '../src/game/logic.js';

const pack = checkPack(readFileSync('packs/ss6-qin-han.md', 'utf8')).pack;
const evidence = playableItems(pack, 'evidence');
const rightChoice = item => (item.answer.none ? 'none' : item.answer.n);
const wrongChoice = item => (item.answer.none ? 1 : 'none');

test('only game items of ready rounds are playable', () => {
  assert.ok(evidence.length >= 6);
  assert.ok(evidence.every(i => i.type === 'evidence' && i.game));
  assert.deepEqual(playableItems(pack, 'mix').map(i => i.id), evidence.map(i => i.id));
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
