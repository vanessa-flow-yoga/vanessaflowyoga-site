// Daily Website stats refresh (schedule in admin-app/netlify.toml). Skips
// quietly until Google Analytics is connected.
import {ga4Config} from '../../lib/ga4.mjs'
import {refreshMarketing} from './marketing-store.mjs'

export default async function handler() {
  if (!ga4Config().configured) return
  await refreshMarketing()
}
