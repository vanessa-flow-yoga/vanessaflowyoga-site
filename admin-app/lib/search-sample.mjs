// Made-up Google search figures and months for the local preview and tests
// only. Never shown on the hosted admin.
import {PERIODS} from './marketing-contract.mjs'
import {HISTORY_SCHEMA_VERSION, SEARCH_SCHEMA_VERSION, TARGET_SEARCHES} from './search-contract.mjs'

const line = (clicks, impressions, position, before = null) => ({clicks, impressions, ctr: impressions ? Math.round((clicks / impressions) * 10000) / 10000 : 0, position, before})

function period(days) {
  const n = (value) => Math.round(value * days / 28)
  const daily = Array.from({length: days}, (_, i) => ({date: new Date(Date.UTC(2026, 11, 28) - (days - i) * 86400000).toISOString().slice(0, 10), clicks: 8 + ((i * 17) % 13), impressions: 180 + ((i * 53) % 90)}))
  const {before: a, ...totals} = line(n(392), n(6100), 18.4), {before: b, ...previous} = line(n(341), n(5480), 20.1)
  const places = [[2.4, 2.9, 24, 160], [null, null, 0, 0], [1.6, 1.5, 11, 38], [6.8, 9.2, 2, 44], [8.1, null, 1, 31], [3.2, 5.6, 6, 29], [12.7, 14, 0, 18], [4.6, 4.8, 5, 52], [11.3, 17.4, 1, 36]]
  return {
    days, range: {start: daily[0].date, end: daily[days - 1].date}, totals, previous, daily,
    named: {brand: n(176), other: n(118)},
    targets: TARGET_SEARCHES.map((search, i) => ({search, clicks: n(places[i][2]), impressions: n(places[i][3]), position: places[i][0], before: places[i][1]})),
    queries: [
      {search: 'vanessa flow yoga', ...line(n(150), n(190), 1, 1)}, {search: 'yoga clitheroe', ...line(n(24), n(160), 2.4, 2.9)}, {search: 'yoga classes near me', ...line(n(16), n(210), 6.3, 7.8)},
      {search: 'hot yoga clitheroe', ...line(n(11), n(38), 1.6, 1.5)}, {search: 'garudasana benefits', ...line(n(2), n(140), 7.8, 12.4)}, {search: 'barre clitheroe', ...line(n(2), n(44), 6.8, 9.2)},
    ],
    easyWins: [
      {search: 'yoga classes near me', ...line(n(16), n(210), 6.3, 7.8), page: 'Homepage'}, {search: 'garudasana benefits', ...line(n(2), n(140), 7.8, 12.4), page: '/post/garudasana-four-convincing-benefits-of-eagle-pose-in-yoga-and-how-to-actually-do-it'},
      {search: 'barre clitheroe', ...line(n(2), n(44), 6.8, 9.2), page: '/classes'}, {search: 'yoga whalley', ...line(n(1), n(36), 11.3, 17.4), page: 'Homepage'},
    ],
    missedClicks: [{page: '/pregnancy-yoga-ribble-valley', ...line(n(4), n(310), 6.6, 7.1)}, {page: '/events', ...line(n(1), n(120), 5.2)}],
    pages: [
      {page: 'Homepage', ...line(n(248), n(2300), 9.4, 10.2)}, {page: '/classes', ...line(n(62), n(1240), 16.5, 18)}, {page: '/membership', ...line(n(30), n(290), 3.1, 3.4)},
      {page: '/intro-pass', ...line(n(18), n(350), 14.8, 21.8)}, {page: '/pregnancy-yoga-ribble-valley', ...line(n(4), n(310), 6.6, 7.1)},
    ],
    posts: [{page: '/post/garudasana-four-convincing-benefits-of-eagle-pose-in-yoga-and-how-to-actually-do-it', ...line(n(6), n(280), 8.1, 11)}, {page: '/post/savasana', ...line(n(1), n(190), 48.2, 56.4)}],
  }
}

export function sampleSearch() {
  return {schema_version: SEARCH_SCHEMA_VERSION, fetchedAt: '2026-12-30T05:40:00.000Z', siteUrl: 'https://vanessaflowyoga.co.uk/', periods: Object.fromEntries(PERIODS.map((days) => [days, period(days)]))}
}

export function sampleHistory() {
  const month = (name, settled, v, s) => ({month: name, settled, visitors: v && {sessions: v[0], users: v[1], newUsers: v[2], views: v[3], engagementRate: 0.6, bookingClicks: v[4], leads: v[5], purchases: v[6], purchaseValue: v[7]}, search: s && {clicks: s[0], impressions: s[1], ctr: Math.round((s[0] / s[1]) * 10000) / 10000, position: s[2], queries: [], pages: []}})
  return {schema_version: HISTORY_SCHEMA_VERSION, updatedAt: '2027-03-12T05:40:00.000Z', months: [
    month('2026-12', true, null, [38, 420, 24.1]),
    month('2027-01', true, [1520, 1080, 790, 4210, 232, 14, 31, 1240], [410, 6240, 19.8]),
    month('2027-02', true, [1390, 1010, 640, 3900, 221, 11, 26, 1105], [446, 6810, 17.5]),
    month('2027-03', false, [560, 430, 270, 1580, 94, 5, 12, 480], [171, 2650, 16.2]),
  ]}
}
