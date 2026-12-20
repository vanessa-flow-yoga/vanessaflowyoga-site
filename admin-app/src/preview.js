// Optional Preview for every editor except retreat pages (which have their own).
// Each preview loads the page from the admin's copy of the website, puts the
// unsaved content in using the same renderers as the site build, and shows it
// in a frame. Nothing is saved or published. Preview is never required.
import legal from '../../shared/legal.cjs'
import teaser from '../../shared/retreat-teaser.cjs'
import prices from '../../shared/prices.cjs'
import timetableRules from '../../shared/timetable.cjs'
import latestRules from '../../shared/latest.cjs'
import blogCategories from '../../_data/blogCategories.json'
import MarkdownIt from 'markdown-it'

// Same markdown settings as the site build (eleventy.config.cjs).
const md = new MarkdownIt({html: true})
md.renderer.rules.text = (tokens, idx) => tokens[idx].content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function el(tag, className, text) {const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node}
function button(text, className, onClick) {const node = el('button', className, text); node.type = 'button'; node.addEventListener('click', onClick); return node}

async function page(path) {
  const response = await fetch(path, {cache: 'no-store'})
  if (!response.ok) throw Error('Could not load the page layout for the preview.')
  return response.text()
}
async function json(path) {
  const response = await fetch(path, {cache: 'no-store'})
  if (!response.ok) throw Error('Could not load the preview data.')
  return response.json()
}
function withBase(html) {return html.replace(/<head([^>]*)>/i, `<head$1><base href="${location.origin}/">`)}
function region(html, start, end, replacement) {
  const a = html.indexOf(start), b = html.indexOf(end)
  if (a < 0 || b < a) throw Error('This page layout has changed, so the preview cannot be shown.')
  return html.slice(0, a + start.length) + '\n' + replacement + '\n' + html.slice(b)
}
function serialise(doc) {return '<!doctype html>\n' + doc.documentElement.outerHTML}
function londonToday() {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date())
  const get = (type) => parts.find((part) => part.type === type).value
  return `${get('year')}-${get('month')}-${get('day')}`
}

// Page wording: swap the text of each marked element.
async function copyPage(path, data) {
  const doc = new DOMParser().parseFromString(await page(path), 'text/html')
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string') continue
    for (const node of doc.querySelectorAll(`[data-copy-key="${key}"], [data-copy="${key}"], [data-retreat-copy="${key}"]`)) node.textContent = value
  }
  return doc
}

const PAGES = {'home-copy': '/index.html', 'classes-copy': '/classes.html', 'membership-copy': '/membership.html'}

// Returns a list of views: [{label, html}] or [{label, src, onload}].
async function views(section, data, body) {
  const id = section.id
  if (PAGES[id]) return [{label: section.title, html: withBase(serialise(await copyPage(PAGES[id], data)))}]
  if (section.legal) {
    const html = region(await page(`/${id}.html`), '<!-- editor:legal:start -->', '<!-- editor:legal:end -->', legal.render(data, id))
    return [{label: section.title, html: withBase(html)}]
  }
  if (id === 'retreats-general') {
    const doc = await copyPage('/retreats.html', data)
    doc.querySelector('script[src="/retreat-content.js"]')?.remove()
    const photo = doc.querySelector('[data-retreat-image]')
    if (photo && data.hero_image) {photo.src = data.hero_image; photo.alt = data.hero_alt || ''}
    return [{label: 'Retreats page', html: withBase(teaser.renderTeaser(serialise(doc), data))}]
  }
  if (id === 'popup') {
    const detail = JSON.parse(JSON.stringify(data))
    return [{label: 'Homepage with the popup', html: withBase(await page('/index.html')), onload: (frame) => {
      const win = frame.contentWindow
      win.dispatchEvent(new win.CustomEvent('vfy:popup-preview', {detail}))
    }}]
  }
  if (id === 'timetable') {
    const grid = timetableRules.render(timetableRules.sortClasses(structuredClone(data)))
    const make = async (path) => withBase(region(await page(path), '<!-- TIMETABLE_START -->', '<!-- TIMETABLE_END -->', grid))
    return [{label: 'Classes page', html: await make('/classes.html'), focus: '#timetable'}, {label: 'Homepage', html: await make('/index.html'), focus: '#timetable'}]
  }
  if (id === 'latest') {
    const blog = await json('/content/latest-posts.json')
    const cards = latestRules.render(latestRules.displayed(data.tiles, blog.posts, londonToday()))
    return [{label: 'Homepage', html: withBase(region(await page('/index.html'), '<!-- LATEST_START -->', '<!-- LATEST_END -->', cards)), focus: '#latest'}]
  }
  if (id === 'prices') {
    const plans = data.plans
    const fill = (html) => html
      .replace(/(<div class="per-class" data-per-class="intro">)[^<]*(<\/div>)/g, (_m, open, close) => open + prices.perClass(plans.find((plan) => plan.id === 'intro')) + close)
      .replace(/(<h2 class="price-row-head" data-start-head>)[^<]*(<\/h2>)/g, (_m, open, close) => open + prices.startHeading(plans) + close)
    let pricing = await page('/membership.html')
    pricing = region(pricing, '<!-- PLANS_START: Start here cards after the intro pass are rebuilt from content/prices.json -->', '<!-- PLANS_END -->', prices.renderCards(plans, 'start'))
    pricing = region(pricing, '<!-- PLAN_ROWS_START: class pass and membership rows are rebuilt from content/prices.json -->', '<!-- PLAN_ROWS_END -->', prices.renderRows(plans, 'page'))
    let home = await page('/index.html')
    home = region(home, '<!-- HOME_PLANS_START: Start here cards after the intro pass are rebuilt from content/prices.json -->', '<!-- HOME_PLANS_END -->', prices.renderHomeCards(plans, 'start'))
    home = region(home, '<!-- HOME_PLAN_ROWS_START: class pass and membership rows are rebuilt from content/prices.json -->', '<!-- HOME_PLAN_ROWS_END -->', prices.renderRows(plans, 'home'))
    return [{label: 'Pricing page', html: withBase(fill(pricing))}, {label: 'Homepage', html: withBase(fill(home)), focus: '#membership'}]
  }
  if (id === 'post-entry') {
    const blog = await json('/content/latest-posts.json')
    const sample = blog.posts[0]?.href
    if (!sample) throw Error('Could not find a blog post layout for the preview.')
    const doc = new DOMParser().parseFromString(await page(sample.endsWith('.html') ? sample : sample + '.html'), 'text/html')
    const set = (selector, text) => {const node = doc.querySelector(selector); if (node) node.textContent = text}
    set('main.article h1', data.title || 'Untitled article')
    doc.title = `${data.seo_title || data.title || 'Untitled article'} · Vanessa Flow Yoga`
    const category = doc.querySelector('.a-cat')
    if (category) {category.textContent = data.category || ''; const colour = blogCategories[data.category]; if (colour) category.style.cssText = `background:${colour.bg};color:${colour.fg}`}
    const hero = doc.querySelector('.a-hero img')
    if (hero) {if (data.image) hero.src = data.image; else hero.closest('figure').hidden = true; hero.alt = data.hero_alt || data.title || ''}
    const meta = doc.querySelector('.a-meta')
    if (meta) {const [y, m] = String(data.published || '').split('-'); const month = new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toLocaleDateString('en-GB', {month: 'short', year: 'numeric', timeZone: 'UTC'}); meta.textContent = `${month} · ${data.readTime || ''} · Vanessa Flow`}
    const articleBody = doc.querySelector('.a-body')
    if (articleBody) articleBody.innerHTML = md.render(body || '')
    return [{label: 'Blog post', html: withBase(serialise(doc))}]
  }
  throw Error('There is no preview for this section.')
}

