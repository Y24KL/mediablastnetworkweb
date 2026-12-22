// Website content for Mediablast Network and Mediablast Specials (existing API, unchanged).
import { $, el, api, status, sayer, imageField, ask, dirty, track } from './api.js';
import { realNews, realProgrammes, realGallery, realTagline } from '../../assets/js/content.js';

const T = (name, label, more = {}) => ({ name, label, ...more });
const FORMS = [
  { at: 'content', title: 'Home page', site: 'network', part: 'hero', path: '/api/admin/network/hero', fields: [T('title', 'Heading'), T('tagline', 'Introduction', { rows: 3 }), T('ctaText', 'Button text'), T('ctaLink', 'Button link', { hint: 'For example live.html' })] },
  { at: 'content', title: 'Social links', site: 'network', part: 'socials', path: '/api/admin/network/socials', fields: [T('youtube', 'YouTube'), T('kingschat', 'KingsChat'), T('twitter', 'X')] },
  { at: 'live-tv', title: 'Broadcast', site: 'network', part: 'live', path: '/api/admin/network/live', fields: [T('status', 'Status', { options: [['offline', 'Off air'], ['live', 'On air']] }), T('streamTitle', 'Title viewers see'), T('youtubeLink', 'YouTube link', { hint: 'Used first when it is filled in' }), T('m3u8Url', 'Stream address (.m3u8)', { hint: 'Used when there is no YouTube link' }), T('offlineVideoUrl', 'Video to play when off air')] },
  { at: 'specials', title: 'Specials home page', site: 'specials', part: 'hero', path: '/api/admin/hero', fields: [T('tagline', 'Introduction', { rows: 3 }), T('ctaText', 'Button text'), T('ctaLink', 'Button link', { hint: 'For example #contact' })] },
  { at: 'specials', title: 'Specials broadcast', site: 'specials', part: 'live', path: '/api/admin/live', fields: [T('status', 'Status', { options: [['offline', 'Off air'], ['live', 'On air']] }), T('videoId', 'YouTube video ID', { hint: 'The 11 characters after "v=" in the link' }), T('nextStreamAt', 'Next broadcast', { type: 'datetime-local' }), T('channelUrl', 'YouTube channel link')] },
  { at: 'specials', title: 'Specials social links', site: 'specials', part: 'socials', path: '/api/admin/socials', fields: [T('youtube', 'YouTube'), T('instagram', 'Instagram'), T('kingschat', 'KingsChat'), T('twitter', 'X')] },
];
const LISTS = [
  { at: 'programmes', title: 'Programmes', add: 'Add a programme', site: 'network', part: 'programs', path: '/api/admin/network/programs', real: realProgrammes, one: 'programme', sub: 'tag', fields: [T('title', 'Title', { required: true }), T('tag', 'Label', { hint: 'For example Weekly, or Special event' }), T('description', 'Description', { rows: 3 }), T('imageUrl', 'Picture', { image: true }), T('videoUrl', 'YouTube link', { hint: 'Adds a preview player' })] },
  { at: 'news', title: 'Stories', add: 'Write a story', site: 'network', part: 'news', path: '/api/admin/network/news', real: realNews, one: 'story', sub: 'category', fields: [T('title', 'Headline', { required: true }), T('category', 'Category', { hint: 'Use Sponsored for paid stories. The site then labels them.' }), T('imageUrl', 'Picture', { image: true }), T('body', 'Story', { rows: 12, required: true, hint: 'Leave an empty line between paragraphs' })] },
  { at: 'specials', title: 'Episodes', add: 'Add an episode', site: 'specials', part: 'gallery', path: '/api/admin/gallery', real: realGallery, one: 'episode', sub: 'videoId', fields: [T('title', 'Title', { required: true }), T('imageUrl', 'Picture', { image: true }), T('videoId', 'YouTube video ID'), T('driveFileId', 'Google Drive file ID', { hint: 'Used when there is no YouTube ID. Share the file with anyone who has the link.' })] },
];
let n = 0;
const local = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

