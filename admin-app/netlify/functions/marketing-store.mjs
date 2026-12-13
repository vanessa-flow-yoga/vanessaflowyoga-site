// Private storage for Website stats on the admin project (Netlify Blobs).
// Holds only the last GA4 report (aggregate counts, no visitor-level data)
// and the last refresh error. Separate from the `vfy-health` store.
import {getStore} from '@netlify/blobs'
import {ga4Config} from '../../lib/ga4.mjs'
import {fetchMarketingReport} from '../../lib/marketing-report.mjs'

const store = () => getStore({name: 'vfy-marketing', consistency: 'strong'})
export async function readMarketing() {return await store().get('report', {type: 'json'})}
export async function readMarketingError() {return await store().get('last-error', {type: 'json'})}

// Product names come from the published pricing file, so booking clicks and
// purchases show "21-day intro pass" rather than a Momence number.
async function publishedPlans() {
  try {
    const response = await fetch('https://vanessaflowyoga.co.uk/content/prices.json?stats=' + Date.now(), {cache: 'no-store', signal: AbortSignal.timeout(10000)})
    return response.ok ? (await response.json()).plans || [] : []
  } catch {return []}
}

export async function refreshMarketing() {
  const config = ga4Config()
  if (!config.configured) throw Error('Google Analytics is not connected yet. Missing: ' + config.missing.join(', ') + '.')
  try {
    const report = await fetchMarketingReport({config, plans: await publishedPlans()})
    await store().setJSON('report', report)
    await store().delete('last-error')
    return report
  } catch (error) {
    await store().setJSON('last-error', {at: new Date().toISOString(), message: error?.message || 'Unknown error'})
    throw error
  }
}
