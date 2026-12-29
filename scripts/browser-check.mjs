#!/usr/bin/env node
/* Browser health check: loads the live site the way a visitor does and checks
 * what the plain HTML audit (health-check.cjs) cannot see, because it only
 * appears once the page's scripts run and the layout is drawn:
 *   - live Momence/Behold content actually rendered (pregnancy blocks, events,
 *     reviews, Instagram) rather than an empty-state message
 *   - every form present and usable, whatever the visitor chose on the cookie banner
 *   - buttons not covered by anything (e.g. an invisible layer over the hero)
 *   - no JavaScript errors, no failed Momence/Behold requests
 * Runs as a visitor who ignores the cookie banner (desktop and phone) and as one
 * who accepts all cookies. Read-only: never submits a form or books anything.
 *
 * Added 3 Dec 2026 after two silent breakages: Momence started rejecting the
 * schedule request (pregnancy blocks and events went blank) and the retreat
 * early bird form was hidden from anyone who had not accepted cookies.
 *
 * Results are appended to HEALTH_REPORT_PATH in the same shape as
 * health-check.cjs, and sent to the admin, whose monitors email new failures.
 */
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const SITE = (process.env.HEALTH_SITE_URL || 'https://vanessaflowyoga.co.uk').replace(/\/$/, '')
const CHANNEL = process.env.BROWSER_CHANNEL || undefined // 'chrome' to use a local Chrome
const CONCURRENCY = Number(process.env.BROWSER_CONCURRENCY || 4)
const results = []

function record(name, ok, detail = '') {
  detail = String(detail).replace(/\s+/g, ' ').trim()
  results.push({ name, ok, detail })
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}\n`)
}

const VISITORS = {
  'no cookie choice, desktop': { viewport: { width: 1366, height: 860 }, accept: false },
  'no cookie choice, phone': { viewport: { width: 390, height: 844 }, accept: false, isMobile: true, hasTouch: true },
  // Meta's pixel ignores browsers that say they are headless, so this visitor
  // presents a normal Chrome identity.
  'all cookies accepted, desktop': { viewport: { width: 1366, height: 860 }, accept: true, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' },
}

// Content that comes from another service after the page loads.
// `ready` must become true; `empty` describes the empty state for the report.
const LIVE_CONTENT = {
  '/pregnancy-yoga-ribble-valley': [
    { name: 'Pregnancy blocks listed', ready: () => document.querySelectorAll('#pregnancyBlocks .pc-row').length > 0, empty: () => document.getElementById('pregnancyBlocks')?.innerText.trim().slice(0, 120) },
    { name: 'Pregnancy drop-in dates listed', ready: () => document.querySelectorAll('#pregnancyClasses .pc-row').length > 0, empty: () => document.getElementById('pregnancyClasses')?.innerText.trim().slice(0, 120) },
  ],
  '/events': [
    { name: 'Events grid filled', ready: () => { const g = document.getElementById('eventsGrid'); return !!g && !g.classList.contains('ev-empty') && g.children.length > 0 }, empty: () => document.getElementById('eventsGrid')?.innerText.trim().slice(0, 120) },
  ],
}
// Any page that has these containers must fill them.
const SHARED_CONTENT = [
  { selector: '#reviewsGrid', name: 'Reviews strip filled', ready: () => { const g = document.getElementById('reviewsGrid'); return !!g && g.querySelectorAll('*').length > 3 && g.innerText.trim().length > 40 } },
  { selector: '[data-behold-url]', name: 'Instagram feed filled', ready: () => { const g = document.querySelector('[data-behold-url]'); return !!g && g.classList.contains('is-loaded') && g.querySelectorAll('img').length > 0 } },
]
// Every form must be visible and usable without accepting cookies.
const FORMS = {
  '/contact': { name: 'Contact form usable', selector: 'form[name="contact"]' },
  '/membership': { name: 'Membership enquiry form usable', selector: 'form[name="membership"]' },
  // Lives in a pop-up opened by the role buttons, so open it first.
  '/work-with-us': { name: 'Work with us form usable', selector: 'form[name="application"]', open: '[data-apply-open]' },
  '/retreats': { name: 'Retreat early bird form usable', selector: '#momence-plugin-lead-form', momence: true },
}

// The Save my spot form on a retreat's own page, /retreats/<file name>
// (Netlify form "retreat-enquiry"). /retreats always has the Momence form.
const RETREAT_FORM = { name: 'Save my spot retreat form usable', selector: 'form[name="retreat-enquiry"]' }
async function formFor(page, path_) {
  if (/^\/retreats\/[a-z0-9-]+$/.test(path_)) return RETREAT_FORM
  return FORMS[path_]
}

// Tracking calls that send data to Google or Meta. The check sees each one
// and then blocks it, so test visits never reach analytics or ad audiences.
// GA4 can also send its page view through google.<country>/g/collect (seen
// from GitHub's machines, 9 Dec 2026), so /g/collect on any Google host counts.
const TRACKING = /^https:\/\/([a-z0-9-]+\.)*(google-analytics\.com|analytics\.google\.com|doubleclick\.net)\/|^https:\/\/([a-z0-9-]+\.)?google\.[a-z.]+\/(rmkt|ccm|pagead|ads|g)\/|^https:\/\/(www\.)?facebook\.com\/tr/
// The IDs the site loads, read from its own consent.js.
let TAG_IDS = null
async function tagIds() {
  if (TAG_IDS) return TAG_IDS
  const code = await (await fetch(`${SITE}/consent.js`, { signal: AbortSignal.timeout(15000) })).text()
  const id = (name) => new RegExp(`var ${name}\\s*=\\s*'([^']*)'`).exec(code)?.[1] || ''
  TAG_IDS = { ga4: id('GA4_ID'), ads: id('GOOGLE_ADS_ID'), meta: id('META_PIXEL_ID') }
  return TAG_IDS
}

