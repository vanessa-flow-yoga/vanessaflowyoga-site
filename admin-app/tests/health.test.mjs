import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultSettings,validSettings,addManualChecks} from '../netlify/functions/health-store.mjs'
import {alertFailures} from '../netlify/functions/health-scheduled.mjs'
import {hasPrematureThirdParty,judgeSchedule,scheduleRequests} from '../netlify/functions/health-audit.mjs'

test('health alert settings accept chosen categories and reject invalid recipients',()=>{
  const settings=defaultSettings()
  assert.equal(validSettings(settings),true)
  assert.equal(validSettings({...settings,recipients:['not an email']}),false)
  assert.equal(validSettings({...settings,alertCategories:['unknown']}),false)
})

test('only selected red checks are emailed; manual failures remain visible',()=>{
  const settings={...defaultSettings(),alertCategories:['forms'],manual:{'form:retreat-interest':{status:'fail',checkedAt:'2026-09-24T10:00:00Z'}}}
  const report=addManualChecks({results:[{category:'media',name:'Missing image',status:'fail'},{category:'forms',name:'Contact form',status:'pass'}]},settings)
  assert.equal(report.summary.fail,2)
  assert.deepEqual(alertFailures(report,settings).map(item=>item.name),['retreat-interest form delivery'])
})

test('cookie audit distinguishes a gated iframe from an active third-party iframe',()=>{
  assert.equal(hasPrematureThirdParty('<iframe data-consent-src="https://maps.google.com/maps"></iframe>'),false)
  assert.equal(hasPrematureThirdParty('<iframe src="https://maps.google.com/maps"></iframe>'),true)
  assert.equal(hasPrematureThirdParty('<script src="https://www.googletagmanager.com/gtag/js"></script>'),true)
  assert.equal(hasPrematureThirdParty('<script src="https://momence.com/plugin/lead-form/lead-form.js"></script>'),false)
  assert.equal(hasPrematureThirdParty('<script src="https://momence.com/plugin/webchat/webchat.js"></script>'),true)
})

test('saved Instagram reports link to the Behold account, not the raw feed',()=>{
  const report=addManualChecks({results:[{category:'integrations',name:'Instagram feed',status:'fail',detail:'HTTP 402',url:'https://feeds.behold.so/old-feed'}]},defaultSettings())
  assert.equal(report.results[0].url,'https://app.behold.so/sign-in')
  assert.match(report.results[0].detail,/Behold returned HTTP 402/)
})

test('Momence schedule check mirrors the site request and flags rejected or reshaped feeds',()=>{
  const now=new Date('2026-12-03T09:00:00Z')
  for(const request of scheduleRequests(now))assert.match(request.url,/pageSize=100&page=0$/)
  const rejected=judgeSchedule(400,{message:'page is required'},{pregnancy:true,now})
  assert.equal(rejected.status,'fail');assert.match(rejected.detail,/page is required/)
  assert.equal(judgeSchedule(200,{items:[]},{now}).status,'fail')
  assert.equal(judgeSchedule(200,{payload:[{type:'semester'}]},{pregnancy:true,now}).status,'fail')
  const block={type:'semester',startsAt:'2027-01-10T00:00:00Z',teacherId:9368,locationId:9097,semester:{firstSessionStartsAt:'2027-01-10T17:00:00Z',lastSessionEndsAt:'2027-02-07T18:00:00Z'}}
  assert.equal(judgeSchedule(200,{payload:[block]},{pregnancy:true,now}).status,'pass')
  assert.equal(judgeSchedule(200,{payload:[{...block,semester:{lastSessionEndsAt:'2027-02-07T18:00:00Z'}}]},{pregnancy:true,now}).status,'fail')
  assert.equal(judgeSchedule(200,{payload:[]},{pregnancy:true,now}).status,'warn')
  assert.equal(judgeSchedule(200,{payload:[{type:'special-event-new',startsAt:'2026-12-04T19:15:00Z'}]},{now}).status,'pass')
  assert.equal(judgeSchedule(200,{payload:[{type:'fitness',startsAt:'2026-12-04T19:15:00Z'}]},{now}).status,'warn')
})
