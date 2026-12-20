# Lexicon web client

A static, no-build-step page to play checkers against the engine in your browser. The engine runs
in a Web Worker (`src/adapters/browser/worker.js`), so analysis never blocks the UI thread.

## Run locally

Module workers don't load over `file://`, so serve the **repo root** (not just `web/`) over HTTP:

```bash
npx http-server .          # or: python3 -m http.server
```

Then open `http://localhost:8080/web/` (adjust the port to whatever the server printed).

## Deploy to Vercel

This repo's root `vercel.json` rewrites `/` to `/web/index.html` and serves everything else
(`src/`, `books/`, `rules/`, `config/`) as plain static files, which is what the page imports at
runtime. Import the repo into Vercel with the **project root left as the repo root** — don't set a
"Root Directory" of `web/`, or the page's `../src/...` and `../books/...` imports will 404.

```bash
npm i -g vercel   # if you don't have it
vercel            # from the repo root; accept the defaults (no build command needed)
```

## What's here

- `index.html` / `style.css` — layout, dark/light aware, mobile-first.
- `app.js` — game loop: board rendering from FEN, click-to-move, the strength slider
  (`setOption('StrengthLevel', 1..9)`), the opening-book toggle, Undo, and the rating flow.
- Variant and side pickers cover all five shipped rulesets (`rules/*.json`); only `american` has a
  populated opening book right now (see `scripts/populate-opening-book.mjs`) — the others still
  play correctly, just without book moves.

## Rating

`src/rating/` is a small, dependency-free Elo-style tracker (`PlayerRatingTracker` +
`ratingForStrengthLevel`). The web client is the only thing that persists it (to
`localStorage`, key `lexicon-rating-v1`) — the rating math itself is plain data in/data out, so a
different adapter (the userscript, a Node CLI) could track a rating the same way with its own
storage. See `src/rating/strength-anchors.js` for why the per-level opponent ratings are estimates,
not certified numbers, and how to recalibrate them once you have real game data.

## Known limitations

- If two different legal moves share the same origin *and* destination square (two different
  capture paths that happen to land in the same place — rare, but possible with some rulesets),
  the UI plays whichever one `getLegalMoves()` returned first. A future version could disambiguate
  with a small picker.
- The opening book is only loaded at the start of a game (tied to the chosen variant); switching
  the book file after a game has started isn't supported — start a new game instead.
