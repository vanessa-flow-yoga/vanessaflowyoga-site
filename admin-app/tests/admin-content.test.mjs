import test from 'node:test'
import assert from 'node:assert/strict'
import {allowedPath} from '../netlify/functions/admin-content.mjs'

test('admin content API restricts GitHub writes to editable site content', () => {
  assert.equal(allowedPath('content/page-copy/home.json'), true)
  assert.equal(allowedPath('content/latest.json'), true)
  assert.equal(allowedPath('content/retreats/autumn-escape.json'), true)
  assert.equal(allowedPath('post/a-new-article.md'), true)
  assert.equal(allowedPath('netlify.toml'), false)
  assert.equal(allowedPath('content/../netlify.toml'), false)
  assert.equal(allowedPath('post/../../_headers'), false)
  assert.equal(allowedPath('post/not-a-post.html'), false)
})

test('photo library uploads skip the website build and stay inside the library folder', async () => {
  const {libraryFile, uploadMessage, LIBRARY_FOLDER} = await import('../netlify/functions/admin-content.mjs')
  assert.equal(LIBRARY_FOLDER, 'images/library')
  assert.match(uploadMessage('images/library', 'studio-mats-ab12c.webp'), /\[skip netlify\]/)
  assert.doesNotMatch(uploadMessage('images/blog', 'cover-ab12c.webp'), /skip/)
  assert.equal(libraryFile('images/library/studio-mats-ab12c.webp'), true)
  assert.equal(libraryFile('images/library/../../_headers'), false)
  assert.equal(libraryFile('images/blog/cover.webp'), false)
  assert.equal(libraryFile('images/library/photo.svg'), false)
})
