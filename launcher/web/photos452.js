'use strict';
(()=>{
 const t=tr,e=esc,per=12,marks=()=>prefs31().photoStars452||[],links=()=>prefs31().photoMods452||{};
 let clean=()=>{},refresh=null;
 window.addEventListener('dokiShot40',async ev=>{
   const name=ev.detail?.name;
   if(!ev.detail?.ok||!name)return;
   if(prefs31().shotSound457!==false)request('/api/desktop40',{action:'shutter',name}).catch(()=>{});
   const m=state.mods.find(x=>x.game_pid&&x.game_pid===window.dokiPid40);
   if(m&&!prefs31().private40){
     try{await save31('photoMods452',Object.fromEntries([...Object.entries(links()),[name,m.id]].slice(-3000)))}catch(err){toast(err.message,true)}
   }
   refresh?.()
 });
 function open(){
   const page=document.createElement('section');page.id='photos452';content.replaceChildren(page);
   const scope=new AbortController(),urls=new Map(),pending=new Map();
   let data=[],filtered=[],offset=0,onlyStars=false,group='',cycle=0,serial=0,active=-1,preview='',writing=false;
   const locale=english()?'en':'fr',date=n=>new Date(n).toLocaleString(locale,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
   const title=r=>getMod(r.mid||links()[r.name])?.title||t('Images Windows','Windows Pictures');
   const key=r=>r.mid+'/'+r.name;
   const heart=r=>trash?'':`<button class="star452" aria-label="${t('Favori','Favorite')}" aria-pressed="${marks().includes(key(r))}">${ic('fav')}</button>`;
   const arrow=(direction,label)=>`<button class="btn" aria-label="${label}" data-direction="${direction}">${ic('next')}</button>`;
   page.innerHTML=`<div class="tools452"><button id="all452" aria-pressed="true">${t('Toutes','All')}</button><button id="fav452" aria-pressed="false">${t('Favoris','Favorites')}</button><button id="trash455" aria-pressed="false">${t('Corbeille','Trash')}</button><select aria-label="${t('Filtrer par jeu','Filter by game')}"></select><button class="btn" id="reload452" aria-label="${t('Actualiser','Refresh')}" title="${t('Actualiser','Refresh')}">↻</button><button class="btn" data-p40="folder">${t('Dossier F12','F12 folder')}</button></div><div class="meta452"><span role="status"></span><small>${e(window.desk44.key('shot'))} · ${t('Capturer en jeu','Capture in game')}</small></div><div class="grid452"></div><div class="turn452"></div>`;
   const q=s=>page.querySelector(s),grid=q('.grid452'),status=q('[role=status]'),select=q('select');
   const imageKey=r=>JSON.stringify([trash,r.mid,r.name,r.revision??r.time]);
   function free(keep=new Set()){
     for(const [id,url] of urls)if(!keep.has(id)){URL.revokeObjectURL(url);urls.delete(id)}
   }
   function reset(){active=-1;serial++;if(preview)URL.revokeObjectURL(preview);preview=''}
   clean=()=>{cycle++;scope.abort();refresh=null;free();reset();clean=()=>{}};
   dialog.addEventListener('close',reset,{signal:scope.signal});
   async function fetchBlob(r){
       const res=trash?await sessionFetch('/api/desktop40',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload(r,'trash-image')),signal:scope.signal}):r.mid?await sessionFetch('/shot/'+r.mid+'/'+r.name+'?token='+encodeURIComponent(sessionToken),{signal:scope.signal}):
        await sessionFetch('/api/desktop40',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'image',name:r.name}),signal:scope.signal});
       if(!res.ok)throw Error();
       return res.blob()
   }
   async function load(r,img,large=false){
     const n=large?serial:cycle,id=imageKey(r);
     try{
       let url=urls.get(id);
       if(!url){
         if(!pending.has(id))pending.set(id,fetchBlob(r).finally(()=>pending.delete(id)));
         const blob=await pending.get(id);
         if(!img.isConnected||n!==(large?serial:cycle))return;
         url=urls.get(id)||URL.createObjectURL(blob);
         if(!urls.has(id)){
           if(large)preview=url;else urls.set(id,url)
         }
       }
       img.src=url;await img.decode();
       if(large&&n===serial&&img.isConnected)img.closest('.viewer452').querySelector('.dims452').textContent=img.naturalWidth+' × '+img.naturalHeight
     }catch{if(img.isConnected&&n===(large?serial:cycle))img.replaceWith(t('Image indisponible','Image unavailable'))}
   }
   function viewPhoto(i){
     if(!filtered.length)return;
     reset();active=(i+filtered.length)%filtered.length;
     const r=filtered[active],box=`<section class="viewer452"><header><strong translate="no">${e(title(r))}</strong><span>${date(r.time)}</span>${heart(r)}<button class="dialog-x" data-action="close-dialog" aria-label="${t('Fermer','Close')}">×</button></header><main>${arrow(-1,t('Précédente','Previous'))}<div><img alt="${e(title(r))}"></div>${arrow(1,t('Suivante','Next'))}</main><footer><span>${active+1} / ${filtered.length}</span><span class="dims452"></span><span>PNG</span></footer></section>`;
     const focus=dialog.querySelector(':focus')?.dataset.direction;
     showDlg(box);dialog.setAttribute('aria-label',title(r));
     const viewer=dialog.querySelector('.viewer452');
     viewer.querySelectorAll('[data-direction]').forEach(b=>{b.disabled=filtered.length<2;b.onclick=()=>viewPhoto(active+Number(b.dataset.direction))});
     if(!trash)viewer.querySelector('.star452').onclick=()=>star(r);
     viewer.querySelector(focus?'[data-direction="'+focus+'"]':'.dialog-x').focus();
     load(r,viewer.querySelector('img'),true)
   }
   dialog.addEventListener('keydown',evt=>{
     if(active<0||!dialog.querySelector('.viewer452')||evt.altKey||evt.ctrlKey)return;
     if(['ArrowLeft','ArrowRight'].includes(evt.key)){evt.preventDefault();evt.stopPropagation();viewPhoto(active+(evt.key==='ArrowRight'?1:-1))}
   },{signal:scope.signal});
   async function star(r){
     if(writing)return;writing=true;
     try{
       const set=new Set(marks()),k=key(r);if(set.has(k))set.delete(k);else set.add(k);
       await save31('photoStars452',[...set]);
       if(!page.isConnected)return;
       const now=String(set.has(k));
       if(filtered[active]===r)dialog.querySelector('.viewer452 .star452')?.setAttribute('aria-pressed',now);
       grid.querySelector('[data-idx="'+filtered.indexOf(r)+'"] .star452')?.setAttribute('aria-pressed',now);
       if(onlyStars&&!dialog.open)draw()
     }catch(err){toast(err.message,true)}finally{
       writing=false;
       if(deferred&&page.isConnected&&!dialog.open)refresh()
     }
   }
   function draw(){
     const n=++cycle,previous=new Map();
     for(const img of grid.querySelectorAll('img[src]'))if(img.naturalWidth)previous.set(img.src,img);
     const fav=new Set(marks());
     filtered=data.filter(r=>(!group||r.group===group)&&(!onlyStars||fav.has(key(r))));
     if(offset>=filtered.length)offset=Math.max(0,Math.floor((filtered.length-1)/per)*per);
     status.textContent=filtered.length+' '+t('capture','screenshot')+(filtered.length===1?'':'s');
     q('#trash455').setAttribute('aria-pressed',String(trash));q('#all452').setAttribute('aria-pressed',String(!onlyStars&&!trash));q('#fav452').setAttribute('aria-pressed',String(onlyStars));
     const rows=filtered.slice(offset,offset+per);
     free(new Set(rows.map(imageKey)));
     grid.innerHTML=rows.map((r,j)=>`<article data-idx="${offset+j}"><button class="photo452"><div><img alt="${e(title(r))}"></div><strong translate="no">${e(title(r))}</strong><small>${date(r.time)}</small></button>${heart(r)}</article>`).join('')||
       `<div class="empty452">${ic('photos')}<h2>${trash?t('Corbeille vide','Trash is empty'):onlyStars?t('Aucun favori','No favorites'):t('Aucune capture','No screenshots')}</h2><p>${trash?t('Les captures supprimées apparaîtront ici.','Deleted screenshots will appear here.'):onlyStars?t('Clique sur le cœur d’une capture.','Click the heart on a screenshot.'):t('En jeu, appuie sur ','In game, press ')+e(window.desk44.key('shot'))+t(' pour garder une scène.',' to save a scene.')}</p></div>`;
     const turn=q('.turn452');
     turn.innerHTML=filtered.length>per?arrow(-1,t('Précédente','Previous'))+(offset/per+1)+' / '+Math.ceil(filtered.length/per)+arrow(1,t('Suivante','Next')):'';
     turn.querySelectorAll('button').forEach(b=>{const d=Number(b.dataset.direction);b.disabled=d<0?!offset:offset+per>=filtered.length;b.onclick=()=>{offset+=per*d;draw();page.scrollIntoView({block:'start'})}});
     const queue=[];
     rows.forEach((r,i)=>{
       const img=grid.children[i].querySelector('img'),same=previous.get(urls.get(imageKey(r)));
       if(same){same.alt=img.alt;img.replaceWith(same)}
       else queue.push([r,img])
     });
     let j=0;async function worker(){while(j<queue.length&&cycle===n)await load(...queue[j++])}
     worker();worker();worker()
   }
   grid.onclick=evt=>{const card=evt.target.closest('article');if(!card)return;const i=Number(card.dataset.idx);if(evt.target.closest('.star452'))star(filtered[i]);else viewPhoto(i)};
   dialog.addEventListener('close',()=>{
     if(!page.isConnected)return;
     if(deferred&&!writing)refresh();
     else if(onlyStars)draw()
   },{signal:scope.signal});
   let trash=false,revision=0,deferred=false,missing=0;
   const menu=document.createElement('div');
   menu.className='shotMenu455';menu.setAttribute('role','menu');menu.setAttribute('popover','auto');
   scope.signal.addEventListener('abort',()=>menu.remove());
   const payload=(r,action)=>({action,mid:r.mid,name:r.name,revision:r.revision,trash});
   const removeLabel=()=>trash?t('Supprimer définitivement','Delete permanently'):t('Supprimer','Delete');
   async function confirmShot(r){
     const box=document.createElement('dialog');box.className='confirm454';box.setAttribute('aria-labelledby','shotTitle455');
     box.innerHTML=`<h2 id="shotTitle455">${removeLabel()}${t(' ?','?')}</h2><strong translate="no">${e(title(r))}</strong> · ${date(r.time)}
     <p>${trash?t('Le fichier sera effacé du disque. Cette action est irréversible.','The file will be erased from disk. This cannot be undone.'):t('Tu pourras restaurer cette capture depuis la corbeille de la galerie.','You can restore this screenshot from the gallery trash.')}</p>
     <form method="dialog"><button class="btn" autofocus value="cancel">${t('Annuler','Cancel')}</button><button class="btn danger" value="yes">${removeLabel()}</button></form>`;
     document.body.append(box);box.addEventListener('keydown',ev=>ev.stopPropagation());
     return new Promise(resolve=>{box.onclose=()=>{box.remove();resolve(box.returnValue==='yes')};box.showModal()})
   }
   async function command(r,k){
     if(writing||!r||!page.isConnected)return;
     if(k==='open')return viewPhoto(filtered.indexOf(r));
     if(k==='star')return star(r);
     writing=true;
     try{
       if(k==='photo-folder'){await request('/api/desktop40',payload(r,k));return}
       if(k!=='restore-photo'&&!await confirmShot(r))return;
       if(!page.isConnected)return;
       await request('/api/desktop40',{...payload(r,k),confirmed:true});
       if(!page.isConnected)return;
       if(dialog.open&&dialog.querySelector('.viewer452'))closeDlg();
       // Only remove the exact confirmed file. The remaining page keeps its decoded images.
       revision++;
       data=data.filter(item=>imageKey(item)!==imageKey(r));
       rebuild();
       if(k==='purge-photo'){
         try{
           if(marks().includes(key(r)))await save31('photoStars452',marks().filter(v=>v!==key(r)));
           if(!r.mid&&links()[r.name]){const next={...links()};delete next[r.name];await save31('photoMods452',next)}
         }catch(err){toast(err.message,true)}
       }
     }catch(err){toast(err.message,true)}finally{
       writing=false;
       if(deferred&&page.isConnected&&!dialog.open)refresh()
     }
   }
   function onMenu(ev,r,owner){
     if(!r||writing)return;
     ev.preventDefault();ev.stopPropagation();
     if(menu.matches(':popover-open'))menu.hidePopover();
     const large=dialog.open;
     (large?dialog:page).append(menu);
     const items=[];
     if(!large)items.push(['open',t('Agrandir','View full size')]);
     if(trash)items.push(['restore-photo',t('Restaurer','Restore')]);
     else items.push(['star',marks().includes(key(r))?t('Retirer des favoris','Remove from favorites'):t('Ajouter aux favoris','Add to favorites')]);
     items.push(['photo-folder',t('Ouvrir le dossier','Open folder')],[trash?'purge-photo':'trash-photo',removeLabel()]);
     menu.innerHTML=items.map(([k,label])=>`<button role="menuitem" data-shot455="${k}">${label}</button>`).join('');
     menu.onclick=evt=>{const b=evt.target.closest('button');if(!b)return;menu.hidePopover();owner.focus({preventScroll:true});command(r,b.dataset.shot455)};
     menu.onkeydown=evt=>{
       evt.stopPropagation();const buttons=[...menu.children],n=buttons.indexOf(document.activeElement);
       if(['Escape','Tab'].includes(evt.key)){evt.preventDefault();menu.hidePopover();owner.focus({preventScroll:true});return}
       if(['ArrowUp','ArrowDown'].includes(evt.key)){evt.preventDefault();buttons[(n+(evt.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()}
     };
     const rect=owner.getBoundingClientRect();
     menu.showPopover();
     menu.style.left=Math.max(6,Math.min(ev.clientX||rect.left,innerWidth-menu.offsetWidth-8))+'px';
     menu.style.top=Math.max(6,Math.min(ev.clientY||rect.top,innerHeight-menu.offsetHeight-8))+'px';
     menu.firstElementChild.focus({preventScroll:true})
   }
   for(const root of [grid,dialog]){
     for(const kind of ['contextmenu','keydown'])root.addEventListener(kind,ev=>{
       if(ev.target.closest('.shotMenu455')||document.querySelector('.confirm454[open]'))return;
       const card=ev.target.closest('article[data-idx]'),viewer=ev.target.closest('.viewer452');
       if(!card&&!viewer)return;
       const r=filtered[card?Number(card.dataset.idx):active];
       if(kind==='contextmenu'||ev.key==='ContextMenu'||(ev.shiftKey&&ev.key==='F10'))onMenu(ev,r,card?.querySelector('.photo452')||viewer.querySelector('.dialog-x'));
       else if(ev.key==='Delete'&&!ev.repeat){ev.preventDefault();ev.stopPropagation();command(r,trash?'purge-photo':'trash-photo')}
     },{signal:scope.signal})
   }
   q('#trash455').onclick=()=>{if(writing||trash)return;trash=true;onlyStars=false;offset=0;refresh()};


   function normal(stars){if(writing)return;onlyStars=stars;offset=0;if(trash){trash=false;refresh()}else draw()}
   q('#all452').onclick=()=>normal(false);
   q('#fav452').onclick=()=>normal(true);
   select.onchange=()=>{group=select.value;offset=0;draw()};
   function rebuild(){
       const options=new Map();
       for(const r of data){r.group=r.mid||getMod(links()[r.name])?.id||'windows';options.set(r.group,title(r))}
       if(!options.has(group))group='';
       select.replaceChildren(new Option(t('Tous les jeux','All games'),''));
       for(const [id,name] of [...options].sort((a,b)=>a[1].localeCompare(b[1])))select.add(new Option(name,id));
       select.value=group;draw();
       if(missing)status.textContent+=t(' · Fichiers inaccessibles : ',' · Unavailable files: ')+missing
   }
   let displayedTrash=false;
   refresh=async()=>{
     if(writing||(dialog.open&&dialog.querySelector('.viewer452'))){deferred=true;return}
     deferred=false;
     const ticket=++revision;
     if(displayedTrash!==trash){
       displayedTrash=trash;cycle++;free();data=[];filtered=[];grid.replaceChildren();q('.turn452').replaceChildren()
     }
     if(menu.matches(':popover-open'))menu.hidePopover();
     status.textContent=t('Lecture des captures…','Loading screenshots…');
     try{
       const res=await request('/api/desktop40',{action:'photos',trash});
       if(ticket!==revision||!page.isConnected)return;
       if(writing||dialog.open){deferred=true;return}
       data=res.photos;missing=res.missing;
       rebuild()
     }catch(err){if(ticket===revision)status.textContent=err.message}
   };
   q('#reload452').onclick=refresh;refresh()
 }
 window.photos452={open,dispose:()=>clean()}
})();
