import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import retreatPage from '../../shared/retreat-page.cjs'
import {validateContent} from '../netlify/functions/admin-validation.mjs'

const sample = JSON.parse(fs.readFileSync(new URL('./fixtures/retreats/somewhere-slower-mallorca.json', import.meta.url), 'utf8'))
const copy = () => structuredClone(sample)

test('a blank retreat is a valid hidden draft once it has a name', () => {
  const draft = retreatPage.blank()
  assert.match(retreatPage.validate(draft), /retreat name/)
  draft.title = 'Autumn escape'
  assert.equal(retreatPage.validate(draft), null)
  draft.show_on_retreats_page = true
  assert.match(retreatPage.validate(draft), /page title/)
})

test('the sample retreat validates and old 1.0 files are refused', () => {
  assert.equal(retreatPage.validate(sample), null)
  assert.match(retreatPage.validate({...copy(), schema_version: '1.0'}), /old format/)
})

test('limits, photos and prices are enforced', () => {
  let d = copy(); d.hero.heading = 'x'.repeat(61); assert.match(retreatPage.validate(d), /under 60/)
  d = copy(); d.hero.image = 'https://example.com/a.jpg'; assert.match(retreatPage.validate(d), /uploaded to this website/)
  d = copy(); d.rooms.items[0].price = 9.5; assert.match(retreatPage.validate(d), /whole-pound/)
  d = copy(); d.photos = Array(9).fill({image: '/images/a.jpg', alt: ''}); assert.match(retreatPage.validate(d), /no more than 8/)
  d = copy(); d.hero.video = 'javascript:alert(1)'; assert.match(retreatPage.validate(d), /MP4/)
})

test('only a shown, not fully booked retreat goes live, first by file name', () => {
  const a = copy(), b = copy()
  assert.equal(retreatPage.pickLive([{slug: 'b', data: b}, {slug: 'a', data: a}]).slug, 'a')
  a.fully_booked = true
  assert.equal(retreatPage.pickLive([{slug: 'b', data: b}, {slug: 'a', data: a}]).slug, 'b')
  b.show_on_retreats_page = false
  assert.equal(retreatPage.pickLive([{slug: 'b', data: b}, {slug: 'a', data: a}]), null)
})

test('render escapes text, colours starred words and builds the Netlify form', () => {
  const d = copy()
  d.hero.intro = '<script>alert(1)</script>'
  d.faqs[0].answer = 'Fish & chips "here"'
  const view = retreatPage.render(d, {thankYouPath: retreatPage.thankYouPath('somewhere')})
  assert.ok(!view.main.includes('<script>'))
  assert.ok(view.main.includes('&lt;script&gt;'))
  assert.ok(view.main.includes('Fish &amp; chips &quot;here&quot;'))
  assert.ok(view.main.replace(/<span class="rt-w" style="--wi:\d+"><span>([^<]*)<\/span><\/span>/g, '$1').includes('Somewhere <span class="rt-accent">slower.</span>'))
  assert.match(view.main, /<form[^>]+name="retreat-enquiry"[^>]+data-netlify="true"[^>]+action="\/retreats\/somewhere\/thank-you\.html\?f=retreat-enquiry"/)
  assert.ok(view.main.includes('<input type="hidden" name="form-name" value="retreat-enquiry">'))
  assert.ok(view.main.includes('<option>Double for two</option>'))
  assert.ok(!view.main.includes('<option>Private room</option>'), 'full rooms are not offered')
  assert.ok(!view.main.includes('rt-urgency'))
  assert.equal(view.title, "Somewhere slower · Cala d'Or, Mallorca yoga retreat · Vanessa Flow Yoga")
})

test('empty sections are hidden and the banner follows its tick box', () => {
  const d = copy()
  d.reviews = []; d.photos = []; d.included.yes = []; d.rooms.items = []; d.rooms.deposit = ''
  d.last_few_places = true
  const view = retreatPage.render(d)
  for (const cls of ['rt-reviews', 'rt-gallery', 'rt-inc-sec', 'rt-rooms']) assert.ok(!view.main.includes(`class="${cls}`), cls)
  assert.ok(view.main.includes('rt-urgency'))
  assert.equal(view.bodyClass, ' rt-page rt-few')
  assert.ok(!view.main.includes('name="room"'), 'no room choice without rooms')
})

test('the thank-you page carries no hidden form copy', () => {
  for (const data of [null, sample]) assert.doesNotMatch(retreatPage.renderThankYou(data), /data-netlify/)
  assert.ok(retreatPage.renderThankYou(sample).includes('£300 deposit'))
})

