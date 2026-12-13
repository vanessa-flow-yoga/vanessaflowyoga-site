import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {generateKeyPairSync, createVerify} from 'node:crypto'
import {ga4Config, signedAssertion, rowsOf} from '../lib/ga4.mjs'
import {PERIODS, periodRequests, ranges, shapePeriod, fetchMarketingReport, validReport, pageLabel, productLabel, formLabel, purchaseLabel, channelLabel} from '../lib/marketing-report.mjs'
import {sampleReport} from '../lib/marketing-sample.mjs'
import {navFor} from '../lib/admin-nav.mjs'

const plans = JSON.parse(fs.readFileSync(new URL('../../content/prices.json', import.meta.url), 'utf8')).plans
const {privateKey, publicKey} = generateKeyPairSync('rsa', {modulusLength: 2048})
const pem = privateKey.export({type: 'pkcs8', format: 'pem'})

// Builds a GA4-shaped report from plain rows.
function report(dimensions, metrics, rows, metadata) {
  return {dimensionHeaders: dimensions.map((name) => ({name})), metricHeaders: metrics.map((name) => ({name})), metadata,
    rows: rows.map((row) => ({dimensionValues: dimensions.map((d) => ({value: row[d]})), metricValues: metrics.map((m) => ({value: String(row[m] ?? 0)}))}))}
}

test('GA4 settings: all three required, property id must be numeric', () => {
  assert.equal(ga4Config({}).configured, false)
  assert.deepEqual(ga4Config({}).missing, ['GA4_PROPERTY_ID', 'GA4_CLIENT_EMAIL', 'GA4_PRIVATE_KEY'])
  assert.equal(ga4Config({GA4_PROPERTY_ID: 'G-YW7F61L016', GA4_CLIENT_EMAIL: 'a@b', GA4_PRIVATE_KEY: 'k'}).configured, false)
  const ok = ga4Config({GA4_PROPERTY_ID: '123456', GA4_CLIENT_EMAIL: 'a@b', GA4_PRIVATE_KEY: 'line1\\nline2'})
  assert.equal(ok.configured, true)
  assert.equal(ok.privateKey, 'line1\nline2')
})

test('token request is a valid read-only RS256 assertion', () => {
  const jwt = signedAssertion({clientEmail: 'stats@example.iam.gserviceaccount.com', privateKey: pem}, Date.UTC(2026, 11, 13))
  const [head, claims, sig] = jwt.split('.')
  const verify = createVerify('RSA-SHA256'); verify.update(`${head}.${claims}`)
  assert.equal(verify.verify(publicKey, Buffer.from(sig, 'base64url')), true)
  const body = JSON.parse(Buffer.from(claims, 'base64url'))
  assert.equal(body.scope, 'https://www.googleapis.com/auth/analytics.readonly')
  assert.equal(body.exp - body.iat, 3600)
})

test('periods compare with the same number of days just before', () => {
  assert.deepEqual(ranges(28), {current: {startDate: '28daysAgo', endDate: 'yesterday', name: 'current'}, previous: {startDate: '56daysAgo', endDate: '29daysAgo', name: 'previous'}})
  for (const days of PERIODS) assert.equal(periodRequests(days).length, 16)
})

