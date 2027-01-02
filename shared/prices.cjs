// Membership options and prices — schema, validation and rendering.
//
// SOURCE OF TRUTH for content/prices.json, schema_version "2.0".
// Used by the site build (scripts/render-editor-content.cjs), the admin editor
// (admin-app/src/admin-app.js, admin-app/lib/price-editor.mjs) and server-side
// save validation (admin-app/netlify/functions/admin-validation.mjs).
//
// Schema 2.0 (7 Dec 2026) replaces 1.0, which held exactly five fixed plans
// (id, label, product_id, amount, momence_confirmed_amount, booking_url) and
// only changed prices and links in hand-written pricing cards. 2.0 renders the
// pricing page cards from this file so options can be added, hidden, removed
// and reordered. `label` is replaced by `name` (the card heading). 1.0 data was
// migrated by hand in the same commit; the build and admin refuse 1.0.
//
// Shape:
// {
//   schema_version: "2.0",
//   plans: [{
//     id,                         core id (see CORE) or custom-<letters/digits>
//     name,                       card heading
//     kicker,                     small label above the heading (optional)
//     amount,                     whole pounds, 1 to 5000
//     period,                     shown as "/ <period>" after the price (optional)
//     points: [],                 bullet points, up to 5 (optional)
//     button,                     checkout button wording
//     featured,                   "Most popular" ribbon, at most one visible plan
//     hidden,                     true keeps the plan off the website
//     booking_url, product_id,    Momence checkout link and its product number
//     momence_confirmed_amount    must equal amount: owner checked Momence
//     group,                      row on the pages: start, pass or membership (optional)
//     classes,                    classes the price buys, for the per-class price (optional)
//     unlimited_weeks             weeks of unlimited classes, for the per-class price (optional)
//   }]
// }
//
// group, classes and unlimited_weeks were added on 8 Dec 2026 (additive, still
// 2.0). Without group a plan falls back to DEFAULT_GROUP. A plan has classes
// or unlimited_weeks or neither (no per-class line). Unlimited plans are
// priced per class at twice a week, the figure the cards state.
//
// The intro pass ("intro") is always first and always shown. Its card wording
// lives in the pricing page wording and on the intro pass landing page, so
// only its price and link are used from here. Every other shown plan appears
// on both the pricing page and the homepage, up to LIMITS.shown. The core
// plans are also quoted on the intro pass page, so they can be hidden but
// not removed.

const checkout = require('./checkout.cjs');

const SCHEMA_VERSION = '2.0';
const CORE = ['intro', 'limited', 'unlimited', 'annual', 'ten-pack'];
// shown: options besides the intro pass that can be on the website at once.
// Both pages lay cards in rows by group (GROUPS), three across (a row of
// exactly four fits on one line), part-filled rows centred.
// Text limits are what a desktop card (281px wide) holds: names and labels
// in two lines, the period on the price line (a four-figure price pushes it
// whole onto the next line on narrow desktops), bullets in two lines, and the
// upper-case button on one line. Tested with maximum-length content.
const LIMITS = {name: 28, kicker: 28, period: 10, point: 45, points: 5, button: 20, plans: 12, shown: 7};
const CUSTOM_ID = /^custom-[a-z0-9]{3,16}$/;
// Rows, top to bottom, on the pricing page and the homepage, with the
// small line shown above each title (the Intro pass row's is hand-written).
const GROUPS = [
  {id: 'start', label: 'Intro pass', eyebrow: 'New here? Start here'},
  {id: 'pass', label: 'Class passes', eyebrow: 'No commitment, use them when you like'},
  {id: 'membership', label: 'Memberships', eyebrow: 'Best value for regulars'},
];
const DEFAULT_GROUP = {intro: 'start', 'ten-pack': 'pass'};
const groupOf = (plan) => plan.group || DEFAULT_GROUP[plan.id] || 'membership';
const VISITS_PER_WEEK = 2;
const optionalCount = (value, max) => value === undefined || value === null || (Number.isInteger(value) && value >= 1 && value <= max);

const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const text = (value, max, required) => typeof value === 'string' && value.length <= max &&
  (!required || value.trim().length > 0) && !/[<>]/.test(value);

