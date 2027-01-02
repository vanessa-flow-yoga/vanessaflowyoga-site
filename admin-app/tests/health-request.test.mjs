import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {createRequester} from '../lib/health-request.mjs'
import {runEssential} from '../lib/health-essential.mjs'

const fast={timeoutMs:80,retryTimeoutMs:150,pauseMs:5}
// A real local server: `handler(request, response, visit number)`.
async function serve(t,handler){
  let visits=0
  const server=http.createServer((req,res)=>handler(req,res,++visits))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.closeAllConnections();server.close()})
  return {url:`http://127.0.0.1:${server.address().port}`,visits:()=>visits}
}

test('a page that is slow once is tried again and passes',async t=>{
  const site=await serve(t,(req,res,visit)=>{if(visit>1)res.end('hello')})
  const response=await createRequester(fast)(site.url+'/')
  assert.equal(await response.text(),'hello')
  assert.equal(site.visits(),2)
})
test('a page that stalls halfway through is tried again',async t=>{
  const site=await serve(t,(req,res,visit)=>{res.write('half ');if(visit>1)res.end('whole')})
  assert.equal(await (await createRequester(fast)(site.url+'/')).text(),'half whole')
})
test('a page that never answers still fails, after two tries',async t=>{
  const site=await serve(t,()=>{})
  await assert.rejects(createRequester(fast)(site.url+'/'),/tried twice/)
  assert.equal(site.visits(),2)
})
test('a real error page is reported straight away, not retried',async t=>{
  const site=await serve(t,(req,res)=>{res.statusCode=500;res.end('broken')})
  assert.equal((await createRequester(fast)(site.url+'/')).status,500)
  assert.equal(site.visits(),1)
})
test('the address after a redirect and the headers are kept',async t=>{
  const site=await serve(t,(req,res)=>{if(req.url==='/old'){res.writeHead(302,{location:'/new'});return res.end()}res.setHeader('x-check','yes');res.end('ok')})
  const response=await createRequester(fast)(site.url+'/old')
  assert.equal(response.url,site.url+'/new')
  assert.equal(response.headers.get('x-check'),'yes')
})
test('an unread response cannot crash the run when its timer ends',async t=>{
  const crashes=[],note=error=>crashes.push(error)
  process.on('unhandledRejection',note);t.after(()=>process.off('unhandledRejection',note))
  const site=await serve(t,(req,res)=>res.end('x'.repeat(60000)))
  const response=await createRequester(fast)(site.url+'/')
  await new Promise(resolve=>setTimeout(resolve,120))
  response.body.cancel()
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.deepEqual(crashes,[])
})
test('no retry late in a run, and nothing starts after the time budget',async t=>{
  const site=await serve(t,()=>{})
  await assert.rejects(createRequester({...fast,retryUntilMs:50})(site.url+'/'))
  assert.equal(site.visits(),1)
  await assert.rejects(createRequester({...fast,stopAfterMs:0,retryUntilMs:0})(site.url+'/'),/ran out of time/)
  assert.equal(site.visits(),1)
})
test('the hourly check does not report the website down after one dropped request',async()=>{
  const seen=new Set()
  const request=async url=>{if(!seen.has(url)){seen.add(url);throw Error('dropped')}return new Response('ok')}
  const report=await runEssential({request,env:{}})
  assert.equal(report.results.find(row=>row.name==='Website live').status,'pass')
  const down=await runEssential({request:async()=>{throw Error('down')},env:{}})
  assert.equal(down.results.find(row=>row.name==='Website live').status,'fail')
})
