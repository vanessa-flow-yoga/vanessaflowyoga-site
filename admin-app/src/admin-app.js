import checkout from '../../shared/checkout.cjs'
import {changePrice, confirmPrice, preparePrices, newPlan, movePlan, removePlan} from '../lib/price-editor.mjs'
import prices from '../../shared/prices.cjs'
import {resolveEditorMode} from '../lib/editor-mode.mjs'
import {MAX_ORIGINAL, MAX_SAVED, photoFilename, targetSize} from '../lib/image-upload.mjs'
import legal from '../../shared/legal.cjs'
import popup from '../../shared/popup.cjs'
import teaser from '../../shared/retreat-teaser.cjs'
import retreatPage from '../../shared/retreat-page.cjs'
import {login, logout, getUser, handleAuthCallback, acceptInvite, requestPasswordRecovery, updateUser} from '@netlify/identity'
import {problemsFirst} from '../lib/health-review.mjs'
import YAML from 'yaml'
import timetableRules from '../../shared/timetable.cjs'
import latestRules from '../../shared/latest.cjs'
import {NAV, TAB_LABELS, ALSO_ON, COPY_SECTIONS, navFor, tabsFor, parseRoute, routeFor, draftKey} from '../lib/admin-nav.mjs'
import {openPreview, showHtml} from './preview.js'
import {openMarketing} from './marketing.js'

const root = document.getElementById('app')
const demo = ['localhost', '127.0.0.1'].includes(location.hostname)
const state = {user: null, mode: 'readonly', view: 'home', path: null, sha: null, data: null, postBody: '', message: '', error: '', reviewed: null, route: '#/', section: null, editing: false, snapshot: ''}
const field = (key, label, max = 160, type = 'text', options) => ({key, label, max, type, options})
const pageHome = [field('hero_line','Main headline',24),field('hero_accent','Highlighted word',16),field('hero_lead','Short introduction',130,'textarea'),field('timetable_intro','Timetable introduction',130,'textarea'),field('welcome_one','Welcome paragraph one',230,'textarea'),field('welcome_two','Welcome paragraph two',230,'textarea'),field('principles_intro','Principles introduction',140,'textarea'),field('principle_welcoming','Welcoming card',130,'textarea'),field('principle_dedicated','Dedicated card',130,'textarea'),field('principle_passion','Passion card',130,'textarea'),field('principle_integrity','Integrity card',130,'textarea'),field('ways_intro','Ways to practise introduction',150,'textarea')]
const pageClasses = [field('timetable_intro','Timetable introduction',130,'textarea'),field('categories_intro','Class categories introduction',150,'textarea'),field('reviews_intro','Reviews introduction',150,'textarea'),field('heat_one','About infrared heat',330,'textarea'),field('heat_two','Unheated classes',170,'textarea'),field('heat_three','What to bring to a hot class',340,'textarea'),field('pregnancy_one','Pregnancy yoga introduction',220,'textarea'),field('pregnancy_two','Pregnancy yoga details',260,'textarea'),field('pregnancy_three','Pregnancy yoga closing',200,'textarea')]
const pageMembership = [field('hero_intro','Pricing introduction',160,'textarea'),field('newcomer_intro','Newcomer introduction',170,'textarea'),field('benefits_intro','Benefits introduction',130,'textarea'),field('benefit_mood','Find your mood',150,'textarea'),field('benefit_temperature','Your temperature',150,'textarea'),field('benefit_welcome','A warm welcome',160,'textarea'),field('benefit_community','Community',170,'textarea'),field('benefit_teachers','Teachers',140,'textarea'),field('benefit_home','Practise at home',160,'textarea'),field('help_intro','Help choosing',170,'textarea')]
const cardFields = [field('id','Internal card ID',40),field('size','Card size',0,'select',['big','standard']),field('kind','Card type',0,'select',['event','news','class','post','offer']),field('tag','Small label',24),field('headline','Front headline',44),field('sub','Front detail',70),field('body','Back description',230,'textarea'),field('cta','Button wording',36),field('href','Button link',220),field('image','Photo',220,'image','images'),field('colour','Card colour',0,'select',['mint','purple','coral','yellow']),field('expires','Last day to show',0,'date')]
const classFields = [field('time','Start time',0,'time'),field('name','Class name',32),field('style','Colour group',0,'select',['flow','sweat','calm','found'])]
const generalFields = [field('eyebrow','Small label',45),field('headline','Title',55),field('intro','Teaser wording',270,'textarea'),field('hero_video','Background video',500,'video','videos/retreats'),field('hero_image','Video poster / fallback photo',220,'image','images/retreats'),field('hero_alt','Photo description',130),field('interest_heading','Form heading',65),field('interest_description','Form introduction',240,'textarea'),field('momence_form_code','Momence form embed code',12000,'textarea')]
const postFields = [field('title','Article headline',100),field('description','Article summary and default search description',220,'textarea'),field('seo_title','Search result title (optional)',65),field('seo_description','Search result description (optional)',160,'textarea'),field('category','Category',0,'select',['Beginners','Breathwork','Hot yoga','Poses','Wellbeing','Yoga 101']),field('published','Publication date',0,'date'),field('readTime','Reading time',30),field('image','Cover image',220,'image','images/blog'),field('hero_alt','Cover image alt text (optional)',130),field('social_image','Social sharing image (optional)',220,'image','images/blog')]
const popupFields = [field('schedule_enabled','Use a schedule (UK dates, inclusive)',0,'checkbox'),field('start_date','First day to show (optional)',0,'date'),field('end_date','Last day to show (optional)',0,'date'),field('enabled','Show popup on the website',0,'checkbox'),field('eyebrow','Small label',45),field('headline','Headline',70),field('message','Message',320,'textarea'),field('button_text','Button wording (optional)',35),field('button_url','Button link (optional)',300),field('image','Photo (optional)',220,'image','images'),field('image_alt','Photo description',130),field('delay_seconds','Seconds before opening (0–60)',0,'number'),field('pages','Where to show',0,'select',['homepage','all'])]
const legalFields = [field('heading','Section heading',160),field('body','Section text',20000,'textarea')]
const sections = [
  {id:'terms',title:'Terms and conditions',intro:'Edit each section and the updated date. Use blank lines for paragraphs, - for bullet points, **bold** and [link wording](https://example.com).',path:'content/legal/terms.json',legal:true},
  {id:'cancellation',title:'Cancellation policy',intro:'The full cancellation and freeze rules live here. Terms and FAQs link here. Edit sections and the updated date.',path:'content/legal/cancellation.json',legal:true},
  {id:'retreat-terms',title:'Retreat terms',intro:'The booking terms for retreats: deposits, payments, cancellations and liability. Retreat pages link here. Edit sections and the updated date.',path:'content/legal/retreat-terms.json',legal:true},
  {id:'privacy',title:'Privacy policy',intro:'How personal data is collected, used and protected. Edit sections and the updated date. Sections marked Set by the website describe how the site actually works, so they cannot be edited or removed here. Ask Charlotte if one needs changing.',path:'content/legal/privacy.json',legal:true},
  {id:'cookies',title:'Cookie policy',intro:'Edit the general sections and the updated date. Sections marked Set by the website describe how the site actually works, so they cannot be edited or removed here. Ask Charlotte if one needs changing.',path:'content/legal/cookies.json',legal:true},
  {id:'popup',title:'Website popup',intro:'Switch your announcement on or off and change its message. It shows once per visit, after cookie choices. Leave the photo or both button fields blank to hide them.',path:'content/popup.json',fields:popupFields},
  {id:'home-copy',title:'Homepage wording',intro:'Change the words visitors see on the homepage. Character limits protect the layout.',path:'content/page-copy/home.json',fields:pageHome},
  {id:'classes-copy',title:'Classes page wording',intro:'Edit classes-page descriptions. The weekly schedule has its own section.',path:'content/page-copy/classes.json',fields:pageClasses},
  {id:'membership-copy',title:'Pricing page wording',intro:'Edit the pricing page descriptions. Prices have their own safety check.',path:'content/page-copy/membership.json',fields:pageMembership},
  {id:'latest',title:'Homepage cards',intro:'Refresh the five homepage cards. Set an end date for time-limited promotions.',path:'content/latest.json',list:'tiles',itemFields:cardFields},
  {id:'timetable',title:'Weekly timetable',intro:'Update the website timetable here. Bookings in Momence must be changed separately.',path:'content/timetable.json',list:'days',fixed:true},
  {id:'prices',title:'Membership options and prices',intro:'Add, change, hide or reorder the options on the pricing page. Set each one up in Momence first.',path:'content/prices.json'},
  {id:'retreats-general',title:'General retreats page',intro:'Edit the general teaser, replace its background video and paste the lead form embed from Momence.',path:'content/retreats-general.json',fields:generalFields},
  {id:'retreats',title:'Upcoming retreats',intro:'Build a retreat landing page. Each retreat has its own address from its first publish. Tick it live and the Retreats menu link goes to it.',collection:'retreats'},
  {id:'posts',title:'Blog posts',intro:'Newest publication date first. Write a new post or update an existing article.',collection:'posts'},
  {id:'media',title:'Photo library',intro:'Browse site photos and videos, see file details, and check how each one is described on the website.'},
  {id:'marketing',title:'Website stats',intro:'Visits, where people come from, and where they click to book. From Google Analytics, updated every morning.'},
  {id:'health',title:'Site health',intro:'See what is working, what needs attention, and when hands-on checks were last completed.'},
]

function el(tag, className, text) { const node=document.createElement(tag); if(className) node.className=className; if(text!==undefined) node.textContent=text; return node }
function button(text, className, onClick) {const node=el('button',className,text);node.type='button';node.addEventListener('click',onClick);return node}
function message(text, error=false) {return el('div',`message${error?' message--error':''}`,text)}
function escapeHtml(value) {return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
function setMessage(text,error=false){state.message=error?'':text;state.error=error?text:'';const slot=document.getElementById('status');if(slot)slot.replaceChildren(text?message(text,error):'')}
// Resize to at most 2000px on the longest side and save as WebP (JPEG where
// the browser cannot encode WebP), so uploads stay light for visitors.
async function prepareWebPhoto(file){if(!/^image\/(?:jpeg|png|webp)$/.test(file.type))throw Error('Choose a JPG, PNG or WebP photo.');let bitmap;try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{throw Error('Could not read this photo.')}const size=targetSize(bitmap.width,bitmap.height);const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,size.width,size.height);bitmap.close?.();const encode=(type,quality)=>new Promise((resolve)=>canvas.toBlob(resolve,type,quality));let blob=await encode('image/webp',0.82);if(!blob||blob.type!=='image/webp')blob=await encode('image/jpeg',0.85);if(!blob)throw Error('Could not prepare this photo.');if(blob.size>MAX_SAVED&&blob.type==='image/webp')blob=await encode('image/webp',0.7)||blob;return blob}
function slug(value) {return String(value).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80)}

function loginScreen(mode='login',token=''){
  root.innerHTML=`<div class="login"><section class="login__brand"><div class="login__logo"><img src="/images/new-logo.png" alt="Vanessa Flow Yoga"></div><div class="login__welcome"><span class="login__kicker">A little space to grow</span><h1>Your studio,<br>your stories.</h1><p>Keep the words, classes, stories and retreats on your website feeling just like you.</p></div><a href="https://vanessaflowyoga.co.uk">← Back to the website</a></section><section class="login__form-wrap"><div class="login__card"><span class="eyebrow">Your website studio</span><h2>${mode==='invite'?'Set your password':mode==='recovery'?'Choose a new password':mode==='forgot'?'Reset your password':'Lovely to see you'}</h2><p class="muted">${mode==='login'?'Sign in to look after your website.':'This account is for the website admin only.'}</p><div id="status"></div><form id="auth-form">${mode==='login'||mode==='forgot'?'<label class="field"><span>Email address</span><input name="email" type="email" autocomplete="email" required></label>':''}${mode!=='forgot'?`<label class="field"><span>${mode==='login'?'Password':'New password'}</span><input name="password" type="password" autocomplete="${mode==='login'?'current-password':'new-password'}" minlength="12" required></label>`:''}<button class="btn btn--primary full" type="submit">${mode==='invite'?'Create account':mode==='recovery'?'Save new password':mode==='forgot'?'Send reset link':'Sign in'}</button></form><p><button id="auth-switch" class="btn btn--plain" type="button">${mode==='login'?'Forgot your password?':'Back to sign in'}</button></p></div></section></div>`
  document.getElementById('auth-switch').onclick=()=>loginScreen(mode==='login'?'forgot':'login')
  if(demo)document.getElementById('status').replaceChildren(message('Visual preview only. Email/password sign-in becomes active after Netlify Identity is enabled.'))
  document.getElementById('auth-form').onsubmit=async(event)=>{
    event.preventDefault();const form=event.currentTarget;const submit=form.querySelector('button[type=submit]');submit.disabled=true;setMessage('')
    try{const data=new FormData(form);if(mode==='login') await login(data.get('email'),data.get('password'))
      else if(mode==='forgot'){await requestPasswordRecovery(data.get('email'));setMessage('Check your inbox for a password reset link.');return}
      else if(mode==='invite') await acceptInvite(token,data.get('password'))
      else await updateUser({password:data.get('password')})
      state.user=await getUser();await loadMode();renderShell();route()
    }catch(error){setMessage(error.message||'Unable to sign in. Please try again.',true)}finally{submit.disabled=false}
  }
}

