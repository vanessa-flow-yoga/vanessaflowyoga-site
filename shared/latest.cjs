// Homepage "The latest" cards (content/latest.json, schema 1.0): validation,
// expiry fallback and rendering. Shared by the site build and the admin
// preview, so the preview matches the live page.
const COLOURS = {
  mint: ['var(--mint-ink)', '#fff'],
  purple: ['var(--purple-deep)', '#fff'],
  coral: ['var(--coral)', '#fff'],
  yellow: ['var(--yellow)', 'var(--ink)'],
};
const KINDS = ['event', 'news', 'class', 'post', 'offer'];
const LIMITS = {tag: 24, headline: 44, sub: 70, body: 230, cta: 36};
const COUNT = 5;

const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const validHref = (href) => /^\/[A-Za-z0-9_\-/.?=&%]+$/.test(href) || /^https:\/\//.test(href);
const validImage = (image) => /^\/images\/[A-Za-z0-9_\-/%.]+$/.test(image);
const shorten = (text, limit) => text.length <= limit ? text : text.slice(0, limit - 1).trimEnd() + '…';

// Returns an error message, or '' when the cards are valid.
function validate(latest) {
  if (!latest || latest.schema_version !== '1.0' || !Array.isArray(latest.tiles) || latest.tiles.length !== COUNT ||
    latest.tiles.filter((tile) => tile.size === 'big').length !== 1) {
    return 'Latest cards must contain five cards, exactly one big';
  }
  for (const tile of latest.tiles) {
    if (!/^[a-z0-9-]+$/.test(tile.id) || !['big', 'standard'].includes(tile.size) ||
      !KINDS.includes(tile.kind) || !COLOURS[tile.colour] ||
      !validHref(tile.href) || !validImage(tile.image) ||
      ![tile.tag, tile.headline, tile.sub, tile.body, tile.cta].every((v) => typeof v === 'string' && v.trim()) ||
      tile.tag.length > LIMITS.tag || tile.headline.length > LIMITS.headline || tile.sub.length > LIMITS.sub ||
      tile.body.length > LIMITS.body || tile.cta.length > LIMITS.cta ||
      (tile.expires && !/^\d{4}-\d{2}-\d{2}$/.test(tile.expires))) {
      return `Invalid latest card: ${tile.id}`;
    }
  }
  return '';
}

// Cards past their last day are replaced by the newest unused blog post.
// `posts` is the blog list (content/latest-posts.json), `today` YYYY-MM-DD in London.
function displayed(tiles, posts, today, log = () => {}) {
  const used = new Set(tiles.filter((tile) => !tile.expires || tile.expires >= today).map((tile) => tile.href));
  return tiles.map((tile) => {
    if (!tile.expires || tile.expires >= today) return tile;
    const post = posts.find((item) => item.published <= today && !used.has(item.href) && validImage(item.image));
    if (!post) throw new Error(`No fallback blog post for ${tile.id}`);
    used.add(post.href);
    log(`Latest card ${tile.id} expired; showing ${post.href}`);
    return {
      size: tile.size, colour: tile.colour, tag: 'From the blog',
      headline: shorten(post.description, 44), sub: shorten(`From the blog · ${post.title}`, 70),
      body: shorten(post.description, 230), cta: 'Read the post', href: post.href, image: post.image,
    };
  });
}

function render(tiles) {
  return '<div class="lx-grid">\n' + tiles.map((tile) => {
    const [bg, fg] = COLOURS[tile.colour];
    const external = tile.href.startsWith('https://') ? ' target="_blank" rel="noopener"' : '';
    return `      <div class="lx-tile${tile.size === 'big' ? ' lx-big' : ''} lx-flip" tabindex="0">\n` +
      '        <div class="lx-flipper">\n' +
      '          <div class="lx-face lx-front">\n' +
      `            <span class="lx-bg" style="background-image:url('${tile.image}')"></span>\n` +
      `            <span class="lx-tag" style="background:${bg};color:${fg}">${escape(tile.tag)}</span>\n` +
      `            <span class="lx-bar" style="background:${bg};color:${fg}">${escape(tile.headline)}<span class="lx-sub">${escape(tile.sub)}</span></span>\n` +
      '          </div>\n' +
      `          <a class="lx-face lx-back" href="${escape(tile.href)}"${external} style="background:${bg};color:${fg}">\n` +
      `            <span class="lx-back-tag">${escape(tile.tag)} · ${escape(tile.headline)}</span>\n` +
      `            <p>${escape(tile.body)}</p>\n` +
      `            <span class="lx-back-cta">${escape(tile.cta)} →</span>\n` +
      '          </a>\n        </div>\n      </div>';
  }).join('\n') + '\n    </div>';
}

module.exports = {COLOURS, KINDS, LIMITS, COUNT, validate, displayed, render, validHref, validImage};
