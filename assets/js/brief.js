// Every enquiry form opens into a room of its own: one question at a time, a picture that follows the
// answers, and a plain-English brief that writes itself. The plain form stays in the page for people
// without JavaScript, or who prefer it.
import { $, $$, el, icon } from './dom.js?v=fc440aa1';
import { animate, calm, EASE, OUT } from './motion.js?v=fc440aa1';
import { FLOWS, BUDGETS, PICS, LATER } from './flows.js?v=fc440aa1';
import { crowd } from './crowd.js?v=fc440aa1';
const WEEK = 6048e5, CALL = '+234 802 143 2016';
const read = (s, k) => { try { return JSON.parse(s.getItem(k)); } catch { return null; } };
const write = (s, k, v) => { try { if (v == null) s.removeItem(k); else s.setItem(k, JSON.stringify(v)); } catch { /* storage is optional */ } };
const day = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;
const SOON = ['As soon as possible', 'In the next few months', 'We’re flexible'];
let uid = 0;

/** A picture that changes with a cut along the logo's angle. */
function screen() {
  const box = el('div', { class: 'screen', 'aria-hidden': 'true' }); let now = '';
  return { box, show(name) {
    if (!name || name === now) return; now = name;
    const [s, l] = PICS[name.split('-')[0]], at = (w) => `assets/img/${name}-${w}.webp`, old = [...box.children];
    const img = el('img', { srcset: `${at(s)} ${s}w, ${at(l)} ${l}w`, sizes: '(min-width: 901px) 44vw, 100vw', src: at(s), alt: '' });
    box.append(img); const tidy = () => old.forEach((o) => o.remove());
    if (!old.length || calm.matches) return tidy();
    animate(img, { clipPath: ['polygon(100% 0%, 100% 0%, 100% 100%, 130% 100%)', 'polygon(-30% 0%, 100% 0%, 100% 100%, 0% 100%)'] }, { duration: 0.42, ease: OUT }).then(tidy);
  } };
}
/** A month to tap. */
function calendar(label, value, pick) {
  const today = iso(new Date()), v = value ? new Date(value + 'T12:00') : new Date(); let y = v.getFullYear(), m = v.getMonth();
  const name = el('p', { class: 'cal-name', 'aria-live': 'polite' }), grid = el('div', { class: 'cal-days' });
  const turn = (n, text, d) => { const b = el('button', { class: 'cal-turn', type: 'button', 'aria-label': text, onclick: () => { m += n; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } draw(); } }); b.append(icon(d)); return b; };
  const prev = turn(-1, 'Previous month', 'M15 5l-7 7 7 7'), next = turn(1, 'Next month', 'M9 5l7 7-7 7');
  function draw() {
    const first = new Date(y, m, 1), n = new Date(y, m + 1, 0).getDate(); name.textContent = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    prev.disabled = iso(first) <= today;
    grid.replaceChildren(...['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => el('span', { 'aria-hidden': 'true', text: d })), ...Array.from({ length: n }, (_, i) => {
      const at = iso(new Date(y, m, i + 1)), b = el('button', { type: 'button', text: String(i + 1), 'aria-label': day(at), 'aria-pressed': String(at === value), disabled: at < today, onclick: () => { value = at; $$('button', grid).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); pick(at); } });
      if (!i) b.style.gridColumnStart = ((first.getDay() + 6) % 7) + 1; return b;
    }));
  }
  draw(); return el('div', { class: 'cal', role: 'group', 'aria-label': label }, el('div', { class: 'cal-top' }, prev, name, next), grid);
}