function renderShell(){
  root.innerHTML=`<div class="shell"><aside class="sidebar" id="sidebar"><div class="sidebar__brand"><div class="sidebar__identity"><img src="/images/new-logo.png" alt="Vanessa Flow Yoga"><small>Website studio</small></div><button class="mobile-menu" id="menu-button" aria-label="Open menu">☰</button></div><nav id="side-nav"></nav><div class="sidebar__bottom"><div>${escapeHtml(state.user?.email||'Local preview')}</div><button id="sign-out">Sign out</button></div></aside><div class="main"><header class="topbar"><strong>Website studio <span>✳</span></strong><a href="https://vanessaflowyoga.co.uk" target="_blank" rel="noopener">View live website ↗</a></header><main class="content" id="content"></main></div></div>`
  const nav=document.getElementById('side-nav');const navButton=(label,id)=>{const b=button(label,'',()=>navigate(routeFor(id)));b.dataset.id=id;return b};nav.appendChild(navButton('Overview','home'));for(const group of NAV){nav.appendChild(el('span','nav-group',group.group));for(const item of group.items)nav.appendChild(navButton(item.label,item.id))}
  const content=document.getElementById('content');for(const type of ['input','change','click'])content.addEventListener(type,scheduleDraftState)
  document.getElementById('menu-button').onclick=()=>document.getElementById('sidebar').classList.toggle('open')
  document.getElementById('sign-out').onclick=async()=>{if(isDirty()&&!confirm(LEAVE))return;leaveEditor();if(!demo)await logout();state.user=null;loginScreen()}
}
function activeNav(id){const owner=id==='home'?'home':navFor(id)?.id;document.querySelectorAll('#side-nav button').forEach(b=>b.classList.toggle('active',b.dataset.id===owner));document.getElementById('sidebar').classList.remove('open')}
function openHome(){
  state.view='home';leaveEditor();activeNav('home');const content=document.getElementById('content')
  content.innerHTML='<section class="hero"><span class="eyebrow">Your website studio</span><h1>Welcome back to the flow.</h1><p>Choose what to update. Changes go live when you publish them. Use Preview first if you want to check how they look.</p></section><div class="note"><strong>Site health</strong><div id="health-status">Checking monitoring…</div><div id="credential-status" hidden></div><button type="button" id="health-open">Open site health →</button></div><div id="quick-groups"></div><div class="note"><strong>Good to know</strong><br>Website timetable and prices do not change Momence bookings or checkout products. Check those separately before publishing here.</div>'
  const groups=document.getElementById('quick-groups')
  for(const group of NAV){groups.appendChild(el('h2','quick-group',group.group));const grid=el('div','quick-grid');for(const item of group.items){const card=button('','quick',()=>navigate(routeFor(item.id)));card.append(el('strong','',item.label),el('span','',item.blurb),el('em','','Open →'));grid.appendChild(card)}groups.appendChild(grid)}
  document.getElementById('health-open').onclick=()=>navigate(routeFor('health'));loadHealth()
}
async function loadHealth(){const slot=document.getElementById('health-status');const credentialSlot=document.getElementById('credential-status');if(demo){slot.textContent='Open Site health to preview the dashboard. Live checks appear after sign-in.';return}try{const response=await fetch('/.netlify/functions/admin-health',{credentials:'same-origin'});const data=await response.json();if(!response.ok)throw Error(data.error||'Monitoring unavailable');slot.textContent=data.status==='not-run'?'No site health check has run yet.':data.status==='stale'?'Checks are overdue. Open Site health to run them now.':data.status==='attention'?`${data.report.summary.fail} checks need attention.`:data.status==='warning'?`${data.report.summary.warn} checks need review.`:'Last site health check passed.';const credential=data.credential;const date=new Date(`${credential.expiresAt}T00:00:00Z`).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});credentialSlot.textContent=credential.status==='unknown'?'Action needed: set the GitHub token expiry date in the admin project.':credential.status==='missing'?'GitHub content connection is not set up yet.':credential.status==='expired'?`Action needed: GitHub content token expired on ${date}.`:credential.status==='expiring'?`Action needed: GitHub content token expires on ${date} (${credential.daysLeft} days left).`:`GitHub content token expires on ${date}.`;credentialSlot.classList.toggle('message--error',credential.status==='unknown'||credential.status==='missing'||credential.status==='expired'||credential.status==='expiring');credentialSlot.hidden=!credentialSlot.classList.contains('message--error')}catch{slot.textContent='Monitoring status unavailable.';credentialSlot.textContent='GitHub connection status unavailable.';credentialSlot.hidden=false}}
function heading(title,intro){const wrap=el('div','page-head');const left=el('div');left.innerHTML=`<span class="eyebrow">Manage content</span><h1>${escapeHtml(title)}</h1><p>${escapeHtml(intro)}</p>`;wrap.appendChild(left);return wrap}
async function api(query,options){if(demo){if(options)throw Error('Local preview is read-only. Sign in on the hosted admin to save.');const url=new URLSearchParams(query);if(url.has('collection')){const posts=url.get('collection')==='posts';const r=await fetch(posts?'/content/latest-posts.json':'/content/retreat-list.json');if(!r.ok)throw Error('Could not load preview entries.');const data=await r.json();return {entries:posts?data.posts.map(p=>({name:p.title,title:p.title,published:p.published,path:`post/${p.href.split('/').pop()}.md`})):(data.retreats||[]).map(r=>({name:r.title,path:`content/retreats/${r.slug}.json`}))}}if(url.get('path')?.endsWith('.md'))throw Error('Existing blog articles open after the hosted admin is connected.');const r=await fetch('/'+url.get('path'));if(!r.ok)throw Error('Could not load local preview data.');return {path:url.get('path'),sha:null,content:await r.text()}}const url='/.netlify/functions/admin-content?'+new URLSearchParams(query);const r=await fetch(url,{credentials:'same-origin',...options});const json=await r.json();if(!r.ok)throw Error(json.error||'Unable to load content.');return json}
async function loadMode(){if(demo)return;const result=await resolveEditorMode(()=>api({mode:'1'}));state.mode=result.mode;state.modeError=result.error}
async function openSection(id){const section=sections.find(s=>s.id===id);state.view=id;leaveEditor();activeNav(id);const content=document.getElementById('content');content.replaceChildren(heading(section.title,section.intro),el('div','loading','Loading…'));try{await loadMode();if(id==='media'){await openMedia(section);return}if(id==='health'){await openHealth(section);return}if(id==='marketing'){await openMarketing(content,{demo});return}if(section.collection){await listEntries(section);return}const entry=await api({path:section.path});state.path=section.path;state.sha=entry.sha;state.data=JSON.parse(entry.content);renderEditor(section)}catch(error){content.appendChild(message(error.message,true))}}

function formatBytes(bytes){return bytes<1024?`${bytes} B`:bytes<1048576?`${Math.round(bytes/1024)} KB`:`${(bytes/1048576).toFixed(1)} MB`}
function mediaCard(asset,onRemove){
  const card=el('details','media-card');const summary=el('summary','media-card__summary');const thumb=el('span','media-card__thumb');let dimensions=null
  if(asset.type==='image'){const image=el('img');image.src=asset.thumb||asset.path;image.alt='';image.loading='lazy';image.onload=()=>{if(dimensions)dimensions.textContent=`${image.naturalWidth} × ${image.naturalHeight} px`};thumb.appendChild(image)}
  else thumb.appendChild(el('span','media-card__video','▶ Video'))
  const identity=el('span','media-card__identity');identity.append(el('strong','',asset.filename+(asset.library&&!asset.uses.length?' · in library':'')),el('small','',`${asset.format} · ${formatBytes(asset.bytes)} · ${asset.uses.length} ${asset.uses.length===1?'reference':'references'}`));summary.append(thumb,identity,el('span','media-card__chevron','⌄'));card.appendChild(summary)
  const body=el('div','media-card__body');dimensions=el('p','media-card__dimensions',asset.type==='video'?'Video file':'Dimensions load with the image');body.appendChild(dimensions)
  const original=el('a','media-card__original','Open original ↗');original.href=asset.thumb&&!asset.thumb.startsWith('data:')?asset.thumb:asset.path;original.target='_blank';original.rel='noopener';body.appendChild(original)
  const imageUses=asset.uses.filter(use=>use.kind==='Image'||use.kind==='Background image');const altValues=[...new Set(imageUses.map(use=>use.alt).filter(value=>value!==null))]
  body.appendChild(el('h3','','Alt text on the site'))
  if(!imageUses.length)body.appendChild(el('p','muted','No image placement with alt text was found.'))
  else if(!altValues.length)body.appendChild(el('p','media-warning','No alt text found in the indexed page placements.'))
  else for(const alt of altValues)body.appendChild(el('p','media-alt',alt===''?'Empty alt text (decorative image)':alt))
  const titles=[...new Set(asset.uses.map(use=>use.title).filter(Boolean))]
  body.appendChild(el('h3','','Image title'))
  body.appendChild(el('p','muted',titles.length?titles.join(' · '):'No separate image title is set. Page and article titles are listed below.'))
  body.appendChild(el('h3','','Used on'))
  if(!asset.uses.length)body.appendChild(el('p','muted',asset.library?'Saved in the photo library and not used on a page yet. Choose it from any photo field.':asset.pending?'Uploaded recently. Its page references show here after the website next updates.':'No reference found in the current site build. It may be unused or loaded dynamically.'))
  if(asset.library&&!asset.uses.length&&!demo&&onRemove){const status=el('p','muted');const remove=button('Remove from the photo library','subpanel__remove',async()=>{if(!confirm(`Remove ${asset.filename} from the photo library? This cannot be undone here.`))return;remove.disabled=true;status.textContent='Checking it is not used anywhere…';try{await api({'media-file':asset.path.slice(1)},{method:'DELETE'});libraryUploads.splice(0,libraryUploads.length,...libraryUploads.filter(item=>item.path!==asset.path));onRemove(asset)}catch(error){status.textContent=error.message;remove.disabled=false}});body.append(remove,status)}
  else {
    const list=el('ul','media-uses');for(const use of asset.uses){const item=el('li');const label=use.pageTitle||use.page;const link=el('a','',label);link.href=use.page;link.target='_blank';link.rel='noopener';item.appendChild(link);item.appendChild(el('small','',`${use.kind}${use.alt===null?'':use.alt===''?' · decorative':` · alt: ${use.alt}`}`));list.appendChild(item)}body.appendChild(list)
  }
  card.appendChild(body);return card
}
function libraryUploadPanel(onAdded){
  const panel=el('section','panel library-upload');panel.appendChild(el('h2','','Add photos to the library'))
  panel.appendChild(el('p','muted','Photos are resized for the web and saved for later. They go live on the website when you publish a page that uses them, so adding photos here does not use any website publishes.'))
  const describe=el('label','field');describe.appendChild(el('span','','What is in the photos? (optional, used for the file names)'));const description=el('input');description.maxLength=80;description.placeholder='For example: hot yoga class at the Clitheroe studio';describe.appendChild(description);panel.appendChild(describe)
  const pick=el('label','field');pick.appendChild(el('span','','Choose photos'));const files=el('input');files.type='file';files.multiple=true;files.accept='image/jpeg,image/png,image/webp';files.disabled=demo||state.mode==='readonly';pick.append(files,el('small','',demo?'Photo upload is available after sign-in.':'JPG, PNG or WebP, up to 25 MB each. Choose several at once if you like.'));panel.appendChild(pick)
  const progress=el('ul','library-upload__progress');panel.appendChild(progress)
  files.onchange=async()=>{const chosen=[...(files.files||[])];if(!chosen.length)return;files.disabled=true;progress.replaceChildren();let done=0
    for(const file of chosen){const row=el('li','',`${file.name}: preparing…`);progress.appendChild(row);try{const asset=await uploadLibraryPhoto(file,description.value);row.textContent=asset.reused?`${file.name}: already in the library as ${asset.filename}, so no copy was made`:`${file.name}: saved as ${asset.filename}`;row.className='ok';done++;if(!asset.reused)onAdded(asset)}catch(error){row.textContent=`${file.name}: ${error.message}`;row.className='error'}}
    progress.appendChild(el('li','summary',`${done} of ${chosen.length} saved to the library.`));files.value='';files.disabled=false}
  return panel
}
async function openMedia(section){
  const content=document.getElementById('content');const loaded=await libraryPhotos();const data={...loaded.data,assets:[...loaded.assets.filter(asset=>!loaded.data.assets.some(item=>item.path===asset.path)),...loaded.data.assets]};
  content.replaceChildren(heading(section.title,section.intro));content.appendChild(libraryUploadPanel(asset=>{data.assets.unshift(asset);render()}));const note=el('div','note','Alt text belongs to each page placement, so one photo may have several descriptions. Add the description where you use the photo.');content.appendChild(note)
  const controls=el('div','media-controls');const search=el('input');search.type='search';search.placeholder='Search filename, page or alt text';search.setAttribute('aria-label','Search media');const filter=el('select');filter.setAttribute('aria-label','Filter media');for(const [value,label] of [['all','All media'],['images','Images'],['videos','Videos'],['unreferenced','No references found'],['missing-alt','Missing alt text']]){const option=el('option','',label);option.value=value;filter.appendChild(option)}controls.append(search,filter);content.appendChild(controls)
  const count=el('p','media-count');const grid=el('div','media-grid');content.append(count,grid)
  function render(){const term=search.value.trim().toLowerCase();const matches=data.assets.filter(asset=>{if(filter.value==='images'&&asset.type!=='image')return false;if(filter.value==='videos'&&asset.type!=='video')return false;if(filter.value==='unreferenced'&&asset.uses.length)return false;if(filter.value==='missing-alt'&&!asset.uses.some(use=>use.kind==='Image'&&use.alt===null))return false;return !term||[asset.path,...asset.uses.flatMap(use=>[use.pageTitle,use.page,use.alt,use.title])].some(value=>String(value||'').toLowerCase().includes(term))});count.textContent=`${matches.length} of ${data.assets.length} files`;grid.replaceChildren(...matches.map(asset=>mediaCard(asset,removed=>{data.assets=data.assets.filter(item=>item.path!==removed.path);render()})));if(!matches.length)grid.appendChild(el('p','muted','No media matches this search.'))}
  search.addEventListener('input',render);filter.addEventListener('change',render);render()
}

