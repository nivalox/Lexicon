/**
 * Elo-style rating math. Pure functions — no storage, no I/O — so they work the same in Node,
 * a browser tab, or a userscript. Pairs with ./player-rating.js, which tracks one player's rating
 * across games, and ./strength-anchors.js, which gives Lexicon's own strength levels an
 * approximate opponent rating to update against.
 */

/** Expected score (0..1) for a player rated `ratingA` against an opponent rated `ratingB`. */
export function expectedScore(ratingA, ratingB) {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

/**
 * The K-factor controls how much one game moves the rating. This follows the common
 * chess-federation convention (higher K while a rating is new/provisional, lower once it has
 * settled) adapted for a single human-vs-engine tracker rather than a rated pool of players.
 * @param {number} gamesPlayed games this player has completed *before* the one being scored
 * @param {number} rating      the player's rating before this game
 */
export function kFactor(gamesPlayed, rating) {
  if (gamesPlayed < 20) return 40; // provisional: let the rating move quickly at first
  if (rating < 2000) return 24;
  return 16;
}

/**
 * New rating after one game. `score` is 1 (win), 0.5 (draw), or 0 (loss) from `rating`'s side.
 * @returns {{rating: number, delta: number, expected: number}}
 */
export function updateRating(rating, opponentRating, score, gamesPlayed = 0) {
  const expected = expectedScore(rating, opponentRating);
  const k = kFactor(gamesPlayed, rating);
  const delta = Math.round(k * (score - expected));
  return { rating: rating + delta, delta, expected };
}

/** 'black' | 'white' | 'draw' (as returned by Position#status().winner) -> score for `side`. */
export function scoreFor(side, winner) {
  if (winner === 'draw') return 0.5;
  return winner === side ? 1 : 0;
}
