// Extra site health checks added 9 Dec 2026 (see site/docs/admin-audit-2026-12-08.md):
// published changes reaching the site, certificate and domain expiry, the
// domain's email records, checkout links and the retreat Save my spot form.
// Each `judge…` function is pure and unit tested; the `check…` functions do
// the network calls and return health rows {category, name, status, detail, url}.
import tls from 'node:tls'

const SITE = 'https://vanessaflowyoga.co.uk'
const HOST = 'vanessaflowyoga.co.uk'
const REPO = 'vanessa-flow-yoga/vanessaflowyoga-site'
const DAY = 86400000
const row = (category, name, status, detail = '', url = '') => ({category, name, status, detail, url})
const get = (url, options = {}) => fetch(url, {redirect: 'follow', signal: AbortSignal.timeout(6000), headers: {'user-agent': 'VanessaFlowYoga-Health/2.0', ...(options.headers || {})}, ...options})
const dateText = (ms) => new Date(ms).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London'})

// ---- Published changes reaching the site ----------------------------------
// `compare` is GitHub's compare result from the live build's commit to main.
// Commits marked [skip netlify] or [skip ci] never build, so they don't count.
export const SKIP_BUILD = /\[(skip netlify|skip ci|ci skip|netlify skip)\]/i
export function judgeDeploy(version, compare, now = Date.now(), {graceMinutes = 20} = {}) {
  const name = 'Published changes reached the website'
  if (!version || !version.commit) return row('availability', name, 'warn', 'The website does not say which change it was built from yet. This clears after the next publish.', SITE + '/version.json')
  if (!compare || !Array.isArray(compare.commits)) return row('availability', name, 'warn', 'Could not compare the website with the latest published change.')
  if (compare.status === 'identical' || compare.status === 'behind') return row('availability', name, 'pass', 'The website is built from the latest change.')
  const waiting = compare.commits.filter((commit) => !SKIP_BUILD.test(commit.commit?.message || ''))
  if (!waiting.length) return row('availability', name, 'pass', 'The website is up to date (later changes were photo uploads that do not need a rebuild).')
  const oldest = Math.min(...waiting.map((commit) => Date.parse(commit.commit?.committer?.date || commit.commit?.author?.date || '') || now))
  const minutes = Math.round((now - oldest) / 60000)
  const first = (waiting[0].commit?.message || '').split('\n')[0].slice(0, 90)
  if (minutes < graceMinutes) return row('availability', name, 'pass', `${waiting.length} change${waiting.length === 1 ? ' is' : 's are'} being published now.`)
  return row('availability', name, 'fail', `${waiting.length} published change${waiting.length === 1 ? ' has' : 's have'} not reached the website after ${minutes} minutes (first: "${first}"). The Netlify build may have failed. Check the latest deploy in Netlify.`, 'https://app.netlify.com/')
}
export async function checkDeploy({token = process.env.VFY_GITHUB_CONTENT_TOKEN, branch = 'main', now = Date.now()} = {}) {
  let version = null
  try {const response = await get(`${SITE}/version.json?t=${now}`, {cache: 'no-store'}); if (response.ok) version = await response.json(); else response.body?.cancel()} catch {}
  if (!version?.commit || !/^[0-9a-f]{40}$/.test(version.commit)) return judgeDeploy(version, null, now)
  if (!token) return row('availability', 'Published changes reached the website', 'warn', 'The admin content connection is not set up, so the website cannot be compared with GitHub.')
  try {
    const response = await get(`https://api.github.com/repos/${REPO}/compare/${version.commit}...${encodeURIComponent(branch)}`, {headers: {Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json'}, redirect: 'error'})
    if (!response.ok) {response.body?.cancel(); return judgeDeploy(version, null, now)}
    return judgeDeploy(version, await response.json(), now)
  } catch {return judgeDeploy(version, null, now)}
}

// ---- Certificate and domain ----------------------------------------------
export function judgeCertificate(validTo, now = Date.now()) {
  const name = 'Security certificate (HTTPS) expiry'
  const expires = Date.parse(validTo)
  if (!Number.isFinite(expires)) return row('security', name, 'warn', 'Could not read the certificate expiry date.')
  const days = Math.floor((expires - now) / DAY)
  // Netlify renews about 30 days before expiry, so under 21 days means renewal is stuck.
  const status = days < 7 ? 'fail' : days < 21 ? 'warn' : 'pass'
  return row('security', name, status, `Expires ${dateText(expires)} (${days} days).${status === 'pass' ? '' : ' Netlify normally renews it automatically about 30 days before; check the domain settings in Netlify.'}`)
}
export function checkCertificate(host = HOST) {
  return new Promise((resolve) => {
    const socket = tls.connect({host, port: 443, servername: host, timeout: 6000}, () => {const cert = socket.getPeerCertificate(); socket.end(); resolve(judgeCertificate(cert?.valid_to))})
    socket.on('timeout', () => {socket.destroy(); resolve(row('security', 'Security certificate (HTTPS) expiry', 'warn', 'The certificate check timed out.'))})
    socket.on('error', (error) => resolve(row('security', 'Security certificate (HTTPS) expiry', 'warn', `Could not check the certificate: ${error.message}`)))
  })
}
export function judgeDomain(rdap, now = Date.now()) {
  const name = 'Domain name renewal'
  const expiry = rdap?.events?.find((event) => event.eventAction === 'expiration')?.eventDate
  const expires = Date.parse(expiry || '')
  if (!Number.isFinite(expires)) return row('availability', name, 'warn', 'Could not read the domain expiry date from the .uk registry.')
  const days = Math.floor((expires - now) / DAY)
  const status = days < 14 ? 'fail' : days < 45 ? 'warn' : 'pass'
  return row('availability', name, status, `vanessaflowyoga.co.uk is registered until ${dateText(expires)} (${days} days).${status === 'pass' ? '' : ' Renew it at 123-reg before then, or the website and email stop working.'}`)
}
export async function checkDomain() {
  try {const response = await get(`https://rdap.nominet.uk/uk/domain/${HOST}`); if (!response.ok) {response.body?.cancel(); return judgeDomain(null)} return judgeDomain(await response.json())}
  catch {return judgeDomain(null)}
}

// ---- The domain's email records --------------------------------------------
// Mail for the domain is Google Workspace (MX aspmx.l.google.com, Dec 2026).
export function judgeMail({mx = [], txt = [], dmarc = []} = {}) {
  const rows = []
  const google = mx.some((record) => /aspmx\.l\.google\.com\.?$/i.test(record))
  rows.push(row('availability', 'Email delivery records (MX)', !mx.length ? 'fail' : google ? 'pass' : 'warn',
    !mx.length ? 'The domain has no mail servers listed, so email to @vanessaflowyoga.co.uk is not delivered.' : google ? 'Email to @vanessaflowyoga.co.uk goes to Google.' : `Email now goes to ${mx.join(', ')}, not Google. Check this change was intended.`))
  const spf = txt.filter((record) => /^v=spf1\b/i.test(record))
  const spfProblem = !spf.length ? 'There is no SPF record, so other mail servers cannot confirm mail really comes from you.'
    : spf.length > 1 ? `There are ${spf.length} SPF records. Only one is allowed, so receiving servers treat both as broken and may send your mail to spam. Merge them into one record at 123-reg.`
    : google && !/include:_spf\.google\.com/i.test(spf[0]) ? 'The SPF record does not include Google (include:_spf.google.com), so mail sent from Gmail may be marked as spam.' : ''
  rows.push(row('availability', 'Email sender records (SPF)', spfProblem ? 'warn' : 'pass', spfProblem || 'One SPF record, including Google.'))
  rows.push(row('availability', 'Email policy record (DMARC)', dmarc.some((record) => /^v=DMARC1/i.test(record)) ? 'pass' : 'warn', dmarc.length ? 'DMARC record present.' : 'There is no DMARC record.'))
  return rows
}
async function dns(name, type) {
  const response = await get(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`, {headers: {accept: 'application/dns-json'}})
  if (!response.ok) throw Error(`DNS lookup failed (HTTP ${response.status})`)
  const data = await response.json()
  return (data.Answer || []).filter((answer) => answer.type === (type === 'MX' ? 15 : 16)).map((answer) => String(answer.data).replace(/^"|"$/g, '').replace(/"\s*"/g, ''))
}
export async function checkMail(host = HOST) {
  try {
    const [mx, txt, dmarc] = await Promise.all([dns(host, 'MX'), dns(host, 'TXT'), dns('_dmarc.' + host, 'TXT')])
    return judgeMail({mx: mx.map((record) => record.split(/\s+/).pop()), txt, dmarc})
  } catch (error) {return [row('availability', 'Email delivery records (MX)', 'warn', `Could not look up the email records: ${error.message}`)]}
}

// ---- Momence checkout links -------------------------------------------------
// A real product's short link (momence.com/m/<id>) redirects to its page, whose
// address carries the product name; a missing product does not redirect.
// Momence names include the price (for example "UNLIMITED V Flow: £72 ..."),
// so a different first £ amount is flagged for a look.
export function judgeCheckout(plan, finalUrl) {
  const label = plan.name || plan.id
  const name = `Checkout link: ${label}`
  const id = plan.product_id
  const hidden = !!plan.hidden
  if (!id) return row('integrations', name, hidden ? 'warn' : 'fail', 'No Momence product ID for this option.', plan.booking_url || '')
  let path = ''
  try {path = decodeURIComponent(new URL(finalUrl).pathname)} catch {}
  if (!new RegExp(`/${id}/?$`).test(path) || /^\/m\//.test(path)) return row('integrations', name, hidden ? 'warn' : 'fail', `Momence product ${id} was not found. The checkout button for "${label}" may lead to an error page.${hidden ? ' (This option is hidden on the website.)' : ''}`, plan.booking_url)
  const pounds = /£\s?([\d,]+(?:\.\d{2})?)/.exec(path)?.[1]
  if (pounds && Number(pounds.replace(/,/g, '')) !== Number(plan.amount)) return row('integrations', name, 'warn', `The Momence product name says £${pounds}, the website says £${plan.amount}. Check which is right.`, plan.booking_url)
  return row('integrations', name, 'pass', `Momence product ${id} found${pounds ? `, £${pounds}` : ''}.`, plan.booking_url)
}
export async function checkCheckouts(site = SITE) {
  let plans
  try {const response = await get(`${site}/content/prices.json`, {cache: 'no-store'}); plans = (await response.json()).plans} catch (error) {return [row('integrations', 'Checkout links', 'warn', `Could not read the published prices: ${error.message}`)]}
  return Promise.all((plans || []).map(async (plan) => {
    if (!/^\d+$/.test(String(plan.product_id || ''))) return judgeCheckout(plan, '')
    try {const response = await get(`https://momence.com/m/${plan.product_id}`); response.body?.cancel(); return judgeCheckout(plan, response.url)}
    catch (error) {return row('integrations', `Checkout link: ${plan.name || plan.id}`, 'warn', `Momence did not respond: ${error.message}`, plan.booking_url)}
  }))
}

// ---- Retreat Save my spot form ---------------------------------------------
// Every retreat has its own page, /retreats/<file name>, carrying the Netlify
// form "retreat-enquiry", and its thank-you page at /retreats/<file name>/thank-you.
// /retreats is always the general page (Momence form).
export function hasRetreatForm(html) {
  return /<form\b[^>]*\bname=["']retreat-enquiry["']/i.test(html) && /name=["']form-name["'][^>]*value=["']retreat-enquiry["']/i.test(html)
}
// Netlify shows a form's success page only when the action names the exact
// file (ending .html); otherwise visitors land on its plain "Thank you" page.
export function formActionProblem(action) {
  if (!action) return 'The form has no thank-you address'
  if (!/^\/[a-z0-9/_-]+\.html(\?[a-z0-9=&_-]*)?$/i.test(action)) return `The thank-you address ${action} does not end in .html, so Netlify shows its plain page instead`
  return ''
}
async function checkFormAction(html, site, pathname, get) {
  const action = /<form\b[^>]*\bname=["']retreat-enquiry["'][^>]*>/i.exec(html)?.[0].match(/\baction=["']([^"']*)["']/i)?.[1] || ''
  const name = `Save my spot thank-you page for ${pathname}`
  const problem = formActionProblem(action)
  if (problem) return row('forms', name, 'fail', problem, site + pathname)
  try {const response = await get(site + action); response.body?.cancel(); return row('forms', name, response.ok ? 'pass' : 'fail', response.ok ? action : `${action} returns HTTP ${response.status}`, site + action)}
  catch (error) {return row('forms', name, 'warn', error.message, site + action)}
}
export async function checkRetreatForms(site = SITE, request = get) {
  const rows = []
  let retreats = []
  try {
    const list = await (await request(`${site}/content/retreat-list.json`, {cache: 'no-store'})).json()
    retreats = (list.retreats || []).filter((retreat) => /^[a-z0-9-]+$/.test(retreat.slug || ''))
  } catch (error) {return [row('forms', 'Retreat page list', 'warn', `Could not read the retreat list: ${error.message}`)]}
  await Promise.all(retreats.map(async (retreat) => {
    const pathname = `/retreats/${retreat.slug}`
    const url = site + pathname
    const name = `Save my spot form on ${pathname}`
    try {
      const response = await request(url)
      const html = response.ok ? await response.text() : ''
      if (!response.ok) response.body?.cancel?.()
      rows.push(row('forms', name, response.ok && hasRetreatForm(html) ? 'pass' : 'fail', response.ok ? (hasRetreatForm(html) ? 'Submission and email receipt need a real test' : 'The form is missing from the page') : `HTTP ${response.status}`, url))
      if (response.ok && hasRetreatForm(html)) rows.push(await checkFormAction(html, site, pathname, request))
    } catch (error) {rows.push(row('forms', name, 'fail', error.message, url))}
  }))
  // With exactly one retreat live, the Retreats menu link goes straight to it.
  const live = retreats.filter((retreat) => retreat.live)
  if (live.length === 1) {
    const to = `/retreats/${live[0].slug}`
    try {
      const response = await request(site + '/')
      const html = response.ok ? await response.text() : ''
      const ok = html.includes(`<a href="${to}">Retreats<`)
      rows.push(row('forms', 'Retreats menu link goes to the live retreat', ok ? 'pass' : 'fail', ok ? to : `The home page menu does not link to ${to}`, site + '/'))
    } catch (error) {rows.push(row('forms', 'Retreats menu link goes to the live retreat', 'warn', error.message, site + '/'))}
  }
  return rows
}
