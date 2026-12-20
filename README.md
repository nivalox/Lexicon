# Lexicon

A modular checkers / draughts engine in plain JavaScript (ES2020+, no runtime dependencies).
The core has no DOM or site dependencies and runs in Node, Web Workers, userscripts and extensions.

> **Status: v0.1, an engine foundation, not "Stockfish for checkers" yet.** See [What is and isn't done](#what-is-and-isnt-done).

## Install & run

```bash
node --version            # >= 18
npm test                  # node:test suite, no dependencies
npm start                 # UCI-inspired text protocol on stdin/stdout (also accepts one-line JSON)
npm run perft             # move-generation speed / correctness for every variant
npm run bench             # fixed-depth search benchmark
npm run selfplay -- --games 20 --depth 6 --seed 1
npm run export-json       # regenerate rules/*.json, config/*.json, books/*.json from the JS defaults
npm install && npm run build   # optional: standalone browser bundles in dist/ (needs esbuild)
```

## Quick start

```js
import { LexiconEngine } from './src/index.js';

const engine = new LexiconEngine({ variant: 'american' });
await engine.initialize();

const result = await engine.analyze({ position: 'startpos', depth: 18, movetime: 3000, explain: true });
console.log(result.bestMove, result.score, result.principalVariation, result.explanation.reasons);
```

API: `setPosition()`, `getLegalMoves()`, `makeMove()`, `undoMove()`, `analyze()`, `stop()`, `newGame()`,
`setOption()`, `getEvaluation()`, `getPrincipalVariation()`, `perft()`.

**Scores** are centipawns (100 ≈ one man) from the side to move's view. `|score| > 99,488` means a forced result;
`result.mate` gives the distance in moves. **Positions** use a PDN-style FEN: `B:W21,22,K23:B1,2,K3`
(side to move : White pieces : Black pieces; `K` = king). **Squares** are numbered left to right, top to bottom
(American: Black on 1–12 at the top, White on 21–32). Moves: `11-15` (step), `22x15x8` (captures).

## Variants

`american` (default), `international` (10x10), `russian`, `brazilian`, `pool`, or your own:

```js
import { registerVariant } from './src/index.js';
registerVariant({ id: 'mini6', size: 6, startRows: 2, flyingKings: false });   // everything else defaults
const e = new LexiconEngine({ variant: 'mini6' });
```

Ruleset fields (see `src/rules/ruleset.js` and `rules/*.json`): `size`, `startRows`, `firstMove`, `menCaptureBackward`,
`flyingKings`, `mandatoryCapture`, `stopMultiJumpEarly`, `majorityCapture`, `promotionDuringCapture`
(`ends` | `continuesAsKing` | `continuesAsMan`), `capturedRemovedAfterSequence`, `noProgressPlies`, `kingsOnlyPlies`,
`repetitionCount`. Boards up to 10x10 are supported.

### Capture options

| Option | Values | Default (all five built-in profiles) |
|---|---|---|
| `mandatoryCapture` (alias `forceJumps`) | `true`: a capture must be played. `false`: captures are optional and quiet moves are legal even when a capture exists | `true` |
| `stopMultiJumpEarly` | `true`: a multi-jump may end after any jump, so every prefix of a sequence is a legal move. Only allowed when `mandatoryCapture` is `false` | `false` |
| `capturedRemovedAfterSequence` (alias `capturedPiecesBlock`) | `true`: captured pieces stay on the board and block until the sequence ends. `false`: they vanish immediately and later jumps may pass through their squares | `true` |

Invalid combinations are rejected with a reason: `stopMultiJumpEarly` without `mandatoryCapture: false`, `majorityCapture` with
optional captures, or an alias that disagrees with its canonical field. In every mode a piece is never jumped twice, and the search
adapts: with optional captures the quiescence search may "stand pat" instead of being forced to keep capturing.

```js
const e = new LexiconEngine({ variant: { id: 'my-rules', size: 8, startRows: 3,
  forceJumps: false, stopMultiJumpEarly: true, capturedPiecesBlock: false } });   // registered under its id
// or over JSON/worker: {"type":"registerVariant","ruleset":{...}} then setOption Variant
```

## Strength

`setOption('StrengthLevel', 1..9)` or `config.strength.level`. Levels 1–8 are presets (depth, time, node budget, deterministic
evaluation noise, and sampling among near-best root moves); level 9 disables all artificial weakness. They are **presets, not Elo
ratings**. Explicit fields (`maxDepth`, `timeLimit`, `nodeLimit`, `randomness` 0–1) override a preset; `level: 'custom'` additionally
accepts `evalNoise`, `candidates`, `margin`, `temperature`. Weak play never throws away a forced win.

### Rating

`src/rating/` is a small, dependency-free Elo-style tracker for a *human player's* rating across
games against Lexicon — it does not rate Lexicon itself. `PlayerRatingTracker#recordGame()` updates
a rating after each finished game using the standard expected-score formula and a provisional/
established K-factor; `toJSON()`/`fromJSON()` round-trip it for whatever storage fits your adapter
(the web client uses `localStorage`). Since StrengthLevel presets aren't measured Elo ratings (see
above), `src/rating/strength-anchors.js` gives each level a rough placeholder opponent rating to
update against — documented there as an estimate to recalibrate once you have real game data, not a
certified number.

## Protocols

