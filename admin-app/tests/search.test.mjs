import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {DEFAULT_SITE, searchConfig} from '../lib/search-console.mjs'
import {fetchSearchReport, merge, searchKey, searchRanges, shapeSearch} from '../lib/search-report.mjs'
import {monthRange, monthsSince, updateHistory} from '../lib/stats-history.mjs'
import {validHistory, validSearch} from '../lib/search-contract.mjs'
import {sampleHistory, sampleSearch} from '../lib/search-sample.mjs'

const pem = generateKeyPairSync('rsa', {modulusLength: 2048}).privateKey.export({type: 'pkcs8', format: 'pem'})
const config = {clientEmail: 'a@b', privateKey: pem, siteUrl: DEFAULT_SITE}
const ga4 = {...config, propertyId: '123'}
const row = (keys, clicks, impressions, position) => ({keys, clicks, impressions, ctr: clicks / impressions, position})
const scopeOf = (options) => JSON.parse(Buffer.from(options.body.get('assertion').split('.')[1], 'base64url')).scope

// Answers sign-in, Analytics and Search Console calls; `fail` picks one to refuse.
function google({fail = '', calls = []} = {}) {
  return async (url, options) => {
    url = String(url); calls.push({url, options})
    if (url.includes('oauth2')) return Response.json({access_token: scopeOf(options).includes('webmasters') ? 'search' : 'ga4'})
    if (url.includes('analyticsdata')) {
      if (fail === 'ga4') return Response.json({error: {message: 'nope'}}, {status: 403})
      const head = (names) => names.map((name) => ({name}))
      return Response.json({reports: [
        {metricHeaders: head(['sessions', 'totalUsers']), rows: [{metricValues: [{value: '50'}, {value: '40'}]}]},
        {dimensionHeaders: head(['eventName']), metricHeaders: head(['eventCount', 'eventValue']), rows: [{dimensionValues: [{value: 'purchase'}], metricValues: [{value: '2'}, {value: '70'}]}]},
      ]})
    }
    if (fail === 'search') return Response.json({error: {message: 'nope'}}, {status: 403})
    const {dimensions} = JSON.parse(options.body)
    const keys = {undefined: undefined, date: ['2026-12-28'], query: ['yoga clitheroe'], page: ['https://vanessaflowyoga.co.uk/'], 'query,page': ['yoga clitheroe', 'https://vanessaflowyoga.co.uk/']}[String(dimensions)]
    return Response.json({rows: [row(keys, 3, 60, 5)]})
  }
}

test('search settings reuse the Analytics login and default to the website address', () => {
  const env = {GA4_CLIENT_EMAIL: 'a@b', GA4_PRIVATE_KEY: 'k'}
  assert.deepEqual(searchConfig(env), {clientEmail: 'a@b', privateKey: 'k', siteUrl: DEFAULT_SITE, configured: true})
  assert.equal(searchConfig({...env, GSC_SITE_URL: 'sc-domain:vanessaflowyoga.co.uk'}).siteUrl, 'sc-domain:vanessaflowyoga.co.uk')
  assert.equal(searchConfig({}).configured, false)
})

test('search periods end three days ago and compare equal lengths', () => {
  assert.deepEqual(searchRanges(7, new Date('2026-12-30T05:40:00Z')), {current: {startDate: '2026-12-21', endDate: '2026-12-27'}, previous: {startDate: '2026-12-14', endDate: '2026-12-20'}})
})

test('merged rows weight position by times seen; similar wording groups', () => {
  assert.deepEqual(merge([row(['a'], 1, 10, 2), row(['a'], 1, 30, 10)], (r) => r.keys[0]), [{key: 'a', clicks: 2, impressions: 40, ctr: 0.05, position: 8}])
  assert.equal(searchKey('Yoga classes in Clitheroe'), searchKey('clitheroe yoga'))
  assert.notEqual(searchKey('hot yoga clitheroe'), searchKey('yoga clitheroe'))
})

