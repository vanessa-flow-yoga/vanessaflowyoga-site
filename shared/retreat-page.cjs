// Retreat landing page — schema, validation and rendering.
//
// SOURCE OF TRUTH for content/retreats/<slug>.json, schema_version "2.2".
// Used by the site build (scripts/render-editor-content.cjs), the admin editor
// and server-side save validation (admin-app/netlify/functions/admin-validation.mjs).
//
// Schema 2.0 (26 Nov 2026) replaces 1.0. Version 1.0 was never rendered by the
// site and no 1.0 retreat file was ever published, so there is no migration:
// the build skips any 1.0 file with a warning and the admin refuses to save one.
//
// Schema 2.1 (8 Dec 2026, minor bump): *stars* gained a meaning in more fields.
// Story headings are now "accent" (stars colour words), and the invitation,
// story and host text are now "mark" (stars highlight words). 2.0 files are
// still read and rendered the same way, and are saved as 2.1 by the admin.
// Only one 2.0 file exists (Siesta & Soul), whose stars were written for this.
//
// Schema 2.2 (9 Dec 2026, minor bump): show_on_retreats_page changed meaning.
// It used to make the retreat replace the general page at /retreats. Now every
// retreat has its own address, /retreats/<file name>, and the tick puts it in
// the Retreats menu link, the sitemap and Google, with a card on /retreats.
// No field changed shape. 2.0 and 2.1 files are read with the new meaning
// (no 2.x file was ticked when this changed) and are saved as 2.2.
//
// Shape (every text field is plain text; *stars* around words colour them in
// headings marked "accent" and highlight them in text marked "mark"; blank
// lines in long text make paragraphs):
// {
//   schema_version: "2.2",
//   title,                                   admin name, also the file slug
//   show_on_retreats_page, last_few_places, fully_booked     booleans
//   hero:       {eyebrow, heading (accent), intro, image, image_alt, video}
//   facts:      {dates, location, length, price_from}
//   invitation: {heading (accent), text (mark), for_you_heading, for_you[], image, image_alt}
//   highlights: {heading, cards[4]: {heading, text, image, image_alt}}   card photos optional (2.1)
//   photos[]:   {image, alt}                                    up to 8
//   stories[3]: {label, heading (accent), text (mark), image, image_alt}   stay, yoga, food
//   gallery_style: "columns" | "drift"                     optional (2.1), how the photos move; columns when missing
//   band:       {image, image_alt, line (accent)}               full-width photo
//   day:        {heading, intro, timeline[]: {time, activity, image, image_alt}, note}   timeline photos optional (2.1)
//   included:   {yes[], no[], image, image_alt}               background photo optional (2.1)
//   rooms:      {heading, intro, items[]: {name, price, description, image, image_alt, full, most_booked, banner, banner_text}, deposit, balance}
//               banner (boolean) and banner_text optional (added 10 Dec 2026, additive): a band across the top of the
//               room card in the Accent colour, e.g. "Only 2 left". price: 0 or missing hides the price (10 Dec 2026). A full room shows a "Sold out" band unless banner_text says otherwise.
//   wording.urgency_text (optional, additive 10 Dec 2026): the top banner's words when last_few_places is ticked.
//   host:       {heading (accent), text (mark), image, image_alt, image2, image2_alt}   second photo optional (2.1)
//   reviews[]:  {quote, name, retreat}
//   travel[3]:  {heading, text}
//   travel_photo: {image, image_alt}                           optional background for getting there (2.1)
//   faqs[]:     {question, answer}
//   enquiry:    {heading, intro, image, image_alt, image2, image2_alt}   photos beside the top form (image) and the bottom form (image2), optional (2.1)
//   thank_you:  {heading (accent), message, video}   video optional (2.1): background clip for the
//               thank-you page; without it the hero video, then the hero photo, is used
//   palette:    {accent, highlight, pop, card, detail, soft, base, dark, deep}   optional, added in 2.1;
//               each "#rrggbb" or "" for the site colour (see PALETTE below)
//   wording:    {<key>: text}   optional (2.1): the section labels, fixed headings, buttons, form
//               and thank-you wording (see WORDING below). A missing or empty key uses the standard
//               wording. Headings are "accent"; in "link" text the starred words become the link.
// }
//
// Fields marked "optional (2.1)" were added within 2.1 as optional extras:
// files without them render exactly as before, so no version bump.
// The small label above the title is split at its first "·": the part after
// it (usually the place) is shown in the highlight colour.
//
// A retreat is live (menu, sitemap, Google, card on /retreats) when
// show_on_retreats_page is true and fully_booked is false. /retreats itself is
// always the general page.

const {validVideo} = require('./retreat-teaser.cjs');

const SCHEMA = '2.2';
// Versions the build and admin read. 2.0 differs only in what stars mean (see above).
const READABLE = ['2.0', '2.1', '2.2'];
const readable = (data) => READABLE.includes(data?.schema_version);
const FORM_NAME = 'retreat-enquiry';
// Every retreat has one permanent address, /retreats/<file name>, from the day
// it is first published, and its thank-you page at /retreats/<file name>/thank-you.
// The file name is fixed at first publish, so the address never changes.
// Ticking "Make this the live retreats page" only adds it to the menu, the
// sitemap and Google; until then it is noindex and linked from nowhere.
// /retreats itself is always the general page.
const PAGE_PATH = '/retreats/';
const pagePath = (slug) => PAGE_PATH + slug;
const thankYouPath = (slug) => pagePath(slug) + '/thank-you';
// Old review addresses (until 9 Dec 2026); the build redirects them.
const REVIEW_PATH = '/retreat-preview/';
// The page the admin preview borrows its head, menu and footer from. Built on
// every deploy; the customer site answers 404 for it, the admin serves it.
const LAYOUT_PATH = '/retreat-layout';