test('labels: pages, products, forms, purchases, channels', () => {
  assert.equal(pageLabel('/'), 'Homepage')
  assert.equal(pageLabel('/index.html'), 'Homepage')
  assert.equal(pageLabel('/intro-pass.html'), '/intro-pass')
  assert.equal(pageLabel('https://vanessaflowyoga.co.uk/classes?x=1'), '/classes')
  assert.equal(pageLabel('(not set)'), '(unknown page)')
  assert.equal(productLabel('https://momence.com/Vanessa-Flow-Yoga/membership/3-Week-Intro-Pass%3A-21-Days-for-%C2%A335!/907474', plans), plans.find((p) => p.product_id === '907474').name)
  assert.equal(productLabel('https://momence.com/m/973006', plans), plans.find((p) => p.product_id === '973006').name)
  assert.equal(productLabel('https://momence.com/u/vanessa-flow-yoga', plans), 'Momence timetable')
  assert.equal(productLabel('https://momence.com/gcc/13063', plans), 'Gift cards')
  assert.equal(productLabel('https://momence.com/m/111111', plans), 'Momence product 111111')
  assert.equal(formLabel('/thanks?f=membership'), 'Membership enquiry')
  assert.equal(formLabel('/retreats/siesta-soul-retreat/thank-you?f=retreat-enquiry'), 'Retreat: Save my spot')
  assert.equal(purchaseLabel('/thankyou?type=membership&membershipId=907474', plans), plans.find((p) => p.product_id === '907474').name)
  assert.equal(purchaseLabel('/thankyou?type=membership&membershipId=36635', plans), 'Annual membership (old product)')
  assert.equal(channelLabel('Paid Social'), 'Paid social ads')
})

test('reports are shaped into the stored period, actions joined to their source', () => {
  const ev = ['eventName', 'eventCount', 'eventValue']
  const reports = [
    report(['dateRange'], ['sessions', 'totalUsers', 'newUsers', 'screenPageViews', 'engagementRate'], [{dateRange: 'current', sessions: 100, totalUsers: 80, newUsers: 50, screenPageViews: 300, engagementRate: 0.61234}, {dateRange: 'previous', sessions: 90, totalUsers: 70, newUsers: 40, screenPageViews: 250, engagementRate: 0.5}], {subjectToThresholding: true}),
    report(['eventName', 'dateRange'], ['eventCount', 'eventValue'], [{eventName: 'booking_click', dateRange: 'current', eventCount: 12}, {eventName: 'purchase', dateRange: 'current', eventCount: 2, eventValue: 70}, {eventName: 'purchase', dateRange: 'previous', eventCount: 1, eventValue: 35}]),
    report(['date'], ['sessions'], [{date: '20261212', sessions: 7}]),
    report(['sessionDefaultChannelGroup'], ['sessions', 'engagedSessions'], [{sessionDefaultChannelGroup: 'Paid Social', sessions: 40, engagedSessions: 20}]),
    report(['sessionDefaultChannelGroup', 'eventName'], ev.slice(1), [{sessionDefaultChannelGroup: 'Paid Social', eventName: 'booking_click', eventCount: 5}, {sessionDefaultChannelGroup: 'Paid Social', eventName: 'purchase', eventCount: 1, eventValue: 35}]),
    report(['sessionSource', 'sessionMedium', 'sessionCampaignName'], ['sessions'], [{sessionSource: 'facebook', sessionMedium: 'paid', sessionCampaignName: 'intro', sessions: 40}]),
    report(['sessionSource', 'sessionMedium', 'sessionCampaignName', 'eventName'], ev.slice(1), [{sessionSource: 'facebook', sessionMedium: 'paid', sessionCampaignName: 'intro', eventName: 'purchase', eventCount: 1, eventValue: 35}]),
    report(['landingPage'], ['sessions', 'engagedSessions'], [{landingPage: '/intro-pass', sessions: 30, engagedSessions: 15}]),
    report(['landingPage', 'eventName'], ev.slice(1), [{landingPage: '/intro-pass', eventName: 'booking_click', eventCount: 9}]),
    report(['pagePath'], ['screenPageViews', 'totalUsers'], [{pagePath: '/', screenPageViews: 120, totalUsers: 60}]),
    report(['pagePath', 'linkUrl'], ['eventCount'], [{pagePath: '/intro-pass', linkUrl: 'https://momence.com/m/973006', eventCount: 3}, {pagePath: '/intro-pass.html', linkUrl: 'https://momence.com/m/973006', eventCount: 2}]),
    report(['pageReferrer', 'pagePath'], ['eventCount'], [{pageReferrer: 'https://vanessaflowyoga.co.uk/', pagePath: '/classes', eventCount: 20}, {pageReferrer: 'https://vanessaflowyoga.co.uk/classes', pagePath: '/classes', eventCount: 9}]),
    report(['pagePathPlusQueryString'], ['screenPageViews'], [{pagePathPlusQueryString: '/thanks?f=contact', screenPageViews: 4}]),
    report(['pagePathPlusQueryString'], ['eventCount', 'eventValue'], [{pagePathPlusQueryString: '/thankyou?type=membership&membershipId=907474', eventCount: 2, eventValue: 70}]),
    report(['deviceCategory'], ['sessions'], [{deviceCategory: 'mobile', sessions: 70}]),
    report(['city'], ['sessions'], [{city: 'Clitheroe', sessions: 50}]),
  ]
  const p = shapePeriod(28, reports, plans, new Date(Date.UTC(2026, 11, 13)))
  assert.equal(p.thresholded, true)
  assert.deepEqual(p.totals, {sessions: 100, users: 80, newUsers: 50, views: 300, engagementRate: 0.612})
  assert.equal(p.previous.sessions, 90)
  assert.deepEqual(p.actions, {bookingClicks: 12, leads: 0, purchases: 2, purchaseValue: 70})
  assert.equal(p.previousActions.purchases, 1)
  assert.deepEqual(p.daily, [{date: '2026-12-12', sessions: 7}])
  assert.deepEqual(p.channels[0], {name: 'Paid social ads', sessions: 40, engaged: 20, bookingClicks: 5, leads: 0, purchases: 1, purchaseValue: 35})
  assert.equal(p.campaigns[0].purchases, 1)
  assert.equal(p.landing[0].bookingClicks, 9)
  assert.deepEqual(p.bookings, [{page: '/intro-pass', product: plans.find((x) => x.product_id === '973006').name, count: 5}])
  assert.deepEqual(p.journeys, [{from: 'Homepage', to: '/classes', count: 20}])
  assert.deepEqual(p.forms, [{form: 'Contact form', count: 4}])
  assert.equal(p.purchases[0].value, 70)
  assert.deepEqual(p.range, {start: '2026-11-15', end: '2026-12-12'})
})

