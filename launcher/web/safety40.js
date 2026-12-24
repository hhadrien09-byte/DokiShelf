'use strict';
(()=>{
 const api=(action,data={})=>request('/api/safety',{action,...data});
 const btn=(action,text,id='')=>`<button class="btn small" data-safety40="${action}" data-id="${esc(id)}">${esc(text)}</button>`;
 const bytes=n=>n>=1073741824?(n/1073741824).toFixed(2)+' GiB':n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KiB';
 let current=null,busy=false;
 function download(){
    const input=document.querySelector('#download-url'),notice=document.querySelector('#download-source-info');
    if(!input||!notice)return;
    let box=document.querySelector('#safe40-size');
    if(!box){
       box=document.createElement('div');box.id='safe40-size';box.className='row3';notice.after(box)
    }
    const selected=isDriveFolder(input.value.trim())?driveBrowse?.selected:null;
    const url=selected?.url||input.value.trim();
    const browser=document.querySelector('#download-browser-link');
    const hidden=!!(!url||!safeLink(url)||isDriveFolder(url)||browser&&!browser.hidden||journal3.offline);
    if(hidden!==box.hidden||box.dataset.url!==url){
      box.dataset.url=url;box.hidden=hidden;
      box.innerHTML=hidden?'':btn('size',tr('Estimer la taille','Estimate size'))+'<small role="status">'+tr('Interroge l’hébergeur sans télécharger l’archive.','Asks the host without downloading the archive.')+'</small>'
    }
    const entries=typeof driveBrowse!=='undefined'?driveBrowse?.entries||[]:[];
    for(const node of document.querySelectorAll('.drive-row [data-action="drive-select"]')){
       const item=entries[Number(node.dataset.index)],line=node.closest('.drive-row').querySelector('.drive-file-text');
       if(item?.recommended&&line&&!line.querySelector('[data-pc40]'))line.insertAdjacentHTML('beforeend',`<small data-pc40>${tr('Suggestion PC d’après le nom','PC suggestion based on filename')}</small>`)
    }
    for(const node of document.querySelectorAll('#download-links [data-action="use-download-link"]')){
       const item=downloadCandidates.find(x=>x.url===node.dataset.url);
       if(item?.recommended&&!node.dataset.pc40){node.dataset.pc40='1';node.textContent=tr('Choisir · PC probable','Choose · likely PC')}
    }
 }
 async function size(button){
    const box=button.parentElement,url=box.dataset.url,info=box.querySelector('small');
    button.disabled=true;info.textContent=tr('Vérification…','Checking…');
    try{
       const data=await api('size',{url});
       if(!button.isConnected||box.dataset.url!==url)return;
       info.textContent=data.bytes?tr('Taille annoncée · ','Reported size · ')+bytes(data.bytes)+(data.oversize?tr(' · limite de 12 Gio dépassée',' · over the 12 GiB limit'):''):tr('Taille non communiquée par l’hébergeur.','The host did not report a size.')
    }catch(error){info.textContent=error.message}
    finally{button.disabled=false}
 }
 function show(data){
    current=data;
    const {cache,keep,automatic,mods}=data;
    const crashes=mods.filter(m=>m.crash&&!m.missing),missing=mods.filter(m=>m.missing);
    const labels={base:tr('Base DDLC requise','DDLC base needed'),exe:tr('Exécutable absent','Missing executable'),missing:tr('Fichiers absents','Files missing'),resources:tr('Ressources DDLC à compléter','DDLC assets needed'),access:tr('Dossier inaccessible','Cannot read folder'),archive:tr('Archive locale','Archived')};
    const card=(title,body)=>`<section class="personal-section"><h3>${title}</h3>${body}</section>`;
    const versions=mods.filter(m=>m.catalog&&!m.missing&&mods.some(x=>x.catalog===m.catalog&&!x.missing&&x.id!==m.id));
    const pick=m=>`<option value="${esc(m.id)}">${esc(m.title)} · ${esc(m.source)} · ${esc(m.id.slice(0,6))}</option>`;
    const title=tr('Protection des parties','Save protection');
    pop3(title,`<div id="safe40-panel">
      <p class="helper-text">${tr('Copies locales de game/saves avant lancement et avant import d’une version liée au même mod du catalogue. AppData reste partagé et exclu.','Local game/saves backups before launch and before importing another version of the same catalog mod. Shared AppData is excluded.')}</p>
      <div class="row3"><strong>${keep?tr('Rotation par mod · ','Copies per mod · ')+keep:tr('Protection automatique désactivée','Automatic backups off')}</strong>
      ${btn('care',tr('Régler la rotation','Set rotation'))}${btn('vault',tr('Ouvrir le coffre','Open vault'))}</div>
      <p class="helper-text">${automatic} ${tr('copies automatiques','automatic copies')} ${data.last?' · '+esc(new Date(data.last*1000).toLocaleString()):''}</p>
      ${card(tr('Dernières sessions interrompues','Recent interruptions'),crashes.map(m=>`<div class="row3"><strong>${esc(m.title)}</strong><span>${esc(m.issues.map(x=>labels[x]||x).join(' · ')||tr('Aucun défaut structurel détecté','No structural issue detected'))}</span>
          ${window.desk44.button('copies',tr('Mes sauvegardes','My backups'),m.id)}${m.issues.includes('resources')?btn('repair-base',tr('Compléter depuis DDLC','Restore DDLC assets'),m.id):''}
          ${m.copy?btn('check',tr('Comparer à la dernière copie','Compare with latest backup'),m.id):btn('care',tr('Diagnostic local','Local diagnostics'))}</div>`).join('')||tr('Aucun incident sur la dernière session de chaque mod.','No issues in the most recent session of each mod.'))}
      ${missing.length?card(tr('Dossiers déplacés ou absents','Moved or missing folders'),missing.map(m=>`<div class="row3"><strong>${esc(m.title)}</strong>${btn('find',tr('Retrouver le dossier','Locate folder'),m.id)}</div>`).join('')):''}
      ${card(tr('Reprendre dans une autre version','Continue in another version'),versions.length?`<p class="helper-text">${tr('Copie tes parties sans supprimer l’ancienne installation. Seule une destination vide est acceptée. Une sauvegarde peut être incompatible avec une autre version.','Copy your saves while keeping the old installation. The destination must be empty. Saves may be incompatible across versions.')}</p>
        <div class="field"><label for="safe40-from">${tr('Version source','Source version')}</label><select id="safe40-from">${versions.map(pick).join('')}</select></div>
        <div class="field"><label for="safe40-to">${tr('Version cible','Target version')}</label><select id="safe40-to"></select></div>${btn('copy-saves',tr('Sauvegarder et copier','Back up and copy'))}`:tr('Importe séparément une autre version liée à la même fiche pour transférer tes parties.','Import another version linked to the same listing to transfer your saves.'))}
      ${card(tr('Cache des téléchargements','Download cache'),`<div class="row3"><span>${cache.files} ${tr('fichiers récupérables','removable files')} · ${bytes(cache.bytes)} · ${cache.protected} ${tr('protégés','protected')}</span>${cache.files?btn('clean',tr('Nettoyer le cache','Clear unused cache')):''}</div>`)}
      <p id="safe40-result" role="status"></p></div>`);
    const from=document.getElementById('safe40-from');
    if(from){
      from.onchange=()=>{
        const mod=versions.find(m=>m.id===from.value);
        document.getElementById('safe40-to').innerHTML=versions.filter(m=>m.id!==mod.id&&m.catalog===mod.catalog).map(pick).join('')
      };from.onchange()
    }
 }
 async function run(button){
    const op=button.dataset.safety40,id=button.dataset.id;
    if(op==='size')return size(button);
    if(busy)return;
    if(op==='vault'||op==='care'){closeDlg();navigate(op);return}
    if(op==='open'&&dialog.open&&editDirty)return;
    busy=true;button.disabled=true;
    try{
      const m=current?.mods.find(m=>m.id===id);
      let result='';
      if(op==='clean'){
        if(!confirm(tr('Effacer les transferts inutilisés ? Les pauses et les installations sont conservées.','Remove unused transfers? Paused downloads and installations will stay intact.')))return;
        const r=await api(op);result=tr('Espace libéré · ','Space freed · ')+bytes(r.bytes)
      }
      if(op==='copy-saves'){
        const source=document.getElementById('safe40-from').value,target=document.getElementById('safe40-to').value;
        if(!confirm(tr('Créer une copie de secours puis copier les parties locales vers la version cible ? Utilise uniquement tes sauvegardes de confiance.','Back up and copy local saves to the target version? Only use trusted saves.')))return;
        const r=await api(op,{id:source,target});result=r.files+tr(' fichiers copiés',' files copied')
      }
      if(op==='find'){
        const path=prompt(tr('Dossier local contenant le dossier du mod ou son ancien dossier mods. Identifiant attendu','Local folder containing the mod or its previous mods folder. Expected ID')+'\n'+id);
        if(!path)return;
        const found=await api('find',{id,path});
        if(!confirm(tr('Copier ce dossier de confiance dans la bibliothèque ? L’original restera intact.','Copy this trusted folder into the library? The original will stay intact.')+'\n'+found.path))return;
        await api('restore-folder',{id,path:found.path});result=tr('Dossier retrouvé et copié.','Folder located and copied.')
      }
      if(op==='repair-base'){
        if(!confirm(tr('Rétablir les ressources statiques absentes depuis la copie DDLC locale ?','Restore missing static assets from your local DDLC copy?')))return;
        const r=await api(op,{id});result=tr('Fichiers rétablis · ','Files restored · ')+r.fixed
      }
      if(op==='check'){
        const data=await api('check',{id,copy:m.copy});
        result=tr('Absents · ','Missing · ')+data.missing+tr('  Modifiés · ','  Changed · ')+data.changed;
        if(data.missing&&confirm(result+'\n'+tr('Rétablir uniquement les fichiers absents depuis cette copie de confiance ?','Restore only missing files from this trusted backup?'))){
          const r=await api('repair',{id,copy:m.copy});result=tr('Fichiers rétablis · ','Files restored · ')+r.fixed
        }
      }
      if(op!=='open'&&!document.getElementById('safe40-panel'))return;
      const data=await api('list');
      if(op!=='open'&&!document.getElementById('safe40-panel'))return;
      show(data);
      if(result){document.getElementById('safe40-result').textContent=result;toast(result);await refresh(false)}
    }finally{busy=false;button.disabled=false}
 }
 document.addEventListener('click',e=>{
    const button=e.target.closest('[data-safety40]');
    if(button)run(button).catch(err=>toast(err.message,true))
 });
 const dialogRoot=document.getElementById('dialog-body');
 if(dialogRoot)new MutationObserver(()=>{
    if(document.getElementById('download-url'))download()
 }).observe(dialogRoot,{subtree:true,childList:true});
 window.safety40={download,open:()=>run({dataset:{safety40:'open'}})}
})();