const escape = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const accent = (value) => escape(value).replace(/\*([^*]+)\*/g, '<span class="rt-accent">$1</span>');
const plain = (value) => String(value ?? '').replace(/\*/g, '');
const mark = (html) => html.replace(/\*([^*\n]+)\*/g, '<strong class="rt-mark">$1</strong>');
const paragraphs = (value, marks = false) => String(value ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  .map((p) => { const html = escape(p).replace(/\n/g, '<br>'); return `<p>${marks ? mark(html) : html}</p>`; }).join('');
// "From" is printed before the starting price, so drop it if typed in the field too.
const fromPrice = (value) => String(value ?? '').replace(/^\s*from\s+/i, '');
const has = (value) => typeof value === 'string' && value.trim() !== '';

// Optional colours for one retreat. Each role sets the page's CSS colour
// variables; empty means the site's own colour. Applies inside the page only
// (not the site menu or footer).
const PALETTE = {
  accent:    {label: 'Accent', site: '#eb6768', vars: ['--coral'], use: 'Buttons, coloured words in headings and small labels', onWhite: true},
  highlight: {label: 'Highlight', site: '#fad732', vars: ['--yellow'], use: 'Coloured words and the main button over photos, the highlighter on words'},
  pop:       {label: 'Pop', site: '#fad732', vars: ['--rt-pop'], use: 'Small pops: the Most booked badge and the Last few places bar'},
  card:      {label: 'Soft card', site: '#d8ebe2', vars: ['--rt-card', '--rt-mint'], use: 'Soft cards and boxes, such as "This retreat is for you if" and the booking steps'},
  detail:    {label: 'Detail', site: '#fad732', vars: ['--rt-detail', '--rt-mint-text'], use: 'Ticks, icons, timeline dots and small details'},
  soft:      {label: 'Section background', site: '#e9eef1', vars: ['--rt-paper2', '--rt-frame'], use: 'Pale section backgrounds and photo frames'},
  base:      {label: 'Page background', site: '#ffffff', vars: ['--rt-base'], use: 'The main page background, and the highlight cards'},
  dark:      {label: 'Text and dark band', site: '#3a4146', vars: ['--rt-ink-deep', '--ink'], use: 'All the reading text and the "A day on retreat" band', onWhite: true},
  deep:      {label: 'Form panel', site: '#6660a0', vars: ['--purple-deep', '--purple'], use: 'The Save your spot panel and selected choices in the form', onWhite: true},
};
const HEX = /^#[0-9a-f]{6}$/i;
const paletteStyle = (data) => {
  const p = data && data.palette;
  if (!p || typeof p !== 'object') return '';
  const decls = Object.entries(PALETTE).flatMap(([key, role]) => (HEX.test(p[key] || '') ? role.vars.map((v) => `${v}:${p[key].toLowerCase()}`) : []));
  return decls.length ? ` style="${decls.join(';')}"` : '';
};
// Contrast of white text on a colour (WCAG ratio), for the admin's warnings.
const whiteContrast = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] + 0.05);
};
// Headings are split into words so they can rise in one by one. Tags (such as
// the coloured-word span) are kept; screen readers still read the words in order.
const words = (html) => { let i = 0; return html.split(/(<[^>]+>)/).map((part) => (part.startsWith('<') ? part : part.replace(/\S+/g, (w) => `<span class="rt-w" style="--wi:${i++}"><span>${w}</span></span>`))).join(''); };
const image = (value) => /^\/images\/[A-Za-z0-9_\-/%.]+$/.test(value || '');
const lines = (text) => String(text ?? '').split('\n').map((line) => line.trim()).filter(Boolean);

function blank() {
  return {
    schema_version: SCHEMA,
    title: '',
    show_on_retreats_page: false,
    last_few_places: false,
    fully_booked: false,
    hero: {eyebrow: '', heading: '', intro: '', image: '', image_alt: '', video: ''},
    facts: {dates: '', location: '', length: '', price_from: ''},
    invitation: {heading: '', text: '', for_you_heading: 'This retreat is for you if', for_you: [], image: '', image_alt: ''},
    highlights: {heading: "What we can't wait for.", cards: [1, 2, 3, 4].map(() => ({heading: '', text: '', image: '', image_alt: ''}))},
    photos: [],
    gallery_style: 'columns',
    stories: ['Where you\'ll stay', 'The yoga', 'The food'].map((label) => ({label, heading: '', text: '', image: '', image_alt: ''})),
    band: {image: '', image_alt: '', line: ''},
    palette: {accent: '', highlight: '', pop: '', card: '', detail: '', soft: '', base: '', dark: '', deep: ''},
    day: {heading: 'Enough shape. Plenty of freedom.', intro: "A typical day. Join what you like, skip what you don't.", timeline: [], note: ''},
    included: {yes: [], no: [], image: '', image_alt: ''},
    rooms: {heading: 'Choose your room.', intro: 'Every price is per person and covers everything in the included list.', items: [], deposit: '', balance: ''},
    host: {heading: 'Hosted by *Vanessa.*', text: '', image: '/images/staff/vanessa.jpg', image_alt: 'Vanessa, founder of Vanessa Flow Yoga', image2: '', image2_alt: ''},
    reviews: [],
    travel: [1, 2, 3].map(() => ({heading: '', text: ''})),
    travel_photo: {image: '', image_alt: ''},
    faqs: [{question: 'How do I book?', answer: 'Fill in the Save my spot form at the bottom of this page. Vanessa will get in touch personally to answer your questions, confirm your room and arrange your deposit.'}],
    enquiry: {image: '', image_alt: '', image2: '', image2_alt: '', heading: 'Save your spot.', intro: "Send your details and Vanessa will be in touch personally. She'll talk you through the rooms and answer your questions. Nothing is booked until you're ready."},
    thank_you: {heading: 'Thank you. *Your request is with Vanessa.*', message: 'Nothing is booked yet and no payment has been taken. Vanessa reads every request herself and will be in touch by email or phone to answer your questions and talk you through the next step.', video: ''},
    wording: Object.fromEntries(Object.entries(WORDING).map(([key, w]) => [key, w.text])),
  };
}

// Character limits. Keep in step with the admin editor (it reads these).
const LIMITS = {
  title: 58,
  hero: {eyebrow: 60, heading: 60, intro: 220, image_alt: 130},
  facts: {dates: 40, location: 50, length: 30, price_from: 30},
  invitation: {heading: 90, text: 700, for_you_heading: 50, for_you: 90, image_alt: 130},
  highlights: {heading: 60, card_heading: 35, card_text: 90},
  photo_alt: 130,
  story: {label: 30, heading: 70, text: 420, image_alt: 130},
  band: {line: 70, image_alt: 130},
  day: {heading: 60, intro: 140, time: 8, activity: 60, note: 140},
  included: 70,
  rooms: {heading: 50, intro: 160, name: 35, description: 140, image_alt: 130, deposit: 30, balance: 60, banner_text: 40},
  host: {heading: 50, text: 600, image_alt: 130},
  review: {quote: 300, name: 30, retreat: 40},
  travel: {heading: 35, text: 200},
  faq: {question: 100, answer: 600},
  enquiry: {heading: 50, intro: 240},
  thank_you: {heading: 60, message: 240},
};
const GALLERY_STYLES = ['columns', 'drift'];

