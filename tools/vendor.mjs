// Copies pinned third-party files into /assets so the live site loads nothing from CDNs.
import { build } from 'esbuild';
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const nm = path.join(here, 'node_modules');
const ver = async (p) => JSON.parse(await readFile(path.join(nm, p, 'package.json'), 'utf8')).version;

await build({
  stdin: { contents: "export { animate, inView, scroll, stagger } from 'motion';", resolveDir: here },
  bundle: true, format: 'esm', minify: true, target: 'es2020',
  banner: { js: `/* motion ${await ver('motion')} | MIT | motion.dev */` },
  outfile: path.join(root, 'assets/vendor/motion.js'),
});
await cp(path.join(nm, 'hls.js/dist/hls.light.min.mjs'), path.join(root, 'assets/vendor/hls.js'));
const hls = path.join(root, 'assets/vendor/hls.js');
await writeFile(hls, `/* hls.js ${await ver('hls.js')} light | Apache-2.0 */\n` + (await readFile(hls, 'utf8')).replace(/\/\/# sourceMappingURL=.*$/m, ''));
const fonts = path.join(nm, '@fontsource-variable');
await cp(path.join(fonts, 'archivo/files/archivo-latin-wdth-normal.woff2'), path.join(root, 'assets/fonts/archivo.woff2'));
await cp(path.join(fonts, 'manrope/files/manrope-latin-wght-normal.woff2'), path.join(root, 'assets/fonts/manrope.woff2'));
await cp(path.join(fonts, 'archivo/LICENSE'), path.join(root, 'assets/fonts/OFL-archivo.txt'));
await cp(path.join(fonts, 'manrope/LICENSE'), path.join(root, 'assets/fonts/OFL-manrope.txt'));
console.log('vendored');
