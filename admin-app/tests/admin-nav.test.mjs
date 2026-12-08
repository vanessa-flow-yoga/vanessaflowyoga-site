import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {NAV, TAB_LABELS, ALSO_ON, COPY_SECTIONS, navFor, tabsFor, parseRoute, routeFor, draftKey, navItems} from '../lib/admin-nav.mjs'

const source = fs.readFileSync(new URL('../src/admin-app.js', import.meta.url), 'utf8')
const sectionList = source.slice(source.indexOf('const sections = ['), source.indexOf('\n]\n', source.indexOf('const sections = [')))
const sectionIds = [...sectionList.matchAll(/\{id:'([a-z-]+)',title:/g)].map((match) => match[1])

test('every editor is reachable from the menu exactly once', () => {
  assert.ok(sectionIds.length >= 14)
  for (const id of sectionIds) assert.ok(navFor(id), `${id} is not in the menu`)
  const reachable = navItems().flatMap((item) => item.tabs || [item.id])
  assert.deepEqual([...reachable].sort(), [...sectionIds].sort())
  for (const item of navItems()) if (item.tabs) {
    assert.equal(item.tabs[0], item.id, 'a page opens on its first tab')
    for (const id of item.tabs) assert.ok(TAB_LABELS[id], `${id} needs a tab label`)
  }
})

test('related-editor links point at real editors', () => {
  for (const [id, also] of Object.entries(ALSO_ON)) {
    assert.ok(sectionIds.includes(id))
    for (const other of also.ids) assert.ok(sectionIds.includes(other), other)
  }
})

test('page wording sections cover every field exactly once, in the files the build reads', () => {
  const content = {'home-copy': 'home', 'classes-copy': 'classes', 'membership-copy': 'membership'}
  for (const [id, sections] of Object.entries(COPY_SECTIONS)) {
    const keys = sections.flatMap((section) => section.keys)
    assert.equal(new Set(keys).size, keys.length, `${id} lists a field twice`)
    const data = JSON.parse(fs.readFileSync(new URL(`../../content/page-copy/${content[id]}.json`, import.meta.url), 'utf8'))
    const fields = Object.keys(data).filter((key) => key !== 'schema_version')
    assert.deepEqual([...keys].sort(), [...fields].sort(), id)
  }
})

test('routes round-trip and reject anything unexpected', () => {
  const ids = ['popup', 'posts', 'retreats', 'health']
  assert.deepEqual(parseRoute('', ids), {id: 'home'})
  assert.deepEqual(parseRoute('#/', ids), {id: 'home'})
  assert.deepEqual(parseRoute('#/popup', ids), {id: 'popup'})
  assert.deepEqual(parseRoute('#/nope', ids), {id: 'home'})
  assert.deepEqual(parseRoute(routeFor('posts', 'post/hot-yoga-tips.md'), ids), {id: 'posts', entry: 'post/hot-yoga-tips.md'})
  assert.deepEqual(parseRoute(routeFor('retreats', 'content/retreats/siesta-soul-retreat.json'), ids), {id: 'retreats', entry: 'content/retreats/siesta-soul-retreat.json'})
  assert.deepEqual(parseRoute('#/posts/new', ids), {id: 'posts', entry: 'new'})
  assert.deepEqual(parseRoute('#/posts/content/retreats/a.json', ids), {id: 'posts'})
  assert.deepEqual(parseRoute('#/posts/post/../../secret.md', ids), {id: 'posts'})
  assert.deepEqual(parseRoute('#/popup/post/a.md', ids), {id: 'popup'})
  assert.equal(routeFor('home'), '#/')
})

test('menu groups and tab lookups', () => {
  assert.deepEqual(NAV.map((group) => group.group), ['Everyday updates', 'Website pages', 'Policies', 'Tools'])
  assert.deepEqual(tabsFor('membership-copy'), ['prices', 'membership-copy'])
  assert.equal(navFor('retreats-general').id, 'retreats')
  assert.equal(tabsFor('popup'), null)
})

test('draft key notices any change', () => {
  const data = {a: [1, {b: 'x'}]}
  const before = draftKey(data, 'body')
  assert.equal(draftKey(structuredClone(data), 'body'), before)
  data.a[1].b = 'y'
  assert.notEqual(draftKey(data, 'body'), before)
  assert.notEqual(draftKey({a: 1}, 'one'), draftKey({a: 1}, 'two'))
})