test('each retreat has a permanent address and thank-you page under /retreats', () => {
  assert.equal(retreatPage.pagePath('siesta-soul-retreat'), '/retreats/siesta-soul-retreat')
  assert.equal(retreatPage.thankYouPath('siesta-soul-retreat'), '/retreats/siesta-soul-retreat/thank-you')
  assert.match(retreatPage.render(copy(), {thankYouPath: retreatPage.thankYouPath('x')}).main, /action="\/retreats\/x\/thank-you\.html\?f=retreat-enquiry"/)
})

test('the general page card links each live retreat and says nothing when none is live', () => {
  assert.equal(retreatPage.renderNextCard([]), '')
  const one = retreatPage.renderNextCard([{slug: 'x', data: copy()}])
  assert.match(one, /<a class="r-next-card" href="\/retreats\/x">/)
  assert.match(one, /Next retreat/)
  assert.match(retreatPage.renderNextCard([{slug: 'x', data: copy()}, {slug: 'y', data: copy()}]), /Coming up[\s\S]*href="\/retreats\/y"/)
})

test('the thank-you page says nothing is booked, plays the retreat clip and links back', () => {
  const data = copy()
  data.thank_you.video = '/videos/retreats/clip.mp4'
  data.day.timeline = [1, 2, 3, 4, 5].map((n) => ({time: `${n}:00`, activity: `Thing ${n}`, image: `/images/retreats/t${n}.webp`, image_alt: `Day ${n}`}))
  assert.equal(retreatPage.validate(data), null)
  const html = retreatPage.renderThankYou(data, {back: '/retreat-preview/somewhere'})
  assert.match(html, /Nothing is booked/)
  assert.doesNotMatch(html, /saved your spot|spot is saved/i)
  assert.match(html, /<source data-src="\/videos\/retreats\/clip\.mp4"/)
  assert.match(html, /rt-ty-stamp[\s\S]*REQUEST SENT/)
  // Up to four photos from the day, as polaroids.
  assert.equal((html.match(/<figure class="rt-pol">/g) || []).length, 4)
  assert.match(html, /href="\/retreat-preview\/somewhere">Back to the retreat/)
  // Without its own clip it uses the hero video, then the hero photo.
  data.thank_you.video = ''
  data.hero.video = ''
  assert.doesNotMatch(retreatPage.renderThankYou(data), /<video/)
  data.thank_you.video = 'clip.mov'
  assert.match(retreatPage.validate(data), /thank-you page/)
  // The form can post to another thank-you page (the review copy's own).
  assert.match(retreatPage.render(copy(), {thankYouPath: '/retreat-preview/x-thank-you'}).main, /action="\/retreat-preview\/x-thank-you\.html\?f=retreat-enquiry"/)
})

test('timeline and list lines are trimmed and blank lines dropped', () => {
  assert.deepEqual(retreatPage.lines(' one \n\n two\n'), ['one', 'two'])
})

test('admin saves of retreat files use the shared validation', () => {
  assert.equal(validateContent('content/retreats/somewhere-slower-mallorca.json', JSON.stringify(sample)), null)
  assert.match(validateContent('content/retreats/x.json', JSON.stringify({...copy(), title: ''})), /retreat name/)
  assert.match(validateContent('content/retreats/x.json', JSON.stringify({schema_version: '1.0', title: 'Old'})), /old format/)
})

