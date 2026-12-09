const fs = require('node:fs');
const path = require('node:path');
const {readable, pickLive} = require('./shared/retreat-page.cjs');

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
    // List schema 2.1: entries are retreat schema 2.0 or 2.1 objects plus slug.
    // Was 2.0 (entries were retreat 2.0 objects only); 1.0 before that.
    // `live` (added 9 Dec 2026, additive): true for the one retreat shown at
    // /retreats. That retreat has no review page; its review link redirects.
    const live = pickLive(retreats.map((data) => ({ slug: data.slug, data })));
    for (const retreat of retreats) retreat.live = Boolean(live && live.slug === retreat.slug);
    return JSON.stringify({ schema_version: '2.1', retreats });
  }
};