const healthLabels={availability:'Site and admin',pages:'All pages',links:'Internal and external links',security:'Security and HTTPS',seo:'Search and blog SEO',forms:'Forms configured',cookies:'Cookies and tracking',media:'Images and videos',speed:'Server response time',mobile:'Mobile setup checks',integrations:'Instagram and Momence',github:'GitHub connection'}
async function healthApi(suffix='',options){const response=await fetch('/.netlify/functions/admin-health'+suffix,{credentials:'same-origin',...options});const data=await response.json();if(!response.ok)throw Error(data.error||'Health checks are unavailable.');return data}
function healthStatusLabel(status){return status==='fail'?'Needs attention':status==='warn'?'Check manually':status==='pass'?'Working':'Not checked'}
const openHealthSections=new Set()
async function openHealth(section){
  const content=document.getElementById('content');const data=demo?{status:'not-run',report:null,categories:Object.keys(healthLabels),manualItems:[{id:'form:contact',label:'contact form delivery',url:'/contact'},{id:'form:membership',label:'membership form delivery',url:'/membership'},{id:'form:application',label:'application form delivery',url:'/work-with-us'},{id:'form:retreat-interest',label:'retreat-interest form delivery',url:'/retreats'}],settings:{recipients:['hello@charlie-harris.com','vanessa@vanessaflowyoga.co.uk'],alertCategories:Object.keys(healthLabels),manual:{}},alertsConfigured:false,credential:{status:'ok',expiresAt:'2026-10-24'}}:await healthApi()
  content.replaceChildren(heading(section.title,section.intro))
  const toolbar=el('div','health-toolbar');const run=button('Run checks now','btn btn--primary',async()=>{run.disabled=true;run.textContent='Checking the website…';feedback.textContent='Checking pages, links, images and services. This can take a moment.';try{await healthApi('?run=1',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});await openHealth(section)}catch(error){feedback.textContent=error.message;run.disabled=false;run.textContent='Run checks now'}});run.disabled=demo;toolbar.appendChild(run);const checked=data.report?.checkedAt?new Date(data.report.checkedAt).toLocaleString('en-GB'):'Never';toolbar.appendChild(el('span','muted',`Last automatic check: ${checked}`));content.appendChild(toolbar)
  const feedback=el('div','health-feedback');feedback.setAttribute('role','status');content.appendChild(feedback)
  const overview=el('div',`health-overview health-overview--${data.status}`);overview.appendChild(el('strong','',data.status==='attention'?`${data.report.summary.fail} checks need attention`:data.status==='warning'?`${data.report.summary.warn} checks need review`:data.status==='healthy'?'Automatic checks passed':data.status==='stale'?'Checks are overdue':'No automatic results yet'));overview.appendChild(el('p','',data.status==='not-run'?'The daily monitor will run after deployment. You can also run it here.':'Automatic checks do not submit forms or prove legal compliance. Hands-on test records are below.'));content.appendChild(overview)
  const categories=el('div','health-categories');for(const category of data.categories){const rows=problemsFirst(data.report?.results.filter(item=>item.category===category)||[]);const fail=rows.filter(item=>item.status==='fail').length,warn=rows.filter(item=>item.status==='warn').length;const status=!rows.length?'unknown':fail?'fail':warn?'warn':'pass';const card=el('details',`health-category health-category--${status}`);card.open=openHealthSections.has(category);card.addEventListener('toggle',()=>openHealthSections[card.open?'add':'delete'](category));const summary=el('summary');summary.append(el('span','health-dot',status==='pass'?'✓':status==='fail'?'!':status==='warn'?'?':'–'),el('strong','',healthLabels[category]||category),el('small','',!rows.length?'Not checked yet':fail?`${fail} failed`:warn?`${warn} need review`:`${rows.length} passed`));card.appendChild(summary);const list=el('div','health-results');for(const item of rows){const row=el('div',`health-result health-result--${item.status}`);row.appendChild(el('span','',healthStatusLabel(item.status)));const main=el('div');main.appendChild(el('strong','',item.name));if(item.detail)main.appendChild(el('small','',item.detail));if(item.url){const link=el('a','',item.url.startsWith('https://app.behold.so/')?'Check Behold account ↗':'Open ↗');link.href=item.url;link.target='_blank';link.rel='noopener';main.appendChild(link)}
    if(item.reviewable||item.reviewed){const mark=button(item.reviewed?'Undo':"I checked: it's fine",item.reviewed?'btn btn--plain':'btn btn--soft',async()=>{mark.disabled=true;try{await healthApi('?review='+encodeURIComponent(item.url),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ok:!item.reviewed})});await openHealth(section)}catch(error){feedback.textContent=error.message;mark.disabled=false}});main.appendChild(mark)}
    row.appendChild(main);list.appendChild(row)}if(!rows.length)list.appendChild(el('p','muted','No result has been recorded yet.'));card.appendChild(list);categories.appendChild(card)}content.appendChild(categories)
  content.appendChild(el('div','note','Cookie, speed and mobile checks run with the site audit. They cover consent gates, server response and responsive setup. They do not certify GDPR compliance, measure real visitor speed or catch every visual layout issue. We review those separately when the site changes.'))
  const manual=el('section','panel health-manual');manual.appendChild(el('h2','','Form delivery tests'));manual.appendChild(el('p','muted','Automatic checks confirm that forms exist, but cannot prove an enquiry reached your inbox. Send a test entry, check its arrival, then record the result here.'))
  for(const item of data.manualItems){const record=data.settings.manual?.[item.id];const row=el('div','manual-row');const left=el('div');left.appendChild(el('strong','',item.label));left.appendChild(el('small','',record?`${record.status==='pass'?'✓ Passed':'! Failed'} · last tested ${new Date(record.checkedAt).toLocaleString('en-GB')}`:'Not tested yet'));row.appendChild(left);const actions=el('div','manual-actions');const open=el('a','btn btn--soft',item.id.startsWith('form:')?'Open form ↗':'Open page ↗');open.href='https://vanessaflowyoga.co.uk'+item.url;open.target='_blank';open.rel='noopener';actions.appendChild(open);for(const [status,label] of [['pass',item.id.startsWith('form:')?'I confirmed receipt':'I checked: passed'],['fail','Mark failed']]){const control=button(label,status==='pass'?'btn btn--soft':'btn btn--plain',async()=>{if(demo)return;control.disabled=true;try{await healthApi('?manual='+encodeURIComponent(item.id),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({status})});await openHealth(section)}catch(error){feedback.textContent=error.message;control.disabled=false}});control.disabled=demo;actions.appendChild(control)}row.appendChild(actions);manual.appendChild(row)}content.appendChild(manual)
  const alerts=el('section','panel health-alerts');alerts.appendChild(el('h2','','Email me if…'));alerts.appendChild(el('p','muted','Choose who receives an email when a selected check is red. Addresses are stored privately with the admin project. Weekly status emails go out on Monday mornings. Essential availability and token checks run hourly; the full site audit runs daily. New failures and recoveries trigger alerts without repeating unchanged issues. Token warnings escalate at 14 days, 7 days, 1 day and expiry.'))
  if(!data.alertsConfigured)alerts.appendChild(el('div','message message--error','Email sending is not active yet. Add RESEND_API_KEY and HEALTH_ALERT_FROM to this admin Netlify project, then redeploy and test delivery.'))
  const label=el('label','field');label.appendChild(el('span','','Notification email addresses (one per line)'));const emails=el('textarea');emails.value=data.settings.recipients.join('\n');emails.rows=3;label.appendChild(emails);alerts.appendChild(label)
  const choices=el('div','alert-choices');for(const category of data.categories){const option=el('label','alert-choice');const input=el('input');input.type='checkbox';input.value=category;input.checked=data.settings.alertCategories.includes(category);option.append(input,el('span','',healthLabels[category]||category));choices.appendChild(option)}alerts.appendChild(choices)
  const save=button('Save email choices','btn btn--primary',async()=>{if(demo)return;save.disabled=true;try{const recipients=emails.value.split(/[\n,;]+/).map(value=>value.trim()).filter(Boolean);const alertCategories=[...choices.querySelectorAll('input:checked')].map(input=>input.value);await healthApi('',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({recipients,alertCategories})});await openHealth(section)}catch(error){feedback.textContent=error.message;save.disabled=false}});save.disabled=demo;alerts.appendChild(save);
  const testEmail=button('Send test email','btn btn--soft',async()=>{testEmail.disabled=true;try{const result=await healthApi('?test-email=1',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});feedback.textContent=result.message}catch(error){feedback.textContent=error.message}finally{testEmail.disabled=demo||!data.alertsConfigured}});testEmail.disabled=demo||!data.alertsConfigured;alerts.appendChild(testEmail);
  const weeklyEmail=button('Send weekly report now','btn btn--soft',async()=>{weeklyEmail.disabled=true;try{const result=await healthApi('?weekly-email=1',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});feedback.textContent=result.message}catch(error){feedback.textContent=error.message}finally{weeklyEmail.disabled=demo||!data.alertsConfigured}});weeklyEmail.disabled=demo||!data.alertsConfigured;alerts.appendChild(weeklyEmail);
  const delivery=data.delivery||data.report?.notification;if(delivery)alerts.appendChild(el('p','muted',`Last email attempt: ${delivery.status}${delivery.at?' · '+new Date(delivery.at).toLocaleString('en-GB'):''}${delivery.detail?'. '+delivery.detail:''}.`));
  alerts.appendChild(el('p','muted',`Last weekly report accepted: ${data.lastWeeklySentAt?new Date(data.lastWeeklySentAt).toLocaleString('en-GB'):'Not sent yet'}.`));
  if(data.essentialCheckedAt)alerts.appendChild(el('p','muted',`Latest essential check: ${new Date(data.essentialCheckedAt).toLocaleString('en-GB')}.`));
  content.appendChild(alerts)
  const expiry=new Date(`${data.credential.expiresAt}T00:00:00Z`).toLocaleDateString('en-GB');content.appendChild(el('div','note',data.credential.status==='unknown'?'GitHub publishing token expiry is not configured. Set its actual expiry date in the admin project.':`GitHub publishing token: ${data.credential.status==='expired'?'expired':data.credential.status==='expiring'?'renew soon':'expires'} ${expiry}.`))
}

