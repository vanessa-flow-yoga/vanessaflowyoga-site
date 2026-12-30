// Website stats screen: visitors, Google search and month by month.
// Data comes from /.netlify/functions/admin-marketing (lib/marketing-report.mjs,
// lib/search-report.mjs, lib/stats-history.mjs).
import {PERIODS, validReport} from '../lib/marketing-contract.mjs'
import {sampleReport} from '../lib/marketing-sample.mjs'
import {sampleHistory, sampleSearch} from '../lib/search-sample.mjs'
import {day, dailyChart, el, money, number, panel, percent, rate, table, tile} from './stats-ui.js'
import {renderHistory, renderSearch} from './stats-search.js'

const API = '/.netlify/functions/admin-marketing'
const VIEWS = [['visitors', 'Visitors'], ['search', 'Google search'], ['history', 'Month by month']]
let chosenDays = 28
let chosenView = 'visitors'

async function call(options) {
  const response = await fetch(API + (options ? '?refresh=1' : ''), {credentials: 'same-origin', ...options})
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Error(data.error || 'Website stats are unavailable.')
  return data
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
  const views = el('div', 'stats-views')
  views.setAttribute('role', 'group')
  views.setAttribute('aria-label', 'Stats to show')
  for (const [id, label] of VIEWS) {
    const b = el('button', 'stats-view' + (id === chosenView ? ' stats-view--on' : ''), label)
    b.type = 'button'
    b.setAttribute('aria-pressed', String(id === chosenView))
    b.onclick = () => {chosenView = id; reload(data); content.querySelector('.stats-view--on')?.focus()}
    views.appendChild(b)
  }
  content.appendChild(views)
  const toolbar = el('div', 'health-toolbar stats-toolbar')
  const tabs = el('div', 'stats-periods')
  tabs.setAttribute('role', 'group')
  tabs.setAttribute('aria-label', 'Time period')
  if (chosenView === 'history') tabs.hidden = true
  else for (const days of PERIODS) {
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
  const updated = {visitors: report?.fetchedAt, search: data.search?.fetchedAt, history: data.history?.updatedAt}[chosenView]
  if (updated) toolbar.appendChild(el('span', 'muted', `${demo ? 'Sample figures for the local preview. ' : ''}Updated ${new Date(updated).toLocaleString('en-GB', {dateStyle: 'medium', timeStyle: 'short'})}`))
  content.append(toolbar, feedback)

  if (!data.configured && !demo) {notConnected(content, data); return}
  if (data.message) feedback.textContent = data.message
  const failed = (error) => error && content.appendChild(el('div', 'message message--error', `Last update failed (${new Date(error.at).toLocaleString('en-GB')}): ${error.message}`))
  if (chosenView === 'search') {failed(data.searchError); renderSearch(content, data.search, chosenDays); return}
  if (chosenView === 'history') {failed(data.historyError); renderHistory(content, data.history); return}
  failed(data.lastError)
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
  const data = demo ? {configured: true, missing: [], report: sampleReport(), search: sampleSearch(), history: sampleHistory()} : await call()
  reload(data)
}