function key(url) { const p = new URL(url).pathname.replace(/\.html$/, '').replace(/\/$/, ''); return p || '/' }

async function pagesFromSitemap() {
  const xml = await (await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(15000) })).text()
  const pages = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => SITE + new URL(m[1]).pathname)
  // Only live retreats are in the sitemap; the others are checked from the list.
  try {
    const list = await (await fetch(`${SITE}/content/retreat-list.json`, { signal: AbortSignal.timeout(15000) })).json()
    for (const retreat of list.retreats || []) if (/^[a-z0-9-]+$/.test(retreat.slug) && !retreat.live) pages.push(`${SITE}/retreats/${retreat.slug}`)
  } catch (error) { record('Retreat page list readable', false, error.message) }
  return [...new Set(pages)]
}

// Polls with evaluate, not Playwright's waitForFunction: that re-checks with
// eval, which the site's security policy blocks, so it gave up after the first
// look and sometimes reported its own error as a fault on the page.
async function waitFor(page, fn, timeout = 15000) {
  const end = Date.now() + timeout
  for (;;) {
    if (await page.evaluate(fn).catch(() => false)) return true
    if (Date.now() >= end) return false
    await page.waitForTimeout(250)
  }
}

// Behold's free plan allows 1,200 feed requests a month and one run opens about
// 50 pages, so these visits get a sample feed. That still proves the strip
// draws. The real feed is requested once per run by health-check.cjs.
const SAMPLE_FEED = JSON.stringify({ posts: Array.from({ length: 12 }, () => ({ mediaType: 'IMAGE', mediaUrl: 'https://vanessaflowyoga.co.uk/images/4.webp', permalink: 'https://instagram.com/vanessaflow_yoga' })) })
const stubBehold = context => context.route(/^https:\/\/feeds\.behold\.so\//, route => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: SAMPLE_FEED }))

async function checkPage(context, url, visitor, label) {
  const page = await context.newPage()
  const where = `${key(url)} (${label})`
  const jsErrors = []
  const badRequests = []
  const tracked = []
  await page.route(TRACKING, route => { tracked.push(route.request().url()); route.abort() })
  // Beacons the route above might not see still count as sent.
  page.on('request', r => { const u = r.url(); if (TRACKING.test(u) && !tracked.includes(u)) tracked.push(u) })
  page.on('pageerror', e => jsErrors.push(e.message.split('\n')[0]))
  const tagScripts = []
  page.on('requestfailed', r => { if (/googletagmanager\.com/.test(r.url())) tagScripts.push(`${r.url().split('?')[1] || r.url()} failed: ${r.failure()?.errorText}`) })
  page.on('response', r => {
    const u = r.url()
    if (/googletagmanager\.com/.test(u)) tagScripts.push(`${u.split('?')[1] || u} HTTP ${r.status()}`)
    if (r.status() >= 400 && /(^https:\/\/(api\.)?momence\.com\/)|feeds\.behold\.so/.test(u)) badRequests.push(`HTTP ${r.status()} ${u.split('?')[0]}`)
  })
  try {
    const response = await page.goto(url, { waitUntil: 'load', timeout: 30000 })
    if (!response || !response.ok()) {
      // Say who refused, so a block by the host is told apart from a missing page.
      const body = response ? (await response.text().catch(() => '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : ''
      const headers = response ? response.headers() : {}
      record(`Page loads ${where}`, false, `HTTP ${response?.status()}${headers.server ? ` from ${headers.server}` : ''}${body ? `: ${body}` : ''}`)
      return
    }
    if (visitor.accept) {
      const accept = page.getByRole('button', { name: /accept all/i })
      if (await accept.isVisible().catch(() => false)) await accept.click()
    }
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})

    const path_ = key(url)
    for (const item of LIVE_CONTENT[path_] || []) {
      const ok = await waitFor(page, item.ready)
      record(`${item.name} ${where}`, ok, ok ? '' : `Page shows: "${await page.evaluate(item.empty)}"`)
    }
    for (const item of SHARED_CONTENT) {
      if (!(await page.$(item.selector))) continue
      // Some content only loads as a visitor scrolls near it.
      await page.evaluate(sel => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), item.selector)
      const ok = await waitFor(page, item.ready)
      record(`${item.name} ${where}`, ok, ok ? '' : 'Still empty after 15 seconds')
    }
    const form = await formFor(page, path_)
    if (form) {
      let ok, detail = ''
      if (form.momence) {
        ok = await waitFor(page, () => !!document.querySelector('#momence-plugin-lead-form input[name="email"]'), 20000)
        if (!ok) detail = 'Momence form did not appear within 20 seconds'
      } else {
        if (form.open) await page.locator(form.open).first().click().catch(() => {})
        ok = await page.evaluate(sel => {
          const f = document.querySelector(sel)
          if (!f) return false
          const r = f.getBoundingClientRect()
          const submit = f.querySelector('button[type="submit"], button:not([type]), input[type="submit"]')
          return r.width > 0 && r.height > 0 && getComputedStyle(f).visibility !== 'hidden' && !!submit && !submit.disabled
        }, form.selector)
        if (!ok) detail = 'Form missing, hidden or has no working submit button'
      }
      if (ok) {
        // The first field must be reachable by a click, not covered by anything.
        const covered = await page.evaluate(sel => {
          const field = document.querySelector(`${sel} input:not([type=hidden]):not([name=bot-field]):not([name=_website])`)
          if (!field) return 'no input field found'
          field.scrollIntoView({ block: 'center' })
          const r = field.getBoundingClientRect()
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          if (!hit || field === hit || field.contains(hit) || hit.contains(field)) return ''
          if (hit.closest('.cookie-banner, .cookie-modal, .vfy-popup, #momence-webchat-root, [class*="webchat"]')) return ''
          return `first field is covered by <${hit.tagName.toLowerCase()} class="${hit.className}">`
        }, form.selector)
        if (covered) { ok = false; detail = covered }
      }
      record(`${form.name} ${where}`, ok, detail)
      // Close the pop-up again so it does not cover the buttons checked next.
      if (form.open) { await page.reload({ waitUntil: 'load' }); await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}) }
    }

    // Tracking: nothing may be sent before a cookie choice; after "Accept all"
    // the homepage must send GA4, Google Ads and Meta Pixel page views.
    if (!visitor.accept && tracked.length) record(`No tracking before cookie choice ${where}`, false, [...new Set(tracked.map(u => u.split('?')[0]))].slice(0, 3).join('; '))
    if (visitor.accept && path_ === '/') {
      const ids = await tagIds()
      const expected = [
        ['GA4', ids.ga4, u => /\/g\/collect\?/.test(u) && u.includes(`tid=${ids.ga4}`)],
        ['Google Ads', ids.ads, u => u.includes(ids.ads.replace(/^AW-/, ''))],
        ['Meta Pixel', ids.meta, u => /facebook\.com\/tr\/?\?/.test(u) && u.includes(`id=${ids.meta}`) && u.includes('ev=PageView')],
      ]
      for (const [name, id, sent] of expected) {
        // GitHub's machines are slower than a laptop: allow 20 seconds.
        let ok = !!id && await (async () => { for (let i = 0; i < 40; i++) { if (tracked.some(sent)) return true; await page.waitForTimeout(500) } return false })()
        // Google's tag usually sends no GA4 page view from GitHub's data-centre
        // machines, though it sends the Ads one (found 9 Dec 2026: same tag,
        // consent and browser send GA4 from an ordinary connection). So from
        // GitHub, GA4 passes when its script loaded and it was configured after
        // Accept all; a page view, when one arrives, still counts.
        let note = ''
        if (!ok && name === 'GA4' && process.env.GITHUB_ACTIONS) {
          const scriptLoaded = tagScripts.some((t) => t.startsWith(`id=${id} HTTP 200`))
          const configured = await page.evaluate((tag) => (window.dataLayer || []).some((a) => a && a[0] === 'config' && a[1] === tag), id).catch(() => false)
          if (scriptLoaded && configured) { ok = true; note = 'GA4 script loaded and configured after Accept all (Google sends no GA4 page view from GitHub machines)' }
        }
        const seenHosts = [...new Set(tracked.map(u => new URL(u).host + new URL(u).pathname.split('/').slice(0, 3).join('/')))].join(', ') || 'none'
        // When a page view is missing, say what the page's Google tag looked like.
        const diag = ok || !id ? '' : await page.evaluate(() => {
          const short = (x) => { try { return typeof x === 'object' ? JSON.stringify(x).slice(0, 90) : String(x) } catch { return '?' } }
          const layer = (window.dataLayer || []).slice(0, 14).map((a) => (a && typeof a === 'object' && 'length' in a ? Array.from(a) : [a]).map(short).join(' '))
          return `visibility=${document.visibilityState} webdriver=${navigator.webdriver} gtag=${typeof window.gtag} consent=${short(window.google_tag_data?.ics?.entries || null).slice(0, 220)} dataLayer=[${layer.join(' | ')}]`
        }).catch((e) => `page state unreadable: ${e.message}`)
        record(`${name} page view sent after Accept all ${where}`, ok, id ? (ok ? note : `No ${name} page view within 20 seconds of accepting. Tracking calls seen: ${seenHosts}. Google tag scripts: ${[...new Set(tagScripts)].join('; ') || 'none'}. ${diag}`) : `No ${name} ID found in consent.js`)
      }
    }

    // Buttons covered by something invisible or misplaced (ignores the cookie
    // banner and the site popup, which are meant to sit on top).
    const blocked = await page.evaluate(() => {
      const out = []
      const buttons = [...document.querySelectorAll('main a.btn, main button.btn, section a.btn, section button.btn, header:not(nav) a.btn, .hero a.btn')]
        .filter(b => !b.closest('nav, .cookie-banner, .cookie-modal, .vfy-popup, footer, [hidden], template, #applyModal'))
        .filter(b => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' })
        .slice(0, 25)
      for (const b of buttons) {
        b.scrollIntoView({ block: 'center' })
        const r = b.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        if (!hit || b === hit || b.contains(hit) || hit.contains(b)) continue
        if (hit.closest('.cookie-banner, .cookie-modal, .vfy-popup, [class*="webchat"], nav, #siteNav')) continue
        out.push(`"${b.innerText.trim().slice(0, 40)}" covered by <${hit.tagName.toLowerCase()}${hit.id ? '#' + hit.id : ''}${hit.className && typeof hit.className === 'string' ? '.' + hit.className.trim().split(/\s+/).join('.') : ''}>`)
      }
      window.scrollTo(0, 0)
      return out
    })
    record(`Buttons clickable ${where}`, blocked.length === 0, blocked.slice(0, 3).join('; '))

    if (badRequests.length) record(`Momence/Behold requests succeed ${where}`, false, [...new Set(badRequests)].slice(0, 3).join('; '))
    if (jsErrors.length) record(`No script errors ${where}`, false, [...new Set(jsErrors)].slice(0, 3).join('; '))
  } catch (error) {
    record(`Page loads ${where}`, false, error.message.split('\n')[0])
  } finally {
    await page.close()
  }
}

