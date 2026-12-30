// Website stats for signed-in admins: GET returns the stored visitor,
// Google search and monthly figures, POST ?refresh=1 fetches fresh ones. Read-only towards Google.
import {getUser, verifyRequestOrigin} from '@netlify/identity'
import {ga4Config} from '../../lib/ga4.mjs'
import {readStats, refreshStats} from './marketing-store.mjs'

const response = (value, status = 200) => Response.json(value, {status, headers: {'Cache-Control': 'no-store'}})

export default async function handler(req) {
  const user = await getUser()
  if (!user) return response({error: 'Please sign in again.'}, 401)
  if (!user.roles?.includes('admin')) return response({error: 'Admin access required.'}, 403)
  try {
    const config = ga4Config()
    if (req.method === 'GET') {
      return response({configured: config.configured, missing: config.missing, ...await readStats()})
    }
    verifyRequestOrigin(req)
    if (req.method === 'POST' && new URL(req.url).searchParams.get('refresh') === '1') {
      const {ok, any} = await refreshStats()
      return response({configured: true, missing: [], ...await readStats(), message: ok ? 'Stats updated from Google.' : any ? 'Some stats updated. See the note below for what failed.' : 'Nothing could be updated. See the note below.'})
    }
    return response({error: 'Method not allowed.'}, 405)
  } catch (error) {
    return response({error: error?.message || 'Website stats are unavailable. Please try again.'}, 500)
  }
}
