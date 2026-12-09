import test from 'node:test'
import assert from 'node:assert/strict'
import {verifyGithubToken,parseBrowserReport,browserRows,withBrowser,category,OIDC_ISSUER,OIDC_AUDIENCE,REPOSITORY,WORKFLOW} from '../lib/health-browser.mjs'

const enc = value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')
async function keyPair() {
  const pair = await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  return {pair, keys:[{...jwk,kid:'k1',kty:'RSA'}]}
}
async function sign(pair, claims, kid='k1') {
  const head = enc({alg:'RS256',kid,typ:'JWT'}), body = enc(claims)
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${head}.${body}`))
  return `${head}.${body}.${Buffer.from(sig).toString('base64url')}`
}
const now = Date.parse('2026-12-03T09:00:00Z')
const good = {iss:OIDC_ISSUER,aud:OIDC_AUDIENCE,repository:REPOSITORY,ref:'refs/heads/main',workflow_ref:WORKFLOW,run_id:'123',exp:now/1000+300,nbf:now/1000-10}

test('only a GitHub-signed token from the site health workflow on main is accepted',async()=>{
  const {pair,keys} = await keyPair()
  assert.equal((await verifyGithubToken(await sign(pair,good),{keys,now})).run_id,'123')
  for (const [why,claims] of [
    ['other repo',{...good,repository:'someone/else'}],
    ['other branch',{...good,ref:'refs/heads/feature'}],
    ['other workflow',{...good,workflow_ref:`${REPOSITORY}/.github/workflows/other.yml@refs/heads/main`}],
    ['other audience',{...good,aud:'someone-else'}],
    ['expired',{...good,exp:now/1000-3600}],
    ['other issuer',{...good,iss:'https://evil.example'}],
  ]) await assert.rejects(verifyGithubToken(await sign(pair,claims),{keys,now}),Error,why)
  const token = await sign(pair,good)
  const [h,,s] = token.split('.')
  await assert.rejects(verifyGithubToken(`${h}.${enc({...good,repository:'x/y'})}.${s}`,{keys,now}),/Bad signature/)
  const other = await keyPair()
  await assert.rejects(verifyGithubToken(await sign(other.pair,good),{keys,now}),/Bad signature/)
  await assert.rejects(verifyGithubToken(await sign(pair,good,'unknown'),{keys,now}),/Unknown signing key/)
  await assert.rejects(verifyGithubToken('',{keys,now}),/Not a signed token/)
})

test('posted results are validated and trimmed',()=>{
  const report = parseBrowserReport({results:[{name:'Events grid filled /events (no cookie choice, desktop)',ok:false,detail:'Page shows:\n "No events"'}]},{run_id:'9'},new Date(now))
  assert.equal(report.results[0].detail,'Page shows: "No events"')
  assert.equal(report.runUrl,`https://github.com/${REPOSITORY}/actions/runs/9`)
  assert.throws(()=>parseBrowserReport({},{run_id:'9'}),/Missing results/)
  assert.throws(()=>parseBrowserReport({results:[{name:'x',ok:'yes'}]},{run_id:'9'}),/Malformed/)
  assert.throws(()=>parseBrowserReport({results:Array(2000).fill({name:'x',ok:true})},{run_id:'9'}),/Too many/)
})

test('browser failures appear on the health page, and a silent check is flagged',()=>{
  const browser = {checkedAt:'2026-12-03T08:56:00Z',runUrl:'https://github.com/x/actions/runs/1',results:[
    {name:'Events grid filled /events (no cookie choice, desktop)',ok:false,detail:'Page shows: "No events"'},
    {name:'Retreat early bird form usable /retreats (no cookie choice, phone)',ok:false,detail:'Momence form did not appear'},
    {name:'Buttons clickable / (no cookie choice, desktop)',ok:true,detail:''}]}
  const rows = browserRows(browser,new Date(now))
  assert.equal(rows[0].status,'fail'); assert.match(rows[0].detail,/1 passed, 2 failed/)
  assert.deepEqual(rows.slice(1).map(r=>[r.category,r.url]),[['integrations','https://vanessaflowyoga.co.uk/events'],['forms','https://vanessaflowyoga.co.uk/retreats']])
  assert.equal(browserRows({...browser,results:[browser.results[2]]},new Date(now))[0].status,'pass')
  assert.match(browserRows({...browser,results:[]},new Date(now+40*3600000))[0].detail,/Last reported 40 hours ago/)
  assert.equal(browserRows(null)[0].status,'warn')
  const merged = withBrowser({checkedAt:'x',results:[{category:'pages',name:'/',status:'pass'},{category:'pages',name:'Browser: old',status:'fail'}]},browser,new Date(now))
  assert.equal(merged.summary.fail,3); assert.equal(merged.summary.pass,1)
})

test('browser results are filed under the right health category',()=>{
  assert.equal(category('Save my spot retreat form usable /retreat-preview/siesta-soul-retreat (no cookie choice, phone)'),'forms')
  assert.equal(category('No tracking before cookie choice /about (no cookie choice, desktop)'),'cookies')
  assert.equal(category('Meta Pixel page view sent after Accept all / (all cookies accepted, desktop)'),'cookies')
  assert.equal(category('Events grid filled /events (no cookie choice, desktop)'),'integrations')
  assert.equal(category('Buttons clickable / (no cookie choice, phone)'),'mobile')
})
