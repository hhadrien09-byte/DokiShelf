'use strict';
(()=>{
 const T=tr,E=esc,qs=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
 const pref=(k,d)=>prefs31()[k]??d;
 const report=e=>toast(e.message,true);
 const ctl=(k,label,id='',selected)=>`<button class="btn" type="button" data-s40="${k}" data-key="${E(id)}" ${selected==null?'':'aria-pressed="'+selected+'"'}>${label}</button>`;
 let ready=false,searchTimer,previous='',dragId='',anchor='',zoomTimer,zoom=0,visited=[],lastView='',hideDone=false,dupes=new Map(),paintQueued=false;
 const folders=()=>Object.fromEntries([...new Set(Object.values(pref('folders',{})).filter(Boolean))].sort().map(p=>['f:'+p,p]));
 function criteria(){
  return {filter3:{...filter3},catalogSearch,catalogCharacter,catalogGenre,catalogStatus,catalogSort,catalogHideInstalled};
 }
 function sync(){
  if(!ready){
   ready=true;
   const f=pref('catalog40',{});
   filter3={...f.filter3};catalogSearch=f.catalogSearch||'';catalogCharacter=f.catalogCharacter||'';catalogGenre=f.catalogGenre||'';
   catalogStatus=f.catalogStatus||'';catalogSort=f.catalogSort||'recommend';catalogHideInstalled=!!f.catalogHideInstalled;
   previous=JSON.stringify(criteria());visited=pref('history40',[]);zoom=Number(pref('zoom40',0));hideDone=!!pref('hideDone40',false);
  }
  dupes=new Map();
  for(const m of state.mods){
   for(const key of [m.linked_id&&'id:'+m.linked_id,norm31(m.title)&&'name:'+norm31(m.title)]){
    if(key)dupes.set(key,(dupes.get(key)||0)+1);
   }
  }
 }
 function beforeView(){
  if(!ready&&state.catalog)sync();
  if(lastView!==view){anchor='';clearHint();lastView=view}
 }
 function duplicate(m){return dupes.get('name:'+norm31(m.title))>1||dupes.get('id:'+m.linked_id)>1}
 function persist(force=false){
  if(!ready||view!=='discover')return;
  clearTimeout(searchTimer);
  const next=criteria(),json=JSON.stringify(next);
  if(json===previous)return;
  const commit=()=>{previous=json;save31('catalog40',next).catch(e=>{previous='';report(e)})};
  if(force)commit();else searchTimer=setTimeout(commit,260);
 }
 function near(words,text){
  if(words.length>10||!words.length)return false;
  const parts=text.split(' ');let fuzzy=0;
  return words.every(w=>text.includes(w)||w.length>=4&&w.length<=50&&++fuzzy<=2&&parts.some(v=>{
   if(Math.abs(w.length-v.length)>1)return false;
   if(w.length===4)return v.length===4&&w[0]===v[0]&&nearTitle31('x'+w,'x'+v);
   return nearTitle31(w,v);
  }));
 }
 function excluded(m){
  if((filter3.characters40||[]).some(c=>m.characters?.includes(c))||(filter3.genres40||[]).some(g=>m.genres?.includes(g)))return true;
  if(filter3.skip40&&((prefs31().avoid||[]).includes(m.id)||(prefs31().exclude||[]).some(g=>m.genres?.includes(g))))return true;
  if(filter3.done40&&mods31(m.id).some(x=>x.status==='Terminé'))return true;
  if(!filter3.minus40)return false;
  const words=filter3.minus40.split(/[,;]+/).map(norm31).filter(Boolean);
  if(!words.length)return false;
  const hay=norm31([m.title,m.author,m.characters,m.genres,m.sheet_info?.description,m.sheet_info?.notes,mark(m).content,mark(m).tags].join(' '));
  return words.some(w=>hay.includes(w));
 }
 function extra(){
  const count=(filter3.characters40?.length||0)+(filter3.genres40?.length||0);
  return ctl('exclude',T('Exclusions','Exclusions')+(count?' · '+count:''),'',!!count)+`<label class="exc40">${T('Mots à exclure','Exclude keywords')}<input data-f3="minus40" maxlength="160" placeholder="${T('séparés par virgule','comma-separated')}" value="${E(filter3.minus40)}"></label>`+
   [['skip40',T('Respecter mes exclusions','Apply my exclusions')],['done40',T('Masquer les terminés','Hide completed')]].map(([key,l])=>`<button class="btn ${filter3[key]?'primary':''}" data-cmd="facet" data-id="${key}" aria-pressed="${!!filter3[key]}">${l}</button>`).join('');
 }
 function history(){return visited.map(card31).filter(Boolean)}
 function visit(id){
  if(!id||visited[0]===id)return;
  visited=[id,...visited.filter(x=>x!==id)].slice(0,40);
  save31('history40',visited).catch(report);
 }
 function discovery(){return '<button class="btn matchLink41" data-match41="">DokiMatch</button>'+ctl('history',T('Fiches récentes','Recent views'))+ctl('surprise',T('Surprends-moi','Surprise me'))}
 function tools(){
  return ctl('folder',T('Dossiers','Folders'))+ctl('hide',T('Masquer les terminés','Hide completed'),'',hideDone)+ctl('arrange',T('Disposition','Arrange'))+ctl('surprise',ic('dice')+T('Surprise','Surprise'));
 }
 function local(m){
  const folder=ctl('assign',T('Dossier','Folder'),m.id);
  if(m.metadata?.endings_total>0||(prefs31().memTree||[]).some(x=>x.mod===m.id))return folder;
  const current=pref('percent40',{})[m.id];
  return folder+'<label class="percent40">'+T('Avancement','Progress')+'<select data-percent40="'+E(m.id)+'" title="'+T('Sauvegarde immédiate, indépendante du statut','Saved immediately, independent of status')+'"><option value="">Auto</option>'+
   Array.from({length:21},(_,i)=>'<option value="'+5*i+'" '+(current===5*i?'selected':'')+'>'+5*i+' %</option>').join('')+'</select></label>';
 }
 for(const type of ['change','input'])document.addEventListener(type,async e=>{
  const sel=e.target.closest('[data-percent40]');if(!sel)return;
  e.stopPropagation();
  if(type!=='change')return;
  const id=sel.dataset.percent40,next={...pref('percent40',{})},old=next[id];
  if(sel.value==='')delete next[id];else next[id]=Number(sel.value);
  sel.disabled=true;
  try{
   await save31('percent40',next);
   if(view==='library')paintLibrary();
   toast(T('Avancement enregistré','Progress saved'));
  }catch(err){sel.value=old??'';report(err)}finally{sel.disabled=false}
 },true);
 function progress(m){
  const n=Number(m.metadata?.endings_total),seen=new Set((m.personal?.endings_seen||[]).filter(i=>i>0&&i<=n)).size;
  if(n>0)return {value:seen,max:n,label:seen+'/'+n+' '+T('fins','endings')};
  const nodes=(prefs31().memTree||[]).filter(x=>x.mod===m.id),count=nodes.filter(x=>x.seen).length;
  if(nodes.length)return {value:count,max:nodes.length,label:count+'/'+nodes.length+' '+T('étapes','steps')};
  const pct=pref('percent40',{})[m.id];
  if(Number.isFinite(pct)&&pct>=0&&pct<=100)return {value:pct,max:100,label:pct+' %'};
  if(m.status==='Terminé')return {value:1,max:1,label:T('Terminé','Completed')};
 }
 const manual=()=>librarySort==='default'&&pref('manual40',false);
 function order(items){
  if(view==='library'&&!paintQueued){paintQueued=true;queueMicrotask(()=>{paintQueued=false;decorate()})}
  const index=new Map(pref('order40',[]).map((id,i)=>[id,i]));
  const pins=new Set(prefs31().pins||[]);
  return items.sort((a,b)=>manual()?(index.get(a.id)??Infinity)-(index.get(b.id)??Infinity):Number(pins.has(b.id))-Number(pins.has(a.id)));
 }
 const cardSelector='#mod-results :is(.library-row,.mod-card,.cover31)';
 function decorate(){
  const target=qs('#mod-results');
  if(view!=='library'||!target)return;
  const sort=qs('#library-sort option[value=default]');
  if(sort&&pref('manual40',false))sort.textContent=T('Ordre libre','Custom order');
  if(sort&&!pref('manual40',false))sort.textContent=T('Ordre initial','Original order');
  const message=qs('.library-result-heading .subtle-text');
  if(message)message.textContent=manual()?T('Glisse pour réordonner ou utilise Alt + ↑ / ↓.','Drag to reorder or use Alt + ↑ / ↓.'):T('Ctrl ou Maj + clic pour sélectionner.','Ctrl or Shift + click to select.');
  for(const node of all(cardSelector)){
   const id=node.dataset.id||node.querySelector('[data-id]')?.dataset.id,m=getMod(id);
   if(!m)continue;
   node.dataset.local40=id;
   node.draggable=manual()&&!batch31;
   if(node.querySelector('.measure40'))continue;
   const p=progress(m);
   if(p){
    const place=node.querySelector('.card-meta,.row-name')||node;
    place.insertAdjacentHTML('beforeend',`<span class="measure40"><progress aria-label="${p.label}" value="${p.value}" max="${p.max}"></progress><small>${p.label}</small></span>`);
   }
   if(duplicate(m)){
    const place=node.querySelector('.card-meta,.row-name')||node;
    if(!node.querySelector('.dup40'))place.insertAdjacentHTML('beforeend',`<small class="dup40">${T('Doublon possible','Possible duplicate')}</small>`);
   }
  }
  applyZoom();
 }
 function applyZoom(){
  const target=qs('#mod-results');if(!target)return;
  if(zoom)target.style.setProperty('--width31',zoom+'px');else target.style.removeProperty('--width31');
  target.style.setProperty('--row40',(zoom?Math.round(zoom*.29):58)+'px');
 }
 function resize(value){
  zoom=value===0?0:Math.min(380,Math.max(145,value));applyZoom();
  clearTimeout(zoomTimer);zoomTimer=setTimeout(()=>save31('zoom40',zoom).catch(report),250);
  const out=qs('#zoom40');if(out)out.textContent=zoom?zoom+' px':T('Thème','Theme');
 }
 document.addEventListener('wheel',e=>{
  if(!e.ctrlKey||dialog.open||view!=='library'||!e.target.closest('#mod-results')||!e.deltaY)return;
  e.preventDefault();resize((zoom||parseInt(getComputedStyle(qs('#mod-results')).getPropertyValue('--width31'))||204)-Math.sign(e.deltaY)*15);
 },{passive:false});
 function arrange(){
  pop3(T('Disposition de la bibliothèque','Library layout'),`<div class="manage40">
   <h3>${T('Classement','Order')}</h3>
   <div class="row3">${ctl('manual',T('Ordre libre','Custom order'),'',manual())}${ctl('standard',T('Ordre initial','Original order'),'',librarySort==='default'&&!manual())}</div>
   <p>${T('En ordre libre, déplace les mods à la souris ou avec Alt + ↑ / ↓. Les épingles restent enregistrées. Ctrl + Z annule un déplacement.','In custom order, drag mods or use Alt + ↑ / ↓. Pins are preserved. Ctrl + Z undoes a move.')}</p>
   <h3>${T('Taille des illustrations','Artwork size')}</h3>
   <div class="row3">${ctl('smaller','−')}<output id="zoom40">${zoom?zoom+' px':T('Thème','Theme')}</output>${ctl('larger','+')}${ctl('resetSize',T('Réinitialiser','Reset'))}</div>
   <p>${T('Ctrl + molette sur les mods pour ajuster la taille.','Ctrl + scroll over mods to adjust size.')}</p>
   ${ctl('dupes',T('Afficher les doublons possibles','Show possible duplicates'))}</div>`);
 }
 async function reorder(id,to){
  if(!manual()||id===to)return;
  const visible=all('[data-local40]').map(x=>x.dataset.local40);
  const from=visible.indexOf(id),end=visible.indexOf(to);
  if(from<0||end<0)return;
  const entire=order([...state.mods]).map(m=>m.id),set=new Set(visible);
  visible.splice(from,1);visible.splice(end,0,id);
  let i=0;
  await remember31('order40',entire.map(mid=>set.has(mid)?visible[i++]:mid));
  if(view!=='library')return;
  paintLibrary();
  queueMicrotask(()=>{const n=all('[data-local40]').find(x=>x.dataset.local40===id);(n?.querySelector('button')||n)?.focus({preventScroll:true})});
 }
 function removeDrag(){dragId='';for(const el of all('.target40,.source40'))el.classList.remove('target40','source40')}
 document.addEventListener('dragstart',e=>{
  const c=e.target.closest('[data-local40][draggable=true]');if(!c||dialog.open)return;
  dragId=c.dataset.local40;c.classList.add('source40');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragId);
 });
 document.addEventListener('dragover',e=>{
  const c=e.target.closest('[data-local40]');if(!dragId||!c)return;
  e.preventDefault();for(const n of all('.target40'))if(n!==c)n.classList.remove('target40');
  if(c.dataset.local40!==dragId)c.classList.add('target40');
 });
 document.addEventListener('drop',e=>{
  const c=e.target.closest('[data-local40]');if(!dragId||!c)return;
  e.preventDefault();const id=dragId;removeDrag();reorder(id,c.dataset.local40).catch(report);
 });
 document.addEventListener('dragend',removeDrag);
 document.addEventListener('keydown',e=>{
  const c=e.target.closest('[data-local40]');
  if(!c||!manual()||batch31||!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();const list=all('[data-local40]'),n=list[list.indexOf(c)+(e.key==='ArrowUp'?-1:1)];
  if(n)reorder(c.dataset.local40,n.dataset.local40).catch(report);
 });
 document.addEventListener('click',e=>{
  const c=e.target.closest('[data-local40]');
  if(!c||dialog.open)return;
  const id=c.dataset.local40;
  if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey){anchor=id;return}
  e.preventDefault();e.stopImmediatePropagation();
  const ids=all('[data-local40]').map(x=>x.dataset.local40),i=ids.indexOf(anchor),j=ids.indexOf(id);
  if(e.shiftKey&&i>=0){
   if(!e.ctrlKey&&!e.metaKey)selected31.clear();
   for(const x of ids.slice(Math.min(i,j),Math.max(i,j)+1))selected31.add(x);
  }else{
   if(selected31.has(id))selected31.delete(id);else selected31.add(id);
   anchor=id;
  }
  batch31=true;library();
  queueMicrotask(()=>all('[data-local40]').find(x=>x.dataset.local40===id)?.focus({preventScroll:true}));
 },true);

 function editFolder(id=''){
  if(editDirty&&activeEdit&&!confirm(T('Quitter la fiche sans enregistrer ?','Discard changes to this mod?')))return;
  activeEdit=null;editDirty=false;
  const paths=Object.values(folders()),assigned=pref('folders',{}),covers=pref('folderArt40',{});
  const pick=paths.map(path=>{
   const items=state.mods.filter(m=>assigned[m.id]===path);
   const cover=items.find(m=>m.id===covers[path])||items.find(m=>modArtURL(m))||items[0];
   if(!cover)return '';
   return `<button class="folder40" data-s40="openFolder" data-key="${E(path)}">${art(cover,'folderPic40')}<strong translate="no">${E(path)}</strong><small>${items.length}</small></button>`;
  }).join('');
  const current=id?assigned[id]:libraryGroup31.startsWith('f:')?libraryGroup31.slice(2):'';
  const options=state.mods.map(m=>`<label><input type="checkbox" value="${E(m.id)}" ${(id?m.id===id:selected31.has(m.id))?'checked':''}>${art(m,'compact40')}<span translate="no">${E(m.title)}</span><small translate="no">${E(assigned[m.id])}</small></label>`).join('');
  pop3(T('Mes dossiers','My folders'),`<div class="manage40" translate="no">
   ${pick?'<div class="folders40">'+pick+'</div>':''}
   ${options?`<form id="folderForm40">
    <p>${T('Coche les mods à déplacer. Utilise / pour créer un sous-dossier. Les fichiers restent à leur emplacement.','Select mods to move. Use / for subfolders. Files stay in place.')}</p>
    <div class="folderList40">${options}</div>
    <label>${T('Nom du dossier','Folder name')}<input type="text" list="paths40" maxlength="100" id="path40" value="${E(current)}" placeholder="${T('Ex. Romance / Été','e.g. Romance / Summer')}"></label><datalist id="paths40">${paths.map(x=>'<option value="'+E(x)+'"></option>').join('')}</datalist>
    <label>${T('Illustration du dossier','Folder artwork')}<select id="art40"></select></label>
    <div class="row3">${ctl('unfile',T('Sortir du dossier','Remove from folder'))}<button type="submit" class="btn primary">${T('Appliquer','Apply')}</button></div><p role="status"></p>
   </form>`:T('Importe un mod pour créer ton premier dossier.','Import a mod to create your first folder.')}</div>`);
  const form=qs('#folderForm40');if(!form)return;
  const chosen=()=>all('#folderForm40 [type=checkbox]:checked').map(el=>el.value);
  const name=()=>qs('#path40').value.split('/').map(x=>x.trim()).filter(Boolean).join('/');
  function fill(){
   const path=name(),ids=new Set(chosen()),art=qs('#art40');
   const target=art.value||covers[path];
   art.innerHTML=options31(Object.fromEntries([['',T('Automatique','Automatic')],...state.mods.filter(m=>ids.has(m.id)||assigned[m.id]===path).map(m=>[m.id,m.title])]),target);
  }
  fill();form.oninput=fill;
  async function apply(remove){
   const path=remove?'':name(),ids=chosen(),output={...assigned};
   if((!remove&&!path)||(!ids.length&&(remove||!paths.includes(path)))){
    form.querySelector('[role=status]').textContent=T('Sélectionne des mods et indique un dossier.','Select mods and enter a folder name.');return;
   }
   for(const mid of ids){if(path)output[mid]=path;else delete output[mid]}
   const cover=qs('#art40').value;
   form.inert=true;
   try{
    if(ids.length)await remember31('folders',output);
    if(path&&cover!==covers[path])await save31('folderArt40',{...covers,[path]:cover});
    libraryGroup31=path?'f:'+path:'';filter='Tous';search='';selected31.clear();batch31=false;
    closeDlg();navigate('library');
   }finally{form.inert=false}
  }
  form.onsubmit=e=>{e.preventDefault();apply(false).catch(report)};
  form.querySelector('[data-s40=unfile]').onclick=()=>apply(true).catch(report);
 }
 function showHistory(){
  const rows=history();
  pop3(T('Fiches récentes','Recent views'),`<div class="manage40">${rows.length?ctl('clearHistory',T('Effacer l’historique','Clear history')):'<p>'+T('Ouvre une fiche pour la retrouver ici.','Open a mod to see it here.')+'</p>'}<div class="history40">${rows.map(m=>`<button data-cmd="${getMod(m.id)?'local':'info'}" data-id="${E(m.id)}">${getMod(m.id)?art(m,'compact40'):catalogArtwork(m,'compact40')}<span translate="no">${E(m.title)}</span></button>`).join('')}</div></div>`);
 }
 new MutationObserver(()=>{
  if(dialog.open&&activeEdit&&dialogBody.querySelector('.mod-edit'))visit(activeEdit);
 }).observe(dialogBody,{childList:true});
 let previousPick='';
 function surprise(){
  const local=view==='library';
  const pool=(local?libraryItems():catalogItems()).filter(m=>local?!m.running:eligible31(m));
  if(!pool.length){toast(T('Aucun mod éligible. Élargis les filtres.','No eligible mods. Broaden your filters.'));return}
  const choice=pool.length>1?pool.filter(m=>m.id!==previousPick):pool;
  const pick=choice[Math.floor(Math.random()*choice.length)];previousPick=pick.id;
  if(local)editMod(pick.id);else showCatalogInfo(pick);
 }
 async function action(k,id){
  if(k==='exclude'){
   const group=(title,key,list)=>'<h3>'+title+'</h3><div class="row3">'+list.map(x=>`<label><input type="checkbox" name="${key}" value="${E(x)}" ${filter3[key]?.includes(x)?'checked':''}> ${E(x)}</label>`).join('')+'</div>';
   pop3(T('Exclure de la recherche','Exclude from search'),'<div class="manage40">'+group(T('Personnages','Characters'),'characters40',['Natsuki','Monika','Yuri','Sayori'])+group('Genres','genres40',[...new Set(state.catalog.flatMap(x=>x.genres||[]))].sort())+ctl('applyExclude',T('Appliquer','Apply'))+'</div>');
  }
  if(k==='applyExclude'){
   for(const name of ['characters40','genres40']){
    const values=all('#dialog [name='+name+']:checked').map(el=>el.value);
    if(values.length)filter3[name]=values;else delete filter3[name];
   }
   catalogPage=0;closeDlg();discover();persist(true);
  }
  if(k==='arrange')arrange();
  if(k==='folder'||k==='assign')editFolder(id);
  if(k==='history')showHistory();
  if(k==='surprise')surprise();
  if(k==='clearHistory'){await save31('history40',[]);visited=[];showHistory()}
  if(k==='larger'||k==='smaller')resize((zoom||204)+(k==='larger'?15:-15));
  if(k==='resetSize')resize(0);
  if(k==='manual'||k==='standard'){
   await save31('manual40',k==='manual');
   await request('/api/appearance',{library_sort:'default'});librarySort='default';batch31=false;selected31.clear();closeDlg();render();
  }
  if(k==='dupes'||k==='openFolder'){
   libraryGroup31=k==='dupes'?'duplicate':'f:'+id;filter='Tous';search='';closeDlg();navigate('library');
  }
  if(k==='hide'){
   await save31('hideDone40',!hideDone);hideDone=!hideDone;
   if(view==='library'){if(hideDone&&filter==='Terminé')filter='Tous';library()}
  }
 }
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-action=clear-search]')&&hideDone){
   hideDone=false;save31('hideDone40',false).catch(report);
  }
  const b=e.target.closest('[data-s40]');if(!b||b.disabled)return;
  b.disabled=true;action(b.dataset.s40,b.dataset.key).catch(report).finally(()=>{b.disabled=false});
 },true);
 const preview=document.createElement('div');preview.id='hint40';preview.hidden=true;preview.setAttribute('translate','no');preview.role='tooltip';document.body.append(preview);
 let timer=null,owner=null;
 function clearHint(){
  clearTimeout(timer);preview.hidden=true;
  if(owner?.getAttribute('aria-describedby')==='hint40')owner.removeAttribute('aria-describedby');
  owner=null;
 }
 function hint(e){
  const button=e.target.closest('.tile3 .open3');
  if(dialog.open||!button||owner===button)return;
  clearHint();owner=button;
  timer=setTimeout(()=>{
   const m=card31(button.dataset.id);if(!button.isConnected||!m||dialog.open)return;
   const box=button.getBoundingClientRect();
   if(box.bottom<=0||box.top>=innerHeight||(!button.matches(':hover')&&document.activeElement!==button)){clearHint();return}
   const line=[m.author,m.estimate?.minutes?formatTime(m.estimate.minutes*60):'',lang3(m)?.toUpperCase()].filter(Boolean).join(' · ');
   preview.innerHTML=`<strong>${E(m.title)}</strong><div>${E(line)}</div><small>${E([m.sheet_info?.focus,...(m.genres||[])].filter(Boolean).join(' · '))}</small>`;
   preview.hidden=false;button.setAttribute('aria-describedby','hint40');
   preview.style.left=Math.max(8,Math.min(innerWidth-preview.offsetWidth-8,box.left))+'px';
   preview.style.top=Math.max(8,box.bottom+preview.offsetHeight+12<innerHeight?box.bottom+8:box.top-preview.offsetHeight-8)+'px';
  },460);
 }
 document.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')hint(e)});
 document.addEventListener('focusin',hint);
 for(const type of ['pointerout','focusout'])document.addEventListener(type,e=>{if(owner?.contains(e.target)&&!owner.contains(e.relatedTarget))clearHint()});
 document.addEventListener('scroll',()=>{if(!preview.hidden)clearHint()},true);
 for(const type of ['click','keydown','pointerdown'])document.addEventListener(type,clearHint,true);
 window.shelf40={sync,beforeView,order,duplicate,folders,visit,history,discovery,extra,tools,local,near,excluded,persist,hidden:m=>hideDone&&filter!=='Terminé'&&m.status==='Terminé'};
 if(state.catalog)sync();
})();