test('the admin preview turns the retreat layout into this retreat, with the form disabled', () => {
  const shell = '<html><head><meta charset="utf-8"><title>Thank you</title></head><body class="nav-solid theme-purple retreat-page"><nav>menu</nav><main id="main" class="rt rt-ty"><form name="retreat-enquiry"></form></main><footer>foot</footer></body></html>'
  const data = copy()
  data.hero.image = '/images/library/new-photo.webp'
  const html = retreatPage.previewPage(shell, data, {
    base: 'https://admin.example/', known: new Set(['/images/staff/vanessa.jpg']),
    mediaUrl: (p) => '/media?file=' + encodeURIComponent(p.slice(1)),
  })
  assert.match(html, /<head><base href="https:\/\/admin.example\/">/)
  assert.match(html, /<title>Preview · /)
  assert.match(html, /<nav>menu<\/nav>/)
  assert.match(html, /<footer>foot<\/footer>/)
  assert.ok(html.includes(retreatPage.render(data).main.slice(0, 40)))
  assert.doesNotMatch(html, /rt-ty/)
  assert.match(html, /(?:src|poster)="\/media\?file=images%2Flibrary%2Fnew-photo.webp"/)
  assert.match(html, /src="\/images\/staff\/vanessa.jpg"/)
  assert.match(html, /addEventListener\('submit'/)
  assert.match(html, /<body class="nav-solid theme-purple retreat-page rt-page/)
  assert.throws(() => retreatPage.previewPage('<html><body></body></html>', data), /retreat page layout/)
})

test('schema 2.1: stars colour story headings and highlight words in text; 2.0 still reads', () => {
  const data = copy()
  data.schema_version = '2.0'
  assert.equal(retreatPage.validate(data), null)
  assert.ok(retreatPage.readable(data))
  data.stories[0].heading = 'A villa that is *ours for the week*'
  data.invitation.text = 'Well *away from the hustle and bustle*.\n\nSecond paragraph.'
  data.host.text = 'Hosted with *care*.'
  data.facts.price_from = 'From £1,450pp'
  const main = retreatPage.render(data).main
  const storyHeading = main.match(/<h3 class="rt-split">([\s\S]*?)<\/h3>/)[1]
  assert.equal(storyHeading.replace(/<span class="rt-w" style="--wi:\d+"><span>([^<]*)<\/span><\/span>/g, '$1'), 'A villa that is <span class="rt-accent">ours for the week</span>')
  assert.match(main, /<p>Well <strong class="rt-mark">away from the hustle and bustle<\/strong>.<\/p><p>Second paragraph.<\/p>/)
  assert.match(main, /Hosted with <strong class="rt-mark">care<\/strong>/)
  assert.doesNotMatch(main, /\*/)
  assert.doesNotMatch(main, /From From/)
  assert.match(main, /<b>£1,450pp<\/b>/)
  assert.equal(retreatPage.blank().schema_version, '2.2')
})

test('the enquiry form appears under the invitation and at the end, as one Netlify form', () => {
  const main = retreatPage.render(copy()).main
  assert.equal((main.match(/<form class="rt-final-card rt-enquiry" name="retreat-enquiry"/g) || []).length, 2)
  assert.ok(main.indexOf('id="book-top"') > main.indexOf('class="rt-intro"'))
  assert.ok(main.indexOf('id="book-top"') < main.indexOf('class="rt-highlights"'))
  assert.ok(main.trim().indexOf('id="book"') > main.indexOf('class="rt-faq"'))
  const hero = main.slice(0, main.indexOf('class="rt-intro"'))
  assert.match(hero, /href="#book-top"/)
  assert.doesNotMatch(hero, /href="#book"/)
  assert.match(main, /name="party" value="Just me" checked/)
})

test('a retreat can carry its own colours; bad colours are refused', () => {
  const data = copy()
  assert.doesNotMatch(retreatPage.render(data).main, /<main id="main" class="rt" style=/)
  data.palette = {accent: '#B8322A', highlight: '', dark: '#3a2622', deep: '#3a2622'}
  assert.equal(retreatPage.validate(data), null)
  const main = retreatPage.render(data).main
  assert.match(main, /<main id="main" class="rt" style="--coral:#b8322a;--rt-ink-deep:#3a2622;--ink:#3a2622;--purple-deep:#3a2622;--purple:#3a2622">/)
  assert.match(retreatPage.renderThankYou(data), /<main id="main" class="rt rt-ty" style="--coral:#b8322a/)
  data.palette.pop = 'red'
  assert.match(retreatPage.validate(data), /colour for pop/)
  data.palette = 'paprika'
  assert.match(retreatPage.validate(data), /Check the colours/)
  assert.ok(retreatPage.whiteContrast('#3a2622') > 12)
})

test('headings split into words keep their text and coloured words', () => {
  const data = copy()
  data.hero.heading = 'Siesta & *Soul*'
  const h1 = retreatPage.render(data).main.match(/<h1 class="rt-split">([\s\S]*?)<\/h1>/)[1]
  assert.equal(h1.replace(/<[^>]+>/g, ''), 'Siesta &amp; Soul')
  assert.match(h1, /<span class="rt-accent"><span class="rt-w" style="--wi:2"><span>Soul<\/span><\/span><\/span>/)
})

test('optional 2.1 photos: highlight cards, polaroids, backgrounds, a second host and both forms', () => {
  const data = copy()
  const before = retreatPage.render(data).main
  assert.doesNotMatch(before, /rt-hl-pics|rt-photo-bg|rt-host-pics rt-n2/)
  data.highlights.cards[0].image = '/images/library/a.webp'
  data.day.timeline[0].image = '/images/library/b.webp'
  data.included.image = '/images/library/c.webp'
  data.host.image2 = '/images/staff/Cara.jpg'
  data.travel_photo = {image: '/images/library/d.webp', image_alt: 'Hills'}
  data.enquiry.image = '/images/library/e.webp'
  assert.equal(retreatPage.validate(data), null)
  const main = retreatPage.render(data).main
  assert.match(main, /rt-hl-grid rt-n\d rt-hl-pics/)
  assert.match(main, /<figure class="rt-pol"><img src="\/images\/library\/b.webp"/)
  assert.match(main, /<figure class="rt-pol rt-pol-blank">/)
  assert.match(main, /<section class="rt-inc-sec rt-photo-bg" id="included"><div class="rt-bg"/)
  assert.match(main, /<section class="rt-travel-sec rt-photo-bg"><div class="rt-bg" data-par="0.18"><img[^>]+alt="Hills"/)
  assert.match(main, /rt-host-pics rt-n2/)
  // Each form has its own photo, each shown once.
  assert.equal(main.split('/images/library/e.webp').length, 2)
  assert.match(main, /id="book-top"[\s\S]*e\.webp[\s\S]*id="book"/)
  data.enquiry.image2 = '/images/library/f.webp'
  assert.match(retreatPage.render(data).main, /id="book"[\s\S]*f\.webp/)
  data.travel_photo = {image: 'https://elsewhere.example/x.jpg'}
  assert.match(retreatPage.validate(data), /getting-there background photo/)
  data.travel_photo = 'x'
  assert.match(retreatPage.validate(data), /getting-there photo/)
})

test('the small label shows the place after the dot in its own colour', () => {
  const data = copy()
  data.hero.eyebrow = 'Five-night retreat · Xaló, Spain'
  assert.match(retreatPage.render(data).main, /<span class="rt-eyebrow rt-tag"><span>Five-night retreat<\/span><i aria-hidden="true"><\/i><b>Xaló, Spain<\/b><\/span>/)
  data.hero.eyebrow = 'Spring retreat'
  assert.match(retreatPage.render(data).main, /<span class="rt-eyebrow rt-tag"><span>Spring retreat<\/span><\/span>/)
})

test('the gallery moves as columns by default, or as a drifting row; other styles are refused', () => {
  const data = copy()
  data.photos = [1, 2, 3, 4].map((n) => ({image: `/images/retreats/p${n}.webp`, alt: `Photo ${n}`}))
  delete data.gallery_style
  assert.equal(retreatPage.validate(data), null)
  let main = retreatPage.render(data).main
  // Up to five photos: two columns, dealt in turn, the first photo starting the first column.
  assert.match(main, /rt-gal-cols"><div class="rt-cols rt-c2"><div class="rt-col" data-col="1"><div class="rt-gal-tile rt-frame"><img src="\/images\/retreats\/p1\.webp" alt="Photo 1"/)
  assert.equal((main.match(/class="rt-gal-tile/g) || []).length, 4)
  // Six or more: three columns, the first photo starting the middle one, two photos each.
  const six = structuredClone(data)
  six.photos = [1, 2, 3, 4, 5, 6].map((n) => ({image: `/images/retreats/p${n}.webp`, alt: `Photo ${n}`}))
  const wide = retreatPage.render(six).main
  assert.match(wide, /rt-cols rt-c3 rt-cols-wide"><div class="rt-col" data-col="1"><div[^>]*><img src="\/images\/retreats\/p2\.webp"/)
  // ...plus a two-column copy for phones, starting with the first photo.
  assert.match(wide, /rt-cols rt-c2 rt-cols-narrow"><div class="rt-col" data-col="1"><div[^>]*><img src="\/images\/retreats\/p1\.webp"/)
  assert.equal((wide.match(/class="rt-gal-tile/g) || []).length, 12)
  assert.match(wide, /<div class="rt-col" data-col="-1"><div[^>]*><img src="\/images\/retreats\/p1\.webp"[^>]*><\/div><div[^>]*><img src="\/images\/retreats\/p4\.webp"[^>]*><\/div><\/div>/)
  data.gallery_style = 'drift'
  assert.equal(retreatPage.validate(data), null)
  main = retreatPage.render(data).main
  assert.match(main, /rt-gal-drift/)
  // Repeated to loop; only the first set is read out.
  assert.equal((main.match(/class="rt-gal-tile/g) || []).length, 12)
  assert.equal((main.match(/aria-hidden="true"><img[^>]*alt=""/g) || []).length, 8)
  data.gallery_style = 'sideways'
  assert.match(retreatPage.validate(data), /columns or drift/)
})

test('the standard wording is editable and falls back when left empty', () => {
  const data = copy()
  delete data.wording
  const before = retreatPage.render(data).main
  // Headings are split into word spans for the rise-in animation; join them back up.
  const words = (html) => html.replace(/<span class="rt-w"[^>]*><span>([^<]*)<\/span><\/span>/g, '$1')
  // A file without wording renders the standard text, and the booking steps never promise a hold.
  assert.match(words(before), /One price\. <span class="rt-accent">No surprises\.<\/span>/)
  assert.match(before, /It's a yes from me/)
  assert.doesNotMatch(before, /hold your room/)
  assert.match(before, /<a href="\/contact">message Vanessa directly<\/a>/)
  data.wording = {included_heading: 'All in. *Nothing hidden.*', form_button: 'Send it', button: 'Ask about a place', faq_label: '', faq_contact: 'Still wondering? *Ask us.*', ty_mean_heading: 'Come to a *class.*'}
  assert.equal(retreatPage.validate(data), null)
  const after = retreatPage.render(data).main
  assert.match(words(after), /All in\. <span class="rt-accent">Nothing hidden\.<\/span>/)
  assert.match(after, /Send it/)
  assert.match(after, /Ask about a place/)
  assert.match(after, /<span class="rt-eyebrow">Questions<\/span>/)
  assert.match(after, /Still wondering\? <a href="\/contact">Ask us\.<\/a>/)
  assert.doesNotMatch(after, /No surprises|It's a yes from me/)
  assert.match(words(retreatPage.renderThankYou(data)), /Come to a <span class="rt-accent">class\.<\/span>/)
  data.wording.form_button = 'x'.repeat(40)
  assert.match(retreatPage.validate(data), /under 30 characters/)
  data.wording = []
  assert.match(retreatPage.validate(data), /wording/)
  // New retreats start with every piece of standard wording filled in.
  assert.deepEqual(Object.keys(retreatPage.blank().wording), Object.keys(retreatPage.WORDING))
})


test('urgency banners: own top wording, room bands, sold out by default, readable text', () => {
  const d = copy()
  d.last_few_places = true
  d.wording = {...(d.wording || {}), urgency_text: 'Only 4 rooms left for 2027'}
  d.rooms.items[0].banner = true
  d.rooms.items[0].banner_text = 'Only 2 left'
  if (d.rooms.items[1]) d.rooms.items[1].full = true
  assert.equal(retreatPage.validate(d), null)
  const html = retreatPage.render(d).main
  assert.match(html, /<div class="rt-urgency[^"]*" role="status">.*<b>Only 4 rooms left for 2027<\/b>/)
  assert.match(html, /<span class="rt-room-flag[^"]*"><span>Only 2 left<\/span><\/span>/)
  if (d.rooms.items[1]) assert.match(html, /<span class="rt-room-flag[^"]*rt-room-flag--gone[^"]*"><span>Sold out<\/span><\/span>/)
  // A ticked banner needs words unless the room is full; older files without the fields stay valid.
  d.rooms.items[0].banner_text = ''
  assert.match(retreatPage.validate(d), /banner wording for room 1/)
  const old = copy(); for (const room of old.rooms.items) {delete room.banner; delete room.banner_text}
  assert.equal(retreatPage.validate(old), null)
  // Banners use the Accent colour: white words on a deep accent, dark words on a pale one.
  const deep = copy(); deep.last_few_places = true; deep.palette = {...(deep.palette || {}), accent: '#b8322a', dark: '#3a2622'}
  assert.match(retreatPage.render(deep).main, /rt-urgency rt-on-pop-light/)
  const pale = copy(); pale.last_few_places = true; pale.palette = {...(pale.palette || {}), accent: '#fad732'}
  assert.match(retreatPage.render(pale).main, /rt-urgency rt-on-pop-dark/)
})

test('room prices and the starting price are optional', () => {
  const d = copy()
  d.show_on_retreats_page = true
  d.facts.price_from = ''
  for (const room of d.rooms.items) room.price = 0
  delete d.rooms.items[0].price
  assert.equal(retreatPage.validate(d), null)
  const html = retreatPage.render(d).main
  assert.doesNotMatch(html, /rt-price/)
  assert.doesNotMatch(html, /From £/)
  d.rooms.items[0].price = 1600
  assert.match(retreatPage.render(d).main, /<div class="rt-price">£1,600<small>per person<\/small><\/div>/)
  d.rooms.items[0].price = 12.5
  assert.match(retreatPage.validate(d), /whole-pound price for room 1/)
})
