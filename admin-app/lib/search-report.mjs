// Google search part of Website stats: what people searched, where the site
// ranked, and which pages they saw.
//
// Stored contract (Netlify Blobs store `vfy-marketing`, key `search`):
// schema_version 1.0. Fields: schema_version, fetchedAt (ISO), siteUrl, periods
// { "7" | "28" | "90": period }. A period has days, range {start,end}, totals,
// previous, daily [{date,clicks,impressions}], named {brand,other} clicks,
// targets, queries, pages, easyWins, missedClicks, posts. Rows carry clicks,
// impressions, ctr (0-1) and position (1 is the top). `before` is the position
// in the period before, or null if the site was not seen.
import {searchQuery, searchToken} from './search-console.mjs'
import {PERIODS} from './marketing-contract.mjs'
import {pageLabel} from './marketing-report.mjs'
import {SEARCH_SCHEMA_VERSION, TARGET_SEARCHES} from './search-contract.mjs'

const DAY = 86400000
// Google finalises search figures about two to three days late.
const LAG_DAYS = 3
const iso = (time) => new Date(time).toISOString().slice(0, 10)

export function searchRanges(days, now = new Date()) {
  const end = now.getTime() - LAG_DAYS * DAY, start = end - (days - 1) * DAY
  return {current: {startDate: iso(start), endDate: iso(end)}, previous: {startDate: iso(start - days * DAY), endDate: iso(start - DAY)}}
}

const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places
const isBrand = (query) => /vanessa/i.test(query)
const isPost = (page) => page.startsWith('/post/')

// Adds rows together. Position is averaged by how often each row was seen.
export function merge(rows, keyOf) {
  const map = new Map()
  for (const row of rows) {
    const key = keyOf(row), sum = map.get(key) || {clicks: 0, impressions: 0, weighted: 0}
    sum.clicks += row.clicks || 0; sum.impressions += row.impressions || 0; sum.weighted += (row.position || 0) * (row.impressions || 0)
    map.set(key, sum)
  }
  return [...map].map(([key, s]) => ({key, clicks: s.clicks, impressions: s.impressions, ctr: s.impressions ? round(s.clicks / s.impressions, 4) : 0, position: s.impressions ? round(s.weighted / s.impressions, 1) : null}))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions || a.key.localeCompare(b.key))
}
const totalsOf = (rows) => { const {key, ...rest} = merge(rows, () => 'all')[0] || {clicks: 0, impressions: 0, ctr: 0, position: null}; return rest }

// "yoga classes in clitheroe" and "clitheroe yoga" count as "yoga clitheroe".
const FILLER = new Set(['in', 'the', 'a', 'at', 'for', 'class', 'classes', 'studio', 'studios'])
const SAME = {beginner: 'beginners', prenatal: 'pregnancy', antenatal: 'pregnancy'}
export const searchKey = (query) => [...new Set(query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !FILLER.has(w)).map((w) => SAME[w] || w))].sort().join(' ')

// Rough share of people who click at each position. A guide for spotting
// pages that do much worse than usual, not a forecast.
const USUAL_CTR = [0.25, 0.13, 0.09, 0.06, 0.05, 0.04, 0.03, 0.025, 0.02, 0.02]
const usualCtr = (position) => USUAL_CTR[Math.min(9, Math.max(0, Math.round(position) - 1))]

// Fewest times seen before a row is worth acting on.
export const LEAST_SEEN = {7: {query: 5, page: 20}, 28: {query: 10, page: 50}, 90: {query: 25, page: 120}}

export function shapeSearch(days, ranges, {totals, previous, daily, queries, queriesBefore, pages, pagesBefore, pairs}) {
  const first = (row) => row.keys[0]
  const withBefore = (rows, before) => { const was = new Map(before.map((r) => [r.key, r.position])); return rows.map((r) => ({...r, before: was.get(r.key) ?? null})) }
  const named = (field, rows) => rows.map(({key, ...rest}) => ({[field]: key, ...rest}))
  const allQueries = withBefore(merge(queries, first), merge(queriesBefore, first))
  const allPages = withBefore(merge(pages, (r) => pageLabel(first(r))), merge(pagesBefore, (r) => pageLabel(first(r))))

  // The page Google shows most often for each search.
  const pageFor = new Map()
  for (const row of merge(pairs, (r) => r.keys[0] + '\n' + pageLabel(r.keys[1]))) {
    const [query, page] = row.key.split('\n')
    if (!pageFor.has(query) || pageFor.get(query).impressions < row.impressions) pageFor.set(query, {page, impressions: row.impressions})
  }
  const targetRows = merge(queries, (r) => searchKey(first(r))), targetBefore = new Map(merge(queriesBefore, (r) => searchKey(first(r))).map((r) => [r.key, r.position]))
  const targets = TARGET_SEARCHES.map((search) => {
    const key = searchKey(search), row = targetRows.find((r) => r.key === key)
    return {search, clicks: row?.clicks || 0, impressions: row?.impressions || 0, position: row?.position ?? null, before: targetBefore.get(key) ?? null}
  })
  const least = LEAST_SEEN[days]
  const clicksWhere = (test) => allQueries.filter((r) => test(r.key)).reduce((sum, r) => sum + r.clicks, 0)
  return {
    days, range: {start: ranges.current.startDate, end: ranges.current.endDate},
    totals: totalsOf(totals), previous: totalsOf(previous),
    daily: daily.map((r) => ({date: r.keys[0], clicks: r.clicks, impressions: r.impressions})),
    named: {brand: clicksWhere(isBrand), other: clicksWhere((q) => !isBrand(q))},
    targets,
    queries: named('search', allQueries.slice(0, 50)),
    pages: named('page', allPages.slice(0, 40)),
    easyWins: named('search', allQueries.filter((r) => !isBrand(r.key) && r.impressions >= least.query && r.position >= 4 && r.position <= 15).sort((a, b) => b.impressions - a.impressions).slice(0, 15)).map((r) => ({...r, page: pageFor.get(r.search)?.page || null})),
    missedClicks: named('page', allPages.filter((r) => r.impressions >= least.page && r.position <= 10.4 && r.ctr < usualCtr(r.position) / 2).sort((a, b) => b.impressions - a.impressions).slice(0, 10)),
    posts: named('page', allPages.filter((r) => isPost(r.key)).slice(0, 15)),
  }
}

export async function fetchSearchPeriod({config, token, days, fetchImpl = fetch, now = new Date()}) {
  const ranges = searchRanges(days, now)
  const ask = (range, dimensions, rowLimit) => searchQuery(config, token, {...range, ...(dimensions && {dimensions, rowLimit})}, fetchImpl)
  const [totals, previous, daily, queries, queriesBefore, pages, pagesBefore, pairs] = await Promise.all([
    ask(ranges.current), ask(ranges.previous), ask(ranges.current, ['date'], 100),
    ask(ranges.current, ['query'], 1000), ask(ranges.previous, ['query'], 1000),
    ask(ranges.current, ['page'], 500), ask(ranges.previous, ['page'], 500), ask(ranges.current, ['query', 'page'], 2000),
  ])
  return shapeSearch(days, ranges, {totals, previous, daily, queries, queriesBefore, pages, pagesBefore, pairs})
}

export async function fetchSearchReport({config, fetchImpl = fetch, now = new Date()}) {
  const token = await searchToken(config, fetchImpl)
  const periods = {}
  for (const days of PERIODS) periods[days] = await fetchSearchPeriod({config, token, days, fetchImpl, now})
  return {schema_version: SEARCH_SCHEMA_VERSION, fetchedAt: now.toISOString(), siteUrl: config.siteUrl, periods}
}
