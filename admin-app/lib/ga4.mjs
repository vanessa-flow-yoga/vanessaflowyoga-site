// Read-only Google Analytics 4 Data API client for the admin's Website stats.
// Signs in as a Google service account (Viewer on the GA4 property only) with
// a short-lived token. No library: Node's crypto signs the token request.
// Settings live in the admin project's Netlify environment, never the repo:
//   GA4_PROPERTY_ID   numeric property id (not the G- measurement id)
//   GA4_CLIENT_EMAIL  the service account's email
//   GA4_PRIVATE_KEY   the service account's private key (\n escapes allowed)
import {createSign} from 'node:crypto'

const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'

export function ga4Config(env = process.env) {
  const propertyId = String(env.GA4_PROPERTY_ID || '').trim()
  const clientEmail = String(env.GA4_CLIENT_EMAIL || '').trim()
  const privateKey = String(env.GA4_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim()
  const missing = [!propertyId && 'GA4_PROPERTY_ID', !clientEmail && 'GA4_CLIENT_EMAIL', !privateKey && 'GA4_PRIVATE_KEY'].filter(Boolean)
  if (propertyId && !/^\d+$/.test(propertyId)) missing.push('GA4_PROPERTY_ID (numbers only, not the G- id)')
  return {propertyId, clientEmail, privateKey, configured: !missing.length, missing}
}

const b64url = (value) => Buffer.from(value).toString('base64url')

export function signedAssertion({clientEmail, privateKey}, now = Date.now(), scope = SCOPE) {
  const iat = Math.floor(now / 1000)
  const head = b64url(JSON.stringify({alg: 'RS256', typ: 'JWT'}))
  const claims = b64url(JSON.stringify({iss: clientEmail, scope, aud: TOKEN_URL, iat, exp: iat + 3600}))
  const signer = createSign('RSA-SHA256')
  signer.update(`${head}.${claims}`)
  return `${head}.${claims}.${signer.sign(privateKey).toString('base64url')}`
}

export async function accessToken(config, fetchImpl = fetch, scope = SCOPE) {
  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedAssertion(config, Date.now(), scope)}),
    signal: AbortSignal.timeout(15000),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.access_token) throw Error(`Google sign-in failed (${data.error_description || data.error || 'HTTP ' + response.status}). Check the service account key.`)
  return data.access_token
}

// Runs up to five reports in one call (the API's limit per batch).
export async function batchReports(config, token, requests, fetchImpl = fetch) {
  const response = await fetchImpl(`https://analyticsdata.googleapis.com/v1beta/properties/${config.propertyId}:batchRunReports`, {
    method: 'POST',
    headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
    body: JSON.stringify({requests}),
    signal: AbortSignal.timeout(30000),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = data.error?.message || 'HTTP ' + response.status
    if (response.status === 403) throw Error(`Google Analytics refused access (${detail}). Add the service account as a Viewer on the property.`)
    throw Error(`Google Analytics report failed (${detail}).`)
  }
  return data.reports || []
}

// Turns one API report into plain rows: {dimensionName: value, metricName: number, range}.
export function rowsOf(report) {
  const dims = (report.dimensionHeaders || []).map((h) => h.name)
  const mets = (report.metricHeaders || []).map((h) => h.name)
  return (report.rows || []).map((row) => {
    const out = {}
    dims.forEach((name, i) => { out[name] = row.dimensionValues?.[i]?.value ?? '' })
    mets.forEach((name, i) => { out[name] = Number(row.metricValues?.[i]?.value || 0) })
    return out
  })
}
