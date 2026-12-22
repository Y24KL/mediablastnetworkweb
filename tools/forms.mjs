// One enquiry form, five variants. This is the plain version, for browsers without
// JavaScript. assets/js/brief.js guides everyone else; its services (flows.js) must match the ones here.
const variants = {
  production: { title: 'Production enquiry', button: 'Request a quote', details: 'What are you making, and who is it for?',
    services: ['Photography', 'Videography', 'Social and digital content', 'Motion graphics and animation', 'Red carpet, 360 booth or activation', 'Something else'], date: 'Shoot or delivery date', place: 'Location' },
  livestream: { title: 'Livestream enquiry', button: 'Request a livestream quote', details: 'Tell us about the event: length, venue, platforms, and anything unusual.',
    services: ['Conference', 'AGM', 'Church event', 'Seminar', 'Product launch', 'Award ceremony', 'Corporate meeting', 'Other event'], serviceLabel: 'Type of event', date: 'Event date', place: 'Venue and city' },
  technology: { title: 'Technology enquiry', button: 'Request a proposal', details: 'What should the product do, and what are you using today?',
    services: ['Website', 'Web application', 'Mobile application', 'AI or automation', 'Cloud, hosting or maintenance', 'UI/UX design', 'IT consultancy'], date: 'Target launch date' },
  advertising: { title: 'Advertising and sponsorship enquiry', button: 'Send campaign enquiry', details: 'What are you promoting, and who do you want to reach?',
    services: ['Programme sponsorship', 'Episode sponsorship', 'Segment sponsorship', 'Livestream sponsorship', 'Official broadcast partner', 'Event media partner', 'Website advertising', 'Sponsored content', 'Newsletter sponsorship'], serviceLabel: 'Interested in', date: 'Campaign start date' },
  partnership: { title: 'Partnership enquiry', button: 'Propose a partnership', details: 'What would we do together?',
    services: ['Media partnership', 'Content licensing or syndication', 'Event partnership', 'Technology partnership', 'Community or non-profit'], serviceLabel: 'Kind of partnership' },
  general: { title: 'General enquiry', button: 'Send message', details: 'How can we help?',
    services: ['Media production', 'Livestreaming an event', 'Technology project', 'Advertising or sponsorship', 'Partnership', 'Newsroom or story tip', 'Book a consultation', 'Something else'], serviceLabel: 'What is this about?', date: 'Preferred date for a call' },
};
export function enquiryForm(type) {
  const v = variants[type];
  if (!v) throw new Error('No form ' + type);
  const id = (n) => `${type}-${n}`;
  const f = (n, label, attrs, opt, wide) => `<div class="field${wide ? ' field-wide' : ''}"><label for="${id(n)}">${label}${opt ? ' <span class="opt">(optional)</span>' : ''}</label><input id="${id(n)}" name="${n}" ${attrs}${opt ? '' : ' required'} aria-describedby="${id(n)}-err"><p class="err" id="${id(n)}-err"></p></div>`;
  return `<form class="form" data-enquiry="${type}" action="https://formspree.io/f/meepelvp" method="POST" novalidate>
<input type="hidden" name="_subject" value="${v.title} from the website">
<input type="hidden" name="division" value="${type}">
<div class="hp" aria-hidden="true"><label>Leave this empty<input name="_gotcha" tabindex="-1" autocomplete="off"></label></div>
<div class="form-grid">
${f('name', 'Your name', 'autocomplete="name" maxlength="120"')}
${f('email', 'Email', 'type="email" autocomplete="email" maxlength="200" inputmode="email"')}
${f('phone', 'Phone', 'type="tel" autocomplete="tel" maxlength="40"', true)}
${f('organisation', 'Organisation', 'autocomplete="organization" maxlength="160"', true)}
<div class="field"><label for="${id('service')}">${v.serviceLabel || 'Service'}</label><select id="${id('service')}" name="service" required aria-describedby="${id('service')}-err"><option value="">Choose one</option>${v.services.map((s) => `<option>${s}</option>`).join('')}</select><p class="err" id="${id('service')}-err"></p></div>
${v.date ? f('date', v.date, 'type="date"', true) : ''}
${v.place ? f('location', v.place, 'maxlength="160"', true) : ''}
${type === 'general' ? '' : f('budget', 'Budget', 'maxlength="80" placeholder="A range is fine, in any currency"', true, !v.place && !!v.date)}
<div class="field field-wide"><label for="${id('message')}">${v.details}</label><textarea id="${id('message')}" name="message" rows="5" maxlength="4000" required aria-describedby="${id('message')}-err"></textarea><p class="err" id="${id('message')}-err"></p></div>
</div>
<div class="form-foot"><button class="btn" type="submit">${v.button}</button><p class="form-note">We use these details only to reply. See the <a href="privacy.html">privacy policy</a>.</p></div>
<p class="form-status" role="status" aria-live="polite"></p>
</form>`;
}
