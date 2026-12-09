/* Browser check results from GitHub Actions (scripts/browser-check.mjs in the
 * site repo) shown alongside the admin's own health checks.
 *
 * No shared secret: each workflow run sends a GitHub-signed OIDC token, and we
 * only accept one that GitHub signed for the site repo's Site health workflow
 * on main. Anything else is rejected before the body is read.
 *
 * Stored report shape (schema_version 1.0):
 *   {schema_version, checkedAt, runUrl, results:[{name, ok, detail}]}
 */
export const OIDC_ISSUER = 'https://token.actions.githubusercontent.com'
export const OIDC_AUDIENCE = 'vanessa-flow-yoga-admin'
export const REPOSITORY = 'vanessa-flow-yoga/vanessaflowyoga-site'
export const WORKFLOW = `${REPOSITORY}/.github/workflows/site-health.yml@refs/heads/main`
const SITE = 'https://vanessaflowyoga.co.uk'
const STALE_HOURS = 36
const MAX_RESULTS = 1500

const b64url = text => Buffer.from(text.replace(/-/g, '+').replace(/_/g, '/'), 'base64')

let jwksCache = null
async function githubKeys(request = fetch) {
  if (jwksCache && Date.now() - jwksCache.at < 3600000) return jwksCache.keys
  const response = await request(`${OIDC_ISSUER}/.well-known/jwks`, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw Error(`GitHub signing keys unavailable (HTTP ${response.status})`)
  const { keys } = await response.json()
  jwksCache = { at: Date.now(), keys }
  return keys
}

/* Returns the verified claims, or throws with a reason. */
export async function verifyGithubToken(token, { keys, request, now = Date.now() } = {}) {
  const parts = String(token || '').split('.')
  if (parts.length !== 3) throw Error('Not a signed token')
  const header = JSON.parse(b64url(parts[0]).toString('utf8'))
  if (header.alg !== 'RS256') throw Error('Unexpected signing algorithm')
  const jwk = (keys || await githubKeys(request)).find(k => k.kid === header.kid && k.kty === 'RSA')
  if (!jwk) throw Error('Unknown signing key')
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`))
  if (!valid) throw Error('Bad signature')
  const claims = JSON.parse(b64url(parts[1]).toString('utf8'))
  const seconds = Math.floor(now / 1000)
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if (claims.iss !== OIDC_ISSUER) throw Error('Wrong issuer')
  if (!audiences.includes(OIDC_AUDIENCE)) throw Error('Wrong audience')
  if (typeof claims.exp !== 'number' || claims.exp < seconds - 60) throw Error('Token expired')
  if (typeof claims.nbf === 'number' && claims.nbf > seconds + 60) throw Error('Token not yet valid')
  if (claims.repository !== REPOSITORY || claims.ref !== 'refs/heads/main' || claims.workflow_ref !== WORKFLOW) throw Error('Token is not from the site health workflow on main')
  return claims
}

const text = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/* Validates and normalises the posted body; throws with a reason. */
export function parseBrowserReport(body, claims, now = new Date()) {
  if (!body || !Array.isArray(body.results)) throw Error('Missing results')
  if (body.results.length > MAX_RESULTS) throw Error('Too many results')
  const results = body.results.map(item => {
    if (!item || typeof item.name !== 'string' || typeof item.ok !== 'boolean') throw Error('Malformed result')
    return { name: text(item.name, 200), ok: item.ok, detail: text(item.detail, 500) }
  })
  return {
    schema_version: '1.0',
    checkedAt: now.toISOString(),
    runUrl: `https://github.com/${REPOSITORY}/actions/runs/${encodeURIComponent(String(claims.run_id || ''))}`,
    results,
  }
}

/* Health-page rows (existing categories, so saved alert settings stay valid). */
export function category(name) {
  if (/form usable/i.test(name)) return 'forms'
  if (/tracking before cookie choice|page view sent after Accept all/i.test(name)) return 'cookies'
  if (/listed|filled|requests succeed|Instagram|Reviews|Events grid/i.test(name)) return 'integrations'
  if (/\(no cookie choice, phone\)/.test(name)) return 'mobile'
  return 'pages'
}

export function browserRows(browser, now = new Date()) {
  if (!browser) return [{ category: 'availability', name: 'Browser check', status: 'warn', detail: 'No browser check has reported yet. It runs daily from GitHub and after every website change.', url: `https://github.com/${REPOSITORY}/actions/workflows/site-health.yml` }]
  const rows = []
  const failures = browser.results.filter(item => !item.ok)
  const passed = browser.results.length - failures.length
  const ageHours = (now.getTime() - Date.parse(browser.checkedAt)) / 3600000
  rows.push({
    category: 'availability',
    name: 'Browser check',
    status: ageHours > STALE_HOURS ? 'fail' : failures.length ? 'fail' : 'pass',
    detail: ageHours > STALE_HOURS
      ? `Last reported ${Math.floor(ageHours)} hours ago. Check the GitHub workflow is still running.`
      : `${passed} passed, ${failures.length} failed in a real browser (with and without cookies, desktop and phone).`,
    url: browser.runUrl,
  })
  for (const item of failures) {
    const path = /^[A-Z].*? (\/[^\s(]*)/.exec(item.name)?.[1]
    rows.push({ category: category(item.name), name: `Browser: ${item.name}`, status: 'fail', detail: item.detail, url: path ? SITE + (path === '/' ? '/' : path) : browser.runUrl })
  }
  return rows
}

export function withBrowser(report, browser, now = new Date()) {
  if (!report) return report
  const results = [...report.results.filter(item => !item.name.startsWith('Browser')), ...browserRows(browser, now)]
  return { ...report, browserCheckedAt: browser?.checkedAt || null, results, summary: { pass: results.filter(r => r.status === 'pass').length, fail: results.filter(r => r.status === 'fail').length, warn: results.filter(r => r.status === 'warn').length } }
}
