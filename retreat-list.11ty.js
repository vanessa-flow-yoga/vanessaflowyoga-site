const fs = require('node:fs');
const path = require('node:path');
const {readable, isLive, pagePath} = require('./shared/retreat-page.cjs');

// Index of retreat files for the admin's local preview list. Lists every
// readable retreat (schema 2.0 or 2.1, shown or not); older-format files are skipped.
module.exports = class RetreatList {
  data() {
    return { permalink: '/content/retreat-list.json', eleventyExcludeFromCollections: true };
  }

  render() {
    const folder = path.join(__dirname, 'content', 'retreats');
    const names = fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.endsWith('.json')) : [];
    const retreats = names
      .map((name) => ({ ...JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')), slug: name.slice(0, -5) }))
      .filter((retreat) => readable(retreat));
    // List schema 2.2: entries are retreat schema 2.0, 2.1 or 2.2 objects plus
    // slug, live and path. Was 2.1 (no live/path, no 2.2 entries); 2.0 and 1.0 before.
    // Added 9 Dec 2026 (additive): `live` is true when the retreat is in the
    // menu, sitemap and Google; `path` is its permanent address.
    for (const retreat of retreats) { retreat.live = isLive(retreat); retreat.path = pagePath(retreat.slug); }
    return JSON.stringify({ schema_version: '2.2', retreats });
  }
};
