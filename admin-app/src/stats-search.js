// Google search and Month by month views of the Website stats screen.
import {validHistory, validSearch} from '../lib/search-contract.mjs'
import {dailyChart, day, el, money, number, panel, table, tile} from './stats-ui.js'

const share = (value) => ((value || 0) * 100).toLocaleString('en-GB', {maximumFractionDigits: 1}) + '%'
const place = (value) => value === null || value === undefined ? '–' : value.toLocaleString('en-GB', {minimumFractionDigits: 1, maximumFractionDigits: 1})
const googlePage = (value) => value === null ? 'Not seen yet' : value <= 10.4 ? 'Page 1' : `Page ${Math.ceil(value / 10)}`

// Position 1 is the top of Google, so a smaller number is better.
function moved(now, before) {
  if (now === null) return '–'
  if (before === null) return 'New'
  const diff = Math.round((before - now) * 10) / 10
  return Math.abs(diff) < 0.5 ? 'Same' : `${diff > 0 ? 'Up' : 'Down'} ${Math.abs(diff).toLocaleString('en-GB')}`
}

const CLICKS = ['Clicks', (r) => number(r.clicks), true]
const SEEN = ['Times seen', (r) => number(r.impressions), true]
const CTR = ['Clicked', (r) => share(r.ctr), true]
const POSITION = ['Position', (r) => place(r.position), true]
const MOVED = ['Change', (r) => moved(r.position, r.before), true]

function positionTile(now, before, days) {
  const card = tile('Average position', place(now), 0, 0, days, '1 is the top of Google')
  const note = card.querySelector('.stat-change'), text = moved(now, before)
  note.textContent = now === null || before === null ? `Not seen in the ${days} days before` : text === 'Same' ? `Same as the ${days} days before` : `${text} on the ${days} days before`
  if (before !== null && /^Up/.test(text)) note.classList.add('stat-change--up')
  if (before !== null && /^Down/.test(text)) note.classList.add('stat-change--down')
  return card
}

export function renderSearch(content, report, days) {
  if (!validSearch(report)) {content.appendChild(el('p', 'muted', 'No Google search figures stored yet. They update every morning, or press Update now.')); return}
  const p = report.periods[days]
  const add = (title, intro, ...nodes) => {const section = panel(title, intro); section.append(...nodes); content.appendChild(section)}
  content.appendChild(el('p', 'stats-note', `${day(p.range.start)} to ${day(p.range.end)}. Google finishes counting about three days late. These figures cover everyone who saw the website in Google’s normal results, whether or not they accept cookies. They do not include the map listing.`))

  const tiles = el('div', 'stats-tiles stats-tiles--four')
  tiles.append(
    tile('Clicks from Google', number(p.totals.clicks), p.totals.clicks, p.previous.clicks, days),
    tile('Times seen', number(p.totals.impressions), p.totals.impressions, p.previous.impressions, days),
    tile('Clicked when seen', share(p.totals.ctr), p.totals.ctr, p.previous.ctr, days),
    positionTile(p.totals.position, p.previous.position, days),
  )
  content.appendChild(tiles)

  add('Searches we want to win', 'Where the website appears for the searches that matter most. Similar wording is counted together.',
    table([['Search', (r) => r.search], ['Where', (r) => googlePage(r.position)], POSITION, MOVED, SEEN, CLICKS], p.targets))
  add('Easy wins', 'Searches where the website is close to the top. Improving the page shown could bring more visits.',
    table([['Search', (r) => r.search], ['Page shown', (r) => r.page || '–'], POSITION, MOVED, SEEN, CLICKS], p.easyWins, 'None yet. A search appears here once enough people have seen the website for it.'))
  add('Missed clicks', 'Pages people see on the first page of Google but rarely choose. A clearer title or description may help.',
    table([['Page', (r) => r.page], SEEN, CLICKS, CTR, POSITION], p.missedClicks, 'None yet. A page appears here once enough people have seen it.'))
  add('Clicks per day', '', dailyChart(p.daily, 'clicks', 'clicks'))
  add('What people searched', `${number(p.named.brand)} clicks came from people who already knew Vanessa’s name and ${number(p.named.other)} from other searches. Google leaves out rare searches, so these do not add up to the total.`,
    table([['Search', (r) => r.search], CLICKS, SEEN, CTR, POSITION, MOVED], p.queries))
  add('Pages found on Google', '', table([['Page', (r) => r.page], CLICKS, SEEN, CTR, POSITION, MOVED], p.pages))
  add('Blog posts found on Google', '', table([['Post', (r) => r.page], CLICKS, SEEN, CTR, POSITION], p.posts, 'No blog posts were seen on Google in this period.'))
}

const monthName = (month) => new Date(month + '-15T12:00:00Z').toLocaleDateString('en-GB', {month: 'long', year: 'numeric'})

export function renderHistory(content, history) {
  if (!validHistory(history) || !history.months.length) {content.appendChild(el('p', 'muted', 'No months saved yet. They update every morning, or press Update now.')); return}
  content.appendChild(el('p', 'stats-note', 'Each month is saved here for good. A month marked “so far” is still being counted. A dash means that figure has not been read from Google. December 2026 is a part month, because counting began in its last few days.'))
  const months = [...history.months].reverse()
  const name = ['Month', (m) => monthName(m.month) + (m.settled ? '' : ' (so far)')]
  const value = (source, field, show = number) => (m) => m[source] ? show(m[source][field]) : '–'
  const visitors = panel('Website visitors', 'Only visitors who accept analytics cookies.')
  visitors.appendChild(table([name, ['Visits', value('visitors', 'sessions'), true], ['Visitors', value('visitors', 'users'), true], ['Booking clicks', value('visitors', 'bookingClicks'), true], ['Purchases', value('visitors', 'purchases'), true], ['Sales value', value('visitors', 'purchaseValue', money), true], ['Enquiries', value('visitors', 'leads'), true]], months))
  const search = panel('Google search', 'Everyone who saw the website in Google’s normal results.')
  search.appendChild(table([name, ['Clicks', value('search', 'clicks'), true], ['Times seen', value('search', 'impressions'), true], ['Clicked', value('search', 'ctr', share), true], ['Position', value('search', 'position', place), true]], months))
  content.append(visitors, search)
}
