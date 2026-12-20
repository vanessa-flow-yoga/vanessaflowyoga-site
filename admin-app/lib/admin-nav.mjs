// Admin navigation: the grouped menu, which editors belong to the same website
// page, each screen's web address (#/...), and unsaved-change tracking.
// Kept apart from src/admin-app.js so it can be unit tested.

// The menu, grouped by what Vanessa is doing. Each entry opens one editor;
// `tabs` lists other editors for the same website page.
export const NAV = [
  {group: 'Everyday updates', items: [
    {id: 'popup', label: 'Website popup', blurb: 'Switch your announcement on or off and change its message.'},
    {id: 'latest', label: 'Homepage cards', blurb: 'The five "The latest" cards on the homepage.'},
    {id: 'timetable', label: 'Weekly timetable', blurb: 'The class grid on the homepage, classes and intro pass pages.'},
    {id: 'posts', label: 'Blog posts', blurb: 'Write a new article or update one.'},
  ]},
  {group: 'Website pages', items: [
    {id: 'home-copy', label: 'Homepage', blurb: 'Headline, welcome and principles wording.'},
    {id: 'classes-copy', label: 'Classes page', blurb: 'Class descriptions, hot yoga and pregnancy yoga wording.'},
    {id: 'prices', label: 'Pricing page', blurb: 'Membership options, prices and the page wording.', tabs: ['prices', 'membership-copy']},
    {id: 'retreats', label: 'Retreats', blurb: 'Retreat pages and the general retreats teaser.', tabs: ['retreats', 'retreats-general']},
  ]},
  {group: 'Policies', items: [
    {id: 'terms', label: 'Terms and conditions', blurb: 'Edit sections and the updated date.'},
    {id: 'cancellation', label: 'Cancellation policy', blurb: 'Notice periods and freeze rules.'},
    {id: 'retreat-terms', label: 'Retreat terms', blurb: 'Deposits, payments and cancellations for retreats.'},
    {id: 'privacy', label: 'Privacy policy', blurb: 'How you collect, use and protect personal data.'},
    {id: 'cookies', label: 'Cookie policy', blurb: 'The general cookie wording. The cookie list is set by the website.'},
  ]},
  {group: 'Tools', items: [
    {id: 'media', label: 'Photo library', blurb: 'Add photos and see where each one is used.'},
    {id: 'marketing', label: 'Website stats', blurb: 'Visits, where people come from and what they book.'},
    {id: 'health', label: 'Site health', blurb: 'What is working and what needs attention.'},
  ]},
]

// Short tab names for editors that share a website page.
export const TAB_LABELS = {
  'prices': 'Membership options and prices',
  'membership-copy': 'Page wording',
  'retreats': 'Retreat pages',
  'retreats-general': 'General teaser page',
}

// Other editors that change the same website page, shown as links.
export const ALSO_ON = {
  'home-copy': {text: 'Other parts of the homepage are edited in', ids: ['latest', 'prices', 'timetable']},
  'classes-copy': {text: 'The class grid on this page is edited in', ids: ['timetable']},
  'latest': {text: 'The rest of the homepage wording is edited in', ids: ['home-copy']},
  'timetable': {text: 'This grid shows on the homepage, the classes page and the intro pass page. Their wording is edited in', ids: ['home-copy', 'classes-copy']},
}

// Page wording fields in the order they appear on each page, under that
// part of the page. `link` opens that part of the live page.
export const COPY_SECTIONS = {
  'home-copy': [
    {title: 'Top of the page', where: 'The big headline and the line under it.', link: '/', keys: ['hero_line', 'hero_accent', 'hero_lead']},
    {title: 'Timetable', where: '"Find the class that…", above the class grid.', link: '/#timetable', keys: ['timetable_intro']},
    {title: 'Start your practice', where: 'Above the intro pass and membership cards.', link: '/#membership', keys: ['ways_intro']},
    {title: 'Welcome', where: '"Yoga without the…", the two welcome paragraphs.', link: '/', keys: ['welcome_one', 'welcome_two']},
    {title: 'Our core principles', where: 'The introduction and the four principle cards.', link: '/', keys: ['principles_intro', 'principle_welcoming', 'principle_dedicated', 'principle_passion', 'principle_integrity']},
  ],
  'classes-copy': [
    {title: 'Timetable', where: 'Above the class grid.', link: '/classes#timetable', keys: ['timetable_intro']},
    {title: 'Something for every day', where: 'Above the class category cards.', link: '/classes', keys: ['categories_intro']},
    {title: 'Reviews', where: '"See what people are saying."', link: '/classes', keys: ['reviews_intro']},
    {title: 'Infrared heated yoga', where: 'The hot yoga section.', link: '/classes#hot-yoga', keys: ['heat_one', 'heat_two', 'heat_three']},
    {title: 'Pregnancy yoga', where: '"Yoga that moves with you."', link: '/classes#pregnancy-yoga', keys: ['pregnancy_one', 'pregnancy_two', 'pregnancy_three']},
  ],
  'membership-copy': [
    {title: 'Top of the page', where: 'The introduction and the newcomer line by the intro pass.', link: '/membership', keys: ['hero_intro', 'newcomer_intro']},
    {title: 'More than just a yoga class', where: 'The benefits introduction and its six cards.', link: '/membership', keys: ['benefits_intro', 'benefit_mood', 'benefit_temperature', 'benefit_welcome', 'benefit_community', 'benefit_teachers', 'benefit_home']},
    {title: 'Help choosing', where: '"We\'re happy to help", near the bottom.', link: '/membership', keys: ['help_intro']},
  ],
}

export function navItems() {return NAV.flatMap((group) => group.items)}

// The menu entry that owns an editor (a tab's page entry, or itself).
export function navFor(id) {
  return navItems().find((item) => item.id === id || item.tabs?.includes(id)) || null
}

export function tabsFor(id) {return navFor(id)?.tabs || null}

// Web addresses inside the admin: #/ for the overview, #/<editor>, and
// #/<editor>/<file> or #/<editor>/new for a blog post or retreat.
const ENTRY = /^(?:post\/[a-z0-9-]+\.md|content\/retreats\/[a-z0-9-]+\.json)$/
export function parseRoute(hash, knownIds) {
  const raw = String(hash || '').replace(/^#\/?/, '')
  if (!raw) return {id: 'home'}
  const at = raw.indexOf('/')
  const id = decodeURIComponent(at < 0 ? raw : raw.slice(0, at))
  if (!knownIds.includes(id)) return {id: 'home'}
  if (at < 0) return {id}
  const rest = decodeURIComponent(raw.slice(at + 1))
  if (rest === 'new') return {id, entry: 'new'}
  if ((id === 'posts' && rest.startsWith('post/') || id === 'retreats' && rest.startsWith('content/retreats/')) && ENTRY.test(rest)) return {id, entry: rest}
  return {id}
}
export function routeFor(id, entry) {
  if (!id || id === 'home') return '#/'
  return '#/' + id + (entry ? '/' + entry : '')
}

// Unsaved changes: compare the editor's content with a snapshot taken when
// it was opened or last published.
export function draftKey(data, body = '') {return JSON.stringify({data: data ?? null, body: body ?? ''})}
