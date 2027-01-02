import {credentialChecks} from './credential-health.mjs'
import {checkDeploy} from './site-checks.mjs'
import {createRequester} from './health-request.mjs'
export async function runEssential({request=fetch,now=new Date(),env=process.env}={}){
  const checks=[['Website live','https://vanessaflowyoga.co.uk/'],['Admin sign-in page','https://admin.vanessaflowyoga.co.uk/admin/'],['Admin login service','https://admin.vanessaflowyoga.co.uk/.netlify/identity/settings']]
  const get=createRequester({fetchImpl:request})
  const results=await Promise.all(checks.map(async([name,url])=>{
    let status='fail',detail='Could not reach the service'
    try{const response=await get(url);status=response.ok?'pass':'fail';detail=`HTTP ${response.status}`}catch{}
    return {category:name==='Admin login service'?'security':'availability',name,status,detail,url}
  }))
  results.push(...await credentialChecks({request,now,env}))
  // Hourly, so a failed Netlify build is caught the same day.
  if(request===fetch)results.push(await checkDeploy({token:env.VFY_GITHUB_CONTENT_TOKEN,now:now.getTime()}))
  return {schema_version:'1.0',checkedAt:now.toISOString(),results}
}
export function combineHealth(full,essential,now=new Date()){
  if(!essential)return full
  const names=new Set(essential.results.map(item=>item.name))
  const results=[...(full?.results||[]).filter(item=>!names.has(item.name)),...essential.results]
  if(!full||now.getTime()-Date.parse(full.checkedAt)>36*3600000)results.push({category:'availability',name:'Daily full audit overdue',status:'fail',detail:full?'The full website audit is more than 36 hours old. Check the daily monitor.':'No full website audit has been recorded yet.'})
  return {schema_version:'1.0',checkedAt:full?.checkedAt||essential.checkedAt,essentialCheckedAt:essential.checkedAt,results,summary:{pass:results.filter(item=>item.status==='pass').length,fail:results.filter(item=>item.status==='fail').length,warn:results.filter(item=>item.status==='warn').length}}
}
