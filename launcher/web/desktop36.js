'use strict';
(()=>{
 const popup=document.createElement('div'),past=[],future=[];
 popup.id='context36';popup.hidden=true;popup.setAttribute('role','menu');document.body.append(popup);
 let owner=null,travelling=false;
 function hide(restore=false){
   if(popup.hidden)return;
   popup.hidden=true;if(restore)owner?.focus({preventScroll:true});owner=null
 }
 function menu(e,m,card){
   const id=m.id,local=getMod(id),label=tr('Télécharger','Download');
   owner=e.owner||card.querySelector('button')||card;
   const action=(a,text)=>'<button data-action="'+a+'" data-id="'+esc(id)+'">'+text+'</button>';
   popup.innerHTML='<strong translate="no">'+esc(m.title)+'</strong>'+
     (local?btn31('local',tr('Ouvrir','Open'),id)+(m.ready||m.running?action('launch',m.running?tr('Reprendre','Resume'):tr('Jouer','Play')):'')+(window.design45?.enabled()?toggle3(m,'fav',true)+toggle3(m,'wish',true):'')+(window.play40?.actions(m)||'')+localActions31(m):
       btn31('info',tr('Ouvrir la fiche','Open details'),id)+action('catalog-download',label)+'<hr>'+['fav','wish','compare'].map(k=>toggle3(m,k,true)).join(''));
   if(local&&window.design45?.enabled()){
     popup.querySelectorAll('[data-p40=runtime],[data-cmd=manage],[data-cmd=frame],[data-cmd=routes],.percent40,[data-cmd=notebook]').forEach(el=>el.remove());
     const fav=popup.querySelector('[data-do=fav]');
     const last=popup.querySelector('[data-p40=last],[data-p40=panel]');
     if(last&&fav)fav.before(last);
     fav?.before(document.createElement('hr'));
     popup.querySelector('[data-p40=shortcut]')?.before(document.createElement('hr'));
   }
   if(local&&!m.running){
     popup.insertAdjacentHTML('beforeend','<hr>'+(m.uninstalled?action('launch',tr('Réinstaller','Reinstall')):action('uninstall454',tr('Désinstaller','Uninstall')))+action('delete-mod',tr('Supprimer de la bibliothèque','Remove from library')))
   }
   for(const b of popup.querySelectorAll('button')){
     b.setAttribute('role',b.hasAttribute('aria-pressed')?'menuitemcheckbox':'menuitem');
     if(b.hasAttribute('aria-pressed'))b.setAttribute('aria-checked',b.getAttribute('aria-pressed'))
   }
   popup.setAttribute('aria-label',m.title);popup.hidden=false;
   const r=card.getBoundingClientRect();
   popup.style.left=Math.max(6,Math.min(e.clientX||r.left,innerWidth-popup.offsetWidth-8))+'px';
   popup.style.top=Math.max(6,Math.min(e.clientY||r.top,innerHeight-popup.offsetHeight-8))+'px';
   popup.querySelector('button').focus({preventScroll:true})
 }
 popup.addEventListener('click',e=>{if(e.target.closest('button'))hide(true)});
 popup.addEventListener('keydown',e=>{
   const items=[...popup.querySelectorAll('button')],i=items.indexOf(document.activeElement);
   if(['Escape','Tab'].includes(e.key)){e.preventDefault();e.stopPropagation();hide(true);return}
   const n={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key];
   if(n!=null){e.preventDefault();e.stopPropagation();items[(n+items.length)%items.length].focus({preventScroll:true})}
 });
 document.addEventListener('pointerdown',e=>{if(!popup.contains(e.target))hide()},true);
 document.addEventListener('scroll',e=>{if(!popup.contains(e.target))hide()},true);
 window.addEventListener('blur',()=>hide());window.addEventListener('resize',()=>hide());
 const snapshot=()=>({view,y:window.scrollY,search,filter,discoverTab,activityTab,settingsTab});
 function visit(){
   hide();if(travelling)return;
   past.push(snapshot());if(past.length>40)past.shift();future.length=0
 }
 function go(forward){
   if(dialog.open||busy||view==='cinema')return;
   const to=(forward?future:past).pop();if(!to)return;
   (forward?past:future).push(snapshot());travelling=true;
   try{
     navigate(to.view);
     search=to.search;filter=to.filter;discoverTab=to.discoverTab;settingsTab=to.settingsTab;activityTab=to.activityTab;
     render();window.scrollTo(0,to.y)
   }finally{travelling=false}
 }
 document.addEventListener('click',ev=>{
   const owner=ev.target.closest('.more457');if(!owner||dialog.open)return;
   const card=owner.closest('.leaf34'),mod=getMod(card.querySelector('.card-open').dataset.id);
   if(!mod)return;
   const r=owner.getBoundingClientRect();
   menu({clientX:r.left,clientY:r.bottom+4,owner},mod,card)
 });
 window.desktop36={visit,menu};
 const controls=document.createElement('div');controls.id='frame36';
 const glyph=d=>'<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.15" aria-hidden="true"><path d="'+d+'"/></svg>';
 function frameButton(id,d,fn){
   const b=document.createElement('button');b.type='button';b.id=id;b.innerHTML=glyph(d);
   b.onclick=fn;controls.append(b);return b
 }
 function command(name){return request('/api/version?window36='+name).catch(e=>toast(e.message,true))}
 const mini=window.dokiControls36&&frameButton('min36','M1 6.5h10',()=>command('minimize'));
 const max=window.dokiControls36&&frameButton('max36','',()=>command('maximize'));
 const close=frameButton('close36','M1 1L11 11M11 1L1 11',()=>window.quitDesktop36());
 function labels(){
   const set=(b,title)=>{if(b){b.title=title;b.setAttribute('aria-label',title)}};
   set(mini,tr('Réduire','Minimize'));set(close,tr('Quitter DokiShelf','Quit DokiShelf'));
   if(max){
     set(max,window.dokiMaximized36?tr('Restaurer','Restore'):tr('Agrandir','Maximize'));
     max.innerHTML=glyph(window.dokiMaximized36?'M1.5 3.5h7v7h-7zM3.5 3.5v-2h7v7h-2':'M1.5 1.5h9v9h-9z')
   }
 }
 document.querySelector('.topbar').append(controls);
 labels();window.addEventListener('dokiWindowState36',labels);
 new MutationObserver(labels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 if(!native314())return;
 document.documentElement.classList.add('desktop36');
 document.addEventListener('keydown',e=>{
   if(e.altKey&&!e.ctrlKey&&!e.shiftKey&&['ArrowLeft','ArrowRight'].includes(e.key)&&!e.target.closest('input,textarea,select,[contenteditable]')){
     e.preventDefault();go(e.key==='ArrowRight')
   }
   if(e.ctrlKey&&!e.altKey&&e.key===','&&!dialog.open&&!busy){e.preventDefault();navigate('settings')}
 });
 document.addEventListener('mouseup',e=>{if(e.button===3||e.button===4){e.preventDefault();go(e.button===4)}});
 document.addEventListener('dragstart',e=>{if(e.target.closest('img,a')&&!e.target.closest('[draggable=true]'))e.preventDefault()});
 document.addEventListener('drop',e=>{if(!e.dataTransfer.types.includes('Files')&&!e.target.closest('textarea,input,[contenteditable]'))e.preventDefault()});
})();
