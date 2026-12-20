const checkout = require('../shared/checkout.cjs');
// Post-build rendering for editor-managed content in the existing HTML pages.
// Source pages retain readable fallback markup; only _site/ is rewritten.
const fs = require('node:fs');
const {renderTeaser} = require('../shared/retreat-teaser.cjs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, '_site');
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const londonDate = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
};
const replaceRegion = (html, start, end, replacement, file) => {
  const a = html.indexOf(start);
  const b = html.indexOf(end);
  if (a < 0 || b < 0 || b <= a || html.indexOf(start, a + 1) >= 0 || html.indexOf(end, b + 1) >= 0) {
    throw new Error(`Missing or duplicate ${start} / ${end} in ${file}`);
  }
  return html.slice(0, a + start.length) + '\n' + replacement + '\n' + html.slice(b);
};

// Timetable and latest cards: validation and markup live in shared/timetable.cjs
// and shared/latest.cjs, so the admin preview renders exactly the same.
const timetableRules = require('../shared/timetable.cjs');
const latestRules = require('../shared/latest.cjs');
const timetable = read('content/timetable.json');
const timetableError = timetableRules.validate(timetable);
if (timetableError) throw new Error(timetableError);
const timetableHtml = timetableRules.render(timetable);

const latest = read('content/latest.json');
const blog = JSON.parse(fs.readFileSync(path.join(out, 'content/latest-posts.json'), 'utf8'));
const {validImage} = latestRules;
const latestError = latestRules.validate(latest) ||
  (blog.schema_version !== '1.0' || !Array.isArray(blog.posts) ? 'Blog list for the latest cards is invalid' : '');
if (latestError) throw new Error(latestError);
const today = londonDate();
const latestHtml = latestRules.render(latestRules.displayed(latest.tiles, blog.posts, today, console.log));

for (const file of ['index.html', 'classes.html', 'intro-pass.html']) {
  const target = path.join(out, file);
  let html = fs.readFileSync(target, 'utf8');
  html = replaceRegion(html, '<!-- TIMETABLE_START -->', '<!-- TIMETABLE_END -->', timetableHtml, file);
  if (file === 'index.html') {
    html = replaceRegion(html, '<!-- LATEST_START -->', '<!-- LATEST_END -->', latestHtml, file);
  }
  fs.writeFileSync(target, html);
}

