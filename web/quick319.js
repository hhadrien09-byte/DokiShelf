(()=>{
 const shortcut=document.createElement('button');
 shortcut.id='shortcut319';shortcut.className='btn';shortcut.setAttribute('aria-keyshortcuts','Control+Space');
 shortcut.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8"/></svg>';
 $('#quick').before(shortcut);
 function label(){shortcut.title=tr('Accès rapide · Ctrl + Espace','Quick access · Ctrl + Space');shortcut.setAttribute('aria-label',shortcut.title)}
 label();new MutationObserver(label).observe($('#quick span'),{childList:true});
 document.addEventListener('click',e=>{if(e.target.closest('#manage319'))window.editor319(libraryGroup31)});
 shortcut.onclick=open;
 document.addEventListener('keydown',e=>{
   if(e.ctrlKey&&!e.altKey&&!e.shiftKey&&e.code==='Space'&&!dialog.open&&!e.isComposing){e.preventDefault();open()}
 });
 function open(){
   if(!state?.catalog||dialog.open)return;
   const page=tr('Page','Page'),local=tr('Bibliothèque','Library'),catalog=tr('Catalogue','Catalog');
   pop3(tr('Accès rapide','Quick access'),`<div class="q319"><label>${ic('search')}<input type="search" autocomplete="off" aria-label="${tr('Rechercher','Search')}" placeholder="${tr('Mod, collection ou page…','Mod, collection or page…')}" aria-controls="qrows319"></label><div id="qrows319"></div><footer><span>↑ ↓ &nbsp; ${tr('Parcourir','Browse')} &nbsp; · &nbsp; ↵ &nbsp; ${tr('Ouvrir','Open')}</span><button class="btn" id="qall319">${tr('Tout le catalogue','Full catalog')} →</button></footer></div>`);
   const input=$('.q319 input'),list=$('#qrows319'),groups={...window.groups319(),...window.shelf40?.folders()},linked=new Set(state.mods.map(m=>m.linked_id).filter(Boolean));
   const pages={photos:'Screenshots',timeline:'Session journal',compare:'Compare',library:'Library',saved:'My lists',activity:'Activity',home:'Home',profile:'My profile',vault:'Vault',settings:'Settings',discover:'Discover',care:'Maintenance',tier:'Rankings',studio:'My space',circle:'Circle',cinema:'Cinema',tonight:'Tonight',downloads:'Downloads'};
   let rows=[],index=0;
   function select(i){
     if(!rows.length)return;
     index=(i+rows.length)%rows.length;
     [...list.children].forEach((el,j)=>el.classList.toggle('chosen',index===j));
     list.children[index].scrollIntoView({block:'nearest'});
     input.setAttribute('aria-activedescendant','qitem319-'+index);
   }
   function paint(){
     const q=norm31(input.value);rows=[];
     const push=(title,type,score,run,m)=>{if(score>0)rows.push({title,type,score,run,m})};
     const rank=s=>norm31(s).includes(q)?7:window.shelf40?.near(q.split(' '),norm31(s))?2:0;
     for(const m of state.mods)push(m.title,local,q?scoreSearch31(m,q):m.running?12:m.last_session319?10:1,()=>editMod(m.id),m);
     rows.sort((a,b)=>b.score-a.score||b.m.last_session319-a.m.last_session319);
     if(!q)rows=rows.slice(0,4);
     for(const [k,name] of Object.entries(groups))push(name,tr('Collection','Collection'),q?rank(name):4,()=>{libraryGroup31=k;filter='Tous';search='';navigate('library')});
     if(!q)for(const m of window.shelf40?.history().slice(0,3)||[])push(m.title,tr('Récent','Recent'),3,()=>getMod(m.id)?editMod(m.id):showCatalogInfo(m),m);
     for(const [k,en] of Object.entries(pages)){
       const fr=k==='compare'?'Comparer':names[k];if(!fr)continue;
       push(tr(fr,en),page,q?rank(fr+' '+en):['timeline','compare'].includes(k)?5:0,()=>{if(k==='compare'){tab3='compare';navigate('saved')}else navigate(k)});
     }
     if(q)for(const m of state.catalog)if(!linked.has(m.id))push(m.title,catalog,scoreSearch31(m,q),()=>showCatalogInfo(m),m);
     if(q)rows.sort((a,b)=>b.score-a.score);
     rows=rows.slice(0,16);
     list.innerHTML=rows.map(({title,type,m},i)=>`<div><button id="qitem319-${i}" data-open319="${i}">${m?(type===local?art(m,'qpic319'):catalogArtwork(m,'qpic319')):'<span class="qpic319">↗</span>'}<strong translate="no">${esc(title)}</strong><small>${type}</small></button>${type===local&&(m.running||m.ready)?`<button class="btn" data-play319="${i}">${m.running?tr('Reprendre','Resume'):tr('Jouer','Play')}</button>`:''}</div>`).join('')||'<p>'+tr('Aucun résultat','No results')+'</p>';
     input.removeAttribute('aria-activedescendant');select(0);
   }
   function go(i){const r=rows[i];if(!r)return;if(!r.m)closeDlg();r.run()}
   list.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.play319!=null){const id=rows[b.dataset.play319].m.id;closeDlg();launch(id)}else go(b.dataset.open319)};
   input.oninput=paint;
   input.onkeydown=e=>{if(e.isComposing)return;if(['ArrowDown','ArrowUp','Enter'].includes(e.key)){e.preventDefault();if(e.key==='Enter')go(index);else select(index+(e.key==='ArrowDown'?1:-1))}};
   $('#qall319').onclick=()=>{closeDlg();reset31();catalogSearch=input.value;discoverTab='catalog';navigate('discover')};
   paint();input.focus();
 }
})();
