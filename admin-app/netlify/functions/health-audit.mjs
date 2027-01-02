import {credentialChecks} from '../../lib/credential-health.mjs'
import {createRequester} from '../../lib/health-request.mjs'
import {checkCertificate,checkDomain,checkMail,checkCheckouts,checkRetreatForms} from '../../lib/site-checks.mjs'
const SITE = 'https://vanessaflowyoga.co.uk'
const ADMIN = 'https://vanessa-flow-yoga-admin.netlify.app'
const BEHOLD_DASHBOARD = 'https://app.behold.so/sign-in'
const FORMS = ['contact', 'membership', 'application']
const CATEGORIES = ['availability', 'pages', 'links', 'security', 'seo', 'forms', 'cookies', 'media', 'speed', 'mobile', 'integrations', 'github']

function requests() {
  const request = createRequester()
  const get = (url, method = 'GET') => request(url, {method, headers:{'user-agent':'VanessaFlowYoga-Health/2.0'}})
  async function probe(url) {
    try {
      let response = await get(url, 'HEAD')
      if (response.status === 405) response = await get(url)
      const status = response.status
      return {status, ok:status>=200&&status<400, warning:status===401||status===403||status===429}
    } catch (error) {return {status:0, ok:false, detail:error.message}}
  }
  return {request, get, probe}
}
async function parallel(items, limit, task) {
  let next = 0
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
    while(next<items.length){const index=next++;await task(items[index],index)}
  }))
}
function urls(html, base, expression) {
  return [...html.matchAll(expression)].map(match=>{
    try {return new URL(match[1].replaceAll('&amp;','&'),base).href} catch {return null}
  }).filter(Boolean)
}
function pagePath(url) {try{return new URL(url).pathname}catch{return ''}}
function result(category, name, status, detail = '', url = '') {return {category,name,status,detail,url}}
export function hasPrematureThirdParty(html){return /<(?:script|iframe)\b[^>]*\ssrc=["']https?:\/\/(?:www\.googletagmanager\.com|www\.google-analytics\.com|connect\.facebook\.net|www\.facebook\.com\/tr|maps\.google\.com|momence\.com\/plugin\/(?!lead-form\/))/i.test(html.replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi,''))}

export async function runAudit({site=SITE,admin=ADMIN}={}) {
  const {request,get,probe}=requests()
  // Certificate and domain expiry, email records, every checkout link in the
  // published prices and the retreat forms. Started first so they add no time.
  const siteChecks=Promise.all([checkCertificate(),checkDomain(),checkMail(),checkCheckouts(site),checkRetreatForms(site,request)])
  siteChecks.catch(()=>{}) // still reported where it is awaited below
  const checkedAt=new Date().toISOString(), results=await credentialChecks()
  const add=(category,name,status,detail='',url='')=>results.push(result(category,name,status,detail,url))
  let home, sitemap,library
  const homeStart=Date.now()
  try {home=await get(site+'/');add('availability','Website live',home.ok?'pass':'fail',`HTTP ${home.status}`,site+'/')
    add('speed','Homepage server response',Date.now()-homeStart<3000?'pass':'warn',`${Date.now()-homeStart} ms from this monitor; not a visitor speed score`)}
  catch(error){add('availability','Website live','fail',error.message,site+'/')}
  try {sitemap=await get(site+'/sitemap.xml');add('seo','Sitemap available',sitemap.ok?'pass':'fail',`HTTP ${sitemap.status}`,site+'/sitemap.xml')}
  catch(error){add('seo','Sitemap available','fail',error.message,site+'/sitemap.xml')}
  if(home?.ok){
    const headers=home.headers
    add('security','HTTPS and certificate',home.url.startsWith('https:')?'pass':'fail',home.url)
    for(const [name,header] of [['Content Security Policy','content-security-policy'],['Strict Transport Security','strict-transport-security'],['No MIME sniffing','x-content-type-options'],['Referrer Policy','referrer-policy']])add('security',name,headers.has(header)?'pass':'fail',headers.has(header)?'Present':'Missing')
  }
  const adminProbe=await probe(admin+'/admin/')
  add('availability','Admin sign-in page',adminProbe.ok?'pass':'fail',adminProbe.detail||`HTTP ${adminProbe.status}`,admin+'/admin/')
  const identity=await probe(admin+'/.netlify/identity/settings')
  add('security','Admin login service',identity.ok?'pass':'fail',identity.detail||`HTTP ${identity.status}`,admin+'/.netlify/identity/settings')
  let pagePaths=[]
  if(sitemap?.ok){try{const xml=await sitemap.text();pagePaths=[...new Set([...xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(match=>pagePath(match[1])).filter(Boolean))]}catch(error){add('seo','Sitemap contents','fail',error.message,site+'/sitemap.xml')}}
  try {const response=await get(admin+'/admin/media-library.json');if(response.ok){library=await response.json();pagePaths=[...new Set([...pagePaths,...(library.pages||[])])]}else add('media','Media inventory','warn',`HTTP ${response.status}`)}catch(error){add('media','Media inventory','warn',error.message)}
  add('seo','Pages listed in sitemap',pagePaths.length?'pass':'fail',`${pagePaths.length} pages`)
  const pageData=[]
  await parallel(pagePaths,10,async pathname=>{
    const url=new URL(pathname,site).href
    try {const response=await get(url);if(!response.ok){add('pages',pathname,'fail',`HTTP ${response.status}`,url);return}
      const html=await response.text();add('pages',pathname,/<html\b/i.test(html)?'pass':'fail',`HTTP ${response.status}`,url);pageData.push({url,pathname,html})
      const description=/<meta\s+name=["']description["'][^>]*content=["'][^"']+/i.test(html)
      const canonical=/<link\s+rel=["']canonical["'][^>]*href=["']https:\/\//i.test(html)
      if(!description||!canonical){const auxiliary=['/thanks.html','/thankyou.html','/404.html'].includes(pathname);add('seo',`Metadata ${pathname}`,auxiliary?'warn':'fail',`${description?'':'Description missing. '}${canonical?'':'Canonical missing.'}`,url)}
      if(pathname.startsWith('/post/')){const social=/<meta\s+property=["']og:image["'][^>]*content=["']https:\/\//i.test(html);const schema=html.includes('"@type":"BlogPosting"')||html.includes('"@type": "BlogPosting"');if(!social||!schema)add('seo',`Blog SEO ${pathname}`,'fail',`${social?'':'Social image missing. '}${schema?'':'Article schema missing.'}`,url)}
    }catch(error){add('pages',pathname,'fail',error.message,url)}
  })
  if(pagePaths.length&&pageData.length===pagePaths.length)add('seo','Page metadata',results.some(r=>r.category==='seo'&&r.name.startsWith('Metadata ')&&r.status==='fail')?'fail':'pass',`${pageData.length} pages checked`)
  const consentPages=pageData.filter(page=>!/<meta\s+name=["']robots["'][^>]*noindex/i.test(page.html))
  const missingConsent=consentPages.filter(page=>!/<script\b[^>]*\bsrc=["'](?:\/|\.\.\/)?consent\.js["']/i.test(page.html))
  add('cookies','Consent controls on pages',missingConsent.length?'fail':'pass',missingConsent.length?`${missingConsent.length} pages lack the consent script`:`${consentPages.length} pages checked; legal compliance is not certified`,missingConsent[0]?.url||site+'/cookies')
  const prematureThirdParty=pageData.filter(page=>hasPrematureThirdParty(page.html))
  add('cookies','Non-essential embeds held until consent',prematureThirdParty.length?'fail':'pass',prematureThirdParty.length?`${prematureThirdParty.length} pages include an active third-party script or frame before consent`:'No active tracking, map or Momence embeds found in initial page HTML',prematureThirdParty[0]?.url||site+'/')
  try {const response=await get(site+'/consent.js');const code=response.ok?await response.text():'';const gated=code.includes('if (c.functional && !loaded.functional)')&&code.includes('if (c.analytics && !loaded.analytics)')&&code.includes('if (c.marketing && !loaded.marketing)')&&code.includes("showBanner(); // nothing non-essential loads until a choice is made");add('cookies','Tracking loader consent gates',response.ok&&gated?'pass':'fail',response.ok?gated?'Functional, analytics and marketing loaders are gated':'Expected consent gates changed; review the script':`HTTP ${response.status}`,site+'/consent.js')}
  catch(error){add('cookies','Tracking loader consent gates','fail',error.message,site+'/consent.js')}
  const missingViewport=pageData.filter(page=>!/<meta\s+name=["']viewport["'][^>]*content=["'][^"']*width=device-width/i.test(page.html))
  add('mobile','Phone viewport configured',missingViewport.length?'fail':'pass',missingViewport.length?`${missingViewport.length} pages lack a responsive viewport`:`${pageData.length} pages checked; this does not prove visual layout`,missingViewport[0]?.url||site+'/')
  try {const response=await get(site+'/styles.css');const css=response.ok?await response.text():'';add('mobile','Responsive styles available',response.ok&&/@media\s*\(/.test(css)?'pass':'fail',response.ok?/@media\s*\(/.test(css)?'Mobile breakpoints found; visual changes still need browser review':'No responsive breakpoints found':`HTTP ${response.status}`,site+'/styles.css')}
  catch(error){add('mobile','Responsive styles available','fail',error.message,site+'/styles.css')}
  const internal=new Set(),external=new Set(),images=new Set(),forms=new Map()
  for(const {url,pathname,html} of pageData){
    for(const link of urls(html,url,/\bhref\s*=\s*["']([^"']+)["']/gi)){
      if(/^(?:mailto:|tel:|javascript:|data:)/i.test(link))continue
      const parsed=new URL(link)
      if(parsed.origin===new URL(site).origin)internal.add(parsed.origin+parsed.pathname+parsed.search)
      else if(parsed.protocol==='https:'||parsed.protocol==='http:')external.add(parsed.href)
    }
    for(const image of urls(html,url,/<img\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/gi))if(image.startsWith(site+'/'))images.add(image)
    for(const match of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)){
      const name=/\bname=["']([^"']+)["']/i.exec(match[1])?.[1]
      if(name&&/\bmethod=["']POST["']/i.test(match[1]))forms.set(name,{pathname,markup:match[0]})
    }
  }
  const robots=await probe(site+'/robots.txt')
  add('seo','Robots file',robots.ok?'pass':'fail',robots.detail||`HTTP ${robots.status}`,site+'/robots.txt')
  await parallel([...internal],12,async url=>{const check=await probe(url);add('links',`Internal ${new URL(url).pathname}`,(check.ok?'pass':'fail'),check.detail||`HTTP ${check.status}`,url)})
  await parallel([...external],12,async url=>{const check=await probe(url);add('links',`External ${new URL(url).hostname}`,check.ok?'pass':check.warning||!check.status?'warn':'fail',check.detail||`HTTP ${check.status}`,url)})
  for(const name of FORMS){const entry=forms.get(name);const found=!!entry&&new RegExp(`name=["']form-name["'][^>]*value=["']${name}["']`,'i').test(entry.markup);add('forms',`${name} form recognised`,found?'pass':'fail',entry?.pathname||'Not found')}
  const retreat=pageData.find(page=>page.pathname==='/retreats.html'||page.pathname==='/retreats');
  // /retreats carries either the teaser's Momence lead form or, while a retreat is live, the Save my spot form.
  const retreatLive=!!retreat&&/name=["']form-name["'][^>]*value=["']retreat-enquiry["']/i.test(retreat.html);
  if(retreatLive)add('forms','Retreat Save my spot form configured',/data-netlify=["']true["']/i.test(retreat.html)?'pass':'fail','Submission and email receipt require a real test',site+'/retreats');
  else add('forms','Retreat Momence lead form configured',retreat?.html.includes('id="momence-plugin-lead-form"')&&retreat.html.includes('source_id="')?'pass':'fail','Submission and receipt in Momence require a real test',site+'/retreats');
  // Photos used on pages must load. Library photos not on any page only warn:
  // the admin's photo list refreshes on its next build, so a just-deleted photo
  // can still be listed for a while.
  const onPages=new Set(images)
  for(const asset of library?.assets||[])images.add(site+asset.path)
  await parallel([...images],12,async url=>{const check=await probe(url);const used=onPages.has(url);add('media',pagePath(url),check.ok?'pass':used?'fail':'warn',check.ok||used?check.detail||`HTTP ${check.status}`:`HTTP ${check.status}. In the photo library but not used on any page; probably deleted, and the list updates on the admin's next build.`,url)})
  const behold=pageData.map(page=>/data-behold-url=["'](https:\/\/feeds\.behold\.so\/[^"']+)["']/i.exec(page.html)?.[1]).find(Boolean)
  if(behold){try{const response=await get(behold);const feed=await response.json().catch(()=>null);const overage=response.status===402&&feed?.errorCode==='pausedByOverage';add('integrations','Instagram feed (Behold)',response.ok&&Array.isArray(feed?.posts)?'pass':response.status===429?'warn':'fail',overage?'Monthly view allowance reached. Sign in to Behold to check usage; the feed is paused until the allowance resets or the plan changes.':response.ok?Array.isArray(feed?.posts)?`${feed.posts.length} posts available`:'Feed response has no posts list':feed?.message||`HTTP ${response.status}`,BEHOLD_DASHBOARD)}catch(error){add('integrations','Instagram feed (Behold)','warn',`Behold did not respond: ${error.message}`,BEHOLD_DASHBOARD)}}
  else add('integrations','Instagram feed (Behold)','warn','Feed address was not found in page links',BEHOLD_DASHBOARD)
  const momence=[...external].find(url=>new URL(url).hostname.endsWith('momence.com'))
  if(momence){const check=await probe(momence);add('integrations','Momence booking link',check.ok?'pass':check.warning?'warn':'fail',check.detail||`HTTP ${check.status}`,momence)}
  else add('integrations','Momence booking link','fail','No booking link found')
  const reviewsPage=pageData.find(page=>page.html.includes('id="reviewsGrid"')||page.html.includes("id='reviewsGrid'"))
  if(reviewsPage){const host=/id=["']reviewsGrid["'][^>]*data-host=["'](\d+)["']/i.exec(reviewsPage.html)?.[1];const signature=/id=["']reviewsGrid["'][^>]*data-signature=["']([a-f0-9]+)["']/i.exec(reviewsPage.html)?.[1]
    if(host&&signature){const url=`https://api.momence.com/host-plugins/host/${host}/reviews?pageSize=27&page=0&isFullLastNameVisible=false&isTextOnlyEnabled=true&s=${signature}`;const check=await probe(url);add('integrations','Momence reviews feed',check.ok?'pass':check.warning?'warn':'fail',check.detail||`HTTP ${check.status}`,url)}
    else add('integrations','Momence reviews feed','warn','Reviews embed settings not found')}
  await parallel(scheduleRequests(),2,async request=>{
    try{const response=await get(request.url);const data=await response.json().catch(()=>null);const verdict=judgeSchedule(response.status,data,{pregnancy:request.pregnancy});add('integrations',request.name,verdict.status,verdict.detail,request.url)}
    catch(error){add('integrations',request.name,'warn',`Momence did not respond: ${error.message}`,request.url)}
  })
  for(const rows of await siteChecks)results.push(...[rows].flat())
  return {checkedAt,site,results,summary:{pass:results.filter(r=>r.status==='pass').length,fail:results.filter(r=>r.status==='fail').length,warn:results.filter(r=>r.status==='warn').length},categories:CATEGORIES}
}

/* Momence schedule feed: the pregnancy blocks, events grid and thank-you purchase
 * check all read this public endpoint. Momence changed it once without notice
 * (Dec 2026: page became required, pageSize capped at 100) and the pages went
 * blank. These requests mirror the site's own, so a red here means visitors are
 * seeing empty calendars. */
export const MOMENCE_SCHEDULE='https://api.momence.com/host-plugins/host/13063/host-schedule/sessions'
export const PREGNANCY_TEACHER=9368
export function scheduleRequests(now=new Date()){
  const from=days=>encodeURIComponent(new Date(now.getTime()-days*86400000).toISOString())
  return [
    {name:'Momence schedule feed (pregnancy blocks)',url:`${MOMENCE_SCHEDULE}?teacherIds[]=${PREGNANCY_TEACHER}&startsAfter=${from(31)}&pageSize=100&page=0`,pregnancy:true},
    {name:'Momence schedule feed (events)',url:`${MOMENCE_SCHEDULE}?startsAfter=${from(0)}&pageSize=100&page=0`,pregnancy:false},
  ]
}
export function judgeSchedule(httpStatus,data,{pregnancy=false,now=new Date()}={}){
  if(httpStatus<200||httpStatus>=300)return {status:httpStatus===429?'warn':'fail',detail:`Momence rejected the request (HTTP ${httpStatus}${data?.message?`: ${data.message}`:''}). The website calendars will be empty until the request is updated.`}
  const list=data?.payload
  if(!Array.isArray(list))return {status:'fail',detail:'Momence response format changed: no session list. The website calendars will be empty.'}
  const broken=list.find(x=>!x||typeof x.type!=='string'||typeof x.startsAt!=='string'||Number.isNaN(Date.parse(x.startsAt)))
  if(broken)return {status:'fail',detail:'Momence session format changed (type or start time missing). The website calendars may be empty or wrong.'}
  if(pregnancy){
    const ours=list.filter(x=>x.teacherId===PREGNANCY_TEACHER&&x.locationId===9097&&!x.isCancelled)
    const blocks=ours.filter(x=>x.type==='semester'&&Date.parse(x.semester?.lastSessionEndsAt||x.endsAt)>=now.getTime())
    if(ours.some(x=>x.type==='semester'&&!x.semester?.firstSessionStartsAt))return {status:'fail',detail:'Momence block format changed (course dates missing). Pregnancy block dates may show wrongly.'}
    if(!blocks.length)return {status:'warn',detail:'Feed works, but no upcoming pregnancy blocks are on the Momence calendar, so the page shows "not on the calendar yet".'}
    return {status:'pass',detail:`${blocks.length} upcoming pregnancy block${blocks.length===1?'':'s'}`}
  }
  const events=list.filter(x=>x.type==='special-event-new'&&!x.isCancelled)
  return events.length?{status:'pass',detail:`${events.length} upcoming event${events.length===1?'':'s'} in the first 100 sessions`}:{status:'warn',detail:'Feed works, but no upcoming events were found, so the events page shows "No events on the calendar".'}
}

export {CATEGORIES,FORMS}
