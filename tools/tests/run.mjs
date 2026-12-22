// Runs the suites side by side. Playwright must be installed: npm i --no-save playwright && npx playwright install chromium
import { run } from 'node:test'; import { spec } from 'node:test/reporters'; import { fileURLToPath } from 'node:url';
run({ files: ['pages', 'features', 'story'].map((n) => fileURLToPath(new URL(`${n}.test.mjs`, import.meta.url))), concurrency: 2 }).on('test:fail', () => { process.exitCode = 1; }).compose(spec).pipe(process.stdout);
