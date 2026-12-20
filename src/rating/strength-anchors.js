/**
 * Approximate opponent ratings for Lexicon's nine StrengthLevel presets (see
 * ../strength/presets.js), so a human player's rating can be updated Elo-style after a game
 * against the engine.
 *
 * IMPORTANT: these are estimates, not measured or certified Elo ratings. Lexicon has not been
 * rated by any federation or rating pool. The anchors are placed by the same logic chess engines
 * use for "this depth/time budget plays roughly like a player of this strength": higher presets
 * search deeper and add less artificial weakness (see presets.js), so they are spaced out
 * accordingly, with the top preset ("Maximum", no artificial weakness) placed at a strong
 * club/expert level rather than at a superhuman engine rating, since Lexicon's search and
 * evaluation have not been benchmarked against rated opponents. Treat every number here as a
 * rough, adjustable placeholder — recalibrate with recorded-game data once you have some
 * (see PlayerRatingTracker in ./player-rating.js) by replacing these with your own observed
 * anchors, e.g. the median player rating that nets out near 50% against each level over time.
 */
export const STRENGTH_LEVEL_RATING_ANCHORS = {
  1: 400,   // Beginner
  2: 700,   // Novice
  3: 1000,  // Casual
  4: 1250,  // Intermediate
  5: 1500,  // Advanced
  6: 1750,  // Expert
  7: 2000,  // Master
  8: 2250,  // Tournament
  9: 2450,  // Maximum
};

export function ratingForStrengthLevel(level) {
  return STRENGTH_LEVEL_RATING_ANCHORS[level] ?? STRENGTH_LEVEL_RATING_ANCHORS[5];
}