test('fetch: signs in once, sends batches of at most five, stores schema 1.0', async () => {
  const calls = []
  const fakeFetch = async (url, options) => {
    calls.push(String(url))
    if (String(url).includes('oauth2')) return Response.json({access_token: 't'})
    const {requests} = JSON.parse(options.body)
    assert.ok(requests.length <= 5)
    assert.equal(options.headers.authorization, 'Bearer t')
    return Response.json({reports: requests.map(() => ({}))})
  }
  const result = await fetchMarketingReport({config: {propertyId: '123', clientEmail: 'a@b', privateKey: pem}, fetchImpl: fakeFetch, plans})
  assert.equal(calls.filter((u) => u.includes('oauth2')).length, 1)
  assert.equal(calls.filter((u) => u.endsWith('/properties/123:batchRunReports')).length, PERIODS.length * 4)
  assert.equal(validReport(result), true)
})

test('fetch: a refused property explains the fix', async () => {
  const fakeFetch = async (url) => String(url).includes('oauth2') ? Response.json({access_token: 't'}) : Response.json({error: {message: 'User does not have sufficient permissions'}}, {status: 403})
  await assert.rejects(fetchMarketingReport({config: {propertyId: '1', clientEmail: 'a@b', privateKey: pem}, fetchImpl: fakeFetch}), /Add the service account as a Viewer/)
})

test('sample report matches the stored contract and the menu lists the screen', () => {
  assert.equal(validReport(sampleReport()), true)
  assert.equal(validReport({schema_version: '0.9', periods: {}}), false)
  assert.equal(navFor('marketing').label, 'Website stats')
  assert.deepEqual(rowsOf({}), [])
})
