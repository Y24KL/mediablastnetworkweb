import { $, $$ } from './dom.js?v=fc440aa1';
const today = new Date().toISOString().slice(0, 10);
const next = $$('#events .event').filter((e) => e.dataset.end >= today).reverse();
if (next.length) { $('#events-next').append(...next); $('#events-empty').hidden = true; }
