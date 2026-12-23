// Website content: the pages, live TV, programmes, news, episodes and comment settings.
import { $, el, call, status, sayer, imageField, ask, dirty, track } from './api.js?v=703d8a32';
import { realNews, realProgrammes, realEpisodes } from '../../assets/js/content.js?v=703d8a32';

const T = (name, label, more = {}) => ({ name, label, ...more });
const FORMS = [
  { at: 'content', title: 'Home page', part: 'hero', fields: [T('title', 'Heading'), T('tagline', 'Introduction', { rows: 3 }), T('ctaText', 'Button text'), T('ctaLink', 'Button link', { hint: 'For example live.html' })] },
  { at: 'content', title: 'Social links', part: 'socials', fields: [T('youtube', 'YouTube'), T('kingschat', 'KingsChat'), T('twitter', 'X')] },
  { at: 'live-tv', title: 'Broadcast', part: 'live', fields: [T('status', 'Status', { options: [['offline', 'Off air'], ['live', 'On air']] }), T('streamTitle', 'Title viewers see'), T('youtubeLink', 'YouTube link', { hint: 'Used first when it is filled in' }), T('m3u8Url', 'Stream address (.m3u8)', { hint: 'Used when there is no YouTube link' }), T('offlineVideoUrl', 'Video to play when off air')] },
  { at: 'comments', title: 'Comment settings', part: 'comments', fields: [T('mode', 'New comments', { options: [['open', 'Show straight away'], ['check', 'Wait for me to approve'], ['off', 'Comments closed']] }), T('words', 'Words to hold back', { rows: 4, hint: 'Separate with commas. A comment with one of these waits for you. Visitors never see this list.' })] },
];
/** Accepts a full YouTube link or the bare 11 characters. */
export const videoId = (v) => (/^[\w-]{11}$/.test(v) ? v : (/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})(?![\w-])/.exec(v) || [])[1] || '');
const LISTS = [
  { at: 'programmes', title: 'Programmes', add: 'Add a programme', kind: 'programme', real: (l) => realProgrammes({ programs: l }), one: 'programme', sub: 'tag', fields: [T('title', 'Title', { required: true }), T('tag', 'Label', { hint: 'For example Weekly, or Special event' }), T('description', 'Description', { rows: 3 }), T('imageUrl', 'Picture', { image: true }), T('videoUrl', 'YouTube link', { hint: 'Adds a preview player' })] },
  { at: 'news', title: 'Stories', add: 'Write a story', kind: 'news', real: (l) => realNews({ news: l }), one: 'story', sub: 'category', fields: [T('title', 'Headline', { required: true }), T('category', 'Section', { options: [['Nigeria', 'Nigeria'], ['World', 'World'], ['Ministry', 'Ministry'], ['Mediablast', 'Mediablast'], ['Sponsored', 'Sponsored (paid, labelled on the site)']] }), T('summary', 'Summary for Google', { rows: 2, hint: 'One sentence, up to 155 letters. Leave empty to use the first paragraph.' }), T('author', 'Written by'), T('imageUrl', 'Picture', { image: true }), T('body', 'Story', { rows: 14, required: true, hint: 'Leave an empty line between paragraphs. Start a line with ## for a heading or - for a list. For a link, type [the words](https://the-address).' })] },
  { at: 'episodes', title: 'Added episodes', add: 'Add an episode', kind: 'episode', real: (l) => realEpisodes({ episodes: l }), one: 'episode', sub: 'group', fields: [T('title', 'Title', { required: true }), T('videoId', 'YouTube link', { hint: 'Paste the link to the video' }), T('driveFileId', 'Google Drive file ID', { hint: 'Used when there is no YouTube link. Share the file with anyone who has the link.' }), T('group', 'Show under', { options: [['Mediablast Specials', 'Mediablast Specials'], ['Testimonies of Praise', 'Testimonies of Praise'], ['Broadcasts', 'Broadcasts'], ['Music', 'Music'], ['Weddings and events', 'Weddings and events'], ['Healing and testimonies', 'Healing and testimonies'], ['Features', 'Features'], ['Shorts', 'Shorts']] }), T('imageUrl', 'Picture', { image: true, hint: 'Leave empty to use the YouTube picture' })],
    tidy: (b) => { const id = videoId(b.videoId); if (b.videoId && !id) throw new Error('That is not a YouTube link. Copy it from the address bar of the video.'); if (!id && !b.driveFileId) throw new Error('Add a YouTube link or a Google Drive file ID.'); return { ...b, videoId: id }; } },
];
let n = 0;
const REST = '/rest/v1/', WANT = { Prefer: 'return=representation' };
const flat = (r) => ({ ...r.data, id: r.id });
const forget = () => { try { sessionStorage.removeItem('mb-site'); } catch { /* optional */ } };