// Wording that is the same on every retreat unless changed (wording.<key>).
// kind: label (small label above a heading), heading (accent), text, link
// (starred words become the link), button. `max` is the character limit.
const WORDING = {
  button: {text: 'Save my spot', kind: 'button', max: 24},
  invitation_label: {text: 'The invitation', kind: 'label', max: 30},
  highlights_label: {text: 'The highlights', kind: 'label', max: 30},
  day_label: {text: 'A day on retreat', kind: 'label', max: 30},
  included_label: {text: "What's included", kind: 'label', max: 30},
  included_heading: {text: 'One price. *No surprises.*', kind: 'heading', max: 60},
  urgency_text: {text: 'Last few places left.', kind: 'text', max: 70},
  rooms_label: {text: 'Rooms and prices', kind: 'label', max: 30},
  booking_heading: {text: 'How booking works', kind: 'text', max: 40},
  booking_step1: {text: 'Save your spot', kind: 'text', max: 40},
  booking_step1_text: {text: 'Fill in the form. No payment yet.', kind: 'text', max: 90},
  booking_step2: {text: 'Vanessa gets in touch', kind: 'text', max: 40},
  booking_step2_text: {text: "She'll answer your questions and talk you through the rooms.", kind: 'text', max: 90},
  booking_step3_text: {text: 'Secures your place.', kind: 'text', max: 60},
  host_label: {text: 'Your host', kind: 'label', max: 30},
  reviews_label: {text: 'From past retreats', kind: 'label', max: 30},
  reviews_heading: {text: 'What guests say.', kind: 'heading', max: 60},
  travel_label: {text: 'Getting there', kind: 'label', max: 30},
  travel_heading: {text: 'How to get there.', kind: 'heading', max: 60},
  faq_label: {text: 'Questions', kind: 'label', max: 30},
  faq_heading: {text: 'Things people ask, *answered.*', kind: 'heading', max: 60},
  faq_contact: {text: 'Anything else, *message Vanessa directly*.', kind: 'link', max: 90},
  form_label: {text: 'Places now open', kind: 'label', max: 30},
  form_point1: {text: "No payment until you're sure", kind: 'text', max: 45},
  form_point2: {text: 'Vanessa replies personally', kind: 'text', max: 45},
  form_point3: {text: 'Nothing is booked until you say yes', kind: 'text', max: 45},
  form_title: {text: 'Save my spot', kind: 'text', max: 30},
  form_subline: {text: 'Takes a minute. No payment now.', kind: 'text', max: 50},
  form_button: {text: "It's a yes from me", kind: 'button', max: 30},
  ty_next_heading: {text: 'What happens next.', kind: 'heading', max: 60},
  ty_step1: {text: 'Request sent', kind: 'text', max: 40},
  ty_step1_text: {text: 'Your details are with Vanessa. Nothing is booked and no payment has been taken.', kind: 'text', max: 120},
  ty_step2: {text: 'Vanessa gets in touch', kind: 'text', max: 40},
  ty_step2_text: {text: "By email or phone. She'll answer your questions and talk you through the rooms.", kind: 'text', max: 120},
  ty_step3_text: {text: "Only once you've spoken to Vanessa and you're happy.", kind: 'text', max: 120},
  ty_help: {text: 'Nothing in your inbox after a couple of days? Check your junk folder, or *get in touch*.', kind: 'link', max: 140},
  ty_taste_label: {text: 'While you wait', kind: 'label', max: 30},
  ty_taste_heading: {text: "A taste of what's ahead.", kind: 'heading', max: 60},
  ty_mean_label: {text: 'In the meantime', kind: 'label', max: 30},
  ty_mean_heading: {text: 'Practise with us before you go.', kind: 'heading', max: 60},
  ty_mean_text: {text: "Join a class at the Clitheroe studio and meet some of the people you'll be on retreat with.", kind: 'text', max: 200},
  ty_mean_button: {text: 'See the timetable', kind: 'button', max: 30},
  ty_back_button: {text: 'Back to the retreat', kind: 'button', max: 30},
};
// Reads one piece of wording, falling back to the standard text.
const wordingOf = (data) => {
  const own = data && data.wording && typeof data.wording === 'object' && !Array.isArray(data.wording) ? data.wording : {};
  return (key) => (has(own[key]) ? own[key] : WORDING[key].text);
};
// Starred words become a link; without stars the whole text is the link.
const linked = (value, href) => {
  const safe = escape(value);
  return /\*[^*]+\*/.test(safe) ? safe.replace(/\*([^*]+)\*/, `<a href="${href}">$1</a>`).replace(/\*/g, '') : `<a href="${href}">${safe}</a>`;
};
const COUNTS = {for_you: 6, photos: 8, timeline: 8, yes: 12, no: 8, rooms: 6, reviews: 6, faqs: 12};

