/* Legal document schema 1.1 (1.0 still accepted). Safe text, paragraphs, bullet lists and links.
   1.1 adds optional locked sections: {id, heading, locked:<key>}. Their HTML comes from LOCKED below,
   not from the document, because it describes how the website works (cookies, services, the
   cookie settings button). The admin shows them read-only and every save must keep them. */
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function validLink(value) {
  if (/\s|[<>"'\\]/.test(value)) return false;
  return /^(?:mailto:[A-Za-z0-9.!#$%&*+\-/=?^_`{|}~]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|tel:\+?[0-9-]+|https:\/\/[^\s]+|\/(?!\/)[A-Za-z0-9_/#.?=&%+-]*|[a-z0-9-]+\.html(?:#[a-z0-9-]+)?)$/.test(value);
}
function inline(text) {
  const parts=String(text).split(/(\[[^\]\n]+\]\([^\s)]+\)|\*\*[^*\n]+\*\*)/g);
  return parts.map(part=>{
    const link=/^\[([^\]\n]+)\]\(([^\s)]+)\)$/.exec(part);
    if(link && validLink(link[2]))return '<a href="'+esc(link[2])+'">'+esc(link[1])+'</a>';
    if(/^\*\*[^*\n]+\*\*$/.test(part))return '<strong>'+esc(part.slice(2,-2))+'</strong>';
    return esc(part);
  }).join('');
}
// Website-defined blocks. Change these in code when the site's cookies or services change.
const LOCKED={
  'cookie-choices':{doc:'cookies',html:`<h2 id="your-choices">Your choices</h2>
<p>The first time you visit our website, you'll see a cookie banner. We won't set any non-essential cookies unless you choose to accept them. You can:</p>
<ul><li>Accept all cookies.</li><li>Reject all non-essential cookies.</li><li>Choose which categories you'd like to allow.</li></ul>
<p>You can change your preferences at any time using the <strong>cookie settings</strong> icon at the bottom of the screen or by clicking the button below.</p>
<p><button type="button" class="btn btn-ghost" onclick="if(window.vfyOpenCookieSettings){window.vfyOpenCookieSettings()}">Change cookie settings</button></p>`},
  'cookie-list':{doc:'cookies',html:`<h2 id="the-cookies-we-use">The cookies we use</h2>
<h3>Essential cookies (always active)</h3>
<p>These cookies are needed for the website to function correctly. They remember your cookie preferences and help keep the website running securely. Because they're essential, they can't be switched off through our website.</p>
<h3>Functional cookies</h3>
<p>These are only used if you choose to allow them. They enable additional features, including:</p>
<ul><li><strong>Google Maps</strong>: displays our studio location.</li><li><strong>Momence Webchat</strong>: allows you to message us through the website.</li></ul>
<p>These services may place their own cookies when they're loaded.</p>
<h3>Analytics cookies</h3>
<p>These are only used with your permission. We use <strong>Google Analytics 4</strong> to understand how people use our website, including which pages are visited, how visitors arrive on the site and how the website can be improved.</p>
<h3>Marketing cookies</h3>
<p>These are only used if you choose to allow them. They help us measure the effectiveness of our advertising and show more relevant adverts. We currently use:</p>
<ul><li><strong>Meta Pixel</strong> to measure Facebook and Instagram advertising.</li><li><strong>Google Ads</strong> to measure conversions and show relevant adverts to previous visitors.</li></ul>
<h3>Content provided by other companies</h3>
<p>Some parts of our website display content provided by third-party services. These don't place cookies on your device, but your browser connects directly to these services, which means they receive your IP address. These services include:</p>
<ul><li><strong>Behold</strong>: displays our latest Instagram posts.</li><li><strong>Momence</strong>: displays live reviews, upcoming events and our retreat enquiry form. The enquiry form also loads its typeface from Google Fonts.</li></ul>`},
  'website-services':{doc:'privacy',html:`<h3 id="website-services">Services our website uses</h3>
<p>Our website also shares data with these services:</p>
<ul><li><strong>Meta (Facebook &amp; Instagram):</strong> used for advertising measurement and remarketing where you've accepted marketing cookies.</li><li><strong>Google:</strong> including Google Maps, Google Analytics 4 and Google Ads where you've consented to the relevant cookies.</li><li><strong>Behold:</strong> used to display our latest Instagram posts.</li><li><strong>Netlify:</strong> our website hosting provider, which processes website logs and contact form submissions.</li></ul>
<p>Some of these providers may process data outside the UK, including in the United States. Where this happens, we rely on approved legal safeguards such as UK adequacy regulations or Standard Contractual Clauses.</p>`},
};
const lockedFor=doc=>Object.keys(LOCKED).filter(key=>LOCKED[key].doc===doc);
function validate(data,doc) {
  if(!['1.0','1.1'].includes(data?.schema_version))return 'The document version is missing.';
  if(typeof data.updated!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.updated)||Number.isNaN(Date.parse(data.updated))||new Date(data.updated).toISOString().slice(0,10)!==data.updated)return 'Choose a valid updated date.';
  if(!Array.isArray(data.sections)||!data.sections.length||data.sections.length>40)return 'Add at least one document section (40 maximum).';
  const seen=new Set(),locks=new Set();
  for(const section of data.sections){
    if(!section || typeof section.id!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(section.id)||seen.has(section.id))return 'Each section needs a unique reference using lowercase letters and hyphens.';
    seen.add(section.id);
    if(section.locked!==undefined){
      if(data.schema_version!=='1.1'||!LOCKED[section.locked]||(doc&&LOCKED[section.locked].doc!==doc)||locks.has(section.locked))return 'A website-set section is not recognised. Reload the page and try again.';
      locks.add(section.locked);continue;
    }
    if(typeof section.heading!=='string'||!section.heading.trim()||section.heading.length>160||typeof section.body!=='string'||!section.body.trim()||section.body.length>20000)return 'Complete each section heading and text.';
    for(const link of section.body.matchAll(/\[[^\]\n]+\]\(([^\s)]+)\)/g))if(!validLink(link[1]))return 'Use a website path, HTTPS, email or phone link.';
  }
  for(const key of doc?lockedFor(doc):[])if(!locks.has(key))return 'A section set by the website is missing. Reload the page to get it back.';
  return null;
}
function render(data,doc) {
  const error=validate(data,doc);if(error)throw Error(error);
  const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/London'}).format(new Date(data.updated+'T12:00:00Z'));
  return '<p class="legal-updated">Last updated: '+date+'</p>\n'+data.sections.map(section=>section.locked?LOCKED[section.locked].html:'<h2 id="'+esc(section.id)+'">'+esc(section.heading)+'</h2>\n'+section.body.split(/\n\s*\n/).filter(Boolean).map(block=>block.split('\n').every(line=>line.startsWith('- '))?'<ul>'+block.split('\n').map(line=>'<li>'+inline(line.slice(2))+'</li>').join('')+'</ul>':'<p>'+inline(block).replaceAll('\n','<br>')+'</p>').join('\n')).join('\n');
}
module.exports={validate,render,inline,LOCKED,lockedFor};
