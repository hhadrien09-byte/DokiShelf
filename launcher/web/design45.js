'use strict';
(()=>{
 const root=document.documentElement;
 const enabled=()=>prefs31().design45!=='classic';
 const sync=()=>root.classList.toggle('design45',enabled());
 const layout=()=>enabled()?(['list','grid','posters','books'].includes(prefs31().layout45)?prefs31().layout45:'grid'):state.appearance?.library_layout||'list';
 const t=tr,e=esc;
 const icons={
 home:'M3 19V5q4-1 9 2 5-3 9-2v14q-4-1-9 2-5-3-9-2M12 7v14M16 5v7l1.5-1.6L19 12V5',
 library:'M3 4h4v16H3zM3 15h4M10 3v17M13 5l4-1 4 15-4 1zM16 15l4-1',
 discover:'M12 2a10 10 0 1 0 .01 0M16.5 7.5l-3 6-6 3 3-6zM12 2v2m0 16v2M2 12h2m16 0h2',
 saved:'M12 21C9 18 2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-7 10-10 13Z',
 tier:'M3 4h18v3H3zM3 10.5h14v3H3zM3 17h9v3H3z',
 activity:'M4 20v-6m5 6V7m5 13V4m5 16v-9',
 more:'M5 12h.2M12 12h.2M19 12h.2'
 };
 function nav(order,hidden,label){
   if(!enabled())return;
   const box=$('.clean-nav');
   for(const b of box.querySelectorAll('button')){
     const k=b.dataset.view||'more';
     if(k==='saved'){
       const name=t('Favoris','Favorites');
       b.querySelector('span').textContent=name;b.title=name;b.setAttribute('aria-label',name);
       b.onclick=()=>{tab3='fav'}
     }
     if(icons[k])b.querySelector('path')?.setAttribute('d',icons[k]);
     if(k==='more')b.querySelector('svg')?.setAttribute('stroke-width','3.6');
     if(k==='library'&&!prefs31().private40){
       const n=state.mods.filter(m=>!window.reading43?.hidden(m)).length;
       if(n)b.insertAdjacentHTML('beforeend','<small aria-hidden="true">'+n+'</small>')
     }
   }
   const extra=order.filter(k=>hidden.includes(k)&&k!==view);
   box.querySelector('.more31').dataset.more45=extra.join(',');
 }
 function extra(){
   const keys=$('.more31')?.dataset.more45?.split(',').filter(k=>navKeys31.includes(k))||[];
   return keys.map(k=>btn31('go',e(t(names[k],{photos:'Screenshots',home:'Home',library:'Library',discover:'Discover',saved:'My lists',tier:'Rankings',activity:'Activity',studio:'My space',vault:'Vault'}[k])),k)).join('')
 }
 const pick=(m,local)=>local?modArtURL(m):catalogArtURL(m?.sheet_image);
 const play='<svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M3 1.6Q3 .5 4 1L16 8.3Q17 9 16 9.7L4 17Q3 17.5 3 16.4Z"/></svg>';
 function image(m,local,cls){
   const src=pick(m,local);
   return `<div class="${cls}" aria-hidden="true">${src?`<img data-mod-art src="${e(src)}" alt="" draggable="false">`:bookArtwork(true)}</div>`
 }
 function hero(stack,last,best,meter){
   const local=!!last;
   const m=last||best[0];
   if(!m)return reading34(stack,last,'',meter);
   const id=e(m.id),src=local&&m.banner?'/banner/'+id+'?v='+encodeURIComponent(m.banner_rev):pick(m,local);
   const by=m.metadata?.author||m.author||m.catalog_info?.author;
   const meta=local?[by,m.play_seconds?formatTime(m.play_seconds)+' '+t('de jeu','played'):'',meter]:[by,...(m.genres||[]).slice(0,2)];
   const i=stack.indexOf(last);
   const flip=(n,label)=>`<button type="button" class="turn34" data-turn34="${e(stack[(i+n+stack.length)%stack.length].id)}" aria-label="${label}" title="${label}">${ic('next')}</button>`;
   return `<section class="scene3 hero31 feature45" aria-label="${t('À la une','Featured')}">
    ${src?`<img class="haze45" alt="" src="${e(src)}">`:''}
    <div class="jacket34 face45" aria-hidden="true">${m.banner&&local?`<img class="art45" alt="" src="${e(src)}">`:image(m,local,'mark45')}</div>
    <div class="story45">
      <div class="chapter45">${ic('saved')}${local?(m.running?t('En jeu','Now playing'):t('Dernière lecture','Continue reading')):t('Notre sélection','Featured story')}</div>
      <h2 translate="no" aria-live="polite">${e(m.title)}</h2>
      <p>${e(meta.filter(Boolean).join('   ·   '))}</p>
      <div class="choices45">${local?(m.play_seconds||m.running?btn31('resume',play+t('Reprendre','Continue'),m.id,'primary'):`<button class="btn primary" data-action="launch" data-id="${id}">${play}${t('Jouer','Play')}</button>`):btn31('info',t('Découvrir le mod','View mod'),m.id,'primary')}
      ${local?btn31('local',t('Fiche du mod','Mod details'),m.id):go31('discover',t('Catalogue','Browse mods'))}</div>
    </div>
    ${stack.length>1?`<div class="folio34 turns45">${flip(-1,t('Précédent','Previous'))}${flip(1,t('Suivant','Next'))}</div>`:''}
   </section>`
 }
 function home(stack,last,best,meter,slots,recent){
   if(recent.length)slots.recent=heading3(t('Dernières sorties','Recent releases'),go31('discover',t('Catalogue','Catalog')+ic('next')))+
     '<div class="releases45">'+recent.map(m=>{
       const stamp=m.sheet_info?.release_date||'',date=new Date(stamp+'T12:00:00');
       const when=Number.isFinite(date.getTime())?date.toLocaleDateString(english()?'en':'fr',{day:'numeric',month:'short',year:'numeric'}):stamp;
       return `<button type="button" data-action="catalog-info" data-id="${e(m.id)}">${catalogArtwork(m,'thumb45')}<strong translate="no">${e(m.title)}</strong><time>${e(when)}</time></button>`
     }).join('')+'</div>';
   const a=opt31(),opts=prefs31().play40||{};
   const list=[...new Set([...(state.sessions||[]).map(r=>getMod(r.mod_id)),...stack])].filter(m=>m&&m!==last&&!window.reading43?.hidden(m)).slice(0,6);
   if(list.length)slots.ongoing=heading3(t('Joués récemment','Recently played'),go31('library',t('Bibliothèque','Library')+ic('next')))+
    '<div class="shelf3 recents45">'+list.map(m=>`<article class="tile3" data-card31="${e(m.id)}"><button class="open3" data-action="edit" data-id="${e(m.id)}">${image(m,true,'paper3')}<strong translate="no">${e(m.title)}</strong><small>${e(formatTime(m.play_seconds||0))}</small></button></article>`).join('')+'</div>';
   if(!last&&best.length)slots.best=best.length>1?heading3(t('Pour toi','For you'),go31('discover',t('Catalogue','Catalog')+ic('next')))+shelf3(best.slice(1)):'';
   const order=widgetOrder31().filter(k=>!(a.hideWidgets||[]).includes(k));
   const guide=welcome33();
   const quick=`<div class="desk34 homeLinks45"><button class="btn" data-match41="">DokiMatch</button>${go31('cinema',ic('cinema')+t('Cinéma','Cinema'))}${btn31('widgets',ic('settings')+t('Personnaliser','Customize'))}</div>`;
   const intro=!state.mods.length&&!journal3.tour||welcomeOpen33;
   return hero(stack,last,best,meter)+(intro?guide:'')+(opts.quiet43?'':order.map(k=>slots[k]).join(''))+quick+(intro?'':guide)
 }
 function settings(){
   return `<section class="settings-card locale45 skin45"><label for="skin45">${t('Interface','Interface')}</label><select id="skin45"><option value="new" ${enabled()?'selected':''}>DokiShelf 4.5</option><option value="classic" ${enabled()?'':'selected'}>${t('Classique · 4.4','Classic · 4.4')}</option></select></section>`
 }
 document.addEventListener('change',async ev=>{
   const b=ev.target;if(b.id!=='skin45')return;
   b.disabled=true;
   try{await save31('design45',b.value);sync();libraryLayout=layout();render();$('#skin45')?.focus()}
   catch(err){b.disabled=false;b.value=enabled()?'new':'classic';toast(err.message,true)}
 });
 function mark(b){
   if(!enabled())return;
   if(opt31().sounds&&b.getAttribute('aria-pressed')==='true')note31(880,.14);
   if(!motion31()||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const current=b.isConnected?b:[...document.querySelectorAll('[data-do][data-id]')].find(x=>x.dataset.id===b.dataset.id&&x.dataset.do===b.dataset.do);
   current?.querySelector('svg')?.animate([{transform:'scale(.7)'},{transform:'scale(1.24) rotate(-8deg)'},{transform:'none'}],{duration:225})
 }
 function catalog(){
   if(!enabled())return;
   const bar=$('.discover34'),controls=$('.catalog-controls'),filters=$('.filters3'),source=$('.catalog-source-header'),online=$('.catalog-online');
   if(!bar||!controls||!filters||!source||!online)return;
   bar.before(controls);
   const web=controls.querySelector('[data-action=catalog-search-online]');
   const more=document.createElement('details');
   more.className='sources45';
   const label=document.createElement('summary');label.textContent=t('Sources et liens','Sources and links');
   more.append(label,source,online);if(web)more.append(web);
   bar.after(more);
   const select=controls.querySelector('#focus-mode31'),character=controls.querySelector('#catalog-character');
   if(select&&character){
     const update=()=>select.hidden=!character.value&&!filter3.also&&(!filter3.scope||filter3.scope==='solo');
     character.addEventListener('change',update);update()
   }
 }
 function presence(){
   if(!enabled())return;
   const first=$('#rpc-details'),second=$('#rpc-state'),panel=first?.closest('.rpc-options');
   if(!panel||!second||panel.querySelector('.presence45'))return;
   const preview=document.createElement('div');
   preview.className='presence45';
   preview.innerHTML='<small>'+t('Aperçu du texte Discord · exemple local','Discord text preview · local example')+'</small><strong translate="no"></strong><span translate="no"></span>';
   first.closest('.form-row').before(preview);
   const draw=()=>{
     const title='Autumn Letters',total=panel.querySelector('[data-rpc-bool=show_total]').checked?'Total : 2 h 15 min':'',session=panel.querySelector('[data-rpc-bool=show_session]').checked?'Session : 18 min':'';
     const format=s=>s.replaceAll('{mod}',title).replaceAll('{total}',total).replaceAll('{session}',session).replace(/^[ •·|\-]+|[ •·|\-]+$/g,'').slice(0,128);
     preview.querySelector('strong').textContent=format(first.value)||title;
     const extra=total&&!(first.value+second.value).includes('{total}')?' • {total}':'';
     preview.querySelector('span').textContent=format(second.value+extra)||'DDLC • DokiShelf';
   };
   panel.addEventListener('input',draw);draw()
 }
 window.design45={sync,layout,enabled,nav,extra,home,settings,mark,catalog,presence};
 if(state.catalog){sync();libraryLayout=layout();if(!dialog.open&&!activeEdit)render()}
})();