function validate(data) {
  const fail = (text) => text;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('The retreat could not be read.');
  if (!readable(data)) return fail('This retreat uses an old format. Start a new retreat instead.');
  const text = (value, max, label, required = false) => {
    if (value === undefined || value === null || value === '') return required ? `Add the ${label}.` : null;
    if (typeof value !== 'string') return `Check the ${label}.`;
    if (required && !value.trim()) return `Add the ${label}.`;
    if (Array.from(value).length > max) return `Keep the ${label} under ${max} characters.`;
    return null;
  };
  const photo = (value, label, required = false) => {
    if (!value) return required ? `Add the ${label}.` : null;
    return image(value) ? null : `Choose a ${label} uploaded to this website.`;
  };
  const object = (value, label) => (value && typeof value === 'object' && !Array.isArray(value)) ? null : `The ${label} section is missing.`;
  const list = (value, max, label) => Array.isArray(value) ? (value.length > max ? `Use no more than ${max} ${label}.` : null) : `The ${label} list is missing.`;
  const live = data.show_on_retreats_page === true;
  const L = LIMITS;
  const checks = [];
  const add = (...results) => checks.push(...results);

  add(text(data.title, L.title, 'retreat name', true));
  for (const key of ['show_on_retreats_page', 'last_few_places', 'fully_booked']) {
    if (typeof data[key] !== 'boolean') add(`Check the ${key.replaceAll('_', ' ')} tick box.`);
  }
  for (const key of ['hero', 'facts', 'invitation', 'highlights', 'band', 'day', 'included', 'rooms', 'host', 'enquiry', 'thank_you']) add(object(data[key], key.replace('_', '-')));
  if (checks.some(Boolean)) return checks.find(Boolean);

  const h = data.hero;
  add(text(h.eyebrow, L.hero.eyebrow, 'small label above the title'), text(h.heading, L.hero.heading, 'page title', live),
    text(h.intro, L.hero.intro, 'introduction', live), photo(h.image, 'top photo', live), text(h.image_alt, L.hero.image_alt, 'top photo description'));
  if (h.video && !validVideo(h.video)) add('Choose an MP4 video from the website or an HTTPS MP4 link.');
  const f = data.facts;
  add(text(f.dates, L.facts.dates, 'dates', live), text(f.location, L.facts.location, 'location', live),
    text(f.length, L.facts.length, 'length'), text(f.price_from, L.facts.price_from, 'starting price'));
  const inv = data.invitation;
  add(text(inv.heading, L.invitation.heading, 'invitation heading'), text(inv.text, L.invitation.text, 'invitation text'),
    text(inv.for_you_heading, L.invitation.for_you_heading, '"for you if" heading'), list(inv.for_you, COUNTS.for_you, '"for you if" points'),
    photo(inv.image, 'invitation photo'), text(inv.image_alt, L.invitation.image_alt, 'invitation photo description'));
  if (Array.isArray(inv.for_you)) inv.for_you.forEach((item) => add(text(item, L.invitation.for_you, '"for you if" point')));
  const hl = data.highlights;
  add(text(hl.heading, L.highlights.heading, 'highlights heading'));
  if (!Array.isArray(hl.cards) || hl.cards.length !== 4) add('Keep four highlight cards.');
  else hl.cards.forEach((card, i) => add(text(card?.heading, L.highlights.card_heading, `highlight ${i + 1} heading`), text(card?.text, L.highlights.card_text, `highlight ${i + 1} text`),
    photo(card?.image, `highlight ${i + 1} photo`), text(card?.image_alt, L.photo_alt, `highlight ${i + 1} photo description`)));
  add(list(data.photos, COUNTS.photos, 'photos'));
  if (data.gallery_style !== undefined && !GALLERY_STYLES.includes(data.gallery_style)) add('Choose how the gallery photos move: columns or drift.');
  if (Array.isArray(data.photos)) data.photos.forEach((p, i) => add(photo(p?.image, `gallery photo ${i + 1}`, true), text(p?.alt, L.photo_alt, `gallery photo ${i + 1} description`)));
  if (!Array.isArray(data.stories) || data.stories.length !== 3) add('Keep the three blocks for where you stay, the yoga and the food.');
  else data.stories.forEach((s, i) => add(text(s?.label, L.story.label, `block ${i + 1} label`), text(s?.heading, L.story.heading, `block ${i + 1} heading`),
    text(s?.text, L.story.text, `block ${i + 1} text`), photo(s?.image, `block ${i + 1} photo`), text(s?.image_alt, L.story.image_alt, `block ${i + 1} photo description`)));
  add(photo(data.band.image, 'full-width photo'), text(data.band.line, L.band.line, 'line over the full-width photo'), text(data.band.image_alt, L.band.image_alt, 'full-width photo description'));
  const d = data.day;
  add(text(d.heading, L.day.heading, 'day heading'), text(d.intro, L.day.intro, 'day introduction'), text(d.note, L.day.note, 'day note'), list(d.timeline, COUNTS.timeline, 'timeline moments'));
  if (Array.isArray(d.timeline)) d.timeline.forEach((t, i) => add(text(t?.time, L.day.time, `time on timeline line ${i + 1}`, true), text(t?.activity, L.day.activity, `activity on timeline line ${i + 1}`, true),
    photo(t?.image, `photo for timeline line ${i + 1}`), text(t?.image_alt, L.photo_alt, `photo description for timeline line ${i + 1}`)));
  add(list(data.included.yes, COUNTS.yes, 'included items'), list(data.included.no, COUNTS.no, 'not included items'));
  add(photo(data.included.image, "what's included background photo"), text(data.included.image_alt, L.photo_alt, "what's included photo description"));
  for (const key of ['yes', 'no']) if (Array.isArray(data.included[key])) data.included[key].forEach((item) => add(text(item, L.included, key === 'yes' ? 'included item' : 'not included item')));
  const r = data.rooms;
  add(text(r.heading, L.rooms.heading, 'rooms heading'), text(r.intro, L.rooms.intro, 'rooms introduction'), list(r.items, COUNTS.rooms, 'room types'),
    text(r.deposit, L.rooms.deposit, 'deposit wording'), text(r.balance, L.rooms.balance, 'balance wording'));
  if (Array.isArray(r.items)) r.items.forEach((room, i) => {
    add(text(room?.name, L.rooms.name, `room ${i + 1} name`, true), text(room?.description, L.rooms.description, `room ${i + 1} description`),
      photo(room?.image, `room ${i + 1} photo`), text(room?.image_alt, L.rooms.image_alt, `room ${i + 1} photo description`));
    // Price is optional (10 Dec 2026): 0, empty or missing hides it on the card.
    if (!hasPrice(room) && ![0, null, undefined].includes(room?.price)) add(`Enter a whole-pound price for room ${i + 1}, or leave it empty to hide it.`);
    if (typeof room?.full !== 'boolean' || typeof room?.most_booked !== 'boolean') add(`Check the tick boxes for room ${i + 1}.`);
    // Optional room banner (additive): older files have neither field.
    if (room?.banner !== undefined && typeof room.banner !== 'boolean') add(`Check the banner tick box for room ${i + 1}.`);
    add(text(room?.banner_text, L.rooms.banner_text, `room ${i + 1} banner wording`));
    if (room?.banner === true && !room.full && !has(room.banner_text)) add(`Write the banner wording for room ${i + 1}, for example: Only 2 left.`);
  });
  add(text(data.host.heading, L.host.heading, 'host heading'), text(data.host.text, L.host.text, 'host text'), photo(data.host.image, 'host photo'), text(data.host.image_alt, L.host.image_alt, 'host photo description'),
    photo(data.host.image2, 'second host photo'), text(data.host.image2_alt, L.host.image_alt, 'second host photo description'));
  add(list(data.reviews, COUNTS.reviews, 'reviews'));
  if (Array.isArray(data.reviews)) data.reviews.forEach((rv, i) => add(text(rv?.quote, L.review.quote, `review ${i + 1} quote`, true), text(rv?.name, L.review.name, `review ${i + 1} name`, true), text(rv?.retreat, L.review.retreat, `review ${i + 1} retreat`)));
  if (!Array.isArray(data.travel) || data.travel.length !== 3) add('Keep three getting-there cards.');
  else data.travel.forEach((t, i) => add(text(t?.heading, L.travel.heading, `getting-there card ${i + 1} heading`), text(t?.text, L.travel.text, `getting-there card ${i + 1} text`)));
  if (data.travel_photo !== undefined) {
    const tp = data.travel_photo;
    if (!tp || typeof tp !== 'object' || Array.isArray(tp)) add('Check the getting-there photo.');
    else add(photo(tp.image, 'getting-there background photo'), text(tp.image_alt, L.photo_alt, 'getting-there photo description'));
  }
  add(list(data.faqs, COUNTS.faqs, 'questions'));
  if (Array.isArray(data.faqs)) data.faqs.forEach((q, i) => add(text(q?.question, L.faq.question, `question ${i + 1}`, true), text(q?.answer, L.faq.answer, `answer ${i + 1}`, true)));
  add(text(data.enquiry.heading, L.enquiry.heading, 'form heading', true), text(data.enquiry.intro, L.enquiry.intro, 'form introduction'),
    photo(data.enquiry.image, 'top form photo'), text(data.enquiry.image_alt, L.photo_alt, 'top form photo description'),
    photo(data.enquiry.image2, 'bottom form photo'), text(data.enquiry.image2_alt, L.photo_alt, 'bottom form photo description'));
  add(text(data.thank_you.heading, L.thank_you.heading, 'thank-you heading', true), text(data.thank_you.message, L.thank_you.message, 'thank-you message'));
  if (data.thank_you.video && !validVideo(data.thank_you.video)) add('Choose an MP4 video from the website or an HTTPS MP4 link for the thank-you page.');
  // Optional: older files have no palette at all.
  if (data.palette !== undefined) {
    if (!data.palette || typeof data.palette !== 'object' || Array.isArray(data.palette)) add('Check the colours.');
    else for (const [key, role] of Object.entries(PALETTE)) {
      const value = data.palette[key];
      if (value !== undefined && value !== '' && !(typeof value === 'string' && HEX.test(value))) add(`Choose a colour for ${role.label.toLowerCase()}, or leave it on the site colour.`);
    }
  }
  if (data.wording !== undefined) {
    if (!data.wording || typeof data.wording !== 'object' || Array.isArray(data.wording)) add('Check the page wording.');
    else for (const [key, w] of Object.entries(WORDING)) add(text(data.wording[key], w.max, `wording "${w.text.replace(/\*/g, '')}"`));
  }
  return checks.find(Boolean) || null;
}

const isLive = (data) => readable(data) && data.show_on_retreats_page === true && data.fully_booked !== true;

// Several retreats ticked at once: the first by file name wins, so the result
// never depends on file system order.
function pickLive(entries) {
  return [...entries].sort((a, b) => a.slug.localeCompare(b.slug)).find((entry) => isLive(entry.data)) || null;
}

const price = (amount) => '£' + Number(amount).toLocaleString('en-GB');
const hasPrice = (room) => Number.isInteger(room?.price) && room.price >= 1 && room.price <= 20000;
const img = (src, alt, cls = '', extra = '') => `<img${cls ? ` class="${cls}"` : ''} src="${escape(src)}" alt="${escape(alt || '')}" loading="lazy" decoding="async"${extra}>`;
const tick = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3 3 7-7"/></svg>';
// A photo in a frame that hides its edges, so the photo can drift inside it
// as the page scrolls (retreat-page.js). `speed` is how far it drifts.
const frame = (src, alt, cls, speed = 0.1) => `<div class="${cls} rt-frame" data-par="${speed}">${img(src, alt)}</div>`;
// A full-bleed background photo behind a section, drifting with scroll.
const backdrop = (src, alt) => `<div class="rt-bg" data-par="0.18">${img(src, alt)}</div>`;
// The small label above the title: the part after the first "·" (the place)
// is shown in the highlight colour.
const heroTag = (value) => {
  const at = value.indexOf('·');
  if (at < 0) return `<span class="rt-eyebrow rt-tag"><span>${escape(value.trim())}</span></span>`;
  return `<span class="rt-eyebrow rt-tag"><span>${escape(value.slice(0, at).trim())}</span><i aria-hidden="true"></i><b>${escape(value.slice(at + 1).trim())}</b></span>`;
};
const TILTS = [-2.4, 1.8, -1.3, 2.2, -1.9, 1.2, -2.1, 1.6];