// Membership options editor. Rules and limits: shared/prices.cjs.
function pricesEditor(container){
  const plans=state.data.plans,L=prices.LIMITS,holder=el('div');container.appendChild(holder)
  // Which row the card sits in, and the class count behind its per-class price.
  const valueFields=(parent,plan)=>{
    const rowLabel=el('label','field');rowLabel.appendChild(el('span','','Row on the pricing page and homepage'));const select=el('select');for(const group of prices.GROUPS){const option=el('option','',group.label);option.value=group.id;select.appendChild(option)}select.value=prices.groupOf(plan);select.onchange=()=>{plan.group=select.value;state.reviewed=null};rowLabel.append(select,el('small','','The Intro pass row holds the intro pass and anything that sits beside it, such as a drop-in.'));parent.appendChild(rowLabel)
    const preview=el('p','muted');const show=()=>{const line=prices.perClass(plan);preview.textContent=line?`Per-class price on the card: ${line}`:'No per-class price on the card.'}
    const count=(key,title,hint,max)=>{const label=el('label','field');label.appendChild(el('span','',title));const input=el('input');input.type='number';input.min='1';input.max=String(max);input.step='1';input.value=plan[key]??'';input.oninput=()=>{plan[key]=input.value.trim()===''?null:Number(input.value);state.reviewed=null;show()};label.append(input,el('small','',hint));parent.appendChild(label)}
    count('classes','Number of classes (class passes and drop-ins)','For example 5 for a 5 class pass, 1 for a drop-in. Leave blank for unlimited options.',200)
    count('unlimited_weeks','Weeks of unlimited classes (unlimited options)','For example 4 for a four-weekly membership, 52 for a year. The card shows the price per class at twice a week.',104)
    show();parent.appendChild(preview)
  }
  const tick=(parent,plan,key,title,detail)=>{const label=el('label','rt-ed__tick');const box=el('input');box.type='checkbox';box.checked=!!plan[key];const text=el('span');text.append(el('b','',title),el('small','',detail));label.append(box,text);box.onchange=()=>{plan[key]=box.checked;state.reviewed=null;redraw()};parent.appendChild(label)}
  function redraw(){
    holder.replaceChildren()
    plans.forEach((plan,index)=>{
      const intro=plan.id==='intro',core=prices.CORE.includes(plan.id)
      const panel=el('div','subpanel'+(plan.hidden?' subpanel--hidden':''));const head=el('div','subpanel__head')
      head.appendChild(el('h3','',`${plan.name||'New option'}${plan.hidden?' (hidden)':''}${plan.featured&&!plan.hidden&&!intro?' · Most popular':''}`))
      if(!intro){const tools=el('div','subpanel__tools');const up=button('Move up','',()=>{movePlan(plans,index,-1);redraw()});up.disabled=index<=1;const down=button('Move down','',()=>{movePlan(plans,index,1);redraw()});down.disabled=index>=plans.length-1;tools.append(up,down);if(!core)tools.appendChild(button('Remove','subpanel__remove',()=>{if(confirm(`Remove ${plan.name||'this option'} from the pricing page?`)){removePlan(plans,index);redraw()}}));head.appendChild(tools)}
      panel.appendChild(head)
      if(intro){panel.appendChild(el('p','muted','Always shown first on the pricing page. Its wording is in the Page wording tab above.'));fields(panel,plan,[field('amount','Website price in £',0,'number'),field('booking_url','Momence checkout link',2048),field('product_id','Momence product ID',30)])}
      else{
        fields(panel,plan,[field('name','Name on the card',L.name),field('kicker','Small label above the name (optional)',L.kicker),field('amount','Website price in £',0,'number'),field('period','Shown after the price, for example 4 weeks (optional)',L.period),field('button','Button wording',L.button),field('booking_url','Momence checkout link',2048),field('product_id','Momence product ID',30)])
        valueFields(panel,plan)
        const box=el('label','field');box.appendChild(el('span','','Bullet points, one per line'));const area=el('textarea');area.value=plan.points.join('\n');area.rows=Math.max(4,plan.points.length+1);area.oninput=()=>{plan.points=area.value.split('\n').filter((line,i,all)=>line.trim()||i<all.length-1)};box.append(area,el('small','',`Up to ${L.points}, each under ${L.point} characters.`));panel.appendChild(box)
        tick(panel,plan,'featured','"Most popular" ribbon','Highlights this card on the pricing page. Only one shown option can have it.')
        tick(panel,plan,'hidden','Hide from the website',core?'Takes it off the pricing page and the homepage. The intro pass page still mentions Unlimited by price.':'Keeps the details here without showing the card on the pricing page or homepage.')
      }
      const label=el('label','price-confirmation');const input=el('input');input.type='checkbox';input.dataset.priceConfirmation='true';input.checked=plan.amount===plan.momence_confirmed_amount;input.onchange=()=>confirmPrice(plan,input.checked);const text=el('span','',`I have checked that £${plan.amount} matches the price in Momence.`);text.dataset.priceConfirmationLabel='true';label.append(input,text);panel.appendChild(label)
      holder.appendChild(panel)
    })
    const shownCount=plans.filter(item=>item.id!=='intro'&&!item.hidden).length;holder.prepend(el('p',shownCount>L.shown?'media-warning':'muted',`${shownCount} of ${L.shown} options shown besides the intro pass.${shownCount>=L.shown?' New options start hidden. Hide another option to show one.':''}`));if(plans.length<L.plans)holder.appendChild(button('+ Add a membership option','btn btn--soft',()=>{const plan=newPlan();plan.hidden=shownCount>=L.shown;plans.push(plan);redraw();holder.lastElementChild?.previousElementSibling?.scrollIntoView({behavior:'smooth',block:'center'})}))
    else holder.appendChild(el('p','muted',`You have the maximum of ${L.plans} options. Remove one to add another.`))
  }
  redraw()
}

