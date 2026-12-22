// Story text, as the newsroom types it: an empty line between paragraphs, "## " for a heading, "- " for a list, [words](https://address) for a link.
// Used by the build and the browser. story.php follows the same rules.
const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|[\w-]+\.html(?:[?#][^\s)]*)?)\)/g;
export function runs(text) {
  const out = []; let at = 0;
  for (const m of text.matchAll(LINK)) { if (m.index > at) out.push({ text: text.slice(at, m.index) }); out.push({ text: m[1], href: m[2] }); at = m.index + m[0].length; }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
export function blocks(body) {
  return String(body || '').replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).flatMap((b) => {
    if (b.startsWith('## ')) { const [head, ...rest] = b.split('\n'); return [{ tag: 'h2', runs: [{ text: head.slice(3).trim() }] }, ...(rest.length ? blocks(rest.join('\n')) : [])]; }
    const lines = b.split('\n');
    return [lines.every((l) => /^- /.test(l.trim())) ? { tag: 'ul', items: lines.map((l) => runs(l.trim().slice(2))) } : { tag: 'p', runs: runs(b) }];
  });
}
/** The first paragraph as plain text, cut at a word. Used on cards and in search results. */
export function summaryOf(n, max = 155) {
  const p = blocks(n.body).find((b) => b.tag === 'p'), t = String(n.summary || (p ? p.runs.map((r) => r.text).join('') : '')).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '…' : t;
}