// The form's action ends in .html: Netlify finds a form's success page by its
// exact file, and without it shows its own plain "Thank you" page (9 Dec 2026).
// The ?f= tag stops Netlify's pretty-URL rewrite from stripping the .html, as on
// the other forms (/thanks.html?f=contact).
function render(data, {thankYouPath = '/retreats'} = {}) {
  const out = [];
  const w = wordingOf(data);
  // Urgency banners use the retreat's main colour (Accent, the buttons' colour)
  // with white words, or dark words where those read better on it.
  const accentHex = data.palette && HEX.test(data.palette.accent || '') ? data.palette.accent : PALETTE.accent.site;
  const ink = data.palette && HEX.test(data.palette.dark || '') ? data.palette.dark : PALETTE.dark.site;
  const onPop = whiteContrast(accentHex) >= whiteContrast(ink) / whiteContrast(accentHex) ? ' rt-on-pop-light' : ' rt-on-pop-dark';
  const h = data.hero, f = data.facts;
  const cta = (cls = '') => `<a class="rt-btn${cls}" href="#book">${escape(w('button'))} <span aria-hidden="true">→</span></a>`;
  const facts = [['Dates', f.dates], ['Where', f.location], ['Length', f.length], ['From', fromPrice(f.price_from)]].filter(([, v]) => has(v));

  if (data.last_few_places) out.push(`<div class="rt-urgency${onPop}" role="status"><span class="rt-urgency-in"><span class="rt-dot" aria-hidden="true"></span><b>${escape(w('urgency_text'))}</b><a href="#book">${escape(w('button'))} <span aria-hidden="true">→</span></a></span></div>`);

  const media = has(h.video)
    ? `${img(h.image, h.image_alt, 'rt-poster', ' fetchpriority="high"').replace(' loading="lazy"', '')}<video class="rt-poster rt-clip" muted loop playsinline preload="none" aria-hidden="true" data-rt-video><source data-src="${escape(h.video)}" type="video/mp4"></video>`
    : img(h.image, h.image_alt, 'rt-poster', ' fetchpriority="high"').replace(' loading="lazy"', '');
  out.push(`<section class="rt-hero">${media}<div class="rt-wrap rt-hero-inner"><div>${has(h.eyebrow) ? heroTag(h.eyebrow) : ''}<h1>${accent(h.heading)}</h1></div><div class="rt-hero-side"><p>${escape(h.intro)}</p><div class="rt-hero-ctas">${cta(' rt-yellow')}${data.included.yes.length ? '<a class="rt-btn rt-ghost" href="#included">What\'s included</a>' : ''}</div></div></div></section>`);
  out.push(`<div class="rt-facts"><div class="rt-wrap">${facts.map(([k, v]) => `<div class="rt-fact"><small>${k}</small><b>${escape(v)}</b></div>`).join('')}${cta()}</div></div>`);

  const inv = data.invitation;
  if (has(inv.heading) || has(inv.text) || inv.for_you.length) {
    out.push(`<section class="rt-intro"><div class="rt-wrap rt-intro-grid${inv.image ? '' : ' rt-no-img'}"><div><span class="rt-eyebrow">${escape(w('invitation_label'))}</span>${has(inv.heading) ? `<h2>${accent(inv.heading)}</h2>` : ''}${paragraphs(inv.text, true)}${inv.for_you.length ? `<div class="rt-for-you">${has(inv.for_you_heading) ? `<h3>${escape(inv.for_you_heading)}</h3>` : ''}<ul>${inv.for_you.map((x) => `<li>${escape(x)}</li>`).join('')}</ul></div>` : ''}</div>${inv.image ? frame(inv.image, inv.image_alt, 'rt-arch', 0.12) : ''}</div></section>`);
  }

  const cards = data.highlights.cards.filter((c) => has(c.heading));
  const cardPics = cards.some((c) => c.image);
  if (cards.length) out.push(`<section class="rt-highlights"><div class="rt-wrap"><div class="rt-sec-head"><span class="rt-eyebrow">${escape(w('highlights_label'))}</span>${has(data.highlights.heading) ? `<h2>${accent(data.highlights.heading)}</h2>` : ''}</div><div class="rt-hl-grid rt-n${cards.length}${cardPics ? ' rt-hl-pics' : ''}">${cards.map((c, i) => `<div class="rt-hl${c.image ? ' rt-hl-has' : ''}">${c.image ? frame(c.image, c.image_alt, 'rt-hl-img', 0.08) : ''}<div class="rt-hl-body"><span>0${i + 1}</span><h3>${escape(c.heading)}</h3>${has(c.text) ? `<p>${escape(c.text)}</p>` : ''}</div></div>`).join('')}</div></div></section>`);

  // Gallery: three columns that slide against each other as the page scrolls
  // ("columns", the default), or one row that drifts slowly sideways ("drift").
  const galTile = (p, hidden) => `<div class="rt-gal-tile rt-frame"${hidden ? ' aria-hidden="true"' : ''}>${img(p.image, hidden ? '' : p.alt)}</div>`;
  if (data.photos.length && data.gallery_style === 'drift') {
    // The row is repeated so it loops without a gap; repeats are hidden from screen readers.
    const reps = data.photos.length < 6 ? 3 : 2;
    const sets = Array.from({length: reps}, (_, r) => data.photos.map((p) => galTile(p, r > 0)).join('')).join('');
    out.push(`<section class="rt-gallery rt-gal-drift"><div class="rt-drift" style="--reps:${reps};--dur:${data.photos.length * 9}s"><div class="rt-drift-track">${sets}</div></div></section>`);
  } else if (data.photos.length) {
    // Two columns up to five photos, three from six, so every photo keeps a
    // sensible shape. Photos are dealt across the columns in turn; with three,
    // the first photo starts the middle column. The first photo is shown largest.
    // Phones always get two columns: from six photos a two-column copy is built
    // too, and the stylesheet shows one or the other.
    const columns = (count, extra) => {
      const deal = count === 3 ? [1, 0, 2] : count === 2 ? [0, 1] : [0];
      const cols = Array.from({length: count}, () => []);
      data.photos.forEach((p, i) => cols[deal[i % count]].push(p));
      return `<div class="rt-cols rt-c${count}${extra}">${cols.map((c, i) => `<div class="rt-col" data-col="${i % 2 ? -1 : 1}">${c.map((p) => galTile(p)).join('')}</div>`).join('')}</div>`;
    };
    const many = data.photos.length >= 6;
    out.push(`<section class="rt-gallery rt-gal-cols">${many ? columns(3, ' rt-cols-wide') + columns(2, ' rt-cols-narrow') : columns(Math.min(2, data.photos.length), '')}</section>`);
  }

  const stories = data.stories.filter((s) => has(s.heading) || has(s.text));
  if (stories.length) out.push(`<section class="rt-stories"><div class="rt-wrap">${stories.map((s, i) => `<div class="rt-story${i % 2 ? ' rt-flip' : ''}${s.image ? '' : ' rt-no-img'}">${s.image ? frame(s.image, s.image_alt, 'rt-story-img', 0.12) : ''}<div>${has(s.label) ? `<span class="rt-eyebrow">${escape(s.label)}</span>` : ''}${has(s.heading) ? `<h3 class="rt-split">${words(accent(s.heading))}</h3>` : ''}${paragraphs(s.text, true)}</div></div>`).join('')}</div></section>`);

  // Full-width photo behind one line, drifting with scroll. Wide photos work best.
  if (data.band.image) out.push(`<section class="rt-band">${backdrop(data.band.image, data.band.image_alt)}${has(data.band.line) ? `<div class="rt-wrap"><p class="rt-split">${words(accent(data.band.line))}</p></div>` : ''}</section>`);

  const d = data.day;
  // A sideways row of polaroids. On wide screens retreat-page.js pins the
  // section and moves the row as the page scrolls; otherwise it swipes.
  if (d.timeline.length) out.push(`<section class="rt-day"><div class="rt-day-pin"><div class="rt-wrap"><div class="rt-sec-head"><span class="rt-eyebrow">${escape(w('day_label'))}</span>${has(d.heading) ? `<h2>${accent(d.heading)}</h2>` : ''}${has(d.intro) ? `<p>${escape(d.intro)}</p>` : ''}</div></div><div class="rt-day-track" tabindex="0" role="group" aria-label="A typical day"><ol class="rt-timeline">${d.timeline.map((t, i) => `<li class="rt-tl" style="--tilt:${TILTS[i % TILTS.length]}deg"><figure class="rt-pol${t.image ? '' : ' rt-pol-blank'}">${t.image ? img(t.image, t.image_alt) : `<span aria-hidden="true">${escape(t.time)}</span>`}</figure><b>${escape(t.time)}</b><span>${escape(t.activity)}</span></li>`).join('')}</ol></div>${has(d.note) ? `<div class="rt-wrap"><p class="rt-day-note">${escape(d.note)}</p></div>` : ''}</div></section>`);

  const inc = data.included;
  if (inc.yes.length) out.push(`<section class="rt-inc-sec${inc.image ? ' rt-photo-bg' : ''}" id="included">${inc.image ? backdrop(inc.image, inc.image_alt) : ''}<div class="rt-wrap"><div class="rt-sec-head"><span class="rt-eyebrow">${escape(w('included_label'))}</span><h2>${accent(w('included_heading'))}</h2></div><div class="rt-inc-grid${inc.no.length ? '' : ' rt-single'}"><div class="rt-inc rt-yes"><h3>Included</h3><ul>${inc.yes.map((x) => `<li>${escape(x)}</li>`).join('')}</ul></div>${inc.no.length ? `<div class="rt-inc rt-no"><h3>Not included</h3><ul>${inc.no.map((x) => `<li>${escape(x)}</li>`).join('')}</ul></div>` : ''}</div></div></section>`);

  const r = data.rooms;
  if (r.items.length || has(r.deposit)) {
    const flag = (room) => (has(room.banner_text) && (room.banner === true || room.full) ? room.banner_text.trim() : room.full ? 'Sold out' : '');
    const rooms = r.items.map((room) => `<div class="rt-room${room.most_booked && !room.full ? ' rt-pop' : ''}${room.full ? ' rt-gone' : ''}${flag(room) ? ' rt-flagged' : ''}">${room.image ? `<div class="rt-room-photo">${img(room.image, room.image_alt)}${flag(room) ? `<span class="rt-room-flag${room.full ? ' rt-room-flag--gone' : onPop}"><span>${escape(flag(room))}</span></span>` : ''}</div>` : flag(room) ? `<span class="rt-room-flag rt-room-flag--plain${room.full ? ' rt-room-flag--gone' : onPop}"><span>${escape(flag(room))}</span></span>` : ''}<div class="rt-room-body"><h3>${escape(room.name)}</h3>${has(room.description) ? `<p class="rt-desc">${escape(room.description)}</p>` : ''}${hasPrice(room) ? `<div class="rt-price">${price(room.price)}<small>per person</small></div>` : ''}${room.full ? '<span class="rt-btn rt-btn-off">Fully booked</span>' : `<a class="rt-btn" href="#book" data-room="${escape(room.name)}">${escape(w('button'))}</a>`}</div></div>`).join('');
    const steps = has(r.deposit) ? `<div class="rt-pay"><h3>${escape(w('booking_heading'))}</h3><ol class="rt-pay-plan"><li><small>Step 1</small><b>${escape(w('booking_step1'))}</b><span>${escape(w('booking_step1_text'))}</span></li><li><small>Step 2</small><b>${escape(w('booking_step2'))}</b><span>${escape(w('booking_step2_text'))}</span></li><li><small>Step 3</small><b>${escape(r.deposit)}</b><span>${escape(w('booking_step3_text'))}${has(r.balance) ? ' ' + escape(r.balance.trim()).replace(/\.?$/, '.') : ''}</span></li></ol><p class="rt-pay-terms">Booking is covered by our <a href="/retreat-terms">retreat terms</a>.</p></div>` : '';
    out.push(`<section class="rt-rooms" id="rooms"><div class="rt-wrap"><div class="rt-sec-head"><span class="rt-eyebrow">${escape(w('rooms_label'))}</span>${has(r.heading) ? `<h2>${accent(r.heading)}</h2>` : ''}${has(r.intro) ? `<p>${escape(r.intro)}</p>` : ''}</div>${rooms ? `<div class="rt-room-grid rt-n${Math.min(r.items.length, 3)}">${rooms}</div>` : ''}${steps}</div></section>`);
  }

  const host = data.host;
  const hosts = [[host.image, host.image_alt], [host.image2, host.image2_alt]].filter(([src]) => src);
  if (has(host.text)) out.push(`<section class="rt-host"><div class="rt-wrap rt-host-grid${hosts.length ? '' : ' rt-no-img'}">${hosts.length ? `<div class="rt-host-pics rt-n${hosts.length}">${hosts.map(([src, alt], i) => frame(src, alt, 'rt-host-pic', i ? 0.14 : 0.07)).join('')}</div>` : ''}<div><span class="rt-eyebrow">${escape(w('host_label'))}</span>${has(host.heading) ? `<h2>${accent(host.heading)}</h2>` : ''}${paragraphs(host.text, true)}</div></div></section>`);

  if (data.reviews.length) out.push(`<section class="rt-reviews"><div class="rt-wrap"><div class="rt-sec-head"><span class="rt-eyebrow">${escape(w('reviews_label'))}</span><h2>${accent(w('reviews_heading'))}</h2></div><div class="rt-rev-grid rt-n${Math.min(data.reviews.length, 3)}">${data.reviews.map((rv, i) => `<figure class="rt-rev${i === 0 ? ' rt-big' : ''}"><div class="rt-stars" aria-label="Five stars">★★★★★</div><blockquote>${escape(rv.quote)}</blockquote><figcaption><i aria-hidden="true">${escape(Array.from(rv.name.trim())[0] || '')}</i><span>${escape(rv.name)}${has(rv.retreat) ? `<small>${escape(rv.retreat)}</small>` : ''}</span></figcaption></figure>`).join('')}</div></div></section>`);

  const travel = data.travel.filter((t) => has(t.heading));
  const tp = data.travel_photo || {};
  if (travel.length) out.push(`<section class="rt-travel-sec${tp.image ? ' rt-photo-bg' : ''}">${tp.image ? backdrop(tp.image, tp.image_alt) : ''}<div class="rt-wrap"><div class="rt-sec-head"><span class="rt-eyebrow">${escape(w('travel_label'))}</span><h2>${accent(w('travel_heading'))}</h2></div><div class="rt-travel-grid rt-n${travel.length}">${travel.map((t) => `<div class="rt-travel"><h3>${escape(t.heading)}</h3>${has(t.text) ? `<p>${escape(t.text)}</p>` : ''}</div>`).join('')}</div></div></section>`);

  if (data.faqs.length) out.push(`<section class="rt-faq"><div class="rt-wrap rt-faq-grid"><div class="rt-sec-head"><span class="rt-eyebrow">${escape(w('faq_label'))}</span><h2>${accent(w('faq_heading'))}</h2><p>${linked(w('faq_contact'), '/contact')}</p></div><div>${data.faqs.map((q, i) => `<details${i === 0 ? ' open' : ''}><summary>${escape(q.question)}</summary>${paragraphs(q.answer)}</details>`).join('')}</div></div></section>`);

  const open = r.items.filter((room) => !room.full).map((room) => room.name);
  const roomSelect = open.length ? `<label>Room you'd like<select name="room" data-rt-room><option>Not sure yet</option>${open.map((n) => `<option>${escape(n)}</option>`).join('')}</select></label>` : '';
  const factsShort = [['Dates', f.dates], ['From', fromPrice(f.price_from)]].filter(([, v]) => has(v));
  // The same enquiry block appears twice: under the invitation and at the end.
  // Both are the one Netlify form, so every enquiry arrives the same way.
  // Each form has its own photo, so no photo shows twice on the page.
  const photoFor = (id) => {
    const [src, alt] = id === 'book-top' ? [data.enquiry.image, data.enquiry.image_alt] : [data.enquiry.image2, data.enquiry.image2_alt];
    return src ? {src, alt} : null;
  };
  const book = (id, extra = '', photo = photoFor(id)) => `<section class="rt-book${extra}" id="${id}"><div class="rt-wrap"><div class="rt-final"><div><span class="rt-eyebrow">${escape(w('form_label'))}</span><h2>${accent(data.enquiry.heading)}</h2>${has(data.enquiry.intro) ? `<p>${escape(data.enquiry.intro)}</p>` : ''}<ul class="rt-final-points">${['form_point1', 'form_point2', 'form_point3'].map((k) => `<li>${escape(w(k))}</li>`).join('')}</ul>${factsShort.length ? `<div class="rt-final-facts">${factsShort.map(([k, v]) => `<div><small>${k}</small><b>${escape(v)}</b></div>`).join('')}</div>` : ''}${photo ? frame(photo.src, photo.alt, 'rt-final-photo', 0.08) : ''}</div>
<form class="rt-final-card rt-enquiry" name="${FORM_NAME}" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="${escape(thankYouPath)}.html?f=${FORM_NAME}" aria-label="${escape(w('form_title'))} form">
<input type="hidden" name="form-name" value="${FORM_NAME}"><input type="hidden" name="retreat" value="${escape(data.title)}">
<p class="hp-field" hidden aria-hidden="true"><label>Leave this empty: <input name="bot-field"></label></p>
<div class="rt-form-head"><b>${escape(w('form_title'))}</b><span>${escape(w('form_subline'))}</span></div>
<div class="rt-two"><label>First name<input name="first_name" autocomplete="given-name" required></label><label>Last name<input name="last_name" autocomplete="family-name" required></label></div>
<div class="rt-two"><label>Email<input name="email" type="email" autocomplete="email" required></label><label>Phone<input name="phone" type="tel" autocomplete="tel"></label></div>
${roomSelect}
<fieldset class="rt-chips"><legend>Who's coming</legend>${['Just me', 'Me and one other'].map((v, i) => `<label><input type="radio" name="party" value="${v}"${i ? '' : ' checked'}><span>${v}</span></label>`).join('')}</fieldset>
<label>Anything you'd like to ask? <span>(optional)</span><textarea name="message" rows="3"></textarea></label>
<label class="rt-check"><input type="checkbox" name="consent" value="yes" required><span>I'm happy for Vanessa to contact me about this retreat. See our <a href="/privacy" target="_blank" rel="noopener">privacy policy</a> (opens in a new tab).</span></label>
<button class="rt-btn" type="submit">${escape(w('form_button'))} <span aria-hidden="true">→</span></button>
<p class="rt-form-terms">Your place is confirmed when your deposit is paid. Bookings are covered by our <a href="/retreat-terms" target="_blank" rel="noopener">retreat terms</a> (opens in a new tab).</p>
</form></div></div></section>`;
  // Under the invitation, straight after it, when the invitation is shown.
  const at = out.findIndex((part) => part.startsWith('<section class="rt-intro"'));
  if (at >= 0) {
    out.splice(at + 1, 0, book('book-top', ' rt-book-top'));
    // Buttons above it go to the nearer form.
    for (let i = 0; i < at; i++) out[i] = out[i].replaceAll('href="#book"', 'href="#book-top"');
  }
  out.push(book('book'));

  out.push(`<div class="rt-m-sticky"><div>${has(f.dates) ? `<small>${escape(f.dates)}</small>` : ''}${has(f.price_from) ? `<b>From ${escape(fromPrice(f.price_from))}</b>` : ''}</div>${cta()}</div>`);

  return {
    main: `<main id="main" class="rt"${paletteStyle(data)}>\n${out.join('\n')
      .replace(/<(h1|h2)>([\s\S]*?)<\/\1>/g, (_, tag, inner) => `<${tag} class="rt-split">${words(inner)}</${tag}>`)}\n</main>`,
    title: `${escape(plain(h.heading).trim().replace(/[.!,]+$/, ""))} · ${f.location ? escape(f.location) + ' yoga retreat' : 'Yoga retreat'} · Vanessa Flow Yoga`,
    description: escape(h.intro),
    image: h.image,
    bodyClass: ' rt-page' + (data.last_few_places ? ' rt-few' : ''),
  };
}

