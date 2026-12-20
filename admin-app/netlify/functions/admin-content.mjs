import popup from '../../../shared/popup.cjs'
import {createHash} from 'node:crypto'
import {listPosts} from '../../lib/post-list.mjs'
import {getUser, verifyRequestOrigin} from '@netlify/identity'
import {validateContent} from './admin-validation.mjs'

const REPO = 'vanessa-flow-yoga/vanessaflowyoga-site'
// Read the review content until it is deliberately released to main.
// A review deploy must never silently write to main.
const BRANCH = process.env.VFY_ADMIN_WRITE_BRANCH || 'codex/vanessa-content-editor'
// Photo library: saved for later use. Its uploads skip the Netlify build
// (Netlify reads [skip netlify] in the commit message) because nothing uses
// the photo yet; it ships with the next publish that does.
export const LIBRARY_FOLDER = 'images/library'
export const libraryFile = (value) => /^images\/library\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpg|jpeg|png|webp)$/.test(value || '')
// Photos the admin can upload: the library and each photo field's folder.
// Listed live so the picker shows photos added since the admin was last built.
export const UPLOAD_FOLDERS = ['images', 'images/blog', 'images/retreats', LIBRARY_FOLDER]
// Git's id for a file's bytes, as GitHub reports it in folder listings. The
// same photo uploaded twice has the same id, so the upload reuses the file.
export const gitBlobSha = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
export const uploadedFile = (value) => /^images\/(?:(?:blog|retreats|library)\/)?[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpg|jpeg|png|webp)$/.test(value || '')
// Content that can point at a photo. A library photo used in any of these is
// never deleted.
const PHOTO_CONTENT_FOLDERS = ['content', 'content/retreats', 'post']
export const photoUsedIn = (text, path) => text.includes(`/${path}`)
export function deleteMessage(filename) {
  return `Remove ${filename} from the photo library from website admin [skip netlify]`
}
export function uploadMessage(folder, filename) {
  const kind = folder === 'videos/retreats' ? 'video' : 'photo'
  return folder === LIBRARY_FOLDER
    ? `Add ${filename} to the photo library from website admin [skip netlify]`
    : `Upload ${kind} ${filename} from website admin`
}
const imageTypes = {jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp'}
const singletons = new Set([
  'content/legal/cancellation.json', 'content/legal/terms.json', 'content/legal/retreat-terms.json', 'content/legal/privacy.json', 'content/legal/cookies.json', 'content/popup.json', 'content/timetable.json', 'content/latest.json', 'content/prices.json',
  'content/retreats-general.json', 'content/page-copy/home.json',
  'content/page-copy/classes.json', 'content/page-copy/membership.json',
])

export function allowedPath(path) {
  return singletons.has(path) ||
    /^post\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(path) ||
    /^content\/retreats\/[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(path)
}

function response(data, status = 200) {
  return Response.json(data, {status, headers: {'Cache-Control': 'no-store'}})
}

async function github(path, options = {}) {
  const token = process.env.VFY_GITHUB_CONTENT_TOKEN
  if (!token) throw new Error('GitHub content connection is not configured')
  const url = `https://api.github.com/repos/${REPO}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${BRANCH}`
  const result = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'VanessaFlowYoga-Admin',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(15000),
  })
  return result
}