test('easy wins, missed clicks, targets and posts pick the right rows', () => {
  const site = 'https://vanessaflowyoga.co.uk'
  const queries = [row(['vanessa flow yoga'], 40, 50, 5), row(['barre clitheroe'], 1, 40, 7), row(['yoga clitheroe'], 20, 90, 2), row(['pilates clitheroe'], 0, 60, 24), row(['rare yoga'], 0, 3, 8)]
  const pages = [row([site + '/'], 60, 200, 2), row([site + '/events'], 0, 90, 5), row([site + '/post/savasana'], 1, 80, 40), row([site + '/post/tiny'], 0, 4, 3)]
  const p = shapeSearch(28, searchRanges(28), {totals: [row(undefined, 61, 374, 9)], previous: [], daily: [], queries, queriesBefore: [row(['barre clitheroe'], 0, 20, 11)], pages, pagesBefore: [], pairs: [row(['barre clitheroe', site + '/classes'], 1, 30, 7), row(['barre clitheroe', site + '/'], 0, 10, 9)]})
  assert.deepEqual(p.easyWins.map((r) => [r.search, r.page, r.before]), [['barre clitheroe', '/classes', 11]])
  assert.deepEqual(p.missedClicks.map((r) => r.page), ['/events'])
  assert.deepEqual(p.posts.map((r) => r.page), ['/post/savasana', '/post/tiny'])
  assert.deepEqual(p.named, {brand: 40, other: 21})
  assert.equal(p.targets.find((r) => r.search === 'pilates clitheroe').position, 24)
  assert.equal(p.targets.find((r) => r.search === 'yoga whalley').position, null)
  assert.deepEqual(p.previous, {clicks: 0, impressions: 0, ctr: 0, position: null})
})

test('search fetch: read-only scope, right site, valid report; empty and refused answers', async () => {
  const calls = []
  const report = await fetchSearchReport({config, fetchImpl: google({calls})})
  assert.equal(validSearch(report), true)
  assert.equal(scopeOf(calls[0].options), 'https://www.googleapis.com/auth/webmasters.readonly')
  assert.ok(calls.slice(1).every((c) => c.url.includes('/sites/https%3A%2F%2Fvanessaflowyoga.co.uk%2F/searchAnalytics/query')))
  const empty = async (url) => Response.json(String(url).includes('oauth2') ? {access_token: 't'} : {})
  assert.equal((await fetchSearchReport({config, fetchImpl: empty})).periods[28].totals.clicks, 0)
  await assert.rejects(fetchSearchReport({config, fetchImpl: google({fail: 'search'})}), /Restricted user/)
})

test('months: range, settling and the list across a year end', () => {
  assert.deepEqual(monthRange('2026-12', new Date('2027-01-05T05:40:00Z')), {startDate: '2026-12-01', endDate: '2026-12-31', settled: false})
  assert.equal(monthRange('2026-12', new Date('2027-01-06T05:40:00Z')).settled, true)
  assert.deepEqual(monthRange('2027-02', new Date('2027-02-10T05:40:00Z')), {startDate: '2027-02-01', endDate: '2027-02-09', settled: false})
  assert.deepEqual(monthsSince('2026-12', new Date('2027-02-01T05:40:00Z')), ['2026-12', '2027-01'])
})

test('history saves both sources and never fetches a settled month again', async () => {
  const now = new Date('2027-01-08T05:40:00Z')
  const first = await updateHistory({existing: null, ga4, search: config, fetchImpl: google(), now})
  assert.deepEqual(first.errors, [])
  assert.equal(validHistory(first.history), true)
  const [december, january] = first.history.months
  assert.deepEqual([december.month, december.settled, january.month, january.settled], ['2026-12', true, '2027-01', false])
  assert.equal(december.visitors.sessions, 50)
  assert.equal(december.visitors.purchaseValue, 70)
  assert.equal(december.search.queries[0].search, 'yoga clitheroe')
  const calls = []
  const second = await updateHistory({existing: first.history, ga4, search: config, fetchImpl: google({calls}), now})
  assert.deepEqual(second.history.months[0], december)
  assert.ok(calls.every((c) => !String(c.options.body).includes('2026-12-01')))
})

test('history: a failing source keeps saved figures and is retried', async () => {
  const now = new Date('2027-01-08T05:40:00Z')
  const existing = {schema_version: '1.0', months: [{month: '2026-12', settled: false, visitors: {sessions: 9}, search: {clicks: 7}}]}
  for (const [fail, kept, fresh] of [['search', 'search', 'visitors'], ['ga4', 'visitors', 'search']]) {
    const {history, errors} = await updateHistory({existing, ga4, search: config, fetchImpl: google({fail}), now})
    assert.equal(errors.length, 1)
    assert.deepEqual(history.months[0][kept], existing.months[0][kept])
    assert.notDeepEqual(history.months[0][fresh], existing.months[0][fresh])
    assert.equal(history.months[0].settled, false)
    assert.equal(history.months[1][kept], null)
  }
  await assert.rejects(updateHistory({existing: {schema_version: '9.0', months: []}, ga4, search: config, fetchImpl: google(), now}), /left alone/)
})

test('sample figures match the stored contracts', () => {
  assert.equal(validSearch(sampleSearch()), true)
  assert.equal(validHistory(sampleHistory()), true)
})
