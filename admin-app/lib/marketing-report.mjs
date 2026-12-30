// Website stats for the admin: which GA4 reports to ask for, and how their rows
// become the stored report the Marketing screen shows.
//
// Stored report contract (Netlify Blobs store `vfy-marketing`, key `report`):
// schema_version 1.0. Fields: schema_version, fetchedAt (ISO), periods
// { "7" | "28" | "90": period }. A period has range {start,end}, thresholded,
// totals, previous, actions, previousActions, daily, channels, campaigns,
// landing, pages, bookings, journeys, forms, purchases, devices, cities.
// See docs/admin-editor.md "Website stats". Bump the version per
// .claude/rules/schema-versioning.md if a field changes meaning.
import {accessToken, batchReports, rowsOf} from './ga4.mjs'
import {MARKETING_SCHEMA_VERSION, PERIODS, validReport} from './marketing-contract.mjs'

export {MARKETING_SCHEMA_VERSION, PERIODS, validReport}
// GA4 events the site sends: booking_click (consent.js), generate_lead
// (thanks.html, membership enquiries), purchase (thankyou.html, Momence return).
export const ACTION_EVENTS = ['booking_click', 'generate_lead', 'purchase']
const SITE_HOST = 'vanessaflowyoga.co.uk'

const inList = (field, values) => ({filter: {fieldName: field, inListFilter: {values}}})
const match = (field, value, matchType = 'EXACT') => ({filter: {fieldName: field, stringFilter: {matchType, value, caseSensitive: false}}})
const both = (...expressions) => ({andGroup: {expressions}})
const byMetric = (name) => [{metric: {metricName: name}, desc: true}]
const dims = (...names) => names.map((name) => ({name}))
const mets = (...names) => names.map((name) => ({name}))

export function ranges(days) {
  return {
    current: {startDate: `${days}daysAgo`, endDate: 'yesterday', name: 'current'},
    previous: {startDate: `${days * 2}daysAgo`, endDate: `${days + 1}daysAgo`, name: 'previous'},
  }
}

// Totals and action counts, also used for each month in lib/stats-history.mjs.
export const totalsRequest = (dateRanges) => ({dateRanges, metrics: mets('sessions', 'totalUsers', 'newUsers', 'screenPageViews', 'engagementRate')})
export const actionTotalsRequest = (dateRanges) => ({dateRanges, dimensions: dims('eventName'), metrics: mets('eventCount', 'eventValue'), dimensionFilter: inList('eventName', ACTION_EVENTS)})

// The 16 reports for one period, in the order shapePeriod reads them.
export function periodRequests(days) {
  const {current, previous} = ranges(days)
  const one = (body) => ({dateRanges: [current], ...body})
  const actions = inList('eventName', ACTION_EVENTS)
  const actionMetrics = mets('eventCount', 'eventValue')
  return [
    totalsRequest([current, previous]),
    actionTotalsRequest([current, previous]),
    one({dimensions: dims('date'), metrics: mets('sessions'), orderBys: [{dimension: {dimensionName: 'date'}}], limit: 100}),
    one({dimensions: dims('sessionDefaultChannelGroup'), metrics: mets('sessions', 'engagedSessions'), orderBys: byMetric('sessions'), limit: 20}),
    one({dimensions: dims('sessionDefaultChannelGroup', 'eventName'), metrics: actionMetrics, dimensionFilter: actions, limit: 100}),
    one({dimensions: dims('sessionSource', 'sessionMedium', 'sessionCampaignName'), metrics: mets('sessions'), orderBys: byMetric('sessions'), limit: 25}),
    one({dimensions: dims('sessionSource', 'sessionMedium', 'sessionCampaignName', 'eventName'), metrics: actionMetrics, dimensionFilter: actions, limit: 250}),
    one({dimensions: dims('landingPage'), metrics: mets('sessions', 'engagedSessions'), orderBys: byMetric('sessions'), limit: 25}),
    one({dimensions: dims('landingPage', 'eventName'), metrics: actionMetrics, dimensionFilter: actions, limit: 250}),
    one({dimensions: dims('pagePath'), metrics: mets('screenPageViews', 'totalUsers'), orderBys: byMetric('screenPageViews'), limit: 25}),
    one({dimensions: dims('pagePath', 'linkUrl'), metrics: mets('eventCount'), dimensionFilter: match('eventName', 'booking_click'), orderBys: byMetric('eventCount'), limit: 100}),
    one({dimensions: dims('pageReferrer', 'pagePath'), metrics: mets('eventCount'), dimensionFilter: both(match('eventName', 'page_view'), match('pageReferrer', SITE_HOST, 'CONTAINS')), orderBys: byMetric('eventCount'), limit: 250}),
    one({dimensions: dims('pagePathPlusQueryString'), metrics: mets('screenPageViews'), dimensionFilter: match('pagePath', 'thanks|thank-you', 'PARTIAL_REGEXP'), limit: 100}),
    one({dimensions: dims('pagePathPlusQueryString'), metrics: actionMetrics, dimensionFilter: match('eventName', 'purchase'), limit: 100}),
    one({dimensions: dims('deviceCategory'), metrics: mets('sessions'), orderBys: byMetric('sessions')}),
    one({dimensions: dims('city'), metrics: mets('sessions'), orderBys: byMetric('sessions'), limit: 10}),
  ]
}

