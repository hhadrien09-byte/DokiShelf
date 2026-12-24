'use strict';
(()=>{
 const t=tr, safe=esc;
 function gallery(mods){
   const slides=mods.flatMap(m=>(m.screenshots||[]).filter(n=>/^[a-f0-9]{32}\.png$/.test(n)).map(n=>'/shot/'+encodeURIComponent(m.id)+'/'+n));
   if(!slides.length)return '';
   return `<details class="gallery41"><summary>${t('Captures de partie','Game screenshots')} · ${slides.length}</summary><div>${slides.map((src,i)=>`<button type="button" data-zoom41 aria-label="${t('Agrandir','Enlarge')} ${i+1}"><img loading="lazy" src="${src}" alt="${t('Capture','Screenshot')} ${i+1}"></button>`).join('')}</div></details>`
 }
 function local(m){
   const x=card31(m.linked_id);
   return `<div class="page41">${x?`<button class="btn" type="button" data-match41="${safe(x.id)}">${t('Histoires similaires','Similar stories')}</button>`:''}${gallery([m])}</div>`
 }
 function detail({m,local,box,head,actions,nav,panes,similar,primary,facts,intro}){
   box.classList.add('folio41');head.classList.add('cover41');
   const art=head.querySelector('.catalog-detail-art'),img=art?.querySelector('img'),title=head.querySelector('h2');
   const banner=local.find(v=>v.banner);
   if(banner||img){
     const layer=document.createElement('img');layer.className='wash41';layer.alt='';
     layer.src=banner?'/banner/'+encodeURIComponent(banner.id)+'?v='+encodeURIComponent(banner.banner_rev):img.src;head.prepend(layer)
   }
   if(img)img.loading='eager';
   const label=document.createElement('small');label.className='imprint41';label.textContent='DokiShelf   /   '+t('Catalogue','Catalog');
   if(m.base_patch)label.textContent='DokiShelf   /   '+t('Patch de langue DDLC','DDLC language patch');
   if(m.warning18)label.textContent+='   ·   18+';
   title.before(label);title.setAttribute('translate','no');
   const author=title.nextElementSibling;
   if(author&&m.author)author.textContent=t('Par ','By ')+m.author;
   if(m.author&&facts.firstChild)facts.firstChild.remove();
   const genre=[...facts.children].find(x=>x.querySelector('small')?.textContent==='Genres');
   if(genre&&m.genres?.length){genre.remove();const line=document.createElement('div');line.className='genre41';line.textContent=m.genres.join('   ·   ');author.after(line)}
   const duration=facts.querySelectorAll('strong')[2];
   if(duration)duration.textContent=duration.textContent.replace(/(\d+ h) 0 min/g,'$1');
   if(needsReview462(m)){
     const note=document.createElement('p');
     const day=new Date(m.review_404*1000).toLocaleDateString(english()?'en-GB':'fr-FR');
     note.textContent=t('Lien introuvable le ','Link not found on ')+day+' (404). '+t('La source a pu changer.','The source may have changed.');
     const retry=document.createElement('button');retry.type='button';retry.className='btn';retry.textContent=t('Revérifier','Check again');
     retry.onclick=async()=>{
       if(journal3.offline){note.textContent=t('Mode hors ligne','Offline mode');return}
       retry.disabled=true;
       try{const status=await check3(m);note.textContent=status3(status)}
       catch{note.textContent=status3('unknown')}
       finally{retry.disabled=false}
     };
     const row=document.createElement('div');row.className='row3';row.append(note,retry);panes[0].prepend(row)
   }
   if(languageInfo4513(m).estimated){
     const detected=document.createElement('p');detected.textContent=t('Langue estimée à partir des dialogues · ','Language estimated from dialogue · ')+languageLabel4513(m);panes[0].prepend(detected)
   }
   if(m.base_patch || m.warning18 || m.listing==='NamuWiki' || m.other_languages){
     const note=document.createElement('p');
     const languages=[lang3(m),...(m.other_languages||[])].map(code=>langs3()[code]).filter(Boolean);
     note.textContent=[...new Set(languages)].join(' / ')+' · ';
     if(m.base_patch){
       note.textContent+=t('Patch communautaire pour le jeu original. Suis les instructions de la source sur une copie propre de DDLC.','Community patch for the original game. Follow the source instructions on a clean copy of DDLC.');
       if(m.language==='ko')note.textContent+=' '+t('Ce patch ramène la version 1.1.1 à la version 1.1.0.','This patch rolls version 1.1.1 back to 1.1.0.');
       if(m.id==='ddlc-patch-fr-voice')note.textContent+=' '+t('Le doublage peut être partiel selon la version.','Voice coverage may vary by version.');
       if(m.id==='ddlc-patch-fr')note.textContent+=' '+t('Choisis le patch seul si tu as déjà le jeu.','Choose the standalone patch if you already own the game.');
     }else if(m.warning18==='adult')note.textContent+=t('18+ · Contenu réservé aux adultes.','18+ · Adult content.');
     else if(m.warning18)note.textContent+=t('18+ · Tension psychologique intense et thèmes adultes.','18+ · Intense psychological tension and mature themes.');
     else if(m.id==='itch-tell-natsuki')note.textContent+=t('Ce mod envoie tes messages à Google Gemini et nécessite une clé API personnelle.','This mod sends your messages to Google Gemini and requires a personal API key.');
     else if(m.listing==='NamuWiki')note.textContent+=t('Fiche documentaire. Le téléchargement reste à vérifier.','Reference listing. Download availability is unconfirmed.');
     else note.textContent+=t('Langues proposées par le créateur.','Languages listed by the creator.');
     panes[0].prepend(note)
   }
   const story=panes[0].querySelector('.sheet-story');
   if(story){
     story.querySelector('summary').innerHTML=t('Synopsis et notes','Synopsis and notes')+' <small>'+t('Spoilers possibles','Possible spoilers')+'</small>';
     const source=panes[0].querySelector('.source-row-link');if(source)panes[1].append(source)
   }
   panes[0].insertAdjacentHTML('beforeend',gallery(local));
   if(!intro.textContent.trim()||intro.textContent.trim()===(m.genres||[]).join(' · '))intro.remove();
   else panes[2].prepend(intro);
   panes[2].insertAdjacentHTML('afterbegin',`<button type="button" class="btn matchLink41" data-match41="${safe(m.id)}">DokiMatch · ${t('Trouver une histoire proche','Find a similar story')}</button>`);
   const related=panes[2].querySelectorAll('details.fold31');
   for(const node of related)if(node.querySelectorAll('button').length>4)node.open=false;
   if(similar.length&&related.length){
     const list=related[related.length-1];list.classList.add('related41');
     for(const b of list.querySelectorAll('button')){
       const item=card31(b.dataset.id);if(item)b.insertAdjacentHTML('afterbegin',catalogArtwork(item,'smallArt41'))
     }
   }
   const ribbon=document.createElement('span');ribbon.className='ribbon41';ribbon.setAttribute('aria-hidden','true');head.append(ribbon);
   const labels=[['Présentation','Overview'],['Détails et sources','Details and sources'],['À découvrir','More stories']];
   nav.querySelectorAll('button').forEach((b,i)=>{b.textContent=t(...labels[i]);b.addEventListener('click',()=>{if(motion31())panes[i].animate([{opacity:.4,transform:'perspective(850px) rotateY(-5deg)'},{opacity:1,transform:'none'}],{duration:195,easing:'ease-out'});dialog.scrollTop=0})});
   const read=local.find(v=>v.ready||v.running);
   if(read)actions.insertAdjacentHTML('afterbegin',playButton(read));
   const link=actions.querySelector('a[href]');
   const source41=m.listing==='DCC'?'Doki Chinese Club':m.listing==='Reddit'?'r/DDLCMods':m.listing;
   if(link&&m.listing)link.textContent=source41+' ↗';
   const dl=actions.querySelector('[data-action=catalog-download]');
   if(dl&&quickSource353(m)){
     const alt=document.createElement('button');alt.className='btn';alt.dataset.action='sources453';alt.dataset.id=m.id;
     alt.textContent=t('Autres sources','More sources');dl.before(alt)
   }
   if(dl){dl.textContent=!quickSource353(m)?t('Voir les sources','View sources'):t('Télécharger','Download');if(read)dl.classList.remove('primary')}
   if(m.listing){
     const facts=dialog.querySelector('.catalog-facts');
     if(facts){
       for(const item of [...facts.children])if(/^(Non renseigné|Durée inconnue|Not specified|Unknown|Unknown duration)$/i.test(item.querySelector('strong')?.textContent.trim()))item.remove();
       const origin=document.createElement('div'),label=document.createElement('small'),source=document.createElement('strong');
       label.textContent='Source';source.textContent=source41;
       origin.append(label,source);facts.prepend(origin)
     }
     if(m.announcement?.startsWith('https://www.reddit.com/r/')){
       const a=document.createElement('a');a.className='btn';a.href=m.announcement;a.target='_blank';a.rel='noopener noreferrer';
       a.textContent=t('Annonce ↗','Announcement ↗');actions.append(a)
     }
     if(link&&!m.download&&['4512','4514'].includes(m.batch)){
       dl?.remove();link.classList.add('primary')
     }
     if(link&&!m.download&&m.listing==='Reddit'){
       dl?.remove();link.classList.add('primary');link.textContent=t('Voir l’annonce sur Reddit ↗','View Reddit post ↗')
     }
   }
   primary.classList.add('marks41');actions.prepend(primary);
   dialog.setAttribute('aria-label',m.title)
 }
 const terms=[
  ['appearance','#skin45','Interface 4.5 ou classique','4.5 or classic interface','4.4 4.5 thème theme ancienne version classic'],
  ['appearance','#lang','Langue de l’application','App language','langue language anglais français english french'],
  ['games','[data-key44=panel]','Raccourcis en jeu','In-game shortcuts','clavier keyboard touches F9 F12 Maj Tab'],
  ['games','[data-desk44=storage]','Stockage des mods','Mod storage','archive cache désinstaller uninstall reinstall réinstaller fichiers files'],
  ['appearance','[data-choice40=rail]','Menu réduit et navigation','Sidebar and navigation','barre latérale menu reduced sidebar'],
  ['appearance','[data-choice40=private]','Mode confidentiel','Private mode','privacy discord confidentialité privé'],
  ['appearance','[data-choice40=startup]','Démarrage Windows','Windows startup','auto lancement startup tray'],
  ['appearance','[data-p40=gallery]','Galerie de captures','Screenshot gallery','F12 photos'],
  ['appearance','#design31','Effets et disposition','Effects and layout','effets neige snow pluie rain fond wallpaper polices fonts densité densité compact son musique sound'],
  ['appearance','.appearance-card','Animations et disposition','Animations and layout','motion effets animations'],
  ['games','#base-path','Jeu de base','Base game','DDLC steam dossier répertoire folder base'],
  ['games','[data-action=open-folder]','Stockage local','Local storage','fichiers données bibliothèque storage'],
  ['integration','input','Discord et intégrations','Discord and integrations','présence rich presence RPC'],
  ['maintenance','[data-do=installUpdates]','Mise à jour de DokiShelf','Update DokiShelf','zip maintenance update version'],
  ['care','', 'Entretien et protection','Maintenance and protection','nettoyage diagnostic réparer recovery cache fichiers conflits sauvegardes'],
  ['vault','','Coffre et profils','Vault and profiles','sauvegarde restaurer sauvegarder restore backup profils importer exporter'],
  ['downloads','','File et limite de débit','Download queue and speed limit','télécharger vitesse téléchargement pause'],
  ['profile','','Portrait et bannière','Portrait and banner','photo avatar pseudo nom personnaliser']
 ];
 function tab(){const box=$('#results41');if(box)box.hidden=true}
 function settings(){
   const tabs=content.querySelector('.page-tabs');
   tabs.classList.add('settingTabs41');
   const wrap=document.createElement('div');wrap.className='finder41';
   wrap.innerHTML=`<input type="search" autocomplete="off" placeholder="${t('Rechercher un réglage…','Find a setting…')}" aria-label="${t('Rechercher un réglage','Find a setting')}"><div id="results41" hidden></div>`;
   tabs.append(wrap);
   const input=wrap.querySelector('input'),out=wrap.lastChild;
   function results(){
     const q=norm31(input.value);
     out.replaceChildren();out.hidden=false;
     for(const [group,sel,fr,en,words] of terms){
       if(!q.split(' ').every(w=>norm31(fr+' '+en+' '+words).includes(w)))continue;
       const panel=content.querySelector('[data-panel-id="'+group+'"]');
       if(sel&&!panel?.querySelector(sel))continue;
       const b=document.createElement('button');b.type='button';b.textContent=t(fr,en);
       b.onclick=()=>{
         if(!sel){navigate(group);return}
         switchTab('settings',group);input.value='';const node=panel.querySelector(sel);
         const target=node.closest('details');if(target)target.open=true;
         const card=node.closest('.settings-card')||node;
         card.scrollIntoView({block:'center',behavior:motion31()?'smooth':'instant'});
         (node.matches('details')?node.querySelector('summary'):node.matches('button,input,select')?node:node.querySelector('button'))?.focus({preventScroll:true});
         card.classList.add('found41');setTimeout(()=>card.classList.remove('found41'),1500)
       };out.append(b)
     }
     if(!out.children.length)out.textContent=t('Aucun réglage trouvé.','No setting found.')
   }
   input.oninput=results;input.onfocus=results;
   wrap.onfocusout=e=>{if(!wrap.contains(e.relatedTarget))tab()};
   wrap.onkeydown=e=>{
     const list=[input,...out.querySelectorAll('button')],i=list.indexOf(document.activeElement);
     if(e.key==='Escape'){e.preventDefault();input.focus();tab()}
     if(e.key==='Enter'&&i===0&&!out.hidden){e.preventDefault();list[1]?.click()}
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(out.hidden)results();list[(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length]?.focus()}
   }
   const row=content.querySelector('.choices40');
   if(row){
     const label=document.createElement('label');label.className='choice40';
     label.innerHTML=`<input type="checkbox" data-choice40="paper" ${optsPaper()?'checked':''}>${t('Fond animé en mode cinéma','Animated cinema backdrop')}`;row.append(label)
   }
 }
 const optsPaper=()=>prefs31().play40?.paper===true;
 function cinema(){
   const local=state.mods.length>0,rows=local?[...state.mods].sort((a,b)=>(b.last_session319||0)-(a.last_session319||0)):state.catalog.filter(eligible31).slice(0,24);
   const cover=m=>local?art(m,'cinemaArt41'):catalogArtwork(m,'cinemaArt41');
   content.innerHTML=`<section class="theater41 ${motion31()&&optsPaper()?'moving41':''}"><div class="screenTools41">${btn31('leave','← '+t('Retour','Back'))}<small>${t('Flèches · Choisir     A · Ouvrir     B · Retour','Arrows · Select     A · Open     B · Back')}</small>${btn31('full',t('Plein écran','Fullscreen'))}</div><header id="spot41"></header><div class="strip41">${rows.map(m=>`<button class="cover31" data-cmd="${local?'movie':'info'}" data-id="${safe(m.id)}">${cover(m)}<strong>${safe(m.title)}</strong></button>`).join('')}</div></section>`;
   function focus(b){
     const m=rows.find(x=>x.id===b.dataset.id);if(!m)return;
     const info=local?[m.status,formatTime(m.play_seconds||0)]:[m.author,...(m.genres||[])];
     const spot=$('#spot41');spot.innerHTML=cover(m)+`<div><small>${t('Cinéma','Cinema')}   /   ${String(rows.indexOf(m)+1).padStart(2,'0')}   ·   ${rows.length}</small><h2 translate="no">${safe(m.title)}</h2><p>${safe(info.filter(Boolean).join(' · '))}</p></div>`;
     if(motion31())spot.animate([{opacity:.5},{opacity:1}],{duration:170})
   }
   const strip=content.querySelector('.strip41');
   strip.addEventListener('focusin',e=>{const b=e.target.closest('.cover31');if(b)focus(b)});
   strip.querySelector('button')?.focus()
 }
 function leave(){if(window.dokiCinema41)request('/api/version?window41=leavecinema').catch(()=>{});else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}
 document.addEventListener('click',e=>{
   const target=e.target.closest('[data-match41]');
   if(target){
     if(editDirty&&activeEdit&&!confirm(t('Fermer sans enregistrer tes modifications ?','Close without saving?')))return;
     if(dialog.open)closeDlg();window.match41.open(target.dataset.match41||'')
   }
   e.target.closest('[data-zoom41]')?.classList.toggle('zoom41')
 });
 window.folio41={detail,local,settings,tab,cinema,leave}
})();