// Membership prices are referenced across navigation, landing pages, SEO copy,
// checkout links and the thank-you conversion map. Schema, validation and card
// rendering live in shared/prices.cjs (content/prices.json, schema 2.0).
// Both pages show the options in rows (Intro pass, Class passes,
// Memberships). The intro pass card is hand-written in the first row;
// its per-class line is recalculated here.
// The core plans' figures are still quoted in hand-written pages, so those
// are swapped from the amounts the pages were written with. Pricing page cards
// and homepage cards after the intro pass are rebuilt from the file, after
// that swap, so a new option priced the same as an old figure is never
// rewritten.
const prices = require('../shared/prices.cjs');
const priceContent = read('content/prices.json');
const priceError = prices.validate(priceContent);
if (priceError) throw new Error(`Invalid content/prices.json: ${priceError}`);
const originalPlans = [
  { id: 'intro', product: '907474', amount: 35, url: 'https://momence.com/Vanessa-Flow-Yoga/membership/3-Week-Intro-Pass%3A-21-Days-for-%C2%A335!/907474' },
  { id: 'limited', product: '443979', amount: 52, url: 'https://momence.com/Vanessa-Flow-Yoga/membership/LIMITED-V-Flow-Membership%3A-%C2%A352pm/443979' },
  { id: 'unlimited', product: '27005', amount: 72, url: 'https://momence.com/Vanessa-Flow-Yoga/membership/UNLIMITED-V-Flow-Membership%3A-%C2%A372pm/27005' },
  { id: 'annual', product: '36635', amount: 780, url: 'https://momence.com/Vanessa-Flow-Yoga/membership/Annual-V-Flow-Membership%3A-%C2%A3780/36635' },
  { id: 'ten-pack', product: '24050', amount: 150, url: 'https://momence.com/Vanessa-Flow-Yoga/membership/10-Class-Pass%3A-%C2%A3150/24050' },
];
const corePlans = originalPlans.map((original) => {
  const plan = priceContent.plans.find((item) => item.id === original.id);
  return { ...plan, baseAmount: original.amount, baseProduct: original.product, baseUrl: original.url };
});
const introPlan = corePlans[0];
function replaceVisiblePrices(value) {
  const amounts = new Map(corePlans.map((plan) => [String(plan.baseAmount), plan.amount]));
  return value.replace(/(£|&pound;)(35|52|72|780|150)(?!\d)/g,
    (_match, pound, amount) => pound + amounts.get(amount));
}
function replaceBookingLinks(value) {
  for (const plan of corePlans) value = value.replaceAll(plan.baseUrl, escape(plan.booking_url.trim()));
  return value;
}
for (const file of fs.readdirSync(out).filter((name) => name.endsWith('.html'))) {
  const target = path.join(out, file);
  let html = fs.readFileSync(target, 'utf8');
  html = replaceVisiblePrices(html);
  html = replaceBookingLinks(html);
  html = html.replace(/(<div class="per-class" data-per-class="intro">)[^<]*(<\/div>)/g,
    (_match, open, close) => open + escape(prices.perClass(introPlan)) + close);
  html = html.replace(/(<h2 class="price-row-head" data-start-head>)[^<]*(<\/h2>)/g,
    (_match, open, close) => open + prices.startHeading(priceContent.plans) + close);
  if (file === 'index.html') {
    html = replaceRegion(html, '<!-- HOME_PLANS_START: Start here cards after the intro pass are rebuilt from content/prices.json -->',
      '<!-- HOME_PLANS_END -->', prices.renderHomeCards(priceContent.plans, 'start'), file);
    html = replaceRegion(html, '<!-- HOME_PLAN_ROWS_START: class pass and membership rows are rebuilt from content/prices.json -->',
      '<!-- HOME_PLAN_ROWS_END -->', prices.renderRows(priceContent.plans, 'home'), file);
  }
  if (file === 'membership.html') {
    html = replaceRegion(html, '<!-- PLANS_START: Start here cards after the intro pass are rebuilt from content/prices.json -->',
      '<!-- PLANS_END -->', prices.renderCards(priceContent.plans, 'start'), file);
    html = replaceRegion(html, '<!-- PLAN_ROWS_START: class pass and membership rows are rebuilt from content/prices.json -->',
      '<!-- PLAN_ROWS_END -->', prices.renderRows(priceContent.plans, 'page'), file);
  }
  if (file === 'intro-pass.html') {
    html = html.replace(/("price"\s*:\s*")35\.00("\s*,?)/, `$1${introPlan.amount.toFixed(2)}$2`);
  }
  if (file === 'thankyou.html') {
    html = replaceRegion(html, '// PLAN_VALUES_START: rebuilt from content/prices.json at build time',
      '// PLAN_VALUES_END', prices.renderValueMap(priceContent.plans), file);
  }
  fs.writeFileSync(target, html);
}
for (const file of fs.readdirSync(path.join(out, 'post')).filter((name) => name.endsWith('.html'))) {
  const target = path.join(out, 'post', file);
  let html = fs.readFileSync(target, 'utf8');
  html = html.replace(/(<a class="nav-cta"[^>]*>Intro Pass · )£35/, `$1£${introPlan.amount}`)
    .replace(/(<span class="cta-stamp"[^>]*>)&pound;35/, `$1&pound;${introPlan.amount}`);
  fs.writeFileSync(target, html);
}
const latestTarget = path.join(out, 'content', 'latest.json');
const latestOutput = fs.readFileSync(latestTarget, 'utf8');
fs.writeFileSync(latestTarget, replaceVisiblePrices(latestOutput));

// The blog editor already creates post pages. Rebuild the blog index and
// sitemap too, so a new post appears in the site without hand-editing HTML.
const categories = read('_data/blogCategories.json');
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const blogCards = blog.posts.map((post, index) => {
  const colour = categories[post.category];
  if (!colour || !validImage(post.image) || !/^\/post\/[a-z0-9-]+$/.test(post.href) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(post.published) ||
    !post.title || !post.description || !post.readTime) {
    throw new Error(`Invalid blog card: ${post.href}`);
  }
  const month = monthNames[Number(post.published.slice(5, 7)) - 1];
  if (!month) throw new Error(`Invalid blog date: ${post.href}`);
  const categorySlug = post.category.toLowerCase().replaceAll(' ', '-');
  const imageAttribute = index < 12
    ? `style="background-image:url('${post.image}')"`
    : `data-bg="${post.image}"`;
  return `      <a class="bpost" href="${post.href}" data-category="${categorySlug}">\n` +
    `        <div class="bimg" style="height:${[210, 250, 190, 230, 220, 240][index % 6]}px">` +
    `<span class="bimg-bg" ${imageAttribute}></span>` +
    `<span class="btag" style="background:${colour.bg};color:${colour.fg}">${escape(post.category)}</span></div>\n` +
    `        <div class="bbody"><div class="bmeta">${month} ${post.published.slice(0, 4)} &middot; ${escape(post.readTime)}</div>` +
    `<h3>${escape(post.title)}</h3><p class="bexc">${escape(post.description)}</p></div>\n      </a>`;
});
const blogTarget = path.join(out, 'blog.html');
let blogHtml = fs.readFileSync(blogTarget, 'utf8');
blogHtml = replaceRegion(blogHtml, '<!-- BLOG_GRID_START -->', '<!-- BLOG_GRID_END -->',
  '<div class="blog-masonry">\n' + blogCards.join('\n') + '\n    </div>', 'blog.html');
