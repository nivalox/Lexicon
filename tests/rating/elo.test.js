import test from 'node:test';
import assert from 'node:assert/strict';
import { expectedScore, kFactor, updateRating, scoreFor } from '../../src/rating/elo.js';
import { PlayerRatingTracker } from '../../src/rating/player-rating.js';
import { ratingForStrengthLevel, STRENGTH_LEVEL_RATING_ANCHORS } from '../../src/rating/strength-anchors.js';

test('expectedScore: equal ratings expect 0.5, higher rating expects more than 0.5', () => {
  assert.equal(expectedScore(1500, 1500), 0.5);
  assert.ok(expectedScore(1600, 1400) > 0.5);
  assert.ok(expectedScore(1400, 1600) < 0.5);
  // symmetric
  assert.ok(Math.abs(expectedScore(1600, 1400) + expectedScore(1400, 1600) - 1) < 1e-9);
});

test('kFactor: provisional players move faster than established ones', () => {
  assert.equal(kFactor(0, 1200), 40);
  assert.equal(kFactor(19, 1200), 40);
  assert.equal(kFactor(20, 1200), 24);
  assert.equal(kFactor(20, 2100), 16);
});

test('updateRating: a win against a stronger opponent gains more than against a weaker one', () => {
  const vsStronger = updateRating(1200, 1600, 1, 50);
  const vsWeaker = updateRating(1200, 800, 1, 50);
  assert.ok(vsStronger.delta > vsWeaker.delta);
  assert.ok(vsStronger.delta > 0 && vsWeaker.delta > 0);
});

test('updateRating: a loss against a weaker opponent loses more than against a stronger one', () => {
  const vsWeaker = updateRating(1200, 800, 0, 50);
  const vsStronger = updateRating(1200, 1600, 0, 50);
  assert.ok(vsWeaker.delta < vsStronger.delta);
  assert.ok(vsWeaker.delta < 0 && vsStronger.delta < 0);
});

test('scoreFor maps winner + side to 1 / 0.5 / 0', () => {
  assert.equal(scoreFor('black', 'black'), 1);
  assert.equal(scoreFor('black', 'white'), 0);
  assert.equal(scoreFor('black', 'draw'), 0.5);
  assert.equal(scoreFor('white', 'white'), 1);
});

test('ratingForStrengthLevel covers 1-9 and falls back for unknown levels', () => {
  for (let l = 1; l <= 9; l++) assert.equal(ratingForStrengthLevel(l), STRENGTH_LEVEL_RATING_ANCHORS[l]);
  assert.equal(ratingForStrengthLevel(99), STRENGTH_LEVEL_RATING_ANCHORS[5]);
  // monotonically increasing with level
  for (let l = 1; l < 9; l++) assert.ok(ratingForStrengthLevel(l) < ratingForStrengthLevel(l + 1));
});

test('PlayerRatingTracker: records games, updates rating, round-trips through JSON', () => {
  const t = new PlayerRatingTracker({ rating: 1000 });
  const r1 = t.recordGame({ side: 'black', winner: 'black', strengthLevel: 3 });
  assert.equal(t.rating, r1.rating);
  assert.equal(t.games, 1);
  assert.equal(t.history.length, 1);
  assert.equal(t.history[0].result, 'win');
  assert.equal(t.history[0].opponentRating, STRENGTH_LEVEL_RATING_ANCHORS[3]);

  const beforeSecond = t.rating;
  t.recordGame({ side: 'white', winner: 'black', strengthLevel: 3 }); // human played white, black (engine) won
  assert.equal(t.history[1].result, 'loss');
  assert.ok(t.rating < beforeSecond);

  const copy = PlayerRatingTracker.fromJSON(JSON.parse(JSON.stringify(t.toJSON())));
  assert.equal(copy.rating, t.rating);
  assert.equal(copy.games, t.games);
  assert.deepEqual(copy.history, t.history);
});

test('PlayerRatingTracker: history stays bounded', () => {
  const t = new PlayerRatingTracker();
  for (let i = 0; i < 520; i++) t.recordGame({ side: 'black', winner: i % 2 ? 'black' : 'white', strengthLevel: 5 });
  assert.equal(t.games, 520);
  assert.ok(t.history.length <= 500);
});
