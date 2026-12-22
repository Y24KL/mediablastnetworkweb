// Makes dist/mediablast-site.zip for cPanel: only what visitors and the admin need.
// The large originals in image/, public/ and videos/ are not used by any page.
// Run: npm run package   (needs the `zip` command)
import { execFileSync as run } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'dist'), site = path.join(out, 'site');
run('node', ['tools/build.mjs', '--check'], { cwd: root, stdio: 'inherit' });
rmSync(out, { recursive: true, force: true }); mkdirSync(site, { recursive: true });
const files = run('git', ['ls-files', '-z', '--', ':(glob)*.html', ':(glob)*.php', 'robots.txt', 'sitemap.xml', 'admin', 'assets', 'js', 'data'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
for (const f of files) cpSync(path.join(root, f), path.join(site, f));
// cPanel servers show 404.shtml for missing pages.
copyFileSync(path.join(root, '404.html'), path.join(site, '404.shtml'));
run('zip', ['-qrX', '../mediablast-site.zip', '.'], { cwd: site });
console.log(`dist/mediablast-site.zip: ${files.length + 1} files`);
