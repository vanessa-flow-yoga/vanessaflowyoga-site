/* Order and hands-on confirmation of Site health results.
 *
 * Some sites (TikTok, the ICO) refuse automated visits with 401, 403 or 429, so
 * their links stay on "Check manually". An editor can open the link and confirm
 * it works. Saved in the private settings as reviewed:{<url>:{checkedAt,by}}
 * (optional field). It lasts 180 days and never hides a failure. */
const REVIEW_DAYS = 180
const RANK = {fail: 0, warn: 1, pass: 2}

export function reviewable(item) {
  return item.category === 'links' && item.status === 'warn' && item.name.startsWith('External ') && /^HTTP (401|403|429)$/.test(item.detail || '') && !!item.url
}

export function applyReviews(results, reviewed = {}, now = new Date()) {
  return results.map(item => {
    if (!reviewable(item)) return item
    const checkedAt = Object.hasOwn(reviewed, item.url) ? Date.parse(reviewed[item.url]?.checkedAt) : NaN
    if (!(now.getTime() - checkedAt < REVIEW_DAYS * 86400000)) return {...item, reviewable: true}
    const day = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London'}).format(new Date(checkedAt))
    return {...item, status: 'pass', reviewed: true, detail: `Opened and confirmed by hand on ${day}. This site blocks automatic checks.`}
  })
}

// Problems first; the original order is kept within each group.
export function problemsFirst(rows) {
  return [...rows].sort((a, b) => (RANK[a.status] ?? 1) - (RANK[b.status] ?? 1))
}
