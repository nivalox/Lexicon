// Lexicon web client: plays checkers against the engine in a Web Worker, with an adjustable
// strength slider and a persistent, Elo-style player rating. No build step, no server beyond
// static hosting — everything here is plain ES modules imported straight from ../src.
import { createEngine } from '../src/adapters/browser/api.js';
import { STRENGTH_PRESETS } from '../src/strength/presets.js';
import { ratingForStrengthLevel } from '../src/rating/strength-anchors.js';
import { PlayerRatingTracker } from '../src/rating/player-rating.js';

const VARIANT_SIZE = { american: 8, brazilian: 8, russian: 8, pool: 8, international: 10 };
const RATING_KEY = 'lexicon-rating-v1';

const el = (id) => document.getElementById(id);
const boardEl = el('board'), statusEl = el('status'), moveCountEl = el('moveCount'), moveLogEl = el('moveLog');
const variantSelect = el('variantSelect'), sideSelect = el('sideSelect');
const strengthSlider = el('strengthSlider'), strengthName = el('strengthName'), strengthLevel = el('strengthLevel'), strengthHint = el('strengthHint');
const newGameBtn = el('newGameBtn'), undoBtn = el('undoBtn');
const bookCheck = el('bookCheck'), explainCheck = el('explainCheck'), explainEl = el('explain');
const ratingValueEl = el('ratingValue'), ratingGamesEl = el('ratingGames');

let engine = null;
let size = 8, half = 4;
let cells = new Map();          // square number -> cell element
let legalMoves = [];
let humanSide = 'black';
let selectedFrom = null;
let busy = false;
let plies = 0;                  // human + engine moves played this game, for Undo's guard
let gameOver = false;
let currentFen = null;

// ── rating (localStorage) ──

function loadRating() {
  try {
    const raw = localStorage.getItem(RATING_KEY);
    return raw ? PlayerRatingTracker.fromJSON(JSON.parse(raw)) : new PlayerRatingTracker();
  } catch {
    return new PlayerRatingTracker();
  }
}
let rating = loadRating();

function saveRating() {
  try { localStorage.setItem(RATING_KEY, JSON.stringify(rating.toJSON())); } catch { /* storage unavailable; rating still works this session */ }
}

function renderRating() {
  ratingValueEl.textContent = Math.round(rating.rating);
  ratingGamesEl.textContent = `${rating.games} game${rating.games === 1 ? '' : 's'}`;
}

// ── FEN parsing (board numbering mirrors src/core/board.js) ──

function parseFen(fen) {
  const pieces = new Map();
  const parts = fen.trim().replace(/\.$/, '').split(':');
  for (const part of parts.slice(1)) {
    const t = part.trim();
    if (!t) continue;
    const color = t[0].toUpperCase() === 'B' ? 'black' : 'white';
    for (const raw of t.slice(1).split(',')) {
      const item = raw.trim();
      if (!item) continue;
      const king = item[0].toUpperCase() === 'K';
      const n = parseInt(king ? item.slice(1) : item, 10);
      pieces.set(n, { color, king });
    }
  }
  return pieces;
}

function buildBoard() {
  half = size / 2;
  boardEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  boardEl.style.gridTemplateRows = `repeat(${size}, 1fr)`;
  boardEl.innerHTML = '';
  cells = new Map();
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const dark = (r + c) % 2 === 1;
      const sq = document.createElement('div');
      sq.className = `sq ${dark ? 'dark' : 'light'}`;
      if (dark) {
        const k = (c - (r % 2 === 0 ? 1 : 0)) / 2;
        const num = r * half + k + 1;
        sq.dataset.num = String(num);
        const tag = document.createElement('span');
        tag.className = 'num'; tag.textContent = String(num);
        sq.appendChild(tag);
        cells.set(num, sq);
      }
      boardEl.appendChild(sq);
    }
  }
}

