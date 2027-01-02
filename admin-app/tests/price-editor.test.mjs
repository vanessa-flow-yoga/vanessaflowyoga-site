import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {changePrice, confirmPrice, preparePrices, newPlan, movePlan, removePlan} from '../lib/price-editor.mjs'
import {validateContent} from '../netlify/functions/admin-validation.mjs'
import fs from 'node:fs'
const require=createRequire(import.meta.url)
const prices=require('../../shared/prices.cjs')
// Options added later in the admin are left out, so a new price never breaks these tests.
const KNOWN_CUSTOM=['custom-mxdnsypj','custom-mxdnp03e']
const load=()=>{const data=JSON.parse(fs.readFileSync(new URL('../../content/prices.json',import.meta.url)));data.plans=data.plans.filter(plan=>!plan.id.startsWith('custom-')||KNOWN_CUSTOM.includes(plan.id));return data}
const find=(data,id)=>data.plans.find(plan=>plan.id===id)

test('current price file is schema 2.0 and valid everywhere',()=>{
 const data=load()
 assert.equal(data.schema_version,'2.0')
 assert.equal(prices.validate(data),null)
 assert.equal(validateContent('content/prices.json',JSON.stringify(data)),null)
})
test('schema 1.0 price files are refused',()=>{
 const data=load();data.schema_version='1.0'
 assert.match(validateContent('content/prices.json',JSON.stringify(data)),/out of date/)
})
test('link-only edits accept supplied Momence URLs without a duplicate price edit',()=>{
 const data=load()
 find(data,'limited').booking_url=' https://momence.com/m/111111 '
 preparePrices(data)
 assert.equal(find(data,'limited').product_id,'111111')
 assert.equal(find(data,'limited').booking_url,'https://momence.com/m/111111')
 assert.equal(validateContent('content/prices.json',JSON.stringify(data)),null)
})
test('changed price needs explicit confirmation and names the blocked plan',()=>{
 const data=load(),annual=find(data,'annual')
 changePrice(annual,850)
 assert.equal(annual.momence_confirmed_amount,null)
 assert.throws(()=>preparePrices(data),/Annual V Flow: tick.*£850/)
 confirmPrice(annual,true)
 preparePrices(data)
 assert.equal(validateContent('content/prices.json',JSON.stringify(data)),null)
})
test('a failed check leaves the editor data unchanged',()=>{
 const data=load()
 find(data,'intro').booking_url='https://evil.test/m/123'
 find(data,'limited').booking_url='https://momence.com/m/222222'
 const before=JSON.stringify(data)
 assert.throws(()=>preparePrices(data),/21-day intro pass: paste/)
 assert.equal(JSON.stringify(data),before)
})
test('a new option can be added, filled in, moved and removed',()=>{
 const data=load(),plan=newPlan(1765000000000)
 assert.match(plan.id,prices.CUSTOM_ID)
 data.plans.push(plan)
 assert.throws(()=>preparePrices(data),/enter a name/)
 Object.assign(plan,{name:'Student V Flow',kicker:'For students',amount:45,points:['Four classes every four weeks',''],button:'Choose Student',booking_url:'https://momence.com/m/990001'})
 confirmPrice(plan,true)
 preparePrices(data)
 assert.deepEqual(plan.points,['Four classes every four weeks'])
 assert.equal(plan.product_id,'990001')
 assert.equal(validateContent('content/prices.json',JSON.stringify(data)),null)
 assert.equal(movePlan(data.plans,data.plans.length-1,-1),true)
 assert.equal(data.plans.at(-2).id,plan.id)
 assert.equal(movePlan(data.plans,1,-1),false,'nothing moves above the intro pass')
 assert.equal(removePlan(data.plans,data.plans.findIndex(p=>p.id==='unlimited')),false,'core plans stay')
 assert.equal(removePlan(data.plans,data.plans.findIndex(p=>p.id===plan.id)),true)
 assert.equal(data.plans.some(p=>p.id===plan.id),false)
})
test('the server rejects unsafe or conflicting price lists',()=>{
 const check=(change)=>{const data=load();change(data);return validateContent('content/prices.json',JSON.stringify(data))}
 assert.match(check(d=>d.plans.reverse()),/intro pass must stay first/)
 assert.match(check(d=>{d.plans=d.plans.filter(p=>p.id!=='annual')}),/core membership option is missing/)
 assert.match(check(d=>{find(d,'intro').hidden=true}),/always shown/)
 assert.match(check(d=>{find(d,'annual').featured=true}),/Only one shown option/)
 assert.equal(check(d=>{find(d,'annual').featured=true;find(d,'annual').hidden=true}),null)
 assert.match(check(d=>{const p=find(d,'annual');p.booking_url='https://momence.com/m/973006';p.product_id='973006'}),/same Momence product \(973006\)/)
 assert.match(check(d=>{find(d,'limited').name='<script>'}),/enter a name/)
 assert.match(check(d=>{find(d,'limited').points=['a','b','c','d','e','f']}),/up to 5 bullet points/)
 assert.match(check(d=>{d.plans.push({...structuredClone(find(d,'limited')),id:'../etc'})}),/unknown option/)
 assert.match(check(d=>{find(d,'limited').amount+=1}),/tick the confirmation/)
})
test('pricing cards render in order, skip hidden plans and escape text',()=>{
 const data=load()
 find(data,'annual').hidden=true
 find(data,'limited').hidden=false
 find(data,'limited').name='Limited & friends'
 const html=prices.renderRows(data.plans,'page')
 assert.equal(html.includes('data-plan="annual"'),false)
 assert.equal(html.includes('data-plan="intro"'),false)
 assert.match(html,/Limited &amp; friends/)
 assert.ok(html.indexOf('data-plan="unlimited"')<html.indexOf('data-plan="limited"'))
 assert.match(html,/<article class="way-card featured" data-plan="unlimited">\n        <span class="ribbon">Most popular<\/span>/)
 assert.match(html,/£72<span class="per">\/ 4 weeks<\/span>/)
})
test('cards sit in rows: start, class passes, memberships',()=>{
 const data=load()
 data.plans.push({...structuredClone(find(data,'custom-mxdnsypj')),id:'custom-dropin',name:'Drop-in',amount:15,period:'class',group:'start',classes:1,booking_url:'https://momence.com/m/990777',product_id:'990777',momence_confirmed_amount:15})
 assert.equal(prices.validate(data),null)
 const ids=html=>[...html.matchAll(/data-plan="([a-z0-9-]+)"/g)].map(m=>m[1])
 assert.deepEqual(ids(prices.renderCards(data.plans,'start')),['custom-dropin'])
 assert.equal(prices.startHeading(data.plans),'Getting started','the first row is retitled once a drop-in joins it')
 assert.equal(prices.startHeading(load().plans),'Intro pass')
 const rows=prices.renderRows(data.plans,'page')
 assert.deepEqual([...rows.matchAll(/data-group="([a-z]+)"/g)].map(m=>m[1]),['pass','membership'])
 assert.deepEqual(ids(rows),['custom-mxdnsypj','custom-mxdnp03e','ten-pack','unlimited','annual'])
 find(data,'unlimited').hidden=true;find(data,'annual').hidden=true
 assert.equal(prices.renderRows(data.plans,'page').includes('Memberships'),false,'an empty row is left out')
 assert.equal(find(data,'ten-pack').group,'pass')
 delete find(data,'ten-pack').group
 assert.equal(prices.groupOf(find(data,'ten-pack')),'pass','plans saved before rows existed still get a row')
})
test('per-class prices are calculated from the price',()=>{
 const data=load()
 assert.equal(prices.perClass(find(data,'custom-mxdnsypj')),'£16.67 a class')
 assert.equal(prices.perClass(find(data,'custom-mxdnp03e')),'£16 a class')
 assert.equal(prices.perClass(find(data,'unlimited')),'£9 a class at twice a week')
 assert.equal(prices.perClass(find(data,'annual')),'£8.08 a class at twice a week')
 assert.equal(prices.perClass(find(data,'intro')),'£5.83 a class at twice a week')
 assert.equal(prices.perClass({amount:15,classes:1}),'Pay as you go')
 assert.equal(prices.perClass({amount:15}),'')
 assert.match(prices.renderRows(data.plans,'home'),/<div class="per-class" data-per-class="unlimited">£9 a class at twice a week<\/div>/)
})
test('row and class counts are checked',()=>{
 const check=(change)=>{const data=load();change(data);return prices.validate(data)}
 assert.match(check(d=>{find(d,'annual').group='top'}),/which row/)
 assert.match(check(d=>{find(d,'intro').group='pass'}),/Intro pass row/)
 assert.match(check(d=>{find(d,'annual').unlimited_weeks=2.5}),/unlimited weeks/)
 assert.match(check(d=>{find(d,'custom-mxdnp03e').classes=0}),/number of classes/)
 assert.match(check(d=>{find(d,'annual').classes=10}),/not both/)
})
test('a blank class count is removed on save',()=>{
 const data=load(),plan=find(data,'custom-mxdnp03e')
 plan.classes=null
 preparePrices(data)
 assert.equal('classes' in plan,false)
 assert.equal(validateContent('content/prices.json',JSON.stringify(data)),null)
})
test('purchase value map covers every plan, hidden ones included',()=>{
 const data=load();find(data,'annual').hidden=true
 const map=new Function(`return {\n${prices.renderValueMap(data.plans)}\n}`)()
 for(const plan of data.plans)assert.equal(map[plan.product_id],plan.amount)
})
test('no more than the cap can be shown at once',()=>{
 const data=load(),extra=n=>({...structuredClone(find(data,'limited')),id:`custom-test${n}`,name:`Option ${n}`,booking_url:`https://momence.com/m/99000${n}`,product_id:`99000${n}`,featured:false,hidden:false})
 const shown=()=>data.plans.filter(p=>p.id!=='intro'&&!p.hidden).length
 let n=0
 while(shown()<prices.LIMITS.shown)data.plans.push(extra(++n))
 assert.equal(prices.validate(data),null)
 data.plans.push(extra(++n))
 assert.match(prices.validate(data),/Show up to 7 options/)
 data.plans.at(-1).hidden=true
 assert.equal(prices.validate(data),null,'hidden extras are allowed')
})
test('homepage cards match the pricing page options and order',()=>{
 const data=load();find(data,'annual').hidden=true
 const home=prices.renderRows(data.plans,'home'),page=prices.renderRows(data.plans,'page')
 const ids=html=>[...html.matchAll(/data-plan="([a-z0-9-]+)"/g)].map(m=>m[1])
 assert.deepEqual(ids(home),ids(page))
 assert.deepEqual(ids(home),['custom-mxdnsypj','custom-mxdnp03e','ten-pack','unlimited'])
 assert.equal(home.includes('ribbon'),false)
 assert.match(home,/href="membership.html"/)
})
