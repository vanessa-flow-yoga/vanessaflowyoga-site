// Read-only Google Search Console client for the admin's Website stats. Uses
// the same service account as lib/ga4.mjs (Restricted user on the site only).
//   GSC_SITE_URL  optional: which Search Console entry to read. Defaults to
//                 the website address; use sc-domain:... for a domain entry.
import {accessToken, ga4Config} from './ga4.mjs'

const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'
export const DEFAULT_SITE = 'https://vanessaflowyoga.co.uk/'

export function searchConfig(env = process.env) {
  const {clientEmail, privateKey} = ga4Config(env)
  return {clientEmail, privateKey, siteUrl: String(env.GSC_SITE_URL || '').trim() || DEFAULT_SITE, configured: !!(clientEmail && privateKey)}
}

export const searchToken = (config, fetchImpl = fetch) => accessToken(config, fetchImpl, SCOPE)

// One report. Rows come back as {keys, clicks, impressions, ctr, position}.
export async function searchQuery(config, token, body, fetchImpl = fetch) {
  const response = await fetchImpl(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(config.siteUrl)}/searchAnalytics/query`, {
    method: 'POST',
    headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
    body: JSON.stringify({type: 'web', ...body}),
    signal: AbortSignal.timeout(20000),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = data.error?.message || 'HTTP ' + response.status
    if (response.status === 403) throw Error(`Google Search Console refused access (${detail}). Add the service account as a Restricted user on the site.`)
    throw Error(`Google Search Console report failed (${detail}).`)
  }
  return data.rows || []
}
