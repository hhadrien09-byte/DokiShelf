'use strict';
(()=>{
 const t=tr,e=esc,defaults={library:'F9',panel:'Shift+Tab',shot:'F12'},keys=['F6','F7','F8','F9','F10','F12','Shift+Tab'];
 const format=k=>k==='Shift+Tab'?t('Maj + Tab','Shift + Tab'):k;
 function current(){
   const p=window.dokiNative44&&prefs31().keys44;
   const values=Object.keys(defaults).map(k=>p?.[k]);
   return new Set(values).size===3&&values.every(x=>keys.includes(x))?Object.fromEntries(Object.keys(defaults).map(k=>[k,p[k]])):{...defaults}
 }
 const key=name=>format(current()[name]);
 const match=(ev,name)=>!ev.ctrlKey&&!ev.altKey&&!ev.metaKey&&!ev.repeat&&(ev.shiftKey?'Shift+':'')+ev.key===current()[name];
 function sync(){
   window.dokiKeys44=current();
   for(const sel of document.querySelectorAll('[data-key44]'))sel.value=window.dokiKeys44[sel.dataset.key44];
 }
 const button=(k,label,id='')=>`<button type="button" class="btn" data-desk44="${k}" data-mid="${e(id)}">${label}</button>`;
 function settings(){
   const labels={library:t('Jeu ↔ Bibliothèque','Game ↔ Library'),panel:t('Carnet du jeu','Game notebook'),shot:t('Capture d’écran','Screenshot')};
   return `<section class="settings-card keymap44"><header><h2>${t('Raccourcis en jeu','In-game shortcuts')}</h2>${window.dokiNative44?button('reset',t('Par défaut','Reset')):''}</header>
    <div>${Object.entries(labels).map(([k,label])=>`<label>${label}<select data-key44="${k}" ${window.dokiNative44?'':'disabled'}>${options31(Object.fromEntries(keys.map(v=>[v,format(v)])),current()[k])}</select></label>`).join('')}</div>
    <label class="shutter457"><input type="checkbox" class="switch" id="shutter457" ${prefs31().shotSound457!==false?'checked':''}>${t('Son après une capture réussie','Shutter sound after a successful screenshot')}</label>
    <small>${window.dokiNative44?t('F11 garde le plein écran. Choisir une touche déjà attribuée échange les deux raccourcis.','F11 toggles full screen. Choosing a key already in use swaps the shortcuts.'):t('Installe le composant Windows 4.4 pour modifier ces raccourcis.','Install the 4.4 Windows component to customize shortcuts.')}</small></section>`
 }
 let saving=false;
 async function assign(k,v){
   if(saving||!window.dokiNative44)return;
   const next=k?current():{...defaults};
   if(k){
     if(!Object.hasOwn(defaults,k)||!keys.includes(v))return;
     const other=Object.keys(next).find(x=>next[x]===v);
     if(other)next[other]=next[k];
     next[k]=v
   }
   saving=true;
   const controls=[...document.querySelectorAll('.keymap44 :is(select,button)')];controls.forEach(b=>b.disabled=true);
   try{await save31('keys44',next);fetch('/api/version?window42=sync',{cache:'no-store'}).catch(()=>{})}
   catch(err){toast(err.message,true)}
   finally{saving=false;sync();controls.forEach(b=>b.disabled=false)}
 }
 document.addEventListener('change',async ev=>{
   const box=ev.target;if(box.id!=='shutter457')return;
   box.disabled=true;
   try{await save31('shotSound457',box.checked)}
   catch(err){box.checked=!box.checked;toast(err.message,true)}
   finally{box.disabled=false}
 });
 document.addEventListener('change',ev=>{if(ev.target.dataset.key44)assign(ev.target.dataset.key44,ev.target.value)});
 let opening;
 function start(id){opening={id,at:performance.now()}}
 function shown(){
   const m=opening&&getMod(opening.id);
   if(!m||!window.dokiInGame40||!m.game_pid||m.game_pid!==window.dokiPid40)return;
   const ms=Math.round(performance.now()-opening.at);opening=null;
   if(ms<=0||ms>180000||prefs31().private40)return;
   const times={...prefs31().timing44};times[m.id]=[ms,...(Array.isArray(times[m.id])?times[m.id]:[])].slice(0,5);
   save31('timing44',times).catch(()=>{})
 }
 window.addEventListener('dokiGameState40',shown);
 function timer(id){
   const times=prefs31().timing44?.[id];
   if(!Array.isArray(times)||!times.length||!Number.isFinite(times[0]))return '';
   const sec=n=>(n/1000).toLocaleString(english()?'en':'fr',{maximumFractionDigits:1})+' s';
   const prev=times.slice(1).filter(Number.isFinite);
   const avg=prev.reduce((a,b)=>a+b,0)/prev.length;
   return t('Clic → fenêtre ','Click → window ')+sec(times[0])+(prev.length>=2&&times[0]>avg*1.5&&times[0]-avg>2000?t(' · plus lent que d’habitude',' · slower than usual'):'')
 }
 function hang(){
   for(const b of dock316.querySelectorAll('[data-resume316]')){
     const m=getMod(b.dataset.resume316),hung=!!window.dokiHung44&&m?.game_pid===window.dokiHung44;
     b.classList.toggle('hung44',hung);
     b.querySelector('b').textContent=hung?t('Jeu sans réponse','Game not responding'):t('Reprendre','Resume');
   }
 }
 window.addEventListener('dokiHang44',ev=>{
   hang();
   if(ev.detail?.hung)toast(t('Le jeu ne répond plus. Tu peux patienter sans fermer ta partie.','The game stopped responding. You can wait without closing it.'),true)
 });
 const api=(action,id)=>request('/api/storage44',{action,id});
 const size=n=>n>=1073741824?(n/1073741824).toFixed(2)+' GiB':n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KiB';
 let running=false;
 async function storage(id='',message=''){
   if(running||dialog.open&&editDirty)return;
   pop3(t('Stockage des mods','Mod storage'),'<section id="storage44" aria-live="polite">'+t('Lecture des dossiers…','Reading folders…')+'</section>');
   const box=$('#storage44');
   let data;
   try{data=await api('list')}catch(err){box.textContent=err.message;return}
   if(!box.isConnected||!dialog.open)return;
   box.innerHTML=`<div class="summary43"><strong>${size(data.cacheBytes)}</strong><span>${t('de cache Ren’Py','of Ren’Py cache')}</span></div>
    <p>${t('Compresser conserve une archive locale avec les sauvegardes. Jouer réinstalle le mod. Les parties dans AppData restent en place.','Compressing keeps a local archive with saves. Play reinstalls the mod. AppData saves stay in place.')}</p>
    <div class="sort43"><input type="search" aria-label="${t('Titre du mod','Mod title')}" placeholder="${t('Rechercher un mod','Find a mod')}"><select aria-label="${t('Afficher','Show')}">${options31({all:t('Tous les mods','All mods'),cache:t('Cache nettoyable','Removable cache'),archive:t('Compressés','Compressed')},'all')}</select></div>
    <small role="status">${e(message)}</small><div class="rows43"></div>`;
   const input=box.querySelector('input'),list=box.querySelector('.rows43');
   if(id)input.value=getMod(id)?.title||'';
   const draw=()=>{
     const mode=box.querySelector('select').value;
     list.innerHTML=data.mods.filter(m=>norm31(m.title).includes(norm31(input.value))&&(mode==='cache'?m.canClean:mode==='archive'?m.archived:true)).sort((a,b)=>b.cacheBytes-a.cacheBytes||a.title.localeCompare(b.title)).map(m=>{
       const status=m.active?t('En jeu','Running'):m.uninstalled?t('Désinstallé','Uninstalled'):m.archived?t('Archive locale','Local archive'):m.cacheCount?size(m.cacheBytes)+t(' de cache',' cache'):t('Installé','Installed');
       return `<article class="record43"><div><strong translate="no">${e(m.title)}</strong><small>${e([status,timer(m.id)].filter(Boolean).join(' · '))}</small></div>
       ${m.canClean?button('clean',t('Vider le cache','Clear cache'),m.id):''}${m.canRestore?button('restore',t('Réinstaller','Reinstall'),m.id):m.canArchive?button('archive',t('Compresser','Compress'),m.id):''}</article>`
     }).join('')||'<p>'+t('Aucun mod à afficher.','No mods to display.')+'</p>'
   };
   box.oninput=draw;draw()
 }
 async function operate(k,id,b){
   const box=b.closest('#storage44');if(!box||running)return;
   const row=b.closest('article');
   if(k!=='restore'&&!b.dataset.confirm44){
     row.querySelectorAll('button').forEach(el=>el.remove());
     const note=document.createElement('small');note.textContent=k==='clean'?t('Le prochain lancement pourra être plus long.','The next launch may take longer.'):t('Une archive vérifiée sera conservée sur ce PC.','A verified archive will remain on this PC.');
     row.firstElementChild.append(note);row.insertAdjacentHTML('beforeend',button('cancel',t('Annuler','Cancel'))+button(k,t('Confirmer','Confirm'),id));
     row.lastElementChild.dataset.confirm44='yes';row.lastElementChild.focus();return
   }
   running=true;box.inert=true;
   const info=box.querySelector(':scope > small');
   info.textContent=t('Opération en cours…','Working…');
   try{
     const r=await api(k,id);
     const msg=k==='restore'?t('Mod réinstallé.','Mod reinstalled.'):t('Espace libéré · ','Space freed · ')+size(Math.max(0,r.savedBytes));
     const q=box.querySelector('input').value,filter=box.querySelector('select').value;
     await refresh(false);running=false;
     if(!box.isConnected||!dialog.open){toast(msg);return}
     await storage('',msg);
     const next=$('#storage44');
     if(next?.querySelector('input')){next.querySelector('input').value=q;next.querySelector('select').value=filter;next.oninput()}
   }catch(err){info.textContent=err.message}
   finally{box.inert=false;running=false}
 }
 document.addEventListener('click',ev=>{
   const b=ev.target.closest('[data-desk44]');if(!b)return;
   const k=b.dataset.desk44,id=b.dataset.mid;
   if(k==='reset')assign();
   if(k==='storage')storage(id);
   if(k==='cancel')b.closest('#storage44')?.oninput();
   if(['archive','clean','restore'].includes(k))operate(k,id,b);
   if(k==='copies'){closeDlg();window.focusCopies44(id)}
 });
 window.desk44={key,match,settings,sync,hang,start,shown,timer,button};
 // The first state request can finish before the last deferred scripts load.
 sync();
 window.addEventListener('load',sync,{once:true});
})();