function render() {
  if (!currentFen) return;
  const pieces = parseFen(currentFen);
  const destSet = new Set(selectedFrom != null ? legalMoves.filter((m) => m.from === selectedFrom).map((m) => m.to) : []);
  const originSet = new Set(!gameOver && !busy ? legalMoves.map((m) => m.from) : []);
  for (const [num, sqEl] of cells) {
    sqEl.classList.toggle('playable', originSet.has(num));
    sqEl.classList.toggle('selected', num === selectedFrom);
    sqEl.classList.toggle('dest', destSet.has(num));
    const existing = sqEl.querySelector('.piece');
    if (existing) existing.remove();
    const p = pieces.get(num);
    if (p) {
      const piece = document.createElement('div');
      piece.className = `piece ${p.color}`;
      if (p.king) piece.textContent = 'K';
      sqEl.appendChild(piece);
    }
  }
}

// ── status / log / toast ──

function setStatus(text) { statusEl.textContent = text; }

function appendLog(notation, side) {
  const li = document.createElement('li');
  li.textContent = `${side === 'black' ? 'Black' : 'White'}: ${notation}`;
  moveLogEl.appendChild(li);
  moveLogEl.scrollTop = moveLogEl.scrollHeight;
  plies++;
  moveCountEl.textContent = `${plies} ply${plies === 1 ? '' : 's'} played`;
}

function popLog() { if (moveLogEl.lastElementChild) moveLogEl.removeChild(moveLogEl.lastElementChild); }

function toast(msg, ms = 4200) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

// ── strength slider ──

function refreshStrengthLabel() {
  const level = Number(strengthSlider.value);
  const preset = STRENGTH_PRESETS[level];
  strengthName.textContent = preset.name;
  strengthLevel.textContent = String(level);
  strengthHint.textContent = `~${ratingForStrengthLevel(level)} (an estimate — see note below)`;
}

strengthSlider.addEventListener('input', refreshStrengthLabel);
strengthSlider.addEventListener('change', async () => {
  if (!engine) return;
  await engine.setOption('StrengthLevel', Number(strengthSlider.value));
});
bookCheck.addEventListener('change', async () => {
  if (!engine) return;
  await engine.setOption('UseBook', bookCheck.checked);
});

// ── engine lifecycle ──

async function loadBookJSON(variant) {
  try {
    const res = await fetch(new URL(`../books/${variant}.json`, import.meta.url));
    if (!res.ok) return null;
    const json = await res.json();
    return json.entries && json.entries.length ? json : null;
  } catch {
    return null; // offline, opened over file://, or no matching book file — play without one
  }
}

async function setupEngine(variant) {
  if (engine) { engine.terminate(); engine = null; }
  size = VARIANT_SIZE[variant] ?? 8;
  buildBoard();
  const bookJSON = await loadBookJSON(variant);
  engine = await createEngine({ options: { variant, bookJSON } });
  await engine.setOption('StrengthLevel', Number(strengthSlider.value));
  await engine.setOption('UseBook', bookCheck.checked);
}

async function newGame() {
  busy = true; gameOver = false; selectedFrom = null; plies = 0;
  moveLogEl.innerHTML = ''; moveCountEl.textContent = '—'; explainEl.hidden = true;
  undoBtn.disabled = true;
  setStatus('Setting up…');
  await setupEngine(variantSelect.value);
  humanSide = sideSelect.value === 'random' ? (Math.random() < 0.5 ? 'black' : 'white') : sideSelect.value;
  const state = await engine.setPosition('startpos');
  currentFen = state.fen;
  legalMoves = await engine.getLegalMoves();
  busy = false;
  setStatus(`You are ${humanSide === 'black' ? 'Black' : 'White'}.`);
  render();
  if (state.sideToMove !== humanSide) await engineTurn();
}

