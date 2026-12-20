// Assembles the static site into public/ for Vercel.
// web/app.js imports ../src/** and fetches ../books/*.json, so we keep that layout:
//   public/web, public/src, public/books  (+ public/dist if built)
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
rmSync('public', { recursive: true, force: true });
mkdirSync('public', { recursive: true });
for (const dir of ['web', 'src', 'books', 'config', 'dist']) {
  if (existsSync(dir)) cpSync(dir, `public/${dir}`, { recursive: true });
}
console.log('site assembled in public/');
