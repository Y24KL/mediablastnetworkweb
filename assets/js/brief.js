// Turns the plain enquiry form into a guided one: a question at a time, while a plain-English brief writes itself.
// The plain form stays in the page for people without JavaScript, or who prefer it.
import { $, $$, el } from './dom.js';
import { animate, calm, OUT } from './motion.js';
import { FLOWS, BUDGETS } from './flows.js';
const WEEK = 6048e5, CALL = '+234 802 143 2016';
const read = (s, k) => { try { return JSON.parse(s.getItem(k)); } catch { return null; } };
const write = (s, k, v) => { try { if (v == null) s.removeItem(k); else s.setItem(k, JSON.stringify(v)); } catch { /* storage is optional */ } };
const day = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;
let uid = 0;

export function guide(form, send) {
  const type = form.dataset.enquiry, KEY = `mb_brief_${type}`, WHO = 'mb_brief_who', blank = () => ({ service: '', sub: '', answers: {}, date: '', soon: '', place: '', budget: '', words: '' });
  const saved = read(localStorage, KEY);
  let a = saved && Date.now() - saved.at < WEEK && FLOWS[type].services[saved.a?.service] ? { ...blank(), ...saved.a } : blank();
  let who = { name: '', email: '', phone: '', organisation: '', reply: 'Email', ...read(sessionStorage, WHO) }, at = 0, furthest = 0, sending = false;

  /* ---------- What to ask ---------- */
  const flow = () => FLOWS[FLOWS[type].services[a.service]?.to || type];
  const branched = () => !!FLOWS[type].services[a.service]?.to;
  const chosen = () => (branched() ? flow().services[a.sub] : FLOWS[type].services[a.service]);
  const service = () => (branched() ? a.sub : a.service);
  const steps = () => {
    const s = ['service']; if (branched()) s.push('sub');
    if (!a.service || (branched() && !a.sub)) return [...s, 'details', 'when', 'words', 'you'];
    if (chosen()?.qs.length) s.push('details');
    if (flow().when || chosen()?.when) s.push('when');
    return [...s, 'words', 'you'];
  };
  const keep = () => { write(localStorage, KEY, a.service ? { at: Date.now(), a } : null); write(sessionStorage, WHO, who); };

  /* ---------- The brief that writes itself ---------- */
  const said = (q) => a.answers[q.id]?.filter((x) => q.options.includes(x)) || [];
  function parts() {
    const c = chosen(), p = [], need = c?.say;
    p.push(need ? [/^to /.test(need) ? 'I want ' : 'I need '] : ['I need '], need ? [need, 'service'] : ['…', 'gap']);
    for (const q of c?.qs || []) if (q.say && said(q).length) p.push([' '], [q.say(said(q)), 'details']);
    if (a.place) p.push([' in '], [a.place, 'when']);
    if (a.date) p.push([', on or around '], [day(a.date), 'when']); else if (a.soon) p.push([', '], [a.soon.toLowerCase(), 'when']);
    if (a.budget && a.budget !== BUDGETS.at(-1)) p.push([', with a budget of '], [a.budget[0] === '₦' ? a.budget : a.budget[0].toLowerCase() + a.budget.slice(1), 'when']);
    p.push(['.']); return p;
  }
  const sentence = () => parts().map(([t]) => t).join('');
  function facts() {
    const f = [['Service', service(), branched() ? 'sub' : 'service']];
    for (const q of chosen()?.qs || []) if (said(q).length) f.push([q.ask, said(q).join(', '), 'details']);
    if (a.date || a.soon) f.push(['When', a.date ? day(a.date) : a.soon, 'when']);
    if (a.place) f.push(['Where', a.place, 'when']); if (a.budget) f.push(['Budget', a.budget, 'when']);
    if (a.words) f.push(['In your words', a.words, 'words']);
    return f;
  }
  const message = () => [a.words, sentence(), ...(chosen()?.qs || []).filter((q) => said(q).length).map((q) => `${q.ask} ${said(q).join(', ')}`), a.soon && !a.date && `When: ${a.soon}`, `Reply by: ${who.reply}`].filter(Boolean).join('\n\n').slice(0, 4000);
  const line = el('p', { class: 'brief-line' }), spoken = el('div', { class: 'brief-said', hidden: true }, el('h3', { text: 'Your brief so far' }), line);
  let before = '';
  function say() {
    const now = sentence(); spoken.hidden = !a.service; if (now === before) return;
    line.replaceChildren(...parts().map(([t, k]) => (k === 'gap' ? el('span', { class: 'gap', 'aria-hidden': 'true' }) : k ? el('b', { text: t }) : t)));
    if (before && !calm.matches) animate(line, { opacity: [0.35, 1] }, { duration: 0.3, ease: OUT });
    before = now;
  }

  /* ---------- Pieces ---------- */
  const chips = (label, options, value, many, onpick, hint) => {
    const name = `q${++uid}`, set = el('fieldset', { class: 'pick' }, el('legend', {}, label, many && el('span', { class: 'opt', text: ' Choose any that fit' }), hint && el('span', { class: 'opt', text: ` ${hint}` })));
    set.append(el('div', { class: 'chips' }, options.map((o) => { const i = el('input', { type: many ? 'checkbox' : 'radio', name, value: o, checked: value.includes(o), onchange: () => { onpick($$('input:checked', set).map((x) => x.value)); keep(); say(); } }); 
      // A second press on a chosen answer takes it back.
      if (!many) i.addEventListener('click', () => { if (i.dataset.on === '1') { i.checked = false; delete i.dataset.on; onpick([]); keep(); say(); } else { $$('input', set).forEach((x) => { delete x.dataset.on; }); i.dataset.on = '1'; } });
      if (!many && value.includes(o)) i.dataset.on = '1';
      return el('label', { class: 'chip' }, i, el('span', { text: o })); })));
    return set;
  };
  const field = (label, name, obj, attrs = {}, opt) => {
    const id = `g${++uid}`, tag = attrs.rows ? 'textarea' : 'input', i = el(tag, { id, name, 'aria-describedby': `${id}-err`, ...attrs, oninput: () => { obj[name] = i.value.trim(); keep(); say(); if (i.getAttribute('aria-invalid') && i.value.trim()) mark(i, ''); } }); i.value = obj[name];
    return el('div', { class: 'field' + (attrs.rows ? ' field-wide' : '') }, el('label', { for: id }, label, opt && el('span', { class: 'opt', text: ' (optional)' })), i, el('p', { class: 'err', id: `${id}-err` }));
  };
  const mark = (i, text) => { document.getElementById(i.id + '-err').textContent = text; if (text) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); };
  const choices = (options, now, pick) => el('ul', { class: 'choices' }, options.map((o) => el('li', {}, el('button', { type: 'button', 'aria-pressed': String(o === now), text: o, onclick: () => pick(o) }))));

  /* ---------- Steps ---------- */
  const DRAW = {
    service: () => ({ title: FLOWS[type].ask, body: [choices(Object.keys(FLOWS[type].services), a.service, (s) => { if (s !== a.service) { a.service = s; a.sub = ''; a.answers = {}; } go(1); })], next: a.service ? 'Continue' : null }),
    sub: () => ({ title: flow().ask, body: [choices(Object.keys(flow().services), a.sub, (s) => { if (s !== a.sub) { a.sub = s; a.answers = {}; } go(1); })], next: a.sub ? 'Continue' : null }),
    details: () => ({ title: 'A few quick questions', note: 'Skip anything you’re not sure about.', body: chosen().qs.map((q) => chips(q.ask, q.options, a.answers[q.id] || [], q.many, (v) => { if (v.length) a.answers[q.id] = v; else delete a.answers[q.id]; })), next: 'Continue' }),
    when: () => {
      const f = flow(), today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      const date = field(chosen()?.when || f.when, 'date', a, { type: 'date', min: today }, true), soon = chips('No date yet?', ['As soon as possible', 'In the next few months', 'We’re flexible'], a.soon ? [a.soon] : [], false, ([v]) => { a.soon = v || ''; if (v) { a.date = ''; $('input', date).value = ''; } });
      $('input', date).addEventListener('input', () => { if (a.date) { a.soon = ''; $$('input', soon).forEach((x) => { x.checked = false; delete x.dataset.on; }); keep(); say(); } });
      const own = f.budget && field('Or type an amount', 'budget', a, { maxlength: 80, placeholder: 'Any currency' }, true);
      const money = f.budget && chips('What budget are you working with?', BUDGETS, [a.budget], false, ([v]) => { a.budget = v || ''; $('input', own).value = ''; });
      if (own) { if (BUDGETS.includes(a.budget)) $('input', own).value = ''; $('input', own).addEventListener('input', () => $$('input', money).forEach((x) => { x.checked = false; delete x.dataset.on; })); }
      return { title: f.place ? 'When and where?' : f.budget ? 'Timing and budget' : 'When suits you?', note: 'Rough answers are fine.', body: [el('div', { class: 'form-grid' }, date, f.place && field(f.place, 'place', a, { maxlength: 160 }, true)), soon, money, own && el('div', { class: 'form-grid' }, own)].filter(Boolean), next: 'Continue' };
    },
    words: () => ({ title: flow().words, note: flow().wordsHint, body: [field('In your own words', 'words', a, { rows: 6, maxlength: 2500 }, true)], next: 'Continue' }),
    you: () => ({ title: 'Where should we reply?', body: [
      el('div', { class: 'form-grid' }, field('Your name', 'name', who, { autocomplete: 'name', maxlength: 120, required: true }), field('Email', 'email', who, { type: 'email', autocomplete: 'email', inputmode: 'email', maxlength: 200, required: true }), field('Phone', 'phone', who, { type: 'tel', autocomplete: 'tel', maxlength: 40 }, true), field('Organisation', 'organisation', who, { autocomplete: 'organization', maxlength: 160 }, true)),
      chips('How should we reply?', ['Email', 'Phone call'], [who.reply], false, ([v]) => { who.reply = v || 'Email'; }),
      el('div', { class: 'recap' }, el('h4', { text: 'What you’ll send' }), el('dl', {}, facts().map(([k, v, s]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v }), el('dd', { class: 'recap-edit' }, el('button', { class: 'link', type: 'button', 'aria-label': `Change: ${k}`, text: 'Change', onclick: () => show(steps().indexOf(s)) })))))),
      el('p', { class: 'form-note' }, 'We use these details only to reply. See the ', el('a', { href: 'privacy.html', text: 'privacy policy' }), '.')], next: 'Send my brief' }),
  };

  /* ---------- Frame ---------- */
  const box = el('form', { class: 'brief', novalidate: true, 'aria-label': `Guided ${type} enquiry` }), stage = el('div', { class: 'brief-stage' }), count = el('p', { class: 'brief-count' }), meter = el('div', { class: 'brief-meter', 'aria-hidden': 'true' }), status = el('div', { class: 'form-status', role: 'status', 'aria-live': 'polite' });
  const back = el('button', { class: 'btn btn-line', type: 'button', text: 'Back', onclick: () => go(-1) }), next = el('button', { class: 'btn', type: 'submit' });
  const trap = el('div', { class: 'hp', 'aria-hidden': 'true' }, el('label', {}, 'Leave this empty', el('input', { name: '_gotcha', tabindex: -1, autocomplete: 'off' })));
  const again = el('button', { class: 'link', type: 'button', text: 'Start again', onclick: () => { a = blank(); before = ''; furthest = 0; write(localStorage, KEY, null); history.replaceState(null, '', location.pathname + location.hash); show(0); } });
  const plain = el('button', { class: 'link', type: 'button', text: 'Use the short form instead', onclick: () => { swap(false); $('input:not([type=hidden]):not([name=_gotcha])', form).focus(); } });
  const guided = el('button', { class: 'link brief-swap', type: 'button', text: 'Answer step by step instead', onclick: () => { swap(true); show(at); } });
  const swap = (on) => { box.hidden = !on; form.hidden = on; guided.hidden = on; if (on) say(); else spoken.hidden = true; };
  box.append(trap, el('div', { class: 'brief-top' }, count, meter), stage, el('div', { class: 'form-foot' }, next, back), status, el('div', { class: 'brief-more' }, again, plain));

  function show(i, focus = true) {
    const list = steps(), was = at; at = Math.max(0, Math.min(i, list.length - 1)); furthest = Math.max(furthest, at);
    const s = DRAW[list[at]](), h = el('h3', { tabindex: -1, text: s.title });
    count.textContent = `Step ${at + 1} of ${list.length}`; meter.replaceChildren(...list.map((_, n) => el('i', { class: n <= at ? 'on' : null })));
    stage.replaceChildren(h, ...(s.note ? [el('p', { class: 'brief-note', text: s.note })] : []), ...s.body);
    next.hidden = !s.next; next.textContent = s.next || ''; next.disabled = false; back.hidden = !at; again.hidden = !a.service; status.replaceChildren(); status.classList.remove('is-error');
    keep(); say();
    if (!focus) return;
    if (!calm.matches && at !== was) animate(stage, { opacity: [0, 1], transform: [`translateX(${at > was ? 18 : -18}px)`, 'translateX(0px)'] }, { duration: 0.24, ease: OUT }).then(() => stage.removeAttribute('style'));
    h.focus({ preventScroll: true });
    const top = box.getBoundingClientRect().top, head = $('.top')?.offsetHeight || 0;
    if (top < head || top > innerHeight * 0.6) scrollTo({ top: scrollY + top - head - 24, behavior: calm.matches ? 'auto' : 'smooth' });
  }
  const go = (n) => show(at + n);

  function done() {
    const text = `${sentence()}`, mail = who.email, call = who.reply === 'Phone call' && who.phone;
    write(localStorage, KEY, null);
    const copy = copier('Copy your brief', `${facts().map(([k, v]) => `${k}: ${v}`).join('\n')}`);
    const h = el('h3', { tabindex: -1, text: `Thank you, ${who.name.split(/\s+/)[0]}` });
    box.replaceChildren(h, el('p', { class: 'brief-note', text: `Your brief is with our team. We’ll reply ${call ? `by phone, on ${call}` : `by email, at ${mail}`}.` }), el('blockquote', { class: 'brief-line', text }), el('div', { class: 'form-foot' }, el('a', { class: 'btn', href: 'work.html', text: 'See our work' }), copy), el('p', { class: 'form-note' }, 'Something urgent? Call ', el('a', { href: `tel:${CALL.replace(/ /g, '')}`, text: CALL }), '.'));
    spoken.hidden = true; h.focus({ preventScroll: true }); box.scrollIntoView({ block: 'nearest' });
  }
  const copier = (label, text) => { const b = el('button', { class: 'btn btn-line', type: 'button', text: label, onclick: async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.replaceWith(el('textarea', { rows: 6, readonly: true, 'aria-label': 'Your brief' }, text)); } } }); return b; };

  box.addEventListener('submit', async (e) => {
    e.preventDefault(); const list = steps();
    if (list[at] !== 'you') { if (!next.hidden) go(1); return; }
    if (sending) return;
    const get = (n) => $(`[name=${n}]`, stage), bad = [];
    const need = (n, ok, text) => { mark(get(n), ok ? '' : text); if (!ok) bad.push(get(n)); };
    need('name', who.name, 'Enter your name.'); need('email', EMAIL.test(who.email), 'Enter an email address, like you@example.com.'); need('phone', who.reply !== 'Phone call' || who.phone.replace(/\D/g, '').length > 6, 'Enter the number we should call.');
    if (bad.length) { bad[0].focus(); return; }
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

  form.after(box, guided);
  const side = form.closest('.duo')?.querySelector('.sticky'); if (side) side.append(spoken); else $('.brief-top', box).after(spoken);
  const resumed = !!a.service; swap(true); show(resumed ? 1 : 0, false);
  if (resumed) { status.textContent = 'We kept your answers from last time.'; }
  return { choose(want) {
    const top = FLOWS[type].services; let s = '', sub = '';
    if (top[want]) s = want; else for (const [k, v] of Object.entries(top)) if (v.to && FLOWS[v.to].services[want]) { s = k; sub = want; break; }
    if (!s) return false;
    if (a.service !== s || (sub && a.sub !== sub)) { a = { ...blank(), service: s, sub, words: a.words }; }
    if (form.hidden) show(sub ? 2 : 1, false); return true;
  }, focus() { $('h3', stage)?.focus({ preventScroll: true }); }, box };
}
