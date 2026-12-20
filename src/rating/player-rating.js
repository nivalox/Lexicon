import { updateRating, scoreFor } from './elo.js';
import { ratingForStrengthLevel } from './strength-anchors.js';

/**
 * Tracks one player's rating across games against Lexicon. Storage-agnostic: call toJSON()/
 * fromJSON() to persist however fits your environment (a file in Node, localStorage in a
 * browser, a key in the worker's postMessage protocol, etc.) — this class itself does no I/O.
 */
export class PlayerRatingTracker {
  constructor({ rating = 1200, games = 0, history = [] } = {}) {
    this.rating = rating;
    this.games = games;
    this.history = history; // [{ opponentRating, strengthLevel, result, ratingBefore, ratingAfter, delta, date }]
  }

  static fromJSON(json) {
    const d = typeof json === 'string' ? JSON.parse(json) : json;
    return new PlayerRatingTracker({ rating: d.rating, games: d.games, history: d.history || [] });
  }

  toJSON() {
    return { rating: this.rating, games: this.games, history: this.history };
  }

  /**
   * Record one finished game and update the rating.
   * @param {object} opts
   * @param {('black'|'white')} opts.side      which side the human player had
   * @param {('black'|'white'|'draw')} opts.winner  Position#status().winner
   * @param {number} [opts.strengthLevel]      the engine's StrengthLevel (1-9), used to look up
   *                                           its approximate rating unless opponentRating is given
   * @param {number} [opts.opponentRating]     overrides the strength-level anchor
   * @returns {{rating: number, delta: number, expected: number}}
   */
  recordGame({ side, winner, strengthLevel, opponentRating, date = new Date().toISOString() } = {}) {
    const oppRating = opponentRating ?? ratingForStrengthLevel(strengthLevel ?? 5);
    const score = scoreFor(side, winner);
    const before = this.rating;
    const r = updateRating(before, oppRating, score, this.games);
    this.rating = r.rating;
    this.games += 1;
    this.history.push({
      opponentRating: oppRating, strengthLevel: strengthLevel ?? null,
      result: winner === 'draw' ? 'draw' : winner === side ? 'win' : 'loss',
      ratingBefore: before, ratingAfter: r.rating, delta: r.delta, date,
    });
    if (this.history.length > 500) this.history.splice(0, this.history.length - 500); // keep it bounded
    return r;
  }
}
