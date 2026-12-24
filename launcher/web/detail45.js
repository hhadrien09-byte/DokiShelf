'use strict';
(()=>{
 const t=tr;
 const make=(tag,cls,label)=>{
   const el=document.createElement(tag);el.className=cls;
   if(label)el.textContent=label;
   return el
 };
 let dispose=()=>{};
 function open(m){
   dispose();
   const sheet=dialogBody.querySelector('.sheet45'),bar=document.querySelector('#app .topbar'),side=document.querySelector('#app .sidebar');
   if(!sheet||!bar||!side)return;
   const q=s=>sheet.querySelector(s),head=q('.clean-edit-header'),identity=q('.edit-identity'),body=q('#mod-edit-body'),general=q('[data-panel-id=general]'),advanced=q('[data-panel-id=advanced]'),overview=q('.overview45');
   if(!head||!identity||!body||!general||!overview||!advanced)return;
   const back=q('[data-action=close-dialog]'),title=q('h2'),cover=q('.edit-art'),play=q('[data-action=play45]'),footer=q('.clean-edit-footer'),tabs=q('.page-tabs');
   if(!back||!title||!cover||!play||!footer||!tabs)return;
   const cat=byCat31.get(m.linked_id),meta=m.metadata||{};
   const linked=m.catalog_info||cat?.sheet_info||{};
   const description=[linked.description,cat?.sheet_info?.description,meta.description].find(x=>typeof x==='string'&&x.trim()&&x!=='—');
   const author=meta.author||cat?.author,genres=meta.genres?.length?meta.genres:cat?.genres||[],cast=meta.characters?.length?meta.characters:cat?.characters||[];
   sheet.classList.add('reader45');
   dialog.setAttribute('aria-label',m.title);
   const fit=()=>{
     const left=Math.round(Math.max(0,side.getBoundingClientRect().right));
     const top=Math.round(Math.max(0,bar.getBoundingClientRect().bottom));
     dialog.style.setProperty('--reader-left',Math.min(left,innerWidth*.36)+'px');
     dialog.style.setProperty('--reader-top',Math.min(top,innerHeight*.35)+'px')
   };
   const observer=new ResizeObserver(fit);observer.observe(bar);observer.observe(side);fit();
   const closeWatch=new MutationObserver(()=>{if(!sheet.isConnected||!dialog.open)dispose()});
   closeWatch.observe(dialogBody,{childList:true});closeWatch.observe(dialog,{attributes:true,attributeFilter:['open']});
   const outside=e=>{
     if(e.target!==dialog||!sheet.isConnected)return;
     // A native dialog owns its backdrop. Forward only clicks on visible shell controls.
     const r=dialog.getBoundingClientRect();
     if(e.clientX>=r.left&&e.clientY>=r.top)return;
     for(const button of document.querySelectorAll('#frame36 button,.sidebar [data-view],.sidebar [data-cmd=more]')){
       const box=button.getBoundingClientRect();
       if(!box.width||!box.height||e.clientX<box.left||e.clientX>=box.right||e.clientY<box.top||e.clientY>=box.bottom)continue;
       if(!button.closest('#frame36')){
         if(editDirty&&window.auto452){
           auto452.flush().then(()=>{if(sheet.isConnected){back.click();if(!dialog.open)button.click()}}).catch(()=>{});return
         }
         back.click();if(dialog.open)return
       }
       button.click();return
     }
   };
   dialog.addEventListener('click',outside);
   dispose=()=>{observer.disconnect();closeWatch.disconnect();dialog.removeEventListener('click',outside);dialog.style.removeProperty('--reader-left');dialog.style.removeProperty('--reader-top');dispose=()=>{}};
   const backdrop=make('img','d45-backdrop');backdrop.alt='';
   const backdropSrc=m.banner?'/banner/'+encodeURIComponent(m.id)+'?v='+encodeURIComponent(m.banner_rev):cover.querySelector('img')?.src;
   if(backdropSrc){
     if(!m.banner)backdrop.classList.add('d45-blur');
     backdrop.onerror=()=>backdrop.remove();backdrop.src=backdropSrc;head.prepend(backdrop)
   }
   back.className='d45-back';back.textContent='←  '+t('Retour','Back');back.setAttribute('aria-label',t('Retour','Back'));
   title.setAttribute('translate','no');
   const subtitle=[author,meta.version,Array.isArray(genres)&&genres.slice(0,3).join(' · ')].filter(Boolean).join('  ·  ');
   const status=q('.edit-status');
   if(subtitle)title.after(make('p','d45-by',subtitle));
   const ctas=make('div','d45-cta');
   if(m.ready||m.uninstalled||m.running)play.insertAdjacentHTML('afterbegin',launchIcon455(m));
   ctas.append(play,...overview.querySelectorAll('button[data-do]'));identity.lastElementChild.append(ctas);
   const time=make('div','d45-time');time.append(...overview.querySelectorAll('strong,span'));
   status?.append(time);overview.remove();
   const entry=make('section','d45-about'),personal=make('section','d45-review');
   personal.append(make('h3','',t('Mon avis','My review')));
   for(const node of [...general.children])personal.append(node);
   if(description&&!prefs31().play40?.spoilers43){
     entry.append(make('h3','',t('À propos','About')));
     const text=make('p','d45-text',description.trim());entry.append(text);
     if(description.length>380){
       const expand=make('button','d45-expand',t('Lire la suite','Read more'));expand.type='button';expand.setAttribute('aria-expanded','false');
       text.classList.add('d45-cut');
       expand.onclick=()=>{const cut=text.classList.toggle('d45-cut');expand.textContent=cut?t('Lire la suite','Read more'):t('Réduire','Show less');expand.setAttribute('aria-expanded',String(!cut))};
       entry.append(expand)
     }
   }
   if(Array.isArray(cast)&&cast.length)entry.append(make('p','d45-cast',cast.join('  ·  ')));
   const save=make('section','d45-saves');
   save.append(make('h3','',t('Sauvegardes','Saves')));
   const commands=make('div','d45-row');
   for(const b of q('.actions45')?.querySelectorAll('[data-p40=last],[data-p40=panel]')||[])commands.append(b);
   if(commands.childElementCount){save.append(commands);entry.append(save)}
   const similar=q('[data-match41]'),gallery=q('.gallery41');
   if(gallery)entry.append(gallery);
   if(similar)entry.append(similar);
   general.append(entry,personal);
   const saveButton=footer.querySelector('[data-action=save-edit]');
   if(saveButton)tabs.append(saveButton);
   footer.remove();
   const settings=q('[data-tab=advanced]');
   if(settings)settings.textContent=t('Réglages du mod','Mod settings');
   tabs.querySelector('[data-tab=general]').textContent=t('Aperçu','Overview');
   // Keep the original controls, field IDs and edit validation delegation.
   body.prepend(head,tabs);
   body.scrollTop=0;
   back.focus({preventScroll:true})
 }
 window.detail45={open};
})();
