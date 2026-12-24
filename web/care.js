'use strict';
(()=>{
 const post=(action,data={})=>request('/api/care',{action,...data});
 const b=(a,id,l,primary=false)=>`<button class="btn ${primary?'primary':''}" data-care="${a}" data-key="${esc(id)}">${l}</button>`;
 const size=n=>n>=1073741824?(n/1073741824).toFixed(1)+' GiB':Math.ceil(n/1048576)+' MiB';
 const opt=(items,v,unit)=>items.map(n=>`<option value="${n}" ${n===v?'selected':''}>${n?n+unit:unit?tr('Illimité','Unlimited'):tr('Désactivé','Off')}</option>`).join('');
 let running=false,detail='',selected='';
 window.careView=async()=>{
  const shell=document.createElement('div');shell.className='care-view';content.replaceChildren(shell);
  shell.innerHTML='<p role="status">'+tr('Lecture des dossiers…','Reading folders…')+'</p>';
  try{
   const {mods,trash,copies,options:o,free,path}=await post('list');
   if (!shell.isConnected)return;
   const messages={archive:tr('Archivé','Archived'),base:tr('Base DDLC requise','DDLC base needed'),exe:tr('Exécutable absent','Missing executable'),missing:tr('Dossier absent','Missing folder'),resources:tr('Ressources DDLC à compléter','Missing DDLC resources'),access:tr('Accès impossible','Cannot read folder')};
   const row=(title,desc,buttons)=>`<div class="care-row"><div><strong>${esc(title)}</strong><small>${esc(desc)}</small></div><div class="care-buttons">${buttons}</div></div>`;
   const card=(title,body)=>`<section class="settings-card"><h2>${title}</h2>${body}</section>`;
   const id=mods.some(m=>m.id===selected)?selected:mods[0]?.id;
   const m=mods.find(x=>x.id===id);
   const risks=mods.filter(x=>x.conflicts.length||x.issues.length||x.related.length);
   const note=x=>[...x.issues.map(i=>messages[i]),x.conflicts.length?tr('Sauvegardes partagées possibles avec ','Possible shared saves with ')+x.conflicts.join(', '):'',x.related.length?tr('Même titre • ','Same title • ')+x.related.join(', '):''].filter(Boolean).join(' · ');
   const date=t=>new Date(t*1000).toLocaleString(english()?'en':'fr');
   shell.innerHTML=`
    <div class="care-row"><div><strong>${size(free)} ${tr('libres','free')}</strong><details class="loc32"><summary>${tr('Dossier local','Local folder')}</summary><small>${esc(path)}</small></details></div><div class="care-buttons">${window.desk44.button('storage',tr('Gérer les fichiers','Manage files'))}<button class="btn" data-read43="health">${tr("Espace et performances","Storage and performance")}</button><button class="btn" data-safety40="open">${tr("Protection","Protection")}</button>${b('summary','',tr('Rapport anonyme','Anonymous report'))}${b('vault','',tr('Ouvrir le coffre','Open vault'))}</div></div>
    <div class="care-pair">
    ${card(tr('Protection des parties','Save protection'),`<p>${tr('Copier game/saves avant lancement et avant import d’une version du même mod identifié au catalogue. Les copies manuelles restent intactes. AppData est exclu.','Copy game/saves before launch and before importing another version of the same catalog entry. Manual backups stay intact. AppData is excluded.')}</p><label>${tr('Copies automatiques','Automatic copies')} <select id="care-keep">${opt([0,3,5,10],o.keep,'')}</select></label>`)}
    ${card(tr('Téléchargements','Downloads'),`<p>${tr('Jusqu’à 20 tâches, dont trois transferts simultanés. La reprise dépend du serveur.','Up to 20 jobs, with three simultaneous transfers. Resume depends on server support.')}</p><label>${tr('Limite par transfert','Limit per transfer')} <select id="care-limit">${opt([0,1,2,5,10,20,50],o.limit,' MiB/s')}</select></label>`)}
    </div>
    <div role="status" class="care-feedback">${esc(detail)}</div>
    ${card(tr('Diagnostic local','Local diagnostics'),`<p>${tr('Analyse statique des fichiers lisibles. Un script compilé peut masquer la version ou le dossier de sauvegarde.','Static review of readable files. Compiled scripts may hide the engine version or save folder.')}</p>${risks.map(x=>row(x.title,note(x),b('select',x.id,tr('Examiner','Review')))).join('')||'<p>'+tr('Aucune alerte détectée.','No warnings found.')+'</p>'}`)}
    ${card(tr('Versions locales','Local versions'),`<p>${tr('Crée une copie vérifiée avant de modifier un mod. La restauration ajoute une version distincte. La réparation rétablit uniquement les fichiers absents, hors sauvegardes et caches.','Create a verified copy before changing a mod. Restore adds a separate version. Repair only replaces missing files, excluding saves and caches.')}</p>
    ${m?`<select id="care-mod" aria-label="Mod">${mods.map(x=>`<option value="${esc(x.id)}" ${id===x.id?'selected':''}>${esc(x.title)} · ${esc(x.source)}</option>`).join('')}</select>
    ${row(m.version||m.source,'Ren’Py '+(m.engine||'?')+' · '+tr('Sauvegardes','Saves')+' '+(m.save||'?'),b('checkpoint',id,tr('Créer une copie','Create copy'),true))}`:'<p>'+tr('Aucun mod actif.','No active mods.')+'</p>'}
    ${copies.filter(c=>c.mid===id||!mods.some(x=>x.id===c.mid)).map(c=>row(c.title+' · '+date(c.time),c.source+' · '+size(c.bytes),(id===c.mid?b('verify',c.id,tr('Vérifier','Verify'))+b('repair',c.id,tr('Réparer','Repair')):'')+b('clone',c.id,tr('Restaurer en copie','Restore as copy'))+b('export',c.id,tr('Exporter','Export')))).join('')}`)}
    ${card(tr('Corbeille','Recycle bin'),`<p>${tr('Les fichiers restent à leur emplacement. Aucune suppression automatique.','Files stay in place. Nothing is deleted automatically.')}</p>${trash.map(x=>row(x.title,date(x.time),b('recover',x.id,tr('Restaurer','Restore')))).join('')||'<p>'+tr('Corbeille vide.','Recycle bin empty.')+'</p>'}`)}`;
   const find=k=>shell.querySelector('#care-'+k);
   const report=msg=>{detail=msg; shell.querySelector('.care-feedback').textContent=msg;};
   async function run(action,id){
    if(running)return;
    if(action==='summary'){
      const data={version:appVersion(),mods:mods.length,base:!!state.base_ready,offline:!!journal3.offline,issues:Object.fromEntries(Object.keys(messages).map(key=>[key,mods.filter(x=>x.issues.includes(key)).length])),shared_saves_possible:mods.filter(x=>x.conflicts.length).length,versions:copies.length,automatic_backups:o.keep,storage_below_2_GiB:free<2147483648};
      const text=JSON.stringify(data,null,2);
      pop3(tr('Rapport anonyme','Anonymous report'),`<div class="check32"><p>${tr('Aperçu complet du fichier. Aucun envoi automatique. Les titres, chemins, notes et identifiants sont exclus.','Full file preview. Nothing is sent automatically. Titles, paths, notes and IDs are excluded.')}</p><pre>${esc(text)}</pre><button id="report32" class="btn primary">${tr('Enregistrer le rapport','Save report')}</button></div>`);
      $('#report32').onclick=()=>downloadBlob(new Blob([text],{type:'application/json'}),'DokiShelf-diagnostic.json');return;
    }
    if(action==='vault'){navigate('vault');return;}
    if(action==='select'){selected=id;detail='';await window.careView();document.getElementById('care-mod')?.focus();return;}
    if(['checkpoint','repair','clone'].includes(action)&&!confirm({checkpoint:tr('Copier tous les fichiers de ce mod ?','Copy all files from this mod?'),repair:tr('Rétablir les fichiers manquants de cette copie de confiance ?','Restore missing files from this trusted backup?'),clone:tr('Ajouter une copie distincte ? Les sauvegardes AppData peuvent rester partagées.','Add a separate copy? AppData saves may still be shared.')}[action]))return;
    let folder='';
    if(action==='export'){
      folder=prompt(tr('Chemin absolu du dossier de destination existant sur ton disque','Absolute path to an existing folder on your drive'))?.trim();
      if(!folder||!confirm(tr('Exporter le mod complet, tes notes et les sauvegardes locales en clair ? Un dossier synchronisé peut les envoyer vers ton fournisseur.','Export the entire mod, your notes and local saves without encryption? A synced folder may upload them to your provider.')+'\n'+folder))return;
    }
    running=true;
    const fields=[...shell.querySelectorAll('button,select')];
    fields.forEach(x=>x.disabled=true);
    report(tr('Opération en cours…','Working…'));
    try{
     const result=await post(action,{id,path:folder,keep:+find('keep').value,limit:+find('limit').value});
     if(result.id)selected=result.id;
     detail=result.destination?tr("Copie vérifiée • ","Verified copy • ")+result.destination:result.checked!==undefined?[tr('Vérifiés','Checked')+' '+result.checked,tr('Absents avant vérification','Missing before check')+' '+result.missing,tr('Modifiés','Changed')+' '+result.changed,tr('Rétablis','Repaired')+' '+result.fixed,...result.examples].join(' · '):tr('Opération terminée.','Done.');
     toast(detail.slice(0,120));
     if(shell.isConnected)await refresh(true);
    }catch(e){report(e.message);toast(e.message,true);}
    finally{running=false;fields.forEach(x=>x.disabled=false);}
   }
   shell.onclick=e=>{const target=e.target.closest('[data-care]');if(target)run(target.dataset.care,target.dataset.key)};
   shell.onchange=e=>e.target===find('mod')?run('select',e.target.value):run('settings','');
  }catch(e){shell.textContent=e.message;}
 };
})();