async function engineTurn() {
  busy = true; render();
  setStatus('Lexicon is thinking…');
  const explain = explainCheck.checked;
  const r = await engine.analyze({
    explain,
    onInfo: (i) => setStatus(`Lexicon is thinking… depth ${i.depth}, score ${i.score}`),
  });
  if (!r.bestMove) { busy = false; return; } // defensive; status.over is checked after every move
  const side = humanSide === 'black' ? 'white' : 'black';
  appendLog(r.bestMove, side);
  if (explain && r.explanation && r.explanation.reasons.length) {
    explainEl.hidden = false;
    explainEl.textContent = `Lexicon played ${r.bestMove} (${r.source}): ${r.explanation.reasons.join('; ')}`;
  } else {
    explainEl.hidden = true;
  }
  const res = await engine.makeMove(r.bestMove);
  currentFen = res.fen;
  legalMoves = await engine.getLegalMoves();
  busy = false;
  undoBtn.disabled = plies < 2;
  render();
  if (res.status.over) { await finishGame(res.status); return; }
  setStatus('Your move.');
}

async function playHumanMove(move) {
  busy = true;
  const res = await engine.makeMove(move.notation);
  currentFen = res.fen;
  appendLog(move.notation, humanSide);
  legalMoves = await engine.getLegalMoves();
  selectedFrom = null;
  busy = false;
  render();
  undoBtn.disabled = plies < 2;
  if (res.status.over) { await finishGame(res.status); return; }
  await engineTurn();
}

async function finishGame(status) {
  gameOver = true;
  const level = Number(strengthSlider.value);
  const r = rating.recordGame({ side: humanSide, winner: status.winner, strengthLevel: level });
  saveRating(); renderRating();
  const verb = status.winner === 'draw' ? 'drew' : status.winner === humanSide ? 'won' : 'lost';
  const sign = r.delta > 0 ? '+' : '';
  setStatus(`Game over — ${status.reason}. You ${verb}.`);
  toast(`You ${verb} (${status.reason}). Rating ${Math.round(r.rating)} (${sign}${r.delta}).`);
  render();
}

// ── input ──

boardEl.addEventListener('click', async (e) => {
  if (busy || gameOver || !engine) return;
  const sqEl = e.target.closest('.sq.dark');
  if (!sqEl) return;
  const num = Number(sqEl.dataset.num);
  if (selectedFrom == null) {
    if (legalMoves.some((m) => m.from === num)) { selectedFrom = num; render(); }
    return;
  }
  if (num === selectedFrom) { selectedFrom = null; render(); return; }
  const dest = legalMoves.find((m) => m.from === selectedFrom && m.to === num);
  if (dest) { await playHumanMove(dest); return; }
  if (legalMoves.some((m) => m.from === num)) { selectedFrom = num; render(); return; }
  selectedFrom = null; render();
});

newGameBtn.addEventListener('click', () => { newGame().catch((err) => setStatus(`Error: ${err.message}`)); });
variantSelect.addEventListener('change', () => { newGame().catch((err) => setStatus(`Error: ${err.message}`)); });
sideSelect.addEventListener('change', () => { newGame().catch((err) => setStatus(`Error: ${err.message}`)); });

undoBtn.addEventListener('click', async () => {
  if (busy || plies < 2 || !engine) return;
  busy = true;
  await engine.undoMove();                 // undo the engine's reply
  const back = await engine.undoMove();     // undo your move
  if (back && back.result) currentFen = back.result.fen;
  legalMoves = await engine.getLegalMoves();
  selectedFrom = null; gameOver = false;
  plies = Math.max(0, plies - 2);
  moveCountEl.textContent = `${plies} ply${plies === 1 ? '' : 's'} played`;
  popLog(); popLog();
  busy = false;
  undoBtn.disabled = plies < 2;
  setStatus('Your move.');
  render();
});

// ── boot ──

refreshStrengthLabel();
renderRating();
setStatus('Loading engine…');
newGame().catch((err) => setStatus(`Failed to start: ${err.message}`));
