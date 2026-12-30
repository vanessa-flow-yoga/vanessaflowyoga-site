// Monthly history for Website stats: one saved row per calendar month, kept
// for good so months can be compared after Google's own limits pass.
//
// Stored contract (Netlify Blobs store `vfy-marketing`, key `history`):
// schema_version 1.0. Fields: schema_version, updatedAt (ISO), months (oldest
// first). A month has month "YYYY-MM", settled (true once Google's figures no
// longer change; it is then never fetched again), visitors {sessions, users,
// newUsers, views, engagementRate, bookingClicks, leads, purchases,
// purchaseValue} or null, and search {clicks, impressions, ctr, position,
// queries, pages} or null. Null means that source has not been read yet, not
// zero.
import {accessToken, batchReports, rowsOf} from './ga4.mjs'
import {searchQuery, searchToken} from './search-console.mjs'
import {actionSummary, actionTotalsRequest, pageLabel, totalsFrom, totalsRequest} from './marketing-report.mjs'
import {merge} from './search-report.mjs'
import {HISTORY_SCHEMA_VERSION, validHistory} from './search-contract.mjs'

// The new Analytics property went live on 30 December 2026.
export const HISTORY_START = '2026-12'
const SETTLE_DAYS = 5
const DAY = 86400000
const iso = (time) => new Date(time).toISOString().slice(0, 10)

export function monthRange(month, now = new Date()) {
  const [year, index] = month.split('-').map(Number)
  const last = Date.UTC(year, index, 0)
  const yesterday = now.getTime() - DAY
  return {startDate: `${month}-01`, endDate: iso(Math.min(last, yesterday)), settled: now.getTime() >= last + (SETTLE_DAYS + 1) * DAY}
}

export function monthsSince(start, now = new Date()) {
  const months = [], end = iso(now.getTime() - DAY).slice(0, 7)
  let [year, index] = start.split('-').map(Number)
  for (;;) {
    const month = `${year}-${String(index).padStart(2, '0')}`
    if (month > end) return months
    months.push(month)
    if (++index > 12) {index = 1; year++}
  }
}

async function visitorsFor(range, {ga4, token, fetchImpl}) {
  const reports = await batchReports(ga4, token, [totalsRequest([range]), actionTotalsRequest([range])], fetchImpl)
  if (reports.length !== 2) throw Error('Google Analytics returned an incomplete month.')
  return {...totalsFrom(rowsOf(reports[0])[0]), ...actionSummary(rowsOf(reports[1]))}
}

async function searchFor(range, {search, token, fetchImpl}) {
  const ask = (dimensions, rowLimit) => searchQuery(search, token, {...range, ...(dimensions && {dimensions, rowLimit})}, fetchImpl)
  const [totals, queries, pages] = await Promise.all([ask(), ask(['query'], 250), ask(['page'], 250)])
  const {key, ...sums} = merge(totals, () => 'all')[0] || {clicks: 0, impressions: 0, ctr: 0, position: null}
  const list = (field, rows, keyOf) => merge(rows, keyOf).slice(0, 25).map(({key: name, ...rest}) => ({[field]: name, ...rest}))
  return {...sums, queries: list('search', queries, (r) => r.keys[0]), pages: list('page', pages, (r) => pageLabel(r.keys[0]))}
}

// Fetches every month that is not settled yet and returns {history, errors}.
// A source that fails keeps the figures saved before and stays unsettled, so
// the next daily run tries again.
export async function updateHistory({existing, ga4, search, fetchImpl = fetch, now = new Date()}) {
  if (existing && !validHistory(existing)) throw Error('The saved monthly history is in a format this version does not know, so it was left alone.')
  const saved = new Map((existing?.months || []).map((m) => [m.month, m]))
  const due = monthsSince(HISTORY_START, now).filter((month) => !saved.get(month)?.settled)
  const errors = []
  const attempt = async (work) => { try {return await work()} catch (error) {if (!errors.includes(error.message)) errors.push(error.message); return null} }
  const [visitorToken, searchTok] = await Promise.all([attempt(() => accessToken(ga4, fetchImpl)), attempt(() => searchToken(search, fetchImpl))])
  for (const month of due) {
    const {settled, ...range} = monthRange(month, now), before = saved.get(month)
    const [visitors, found] = await Promise.all([
      visitorToken && attempt(() => visitorsFor(range, {ga4, token: visitorToken, fetchImpl})),
      searchTok && attempt(() => searchFor(range, {search, token: searchTok, fetchImpl})),
    ])
    saved.set(month, {month, settled: settled && !!visitors && !!found, visitors: visitors || before?.visitors || null, search: found || before?.search || null})
  }
  const months = [...saved.values()].sort((a, b) => a.month.localeCompare(b.month))
  return {history: {schema_version: HISTORY_SCHEMA_VERSION, updatedAt: now.toISOString(), months}, errors}
}
