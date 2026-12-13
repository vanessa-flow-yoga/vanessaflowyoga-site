// Made-up figures for the local preview and tests only. Never shown on the
// hosted admin, which always reads the stored Google Analytics report.
import {MARKETING_SCHEMA_VERSION, PERIODS} from './marketing-contract.mjs'

function period(days) {
  const f = days / 28
  const n = (value) => Math.max(0, Math.round(value * f))
  const daily = Array.from({length: days}, (_, i) => {
    const date = new Date(Date.UTC(2026, 11, 13) - (days - i) * 86400000)
    return {date: date.toISOString().slice(0, 10), sessions: 30 + ((i * 37) % 41) + (date.getUTCDay() === 1 ? 25 : 0)}
  })
  return {
    days, range: {start: daily[0].date, end: daily[days - 1].date}, thresholded: false,
    totals: {sessions: n(1240), users: n(910), newUsers: n(640), views: n(3480), engagementRate: 0.62},
    previous: {sessions: n(1105), users: n(850), newUsers: n(600), views: n(3100), engagementRate: 0.58},
    actions: {bookingClicks: n(186), leads: n(9), purchases: n(21), purchaseValue: n(21) * 38},
    previousActions: {bookingClicks: n(150), leads: n(11), purchases: n(17), purchaseValue: n(17) * 36},
    daily,
    channels: [
      {name: 'Google and other search', sessions: n(520), engaged: n(340), bookingClicks: n(80), leads: n(4), purchases: n(9), purchaseValue: n(9) * 35},
      {name: 'Paid social ads', sessions: n(310), engaged: n(160), bookingClicks: n(52), leads: n(2), purchases: n(7), purchaseValue: n(7) * 35},
      {name: 'Typed in or bookmarked', sessions: n(240), engaged: n(170), bookingClicks: n(38), leads: n(2), purchases: n(4), purchaseValue: n(4) * 52},
      {name: 'Social media (unpaid)', sessions: n(130), engaged: n(70), bookingClicks: n(14), leads: n(1), purchases: n(1), purchaseValue: n(1) * 35},
      {name: 'Google Maps', sessions: n(40), engaged: n(30), bookingClicks: n(2), leads: 0, purchases: 0, purchaseValue: 0},
    ],
    campaigns: [
      {source: 'google', medium: 'organic', campaign: '(organic)', sessions: n(500), bookingClicks: n(78), leads: n(4), purchases: n(9), purchaseValue: n(9) * 35},
      {source: 'facebook', medium: 'paid', campaign: 'intro-pass-winter', sessions: n(210), bookingClicks: n(40), leads: n(1), purchases: n(6), purchaseValue: n(6) * 35},
      {source: '(direct)', medium: '(none)', campaign: '(direct)', sessions: n(240), bookingClicks: n(38), leads: n(2), purchases: n(4), purchaseValue: n(4) * 52},
      {source: 'instagram', medium: 'paid', campaign: 'intro-pass-winter', sessions: n(100), bookingClicks: n(12), leads: n(1), purchases: n(1), purchaseValue: n(1) * 35},
    ],
    landing: [
      {page: 'Homepage', sessions: n(480), engaged: n(300), bookingClicks: n(70), leads: n(3), purchases: n(6), purchaseValue: n(6) * 40},
      {page: '/intro-pass', sessions: n(300), engaged: n(170), bookingClicks: n(64), leads: 0, purchases: n(9), purchaseValue: n(9) * 35},
      {page: '/pregnancy-yoga-ribble-valley', sessions: n(120), engaged: n(90), bookingClicks: n(22), leads: 0, purchases: n(2), purchaseValue: n(2) * 55},
      {page: '/post/hot-yoga-benefits', sessions: n(95), engaged: n(40), bookingClicks: n(3), leads: 0, purchases: 0, purchaseValue: 0},
      {page: '/retreats/siesta-soul-retreat', sessions: n(60), engaged: n(48), bookingClicks: 0, leads: 0, purchases: 0, purchaseValue: 0},
    ],
    pages: [
      {page: 'Homepage', views: n(980), users: n(620)}, {page: '/classes', views: n(520), users: n(330)}, {page: '/intro-pass', views: n(410), users: n(300)},
      {page: '/membership', views: n(360), users: n(250)}, {page: '/pregnancy-yoga-ribble-valley', views: n(190), users: n(130)},
    ],
    bookings: [
      {page: '/intro-pass', product: '21-day intro pass', count: n(58)}, {page: 'Homepage', product: 'Momence timetable', count: n(44)},
      {page: '/membership', product: 'Unlimited V Flow', count: n(21)}, {page: '/pregnancy-yoga-ribble-valley', product: 'A class or event', count: n(19)},
      {page: '/membership', product: '10-class pack', count: n(12)}, {page: 'Homepage', product: 'Gift cards', count: n(6)},
    ],
    journeys: [
      {from: 'Homepage', to: '/classes', count: n(210)}, {from: 'Homepage', to: '/membership', count: n(160)}, {from: '/classes', to: '/membership', count: n(90)},
      {from: '/membership', to: '/intro-pass', count: n(70)}, {from: 'Homepage', to: '/pregnancy-yoga-ribble-valley', count: n(40)},
    ],
    forms: [{form: 'Contact form', count: n(14)}, {form: 'Membership enquiry', count: n(9)}, {form: 'Retreat: Save my spot', count: n(5)}],
    purchases: [{product: '21-day intro pass', count: n(16), value: n(16) * 35}, {product: 'Unlimited V Flow', count: n(3), value: n(3) * 72}, {product: 'Limited V Flow', count: n(2), value: n(2) * 52}],
    devices: [{device: 'mobile', sessions: n(870)}, {device: 'desktop', sessions: n(330)}, {device: 'tablet', sessions: n(40)}],
    cities: [{city: 'Clitheroe', sessions: n(410)}, {city: 'Blackburn', sessions: n(150)}, {city: 'Whalley', sessions: n(90)}, {city: 'Manchester', sessions: n(70)}],
  }
}

export function sampleReport() {
  return {schema_version: MARKETING_SCHEMA_VERSION, fetchedAt: '2026-12-13T05:40:00.000Z', periods: Object.fromEntries(PERIODS.map((days) => [days, period(days)]))}
}
