// Static server for local work: node tools/serve.mjs [port]
import http from 'node:http'; import { createReadStream } from 'node:fs'; import { stat } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', xml: 'application/xml', txt: 'text/plain', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', mp4: 'video/mp4', mp3: 'audio/mpeg' };
export function serve(port = 0) {
  const server = http.createServer(async (req, res) => {
    try {
      let file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) throw 0;
      if (/[\\/](\.|node_modules)/.test(file.slice(ROOT.length))) throw 0;
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const { size } = await stat(file), head = { 'Content-Type': TYPES[file.split('.').pop().toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      if (m && +m[1] < size) { const end = m[2] ? Math.min(+m[2], size - 1) : size - 1; res.writeHead(206, { ...head, 'Content-Range': `bytes ${m[1]}-${end}/${size}`, 'Content-Length': end - m[1] + 1 }); createReadStream(file, { start: +m[1], end }).pipe(res); return; }
      res.writeHead(200, { ...head, 'Content-Length': size }); createReadStream(file).pipe(res);
    } catch { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); createReadStream(path.join(ROOT, '404.html')).pipe(res); }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ url: `http://localhost:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(+process.argv[2] || 8080)).url);
