'use strict';
(()=>{
 const t=tr;
 const live=()=>state.mods.find(m=>m.running&&m.game_embed&&m.game_pid===window.dokiPid40&&m.game_session);
 const call=(m,action)=>request('/api/game42',{id:m.id,pid:m.game_pid,session:m.game_session,action});
 const mini=document.createElement('button');
 mini.id='mini42';mini.type='button';mini.hidden=true;
 document.body.append(mini);
 let returningUntil=0;
 function returning(id){
   if(live()?.id!==id)return;
   returningUntil=performance.now()+1500;
   sync()
 }
 let pinned='',previous='',timer=0,flight=false,again=false,action='',last=null,session='',launchTimer=0;
 const attached=()=>!!window.dokiNative42&&!window.dokiInGame40;
 const note=(msg)=>{const label=$('#result40');if(label&&dialog.open)label.textContent=msg;else if(msg)toast(msg)};
 function dock(m){
   if(!window.dokiNative42||!m.game_embed)return '';
   const text=t('Mini-lecteur','Mini player');
   return `<button type="button" class="miniToggle42" data-mini42="${esc(m.id)}" aria-label="${text}" title="${text}" aria-pressed="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2.5"/><path fill="currentColor" stroke="none" d="M11 11H20V18H11Z"/></svg></button>`
 }
 function layout(){
   const m=live(),key=m?.game_session;
   const buttons=dock316.querySelectorAll('[data-mini42]');
   for(const b of buttons){
     b.hidden=b.dataset.mini42!==m?.id;
     const pressed=!!key&&pinned===key;
     if(b.getAttribute('aria-pressed')!==String(pressed))b.setAttribute('aria-pressed',String(pressed))
   }
   const show=!!key&&attached()&&key===pinned&&!dialog.open&&!document.hidden&&!dock316.hidden&&!busy&&innerHeight>=450&&innerWidth>=570&&!document.querySelector('[aria-modal=true]:not([hidden])');
   mini.hidden=!show;
   let rect=null;
   if(show){
     const d=dock316.getBoundingClientRect();
     const w=Math.min(368,Math.max(260,Math.round(d.width)),Math.floor((d.top-55)*16/9));
     Object.assign(mini.style,{width:w+'px',height:Math.round(w*9/16)+'px',right:Math.round(innerWidth-d.right)+'px',bottom:Math.round(innerHeight-d.top+8)+'px'});
     mini.setAttribute('aria-label',t('Reprendre','Resume')+' · '+m.title);
     const r=mini.getBoundingClientRect();
     rect={x:Math.round(r.left),y:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height)}
   }
   const stamp=JSON.stringify(rect);
   if(previous===stamp)return;
   previous=stamp;window.dokiMini42=!!rect;window.dokiRect42=rect;
   if(window.dokiNative42&&m)fetch('/api/version?window42=sync',{cache:'no-store'}).catch(()=>{})
 }
 function toggle(id){
   const m=live();if(!m||m.id!==id)return;
   pinned=pinned===m.game_session?'':m.game_session;
   layout();sync()
 }
 mini.onclick=()=>{const m=live();if(m)resume316(m.id)};
 function paint(s){
   const group=$('#saves42');if(!group||!dialog.open)return;
   group.hidden=!s?.ready;
   if(!s?.ready){const label=dialog.querySelector('#pause42');if(label)label.textContent=t('En attente de Ren’Py','Waiting for Ren’Py');return}
   for(const b of group.querySelectorAll('button')){
     const key=b.dataset.save42;
     const allowed=key==='history'?s.can_history:key==='load'?s.can_load:['night','day'].includes(key)?s.bridge43:['french','original'].includes(key)?s.can_french:s.can_save;
     if(['night','day'].includes(key)){
       b.hidden=!s.bridge43;b.dataset.save42=s.night?'day':'night';b.setAttribute('aria-pressed',String(!!s.night))
     }
     if(['french','original'].includes(key)){
       b.hidden=!s.can_french;b.dataset.save42=s.french?'original':'french';b.setAttribute('aria-pressed',String(!!s.french));
       b.textContent=s.french?t('Langue originale','Original language'):t('Version française','French translation')
     }
     if(key==='history')b.hidden=!s.can_history;
     const guard=$('#guard43');if(guard)guard.textContent=s.bridge43?(s.can_save?t('Sauvegarde à la fermeture','Save on exit'):t('Sauvegarde indisponible ici','Saving unavailable here')):'';
     b.disabled=!!action||!!s.pending||!allowed;
     b.title=allowed?'':t('Indisponible sur cet écran du jeu','Unavailable on this game screen')
   }
   const label=$('#pause42');
   if(label)label.textContent=s.paused?t('En pause','Paused'):t('En jeu','In game')
 }
 const closing=new Set();
 async function quit(m){
   if(!m.game_session||!m.game_embed){resume316(m.id,true);return}
   const target={id:m.id,game_pid:m.game_pid,game_session:m.game_session};
   const sid=target.game_session;
   if(closing.has(sid))return;
   const current=()=>{const game=getMod(target.id);return game?.running&&game.game_session===sid&&game.game_pid===target.game_pid};
   closing.add(sid);
   let sent=false;
   try{
     for(let i=0;i<20&&current();i++){
       const s=await call(target,'status');
       if(!current())return;
       if(s.ready&&!s.pending&&!(flight&&live()?.game_session===sid)){
         let result=await call(target,'quit');sent=true;
         for(let n=0;n<36&&current()&&result.pending;n++){
           await new Promise(resolve=>setTimeout(resolve,240));
           if(!current())return;
           try{result=await call(target,'status')}catch{return}
         }
         if(current()&&result.action==='quit'&&result.result!=='ok'){
           sent=false;note(t('Sauvegarde impossible. Partie laissée ouverte.','Could not save. Game left open.'))
         }
         return
       }
       if(!s.ready&&i===19){resume316(target.id,true);return}
       await new Promise(resolve=>setTimeout(resolve,120))
     }
     if(current())note(t('Commande en cours. Réessaie dans un instant.','Command pending. Try again shortly.'))
   }catch(err){if(current())note(err.message)}
   finally{
     if(sent)setTimeout(()=>{closing.delete(sid);if(current())sync()},8500);
     else{closing.delete(sid);sync()}
   }
 }
 function sync(){
   clearTimeout(timer);
   if(flight){again=true;return}
   layout();
   const m=live(),sid=m?.game_session;
   if(sid!==session){session=sid;last=null;action='';if(pinned!==sid)pinned='';layout()}
   if(!m||!window.dokiNative42)return;
   if(window.dokiInGame40&&!last?.paused&&!last?.pending&&!action)return;
   timer=setTimeout(()=>tick(m,sid),0)
 }
 async function tick(m,sid){
   if(flight){again=true;return}
   flight=true;
   let delay=2600;
   try{
     let s=await call(m,'status');
     if(live()?.game_session!==sid)return;
     // Keep the game live in the mini player. Pause only while browsing or writing.
     const pause=!window.dokiInGame40&&performance.now()>=returningUntil&&(pinned!==sid||dialog.open);
     if(!closing.has(sid)&&!action&&!s.pending&&s.ready&&s.paused!==pause)s=await call(m,pause?'pause':'resume');
     if(live()?.game_session!==sid)return;
     last=s;paint(s);
     if(action&&!s.pending){
       const cmd=action;action='';
       if(s.action===cmd&&s.result==='ok'){
         if(['night','day','french','original'].includes(cmd))note(t('Réglage appliqué.','Setting applied.'));
         else if(cmd==='quick')note(t('Nouvelle sauvegarde créée.','New save created.'));
         else if(dialog.open&&$('#overlay40')){closeDlg();resume316(m.id);delay=650}
       }else note(t('Action indisponible sur cet écran.','Action unavailable on this screen.'));
       paint(s)
     }
     if(s.pending||action)delay=155;
     else if(!s.ready)delay=1400;
   }catch{paint(null);last=null;action=''}
   finally{
     flight=false;
     if(again){again=false;sync()}
     else if(live()?.game_session===sid&&(!window.dokiInGame40||last?.paused||last?.pending||action))timer=setTimeout(()=>tick(m,sid),delay)
   }
 }
 function panel(m){
   if(!window.dokiNative42||!m.game_session||!m.game_embed)return;
   const area=$('#overlay40');area.querySelector('.readout40').insertAdjacentHTML('beforeend','<small id="pause42"></small>');
   const actions=[['quick',t('Sauvegarde rapide','Quick save')],['save',t('Sauvegarder…','Save…')],['load',t('Charger…','Load…')],['history',t('Dialogues','History')],['night',t('Lecture de nuit','Night mode')],['french','FR']];
   area.querySelector('.readout40').insertAdjacentHTML('afterend',`<div id="saves42" hidden>${actions.map(([key,label])=>`<button type="button" class="btn" data-save42="${key}">${label}</button>`).join('')}</div>`);
   $('#saves42').onclick=async e=>{
     const cmd=e.target.closest('button')?.dataset.save42;
     if(!cmd||action||live()?.game_session!==m.game_session)return;
     if(flight||last?.pending){note(t('Connexion au jeu…','Connecting to game…'));return}
     clearTimeout(timer);flight=true;action=cmd;paint(last);note('');
     try{last=await call(m,cmd)}
     catch(err){action='';note(err.message)}
     finally{flight=false;again=false;sync()}
   };
   paint(last);sync()
 }
 async function runtime(button,id){
   const r=await request('/api/game42',{id,action:'runtime'});
   if(!button.isConnected)return;
   const label=r.eligible?t('Ren’Py local','Local Ren’Py')+' · '+(r.installedVersion||r.baseVersion||'DDLC'):
     ['standalone','bundled'].includes(r.reason)?t('Moteur fourni avec le mod','Mod-provided runtime'):t('Installation classique','Standard installation');
   button.textContent=label;button.title=r.eligible?t('Copie indépendante du moteur de ton DDLC','Separate copy of your DDLC engine'):t('Les fichiers du mod sont conservés.','Mod files are preserved.')
 }
 let curtain,openingId='';
 function shown(){
   const pid=openingId&&getMod(openingId)?.game_pid;
   return !!pid&&window.dokiInGame40&&pid===window.dokiPid40
 }
 function clearLaunch(){
   clearInterval(launchTimer);curtain?.remove();curtain=null;openingId='';window.dokiLaunching316=0
 }
 function opening(m,last){
   clearLaunch();
   if(!window.dokiNative42)return;
   openingId=m.id;
   curtain=document.createElement('section');
   curtain.id='opening42';curtain.setAttribute('role','status');
   curtain.innerHTML=art(m,'launchArt42')+'<h2 translate="no">'+esc(m.title)+'</h2><p>'+(last?t('Reprise…','Resuming…'):t('Ouverture…','Opening…'))+'</p>';
   if(window.design45?.enabled()){
     const src=m.banner?'/banner/'+m.id+'?v='+encodeURIComponent(m.banner_rev):modArtURL(m);
     if(src){const halo=new Image();halo.alt='';halo.className='haze45';halo.src=src;curtain.prepend(halo)}
   }
   document.body.append(curtain)
 }
 function waiting(id){
   if(!curtain||openingId!==id)return;
   const start=performance.now();clearInterval(launchTimer);
   let missing=0;
   launchTimer=setInterval(()=>{
     if(shown()){clearLaunch();return}
     const m=getMod(id),elapsed=performance.now()-start;
     if(m?.running)missing=0;
     else if(++missing>=5){clearLaunch();toast(t('Le jeu s’est fermé avant de s’afficher.','The game closed before it appeared.'),true);return}
     if(elapsed>=90000){
       clearLaunch();toast(t('Fenêtre de jeu introuvable. Vérifie la partie en cours.','Game window not found. Check the running session.'),true);return
     }
     if(!m?.game_pid&&elapsed<3000)syncPanel314()
   },200)
 }
 window.stage42={quit,opening,clearLaunch,returning,panel,sync,dock,toggle,runtime,waiting};
 window.addEventListener('dokiGameState40',()=>{if(shown())clearLaunch();returningUntil=0;sync()});
 document.addEventListener('keydown',e=>{if(curtain&&e.key==='Escape')clearLaunch()});
 window.addEventListener('resize',layout);
 document.addEventListener('visibilitychange',sync);
 new ResizeObserver(layout).observe(dock316);
 new MutationObserver(layout).observe(dock316,{childList:true});
 new MutationObserver(sync).observe(dialog,{attributes:true,attributeFilter:['open']});
 new MutationObserver(layout).observe($('#busy-overlay'),{attributes:true,attributeFilter:['hidden']});
 sync()
})();