Text (`bin/lexicon.js`): `uci`, `isready`, `ucinewgame`, `position startpos|fen <FEN> [moves ...]`,
`go [depth N] [movetime MS] [nodes N] [multipv N] [explain] [infinite]`, `stop`, `setoption name <N> value <V>`, `d`, `eval`,
`perft N`, `bench`, `help`, `quit`. Output: `info depth 12 seldepth 14 score cp 145 nodes 450000 nps 380000 time 1200 hashfull 12 pv 9-13 22-18` and `bestmove 9-13`.

JSON (one object per line, or `engine`-level via `createJSONHandler`):

```json
{"type":"analyze","position":"startpos","depth":20,"timeLimit":3000}
```
Other types: `ping`, `setPosition`, `legalMoves`, `makeMove`, `undoMove`, `newGame`, `setOption`, `evaluate`, `pv`, `perft`, `stop`.

## Browser, userscripts, extensions

- `src/adapters/browser/`: `worker.js` (Web Worker entry) and `BrowserEngine`, the same API as `LexiconEngine` but every call is a Promise.
  `createEngine()` from `api.js` wires them up; see `examples/browser.html` (serve over HTTP) for a minimal demo, or `web/`
  for a full playable board (click-to-move, strength slider, opening book, Undo, a persisted player rating) — see `web/README.md`
  for running it locally or deploying it to Vercel.
- `src/adapters/userscript/adapter.js`: site-agnostic `matrixToFen()`, `moveToCells()` and `UserscriptBridge`. You write the
  page-reading function; the engine never touches the DOM. Template: `examples/userscript.js`.
- `src/adapters/extension/adapter.js`: `registerEngineHost()` / `ExtensionClient` over `runtime.sendMessage`.
- `npm run build` bundles `dist/lexicon.browser.js`, `dist/lexicon.worker.js`, `dist/lexicon.userscript-adapter.js`.

Searching is cooperative: the search yields to the event loop between iterations, so `stop()` is honoured between iterations
(and the time/node limits are enforced inside them). Pass a `SharedArrayBuffer`-backed `searcher.stopFlag` for instant cross-thread stop.

## Configuration

Defaults live in `src/config/defaults.js` (mirrored in `config/*.json`). `setOption('search.lmr', true)`-style dotted paths and
friendly names (`Hash`, `StrengthLevel`, `Variant`, …) are validated (`validateConfig`) before being applied; a rejected option changes nothing.

## Architecture

```
src/core        board geometry, Position (make/unmake, hash, FEN), Move, move generator, perft, engine facade
src/rules       ruleset schema + variant profiles          src/search      PVS/alpha-beta, TT, ordering, time manager
src/evaluation  modular features + breakdown               src/strength    presets, candidate selection
src/knowledge   opening book, tablebase interface          src/analysis    diagnostics, explanations
src/protocol    text + JSON protocols                       src/adapters    node, browser, userscript, extension
src/rating      Elo-style player rating (storage-agnostic)  web/            playable board + rating, deployable to Vercel
```

Board: a mailbox `Int8Array` of size² cells with precomputed neighbour tables, generic for any size ≤ 10 (a packed 32-square
bitboard would be faster for 8x8 only and was deliberately not used so every variant shares one code path).

## Testing & benchmarking

`npm test` covers movement/capture rules per variant (including the optional-capture, early-stop and non-blocking-capture modes), perft (American 1–7 and International 1–5 match published counts),
FEN/hash/undo round trips over random games for every variant, search correctness (PVS ≡ alpha-beta, mirror symmetry,
mate finding, stop/time/node limits), evaluation symmetry, strength, book/tablebase, both protocols and the adapters.
Self-play (`benchmarks/selfplay.js`) plays colour-swapped pairs from seeded openings and reports a 95% interval; do not claim
an improvement unless that interval excludes 0.5.

## What is and isn't done

Done and tested: everything above. Measured on the dev machine (single thread, Node): ~0.6M perft nodes/s (American), ~250–350k search nodes/s.

Not done / caveats:
- **Strength is unmeasured.** Evaluation weights are hand-picked, not tuned; no Elo claims are made. Level ordering was only sanity-checked.
  The per-level ratings in `src/rating/strength-anchors.js` are explicitly documented as placeholder estimates for the same reason.
- **Only American rules are verified** (perft matches published numbers; International perft depth 1–5 also matches). Russian, Brazilian and
  Pool profiles are best-effort: check first mover, draw rules and promotion-mid-capture against an official rulebook (`verified: false`). Russian/Brazilian perft values in the tests are engine-reported regression values, not independently verified.
- Russian/Brazilian use numeric squares, not `a1`–`h8`.
- **Opening book: American only so far.** `books/american.json` has ~30 named lines from published opening theory (Ketchum's Handy
  Manual, Pask's Checkers for the Novice / Logical Checkers, the albionalumni.org ballot catalog — see
  `scripts/populate-opening-book.mjs` for the move lists and sources); it's a seed, not a solved-game database, and still tiny next
  to a real tournament book. International/Russian/Brazilian/Pool books are still empty. **No endgame tablebase data is shipped**
  (the tablebase code path is tested with synthetic data only; no generator exists yet).
- Single-threaded only (`search.threads` must be 1). Late Move Reductions are implemented but unvalidated and off by default.
- The browser worker and the `web/` client have been run against real engine logic through Node's test runner (the worker's own
  message-passing isn't unit-tested, since Node has no module-Worker-compatible environment here) but not against a real browser in
  this environment; the extension adapter and `npm run build` likewise haven't been exercised against a real browser/esbuild here —
  all three are covered by Node tests with fakes where a browser API is involved.
- Not implemented: incremental evaluation, king-vs-king theory, book/eval auto-tuning, multiplayer (human vs human) play.
