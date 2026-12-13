// Website stats screen: shows the stored Google Analytics report.
// Data comes from /.netlify/functions/admin-marketing (lib/marketing-report.mjs).
import {PERIODS, validReport} from '../lib/marketing-contract.mjs'
import {sampleReport} from '../lib/marketing-sample.mjs'

const API = '/.netlify/functions/admin-marketing'
let chosenDays = 28

function el(tag, className, text) {const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node}
const number = (value) => Math.round(value || 0).toLocaleString('en-GB')
const money = (value) => '£' + (value || 0).toLocaleString('en-GB', {minimumFractionDigits: 0, maximumFractionDigits: 2})
const percent = (value) => Math.round((value || 0) * 100) + '%'
const rate = (part, whole) => whole ? percent(part / whole) : '–'
const day = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})

async function call(options) {
  const response = await fetch(API + (options ? '?refresh=1' : ''), {credentials: 'same-origin', ...options})
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Error(data.error || 'Website stats are unavailable.')
  return data
}

function change(now, before, days) {
  const node = el('small', 'stat-change')
  if (!before) {node.textContent = `None in the ${days} days before`; return node}
  const diff = (now - before) / before
  node.textContent = `${diff >= 0 ? 'Up' : 'Down'} ${Math.abs(Math.round(diff * 100))}% on the ${days} days before`
  node.classList.add(diff >= 0 ? 'stat-change--up' : 'stat-change--down')
  return node
}

function tile(label, value, now, before, days, hint) {
  const card = el('div', 'stat-tile')
  card.append(el('span', '', label), el('strong', '', value), change(now, before, days))
  if (hint) card.append(el('small', 'muted', hint))
  return card
}

function panel(title, intro) {
  const section = el('section', 'panel stats-panel')
  section.appendChild(el('h2', '', title))
  if (intro) section.appendChild(el('p', 'muted', intro))
  return section
}

// columns: [heading, row => text, numeric?]
function table(columns, rows, empty = 'Nothing recorded in this period.') {
  if (!rows.length) return el('p', 'muted', empty)
  const wrap = el('div', 'stats-table-wrap')
  const t = el('table', 'stats-table')
  const head = el('tr')
  for (const [label, , numeric] of columns) head.appendChild(el('th', numeric ? 'num' : '', label))
  t.appendChild(el('thead')).appendChild(head)
  const body = el('tbody')
  for (const row of rows) {
    const tr = el('tr')
    for (const [, value, numeric] of columns) tr.appendChild(el('td', numeric ? 'num' : '', String(value(row))))
    body.appendChild(tr)
  }
  t.appendChild(body)
  wrap.appendChild(t)
  return wrap
}

function dailyChart(daily) {
  const max = Math.max(1, ...daily.map((d) => d.sessions))
  const chart = el('div', 'stats-bars')
  chart.setAttribute('role', 'img')
  chart.setAttribute('aria-label', `Visits per day, highest ${number(max)}`)
  for (const d of daily) {
    const bar = el('span', 'stats-bar')
    bar.style.height = Math.max(2, Math.round((d.sessions / max) * 100)) + '%'
    bar.title = `${day(d.date)}: ${number(d.sessions)} visits`
    chart.appendChild(bar)
  }
  const wrap = el('div', 'stats-chart')
  const axis = el('div', 'stats-axis')
  if (daily.length) axis.append(el('span', '', day(daily[0].date)), el('span', '', day(daily[daily.length - 1].date)))
  wrap.append(chart, axis)
  return wrap
}

function notConnected(content, data) {
  const box = el('div', 'health-overview health-overview--not-run')
  box.appendChild(el('strong', '', 'Google Analytics is not connected yet'))
  box.appendChild(el('p', '', 'Stats appear here once the admin can read your Google Analytics account. This is a one-off setup step for Charlie.'))
  if (data.missing?.length) box.appendChild(el('p', 'muted', 'Missing settings: ' + data.missing.join(', ')))
  content.appendChild(box)
}

