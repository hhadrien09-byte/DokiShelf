'use strict';
let revision31=0,batch31=false, selected31=new Set(), libraryGroup31='', profileTab31='profile', profileMod31='', byCat31=new Map(), marksBy31={}, history31=[], filtersOpen31=false, saving31=Promise.resolve(), spinning31=0;
const prefs31=()=>state.workspace31||{};
const save31=(key,value)=>{
 const next=JSON.parse(JSON.stringify(value));
 const op=saving31.then(async()=>{
   await request('/api/workspace',{key,value:next});
   revision31++;state.workspace31??={};if(next===null)delete state.workspace31[key];else state.workspace31[key]=next
 });
 saving31=op.catch(()=>{});return op
};
const opt31=()=>prefs31().look||{},norm31=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/œ/g,'oe').replace(/æ/g,'ae').replace(/['’‘ʼ]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const btn31=(k,label,id='',cls='')=>`<button class="btn ${cls}" data-cmd="${k}" data-id="${esc(id)}">${label}</button>`;
const go31=(k,label,cls='')=>`<button class="btn ${cls}" data-view="${k}">${label}</button>`;
const options31=(a,v)=>Object.entries(a).map(([k,t])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(t)}</option>`).join('');
const field31=(id,title,opts,v='',attr='')=>`<label>${title}<select id="${id}" ${attr}>${options31(opts,v)}</select></label>`;
const mods31=id=>state.mods.filter(m=>m.linked_id===id);
const card31=id=>byCat31.get(id)||getMod(id);
const local31=m=>`<button class="local31" data-action="edit" data-id="${esc(m.id)}">${art(m,'mini31')}<span><strong>${esc(m.title)}</strong><small>${esc(m.status)} · ${formatTime(m.play_seconds||0)}</small></span>${ic('next')}</button>`;
function marks31(m){
 const id=m.linked_id||m.id,a=marksBy31[id]||{};
 // A check applies to the previous URL until the replacement is checked locally.
 if(a.check && (byCat31.get(id)||m).link_updated_at>(a.checked||0)){
   const current={...a};delete current.check;delete current.checked;return current
 }
 return a
}
function sync31(){
 window.design45?.sync();
 window.reading43?.sync();
 window.shelf40?.sync();
 byCat31=new Map(state.catalog.map(m=>[m.id,m]));
 syncMarks464()
}
function syncMarks464(){
 marksBy31=Object.assign(Object.create(null),journal3.marks);
 detected4513.clear();
 for(const m of state.mods){
   const hint=m.analysis?.summary?.language_hint;
   if(m.linked_id&&hint)detected4513.set(m.linked_id,hint)
 }
 for(const m of state.mods){
   if(!m.linked_id||!marksBy31[m.id])continue;
   const a=marksBy31[m.id],b=marksBy31[m.linked_id]||{};
   marksBy31[m.linked_id]={...a,...b,fav:a.fav||b.fav,wish:a.wish||b.wish,compare:a.compare||b.compare}
 }
 for(const {group,key,value} of pendingMarks464.values()){
   marksBy31[group]={...marksBy31[group],[key]:value}
 }
}
function refine31(){
 const rated=state.mods.filter(m=>m.rating!=null&&m.rating>=8);
 const avoid=prefs31().avoid||[],authors=prefs31().authors||[];
 const recent=new Set((state.sessions||[]).slice(0,12).map(s=>s.mod_id));
 const times=(state.sessions||[]).map(s=>s.seconds).filter(x=>x>90).sort((a,b)=>a-b),mid=times[Math.floor(times.length/2)]||0;
 for(const m of state.catalog){
   let score=scores3.get(m.id)||0,why=[];
   let similar;
   for(const x of rated){
    if(x.linked_id===m.id)continue;
    const d=x.metadata||{},same=m.author&&m.author!=='Various Artists'&&m.author===d.author;
    const weight=(same?2:0)+(m.genres||[]).filter(g=>d.genres?.includes(g)).length+(m.characters||[]).filter(c=>d.characters?.includes(c)).length*.55+(recent.has(x.id)?.25:0);
    if(!similar||weight>similar.weight)similar={x,weight}
   }
   if(similar?.weight>=1){score+=Math.min(.9,similar.weight*.25);why.push(tr('En commun avec ','Similar to ')+similar.x.title+' · '+similar.x.rating+'/10')}
   if(m.prediction?.similar?.length)why.push(m.prediction.similar.slice(0,3).join(' · '));
   if(authors.includes(m.author)){score+=1;why.push(tr('Équipe suivie','Followed creator'))}
   if(mid&&m.estimate?.minutes*60<=mid*1.25){score+=.2;why.push(tr('Adapté à tes sessions','Fits your sessions'))}
   for(const x of state.mods)if(prefs31().memStops?.[x.id]&&x.status!=='Terminé'&&x.metadata?.author===m.author)score-=.4;
   if(avoid.includes(m.id))score-=50;
   m.why31=why;m.match31=m.prediction?Math.round(Math.min(99,Math.max(1,m.prediction.score*10))):0;scores3.set(m.id,score)
 }
}
function nav31(){
 const map={photos:'Screenshots',timeline:'Session journal',home:'Home',library:'Library',discover:'Discover',saved:'My lists',tier:'Rankings',activity:'Activity',studio:'My space',profile:'My profile',vault:'Vault',care:'Maintenance',circle:'Circle',settings:'Settings',cinema:'Cinema',downloads:'Downloads',tonight:'Tonight'};
 const label=k=>tr(names[k],map[k]||names[k]);
 const activePage=view==='saved'?'library':view;
 $('#crumb').textContent=label(activePage);
 const nav=$('.clean-nav'),order=navOrder31(),hidden=opt31().hidden||(window.design45?.enabled()?['vault','studio']:[]);
 const visible=order.filter(k=>k!=='saved'&&(!hidden.includes(k)||(view===k&&k!=='profile'||view==='saved'&&k==='library')));
 const signature=JSON.stringify([visible,hidden,order,english(),window.design45?.enabled(),!!prefs31().private40,state.mods.filter(m=>!window.reading43?.hidden(m)).length]);
 if(nav.signature464!==signature){
   nav.innerHTML=visible.map((k,i)=>((i===2||i===6)?'<hr>':'')+`<button class="nav" data-view="${k}" aria-label="${label(k)}" title="${label(k)}">${ic(k)}<span>${label(k)}</span></button>`).join('')+btn31('more',ic('more')+'<span>'+tr('Outils','Tools')+'</span>','','nav more31');
   nav.signature464=signature;
   window.design45?.nav(order,hidden,label);
 }
 for(const item of nav.querySelectorAll('[data-view]')){
   const current=item.dataset.view===activePage;
   item.classList.toggle('active',current);
   if(current)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current')
 }
 const gear=$('.clean-bottom-actions [data-view=settings]');gear.title=label('settings');gear.setAttribute('aria-label',gear.title);
 const more=nav.querySelector('.more31');more.title=tr('Outils','Tools');more.setAttribute('aria-label',more.title);
 const profile=$('#sidebar-profile');profile.dataset.view='profile';profile.tabIndex=0;profile.role='button';profile.title=label('profile');
 const title=profile.querySelector('strong');profile.classList.toggle('active',view==='profile');profile.setAttribute('aria-label',label('profile'));
 document.body.dataset.screen=view;
}
const navKeys31=['home','discover','library','photos','tier','activity','studio','vault'];
function navOrder31(){return [...new Set([...(opt31().order||[]),...navKeys31])].filter(x=>navKeys31.includes(x))}
function extension31(){
 if(view==='photos')window.photos452.open();
 else if(view==='timeline')window.timeline319();
 else if(view==='profile')window.memoriesView(profileTab31,profileMod31);
 else if(view==='care')window.careView();
 else if(view==='tonight')tonight31();
 else if(view==='circle')circle31();
 else if(view==='cinema'){cinema31();gamepad31()}
 else if(view==='downloads'){content.innerHTML=downloadsPanel();window.queue35.sync()}
 else return false;
 return true
}
function day31(){return Math.floor(Date.now()/86400000)}
function eligible31(m){return !m.installed&&!unavailable(m)&&!(prefs31().avoid||[]).includes(m.id)&&!(prefs31().known||[]).includes(m.id)&&!(prefs31().exclude||[]).some(g=>m.genres?.includes(g))}
// Inline introduction. The existing dialog tour remains independently accessible.
let welcomeStep33=0,welcomeOpen33=false;
function welcome33(){
 const t=tr;
 const expanded=welcomeOpen33||(!state.mods.length&&!journal3.tour);
 const choose=(key,label)=>btn31('welcome33',label,key);
 const oldTour=button3('tour',t('Premiers pas avec DokiShelf','Getting started with DokiShelf')+ic('next'));
 if(!expanded){
  return `<div id="welcome33" class="welcomeMini33" translate="no">${choose('show',t('Guide de démarrage','Getting started guide'))}${!journal3.tour?oldTour+button3('skip',t('Ignorer','Skip')):''}</div>`;
 }
 const ready=state.mods.find(m=>m.ready);
 const steps=[
  {name:t('Choisir','Choose'),text:t('Filtre les histoires par personnage et durée. Sur une fiche, ajoute un souhait pour retrouver le mod dans Mes listes.','Filter stories by character and length. Add a mod to your wishlist to find it in My lists.'),
   actions:choose('catalog',t('Ouvrir les filtres','Open filters'))+choose('lists',t('Mes listes','My lists'))},
  {name:t('Installer','Install'),text:state.base_ready?
   t('La base DDLC est prête. Importe une archive de confiance ou copie un jeu déjà installé depuis le Coffre.','The DDLC base game is ready. Import a trusted archive or copy an installed game using the Vault.'):
   t('Importe un ZIP ou RAR de confiance. Si le mod exige DDLC, configure une copie originale. Le Coffre peut aussi copier un jeu déjà installé.','Import a trusted ZIP or RAR. If the mod requires DDLC, set up an original copy. The Vault can also copy an installed game.'),
   actions:choose('archive',t('Choisir une archive','Choose archive'))+choose('base',t('Configurer DDLC','Set up DDLC'))+choose('folder',t('Détecter un dossier','Scan folder'))},
  {name:t('Jouer','Play'),text:ready?
   t('Ouvre la fiche de ton jeu pour le lancer. Avant de changer de version, fais une copie dans le Coffre. Les sauvegardes AppData sont à part.','Open the game details to launch it. Back up your game in the Vault before upgrading. AppData saves are separate.'):
   t('Après l’import, vérifie le statut dans ta bibliothèque. Lance uniquement les jeux de confiance. Le Coffre protège les sauvegardes locales de game/saves.','After importing, check the status in your library. Launch only trusted games. The Vault can back up local game/saves files.'),
   actions:choose('library',t('Ma bibliothèque','My library'))+choose('vault',t('Ouvrir le Coffre','Open Vault'))}
 ];
 const current=steps[welcomeStep33];
 return `<section id="welcome33" translate="no" aria-label="${t('Guide de démarrage','Getting started guide')}">
  <div class="welcomeTabs33" role="group" aria-label="${t('Étapes','Steps')}">
   ${steps.map(({name},i)=>`<button data-cmd="welcome33" data-id="${i}" aria-pressed="${i===welcomeStep33}" aria-controls="welcomeBody33"><span>${i+1}</span>${name}</button>`).join('')}
   <div class="welcomeEnd33">${welcomeOpen33?choose('hide',t('Replier','Collapse')):button3('skip',t('Ignorer','Skip'))}</div>
  </div>
  <div id="welcomeBody33" aria-live="polite"><p>${current.text}</p><div class="welcomeActions33">${current.actions}</div></div>
  <div class="welcomeFoot33">${oldTour}${welcomeStep33<2?choose('next',t('Étape suivante','Next step')+ic('next')):choose('finish',t('Terminer le guide','Finish guide'))}</div>
 </section>`;
}
async function welcomeAction33(id){
 if(id==='catalog'){
  navigate('discover');
  const filters=$('.filters3');
  if(filters){filters.open=true;filters.querySelector('summary')?.focus()}
  return;
 }
 if(id==='lists'){tab3='wish';navigate('saved');return}
 if(id==='base'){settingsTab='games';navigate('settings');return}
 if(id==='archive'){$('#zip-input').click();return}
 if(id==='library'){libraryGroup31='';navigate('library');return}
 if(id==='vault'||id==='folder'){
  navigate('vault');
  if(id==='folder'){
   const content=document.querySelector('#content');
   const find=()=>content.querySelector('#v-path');
   if(find()){find().focus();return}
   const observer=new MutationObserver(()=>{
    if(find()||view!=='vault'){observer.disconnect();if(view==='vault')find()?.focus()}
   });
   observer.observe(content,{childList:true,subtree:true});setTimeout(()=>observer.disconnect(),15000);
  }
  return;
 }
 if(id==='finish'){
  await patch3('tour',true);
  welcomeOpen33=false;welcomeStep33=0;
 }else if(id==='show'){welcomeOpen33=true;welcomeStep33=0}
 else if(id==='hide'){welcomeOpen33=false;welcomeStep33=0}
 else if(id==='next')welcomeStep33=Math.min(2,welcomeStep33+1);
 else if(['0','1','2'].includes(id))welcomeStep33=Number(id);
 const old=$('#welcome33');
 if(!old||view!=='home')return;
 old.outerHTML=welcome33();
 $('#welcome33 [aria-pressed=true], #welcome33 [data-id=show]')?.focus({preventScroll:true});
}
window.addEventListener('resize',()=>{if(view==='home')content.querySelectorAll('.shelf3').forEach(el=>el.onscroll?.())});
let chosen34='',recent34='';
function reading34(stack,last,logo,meter){
 const active=stack.indexOf(last),many=stack.length>1;
 const flip=(delta,text)=>`<button type="button" class="turn34" data-turn34="${stack[(active+delta+stack.length)%stack.length].id}" aria-label="${text}" title="${text}"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="${delta<0?'M13 4L7 10L13 16':'M7 4L13 10L7 16'}"/></svg></button>`;
 const title=last?.title||tr('Bienvenue au club','Welcome to the club');
 const stamp=last?.last_session319?new Date(last.last_session319*1000).toLocaleDateString(english()?'en':'fr',{day:'numeric',month:'long'}):'';
 const other=last?tr('Fiche du mod','Mod details'):tr('Que lire ce soir ?','What to read?');
 const info=last?[last.metadata?.author,stamp&&tr('Dernière partie le ','Last played on ')+stamp].filter(Boolean).join('  ·  '):tr('Choisis ta première histoire parmi ','Find your first story among ')+state.catalog.length+tr(' mods.',' mods.');
 const fallback=bookArtwork(true);
 return `<section class="scene3 hero31 spread34">
 <div class="binding34" aria-hidden="true"></div><div class="ribbon34" aria-hidden="true"></div>
 <div class="heroArt31 jacket34" aria-hidden="true"><svg class="ink34" viewBox="0 0 500 300" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4" aria-hidden="true"><path d="M428 243 Q399 214 415 207 Q425 204 429 220 Q442 200 450 210 Q460 223 428 243 M444 198l4-9 M457 202l9-6 M459 213l9 1 M36 60 Q51 47 71 50 M36 66 Q52 55 67 54 M25 51l-6-10 M35 46l-2-8 M45 44l4-10 M44 259 Q61 265 83 255 T102 257 T124 258 Q111 264 114 257 Q121 248 145 256"/></svg>${logo?`<img class="wash34" alt="" src="${esc(logo)}"><div class="print34"><img class="front34" src="${esc(logo)}" alt=""><svg class="clip34" aria-hidden="true" viewBox="0 0 42 100" fill="none" stroke="var(--pink)" stroke-width="5" stroke-linecap="round"><path d="M37 24V15C37-1 6-1 6 16V77C6 100 31 100 31 78V31C31 18 17 18 17 31V70"/></svg></div>`:fallback}</div>
 <div class="heroText31"><div class="folio34"><span>${last?tr('En cours de lecture','Now reading'):tr('DokiShelf','DokiShelf')}</span>${many?`<div>${flip(-1,tr('Mod précédent','Previous mod'))}<small>${active+1} / ${stack.length}</small>${flip(1,tr('Mod suivant','Next mod'))}</div>`:''}</div>
 <h2 translate="no" aria-live="polite">${esc(title)}</h2>${info?`<p>${esc(info)}</p>`:''}
 ${last?`<p class="playtime34">${esc(formatTime(last.play_seconds||0))} ${tr('de jeu','played')}${meter?' &nbsp; '+esc(meter):''}</p>`:''}
 <div class="row3">${last?btn31('resume','<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path d="M4 2L18 10L4 18Z"/></svg>'+tr('Reprendre','Continue'),last.id,'primary'):go31('discover',tr('Explorer les mods','Browse mods'),'primary')}${last?btn31('local',other,last.id,'glass31'):go31('tonight',other,'glass31')}</div></div>${weather31()}</section>`
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-turn34]');if(!b||view!=='home')return;
 const prev=b.parentElement.firstElementChild===b;
 chosen34=b.dataset.turn34;home31();
 $('.folio34 button:'+(prev?'first':'last')+'-child')?.focus({preventScroll:true})
});
function home31(){
 const lastPlayed=(state.sessions||[]).map(x=>getMod(x.mod_id)).find(m=>m&&!window.reading43?.hidden(m)&&m.status!=='Terminé');
 const playing=state.mods.filter(m=>m.running||!window.reading43?.hidden(m)&&(m.status==='En cours'||m.play_seconds>0&&m.status!=='Terminé'));
 const firstRead=state.mods.find(m=>m.running)||lastPlayed||playing[0];
 if(firstRead?.id!==recent34){chosen34="";recent34=firstRead?.id}
 const stack=[...new Set([firstRead,...playing.sort((a,b)=>b.last_session319-a.last_session319)])].filter(Boolean);
 const last=stack.find(m=>m.id===chosen34)||firstRead;
 const pool=state.catalog.filter(eligible31),seen=new Set(),unique=m=>{if(seen.has(m.sheet_image||m.id))return false;seen.add(m.sheet_image||m.id);return true};
 const first=['Fallen Angel','Purist','Within','Salvation Remake!','Vigilante','Heart Struck'];
 const starter=!state.mods.some(m=>m.rating!=null)&&!state.catalog.some(m=>mark(m).fav||mark(m).wish);
 const introRank=m=>first.includes(m.title)?first.indexOf(m.title):first.length;
 const best=pool.filter(m=>m.sheet_image&&!mark(m).wish).sort((a,b)=>(starter?introRank(a)-introRank(b):0)||rank3(b)-rank3(a)||introRank(a)-introRank(b)).filter(unique).slice(0,6);
 const recent=pool.filter(m=>m.sheet_info?.release_date<=s26localdate(new Date())).sort((a,b)=>b.sheet_info.release_date.localeCompare(a.sheet_info.release_date)).filter(unique).slice(0,6);
 const wish=pool.filter(m=>mark(m).wish),daily=pool[day31()%pool.length],goal=Number(opt31().goal)||3;
 const activeDays=Object.entries(state.studio?.days||{}).filter(([d,n])=>n>0&&d<=s26localdate(new Date())&&d>=s26localdate(new Date(Date.now()-6*86400000))).length;
 const session=state.sessions?.[0],updates=state.mods.filter(m=>m.mod_update?.state==='new'),pins=state.mods.filter(m=>!window.reading43?.hidden(m)&&prefs31().pins?.includes(m.id)),waiting=state.mods.filter(m=>!window.reading43?.hidden(m)&&!m.play_seconds&&m.status!=='Terminé');
 const slots={

 best:heading3(tr('Pour toi','For you'),go31('discover',tr('Tout voir','Browse all')+ic('next')))+shelf3(best),
 wish:wish.length?heading3(tr('Ta liste de souhaits','Your wishlist'),go31('saved',tr('Mes listes','My lists')))+shelf3(wish.slice(0,6)):'',
 recent:heading3(tr('Dernières sorties','Recent releases'),go31('discover',tr('Catalogue','Catalog')+ic('next')))+shelf3(recent),
 pins:pins.length?heading3(tr('Épinglés','Pinned'))+'<div class="localGrid31">'+pins.map(local31).join('')+'</div>':'',
 waiting:waiting.length?heading3(tr('Pas encore ouverts','Still unread'))+'<div class="localGrid31">'+waiting.slice(0,4).map(local31).join('')+'</div>':'',
 progress:`<div class="week31"><div><strong>${tr('Ces sept derniers jours','Past seven days')}</strong><p>${activeDays} / ${goal} ${tr('jours de lecture','reading days')}</p><progress value="${activeDays}" max="${goal}"></progress></div>${session?'<div><strong>'+tr('Dernière session','Last session')+'</strong><p>'+esc(getMod(session.mod_id)?.title||'—')+' · '+formatTime(session.seconds||0)+'</p></div>':''}${go31('profile',tr('Mon bilan','My summary'))}</div>`,
 daily:daily?heading3(tr('La suggestion du jour','Today’s pick'))+`<button class="daily31" data-action="catalog-info" data-id="${esc(daily.id)}">${catalogArtwork(daily,'mini31')}<span><strong>${esc(daily.title)}</strong><small>${esc(daily.why31[0]||daily.genres.join(' · '))}</small></span>${ic('next')}</button>`:'',
 ongoing:playing.filter(m=>m!==last).length?heading3(tr('En cours de lecture','Keep reading'))+'<div class="localGrid31">'+playing.filter(m=>m!==last).slice(0,6).map(local31).join('')+'</div>':'',
 updates:updates.length?heading3(tr('Nouvelles versions','Mod updates'))+updates.map(local31).join(''):''
 };
 const logo=last?modArtURL(last):'';
 const total=last?.metadata?.endings_total||0,endingCount=last?.personal?.endings_seen?.length||0;
 const progress=last?.estimate?.minutes?Math.min(99,Math.round((last.play_seconds||0)/(.6*last.estimate.minutes))):0;
 const meter=total?endingCount+'/'+total+tr(' fins',' endings'):progress?tr('Estimation · ','Estimate · ')+progress+' %':'';
 
 content.innerHTML=window.design45?.enabled()?window.design45.home(stack,last,best,meter,slots,recent):reading34(stack,last,logo,meter)+
 `<div class="desk34">`+welcome33()+
 `<div class="quick31"><button class="btn matchLink41" data-match41="">DokiMatch</button>${go31('cinema',ic('cinema')+tr('Cinéma','Cinema'))}${btn31('widgets',ic('settings')+tr('Personnaliser','Customize'))}</div></div>`+
 widgetOrder31().filter(k=>!(opt31().hideWidgets||[]).includes(k)).map(k=>slots[k]).join('');
 window.reading43?.home(last,firstRead);
 for(const shelf of content.querySelectorAll('.shelf3:not(.all3)')){
   const head=shelf.previousElementSibling;if(!head?.matches('.line3'))continue;
   const buttons=document.createElement('span');buttons.className='turns34';
   const label=direction=>direction<0?tr('Précédents','Previous'):tr('Suivants','Next');
   const pair=[-1,1].map(direction=>{
      const b=document.createElement('button');b.type='button';b.className='turn34';b.innerHTML=ic('next');
      b.title=label(direction);b.setAttribute('aria-label',label(direction)+' · '+head.querySelector('h2').textContent);
      b.onclick=()=>shelf.scrollBy({left:direction*(shelf.clientWidth+14),behavior:motion31()?'smooth':'instant'});buttons.append(b);return b
   });
   const sync=()=>{const max=shelf.scrollWidth-shelf.clientWidth;buttons.hidden=max<2;pair[0].disabled=shelf.scrollLeft<=1;pair[1].disabled=shelf.scrollLeft>=max-1};
   head.append(buttons);shelf.onscroll=sync;sync()
 }
}
const widgets31=['updates','pins','best','ongoing','wish','recent','progress','daily','waiting'];
function widgetOrder31(){return [...new Set([...(opt31().widgets||(window.design45?.enabled()?['updates','pins','ongoing','recent','best','wish']:[])),...widgets31])].filter(k=>widgets31.includes(k))}
function nearTitle31(a,b){
 if(a.length<5||a.length>80||Math.abs(a.length-b.length)>1)return false;
 let i=0;
 while(i<a.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.length>b.length?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1);
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
// Share only normalized text. Never cache a result set, personal scores or filters.
const searchRows464=new WeakMap();
let query464;
function searchRow464(m){
 let row=searchRows464.get(m);
 if(!row){row={};searchRows464.set(m,row)}
 return row
}
function scoreSearch31(m,q){
 if(!q)return 1;
 if(query464?.text!==q){
   const words=q.split(' ');
   query464={text:q,key:q.replaceAll(' ',''),words,group:['natsuki','monika','sayori','yuri'].filter(x=>words.includes(x))}
 }
 const {key,words,group}=query464,row=searchRow464(m);
 if(row.rawTitle!==m.title||!row.parts){
   row.rawTitle=m.title;row.title=norm31(m.title);row.parts=row.title.split(' ');
   row.compact=row.title.replaceAll(' ','');row.initials=row.parts.map(w=>w[0]).join('')
 }
 const {title,compact,parts,initials}=row;
 if(compact===key)return 9;
 if(title.startsWith(q))return 8;
 if(title.includes(q)||compact.includes(key))return 7;
 if(words.every(w=>title.includes(w)))return 6;
 const meta=m.metadata||m;
 const raw=[meta.author,m.aliases,meta.genres,mark(m).tags,prefs31().folders?.[m.id]].join(' ');
 if(row.rawOther!==raw){row.rawOther=raw;row.other=norm31(raw)}
 const characters=group.length?group.filter(x=>focused31(m,x[0].toUpperCase()+x.slice(1))):meta.characters;
 const names=String(characters||'');
 if(row.names!==names){row.names=names;row.people=norm31(names)}
 const haystack=[title,row.other,row.people].join(' ');
 if(words.every(w=>haystack.includes(w)))return 4;
 if(key.length>=3&&initials===key)return 3;
 return !group.length&&(nearTitle31(key,compact)||parts.some(w=>nearTitle31(key,w))||window.shelf40?.near(words,haystack))?1:0
}
function fuzzy31(m,q){return scoreSearch31(m,q)>0}
function focused31(m,one,two='',scope='solo'){
 if(!one&&!two)return true;
 const chosen=[...new Set([one,two].filter(Boolean))];
 if(!chosen.length)return true;
 const info=m.sheet_info||m.catalog_info||{},raw=norm31(info.focus);
 const list=[...new Set(m.characters||m.metadata?.characters||[])];
 const everyone=/(^| )(all|multiple|everyone)( |$)/.test(raw)||list.length===4;
 if(scope==='all'&&everyone)return true;
 if(everyone||!chosen.every(x=>list.includes(x)))return false;
 if(scope==='shared'||scope==='all')return true;
 if(list.length!==chosen.length)return false;
 if(!raw)return true;
 const names=raw.split(' ').filter(Boolean);
 return chosen.every(x=>names.includes(norm31(x)))&&names.every(x=>chosen.some(c=>norm31(c)===x))
}
function scopeChoices31(){
 return {solo:tr('Centré sur la sélection','Selected focus only'),shared:tr('Inclure les duos nommés','Include named pairings'),all:tr('Inclure tout le club','Include the whole club')}
}
function catalogSummary31(total){
 const selected=[...new Set([catalogCharacter,filter3.also].filter(Boolean))];
 const chips=[catalogSearch.trim(),selected.length?selected.join(' + ')+' · '+scopeChoices31()[filter3.scope||'solo']:'',catalogGenre,catalogStatus==='__unknown'?tr('Statut inconnu','Unknown status'):releaseNames[catalogStatus]||catalogStatus,catalogHideInstalled?tr('Importés masqués','Installed hidden'):'',filter3.reverse?tr('Filtres avancés inversés','Advanced filters inverted'):''].filter(Boolean);
 return '<div class="summary31" role="status"><strong>'+total+' / '+state.catalog.length+tr(' fiches',' listings')+'</strong>'+chips.map(x=>'<span>'+esc(x)+'</span>').join('')+button3('reset',tr('Tout effacer','Clear all'))+'</div>'
}
function matches31(m){
 if(window.shelf40?.excluded(m))return false;
 const f=filter3,d=m.sheet_info||{};
 const char=f.also||'';
 if(f.kind && Boolean(m.base_patch)!==(f.kind==='patch'))return false;
 if(f.listing){
   const source=m.listing||(m.catalog_source?.includes('docs.google.com')?'sheet':'other');
   if(f.listing.startsWith('batch')?m.batch!==f.listing.slice(5):f.listing==='extra'?!m.listing:f.listing!==source)return false;
 }
 if(!focused31(m,catalogCharacter,char,f.scope)||catalogGenre&&!m.genres?.includes(catalogGenre)||catalogStatus&&(m.status||'__unknown')!==catalogStatus)return false;
 let terms='';
 if(f.story||f.routes){
   const row=searchRow464(m),raw=[d.description,d.notes,mark(m).content].join(' ');
   if(row.rawStory!==raw){row.rawStory=raw;row.terms=norm31(raw)}
   terms=row.terms
 }
 const check=matches3(m)&&(!f.year||d.release_date?.startsWith(f.year))&&(!f.author||norm31(m.author).includes(norm31(f.author)))&&(!f.max||m.estimate?.minutes<=Number(f.max))&&(!f.story||terms.includes(norm31(f.story)))&&(!f.routes||Number(m.endings_total)>1||/multiple endings|branching|choices matter|multiple routes/.test(terms))&&(!f.only||eligible31(m));
 return f.reverse&&['duration','language','available','content','year','author','max','story','routes','only'].some(k=>f[k])?!check:check
}
function catalogItems(){
 window.shelf40?.persist();
 const q=norm31(catalogSearch),scores=new Map(),arr=state.catalog.filter(m=>{if(catalogHideInstalled&&m.installed||!matches31(m))return false;if(!q)return true;const score=scoreSearch31(m,q);scores.set(m,score);return score>0});
 if(catalogSort==='language')sortLanguages4513(arr);
 else arr.sort((a,b)=>(q&&scores.get(b)-scores.get(a))||(catalogSort==='title'?a.title.localeCompare(b.title):catalogSort==='duration'?(a.estimate?.minutes??999999)-(b.estimate?.minutes??999999):catalogSort==='release'?(b.sheet_info?.release_date||'').localeCompare(a.sheet_info?.release_date||''):rank3(b)-rank3(a))||a.title.localeCompare(b.title));
 if(!filter3.group)return arr;
 const images=new Set();return arr.filter(m=>{if(!m.sheet_image)return true;if(images.has(m.sheet_image))return false;images.add(m.sheet_image);return true})
}
function reset31(){filter3={};catalogPage=0;catalogSearch=catalogCharacter=catalogGenre=catalogStatus='';catalogHideInstalled=false;catalogSort='recommend'}
function discoverBar31(){return `<div class="row3">${window.shelf40?.discovery()||''}${btn31('searches',tr('Mes recherches','Saved searches'))}${btn31('avoid',tr('Mes préférences','My preferences'))}</div>`}
function moreFilters31(){
 const f=filter3,opts=a=>Object.fromEntries(['',...a].map(x=>[x,x||'—']));
 return `<div class="row3">${select3('listing',tr('Source','Source'),{'':tr('Toutes','All'),batch4514:tr('Ajouts bêta 14 (9)','Beta 14 additions (9)'),batch4513:tr('Ajouts bêta 13 (7)','Beta 14 additions (7)'),batch4512:tr('Ajouts bêta 12 (18)','Beta 12 additions (18)'),batch4511:tr('Ajouts bêta 11 (25)','Beta 11 additions (25)'),batch4510:tr('Ajouts bêta 10 (35)','Beta 10 additions (35)'),batch459:tr('Ajouts bêta 9 (82)','Beta 9 additions (82)'),extra:tr('Ajouts communautaires','Community additions'),sheet:'Google Sheets',...Object.fromEntries([...new Set(state.catalog.map(m=>m.listing).filter(Boolean))].sort().map(k=>[k,k==='Reddit'?'r/DDLCMods':k==='DCC'?'Doki Chinese Club':k==='DDSC'?'Doki Doki Spanish Club':k==='JP'?tr('Créateurs japonais','Japanese creators'):k])),other:tr('Autres','Other')},f.listing,true)}${select3('kind',tr('Type','Type'),{'':tr('Tous','All'),mod:tr('Mods hors patchs DDLC','Mods except DDLC patches'),patch:tr('Patchs de langue DDLC','DDLC language patches')},f.kind,true)}${select3('also',tr('Et personnage','Also featuring'),opts(['Sayori','Yuri','Monika','Natsuki']),f.also,true)}${select3('year',tr('Année','Year'),opts([...new Set(state.catalog.map(m=>m.sheet_info?.release_date?.slice(0,4)).filter(Boolean))].sort().reverse()),f.year,true)}${select3('max',tr('Temps libre','Available time'),{'':'—','30':'30 min','60':'1 h','120':'2 h','240':'4 h','480':'8 h'},f.max,true)}<label>${tr('Développeur','Developer')}<input data-f3="author" value="${esc(f.author)}"></label><label>${tr('Relation ou protagoniste mentionné','Relationship or protagonist mentioned')}<input data-f3="story" value="${esc(f.story)}"></label></div><div class="row3">${[['routes',tr('Choix ou fins multiples','Choices or multiple endings')],['only',tr('Inédits pour moi','New to me')],['reverse',tr('Inverser les filtres avancés','Invert advanced filters')],['group',tr('Grouper par illustration','Group by artwork')]].map(([k,t])=>`<button data-cmd="facet" data-id="${k}" class="btn ${f[k]?'primary':''}" aria-pressed="${!!f[k]}">${t}</button>`).join('')}${window.shelf40?.extra()||''}${btn31('saveFilter',tr('Enregistrer la recherche','Save search'))}</div>`
}
function showCatalogInfo(m){
 if(!m)return;
 window.shelf40?.visit(m.id);
 const local=mods31(m.id),neighbors=state.catalog.filter(x=>x!==m&&m.sheet_image&&x.sheet_image===m.sheet_image);
 const similar=neighbors31(m).slice(0,3),saved=prefs31();
 legacyCatalogInfo(m);
 const head=dialogBody.querySelector('.dialog-header'),facts=dialogBody.querySelector('.catalog-facts');
 if(!head||!facts)return;
 head.classList.add('head31');
 if(m.match31)head.querySelector('.prediction-badge')?.remove();
 head.insertAdjacentHTML('afterend',`<div class="why31">${m.match31?'<strong>'+tr('Estimation personnelle','Estimated fit')+' · '+m.match31+' %</strong> ':''}${esc(m.why31?.join(' · ')||m.genres?.join(' · '))}</div>${local.map(local31).join('')}`);
 facts.insertAdjacentHTML('afterend',`<div class="row3">${btn31('author',tr('Autres du studio','More by this creator'),m.id)}${btn31('follow',(saved.authors?.includes(m.author)?'✓ ':'')+tr('Suivre','Follow'),m.id)}${btn31('known',(saved.known?.includes(m.id)?'✓ ':'')+tr('Déjà vu','Seen'),m.id)}${btn31('avoidOne',(saved.avoid?.includes(m.id)?'✓ ':'')+tr('Pas intéressé','Not for me'),m.id)}</div>`);
 const group=(title,rows)=>rows.length?`<details class="fold31"><summary>${title}</summary>${rows.map(x=>btn31('info',esc(x.title),x.id)).join('')}</details>`:'';
 dialogBody.querySelector('.dialog-actions')?.insertAdjacentHTML('beforebegin',group(tr('Même illustration et variantes','Shared artwork and variants'),neighbors)+group(tr('Histoires proches','Related stories'),similar)+btn31('report',tr('Signaler une erreur ou un lien','Report issue or link'),m.id));
 const box=head.parentElement,actions=box.querySelector('.dialog-actions'),detail=box.querySelector('.details3'),authorActions=facts.nextElementSibling;
 const nav=document.createElement('nav');nav.className='navDetails31';
 const panes=[0,1,2].map((n)=>{const pane=document.createElement('section');pane.dataset.pane=n;pane.hidden=!!n;return pane});
 const labels=[tr('Présentation','Overview'),tr('Suivi et sources','Tracking and sources'),tr('Découvrir aussi','More like this')];
 nav.innerHTML=labels.map((t,i)=>'<button data-cmd="pane" data-id="'+i+'" aria-pressed="'+(i===0)+'">'+t+'</button>').join('');
 const primary=detail.querySelector('.row3'),intro=box.querySelector('.why31');
 panes[0].append(intro,primary,facts);
 for(const localButton of [...box.querySelectorAll('.local31')])panes[0].prepend(localButton);
 panes[1].append(detail);
 panes[2].append(authorActions);
 for(const node of [...box.children]){
   if(node===head||node===actions)continue;
   if(node.matches('.fold31')){node.open=true;panes[2].append(node)}
   else if(node.matches('.catalog-source-details'))panes[0].append(node);
   else panes[1].append(node)
 }
 box.insertBefore(nav,actions);for(const pane of panes)box.insertBefore(pane,actions);
 if(!m.download&&!m.page&&m.sheet_info?.source_url&&safeLink(m.sheet_info.source_url))actions.innerHTML='<a class="btn primary" target="_blank" rel="noopener noreferrer" href="'+safeLink(m.sheet_info.source_url)+'">'+tr('Consulter la source','View source')+'</a>';
 window.folio41?.detail({m,local,box,head,actions,nav,panes,similar,primary,facts,intro});
 dialog.scrollTop=0
}
function neighbors31(m){
 const sim=x=>(m.genres||[]).filter(g=>x.genres?.includes(g)).length*2+(m.characters||[]).filter(c=>x.characters?.includes(c)).length+(m.author&&m.author===x.author&&m.author!=='Various Artists'?4:0);
 return state.catalog.filter(x=>x.id!==m.id&&(!m.sheet_image||x.sheet_image!==m.sheet_image)&&sim(x)).sort((a,b)=>sim(b)-sim(a)||rank3(b)-rank3(a))
}

function localActions31(m){
 return `<div class="row3 tools34">${window.shelf40?.local(m)||''}${m.linked_id?btn31('linked',tr('Fiche du catalogue','Listing'),m.linked_id):''}${btn31('notebook',tr('Carnet','Notebook'),m.id)}${btn31('routes',tr('Routes','Routes'),m.id)}${btn31('pin',(prefs31().pins?.includes(m.id)?'✓ ':'')+tr('Épingler','Pin'),m.id)}${btn31('frame',tr('Cadrage','Framing'),m.id)}${window.reading43?.buttons(m)||btn31('lastSave',tr('Dernière sauvegarde','Last save'),m.id)}${btn31('manage',tr('Entretien','Maintenance'))}</div>`
}
function libraryMatch31(m){
 if(libraryGroup31==='hidden43')return window.reading43?.hidden(m)&&fuzzy31(m,norm31(search));
 if(window.reading43?.hidden(m)&&!m.running)return false;
 if(!fuzzy31(m,norm31(search))||window.shelf40?.hidden(m))return false;
 if(!libraryGroup31)return true;
 if(libraryGroup31.startsWith('language:'))return matchesLanguage4513(m,libraryGroup31.slice(9));
 if(libraryGroup31.startsWith('smart:'))return window.match319(m,libraryGroup31);
 if(libraryGroup31==='pinned')return prefs31().pins?.includes(m.id);
 if(libraryGroup31==='new')return !m.play_seconds;
 if(libraryGroup31==='rated')return m.rating>=8;
 if(libraryGroup31==='short')return m.estimate?.minutes<=120;
 if(libraryGroup31==='fav')return mark(m).fav;
 if(libraryGroup31==='broken')return !m.ready;
 if(libraryGroup31==='duplicate')return window.shelf40?.duplicate(m)??(m.linked_id&&mods31(m.linked_id).length>1);
 if(libraryGroup31.startsWith('f:'))return (prefs31().folders?.[m.id]+'/').startsWith(libraryGroup31.slice(2)+'/');
 if(libraryGroup31.startsWith('c:'))return focused31(m,libraryGroup31.slice(2));
 return true
}
function order31(items){if(window.shelf40)return shelf40.order(items);const pinned=prefs31().pins||[];return items.sort((a,b)=>Number(pinned.includes(b.id))-Number(pinned.includes(a.id)))}
function tools31(){
 const folders={};for(const path of Object.values(prefs31().folders||{})){const parts=path.split('/');for(let i=1;i<=parts.length;i++){const f=parts.slice(0,i).join('/');folders['f:'+f]='↳ '+f}}
 return `<div class="row3 lib31"><select aria-label="Collections" id="smart31">${options31({'':tr('Toutes les collections','All collections'),pinned:tr('Épinglés','Pinned'),new:tr('Jamais lancés','Unplayed'),rated:'8/10 +',short:'≤ 2 h',fav:tr('Favoris','Favorites'),broken:tr('À configurer','Setup needed'),hidden43:tr('Masqués','Hidden'),duplicate:tr('Plusieurs versions','Multiple versions'),'c:Yuri':'Yuri','c:Sayori':'Sayori','c:Monika':'Monika','c:Natsuki':'Natsuki',...folders,...window.groups319()},libraryGroup31)}${libraryLanguages4513()}</select><button class="btn" id="manage319">${libraryGroup31.startsWith('smart:')?tr('Modifier','Edit'):tr('+ Collection','+ Collection')}</button>${['posters','books'].map((k,i)=>`<button class="btn ${libraryLayout===k?'primary':''}" data-action="layout" data-layout="${k}">${i?tr('Étagères','Shelves'):tr('Affiches','Posters')}</button>`).join('')}${window.shelf40?.tools()||''}${btn31('batch',batch31?tr('Terminer','Done'):tr('Sélection','Select'))}${go31('care',tr('Entretien','Maintenance'))}${go31('vault',tr('Coffre','Vault'))}</div>${batch31?'<div class="row3">'+btn31('all',tr('Tout sélectionner','Select all'))+btn31('folder',tr('Dossier','Folder'))+btn31('tags',tr('Ajouter un tag','Add tag'))+btn31('pins',tr('Épingler','Pin'))+btn31('undo',tr('Annuler la modification','Undo'))+'<strong id="count31">'+selected31.size+'</strong></div>':''}`
}
function covers31(items){
 return `<div class="covers31 ${libraryLayout==='books'?'books31':''}">${items.map(m=>`<button class="cover31" data-cmd="${batch31?'select':'local'}" data-id="${m.id}" aria-pressed="${selected31.has(m.id)}">${art(m,'jacket31')}<strong>${esc(m.title)}</strong>${librarySort==='language'?languageBadge4513(m):`<small>${esc(m.status)} · ${formatTime(m.play_seconds)}</small>`}</button>`).join('')}</div>`
}
function tonight31(){
 const options={'':tr('Peu importe','Anything'),Romance:tr('Une romance','Romance'),'Comédie':tr('Rire un peu','Make me laugh'),Drame:tr('Une histoire émouvante','Emotional'),Horreur:tr('Frissonner','Horror'),'Mystère':tr('Un mystère','A mystery'),'Vie quotidienne':tr('Une lecture douce','Cozy reads')};
 content.innerHTML=`<section class="paper31"><h2>${tr('Quelle histoire pour ce soir ?','What are you in the mood for?')}</h2><div class="row3">${field31('mood31',tr('Ambiance','Mood'),options)}${field31('minutes31',tr('Durée estimée','Estimated length'),{'':tr('Sans limite','Unlimited'),'60':'≤ 1 h','120':'≤ 2 h','240':'≤ 4 h','480':'≤ 8 h'})}${field31('who31',tr('Personnage','Character'),{'':tr('Tout le club','Everyone'),Monika:'Monika',Natsuki:'Natsuki',Sayori:'Sayori',Yuri:'Yuri'})}${field31('scope31',tr('Focus','Focus'),scopeChoices31())}${field31('pool31',tr('Parmi','From'),{all:tr('À découvrir','Discover'),wish:tr('Mes souhaits','Wishlist'),local:tr('Ma bibliothèque','Library'),todo:tr('À finir','Unfinished')})}</div><div class="row3">${btn31('suggest',tr('Voir les suggestions','Get picks'),'','primary')}${btn31('spin',tr('Lancer la roulette','Spin the wheel'))}</div></section><div id="results31"></div>`;
 suggest31(false)
}
function suggest31(spin){
 const source=$('#pool31').value,g=$('#mood31').value,t=Number($('#minutes31').value),c=$('#who31').value;
 const options=(['local','todo'].includes(source)?state.mods:state.catalog).filter(m=>{
 const x=m.metadata||m;
 return (source==='all'?eligible31(m):source==='wish'?mark(m).wish:source==='todo'?m.status!=='Terminé':true)&&(!g||x.genres?.includes(g))&&focused31(m,c,'',$('#scope31').value)&&(!t||m.estimate?.minutes<=t)
 }).sort((a,b)=>rank3(b)-rank3(a));
 const out=$('#results31');clearInterval(spinning31);
 if(!options.length){out.innerHTML='<p>'+tr('Aucun résultat avec ces critères. Essaie une durée plus longue.','No matches. Try a longer duration.')+'</p>';return}
 const show=rows=>{out.innerHTML=heading3(tr('Ma sélection','My picks'))+'<div class="shelf3 all3">'+rows.map(m=>getMod(m.id)?local31(m):tile(m)).join('')+'</div>'};
 if(!spin){const arts=new Set();show(options.filter(x=>{const key=x.sheet_image||x.catalog_image||x.id;if(arts.has(key))return false;arts.add(key);return true}).slice(0,4));return}
 const win=options[Math.floor(Math.random()*options.length)];
 if(!motion31()){show([win]);return}
 out.innerHTML='<div class="wheel31"><strong></strong></div>';let i=0;
 spinning31=setInterval(()=>{if(!out.isConnected||i>=16){clearInterval(spinning31);show([win]);return}out.querySelector('strong').textContent=options[Math.floor(Math.random()*options.length)].title;i++},80)
}
function cinema31(){
 if(window.folio41)return folio41.cinema();
 const rows=state.mods.length?state.mods:state.catalog.filter(eligible31).slice(0,24);
 content.innerHTML=`<div class="row3">${btn31('full',tr('Plein écran','Fullscreen'))}${btn31('leave',tr('Quitter le cinéma','Leave cinema'))}<small>← ↑ ↓ → · Enter · Esc</small></div>`+covers31(rows).replaceAll('data-cmd="local"','data-cmd="movie"');
 content.querySelector('.cover31')?.focus()
}
function steer31(k){
 if(view!=='cinema'||dialog.open)return;
 const a=[...content.querySelectorAll('.cover31')],i=a.indexOf(document.activeElement);
 if(k==='Escape'){$('[data-cmd=leave]').click();return}
 if(!a.length)return;
 if(k==='Enter'){document.activeElement?.click();return}
 const cols=a.filter(b=>b.offsetTop===a[0].offsetTop).length,n={ArrowUp:-cols,ArrowDown:cols,ArrowLeft:-1,ArrowRight:1}[k];
 if(n)a[Math.max(0,Math.min(a.length-1,i+n))].focus()
}
function gamepad31(){
 if(view!=='cinema'||gamepad31.active)return;
 gamepad31.active=true;let held='';
 function tick(){
   if(view!=='cinema'){gamepad31.active=false;return}
   if(window.dokiInGame40||document.hidden||!document.hasFocus()||busy){held='';setTimeout(tick,400);return}
   const pads=Array.from(navigator.getGamepads?.()||[]).filter(Boolean);
   const p=pads.find(g=>g.buttons.some(b=>b.pressed)||g.axes.slice(0,2).some(x=>Math.abs(x)>.6));
   if(!p)held='';
   if(p){
     const key=Object.entries({0:'Enter',1:'Escape',9:'Full',12:'ArrowUp',13:'ArrowDown',14:'ArrowLeft',15:'ArrowRight'}).find(([i])=>p.buttons[i]?.pressed)?.[1]||(Math.abs(p.axes[0])>.6?p.axes[0]<0?'ArrowLeft':'ArrowRight':Math.abs(p.axes[1])>.6?p.axes[1]<0?'ArrowUp':'ArrowDown':'');
     if(key&&key!==held){if(key==='Full'&&!dialog.open)$('[data-cmd=full]')?.click();else if(dialog.open){if(key==='Escape')dialog.querySelector('[data-action=close-dialog]')?.click();else if(key==='Enter')document.activeElement?.click();else{let a=[...dialog.querySelectorAll('button:not([disabled])')].filter(el=>el.offsetWidth);a[(a.indexOf(document.activeElement)+(key==='ArrowLeft'||key==='ArrowUp'?-1:1)+a.length)%a.length]?.focus()}}else steer31(key)}
     held=key
   }requestAnimationFrame(tick)
 }tick()
}
function setup31(){
 document.addEventListener('click',e=>{
  if(e.target.closest('#welcome33 [data-do=tour],#welcome33 [data-do=skip]')){welcomeOpen33=false;welcomeStep33=0}
 },true);
 Object.assign(paths3,{photos:'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',more:'M5 11v2m7-2v2m7-2v2',profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21q0-7 8-7t8 7',cinema:'M3 5h18v14H3zM10 9l5 3-5 3z',dice:'M3 3h18v18H3zM7 6v2m10 8v2m-5-7v2M7 16v2M17 6v2'});
 document.addEventListener('keydown',e=>{
   if(e.target.matches('input,textarea,select,[contenteditable=true]'))return;
   if(e.key==='Enter'&&e.target.id==='sidebar-profile')navigate('profile');
   if(e.ctrlKey&&e.key==='z'&&!e.target.closest('input,textarea,[contenteditable]')&&view==='library'&&!dialog.open){e.preventDefault();run31('undo').catch(e=>toast(e.message,true))}
   if(view==='cinema'&&!dialog.open&&['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Escape'].includes(e.key)){e.preventDefault();steer31(e.key)}
 });
 document.addEventListener('click',e=>{
 const b=e.target.closest('[data-cmd]');if(!b||b.disabled)return;e.preventDefault();const k=b.dataset.cmd;
 b.disabled=true;run31(k,b.dataset.id,b).catch(e=>toast(e.message,true)).finally(()=>{b.disabled=false})
 });
 document.addEventListener('change',e=>{
 if(e.target.id==='smart31'){libraryGroup31=e.target.value;$('#manage319').textContent=libraryGroup31.startsWith('smart:')?tr('Modifier','Edit'):tr('+ Collection','+ Collection');paintLibrary()}
 });
 document.addEventListener('contextmenu',e=>{
  if(dialog.open)return;
  const x=e.target.closest('.tile3,.cover31,.library-row,.mod-card');if(!x)return;
  const id=x.dataset.id||x.dataset.card31||x.querySelector('[data-id]')?.dataset.id,m=card31(id);
  if(!m)return;e.preventDefault();if(window.desktop36)return desktop36.menu(e,m,x);pop3(m.title,getMod(id)?btn31('local',tr('Ouvrir','Open'),id)+localActions31(m):btn31('info',tr('Ouvrir','Open'),id)+details3(m))
 });
 document.addEventListener('click',e=>{if(e.target.closest('[data-view=profile]')){profileTab31='profile';profileMod31=''}},true);
 setupLook31()
}
async function remember31(key,v){
 history31.push([key,prefs31()[key]??null]);if(history31.length>12)history31.shift();await save31(key,v)
}
async function run31(k,id='',b){
 if(k==='welcome33')return welcomeAction33(id);
 const m=card31(id),p=prefs31();
 if(k==='pane'){dialog.querySelectorAll('[data-pane]').forEach(x=>x.hidden=x.dataset.pane!==id);dialog.querySelectorAll('[data-cmd=pane]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.id===id)));return}
 if(k==='more'){
 pop3(tr('Outils','Tools'),'<div class="links31">'+['timeline','cinema','care'].map((x,i)=>btn31('go',esc(tr(names[x],['Session journal','Cinema','Maintenance'][i])),x)).join('')+(window.design45?.enabled()?window.design45.extra():'')+'</div>');return
 }
 if(k==='go'||k==='manage'){if(editDirty&&!confirm(tr('Quitter sans enregistrer ?','Discard changes?')))return;closeDlg();navigate(k==='go'?id:'care');return}
 if(['local','info','linked','movie'].includes(k)){
   if(k==='linked'&&editDirty&&!confirm(tr('Quitter sans enregistrer ?','Discard changes?')))return;
   if(dialog.open)closeDlg();
   if(getMod(id)){if(k==='movie'){pop3(m.title,playButton(m)+btn31('local',tr('Détails','Details'),m.id));dialog.querySelector('.play-btn')?.focus()}else editMod(id)}else showCatalogInfo(m);return
 }
 if(k==='lastSave'){
 const data=await request('/api/last-save',{id});if(!b.isConnected)return;
 b.outerHTML=data.name?'<details class="fold31"><summary>'+esc(data.name)+' · '+esc(new Date(data.time*1000).toLocaleString())+'</summary>'+(data.image?'<img class="preview31" src="'+esc(data.image)+'" alt="Ren’Py">':'')+'</details>':'<span>'+tr('Pas de sauvegarde locale détectée.','No local save found.')+'</span>';return
 }
 if(k==='resume'){await launch(id,native314());return}
 if(k==='suggest'||k==='spin'||k==='random'){if(k==='random')navigate('tonight');suggest31(k!=='suggest');return}
 if(k==='full'){if(window.dokiCinema41)await request('/api/version?window41=cinema');else await document.documentElement.requestFullscreen();return}
 if(k==='leave'){if(document.fullscreenElement)await document.exitFullscreen();navigate('home');return}
 if(k==='routes'||k==='notebook'){
 if(editDirty&&!confirm(tr('Quitter sans enregistrer ?','Discard changes?')))return;
 closeDlg();profileTab31=k;profileMod31=id;navigate('profile');return
 }
 if(k==='facet'){filter3[id]=!filter3[id];catalogPage=0;discover();$('.filters3').open=true;return}
 if(k==='saveFilter'){
 let name=prompt(tr('Nom de la recherche','Name this search'));if(!name?.trim())return;
 await save31('queries',[{name:name.slice(0,60),filter3,catalogSearch,catalogCharacter,catalogGenre,catalogStatus,catalogHideInstalled,catalogSort},...(p.queries||[])].slice(0,30));toast('✓');return
 }
 if(k==='searches'||k==='forget'){
 if(k==='forget')await save31('queries',p.queries.filter((x,i)=>String(i)!==id));
 pop3(tr('Mes recherches','Saved searches'),(p.queries||[]).map((x,i)=>'<div class="row3">'+btn31('query',esc(x.name),i)+btn31('forget',tr('Retirer','Remove'),i)+'</div>').join('')||tr('Utilise les filtres avancés pour mémoriser une recherche.','Save a search using advanced filters.'));return
 }
 if(k==='query'){let q=p.queries[id];filter3={...q.filter3};catalogSearch=q.catalogSearch;catalogCharacter=q.catalogCharacter;catalogGenre=q.catalogGenre;catalogHideInstalled=q.catalogHideInstalled;catalogStatus=q.catalogStatus;catalogSort=q.catalogSort;catalogPage=0;closeDlg();discover();return}
 if(k==='author'){reset31();filter3.author=m.author;catalogHideInstalled=false;closeDlg();discoverTab='catalog';navigate('discover');return}
 if(['known','avoidOne','follow','pin'].includes(k)){
 const key={known:'known',avoidOne:'avoid',follow:'authors',pin:'pins'}[k],v=k==='follow'?m.author:id,a=p[key]||[];
 if(!v)return;await remember31(key,a.includes(v)?a.filter(x=>x!==v):[...a,v]);syncEdition();b.textContent=(a.includes(v)?'':'✓ ')+b.textContent.replace(/^✓ /,'');if(['home','library'].includes(view))render();return
 }
 if(k==='avoid'){
 pop3(tr('Personnaliser les suggestions','Customize recommendations'),'<h3>'+tr('Genres à exclure','Exclude genres')+'</h3><div class="row3">'+[...new Set(state.catalog.flatMap(x=>x.genres))].map(x=>`<label><input type="checkbox" class="exclude31" value="${esc(x)}" ${p.exclude?.includes(x)?'checked':''}>${esc(x)}</label>`).join('')+'</div>'+btn31('exclusions',tr('Enregistrer','Save'),'','primary')+' '+btn31('clearAvoid',tr('Réintégrer les titres masqués','Restore hidden titles')));return
 }
 if(k==='exclusions'||k==='clearAvoid'){if(k==='exclusions')await save31('exclude',[...document.querySelectorAll('.exclude31:checked')].map(x=>x.value));else{await save31('avoid',[]);await save31('known',[])}closeDlg();syncEdition();render();return}
 if(k==='batch'){batch31=!batch31;selected31.clear();library();return}
 if(k==='all'){selected31=new Set(libraryItems().map(m=>m.id));library();return}
 if(k==='select'){if(selected31.has(id))selected31.delete(id);else selected31.add(id);b.setAttribute('aria-pressed',String(selected31.has(id)));$('#count31').textContent=selected31.size;return}
 if(k==='undo'){const item=history31.pop();if(item){if(item[0]==='batchTags')await batchTags31(item[1]);else await save31(...item);render();toast('✓')}return}
 if(['folder','tags','pins'].includes(k)){
 if(!selected31.size)throw Error(tr('Sélectionne des mods.','Select mods first.'));
 if(k==='pins')await remember31('pins',[...new Set([...(p.pins||[]),...selected31])]);
 else{
 const v=prompt(k==='tags'?'Tag':tr('Dossier / sous-dossier. Vide pour retirer.','Folder / subfolder. Leave blank to remove.'));if(v===null)return;
 if(k==='folder'){
 const folders={...p.folders};for(const mid of selected31){if(v.trim())folders[mid]=v.split('/').map(x=>x.trim()).filter(Boolean).join('/').slice(0,100);else delete folders[mid]}await remember31('folders',folders)
 }else if(v.trim()){
 let old={},next={};for(const mid of selected31){let m=getMod(mid),key=m.linked_id||mid;old[key]=mark(m).tags||'';next[key]=[...new Set([...old[key].split(',').map(x=>x.trim()),v.trim()])].filter(Boolean).join(', ')}
 await batchTags31(next);history31.push(['batchTags',old])
 }
 }
 library();toast('✓');return
 }
 if(await lookAction31(k,id,b))return;
 await circleAction31(k,id,b)
}
async function batchTags31(values){
 state.journal3=await request('/api/journal',{key:'batchTags',value:values});syncEdition()
}

