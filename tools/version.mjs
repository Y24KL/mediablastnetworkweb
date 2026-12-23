// Scripts and styles carry a version, such as main.js?v=1a2b3c4d. A browser that kept yesterday's files
// would otherwise mix them with today's, and one missing export stops every script on the page.
import { createHash } from 'node:crypto'; import { readFileSync, readdirSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d) => readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(`${d}/${f.name}`) : /\.(js|css)$/.test(f.name) ? [`${d}/${f.name}`] : [])).sort();
const FILES = ['assets/js', 'assets/css', 'assets/vendor', 'js'].flatMap(walk), text = (f) => readFileSync(path.join(ROOT, f), 'utf8'), bare = (s) => s.replace(/(\.(?:js|css))\?v=[0-9a-f]{8}/g, '$1');
const hash = createHash('sha256'); for (const f of FILES) hash.update(f).update(bare(text(f)));
export const VERSION = hash.digest('hex').slice(0, 8);
/** Script and style tags in a page. */
export const mark = (html) => bare(html).replace(/((?:src|href)="(?!https?:|\/\/)[^"?]+\.(?:js|css))"/g, `$1?v=${VERSION}"`);
/** The imports inside our own scripts, and the hand-written admin pages. */
export async function stamp(emit) {
  let changed = false;
  for (const f of FILES.filter((x) => /^(assets\/js|js)\//.test(x))) { const was = text(f), now = bare(was).replace(/((?:from |import |import\()'\.{1,2}\/[^'?]+\.js)'/g, `$1?v=${VERSION}'`); if (now !== was) { await emit(f, now); changed = true; } }
  for (const f of ['admin/dashboard.html', 'admin/login.html']) if (mark(text(f)) !== text(f)) { await emit(f, text(f)); changed = true; }
  return changed;
}