function render(content, data, demo, reload) {
  const report = data.report
  const toolbar = el('div', 'health-toolbar stats-toolbar')
  const tabs = el('div', 'stats-periods')
  tabs.setAttribute('role', 'group')
  tabs.setAttribute('aria-label', 'Time period')
  for (const days of PERIODS) {
    const b = el('button', 'btn ' + (days === chosenDays ? 'btn--primary' : 'btn--soft'), `Last ${days} days`)
    b.type = 'button'
    b.setAttribute('aria-pressed', String(days === chosenDays))
    b.onclick = () => {chosenDays = days; reload(data)}
    tabs.appendChild(b)
  }
  const refresh = el('button', 'btn btn--plain', 'Update now')
  refresh.type = 'button'
  refresh.disabled = demo || !data.configured
  const feedback = el('div', 'health-feedback')
  feedback.setAttribute('role', 'status')
  refresh.onclick = async () => {
    refresh.disabled = true; refresh.textContent = 'Fetching from Google…'
    try {reload(await call({method: 'POST', headers: {'content-type': 'application/json'}, body: '{}'}))}
    catch (error) {feedback.textContent = error.message; refresh.disabled = false; refresh.textContent = 'Update now'}
  }
  toolbar.append(tabs, refresh)
  if (report?.fetchedAt) toolbar.appendChild(el('span', 'muted', `${demo ? 'Sample figures for the local preview. ' : ''}Updated ${new Date(report.fetchedAt).toLocaleString('en-GB', {dateStyle: 'medium', timeStyle: 'short'})}`))
  content.append(toolbar, feedback)

  if (!data.configured && !demo) {notConnected(content, data); return}
  if (data.lastError) content.appendChild(el('div', 'message message--error', `Last update failed (${new Date(data.lastError.at).toLocaleString('en-GB')}): ${data.lastError.message}`))
  if (!validReport(report)) {content.appendChild(el('p', 'muted', 'No stats stored yet. They update every morning, or press Update now.')); return}

  const p = report.periods[chosenDays], d = chosenDays
  content.appendChild(el('p', 'stats-note', `${day(p.range.start)} to ${day(p.range.end)}. Google Analytics only counts visitors who accept analytics cookies, so real numbers are higher. Use these to compare pages, sources and weeks, not as exact totals.${p.thresholded ? ' Google has hidden some very small numbers to protect visitors’ privacy.' : ''}`))

  const tiles = el('div', 'stats-tiles')
  tiles.append(
    tile('Visits', number(p.totals.sessions), p.totals.sessions, p.previous.sessions, d),
    tile('Visitors', number(p.totals.users), p.totals.users, p.previous.users, d, `${number(p.totals.newUsers)} new`),
    tile('Booking button clicks', number(p.actions.bookingClicks), p.actions.bookingClicks, p.previousActions.bookingClicks, d, `${rate(p.actions.bookingClicks, p.totals.sessions)} of visits`),
    tile('Purchases', number(p.actions.purchases), p.actions.purchases, p.previousActions.purchases, d, `${money(p.actions.purchaseValue)} recorded`),
    tile('Membership enquiries', number(p.actions.leads), p.actions.leads, p.previousActions.leads, d),
    tile('Engaged visits', percent(p.totals.engagementRate), p.totals.engagementRate, p.previous.engagementRate, d, 'Stayed 10 seconds or more, or viewed 2+ pages'),
  )
  content.appendChild(tiles)

  const trend = panel('Visits per day')
  trend.appendChild(dailyChart(p.daily))
  content.appendChild(trend)

  const actionCols = [['Booking clicks', (r) => number(r.bookingClicks), true], ['Purchases', (r) => number(r.purchases), true], ['Sales value', (r) => money(r.purchaseValue), true]]

  const sources = panel('Where visitors come from', 'Each visit counted once, by how it started.')
  sources.appendChild(table([['Source', (r) => r.name], ['Visits', (r) => number(r.sessions), true], ...actionCols], p.channels))
  content.appendChild(sources)

  const landing = panel('First page people see', 'The page each visit started on, and what those visits went on to do. Good for judging ad and post landing pages.')
  landing.appendChild(table([['Page', (r) => r.page], ['Visits', (r) => number(r.sessions), true], ['Engaged', (r) => rate(r.engaged, r.sessions), true], ['Click to book', (r) => rate(r.bookingClicks, r.sessions), true], ...actionCols], p.landing))
  content.appendChild(landing)

  const bookings = panel('Where people click to book', 'Clicks on any button or link that goes to Momence, by page.')
  bookings.appendChild(table([['On page', (r) => r.page], ['Goes to', (r) => r.product], ['Clicks', (r) => number(r.count), true]], p.bookings, 'No booking clicks recorded yet. These start counting from the day this feature went live.'))
  content.appendChild(bookings)

  const bought = panel('What people bought', 'Memberships and passes bought after a visit, recorded when Momence sends people back to the thank-you page.')
  bought.appendChild(table([['Product', (r) => r.product], ['Purchases', (r) => number(r.count), true], ['Value', (r) => money(r.value), true]], p.purchases))
  content.appendChild(bought)

  const forms = panel('Form enquiries', 'Forms sent from the website, counted by their thank-you page.')
  forms.appendChild(table([['Form', (r) => r.form], ['Sent', (r) => number(r.count), true]], p.forms))
  content.appendChild(forms)

  const campaigns = panel('Sources in detail', 'Ad campaigns show here when ad links carry campaign tags (utm_source, utm_medium, utm_campaign).')
  campaigns.appendChild(table([['Source', (r) => r.source], ['Type', (r) => r.medium], ['Campaign', (r) => r.campaign], ['Visits', (r) => number(r.sessions), true], ...actionCols], p.campaigns))
  content.appendChild(campaigns)

  const journeys = panel('Common next steps', 'Which page people opened next, from another page on the site.')
  journeys.appendChild(table([['From', (r) => r.from], ['Then', (r) => r.to], ['Times', (r) => number(r.count), true]], p.journeys))
  content.appendChild(journeys)

  const pages = panel('Most viewed pages')
  pages.appendChild(table([['Page', (r) => r.page], ['Views', (r) => number(r.views), true], ['Visitors', (r) => number(r.users), true]], p.pages))
  content.appendChild(pages)

  const split = el('div', 'stats-split')
  const devices = panel('Devices')
  devices.appendChild(table([['Device', (r) => r.device.charAt(0).toUpperCase() + r.device.slice(1)], ['Visits', (r) => number(r.sessions), true], ['Share', (r) => rate(r.sessions, p.totals.sessions), true]], p.devices))
  const towns = panel('Towns', 'Approximate, from the visitor’s internet connection.')
  towns.appendChild(table([['Town', (r) => r.city], ['Visits', (r) => number(r.sessions), true]], p.cities))
  split.append(devices, towns)
  content.appendChild(split)
}

export async function openMarketing(content, {demo}) {
  const head = content.firstElementChild
  const reload = (data) => {content.replaceChildren(head); render(content, data, demo, reload)}
  const data = demo ? {configured: true, missing: [], report: sampleReport(), lastError: null} : await call()
  reload(data)
}