// ---------- labels ----------
export function pageLabel(path) {
  let value = String(path || '').trim()
  if (!value || value === '(not set)') return '(unknown page)'
  try { if (/^https?:/i.test(value)) value = new URL(value).pathname } catch {}
  value = value.split('?')[0].replace(/\.html$/, '').replace(/\/index$/, '/') || '/'
  if (value.length > 1) value = value.replace(/\/$/, '')
  return value === '/' ? 'Homepage' : value
}

const FIXED_LINKS = [
  [/momence\.com\/u\/vanessa-flow-yoga/i, 'Momence timetable'],
  [/momence\.com\/gcc\//i, 'Gift cards'],
  [/appointment-reservation/i, 'Private session booking'],
  [/momence\.com\/l\//i, 'Momence short link'],
  [/\/s\/\d+|\/sessions?\//i, 'A class or event'],
]
const OLD_PRODUCTS = {'23857': '21-day intro pass (old product)', '36635': 'Annual membership (old product)', '24050': '10-class pack (old product)'}

export function productLabel(url, plans = []) {
  const value = String(url || '')
  if (!value || value === '(not set)') return 'Momence (link not recorded)'
  const id = value.match(/\/(\d{4,})(?:[/?#]|$)/)?.[1]
  const plan = plans.find((p) => p.booking_url === value || (id && String(p.product_id || '') === id))
  if (plan?.name) return plan.name
  for (const [pattern, label] of FIXED_LINKS) if (pattern.test(value)) return label
  if (id && OLD_PRODUCTS[id]) return OLD_PRODUCTS[id]
  return id ? `Momence product ${id}` : 'Other Momence page'
}

const FORMS = {contact: 'Contact form', membership: 'Membership enquiry', application: 'Work with us application', 'retreat-enquiry': 'Retreat: Save my spot', 'retreat-interest': 'Retreat interest list'}
export function formLabel(pathWithQuery) {
  const value = String(pathWithQuery || '')
  const f = new URLSearchParams(value.split('?')[1] || '').get('f')
  if (f && FORMS[f]) return FORMS[f]
  if (/retreat/.test(value)) return 'Retreat enquiry'
  return f ? `Form: ${f}` : 'Form (not named)'
}

export function purchaseLabel(pathWithQuery, plans = []) {
  const query = new URLSearchParams(String(pathWithQuery || '').split('?')[1] || '')
  const type = query.get('type') || ''
  const idParam = [...query.keys()].find((key) => /Id$/.test(key))
  const id = idParam ? query.get(idParam) : ''
  const plan = id && plans.find((p) => String(p.product_id || '') === id)
  if (plan?.name) return plan.name
  if (id && OLD_PRODUCTS[id]) return OLD_PRODUCTS[id]
  if (type === 'session') return 'Paid class block'
  return id ? `Momence ${type || 'product'} ${id}` : 'Purchase (product not recorded)'
}

const CHANNELS = {'Organic Search': 'Google and other search', 'Direct': 'Typed in or bookmarked', 'Organic Social': 'Social media (unpaid)', 'Paid Social': 'Paid social ads', 'Paid Search': 'Paid search ads', 'Referral': 'Links from other websites', 'Email': 'Email', 'Unassigned': 'Not known', 'Cross-network': 'Google ads (several networks)', 'Organic Maps': 'Google Maps'}
export const channelLabel = (name) => CHANNELS[name] || name || 'Not known'

// ---------- shaping ----------
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] || 0), 0)
export function actionSummary(rows) {
  const of = (name) => rows.filter((r) => r.eventName === name)
  return {bookingClicks: sum(of('booking_click'), 'eventCount'), leads: sum(of('generate_lead'), 'eventCount'), purchases: sum(of('purchase'), 'eventCount'), purchaseValue: Math.round(sum(of('purchase'), 'eventValue') * 100) / 100}
}
// Adds booking clicks, leads and purchases to rows keyed by `keyOf`.
function withActions(baseRows, actionRows, keyOf) {
  const grouped = new Map()
  for (const row of actionRows) { const key = keyOf(row); if (!grouped.has(key)) grouped.set(key, []); grouped.get(key).push(row) }
  return baseRows.map((row) => ({...row, ...actionSummary(grouped.get(keyOf(row)) || [])}))
}
export function totalsFrom(row = {}) {
  return {sessions: row.sessions || 0, users: row.totalUsers || 0, newUsers: row.newUsers || 0, views: row.screenPageViews || 0, engagementRate: Math.round((row.engagementRate || 0) * 1000) / 1000}
}
function combine(rows, keyOf, valueKey) {
  const map = new Map()
  for (const row of rows) { const key = keyOf(row); map.set(key, (map.get(key) || 0) + (row[valueKey] || 0)) }
  return map
}
const gaDate = (value) => `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
const isoDay = (date) => date.toISOString().slice(0, 10)

export function shapePeriod(days, reports, plans = [], now = new Date()) {
  const rows = reports.map(rowsOf)
  const [totalsRows, actionRows, daily, channels, channelActions, campaigns, campaignActions, landing, landingActions, pages, bookings, journeys, forms, purchases, devices, cities] = rows
  const inRange = (name) => (r) => (r.dateRange || 'current') === name
  const end = new Date(now.getTime() - 86400000), start = new Date(now.getTime() - days * 86400000)
  const campaignKey = (r) => [r.sessionSource, r.sessionMedium, r.sessionCampaignName].join('|')

  const bookingMap = new Map()
  for (const row of bookings) {
    const key = pageLabel(row.pagePath) + '|' + productLabel(row.linkUrl, plans)
    bookingMap.set(key, (bookingMap.get(key) || 0) + row.eventCount)
  }
  const journeyMap = combine(journeys.filter((r) => pageLabel(r.pageReferrer) !== pageLabel(r.pagePath)), (r) => pageLabel(r.pageReferrer) + '|' + pageLabel(r.pagePath), 'eventCount')
  const formMap = combine(forms, (r) => formLabel(r.pagePathPlusQueryString), 'screenPageViews')
  const purchaseMap = new Map()
  for (const row of purchases) {
    const label = purchaseLabel(row.pagePathPlusQueryString, plans)
    const current = purchaseMap.get(label) || {count: 0, value: 0}
    purchaseMap.set(label, {count: current.count + row.eventCount, value: Math.round((current.value + row.eventValue) * 100) / 100})
  }
  const top = (map, limit) => [...map].sort((a, b) => (b[1].count ?? b[1]) - (a[1].count ?? a[1])).slice(0, limit)

  return {
    days,
    range: {start: isoDay(start), end: isoDay(end)},
    thresholded: reports.some((r) => r.metadata?.subjectToThresholding),
    totals: totalsFrom(totalsRows.find(inRange('current'))),
    previous: totalsFrom(totalsRows.find(inRange('previous'))),
    actions: actionSummary(actionRows.filter(inRange('current'))),
    previousActions: actionSummary(actionRows.filter(inRange('previous'))),
    daily: daily.map((r) => ({date: gaDate(r.date), sessions: r.sessions})),
    channels: withActions(channels, channelActions, (r) => r.sessionDefaultChannelGroup).map((r) => ({name: channelLabel(r.sessionDefaultChannelGroup), sessions: r.sessions, engaged: r.engagedSessions, bookingClicks: r.bookingClicks, leads: r.leads, purchases: r.purchases, purchaseValue: r.purchaseValue})),
    campaigns: withActions(campaigns, campaignActions, campaignKey).map((r) => ({source: r.sessionSource, medium: r.sessionMedium, campaign: r.sessionCampaignName, sessions: r.sessions, bookingClicks: r.bookingClicks, leads: r.leads, purchases: r.purchases, purchaseValue: r.purchaseValue})),
    landing: withActions(landing, landingActions, (r) => r.landingPage).map((r) => ({page: pageLabel(r.landingPage), sessions: r.sessions, engaged: r.engagedSessions, bookingClicks: r.bookingClicks, leads: r.leads, purchases: r.purchases, purchaseValue: r.purchaseValue})),
    pages: pages.map((r) => ({page: pageLabel(r.pagePath), views: r.screenPageViews, users: r.totalUsers})),
    bookings: top(bookingMap, 30).map(([key, count]) => { const [page, product] = key.split('|'); return {page, product, count} }),
    journeys: top(journeyMap, 25).map(([key, count]) => { const [from, to] = key.split('|'); return {from, to, count} }),
    forms: top(formMap, 10).map(([form, count]) => ({form, count})),
    purchases: top(purchaseMap, 15).map(([product, value]) => ({product, ...value})),
    devices: devices.map((r) => ({device: r.deviceCategory, sessions: r.sessions})),
    cities: cities.map((r) => ({city: r.city, sessions: r.sessions})),
  }
}

export async function fetchMarketingReport({config, plans = [], fetchImpl = fetch, now = new Date()}) {
  const token = await accessToken(config, fetchImpl)
  const periods = {}
  for (const days of PERIODS) {
    const requests = periodRequests(days), reports = []
    for (let i = 0; i < requests.length; i += 5) reports.push(...await batchReports(config, token, requests.slice(i, i + 5), fetchImpl))
    if (reports.length !== requests.length) throw Error('Google Analytics returned an incomplete report. Try again later.')
    periods[days] = shapePeriod(days, reports, plans, now)
  }
  return {schema_version: MARKETING_SCHEMA_VERSION, fetchedAt: now.toISOString(), periods}
}

