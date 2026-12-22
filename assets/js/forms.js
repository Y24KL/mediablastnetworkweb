import { $, $$ } from './dom.js';
const cfg = () => window.MB_CONFIG || {};
const messages = { name: 'Enter your name.', email: 'Enter an email address, like you@example.com.', service: 'Choose one from the list.', message: 'Tell us a little about what you need.' };

async function send(form, data) {
  const base = cfg().API_BASE;
  if (cfg().BUSINESS_API && base && form.dataset.enquiry) {
    try {
      const res = await fetch(base + '/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, source: location.pathname }), signal: AbortSignal.timeout(20_000) });
      if (res.ok) return true;
      if (res.status === 400) return false;
    } catch { /* fall through to Formspree so no enquiry is lost */ }
  }
  if (cfg().BUSINESS_API && base && 'newsletter' in form.dataset) {
    fetch(base + '/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: data.email }) }).catch(() => {});
  }
  const res = await fetch(`https://formspree.io/f/${cfg().FORMSPREE_FORM_ID}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
  return res.ok;
}

function wire(form) {
  const status = $('.form-status', form), btn = $('button[type=submit]', form);
  const label = btn.textContent;
  const say = (t, bad) => { status.textContent = t; status.classList.toggle('is-error', !!bad); };
  const check = (f) => {
    const ok = f.checkValidity() && (!f.required || f.value.trim() !== '');
    const err = document.getElementById(f.id + '-err');
    f.setAttribute('aria-invalid', String(!ok));
    if (err) err.textContent = ok ? '' : messages[f.name] || 'Check this answer.';
    return ok;
  };
  const fields = $$('input:not([type=hidden]):not([name=_gotcha]), select, textarea', form);
  fields.forEach((f) => {
    f.addEventListener('blur', () => { if (f.value && f.getAttribute('aria-invalid') !== 'true') check(f); });
    // Clear a mistake while typing. Clearing it on blur moved the send button from under the pointer and lost the click.
    f.addEventListener('input', () => { if (f.getAttribute('aria-invalid') === 'true' && f.checkValidity()) check(f); });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bad = fields.filter((f) => !check(f));
    if (bad.length) {
      bad[0].focus();
      return say('newsletter' in form.dataset ? 'Enter an email address, like you@example.com.' : `Check ${bad.length === 1 ? 'the marked answer' : `the ${bad.length} marked answers`} and send again.`, true);
    }
    const data = Object.fromEntries(new FormData(form));
    if (data._gotcha) return say('Thank you.');
    delete data._gotcha;
    btn.disabled = true; btn.textContent = 'Sending';
    say('');
    try {
      if (!(await send(form, data))) throw new Error('rejected');
      form.reset(); fields.forEach((f) => f.removeAttribute('aria-invalid'));
      say('newsletter' in form.dataset ? 'You’re signed up.' : 'Sent. We’ll reply to the email you gave.');
    } catch {
      say('That didn’t send. Your answers are still here. Try again, or call +234 802 143 2016.', true);
    } finally { btn.disabled = false; btn.textContent = label; }
  });
}

// Links such as "?service=Website#quote" choose the service without reloading.
function preselect(params) {
  const want = params.get('service');
  if (!want) return;
  for (const s of $$('select[name=service]')) { const o = [...s.options].find((x) => x.value === want); if (o) s.value = want; }
}
export function startForms() {
  $$('form[data-enquiry], form[data-newsletter]').forEach(wire);
  preselect(new URLSearchParams(location.search));
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="?service="]');
    if (!a || e.metaKey || e.ctrlKey) return;
    const u = new URL(a.href), target = $(u.hash);
    if (!target) return;
    e.preventDefault();
    history.pushState(null, '', u);
    preselect(u.searchParams);
    target.scrollIntoView();
    $('input:not([type=hidden]):not([name=_gotcha])', target)?.focus({ preventScroll: true });
  });
}