function field(f, value, say) {
  const id = `c${++n}`, hint = f.hint && `${id}-h`;
  const base = { id, name: f.name, required: f.required, 'aria-describedby': hint };
  const input = f.options ? el('select', base, f.options.map(([v, t]) => el('option', { value: v, text: t }))) : f.rows ? el('textarea', { ...base, rows: f.rows }) : el('input', { ...base, type: f.type || 'text' });
  input.value = f.type === 'datetime-local' ? (value ? local(value) : '') : value ?? (f.options ? f.options[0][0] : '');
  return el('div', { class: 'field' }, el('label', { for: id, text: f.label }), f.image ? imageField(input, say) : input, hint && el('p', { class: 'hint', id: hint, text: f.hint }));
}
function editor(def, value, button, save) {
  const st = status(), say = sayer(st), btn = el('button', { class: 'btn', type: 'submit', text: button });
  const form = el('form', { class: 'edit' }, def.fields.map((f) => field(f, value?.[f.name], say)), el('div', { class: 'edit-foot' }, btn, st));
  track(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(def.fields.map((f) => { const v = form.elements[f.name].value.trim(); return [f.name, f.type === 'datetime-local' ? (v ? new Date(v).toISOString() : null) : v]; }));
    btn.disabled = true;
    try { await save(body, form, say); dirty.delete(form); try { sessionStorage.removeItem('mb-network'); sessionStorage.removeItem('mb-specials'); } catch { /* optional */ } } catch (err) { say(err.message, true); }
    btn.disabled = false;
  });
  return form;
}
const panel = (title, ...kids) => el('section', { class: 'panel' }, el('h2', { text: title }), ...kids);

function drawList(def, box, items, sample) {
  const row = (item) => {
    const name = el('span', { class: 'row-t', text: item.title });
    const d = el('details', { class: 'row' }, el('summary', {}, name, el('span', { class: 'row-s', text: item[def.sub] || '' }), sample.has(item.id) && el('span', { class: 'tag', text: 'Sample, not shown' })));
    // Forms are built when a row is opened, so long lists stay quick.
    d.addEventListener('toggle', () => {
      if (d.children.length > 1) return;
      const form = editor(def, item, 'Save changes', async (body, f, say) => { const next = await api(`${def.path}/${item.id}`, { method: 'PUT', body }); Object.assign(item, next); name.textContent = item.title; say('Saved.'); });
      $('.edit-foot', form).append(el('button', { class: 'mini danger', type: 'button', text: `Delete ${def.one}`, onclick: async () => {
        if (!await ask(`Delete this ${def.one}?`, `“${item.title}” will be removed from the website. This can’t be undone.`, `Delete ${def.one}`)) return;
        try { await api(`${def.path}/${item.id}`, { method: 'DELETE' }); dirty.delete(form); d.remove(); if (!box.children.length) box.append(el('p', { class: 'none', text: `No ${def.title.toLowerCase()} yet.` })); } catch (err) { sayer($('.say', form))(err.message, true); }
      } }));
      d.append(form);
    });
    return d;
  };
  box.replaceChildren(...(items.length ? items.map(row) : [el('p', { class: 'none', text: `No ${def.title.toLowerCase()} yet.` })]));
}

export async function startContent(slot) {
  const data = {}, wait = {};
  const get = (site) => (wait[site] ||= api(site === 'network' ? '/api/network/content' : '/api/content').then((d) => (data[site] = d)));
  for (const def of FORMS) {
    const p = panel(def.title, el('p', { class: 'none', text: 'Loading.' })); slot(def.at).append(p);
    get(def.site).then((c) => p.lastChild.replaceWith(editor(def, c[def.part], 'Save', async (body, f, say) => { data[def.site][def.part] = await api(def.path, { method: 'PUT', body }); say('Saved. The website shows it within a minute.'); })), (e) => { p.lastChild.textContent = e.message; });
  }
  for (const def of LISTS) {
    const box = el('div', { class: 'rows' }, el('p', { class: 'none', text: 'Loading.' })), add = el('details', { class: 'adder' }, el('summary', { text: def.add }));
    const draw = (c) => { const items = c[def.part] || [], good = new Set(def.real(c).map((x) => x.id)); drawList(def, box, items, new Set(items.filter((x) => !good.has(x.id)).map((x) => x.id))); };
    add.append(editor(def, null, def.at === 'news' ? 'Publish story' : def.add, async (body, form, say) => { await api(def.path, { method: 'POST', body }); form.reset(); dirty.delete(form); delete wait[def.site]; draw(await get(def.site)); say(def.at === 'news' ? 'Published.' : 'Added.'); }));
    slot(def.at).append(panel(def.title, add, box));
    get(def.site).then(draw, (e) => { box.replaceChildren(el('p', { class: 'none is-bad', text: e.message })); });
  }
  const [net, spec] = await Promise.allSettled([get('network'), get('specials')]);
  return { network: net.value, specials: spec.value, realNews, realProgrammes, realGallery, realTagline };
}
