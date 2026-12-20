// Web Worker entry. Load with: new Worker(url, { type: 'module' })
import { LexiconEngine } from '../../core/engine.js';
import { createJSONHandler } from '../../protocol/json-protocol.js';
import { OpeningBook } from '../../knowledge/opening-book.js';

let engine = new LexiconEngine();
let handler = createJSONHandler(engine);

self.onmessage = async (e) => {
  const req = e.data || {};
  const id = req.id;
  if (req.type === 'configure') {          // {type:'configure', options:{variant, config, bookJSON?}}
    // A class instance (like an OpeningBook) can't survive postMessage's structured clone, so an
    // opening book is sent as plain JSON (its own toJSON() shape) and rebuilt here.
    const { bookJSON, ...rest } = req.options || {};
    engine = new LexiconEngine({ ...rest, book: bookJSON ? OpeningBook.fromJSON(bookJSON) : rest.book ?? null });
    handler = createJSONHandler(engine);
    self.postMessage({ id, type: 'result', result: { type: 'configured', ...engine.info() } });
    return;
  }
  const result = await handler.handle(req, (info) => self.postMessage({ id, type: 'info', info }));
  // Search yields between iterations, so a "stop" message is delivered while analyze is still pending.
  self.postMessage({ id, type: result.type === 'error' ? 'error' : 'result', result, error: result.error });
};
