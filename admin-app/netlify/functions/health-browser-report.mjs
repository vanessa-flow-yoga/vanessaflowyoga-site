/* Receives browser check results from the site repo's Site health workflow.
 * Public endpoint, but only a GitHub-signed token for that workflow on main is
 * accepted (see lib/health-browser.mjs). No secrets to configure. */
import {verifyGithubToken,parseBrowserReport} from '../../lib/health-browser.mjs'
import {writeBrowserReport} from './health-store.mjs'

const MAX_BYTES = 400000
const reply = (value, status = 200) => Response.json(value, {status, headers: {'Cache-Control': 'no-store'}})

export default async function handler(req) {
  if (req.method !== 'POST') return reply({error: 'POST only'}, 405)
  let claims
  try {
    claims = await verifyGithubToken((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''))
  } catch (error) {
    return reply({error: `Not accepted: ${error.message}`}, 401)
  }
  try {
    const body = await req.text()
    if (body.length > MAX_BYTES) return reply({error: 'Report too large'}, 413)
    const report = parseBrowserReport(JSON.parse(body), claims)
    await writeBrowserReport(report)
    return reply({saved: report.results.length, checkedAt: report.checkedAt})
  } catch (error) {
    return reply({error: `Report rejected: ${error.message}`}, 400)
  }
}
