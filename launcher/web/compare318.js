'use strict';
(()=>{
 let diff=false,selection=[],writing=false,offset=0;
 const root=()=>document.getElementById('compare318');
 const personal=m=>state.mods.includes(m);
 const entries=()=>[...state.catalog,...state.mods.filter(m=>!m.linked_id)];
 const title=m=>m.title||tr('Sans titre','Untitled');
 const metadata=m=>m.metadata||{};
 const unique=v=>[...new Set(v.filter(x=>x!=null&&String(x).trim()!==''))].sort((a,b)=>String(a).localeCompare(String(b))).join(' · ');
 const tags=v=>Array.isArray(v)?unique(v):v;
 const genres={Drame:'Drama',Comédie:'Comedy',Horreur:'Horror',Parodie:'Parody',Mystère:'Mystery',Aventure:'Adventure','Vie quotidienne':'Slice of life',Autre:'Other',Fêtes:'Holidays'};
 const nameGenre=g=>english()?genres[g]||g:g;
 const rated=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString(english()?'en':'fr',{maximumFractionDigits:2})+' / 10':'';
 const release=v=>v?(english()?v:releaseNames[v]||v):'';
 function date(m){
   const info=m.sheet_info||m.catalog_info||{};
   if(/^\d{4}-\d\d-\d\d$/.test(info.release_date)){
     const d=new Date(info.release_date+'T12:00:00');
     if(Number.isFinite(d.getTime()))return d.toLocaleDateString(english()?'en-GB':'fr-FR',{year:'numeric',month:'short',day:'numeric'})
   }
   return ({Future:tr('À venir','Upcoming'),TBD:tr('À déterminer','TBD')})[info.release_label]||info.release_label||''
 }
 function facts(m){
   const meta=metadata(m),mks=mark(m),installed=personal(m)?[m]:state.mods.filter(x=>x.linked_id===m.id);
   const length=m.estimate,lang=lang3(m)||meta.language;
   const played=installed.reduce((n,x)=>n+(Number(x.play_seconds)||0),0);
   const gs=m.genres||meta.genres||[];
   const ratings=unique(installed.map(x=>rated(x.rating)));
   return [
     [tr('Équipe','Creator'),m.author||meta.author],
     [tr('Durée estimée','Estimated length'),length&&Number.isFinite(length.minutes)?estimateLabel(length):m.length||meta.length],
     ['Genres',Array.isArray(gs)?unique(gs.map(nameGenre)):gs],
     [tr('Personnages','Characters'),tags(m.characters||meta.characters)],
     [tr('Langue','Language'),lang?(langs3()[lang]||lang):''],
     [tr('État du projet','Release status'),release(personal(m)?meta.release_status:m.status)],
     [tr('Date de sortie','Release date'),date(m)],
     [tr('Version','Version'),m.version||meta.version],
     [tr('Fins recensées','Known endings'),m.endings_total??meta.endings_total],
     [tr('Disponibilité PC','PC availability'),personal(m)?'':m.pc_unavailable||m.status==='Unavailable'?tr('Indisponible','Unavailable'):mks.check?status3(mks.check):m.download?tr('Lien non vérifié','Unchecked link'):m.page?tr('Page source','Source page'):tr('Lien absent','Missing link'),true],
     [tr('Port Android','Android port'),(m.sheet_info||m.catalog_info)?.android?tr('Référencé','Listed'):''],
     [tr('Contenu','Content'),mks.content,true],
     [tr('Prévision','Forecast'),rated(m.prediction?.score),true],
     [tr('Installations','Installations'),installed.length,true],
     [tr('Temps de jeu','Time played'),installed.length?formatTime(played):'',true],
     [tr('Mes notes','My ratings'),ratings,true],
     [tr('Mes tags','My tags'),mks.tags,true]
   ]
 }
 const text=v=>v==null?'':String(v).trim();
 function matrix(rows,include=true){
   const sets=rows.map(facts);
   return (sets[0]||[]).map(([label,_,privateField],i)=>{
     const values=sets.map(s=>text(s[i][1]));
     return {label,values,privateField,distinct:new Set(values.map(v=>v.normalize('NFC').toLowerCase())).size>1}
   }).filter(r=>(include||!r.privateField)&&(!diff||rows.length<2||r.distinct))
 }
 const cell=v=>v?esc(v):'<span class="cp-na" aria-label="'+tr('Non renseigné','Unknown')+'">—</span>';
 function header(m){
   const image=personal(m)?art(m,'cp-cover'):catalogArtwork(m,'cp-cover');
   return `<th scope="col"><button class="cp-detail" data-cmd="${personal(m)?'local':'info'}" data-id="${esc(m.id)}" title="${esc(title(m))}" aria-label="${tr('Fiche','Details')} · ${esc(title(m))}">${image}<strong translate="no">${esc(title(m))}</strong></button>
    <div class="cp-actions">${toggle3(m,'fav')}${btn31(personal(m)?'local':'info',tr('Fiche','Details'),m.id)}
    <button class="btn" data-cp="remove" data-id="${esc(m.id)}" aria-label="${tr('Retirer','Remove')} · ${esc(title(m))}">${tr('Retirer','Remove')}</button></div></th>`
 }
 function table(rows){
   if(!rows.length)return `<p class="cp-note">${tr('Cherche un premier titre dans ton catalogue ou ta bibliothèque.','Search your catalog or library for a first title.')}</p>`;
   const data=matrix(rows),hint=tr('Non renseigné','Unknown');
   return `<div class="cp-scroll" role="region" aria-label="${tr('Tableau comparatif','Comparison table')}" tabindex="0">
   <table class="cp-n${Math.min(rows.length,5)}"><thead><tr><th scope="col">${tr('Critères','Criteria')}<small>${data.length} · ${rows.length} / 5 mods</small></th>${rows.map(header).join('')}</tr></thead>
   <tbody>${data.map(r=>`<tr><th scope="row">${esc(r.label)}</th>${r.values.map(v=>`<td>${cell(v)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${rows.length+1}">${tr('Aucune différence parmi les critères affichés.','No differences among these criteria.')}</td></tr>`}</tbody></table></div>
   <small class="cp-note">— ${hint} · ${tr('Les durées et prévisions sont indicatives.','Times and forecasts are estimates.')}</small>`
 }
 function exportTable(){
   const data=matrix(selection,false),lang=english()?'en':'fr';
   const label=tr('Comparaison de mods','Mod comparison');
   const body=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>DokiShelf · ${label}</title>
   <style>body{font:16px/1.5 system-ui;color:#251e38;background:#fff9fc;margin:3vw}h1{font:700 29px Georgia,serif}div{overflow:auto}table{border-collapse:collapse;width:100%;background:white}th,td{text-align:left;padding:.8em;border:1px solid #ddcede;min-width:9rem;overflow-wrap:anywhere}thead th{background:#352741;color:#fff}tbody th{background:#f9e6ef}small{color:#672551}@media print{body{margin:0;font-size:10pt}th,td{min-width:0}div{overflow:visible}}</style></head>
   <body><small>DokiShelf · ${new Date().toLocaleDateString(lang)}</small><h1>${label}</h1><div><table><thead><tr><th scope="col">${tr('Critères','Criteria')}</th>${selection.map(m=>'<th scope="col">'+esc(title(m))+'</th>').join('')}</tr></thead>
   <tbody>${data.map(r=>'<tr><th scope="row">'+esc(r.label)+'</th>'+r.values.map(v=>'<td>'+cell(v)+'</td>').join('')+'</tr>').join('')}</tbody></table></div><p>— ${tr('Non renseigné','Unknown')}${diff&&selection.length>1?' · '+tr('Différences uniquement','Differences only'):''}</p></body></html>`;
   downloadBlob(new Blob([body],{type:'text/html;charset=utf-8'}),'DokiShelf-comparison.html')
 }
 window.compare318=rows=>{
    selection=rows.slice();
    const full=rows.length>=5;
    return `<section id="compare318">
    <div class="cp-toolbar">
     <label class="cp-search">${tr('Ajouter un mod','Add a mod')}<input type="search" autocomplete="off" placeholder="${full?tr('5 sur 5 · retire un titre','5 of 5 · remove a title'):tr('Titre, équipe, genre…','Title, creator, genre…')}" aria-controls="cp-results" ${full?'disabled':''}></label>
     <label class="cp-filter"><input type="checkbox" ${diff&&rows.length>1?'checked':''} ${rows.length<2?'disabled':''}>${tr('Différences uniquement','Differences only')}</label>
     <button class="btn" data-cp="export" ${rows.length?'':'disabled'}>${tr('Exporter en HTML','Export HTML')}</button>
    </div>
    <div id="cp-results" hidden></div>
    <div class="cp-grid">${table(rows)}</div></section>`
 };
 function search(input){
    const panel=root().querySelector('#cp-results'),q=norm31(input.value);
    panel.hidden=false;
    const ids=new Set(selection.map(m=>m.id));
    const matches=entries().filter(m=>{
      if(ids.has(m.id))return false;
      const key=norm31([m.title,m.author,metadata(m).author,m.genres,metadata(m).genres,m.aliases].join(' '));
      return q.split(' ').every(w=>key.includes(w))
    });
    const first=matches.filter(m=>norm31(m.title).startsWith(q));
    const items=[...first,...matches.filter(m=>!norm31(m.title).startsWith(q))].slice(0,8);
    panel.innerHTML=`<div><span role="status">${items.length} / ${matches.length} ${tr('résultats','results')}</span>
    <button class="btn" data-cp="close">${tr('Fermer','Close')}</button></div>
    ${items.map(m=>`<button data-cp="add" data-id="${esc(m.id)}"><span translate="no">${esc(title(m))}</span><small>${esc(m.author||metadata(m).author||'')} · ${personal(m)?tr('Bibliothèque','Library'):tr('Catalogue','Catalog')}</small><b aria-hidden="true">+</b></button>`).join('')}`
 }
 function dismiss(){
    const panel=root()?.querySelector('#cp-results');
    if(panel)panel.hidden=true
 }
 document.addEventListener('focusin',e=>{
   if(e.target.matches('#compare318 .cp-search input'))search(e.target);
   else if(!e.target.closest('#cp-results'))dismiss()
 });
 document.addEventListener('input',e=>{if(e.target.matches('#compare318 .cp-search input'))search(e.target)});
 document.addEventListener('change',e=>{
   if(!e.target.matches('#compare318 .cp-filter input'))return;
   diff=e.target.checked;
   const el=root(),scroll=el.querySelector('.cp-scroll');
   offset=scroll?.scrollLeft||0;
   el.querySelector('.cp-grid').innerHTML=table(selection);
   if(el.querySelector('.cp-scroll'))el.querySelector('.cp-scroll').scrollLeft=offset
 });
 document.addEventListener('keydown',e=>{
   if(!e.target.closest('#compare318')||e.isComposing)return;
   const el=root(),input=el.querySelector('.cp-search input'),panel=el.querySelector('#cp-results');
   if(e.key==='Escape'&&!panel.hidden){e.preventDefault();input.focus();dismiss();return}
   if(e.key==='ArrowDown'&&e.target===input&&panel.hidden)search(input);
   if(panel.hidden)return;
   const choices=[...el.querySelectorAll('[data-cp=add]')];
   if(e.key==='Enter'&&e.target===input){e.preventDefault();choices[0]?.click()}
   if(['ArrowDown','ArrowUp'].includes(e.key)&&(e.target===input||choices.includes(e.target))){
     e.preventDefault();const n=choices.indexOf(e.target)+(e.key==='ArrowUp'?-1:1);
     (n<0?input:choices[Math.min(n,choices.length-1)])?.focus()
   }
 });
 document.addEventListener('click',async e=>{
   const b=e.target.closest('#compare318 [data-cp]');
   if(!b){if(!e.target.closest('#compare318 .cp-search'))dismiss();return}
   const action=b.dataset.cp;
   if(action==='close'){dismiss();return}
   if(action==='export'){
      if(confirm(tr('Exporter les titres et les critères descriptifs affichés, y compris les langues renseignées ? Les notes, tags, prévisions et données de jeu sont exclus.','Export titles and visible descriptive fields, including assigned languages? Ratings, tags, forecasts and play data are excluded.')))exportTable();
      return
   }
   if(writing)return;
   writing=true;b.disabled=true;
   const id=b.dataset.id;
   try{
     await patch3('compare',action==='add',id);
     if(view!=='saved'||tab3!=='compare')return;
     saved3();
     const el=root();
     const added=[...el.querySelectorAll('[data-cp=remove]')].find(x=>x.dataset.id===id);
     if(added){added.closest('th').querySelector('.cp-detail').focus({preventScroll:true});added.closest('th').scrollIntoView({block:'nearest',inline:'nearest'})}
     else (el.querySelector('.cp-filter input:not(:disabled)')||el.querySelector('.cp-scroll')||el.querySelector('.cp-search input'))?.focus({preventScroll:true})
   }catch(error){toast(error.message,true)}
   finally{writing=false;b.disabled=false}
 })
})();
