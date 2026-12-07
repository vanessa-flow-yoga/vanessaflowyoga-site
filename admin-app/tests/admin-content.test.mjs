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

test('uploaded photos are listed and previewed live, and only unused library photos are removed', async () => {
  const {uploadedFile, photoUsedIn, deleteMessage, UPLOAD_FOLDERS} = await import('../netlify/functions/admin-content.mjs')
  assert.deepEqual(UPLOAD_FOLDERS, ['images', 'images/blog', 'images/retreats', 'images/library'])
  for (const ok of ['images/hero-ab12c.webp', 'images/blog/cover-ab12c.jpg', 'images/retreats/lake-ab12c.png', 'images/library/mats-ab12c.webp']) assert.equal(uploadedFile(ok), true, ok)
  for (const bad of ['images/../_headers', 'images/other/x.webp', 'images/logo.svg', 'content/prices.json', 'images/library/a/b.webp']) assert.equal(uploadedFile(bad), false, bad)
  assert.equal(photoUsedIn('{"image":"/images/library/mats-ab12c.webp"}', 'images/library/mats-ab12c.webp'), true)
  assert.equal(photoUsedIn('{"image":"/images/library/mats-ab12c-2.webp"}', 'images/library/mats-ab12c.webp'), false)
  assert.match(deleteMessage('mats-ab12c.webp'), /\[skip netlify\]$/)
})
