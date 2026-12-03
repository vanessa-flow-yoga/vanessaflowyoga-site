#!/usr/bin/env node
/* Sends browser-check results to the admin's Site health page. Authenticates
 * with a GitHub Actions OIDC token (the workflow needs `id-token: write`); the
 * admin accepts only tokens GitHub signed for this repo's Site health workflow
 * on main, so there is no shared secret to store or rotate. */
import fs from 'node:fs'

const ADMIN = process.env.HEALTH_ADMIN_URL || 'https://admin.vanessaflowyoga.co.uk'
const AUDIENCE = 'vanessa-flow-yoga-admin'
const report = JSON.parse(fs.readFileSync(process.argv[2] || 'browser-report.json', 'utf8'))

const { ACTIONS_ID_TOKEN_REQUEST_URL: tokenUrl, ACTIONS_ID_TOKEN_REQUEST_TOKEN: tokenAuth } = process.env
if (!tokenUrl || !tokenAuth) throw Error('No GitHub identity token available: the workflow needs "id-token: write".')
const tokenResponse = await fetch(`${tokenUrl}&audience=${AUDIENCE}`, { headers: { authorization: `bearer ${tokenAuth}` }, signal: AbortSignal.timeout(15000) })
if (!tokenResponse.ok) throw Error(`GitHub identity token request failed: HTTP ${tokenResponse.status}`)
const { value: token } = await tokenResponse.json()

const response = await fetch(`${ADMIN}/.netlify/functions/health-browser-report`, {
  method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ results: report.results }),
  signal: AbortSignal.timeout(20000),
})
const text = await response.text()
if (!response.ok) throw Error(`Admin did not accept the browser results: HTTP ${response.status} ${text.slice(0, 200)}`)
process.stdout.write(`Admin Site health updated: ${text}\n`)
