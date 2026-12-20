// Populates books/american.json with named lines from published American checkers (English
// draughts) opening theory — e.g. P. H. Ketchum's "Checkers: The Handy Manual", Richard Pask's
// "Checkers for the Novice" / "Logical Checkers", and the ballot/opening catalog at
// albionalumni.org/chevrons/cck. Every line below is replayed through a real Position, so an
// illegal or mistyped move throws here rather than silently corrupting the book.
//
// Run with: node scripts/populate-opening-book.mjs
//
// Each line is [openingName, weight, ...moves]. `weight` is this opening's popularity/soundness
// weight (0-100, relative to other book moves available in the same position), not a universal
// constant — well-attested, heavily analyzed main lines (Single Corner, Old Faithful, Cross) get
// the highest weights since they account for the bulk of expert GAYP (go-as-you-please) play.
import { Position } from '../src/core/position.js';
import { OpeningBook } from '../src/knowledge/opening-book.js';
import { writeFileSync } from 'node:fs';

const LINES = [
  // Black's seven first moves: 11-15 is used in ~95% of expert GAYP games and carries a small
  // theoretical edge; the others are included so every legal first move stays represented.
  ['First move: Single Corner side', 100, '11-15'],
  ['First move: Bristol', 55, '11-16'],
  ['First move: Double Corner', 55, '12-16'],
  ['First move: Old 22', 40, '10-15'],
  ['First move: Edinburgh', 35, '10-14'],
  ['First move: Switcher', 30, '9-14'],
  ['First move: Kelso', 30, '9-13'],

  // 11-15 replies and their named continuations.
  ['Single Corner', 100, '11-15', '22-18', '15-22', '25-18'],
  ['Single Corner (26-17 line)', 60, '11-15', '22-18', '15-22', '26-17'],
  ['Old Faithful', 90, '11-15', '23-19'],
  ['The Cross', 85, '11-15', '23-18'],
  ['Defiance', 65, '11-15', '23-19', '9-14', '27-23'],
  ["Will o' the Wisp", 55, '11-15', '23-19', '9-13'],
  ['Glasgow', 60, '11-15', '23-19', '8-11', '22-17', '11-16'],
  ['Souter', 50, '11-15', '23-19', '8-11', '22-17', '9-14'],
  ['Alma', 45, '11-15', '23-19', '8-11', '22-17', '3-8'],
  ['Centre', 45, '11-15', '23-19', '8-11', '22-17', '15-18'],
  ['Mixed', 55, '11-15', '23-19', '8-11', '22-17', '9-13'],
  ['Black Doctor', 40, '11-15', '21-17'],
  ['Black Doctor: 9-13 reply', 55, '11-15', '21-17', '9-13'],
  ['Dundee', 40, '11-15', '22-17'],
  ['Virginia', 35, '11-15', '24-19'],
  ['Virginia: 27-20 line', 50, '11-15', '24-19', '15-24', '27-20'],
  ['Virginia: 28-19 line', 50, '11-15', '24-19', '15-24', '28-19'],
  ['Laird and Lady', 40, '11-15', '24-20'],
  ['Laird and Lady: 22-15 line', 50, '11-15', '24-20', '15-18', '22-15'],
  ['Laird and Lady: 23-14 line', 50, '11-15', '24-20', '15-18', '23-14'],

  // 11-16 (Bristol) main line.
  ['Bristol', 65, '11-16', '24-19', '8-11'],
  ['Bristol: 22-18 line', 50, '11-16', '22-18'],

  // 9-14 / 10-14 / 9-13 / 10-15 systems.
  ['Switcher main line', 55, '9-14', '22-18'],
  ['Ayrshire Lassie', 60, '9-14', '24-20', '5-9', '28-24'],
  ['Pioneer', 55, '9-14', '22-17', '11-15', '25-22'],
  ['Whilter', 50, '9-14', '23-19', '11-15', '22-17', '7-11'],
  ['Wilderness 1', 50, '9-13', '22-18', '11-16'],
  ['Wilderness 2', 45, '9-13', '23-18', '11-16'],
  ['Inferno', 45, '9-13', '22-18', '10-14'],
  ['Kelso main line', 55, '9-13', '22-18', '6-9'],
  ['Edinburgh main line', 55, '10-14', '22-18', '6-10'],
  ['Edinburgh: 24-19 line', 50, '10-14', '24-19', '6-10'],
  ['Old 22 main line', 55, '10-15', '22-18'],
  ['Old 22: 21-17 line', 50, '10-15', '21-17', '11-16'],
  ['Double Corner main line', 55, '12-16', '24-20'],
];

const book = new OpeningBook('american');

for (const [name, weight, ...moves] of LINES) {
  const pos = new Position('american');
  for (let i = 0; i < moves.length; i++) {
    const fen = pos.fen();
    // Match by the square path only, so a line can be written with '-' even where the actual
    // move is a capture ('x'): the notation's separator is derived from the move, not chosen by us.
    const squares = moves[i].split(/[-x]/).map(Number);
    const mover = pos.moves().find((m) => { const s = m.squares; return s.length === squares.length && s.every((v, k) => v === squares[k]); });
    if (!mover) throw new Error(`"${name}": "${moves[i]}" is not legal after ${moves.slice(0, i).join(' ')} (fen ${fen})`);
    moves[i] = mover.notation; // normalize to the engine's own separator ('-' or 'x')
    // Only credit the *opening move itself* (the first ply where this line diverges into its
    // named system) with the line's weight; the forced/near-forced replies that complete a
    // worked example are recorded too, but lower-weighted alternatives at that same node are
    // left for other lines or for the engine's own search to find.
    const w = i === moves.length - 1 ? weight : Math.max(weight, 70);
    let e = book.entries.get(fen);
    if (!e) { e = { position: fen, moves: [] }; book.entries.set(fen, e); }
    let rec = e.moves.find((m) => m.move === moves[i]);
    if (!rec) { rec = { move: moves[i], weight: w, wins: 0, draws: 0, losses: 0, source: name }; e.moves.push(rec); }
    else rec.weight = Math.max(rec.weight, w);
    pos.make(mover);
  }
}

book.source = "theory (named American checkers openings: Ketchum's Handy Manual, Pask's Checkers " +
  'for the Novice / Logical Checkers series, and the albionalumni.org ballot catalog)';

const out = book.toJSON();
out.entries.sort((a, b) => (a.position < b.position ? -1 : 1));
writeFileSync(new URL('../books/american.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(`Wrote ${out.entries.length} positions, ${out.entries.reduce((n, e) => n + e.moves.length, 0)} moves, to books/american.json`);