function field(f, value, say) {
  const id = `c${++n}`, hint = f.hint && `${id}-h`;
  const base = { id, name: f.name, required: f.required, 'aria-describedby': hint };
  const input = f.options ? el('select', base, f.options.map(([v, t]) => el('option', { value: v, text: t }))) : f.rows ? el('textarea', { ...base, rows: f.rows }) : el('input', { ...base, type: 'text' });
  // Keep an older value that is no longer in the list.
  if (f.options && value && !f.options.some(([v]) => v === value)) input.append(el('option', { value, text: value }));
  input.value = value ?? (f.options ? f.options[0][0] : '');
  return el('div', { class: 'field' }, el('label', { for: id, text: f.label }), f.image ? imageField(input, say) : input, hint && el('p', { class: 'hint', id: hint, text: f.hint }));
}
function editor(def, value, button, save) {
  const st = status(), say = sayer(st), btn = el('button', { class: 'btn', type: 'submit', text: button });
  const form = el('form', { class: 'edit' }, def.fields.map((f) => field(f, value?.[f.name], say)), el('div', { class: 'edit-foot' }, btn, st));
  track(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); btn.disabled = true;
    try { const body = Object.fromEntries(def.fields.map((f) => [f.name, form.elements[f.name].value.trim()])); await save(def.tidy ? def.tidy(body) : body, form, say); dirty.delete(form); forget(); } catch (err) { say(err.message, true); }
    btn.disabled = false;
  });
  return form;
}
const panel = (title, ...kids) => el('section', { class: 'panel' }, el('h2', { text: title }), ...kids);

function drawList(def, box, items, sample) {
  const none = () => el('p', { class: 'none', text: `No ${def.title.toLowerCase()} yet.` });
  const row = (item) => {
    const name = el('span', { class: 'row-t', text: item.title }), sub = el('span', { class: 'row-s', text: item[def.sub] || '' }), tag = el('span', { class: 'tag' }), at = () => `${REST}site_items?id=eq.${item.id}`;
    const show = () => { name.textContent = item.title; sub.textContent = item[def.sub] || ''; tag.textContent = item.hidden ? 'Taken off the website' : sample.has(item.id) ? 'Not shown: something is missing' : ''; tag.hidden = !tag.textContent; };
    // A story built into the site gets its own record the first time it is changed. The website then uses that one.
    const store = async (change) => {
      const { id, added, ...old } = item, data = { ...old, ...change };
      const { data: got } = id ? await call(at(), { method: 'PATCH', body: { data }, headers: WANT }) : await call(`${REST}site_items`, { method: 'POST', body: { kind: def.kind, data }, headers: WANT });
      if (!got.length) throw new Error('That one no longer exists. Reload the page.');
      Object.assign(item, flat(got[0])); forget(); show();
    };
    const d = el('details', { class: 'row' }, el('summary', {}, name, sub, tag)); show();
    // Forms are built when a row is opened, so long lists stay quick.
    d.addEventListener('toggle', () => {
      if (d.children.length > 1) return;
      const form = editor(def, item, 'Save changes', async (body, f, say) => { await store(body); say('Saved.'); }), foot = $('.edit-foot', form), fail = (err) => sayer($('.say', form))(err.message, true);
      if (item.page) {
        const off = el('button', { class: 'mini', type: 'button' }), word = () => { off.textContent = item.hidden ? 'Put back on the website' : 'Take off the website'; off.classList.toggle('danger', !item.hidden); }; word();
        off.addEventListener('click', async () => {
          if (!item.hidden && !await ask(`Take this ${def.one} off the website?`, `“${item.title}” will no longer be shown. You can put it back at any time.`, 'Take it off')) return;
          off.disabled = true; try { await store({ hidden: !item.hidden }); word(); sayer($('.say', form))(item.hidden ? 'Taken off the website.' : 'Back on the website.'); } catch (err) { fail(err); } off.disabled = false;
        });
        foot.append(off, el('a', { href: `../${item.page}`, target: '_blank', rel: 'noopener', text: 'View on the website' }));
      } else foot.append(el('button', { class: 'mini danger', type: 'button', text: `Delete ${def.one}`, onclick: async () => {
        if (!await ask(`Delete this ${def.one}?`, `“${item.title}” will be removed from the website. This can’t be undone.`, `Delete ${def.one}`)) return;
        try { await call(at(), { method: 'DELETE' }); forget(); dirty.delete(form); d.remove(); if (!box.children.length) box.append(none()); } catch (err) { fail(err); }
      } }));
      d.append(form);
    });
    return d;
  };
  box.replaceChildren(...(items.length ? items.map(row) : [none()]));
}
/** Stories built into the site that have not been edited yet, placed among the saved ones by date. */
async function withBuiltIn(saved) {
  let built = []; try { const r = await fetch('../data/stories.json', { cache: 'no-cache' }); if (r.ok) built = await r.json(); } catch { /* the saved ones still show */ }
  const have = new Set(saved.map((s) => s.page)), time = (s) => +new Date(s.published || s.added);
  return [...saved, ...built.filter((b) => !have.has(b.page))].sort((a, b) => time(b) - time(a));
}