// The page people land on after sending the form. It takes the retreat's own
// colours, its background clip and the photos from its day, and says plainly
// that nothing is booked yet. `back` is where "Back to the retreat" goes.
function renderThankYou(data, {back = '/retreats'} = {}) {
  const t = data ? data.thank_you : {heading: 'Thank you. *Your request is with Vanessa.*', message: 'Nothing is booked yet and no payment has been taken. Vanessa reads every request herself and will be in touch by email or phone.'};
  const w = wordingOf(data);
  const photo = data?.hero.image || '/images/retreat-coast.jpg';
  const clip = data ? [t.video, data.hero.video].find(has) : '';
  const media = clip
    ? `${img(photo, '', 'rt-poster').replace(' loading="lazy"', '')}<video class="rt-poster rt-clip" muted loop playsinline preload="none" aria-hidden="true" data-rt-video><source data-src="${escape(clip)}" type="video/mp4"></video>`
    : img(photo, '', 'rt-poster').replace(' loading="lazy"', '');
  const name = data ? (plain(data.hero.heading).trim() || data.title).replace(/[.!,]+$/, '') : 'Retreats';
  const label = data ? [name, data.facts.dates].filter(has).map(escape).join(' · ') : 'Retreats';
  // The ring holds about 46 letters; repeat the words to fill it without crowding.
  const ring = `Request sent · ${name} · `.repeat(Math.max(1, Math.round(46 / (name.length + 18))));
  const stamp = `<div class="rt-ty-stamp" aria-hidden="true"><svg viewBox="0 0 200 200"><defs><path id="rt-ty-ring" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0"/></defs><text><textPath href="#rt-ty-ring" textLength="488">${escape(ring.toUpperCase())}</textPath></text></svg><span>✓</span></div>`;
  const chips = data ? [['Dates', data.facts.dates], ['Where', data.facts.location], ['Length', data.facts.length]].filter(([, v]) => has(v)) : [];
  const deposit = data && has(data.rooms.deposit) ? `<div class="rt-ty-step"><small>03</small><h3>${escape(data.rooms.deposit)} secures your place</h3><p>${has(data.rooms.balance) ? escape(data.rooms.balance.trim().replace(/\.$/, '')) + '. ' : ''}${escape(w('ty_step3_text'))}</p></div>` : '';
  const pols = data ? data.day.timeline.filter((x) => x.image).slice(0, 4) : [];
  const taste = pols.length >= 2 ? `<section class="rt-ty-taste"><div class="rt-wrap"><div class="rt-sec-head"><span class="rt-eyebrow">${escape(w('ty_taste_label'))}</span><h2>${accent(w('ty_taste_heading'))}</h2>${has(data.facts.location) ? `<p>A typical day in ${escape(data.facts.location.split(',')[0])}.</p>` : ''}</div><ol class="rt-ty-pols">${pols.map((x, i) => `<li style="--tilt:${TILTS[i % TILTS.length]}deg;--i:${i}"><figure class="rt-pol">${img(x.image, x.image_alt)}</figure><b>${escape(x.time)}</b><span>${escape(x.activity)}</span></li>`).join('')}</ol></div></section>` : '';
  return `<main id="main" class="rt rt-ty"${paletteStyle(data)}>
<section class="rt-hero rt-ty-hero">${media}<div class="rt-wrap rt-ty-inner">${stamp}<span class="rt-eyebrow">${label}</span><h1>${accent(t.heading)}</h1>${has(t.message) ? `<p>${escape(t.message)}</p>` : ''}${chips.length ? `<ul class="rt-ty-chips">${chips.map(([k, v]) => `<li><small>${k}</small>${escape(v)}</li>`).join('')}</ul>` : ''}</div></section>
<section class="rt-ty-next"><div class="rt-wrap"><h2>${accent(w('ty_next_heading'))}</h2><div class="rt-ty-steps${deposit ? '' : ' rt-n2'}"><div class="rt-ty-step rt-done"><small>Done</small><h3>${escape(w('ty_step1'))}</h3><p>${escape(w('ty_step1_text'))}</p></div><div class="rt-ty-step"><small>02</small><h3>${escape(w('ty_step2'))}</h3><p>${escape(w('ty_step2_text'))}</p></div>${deposit}</div><p class="rt-ty-help">${linked(w('ty_help'), '/contact')}</p></div></section>
${taste}
<section class="rt-ty-mean"><div class="rt-wrap"><div class="rt-final"><div><span class="rt-eyebrow">${escape(w('ty_mean_label'))}</span><h2>${accent(w('ty_mean_heading'))}</h2><p>${escape(w('ty_mean_text'))}</p><div class="rt-ty-btns"><a class="rt-btn" href="/classes">${escape(w('ty_mean_button'))} <span aria-hidden="true">→</span></a><a class="rt-btn rt-light" href="${escape(back)}">${escape(w('ty_back_button'))}</a></div></div>${img('/images/staff/vanessa.jpg', 'Vanessa, founder of Vanessa Flow Yoga', 'rt-ty-host')}</div></div></section>
</main>`;
}

