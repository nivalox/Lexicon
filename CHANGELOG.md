# Changelog

## Unreleased
- Opening book: `books/american.json` is seeded with ~30 named lines from published checkers opening theory (Old Faithful, The
  Cross, Single Corner, Bristol, Glasgow, Defiance, Ayrshire Lassie, and more — see `scripts/populate-opening-book.mjs` for sources
  and `tests/knowledge/book-theory.test.js`). Every line is replayed through a real `Position` at generation time, so an illegal or
  mistyped move fails the script rather than silently corrupting the book.
- New `src/rating/`: a storage-agnostic, dependency-free Elo-style rating tracker (`PlayerRatingTracker`, `updateRating`,
  `expectedScore`, `kFactor`) for a human player's rating across games against Lexicon, plus `strength-anchors.js` giving each
  StrengthLevel preset a documented *estimated* opponent rating to update against.
- New `web/`: a static, no-build playable board (click-to-move, strength slider, opening-book toggle, Undo, explanations, a
  persisted rating) that runs the engine in a Web Worker. Deployable to Vercel as-is (root `vercel.json` added).
- `src/adapters/browser/worker.js`'s `configure` message now accepts `bookJSON` (a plain `OpeningBook#toJSON()` object) and
  reconstructs it worker-side, since a class instance can't survive `postMessage`'s structured clone.

## 0.2.0
- `mandatoryCapture` (alias `forceJumps`) is now fully supported when `false`, in move generation and in search/quiescence.
- New `stopMultiJumpEarly`: a multi-jump may end after any capture (requires optional captures).
- `capturedRemovedAfterSequence` / `capturedPiecesBlock` can now be `false`: captured pieces vanish immediately instead of blocking.
- Ruleset validation rejects incompatible combinations; `LexiconEngine({ variant: {…definition…} })` and the JSON `registerVariant` request register custom rulesets.
- Diagnostics: `forcedCapture` is only true when captures are mandatory; new `captureAvailable`.

## 0.1.0
- Rule-driven move generation for American, International, Russian, Brazilian and Pool profiles, plus custom rulesets.
- Position with incremental Zobrist hashing, FEN-like serialization, make/unmake, draw rules.
- Search: iterative deepening, negamax/PVS (or plain alpha-beta), typed-array transposition table, killers, history,
  aspiration windows, forced-capture quiescence, single-reply extension, optional LMR (off, unvalidated).
- Modular evaluation with explainable breakdown and phase-dependent weights.
- Strength manager (levels 1-9 + custom), opening-book and tablebase interfaces (no data shipped).
- UCI-inspired text protocol and JSON protocol; Node, Web Worker, userscript and extension adapters.
- node:test suite, perft/search benchmarks, seeded self-play match runner.
