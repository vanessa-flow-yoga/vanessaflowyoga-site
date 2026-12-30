import {getStore} from '@netlify/blobs'
import {CATEGORIES,FORMS} from './health-audit.mjs'
import {applyReviews} from '../../lib/health-review.mjs'

const store = () => getStore({name:'vfy-health',consistency:'strong'})
export const manualItems = [
  {id:'form:retreat-interest',label:'retreat-interest form delivery',url:'/retreats'},
  {id:'form:retreat-enquiry',label:'Save my spot (retreat booking) form delivery',url:'/retreats'},
  ...FORMS.map(name=>({id:`form:${name}`,label:`${name} form delivery`,url:name==='retreat-interest'?'/retreats':name==='application'?'/work-with-us':`/${name}`})),
]

export function defaultSettings() {
  return {recipients:['hello@charlie-harris.com','vanessa@vanessaflowyoga.co.uk'],alertCategories:[...CATEGORIES],manual:{}}
}

export function validSettings(value) {
  if(!value || !Array.isArray(value.recipients) || value.recipients.length>5 ||
      value.recipients.some(email=>typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      !Array.isArray(value.alertCategories) || value.alertCategories.some(category=>!CATEGORIES.includes(category)))return false
  return true
}

export async function readSettings() {return await store().get('settings',{type:'json'}) || defaultSettings()}
export async function writeSettings(value) {await store().setJSON('settings',value)}
export async function readReport() {return await store().get('latest-report',{type:'json'})}
export async function writeReport(value) {await store().setJSON('latest-report',value)}
export function addManualChecks(report,settings) {
  // Older saved reports pointed Instagram's action at the raw feed response.
  // Keep that historical result, but always send the editor to Behold.
  const results=applyReviews(report.results,settings.reviewed).map(item=>item.category==='integrations'&&item.name.startsWith('Instagram feed')?{
    ...item,
    name:'Instagram feed (Behold)',
    detail:item.detail==='HTTP 402'?'Behold returned HTTP 402. Check feed usage and plan in your Behold account.':item.detail,
    url:'https://app.behold.so/sign-in',
  }:item)
  for(const item of manualItems){const record=settings.manual?.[item.id];if(record?.status==='fail')results.push({category:item.id.startsWith('form:')?'forms':item.id,name:item.label,status:'fail',detail:`Manual check failed on ${record.checkedAt?.slice(0,10)||'an unknown date'}`,url:item.url})}
  return {...report,results,summary:{pass:results.filter(r=>r.status==='pass').length,fail:results.filter(r=>r.status==='fail').length,warn:results.filter(r=>r.status==='warn').length}}
}

export async function readNotificationState(){return await store().get('notification-state',{type:'json'})||{schema_version:'1.0'}}
export async function writeNotificationState(value){await store().setJSON('notification-state',value)}
export async function readEssentialReport(){return await store().get('essential-report',{type:'json'})}
export async function writeEssentialReport(value){await store().setJSON('essential-report',value)}
export async function readBrowserReport(){return await store().get('browser-report',{type:'json'})}
export async function writeBrowserReport(value){await store().setJSON('browser-report',value)}
