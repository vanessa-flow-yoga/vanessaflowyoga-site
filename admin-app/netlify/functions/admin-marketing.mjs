// Website stats for signed-in admins: GET returns the stored GA4 report,
// POST ?refresh=1 fetches a fresh one. Read-only towards Google.
import {getUser, verifyRequestOrigin} from '@netlify/identity'
import {ga4Config} from '../../lib/ga4.mjs'
import {readMarketing, readMarketingError, refreshMarketing} from './marketing-store.mjs'

const response = (value, status = 200) => Response.json(value, {status, headers: {'Cache-Control': 'no-store'}})

export default async function handler(req) {
  const user = await getUser()
  if (!user) return response({error: 'Please sign in again.'}, 401)
  if (!user.roles?.includes('admin')) return response({error: 'Admin access required.'}, 403)
  try {
    const config = ga4Config()
    if (req.method === 'GET') {
      const [report, lastError] = await Promise.all([readMarketing(), readMarketingError()])
      return response({configured: config.configured, missing: config.missing, report: report || null, lastError: lastError || null})
    }
    verifyRequestOrigin(req)
    if (req.method === 'POST' && new URL(req.url).searchParams.get('refresh') === '1') {
      const report = await refreshMarketing()
      return response({configured: true, missing: [], report, lastError: null, message: 'Stats updated from Google Analytics.'})
    }
    return response({error: 'Method not allowed.'}, 405)
  } catch (error) {
    return response({error: error?.message || 'Website stats are unavailable. Please try again.'}, 500)
  }
}