// The admin's own pages (/admin/*) have a strict security policy that blocks
// inline styles and scripts, and a srcdoc frame inherits it, which stripped
// each retreat's colours, the photo layout and the preview's form guard.
// So the preview is written into a blank page at a website address
// (PREVIEW_HOST, made by build.cjs), which has the website's own policy.
export const PREVIEW_HOST = '/preview-frame.html'
export function showHtml(frame, html, onShown) {
  frame.removeAttribute('srcdoc')
  frame.onload = () => {
    frame.onload = null
    try {
      const doc = frame.contentDocument
      doc.open(); doc.write(html); doc.close()
      // Run onShown once the written page has finished loading (its scripts
      // have run). A written page sends no load event to listeners added here.
      let tries = 0
      const whenReady = () => {
        if (frame.contentDocument !== doc) return
        if (doc.readyState === 'complete' || ++tries > 200) onShown?.()
        else setTimeout(whenReady, 50)
      }
      whenReady()
    } catch {}
  }
  frame.src = PREVIEW_HOST + '?' + Date.now()
}

export async function openPreview(section, data, body = '') {
  document.querySelector('.preview-modal')?.remove()
  const modal = el('div', 'preview-modal'); modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Page preview')
  const dialog = el('div', 'preview-dialog'); modal.appendChild(dialog)
  const bar = el('div', 'preview-bar')
  const text = el('div', 'preview-bar__text'); text.append(el('strong', '', 'Preview'), el('span', '', 'Your changes, not published yet. Visitors see this once you publish.'))
  const pages = el('div', 'preview-sizes'); const sizes = el('div', 'preview-sizes')
  const stage = el('div', 'preview-stage'); const frame = el('iframe', 'preview-frame'); frame.title = 'Page preview'; stage.appendChild(frame)
  const close = button('Close preview ×', 'btn btn--soft', () => {modal.remove(); document.removeEventListener('keydown', onKey)})
  const onKey = (event) => {if (event.key === 'Escape') close.click()}
  document.addEventListener('keydown', onKey)
  const size = (name, width) => {const b = button(name, 'btn btn--plain', () => {stage.style.setProperty('--preview-width', width); sizes.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))}); b.setAttribute('aria-pressed', String(width === '100%')); return b}
  sizes.append(size('Desktop', '100%'), size('Phone', '390px'))
  bar.append(text, pages, sizes, close); dialog.append(bar, stage); document.body.appendChild(modal); close.focus()
  try {
    const list = await views(section, structuredClone(data), body)
    const show = (view) => {
      // Escape closes the preview even after clicking inside the page.
      const ready = () => {try {frame.contentWindow.addEventListener('keydown', onKey); view.onload?.(frame); if (view.focus) frame.contentDocument.querySelector(view.focus)?.scrollIntoView({block: 'start'})} catch {}}
      if (view.src) {frame.removeAttribute('srcdoc'); frame.onload = ready; frame.src = view.src} else showHtml(frame, view.html, ready)
      pages.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.label === view.label)))
    }
    if (list.length > 1) for (const view of list) {const b = button(view.label, 'btn btn--plain', () => show(view)); b.dataset.label = view.label; pages.appendChild(b)}
    else pages.style.display = 'none'
    show(list[0])
  } catch (error) {
    stage.replaceChildren(el('div', 'message message--error', error.message || 'Could not build the preview.'))
  }
}