fs.writeFileSync(blogTarget, blogHtml);

const sitemapTarget = path.join(out, 'sitemap.xml');
let sitemap = fs.readFileSync(sitemapTarget, 'utf8');
sitemap = sitemap.replace(/  <url><loc>https:\/\/vanessaflowyoga\.co\.uk\/post\/[^<]+<\/loc>[^\n]*<\/url>\n/g, '');
const postUrls = blog.posts.map((post) =>
  `  <url><loc>https://vanessaflowyoga.co.uk${post.href}</loc><lastmod>${post.published}</lastmod><priority>0.5</priority></url>`
).join('\n');
sitemap = sitemap.replace('</urlset>', postUrls + '\n</urlset>');
fs.writeFileSync(sitemapTarget, sitemap);

// Leaf text fields keep the current page design intact. The CMS imposes the
// same limits, while this build check also catches edits made outside the CMS.
const copyLimits = {
  home: { hero_line: 24, hero_accent: 16, hero_lead: 130, timetable_intro: 130,
    welcome_one: 230, welcome_two: 230, principles_intro: 140,
    principle_welcoming: 130, principle_dedicated: 130, principle_passion: 130,
    principle_integrity: 130, ways_intro: 150 },
  classes: { timetable_intro: 130, categories_intro: 150, reviews_intro: 150,
    heat_one: 330, heat_two: 170, heat_three: 340,
    pregnancy_one: 220, pregnancy_two: 260, pregnancy_three: 200 },
  membership: { hero_intro: 160, newcomer_intro: 170, benefits_intro: 130,
    benefit_mood: 150, benefit_temperature: 150, benefit_welcome: 160,
    benefit_community: 170, benefit_teachers: 140, benefit_home: 160, help_intro: 170 },
  retreats: { eyebrow: 45, headline: 55, intro: 270, hero_alt: 130,
    interest_heading: 65, interest_description: 240 },
};
for (const [page, limits] of Object.entries(copyLimits)) {
  const data = read(page === 'retreats' ? 'content/retreats-general.json' : `content/page-copy/${page}.json`);
  if (data.schema_version !== '1.0') throw new Error(`Unknown ${page} wording format`);
  const file = page === 'home' ? 'index.html' : `${page}.html`;
  const target = path.join(out, file);
  let html = fs.readFileSync(target, 'utf8');
  const seen = new Set();
  const marker = /<([a-z][a-z0-9]*)\b([^>]*\bdata-(?:retreat-)?copy(?:-key)?="([a-z_]+)"[^>]*)>([^<]*)<\/\1>/g;
  html = html.replace(marker, (whole, tag, attributes, key) => {
    if (!(key in limits) || seen.has(key)) throw new Error(`Unexpected or repeated ${page} wording field: ${key}`);
    seen.add(key);
    const value = data[key];
    if (typeof value !== 'string' || !value.trim() || Array.from(value).length > limits[key]) {
      throw new Error(`${page}.${key} exceeds its ${limits[key]} character limit`);
    }
    const text = key === 'quote' ? `“${escape(value)}”` : escape(value);
    return `<${tag}${attributes}>${text}</${tag}>`;
  });
  const missing = Object.keys(limits).filter((key) => key !== 'hero_alt' && !seen.has(key));
  if (missing.length) throw new Error(`Missing ${page} wording fields: ${missing.join(', ')}`);
  if (page === 'retreats') {
    html = renderTeaser(html, data);
    if (!validImage(data.hero_image)) throw new Error('Invalid retreat hero image');
    html = html.replace(/(<img class="r-photo" src=")[^"]+(" alt=")[^"]+(" data-retreat-image>)/,
      `$1${escape(data.hero_image)}$2${escape(data.hero_alt)}$3`);
    // Share previews (Facebook, WhatsApp, iMessage) use the same hero photo.
    html = html.replace(/(<meta (?:property|name)="(?:og|twitter):image" content=")[^"]+(" data-retreat-share-image>)/g,
      `$1https://vanessaflowyoga.co.uk${escape(data.hero_image)}$2`);
  }
  fs.writeFileSync(target, html);
}
console.log('Rendered timetable, latest cards, blog index, sitemap, prices and page wording');

const legal = require('../shared/legal.cjs');
for (const page of ['terms','cancellation','retreat-terms','privacy','cookies']) {
  const target=path.join(out,page+'.html');
  const data=read('content/legal/'+page+'.json');
  fs.writeFileSync(target,replaceRegion(fs.readFileSync(target,'utf8'),'<!-- editor:legal:start -->','<!-- editor:legal:end -->',legal.render(data,page),page));
}

// Retreat pages. /retreats is always the general page. Every retreat is built
// at /retreats/<file name> with its thank-you page at /retreats/<file name>/thank-you.
// A retreat ticked "Make this the live retreats page" (and not fully booked) is
// added to the menu, the sitemap and Google, and gets a card on /retreats;
// the others are noindex and linked from nowhere, for review.
const retreatPage = require('../shared/retreat-page.cjs');
{
  const folder = path.join(root, process.env.VFY_RETREATS_DIR || 'content/retreats');
  const entries = fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.endsWith('.json')).flatMap((name) => {
    const data = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
    if (!retreatPage.readable(data)) { console.warn(`Skipping ${name}: retreat schema ${data.schema_version} is not one of ${retreatPage.READABLE.join(', ')}`); return []; }
    const error = retreatPage.validate(data);
    if (error) throw new Error(`Retreat ${name}: ${error}`);
    return [{slug: name.slice(0, -5), data}];
  }) : [];
  const lives = entries.filter((entry) => retreatPage.isLive(entry.data)).sort((a, b) => a.slug.localeCompare(b.slug));

  const teaserFile = path.join(out, 'retreats.html');
  const teaser = fs.readFileSync(teaserFile, 'utf8');
  // The retreat page reuses the teaser's head, nav and footer, minus its
  // own styles and scripts.
  const removeScript = (html, needle) => {
    const at = html.indexOf(needle);
    const start = html.lastIndexOf('<script', at);
    const end = html.indexOf('</script>', at);
    if (at < 0 || start < 0 || end < 0) throw new Error(`Retreat page: teaser script "${needle}" not found`);
    return html.slice(0, start) + html.slice(end + 9).replace(/^\n/, '');
  };
  let shell = teaser.replace(/<style>[\s\S]*?<\/style>/, '<link rel="stylesheet" href="/retreat-page.css">');
  if (shell === teaser) throw new Error('Retreat page: teaser styles not found');
  for (const needle of ["getElementById('retreat-video')", 'src="/retreat-content.js"', "getElementById('retreat-lead-script')"]) shell = removeScript(shell, needle);
  shell = shell.replace('<script src="/consent.js" defer></script>', '<script src="/retreat-page.js" defer></script>\n<script src="/consent.js" defer></script>');
  const page = (main, meta) => {
    let html = shell.replace(/<main id="main">[\s\S]*<\/main>/, () => main);
    html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${meta.title}</title>`)
      .replace(/(<meta name="description" content=")[^"]*"/, (_, a) => `${a}${meta.description}"`)
      .replace(/(<meta property="og:title" content=")[^"]*"/, (_, a) => `${a}${meta.title}"`)
      .replace(/(<meta property="og:description" content=")[^"]*"/, (_, a) => `${a}${meta.description}"`)
      .replace(/(<meta (?:property|name)="(?:og|twitter):image" content=")[^"]+(" data-retreat-share-image>)/g, (_, a, b) => `${a}https://vanessaflowyoga.co.uk${retreatPage.escape(meta.image)}${b}`)
      .replace('<body class="nav-solid theme-purple retreat-page">', `<body class="nav-solid theme-purple retreat-page${meta.bodyClass || ''}">`);
    if (meta.path) html = html.replace(/(<link rel="canonical" href=")[^"]+"/, (_, a) => `${a}https://vanessaflowyoga.co.uk${meta.path}"`)
      .replace(/(<meta property="og:url" content=")[^"]+"/, (_, a) => `${a}https://vanessaflowyoga.co.uk${meta.path}"`);
    if (meta.noindex) html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex">');
    if (!html.includes(main) || !html.includes('/retreat-page.css')) throw new Error('Retreat page: could not assemble page');
    return html;
  };

  // The page the admin preview borrows its layout from (404 on the customer site).
  fs.writeFileSync(path.join(out, retreatPage.LAYOUT_PATH.slice(1) + '.html'), page('<main id="main" class="rt"></main>', {
    title: 'Retreat · Vanessa Flow Yoga', description: '', image: '/images/retreat-coast.jpg', path: retreatPage.LAYOUT_PATH, noindex: true,
  }));
  for (const entry of entries) {
    const at = retreatPage.pagePath(entry.slug);
    const shown = lives.includes(entry);
    const view = retreatPage.render(entry.data, {thankYouPath: retreatPage.thankYouPath(entry.slug)});
    fs.mkdirSync(path.join(out, at.slice(1)), {recursive: true});
    fs.writeFileSync(path.join(out, at.slice(1) + '.html'), page(view.main, {...view, path: at, noindex: !shown}));
    fs.writeFileSync(path.join(out, at.slice(1), 'thank-you.html'), page(retreatPage.renderThankYou(entry.data, {back: at}), {
      title: `Thank you · ${entry.data.title} · Vanessa Flow Yoga`,
      description: 'Thank you. Vanessa will be in touch personally.',
      image: entry.data.hero.image, path: retreatPage.thankYouPath(entry.slug), noindex: true,
    }));
    console.log(`Retreat page: built ${at}${shown ? ' (live: menu, sitemap, card on /retreats)' : ' (not live: noindex, unlinked)'}`);
  }

  // The general page gets a card for each live retreat, above its form.
  if (lives.length) {
    const marker = '<section class="r-interest"';
    if (!teaser.includes(marker)) throw new Error('Retreat page: the general page form section was not found');
    fs.writeFileSync(teaserFile, teaser.replace(marker, () => retreatPage.renderNextCard(lives) + '\n  ' + marker));
  }

  // The Retreats menu link goes straight to the live retreat when there is
  // exactly one; with none or several it stays on /retreats.
  if (lives.length === 1) {
    const to = retreatPage.pagePath(lives[0].slug);
    let changed = 0;
    const walk = (folder) => { for (const item of fs.readdirSync(folder, {withFileTypes: true})) {
      const file = path.join(folder, item.name);
      if (item.isDirectory()) walk(file);
      else if (item.name.endsWith('.html')) {
        const html = fs.readFileSync(file, 'utf8');
        const next = html.replace(/<a href="\/retreats"((?: aria-current="page")?)>Retreats</g, (_, current) => { changed += 1; return `<a href="${to}"${file.endsWith(path.join(...to.slice(1).split('/')) + '.html') ? ' aria-current="page"' : ''}>Retreats<`; });
        if (next !== html) fs.writeFileSync(file, next);
      }
    } };
    walk(out);
    if (!changed) throw new Error('Retreat page: no Retreats menu links found to point at the live retreat');
    console.log(`Retreat page: ${changed} Retreats menu links now go to ${to}`);
  }

  // Live retreat pages join the sitemap; the others stay out of it.
  if (lives.length) {
    const sitemapFile = path.join(out, 'sitemap.xml');
    const today = new Date().toISOString().slice(0, 10);
    const urls = lives.map((entry) => `  <url><loc>https://vanessaflowyoga.co.uk${retreatPage.pagePath(entry.slug)}</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>\n`).join('');
    fs.writeFileSync(sitemapFile, fs.readFileSync(sitemapFile, 'utf8').replace('</urlset>', () => urls + '</urlset>'));
  }

  // Old addresses: review links (until 9 Dec 2026) go to each retreat's
  // permanent page; anything else from that time goes to /retreats.
  const rules = ['', '# Retreat addresses (written by render-editor-content.cjs)'];
  for (const entry of entries) {
    rules.push(`${retreatPage.REVIEW_PATH}${entry.slug}-thank-you  ${retreatPage.thankYouPath(entry.slug)}  301`);
    rules.push(`${retreatPage.REVIEW_PATH}${entry.slug}  ${retreatPage.pagePath(entry.slug)}  301`);
  }
  rules.push(`${retreatPage.REVIEW_PATH}*  /retreats  301`, '/retreat-sample  /retreats  301', '/retreat-thank-you  /retreats  301');
  rules.push(`${retreatPage.LAYOUT_PATH}  /404.html  404!`, `${retreatPage.LAYOUT_PATH}.html  /404.html  404!`, '');
  fs.appendFileSync(path.join(out, '_redirects'), rules.join('\n'));
  console.log(lives.length ? `Retreat page: live ${lives.map((entry) => entry.slug).join(', ')}` : 'Retreat page: no retreat live; /retreats is the general page');
}