function planError(plan) {
  const name = plan && typeof plan.name === 'string' && plan.name.trim() ? plan.name.trim() : 'A membership option';
  if (!plan || typeof plan !== 'object') return 'A membership option is missing.';
  if (!CORE.includes(plan.id) && !CUSTOM_ID.test(plan.id || '')) return `${name}: unknown option.`;
  if (!text(plan.name, LIMITS.name, true)) return `${name}: enter a name under ${LIMITS.name} characters.`;
  if (!checkout.productId(plan.booking_url || '') || !checkout.matches(plan.booking_url, plan.product_id)) {
    return `${name}: paste a valid Momence membership link.`;
  }
  if (!Number.isInteger(plan.amount) || plan.amount < 1 || plan.amount > 5000) {
    return `${name}: enter a whole-pound price between £1 and £5,000.`;
  }
  if (plan.momence_confirmed_amount !== plan.amount) return `${name}: tick the confirmation that £${plan.amount} matches Momence.`;
  if (typeof plan.featured !== 'boolean' || typeof plan.hidden !== 'boolean') return `${name}: check the display options.`;
  if (plan.group !== undefined && !GROUPS.some((group) => group.id === plan.group)) return `${name}: choose which row it goes in.`;
  if (plan.id === 'intro' && groupOf(plan) !== 'start') return 'The intro pass stays in the Intro pass row.';
  if (!optionalCount(plan.classes, 200)) return `${name}: enter the number of classes as a whole number from 1 to 200, or leave it blank.`;
  if (!optionalCount(plan.unlimited_weeks, 104)) return `${name}: enter the unlimited weeks as a whole number from 1 to 104, or leave it blank.`;
  if (plan.classes && plan.unlimited_weeks) return `${name}: fill in the number of classes or the unlimited weeks, not both.`;
  if (plan.id === 'intro') {
    if (plan.hidden) return 'The intro pass is always shown.';
    return null;
  }
  if (!text(plan.kicker, LIMITS.kicker, false)) return `${name}: keep the small label under ${LIMITS.kicker} characters.`;
  if (!text(plan.period, LIMITS.period, false)) return `${name}: keep the period under ${LIMITS.period} characters.`;
  if (!Array.isArray(plan.points) || plan.points.length > LIMITS.points ||
    plan.points.some((point) => !text(point, LIMITS.point, true))) {
    return `${name}: use up to ${LIMITS.points} bullet points, each under ${LIMITS.point} characters.`;
  }
  if (!text(plan.button, LIMITS.button, true)) return `${name}: enter button wording under ${LIMITS.button} characters.`;
  return null;
}

// Returns an error message, or null when the whole file is valid.
function validate(data) {
  if (!data || data.schema_version !== SCHEMA_VERSION || !Array.isArray(data.plans)) return 'The price list is out of date. Reload the page.';
  if (data.plans.length > LIMITS.plans) return `Use up to ${LIMITS.plans} membership options.`;
  if (data.plans[0]?.id !== 'intro') return 'The intro pass must stay first.';
  for (const id of CORE) if (!data.plans.some((plan) => plan?.id === id)) return 'A core membership option is missing. Reload the page.';
  for (const plan of data.plans) {
    const error = planError(plan);
    if (error) return error;
  }
  const ids = data.plans.map((plan) => plan.id);
  if (new Set(ids).size !== ids.length) return 'Two membership options share the same ID. Reload the page.';
  const products = data.plans.map((plan) => plan.product_id);
  const repeated = products.find((id, index) => products.indexOf(id) !== index);
  if (repeated) return `Two options use the same Momence product (${repeated}). Each option needs its own link.`;
  const shown = data.plans.filter((plan) => plan.id !== 'intro' && !plan.hidden);
  if (shown.length > LIMITS.shown) return `Show up to ${LIMITS.shown} options besides the intro pass. Hide one before showing another.`;
  if (data.plans.filter((plan) => plan.featured && !plan.hidden && plan.id !== 'intro').length > 1) {
    return 'Only one shown option can have the "Most popular" ribbon.';
  }
  return null;
}

// Per-class price shown under the card price, or '' when the plan has no
// class count. Whole pounds show without pence.
function perClass(plan) {
  if (plan.classes === 1) return 'Pay as you go';
  const count = plan.classes || (plan.unlimited_weeks ? plan.unlimited_weeks * VISITS_PER_WEEK : 0);
  if (!count) return '';
  const value = plan.amount / count;
  const money = Number.isInteger(value) ? `£${value}` : `£${value.toFixed(2)}`;
  return plan.classes ? `${money} a class` : `${money} a class at twice a week`;
}
const perClassHtml = (plan) => {
  const line = perClass(plan);
  return line ? `        <div class="per-class" data-per-class="${escape(plan.id)}">${escape(line)}</div>` : '';
};
const shownIn = (plans, group) => plans.filter((plan) => plan.id !== 'intro' && !plan.hidden && groupOf(plan) === group);