// Photo library: photos saved to images/library for later use. Library
// uploads do not rebuild the website; a photo goes live with the first page
// published using it. Not-yet-built photos are shown through the admin.
const WEB_IMAGE=/^\/images\/[A-Za-z0-9_\-/%.]+\.(?:jpe?g|png|webp|gif|avif)$/i
const libraryUploads=[]
async function photoBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Could not read photo.'));reader.readAsDataURL(blob)})}
async function uploadLibraryPhoto(file,description){
  if(!/^image\/(?:jpeg|png|webp)$/.test(file.type))throw Error('Choose a JPG, PNG or WebP photo.')
  if(file.size>MAX_ORIGINAL)throw Error('Choose a photo under 25 MB.')
  const photo=await prepareWebPhoto(file);if(photo.size>MAX_SAVED)throw Error('This photo is still over 2 MB after resizing. Try a smaller photo.')
  const base64=await photoBase64(photo);const filename=photoFilename(file.name,description,photo.type)
  const saved=await api({upload:'1'},{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({folder:'images/library',filename,base64})})
  const asset={path:saved.path,filename,type:'image',format:filename.split('.').pop().toUpperCase(),bytes:photo.size,uses:[],thumb:`data:${photo.type};base64,${base64}`,library:true}
  if(saved.reused){asset.reused=true;asset.filename=saved.path.split('/').pop();return asset}
  libraryUploads.unshift(asset);return asset
}
async function libraryPhotos(){
  const response=await fetch('/admin/media-library.json',{cache:'no-store'});if(!response.ok)throw Error('Could not load the media library.')
  const data=await response.json();for(const asset of data.assets)if(asset.path.startsWith('/images/library/'))asset.library=true;const assets=data.assets.filter(asset=>asset.type==='image'&&WEB_IMAGE.test(asset.path))
  const known=new Set(assets.map(asset=>asset.path));const extra=[]
  for(const asset of libraryUploads)if(!known.has(asset.path)){extra.push(asset);known.add(asset.path)}
  if(!demo){try{const live=await api({media:'uploads'});for(const entry of live.entries)if(!known.has(entry.path)){extra.push({path:entry.path,filename:entry.name,type:'image',format:entry.name.split('.').pop().toUpperCase(),bytes:entry.size,uses:[],thumb:'/.netlify/functions/admin-content?'+new URLSearchParams({'media-file':entry.path.slice(1)}),library:entry.library,pending:!entry.library});known.add(entry.path)}}catch{}}
  return {data,assets:[...extra,...assets]}
}
function photoPicker(onPick){
  const box=el('div','photo-picker');const search=el('input');search.type='search';search.placeholder='Search photos by name';search.setAttribute('aria-label','Search photos');const grid=el('div','photo-picker__grid');box.append(search,grid)
  grid.appendChild(el('p','muted','Loading photos…'))
  libraryPhotos().then(({assets})=>{
    const render=()=>{const term=search.value.trim().toLowerCase();const matches=assets.filter(asset=>!term||asset.path.toLowerCase().includes(term)||asset.uses.some(use=>String(use.alt||'').toLowerCase().includes(term)));grid.replaceChildren(...matches.slice(0,120).map(asset=>{const pick=button('','photo-picker__item',()=>onPick(asset));const image=el('img');image.src=asset.thumb||asset.path;image.alt='';image.loading='lazy';pick.append(image,el('span','',asset.filename));pick.title=asset.path;return pick}));if(!matches.length)grid.appendChild(el('p','muted','No photos match this search.'));else if(matches.length>120)grid.appendChild(el('p','muted',`Showing 120 of ${matches.length}. Search to narrow it down.`))}
    search.oninput=render;render()
  }).catch(error=>grid.replaceChildren(el('p','muted',error.message)))
  return box
}
function scalar(container,obj,spec){const label=el('label','field');label.appendChild(el('span','',spec.label));let input
  if(spec.type==='textarea')input=el('textarea');else if(spec.type==='select'){input=el('select');for(const option of spec.options){const choice=el('option','',option);choice.value=option;input.appendChild(choice)}}else{input=el('input');input.type=spec.type==='checkbox'?'checkbox':spec.type==='number'?'number':spec.type==='date'?'date':spec.type==='time'?'time':'text'}
  if(spec.max)input.maxLength=spec.max;if(spec.type==='checkbox'){input.checked=!!obj[spec.key];input.onchange=()=>obj[spec.key]=input.checked}else{input.value=obj[spec.key]??'';input.oninput=()=>{if(spec.key==='amount'){changePrice(obj,Number(input.value));const panel=container.closest('.subpanel');const confirmation=panel?.querySelector('[data-price-confirmation]');if(confirmation){confirmation.checked=false;panel.querySelector('[data-price-confirmation-label]').textContent=`I have checked that £${obj.amount} matches the price in Momence.`}}else obj[spec.key]=spec.type==='number'?Number(input.value):input.value;if(spec.key==='booking_url'){const id=checkout.productId(input.value);if(id){obj.product_id=id;const panel=container.closest('.subpanel');const productInput=panel?.querySelector('[data-product-id]');if(productInput){productInput.value=id;const count=productInput.parentElement.querySelector('.count');if(count)count.textContent=`${id.length}/30`}}}if(spec.max)counter.textContent=`${input.value.length}/${spec.max}`}}
  if(spec.key==='product_id'){input.readOnly=true;input.dataset.productId='true';label.appendChild(el('small','','Filled automatically from the Momence checkout link.'))}label.appendChild(input);const counter=spec.max?el('small','count',`${String(obj[spec.key]??'').length}/${spec.max}`):null;if(counter)label.appendChild(counter);container.appendChild(label)
  if(spec.type==='image'){const upload=el('input');upload.type='file';upload.accept='image/jpeg,image/png,image/webp';upload.disabled=demo;const hint=el('small','',demo?'Photo upload is available after sign-in.':'Upload a JPG, PNG or WebP. Large photos are resized for the web automatically.');label.append(upload,hint);
    // A small picture of the current photo, so each field shows which photo it is.
    const thumb=el('img','photo-field__thumb');thumb.alt='';thumb.loading='lazy';const showThumb=()=>{const value=String(obj[spec.key]||'').trim();thumb.hidden=!value;if(!value){thumb.removeAttribute('src');return}const file=value.replace(/^\//,'');thumb.onerror=demo||!/^images\//.test(file)?null:()=>{thumb.onerror=null;thumb.src='/.netlify/functions/admin-content?'+new URLSearchParams({'media-file':file})};thumb.src=value};label.insertBefore(thumb,input);showThumb();input.addEventListener('input',showThumb)
    const pickWrap=el('div','photo-picker__wrap');const wasWide=container.classList.contains('wide');const closePicker=()=>{pickWrap.querySelector('.photo-picker')?.remove();pickButton.textContent='Choose from the photo library';if(!wasWide)container.classList.remove('wide')};const pickButton=button('Choose from the photo library','btn btn--soft photo-picker__open',()=>{if(pickWrap.querySelector('.photo-picker')){closePicker();return}pickButton.textContent='Close the photo library';container.classList.add('wide');pickWrap.appendChild(photoPicker(asset=>{obj[spec.key]=asset.path;input.value=asset.path;showThumb();if(counter)counter.textContent=`${asset.path.length}/${spec.max}`;state.reviewed=null;hint.textContent='Photo chosen. Save this page to use it.';closePicker()}))});pickWrap.appendChild(pickButton);label.after(pickWrap);upload.onchange=async()=>{const file=upload.files?.[0];if(!file)return;try{if(file.size>MAX_ORIGINAL)throw Error('Choose a photo under 25 MB.');hint.textContent='Preparing photo…';const photo=await prepareWebPhoto(file);if(photo.size>MAX_SAVED)throw Error('This photo is still over 2 MB after resizing. Try a smaller photo.');hint.textContent='Uploading photo…';const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Could not read photo.'));reader.readAsDataURL(photo)});const name=photoFilename(file.name,obj.hero_alt||obj.image_alt||obj.title||obj.headline||'',photo.type);const saved=await api({upload:'1'},{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({folder:'images/library',filename:name,base64})});obj[spec.key]=saved.path;input.value=saved.path;showThumb();state.reviewed=null;hint.textContent=saved.reused?'This photo is already in the photo library, so that copy is used. Save this page to use it.':'Photo uploaded to the photo library. Save this page to use it.'}catch(error){hint.textContent=error.message;upload.value=''}}}
  if(spec.type==='video'){input.placeholder='Upload an MP4 or paste its HTTPS link';const upload=el('input');upload.type='file';upload.accept='video/mp4';upload.disabled=demo;const hint=el('small','',demo?'Video upload is available after sign-in.':'Upload an MP4 under 4 MB, or paste an HTTPS MP4 URL. Use the poster photo while the video loads.');label.append(upload,hint);upload.onchange=async()=>{const file=upload.files?.[0];if(!file)return;upload.disabled=true;try{if(file.size>4000000)throw Error('Use an MP4 under 4 MB or paste a hosted MP4 link.');hint.textContent='Uploading video…';const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Could not read video.'));reader.readAsDataURL(file)});const filename=`${Date.now()}-${slug(file.name.replace(/\.[^.]+$/,''))}.mp4`;const saved=await api({upload:'1'},{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({folder:'videos/retreats',filename,base64})});obj[spec.key]=saved.path;input.value=saved.path;state.reviewed=null;hint.textContent='Video uploaded. Publish this page to use it. Publish changes directly.'}catch(error){hint.textContent=error.message;upload.value=''}finally{upload.disabled=demo}}}

}
function fields(container,obj,schema){const grid=el('div','form-grid');for(const spec of schema){const wrapper=el('div',spec.type==='textarea'?'wide':'');scalar(wrapper,obj,spec);grid.appendChild(wrapper)}container.appendChild(grid)}
function listEditor(container,items,schema,options={}){const holder=el('div');function redraw(){holder.replaceChildren();items.forEach((item,index)=>{const panel=el('div','subpanel');const head=el('div','subpanel__head');head.appendChild(el('h3','',options.title?options.title(item,index):`Item ${index+1}`));const locked=options.locked?.(item);if(!options.fixed&&!locked)head.appendChild(button('Remove','',()=>{items.splice(index,1);redraw()}));panel.appendChild(head);if(locked){panel.classList.add('subpanel--locked');panel.appendChild(el('p','muted','This part describes how the website works, such as the cookies it sets and the services it uses, so it is fixed. It shows on the page in this position. Ask Charlotte if it needs changing.'))}else if(typeof item==='string'){const label=el('label','field');label.appendChild(el('span','','Description'));const input=el('input');input.maxLength=90;input.value=item;input.oninput=()=>items[index]=input.value;label.appendChild(input);panel.appendChild(label)}else fields(panel,item,schema);if(options.priceConfirmation){const label=el('label','price-confirmation');const input=el('input');input.type='checkbox';input.dataset.priceConfirmation='true';input.checked=item.amount===item.momence_confirmed_amount;input.onchange=()=>confirmPrice(item,input.checked);const text=el('span','',`I have checked that £${item.amount} matches the price in Momence.`);text.dataset.priceConfirmationLabel='true';label.append(input,text);panel.appendChild(label)}if(options.child){const sub=el('div');sub.appendChild(el('h3','','Classes'));listEditor(sub,item.classes,classFields,{title:(entry)=>`${entry.time||'New time'} · ${entry.name||'New class'}`,empty:()=>({time:'09:00',name:'',style:'flow'})});panel.appendChild(sub)}holder.appendChild(panel)});if(!options.fixed)holder.appendChild(button('+ Add another','btn btn--soft',()=>{items.push(options.empty());redraw()}))}redraw();container.appendChild(holder)}
async function refreshPopupStatus() {
  const slot=document.getElementById('popup-live-status');if(!slot)return;
  slot.textContent='Checking the public website…';
  try {
    const result=demo?{status:popup.status(state.data),data:state.data}:await api({'popup-live':'1'});
    if(!slot.isConnected)return;
    const badge=el('strong','',demo?'Local preview':result.status.label);
    badge.style.cssText='display:inline-block;padding:5px 14px;border-radius:99px;color:white;background:'+(result.status.label==='Live'?'#287153':'#49545a');
    slot.replaceChildren(badge,el('p','',result.status.detail),el('small','',demo?'This is not a live-site check.':'Checked against the public website just now. Publishing may take a minute.'));
  }catch(error){slot.replaceChildren(el('strong','','Status unavailable'),el('p','',error.message))}
}
function popupStatusPanel(content) {
  const panel=el('section','panel');panel.appendChild(el('h2','','Public website status'));
  const slot=el('div');slot.id='popup-live-status';slot.setAttribute('aria-live','polite');panel.appendChild(slot);
  panel.appendChild(button('Refresh live status','btn btn--soft',refreshPopupStatus));
  const draft=el('p');draft.id='popup-draft-status';draft.textContent='Editor settings: '+popup.status(state.data).label+'. Publish to apply changes.';panel.appendChild(draft);
  content.appendChild(panel);refreshPopupStatus();
}
function renderEditor(section,post=false){state.reviewed=null;state.editing=false;state.section=section;const content=document.getElementById('content');content.replaceChildren(heading(section.title,section.intro));content.append(...sectionExtras(section));if(section.id==='popup')popupStatusPanel(content);const panel=el('section','panel');panel.appendChild(el('h2','',post?'Article details':section.title));if(post){panel.appendChild(el('p','muted','Search fields are optional. Existing posts keep their current headline and summary until you add separate search wording. The article web address stays the same.'));fields(panel,state.data,postFields);const body=el('label','field');body.appendChild(el('span','','Article text'));const textarea=el('textarea','markdown');textarea.value=state.postBody;textarea.oninput=()=>state.postBody=textarea.value;body.appendChild(textarea);body.appendChild(el('small','','Use ## for section headings.'));panel.appendChild(body)}else if(section.legal){fields(panel,state.data,[field('updated','Last updated',0,'date')]);listEditor(panel,state.data.sections,legalFields,{title:item=>item.locked?`${item.heading} · Set by the website`:item.heading||'New section',locked:item=>Boolean(item.locked),empty:()=>({id:'section-'+Date.now(),heading:'',body:''})})}else if(COPY_SECTIONS[section.id])copyGroups(panel,section);else if(section.fields)fields(panel,state.data,section.fields);else if(section.id==='latest')listEditor(panel,state.data.tiles,cardFields,{fixed:true,title:(item,index)=>`Card ${index+1} · ${item.headline||'Untitled'}`});else if(section.id==='timetable')listEditor(panel,state.data.days,[],{fixed:true,title:item=>item.day,child:true});else if(section.id==='prices')pricesEditor(panel);else if(section.id==='retreat-entry'){panel.className='rt-ed';panel.replaceChildren();retreatEditor(panel);queueMicrotask(retreatLiveStatus)}content.appendChild(panel)
  if(section.id==='retreats-general')content.appendChild(el('div','note','Paste the complete Momence lead form embed for Vanessa Flow Yoga. The form shows for every visitor, whatever they choose on the cookie banner. Video uploads are saved straight away, and the page uses the new video once you publish.'))
  if(section.id==='popup'){const update=()=>{const slot=document.getElementById('popup-draft-status');if(!slot)return;const status=popup.status(state.data);slot.textContent='Unsaved editor settings: '+status.label+'. '+status.detail+' Publish to apply.'};content.addEventListener('input',update);content.addEventListener('change',update)}
  if(section.id==='prices')content.appendChild(el('div','note','Before publishing: create or update each product in Momence, paste its link here and tick the price check. Every shown option appears on the pricing page and on the homepage, in its row (Intro pass, Class passes, Memberships), in this order within the row, with the same wording. Rows hold three cards across. Up to 7 can be shown besides the intro pass.'))
  const actions=el('div','editor-actions');const access=el('small');const group=el('div','action-buttons');const save=button(state.mode==='review'?'Save to review':'Publish changes','btn btn--primary',()=>saveEntry(section,post));const retry=button('Retry connection','btn btn--soft',async()=>{retry.disabled=true;await loadMode();updateAccess();retry.disabled=false});const updateAccess=()=>{access.textContent=state.modeError|| (state.mode==='live'?'Publish your changes directly to the live site.':state.mode==='review'?'Save to the review branch. The live website will not change.':demo?'Local demonstration. Sign in on the hosted admin to publish.':'Publishing is not enabled on this admin.');save.textContent=state.mode==='review'?'Save to review':'Publish changes';save.disabled=state.mode==='readonly';retry.hidden=demo||state.mode!=='readonly';retry.style.display=retry.hidden?'none':''};updateAccess();group.append(button('Preview','btn btn--soft',()=>section.id==='retreat-entry'?previewRetreat():openPreview(section,state.data,state.postBody)));group.append(save,retry);const info=el('div','editor-actions__info');const draft=el('span','editor-draft');draft.id='draft-state';const problem=el('span','editor-problem');problem.id='draft-problem';problem.hidden=true;info.append(access,draft,problem);actions.append(info,group);content.appendChild(actions);const status=el('div');status.id='status';status.setAttribute('role','status');actions.appendChild(status);save.id='publish-changes';state.editing=true;markClean()
}
async function saveEntry(section,post){const save=document.getElementById('publish-changes');if(save?.disabled)return;const label=save?.textContent;if(save){save.disabled=true;save.textContent='Publishing…'}setMessage('Publishing…');try{if(section.legal && legal.validate(state.data,section.id))throw Error(legal.validate(state.data,section.id));if(section.id==='prices')preparePrices(state.data);if(section.id==='latest'&&state.data.tiles.filter(t=>t.size==='big').length!==1)throw Error('Exactly one latest card must be the big card.');if(section.id==='timetable')timetableRules.sortClasses(state.data);if(section.id==='retreat-entry'){state.data.schema_version=retreatPage.SCHEMA;const problem=retreatPage.validate(state.data);if(problem)throw Error(problem)}const path=state.path||`${post?'post':'content/retreats'}/${slug(state.data.title)}.${post?'md':'json'}`;if(!path||path.endsWith('/.md')||path.endsWith('/.json'))throw Error('Enter a title before publishing.');const text=post?`---\n${YAML.stringify(state.data)}---\n\n${state.postBody.trim()}\n`:JSON.stringify(state.data,null,2)+'\n';const result=await api({path},{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({path,sha:state.sha,content:text})});state.path=path;state.sha=result.sha;state.reviewed=null;setMessage(result.message||'Published.');markClean();if(section.id==='post-entry'||section.id==='retreat-entry'){const hash=routeFor(post?'posts':'retreats',path);if(location.hash!==hash){history.replaceState(null,'',hash);state.route=hash}}if(section.id==='popup')refreshPopupStatus();if(section.id==='retreat-entry'&&state.mode==='live'){state.saved=structuredClone(state.data);retreatLiveStatus();retreatPublished()}}catch(error){setMessage(error.message,true)}finally{if(save?.isConnected){save.disabled=false;save.textContent=label}}}
async function listEntries(section){const content=document.getElementById('content');content.replaceChildren(heading(section.title,section.intro));const add=button(section.id==='posts'?'+ New blog post':'+ New retreat','btn btn--primary',()=>navigate(routeFor(section.id,'new')));content.querySelector('.page-head').appendChild(add);content.append(...sectionExtras(section));const list=el('div','entry-list');content.appendChild(list);const result=await api({collection:section.collection});for(const entry of result.entries){const name=entry.title||entry.name.replace(/\.(md|json)$/,'').replaceAll('-',' ');const date=section.id==='posts'?(entry.published?new Date(`${entry.published}T12:00:00Z`).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'}):'No publication date'):'';list.appendChild(button(`${date?date+' · ':''}${name}  →`,'entry',()=>navigate(routeFor(section.id,entry.path))))}if(!result.entries.length)list.appendChild(el('p','muted','No entries yet.'))}
function newEntry(section){state.path=null;state.sha=null;if(section.id==='posts'){state.data={title:'',description:'',category:'Wellbeing',published:new Date().toISOString().slice(0,10),readTime:'3 min read'};state.postBody='';renderEditor({id:'post-entry',title:'New blog post',intro:'Write your article, then save it to add it to the site.'},true)}else{state.data=retreatPage.blank();state.saved=null;renderEditor({id:'retreat-entry',title:'New retreat',intro:'Work down the page in order. Each numbered section matches a section of the retreat page, top to bottom. Anything left empty is hidden.'})}}
async function openEntry(section,path){const content=document.getElementById('content');content.replaceChildren(heading(section.title,section.intro),el('div','loading','Loading entry…'));try{const entry=await api({path});state.path=path;state.sha=entry.sha;if(section.id==='posts'){const match=/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(entry.content);if(!match)throw Error('Could not read the article details.');state.data=YAML.parse(match[1]);state.postBody=match[2];renderEditor({id:'post-entry',title:state.data.title,intro:'Edit this article. The web address stays the same.'},true)}else{state.data=JSON.parse(entry.content);state.saved=JSON.parse(entry.content);if(!retreatPage.readable(state.data)){content.querySelector('.loading')?.remove();content.appendChild(message('This retreat was saved by the old editor and cannot be opened here. Start a new retreat instead.',true));return}renderEditor({id:'retreat-entry',title:state.data.title,intro:'Work down the page in order. Each numbered section matches a section of the retreat page, top to bottom. Anything left empty is hidden.'})}}catch(error){content.appendChild(message(error.message,true))}}

// Where this retreat is on the website, and what publishing did.
const RETREAT_URL='https://vanessaflowyoga.co.uk/retreats'
function retreatLink(){const m=/^content\/retreats\/(.+)\.json$/.exec(state.path||'');const at=m?retreatPage.pagePath(m[1]):'/retreats';const a=el('a','','vanessaflowyoga.co.uk'+at);a.href='https://vanessaflowyoga.co.uk'+at;a.target='_blank';a.rel='noopener';return a}
function reviewNote(){return state.path?['Its address is ',retreatLink(),'. It is hidden from Google and not in the menu, so only people with the link can see it and send its form.']:['Publish it once to give it its address. The address comes from the title and never changes after that.']}
function retreatLiveStatus(){
  const slot=document.getElementById('rt-live-status');if(!slot)return
  if(state.saved&&retreatPage.isLive(state.saved)){slot.className='message';slot.replaceChildren(el('strong','','On the website now. '),'This retreat is at ',retreatLink(),'. The Retreats menu link goes there, and /retreats shows a card for it. Changes show after you publish.')}
  else{slot.className='note';slot.replaceChildren(el('strong','','Not live yet. '),...reviewNote(),' /retreats stays the general page. When it is ready, tick "Make this the live retreats page" and publish.')}
}
function retreatPublished(){
  const slot=document.getElementById('status');if(!slot)return;const box=message('')
  if(retreatPage.isLive(state.data))box.append(el('strong','','Published. '),'This retreat is live at ',retreatLink(),'. Within about two minutes the Retreats menu link goes there and /retreats shows a card for it. The address has not changed, so links you have already shared still work.')
  else box.append(el('strong','','Saved. '),...reviewNote(),' It updates within about two minutes. To put it live, tick "Make this the live retreats page" and publish again; the address stays the same.')
  slot.replaceChildren(box)
}
// Preview: the retreat page as it would look from the unsaved editor content.
// Built from the same renderer as the live site, inside the admin. Optional.
async function previewRetreat(){
  document.querySelector('.preview-modal')?.remove()
  const modal=el('div','preview-modal');modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Retreat page preview')
  const dialog=el('div','preview-dialog');modal.appendChild(dialog)
  const bar=el('div','preview-bar');const text=el('div','preview-bar__text');text.append(el('strong','','Preview'),el('span','',retreatPage.isLive(state.data)?'Your changes, not published yet. When you publish, this is what visitors see at this retreat\'s page.':'Your changes, not published yet. Until "Make this the live retreats page" is ticked and published, this page is only seen by people with its link.'))
  const sizes=el('div','preview-sizes');const stage=el('div','preview-stage');const frame=el('iframe','preview-frame');frame.title='Retreat page preview';stage.appendChild(frame)
  const size=(name,width)=>{const b=button(name,'btn btn--plain',()=>{stage.style.setProperty('--preview-width',width);sizes.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))});return b}
  const desk=size('Desktop','100%'),phone=size('Phone','390px');desk.setAttribute('aria-pressed','true');phone.setAttribute('aria-pressed','false');sizes.append(desk,phone)
  const close=button('Close preview ×','btn btn--soft',()=>{modal.remove();document.removeEventListener('keydown',onKey)})
  const onKey=(e)=>{if(e.key==='Escape')close.click()};document.addEventListener('keydown',onKey)
  bar.append(text,sizes,close);dialog.append(bar,stage);document.body.appendChild(modal);close.focus()
  try{
    const [shell,library]=await Promise.all([fetch(retreatPage.LAYOUT_PATH+'.html',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Could not load the page layout for the preview.');return r.text()}),fetch('/admin/media-library.json',{cache:'no-store'}).then(r=>r.ok?r.json():{assets:[]}).catch(()=>({assets:[]}))])
    const known=new Set(library.assets.map(a=>a.path))
    const mediaUrl=demo?null:(p)=>'/.netlify/functions/admin-content?'+new URLSearchParams({'media-file':p.slice(1)})
    showHtml(frame,retreatPage.previewPage(shell,state.data,{base:location.origin+'/',known,mediaUrl}),()=>{try{frame.contentWindow.addEventListener('keydown',onKey)}catch{}})
  }catch(error){stage.replaceChildren(message(error.message||'Could not build the preview.',true))}
}

// Retreat landing page editor. Sections follow the page from top to bottom.
// Content shape, limits and validation live in shared/retreat-page.cjs.
function retreatEditor(container){
  const d=state.data,L=retreatPage.LIMITS,C=retreatPage.COUNTS
  const layout=el('div','rt-ed__layout');const toc=el('nav','rt-ed__toc');toc.setAttribute('aria-label','Sections');toc.appendChild(el('b','','Sections'));const body=el('div','rt-ed__sections');layout.append(toc,body);container.appendChild(layout)
  const section=(n,title,where)=>{const panel=el('section','panel rt-ed__section');panel.id='rt-s'+n;const head=el('div','rt-ed__head');head.append(el('span','rt-ed__num',String(n)));const text=el('div');text.append(el('h2','',title),el('p','',where));head.appendChild(text);panel.appendChild(head);body.appendChild(panel);const link=el('a');link.href='#rt-s'+n;link.append(el('span','',String(n)),document.createTextNode(title));link.onclick=(event)=>{event.preventDefault();panel.scrollIntoView({behavior:'smooth',block:'start'})};toc.appendChild(link);return panel}
  const grid=(parent)=>{const g=el('div','form-grid');parent.appendChild(g);return g}
  const input=(parent,obj,key,label,max,type='text',options,{wide=false,hint=''}={})=>{const wrap=el('div',wide||type==='textarea'?'wide':'');scalar(wrap,obj,field(key,label,max,type,options));if(hint)wrap.querySelector('.field').appendChild(el('small','',hint));parent.appendChild(wrap);return wrap}
  const photo=(parent,obj,key,altKey,label)=>{input(parent,obj,key,label,220,'image','images/retreats');input(parent,obj,altKey,label+' description',L.photo_alt,'text',null,{hint:'Describe the photo for people using screen readers.'})}
  const linesBox=(parent,obj,key,label,each,count,hint)=>{const wrap=el('div','wide');const box=el('label','field');box.appendChild(el('span','',label));const area=el('textarea');area.value=obj[key].join('\n');area.rows=Math.max(4,obj[key].length+1);const note=el('small','',`${hint} Up to ${count}, each under ${each} characters.`);area.oninput=()=>{obj[key]=retreatPage.lines(area.value)};box.append(area,note);wrap.appendChild(box);parent.appendChild(wrap)}
  const tickCard=(parent,obj,key,title,detail)=>{const label=el('label','rt-ed__tick');const box=el('input');box.type='checkbox';box.checked=!!obj[key];const set=()=>label.classList.toggle('on',box.checked);box.onchange=()=>{obj[key]=box.checked;set()};const text=el('span');text.append(el('b','',title),el('small','',detail));label.append(box,text);set();parent.appendChild(label);return box}
  const repeat=(parent,items,{title,draw,empty,add,max,move=false})=>{const holder=el('div');parent.appendChild(holder);const redraw=()=>{holder.replaceChildren();items.forEach((item,index)=>{const card=el('div','subpanel');const head=el('div','subpanel__head');head.appendChild(el('h3','',title(item,index)));if(move){const swap=(to)=>{[items[index],items[to]]=[items[to],items[index]];redraw()};const up=button('↑ Up','',()=>swap(index-1));up.disabled=index===0;const down=button('↓ Down','',()=>swap(index+1));down.disabled=index===items.length-1;head.append(up,down)}head.appendChild(button('Remove','',()=>{items.splice(index,1);redraw()}));card.appendChild(head);draw(card,item,index);holder.appendChild(card)});if(items.length<max)holder.appendChild(button(add,'btn btn--soft',()=>{items.push(empty());redraw()}))};redraw()}
  const stars='Put *stars* around words to colour them.';const marks='Leave a blank line between paragraphs. Put *stars* around words to highlight them, for example *away from the hustle and bustle*.'
  // Standard wording (section labels, fixed headings, buttons). Every retreat starts with the usual text; an emptied box goes back to it.
  const W=retreatPage.WORDING;if(!d.wording||typeof d.wording!=='object'||Array.isArray(d.wording))d.wording={};for(const key of Object.keys(W))if(typeof d.wording[key]!=='string')d.wording[key]=W[key].text
  const kindHint={label:'',heading:stars,link:'Put *stars* around the words that link to the contact page.',text:'',button:''}
  const word=(parent,key,label,{wide=false,hint=''}={})=>{const w=W[key];const box=input(parent,d.wording,key,label,w.max,w.max>100?'textarea':'text',null,{wide,hint:[hint,kindHint[w.kind],'Leave empty for: '+w.text].filter(Boolean).join(' ')});return box}
  const wordingBox=(parent,title)=>{const box=el('details','rt-ed__wording');box.appendChild(el('summary','',title));parent.appendChild(box);return grid(box)}

  let s=section(1,'Show, hide and urgency','Whether the Retreats menu link goes to this retreat.');{const live=el('div');live.id='rt-live-status';s.appendChild(live)}
  let g=grid(s);input(g,d,'title','Retreat name',L.title,'text',null,{wide:true,hint:'For you. Also sent with each enquiry so you know which retreat it is for.'})
  tickCard(s,d,'show_on_retreats_page','Make this the live retreats page','When you publish with this ticked, the Retreats link in the menu goes to this retreat, it shows on Google, and /retreats shows a card for it. Its address does not change. Untick and publish to point the menu back at the general page.')
  tickCard(s,d,'last_few_places','Show the urgency banner at the top','Adds a banner across the top of the page in this retreat\'s main colour (Accent in Colours, section 15, the colour of its buttons), with a Save my spot link.')
  {const ug=grid(s);word(ug,'urgency_text','Urgency banner wording',{wide:true,hint:'For example: Only 4 rooms left. Shown only while the tick above is on.'})}
  tickCard(s,d,'fully_booked','Fully booked','When you publish, the Retreats menu link and the /retreats card stop pointing here. The page stays at its address.')
  g=grid(s);word(g,'button','Booking button text',{hint:'Used on every button that jumps to the form.'})

  s=section(2,'Top of the page','The big photo or video, title and the key facts bar under it.')
  g=grid(s);input(g,d.hero,'eyebrow','Small label above the title',L.hero.eyebrow,'text',null,{hint:'For example: Five-night yoga retreat · Mallorca. The part after the · is shown in the highlight colour.'});input(g,d.hero,'heading','Page title',L.hero.heading,'text',null,{hint:stars});input(g,d.hero,'intro','Short introduction',L.hero.intro,'textarea');photo(g,d.hero,'image','image_alt','Top photo');input(g,d.hero,'video','Background video (optional)',500,'video','videos/retreats',{wide:true})
  s.appendChild(el('h3','rt-ed__mini','Key facts bar'));g=grid(s);input(g,d.facts,'dates','Dates',L.facts.dates,'text',null,{hint:'For example: 6 to 11 June 2027'});input(g,d.facts,'location','Location',L.facts.location);input(g,d.facts,'length','Length',L.facts.length,'text',null,{hint:'For example: 5 nights'});input(g,d.facts,'price_from','Starting price (optional)',L.facts.price_from,'text',null,{hint:'For example: £1,150 pp. Leave empty to hide it.'})

  s=section(3,'The invitation','The opening section, with the "This retreat is for you if" list.')
  g=grid(s);word(g,'invitation_label','Small label above the heading',{wide:true});input(g,d.invitation,'heading','Heading',L.invitation.heading,'text',null,{wide:true,hint:stars});input(g,d.invitation,'text','Text',L.invitation.text,'textarea',null,{hint:marks});input(g,d.invitation,'for_you_heading','List heading',L.invitation.for_you_heading,'text',null,{wide:true});linesBox(g,d.invitation,'for_you','List points',L.invitation.for_you,C.for_you,'One point per line.');photo(g,d.invitation,'image','image_alt','Photo')

  s=section(4,'Highlights','A heading and four short cards, each with a small photo. Leave a card empty to hide it.')
  g=grid(s);word(g,'highlights_label','Small label above the heading');input(g,d.highlights,'heading','Heading',L.highlights.heading,'text',null,{hint:stars})
  const four=el('div','rt-ed__cards');s.appendChild(four);d.highlights.cards.forEach((card,i)=>{const box=el('div','subpanel');box.appendChild(el('h3','',`Card ${i+1}`));input(box,card,'heading','Heading',L.highlights.card_heading);input(box,card,'text','Short text',L.highlights.card_text,'textarea');photo(box,card,'image','image_alt','Photo (optional)');four.appendChild(box)})
  s.appendChild(el('p','muted','Keep headings short so they fit on one line. Use a different photo from the rest of the page.'))

  s=section(5,'Photos','The photo gallery. Up to eight. Choose how the photos move: three columns that slide against each other as you scroll, or one row that drifts slowly sideways.')
  {const box=el('label','field');box.appendChild(el('span','','How the photos move'));const pick=el('select');for(const [value,label] of [['columns','Moving columns (the first photo is shown largest)'],['drift','Drifting row (pauses when you point at it)']]){const option=el('option','',label);option.value=value;pick.appendChild(option)}pick.value=d.gallery_style==='drift'?'drift':'columns';pick.onchange=()=>{d.gallery_style=pick.value;state.reviewed=null};box.appendChild(pick);const g=grid(s);const wrap=el('div','wide');wrap.appendChild(box);g.appendChild(wrap)}
  repeat(s,d.photos,{title:(item,i)=>`Photo ${i+1}`,max:C.photos,add:'+ Add a photo',empty:()=>({image:'',alt:''}),draw:(card,item)=>{const pg=grid(card);input(pg,item,'image','Photo',220,'image','images/retreats');input(pg,item,'alt','Photo description',L.photo_alt)}})

  s=section(6,'Where you stay, the yoga, the food','Three blocks, each with a large photo. Leave one empty to hide it.')
  d.stories.forEach((story,i)=>{const box=el('div','subpanel');box.appendChild(el('h3','',story.label||`Block ${i+1}`));const sg=grid(box);input(sg,story,'label','Small label',L.story.label);input(sg,story,'heading','Heading',L.story.heading,'text',null,{hint:stars});input(sg,story,'text','Text',L.story.text,'textarea',null,{hint:marks});photo(sg,story,'image','image_alt','Photo');s.appendChild(box)})

  s=section(7,'A day on retreat','A full-width photo with one line over it, then the day as a row of polaroid photos on the dark band.')
  g=grid(s);photo(g,d.band,'image','image_alt','Full-width photo (wide photos work best)');input(g,d.band,'line','Line over the photo',L.band.line,'text',null,{wide:true,hint:stars+' Coloured words go on a second line.'})
  s.appendChild(el('h3','rt-ed__mini','Timeline'));g=grid(s);word(g,'day_label','Small label above the heading');input(g,d.day,'heading','Heading',L.day.heading,'text',null,{hint:stars});input(g,d.day,'intro','Introduction',L.day.intro,'text',null,{wide:true})
  // Timeline: one card per moment, with its own time, wording and polaroid photo, so a
  // photo always stays with its moment (the old single text box re-matched photos by text
  // and lost them when lines changed).
  s.appendChild(el('h3','rt-ed__mini','Moments of the day'));s.appendChild(el('p','muted',`One card per moment of the day, in order. Up to ${C.timeline}. Use Up and Down to change the order.`))
  repeat(s,d.day.timeline,{title:(item,i)=>[item.time,item.activity].filter(Boolean).join(' · ')||`Moment ${i+1}`,max:C.timeline,add:'+ Add a moment',move:true,empty:()=>({time:'',activity:'',image:'',image_alt:''}),draw:(card,item)=>{const tg=grid(card);input(tg,item,'time','Time',L.day.time,'text',null,{hint:'For example: 7:30'});input(tg,item,'activity','What happens',L.day.activity,'text',null,{hint:'For example: Pilates with Cara'});photo(tg,item,'image','image_alt','Polaroid photo (without one, the time shows in a coloured box)');card.addEventListener('input',()=>{const t=card.querySelector('.subpanel__head h3');if(t)t.textContent=[item.time,item.activity].filter(Boolean).join(' · ')||'New moment'})}})
  g=grid(s)
  input(g,d.day,'note','Small note under the timeline',L.day.note,'text',null,{wide:true})

  s=section(8,"What's included",'Two lists side by side, over a background photo.')
  g=grid(s);word(g,'included_label','Small label above the heading');word(g,'included_heading','Heading');linesBox(g,d.included,'yes','Included',L.included,C.yes,'One item per line.');linesBox(g,d.included,'no','Not included',L.included,C.no,'One item per line.');photo(g,d.included,'image','image_alt','Background photo (optional)')

  s=section(9,'Rooms and prices','One card per room type, then how booking works.')
  g=grid(s);word(g,'rooms_label','Small label above the heading',{wide:true});input(g,d.rooms,'heading','Heading',L.rooms.heading,'text',null,{hint:stars});input(g,d.rooms,'intro','Introduction',L.rooms.intro)
  repeat(s,d.rooms.items,{title:(item,i)=>item.name||`Room ${i+1}`,max:C.rooms,add:'+ Add a room type',empty:()=>({name:'',price:0,description:'',image:'',image_alt:'',full:false,most_booked:false,banner:false,banner_text:''}),draw:(card,item)=>{if(typeof item.banner!=='boolean')item.banner=false;if(typeof item.banner_text!=='string')item.banner_text='';const rg=grid(card);input(rg,item,'name','Room name',L.rooms.name);input(rg,item,'price','Price per person (£, optional)',0,'number',null,{hint:'Leave empty to hide the price until you are ready.'});if(item.price===0){const p=rg.querySelector('input[type=number]');if(p)p.value=''}input(rg,item,'description','Description',L.rooms.description,'textarea');photo(rg,item,'image','image_alt','Photo');tickCard(card,item,'full','This room is full','Greys out the card and removes it from the form.');tickCard(card,item,'most_booked','"Most booked" label','Adds a yellow label to the card.');tickCard(card,item,'banner','Show a banner on this room','A band across the top of the card in this retreat\'s main colour, with your wording below, for example: Only 2 left. A room ticked as full shows "Sold out" unless you write something else.');input(grid(card),item,'banner_text','Banner wording',L.rooms.banner_text,'text',null,{hint:'For example: Only 2 left, or Last room.'})}})
  s.appendChild(el('h3','rt-ed__mini','How booking works'));g=grid(s);input(g,d.rooms,'deposit','Deposit',L.rooms.deposit,'text',null,{hint:'For example: £300 deposit. Leave empty to hide the steps.'});input(g,d.rooms,'balance','Balance due',L.rooms.balance,'text',null,{hint:'For example: Balance due by 6 March 2027'})
  g=wordingBox(s,'Change the booking steps wording');word(g,'booking_heading','Steps heading',{wide:true});word(g,'booking_step1','Step 1 title');word(g,'booking_step1_text','Step 1 text');word(g,'booking_step2','Step 2 title');word(g,'booking_step2_text','Step 2 text');word(g,'booking_step3_text','Step 3 text',{wide:true,hint:'Step 3 shows the deposit, then this.'})

  s=section(10,'Your host','One or two round photos and a few words.')
  g=grid(s);word(g,'host_label','Small label above the heading',{wide:true});input(g,d.host,'heading','Heading',L.host.heading,'text',null,{wide:true,hint:stars});input(g,d.host,'text','Text',L.host.text,'textarea',null,{hint:marks});photo(g,d.host,'image','image_alt','Photo');photo(g,d.host,'image2','image2_alt','Second photo (optional, for example a co-host)')

  s=section(11,'Reviews','Quotes from past retreats. The first is shown largest. Leave empty to hide the section.')
  g=grid(s);word(g,'reviews_label','Small label above the heading');word(g,'reviews_heading','Heading')
  repeat(s,d.reviews,{title:(item,i)=>`Review ${i+1}`,max:C.reviews,add:'+ Add a review',empty:()=>({quote:'',name:'',retreat:''}),draw:(card,item)=>{const vg=grid(card);input(vg,item,'quote','Quote',L.review.quote,'textarea');input(vg,item,'name','Name',L.review.name);input(vg,item,'retreat','Which retreat',L.review.retreat)}})

  s=section(12,'Getting there','Three short travel cards over a background photo. Leave a card empty to hide it.')
  if(!d.travel_photo||typeof d.travel_photo!=='object')d.travel_photo={image:'',image_alt:''}
  g=grid(s);word(g,'travel_label','Small label above the heading');word(g,'travel_heading','Heading');photo(g,d.travel_photo,'image','image_alt','Background photo (optional)')
  const three=el('div','rt-ed__cards rt-ed__cards--3');s.appendChild(three);d.travel.forEach((card,i)=>{const box=el('div','subpanel');box.appendChild(el('h3','',`Card ${i+1}`));input(box,card,'heading','Heading',L.travel.heading);input(box,card,'text','Text',L.travel.text,'textarea');three.appendChild(box)})

  s=section(13,'Questions','The questions list near the bottom.')
  g=grid(s);word(g,'faq_label','Small label above the heading');word(g,'faq_heading','Heading');word(g,'faq_contact','Line under the heading',{wide:true})
  repeat(s,d.faqs,{title:(item,i)=>item.question||`Question ${i+1}`,max:C.faqs,add:'+ Add a question',empty:()=>({question:'',answer:''}),draw:(card,item)=>{const qg=grid(card);input(qg,item,'question','Question',L.faq.question,'text',null,{wide:true});input(qg,item,'answer','Answer',L.faq.answer,'textarea')}})

  s=section(14,'Save my spot form and thank-you page','The form under the invitation and at the bottom of the page, and the page people land on after sending it.')
  g=grid(s);input(g,d.enquiry,'heading','Form heading',L.enquiry.heading,'text',null,{wide:true,hint:stars});input(g,d.enquiry,'intro','Form introduction',L.enquiry.intro,'textarea');photo(g,d.enquiry,'image','image_alt','Photo beside the top form (optional)');photo(g,d.enquiry,'image2','image2_alt','Photo beside the bottom form (optional)')
  g=wordingBox(s,'Change the form wording');word(g,'form_label','Small label above the heading',{wide:true});word(g,'form_point1','Point 1');word(g,'form_point2','Point 2');word(g,'form_point3','Point 3');word(g,'form_title','Form title');word(g,'form_subline','Line under the form title');word(g,'form_button','Send button')
  s.appendChild(el('h3','rt-ed__mini','Thank-you page'));g=grid(s);input(g,d.thank_you,'heading','Heading',L.thank_you.heading,'text',null,{wide:true,hint:stars});input(g,d.thank_you,'message','Message',L.thank_you.message,'textarea');input(g,d.thank_you,'video','Background video (optional)',500,'video','videos/retreats',{wide:true,hint:'Plays behind the thank-you message. Leave empty to use the top-of-page video or photo.'})
  g=wordingBox(s,'Change the rest of the thank-you page wording');word(g,'ty_next_heading','"What happens next" heading',{wide:true});word(g,'ty_step1','Step 1 title');word(g,'ty_step1_text','Step 1 text');word(g,'ty_step2','Step 2 title');word(g,'ty_step2_text','Step 2 text');word(g,'ty_step3_text','Step 3 text',{wide:true,hint:'Step 3 shows the deposit and balance, then this.'});word(g,'ty_help','Line under the steps',{wide:true})
  word(g,'ty_taste_label','Photos: small label');word(g,'ty_taste_heading','Photos: heading');word(g,'ty_mean_label','Last section: small label');word(g,'ty_mean_heading','Last section: heading');word(g,'ty_mean_text','Last section: text',{wide:true});word(g,'ty_mean_button','Timetable button');word(g,'ty_back_button','Back button')
  s.appendChild(el('div','note','Each form arrives as an email from Netlify Forms. Who receives it is set in the Netlify form notifications, not here.'))

  s=section(15,'Colours','Optional. Give this retreat its own colours. They are used across this retreat page and its thank-you page, not the site menu or footer. Use Preview to check them.')
  if(!d.palette||typeof d.palette!=='object')d.palette={}
  const palette=el('div','rt-ed__palette');s.appendChild(palette)
  for(const [key,role] of Object.entries(retreatPage.PALETTE)){
    if(typeof d.palette[key]!=='string')d.palette[key]=''
    const row=el('div','rt-ed__colour');const swatch=el('input');swatch.type='color';swatch.setAttribute('aria-label',role.label+' colour')
    const name=el('div','rt-ed__colour-name');name.append(el('b','',role.label),el('small','',role.use))
    const code=el('input');code.type='text';code.maxLength=7;code.spellcheck=false;code.placeholder=role.site;code.setAttribute('aria-label',role.label+' colour code')
    const reset=button('Use site colour','btn btn--plain',()=>{d.palette[key]='';sync()})
    const status=el('small','rt-ed__colour-state');const warn=el('small','rt-ed__warn')
    const sync=()=>{const value=d.palette[key];const shown=/^#[0-9a-f]{6}$/i.test(value)?value:role.site;swatch.value=shown;if(document.activeElement!==code)code.value=value;reset.hidden=!value;status.textContent=value?'Own colour':'Site colour';const ratio=role.onWhite&&value?retreatPage.whiteContrast(shown):99;warn.textContent=ratio<4.5?`White text on this colour is hard to read (${ratio.toFixed(1)} to 1, aim for 4.5 or more). A darker shade will be clearer.`:'';warn.hidden=!warn.textContent}
    swatch.oninput=()=>{d.palette[key]=swatch.value.toLowerCase();sync()}
    code.oninput=()=>{const value=code.value.trim();if(/^#[0-9a-f]{6}$/i.test(value)){d.palette[key]=value.toLowerCase();sync()}else if(!value){d.palette[key]='';sync()}}
    code.onblur=()=>{code.value=d.palette[key]}
    row.append(swatch,name,code,status,reset,warn);palette.appendChild(row);sync()
  }
  s.appendChild(el('p','muted','Paste a colour code such as #6660a0, or click the swatch to pick one. "Use site colour" puts the normal Vanessa Flow Yoga colour back.'))
}

// Moving around the admin. Every screen has its own address (#/...), so
// refresh and the browser's back button keep your place. Leaving an editor
// with unpublished changes asks first.
const LEAVE='You have changes that are not published yet. Leave this page and lose them?'
function isDirty(){return state.editing&&draftKey(state.data,state.postBody)!==state.snapshot}
function markClean(){state.snapshot=draftKey(state.data,state.postBody);refreshDraftState()}
function leaveEditor(){state.editing=false;state.section=null;document.querySelector('.preview-modal')?.remove()}
let draftTimer
function scheduleDraftState(){clearTimeout(draftTimer);draftTimer=setTimeout(refreshDraftState,200)}
function refreshDraftState(){
  const slot=document.getElementById('draft-state');if(!slot)return
  const dirty=isDirty();slot.textContent=dirty?'Unsaved changes':'No unsaved changes';slot.classList.toggle('editor-draft--dirty',dirty)
  const problemSlot=document.getElementById('draft-problem');const problem=editorProblem()
  problemSlot.textContent=problem?'Fix before publishing: '+problem:'';problemSlot.hidden=!problem
}
addEventListener('beforeunload',event=>{if(isDirty()){event.preventDefault();event.returnValue=''}})
let skipHash=false
addEventListener('hashchange',()=>{
  if(skipHash){skipHash=false;return}
  if(!document.getElementById('content'))return
  if(isDirty()&&!confirm(LEAVE)){skipHash=true;location.hash=state.route;return}
  route()
})
function navigate(hash){
  const current=location.hash||'#/'
  if(hash!==current){location.hash=hash;return}
  if(isDirty()&&!confirm(LEAVE))return
  route()
}
function route(){
  const r=parseRoute(location.hash,sections.map(s=>s.id));state.route=location.hash||'#/'
  if(r.id==='home'){openHome();return}
  const section=sections.find(s=>s.id===r.id)
  if(r.entry&&section.collection){state.view=section.id;leaveEditor();activeNav(section.id);if(r.entry==='new')newEntry(section);else openEntry(section,r.entry);return}
  openSection(r.id)
}

// Above an editor: a way back from an article or retreat, tabs for editors
// that share a website page, and links to other editors for the same page.
function sectionExtras(section){
  const out=[]
  if(section.id==='post-entry'||section.id==='retreat-entry'){const list=section.id==='post-entry'?'posts':'retreats';out.push(button(list==='posts'?'← All blog posts':'← All retreats','back-link',()=>navigate(routeFor(list))))}
  const tabs=tabsFor(section.id)
  if(tabs){const bar=el('div','page-tabs');bar.setAttribute('role','tablist');for(const id of tabs){const tab=button(TAB_LABELS[id],'page-tab',()=>navigate(routeFor(id)));tab.setAttribute('role','tab');tab.setAttribute('aria-selected',String(id===section.id));bar.appendChild(tab)}out.push(bar)}
  const also=ALSO_ON[section.id]
  if(also){const line=el('p','also-on',also.text+' ');also.ids.forEach((id,index)=>{const target=sections.find(s=>s.id===id);line.appendChild(button(target.title,'also-on__link',()=>navigate(routeFor(id))));line.append(index<also.ids.length-2?', ':index===also.ids.length-2?' and ':'.')});out.push(line)}
  return out
}

// Page wording grouped under the parts of the page it appears in, top to bottom.
function copyGroups(container,section){
  for(const group of COPY_SECTIONS[section.id]){
    const box=el('div','subpanel copy-group');const head=el('div','subpanel__head');const text=el('div');text.append(el('h3','',group.title),el('small','',group.where));head.appendChild(text)
    const link=el('a','copy-group__link','See it on the website ↗');link.href='https://vanessaflowyoga.co.uk'+group.link;link.target='_blank';link.rel='noopener';head.appendChild(link);box.appendChild(head)
    fields(box,state.data,section.fields.filter(spec=>group.keys.includes(spec.key)));container.appendChild(box)
  }
}

// The first thing that would stop this editor publishing, checked as you type.
// Publishing runs the same checks again, and the server checks once more.
function editorProblem(){
  const section=state.section,d=state.data;if(!section||!state.editing||!d)return ''
  try{
    if(section.legal)return legal.validate(d,section.id)||''
    if(section.id==='popup')return popup.validate(d)||''
    if(section.id==='prices'){preparePrices(structuredClone(d));return ''}
    if(section.id==='latest'){const big=d.tiles.filter(t=>t.size==='big').length;if(big!==1)return `exactly one card must be the big card (${big} are now).`;const error=latestRules.validate(d);if(!error)return '';const index=d.tiles.findIndex(t=>error.endsWith(': '+t.id));return `card ${index+1}${d.tiles[index]?.headline?' ('+d.tiles[index].headline+')':''} has an empty or too-long field, or a link or photo that cannot be used.`}
    if(section.id==='timetable')return timetableRules.validate(timetableRules.sortClasses(structuredClone(d))).replace('Invalid or unsorted class on','check the class names and times on')
    if(section.id==='retreat-entry')return retreatPage.validate({...d,schema_version:retreatPage.SCHEMA})||''
    if(section.id==='retreats-general'){if(d.hero_video&&!teaser.validVideo(d.hero_video))return 'choose an MP4 video or an HTTPS MP4 link.';teaser.parseForm(d.momence_form_code);return ''}
    if(COPY_SECTIONS[section.id]){const empty=section.fields.find(spec=>!String(d[spec.key]??'').trim());return empty?`"${empty.label}" is empty. Every wording field needs some text.`:''}
    if(section.id==='post-entry')return String(d.title||'').trim()?'':'add an article headline.'
  }catch(error){return error.message||'something on this page is not valid.'}
  return ''
}

async function boot(){if(demo){if(new URLSearchParams(location.search).has('login-preview')){loginScreen();return}state.user={email:'Local preview'};renderShell();route();return}try{const callback=await handleAuthCallback();if(callback?.type==='invite'){loginScreen('invite',callback.token);return}if(callback?.type==='recovery'){loginScreen('recovery');return}state.user=await getUser();if(state.user){await loadMode();renderShell();route()}else loginScreen()}catch(error){loginScreen();setMessage(error.message||'The admin login is not available yet.',true)}}
boot()
