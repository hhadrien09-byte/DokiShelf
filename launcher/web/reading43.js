'use strict';
(()=>{
 const t=tr,e=esc,opts=()=>prefs31().play40||{},post=(action,id)=>request('/api/reading43',{action,id});
 const hidden=m=>Array.isArray(prefs31().hidden43)&&prefs31().hidden43.includes(m.id);
 const button=(key,label,id='')=>`<button type="button" class="btn" data-read43="${key}" data-mid="${e(id)}">${label}</button>`;
 const buttons=m=>button('hide',hidden(m)?t('Réafficher','Unhide'):t('Masquer','Hide'),m.id);
 const root=document.documentElement;
 const playing=()=>root.classList.toggle('onStage43',!!window.dokiInGame40);
 window.addEventListener('dokiGameState40',playing);
 function sync(){
   window.desk44?.sync();
   const o=opts();window.dokiDuck43=!!o.duck43;
   root.classList.toggle('spoilers43',!!o.spoilers43);
   root.classList.toggle('quiet43',!!o.quiet43);playing()
 }
 const warmed=new Set();
 function home(last,first){
   sync();
   const o=opts(),area=content.querySelector('.jacket34');
   if(first&&!first.running&&o.warm43&&!warmed.has(first.id)){
     warmed.add(first.id);
     setTimeout(()=>{if(opts().warm43&&!busy&&!state.mods.some(m=>m.running))post('warm',first.id).catch(()=>{})},1600)
   }
   if(!last||!area||!o.preview43||o.spoilers43||prefs31().private40)return;
   request('/api/last-save',{id:last.id}).then(r=>{
     if(!area.isConnected||!r.image||!opts().preview43||opts().spoilers43||prefs31().private40)return;
     const img=new Image();img.className='scene43';img.alt='';
     img.onload=()=>{if(area.isConnected){area.replaceChildren(img);area.classList.add('still43')}};
     img.src=r.image
   }).catch(()=>{})
 }
 const size=n=>n>=1073741824?(n/1073741824).toFixed(2)+' GiB':Math.ceil(n/1048576)+' MiB';
 const health=async(msg='')=>{
   pop3(t('Espace et performances','Storage and performance'),'<section id="health43" aria-live="polite">'+t('Lecture des dossiers…','Reading folders…')+'</section>');
   const box=$('#health43');
   let data;
   try{data=await request('/api/health43',{action:'list'})}catch(err){box.textContent=err.message;return}
   if(!box.isConnected)return;
   const issues={archive:t('Archivé','Archived'),base:t('Base DDLC requise','Base DDLC needed'),exe:t('Exécutable absent','Missing executable'),missing:t('Dossier absent','Missing folder'),resources:t('Ressources manquantes','Missing assets'),access:t('Accès limité','Access limited'),mismatch:t('Moteur à vérifier','Check runtime'),conflict:t('Sauvegardes partagées possibles','Potential shared saves'),render:t('Erreurs graphiques répétées','Repeated rendering errors')};
   const names=new Map(data.mods.map(m=>[m.id,m.title]));
   const title=t('Mesure du dernier journal disponible. Les doublons sont des pistes à vérifier.','Measured from available logs. Duplicate matches are tentative.');
   box.innerHTML=`<div class="summary43"><strong>${data.partial?'≥ ':''}${size(data.bytes)}</strong><span>${data.mods.length} mods · ${data.duplicateGroups} ${t('groupes de doublons possibles','possible duplicate groups')}</span></div>
    <p>${e(msg||title)} ${data.partial?t('Analyse partielle.','Partial scan.'):''}</p>
    <div class="sort43"><input type="search" aria-label="${t('Filtrer par titre','Filter by title')}" placeholder="${t('Rechercher un mod','Find a mod')}"><select aria-label="${t('Trier','Sort')}">${options31({size:t('Plus volumineux','Largest first'),slow:t('Démarrages mesurés','Measured startups'),issue:t('À vérifier','Review'),dup:t('Doublons possibles','Possible duplicates')},'size')}</select></div><div class="rows43"></div>`;
   function draw(){
     const q=norm31(box.querySelector('input').value),sort=box.querySelector('select').value;
     const list=data.mods.filter(m=>norm31(m.title).includes(q)&&(sort==='dup'?m.duplicates.length:sort==='issue'?m.issues.length||m.partial:sort==='slow'?m.startupMs!=null:true));
     list.sort((a,b)=>sort==='slow'?b.startupMs-a.startupMs:b.bytes-a.bytes);
     box.querySelector('.rows43').innerHTML=list.map(m=>{
       const note=[m.engine,window.desk44.timer(m.id),m.startupMs==null?'':t('Démarrage ','Startup ')+(m.startupMs/1000).toFixed(2)+' s',...m.issues.map(k=>issues[k]||k),m.duplicates.length?t('Proche de ','Similar to ')+m.duplicates.map(x=>names.get(x)).join(', '):''].filter(Boolean).join(' · ');
       return `<div class="record43"><div><strong translate="no">${e(m.title)}</strong><small>${e(note)}</small><meter min="0" max="${Math.max(data.bytes,1)}" value="${m.bytes}" aria-label="${e(m.title)}"></meter></div><span>${m.partial?'≥ ':''}${size(m.bytes)}</span>${m.repairable?button('repair',t('Compléter','Repair'),m.id):''}</div>`
     }).join('')||'<p>'+t('Aucun résultat','No results')+'</p>'
   }
   box.oninput=draw;draw()
 };
 document.addEventListener('click',async ev=>{
   const b=ev.target.closest('[data-read43]');if(!b)return;
   const k=b.dataset.read43,id=b.dataset.mid;
   try{
     if(k==='health')await health();
     if(k==='repair'){
       b.disabled=true;
       const r=await request('/api/health43',{action:'repair',id});
       if(b.isConnected&&dialog.open)await health(t('Ressources rétablies','Assets restored')+' · '+r.fixed)
     }
     if(k==='hide'){
       const m=getMod(id);if(!m)return;
       const set=new Set(prefs31().hidden43||[]);if(set.has(id))set.delete(id);else set.add(id);
       await save31('hidden43',[...set]);
       b.textContent=hidden(m)?t('Réafficher','Unhide'):t('Masquer','Hide');
       if(view==='library')library();if(view==='home')home31();
       if(hidden(m))toast(t('Retrouve ce mod dans Collections → Masqués.','Find this mod under Collections → Hidden.'))
     }
   }catch(err){toast(err.message,true)}finally{b.disabled=false}
 });
 window.reading43={home,buttons,hidden,sync};
})();
