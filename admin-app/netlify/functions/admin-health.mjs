import {combineHealth} from '../../lib/health-essential.mjs'
import {weeklyMessage,londonWeek} from '../../lib/health-notifications.mjs'
import {emailConfigured,sendHealthEmail} from '../../lib/health-email.mjs'
import {getUser,verifyRequestOrigin} from '@netlify/identity'
import {runAudit,CATEGORIES} from './health-audit.mjs'
import {manualItems,validSettings,readSettings,writeSettings,readReport,writeReport,addManualChecks,readNotificationState,writeNotificationState,readEssentialReport,readBrowserReport} from './health-store.mjs'

import {credentialStatus} from '../../lib/credential-health.mjs'
import {withBrowser} from '../../lib/health-browser.mjs'
import {reviewable} from '../../lib/health-review.mjs'
export {credentialStatus} from '../../lib/credential-health.mjs'
const response=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}})

export default async function handler(req){
  const user=await getUser()
  if(!user)return response({error:'Please sign in again.'},401)
  if(!user.roles?.includes('admin'))return response({error:'Admin access required.'},403)
  try{
    const url=new URL(req.url)
    if(req.method==='GET'){
      const [settings,rawReport,essential,state,browser]=await Promise.all([readSettings(),readReport(),readEssentialReport(),readNotificationState(),readBrowserReport()])
      const combined=essential&&(!rawReport||Date.parse(essential.checkedAt)>Date.parse(rawReport.checkedAt))?combineHealth(rawReport,essential):rawReport
      const report=combined?addManualChecks(withBrowser(combined,browser),settings):null
      const stale=report&&Date.now()-Date.parse(report.checkedAt)>36*60*60*1000
      return response({report,status:!report?'not-run':stale?'stale':report.summary.fail?'attention':report.summary.warn?'warning':'healthy',settings,manualItems,categories:CATEGORIES,credential:credentialStatus(),alertsConfigured:emailConfigured(),delivery:state.lastDelivery||null,lastWeeklySentAt:state.lastWeeklySentAt||null,essentialCheckedAt:essential?.checkedAt||null})
    }
    verifyRequestOrigin(req)
    if(req.method==='PUT'){
      const value=await req.json()
      if(!validSettings(value))return response({error:'Check the email addresses and alert choices.'},400)
      const current=await readSettings()
      const settings={...current,recipients:[...new Set(value.recipients.map(email=>email.trim().toLowerCase()))],alertCategories:[...new Set(value.alertCategories)]}
      await writeSettings(settings)
      return response({settings,message:'Email alert choices saved.'})
    }
    if(req.method==='POST'&&url.searchParams.get('weekly-email')==='1'){
      const settings=await readSettings(),raw=await readReport(),essential=await readEssentialReport()
      if(!raw)return response({error:'Run the website checks first so the report has current results.'},409)
      const combined=essential&&Date.parse(essential.checkedAt)>Date.parse(raw.checkedAt)?combineHealth(raw,essential):raw
      const report=addManualChecks(withBrowser(combined,await readBrowserReport()),settings),now=new Date(),state=await readNotificationState()
      await sendHealthEmail({recipients:settings.recipients,...weeklyMessage(report,now)})
      await writeNotificationState({...state,schema_version:'1.0',weeklyKey:londonWeek(now),lastWeeklySentAt:now.toISOString(),lastDelivery:{type:'weekly',status:'accepted',at:now.toISOString(),detail:'Accepted by email provider; confirm both inboxes.'}})
      return response({message:'Weekly report accepted for your saved recipients. Check both inboxes to confirm delivery.'})
    }
    if(req.method==='POST'&&url.searchParams.get('test-email')==='1'){
      const settings=await readSettings()
      await sendHealthEmail({recipients:settings.recipients,subject:'Vanessa Flow Yoga: health alert delivery test',text:'This is a requested test of Vanessa Flow Yoga website health alerts.\n\nPlease confirm this message arrived. The daily monitor checks selected website issues and the admin content connection, including token expiry.\n\nSent: '+new Date().toISOString()})
      return response({message:'Test email accepted by the email provider for your saved recipients. Check both inboxes to confirm delivery.'})
    }
    if(req.method==='POST'&&url.searchParams.get('manual')){
      const id=url.searchParams.get('manual'),value=await req.json()
      if(!manualItems.some(item=>item.id===id)||!['pass','fail'].includes(value.status))return response({error:'Unknown check result.'},400)
      const settings=await readSettings()
      settings.manual={...settings.manual,[id]:{status:value.status,checkedAt:new Date().toISOString(),by:user.email||'admin'}}
      await writeSettings(settings)
      return response({settings,message:'Manual test result recorded.'})
    }
    if(req.method==='POST'&&url.searchParams.get('review')){
      const link=url.searchParams.get('review'),value=await req.json(),settings=await readSettings()
      if(typeof value.ok!=='boolean')return response({error:'Unknown check result.'},400)
      const reviewed={...settings.reviewed}
      if(value.ok){
        if(!(await readReport())?.results.some(item=>item.url===link&&reviewable(item)))return response({error:'That link is no longer waiting for a manual check. Refresh the page.'},409)
        reviewed[link]={checkedAt:new Date().toISOString(),by:user.email||'admin'}
      }else delete reviewed[link]
      await writeSettings({...settings,reviewed})
      return response({message:value.ok?'Marked as working.':'Back on the list to check.'})
    }
    if(req.method==='POST'&&url.searchParams.get('run')==='1'){
      const report=await runAudit()
      await writeReport(report)
      return response({report:addManualChecks(withBrowser(report,await readBrowserReport()),await readSettings()),message:'Checks finished.'})
    }
    return response({error:'Method not allowed.'},405)
  }catch(error){return response({error:'Health check is unavailable. '+(error?.message||'Please try again.')},500)}
}