// The "Next retreat" card on the general /retreats page, one per live retreat.
function renderNextCard(entries) {
  if (!entries.length) return '';
  const cards = entries.map(({slug, data}) => {
    const f = data.facts || {};
    const name = plain(data.hero.heading).trim() || data.title;
    const meta = [f.dates, f.location].filter(has).map(escape).join(' · ');
    return `<a class="r-next-card" href="${escape(pagePath(slug))}">${has(data.hero.image) ? img(data.hero.image, data.hero.image_alt) : ''}<span class="r-next-body"><span class="r-eyebrow">${entries.length > 1 ? 'Coming up' : 'Next retreat'}</span><b>${escape(name)}</b>${meta ? `<span>${meta}</span>` : ''}${has(f.price_from) ? `<span>From ${escape(fromPrice(f.price_from))}</span>` : ''}<span class="r-next-go">See the retreat <span aria-hidden="true">→</span></span></span></a>`;
  }).join('');
  return `<section class="r-next" aria-label="${entries.length > 1 ? 'Coming up' : 'Next retreat'}"><style>.r-next{padding:60px 0;background:#fff}.r-next .r-wrap{display:grid;gap:22px}.r-next-card{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);border-radius:26px;overflow:hidden;background:var(--purple-deep);color:#fff;text-decoration:none;box-shadow:0 18px 40px rgba(45,20,70,.18)}.r-next-card img{width:100%;height:100%;min-height:300px;object-fit:cover;display:block}.r-next-body{display:flex;flex-direction:column;justify-content:center;gap:10px;padding:44px}.r-next-body .r-eyebrow{color:#e6e5c1}.r-next-body b{font-size:clamp(34px,4vw,52px);line-height:1.05;letter-spacing:-.03em}.r-next-body span{font-size:17px;color:rgba(255,255,255,.86)}.r-next-go{margin-top:12px;display:inline-block;align-self:flex-start;background:#fff;color:var(--purple-deep)!important;font-weight:800;border-radius:999px;padding:14px 24px}.r-next-go span{color:inherit!important;font-size:inherit!important}.r-next-card:hover .r-next-go,.r-next-card:focus-visible .r-next-go{background:#e6e5c1}@media(max-width:760px){.r-next{padding:40px 0}.r-next-card{grid-template-columns:1fr}.r-next-card img{min-height:220px;max-height:280px}.r-next-body{padding:28px 24px 30px}}</style><div class="r-wrap">${cards}</div></section>`;
}