export async function startContent(slot) {
  const parts = call(`${REST}site_content?select=section,data`).then(({ data }) => Object.fromEntries(data.map((r) => [r.section, r.data])));
  const items = async (kind) => (await call(`${REST}site_items?kind=eq.${kind}&select=id,data,created_at&order=created_at.${kind === 'programme' ? 'asc' : 'desc'}&limit=1000`)).data.map((r) => ({ ...flat(r), ...(kind === 'news' ? { added: r.created_at } : {}) }));
  const site = {}, got = [parts.then((p) => Object.assign(site, p))];
  for (const def of FORMS) {
    const p = panel(def.title, el('p', { class: 'none', text: 'Loading.' })); slot(def.at).append(p);
    parts.then((c) => p.lastChild.replaceWith(editor(def, c[def.part], 'Save', async (body, f, say) => { await call(`${REST}site_content?on_conflict=section`, { method: 'POST', body: { section: def.part, data: { ...c[def.part], ...body } }, headers: { Prefer: 'resolution=merge-duplicates' } }); c[def.part] = { ...c[def.part], ...body }; say('Saved. The website shows it within a minute.'); })), (e) => { p.lastChild.textContent = e.message; });
  }
  for (const def of LISTS) {
    const box = el('div', { class: 'rows' }, el('p', { class: 'none', text: 'Loading.' })), add = el('details', { class: 'adder' }, el('summary', { text: def.add }));
    const draw = async (list) => { if (def.kind === 'news') list = await withBuiltIn(list); site[def.kind] = def.real(list); drawList(def, box, list, new Set(list.filter((x) => x.id && !def.real([x]).length).map((x) => x.id))); };
    add.append(editor(def, null, def.at === 'news' ? 'Publish story' : def.add, async (body, form, say) => { await call(`${REST}site_items`, { method: 'POST', body: { kind: def.kind, data: body } }); form.reset(); dirty.delete(form); await draw(await items(def.kind)); say(def.at === 'news' ? 'Published.' : 'Added.'); }));
    slot(def.at).append(panel(def.title, add, box));
    got.push(items(def.kind).then(draw).catch((e) => { box.replaceChildren(el('p', { class: 'none is-bad', text: e.message })); throw e; }));
  }
  const done = await Promise.allSettled(got);
  return done.some((r) => r.status === 'rejected') ? null : site;
}