export function guide(form, send) {
  const type = form.dataset.enquiry, KEY = `mb_brief_${type}`, WHO = 'mb_brief_who', blank = () => ({ service: '', sub: '', answers: {}, date: '', soon: '', place: '', budget: '', words: '' });
  const saved = read(localStorage, KEY);
  let a = saved && Date.now() - saved.at < WEEK && FLOWS[type].services[saved.a?.service] ? { ...blank(), ...saved.a } : blank();
  let who = { name: '', email: '', phone: '', organisation: '', reply: 'Email', ...read(sessionStorage, WHO) }, at = 0, sending = false, sent = false, timer, room = null;

  /* ---------- What to ask ---------- */
  const flow = () => FLOWS[FLOWS[type].services[a.service]?.to || type];
  const branched = () => !!FLOWS[type].services[a.service]?.to;
  const chosen = () => (branched() ? flow().services[a.sub] : FLOWS[type].services[a.service]);
  const service = () => (branched() ? a.sub : a.service);
  const steps = () => {
    const s = ['service']; if (branched()) s.push('sub');
    const c = chosen(), f = flow();
    for (const q of c?.qs || []) s.push(q.id);
    if (f.when || c?.when) s.push('date');
    if (f.place) s.push('place'); if (f.budget) s.push('budget');
    return [...s, 'words', 'name', 'you'];
  };
  const keep = () => { write(localStorage, KEY, a.service ? { at: Date.now(), a } : null); write(sessionStorage, WHO, who); };
  const picture = () => chosen()?.pic || FLOWS[type].services[a.service]?.pic || FLOWS[type].pic;

  /* ---------- The brief that writes itself ---------- */
  const said = (q) => a.answers[q.id]?.filter((x) => q.options.includes(x)) || [];
  function parts() {
    const c = chosen(), p = [], need = c?.say;
    p.push(need ? [/^to /.test(need) ? 'I want ' : 'I need '] : ['I need '], need ? [need, 'service'] : ['…', 'gap']);
    for (const q of c?.qs || []) if (q.say && said(q).length) p.push([' '], [q.say(said(q)), q.id]);
    if (a.place) p.push([' in '], [a.place, 'place']);
    if (a.date) p.push([', on or around '], [day(a.date), 'date']); else if (a.soon) p.push([', '], [a.soon.toLowerCase(), 'date']);
    if (a.budget && a.budget !== BUDGETS.at(-1)) p.push([', with a budget of '], [a.budget[0] === '₦' ? a.budget : a.budget[0].toLowerCase() + a.budget.slice(1), 'budget']);
    p.push(['.']); return p;
  }
  const sentence = () => parts().map(([t]) => t).join('');
  function facts() {
    const f = [['Service', service(), branched() ? 'sub' : 'service']];
    for (const q of chosen()?.qs || []) if (said(q).length) f.push([q.ask, said(q).join(', '), q.id]);
    if (a.date || a.soon) f.push(['When', a.date ? day(a.date) : a.soon, 'date']);
    if (a.place) f.push(['Where', a.place, 'place']); if (a.budget) f.push(['Budget', a.budget, 'budget']);
    if (a.words) f.push(['In your words', a.words, 'words']);
    return f;
  }
  const message = () => [a.words, sentence(), ...(chosen()?.qs || []).filter((q) => said(q).length).map((q) => `${q.ask} ${said(q).join(', ')}`), a.soon && !a.date && `When: ${a.soon}`, `Reply by: ${who.reply}`].filter(Boolean).join('\n\n').slice(0, 4000);
  const line = el('p', { class: 'brief-line' }), doorLine = el('p', { class: 'brief-line' });
  let before = new Set();
  function say() {
    const now = parts(), make = ([t, k]) => (k === 'gap' ? el('span', { class: 'gap', 'aria-hidden': 'true' }) : k ? el('b', { text: t }) : t);
    line.replaceChildren(...now.map(make)); doorLine.replaceChildren(...now.map(make));
    // Only the words that are new write themselves in.
    if (!calm.matches && room?.open) for (const b of $$('b', line)) if (!before.has(b.textContent)) animate(b, { backgroundSize: ['0% 100%', '100% 100%'], color: ['rgba(255,255,255,0)', '#6FD0F5'] }, { duration: 0.5, ease: OUT }).then(() => b.removeAttribute('style'));
    line.parentElement.scrollTop = line.scrollHeight; before = new Set(now.filter(([, k]) => k).map(([t]) => t));
  }

  /* ---------- Pieces ---------- */
  // Answers to a single question move on by themselves, after a moment to see what was chosen.
  const onward = () => { clearTimeout(timer); const from = at; timer = setTimeout(() => { if (room?.open && at === from) go(1); }, calm.matches ? 0 : 420); };
  const choices = (options, now, pick, over) => { const list = el('ul', { class: 'choices' }, options.map((o) => el('li', {}, el('button', { type: 'button', 'aria-pressed': String(o === now), text: o, onclick: (e) => { $$('button', list).forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); pick(o); }, onpointerenter: over && (() => over(o)), onfocus: over && (() => over(o)) })))); return list; };
  const chips = (label, options, value, onpick, many = true) => {
    const name = `q${++uid}`, set = el('fieldset', { class: 'pick' }, el('legend', { class: many ? 'vh' : null, text: label }));
    set.append(el('div', { class: 'chips' }, options.map((o) => el('label', { class: 'chip' }, el('input', { type: many ? 'checkbox' : 'radio', name, value: o, checked: value.includes(o), onchange: () => { onpick($$('input:checked', set).map((x) => x.value)); keep(); say(); relabel(); } }), el('span', { text: o })))));
    return set;
  };
  const field = (label, name, obj, attrs = {}, opt, change) => {
    const id = `g${++uid}`, i = el(attrs.rows ? 'textarea' : 'input', { id, name, 'aria-describedby': `${id}-err`, ...attrs, oninput: () => { obj[name] = i.value.trim(); change?.(); keep(); say(); relabel(); if (i.getAttribute('aria-invalid') && i.value.trim()) mark(i, ''); } }); i.value = obj[name];
    return el('div', { class: 'field' + (attrs.rows ? ' field-wide' : '') }, el('label', { for: id }, label, opt && el('span', { class: 'opt', text: ' (optional)' })), i, el('p', { class: 'err', id: `${id}-err` }));
  };
  const mark = (i, text) => { document.getElementById(i.id + '-err').textContent = text; if (text) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); };
  const set = (k, v) => { a[k] = v; keep(); say(); relabel(); };
  const pickService = (s) => { if (s !== a.service) { a.service = s; a.sub = ''; a.answers = {}; } keep(); say(); view.show(picture()); };
  const first = () => who.name.split(/\s+/)[0];

  /* ---------- Questions ---------- */
  const DRAW = {
    service: () => ({ title: FLOWS[type].ask, body: [choices(Object.keys(FLOWS[type].services), a.service, (s) => { pickService(s); onward(); }, (o) => view.show(FLOWS[type].services[o].pic))], has: a.service, must: true }),
    sub: () => ({ title: flow().ask, body: [choices(Object.keys(flow().services), a.sub, (s) => { if (s !== a.sub) { a.sub = s; a.answers = {}; } keep(); say(); view.show(picture()); onward(); }, (o) => view.show(flow().services[o].pic))], has: a.sub, must: true }),
    date: () => { const c = calendar(chosen()?.when || flow().when, a.date, (d) => { a.soon = ''; set('date', d); onward(); });
      return { title: chosen()?.when || flow().when, body: [el('div', { class: 'when' }, c, el('div', {}, el('p', { class: 'when-or', text: 'No date yet?' }), choices(SOON, a.soon, (v) => { a.date = ''; set('soon', v); $$('.cal-days button', c).forEach((b) => b.setAttribute('aria-pressed', 'false')); onward(); })))], has: a.date || a.soon }; },
    place: () => ({ title: flow().place, body: [field('Venue, area or city', 'place', a, { maxlength: 160, autocomplete: 'off' })], has: a.place }),
    budget: () => { const own = field('Or type an amount in any currency', 'budget', a, { maxlength: 80 }, false, () => $$('.choices button', stage).forEach((b) => b.setAttribute('aria-pressed', 'false'))); if (BUDGETS.includes(a.budget)) $('input', own).value = '';
      return { title: 'What budget are you working with?', note: 'A rough range helps us suggest the right thing.', body: [choices(BUDGETS, a.budget, (v) => { $('input', own).value = ''; set('budget', v); onward(); }), own], has: a.budget }; },
    words: () => ({ title: flow().words, note: flow().wordsHint, body: [field('In your own words', 'words', a, { rows: 6, maxlength: 2500 })], has: a.words }),
    name: () => ({ title: 'Who are we talking to?', body: [el('div', { class: 'form-grid' }, field('Your name', 'name', who, { autocomplete: 'name', maxlength: 120, required: true }), field('Organisation', 'organisation', who, { autocomplete: 'organization', maxlength: 160 }, true))], has: true, check: () => need([['name', who.name, 'Enter your name.']]) }),
    you: () => ({ title: `Where should we reply, ${first()}?`, body: [
      el('div', { class: 'form-grid' }, field('Email', 'email', who, { type: 'email', autocomplete: 'email', inputmode: 'email', maxlength: 200, required: true }), field('Phone', 'phone', who, { type: 'tel', autocomplete: 'tel', maxlength: 40 }, true)),
      chips('How should we reply?', ['Email', 'Phone call'], [who.reply], ([v]) => { who.reply = v || 'Email'; }, false),
      el('details', { class: 'recap' }, el('summary', { text: 'Check what you’ll send' }), el('dl', {}, facts().map(([k, v, s]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v }), el('dd', { class: 'recap-edit' }, el('button', { class: 'link', type: 'button', 'aria-label': `Change: ${k}`, text: 'Change', onclick: () => show(steps().indexOf(s)) })))))),
      el('p', { class: 'form-note' }, 'We use these details only to reply. See the ', el('a', { href: 'privacy.html', target: '_blank', text: 'privacy policy' }), '.')], has: true, last: true,
      check: () => need([['email', EMAIL.test(who.email), 'Enter an email address, like you@example.com.'], ['phone', who.reply !== 'Phone call' || who.phone.replace(/\D/g, '').length > 6, 'Enter the number we should call.']]) }),
  };
  function question(q) {
    const now = said(q);
    if (q.many) return { title: q.ask, note: 'Choose any that fit.', body: [chips(q.ask, q.options, now, (v) => { if (v.length) a.answers[q.id] = v; else delete a.answers[q.id]; })], has: () => said(q).length };
    const seats = q.id === 'people';
    return { title: q.ask, seats, body: [choices(q.options, now[0], (o) => { a.answers[q.id] = [o]; keep(); say(); relabel(); if (seats) house.fill(o); onward(); }, seats ? (o) => house.fill(o) : null)], has: () => said(q).length };
  }
  const need = (rules) => { const bad = []; for (const [n, ok, text] of rules) { const i = $(`[name=${n}]`, stage); mark(i, ok ? '' : text); if (!ok) bad.push(i); } bad[0]?.focus(); return !bad.length; };

  /* ---------- The room ---------- */
  const view = screen(), seatsPic = el('canvas', { class: 'room-crowd', hidden: true, 'aria-hidden': 'true' }), house = crowd(seatsPic);
  const box = el('form', { class: 'brief', novalidate: true }), stage = el('div', { class: 'brief-stage' }), count = el('p', { class: 'brief-count' }), meter = el('div', { class: 'brief-meter', 'aria-hidden': 'true' }), status = el('div', { class: 'form-status', role: 'status', 'aria-live': 'polite' });
  const back = el('button', { class: 'btn btn-line', type: 'button', text: 'Back', onclick: () => go(-1) }), next = el('button', { class: 'btn', type: 'submit' }), foot = el('div', { class: 'room-foot' }, next, back);
  const trap = el('div', { class: 'hp', 'aria-hidden': 'true' }, el('label', {}, 'Leave this empty', el('input', { name: '_gotcha', tabindex: -1, autocomplete: 'off' })));
  const shut = el('button', { class: 'room-shut', type: 'button', text: 'Save and close', onclick: () => leave() });
  const sweep = el('div', { class: 'room-sweep', 'aria-hidden': 'true' });
  room = el('dialog', { class: 'room', 'aria-label': $('[name=_subject]', form).value.replace(' from the website', '') },
    el('div', { class: 'room-side' }, el('div', { class: 'room-pic' }, view.box, seatsPic), el('div', { class: 'room-said' }, line)),
    el('div', { class: 'room-main' }, el('div', { class: 'brief-top' }, count, meter, shut), box), sweep);
  box.append(trap, stage, status, foot);
  let step = null;
  const relabel = () => { if (!step) return; const has = typeof step.has === 'function' ? step.has() : ({ place: a.place, words: a.words, budget: a.budget, date: a.date || a.soon }[steps()[at]] ?? step.has); next.hidden = !!step.must && !has; next.textContent = step.last ? 'Send my brief' : has ? 'Continue' : 'Skip this one'; };

  function show(i, focus = true) {
    clearTimeout(timer); const list = steps(), was = at; at = Math.max(0, Math.min(i, list.length - 1)); const id = list[at];
    step = DRAW[id] ? DRAW[id]() : question(chosen().qs.find((q) => q.id === id));
    const h = el('h2', { tabindex: -1, text: step.title });
    count.textContent = a.service ? `${at + 1} of ${list.length}` : ''; meter.style.setProperty('--at', (at + 1) / list.length);
    stage.replaceChildren(h, ...(step.note ? [el('p', { class: 'brief-note', text: step.note })] : []), ...step.body);
    seatsPic.hidden = !step.seats; if (step.seats) requestAnimationFrame(() => house.fill(a.answers.people?.[0])); else house.stop();
    next.disabled = false; back.hidden = !at; status.replaceChildren(); status.classList.remove('is-error');
    view.show(LATER[FLOWS[type].services[a.service]?.to || type][id] || picture()); keep(); say(); relabel(); $('.room-main', room).scrollTop = 0; room.scrollTop = 0;
    if (!room.open) return;
    if (!calm.matches && at !== was) { const d = at > was ? 1 : -1; [...stage.children].forEach((n, k) => animate(n, { opacity: [0, 1], transform: [`translateX(${d * 28}px)`, 'translateX(0px)'] }, { duration: 0.32, delay: Math.min(k, 3) * 0.045, ease: OUT }).then(() => n.removeAttribute('style'))); }
    const typed = ['place', 'words', 'name'].includes(id) && matchMedia('(hover: hover)').matches && $('input, textarea', stage);
    if (focus) (typed || h).focus({ preventScroll: true });
  }
  const go = (n) => show(at + n);

  // The browser's own Back button goes back a question, and leaves the room from the first one.
  function enter(i) {
    if (room.open) return show(i);
    if (sent) { sent = false; box.replaceChildren(trap, stage, status, foot); }
    history.pushState({ brief: type }, ''); room.showModal(); document.body.dataset.lock = ''; show(i);
    if (!calm.matches) { const w = innerWidth, h = innerHeight, y = h / 2; animate(room, { clipPath: [`polygon(${w * 0.46}px ${y - 60}px, ${w * 0.46 + 75}px ${y}px, ${w * 0.46 + 75}px ${y}px, ${w * 0.46}px ${y + 60}px)`, `polygon(0px 0px, ${w}px 0px, ${w}px ${h}px, 0px ${h}px)`] }, { duration: 0.6, ease: EASE }).then(() => room.style.removeProperty('clip-path')); }
  }
  function shutRoom() {
    clearTimeout(timer); house.stop(); if (room.open) room.close(); delete document.body.dataset.lock;
    if (new URLSearchParams(location.search).has('service')) history.replaceState(null, '', location.pathname + location.hash);
    drawDoor(); $('button', door)?.focus({ preventScroll: true });
  }
  let leaving = false;
  const leave = () => { if (history.state?.brief) { leaving = true; history.back(); } else shutRoom(); };
  addEventListener('popstate', () => { if (!room.open) return; if (leaving || sent || !at) { leaving = false; shutRoom(); } else { history.pushState({ brief: type }, ''); go(-1); } });
  room.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
  room.addEventListener('close', () => { delete document.body.dataset.lock; });

  function done() {
    const text = sentence(), mail = who.email, call = who.reply === 'Phone call' && who.phone, copy = copier('Copy your brief', facts().map(([k, v]) => `${k}: ${v}`).join('\n'));
    write(localStorage, KEY, null); sent = true;
    const h = el('h2', { tabindex: -1, text: `Thank you, ${first()}.` });
    const end = () => {
      box.replaceChildren(el('div', { class: 'brief-stage' }, h, el('p', { class: 'brief-note', text: `Your brief is with our team. We’ll reply ${call ? `by phone, on ${call}` : `by email, at ${mail}`}.` }), el('blockquote', { class: 'brief-line', text }), el('p', { class: 'form-note' }, 'Something urgent? Call ', el('a', { href: `tel:${CALL.replace(/ /g, '')}`, text: CALL }), '.')), el('div', { class: 'room-foot' }, el('a', { class: 'btn', href: 'work.html', text: 'See our work' }), copy));
      count.textContent = 'Sent'; shut.textContent = 'Close'; meter.style.setProperty('--at', 1); room.classList.add('is-sent'); h.focus({ preventScroll: true });
      a = blank(); step = null;
    };
    if (calm.matches) return end();
    animate(sweep, { transform: ['translateX(-130%)', 'translateX(0%)'] }, { duration: 0.34, ease: 'easeIn' }).then(() => { end(); animate(sweep, { transform: ['translateX(0%)', 'translateX(130%)'] }, { duration: 0.55, ease: OUT }).then(() => sweep.removeAttribute('style')); });
  }
  const copier = (label, text) => { const b = el('button', { class: 'btn btn-line', type: 'button', text: label, onclick: async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.replaceWith(el('textarea', { rows: 6, readonly: true, 'aria-label': 'Your brief' }, text)); } } }); return b; };

  box.addEventListener('submit', async (e) => {
    e.preventDefault(); if (!step || sending) return;
    if (step.check && !step.check()) return;
    if (!step.last) { if (!next.hidden) go(1); return; }
    if (!who.name) return show(steps().indexOf('name'));
    if ($('[name=_gotcha]', trap).value) return done();
    sending = true; next.disabled = true; next.textContent = 'Sending'; status.replaceChildren(); status.classList.remove('is-error');
    const division = branched() ? FLOWS[type].services[a.service].to : type;
    try {
      await send({ _subject: $('[name=_subject]', form).value, division, service: service(), name: who.name, email: who.email, phone: who.phone, organisation: who.organisation, date: a.date, location: a.place, budget: a.budget, message: message(), source: location.pathname });
      done();
    } catch {
      status.classList.add('is-error');
      status.replaceChildren(el('p', { text: 'That didn’t send. Your answers are still here.' }), el('div', { class: 'acts' }, copier('Copy your brief', `${message()}\n\n${who.name}\n${who.email}\n${who.phone}`), el('a', { class: 'link', href: `tel:${CALL.replace(/ /g, '')}`, text: `Call ${CALL}` })));
      next.disabled = false; next.textContent = 'Try again';
    }
    sending = false;
  });

  /* ---------- The door: the first question, in the page ---------- */
  const door = el('div', { class: 'door dark' }), doorView = screen();
  const plain = () => el('button', { class: 'link', type: 'button', text: 'Use the short form instead', onclick: () => { swap(false); $('input:not([type=hidden]):not([name=_gotcha])', form).focus(); } });
  const again = () => el('button', { class: 'link', type: 'button', text: 'Start again', onclick: () => { a = blank(); at = 0; before = new Set(); keep(); drawDoor(); $('button', door).focus(); } });
  const guided = el('button', { class: 'link brief-swap', type: 'button', text: 'Answer step by step instead', onclick: () => { swap(true); $('button', door).focus(); } });
  const swap = (on) => { door.hidden = !on; form.hidden = on; guided.hidden = on; };
  function drawDoor() {
    const halfway = a.service && !sent; say(); doorView.show(picture()); shut.textContent = 'Save and close'; room.classList.remove('is-sent');
    const all = FLOWS[type].services, begin = (o) => { pickService(o); enter(1); };
    door.replaceChildren(doorView.box, el('div', { class: 'door-in' }, ...(halfway
      ? [el('h3', { text: 'Carry on where you stopped' }), doorLine, el('div', { class: 'form-foot' }, el('button', { class: 'btn', type: 'button', text: 'Carry on', onclick: () => enter(Math.max(1, at)) }), again())]
      : [el('h3', { text: sent ? 'Need anything else?' : FLOWS[type].ask }), choices(Object.keys(all), '', begin, (o) => doorView.show(all[o].pic))]), el('div', { class: 'brief-more' }, plain())));
  }
  form.after(door, guided); document.body.append(room); drawDoor(); swap(true);
  // Coming back later, start at the first question that has no answer.
  if (a.service) { const l = steps(), open = { sub: a.sub, date: a.date || a.soon, place: a.place, budget: a.budget, words: a.words }; at = Math.max(1, l.findIndex((s, i) => i && !(open[s] || a.answers[s]))); }
  return { choose(want) {
    const top = FLOWS[type].services; let s = '', sub = '';
    if (top[want]) s = want; else for (const [k, v] of Object.entries(top)) if (v.to && FLOWS[v.to].services[want]) { s = k; sub = want; break; }
    if (!s) return false;
    if (a.service !== s || (sub && a.sub !== sub)) { a = { ...blank(), service: s, sub, words: a.words }; at = sub ? 2 : 1; keep(); }
    drawDoor(); return true;
  }, open() { swap(true); enter(Math.max(1, at)); }, box: door };
}