// Admin preview: turn any page built from the retreat shell (the always-built
// thank-you page) into this retreat's page, from unsaved editor content.
// `known` is the set of image paths the admin build holds; other photos (just
// uploaded, not yet built) load through `mediaUrl`. The enquiry form is
// disabled so a preview can never send a real enquiry.
function previewPage(shellPage, data, {base = '/', known = null, mediaUrl = null} = {}) {
  const view = render(data);
  const swap = (src) => (mediaUrl && known && src.startsWith('/images/') && !known.has(src) ? mediaUrl(src) : src);
  const main = view.main.replace(/(\s(?:src|poster|data-src)=")(\/images\/[^"]+)"/g, (_, a, src) => `${a}${escape(swap(src.replace(/&amp;/g, '&')))}"`);
  // The cookie banner would cover the page; the preview sets no cookies of its own.
  const hide = '<style>.cookie-banner,.cookie-fab,.cookie-modal{display:none!important}</style>';
  const guard = `<script>document.addEventListener('submit',function(e){e.preventDefault();alert('This is a preview. The form only sends enquiries on the live website.')},true)</script>`;
  let html = shellPage.replace(/<main id="main"[\s\S]*<\/main>/, () => main);
  if (!html.includes(main)) throw new Error('Could not build the preview from the retreat page layout.');
  return html.replace(/<head>/i, () => `<head><base href="${escape(base)}">${hide}`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>Preview · ${view.title}</title>`)
    .replace(/<body class="[^"]*">/, () => `<body class="nav-solid theme-purple retreat-page${view.bodyClass}">`)
    .replace(/<\/body>/i, () => guard + '</body>');
}

module.exports = {WORDING, SCHEMA, READABLE, readable, PALETTE, whiteContrast, FORM_NAME, PAGE_PATH, pagePath, thankYouPath, REVIEW_PATH, LAYOUT_PATH, renderNextCard, LIMITS, COUNTS, GALLERY_STYLES, blank, validate, isLive, pickLive, render, renderThankYou, previewPage, lines, escape};
