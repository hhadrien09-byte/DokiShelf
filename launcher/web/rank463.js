'use strict';
window.rank463=(()=>{
 const chosen=new Set(),past=[],future=[];
 let term='',saving=false,lastKey='',compact=false;
 const q=s=>content.querySelector(s),snapshot=()=>state.mods.map(m=>[m.id,m.tier??null]);
 const label=(t)=>t?.name||tr('À classer','Unranked');
 const ink=c=>[1,3,5].reduce((v,i,j)=>v+[.2126,.7152,.0722][j]*(parseInt(c.slice(i,i+2),16)/255)**2.2,0)>.19?'#201c25':'#fff';
 function tool(k,title,icon){
   return `<button type="button" class="rk-tool" data-rk="${k}" title="${esc(title)}" aria-label="${esc(title)}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icon}"/></svg></button>`
 }
 function card(m){
   return `<button type="button" draggable="true" data-tier-card="${esc(m.id)}" class="rk-card" aria-pressed="${chosen.has(m.id)}" title="${esc(m.title)}">${art(m,'rk-art')}<span translate="no">${esc(m.title)}</span></button>`
 }
 function sync(){
   const root=q('.rk');if(!root)return;
   root.classList.toggle('has-choice',chosen.size>0);
   root.setAttribute('aria-busy',String(saving));
   for(const c of root.querySelectorAll('[data-tier-card]'))c.setAttribute('aria-pressed',String(chosen.has(c.dataset.tierCard)));
   q('[data-rk=undo]').disabled=saving||!past.length;
   q('[data-rk=redo]').disabled=saving||!future.length;
   q('[data-rk=clear]').hidden=!chosen.size;
   q('.rk-message').textContent=saving?tr('Enregistrement…','Saving…'):chosen.size?tr(chosen.size+' sélectionné(s) · Choisis un rang',chosen.size+' selected · Choose a tier'):tr('Glisse les mods ou sélectionne-les puis clique sur un rang.','Drag mods or select them and click a tier.');
 }
 function filter(){
   const needle=norm31(term);
   let count=0;
   for(const b of q('.rk-pool').querySelectorAll('[data-tier-card]')){
     b.hidden=!norm31(b.title).includes(needle);
     if(!b.hidden)count++;
     else chosen.delete(b.dataset.tierCard);
   }
   q('.rk-none').hidden=count>0;
   q('.rk-total').textContent=count;
   sync()
 }
 function paint(){
   const boardY=q('.rk-board')?.scrollTop||0,poolY=q('.rk-pool')?.scrollTop||0;
   const focused=q('#rk-search')===document.activeElement&&!!q('#rk-search');
   const key=JSON.stringify([snapshot(),state.tiers]);
   if(lastKey!==key&&!saving){past.length=future.length=0;chosen.clear()}
   lastKey=key;
   const pool=state.mods.filter(m=>!m.tier);
   content.innerHTML=`<section class="rk ${compact?'rk-small':''}">
   <div class="rk-top">
    ${tool('undo',tr('Annuler','Undo')+' (Ctrl+Z)','M9 5L3 11l6 6M3 11h12a6 6 0 0 1 6 6v2')}
    ${tool('redo',tr('Rétablir','Redo')+' (Ctrl+Y)','M15 5l6 6-6 6M21 11H9a6 6 0 0 0-6 6v2')}
    <span class="rk-message" role="status"></span>
    <button class="rk-tool" data-rk="clear" hidden>${tr('Désélectionner','Deselect')}</button>
    ${tool('density',compact?tr('Agrandir','Enlarge'):tr('Vue compacte','Compact view'),'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z')}
    <button class="btn" data-action="tier-edit">${tr('Modifier les rangs','Edit tiers')}</button>
    <button class="btn primary" data-rk="export">${tr('Exporter en PNG','Export PNG')}</button>
   </div>
   <div class="rk-layout"><div class="rk-board">
   ${state.tiers.map(t=>{
     const items=state.mods.filter(m=>m.tier===t.id);
     return `<div class="rk-line" data-drop-tier="${esc(t.id)}" style="--c:${color(t.color)};--ink:${ink(color(t.color))}">
      <button class="rk-rank" data-place="${esc(t.id)}" title="${esc(t.name)}"><b style="font-size:${t.name.length>4?13:t.name.length>2?18:25}px" translate="no">${esc(t.name)}</b><small>${items.length}</small></button>
      <div class="rk-strip">${items.map(card).join('')||'<span class="rk-empty">'+tr('Déposer ici','Drop here')+'</span>'}</div></div>`
   }).join('')}</div>
   <aside class="rk-side" data-drop-tier=""><button class="rk-back" data-place="">${label(null)}<span class="rk-total"></span></button>
   <input type="search" id="rk-search" aria-label="${tr('Rechercher parmi les mods à classer','Search unranked mods')}" placeholder="${tr('Rechercher un mod','Find a mod')}" value="${esc(term)}">
   <div class="rk-pool">${pool.map(card).join('')}<p class="rk-none">${pool.length?tr('Aucun résultat','No results'):state.mods.length?tr('Tous les mods sont classés.','All mods ranked.'):tr('Importe un mod dans ta bibliothèque.','Import a mod in your library.')}</p></div></aside></div></section>`;
   filter();q('.rk-board').scrollTop=boardY;q('.rk-pool').scrollTop=poolY;
   if(focused)q('#rk-search').focus({preventScroll:true});
 }
 async function commit(target,mode='move'){
   const previous=snapshot();
   if(saving||!target||JSON.stringify(previous)===JSON.stringify(target))return;
   saving=true;sync();
   try{
     await request('/api/rank-board',{previous,target});
     if(mode==='undo'){past.pop();future.push(previous)}
     else{past.push(previous);if(past.length>40)past.shift();if(mode==='redo')future.pop();else future.length=0}
     chosen.clear();
     const index=new Map(state.mods.map(m=>[m.id,m]));
     state.mods=target.map(([id,tier])=>Object.assign(index.get(id),{tier}));
     lastKey=JSON.stringify([target,state.tiers]);
     if(view==='tier')paint();
   }catch(e){toast(e.message,true);await refresh(true).catch(()=>{})}
   finally{saving=false;sync()}
 }
 function place(tier,source,before=null){
   if(saving)return;
   const ids=source&&!chosen.has(source)?new Set([source]):chosen;
   if(!ids.size){toast(tr('Sélectionne un ou plusieurs mods.','Select one or more mods.'));return}
   if(ids.has(before))return;
   const old=snapshot(),rest=old.filter(([id])=>!ids.has(id));
   let at=before?rest.findIndex(([id])=>id===before):-1;
   if(at<0)at=rest.length;
   rest.splice(at,0,...old.filter(([id])=>ids.has(id)).map(([id])=>[id,tier||null]));
   return commit(rest)
 }
 function options(){
   showDlg(`<div class="dialog-inner"><div class="dialog-header"><h2>${tr('Exporter en PNG','Export PNG')}</h2><button class="dialog-x" data-action="close-dialog" aria-label="${tr('Fermer','Close')}">×</button></div>
    <label class="field">${tr('Titre','Title')}<input id="rk-title" maxlength="64" value="${tr('Ma tier list DDLC','My DDLC tier list')}"></label>
    <p><label><input id="rk-unranked" type="checkbox" ${state.mods.some(m=>m.tier)?'':'checked'}> ${tr('Inclure les mods à classer','Include unranked mods')}</label></p>
    <p><label><input id="rk-empty" type="checkbox" checked> ${tr('Afficher les rangs vides','Show empty tiers')}</label></p>
    <div class="dialog-actions"><button class="btn" data-action="close-dialog">${tr('Annuler','Cancel')}</button><button class="btn primary" data-action="export-tier">${tr('Exporter','Export')}</button></div></div>`)
 }
 content.addEventListener('input',e=>{if(e.target.id==='rk-search'){term=e.target.value;filter()}});
 content.addEventListener('click',e=>{
   if(view!=='tier'||saving)return;
   const b=e.target.closest('button');if(!b)return;
   const {tierCard:id,rk,place:dest}=b.dataset;
   if(id){chosen.has(id)?chosen.delete(id):chosen.add(id);sync()}
   if(dest!==undefined)place(dest);
   if(rk==='clear'){chosen.clear();sync()}
   if(rk==='undo')commit(past.at(-1),rk);
   if(rk==='redo')commit(future.at(-1),rk);
   if(rk==='density'){compact=!compact;paint()}
   if(rk==='export')options();
 });
 document.addEventListener('keydown',e=>{
   if(view!=='tier'||dialog.open||e.target.closest('input,textarea,[contenteditable=true]'))return;
   if(e.key==='Escape'){chosen.clear();sync()}
   if(e.ctrlKey&&['z','y'].includes(e.key.toLowerCase())){
     e.preventDefault();const undo=e.key.toLowerCase()==='z'&&!e.shiftKey;
     commit((undo?past:future).at(-1),undo?'undo':'redo')
   }
 });
 return {paint,place,ink,leave(){chosen.clear();term=''}};
})();
