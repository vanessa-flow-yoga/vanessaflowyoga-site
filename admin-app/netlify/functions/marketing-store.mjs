// Private storage for Website stats on the admin project (Netlify Blobs).
// Holds the last GA4 report, the last Google search report, the monthly history
// (aggregate counts, no visitor-level data) and the last refresh errors. Separate from the `vfy-health` store.
import {getStore} from '@netlify/blobs'
import {ga4Config} from '../../lib/ga4.mjs'
import {fetchMarketingReport} from '../../lib/marketing-report.mjs'
import {searchConfig} from '../../lib/search-console.mjs'
import {fetchSearchReport} from '../../lib/search-report.mjs'
import {updateHistory} from '../../lib/stats-history.mjs'

const store = () => getStore({name: 'vfy-marketing', consistency: 'strong'})
const read = (key) => store().get(key, {type: 'json'})

// Everything the screen shows. A source that has never been read is null.
export async function readStats() {
  const [report, lastError, search, searchError, history, historyError] = await Promise.all(['report', 'last-error', 'search', 'search-error', 'history', 'history-error'].map(read))
  return {report: report || null, lastError: lastError || null, search: search || null, searchError: searchError || null, history: history || null, historyError: historyError || null}
}

// Product names come from the published pricing file, so booking clicks and
// purchases show "21-day intro pass" rather than a Momence number.
async function publishedPlans() {
  try {
    const response = await fetch('https://vanessaflowyoga.co.uk/content/prices.json?stats=' + Date.now(), {cache: 'no-store', signal: AbortSignal.timeout(10000)})
    return response.ok ? (await response.json()).plans || [] : []
  } catch {return []}
}

async function keep(key, errorKey, work) {
  try {
    await store().setJSON(key, await work())
    await store().delete(errorKey)
    return true
  } catch (error) {
    await store().setJSON(errorKey, {at: new Date().toISOString(), message: error?.message || 'Unknown error'})
    return false
  }
}

// Refreshes visitors, Google search and the monthly history side by side. One
// failing never stops or overwrites the others; its error is stored and shown.
export async function refreshStats() {
  const ga4 = ga4Config(), search = searchConfig()
  if (!ga4.configured) throw Error('Google Analytics is not connected yet. Missing: ' + ga4.missing.join(', ') + '.')
  const results = await Promise.all([
    keep('report', 'last-error', async () => fetchMarketingReport({config: ga4, plans: await publishedPlans()})),
    keep('search', 'search-error', () => fetchSearchReport({config: search})),
    refreshHistory(ga4, search),
  ])
  return {ok: results.every(Boolean), any: results.some(Boolean)}
}

// The history is only ever added to: if the saved copy cannot be read, stop
// rather than replace it.
async function refreshHistory(ga4, search) {
  try {
    const {history, errors} = await updateHistory({existing: await read('history'), ga4, search})
    await store().setJSON('history', history)
    if (errors.length) throw Error(errors.join(' '))
    await store().delete('history-error')
    return true
  } catch (error) {
    await store().setJSON('history-error', {at: new Date().toISOString(), message: error?.message || 'Unknown error'})
    return false
  }
}
