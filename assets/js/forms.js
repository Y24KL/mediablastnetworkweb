import { rpc } from './db.js?v=703d8a32';
import { guide } from './brief.js?v=703d8a32';
import { $, $$ } from './dom.js?v=703d8a32';
const cfg = () => window.MB_CONFIG || {};
const messages = { name: 'Enter your name.', email: 'Enter an email address, like you@example.com.', service: 'Choose one from the list.', message: 'Tell us a little about what you need.' };

// Every message goes to two places, the Business Centre and the team's email. It counts as sent if either has it.
async function mail(data) {
  const res = await fetch(`https://formspree.io/f/${cfg().FORMSPREE_FORM_ID}`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(25_000) });
  if (!res.ok) throw new Error('mail ' + res.status);
}
export const sendEnquiry = (data) => Promise.any([rpc('send_enquiry', { p: { ...data, source: location.pathname } }, { keepalive: true }), mail(data)]);
const sendSignup = (data) => Promise.any([rpc('join_newsletter', { p_email: data.email }, { keepalive: true }), mail(data)]);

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
      await ('newsletter' in form.dataset ? sendSignup(data) : sendEnquiry(data));
      form.reset(); fields.forEach((f) => f.removeAttribute('aria-invalid'));
      say('newsletter' in form.dataset ? 'You’re signed up.' : 'Sent. We’ll reply to the email you gave.');
    } catch {
      say('That didn’t send. Your answers are still here. Try again, or call +234 802 143 2016.', true);
    } finally { btn.disabled = false; btn.textContent = label; }
  });
}

// Links such as "?service=Website#quote" choose the service without reloading.
const guides = [];
function preselect(params, within) {
  const want = params.get('service');
  if (!want) return null;
  for (const s of $$('select[name=service]')) if ([...s.options].some((x) => x.value === want)) s.value = want;
  return guides.filter((g) => !within || within.contains(g.box)).find((g) => g.choose(want)) || null;
}
export function startForms() {
  for (const f of $$('form[data-enquiry], form[data-newsletter]')) {
    wire(f);
    if (f.dataset.enquiry) try { guides.push(guide(f, sendEnquiry)); } catch (e) { console.error(e); f.hidden = false; }
  }
  preselect(new URLSearchParams(location.search))?.open();
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="?service="]');
    if (!a || e.metaKey || e.ctrlKey) return;
    const u = new URL(a.href), target = $(u.hash);
    if (!target) return;
    e.preventDefault();
    history.pushState(null, '', u);
    const g = preselect(u.searchParams, target);
    if (g) return g.open();
    target.scrollIntoView(); $('input:not([type=hidden]):not([name=_gotcha])', target)?.focus({ preventScroll: true });
  });
}