async function run() {
  let pages = await pagesFromSitemap()
  // BROWSER_ONLY=/events,/retreats limits the run to those paths (for debugging).
  if (process.env.BROWSER_ONLY) { const only = process.env.BROWSER_ONLY.split(',').map(s => s.trim()); pages = pages.filter(u => only.includes(key(u))) }
  record('Sitemap pages found for browser check', pages.length > 0, `${pages.length} pages`)
  const main = pages.filter(u => !key(u).startsWith('/post/'))
  const posts = pages.filter(u => key(u).startsWith('/post/'))
  const browser = await chromium.launch({ channel: CHANNEL })
  try {
    for (const [label, visitor] of Object.entries(VISITORS)) {
      // Blog posts share one template: check all of them once, a sample otherwise.
      const list = label === 'no cookie choice, desktop' ? [...main, ...posts] : [...main, ...posts.slice(0, 2)]
      const context = await browser.newContext({ viewport: visitor.viewport, isMobile: visitor.isMobile, hasTouch: visitor.hasTouch, userAgent: visitor.userAgent })
      await stubBehold(context)
      // Keep the marketing popup out of the way; it is checked by eye, not here.
      await context.addInitScript(() => { try { sessionStorage.setItem('vfy-popup-seen', '1') } catch {} })
      let next = 0
      await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
        while (next < list.length) await checkPage(context, list[next++], visitor, label)
      }))
      await context.close()
    }
  } finally {
    await browser.close()
  }
}

function finish() {
  const reportPath = process.env.HEALTH_REPORT_PATH
  if (reportPath) {
    const file = path.resolve(reportPath)
    const report = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { checked_at: new Date().toISOString(), site: SITE, results: [] }
    report.results.push(...results)
    fs.writeFileSync(file, JSON.stringify(report, null, 2))
  }
  // Browser results on their own, for the admin's Site health page.
  if (process.env.BROWSER_REPORT_PATH) fs.writeFileSync(path.resolve(process.env.BROWSER_REPORT_PATH), JSON.stringify({ checked_at: new Date().toISOString(), site: SITE, results }, null, 2))
  const failed = results.filter(r => !r.ok)
  process.stdout.write(`\nBrowser check: ${results.length - failed.length} passed, ${failed.length} failed.\n`)
  if (failed.length) process.exitCode = 1
}

run().catch(error => record('Browser check execution', false, error.message.split('\n')[0])).finally(finish)
