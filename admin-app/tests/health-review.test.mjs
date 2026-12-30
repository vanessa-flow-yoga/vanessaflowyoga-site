import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewable,applyReviews,problemsFirst} from '../lib/health-review.mjs'
import {addManualChecks,defaultSettings} from '../netlify/functions/health-store.mjs'
const url='https://www.tiktok.com/@vanessa.flow.yoga'
const link={category:'links',name:'External www.tiktok.com',status:'warn',detail:'HTTP 403',url}
const now=new Date('2026-12-29T16:00:00Z'),saved={[url]:{checkedAt:'2026-12-29T15:00:00Z'}}
test('a blocked outside link can be confirmed, and the summary follows',()=>{
  assert.equal(applyReviews([link],{},now)[0].reviewable,true)
  assert.equal(applyReviews([link],saved,now)[0].status,'pass')
  const settings={...defaultSettings(),reviewed:{[url]:{checkedAt:new Date().toISOString()}}}
  assert.deepEqual(addManualChecks({results:[link]},settings).summary,{pass:1,fail:0,warn:0})
})
test('a confirmation expires and never hides a failure or another warning',()=>{
  assert.equal(applyReviews([link],saved,new Date('2027-02-08T15:00:00Z'))[0].status,'pass')
  assert.equal(applyReviews([link],saved,new Date('2027-02-10T15:00:00Z'))[0].status,'warn')
  assert.equal(applyReviews([{...link,status:'fail',detail:'HTTP 404'}],saved,now)[0].status,'fail')
  assert.equal(reviewable({category:'availability',name:'Email sender records (SPF)',status:'warn',detail:'There are 2 SPF records.'}),false)
})
test('problems are listed first, otherwise in their original order',()=>{
  const rows=['pass','warn','fail','pass','fail'].map((status,id)=>({status,id}))
  assert.deepEqual(problemsFirst(rows).map(row=>row.id),[2,4,1,0,3])
})
