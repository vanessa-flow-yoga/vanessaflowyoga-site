import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'

const require = createRequire(import.meta.url)
const {mediaPath} = require('../media-library.cjs')

test('media paths resolve only to this site and ignore query strings', () => {
  assert.equal(mediaPath('../images/team.webp?size=small', '/post/article.html'), '/images/team.webp')
  assert.equal(mediaPath('https://vanessaflowyoga.co.uk/videos/hot-yoga.mp4'), '/videos/hot-yoga.mp4')
  assert.equal(mediaPath('https://other.example/images/team.webp'), null)
  assert.equal(mediaPath('data:image/png;base64,AAAA'), null)
})

test('a re-uploaded photo is recognised by the same id GitHub uses', async () => {
  const {gitBlobSha} = await import('../netlify/functions/admin-content.mjs')
  // `printf 'hello\n' | git hash-object --stdin`
  assert.equal(gitBlobSha(Buffer.from('hello\n')), 'ce013625030ba8dba906f756967f9e9ca394464a')
})
