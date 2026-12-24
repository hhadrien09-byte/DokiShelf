'use strict';
(()=>{
 const root=document.documentElement,t=tr,opts=()=>prefs31().play40||{},post=(action,x={})=>request('/api/desktop40',{action,...x});
 const btn=(key,text,id='',cls='')=>`<button type="button" class="btn ${cls}" data-p40="${key}" data-mid="${esc(id)}">${text}</button>`;
 const slides=new Map();
 const toggle=(key,name,value)=>`<label class="choice40"><input type="checkbox" data-choice40="${key}" ${value?'checked':''}>${name}</label>`;
 const report=e=>toast(e.message||String(e),true);
 function options(){
  const o=opts();
  return `<section class="settings-card preferences40"><div class="head40"><h2>${t('Au quotidien','Daily use')}</h2>${btn('gallery',t('Mes captures','Screenshots'))}</div>
   <div class="choices40">${toggle('rail',t('Menu réduit','Compact sidebar'),o.rail)}${toggle('glass',t('Panneaux translucides','Translucent panels'),o.glass)}
   ${toggle('private',t('Confidentiel · sans Discord au prochain lancement','Private · no Discord on next launch'),prefs31().private40)}
   ${toggle('preview43',t('Dernière scène sur l’accueil','Last scene on Home'),o.preview43)}
   ${toggle('warm43',t('Précharger le dernier mod · 12 Mo max.','Preload last mod · up to 12 MB'),o.warm43)}
   ${toggle('spoilers43',t('Masquer les scènes et synopsis','Hide scenes and synopses'),o.spoilers43)}
   ${toggle('quiet43',t('Accueil minimaliste','Minimal home'),o.quiet43)}
   ${window.dokiNative43?toggle('duck43',t('Baisser le son du jeu en arrière-plan','Lower game audio in background'),o.duck43):''}
   ${window.dokiNative40?toggle('startup',t('Démarrer en arrière-plan avec Windows','Start silently with Windows'),false):''}</div>
   <div class="row3">${btn31('widgets',t('Organiser l’accueil','Arrange home'))}${btn31('sidebar',t('Ordonner le menu','Reorder sidebar'))}${btn31('wallpaper',t('Mon fond','Wallpaper'))}${btn('portrait',t('Portrait et bannière','Portrait and banner'))}</div>
   <small>${t('En jeu, Maj + Tab ouvre le carnet et F12 prend une capture. Clic droit sur un mod pour créer son raccourci.','In game, Shift + Tab opens the notebook and F12 takes a screenshot. Right-click a mod to create its shortcut.').replace('F12',window.desk44.key('shot')).replace(/(Maj|Shift) \+ Tab/,window.desk44.key('panel'))}</small></section>`
 }
 const photo=k=>{const src=prefs31()[k+'40'];return typeof src==='string'&&/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(src)?src:''};
 function avatar(){return photo('avatar')?`<img class="avatar40" src="${photo('avatar')}" alt="">`:''}
 function portrait(){return ['avatar','banner'].map(k=>`<div class="row3">${btn('photo',k==='avatar'?t('Choisir un avatar','Choose avatar'):t('Choisir une bannière','Choose banner'),k)}${photo(k)?btn('removePhoto',t('Retirer','Remove'),k):''}</div>`).join('')}
 function image(k){
   choose31('image/jpeg,image/png,image/webp',async file=>{
     if(!file||file.size>16000000)throw Error(t('Image limitée à 16 Mo.','16 MB image limit.'));
     const img=await createImageBitmap(file),c=document.createElement('canvas'),square=k==='avatar';
     c.width=square?192:1200;c.height=square?192:360;
     const scale=Math.max(c.width/img.width,c.height/img.height),w=img.width*scale,h=img.height*scale;
     c.getContext('2d').drawImage(img,(c.width-w)/2,(c.height-h)/2,w,h);img.close();
     await save31(k+'40',c.toDataURL('image/webp',.78));sync();render()
   })
 }
 const rail=document.createElement('button');rail.id='rail40';rail.type='button';
 rail.innerHTML='<svg width="17" height="17" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="1.5" y="2.5" width="15" height="13" rx="2"/><path d="M7 3v12"/></svg>';
 document.querySelector('.topbar').prepend(rail);
 async function option(k,v){await remember31('play40',{...opts(),[k]:v});sync()}
 rail.onclick=()=>option('rail',!opts().rail).catch(report);
 let overlayOpened41=0,volumePid=0,activeId='',overlayTimer,settingVolume;
 function game(){
   const m=state.mods.find(x=>x.running&&x.game_pid&&x.game_pid===window.dokiPid40);
   if(!m){volumePid=0;return}
   if(volumePid!==m.game_pid){
     volumePid=m.game_pid;
     const vol=prefs31().volumes40?.[m.id];
     if(Number.isInteger(vol))window.dokiVolume40=vol
   }
 }
 function sync(){
   const o=opts();window.reading43?.sync();
   if($('#overlay40')&&dialog.open&&activeId&&!getMod(activeId)?.running)closeDlg();
   root.classList.toggle('rail40',!!o.rail);root.classList.toggle('glass40',!!o.glass);
   rail.title=o.rail?t('Développer le menu','Expand sidebar'):t('Réduire le menu','Collapse sidebar');
   rail.setAttribute('aria-label',rail.title);rail.setAttribute('aria-expanded',String(!o.rail));
   for(const k of ['avatar','banner']){
     const v=photo(k);root.style.setProperty('--'+k+'40',v?'url("'+v+'")':'none');root.classList.toggle(k+'Set40',!!v)
   }
   game();window.stage42?.sync()
 }
 function actions(m){
   if(!window.dokiNative40)return '';
   return (m.running&&m.game_pid===window.dokiPid40?btn('panel',t('Carnet en jeu','Game notebook'),m.id):m.ready&&!m.running?btn('last',t('Charger la dernière sauvegarde','Load latest save'),m.id):'')+btn('shortcut',t('Raccourci Bureau','Desktop shortcut'),m.id)+(m.ready&&!m.running?btn('runtime',t('Moteur Ren’Py','Ren’Py runtime'),m.id):'')
 }
 function leaving(next){if(view!==next)slides.set(view,scrollY)}
 function restore(next){
   if(motion31()&&content.animate)content.animate([{opacity:.86,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:135,easing:'ease-out'});
   return slides.get(next)||0
 }
 const notes=()=>Array.isArray(prefs31().memNotes)?prefs31().memNotes:[];
 const drafts=new Map();
 function overlay(pid=window.dokiPid40){
   if(dialog.open||busy)return;
   const m=state.mods.find(x=>x.running&&x.game_pid===pid);
   if(!m){syncPanel314().then(()=>{if(state.mods.some(x=>x.running&&x.game_pid===pid))overlay(pid)});return}
   overlayOpened41=Date.now();activeId=m.id;const vol=prefs31().volumes40?.[m.id];
   const start=Date.now(),base=m.play_seconds||0;
   pop3(m.title,`<div id="overlay40"><div class="readout40"><div><small>${t('Temps de jeu','Play time')}</small><strong id="clock40">${formatTime(base)}</strong></div><small id="guard43"></small></div>
   <label for="draft40">${t('Une pensée sur cette scène ?','Thoughts on this scene?')}</label>
   <textarea rows="4" id="draft40" maxlength="4000" placeholder="${esc(notes().find(n=>n.mod===m.id)?.body?.slice(0,125)||t('Note privée…','Private note…'))}">${esc(drafts.get(m.id)||'')}</textarea>
   <div class="head40"><label class="volume40">Volume <input type="range" min="0" max="100" value="${Number.isInteger(vol)?vol:100}" id="volume40"><output id="vol40">${Number.isInteger(vol)?vol+' %':'—'}</output></label>${btn('note',t('Ajouter au carnet','Add to notebook'),m.id)}</div>
   <small id="result40" role="status"></small><div class="head40">${btn('shot',t('Capture','Screenshot')+' · '+window.desk44.key('shot'))}${btn('resume',t('Reprendre','Resume')+' · '+window.desk44.key('panel'),m.id,'primary')}</div></div>`);
   window.stage42?.panel(m);
   $('#draft40').oninput=e=>drafts.set(m.id,e.target.value);
   $('#volume40').oninput=e=>{
     const v=+e.target.value;$('#vol40').textContent=v+' %';
     if(window.dokiPid40!==m.game_pid)return;
     window.dokiVolume40=v;clearTimeout(settingVolume);
     settingVolume=setTimeout(()=>save31('volumes40',{...prefs31().volumes40,[m.id]:v}).catch(report),280)
   };
   overlayTimer=setInterval(()=>{if($('#clock40'))$('#clock40').textContent=formatTime(base+Math.floor((Date.now()-start)/1000))},1000);
   $('#overlay40 [data-p40=resume]').focus()
 }
 dialog.addEventListener('close',()=>{activeId='';clearInterval(overlayTimer);});
 // The host handles game → library. Only a fresh press in the WebView can
 // request the reverse trip, after release so the host won't see it twice.
 let returnPress=null;
 function resumable455(){
   if(busy||window.dokiInGame40||!window.dokiPid40||window.dokiClose316||
      document.querySelector('.confirm454[open]'))return;
   return state.mods.find(m=>m.running&&m.game_embed&&m.game_pid===window.dokiPid40&&m.game_pid!==endedPid316)
 }
 window.addEventListener('blur',()=>{returnPress=null});
 window.addEventListener('keydown',ev=>{
   if(ev.isComposing||!window.desk44?.match(ev,'library'))return;
   const m=resumable455();if(!m)return;
   ev.preventDefault();ev.stopImmediatePropagation();
   returnPress={key:ev.key,id:m.id,pid:m.game_pid}
 },true);
 window.addEventListener('keyup',ev=>{
   if(!returnPress||ev.key!==returnPress.key)return;
   const press=returnPress;returnPress=null;
   const m=resumable455();if(!m||m.id!==press.id||m.game_pid!==press.pid)return;
   ev.preventDefault();ev.stopImmediatePropagation();
   if(dialog.open&&$('#overlay40'))closeDlg();
   resume316(m.id)
 },true);
 document.addEventListener('keydown',e=>{
   if(!dialog.open||!$('#overlay40'))return;
   if(window.desk44.match(e,'panel')){e.preventDefault();$('#overlay40 [data-p40=resume]').click()}
   if(window.desk44.match(e,'shot')){e.preventDefault();window.dokiCapture40=true}
 },true);
 const status=s=>{if($('#result40')&&dialog.open)$('#result40').textContent=s;else toast(s)};
 window.addEventListener('dokiShot40',e=>status(e.detail.ok?t('Capture enregistrée','Screenshot saved'):t('Capture indisponible avec ce rendu.','Screenshot unavailable for this renderer.')));
 window.addEventListener('dokiVolumeResult40',e=>{if(!e.detail.ok&&dialog.open&&$('#overlay40'))status(t('Session audio du jeu indisponible.','Game audio session unavailable.'))});
 async function shortcut(id){
   for(let i=0;i<120&&!state?.mods?.length;i++)await new Promise(r=>setTimeout(r,100));
   const m=getMod(id);
   if(!m||busy||dialog.open){status(t('Ouvre le profil contenant ce mod.','Open the profile containing this mod.'));return}
   await launch(id)
 }
 document.addEventListener('click',async e=>{
   const b=e.target.closest('[data-p40]');if(!b)return;
   const k=b.dataset.p40,id=b.dataset.mid;
   try{
    if(k==='runtime')await window.stage42?.runtime(b,id);
    if(k==='last')await launch(id,true);
    if(k==='panel'){closeDlg();setTimeout(()=>overlay(getMod(id)?.game_pid),60)}
    if(k==='resume'){closeDlg();resume316(id)}
    if(k==='shortcut'){await post('shortcut',{id});toast(t('Raccourci créé sur le Bureau.','Desktop shortcut created.'))}
    if(k==='portrait'){profileTab31='profile';navigate('profile');const edit=$('.identity43');if(edit)edit.open=true}
    if(k==='photo')image(id);
    if(k==='removePhoto'){await save31(id+'40',null);sync();render()}
    if(k==='gallery')navigate('photos');
    if(k==='folder')await request('/api/version?window40=gallery');
    if(k==='shot')window.dokiCapture40=true;
    if(k==='note'){
      const input=$('#draft40'),body=input.value.trim();if(!body)return input.focus();
      b.disabled=true;
      await save31('memNotes',[{mod:id,id:crypto.randomUUID(),title:getMod(id).title,body,kind:'journal',at:Date.now(),playSeconds:Math.max(0,Math.floor(getMod(id)?.play_seconds||0)+Math.floor((Date.now()-overlayOpened41)/1000))},...notes()]);
      input.value='';drafts.delete(id);status(t('Ajouté au carnet.','Saved to notebook.'))
    }
   }catch(err){status(err.message)}finally{b.disabled=false}
 });
 document.addEventListener('change',async e=>{
   const b=e.target,k=b.dataset.choice40;if(!k)return;
   try{
     if(k==='startup')b.checked=(await post('startup',{enabled:b.checked})).enabled;
     else if(k==='private')await save31('private40',b.checked);
     else await option(k,b.checked)
   }catch(err){b.checked=!b.checked;report(err)}
 });
 new MutationObserver(()=>{
   const el=$('[data-choice40=startup]');if(!el||el.dataset.ready)return;
   el.dataset.ready='1';el.disabled=true;post('startup').then(x=>{el.checked=x.enabled;el.disabled=false}).catch(()=>{el.parentElement.hidden=true})
 }).observe(content,{childList:true});
 window.addEventListener('dokiGameState40',game);
 window.play40={actions,options,avatar,portrait,sync,leaving,restore,overlay,game,shortcut:id=>shortcut(id).catch(report)};
 sync();
})();
