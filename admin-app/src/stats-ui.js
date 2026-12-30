// Shared pieces of the Website stats screens: tiles, panels, tables, chart.
export function el(tag, className, text) {const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node}
export const number = (value) => Math.round(value || 0).toLocaleString('en-GB')
export const money = (value) => '£' + (value || 0).toLocaleString('en-GB', {minimumFractionDigits: 0, maximumFractionDigits: 2})
export const percent = (value) => Math.round((value || 0) * 100) + '%'
export const rate = (part, whole) => whole ? percent(part / whole) : '–'
export const day = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})

export function change(now, before, days) {
  const node = el('small', 'stat-change')
  if (!before) {node.textContent = `None in the ${days} days before`; return node}
  const diff = (now - before) / before
  node.textContent = `${diff >= 0 ? 'Up' : 'Down'} ${Math.abs(Math.round(diff * 100))}% on the ${days} days before`
  node.classList.add(diff >= 0 ? 'stat-change--up' : 'stat-change--down')
  return node
}

export function tile(label, value, now, before, days, hint) {
  const card = el('div', 'stat-tile')
  card.append(el('span', '', label), el('strong', '', value), change(now, before, days))
  if (hint) card.append(el('small', 'muted', hint))
  return card
}

export function panel(title, intro) {
  const section = el('section', 'panel stats-panel')
  section.appendChild(el('h2', '', title))
  if (intro) section.appendChild(el('p', 'muted', intro))
  return section
}

// columns: [heading, row => text, numeric?]
export function table(columns, rows, empty = 'Nothing recorded in this period.') {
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

export function dailyChart(daily, field = 'sessions', noun = 'visits') {
  const max = Math.max(1, ...daily.map((d) => d[field]))
  const chart = el('div', 'stats-bars')
  chart.setAttribute('role', 'img')
  chart.setAttribute('aria-label', `${noun.charAt(0).toUpperCase() + noun.slice(1)} per day, highest ${number(max)}`)
  for (const d of daily) {
    const bar = el('span', 'stats-bar')
    bar.style.height = Math.max(2, Math.round((d[field] / max) * 100)) + '%'
    bar.title = `${day(d.date)}: ${number(d[field])} ${noun}`
    chart.appendChild(bar)
  }
  const wrap = el('div', 'stats-chart')
  const axis = el('div', 'stats-axis')
  if (daily.length) axis.append(el('span', '', day(daily[0].date)), el('span', '', day(daily[daily.length - 1].date)))
  wrap.append(chart, axis)
  return wrap
}
