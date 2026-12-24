'use strict';
(()=>{
 const t=(fr,en)=>english()?en:fr;
 const icon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>';
 const shortcut=document.createElement('button');
 shortcut.id='queue35';shortcut.className='nav';shortcut.dataset.view='downloads';shortcut.setAttribute('aria-keyshortcuts','Control+J');
 $('.clean-sidebar-bottom').prepend(shortcut);
 const uninstallIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"/></svg>';
 const removals=new Map(),reserving=new Set();
 const removing=r=>r.status==='working'||r.status==='queued';
 const pendingRemoval=id=>reserving.has(id)||[...removals.values()].some(r=>r.mid===id&&removing(r));
 function removalLabel(r){
  if(r.status==='error')return t('Échec','Failed');
  if(r.status==='done')return r.cleanupPending?t('Fichiers verrouillés','Locked files'):r.remove?t('Corbeille','In trash'):t('Désinstallé','Uninstalled');
  return ({queued:t('En attente','Queued'),scan:t('Vérification','Checking'),backup:t('Sauvegarde','Backing up'),verify:t('Désinstallation','Uninstalling'),cleanup:t('Nettoyage','Cleaning up')})[r.phase]||t('Désinstallation','Uninstalling')
 }
 function removalPanel(){
  const rows=[...removals.values()].sort((a,b)=>Number(removing(b))-Number(removing(a)));
  if(!rows.length)return '';
  return '<h3>'+t('Désinstallations','Uninstalls')+'</h3>'+rows.map(r=>'<div class="remove469">'+uninstallIcon+'<strong translate="no">'+esc(r.title)+'</strong><span>'+esc(removalLabel(r))+'</span>'+
   (r.status==='queued'?'':r.status==='working'?'<progress aria-label="'+esc(removalLabel(r))+'"></progress>':r.error?'<small>'+esc(r.error)+'</small>':r.cleanupPending?'<small>'+t('Des fichiers sont encore verrouillés.','Some files are still locked.')+'</small>':'<small>'+amount(r.savedBytes||0)+t(' libérés',' freed')+'</small>')+'</div>').join('')
 }
 let removalTimer,checkingRemovals=false,refreshPending=false;
 function repaintRemovals(){
  const box=$('#removals469');if(box)box.innerHTML=removalPanel();
  badge()
 }
 async function pollRemovals(){
  if(checkingRemovals)return;
  checkingRemovals=true;
  try{
   const data=await request('/api/storage44',{action:'removals'});
   let changed=false;
   for(const r of data.removals){
    const was=removals.get(r.id);
    if(was?.status===r.status&&was?.phase===r.phase)continue;
    removals.set(r.id,r);changed=true;
    if(!removing(r)){
     refreshPending=true;
     if(r.status==='error'||r.cleanupPending)toast(r.title+' · '+(r.error||removalLabel(r)),true)
    }
   }
   if(removals.size>40){
    const keep=new Set(data.removals.map(r=>r.id));
    for(const [k,v] of removals)if(!keep.has(k)&&!removing(v))removals.delete(k)
   }
   if(changed)repaintRemovals();
   if(refreshPending&&!busy&&!dragging&&!dialog.open&&!editDirty&&!window.dokiInGame40){
    refreshPending=false;
    try{await refresh(false)}catch(e){refreshPending=true;throw e}
   }
  }catch(e){if(!document.hidden)toast(e.message,true)}
  finally{
   checkingRemovals=false;
   clearTimeout(removalTimer);
   if(refreshPending||[...removals.values()].some(removing))removalTimer=setTimeout(pollRemovals,550)
  }
 }
 async function uninstall(m,remove){
  if(pendingRemoval(m.id))return;
  reserving.add(m.id);
  try{
   const r=await request('/api/storage44',{id:m.id,action:remove?'remove':'uninstall',confirmed:true,background:true});
   if(!removals.has(r.id))removals.set(r.id,r);
   folded=false;repaintRemovals();
   clearTimeout(removalTimer);removalTimer=setTimeout(pollRemovals,180)
  }finally{reserving.delete(m.id)}
 }


 const active=r=>['queued','downloading','importing'].includes(r.status)||r.stopping;
 const history=r=>['done','error','cancelled'].includes(r.status);
 const amount=n=>{
   const i=Math.min(3,Math.max(0,Math.floor(Math.log(Math.max(1,n))/Math.log(1024))));
   return (n/1024**i).toLocaleString(english()?'en':'fr',{maximumFractionDigits:i?1:0})+' '+(english()?['B','KiB','MiB','GiB']:['o','Kio','Mio','Gio'])[i]
 };
 function eta(r){
   if(!(r.speed>0&&r.total>r.bytes))return '';
   const s=Math.ceil((r.total-r.bytes)/r.speed);
   return s>86400?'':t('Encore ≈ ','≈ ')+(s<60?s+' s':s<3600?Math.ceil(s/60)+' min':Math.floor(s/3600)+' h '+Math.ceil(s%3600/60)+' min')+t('',' left')
 }
 const status=r=>({
   queued:t('En attente','Queued')+' · '+r.position,downloading:t('Téléchargement','Downloading'),paused:t('En pause','Paused'),importing:t('Extraction et import','Extracting and importing'),
   done:t('Importé','Imported'),cancelled:t('Annulé','Cancelled'),error:t('Échec','Failed'),confirm_required:t('Autorisation requise','Permission needed')
 })[r.status]||r.status;
 function phase(r){
   if(r.stopping)return t('Arrêt en cours…','Stopping…');
   if(r.status!=='downloading')return status(r);
   if(!english())return r.phase||status(r);
   if(r.phase==='Vérification de la reprise')return 'Checking saved data';
   return ({'Recherche du fichier':'Locating file','Archive en cache':'Cached archive','Lecture des fichiers du dossier Drive':'Reading Drive folder','Dossier Drive : archive PC détectée':'Drive · PC archive found','Reprise du téléchargement':'Resuming','Téléchargement de l’archive':'Downloading archive','Nouvelle tentative':'Retrying','En attente d’import':'Waiting to import'})[r.phase]||r.phase?.replace(/^Dossier Drive : fichier /,'Drive · file ')||status(r)
 }
 const stack=document.createElement('div'), cards=new Map(), seen=new Set();
 stack.id='dock35';document.body.append(stack);
 function place(){
   const base=dock316.offsetHeight?innerHeight-dock316.getBoundingClientRect().top+9:innerWidth<=780?12:22;
   stack.style.bottom=base+'px';
   document.body.style.setProperty('--toast35',base+(stack.offsetHeight?stack.offsetHeight+10:0)+'px')
 }
 window.addEventListener('resize',()=>pile(state.downloads||[]));
 const observer=new ResizeObserver(place);observer.observe(stack);observer.observe(dock316);window.addEventListener('resize',place);
 function openQueue(id){
   filter35='all';navigate('downloads');
   requestAnimationFrame(()=>{
     const item=[...document.querySelectorAll('.job35')].find(x=>x.dataset.job===id);
     if(item){item.scrollIntoView({block:'nearest'});item.querySelector('button,a')?.focus({preventScroll:true})}
   })
 }
 const more=document.createElement('button');more.type='button';more.onclick=()=>openQueue();
 let folded=false,initialized=false;
 const fold=document.createElement('button');fold.className='fold35';fold.type='button';
 fold.onclick=()=>{folded=!folded;pile(state.downloads||[]);fold.focus()};
 function pile(rows){
   rows=[...rows,...removals.values()];
   const valid=new Set(rows.map(r=>r.id));
   for(const [id,b] of cards)if(!valid.has(id)){clearTimeout(b.timer);b.remove();cards.delete(id)}
   for(const r of rows){
     let b=cards.get(r.id);
     const live=r.removal?removing(r):active(r)||r.status==='confirm_required';
     if(!b&&(live||(initialized&& !seen.has(r.id)&&history(r)))){
       cards.set(r.id,b=document.createElement('button'));b.type='button';b.className='transfer35';
       b.innerHTML=(r.removal?uninstallIcon:icon)+'<strong translate="no"></strong><small></small><progress max="100"></progress>';
       b.onclick=()=>{openQueue(r.id);if(r.removal)requestAnimationFrame(()=>$('#removals469')?.scrollIntoView({block:'nearest'}))}
     }
     if(!b)continue;
     if(r.status==='done'&&r.mod_id&&getMod(r.mod_id)?.ready){b.onclick=()=>launch(r.mod_id).catch(e=>toast(e.message,true));b.dataset.play40='1'}
     if(!live&&!b.timer)b.timer=setTimeout(()=>{b.remove();cards.delete(r.id);pile(state.downloads||[])},5000);
     if(live){clearTimeout(b.timer);b.timer=0}
     const pct=r.total>0?Math.min(100,Math.floor(100*r.bytes/r.total)):null;
     const detail=r.removal?removalLabel(r):r.status==='downloading'&&pct!==null?pct+' %':status(r);
     b.querySelector('strong').textContent=r.title;b.querySelector('small').textContent=b.dataset.play40?'▶ '+t('Jouer','Play'):detail;
     b.title=b.dataset.play40?t('Jouer','Play')+' · '+r.title:r.title+' · '+detail+' — '+t('Voir les téléchargements','View downloads');
     const bar=b.querySelector('progress');bar.hidden=r.removal?r.status!=='working':!active(r);
     if(r.removal){
       b.classList.add('uninstall469');b.dataset.phase=r.phase;
       b.title=r.title+' · '+(r.error||detail);
       if(r.status==='done'&&!r.cleanupPending)b.querySelector('small').textContent=detail+' · '+amount(r.savedBytes||0)
     }
     if(pct===null||r.status==='importing')bar.removeAttribute('value');else bar.value=pct
   }
   if(Array.isArray(state.downloads))initialized=true;
   rows.forEach(r=>seen.add(r.id));
   if(!cards.size)folded=false;
   const visible=[...cards.values()].slice(innerHeight<720?-2:-3),extra=cards.size-visible.length;
   more.textContent='+ '+extra+' '+t('dans la file','in queue');
   const caption=[...cards.keys()].every(k=>removals.has(k))?t('Désinstallations','Uninstalls'):t('Téléchargements','Downloads');
   if(cards.size){
     fold.textContent=folded?'⌃':'⌄';
     fold.title=folded?t('Développer','Expand'):t('Réduire','Collapse');
     fold.setAttribute('aria-label',fold.title);fold.setAttribute('aria-expanded',String(!folded));
     if(folded){visible.length=0;more.textContent=caption+' · '+cards.size}
     else if(!extra)more.textContent=caption;
     visible.unshift(fold,more)
   }
   for(const b of [...stack.children])if(!visible.includes(b))b.remove();
   visible.forEach((b,i)=>{if(stack.children[i]!==b)stack.insertBefore(b,stack.children[i]||null)})
 }
 function badge(){
   for(const r of state.removals||[]){
    if(!removals.has(r.id)&&removing(r)){
     removals.set(r.id,r);clearTimeout(removalTimer);removalTimer=setTimeout(pollRemovals,300)
    }
   }
   pile(state.downloads||[]);
   for(const b of document.querySelectorAll('.get352[data-id]')){
     const r=transfer453(b.dataset.id);
     if(!r&&!b.dataset.original453)continue;
     if(!b.dataset.original453)b.dataset.original453=b.title;
     const label=r?(r.status==='downloading'&&r.total>0?Math.floor(r.bytes*100/r.total)+'%':status(r))+' · '+t('Voir la file','View queue'):b.dataset.original453;
     if(b.title===label)continue;
     b.title=label;b.setAttribute('aria-label',label+' · '+(b.closest('article')?.querySelector('strong')?.textContent||''));
     b.classList.toggle('busy453',!!r);
     if(r)b.dataset.progress453=r.status==='downloading'&&r.total>0?Math.min(100,Math.floor(r.bytes*100/r.total))+'%':r.status==='paused'?'Ⅱ':r.status==='confirm_required'?'!':'…';
     else delete b.dataset.progress453;
     if(!r)delete b.dataset.original453
   }
   const rows=state.downloads||[],n=rows.filter(active).length+[...removals.values()].filter(removing).length,pending=rows.filter(r=>r.status==='paused'||r.status==='confirm_required').length;
   const title=t('Téléchargements','Downloads'),key=title+' · Ctrl + J'+(pending?' · '+pending+' '+t('en attente','pending'):'');
   shortcut.title=key;shortcut.setAttribute('aria-label',key);shortcut.classList.toggle('active',view==='downloads');
   const html=icon+'<span>'+title+'</span>'+(n||pending?'<small>'+esc(n||pending)+'</small>':'');
   if(shortcut.dataset.last!==html){shortcut.dataset.last=html;shortcut.innerHTML=html}
   const tab=$('[data-group="discover"][data-tab="downloads"]');
   if(tab)tab.textContent=title+(n?' ('+n+')':'')
 }
 const btn=(action,label,id='',cls='')=>`<button type="button" class="btn small ${cls}" data-q35="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
 function actions(r){
   if(r.stopping||r.status==='importing')return '';
   const b=(a,fr,en,cls='')=>btn(a,t(fr,en),r.id,cls);
   const other=`<button class="btn small" data-action="retry-download" data-id="${esc(r.id)}">${t('Autre lien','Change link')}</button>`;
   const link=safeLink(r.url)?`<a class="btn small" href="${safeLink(r.url)}" target="_blank" rel="noopener noreferrer">${t('Ouvrir la source','Open source')} ↗</a>`:'';
   const remove=b('remove','Retirer','Remove','quiet35');
   switch(r.status){
    case 'queued':case 'downloading':return (r.position>1?b('first','Passer en tête','Move to front'):'')+b('pause','Pause','Pause')+b('cancel','Annuler','Cancel','quiet35');
    case 'paused':return b('resume','Reprendre','Resume','primary')+b('cancel','Annuler','Cancel','quiet35');
    case 'confirm_required':return b('confirm','Continuer malgré tout','Continue anyway','primary')+link+remove;
    case 'error':case 'cancelled':return (r.cached?b('retry','Réimporter','Reimport'):r.resumable?b('retry','Reprendre','Resume'):b('retry','Réessayer','Retry'))+other+link+`<button class="btn small" data-action="download-import" data-id="${esc(r.catalog_id||'')}">${t('Importer ZIP / RAR','Import ZIP / RAR')}</button>`+remove;
    case 'done':return (getMod(r.mod_id)?.ready?`<button class="btn small primary" data-action="launch" data-id="${esc(r.mod_id)}">${t('Jouer','Play')}</button>`:'')+(getMod(r.mod_id)?`<button class="btn small" data-action="edit" data-id="${esc(r.mod_id)}">${t('Voir la fiche','Mod details')}</button>`:'<button class="btn small" data-view="library">'+t('Bibliothèque','Library')+'</button>')+remove;
    default:return ''
   }
 }
 function metrics(r){
   let host='';try{host=new URL(r.url).hostname}catch{}
   const total=r.total>0?r.total:0,pct=total?Math.min(100,Math.floor(r.bytes*100/total)):null;
   const moving=r.status==='downloading';
   const recovered=r.status==='paused'&&r.restored&&r.resumable;
   const stats=[r.bytes||total?amount(r.bytes||0)+(total?' / '+amount(total):''):'',moving&&r.speed?amount(r.speed)+'/s':'',moving?eta(r):'',r.resumed&&moving?t('Repris à ','Resumed at ')+amount(r.resumed):'',recovered?t('Point de reprise retrouvé','Checkpoint found'):''].filter(Boolean);
   return {pct,detail:[r.source_name,host,...stats].filter(Boolean).join('   ·   '),label:phase(r)+(moving&&pct!=null?' · '+pct+' %':'')};
 }
 function row(r){
   const mod=state.catalog?.find(m=>m.id===r.catalog_id);
   const {pct,detail,label}=metrics(r);
   const measure=['downloading','importing','paused'].includes(r.status);
   const msg=r.queue_error?t('Impossible d’enregistrer la file sur le disque.','Could not save the queue to disk.'):r.status==='confirm_required'?t('Google Drive ne peut pas analyser ce fichier volumineux. Continue uniquement si tu connais sa provenance.','Google Drive cannot scan this large file. Continue only if you trust its source.'):r.status==='paused'&&!r.resumable&&!r.cached&&r.bytes?t('La reprise dépend de la source. Le transfert peut recommencer au début.','The transfer may restart from the beginning depending on the host.'):r.error||(r.drive_unscanned?t('Fichier trop volumineux pour l’analyse de Drive.','File too large for Drive to scan.'):'');
   return `<article class="job35" data-status="${esc(r.status)}" data-job="${esc(r.id)}">
     ${mod?.sheet_image?catalogArtwork(mod,'art35'):'<div class="art35">'+icon+'</div>'}
     <div class="track35"><div class="title35"><strong translate="no">${esc(r.title)}</strong><span>${esc(label)}</span></div>
     ${measure?`<progress max="100" ${pct!=null&&r.status!=='importing'?'value="'+pct+'"':''} aria-label="${esc(r.title)}"></progress>`:''}
     <small>${esc(detail)}</small>
     ${msg?'<p>'+esc(msg)+'</p>':''}</div>
     <div class="buttons35">${actions(r)}</div></article>`
 }
 let filter35='all',free=null,lock=false,serial=0,polling=false,pressing=false,deferred=false;
 // Progress ticks should leave artwork, focus and action buttons in place.
 function structure(rows){
   return JSON.stringify([english(),filter35,free!=null,state.catalog_rev,rows.map(r=>[
     r.id,r.status,r.catalog_id,r.title,r.url,r.mod_id,r.position,r.stopping,r.error,r.drive_unscanned,
     r.cached,r.resumable,r.queue_error,r.mod_id?getMod(r.mod_id)?.ready:null,
     active(r)?null:[r.bytes,r.total,r.phase,r.source_name,r.restored]
   ])])
 }
 function updateMeters(box,rows){
   const text=(node,value)=>{if(node&&node.textContent!==value)node.textContent=value};
   const summary=box.querySelectorAll('.summary35 > span');
   text(summary[1],amount(rows.reduce((n,r)=>n+(r.speed||0),0))+'/s');
   if(free!=null)text(summary[2],amount(free)+t(' libres',' free'));
   const live=new Map(rows.filter(active).map(r=>[r.id,r]));
   for(const node of box.querySelectorAll('.job35[data-job]')){
     const r=live.get(node.dataset.job);if(!r)continue;
     const {label,pct,detail}=metrics(r);
     text(node.querySelector('.title35 span'),label);
     text(node.querySelector('.track35 small'),detail);
     const bar=node.querySelector('progress');
     if(!bar||r.status==='importing')continue;
     if(pct===null)bar.removeAttribute('value');
     else if(bar.getAttribute('value')!==String(pct))bar.value=pct
   }
 }
 function list(rows){
   if(!rows.length&&removals.size)return "";
   const queue=rows.filter(r=>!history(r)),past=rows.filter(history);
   const shown=filter35==='all'?rows:filter35==='pending'?queue:filter35==='error'?rows.filter(r=>r.status==='error'||r.status==='confirm_required'):past;
   const completed=shown.filter(r=>r.status==='done'||r.status==='cancelled');
   const speed=rows.reduce((n,r)=>n+(r.speed||0),0);
   const group=(title,items)=>items.length?`<section><h3>${title}<span>${items.length}</span></h3>${items.map(row).join('')}</section>`:'';
   return `<div class="summary35"><span>${rows.filter(r=>r.status==='downloading').length} ${t('en transfert','downloading')}</span><span>${amount(speed)}/s</span>${free==null?'':'<span>'+amount(free)+t(' libres',' free')+'</span>'}
    <div class="buttons35">${rows.some(r=>['downloading','queued'].includes(r.status)&&!r.stopping)?btn('pause_all',t('Tout suspendre','Pause all')):''}${rows.some(r=>r.status==='paused')?btn('resume_all',t('Tout reprendre','Resume all')):''}${past.length?btn('clear',t('Effacer l’historique','Clear history'),'','quiet35'):''}</div></div>
    ${group(t('File de téléchargement','Queue'),shown.filter(r=>!history(r)))}${group(t('À vérifier','Needs attention'),shown.filter(r=>r.status==='error'))}
    ${group(t('Historique','History'),filter35==='all'?completed.slice(0,3):completed)}
    ${filter35==='all'&&completed.length>3?'<button class="btn small" id="past453">'+t('Tout l’historique','Full history')+' ('+completed.length+')</button>':''}
    ${shown.length?'':`<div class="empty35">${icon}<h3>${rows.length?t('Aucun résultat','No results'):t('La file est vide','No downloads yet')}</h3><p>${rows.length?t('Change le filtre pour retrouver les autres transferts.','Change the filter to see other transfers.'):t('Ajoute un lien HTTPS ou choisis un mod dans le catalogue.','Add an HTTPS link or pick a mod from the catalog.')}</p>${rows.length?'':btn('browse',t('Explorer les mods','Browse mods'))}</div>`}`
 }
 function panel(){
   const limit=Number(state.care?.limit)||0;
   return `<div class="manager35" translate="no">
    <div class="heading35"><div><h2>${t('Téléchargements','Downloads')}</h2><p>${t('Trois transferts simultanés. Les archives sont importées sans lancer les jeux.','Three simultaneous transfers. Games are imported but never launched.')}</p></div><button class="btn primary" data-action="direct-download">${t('+ Ajouter un lien','+ Add link')}</button></div>
    <div class="filters35"><label>${t('Afficher','Show')}<select id="qfilter35">${Object.entries({all:t('Tout','All'),pending:t('File','Queue'),error:t('À vérifier','Needs attention'),past:t('Historique','History')}).map(([k,v])=>`<option value="${k}" ${filter35===k?'selected':''}>${v}</option>`).join('')}</select></label>
    <label>${t('Limite par transfert','Limit per transfer')}<select id="qlimit35">${[0,1,2,5,10,20,50].map(n=>`<option value="${n}" ${n===limit?'selected':''}>${n?n+t(' Mio/s',' MiB/s'):t('Illimitée','Unlimited')}</option>`).join('')}</select></label></div>
    <p id="status35" role="status">${journal3.offline?t('Hors ligne. La reprise nécessite une connexion.','Offline. Go online to resume.') : ''}</p>
    <section id="removals469">${removalPanel()}</section><div id="download-list">${list(state.downloads||[])}</div></div>`
 }
 function paint(){
   badge();
   const box=$('#download-list');if(!box)return;
   const rows=state.downloads||[],shape=structure(rows);
   if(box._shape35===shape){updateMeters(box,rows);return}
   if(pressing){deferred=true;return}
   const focus=box.contains(document.activeElement)?document.activeElement:null;
   const html=list(rows);
   if(focus){
     const key=focus.dataset.q35||focus.dataset.action;const job=focus.closest('[data-job]')?.dataset.job;
     if(!key&&!focus.href)return;
     box.innerHTML=html;
     const match=Array.from(box.querySelectorAll('button,a')).find(b=>job===b.closest('[data-job]')?.dataset.job&&(key?(b.dataset.q35||b.dataset.action)===key&&b.dataset.id===focus.dataset.id:b.href===focus.href));
     (match||[...box.querySelectorAll('[data-job]')].find(x=>x.dataset.job===job)?.querySelector('button')||$('#qfilter35'))?.focus({preventScroll:true})
   }else box.innerHTML=html;
   box._shape35=shape;
 }
 const statusText=text=>{const box=$('#status35');if(box)box.textContent=text};
 async function sync(){
   const key=++serial;
   try{
    const next=await request('/api/downloads');if(key!==serial)return;
    const rows=next.downloads||[];
    const imported=rows.some(r=>r.status==='done'&&r.mod_id&&(!getMod(r.mod_id)||getMod(r.mod_id).uninstalled)&&!(state.downloads||[]).some(a=>a.id===r.id&&a.status==='done'));
    if(imported){
      const prior=state,revision=revision31;
      const update=await request('/api/state',undefined,prior.catalog_rev&&Array.isArray(prior.catalog)?{'X-Doki-Catalog':prior.catalog_rev}:{});
      if(key!==serial||revision!==revision31||prior!==state)return;
      if(!update.catalog&&update.catalog_rev===prior.catalog_rev)update.catalog=prior.catalog;
      state=update;syncEdition();
      if(view==='library'&&!dialog.open)paintLibrary();
      if(!dialog.open&&$('#catalog-results'))$('#catalog-results').innerHTML=catalogResults();
    }
    state.downloads=rows;free=next.free;state.care={...state.care,limit:next.limit};
    const select=$('#qlimit35');if(select&&document.activeElement!==select)select.value=String(next.limit??0);
    paint()
   }catch(e){if(key===serial)statusText(e.message)}
 }
 async function act(action,id='',extra={}){
   if(lock)return;
   lock=true;serial++;statusText('');
   try{
     if(action==='browse'){navigate('discover');switchTab('discover','catalog');return}
     if(['confirm','cancel'].includes(action))await request('/api/download-'+action,{id});
     else await request('/api/download-control',{action,id,...extra});
     if(['resume','retry','resume_all','confirm'].includes(action)){filter35='all';if($('#qfilter35'))$('#qfilter35').value='all'}
   }catch(e){statusText(e.message)}
   finally{await sync();lock=false}
 }
 document.addEventListener('click',ev=>{
   if(ev.target.closest('#past453')){
     pressing=false;filter35='past';
     const select=$('#qfilter35');select.value=filter35;select.focus();paint()
   }
 },true);
 window.queue35={uninstall,pendingRemoval,openQueue,panel,badge,sync,act,added(){filter35='all';if($('#qfilter35'))$('#qfilter35').value='all';return sync()}};
 document.addEventListener('pointerdown',e=>{pressing=!!e.target.closest('#download-list')});
 for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,()=>{
   pressing=false;
   if(deferred){deferred=false;requestAnimationFrame(paint)}
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!lock)sync()});
 document.addEventListener('keydown',e=>{if(e.ctrlKey&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='j'&&!dialog.open&&!busy){e.preventDefault();navigate('downloads')}});
 document.addEventListener('click',e=>{const b=e.target.closest('[data-q35]');if(b&&!b.disabled)act(b.dataset.q35,b.dataset.id)});
 document.addEventListener('change',e=>{
   if(e.target.id==='qfilter35'){filter35=e.target.value;paint()}
   if(e.target.id==='qlimit35')act('limit','',{limit:Number(e.target.value)})
 });
 setInterval(async()=>{
   if(lock||polling||(document.hidden&&!window.dokiNative40)||busy||(dialog.open&&!window.dokiNative40)||!(state.downloads||[]).some(active))return;
   polling=true;try{await sync()}finally{polling=false}
 },1050);
 badge()
})();
