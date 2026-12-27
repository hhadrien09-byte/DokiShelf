'use strict';
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const picks='sheet-salvation-remake sheet-fallen-angel sheet-world-of-dreams-act-1 sheet-within purist sheet-rainclouds sheet-our-time heart-struck'.split(' ');
const wall='sheet-storm sheet-everlasting-remastered sheet-vigilante sheet-longer-roads sheet-within-encore sheet-world-of-dreams-act-1 sheet-emerald-affection sheet-salvation-remake sheet-our-time sheet-fruits-of-the-literature-club sheet-within purist heart-struck sheet-fallen-angel sheet-rainclouds sheet-a-brand-new-day sheet-window-to-your-heart sheet-doki-doki-shattered-time a-date-with-natsuki sheet-everlasting-autumn sheet-salvation-og sheet-exit-music-bloom sheet-world-of-dreams-thanksgiving-special silver-and-emerald sheet-rising-storm'.split(' ');
function icon(id){
 const img=new Image();img.alt='';img.src=ICONS[id]?'data:image/webp;base64,'+ICONS[id]:'missing.svg';img.onerror=()=>{img.onerror=null;img.src='missing.svg'};return img
}
for(const id of wall)$('#mosaic').append(icon(id));
const clean=v=>String(v||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const display=new Intl.DisplayNames(['en'],{type:'language'});
const fields=['characters','genres','status','length','language','link'];
function nameOf(m,k){return !m[k]||!m[k].length?'Unspecified':k==='language'?display.of(m[k]):m[k]}
const list=MODS.map((m,i)=>({characters:[],genres:[],...m,order:picks.includes(m.id)?picks.indexOf(m.id):i+8,key:clean(m.title+' '+(m.author||''))})).sort((a,b)=>a.order-b.order);
for(const k of fields){
 const sel=$('#'+k), values=[...new Set(list.flatMap(m=>nameOf(m,k)))].sort();
 if(k==='length')values.splice(0,values.length,'Very Short','Short','Medium','Long','Very Long','Unspecified');
 for(const item of values)sel.add(new Option(item,item))
}
const node=(tag,txt,cls)=>{let n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
let page=0,per=8;
function paint(){
 const terms=clean($('#q').value).split(' ');
 const criteria=fields.map(k=>[k,$('#'+k).value]).filter(p=>p[1]);
 const rows=list.filter(m=>(!onlySaved||saved.has(m.id))&&terms.every(t=>m.key.includes(t))&&criteria.every(([k,v])=>[nameOf(m,k)].flat().includes(v)));
 const order=$('#sort').value;
 if(order)rows.sort((a,b)=>(order==='za'?-1:1)*a.title.localeCompare(b.title,'en',{numeric:true}));
 let n=rows.length,start=page*per;
 $('#count').textContent=n+' '+(n===1?'listing':'listings');
 $('#range').textContent=n?(start+1)+'–'+Math.min(start+per,n)+' of '+n:'No results';
 const box=$('#results');box.replaceChildren();
 if(!n)box.append(node('p',onlySaved&&!saved.size?'Save a mod on its page to find it here in this browser.':'No matches. Try a shorter title or clear your filters.'));
 for(const m of rows.slice(start,start+per)){
  const b=node('button',null,'tile'),meta=node('span',null,'meta');
  b.title=m.title;
  meta.append(node('b',m.title),node('small',m.author?'by '+m.author:'Creator unlisted'));
  const tags=node('span',null,'tags');
  for(const tag of [m.genres?.[0],m.length,m.status?.replace(' Release','')].filter(Boolean))tags.append(node('span',tag));
  b.append(icon(m.id),meta,tags);
  const card=node('div',null,'mod-card'),link=installLink(m,true);
  b.onclick=()=>details(m);card.append(b,link);box.append(card);
 }
 $('#clear').hidden=!(onlySaved||criteria.length||$('#q').value||order);
 $('#prev').disabled=!page;$('#next').disabled=start+per>=n;
}
$('#filters').onsubmit=e=>e.preventDefault();
$('#filters').oninput=()=>{page=0;paint()};
$('#clear').onclick=()=>{onlySaved=false;updateCount();$('#filters').reset();page=0;paint();$('#q').focus()};
for(const id of ['prev','next'])$('#'+id).onclick=()=>{page+=id==='prev'?-1:1;paint();$('#catalog').scrollIntoView()};
$('#more').onclick=()=>{let e=$('#extra');e.hidden=!e.hidden;$('#more').setAttribute('aria-expanded',!e.hidden)};
const modal=$('#detail'),body=$('#body');
$('#close').onclick=leave;
modal.onclick=e=>{if(e.target===modal&&e.clientX>=0){let a=modal.getBoundingClientRect();if(e.clientX<a.left||e.clientX>a.right||e.clientY<a.top||e.clientY>a.bottom)leave()}};
function installLink(m,compact=false){
 if(m.manual_only)return compact?document.createDocumentFragment():node('span','Manual import only');
 const a=node('a',compact?'':'Install in DokiShelf',compact?'install-icon':'primary');
 a.setAttribute('aria-label','Install '+m.title+' in DokiShelf');
 a.title='Install in DokiShelf';
 a.href='dokishelf://install/'+m.id;
 a.insertAdjacentHTML('afterbegin','<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>');
 a.onclick=()=>{
  if(compact)details(m);
  const help=$('#install-help');
  help.hidden=false;help.scrollIntoView({block:'nearest'});
 };
 return a
}
const originalTitle=document.title;
const bookmarkKey='dokishelf.saved.v1';
let saved=new Set(),onlySaved=false;
try{saved=new Set(JSON.parse(localStorage.getItem(bookmarkKey)||'[]'))}catch{}
const savedButton=$('#saved');
function updateCount(){savedButton.textContent='Saved ('+saved.size+')';savedButton.setAttribute('aria-pressed',String(onlySaved))}
savedButton.onclick=()=>{onlySaved=!onlySaved;page=0;updateCount();paint()};
updateCount();
function external(label,url){
 const a=node('a',label+' ↗');a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a
}
function similar(m){
 const score=x=> {
   const shared=(k)=>x[k].filter(v=>m[k].includes(v)).length;
   const cast=shared('characters'),genre=shared('genres');
   if(x.manual_only||x.id===m.id||x.warning18||x.title.includes('18+')||/\bnsfw\b/i.test(x.notes||'')||x.link==='Check needed'||(!cast&&!genre))return 0;
   return 9*cast/Math.max(1,m.characters.length,x.characters.length)+6*genre/Math.max(1,m.genres.length,x.genres.length)
    +Number(x.length===m.length)+Number(x.status==='Full Release')+Number(!!ICONS[x.id])+Number(x.author&&x.author===m.author)*2
 };
 const seen=new Set([clean(m.title.split(' (')[0])]);return list.map(x=>[x,score(x)]).filter(a=>a[1]>0).sort((a,b)=>b[1]-a[1]).filter(([x])=>{const key=clean(x.title.split(' (')[0]);if(seen.has(key))return false;seen.add(key);return true}).slice(0,3).map(a=>a[0])
}
function details(m,record=true){
 if(record&&location.hash!=='#mod/'+m.id)history.pushState({mod:m.id,depth:(history.state?.depth||0)+1},'','#mod/'+m.id);
 document.title=m.title+' · DokiShelf';
 modal.className='reader';modal.setAttribute('aria-labelledby','mod-title');body.replaceChildren();
 const strip=node('div',null,'reader-bar'),back=node('button','←  '+(history.state?.depth>1?'Previous mod':'Discover mods'));
 back.onclick=()=>history.state?.depth?history.back():leave();
 strip.append(back,node('span','DokiShelf'));
 const top=node('div',null,'mod-top'),wash=icon(m.id),art=icon(m.id),intro=node('div',null,'mod-intro'),title=node('h2',m.title);
 title.id='mod-title';wash.className='wash';art.className='jacket';
 const label=node('div',null,'mod-label');
 label.append(node('span',m.status||'Release status unknown',m.status==='Full Release'?'released':''));if(m.warning18||m.title.includes('18+'))label.append(node('strong','18+'));
 if(m.version)label.append(node('span',m.version));
 intro.append(label,title);
 if(m.author)intro.append(node('p','by '+m.author,'byline'));
 const actions=node('div',null,'actions'),help=node('div',null,'site-help');
 help.id='install-help';help.hidden=true;help.setAttribute('role','status');
 const setup=node('a','Download DokiShelf for Windows');
 setup.href=$('.hero .primary').href;setup.download='';
 help.append(node('b','Opening DokiShelf…'),node('p','Allow your browser to open the app, then check Downloads. If nothing opens, install or update DokiShelf and try again.'),setup);
 if(m.page&&!m.page.includes('archive.org/'))help.append(external('View project',m.page));
 const save=node('button',null,'save-mod');
 function savedLabel(){
  const yes=saved.has(m.id);save.setAttribute('aria-pressed',String(yes));
  save.textContent=yes?'♥  Saved':'♡  Save';save.title='Saved in this browser only';
 }
 savedLabel();save.onclick=()=>{
  if(saved.has(m.id))saved.delete(m.id);else saved.add(m.id);
  try{localStorage.setItem(bookmarkKey,JSON.stringify([...saved]))}catch{save.title='Saved for this session only'}
  savedLabel();updateCount();if(onlySaved){page=0;paint()}
 };
 actions.append(installLink(m),save);intro.append(actions);top.append(wash,art,intro);
 const grid=node('div',null,'reader-grid'),story=node('section',null,'synopsis'),side=node('aside',null,'facts');
 const add=(name,txt)=>{if(!txt)return;const row=node('div');row.append(node('dt',name),node('dd',txt));facts.append(row)};
 const facts=node('dl');
 if(m.release_date&&/^\d{4}-\d\d-\d\d$/.test(m.release_date)&&!isNaN(Date.parse(m.release_date)))add('Released',new Date(m.release_date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}));
 else add('Released',m.release_label);
 add('Length',m.length);add('Language',[m.language,...(m.other_languages||[])].filter(Boolean).map(l=>display.of(l)).join(', '));
 add('PC source',m.link);
 side.append(node('h3','Mod details'),facts);
 if(m.page)side.append(external(m.page.includes('archive.org/')?'Archive listing':'Project page',m.page));
 if(m.source_url)side.append(external('Catalog entry',m.source_url));
 if(m.manual_only)story.append(node('p','Use Import in your DokiShelf library to select a local ZIP.','notice'));
 if(m.link==='Check needed')story.append(node('p','The PC link needs verification. DokiShelf will show available sources.','notice'));
 if(m.warning18||m.title.includes('18+')||(/\bNSFW\b/i.test(m.notes||'')&&!/not a NSFW/i.test(m.notes)))story.append(node('p','Mature content. Check the creator’s warnings before playing.','notice'));
 const tags=node('div',null,'reader-tags');
 for(const g of m.genres)tags.append(node('span',g));
 story.append(node('h3','About'),tags);
 if(m.description){
  const para=node('p',m.description.trim(),'description');story.append(para);
  if(m.description.length>380){
   const expand=node('button','Read more','expand');
   const toggle=open=>{para.classList.toggle('cut',!open);expand.textContent=open?'Show less':'Read more';expand.setAttribute('aria-expanded',String(open))};
   toggle(false);expand.onclick=()=>toggle(para.classList.contains('cut'));story.append(expand);
  }
 }else story.append(node('p',m.page?'See the project page for the full story and content warnings.':'No synopsis has been provided for this release.','description'));
 if(m.characters.length){
  const cast=node('div',null,'cast');for(const c of m.characters){const item=node('span',c);item.dataset.cast=c;cast.append(item)}
  story.append(node('h4','Characters'),cast)
 }
 if(m.notes){const notes=node('details');notes.append(node('summary','Catalog notes · possible spoilers'),node('p',m.notes));story.append(notes)}
 grid.append(story,side);
 const rec=node('section',null,'similar'),items=node('div',null,'rec-list');
 for(const x of similar(m)){
  const a=node('a'),caption=node('span');a.href='#mod/'+x.id;
  caption.append(node('b',x.title),node('small',[x.genres[0],x.length].filter(Boolean).join(' · ')));
  a.append(icon(x.id),caption);a.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();details(x)}};items.append(a)
 }
 if(items.childElementCount)rec.append(node('h3','Similar mods'),items);
 if(m.manual_only)body.append(strip,top,grid);else body.append(strip,top,help,grid,rec);
 if(!modal.open)modal.showModal();back.focus({preventScroll:true});modal.scrollTop=0
}
function dismiss(){
 modal.close();modal.removeAttribute('aria-labelledby');document.title=originalTitle;
}
function leave(){
 if(modal.classList.contains('reader')&&history.state?.depth){history.go(-history.state.depth);return}
 if(location.hash.startsWith('#mod/')){history.replaceState(null,'','#catalog');$('#catalog').scrollIntoView()}
 dismiss()
}
function route(){
 const m=list.find(x=>'#mod/'+x.id===location.hash);
 if(m)details(m,false);else if(modal.open&&modal.classList.contains('reader'))dismiss()
}
modal.oncancel=e=>{e.preventDefault();leave()};
window.addEventListener('popstate',route);
route();


for(const button of all('[data-shot]'))button.onclick=()=>{
 for(const b of all('[data-shot]'))b.setAttribute('aria-pressed',b===button);
 let img=$('#show img');img.src=button.dataset.shot+'.png';img.alt='DokiShelf '+button.textContent+' screen on a test profile';
};
$('#show').onclick=()=>{modal.className='preview';body.replaceChildren($('#show img').cloneNode());modal.showModal()};
paint();
