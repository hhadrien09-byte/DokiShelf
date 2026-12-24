'use strict';
(() => {
 const t=(fr,en)=>document.documentElement.lang.startsWith('en')?en:fr;
 const post=(action,data={})=>request('/api/vault',{action,...data});
 let notice='',scope='all',limit=10;
 const size=n=>n>=1073741824?(n/1073741824).toFixed(1)+' GiB':n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KiB';
 let folders=[], path='', mid='', working=false;
 function external33(el,format){
   let data,tab='folders',busy=false,msg='',query='',recovered=false;
   const selected=new Set();
   const btn=(key,label,id='',cls='')=>`<button class="btn ${cls}" data-rp="${key}" data-key="${esc(id)}">${label}</button>`;
   el.innerHTML=`<div class="rp-head"><div><h2>${t('Parties Ren’Py externes','External Ren’Py saves')}</h2><p>${t('Certains jeux utilisent AppData. Choisis les dossiers à protéger séparément.','Some games use AppData. Choose which folders to back up separately.')}</p></div>${btn('scan',t('Explorer les dossiers','Browse folders'))}</div><div class="rp-body"></div><p role="status" class="rp-message"></p>`;
   const body=el.querySelector('.rp-body'),feedback=el.querySelector('.rp-message');
   const say=text=>{feedback.textContent=text};
   function paint(){
     const live=tab==='folders';
     body.innerHTML=`<div class="rp-bar">${btn('folders',t('Dossiers','Folders')+' · '+data.items.length,'',live?'primary':'')}${btn('history',t('Copies','Backups')+' · '+data.backups.length,'',live?'':'primary')}<input type="search" aria-label="${t('Filtrer les dossiers','Filter folders')}" placeholder="${t('Dossier ou mod…','Folder or mod…')}" value="${esc(query)}"></div>
      <p>${live?t('Ferme aussi les jeux lancés hors de DokiShelf. Seuls les fichiers .save et persistent à la racine sont copiés. Les liens avec les mods reposent sur leurs scripts lisibles.','Also close games started outside DokiShelf. Only top-level .save and persistent files are copied. Mod matches come from readable scripts.'):t('La récupération crée un dossier séparé dans ce profil. Elle ne modifie jamais AppData.','Recovery creates a separate folder in this profile. It never changes AppData.')}</p>
      ${data.invalid?`<p>${t('Éléments illisibles','Unreadable entries')} · ${data.invalid}</p>`:''}
      <div class="rp-list"></div><div class="rp-end">${live?btn('backup','','','primary'):''}${recovered?btn('reveal',t('Ouvrir les récupérations','Open recovery folder')):''}</div>`;
     body.querySelector('input').oninput=e=>{query=e.target.value;rows()};
     rows();say(msg)
   }
   function count(){
     const b=body.querySelector('[data-rp=backup]');if(!b)return;
     b.disabled=!selected.size;b.textContent=t('Sauvegarder la sélection','Back up selected')+' · '+selected.size;
   }
   function rows(){
     const live=tab==='folders',q=norm31(query);
     const items=(live?data.items:data.backups).filter(r=>norm31([r.name||r.folder,...(r.mods||[])].join(' ')).includes(q));
     body.querySelector('.rp-list').innerHTML=items.map(r=>{
       const summary=`<div translate="no"><strong>${esc(r.name||r.folder)}</strong>${r.mods?.length?`<small>${r.mods.length>1?t('Partagé · ','Shared · '):''}${esc(r.mods.join(' · '))}</small>`:''}<small>${format(r.time)} · ${r.count} ${r.count===1?t('fichier','file'):t('fichiers','files')} · ${size(r.size)}</small></div>`;
       return live?`<label class="rp-line"><input type="checkbox" value="${esc(r.key)}" ${selected.has(r.key)?'checked':''}>${summary}</label>`:`<div class="rp-line">${summary}${btn('verify',t('Vérifier','Verify'),r.id)}${btn('recover',t('Récupérer','Recover'),r.id)}</div>`
     }).join('')||'<p>'+t('Aucun résultat','No results')+'</p>';
     count()
   }
   el.onchange=e=>{if(e.target.type==='checkbox'){if(e.target.checked)selected.add(e.target.value);else selected.delete(e.target.value);count()}};
   el.onclick=async e=>{
     const b=e.target.closest('button[data-rp]');if(!b||busy||working)return;
     const a=b.dataset.rp,id=b.dataset.key;
     if(['folders','history'].includes(a)){tab=a;query='';paint();return}
     busy=true;el.inert=true;say(t('Lecture…','Working…'));
     try{
       msg='';
       if(a==='scan'||a==='backup'){
         if(a==='backup'){
           const r=await post('rp-backup',{keys:[...selected]});
           msg=t('Copies créées','Created')+' · '+r.saved+(r.failed.length?' / '+t('Échecs','Failed')+' · '+r.failed.join(', '):'');
           selected.clear();tab='history';query=''
         }
         data=await post('rp-list');selected.clear();
         b.closest('.rp-head')?.querySelector('button').replaceChildren(t('Actualiser','Refresh'));
         paint()
       }else if(a==='verify'){
         const r=await post('rp-verify',{id});msg=t('Copie vérifiée','Backup verified')+' · '+r.folder+' · '+size(r.size);
       }else if(a==='recover'){
         const r=await post('rp-recover',{id});recovered=true;
         msg=t('Fichiers récupérés','Files recovered')+' · '+r.count+' · '+r.path;paint()
       }else if(a==='reveal')await post('rp-reveal');
       say(msg)
     }catch(err){say(err.message)}finally{el.inert=false;busy=false}
   }
 }
 // A portable reading list never serializes a library object or generic user preferences.
 const format34='DokiShelf.reading',max34=512*1024;
 const validId34=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(id)&&!['constructor','prototype','__proto__'].includes(id);
 const clean34=(v,max)=>typeof v==='string'&&!!v&&v.trim()===v&&v.length<=max&&!/[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ud800-\udfff]|^[a-z]:|file:|^~|^\.\.?$|%[a-z_]+%/iu.test(v);
 const lower34=s=>s.normalize('NFC').toLowerCase();
 const tag34=v=>clean34(v,300)&&!/[;,]/.test(v);
 const split34=s=>String(s||'').split(/[,;\n]/).map(s=>s.trim()).filter(Boolean);
 const unique34=arr=>[...new Map(arr.map(v=>[lower34(v),v])).values()];
 const keys34=(o,fields)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>fields.includes(k));
 const day34=d=>typeof d==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const rules34=['name','status','rating','minutes','character','fav','recent','tags'];
 function validRule34(r){
  return keys34(r,rules34)&&Object.keys(r).length===rules34.length&&clean34(r.name,70)&&
   ['','À faire','En cours','Terminé'].includes(r.status)&&['','Sayori','Natsuki','Monika','Yuri'].includes(r.character)&&
   ['','yes','no'].includes(r.fav)&&['','never','7','30','old'].includes(r.recent)&&
   typeof r.rating==='string'&&(r.rating===''||/^\d{1,2}(?:\.\d{1,6})?$/.test(r.rating)&&+r.rating<=10)&&
   typeof r.minutes==='string'&&(r.minutes===''||/^[1-9]\d{0,5}$/.test(r.minutes)&&+r.minutes<=100000)&&
   Array.isArray(r.tags)&&r.tags.length<=100&&r.tags.every(tag34)&&unique34(r.tags).length===r.tags.length;
 }
 function validate34(data){
  const check=ok=>{if(!ok)throw Error(t('Fichier de lecture invalide ou version non prise en charge.','Invalid reading file or unsupported version.'))};
  check(keys34(data,['format','version','entries','collections'])&&data.format===format34&&data.version===1);
  check(Array.isArray(data.entries)&&data.entries.length<=5000&&Array.isArray(data.collections)&&data.collections.length<=100);
  const seen=new Set();
  for(const item of data.entries){
   check(keys34(item,['id','fav','wish','language','date','tags','known','avoid'])&&Object.keys(item).length>1&&validId34(item.id)&&!seen.has(item.id));
   seen.add(item.id);
   for(const flag of ['wish','fav','known','avoid'])if(Object.hasOwn(item,flag))check(item[flag]===true);
   if(Object.hasOwn(item,'language'))check(Object.keys(langs3()).includes(item.language));
   if(Object.hasOwn(item,'date'))check(day34(item.date));
   if(Object.hasOwn(item,'tags'))check(Array.isArray(item.tags)&&item.tags.length>0&&item.tags.length<=150&&item.tags.every(tag34)&&item.tags.join(', ').length<=300&&unique34(item.tags).length===item.tags.length);
  }
  seen.clear();
  for(const r of data.collections){check(validRule34(r)&&!seen.has(lower34(r.name)));seen.add(lower34(r.name))}
  return data;
 }
 function export34(){
  const data={format:format34,version:1,entries:[],collections:[]};
  const pref=prefs31(),known=new Set(pref.known||[]),avoid=new Set(pref.avoid||[]);
  let omitted=0;
  for(const m of state.catalog){
   if(!validId34(m.id))continue;
   const a=mark(m),item={id:m.id};
   if(a.fav)item.fav=true;
   if(a.wish)item.wish=true;
   if(known.has(m.id))item.known=true;
   if(avoid.has(m.id))item.avoid=true;
   if(day34(a.date))item.date=a.date;
   if(Object.keys(langs3()).includes(a.language))item.language=a.language;
   const tags=unique34(split34(a.tags)),safe=tags.filter(tag34);
   omitted+=tags.length-safe.length;
   if(safe.length&&safe.join(', ').length<=300)item.tags=safe;
   else if(safe.length)omitted+=safe.length;
   if(Object.keys(item).length>1)data.entries.push(item);
  }
  for(const r of Object.values(pref.smart319||{})){
   if(validRule34(r)&&data.collections.length<100)data.collections.push(Object.fromEntries(rules34.map(k=>[k,r[k]])));
   else omitted++;
  }
  const blob=new Blob([JSON.stringify(validate34(data))],{type:'application/json;charset=utf-8'});
  if(blob.size>max34)throw Error(t('Export trop volumineux (512 Kio maximum).','Export too large (512 KiB maximum).'));
  downloadBlob(blob,'DokiShelf-reading-v1.json');
  return t('Fiches exportées','Exported entries')+' · '+data.entries.length+'   /   '+t('Collections','Collections')+' · '+data.collections.length+
   (omitted?'   /   '+t('Tags ou règles exclus','Tags or rules excluded')+' · '+omitted:'');
 }
 function plan34(data,s){
  const journal=s.journal3?.marks||{},prefs=s.workspace31||{};
  const catalog=new Map(s.catalog.map(m=>[m.id,m])),prior=new Map();
  for(const m of s.mods)if(m.linked_id&&journal[m.id]){
   const local=journal[m.id],r=prior.get(m.linked_id)||journal[m.linked_id]||{};
   prior.set(m.linked_id,{...local,...r,fav:r.fav||local.fav,wish:r.wish||local.wish});
  }
  const merge=Object.create(null),tags=Object.create(null),known=new Set(prefs.known||[]),avoid=new Set(prefs.avoid||[]);
  const names=new Set(Object.values(prefs.smart319||{}).map(r=>lower34(r.name)));
  const changes=[],collections=[];
  let skipped=0,conflicts=0;
  for(const entry of data.entries){
   const id=entry.id,m=catalog.get(id);
   if(!m){skipped++;continue}
   const old=prior.get(id)||journal[id]||{},missing={},labels=[];
   for(const [k,label] of [['fav',t('Favori','Favorite')],['wish',t('Souhait','Wishlist')],['date',t('Lecture','Reading')],['language',t('Langue','Language')]]){
    if(!entry[k])continue;
    if(old[k]!==undefined||Object.hasOwn(journal[id]||{},k)){
     if(old[k]!==entry[k])conflicts++;
     continue;
    }
    const value=k==='language'?{fr:t('Français','French'),en:t('Anglais','English'),es:'Español',ja:'日本語',zh:'中文',ru:'Русский',pt:'Português',ko:'한국어',tr:'Türkçe',pl:'Polski',id:'Bahasa Indonesia',vi:'Tiếng Việt',mn:'Монгол',th:'ไทย',de:'Deutsch',it:'Italiano',other:t('Autre','Other')}[entry[k]]:entry[k];
    missing[k]=entry[k];labels.push(label+(typeof value==='string'?' · '+value:''));
   }
   if(Object.keys(missing).length)merge[id]=missing;
   if(entry.tags){
    const original=String(old.tags||''),current=new Set(split34(original).map(lower34)),extra=entry.tags.filter(v=>!current.has(lower34(v)));
    if(extra.length){
     const result=[original,...extra].filter(Boolean).join(', ');
     if(result.length>300)conflicts++;
     else{tags[id]=result;labels.push('Tags · '+extra.join(', '))}
    }
   }
   if(entry.known&&!known.has(id)){known.add(id);labels.push(t('Déjà vu','Seen'))}
   if(entry.avoid&&!avoid.has(id)){avoid.add(id);labels.push(t('Pas intéressé','Not for me'))}
   if(labels.length)changes.push({title:m.title,labels});
  }
  for(const rule of data.collections){
   if(names.has(lower34(rule.name))){conflicts++;continue}
   collections.push(rule);
  }
  if(new Set([...Object.keys(journal),...Object.keys(merge),...Object.keys(tags)]).size>5000)throw Error(t('Limite de 5 000 fiches dépassée.','Would exceed 5,000 entries.'));
  const extra={};
  if(known.size>(prefs.known||[]).length)extra.known=[...known];
  if(avoid.size>(prefs.avoid||[]).length)extra.avoid=[...avoid];
  return {merge,tags,extra,collections,changes,skipped,conflicts,profile:s.vault_profile?.id};
 }
 function transfer34(el){
  let pending=null,busy=false;
  el.innerHTML=`<div class="rp-head"><div><h2>${t('Mes lectures sur un autre PC','Move reading lists between PCs')}</h2>
   <p>${t('Favoris, souhaits, tags, dates, langues, préférences et collections intelligentes. Uniquement les fiches du catalogue, sans fichiers de jeu ni notes privées.','Favorites, wishes, tags, dates, languages, preferences and smart collections. Catalog entries only. Game files and private notes stay on this PC.')}</p></div>
   <div class="tr34-buttons"><button type="button" class="btn" data-transfer="export">${t('Exporter le JSON','Export JSON')}</button><button type="button" class="btn" data-transfer="choose">${t('Importer un JSON','Import JSON')}</button><input type="file" accept=".json,application/json" hidden></div></div>
   <div class="tr34-preview"></div><p role="status" aria-live="polite"></p>`;
  const file=el.querySelector('input'),preview=el.querySelector('.tr34-preview'),status=el.querySelector('[role=status]');
  const clear=()=>{pending=null;preview.replaceChildren();status.textContent=''};
  function show(data,plan){
   pending={data,plan};
   const {changes,collections,conflicts,skipped}=plan,can=changes.length||collections.length;
   preview.innerHTML=`<h3>${t('Aperçu de la fusion','Merge preview')}</h3>
    <p>${t('Fiches à compléter','Entries to update')} · ${changes.length} &nbsp; / &nbsp; ${t('Nouvelles collections','New collections')} · ${collections.length} &nbsp; / &nbsp; ${t('Fiches inconnues ignorées','Unknown entries skipped')} · ${skipped} &nbsp; / &nbsp; ${t('Valeurs locales conservées','Local values kept')} · ${conflicts}</p>
    ${can?`<ul tabindex="0" aria-label="${t('Ajouts proposés','Proposed additions')}">${collections.map(r=>'<li>'+t('Collection','Collection')+' · '+esc(r.name)+'</li>').join('')}${changes.map(c=>'<li><strong>'+esc(c.title)+'</strong> · '+esc(c.labels.join(' / '))+'</li>').join('')}</ul>`:''}
    <p>${can?t('Les tags sont réunis dans la limite de 300 caractères. Les valeurs existantes et les collections de même nom sont conservées.','Tags are combined up to 300 characters. Existing values and collections with matching names are kept.'):t('Aucun ajout possible.','Nothing to add.')}</p>
    <div class="tr34-buttons"><button type="button" class="btn" data-transfer="cancel">${t('Annuler','Cancel')}</button>${can?'<button type="button" class="btn primary" data-transfer="confirm">'+t('Confirmer la fusion','Confirm merge')+'</button>':''}</div>`;
   preview.querySelector('[data-transfer=cancel]').focus();
  }
  file.onchange=async()=>{
   if(busy)return;
   const f=file.files[0];file.value='';if(!f)return;
   clear();busy=true;
   try{
    if(!/\.json$/i.test(f.name)||f.size>max34||!f.size)throw Error(t('Choisis un JSON non vide de 512 Kio maximum.','Choose a nonempty JSON file up to 512 KiB.'));
    let raw;
    try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()))}
    catch{throw Error(t('JSON UTF-8 illisible.','Unreadable UTF-8 JSON.'))}
    const data=validate34(raw);show(data,plan34(data,state));
   }catch(e){status.textContent=e.message}
   finally{busy=false}
  };
  el.onclick=async e=>{
   const b=e.target.closest('button[data-transfer]');
   if(!b||busy||working)return;
   const a=b.dataset.transfer;
   if(a==='choose'){file.click();return}
   if(a==='cancel'){clear();el.querySelector('[data-transfer=choose]').focus();return}
   if(a==='export'){clear();try{status.textContent=export34()}catch(err){status.textContent=err.message}return}
   if(a!=='confirm'||!pending)return;
   busy=true;el.inert=true;
   const {data,plan}=pending;
   let started=false;
   try{
    status.textContent=t('Vérification du profil…','Checking profile…');
    const fresh=await request('/api/state');
    if(!el.isConnected)return;
    const updated=plan34(data,fresh);
    if(JSON.stringify(plan)!==JSON.stringify(updated)){
     show(data,updated);status.textContent=t('Le profil a changé. Vérifie le nouvel aperçu.','Profile changed. Review the updated preview.');return;
    }
    started=true;
    if(Object.keys(plan.merge).length)await patch3('merge',plan.merge);
    if(Object.keys(plan.tags).length)await patch3('batchTags',plan.tags);
    for(const [key,value] of Object.entries(plan.extra))await save31(key,value);
    if(plan.collections.length){
     const rules={...fresh.workspace31?.smart319};
     for(const r of plan.collections)rules['smart:'+crypto.randomUUID()]=r;
     await save31('smart319',rules);
    }
    clear();status.textContent=t('Fusion terminée.','Merge complete.');
    toast(status.textContent);
   }catch(err){
    clear();status.textContent=(started?t('Fusion interrompue. Certains ajouts ont pu être enregistrés. Relis le fichier pour reprendre. ','Merge interrupted. Some additions may have been saved. Reopen the file to continue. '):'')+err.message;
   }finally{busy=false;el.inert=false}
  };
 }
 window.focusCopies44=id=>{scope=mid=id;limit=10;navigate('vault')};
 window.renderVault=async()=>{
  const shell=document.createElement('div');
  shell.className='settings-grid';
  content.replaceChildren(shell);
  try{
   const {profiles,pending,active,path:storage,copies,invalid,free}=await post('list');
   if (!shell.isConnected)return;
   const mods=state.mods;
   const label=id=>id?mods.find(m=>m.id===id)?.title||t('Mod absent','Unavailable mod'):t('Bibliothèque entière','Entire library');
   const btn=(action,text,value='',primary=false)=>`<button class="btn ${primary?'primary':''}" data-op="${action}" data-value="${esc(value)}">${text}</button>`;
   const filtered=copies.filter(r=>scope==='all'||(scope==='saves'?r.mid:scope==='library'?!r.mid:r.mid===scope));
   const last=copies[0],format=d=>new Date(d*1000).toLocaleString(t('fr-FR','en-GB'),{dateStyle:'medium',timeStyle:'short'});
   shell.innerHTML=`<section class="settings-card wide safe32">
    <div><h2>${t('Mes parties locales','Local saves')}</h2>
    <p>${t('Une copie par mod modifié dans game/saves. Les fichiers Ren’Py dans AppData sont exclus.','One backup per changed mod in game/saves. Ren’Py files in AppData are excluded.')}</p>
    <small>${last?t('Dernière copie','Last backup')+' · '+format(last.time):t('Aucune copie dans ce profil','No backups for this profile')} &nbsp; · &nbsp; ${size(free)} ${t('libres','free')}</small></div>
    <aside class="vault-actions32">${btn('batch',t('Sauvegarder toutes les parties','Back up all saves'),'',true)}<button class="btn" data-view="care">${t("Entretien, versions et corbeille","Maintenance, versions and trash")}</button></aside>
    ${notice?`<p role="status" class="vault-note32">${esc(notice)}</p>`:''}
    ${invalid?`<p role="alert">${t('Fiches de sauvegarde illisibles','Unreadable backup records')} · ${invalid}</p>`:''}
   </section>

    <section class="settings-card wide" id="rp33"></section>
    <section class="settings-card wide" id="transfer34" translate="no"></section>
    <section class="settings-card">
     <h2>${t('Profil actif','Current profile')} · ${esc(profiles[active])}</h2>
     <p>${t('Chaque profil possède sa bibliothèque et ses réglages. Quitte puis relance DokiShelf pour changer de profil.','Each profile has its own library and settings. Quit and reopen DokiShelf to switch profiles.')}</p>
     <div class="field"><label for="v-profile">${t('Au prochain lancement','On next launch')}</label><select id="v-profile">${Object.entries(profiles).map(([id,name])=>`<option value="${esc(id)}" ${id===pending?'selected':''}>${esc(name)}</option>`).join('')}</select></div>
     <div class="input-line"><input id="v-name" type="text" maxlength="40" aria-label="${t('Nom du profil','Profile name')}" placeholder="${t('Nouveau profil','New profile')}">${btn('new',t('Créer','Create'))}</div>
    </section>
    <section class="settings-card">
     <h2>${t('Retrouver mes mods','Find installed mods')}</h2>
     <p>${t('Colle le chemin du jeu ou du dossier qui contient tes mods. Les 500 premières entrées seront examinées. Importe uniquement les jeux de confiance.','Paste a game path or its parent folder. The first 500 entries will be checked. Only import games you trust.')}</p>
     <div class="input-line"><input id="v-path" type="text" aria-label="${t('Dossier local','Local folder')}" placeholder="C:\\Games" value="${esc(path)}">${btn('scan',t('Détecter','Scan'))}</div>
     ${folders.map((f,i)=>`<div class="tier-edit-item"><div style="overflow-wrap:anywhere;flex:1">${esc(f.path)}<br><small>${f.runtime?t('Moteur détecté','Runtime detected'):t('Base DDLC à vérifier','Check DDLC base')}</small></div>${btn('import',t('Copier','Copy'),i)}</div>`).join('')}
    </section>
    <section class="settings-card wide">
     <h2>${t('Copies de secours','Recovery copies')}</h2>
     <p>${t('La bibliothèque inclut les mods, la base, les sessions et les réglages. Choisis un mod pour copier uniquement game/saves. Les sauvegardes Ren’Py dans AppData restent partagées et sont exclues de ces copies.','The library includes mods, the base game, sessions and settings. Select a mod to copy only game/saves. Ren’Py saves in AppData remain shared and are excluded.')}</p>
     <div class="input-line"><select id="v-mid" style="flex:1;min-width:160px" aria-label="${t('Contenu à sauvegarder','Backup scope')}"><option value="">${label('')}</option>${mods.map(m=>`<option value="${esc(m.id)}" ${mid===m.id?'selected':''}>${esc(m.title)} · game/saves</option>`).join('')}</select>${btn('backup',t('Sauvegarder','Back up'),'',true)}</div>
     <details class="loc32"><summary>${t('Emplacement des copies','Backup location')}</summary><p style="overflow-wrap:anywhere">${esc(storage)}</p></details>
     ${copies.length?`<div class="row3 hist32"><strong>${t('Historique','History')} · ${filtered.length}</strong><select id="scope32" aria-label="${t('Filtrer les copies','Filter backups')}">${[['all',t('Toutes les copies','All backups')],['saves',t('Parties','Saves')],['library',label('')],...[...new Set(copies.map(r=>r.mid).filter(Boolean))].map(id=>[id,label(id)])].map(([key,title])=>`<option value="${esc(key)}" ${scope===key?'selected':''}>${esc(title)}</option>`).join('')}</select></div>`:''}
     ${filtered.slice(0,limit).map(row=>`<div class="tier-edit-item copy32"><div style="flex:1;overflow-wrap:anywhere"><strong>${esc(label(row.mid))}</strong><br><small>${format(row.time)} · ${size(row.bytes)}${row.automatic?' · Auto':''}</small></div>${btn('verify',t('Vérifier','Verify'),row.id)}${btn('restore',row.mid?t('Restaurer','Restore'):t('Restaurer en nouveau profil','Restore as new profile'),row.id)}</div>`).join('')}
     ${filtered.length>limit?btn("more",t("Afficher plus","Show more")):""}
    </section>`;
   const find=s=>shell.querySelector(s);
   if(find('#scope32'))find('#scope32').onchange=e=>{scope=e.target.value;limit=10;window.renderVault()};
   external33(find('#rp33'),format);
   transfer34(find('#transfer34'));
   find('#v-path').oninput=e=>{path=e.target.value};
   find('#v-mid').onchange=e=>{mid=e.target.value};
   find('#v-profile').onchange=e=>run('switch',e.target.value);
   shell.onclick=e=>{const b=e.target.closest('button[data-op]');if(b)run(b.dataset.op,b.dataset.value)};
   async function run(action,id,approved=false){
    if(action==='more'){limit+=10;await window.renderVault();return}
    if(working)return;
    const full=action==='restore'&&!copies.find(row=>row.id===id)?.mid;
    const check=action==='verify'||(action==='restore'&&!approved);
    working=true;
    shell.inert=true;
    const status=document.createElement('p');
    status.setAttribute('role','status');
    status.textContent=t('Opération en cours…','Working…');
    shell.prepend(status);
    try{
     const result=await post(check?'verify':action,{id,mid:find('#v-mid').value,name:find('#v-name').value,path:action==='import'?folders[Number(id)].path:path});
     if(check){
       if(!shell.isConnected||dialog.open)return;
       const row=copies.find(r=>r.id===id);
       pop3(t('Copie vérifiée','Backup verified'),`<div class="check32"><h3>${esc(label(row.mid))}</h3>
        <p>${format(row.time)} · ${result.files} ${result.files===1?t('fichier','file'):t('fichiers','files')} · ${size(result.size)} ${t('après extraction','unpacked')}</p>
        <p>${t('Empreinte SHA-256 et lecture de tous les fichiers validées.','SHA-256 and readability of all files checked.')}</p>
        <p>${!result.space?t('Espace libre insuffisant.','Not enough free space.'):!row.mid?t('La bibliothèque sera copiée dans un nouveau profil au prochain lancement.','A new profile will open with this copy on next launch.'):t('La restauration remplacera game/saves après une copie des fichiers actuels. AppData restera intact.','Restore replaces game/saves after backing up the current files. AppData is left untouched.')}</p>
        <div class="row3"><button class="btn" data-action="close-dialog">${t('Fermer','Close')}</button>${result.space&&action==='restore'?'<button class="btn primary" id="confirm32">'+t('Confirmer la restauration','Confirm restore')+'</button>':''}</div></div>`);
       const confirm=$('#confirm32');if(confirm)confirm.onclick=()=>{closeDlg();run('restore',id,true)};
       return;
     }
     notice='';
     if(action==='batch'){
       scope='all';limit=10;
       notice=`${t('Copies créées','Created')} · ${result.saved}    /    ${t('Inchangées','Unchanged')} · ${result.same}    /    ${t('Sans partie locale','No local saves')} · ${result.empty}`;
       if(result.failed.length)notice+='    /    '+t('Échecs','Failed')+' · '+result.failed.map(label).join(', ');
     }
     if(action==='backup'||action==='restore'){scope='all';limit=10}
     if(action==='scan')folders=result.folders;
     if(action==='import'){folders=[];await refresh(true)}
     if(shell.isConnected)await window.renderVault();
     if(action==='batch')return;
     toast(full||['switch','new'].includes(action)?t('Quitte et relance DokiShelf pour activer le profil.','Quit and reopen DokiShelf to activate the profile.'):action==='scan'&&!folders.length?t('Aucun dossier reconnu.','No folders found.'):t('Terminé.','Done.'));
    }catch(err){
     find('#v-profile').value=pending;
     toast(err.message,true);
    }finally{working=false;shell.inert=false;status.remove()}
   }
  }catch(err){shell.textContent=err.message}
 };
})();
