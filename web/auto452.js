'use strict';
(()=>{
 const t=tr;
 let editing=null,timer,job=null,pending=new Map();
 const saving=()=>t('Enregistrement…','Saving…'),saved=()=>t('Enregistré','Saved');
 function show(node,msg,failed=false){
   if(!node?.isConnected)return;
   node.textContent=msg;node.classList.toggle('failed452',failed);node.setAttribute('role','status')
 }
 function start(id){
   const b=$('[data-action=save-edit]');if(!b)return;
   editing={id,b,previous:editFields452(id),initial:state,edited:new Set(),grid:content.querySelector('#mod-results .mod-grid')};
   b.classList.add('auto452');show(b,t('Sauvegarde auto','Autosave'));
 }
 async function mod(){
   const item=editing;
   if(!item||activeEdit!==item.id||!item.b.isConnected)return;
   const invalid=dialog.querySelector('#mod-edit-body input:invalid');
   if(invalid)throw Error(invalid.validationMessage);
   const fields=editFields452(item.id);
   const delta={id:item.id};
   for(const k of Object.keys(fields))if(JSON.stringify(fields[k])!==JSON.stringify(item.previous[k]))delta[k]=fields[k];
   if(Object.keys(delta).length>1){
     const result=await request('/api/edit',delta);
     for(const k of Object.keys(delta))if(k!=='id')item.edited.add(k);
     item.previous=fields;revision31++;
     const m=getMod(item.id);
     if(m&&result.edited)Object.assign(m,result.edited);
     if(m&&item===editing&&item.b.isConnected){
       const status=dialog.querySelector('.edit-status'),title=dialog.querySelector('.edit-identity h2');
       if(title&&delta.title){title.textContent=m.title;dialog.setAttribute('aria-label',m.title)}
       if(status&&('status' in delta||'tier' in delta)){
         status.querySelectorAll(':scope > .tag').forEach(el=>el.remove());
         status.insertAdjacentHTML('afterbegin',statusTag(m)+tierTag(m))
       }
     }
     if(item===editing&&item.b.isConnected&&result.edited?.personal?.completed_date&&fields.status==='Terminé'&&!fields.personal.completed_date&&!$('#personal-date').value){
       item.previous.personal.completed_date=$('#personal-date').value=result.edited.personal.completed_date
     }
   }
 }
 function schedule(k,b,run,ms){
   pending.set(k,{b,run});
   show(b,saving());clearTimeout(timer);
   timer=setTimeout(()=>flush().catch(()=>{}),ms)
 }
 async function drain(){
   while(pending.size){
     const [k,item]=pending.entries().next().value;
     try{await item.run()}
     catch(err){
       if(pending.get(k)!==item)continue;
       show(item.b,t('Erreur · Réessayer','Error · Retry'),true);toast(err.message,true);throw err
     }
     if(pending.get(k)===item){
       pending.delete(k);if(k==='mod')editDirty=false;
       show(item.b,saved())
     }
   }
 }
 async function flush(){
   clearTimeout(timer);
   while(pending.size||job){
     if(!job)job=drain().finally(()=>{job=null});
     await job
   }
 }
 function edit(ms=450){
   if(!editing||editing.id!==activeEdit||!editing.b.isConnected)return;
   editDirty=true;schedule('mod',editing.b,mod,ms)
 }
 function input(ev){
   const el=ev.target;
   if(ev.isComposing)return;
   const ms=ev.type==='change'?0:450;
   if(el.closest('#mod-edit-body')&&el.matches('input,textarea,select')&&!el.matches('[data-percent40]'))edit(ms);
   else if(el.matches('[data-look]')){
     const look=readLook31(),b=$('[data-cmd=saveLook]');
     schedule('look',b,async()=>{await save31('look',look);applyLook31(state.appearance);preview31=null;playMusic31()},ms)
   }else if(el.closest('form[data-form=identity]')){
     const form=el.form,b=form.querySelector('button[type=submit]')||form.querySelector('button');
     const nick=form.elements.nick.value.trim()||form.elements.nick.defaultValue,motto=form.elements.motto.value.trim();
     schedule('profile',b,async()=>{
       if(!form.elements.nick.value.trim()&&document.activeElement!==form.elements.nick)form.elements.nick.value=nick;
       await save31('memIdentity',{...prefs31().memIdentity,nick,motto});
       if(form.isConnected){form.elements.nick.defaultValue=nick;
          const h=$('.me-pass h2'),p=$('.me-pass h2+p');
          if(h)h.textContent=nick;
          if(p)p.textContent=motto;else if(h&&motto){const line=document.createElement('p');line.textContent=motto;h.after(line)}
          renderSidebar()
       }
     },ms)
   }
 }
 document.addEventListener('input',input);document.addEventListener('change',input);
 document.addEventListener('compositionend',input);
 const repeat=new WeakSet();
 document.addEventListener('click',ev=>{
   const b=ev.target.closest('button,[data-view],[role=button]');
   if(!b||repeat.has(b))return;
   if(b.matches('[data-action=reset-overrides],[data-action=use-detail-average],[data-action=add-ending]')){queueMicrotask(()=>edit(0));return}
   if(b.matches('[data-action=save-edit]')){
     ev.preventDefault();ev.stopImmediatePropagation();
     if(!pending.size&&!job)closeDlg();
     else flush().then(()=>closeDlg()).catch(()=>{try{editFields452(activeEdit,true)}catch{}});return
   }
   if(!pending.size&&!job)return;
   if(b.matches('[data-group=edit],[data-action=switch-tab][data-group=edit]'))return;
   if(!b.matches('[data-action],[data-view],[data-cmd],[data-do],[data-p40],[data-s40],[data-key],[data-read43],[data-match41],[data-mem],#close36,#quick,#shortcut319'))return;
   ev.preventDefault();ev.stopImmediatePropagation();
   flush().then(()=>{
     if(!b.isConnected)return;
     repeat.add(b);try{b.click()}finally{repeat.delete(b)}
   }).catch(()=>{
     if(b.matches('[data-action=close-dialog]')&&editing&&confirm(t('Enregistrement impossible. Abandonner les modifications non enregistrées ?','Could not save. Discard unsaved changes?'))){pending.delete('mod');closeDlg()}
   })
 },true);
 dialog.addEventListener('cancel',ev=>{
   if(!editDirty)return;
   ev.preventDefault();ev.stopImmediatePropagation();dialog.querySelector('[data-action=close-dialog]')?.click()
 },true);
 dialog.addEventListener('close',()=>{if(!dialog.open){editing=null;pending.delete('mod')}});
 document.addEventListener('change',ev=>{
   if(ev.target.matches('#lang,#skin45')&&pending.size){
     ev.stopImmediatePropagation();
     const el=ev.target;flush().then(()=>el.dispatchEvent(new Event('change',{bubbles:true}))).catch(()=>{})
   }
 },true);
 function updateCard(){
   const item=editing;
   if(!item||!item.b.isConnected||!item.grid?.isConnected||item.initial!==state||
      view!=='library'||batch31||libraryLayout!=='grid'||libraryGroup31||search||
      librarySort==='rating'||pending.size||job||!item.edited.size||
      [...item.edited].some(k=>!['notes','rating','detail_scores'].includes(k)))return false;
   const m=getMod(item.id);
   const el=item.grid.querySelector('.card-open[data-id="'+CSS.escape(item.id)+'"]')?.closest('.mod-card');
   if(!el||!m)return false;
   const meta=el.querySelector('.card-meta');
   if(!meta)return false;
   meta.querySelector('.card-score')?.remove();
   if(m.rating!=null){
      const score=document.createElement('span');
      score.className='card-score';score.textContent=m.rating+'/10';
      meta.insertBefore(score,meta.querySelector('small'));
   }
   if(item.edited.has('rating')){
     clearTimeout(scoresTimer464);scoresTimer464=setTimeout(scorePass464,160)
   }
   return true
 }
 window.auto452={start,flush,updateCard}
})();