// Pricing page card, in the existing card markup.
function pageCard(plan) {
  const lines = [`      <article class="way-card${plan.featured ? ' featured' : ''}" data-plan="${escape(plan.id)}">`];
  if (plan.featured) lines.push('        <span class="ribbon">Most popular</span>');
  lines.push('        <div class="wc-main">');
  if (plan.kicker.trim()) lines.push(`        <span class="kicker">${escape(plan.kicker.trim())}</span>`);
  lines.push(`        <h3>${escape(plan.name.trim())}</h3>`);
  const period = plan.period.trim() ? `<span class="per">/ ${escape(plan.period.trim())}</span>` : '';
  lines.push(`        <div class="price">£${plan.amount}${period}</div>`);
  if (perClass(plan)) lines.push(perClassHtml(plan));
  lines.push('        </div>', '        <div class="wc-detail">');
  if (plan.points.length) {
    lines.push('        <ul>');
    for (const point of plan.points) lines.push(`          <li>${escape(point.trim())}</li>`);
    lines.push('        </ul>');
  }
  lines.push(`        <a class="way-cta" href="${escape(plan.booking_url.trim())}" target="_blank" rel="noopener">${escape(plan.button.trim())} <span class="arrow">&rarr;</span></a>`);
  lines.push('        </div>', '      </article>');
  return lines.join('\n');
}

// Homepage card: the same options and wording, linking to the pricing page.
// The homepage's intro pass card is the highlighted one, so no ribbon here.
function homeCard(plan) {
  const lines = [`      <div class="way-card" data-plan="${escape(plan.id)}">`, '        <div class="wc-main">', `        <h3>${escape(plan.name.trim())}</h3>`];
  if (plan.kicker.trim()) lines.push(`        <div class="kicker">${escape(plan.kicker.trim())}</div>`);
  const period = plan.period.trim() ? `<span class="per"> /${escape(plan.period.trim())}</span>` : '';
  lines.push(`        <div class="price">£${plan.amount}${period}</div>`);
  if (perClass(plan)) lines.push(perClassHtml(plan));
  lines.push('        </div>', '        <div class="wc-detail">');
  if (plan.points.length) {
    lines.push('        <ul>');
    for (const point of plan.points) lines.push(`          <li>${escape(point.trim())}</li>`);
    lines.push('        </ul>');
  }
  lines.push('        <a class="way-cta" href="membership.html">See membership →</a>', '        </div>', '      </div>');
  return lines.join('\n');
}

// Shown cards for one row, without the intro pass (its card is hand-written).
function renderCards(plans, group) {
  return shownIn(plans, group).map(pageCard).join('\n');
}
function renderHomeCards(plans, group) {
  return shownIn(plans, group).map(homeCard).join('\n\n');
}

// Title of the first row: "Intro pass" while the intro pass is alone in it,
// "Getting started" once another option (a drop-in, say) sits beside it.
function startHeading(plans) {
  return shownIn(plans, 'start').length ? 'Getting started' : 'Intro pass';
}

// Every row after the Intro pass row, each with its title. Empty rows are left out.
function renderRows(plans, page) {
  const card = page === 'home' ? homeCard : pageCard;
  return GROUPS.filter((group) => group.id !== 'start').map((group) => {
    const cards = shownIn(plans, group.id);
    if (!cards.length) return '';
    return `    <div class="price-row" data-group="${group.id}">\n` +
      `      <p class="price-row-eyebrow">${group.eyebrow}</p>\n` +
      `      <h2 class="price-row-head">${group.label}</h2>\n` +
      '      <div class="ways-grid">\n' + cards.map(card).join('\n') + '\n      </div>\n    </div>';
  }).filter(Boolean).join('\n');
}

// Purchase values for the thank-you page, keyed by Momence product number.
// Hidden plans stay in the map so a checkout already in progress still counts.
function renderValueMap(plans) {
  return plans.map((plan) => `      '${plan.product_id}': ${plan.amount}, // ${plan.name.replace(/[^\w £&().,-]/g, '')}`).join('\n');
}

module.exports = {SCHEMA_VERSION, CORE, LIMITS, CUSTOM_ID, GROUPS, groupOf, perClass, validate, planError, renderCards, renderHomeCards, renderRows, renderValueMap, startHeading};
