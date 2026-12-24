'use strict';
let journal3={}, filter3={}, scores3=new Map(), first3=true, update3, tab3='wish';
const english=()=>journal3.lang!=='fr',tr=(a,b)=>english()?b:a, mark=m=>marks31(m);
const paths3={
home:'M3 10 12 3l9 7v11h-7v-7h-4v7H3Z',discover:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-3 6-5 2 3-6Z',library:'M4 4v16M9 4v16m5-15 5 15',saved:'M6 3h12v18l-6-4-6 4Z',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2',tier:'M3 4h18v4H3zm0 7h13v4H3zm0 7h8v3H3z',activity:'M2 12h5l3-9 4 18 3-9h5',studio:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',vault:'M3 5h18v5H3zm2 5v10h14V10m-9 4h4',settings:'M4 7h5m4 0h7M4 17h10m4 0h2M9 4h4v6H9zm5 10h4v6h-4z',quit:'M12 2v10M6 5a9 9 0 1 0 12 0',bell:'M4 17h16l-2-4V9a6 6 0 1 0-12 0v4zM10 20q2 3 4 0',fav:'M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5Z',search:'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0m-2 5 6 6',next:'M4 12h16m-6-6 6 6-6 6',wish:'M6 3h12v18l-6-4-6 4Z'};
function ic(k){return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths3[k]+'"/></svg>'}
function setupEdition(){
 setup31();
 document.querySelectorAll('.brand-mark').forEach(x=>x.outerHTML='<img src="/logo.svg" width="38" alt="">');
 $('.clean-nav').innerHTML=['home','discover','library','saved','tier','activity','studio','vault'].map((k,i)=>(i===5?'<hr>':'')+'<button class="nav '+(i?'':'active')+'" data-view="'+k+'" title="'+names[k]+'" '+(i?'':'aria-current="page"')+'>'+ic(k)+'<span>'+names[k]+'</span></button>').join('');
 $('[data-view=settings] .nav-ico').outerHTML=ic('settings');
 $('#tools').insertAdjacentHTML('afterbegin','<button class="btn" id="quick" data-do="search">'+ic('search')+'<span>Rechercher</span><kbd>Ctrl K</kbd></button><button id="bell" class="btn" data-do="news" aria-label="Notifications">'+ic('bell')+'</button>');
 document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key.toLowerCase()==='k'&&!dialog.open){e.preventDefault();$('#quick').click()}});
 document.addEventListener('click',e=>{if(journal3.offline&&e.target.closest('a[href^="http"]')){e.preventDefault();toast('Mode hors ligne / Offline');return}
 let b=e.target.closest('[data-do]');if(!b||b.disabled)return;e.preventDefault();b.disabled=true;handle3(b).catch(err=>toast(err.message,true)).finally(()=>b.disabled=false)});
 function updateFilter(e){let k=e.target.dataset.f3;if(k&&filter3[k]!==e.target.value&&$('#catalog-results')){filter3[k]=e.target.value;catalogPage=0;$('#catalog-results').innerHTML=catalogResults()}}
 document.addEventListener('change',updateFilter);
 document.addEventListener('change',async ev=>{
   const el=ev.target;if(el.id!=='lang'||!['en','fr'].includes(el.value))return;
   el.disabled=true;
   try{await patch3('lang',el.value);location.reload()}
   catch(err){el.value=english()?'en':'fr';el.disabled=false;toast(err.message,true)}
 });
 document.addEventListener('input',e=>{if(e.target.matches('input[data-f3]'))updateFilter(e)});
}
function syncEdition(){
 journal3=state.journal3||{};document.documentElement.lang=english()?'en':'fr';
 $('#bell').classList.toggle('dot3',!!journal3.news?.length||!!update3?.available);
 $('#quick span').textContent=journal3.offline?tr('Hors ligne','Offline'):tr('Rechercher','Search');
 sync31();window.badge318?.();
 scorePass464();
 if(first3){first3=false;setTimeout(background3,1300)}
}
let scoresTimer464=0;
function scorePass464(){
 clearTimeout(scoresTimer464);scoresTimer464=0;
 const liked=state.catalog.filter(m=>mark(m).fav||mark(m).wish);
 scores3=new Map(state.catalog.map(m=>[m.id,(m.prediction?.score||0)+liked.reduce((n,x)=>n+(mark(x).fav?2:1)*((x.genres||[]).some(g=>(m.genres||[]).includes(g))+.6*(x.characters||[]).some(c=>(m.characters||[]).includes(c))),0)/Math.max(1,liked.length)*2]));
 refine31();
}
function rank3(m){if(scoresTimer464)scorePass464();return scores3.get(m.id)||0}
let journalWrites464=Promise.resolve();
const pendingMarks464=new Map();
function patch3(key,value,id){
 const op=journalWrites464.then(async()=>{
   const result=await request('/api/journal',{key,value,id,compact:true});
   revision31++;
   if(!result.changed){state.journal3=result;syncEdition();return}
   journal3.marks??={};
   Object.assign(journal3.marks,result.changed);
   syncMarks464();
   if(key==='fav'||key==='wish'){
     clearTimeout(scoresTimer464);
     scoresTimer464=setTimeout(scorePass464,160);
   }
 });
 journalWrites464=op.catch(()=>{});return op
}
function showMark464(m,key,value){
 const ids=new Set([m.linked_id||m.id]);
 for(const x of state.mods)if(ids.has(x.linked_id))ids.add(x.id);
 for(const b of document.querySelectorAll('.mark3[data-do="'+key+'"]')){
   if(ids.has(b.dataset.id))b.setAttribute('aria-pressed',String(value))
 }
}
let checkingRelease12=false;
async function autoRelease12(){
 if(checkingRelease12||journal3.offline||journal3.installUpdates===false )return;
 checkingRelease12=true;
 try{
  const result=await request('/api/update-auto',{});
  if(result.ready)toast('DokiShelf '+result.ready+tr(' · Installation à la fermeture',' · Installs on exit'));
 }catch{toast(tr('Mise à jour reportée. Vérification impossible.','Update deferred. Verification failed.'),true)}
 finally{checkingRelease12=false}
}
setInterval(autoRelease12,6*60*60*1000);
async function background3(){
 if(journal3.offline)return;
 if(journal3.installUpdates!==false)void autoRelease12();
 else try{
  update3=await request('/api/update-check',{});
  if(update3.available&&!journal3.offline){
   syncEdition();
   toast('DokiShelf '+update3.version+tr(' est disponible. Ouvre la cloche pour mettre à jour.',' is available. Open notifications to update.'));
  }
 }catch{}
 if(journal3.sync)try{await syncSheet3()}catch(e){toast(e.message,true)}

 if(journal3.auto)for(const m of state.catalog.filter(m=>m.download&&(mark(m).wish||mark(m).fav)&&Date.now()/1000-(mark(m).checked||0)>86400).slice(0,5)){
 if(journal3.offline||!journal3.auto)return;try{await check3(m)}catch{}}
}
async function check3(m){let r=await request('/api/link-check',{id:m.id});if(r.status!=='busy')await patch3('check',r.status,m.id);return r.status}
function needsReview462(m){
 const a=mark(m);
 return !!m.review_404&&(!a.checked||a.checked<=m.review_404||a.check!=='reachable')
}
function unavailable(m){return needsReview462(m)||m.pc_unavailable||m.status==="Unavailable"||!m.download&&!m.page||['missing','unavailable'].includes(mark(m).check)}
function button3(k,label,id='',cls=''){return '<button class="btn '+cls+'" data-do="'+k+'" data-id="'+esc(id)+'">'+label+'</button>'}
function toggle3(m,k,full=false){const label={fav:tr('Favori','Favorite'),wish:tr('Souhait','Wishlist'),compare:tr('Comparer','Compare')}[k];return '<button class="btn mark3" data-id="'+esc(m.id)+'" data-do="'+k+'" title="'+label+'" aria-label="'+label+' · '+esc(m.title)+'" aria-pressed="'+!!mark(m)[k]+'">'+(k==='compare'?ic('tier'):ic(k))+(full?label:'')+'</button>'}
function tile(m){
 const a=mark(m),u=unavailable(m);
 const label=quickSource353(m)?tr('Télécharger','Download'):tr('Voir les sources','View sources');
 const quick='<div class="corner352"><button type="button" class="btn get352" data-action="catalog-download" data-id="'+esc(m.id)+'" title="'+label+'" aria-label="'+label+' · '+esc(m.title)+'"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></button></div>';
 return '<article class="tile3" data-card31="'+esc(m.id)+'"><button class="open3" data-action="catalog-info" data-id="'+esc(m.id)+'" title="'+esc(m.title)+'">'+catalogArtwork(m,'paper3')+'<strong>'+esc(m.title)+'</strong>'+(view==='discover'||view==='downloads'?'<span class="facts31"><span>'+esc(releaseNames[m.status||'__unknown']||m.status)+'</span> · '+esc(m.sheet_info?.focus||m.characters?.join(' / ')||'—')+'</span>':'')+(view==='discover'&&catalogSort==='language'?languageBadge4513(m):'<small>'+esc(u?tr('Disponibilité à vérifier','Check availability'):m.genres.slice(0,2).join(' · ')||m.author||'—')+'</small>')+'</button>'+toggle3(m,'wish')+quick+'</article>'
}
function heading3(title,link=''){return '<div class="line3"><h2>'+esc(title)+'</h2>'+link+'</div>'}
function shelf3(rows){return '<div class="shelf3">'+rows.map(tile).join('')+'</div>'}
function editionView(){
 window.shelf40?.beforeView();
 $('#import-button').hidden=view!=='library';
 if(extension31())return true;else if(view==='home')home31();else if(view==='vault')window.renderVault();else if(view==='saved')saved3();else return false;return true
}
function select3(k,title,opts,current,filter=false){
 const entries=Object.entries(opts).sort(([a],[b])=>Number(!b)-Number(!a)||(k==='year'?Number(b)-Number(a):0));
 return '<label>'+title+'<select '+(filter?'data-f3':'id')+'="'+k+'">'+entries.map(([v,t])=>'<option value="'+esc(v)+'" '+((current??'')===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'
}
const detected4513=new Map();
function languageInfo4513(m){
 const row=byCat31.get(m.linked_id||m.metadata?.catalog_id)||m;
 const manual=mark(m).language||mark(row).language;
 const explicit=manual||m.language||row.language||m.metadata?.language||(/\benglish (version|translation)\b/i.test(row.title)?'en':/\b(french (version|translation)|version française|traduction française)\b/i.test(row.title)?'fr':'');
 const hint=m.analysis?.summary?.language_hint||detected4513.get(row.id);
 const code=explicit||hint||'';
 const codes=[...new Set([code,...(manual?[]:row.other_languages||[])].filter(Boolean))];
 return {code,codes,estimated:!!hint&&!explicit}
}
function lang3(m){return languageInfo4513(m).code}
function matchesLanguage4513(m,language){
 if(!language)return true;
 const info=languageInfo4513(m);
 return language==='unknown'?!info.code:info.codes.includes(language)
}
function languageLabel4513(m){
 const info=languageInfo4513(m),names=langs3();
 return info.codes.length?info.codes.map(k=>names[k]||k).join(' / ')+(info.estimated?' ≈':''):tr('Langue inconnue','Unknown language')
}
function sortLanguages4513(items){
 const names=langs3(),collator=new Intl.Collator(english()?'en':'fr',{sensitivity:'base',numeric:true});
 const codes=new Map(items.map(m=>[m,lang3(m)]));
 const weight=k=>!k?2:k==='other'?1:0;
 return items.sort((a,b)=>{
   const x=codes.get(a),y=codes.get(b);
   return weight(x)-weight(y)||collator.compare(names[x]||x,names[y]||y)||collator.compare(a.title,b.title)
 })
}
function libraryLanguages4513(){
 const used=new Set(state.mods.flatMap(m=>languageInfo4513(m).codes));
 const names=langs3();
 const choices=Object.keys(names).filter(k=>used.has(k)).sort((a,b)=>names[a].localeCompare(names[b]));
 if(state.mods.some(m=>!lang3(m)))choices.push('unknown');
 const values=Object.fromEntries(choices.map(k=>['language:'+k,names[k]||tr('Langue inconnue','Unknown language')]));
 return '<optgroup label="'+tr('Langues','Languages')+'">'+options31(values,libraryGroup31)+'</optgroup>'
}
function languageBadge4513(m){
 const info=languageInfo4513(m),name=languageLabel4513(m);
 const label=info.estimated?name+' · '+tr('Langue estimée à partir des dialogues','Language estimated from dialogue'):name;
 const brief=info.codes.map(k=>k==='other'?'…':k.toUpperCase()).join('/')||'—';
 const shown=view==='library'&&libraryLayout!=='list'?brief+(info.estimated?' ≈':''):name;
 return '<small class="lang4513" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+esc(shown)+'</small>'
}


const langs3=()=>({fr:'Français',en:'English',es:'Español',ja:'日本語',zh:'中文',ru:'Русский',pt:'Português',ko:'한국어',tr:'Türkçe',pl:'Polski',id:'Bahasa Indonesia',vi:'Tiếng Việt',mn:'Монгол',th:'ไทย',de:'Deutsch',it:'Italiano',other:tr('Autre','Other')});
function filters3(){
 let any=tr('Tous','All');
 return '<details class="filters3" '+(Object.values(filter3).some(Boolean)?'open':'')+'><summary>'+tr('Filtres avancés','Advanced filters')+'</summary><div class="row3">'+select3('duration',tr('Durée','Length'),{'':any,'Very Short':'< 1 h',Short:'1–2 h',Medium:'2–4 h',Long:'4–8 h','Very Long':'8 h +',unknown:'?'},filter3.duration,true)+select3('language',tr('Langue indiquée','Assigned language'),{'':any,...langs3(),unknown:'?'},filter3.language,true)+select3('available',tr('Disponibilité','Availability'),{'':any,instant:tr('En un clic','One click'),yes:tr('Source PC','PC source'),no:tr('À vérifier','Check needed')},filter3.available,true)+'<label>'+tr('Contenu mentionné','Content mentioned')+'<input data-f3="content" value="'+esc(filter3.content)+'" placeholder="horror, …"></label>'+button3('reset',tr('Effacer','Reset'))+'</div>'+moreFilters31()+'</details>'
}
function matches3(m){
 let f=filter3,d=m.sheet_info||{};return (!f.duration||(m.length||'unknown')===f.duration)&&matchesLanguage4513(m,f.language)&&(!f.available||(f.available==='instant'?quickSource353(m)&&!unavailable(m):!!unavailable(m)===(f.available==='no')))&&(!f.content||norm31([mark(m).content,d.notes,d.description,...m.genres].join(' ')).includes(norm31(f.content)))
}
function details3(m){
 let a=mark(m),hist=journal3.history?.[m.id]||[];
 return '<section class="details3"><div class="row3">'+['fav','wish','compare'].map(k=>toggle3(m,k,true)).join('')+'</div><details><summary>'+tr('Mes tags et ma langue','My tags and language')+'</summary><div class="row3">'+select3('language',tr('Langue','Language'),{'':'?',...langs3()},lang3(m))+['tags','content'].map((k,i)=>'<label>'+['Tags',tr('Contenu','Content')][i]+'<input maxlength="300" id="'+k+'3" type="'+(i===2?'date':'text')+'" value="'+esc(a[k])+'"></label>').join('')+button3('annotate',tr('Enregistrer','Save'),m.id)+'</div></details><details><summary>'+tr('Historique observé','Observed history')+' ('+hist.length+')</summary>'+hist.slice().reverse().map(x=>'<p>'+new Date(x.at*1000).toLocaleDateString()+' · '+esc(x.value.filter(Boolean).join(' · ')||'—')+'</p>').join('')+'</details><div class="row3">'+button3('check',tr('Vérifier le lien','Check link'),m.id)+'<span id="check3">'+esc(status3(a.check))+(a.checked?' · '+new Date(a.checked*1000).toLocaleDateString():'')+'</span></div></section>'
}
function status3(k){return ({reachable:tr('Réponse reçue','Responded'),unavailable:tr('Indisponible','Unavailable'),missing:tr('Lien absent','Missing link'),unknown:tr('Indéterminé','Unknown'),busy:tr('Occupé','Busy')})[k]||''}

function libraryTabs452(current){
 const groups={library:tr('Mes mods','My mods'),fav:tr('Favoris','Favorites'),wish:tr('Souhaits','Wishlist'),compare:tr('Comparer','Compare'),tags:'Tags',missing:tr('À vérifier','Check availability')};
 return '<div class="page-tabs tabs452">'+Object.entries(groups).map(([k,label])=>`<button type="button" class="page-tab ${k===current?'active':''}" aria-pressed="${k===current}" ${k==='library'?'data-view="library"':'data-do="tab3" data-id="'+k+'"'}>${k==='fav'?ic('fav'):''}${label}</button>`).join('')+'</div>'
}
function saved3(){
 const rows=[...state.catalog,...state.mods.filter(m=>!m.linked_id)].filter(m=>tab3==='missing'?state.catalog.includes(m)&&unavailable(m):mark(m)[tab3]);
 let result=rows.map(m=>state.mods.includes(m)?'<button class="btn" data-do="edit3" data-id="'+esc(m.id)+'">'+esc(m.title)+'</button>':tile(m)).join('');
 if(tab3==='compare')result=window.compare318(rows);
 if(tab3==='fav'){
   const installed=state.mods.filter(m=>mark(m).fav&&!window.reading43?.hidden(m));
   const other=state.catalog.filter(m=>mark(m).fav&&!mods31(m.id).length);
   result=(installed.length?'<div id="mod-results"><div class="mod-grid">'+installed.map(card).join('')+'</div></div>':'')+(other.length?heading3(tr('Du catalogue','From the catalog'))+'<div class="shelf3 all3">'+other.map(m=>tile(m).replace(toggle3(m,'wish'),toggle3(m,'fav'))).join('')+'</div>':'');
   content.innerHTML=libraryTabs452(tab3)+(result||'<div class="empty452">'+ic('fav')+'<h2>'+tr('Aucun favori','No favorites')+'</h2><p>'+tr('Clique sur le cœur d’un mod pour le retrouver ici.','Click the heart on a mod to see it here.')+'</p></div>');return
 }
 content.innerHTML=libraryTabs452(tab3)+(result?(tab3==='compare'?result:'<div class="shelf3 all3">'+result+'</div>'):'<p>'+tr('Ouvre une fiche pour ajouter des mods à cette liste.','Open a mod to add it to this list.')+'</p><button class="btn" data-view="discover">'+tr('Découvrir','Discover')+'</button>')
}

function preferences3(){
 return '<section class="settings-card wide prefs3"><h2>' +tr('Préférences et synchronisation','Preferences and sync')+'</h2><div class="row3">'+button3('lang',english()?'Français':'English')+button3('tour',tr('Visite guidée','Tour'))+button3('share',tr('Exporter le bilan','Export summary'))+button3('personal',tr('Exporter mes listes','Export lists'))+button3('load3',tr('Importer mes listes','Import lists'))+'</div>'+['offline','auto','sync'].map((k,i)=>'<p>'+button3(k,(journal3[k]?'✓ ':'○ ')+[tr('Hors ligne','Offline'),tr('Vérifier mes liens au démarrage','Check saved links on startup'),tr('Synchroniser le tableau au démarrage','Sync spreadsheet on startup')][i], '',journal3[k]?'primary':'')+'</p>').join('')+'<p>'+tr('Les vérifications contactent les hébergeurs de cinq favoris ou souhaits au maximum par démarrage.','Checks contact the hosts of up to five favorites or wishes at startup.')+'</p><div class="row3">'+button3('sheet',tr('Actualiser le catalogue','Sync catalog'))+button3('update',tr('Vérifier DokiShelf','Check DokiShelf'))+'</div><p>DokiShelf · '+esc(state.version)+' · '+tr('Projet de fans indépendant, sans affiliation avec Team Salvato.','Independent fan project, unaffiliated with Team Salvato.')+'</p></section><br>'
}
function pop3(title,body){showDlg('<div class="dialog-inner"><div class="dialog-header"><h2>'+esc(title)+'</h2><button class="dialog-x" data-action="close-dialog" aria-label="'+tr('Fermer','Close')+'">×</button></div>'+body+'</div>')}
async function syncSheet3(){
 const result=await request('/api/sync-sheet',{});await refresh(true);toast(result.added+tr(' ajouts · ',' added · ')+result.updated+tr(' modifications',' updated'))
}
async function handle3(b){
 let k=b.dataset.do,id=b.dataset.id,m=state.catalog.find(x=>x.id===id)||getMod(id);
 if(k==='search'){navigate('discover');switchTab('discover','catalog');$('#catalog-search').focus()}
 
 if(k==='resume')await launch(id);
 if(k==='edit3')editMod(id);
 if(k==='tab3'){tab3=id;if(view==='saved')saved3();else navigate('saved')}
 if(k==='reset'){reset31();discover();window.shelf40?.persist(true)}
 if(k==='check'){$('#check3').textContent='…';let r=await check3(m);if($('#check3'))$('#check3').textContent=status3(r)}
 if(k==='annotate'){let values=Object.fromEntries(['tags','content','language'].map(x=>[x,$('#'+x+(x==='language'?'':'3')).value]));for(let [x,v] of Object.entries(values))await patch3(x,v,id);b.textContent=tr('Enregistré ✓','Saved ✓');render()}
 if(['fav','wish','compare'].includes(k)){
 const next=b.getAttribute('aria-pressed')!=='true';
 const group=m.linked_id||m.id,slot=group+':'+k;
 const change={group,key:k,value:next};
 pendingMarks464.set(slot,change);syncMarks464();
 showMark464(m,k,next);window.design45?.mark(b);
 try{await patch3(k,next,id)}
 finally{
   if(pendingMarks464.get(slot)===change){
     pendingMarks464.delete(slot);syncMarks464();
     showMark464(m,k,!!mark(m)[k]);
     if(view==='saved'&&(tab3===k||tab3==='compare'))saved3();
     else if(view==='library'&&(libraryGroup31==='fav'||libraryGroup31.startsWith('smart:')))paintLibrary();
     else if(view==='home'&&k==='wish')home31();
     if(k!=='compare'&&!scoresTimer464)scoresTimer464=setTimeout(scorePass464,160);
   }
 }
 }
 if(k==='installUpdates'){
  await patch3(k,journal3[k]===false);b.setAttribute('aria-pressed',String(!!journal3[k]));
  b.textContent=journal3[k]?tr('Activé','On'):tr('Désactivé','Off');
  if(journal3[k])void autoRelease12();
 }
 if(['offline','updates','auto','sync','skip'].includes(k)){await patch3(k==='skip'?'tour':k,k==='skip'||!journal3[k]);
 if(k==='skip'||view!=='settings')render();
 else{
  b.classList.toggle('primary',!!journal3[k]);
  b.textContent=(journal3[k]?'✓ ':'○ ')+b.textContent.replace(/^[✓○] /,'')
 }}
 if(k==='sheet'){toast(tr('Lecture du tableau…','Reading spreadsheet…'));await syncSheet3()}
 if(k==='update'){update3=await request('/api/update-check',{});syncEdition();if(update3.available)$('#bell').click();else toast(!update3.configured?tr('Aucun canal officiel configuré','No official channel configured'):tr('À jour','Up to date'))}
 if(k==='fetch3')updateDialog(await request('/api/update-fetch',{sha256:update3.sha256}));
 if(k==='personal')downloadBlob(new Blob([JSON.stringify({format:'DokiShelf lists 1',marks:journal3.marks||{}},null,2)],{type:'application/json'}),'DokiShelf-lists.json');
 if(k==='load3'){
 let input=document.createElement('input');input.type='file';input.accept='.json';input.onchange=async()=>{try{
 let file=input.files[0];if(!file||file.size>900000)throw Error('900 KB max');
 let data=JSON.parse(await file.text());if(data.format!=='DokiShelf lists 1')throw Error('Format');
 if(!confirm(tr('Compléter les fiches sans remplacer les champs existants ?','Fill in missing entries and keep local values?')))return;
 await request('/api/journal',{key:'merge',value:data.marks});await refresh(true);toast('OK')
 }catch(e){toast(e.message,true)}};input.click()
 }
 if(k==='share'){
 let report={DokiShelf:state.version,mods:state.mods.length,completed:state.mods.filter(m=>m.status==='Terminé').length,years:state.studio?.years,days:state.studio?.days};downloadBlob(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'DokiShelf-stats.json')
 }
 if(k==='news')window.inbox318();
 if(k==='read'){await patch3('read',true);closeDlg()}
 if(k==='tour'||k==='step'){
 if(dialog.open)closeDlg();let i=Number(id||0);
 if(i===3){await patch3('tour',true);navigate('home');return}
 let dest=['discover','library','vault'][i];navigate(dest);
 pop3((i+1)+'/3 · '+tr(names[dest],['Discover','Library','Vault'][i]),'<p>'+[tr('Ouvre une fiche pour comparer des mods ou marquer un souhait. Ctrl K lance la recherche.','Open a listing to compare or bookmark. Ctrl K opens search.'),tr('Dépose un ZIP ou RAR de confiance. Pour les mods incomplets, importe DDLC dans Paramètres.','Drop a trusted ZIP or RAR. For incomplete mods, add DDLC in Settings.'),tr('Crée un profil et copie tes sauvegardes avant de changer de version.','Create a profile and back up your saves before upgrading.')][i]+'</p>'+button3('step',i===2?tr('Terminer','Finish'):tr('Suivant','Next'),i+1,'primary'))
 }
}
function recap3(){
 const now=s26localdate(new Date()),d=state.studio?.days||{};
 const panel=(key,label)=>{
 let rows=Object.entries(d).filter(([date,total])=>date.startsWith(key)&&total>0).sort((a,b)=>b[1]-a[1]);
 let total=rows.reduce((s,[date,t])=>s+t,0);
 return '<div><strong>'+esc(label)+'</strong><p>'+formatTime(total)+' · '+rows.length+tr(' jours de lecture',' reading days')+'</p>'+(rows.length?'<small>'+tr('Record le ','Best day ')+esc(rows[0][0])+' · '+formatTime(rows[0][1])+'</small>':'')+'</div>'
 };
 return '<section class="settings-card recap3">'+panel(now.slice(0,7),tr('Ce mois-ci','This month'))+panel(now.slice(0,4),tr('Cette année','This year'))+button3('share',tr('Exporter le bilan','Export summary'))+'</section>'
}
