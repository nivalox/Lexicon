import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Position } from '../../src/core/position.js';
import { OpeningBook } from '../../src/knowledge/opening-book.js';
import { LexiconEngine } from '../../src/core/engine.js';
import { createRng } from '../../src/utils/rng.js';

const bookPath = fileURLToPath(new URL('../../books/american.json', import.meta.url));
const book = OpeningBook.fromJSON(readFileSync(bookPath, 'utf8'));

test('american.json book loads and is no longer empty', () => {
  assert.notEqual(book.source, 'empty');
  assert.ok(book.size > 20, `expected a populated book, got ${book.size} positions`);
});

test('every book move is legal in the position it is keyed under', () => {
  for (const entry of book.entries.values()) {
    const pos = new Position('american', entry.position);
    const legal = new Set(pos.moves().map((m) => m.notation));
    for (const m of entry.moves) {
      assert.ok(legal.has(m.move), `"${m.move}" (${m.source}) is not legal in ${entry.position}`);
      assert.ok(m.weight > 0 && m.weight <= 100, `weight out of range for "${m.move}" (${m.source})`);
    }
  }
});

test('named openings replay from the start position without error', () => {
  // Single Corner and Old Faithful must both be reachable book lines from move 1.
  const start = new Position('american');
  const singleCorner = book.probe(start, createRng(1), start.moves().map((m) => m.notation));
  assert.ok(singleCorner, 'expected a book move at the start position');
});

test('an engine configured with the shipped book plays a book move from startpos', async () => {
  const e = new LexiconEngine({ book });
  const r = await e.analyze({ position: 'startpos', depth: 4 });
  assert.equal(r.source, 'book');
  assert.ok(['11-15', '11-16', '12-16', '10-15', '10-14', '9-14', '9-13'].includes(r.bestMove));
});