export default async function handler(req) {
  const respond = (data, status = 200) => {
    if (req.method === 'PUT') console.info(JSON.stringify({schema_version:'1.0',event:'admin-content-save',status,outcome:status < 400 ? 'saved' : data.error || 'rejected'}))
    return response(data,status)
  }
  try {
    const user = await getUser()
    if (!user) return respond({error: 'Please sign in again.'}, 401)
    if (!user.roles?.includes('admin')) return respond({error: 'Your account needs admin access.'}, 403)
    const url = new URL(req.url)
    if (req.method === 'GET' && url.searchParams.get('mode') === '1') {
      return respond({mode: !process.env.VFY_ADMIN_WRITE_BRANCH ? 'readonly' : BRANCH === 'main' ? 'live' : 'review'})
    }
    if (req.method === 'GET' && url.searchParams.get('popup-live') === '1') {
      const published = await fetch('https://vanessaflowyoga.co.uk/content/popup.json?status='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (!published.ok) return respond({error:'Could not check the published popup.'},502);
      const data = await published.json();
      return respond({status:popup.status(data),checkedAt:new Date().toISOString(),data});
    }
    if (!process.env.VFY_GITHUB_CONTENT_TOKEN) return respond({error: 'The GitHub content connection is not set up yet. Ask Charlie to finish the admin project setup.'}, 503)
    const collection = url.searchParams.get('collection')
    const path = url.searchParams.get('path')
    if (req.method === 'POST' && url.searchParams.get('upload') === '1') {
      verifyRequestOrigin(req)
      if (!process.env.VFY_ADMIN_WRITE_BRANCH) return respond({error: 'Saving is not enabled on this preview.'}, 503)
      const body = await req.json()
      const folder = body.folder
      const filename = body.filename
      const video = folder === 'videos/retreats'
      const limit = video ? 4000000 : 2000000
      if (!['images', 'images/blog', 'images/retreats', LIBRARY_FOLDER, 'videos/retreats'].includes(folder) ||
          !(video ? /^[a-z0-9]+(?:-[a-z0-9]+)*\.mp4$/ : /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpg|jpeg|png|webp)$/).test(filename || '') ||
          typeof body.base64 !== 'string' || body.base64.length > Math.ceil(limit / 3) * 4 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(body.base64)) {
        return respond({error: 'Choose a photo under 2 MB or an MP4 video under 4 MB.'}, 400)
      }
      const bytes = Buffer.from(body.base64, 'base64')
      if (bytes.length > limit || bytes.length < 100 ||
          !(video ? bytes.toString('ascii',4,8)==='ftyp' : (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
            bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
            (bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP')))) {
        return respond({error: 'That media format is not supported, or the file exceeds the upload limit.'}, 400)
      }
      if (!video) {
        const sha = gitBlobSha(bytes)
        for (const place of UPLOAD_FOLDERS) {
          const listing = await github(place)
          if (!listing.ok) continue
          const same = (await listing.json()).find((entry) => entry.type === 'file' && entry.sha === sha && uploadedFile(entry.path))
          if (same) return respond({path: `/${same.path}`, reused: true})
        }
      }
      const imagePath = `${folder}/${filename}`
      const existing = await github(imagePath)
      if (existing.ok) return respond({error: 'A photo with that name already exists. Try again.'}, 409)
      if (existing.status !== 404) return respond({error: 'Could not check the photo name.'}, 502)
      const saved = await github(imagePath, {method: 'PUT', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({message: uploadMessage(folder, filename), content: body.base64, branch: BRANCH})})
      if (!saved.ok) return respond({error: 'Could not upload this photo.'}, 502)
      return respond({path: `/${imagePath}`})
    }
    if (req.method === 'GET' && url.searchParams.get('media') === 'uploads') {
      const listings = await Promise.all(UPLOAD_FOLDERS.map(async (folder) => {
        const result = await github(folder)
        if (result.status === 404) return []
        if (!result.ok) throw new Error('listing failed')
        return (await result.json()).filter((entry) => entry.type === 'file' && uploadedFile(entry.path))
          .map(({name, path, size}) => ({name, path: `/${path}`, size, library: path.startsWith(`${LIBRARY_FOLDER}/`)}))
      }))
      return respond({entries: listings.flat()})
    }
    const mediaFile = url.searchParams.get('media-file')
    if (req.method === 'DELETE' && mediaFile !== null) {
      verifyRequestOrigin(req)
      if (!process.env.VFY_ADMIN_WRITE_BRANCH) return respond({error: 'Saving is not enabled on this preview.'}, 503)
      if (!libraryFile(mediaFile)) return respond({error: 'Only photo library photos can be removed here.'}, 400)
      const existing = await github(mediaFile)
      if (existing.status === 404) return respond({error: 'That photo has already been removed.'}, 404)
      if (!existing.ok) return respond({error: 'Could not check the photo.'}, 502)
      const {sha} = await existing.json()
      // Refuse if any editable content uses it, or the last website build did.
      const folders = await Promise.all(PHOTO_CONTENT_FOLDERS.map(async (folder) => {
        const result = await github(folder)
        if (!result.ok) throw new Error('content listing failed')
        return (await result.json()).filter((entry) => entry.type === 'file' && /\.(?:json|md)$/.test(entry.name)).map((entry) => entry.path)
      }))
      const texts = await Promise.all(folders.flat().map(async (path) => {
        const result = await github(path, {headers: {Accept: 'application/vnd.github.raw+json'}})
        if (!result.ok) throw new Error('content read failed')
        return {path, text: await result.text()}
      }))
      const usedBy = texts.filter(({text}) => photoUsedIn(text, mediaFile)).map(({path}) => path)
      const built = await fetch(new URL('/admin/media-library.json', req.url), {signal: AbortSignal.timeout(10000)}).then((r) => r.ok ? r.json() : null).catch(() => null)
      if (!built) return respond({error: 'Could not check where the photo is used. Try again.'}, 502)
      const builtUses = built.assets.find((asset) => asset.path === `/${mediaFile}`)?.uses?.length || 0
      if (usedBy.length || builtUses) return respond({error: 'This photo is used on the website. Replace it on that page before removing it.', usedBy}, 409)
      const removed = await github(mediaFile, {method: 'DELETE', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({message: deleteMessage(mediaFile.split('/').pop()), sha, branch: BRANCH})})
      if (!removed.ok) return respond({error: 'Could not remove this photo.'}, 502)
      return respond({removed: `/${mediaFile}`})
    }
    if (req.method === 'GET' && mediaFile !== null) {
      if (!uploadedFile(mediaFile)) return respond({error: 'That photo cannot be shown here.'}, 400)
      const result = await github(mediaFile, {headers: {Accept: 'application/vnd.github.raw+json'}})
      if (!result.ok) return respond({error: 'Could not load the photo.'}, result.status === 404 ? 404 : 502)
      const bytes = await result.arrayBuffer()
      if (bytes.byteLength > 2000000) return respond({error: 'Photo too large.'}, 400)
      return new Response(bytes, {headers: {'Content-Type': imageTypes[mediaFile.split('.').pop()], 'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff'}})
    }
    if (req.method === 'GET' && collection) {
      const folder = collection === 'posts' ? 'post' : collection === 'retreats' ? 'content/retreats' : null
      if (!folder) return respond({error: 'Unknown section.'}, 400)
      const result = await github(folder)
      if (!result.ok) return respond({error: 'Could not load entries.'}, 502)
      const entries = await result.json()
      if(collection === 'posts') {
        const posts=await listPosts(entries,async path=>{
          const result=await github(path)
          if(!result.ok)throw Error('Could not read article details')
          const entry=await result.json()
          if(entry.type!=='file'||entry.size>150000)throw Error('Invalid article')
          return Buffer.from(entry.content,'base64').toString('utf8')
        })
        return respond({schema_version:'1.0',entries:posts})
      }
      return respond({entries: entries.filter((entry) => entry.type === 'file' && allowedPath(entry.path))
        .map(({name, path}) => ({name, path}))})
    }
    if (!path || !allowedPath(path)) return respond({error: 'That content area is not available.'}, 400)

    if (req.method === 'GET') {
      const result = await github(path)
      if (result.status === 404) return respond({error: 'Entry not found.'}, 404)
      if (!result.ok) return respond({error: 'Could not load content.'}, 502)
      const entry = await result.json()
      if (entry.type !== 'file' || entry.size > 150000) return respond({error: 'Invalid content file.'}, 400)
      return respond({path, sha: entry.sha, content: Buffer.from(entry.content, 'base64').toString('utf8')})
    }

    if (req.method !== 'PUT') return respond({error: 'Method not allowed.'}, 405)
    verifyRequestOrigin(req)
    if (!process.env.VFY_ADMIN_WRITE_BRANCH) return respond({error: 'Saving is not enabled on this preview.'}, 503)
    const body = await req.json()
    if (body.path !== path || typeof body.content !== 'string' || body.content.length > 150000 ||
        (body.sha !== null && !/^[a-f0-9]{40}$/.test(body.sha || ''))) {
      return respond({error: 'Invalid content update.'}, 400)
    }
    const validationError = validateContent(path, body.content)
    if (validationError) return respond({error: validationError}, 400)
    const current = await github(path)
    if (current.status === 404 && body.sha !== null) return respond({error: 'This entry was removed. Reload before saving.'}, 409)
    if (current.ok) {
      const entry = await current.json()
      if (body.sha !== entry.sha) return respond({error: 'Someone changed this entry. Reload before saving.'}, 409)
    } else if (current.status !== 404) return respond({error: 'Could not verify the latest version.'}, 502)
    const commit = await github(path, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        message: `Update ${path} from website admin`,
        content: Buffer.from(body.content, 'utf8').toString('base64'),
        ...(body.sha ? {sha: body.sha} : {}),
        branch: BRANCH,
      }),
    })
    if (!commit.ok) console.warn(JSON.stringify({schema_version:'1.0',event:'github-content-save-rejected',status:commit.status}))
    if (!commit.ok) return respond({error: commit.status === 409 ? 'This entry changed. Reload before saving.' : 'GitHub could not save this change.'}, commit.status === 409 ? 409 : 502)
    const saved = await commit.json()
    return respond({path, sha: saved.content?.sha, message: BRANCH === 'main' ? 'Published. Netlify will now update the website.' : 'Saved to the review branch. The live website has not changed.'})
  } catch (error) {
    if (error?.status === 403) return respond({error: 'Request was blocked for security.'}, 403)
    return respond({error: 'The admin could not complete that request.'}, 500)
  }
}
