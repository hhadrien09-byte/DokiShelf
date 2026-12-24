'use strict';
const TOKEN="__DOKI_SESSION_TOKEN__";
const $=sel=>document.querySelector(sel);
const content=$('#content'), dialog=$('#dialog'), dialogBody=$('#dialog-body');
let libraryLayout='list', librarySort='recent', insightsOpen=false, libraryPreferencesReady=false;
let activityTab='overview', settingsTab='appearance', discoverTab='catalog', editTab='general', editDirty=false;
let state={mods:[],tiers:[],base_ready:false,data_path:''}, view='home', filter='Tous', search='', busy=false, dragging=null, activeEdit=null, editingTiers=null, toastTimer, lastState='';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const color=value=>/^#[0-9a-f]{6}$/i.test(value)?value:'#a4a4b3';
const initials=title=>title.split(/[\s_-]+/).filter(Boolean).slice(0,3).map(x=>x[0].toUpperCase()).join('')||'DD';
const formatTime=seconds=>seconds>0&&seconds<60?Math.floor(seconds)+' s':seconds>=3600? (Math.floor(seconds/3600)+' h '+Math.floor(seconds%3600/60)+' min'):Math.floor(seconds/60)+' min';
const names={photos:'Captures',timeline:'Journal des sessions',care:'Entretien',profile:'Mon profil',tonight:'Ce soir',circle:'Cercle',cinema:'Cinéma',downloads:'Téléchargements',home:'Accueil',saved:'Mes listes',vault:'Coffre',library:'Bibliothèque',tier:'Tier list',activity:'Activité',studio:'Mon espace',discover:'Découvrir',settings:'Paramètres'};
function toast(message,error=false){
 const el=$('#toast');el.textContent=message;el.className='toast show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='toast',5500);
}
// An updater restart may leave a second window open on the same local port.
// Read the same no-store bootstrap as a new window, without evaluating it.
let sessionToken=TOKEN,renewal=null;
// A second window can still be connected to the previous front-end.
const interfaceVersion468='4.6.0-beta.14';
let reloadScheduled468=false;
function reloadWhenIdle468(){
 if(reloadScheduled468)return;
 reloadScheduled468=true;
 const safe=()=>!document.hidden&&!window.dokiInGame40&&!busy&&!dragging&&!dialog.open&&!editDirty&&!batch31&&
   !document.activeElement?.matches('input,textarea,select,[contenteditable=true]')&&
   ['home','library','discover','downloads','photos','saved'].includes(view);
 async function check(){
  if(safe()){
   try{
    await window.auto452?.flush();
    if(safe()){window.location.reload();return}
   }catch{/* Leave the editor intact if autosave fails. */}
  }
  setTimeout(check,1500)
 }
 setTimeout(check,1200)
}
async function renewSession(previous){
 if(previous!==sessionToken)return;
 if(!renewal)renewal=(async()=>{
   const fresh={cache:'no-store',mode:'same-origin',redirect:'error'};
   const script=await fetch('/app.js',fresh);
   const next=script.ok&&(await script.text()).match(/^const TOKEN="([a-f0-9]{64})";/m)?.[1];
   if(!next||next===previous)throw Error(tr('Relance DokiShelf pour rétablir la connexion.','Restart DokiShelf to reconnect.'));
   const check=await fetch('/api/state',{...fresh,headers:{'X-Doki-Token':next,'X-Doki-Catalog':state.catalog_rev||''}});
   const snapshot=check.ok&&await check.json();
   if(!snapshot?.data_path||!state.data_path||snapshot.data_path!==state.data_path)
     throw Error(tr('Bibliothèque différente ou indisponible. Relance DokiShelf.','Library changed or unavailable. Restart DokiShelf.'));
   sessionToken=next;
   if(snapshot.version&&snapshot.version!==interfaceVersion468)reloadWhenIdle468();
 })().finally(()=>{renewal=null});
 return renewal
}
async function sessionFetch(path,opts={}){
 const send=key=>fetch(path,{...opts,mode:'same-origin',redirect:'error',headers:{...opts.headers,'X-Doki-Token':key}});
 const key=sessionToken,res=await send(key);
 // Never replay on transport errors, file permissions, or a generic 403.
 if(res.status!==403||(await res.clone().json().catch(()=>null))?.code!=='session_changed')return res;
 await renewSession(key);
 return send(sessionToken)
}
async function request(path,data,headers={}){
 const opts={headers:{...headers}};
 if(data!==undefined){opts.method='POST';opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(data);}
 const response=await sessionFetch(path,opts); let result;try{result=await response.json();}catch{throw Error('Le lanceur ne répond plus. Relance-le.');}
 if(!response.ok)throw Error(result.error||'Erreur inattendue.');
 return result;
}
async function refresh(force=false){
 const startRevision=revision31,prior=state;
 const common=prior.catalog_rev&&Array.isArray(prior.catalog);
 const result=await request('/api/state',undefined,common?{'X-Doki-Catalog':prior.catalog_rev}:{});
 if(startRevision!==revision31)return;
 if(!result.catalog&&result.catalog_rev===prior.catalog_rev)result.catalog=prior.catalog;
 const fingerprint=JSON.stringify({...result,catalog:result.catalog_rev||result.catalog,downloads:(result.downloads||[]).map(r=>[r.id,r.status])});
 if(!force&&fingerprint===lastState)return;
 state=result;syncEdition();window.play40?.sync();window.queue35?.badge();if(activeEdit&&dialog.open){const time=$('#edit-play-time'),mod=getMod(activeEdit);if(time&&mod)time.textContent=formatTime(mod.play_seconds||0);}if(!libraryPreferencesReady){libraryPreferencesReady=true;libraryLayout=window.design45?.layout()||state.appearance?.library_layout||'list';if(['default','title','added','time','rating','recent','language'].includes(state.appearance?.library_sort))librarySort=state.appearance.library_sort;}applyAppearance(state.appearance);
 if(force||fingerprint!==lastState){lastState=fingerprint;if(!dragging&&!(dialog.open&&!force)){if(!force&&view==='library'&&document.activeElement?.id==='search'){paintLibrary();}else render();}}
}
function navigate(destination){
 if(view==='tier'&&destination!=='tier')window.rank463?.leave();
 window.play40?.leaving(destination);
 if(view==='cinema'&&destination!=='cinema')window.folio41?.leave();
 if(destination!==view&&Object.hasOwn(names,destination))window.desktop36?.visit(view);
 if(!Object.prototype.hasOwnProperty.call(names,destination))return;
 if(destination!==view){if(view==='library'){batch31=false;selected31.clear()}if(destination==='discover')discoverTab='catalog';view=destination;search='';filter='Tous';}
 document.querySelectorAll('.nav').forEach(el=>{const active=el.dataset.view===view;el.classList.toggle('active',active);if(el.setAttribute){if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');}});
 render();window.scrollTo(0,window.play40?.restore(destination)||0);
}
function tabs(group,selected,items){
 return '<div class="page-tabs" role="group" aria-label="Sections">'+items.map(([id,label])=>'<button type="button" class="page-tab '+(selected===id?'active':'')+'" data-action="switch-tab" data-group="'+group+'" data-tab="'+id+'" aria-pressed="'+(selected===id)+'">'+esc(label)+'</button>').join('')+'</div>';
}
function tabPanel(group,id,selected,html){
 return '<div class="page-panel" data-panel-group="'+group+'" data-panel-id="'+id+'" '+(id===selected?'':'hidden')+'>'+html+'</div>';
}
function switchTab(group,id){
 if(group==='edit'&&['metadata','review','identity'].includes(id)){
   const box=$('#fold45-'+id);
   switchTab(group,id==='review'?'general':'advanced');
   if(box){box.open=true;box.scrollIntoView({block:'nearest'})}return
 }
 if(group==='studio'){studioTab=id;studioScreen();return;}
 const allowed={activity:['overview','tastes','rewards','sessions'],settings:['appearance','games','integration','maintenance'],discover:['catalog','downloads'],edit:['general','review','metadata','advanced']};
 if(!allowed[group]?.includes(id))return;
 if(group==='activity')activityTab=id;else if(group==='settings')settingsTab=id;else if(group==='discover')discoverTab=id;else editTab=id;
 document.querySelectorAll('[data-group="'+group+'"][data-action="switch-tab"]').forEach(el=>{const active=el.dataset.tab===id;el.classList.toggle('active',active);el.setAttribute?.('aria-pressed',String(active));});
 document.querySelectorAll('[data-panel-group="'+group+'"]').forEach(el=>el.hidden=el.dataset.panelId!==id);
 if(group==='discover'&&id==='downloads')window.queue35.sync();
 if(group==='settings')window.folio41?.tab();
 if(group==='edit'){const body=$('#mod-edit-body');if(body)body.scrollTop=0;}
}
function getMod(id){return state.mods.find(m=>m.id===id);}
function catalogArtURL(key){return /^[a-f0-9]{32}$/.test(key||'')?'/catalog-art/'+key:'';}
function modArtURL(m){return m.cover?'/cover/'+m.id+'?v='+encodeURIComponent(m.cover_rev||m.cover):catalogArtURL(m.catalog_image);}
function bookArtwork(home=false){
 const drawing='<svg class="book34" viewBox="0 0 330 210" aria-hidden="true" fill="none" stroke-linejoin="round"><g transform="rotate(-8 165 105)"><path fill="currentColor" d="M37 44Q94 29 164 60Q229 27 293 44V182Q217 166 165 193Q92 166 37 182Z"/><path stroke="var(--bg)" stroke-width="3" fill="var(--text)" d="M45 31Q102 21 164 52Q224 18 285 31V166Q222 153 164 182Q105 151 45 166Z"/><path d="M164 52V181M60 54Q104 47 146 70M60 70Q104 63 146 86M60 86Q104 79 146 102M60 102Q104 95 126 109M183 70Q226 46 269 54M183 86Q226 62 269 70M183 102Q226 78 269 86M183 118Q226 94 269 102" stroke="var(--bg)" stroke-width="2" opacity=".48"/><path fill="currentColor" stroke="var(--bg)" stroke-width="2" d="M230 29L253 27V115L241 103L230 118Z"/></g></svg>';
 const pages=drawing.slice(drawing.indexOf('<g '),-6).replaceAll('currentColor','#ed4f83').replaceAll('var(--bg)','#452538').replaceAll('var(--text)','#fffaf5');
 const kind=home?'book34':'emptyBook415';
 return '<svg class="'+kind+'" viewBox="0 0 330 330" aria-hidden="true" fill="none" stroke-linejoin="round"><circle cx="165" cy="165" r="162" fill="#ffb5ce"/><circle cx="165" cy="165" r="151" stroke="#fff1f6" stroke-width="4"/><g transform="translate(0 57)">'+pages+'</g></svg>';
}
document.addEventListener('error',event=>{
 const img=event.target;
 if(!(img instanceof HTMLImageElement))return;
 if(img.matches('.wash34,.wash41')){img.remove();return}
 if(img.matches('.front34')){
   const hero=img.closest('.jacket34');
   if(hero)img.parentElement.outerHTML=bookArtwork(true);
   return
 }
 if(!img.hasAttribute('data-mod-art'))return;
 const holder=img.parentElement;
 if(!holder)return;
 holder.style.removeProperty('--art31');
 holder.classList.add('no-logo');
 img.outerHTML=bookArtwork()
},true);
async function exportBook415(){
 const svg=bookArtwork().replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="330" height="330" ').replaceAll('currentColor','#ff9eb2').replaceAll('var(--bg)','#16171b').replaceAll('var(--text)','#fffaf6');
 const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
 await image.decode();return image
}
function art(m,cls='mod-cover'){
 const src=modArtURL(m);
 return '<div class="'+cls+(src?'':' no-logo')+'" data-hue="'+(parseInt(m.id.slice(0,2),16)%4)+'">'+(src?'<img data-mod-art src="'+src+'" alt="" draggable="false">':bookArtwork())+'</div>';
}
const appVersion=()=>state.version||'2.6.0';
function updateSection(){
 const u=state.update_result||{},ok=u.status==='done';
 return '<section class="settings-card wide update-card"><div class="section-top"><div><h2>Mise à jour de DokiShelf</h2><p>'+tr('Les mises à jour signées sont téléchargées en arrière-plan et installées à la fermeture si aucun jeu ni transfert ne tourne.','Signed updates download in the background and install on exit when games and transfers are idle.')+'</p></div><span class="version-tag">'+esc(appVersion())+'</span></div><div class="feature-row"><span><strong>'+tr('Mises à jour automatiques','Automatic updates')+'</strong><small>'+(state.release_channel?tr('Au démarrage, puis toutes les 6 heures','On startup, then every 6 hours'):tr('Canal en attente de publication.','Channel awaiting publication.'))+'</small></span><button class="btn" aria-label="'+tr('Mises à jour automatiques','Automatic updates')+'" data-do="installUpdates" aria-pressed="'+(journal3.installUpdates!==false)+'">'+(journal3.installUpdates!==false?tr('Activé','On'):tr('Désactivé','Off'))+'</button></div><div class="update-protection"><span>✓ Bibliothèque préservée</span><span>✓ '+tr('Contrôle de signature','Signature check')+'</span><span>✓ Copie de secours des fichiers</span></div>'+(u.status?'<div class="update-outcome '+(ok?'good':'bad')+'">'+esc(ok?tr('Dernière mise à jour installée : ','Last update installed: ')+u.version:tr('Dernière mise à jour interrompue : ','Update interrupted: ')+(u.error||''))+'</div>':'')+'<p>'+tr('Si tu désactives l’installation automatique, la cloche te préviendra à chaque lancement lorsqu’une mise à jour est disponible.','If you turn automatic installation off, the bell will remind you at each launch when an update is available.')+'</p><button class="btn" data-do="update">'+tr('Vérifier maintenant','Check now')+'</button></section>';
}
let pendingUpdate=null;
function updateDialog(info){
 pendingUpdate=info;
 showDlg('<div class="dialog-inner"><div class="dialog-header"><div><h2>'+esc(info.same?'Réinstaller DokiShelf':'Mettre à jour DokiShelf')+'</h2><p>'+tr('Signature et intégrité vérifiées.','Signature and integrity verified.')+'</p></div><button class="dialog-x" data-action="update-discard">×</button></div><div class="update-versions"><span>'+esc(appVersion())+'</span><span>→</span><strong>'+esc(info.version)+'</strong></div><p>'+info.files+' fichiers de l’application vérifiés. Tes mods, logos, notes, paramètres et sauvegardes ne seront pas remplacés.</p><p class="helper-text">'+tr('DokiShelf redémarrera automatiquement.','DokiShelf will restart automatically.')+'</p><div class="dialog-actions"><button class="btn" data-action="update-discard">Annuler</button><button class="btn primary" data-action="update-apply">Installer et redémarrer</button></div></div>');
}
async function finishUpdate(){
 if(!pendingUpdate)return;
 const info=pendingUpdate;
 const r=await request('/api/update-apply',{id:info.id});
 pendingUpdate=null;closeDlg();
 busyShow('Installation de DokiShelf '+r.version+'…','Le launcher va redémarrer. Ne ferme pas la fenêtre de commande.');
 const start=Date.now();
 async function poll(){
  try{
   const response=await fetch('/api/version',{cache:'no-store'});
   const data=await response.json();
   if(data.update?.id===r.id&&(data.update.status==='done'||data.update.status==='error')){
    window.location.reload();return;
   }
  }catch{}
  if(Date.now()-start<90000){setTimeout(poll,1200);return;}
  busyHide();content.innerHTML='<div class="empty"><div><h2>Relance DokiShelf</h2><p>Si la nouvelle fenêtre ne s’est pas ouverte, relance Lancer DokiShelf.cmd. Ne supprime pas Bibliotheque.</p></div></div>';
 }
 setTimeout(poll,1500);
}
function rpcSettings(cfg){
 const r=cfg.rpc||{};
 const mode=r.art_mode||'auto';
 return '<div class="rpc-options"><h3>Personnaliser Rich Presence</h3><div class="field"><label for="rpc-art">Grande image</label><select id="rpc-art"><option value="auto" '+(mode==='auto'?'selected':'')+'>Logo public du mod (automatique)</option><option value="app" '+(mode==='app'?'selected':'')+'>Logo de l’application Discord</option><option value="custom" '+(mode==='custom'?'selected':'')+'>Image personnalisée</option></select></div>'+
 '<div class="form-row"><div class="field"><label for="rpc-fallback">Image personnalisée / de secours</label><input id="rpc-fallback" value="'+esc(r.fallback_image||'')+'" placeholder="Clé d’asset ou URL HTTPS"></div><div class="field"><label for="rpc-small">Petite image (facultatif)</label><input id="rpc-small" value="'+esc(r.small_image||'')+'" placeholder="Clé d’asset ou URL HTTPS"></div></div><p class="helper-text">Les images locales de tes mods ne sont pas envoyées sur Internet. Pour utiliser ton propre logo, ajoute-le aux assets de ton application Discord ou renseigne une URL publique.</p>'+
 '<div class="form-row"><div class="field"><label for="rpc-details">Ligne principale</label><input id="rpc-details" maxlength="128" value="'+esc(r.details??'{mod}')+'"></div><div class="field"><label for="rpc-state">Ligne secondaire</label><input id="rpc-state" maxlength="128" value="'+esc(r.state??'DDLC • {total}')+'"></div></div><p class="helper-text">Variables : <code>{mod}</code>, <code>{total}</code>, <code>{session}</code>. Le compteur de session utilise l’horodatage Discord.</p>'+
 '<div class="rpc-toggles">'+[['show_total','Temps de jeu total'],['show_session','Chronomètre de la session'],['show_button','Bouton vers la page de téléchargement']].map(([key,title])=>'<label class="inline-check"><input type="checkbox" data-rpc-bool="'+key+'" '+(r[key]!==false?'checked':'')+'> '+title+'</label>').join('')+'</div><div class="field"><label for="rpc-button-label">Texte du bouton</label><input id="rpc-button-label" maxlength="32" value="'+esc(r.button_label??'Télécharger le mod')+'"></div></div>';
}
function rpcPayload(){
 const r={art_mode:$('#rpc-art').value,fallback_image:$('#rpc-fallback').value,small_image:$('#rpc-small').value,details:$('#rpc-details').value,state:$('#rpc-state').value,button_label:$('#rpc-button-label').value};
 document.querySelectorAll('[data-rpc-bool]').forEach(x=>r[x.dataset.rpcBool]=x.checked);
 return r;
}
function modRpcFields(m){
 const r=m.rpc||{},d=m.metadata||{};
 return '<details class="mod-enhanced"><summary>Image et lien Discord de ce mod</summary><p class="helper-text">'+(d.art_url?'Une illustration publique est associée à ce mod.':'Aucune illustration publique enregistrée : le launcher tentera de la trouver depuis sa page. Sinon, l’image par défaut sera utilisée.')+'</p><div class="field"><label for="mod-rpc-image">Logo Discord spécifique (facultatif)</label><input id="mod-rpc-image" placeholder="Clé d’asset Discord ou URL HTTPS" value="'+esc(r.image||'')+'"></div><div class="field"><label for="mod-rpc-link">Lien spécifique du bouton (facultatif)</label><input id="mod-rpc-link" type="url" placeholder="Par défaut : page source du mod" value="'+esc(r.link||'')+'"></div>'+(safeLink(d.art_url)?'<a href="'+safeLink(d.art_url)+'" target="_blank" rel="noopener noreferrer">Voir l’image publique ↗</a>':'')+'</details>';
}
function predictionRecord(m){
 const p=m.prediction_record;if(!p)return '';
 const known=typeof p.actual==='number';
 return '<div class="forecast-record"><div><span>Prédiction initiale</span><strong>'+Number(p.predicted).toFixed(1)+'/10</strong></div><div><span>Ta note</span><strong>'+(known?Number(p.actual).toFixed(1)+'/10':'—')+'</strong></div><div><span>Écart</span><strong>'+(known?((p.actual-p.predicted)>=0?'+':'')+(p.actual-p.predicted).toFixed(1):'—')+'</strong></div></div>';
}
function tastePanel(){
 const t=state.tastes||{},groups=t.groups||{};
 const dims=[['genres','Genres'],['characters','Personnages'],['length','Durées'],['author','Développeurs']];
 return '<div class="section-top activity-heading"><div><h2>Analyse de tes goûts</h2><p class="helper-text">'+(t.explicit||0)+' note(s) réelles · '+(t.tier_count||0)+' classement(s) convertis en estimation sur 10</p></div></div><div class="taste-grid">'+dims.map(([key,title])=>'<section class="settings-card"><h2>'+title+'</h2>'+((groups[key]||[]).length?(groups[key]||[]).slice(0,8).map(r=>'<div class="taste-row"><div class="taste-label"><strong>'+esc(durationNames[r.label]||r.label)+'</strong><span>'+r.count+' mod(s) · '+esc(formatTime(r.seconds||0))+'</span></div><div class="taste-meter"><div class="progress"><div style="width:'+Math.min(100,Math.max(0,r.mean*10))+'%"></div></div><b>'+r.mean.toFixed(1)+'</b></div></div>').join(''):'<p>Évalue des mods et renseigne leurs métadonnées.</p>')+'</section>').join('')+'</div><p class="helper-text">Les moyennes basées sur un ou deux mods sont peu fiables. Un mod peut appartenir à plusieurs catégories.</p>';
}
function forecastPanel(){
 const t=state.tastes||{},rows=t.compared||[],all=t.predictions||[];
 return '<section class="settings-card forecast-panel"><div class="section-top"><div><h2>Prédictions évolutives</h2><p>Première estimation enregistrée avant ton évaluation. Les prochaines recommandations s’adaptent à tes retours.</p></div><span class="version-tag">'+(t.comparison_count||0)+' comparée(s)</span></div><div class="monthly-metrics"><div><small>Écart moyen absolu</small><strong>'+(t.mae!=null?Number(t.mae).toFixed(2)+'/10':'—')+'</strong></div><div><small>Estimations enregistrées</small><strong>'+all.length+'</strong></div></div>'+(rows.length?'<div class="forecast-table"><div class="forecast-row forecast-head"><span>Mod</span><span>Prédit</span><span>Ta note</span><span>Écart</span></div>'+rows.slice(0,12).map(r=>'<div class="forecast-row"><strong>'+esc(r.title)+'</strong><span>'+r.predicted.toFixed(1)+'</span><span>'+r.actual.toFixed(1)+'</span><span class="'+(r.error>=0?'above':'below')+'">'+(r.error>=0?'+':'')+r.error.toFixed(1)+'</span></div>').join('')+'</div>':'<p class="helper-text">Note sur 10 un mod pour lequel DokiShelf avait enregistré une prédiction. Les notes anciennes ne sont pas comparées rétroactivement.</p>')+'</section>';
}

let catalogSearch='',catalogCharacter='',catalogGenre='',catalogSort='recommend',catalogStatus='',catalogHideInstalled=false,monthlyKey='',catalogPage=0;
const durationNames={'Very Short':'Très court','Short':'Court','Medium':'Moyen','Long':'Long','Very Long':'Très long'};
const releaseNames={'__unknown':'Statut inconnu','Full Release':'Complet','Demo Release':'Démo','In Development':'En développement','Cancelled':'Annulé','Discontinued Demo':'Démo abandonnée','Unavailable':'Indisponible'};
const safeLink=url=>{try{const p=new URL(url);return p.protocol==='https:'&&!p.username&&!p.password?esc(p.href):'';}catch{return '';}};
const estimateLabel=e=>!e?'Durée inconnue':(e.low===e.high?formatTime(e.minutes*60):formatTime(e.low*60)+' – '+formatTime(e.high*60));
function predictionBadge(p){return p?'<span class="prediction-badge" title="'+esc('Estimation '+p.confidence+' · '+p.samples+' mod(s) comparable(s) · '+p.similar.join(', '))+'">✦ '+p.score.toFixed(1)+'/10 prédit</span>':'';}
function recommendationPanel(){
 const items=[...state.mods].filter(m=>m.status!=='Terminé'&&m.prediction).sort((a,b)=>b.prediction.score-a.prediction.score).slice(0,4);
 if(!items.length)return '';
 return '<section class="recommendations"><div class="section-top"><div><h2>À jouer ensuite</h2><p>Selon les genres, personnages et notes de tes mods déjà évalués.</p></div></div><div class="recommend-grid">'+items.map(m=>'<button class="recommend-card" data-action="edit" data-id="'+m.id+'">'+art(m,'recommend-art')+'<span><strong>'+esc(m.title)+'</strong><small>'+esc(estimateLabel(m.estimate))+'</small>'+predictionBadge(m.prediction)+'</span></button>').join('')+'</div></section>';
}
function remainingPanel(){
 const r=state.insights?.remaining;if(!r||!(r.known||r.unknown))return '';
 return '<section class="remaining-panel"><div class="remaining-mark">◷</div><div><strong>Temps restant dans ta bibliothèque</strong><small>'+r.known+' mod(s) estimé(s)'+(r.unknown?' · '+r.unknown+' durée(s) inconnue(s)':'')+' · temps déjà joué déduit approximativement</small></div><b>'+esc(r.known?estimateLabel(r):'Inconnu')+'</b></section>';
}
function personalFields(m){
 const d=m.metadata||{},p=m.personal||{},total=d.endings_total||0,seen=p.endings_seen||[];
 const count=Math.max(1,total,...seen);
 const info=(m.catalog_info&&Object.keys(m.catalog_info).length?'<section class="personal-section"><h3>Informations du catalogue communautaire</h3>'+catalogSourceDetails(m.catalog_info)+'</section>':'')+'<section class="personal-section"><div class="section-top"><div><h3>Fiche personnelle et métadonnées</h3><p>Les informations manquantes restent modifiables.</p></div>'+predictionBadge(m.prediction)+'</div><div class="form-row"><div class="field"><label for="meta-author">Auteur</label><input id="meta-author" value="'+esc(d.author||'')+'" placeholder="Inconnu"></div><div class="field"><label for="meta-version">Version</label><input id="meta-version" value="'+esc(d.version||'')+'" placeholder="Inconnue"></div></div>'+
 '<div class="form-row"><div class="field"><label for="meta-characters">Personnages (séparés par virgule)</label><input id="meta-characters" value="'+esc((d.characters||[]).join(', '))+'" placeholder="Natsuki, Sayori…"></div><div class="field"><label for="meta-genres">Genres (séparés par virgule)</label><input id="meta-genres" value="'+esc((d.genres||[]).join(', '))+'" placeholder="Drame, Romance…"></div></div>'+
 '<div class="form-row"><div class="field"><label for="meta-length">Catégorie de durée</label><select id="meta-length"><option value="">Inconnue</option>'+Object.entries(durationNames).map(([v,n])=>'<option value="'+v+'" '+(d.length===v?'selected':'')+'>'+n+'</option>').join('')+'</select></div><div class="field"><label for="meta-minutes">Durée précise estimée (min)</label><input type="number" min="1" max="100000" id="meta-minutes" value="'+esc(d.estimate_minutes??'')+'" placeholder="Facultatif"></div></div>'+
 '<p class="helper-text">'+esc(estimateLabel(m.estimate))+' · '+esc(m.estimate?.source||'Indique une durée ou une catégorie.')+'</p>'+
 '<div class="form-row"><div class="field"><label for="meta-status">État du projet</label><input id="meta-status" value="'+esc(d.release_status||'')+'" placeholder="Complet, démo…"></div><div class="field"><label for="meta-page">Page officielle / source</label><input id="meta-page" type="url" value="'+esc(d.page||'')+'" placeholder="https://…"></div></div></section>';
 const endings='<div class="endings-box"><div class="section-top"><h3>Fins obtenues</h3><span>'+seen.length+' / '+(total||'?')+'</span></div><p>Suivi manuel sans spoiler. Aucun script du jeu n’est modifié.</p><div class="field"><label for="meta-endings">Nombre total de fins (facultatif)</label><input id="meta-endings" type="number" min="1" max="100" value="'+esc(total||'')+'" placeholder="Inconnu"></div><div id="ending-checks">'+endingChecks(count,seen)+'</div><div class="helper-text">'+esc(d.endings_source||'Si le nombre est inconnu, renseigne uniquement les fins déjà obtenues.')+'</div></div>';
 const journal='<div class="field"><label for="personal-date">Date de fin</label><input id="personal-date" type="date" value="'+esc(p.completed_date||'')+'"></div>'+
 '<div class="field"><label for="personal-favorite">Moments et musiques préférés</label><textarea id="personal-favorite" maxlength="4000" placeholder="Ce que tu veux retenir de ce mod…">'+esc(p.favorite||'')+'</textarea></div>'+
 '<div class="field"><label for="personal-review">Points forts et points faibles</label><textarea id="personal-review" maxlength="4000">'+esc(p.review||'')+'</textarea></div>';
 return {info,endings,journal};
}
function endingChecks(total,seen){return '<div class="ending-grid">'+Array.from({length:Math.max(1,Math.min(100,total))},(_,i)=>'<label class="ending-item"><input type="checkbox" data-ending="'+(i+1)+'" '+(seen.includes(i+1)?'checked':'')+'> Fin '+(i+1)+'</label>').join('')+'</div><button class="btn small" data-action="add-ending" '+(total>=100?'disabled':'')+'>+ Autre fin</button>';}
const selectedEndings=()=>Array.from(document.querySelectorAll('[data-ending]:checked')).map(el=>Number(el.dataset.ending));
function optionalInt(id){const v=$(id).value.trim();if(!v)return null;const n=Number(v);if(!Number.isInteger(n)||n<1)throw Error('Indique un entier positif.');return n;}
function personalPayload(){
 const total=optionalInt('#meta-endings');
 return {metadata:{author:$('#meta-author').value,version:$('#meta-version').value,characters:$('#meta-characters').value,genres:$('#meta-genres').value,length:$('#meta-length').value,estimate_minutes:optionalInt('#meta-minutes'),release_status:$('#meta-status').value,page:$('#meta-page').value,endings_total:total},
 personal:{favorite:$('#personal-favorite').value,review:$('#personal-review').value,completed_date:$('#personal-date').value,endings_seen:selectedEndings()}};
}
function distributionPanel(){
 const values=state.insights?.distribution||Array(11).fill(0),count=values.reduce((a,b)=>a+b,0),max=Math.max(1,...values);
 return '<section class="settings-card"><div class="section-top"><div><h2>Répartition des notes</h2><p>'+count+' mod(s) noté(s) sur 10</p></div><strong class="accent-text">'+(count? (state.mods.filter(m=>m.rating!=null).reduce((a,m)=>a+Number(m.rating),0)/count).toFixed(1)+'/10':'—')+'</strong></div><div class="rating-chart" role="img" aria-label="Nombre de mods par note entière">'+values.map((n,i)=>'<div class="rating-col"><div class="rating-bar"><span>'+n+'</span><i style="height:'+((n/max)*100)+'%"></i></div><small>'+i+'</small></div>').join('')+'</div><p class="helper-text">Chaque colonne regroupe les notes de '+ 'n à n,9 (10 à part). Les tiers seuls ne sont pas des notes.</p></section>';
}
function monthPanel(){
 const months=state.insights?.months||{},keys=Object.keys(months).sort().reverse();
 const key=keys.includes(monthlyKey)?monthlyKey:keys[0];const m=months[key]||{};
 const label=k=>new Date(k+'-01T12:00:00').toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
 return '<section class="settings-card monthly-card"><div class="section-top"><div><h2>Récapitulatif mensuel</h2><p>Ton activité du mois</p></div><select id="month-select" aria-label="Mois">'+keys.map(k=>'<option value="'+esc(k)+'" '+(k===key?'selected':'')+'>'+esc(label(k))+'</option>').join('')+'</select></div><div class="monthly-metrics">'+[['Temps de jeu',formatTime(m.seconds||0)],['Sessions',m.sessions||0],['Mods joués',m.played||0],['Mods terminés',m.finished||0]].map(([l,v])=>'<div><small>'+l+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div><div class="month-top"><span>Le plus joué</span><strong>'+esc(m.top_title||'—')+'</strong></div><p class="helper-text">Les dates de fin et sessions déjà enregistrées sont prises en compte ; les anciennes dates inconnues ne sont pas inventées.</p></section>';
}
function sheetDate(d={}){
 if(d.release_date&&/^\d{4}-\d{2}-\d{2}$/.test(d.release_date)){const date=new Date(d.release_date+'T12:00:00');if(Number.isFinite(date.getTime()))return date.toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'});}
 if(d.release_label==='Future')return 'À venir';if(d.release_label==='TBD')return 'À déterminer';return d.release_label||'';
}
function catalogArtwork(m,cls='catalog-art'){
 const src=catalogArtURL(m.sheet_image);
 return '<div class="'+cls+(src?'':' no-logo')+'">'+(src?'<img data-mod-art loading="lazy" decoding="async" src="'+src+'" alt="Logo de '+esc(m.title)+'">':bookArtwork())+'</div>';
}
function catalogSourceDetails(data={},includeFacts=true){
 if(!Object.keys(data).length)return '';
 const release=sheetDate(data),facts=includeFacts?[['Sortie',release],['Focus',data.focus],['Port Android',data.android?'Référencé':'Non renseigné']].filter(([,v])=>v):[];
 const texts=(data.description||data.notes)?'<details class="sheet-story"><summary>Description et notes du tableau <span>spoilers possibles</span></summary>'+(data.description?'<h4>Description</h4><p>'+esc(data.description)+'</p>':'')+(data.notes?'<h4>Notes supplémentaires</h4><p>'+esc(data.notes)+'</p>':'')+'<small>Texte du catalogue communautaire, dans sa langue d’origine.</small></details>':'';
 return '<div class="catalog-source-details">'+(facts.length?'<div class="catalog-facts">'+facts.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>':'')+texts+(safeLink(data.source_url)?'<a class="source-row-link" href="'+safeLink(data.source_url)+'" target="_blank" rel="noopener noreferrer">Consulter la ligne du tableau ↗</a>':'')+'</div>';
}
function legacyCatalogInfo(m){
 if(!m)return;
 const d=m.sheet_info||{},facts=[['Auteur',m.author],['Date de sortie',sheetDate(d)],['Statut',releaseNames[m.status]||m.status],['Durée',estimateLabel(m.estimate)],['Personnages / focus',d.focus||(m.characters||[]).join(', ')],['Genres',(m.genres||[]).join(', ')],['Téléchargement PC',m.download?'Référencé':'Non renseigné'],['Port Android',d.android?'Référencé':'Non renseigné']];
 showDlg('<div class="dialog-inner"><div class="dialog-header"><div class="catalog-detail-hero">'+catalogArtwork(m,'catalog-detail-art')+'<div><h2>'+esc(m.title)+'</h2><p>'+esc(m.author||'Auteur inconnu')+'</p>'+predictionBadge(m.prediction)+communityBadge(m.community)+'</div></div><button class="dialog-x" data-action="close-dialog" aria-label="Fermer">×</button></div><div class="catalog-facts">'+facts.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v||'Non renseigné')+'</strong></div>').join('')+'</div>'+details3(m)+catalogSourceDetails(d,false)+'<div class="dialog-actions">'+(safeLink(m.page)?'<a class="btn" href="'+safeLink(m.page)+'" target="_blank" rel="noopener noreferrer">Page du mod ↗</a>':'')+'<button class="btn primary" data-action="catalog-download" data-id="'+esc(m.id)+'">'+(m.pc_unavailable&&!m.page?'Sources':'Télécharger et importer')+'</button></div></div>');
}
function catalogResults(){
 const all=catalogItems(),pages=Math.max(1,Math.ceil(all.length/36));catalogPage=Math.min(Math.max(0,catalogPage),pages-1);const rows=all.slice(catalogPage*36,catalogPage*36+36);
 const pageNav=pages>1?'<div class="catalog-pagination"><button class="btn small" data-action="catalog-page" data-page="'+(catalogPage-1)+'" '+(catalogPage===0?'disabled':'')+'>‹ Précédent</button><span>Page '+(catalogPage+1)+' / '+pages+'</span><button class="btn small" data-action="catalog-page" data-page="'+(catalogPage+1)+'" '+(catalogPage===pages-1?'disabled':'')+'>Suivant ›</button></div>':'';
 return catalogSummary31(all.length)+(rows.length?'<div class="catalog-grid">'+rows.map(m=>tile(m)).join('')+'</div>'+pageNav:'<div class="empty no-results"><div><h2>Aucun résultat</h2><p>Ajoute une fiche à partir d’une page DokiMods ou DDMC ou cherche sur le catalogue en ligne.</p></div></div>');
}
function downloadsPanel(){return window.queue35.panel()}
function discover(){
 const rows=state.catalog||[],characters=[...new Set(rows.flatMap(r=>r.characters))].sort(),genres=[...new Set(rows.flatMap(r=>r.genres))].sort(),statuses=[...new Set(rows.map(r=>r.status||'__unknown'))].sort();
 const options=(arr,selected)=>arr.map(s=>'<option '+(selected===s?'selected':'')+' value="'+esc(s)+'">'+esc(s)+'</option>').join('');
 const active=(state.downloads||[]).filter(r=>['queued','downloading','importing'].includes(r.status)).length;
 const catalog='<div class="discover34">'+discoverBar31()+filters3()+'</div>'+'<div class="catalog-source-header"><span>Catalogue communautaire · '+rows.length+' fiches</span><a href="https://docs.google.com/spreadsheets/d/1lgQD8o7qhdWmrwdJjbRv3u_bwdrXmpOzaixWFzLR8r4/edit#gid=0" target="_blank" rel="noopener noreferrer">Liste complète ↗</a></div><div class="catalog-controls"><label class="search-box"><span>⌕</span><input id="catalog-search" type="search" value="'+esc(catalogSearch)+'" placeholder="Titre, auteur, personnage…"></label><select id="catalog-character" aria-label="Personnage"><option value="">Tous les personnages</option>'+options(characters,catalogCharacter)+'</select><select id="focus-mode31" data-f3="scope" aria-label="Focus">'+options31(scopeChoices31(),filter3.scope||'solo')+'</select><select id="catalog-genre" aria-label="Genre"><option value="">Tous les genres</option>'+options(genres,catalogGenre)+'</select><select id="catalog-status" aria-label="Statut"><option value="">Tous les statuts</option>'+statuses.map(v=>'<option value="'+esc(v)+'" '+(catalogStatus===v?'selected':'')+'>'+esc(releaseNames[v]||v)+'</option>').join('')+'</select><select id="catalog-sort" aria-label="Tri"><option value="recommend" '+(catalogSort==='recommend'?'selected':'')+'>Recommandés</option><option value="title" '+(catalogSort==='title'?'selected':'')+'>Nom A–Z</option><option value="language" '+(catalogSort==='language'?'selected':'')+'>'+tr('Langue A–Z','Language A–Z')+'</option><option value="duration" '+(catalogSort==='duration'?'selected':'')+'>Durée</option><option value="release" '+(catalogSort==='release'?'selected':'')+'>Date de sortie</option></select><button class="btn small" data-action="catalog-search-online">Chercher le titre en ligne</button><label class="inline-check"><input id="catalog-hide" type="checkbox" '+(catalogHideInstalled?'checked':'')+'> Masquer importés</label></div>'+'<details class="catalog-online settings-card clean-disclosure"><summary>Ajouter une fiche par URL</summary><p>Colle sa page DokiMods ou DDMC (PC) pour essayer de récupérer ses métadonnées publiques, puis lance le téléchargement.</p><div class="input-line"><input id="catalog-url" type="url" placeholder="https://dokimods.me/mods/…"><button class="btn" data-action="catalog-add">Récupérer</button></div><div class="source-links"><a href="https://dokimods.me/mods" target="_blank" rel="noopener noreferrer">DokiMods ↗</a><a href="https://ddmc.site/pages/mods?cat=standard" target="_blank" rel="noopener noreferrer">DDMC ↗</a></div></details><div id="catalog-results">'+catalogResults()+'</div>';
 content.innerHTML=tabs('discover',discoverTab,[['catalog','Catalogue'],['downloads','Téléchargements'+(active?' ('+active+')':'')]])+
 tabPanel('discover','catalog',discoverTab,catalog)+
 tabPanel('discover','downloads',discoverTab,downloadsPanel());
 window.design45?.catalog();
}
let downloadDialogSerial=0,downloadDialogId='',pendingDownloadImport='',downloadCandidates=[],driveBrowse=null,driveTimer=null;
function driveSource353(url){
 try{const p=new URL(url);return p.protocol==='https:'&&['drive.google.com','drive.usercontent.google.com'].includes(p.hostname)}catch{return false}
}
function quickSource353(m){
 if(!m?.download||unavailable(m)||m.download_note||m.download_alternatives?.length||isDriveFolder(m.download))return false;
 try{
   const p=new URL(m.download);
   return p.protocol==='https:'&&!p.username&&!p.password&&!/\.(apk|exe|7z|dmg|msi|rpa)(\/|$)/i.test(p.pathname)&&(!/^(www\.)?github\.com$/.test(p.hostname)||p.pathname.includes("/releases/download/"))&&(
     driveSource353(m.download)&&(/^\/file\/d\/[\w-]{8,}/.test(p.pathname)||/^[\w-]{8,}$/.test(p.searchParams.get('id')||''))||
     /^(www\.)?mediafire\.com$/.test(p.hostname)&&/^\/(file|file_premium|download)\//.test(p.pathname)||
     /\.(zip|rar)$/i.test(p.pathname)&&!/(^|\.)(itch\.io|mega\.nz|nexusmods\.com|gamebanana\.com)$/.test(p.hostname))
 }catch{return false}
}
const submitting453=new Set();
function transfer453(id){
 return id&&(state.downloads||[]).find(r=>r.catalog_id===id&&['downloading','queued','importing','paused','confirm_required'].includes(r.status))
}
function showDownload(mod){
 const m=mod||{};
 downloadDialogSerial++;downloadDialogId=m.id||'';downloadCandidates=[];driveBrowse=null;clearTimeout(driveTimer);
 showDlg('<div class="dialog-inner"><div class="dialog-header"><div><h2>Télécharger '+esc(m.title||'un mod')+'</h2><p>Vérifie la source avant de continuer. L’archive sera importée sans lancer le jeu.</p></div><button class="dialog-x" data-action="close-dialog" aria-label="Fermer">×</button></div>'+
 (m.download_note?'<div class="download-note">'+esc(m.download_note)+'</div>':'')+(m.id?'<div id="download-links" class="download-options"><span class="helper-text">Recherche des sources de téléchargement…</span></div>':'')+
 '<div class="field"><label for="download-title">Nom (facultatif)</label><input id="download-title" value="'+esc(m.title||'')+'"></div><div class="field"><label for="download-url">Lien HTTPS du fichier</label><input id="download-url" type="url" placeholder="Lien ZIP/RAR, MediaFire, Google Drive…" value="'+esc(m.download||'')+'"></div><div id="download-source-info" class="helper-text">Un lien nécessitant une identification ou une confirmation doit être ouvert dans le navigateur.</div><section id="drive-browser" class="drive-browser" hidden></section><p id="drive353" class="helper-text" hidden></p><div class="dialog-actions"><button class="btn" data-action="close-dialog">Annuler</button><button class="btn primary" id="download-start" data-action="start-download" data-id="'+esc(m.id||'')+'">Télécharger et importer</button><a class="btn primary" id="download-browser-link" target="_blank" rel="noopener noreferrer" hidden>Ouvrir pour télécharger ↗</a></div>'+
 '<div class="download-fallback"><span>Si le site bloque le téléchargement intégré :</span><div>'+(safeLink(m.page)?'<a class="btn small" href="'+safeLink(m.page)+'" target="_blank" rel="noopener noreferrer">Page du mod ↗</a>':'')+'<button class="btn small" data-action="download-import" data-id="'+esc(m.id||'')+'">Importer le ZIP / RAR téléchargé</button></div></div></div>');
 if(m.id){
   const fields=document.createElement('details');fields.className='manual453';
   fields.innerHTML='<summary>'+tr('Modifier le nom ou le lien','Edit name or link')+'</summary>';
   const name=$('#download-title').closest('.field'),url=$('#download-url').closest('.field');
   name.before(fields);fields.append(name,url);fields.open=!m.download&&!m.page
 }
 syncDownloadMode();
}
function downloadOptionsHTML(options,warning=''){
 const selected=$('#download-url').value.trim();
 const choices=options.filter(o=>o.url!==selected&&safeLink(o.url));
 const items=choices.map(o=>{
   const folder=isDriveFolder(o.url),external=o.mode==='browser';
   const label=external?tr('Ouvrir ↗','Open ↗'):folder?tr('Parcourir','Browse'):tr('Télécharger','Download');
   const action=external?`<a class="btn small" href="${safeLink(o.url)}" target="_blank" rel="noopener noreferrer">${label}</a>`:`<button class="btn small" data-action="use-download-link" data-url="${esc(o.url)}">${label}</button>`;
   return `<div class="download-option"><div><strong>${esc(o.label)}</strong><small>${esc(o.filename||new URL(o.url).hostname)}</small></div>${action}</div>`
 }).join('');
 const hint=!selected&&!items?tr('Aucun fichier trouvé. Colle un lien ou importe une archive.','No file found. Paste a link or import an archive.'):'';
 return (items?'<div class="download-option-title">'+tr('Autres sources','Other sources')+'</div>'+items:'')+((hint||warning&&!selected)?'<p class="helper-text">'+esc(hint||warning)+'</p>':'')

}
async function findDownloadOptions(id){
 if(!id)return;
 const serial=downloadDialogSerial,container=$('#download-links'),input=$('#download-url');
 if(!container||!input)return;
 const initial=input.value;
 try{
  const r=await request('/api/download-links',{id});
  if(serial!==downloadDialogSerial||!dialog.open||downloadDialogId!==id||$('#download-links')!==container)return;
  const options=r.options||[],preferred=options.find(o=>o.mode==='integrated')||options[0];downloadCandidates=options;
  if(input.value===initial&&preferred&&(!initial||options.some(o=>o.url===initial&&o.mode==='browser')&&preferred.mode==='integrated'))input.value=preferred.url;
  if(!container.isConnected)return;
  container.innerHTML=downloadOptionsHTML(options,r.warning);
  if(!input.value&&dialog.querySelector('.manual453'))dialog.querySelector('.manual453').open=true;
  syncDownloadMode();
 }catch(e){if(serial===downloadDialogSerial&&dialog.open&&$('#download-links')===container)container.innerHTML='<p class="helper-text">'+esc(e.message)+' — ouvre la page du mod ou colle un lien direct.</p>';}
}
function isDriveFolder(url){
 try{const p=new URL(url);return p.protocol==='https:'&&p.hostname==='drive.google.com'&&/^\/drive\/(?:u\/\d+\/)?folders\/[A-Za-z0-9_-]{8,160}\/?$/.test(p.pathname);}catch{return false;}
}
function setDriveFolderSelection(){
 const d=driveBrowse;if(!d?.canImport)return;
 const current=d.path[d.path.length-1];
 d.selected={url:current.url,name:d.path.length===1?($('#download-title')?.value||'Dossier Drive'):current.name,kind:'folder'};paintDriveBrowser();
}
function paintDriveBrowser(){
 const panel=$('#drive-browser'),btn=$('#download-start'),d=driveBrowse;
 if(!panel||!btn||!d)return;
 panel.hidden=false;btn.disabled=!d.selected;btn.textContent=d.selected?.kind==='folder'?'Télécharger le dossier et importer':'Télécharger la version choisie';
 const back=d.path.length>1?'<button class="btn small ghost" data-action="drive-back">‹ Retour</button>':'';
 let content='<div class="drive-heading"><div><strong>Versions du dossier Drive</strong><small>'+esc(d.path.map(p=>p.name).join(' / '))+'</small></div>'+back+'</div>';
 if(d.loading)content+='<p class="helper-text" role="status">Lecture du dossier public…</p>';
 else if(d.error)content+='<p class="download-error">'+esc(d.error)+'</p><div class="drive-tools"><button class="btn small" data-action="drive-retry">Réessayer</button><a class="btn small" href="'+safeLink(d.path[d.path.length-1].url)+'" target="_blank" rel="noopener noreferrer">Ouvrir Drive ↗</a></div>';
 else{
  const platforms={pc:'PC probable',unknown:'Plateforme non précisée',mobile:'Mobile probable',other:'Autre plateforme'};
  const rows=d.entries.map((r,i)=>{
   const folder=r.kind==='folder',archive=r.kind==='archive',possible=folder&& !['mobile','other'].includes(r.platform),selected=d.selected?.url===r.url&&!!r.url;
   const descriptor=(folder?'Dossier':archive?r.name.split('.').pop().toUpperCase():'Fichier')+((folder||archive||r.platform!=='unknown')?' · '+(platforms[r.platform]||platforms.unknown):'')+(r.modified?' · '+r.modified:'');
   const action=possible?'<button class="btn small" data-action="drive-open" data-index="'+i+'">Ouvrir ›</button>':r.selectable?'<button class="btn small '+(selected?'primary':'')+'" data-action="drive-select" data-index="'+i+'" aria-pressed="'+selected+'">'+(selected?'✓ Choisie':'Choisir')+'</button>':'';
   return '<div class="drive-row '+(selected?'chosen':'')+'"><span class="drive-file-icon" aria-hidden="true">'+(folder?'▰':archive?'▤':'·')+'</span><div class="drive-file-text"><strong>'+esc(r.name)+'</strong><small>'+esc(descriptor)+'</small></div>'+action+'</div>';
  }).join('');
  if(d.partial)content+='<p class="helper-text">Dossier volumineux : seules les entrées visibles peuvent être choisies. L’import du dossier entier est désactivé.</p>';
  content+=(d.canImport?'<button class="btn small drive-folder-choice '+(d.selected?.kind==='folder'?'primary':'')+'" data-action="drive-use-folder" aria-pressed="'+(d.selected?.kind==='folder')+'">'+(d.selected?.kind==='folder'?'✓ Dossier sélectionné':'Choisir ce dossier complet')+'</button>':'<p class="helper-text">Choisis une archive ZIP/RAR ou ouvre un sous-dossier PC.</p>')+
    '<div class="drive-rows">'+(rows||'<p class="helper-text">Aucun fichier accessible.</p>')+'</div>';
  if(d.selected)content+='<div class="drive-selected">✓ Sélection : <strong>'+esc(d.selected.name)+'</strong></div>';
 }
 panel.innerHTML=content;
}
async function loadDriveFolder(path){
 const previous=driveBrowse;if(!previous)return;
 clearTimeout(driveTimer);
 const d={root:previous.root,path,entries:[],loading:true,selected:null,canImport:false,error:''};
 driveBrowse=d;paintDriveBrowser();
 const serial=downloadDialogSerial,root=d.root;
 try{
  const response=await request('/api/drive-browse',{url:path[path.length-1].url});
  if(driveBrowse!==d||serial!==downloadDialogSerial||!dialog.open||$('#download-url')?.value.trim()!==root)return;
  d.entries=Array.isArray(response.entries)?response.entries:[];d.loading=false;d.canImport=!!response.can_import_folder;d.partial=!!response.partial;
  // A root containing loose game files (e.g. SNAFU) can be selected immediately.
  if(d.canImport)setDriveFolderSelection();else paintDriveBrowser();
 }catch(e){if(driveBrowse===d&&serial===downloadDialogSerial&&dialog.open){d.error=e.message||'Impossible de lire ce dossier.';d.loading=false;paintDriveBrowser();}}
}
function syncDownloadMode(){
 const input=$('#download-url'),btn=$('#download-start'),browser=$('#download-browser-link'),info=$('#download-source-info'),panel=$('#drive-browser');if(!input||!btn||!browser||!info)return;
 const url=(input.value||'').trim();let mode=downloadCandidates.find(o=>o.url===url)?.mode,folder=isDriveFolder(url);
 try{const p=new URL(url);if(folder)mode='integrated';
 if(p.hostname==='github.com'&&!p.pathname.includes('/releases/download/')||['mediafire.com','www.mediafire.com'].includes(p.hostname)&&p.pathname.startsWith('/folder/'))mode='browser';
 if(['mega.nz','mega.co.nz','www.mega.nz','www.reddit.com','reddit.com','nexusmods.com','www.nexusmods.com','docs.google.com','steamcommunity.com','gamebanana.com'].includes(p.hostname)||p.hostname.endsWith('.itch.io'))mode='browser';}catch{}
 const fold=dialog.querySelector('.manual453');
 if(fold){
   const src=downloadCandidates.find(o=>o.url===url);
   fold.querySelector('summary').textContent=(safeLink(url)?(src?.filename||new URL(url).hostname)+' · ':'')+tr('Modifier','Edit');
 }
 const notice=$('#drive353');
 notice.hidden=!driveSource353(url)||mode==='browser';
 notice.textContent=tr('Drive ne peut pas toujours analyser les gros fichiers.','Drive may be unable to scan large files.');
 const external=mode==='browser'&&!!safeLink(url);btn.hidden=external;browser.hidden=!external;
 if(folder){
  info.textContent='Choisis la version PC directement dans le dossier public.';
  if(!driveBrowse||driveBrowse.root!==url){
   clearTimeout(driveTimer);driveBrowse={root:url,path:[{url,name:'Dossier principal'}],entries:[],loading:true,selected:null,canImport:false,error:''};paintDriveBrowser();
   const d=driveBrowse,serial=downloadDialogSerial;
   driveTimer=setTimeout(()=>{if(driveBrowse===d&&dialog.open&&serial===downloadDialogSerial)loadDriveFolder(d.path);},350);
  }else paintDriveBrowser();
 }else{
  clearTimeout(driveTimer);driveBrowse=null;if(panel){panel.hidden=true;panel.innerHTML='';}btn.disabled=!safeLink(url);btn.textContent=tr('Télécharger et importer','Download and import');
  if(external){browser.href=url;info.textContent='Ce site utilise son propre téléchargement. Ouvre le lien, puis importe le ZIP ou RAR obtenu.';}
  else{if(browser.removeAttribute)browser.removeAttribute('href');info.textContent='Télécharge une archive publique ZIP ou RAR. Une confirmation de l’hébergeur peut être nécessaire.';}
 }
 window.safety40?.download();
}
const detailLabels={story:'Scénario',characters:'Personnages',music:'Musique',visuals:'Graphismes',emotion:'Émotions',ending:'Qualité de la fin',pace:'Rythme'};
function detailRatings(m){
 const d=m.detail_scores||{},mean=m.detail_average??(Object.values(d).length?Object.values(d).reduce((a,b)=>a+b,0)/Object.values(d).length:null);
 return '<section class="personal-section detail-section"><div class="section-top"><div><h3>Notes détaillées</h3><p>Chaque critère est facultatif. Moyenne indépendante de la tier list.</p></div><div class="detail-mean"><strong id="detail-mean">'+(mean==null?'—':Number(mean).toFixed(2))+'</strong><span> / 10</span></div></div><div class="detail-ratings">'+Object.entries(detailLabels).map(([k,label])=>'<label class="detail-rating"><span>'+label+'</span><input type="number" min="0" max="10" step=".1" data-detail-score="'+k+'" value="'+esc(d[k]??'')+'" placeholder="—" aria-label="'+label+'"></label>').join('')+'</div><button class="btn small" data-action="use-detail-average">Utiliser la moyenne comme note globale</button></section>';
}
function detailPayload(){
 let values={};
 for(const el of document.querySelectorAll('[data-detail-score]')){
  if(el.value.trim()==='')continue;
  const n=Number(el.value);
  if(!Number.isFinite(n)||n<0||n>10)throw Error('Chaque note détaillée doit être entre 0 et 10.');
  values[el.dataset.detailScore]=n;
 }
 return values;
}
function detailMean(){const a=Object.values(detailPayload());return a.length?a.reduce((x,y)=>x+y,0)/a.length:null;}
let rewardFilter='all';
function rewardsPanel(ach){
 const count=ach.filter(a=>a.unlocked).length,filtered=ach.filter(a=>rewardFilter==='all'||(rewardFilter==='done'?a.unlocked:!a.unlocked));
 return '<div class="section-top activity-heading"><div><h2>Succès personnels</h2><p class="helper-text">'+count+' / '+ach.length+' débloqués</p></div><div class="filters">'+[['all','Tous'],['done','Débloqués'],['locked','À obtenir']].map(([key,label])=>'<button class="filter '+(key===rewardFilter?'active':'')+'" data-action="reward-filter" data-filter="'+key+'">'+label+'</button>').join('')+'</div></div><div class="achievement-grid">'+(filtered.length?filtered.map(a=>'<article class="achievement '+(a.unlocked?'unlocked':'locked')+'"><div class="achievement-symbol">'+(a.unlocked?'★':a.secret?'?':'◇')+'</div><div class="achievement-body"><div class="rarity '+({'Commun':'common','Rare':'rare','Épique':'epic','Légendaire':'legendary'}[a.rarity]||'common')+'">'+esc(a.rarity||'Commun')+'</div><strong>'+esc(a.title)+'</strong><small>'+esc(a.description)+'</small>'+(!a.secret?'<div class="progress"><div style="width:'+Math.round((a.unlocked?1:a.value/Math.max(a.target,1))*100)+'%"></div></div>':'')+'<span>'+esc(a.unlocked?'Débloqué le '+new Date(a.unlocked*1000).toLocaleDateString('fr-FR'):a.secret?'À découvrir':(a.metric==='hours'?formatTime(a.value):a.value)+' / '+(a.metric==='hours'?formatTime(a.target):a.target))+'</span></div></article>').join(''):'<p class="helper-text">Aucun succès dans cette catégorie.</p>')+'</div>';
}
let explorer=null, explorerSeq=0, explorerTimer=null;
const toolTabs={summary:'Analyse',routes:'Carte des routes',gallery:'Galerie CG',audio:'Musiques',community:'Communauté'};
function toolCardStatus(m){
 const a=m.analysis||{},s=a.summary;
 if(s){let items=[];if(s.choices!=null)items.push(s.choices+' choix');if(s.chapters!=null)items.push(s.chapters+' chap.');return items.length?'<span class="analysis-chip">'+esc(items.join(' · '))+'</span>':'';}
 return a.status==='queued'||a.status==='scanning'?'<span class="analysis-chip">Analyse en cours…</span>':'';
}
function mediaURL(id,key){return '/media/'+encodeURIComponent(id)+'/'+encodeURIComponent(key)+'?token='+encodeURIComponent(sessionToken);}
function analysisSummary(s){
 if(!s)return '<div class="tool-empty"><strong>Pas encore de résultats</strong><p>L’analyse est en lecture seule et ne nécessite pas de lancer le jeu.</p></div>';
 const e=s.duration;
 const stats=[['Durée de lecture',e?formatTime(e.low*60)+' – '+formatTime(e.high*60):'Inconnue'],['Chapitres identifiés',s.chapters??'Non identifiés'],['Menus de choix',s.choices??'Inconnu'],['Réponses possibles',s.branches??'Inconnu'],['Fins potentielles',s.ending_candidates??'Non identifiées'],['Dialogues détectés',Number(s.dialogues||0).toLocaleString('fr-FR')],['Illustrations CG',s.gallery||0],['Pistes audio',s.tracks||0]];
 return '<div class="tool-stats">'+stats.map(([l,v])=>'<div><span>'+l+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</div><div class="tool-notice"><strong>'+(s.partial?'Analyse partielle':'Analyse statique')+'</strong><p>'+s.scripts+' fichier(s) de script lu(s)'+(s.failed?' · '+s.failed+' fichier(s) non pris en charge':'')+'. Le temps correspond à une lecture de tous les dialogues détectés, branches comprises, hors pauses et mini-jeux. Les chapitres et fins sont repérés par leurs noms de labels ; ils ne constituent pas un décompte garanti.</p></div>';
}
function routeContents(data,x){
 const sections=data.sections||[],page=Math.min(x.page||0,Math.max(0,Math.ceil(sections.length/20)-1)),subset=sections.slice(page*20,page*20+20);
 const pointer=n=>'<button title="Aller à cette section" class="route-link" data-action="route-jump" data-number="'+n+'">→ Étape '+n+'</button>';
 if(!sections.length)return '<div class="tool-empty"><strong>Aucune route lisible</strong><p>Les scripts peuvent être compilés dans un format non pris en charge, ou ne pas avoir de labels identifiables.</p></div>';
 return '<div class="tool-notice"><strong>Protection anti-spoiler activée</strong><p>Les noms et textes de choix sont cachés. Marque uniquement les étapes et réponses déjà rencontrées. Les liens correspondent aux sauts explicites détectés, pas à une simulation du jeu.</p></div><div class="route-caption"><strong>'+sections.filter(s=>s.seen).length+' / '+sections.length+' étapes découvertes</strong><span>Ordre des fichiers, pas forcément celui de l’histoire.</span></div><div class="route-list">'+subset.map(s=>'<section class="route-section '+(s.seen?'revealed':'concealed')+'"><div class="route-node"><div class="node-number">'+s.number+'</div><div class="node-name"><strong>'+esc(s.seen?s.name:s.start?'Début du mod':'Étape masquée')+'</strong><small>'+(s.seen?s.choices+' menu(s) de choix':'Contenu non découvert')+'</small></div><button class="btn small" data-action="route-mark" data-node="'+s.id+'" data-seen="'+(!s.seen)+'">'+(s.seen?'Masquer':'Marquer découverte')+'</button></div>'+(s.seen?'<div class="route-branches">'+(s.jumps||[]).map(pointer).join('')+(s.menus||[]).map((menu,i)=>'<div class="route-menu"><span class="route-menu-label">Choix '+(i+1)+'</span><div class="route-options">'+menu.map((option,j)=>'<div class="route-option '+(option.seen?'seen':'')+'"><span>'+esc(option.seen?(option.text||'Option '+(j+1)):'Option '+(j+1)+' · masquée')+'</span><button class="btn small" data-action="route-mark" data-node="'+option.id+'" data-seen="'+(!option.seen)+'">'+(option.seen?'Masquer':'Découverte')+'</button>'+((option.seen&&option.jumps?.length)?'<div class="route-targets">'+option.jumps.map(pointer).join('')+'</div>':'')+'</div>').join('')+'</div></div>').join('')+'</div>':'')+'</section>').join('')+'</div>'+pageControls(page,sections.length,20);
}
function pageControls(page,total,size){
 return total<=size?'':'<div class="tool-pagination"><button class="btn small" data-action="tool-page" data-page="'+(page-1)+'" '+(page===0?'disabled':'')+'>← Précédent</button><span>Page '+(page+1)+' / '+Math.ceil(total/size)+'</span><button class="btn small" data-action="tool-page" data-page="'+(page+1)+'" '+((page+1)*size>=total?'disabled':'')+'>Suivant →</button></div>';
}
function galleryContents(data,x){
 if(data.locked)return '<div class="tool-empty"><strong>Galerie verrouillée</strong><p>Marque le mod comme Terminé dans sa fiche pour accéder aux CG. Cela évite de découvrir des illustrations avant la fin.</p></div>';
 const items=data.items||[];
 if(!items.length)return '<div class="tool-empty"><strong>Aucune CG repérée</strong><p>Les illustrations sont détectées par les noms et dossiers caractéristiques. Certains mods utilisent d’autres conventions.</p></div>';
 if(!x.galleryReveal)return '<div class="tool-empty"><strong>'+items.length+' illustration(s) détectée(s)</strong><p>Certaines peuvent venir de routes que tu n’as pas encore jouées.</p><button class="btn primary" data-action="gallery-reveal">Afficher les CG</button></div>';
 if(x.image!=null&&items[x.image]){
  const i=x.image;return '<div class="cg-viewer"><img src="'+mediaURL(x.id,items[i].id)+'" alt="Illustration '+(i+1)+'"><div class="tool-pagination"><button class="btn small" data-action="cg-open" data-index="'+(i-1)+'" '+(i===0?'disabled':'')+'>←</button><span>'+ (i+1)+' / '+items.length+'</span><button class="btn small" data-action="cg-grid">Grille</button><button class="btn small" data-action="cg-open" data-index="'+(i+1)+'" '+(i+1>=items.length?'disabled':'')+'>→</button></div></div>';
 }
 const page=Math.min(x.page||0,Math.max(0,Math.ceil(items.length/24)-1));
 return '<div class="cg-grid">'+items.slice(page*24,page*24+24).map((im,i)=>'<button class="cg-thumb" data-action="cg-open" data-index="'+(page*24+i)+'"><img loading="lazy" src="'+mediaURL(x.id,im.id)+'" alt="Illustration '+(page*24+i+1)+'"><span>CG '+(page*24+i+1)+'</span></button>').join('')+'</div>'+pageControls(page,items.length,24);
}
function audioContents(data,x){
 const items=data.items||[],i=x.track??-1,track=items[i],naming=item=>x.audioNames?esc(item.name):'Piste '+(items.indexOf(item)+1);
 if(!items.length)return '<div class="tool-empty"><strong>Aucune piste compatible détectée</strong><p>Formats recherchés : OGG, OPUS, MP3, WAV, FLAC, M4A et AAC.</p></div>';
 const page=Math.min(x.page||0,Math.max(0,Math.ceil(items.length/30)-1));
 return '<div class="audio-player"><div class="audio-disc">♫</div><div class="audio-meta"><strong>'+(track?naming(track):'Choisis une piste')+'</strong><small>'+items.length+' fichier(s) audio local(aux) · musique et éventuels effets sonores</small></div><div class="audio-controls"><button class="btn small" data-action="audio-prev" '+(i<=0?'disabled':'')+'>←</button><button class="btn small" data-action="audio-next" '+(i+1>=items.length?'disabled':'')+'>→</button></div><audio id="local-audio" controls preload="metadata" '+(track?'src="'+mediaURL(x.id,track.id)+'"':'')+'></audio><div id="audio-error" class="helper-text"></div></div><div class="section-top audio-top"><strong>Liste des pistes</strong><button class="btn small" data-action="audio-names">'+(x.audioNames?'Masquer les noms':'Afficher les noms (spoilers possibles)')+'</button></div><div class="audio-list">'+items.slice(page*30,page*30+30).map((a,j)=>'<button class="audio-row '+(page*30+j===i?'current':'')+'" data-action="audio-play" data-index="'+(page*30+j)+'"><span class="audio-num">'+(page*30+j+1)+'</span><strong>'+naming(a)+'</strong><small>'+esc(a.mime.replace('audio/','').toUpperCase())+'</small><span>▶</span></button>').join('')+'</div>'+pageControls(page,items.length,30);
}
function explorerBody(data,x){
 if(x.tab==='community')return communityPanel(getMod(x.id));
 if(!data.summary&&['new','queued','scanning'].includes(data.status))return '<div class="tool-empty"><div class="spinner"></div><strong>Analyse locale en cours…</strong><p>Les archives et scripts sont inspectés en arrière-plan.</p></div>';
 if(data.status==='error')return '<div class="tool-empty"><strong>'+esc(data.message||'Analyse impossible')+'</strong><button class="btn small" data-action="tool-rescan">Réessayer</button></div>';
 if(x.tab==='routes')return routeContents(data,x);
 if(x.tab==='gallery')return galleryContents(data,x);
 if(x.tab==='audio')return audioContents(data,x);
 return analysisSummary(data.summary);
}
function renderExplorer(data,play=false,keepScroll=false){
 const x=explorer;if(!x)return;
 const m=getMod(x.id),pos=keepScroll?(dialog.scrollTop||0):0;
 const oldAudio=$('#local-audio'),previousAudio=oldAudio&&oldAudio.getAttribute?{src:oldAudio.getAttribute('src'),time:oldAudio.currentTime,paused:oldAudio.paused,volume:oldAudio.volume}:null;
 if(oldAudio?.pause)oldAudio.pause();
 x.data=data;dialog.classList.add('explorer-dialog');
 showDlg('<div class="dialog-inner"><div class="dialog-header"><div><h2>'+esc(m?.title||'Explorateur du mod')+'</h2><p>Fichiers locaux · aucune modification du jeu</p></div><button class="dialog-x" data-action="close-dialog" aria-label="Fermer">×</button></div><div class="tool-tabs">'+Object.entries(toolTabs).map(([k,n])=>'<button class="filter '+(x.tab===k?'active':'')+'" data-action="tool-tab" data-tab="'+k+'">'+n+'</button>').join('')+'<button class="btn small tool-rescan" data-action="tool-rescan" '+(['queued','scanning'].includes(data.status)?'disabled':'')+'>↻ Réanalyser</button></div><div id="explorer-body">'+explorerBody(data,x)+'</div></div>');
 dialog.scrollTop=pos;
 const audio=$('#local-audio');
 if(audio&&x.tab==='audio'&&x.track!=null&&x.track>=0){
  audio.addEventListener('ended',()=>{if(explorer===x&&x.track+1<(data.items||[]).length){x.track++;x.page=Math.floor(x.track/30);renderExplorer(data,true);}});
  audio.addEventListener('error',()=>{const el=$('#audio-error');if(el)el.textContent='DokiShelf ne peut pas lire ce format ou ce fichier.';});
  if(previousAudio&&audio.getAttribute('src')===previousAudio.src&&!play){audio.volume=previousAudio.volume;audio.addEventListener('loadedmetadata',()=>{try{audio.currentTime=previousAudio.time||0;}catch{}},{once:true});if(!previousAudio.paused)audio.play().catch(()=>{});}
  else if(play&&audio.play)audio.play().catch(()=>{});
 }
}
async function loadExplorer(keepScroll=false){
 const x=explorer;if(!x)return;
 clearTimeout(explorerTimer);const seq=++explorerSeq,tab=x.tab;
 const data=await request('/api/mod-tools',{id:x.id,kind:tab==='community'?'summary':tab});
 if(explorer!==x||seq!==explorerSeq)return;
 renderExplorer(data,false,keepScroll);
 if(tab!=='community'&&['queued','scanning','new'].includes(data.status))explorerTimer=setTimeout(()=>{if(explorer===x&&dialog.open)loadExplorer(true).catch(e=>toast(e.message,true));},1500);
}
async function openExplorer(id){
 explorer={id,tab:'summary',page:0,track:-1,image:null,galleryReveal:false,audioNames:false};
 renderExplorer({status:'new'});await loadExplorer();
}
function stopExplorer(){
 clearTimeout(explorerTimer);explorerSeq++;explorer=null;dialog.classList.remove('explorer-dialog');
 const audio=$('#local-audio');if(audio&&audio.pause)audio.pause();
}

let introPlayed=false;
function effectiveTheme(){return 'default'}
function applyAppearance(cfg){
 const root=document.documentElement;
 if(root){root.dataset.theme=effectiveTheme(cfg);applyLook31(cfg);root.dataset.animations=cfg?.animations===false?'off':'on';}
 if(!introPlayed&&root){
   introPlayed=true;
   const brand=$('.clean-brand'),stroke=brand?.querySelector('.ink456 path'),logo=brand?.querySelector('img');
   brand?.classList.add('ready458');
   if(logo&&stroke&&cfg?.animations!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     logo.animate([
       {transform:'scale(.88) rotate(-8deg)'},
       {transform:'scale(1.035) rotate(2deg)',offset:.65},
       {transform:'none'}
     ],{duration:370,easing:'ease-out'});
     stroke.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{delay:145,duration:390,easing:'cubic-bezier(.4,0,.2,1)',fill:'backwards'})
   }
 }
}
function appearanceSection(){
 const cfg=state.appearance||{};
 return '<section class="settings-card wide appearance-card"><h2>Apparence</h2><div class="appearance-toggles"><label class="feature-row"><span><strong>Animations du launcher</strong><small>Signature, transitions et apparition des cartes.</small></span><input id="appearance-animations" type="checkbox" class="switch" '+(cfg.animations!==false?'checked':'')+'></label></div></section>';
}
async function changeAppearance(fields){
 try{
  const r=await request('/api/appearance',fields);revision31++;state.appearance=r.appearance;applyAppearance(state.appearance)
 }catch(e){const input=$('#appearance-animations');if(input)input.checked=state.appearance?.animations!==false;throw e}
}
function communityBadge(c){
 return c?'<span class="community-chip" title="'+esc('Backloggd · '+c.votes+' notes · '+(c.origin==='live'?'Page actualisée':'Relevé enregistré'))+'">★ '+Number(c.score).toLocaleString('fr-FR',{maximumFractionDigits:2})+'/10 <small>Communauté · '+c.votes+'</small></span>':'';
}
function communityPanel(m){
 const c=m?.community,have=m?.rating!=null,delta=c&&have?Number(m.rating)-Number(c.score):null;
 const label=c?.origin==='live'?'Dernière lecture de la page':'Relevé enregistré (non actualisé en direct)';
 return '<section class="community-panel"><div class="section-top"><div><h3>Notes de la communauté</h3><p>Comparaison avec les votes publics sur Backloggd.</p></div>'+(c?'<span class="version-tag">'+esc(c.source)+'</span>':'')+'</div><div class="compare-grid"><div><span>Ta note</span><strong>'+(have?Number(m.rating).toFixed(1)+'/10':'—')+'</strong></div><div><span>Moyenne Backloggd</span><strong>'+(c?Number(c.score).toFixed(1)+'/10':'—')+'</strong><small>'+(c?esc(c.stars+'/5 · '+c.votes+' évaluations'):'Aucune donnée vérifiée')+'</small></div><div><span>Écart</span><strong class="'+(delta>0?'plus-score':delta<0?'minus-score':'')+'">'+(delta===null?'—':(delta>0?'+':'')+delta.toFixed(1))+'</strong><small>'+(delta===null?'Notes comparables requises':delta>0?'Tu aimes davantage':delta<0?'La communauté aime davantage':'Même note')+'</small></div></div>'+(c?'<p class="helper-text">'+esc(label+' : '+c.observed)+'. '+(c.low_sample?'Petit échantillon : interprète cette moyenne avec prudence. ':'')+'<a href="'+safeLink(c.url)+'" target="_blank" rel="noopener noreferrer">Voir la fiche source ↗</a></p>':'<p class="helper-text">Ce mod ne possède pas encore de note vérifiée dans DokiShelf. Les absences de données ne sont pas remplacées par une estimation.</p>')+'<div class="community-form"><label class="field-label" for="community-url">Fiche Backloggd exacte du mod</label><div class="input-line"><input id="community-url" type="url" value="'+esc(c?.url||'')+'" placeholder="https://backloggd.com/games/…"><button class="btn primary" data-action="community-fetch">'+(c?'Actualiser':'Récupérer la note')+'</button></div><p class="helper-text">Le titre, la moyenne et le nombre de votes doivent être identifiables. <a href="https://backloggd.com/" target="_blank" rel="noopener noreferrer">Rechercher sur Backloggd ↗</a> (les avis peuvent contenir des spoilers).</p></div></section>';
}

function launchIcon455(m){
 const shape=m.uninstalled?'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>':m.running?'<path d="M3 5a2 2 0 0 1 3-1.6l10.5 7a2 2 0 0 1 0 3.2L6 20.6A2 2 0 0 1 3 19Z"/><rect x="19" y="4" width="2.5" height="16" rx="1.25"/>':'<path d="M6 5.3C6 3.48 7.94 2.45 9.5 3.4l10.8 6.7a2.24 2.24 0 0 1 0 3.8L9.5 20.6C7.94 21.55 6 20.52 6 18.7Z"/>';
 return '<svg class="launch455" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'+shape+'</svg>'
}
function playButton(m){
 const label=m.uninstalled?tr('Réinstaller','Reinstall'):m.running?(native314()?tr('Reprendre','Resume'):tr('En jeu','Playing')):tr('Jouer','Play');
 return `<button class="play-btn" data-action="launch" data-id="${esc(m.id)}" title="${esc(label+' · '+m.title)}" ${m.running&&!native314()?'disabled':''}>${launchIcon455(m)}<span>${label}</span></button>`
}
function card(m){
 const estimate=estimateLabel(m.estimate||m.analysis?.summary?.duration);
 const value=m.play_seconds?formatTime(m.play_seconds):estimate;
 const label=m.uninstalled?tr('Réinstaller','Reinstall'):m.running?tr('Reprendre','Resume'):tr('Jouer','Play');
 return `<article class="mod-card leaf34 ${m.uninstalled?'gone454':''}">${m.uninstalled?'<span class="offline454">'+tr('Désinstallé','Uninstalled')+'</span>':''}${toggle3(m,'fav')}<button class="card-open" data-action="edit" data-id="${esc(m.id)}" title="${esc(m.title)}">${art(m)}<div class="card-caption"><strong>${esc(m.title)}</strong>${librarySort==='language'?languageBadge4513(m):''}</div></button>
 <div class="mod-info"><div class="card-meta">${statusTag(m)}${tierTag(m)}${m.rating!=null?'<span class="card-score">'+esc(m.rating)+'/10</span>':''}<small>${esc(value||'')}</small></div>
 <div class="card-controls"><button class="play-btn" data-action="launch" data-id="${esc(m.id)}" aria-label="${esc(label+' · '+m.title)}" title="${label}" ${m.running&&!native314()?'disabled':''}>${launchIcon455(m)}<span>${label}</span></button>
 <button type="button" class="more457" aria-haspopup="menu" aria-label="${esc(tr('Options de ','Options for ')+m.title)}"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.7"/><circle cx="10" cy="10" r="1.7"/><circle cx="16" cy="10" r="1.7"/></svg></button></div></div>
 </article>`

}
const libraryStatuses=['Tous','À faire','En cours','Terminé'];
const statusLabel=s=>s==='Tous'?'Tous les statuts':s==='Terminé'?'Terminés':s;
function renderSidebar(){
 renderResume316();
 const profile=$('#sidebar-profile'),running=$('#running-summary'),p=state.profile||{},games=state.mods.filter(m=>m.running);
 if(running){running.hidden=!games.length;running.innerHTML=games.length?'<div class="running-heading"><i></i> En jeu</div>'+games.map(m=>'<button type="button" class="running-game" style="width:100%;border:0;color:inherit;text-align:left;background:transparent" '+(native314()?'data-action="launch" data-id="'+esc(m.id)+'"':'disabled')+'>'+art(m,'mini-art')+'<strong title="'+esc(m.title)+'">'+esc(m.title)+'</strong></button>').join(''):'';}
 if(profile){
   const nick=prefs31().memIdentity?.nick||state.vault_profile?.name||tr('Mon profil','My profile');
   profile.innerHTML='<span class="profile-avatar">'+esc(initials(nick).slice(0,2))+'</span><span class="profile-text"><strong>'+esc(nick)+'</strong><small>'+tr('Mon profil','My profile')+'</small></span>'
 }
}
function libraryItems(){
 const items=state.mods.filter(m=>(filter==='Tous'||m.status===filter)&&libraryMatch31(m));
 if(librarySort==='title')items.sort((a,b)=>a.title.localeCompare(b.title,'fr',{sensitivity:'base'}));
 else if(librarySort==='added')items.sort((a,b)=>(b.added||0)-(a.added||0));
 else if(librarySort==='time')items.sort((a,b)=>(b.play_seconds||0)-(a.play_seconds||0));
 else if(librarySort==='rating')items.sort((a,b)=>(b.rating??-1)-(a.rating??-1));
 const ordered=order31(items);
 if(librarySort==='language')return sortLanguages4513(ordered);
 return librarySort==='recent'?ordered.sort((a,b)=>(b.last_session319||0)-(a.last_session319||0)):ordered;
}
function statusTag(m){return '<span class="tag '+(m.running||m.status==='En cours'?'running':m.status==='Terminé'?'done':'')+'">'+esc(m.running?'En jeu':m.status||'À faire')+'</span>';}
function tierTag(m){const t=state.tiers.find(t=>t.id===m.tier);return t?'<span class="tag tier-tag" style="background:'+color(t.color)+'">'+esc(t.name)+'</span>':'';}
function libraryRow(m){
 const ends=(m.metadata?.endings_total||m.metadata?.endings_source||m.personal?.endings_seen?.length)?'Fins '+(m.personal?.endings_seen?.length||0)+' / '+(m.metadata?.endings_total||'?'):'';
 return '<article class="library-row"><button class="row-identity" data-action="edit" data-id="'+esc(m.id)+'" title="Ouvrir la fiche de '+esc(m.title)+'">'+art(m,'row-art')+'<span class="row-name"><strong>'+esc(m.title)+'</strong><span><span class="row-engine">'+(librarySort==='language'?languageBadge4513(m):esc(m.uninstalled?tr('Désinstallé','Uninstalled'):m.archived?'Archivé':!m.ready?'DDLC requis':m.mode==='standalone'&&!m.needs_base?'Autonome':'DDLC prêt'))+'</span>'+toolCardStatus(m)+(ends?'<span class="row-ending">'+esc(ends)+'</span>':'')+'</span></span><span class="row-chevron">›</span></button><div class="row-status">'+statusTag(m)+tierTag(m)+'</div><div class="row-time">'+esc(formatTime(m.play_seconds||0))+'</div><div class="row-rating">'+(m.rating!=null?'<strong>'+esc(m.rating)+'</strong><small>/10</small>':'<span>—</span>')+'</div><div class="row-actions">'+toggle3(m,'fav')+playButton(m)+'</div></article>';
}
function paintLibrary(){
 const items=libraryItems();
 $('#mod-results').innerHTML=libraryResults(items,state.mods.length);
 const count=$('#results-count');if(count)count.textContent=items.length+' mod'+(items.length!==1?'s':'')+(items.length!==state.mods.length?' / '+state.mods.length:'');
 renderSidebar();
}
function library(){
 const done=state.mods.filter(m=>m.status==='Terminé').length, progress=state.mods.filter(m=>m.status==='En cours').length;
 const duration=state.statistics?.hours??state.mods.reduce((a,m)=>a+(m.play_seconds||0),0),total=state.mods.length;
 const items=libraryItems(),insights=remainingPanel()+recommendationPanel();
 content.innerHTML='<div class="library-summary">'+[['Total',total],['En cours',progress],['Terminés',done],['Temps de jeu',formatTime(duration)]].map(([label,n])=>'<div><span>'+label+'</span><strong>'+esc(n)+'</strong></div>').join('')+'</div>'+
 (state.mods.some(m=>!m.ready&&!m.uninstalled)?'<div class="hint-base"><div><strong>DDLC de base requis</strong><span>Certains mods nécessitent une copie originale.</span></div><button class="btn small" data-action="go-settings" data-tab="games">Configurer</button></div>':'')+
 '<div class="library-toolbar clean-library-toolbar"><label class="search-box"><span>⌕</span><input id="search" type="search" placeholder="Rechercher un mod…" value="'+esc(search)+'" autocomplete="off"></label><select id="library-filter" aria-label="Filtrer par statut">'+libraryStatuses.map(s=>'<option value="'+esc(s)+'" '+(filter===s?'selected':'')+'>'+statusLabel(s)+'</option>').join('')+'</select><select id="library-sort" aria-label="Trier la collection">'+[['default','Ordre initial'],['title','Nom (A–Z)'],['language',tr('Langue A–Z','Language A–Z')],['recent',tr('Dernier lancement','Last played')],['added','Derniers imports'],['time','Temps de jeu'],['rating','Meilleures notes']].map(([key,label])=>'<option value="'+key+'" '+(librarySort===key?'selected':'')+'>'+label+'</option>').join('')+'</select><div class="layout-switch"><button class="'+(libraryLayout==='list'?'active':'')+'" data-action="layout" data-layout="list" aria-label="Vue en liste" title="Vue en liste" aria-pressed="'+(libraryLayout==='list')+'">☰</button><button class="'+(libraryLayout==='grid'?'active':'')+'" data-action="layout" data-layout="grid" aria-label="Vue en grille" title="Vue en grille" aria-pressed="'+(libraryLayout==='grid')+'">▦</button></div><button class="btn manage-button" data-action="go-settings" data-tab="maintenance" title="Gérer les logos, métadonnées et scripts">⋯ <span>Gérer</span></button></div>'+
 tools31()+'<div class="library-result-heading"><span id="results-count">'+items.length+' mod'+(items.length!==1?'s':'')+(items.length!==total?' / '+total:'')+'</span><span class="subtle-text">Clique sur un mod pour ouvrir sa fiche.</span></div><div id="mod-results">'+libraryResults(items,total)+'</div>'+
 (insights?'<details id="library-insights" class="library-insights" '+(insightsOpen?'open':'')+'><summary>Durée restante et recommandations</summary>'+insights+'</details>':'');
 window.library45?.mount();
 content.insertAdjacentHTML('afterbegin',libraryTabs452('library'));
}
function libraryResults(items,total){
 if(!total)return '<div class="empty"><div class="empty-inner"><div class="upload-mark">⇧</div><h2>Ta collection commence ici</h2><p>Dépose tes archives ZIP ou RAR ici ou utilise « Importer ZIP / RAR » en haut de la fenêtre.</p></div></div>';
 if(!items.length)return '<div class="empty no-results"><div class="empty-inner"><h2>Aucun résultat</h2><p>Aucun mod ne correspond à ta recherche.</p><button class="btn" data-action="clear-search">Effacer les filtres</button></div></div>';
 if(['books','posters'].includes(libraryLayout)||batch31)return covers31(items);
 if(libraryLayout==='grid')return '<div class="mod-grid">'+items.map(card).join('')+'</div>';
 return '<div class="library-table"><div class="library-table-head"><span>Mod</span><span>Statut</span><span class="row-time">Joué</span><span class="row-rating">Note</span><span></span></div>'+items.map(libraryRow).join('')+'</div>';
}
function tier(){window.rank463.paint()}
function maintenanceSection(){

 return '<section class="settings-card"><h2>Entretien de la collection</h2><div class="maintenance-list">'+[['rescan-logos','Rechercher les logos','Relance la détection pour tous les mods. Les logos manuels sont conservés.','↻'],['enrich','Actualiser les métadonnées','Complète les fiches avec les informations connues.','↻'],['analyze-all','Analyser les scripts','Actualise les durées, choix, routes et médias détectés.','▤']].map(([a,label,desc,icon])=>'<div class="maintenance-row"><div><strong>'+label+'</strong><small>'+desc+'</small></div><button class="btn small" data-action="'+a+'">'+icon+' Lancer</button></div>').join('')+'</div></section>';

}

function settings(){
 const games='<div class="settings-grid"><section class="settings-card"><h2>DDLC de base</h2><p>Les mods complets démarrent directement. Les autres, même avec leur propre moteur Ren’Py, utilisent les fichiers originaux de DDLC manquants, sans modifier Steam.</p><div class="base-status"><span class="dot '+(state.base_ready?'good':'')+'"></span>'+(state.base_ready?'DDLC de base configuré':'DDLC de base non configuré')+'</div><button class="btn primary" data-action="base-zip">⇧ Importer le ZIP original</button><p><a href="https://ddlc.moe/" target="_blank" rel="noopener noreferrer">Obtenir DDLC gratuitement</a></p><label class="field-label" for="base-path">Ou dossier DDLC propre sur ton PC</label><div class="input-line"><input id="base-path" type="text" placeholder="C:\\Jeux\\DDLC"><button class="btn" data-action="base-folder">Utiliser</button></div><div class="helper-text">Utilise une installation originale et non modifiée. Le lanceur en crée sa propre copie.</div></section><section class="settings-card"><h2>Stockage</h2><p>La bibliothèque, les ZIP extraits, les logos et les classements sont conservés dans le dossier suivant.</p><div class="path">'+esc(state.data_path)+'</div><button class="btn" data-action="open-folder">Ouvrir le dossier</button> '+window.desk44.button('storage',tr('Gérer les mods','Manage mods'))+'<p>Tu peux sauvegarder ce dossier entier pour transférer ta collection sur un autre PC. Ne déplace pas les mods pendant qu\'ils sont ouverts.</p></section><section class="settings-card wide"><h2>Importation</h2><p>Formats : fichiers ZIP contenant un mod DDLC Windows autonome, un dossier <code>game</code> ou des fichiers Ren\'Py. Si un logo identifiable est inclus dans le ZIP ou une archive RPA prise en charge, il est récupéré automatiquement. Tu peux toujours sélectionner une autre image depuis la fiche du mod.</p><p>Le lanceur ne lance aucune application pendant l\'importation. N\'ouvre que les mods dont tu connais la provenance.</p></section></div>';
 content.innerHTML=tabs('settings',settingsTab,[['appearance','Apparence'],['games','Jeux et stockage'],['integration','Discord et intégrations'],['maintenance','Maintenance et mise à jour']])+
 tabPanel('settings','appearance',settingsTab,(window.design45?.settings()||'')+`<section class="settings-card locale45"><label for="lang">${tr('Langue de l’application','App language')}</label><select id="lang" translate="no"><option lang="en" value="en" ${english()?'selected':''}>English</option><option lang="fr" value="fr" ${english()?'':'selected'}>Français</option></select></section>`+(window.play40?.options()||'')+lookSettings31()+appearanceSection()+preferences3())+
 tabPanel('settings','games',settingsTab,window.desk44.settings()+games)+
 tabPanel('settings','integration',settingsTab,enhancedSettings())+
 tabPanel('settings','maintenance',settingsTab,'<div class="clean-stack">'+updateSection()+maintenanceSection()+cleanupSection()+'</div>');
 window.folio41?.settings();
 window.design45?.presence();
}
const FEATURES_UI={
 crash_reports:['Rapports de plantage','Copie locale des nouveaux journaux d’erreur.'],
 discord:['Discord Rich Presence','Partage le nom du mod et le temps de session sur Discord.']
};
function enhancedSettings(){
 const cfg=state.enhanced||{};
 return '<section class="settings-card wide enhanced-settings"><div class="section-top"><div><h2>Fonctions du lanceur</h2><p>Aucun script ajouté en jeu. Les mods conservent leurs menus et sauvegardes d’origine.</p></div></div><div class="feature-list">'+Object.entries(FEATURES_UI).map(([k,[label,desc]])=>'<label class="feature-row"><span><strong>'+esc(label)+'</strong><small>'+esc(desc)+'</small></span><input type="checkbox" class="switch" data-feature="'+k+'" '+(cfg[k]?'checked':'')+'></label>').join('')+'</div><div class="discord-config"><h3>Discord Rich Presence</h3><p>'+tr('Ouvre Discord sur ton PC et active le partage d’activité. Le nom du mod et le temps de jeu peuvent apparaître sur ton profil.','Open Discord on your PC and enable activity sharing. Your mod and play time can appear on your profile.')+'</p><label class="inline-check"><input type="checkbox" data-rpc-bool="show_library" '+(cfg.rpc?.show_library?'checked':'')+'> '+tr('Afficher aussi la bibliothèque entre les parties','Show library activity between games')+'</label>'+rpcSettings(cfg)+'</div><div class="helper-text">Historique et succès toujours locaux. Les anciens ajouts en jeu sont retirés automatiquement au démarrage du lanceur.</div><div class="settings-action"><button class="btn primary" data-action="save-enhanced">Enregistrer les réglages</button></div></section>';
}
function cleanupSection(){
 const clean=state.cleanup||{};
 return '<section class="settings-card"><h2>Anciens ajouts en jeu</h2><p>'+esc((clean.removed||0)+' ancien(s) fichier(s) DokiShelf retiré(s).'+(clean.pending?' '+clean.pending+' mod(s) en cours : ferme-les puis relance le nettoyage.':''))+'</p>'+ (clean.warnings||[]).map(w=>'<p class="helper-text">'+esc(w)+'</p>').join('')+'<button class="btn" data-action="cleanup-ingame">Vérifier et retirer les anciens scripts</button></section>';
}
function modEnhanced(m){
 const overrides=m.enhanced||{};
 return '<details class="mod-enhanced"><summary>Fonctions du lanceur pour ce mod</summary><p class="helper-text">À appliquer au prochain lancement. Par défaut : réglages globaux.</p><div class="override-tools"><button type="button" class="btn small" data-action="reset-overrides">Réglages globaux</button></div>'+Object.entries(FEATURES_UI).map(([k,[label]])=>'<div class="override-row"><label for="ov-'+k+'">'+esc(label)+'</label><select data-feature-override="'+k+'" id="ov-'+k+'"><option value="default" '+(overrides[k]===undefined?'selected':'')+'>Global ('+(state.enhanced?.[k]?'activé':'désactivé')+')</option><option value="on" '+(overrides[k]===true?'selected':'')+'>Activé</option><option value="off" '+(overrides[k]===false?'selected':'')+'>Désactivé</option></select></div>').join('')+'</details>';
}
let lastReport='';
const dateLabel=stamp=>stamp?new Date(stamp*1000).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'}):'—';
function activity(){
 const stats=state.statistics||{},rows=state.sessions||[],ach=state.achievements_list||[];
 const count=ach.filter(a=>a.unlocked).length;
 const archiveNote=(stats.dialogues||stats.choices||stats.saves)?'<p>Ancien suivi en jeu (archivé) : '+esc((stats.dialogues||0)+' dialogues, '+(stats.choices||0)+' choix, '+(stats.saves||0)+' sauvegardes.')+'</p>':'';
 const rankings=[...state.mods].filter(m=>m.play_seconds>0).sort((a,b)=>b.play_seconds-a.play_seconds).slice(0,5),max=rankings[0]?.play_seconds||1;
 const statuses={starting:'Démarrage',running:'En jeu',finished:'Fermé',crash:'Erreur',interrupted:'Interrompu'};
 const overview='<div class="stats">'+[['Temps de jeu',formatTime(stats.hours||0),'◷'],['Mods terminés',stats.finished||0,'✓'],['Sessions',stats.sessions||0,'▦'],['Succès',count+' / '+ach.length,'★']].map(([label,n,icon])=>'<div class="stat"><div><span class="stat-label">'+label+'</span><strong class="stat-value">'+esc(n)+'</strong></div><div class="stat-icon">'+icon+'</div></div>').join('')+'</div>'+recap3()+'<div class="activity-grid insights-grid">'+distributionPanel()+monthPanel()+'</div>'+'<div class="activity-grid"><section class="settings-card"><h2>Mes sessions</h2><div class="reading-metrics">'+[['Mods joués',state.mods.filter(m=>m.play_seconds>0).length],['Sessions en erreur',stats.crashes||0]].map(([label,n])=>'<div><span>'+label+'</span><strong>'+Number(n).toLocaleString('fr-FR')+'</strong></div>').join('')+'</div>'+archiveNote+'</section>'+
 '<section class="settings-card"><h2>Mes mods les plus joués</h2>'+(rankings.length?rankings.map(m=>'<div class="ranking-line">'+art(m,'mini-art')+'<div class="ranking-info"><strong>'+esc(m.title)+'</strong><div class="progress"><div style="width:'+Math.max(1,m.play_seconds/max*100)+'%"></div></div></div><span>'+esc(formatTime(m.play_seconds))+'</span></div>').join(''):'<p>Aucun temps de jeu enregistré.</p>')+'</section></div>';
 const sessions='<div class="section-top activity-heading"><h2>Historique des sessions</h2><span>'+rows.length+' affichées</span></div><div class="session-list">'+(rows.length?rows.map(r=>'<div class="session-row"><div class="session-title"><strong>'+esc(getMod(r.mod_id)?.title||r.title)+'</strong><small>'+esc(dateLabel(r.started))+'</small></div><div class="session-detail"><span>'+esc(formatTime(r.seconds||0))+'</span>'+((r.dialogues||r.choices||r.saves)?'<small>Ancien suivi : '+esc((r.dialogues||0)+' dialogues · '+(r.choices||0)+' choix')+'</small>':'')+'</div><div class="session-status"><span class="tag '+(r.status==='crash'?'crash-tag':r.status==='running'?'running':r.status==='finished'?'done':'')+'">'+esc(statuses[r.status]||r.status)+'</span><small>'+esc(r.tracking||r.hook_status||'')+'</small>'+(r.discord_status?'<small>Discord : '+esc(r.discord_status)+'</small>':'')+'</div>'+(r.report?'<button class="btn small" data-action="session-report" data-id="'+esc(r.id)+'">Diagnostic</button>':'<span></span>')+'</div>').join(''):'<div class="session-empty">Tes prochaines sessions apparaîtront ici, même si tu fermes le launcher pendant une partie.</div>')+'</div>';
 content.innerHTML='<div class="activity319">'+go31('timeline',ic('activity')+tr('Journal des sessions','Session journal'))+'</div>'+tabs('activity',activityTab,[['overview','Vue d’ensemble'],['tastes','Mes goûts'],['rewards','Succès'],['sessions','Historique']])+
 tabPanel('activity','overview',activityTab,overview)+
 tabPanel('activity','tastes',activityTab,forecastPanel()+tastePanel())+
 tabPanel('activity','rewards',activityTab,rewardsPanel(ach))+
 tabPanel('activity','sessions',activityTab,sessions);
}
async function showReport(id){
 const res=await request('/api/session-report',{id});
 lastReport=Object.entries(res.files).map(([name,value])=>'=== '+name+' ===\n'+value).join('\n\n');
 showDlg('<div class="dialog-inner"><div class="dialog-header"><div><h2>Diagnostic du mod</h2><p>Journal local. Il peut contenir des chemins personnels et des éléments de l’histoire.</p></div><button class="dialog-x" data-action="close-dialog">×</button></div><pre class="diagnostic">'+esc(lastReport)+'</pre><div class="dialog-actions"><button class="btn primary" data-action="download-report">Exporter le rapport</button></div></div>');
}
function render(){
 window.photos452?.dispose();
 $('#crumb').textContent=names[view];$('#import-button').hidden=view!=='library';
 renderSidebar();nav31();
 if(editionView())return;
 if(view==='library')library();else if(view==='tier')tier();else if(view==='activity')activity();else if(view==='studio')studioScreen();else if(view==='discover')discover();else settings();
}
function showDlg(html){
 dialog.setAttribute('aria-label',tr('Détails','Details'));
 dialogBody.innerHTML=html;if(!dialog.open)dialog.showModal();
}
function closeDlg(){downloadDialogSerial++;if(explorer)stopExplorer();if(dialog.open)dialog.close();activeEdit=null;editDirty=false;editingTiers=null;}
function editFields452(id,reveal=false){
  const title=$('#edit-title').value.trim(),r=$('#edit-rating').value;
  if(!title){if(reveal)switchTab('edit','identity');throw Error('Entre un nom de mod.');}
  if(r!==''&&(!Number.isFinite(Number(r))||Number(r)<0||Number(r)>10)){if(reveal)switchTab('edit','general');throw Error('Entre une note entre 0 et 10.');}
  const fields={id,title,status:$('#edit-status').value,tier:$('#edit-tier').value||null,notes:$('#edit-notes').value,rating:r===''?null:Number(r)};
  if($('#edit-exe'))fields.exe=$('#edit-exe').value;
  try{Object.assign(fields,personalPayload());}catch(e){if(reveal)switchTab('edit','metadata');throw e;}try{fields.detail_scores=detailPayload();}catch(e){if(reveal)switchTab('edit','review');throw e;}
  fields.rpc={image:$('#mod-rpc-image').value,link:$('#mod-rpc-link').value};
  fields.enhanced={};document.querySelectorAll('[data-feature-override]').forEach(el=>{if(el.value!=='default')fields.enhanced[el.dataset.featureOverride]=el.value==='on';});
  return fields
}
function editMod(id){
 const m=getMod(id);if(!m)return;
 activeEdit=id;editTab='general';editDirty=false;
 const fold=(key,label,html)=>'<details class="fold45" id="fold45-'+key+'"><summary>'+esc(label)+'</summary><div>'+html+'</div></details>';
 const titleField='<div class="field"><label for="edit-title">Nom du mod</label><input id="edit-title" type="text" maxlength="150" value="'+esc(m.title)+'"></div>';
 const {info,endings,journal}=personalFields(m);
 const general='<div class="overview45"><strong id="edit-play-time">'+esc(formatTime(m.play_seconds||0))+'</strong><span>'+tr('de jeu','played')+'</span><div class="spacer"></div>'+toggle3(m,'fav',true)+toggle3(m,'wish',true)+'</div>'+
 '<div class="form-row"><div class="field"><label for="edit-status">Progression</label><select id="edit-status">'+['À faire','En cours','Terminé'].map(s=>'<option '+(s===m.status?'selected':'')+'>'+s+'</option>').join('')+'</select></div><div class="field"><label for="edit-tier">'+tr('Rang','Rank')+'</label><select id="edit-tier"><option value="">À classer</option>'+state.tiers.map(t=>'<option value="'+esc(t.id)+'" '+(m.tier===t.id?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select></div><div class="field"><label for="edit-rating">'+tr('Note sur 10','Rating out of 10')+'</label><input id="edit-rating" type="number" min="0" max="10" step=".1" value="'+esc(m.rating??'')+'" placeholder="—"></div></div><div class="field"><label for="edit-notes">Ton avis</label><textarea id="edit-notes" maxlength="20000" placeholder="Tes impressions, points forts, fin…">'+esc(m.notes)+'</textarea></div>';
 const reading=fold('endings',tr('Suivre les fins','Track endings')+(m.personal?.endings_seen?.length?' · '+m.personal.endings_seen.length:''),endings)+
 fold('review',tr('Noter par critère','Rate by category'),detailRatings(m)+predictionRecord(m))+
 fold('journal',tr('Date de fin et souvenirs','Completion date and memories'),journal);
  const artwork='<section class="personal-section"><h3>Logo local</h3><div class="cover-edit-row"><div class="cover-edit-preview" id="cover-preview">'+(modArtURL(m)?'<img data-mod-art src="'+modArtURL(m)+'" alt="Logo du mod">':bookArtwork())+'</div><div><div class="logo-edit-buttons"><button class="btn small" data-action="change-cover">Importer une image</button><button class="btn small" data-action="logo-choices">Rechercher dans le mod</button>'+(catalogArtURL(m.catalog_image)?'<button class="btn small" data-action="catalog-logo">Utiliser le logo du tableau</button>':'')+'</div></div></div><div id="logo-choices" hidden></div></section>';
 const exe=
 (m.mode==='standalone'&&(m.exes||[]).length>1?'<div class="field"><label for="edit-exe">Exécutable</label><select id="edit-exe">'+m.exes.map(x=>'<option '+(x===m.exe?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div>':'')+
 modEnhanced(m);
 const files='<section class="personal-section"><div class="section-top"><div><h3>Fichiers locaux</h3><p class="helper-text">'+esc(m.source)+'</p></div><button class="btn small" data-action="mod-folder" data-id="'+id+'">Ouvrir le dossier</button></div>'+(m.uninstalled?'':'<button class="btn small" data-action="uninstall454" data-id="'+id+'">'+tr('Désinstaller','Uninstall')+'</button>')+' <button class="btn danger small" data-action="delete-mod" data-id="'+id+'">'+tr('Supprimer de la bibliothèque','Remove from library')+'</button></section>';
 const advanced='<div class="actions45">'+localActions31(m)+(window.play40?.actions(m)||'')+'<button class="btn" data-action="mod-tools" data-id="'+id+'">'+tr('Analyser le mod','Analyze mod')+'</button></div>'+
 fold('identity',tr('Nom et illustration','Name and artwork'),titleField+artwork+(m.banner?'<img class="studio-banner" src="/banner/'+m.id+'?v='+encodeURIComponent(m.banner_rev)+'" alt="">':''))+
 fold('metadata',tr('Auteur, durée et informations du mod','Author, length and mod information'),info+communityBadge(m.community)+toolCardStatus(m)+(window.folio41?.local(m)||''))+
 fold('system',tr('Lancement et Discord','Launch and Discord'),exe+modRpcFields(m))+
 fold('files',tr('Fichiers et suppression','Files and removal'),files);
 showDlg('<div class="dialog-inner mod-edit sheet45"><div class="dialog-header clean-edit-header"><div class="edit-identity">'+art(m,'edit-art')+'<div><h2>'+esc(m.title)+'</h2><div class="edit-status">'+statusTag(m)+tierTag(m)+'</div></div></div><button class="dialog-x" data-action="close-dialog" aria-label="Fermer">×</button></div>'+
 tabs('edit',editTab,[['general',tr('Ma partie','My playthrough')],['advanced',tr('Gérer le mod','Manage mod')]])+
 '<div id="mod-edit-body" class="mod-edit-body">'+tabPanel('edit','general',editTab,general+reading)+tabPanel('edit','advanced',editTab,advanced)+'</div>'+
 '<div class="dialog-actions clean-edit-footer"><button class="btn" data-action="save-edit" data-id="'+id+'">Enregistrer</button><div class="spacer"></div><button class="btn primary" data-action="play45" data-id="'+id+'">'+(m.running?tr('Reprendre','Resume'):m.uninstalled?tr('Réinstaller','Reinstall'):m.ready?tr('Jouer','Play'):tr('Configurer DDLC','Set up DDLC'))+'</button></div></div>');
 const tools=$('.actions45');
 const group=(label,selector)=>{
   const nodes=tools.querySelectorAll(selector);if(!nodes.length)return;
   const box=document.createElement('details'),h=document.createElement('summary'),section=document.createElement('section');
   box.className='fold45';h.textContent=label;section.append(...nodes);box.append(h,section);tools.append(box)
 };
 group(tr('Sauvegarde, carnet et parcours','Save, notebook and routes'), '[data-p40=last],[data-p40=panel],[data-cmd=notebook],[data-cmd=routes],.percent40');
 group(tr('Classement et raccourcis','Organize and create shortcuts'),'[data-cmd=pin],[data-read43=hide],[data-cmd=frame],[data-p40=shortcut],[data-cmd=linked],.tools34 button:not([data-cmd]):not([data-read43])');
 group(tr('Analyse et dépannage','Analysis and troubleshooting'),'.tools34 button,.actions45 > button');
 tools.querySelector('.tools34')?.remove();
 const folder=tools.querySelector('[data-s40=assign]');if(folder)folder.textContent=tr('Choisir un dossier','Choose a folder');
 const names={routes:tr('Parcours du jeu','Story routes'),frame:tr('Recadrer l’image','Crop artwork'),manage:tr('Entretien de la bibliothèque','Library maintenance')};
 for(const b of tools.querySelectorAll('[data-cmd]'))if(names[b.dataset.cmd])b.textContent=names[b.dataset.cmd];
 if(window.design45?.enabled())window.detail45?.open(m);
 window.auto452?.start(id);
}
function editTierList(){editingTiers=state.tiers.map(t=>({...t}));renderTierEditor();}
function renderTierEditor(){
 showDlg('<div class="dialog-inner"><div class="dialog-header"><div><h2>Modifier les tiers</h2><p>Renomme, réordonne ou personnalise les couleurs.</p></div><button class="dialog-x" data-action="close-dialog">×</button></div>'+
 editingTiers.map((t,i)=>'<div class="tier-edit-item"><input type="color" aria-label="Couleur du tier" data-tier-color="'+i+'" value="'+color(t.color)+'"><input type="text" maxlength="18" aria-label="Nom du tier" data-tier-name="'+i+'" value="'+esc(t.name)+'"><button class="icon-btn" data-action="tier-up" data-index="'+i+'" '+(i===0?'disabled':'')+' title="Monter">↑</button><button class="icon-btn" data-action="tier-down" data-index="'+i+'" '+(i===editingTiers.length-1?'disabled':'')+' title="Descendre">↓</button><button class="icon-btn" data-action="tier-remove" data-index="'+i+'" '+(editingTiers.length===1?'disabled':'')+' title="Supprimer">×</button></div>').join('')+
 '<div class="dialog-actions"><button class="btn" data-action="tier-add" '+(editingTiers.length>=15?'disabled':'')+'>+ Ajouter</button><div class="spacer"></div><button class="btn" data-action="close-dialog">Annuler</button><button class="btn primary" data-action="tier-save">Enregistrer</button></div></div>');
}
function busyShow(title,message,indeterminate=true){
 busy=true;$('#busy-title').textContent=title;$('#busy-text').textContent=message;$('#busy-overlay').hidden=false;
 $('#progress-value').className=indeterminate?'indeterminate':'';$('#progress-value').style.width=indeterminate?'':'0%';
}
function busyHide(){busy=false;$('#busy-overlay').hidden=true;}
async function upload(path,file,onProgress){
 await request('/api/downloads');
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open('POST',path);xhr.setRequestHeader('X-Doki-Token',sessionToken);xhr.setRequestHeader('Content-Type','application/octet-stream');
  xhr.upload.addEventListener('progress',e=>{if(e.lengthComputable&&onProgress)onProgress(e.loaded/e.total);});
  xhr.upload.addEventListener('load',()=>{if(onProgress)onProgress(1);});
  xhr.onload=()=>{try{const result=JSON.parse(xhr.responseText);if(xhr.status>=200&&xhr.status<300)resolve(result);else reject(Error(result.error||'Erreur de transfert.'));}catch{reject(Error('Réponse illisible.'));}};
  xhr.onerror=()=>reject(Error('Transfert interrompu.'));xhr.send(file);
 });
}
async function importFiles(files,base=false,catalogId="",reinstallId=''){
 if(busy)return;
 const valid=[...files].filter(f=>base?/\.zip$/i.test(f.name):/\.(zip|rar)$/i.test(f.name));
 if(!valid.length){toast(base?'Sélectionne un fichier ZIP.':'Sélectionne une archive ZIP ou RAR.',true);return;}
 let count=0;const failures=[];
 for(let i=0;i<valid.length;i++){
  const file=valid[i];busyShow(base?'Configuration de DDLC…':'Importation '+(i+1)+'/'+valid.length,file.name,false);
  try{
   await upload(base?'/api/base-zip':'/api/import?name='+encodeURIComponent(file.name)+(catalogId?'&catalog_id='+encodeURIComponent(catalogId):'')+(reinstallId?'&reinstall_id='+encodeURIComponent(reinstallId):''),file,p=>{
    const bar=$('#progress-value'); if(p<1){bar.className='';bar.style.width=Math.round(p*100)+'%';$('#busy-text').textContent=file.name+' · '+Math.round(p*100)+' %';}
    else{bar.className='indeterminate';bar.style.width='';$('#busy-text').textContent='Extraction et détection du logo…';}
   });count++;
  }catch(e){failures.push(file.name+' : '+e.message);}
 }
 busyHide();await refresh(true);if(!base)navigate('library');
 if(failures.length)toast((count?count+' importé(s). ':'')+failures.join(' · '),true);
 else if(base)toast('DDLC de base prêt.');
}
const native314=()=>window.dokiNative314===true;
window.dokiResume='';
window.dokiLaunching316=0;
let endedPid316=0;
Object.defineProperty(window,'dokiEnded316',{configurable:true,set(pid){endedPid316=Number(pid);renderResume316()}});
const dock316=document.createElement('div');
dock316.id='resume316';
dock316.hidden=true;
document.body.append(dock316);
function renderResume316(){
 const games=native314()?state.mods.filter(m=>m.running&&m.game_pid&&m.game_pid!==endedPid316):[];
 const key=JSON.stringify([english(),games.map(m=>[m.id,m.title,m.cover,m.game_pid,!!window.dokiNative42])]);
 if(dock316.dataset.key===key)return;
 dock316.dataset.key=key;
 dock316.hidden=!games.length;
 document.body.classList.toggle('has-game316',!!games.length);
 const quit=tr('Quitter le jeu','Quit game');
 dock316.innerHTML=games.map(m=>`<div class="session316">
  <button type="button" data-resume316="${esc(m.id)}" title="${esc(m.title)}">${art(m,'cover316')}<span><small>${esc(m.title)}</small><b>${tr('Reprendre','Resume')}</b></span><svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L19 12 8 19Z" fill="currentColor"/></svg></button>
  ${window.stage42?.dock(m)||''}<button type="button" data-close316="${esc(m.id)}" title="${quit}" aria-label="${quit} · ${esc(m.title)}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 2v10M6 5a9 9 0 1 0 12 0"/></svg></button>
 </div>`).join('');
 window.desk44?.hang();
}
function resume316(id,quit=false){
 window.stage42?.returning(id);
 window.dokiResume=quit?'':id;
 window.dokiClose316=quit?id:'';
 fetch('/api/version?resume316=1',{cache:'no-store'}).catch(()=>{});
}
dock316.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(!b)return;
 e.stopPropagation();
 if(b.dataset.mini42){window.stage42.toggle(b.dataset.mini42);return}
 const quit=b.dataset.close316;
 if(!quit)return resume316(b.dataset.resume316);
 const m=getMod(quit);
 if(m?.running&&m.game_pid&&m.game_pid!==endedPid316)window.stage42.quit(m);
});
new MutationObserver(()=>{(dialog.open?dialog:document.body).append(dock316)}).observe(dialog,{attributes:true,attributeFilter:['open']});
let polling314=false;
async function syncPanel314(){
 if(polling314||!native314()||!state.mods.some(m=>m.running))return;
 polling314=true;
 try{
  const data=await request('/api/game-panel');
  let ended=false;
  for(const m of state.mods){
   if(data[m.id])Object.assign(m,data[m.id],{running:true});
   else if(m.running)ended=true;
  }
  renderResume316();window.play40?.game();
  if(ended)await refresh(false);
 }catch{}finally{polling314=false}
}

function removePrompt454(m,remove){
 const title=remove?tr('Supprimer de la bibliothèque','Remove from library'):tr('Désinstaller','Uninstall');
 const what=remove?tr('La fiche et les classements seront placés dans la corbeille de DokiShelf.','The entry and rankings will move to DokiShelf’s trash.'):tr('Ta fiche, tes notes et tes classements resteront dans la bibliothèque.','Your entry, notes and rankings will stay in the library.');
 const files=m.uninstalled?'':tr('Les fichiers du jeu et les modifications locales seront effacés. Il faudra le télécharger ou l’importer à nouveau.','Game files and local edits will be deleted. You’ll need to download or import the game again.');
 const dlg=document.createElement('dialog');dlg.className='confirm454';dlg.setAttribute('aria-labelledby','title454');
 dlg.innerHTML=`<h2 id="title454">${title}${tr(' ?','?')}</h2><strong translate="no">${esc(m.title)}</strong><p>${files} ${what}</p><p>${tr('Les sauvegardes Ren’Py et les captures sont conservées.','Ren’Py saves and screenshots are kept.')}</p><form method="dialog"><button class="btn" autofocus value="cancel">${tr('Annuler','Cancel')}</button><button class="btn danger" value="yes">${title}</button></form>`;
 document.body.append(dlg);
 return new Promise(resolve=>{
   dlg.addEventListener('keydown',e=>e.stopPropagation());
   dlg.addEventListener('close',()=>{dlg.remove();resolve(dlg.returnValue==='yes')},{once:true});
   dlg.showModal()
 })
}
function reinstall454(m){
 const key=m.reinstall_id,source=key&&state.catalog.find(n=>n.id===key);
 const unique=source&&state.mods.filter(n=>n.uninstalled&&n.reinstall_id===key).length===1;
 const pick=document.createElement('input');pick.type='file';pick.accept='.zip,.rar';
 pick.onchange=()=>{if(pick.files.length){closeDlg();importFiles(pick.files,false,'',m.id).catch(e=>{busyHide();toast(e.message,true)})}};
 pop3(m.title,`<p>${tr('Réinstaller sur cette fiche en conservant ta progression et ta tier list.','Reinstall on this entry and keep your progress and tier list.')}</p>
 <div class="dialog-actions"><button class="btn" id="local454">${tr('Importer un ZIP ou RAR','Import ZIP or RAR')}</button>
 ${unique?`<button class="btn primary" data-action="catalog-download" data-id="${esc(key)}">${tr('Télécharger','Download')}</button>`:''}</div>`);
 $('#local454').onclick=()=>pick.click()
}


async function launch(id,last=false){
 if(window.queue35?.pendingRemoval(id))return toast(tr('Désinstallation en cours','Uninstall in progress'));
 const m=getMod(id);if(!m)return;
 if(m.uninstalled)return reinstall454(m);
 if(m.running&&native314()){resume316(id);return}
 if(!m.ready){if(dialog.open)closeDlg();settingsTab='games';navigate('settings');toast('Configure une copie propre de DDLC avant de lancer ce mod.');return;}
 if(dialog.open)closeDlg();busyShow(tr('Ouverture…','Opening…'),m.title);
 const embed=native314();
 if(embed){window.desk44.start(id);window.stage42?.opening(m,last);endedPid316=0;window.dokiLaunching316=Date.now()+15000}
 try{
  await request('/api/launch',{id,embed,last});
  if(embed){
   revision31++;
   const game=getMod(id);
   if(game){
    Object.assign(game,{running:true,game_embed:true,game_pid:0,game_return:''});window.dokiLaunchId42=id;
    if(game.status==='À faire')game.status='En cours';
    syncPanel314();window.stage42?.waiting(id);
    renderSidebar();
   }
  }else{await refresh(true);toast(m.title+' est lancé.')}
 }catch(err){window.stage42?.clearLaunch();window.dokiLaunching316=0;throw err}finally{busyHide();}
}
async function move(id,tier,before=null){
 await window.rank463.place(tier,id,before);
}
function downloadBlob(blob,name){
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}
async function exportTier(){
 let blankBook;
 const labelWidth=104,cardWidth=152,cardHeight=114,gap=8,pad=12,header=94;
 const title463=$('#rk-title')?.value.trim()||tr('Ma tier list DDLC','My DDLC tier list');
 const rows=state.tiers.map(t=>({...t,mods:state.mods.filter(m=>m.tier===t.id)})).filter(t=>t.mods.length||$('#rk-empty')?.checked);
 if($('#rk-unranked')?.checked&&state.mods.some(m=>m.tier==null))rows.push({name:tr('À classer','Unranked'),color:'#b5b3c2',mods:state.mods.filter(m=>m.tier==null)});
 if(!rows.length)throw Error(tr('Aucun rang à exporter.','No tiers to export.'));
 const cols=Math.min(9,Math.max(5,...rows.map(r=>r.mods.length)));
 const rowWidth=labelWidth+pad*2+cols*(cardWidth+gap)-gap;
 rows.forEach(r=>r.height=Math.max(112,Math.ceil(r.mods.length/cols)*(cardHeight+gap)+pad*2-gap));
 const canvas=document.createElement('canvas');canvas.width=rowWidth;canvas.height=header+rows.reduce((s,r)=>s+r.height,0)+20;
 if(canvas.height>16000)throw Error(tr('Image trop grande.','Image too large.'));
 const scale=canvas.height<=6000?2:1;
 canvas.width*=scale;canvas.height*=scale;canvas.getContext('2d').scale(scale,scale);
 const ctx=canvas.getContext('2d');ctx.fillStyle='#111219';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#f3a5bf';ctx.font='bold 30px Segoe UI, sans-serif';ctx.fillText('DokiShelf',22,39);ctx.fillStyle='#f4f3fa';ctx.font='bold 24px Segoe UI, sans-serif';ctx.fillText(title463,22,78,rowWidth-44);
 let y=header;
 for(const row of rows){
  ctx.fillStyle='#191a24';ctx.fillRect(0,y,rowWidth,row.height-2);ctx.fillStyle=color(row.color);ctx.fillRect(0,y,labelWidth,row.height-2);ctx.fillStyle=window.rank463.ink(color(row.color));ctx.font='bold 23px Segoe UI, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(row.name,labelWidth/2,y+row.height/2,labelWidth-12);
  for(let i=0;i<row.mods.length;i++){
   const m=row.mods[i];const x=labelWidth+pad+(i%cols)*(cardWidth+gap);const cy=y+pad+Math.floor(i/cols)*(cardHeight+gap);
   ctx.fillStyle='#30293e';ctx.fillRect(x,cy,cardWidth,cardHeight-38);
   let img;
   if(modArtURL(m)){
     try{img=new Image();img.src=modArtURL(m);await img.decode()}catch{img=null}
   }
   if(!img)img=blankBook??=await exportBook415();
   const factor=Math.min((cardWidth-8)/img.width,(cardHeight-44)/img.height);
   ctx.drawImage(img,x+(cardWidth-img.width*factor)/2,cy+(cardHeight-38-img.height*factor)/2,img.width*factor,img.height*factor);
   ctx.fillStyle='#272736';ctx.fillRect(x,cy+cardHeight-38,cardWidth,38);ctx.fillStyle='#f0edf4';ctx.font='600 12px Segoe UI, sans-serif';
   const lines=[''];
   for(const word of m.title.split(/\s+/)){
     const full=(lines.at(-1)+' '+word).trim();
     if(lines.length===1&&lines[0]&&ctx.measureText(full).width>cardWidth-10)lines.push(word);
     else lines[lines.length-1]=full;
   }
   lines.forEach((text,j)=>{
     if(ctx.measureText(text).width>cardWidth-10){
       while(text.length>1&&ctx.measureText(text+'…').width>cardWidth-10)text=text.slice(0,-1);
       text+='…';
     }
     ctx.fillText(text,x+cardWidth/2,cy+cardHeight-19+(j-(lines.length-1)/2)*15,cardWidth-8);
   });
  }
  y+=row.height;
 }
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error(tr('Export impossible.','Export failed.'));
 downloadBlob(blob,'DokiShelf-tier-list.png');closeDlg();
}
async function rescanLogos(){
 if(busy||!state.mods.length){if(!state.mods.length)toast('Importe un mod pour commencer.');return;}
 const mods=[...state.mods];
 let updated=0,same=0,manual=0,missing=0,errors=0;
 busyShow('Recherche des logos…','Préparation',false);
 try{
  for(let i=0;i<mods.length;i++){
   const m=mods[i];$('#busy-text').textContent=(i+1)+'/'+mods.length+' · '+m.title;
   $('#progress-value').style.width=Math.round(i*100/mods.length)+'%';
   try{
    const r=await request('/api/rescan-cover',{id:m.id});
    if(r.result==='updated')updated++;
    else if(r.result==='same')same++;
    else if(r.result==='manual')manual++;
    else missing++;
   }catch{errors++;}
  }
  $('#progress-value').style.width='100%';
  await refresh(true);
  toast(updated+' logo(s) mis à jour · '+same+' inchangé(s) · '+manual+' manuel(s) conservé(s)'+(missing?' · '+missing+' non trouvé(s)':'')+(errors?' · '+errors+' erreur(s)':''),errors>0);
 }finally{busyHide();}
}
async function loadLogoChoices(button){
 const id=activeEdit;if(!id)return;
 button.disabled=true;const original=button.textContent;button.textContent='Recherche…';
 try{
  const result=await request('/api/logo-choices',{id});
  if(activeEdit!==id||!$('#logo-choices'))return;
  const container=$('#logo-choices');container.hidden=false;
  container.innerHTML=result.choices.length?'<p class="helper-text">Choisis le vrai logo parmi les images détectées :</p><div class="logo-choice-grid">'+result.choices.map(c=>'<button class="logo-choice" data-action="choose-logo" data-key="'+esc(c.key)+'" title="'+esc(c.name)+'"><img src="/logo-option/'+id+'/'+esc(c.key)+'" alt=""><span>'+esc(c.name.split('/').pop())+'</span></button>').join('')+'</div>':'<p class="helper-text">Aucun autre logo identifiable. Tu peux importer une image manuellement.</p>';
 }finally{button.disabled=false;button.textContent=original;}
}
function refreshCoverPreview(id){
 if(activeEdit!==id)return;
 const markup='<img data-mod-art src="/cover/'+id+'?v='+Date.now()+'" alt="Logo du mod">';
 const preview=$('#cover-preview'),header=$('.edit-art');
 if(preview)preview.innerHTML=markup;
 if(header){header.innerHTML=markup;header.classList.remove('no-logo');}
}
async function selectLogo(key){
 const id=activeEdit;if(!id)return;
 await request('/api/choose-logo',{id,key});await refresh(false);
 if(activeEdit===id&&$('#cover-preview')){
  refreshCoverPreview(id);
  $('#logo-choices').hidden=true;$('#logo-choices').innerHTML='';
 }
 toast('Logo sélectionné et protégé des réanalyses automatiques.');
}
async function action(button){
 const a=button.dataset.action,id=button.dataset.id;
 if(a.startsWith('v26-'))return action26(button);
 if(a==='switch-tab')switchTab(button.dataset.group,button.dataset.tab);
 else if(a==='update-discard'){if(pendingUpdate){await request('/api/update-discard',{id:pendingUpdate.id});pendingUpdate=null;}closeDlg();}
 else if(a==='update-apply'){await finishUpdate();}

 else if(a==='community-fetch'){
  if(!explorer)return;const x=explorer, url=$('#community-url').value.trim();if(!url)throw Error('Indique le lien de la fiche Backloggd.');
  button.disabled=true;button.textContent='Recherche…';try{const r=await request('/api/community-fetch',{id:x.id,url});const m=getMod(x.id);if(m)m.community=r.community;if(explorer===x&&x.tab==='community')renderExplorer(x.data);toast('Note communautaire actualisée.');}finally{button.disabled=false;button.textContent='Actualiser';}
 }
 else if(a==='mod-tools'){if(activeEdit&&editDirty&&!confirm('Ouvrir les outils sans enregistrer tes modifications ?'))return;activeEdit=null;editDirty=false;await openExplorer(id);}
 else if(a==='analyze-all'){const r=await request('/api/analyze',{all:true,force:true});toast('Analyse de '+r.queued+' mod(s) lancée en arrière-plan.');await refresh(true);}
 else if(a==='reward-filter'){rewardFilter=button.dataset.filter;activity();}
 else if(a==='use-detail-average'){const mean=detailMean();if(mean===null)throw Error('Renseigne au moins un critère.');$('#edit-rating').value=mean.toFixed(1);editDirty=true;switchTab('edit','general');}
 else if(a==='tool-tab'){if(!explorer)return;explorer.tab=button.dataset.tab;explorer.page=0;explorer.image=null;await loadExplorer();}
 else if(a==='tool-rescan'){if(!explorer)return;await request('/api/analyze',{id:explorer.id,force:true});await loadExplorer();}
 else if(a==='tool-page'){if(!explorer)return;explorer.page=Math.max(0,Number(button.dataset.page));renderExplorer(explorer.data); }
 else if(a==='route-mark'){if(!explorer)return;const seen=button.dataset.seen==='true';if(seen&&!confirm('Tu as déjà découvert ce contenu ? Son nom ou le texte du choix pourra être révélé.'))return;await request('/api/route-mark',{id:explorer.id,node:button.dataset.node,seen});await loadExplorer(true);}
 else if(a==='route-jump'){if(!explorer)return;explorer.page=Math.floor((Number(button.dataset.number)-1)/20);renderExplorer(explorer.data);}
 else if(a==='gallery-reveal'){if(!explorer)return;explorer.galleryReveal=true;renderExplorer(explorer.data);}
 else if(a==='cg-open'){if(!explorer)return;explorer.image=Number(button.dataset.index);renderExplorer(explorer.data);}
 else if(a==='cg-grid'){if(!explorer)return;explorer.page=Math.floor(explorer.image/24);explorer.image=null;renderExplorer(explorer.data);}
 else if(a==='audio-names'){if(!explorer)return;explorer.audioNames=!explorer.audioNames;renderExplorer(explorer.data);}
 else if(['audio-play','audio-prev','audio-next'].includes(a)){if(!explorer)return;const i=a==='audio-play'?Number(button.dataset.index):explorer.track+(a==='audio-next'?1:-1);if(i<0||i>=(explorer.data.items||[]).length)return;explorer.track=i;explorer.page=Math.floor(i/30);renderExplorer(explorer.data,true);}
 else if(a==='enrich'){const r=await request('/api/enrich',{});await refresh(true);toast(r.changed+' fiche(s) enrichie(s).');}
 else if(a==='catalog-page'){catalogPage=Number(button.dataset.page)||0;$('#catalog-results').innerHTML=catalogResults();window.scrollTo(0,0);}
 else if(a==='catalog-search-online'){const title=catalogSearch.trim();if(!title)throw Error('Écris le titre exact du mod dans la recherche.');button.disabled=true;try{const r=await request('/api/catalog-search-online',{title});reset31();catalogSearch=r.mod.title;catalogHideInstalled=false;catalogPage=0;await refresh(true);toast('Fiche trouvée.');}finally{button.disabled=false;}}
 else if(a==='catalog-add'){const url=$('#catalog-url').value.trim();if(!url)throw Error('Colle la page DokiMods.');button.disabled=true;try{const r=await request('/api/catalog-add',{url});reset31();catalogSearch=r.mod.title;catalogHideInstalled=false;catalogPage=0;await refresh(true);toast('Fiche ajoutée au catalogue.');}finally{button.disabled=false;}}
 else if(a==='catalog-info'){showCatalogInfo((state.catalog||[]).find(m=>m.id===id));}
 else if(a==='catalog-download'||a==='sources453'){
   const mod=state.catalog.find(m=>m.id===id);if(!mod||submitting453.has(id))return;
   const job=transfer453(id);
   if(a==='catalog-download'&&job){if(dialog.open)closeDlg();window.queue35.openQueue(job.id);return}
   if(a==='catalog-download'&&quickSource353(mod)){
     button.disabled=true;submitting453.add(id);
     try{
       await request('/api/download',{url:mod.download,title:mod.title,catalog_id:id});
       if(button.isConnected&&dialog.contains(button))closeDlg();
       await window.queue35.added()
     }finally{submitting453.delete(id);button.disabled=false}
   }else{showDownload(mod);await findDownloadOptions(id)}
 }
 else if(a==='direct-download')showDownload();
 else if(a==='retry-download'){const job=(state.downloads||[]).find(r=>r.id===id);if(!job)return;const m=(state.catalog||[]).find(r=>r.id===job.catalog_id)||{};showDownload({...m,id:job.catalog_id||'',title:job.title,download:job.url});await findDownloadOptions(job.catalog_id);}
 else if(a==='download-import'){pendingDownloadImport=id||'';$('#download-zip-input').click();}
 else if(a==='use-download-link'){$('#download-url').value=button.dataset.url;syncDownloadMode();
   $('#download-links').innerHTML=downloadOptionsHTML(downloadCandidates);
   if(!isDriveFolder(button.dataset.url))$('#download-start').click();}
 else if(a==='drive-open'){const row=driveBrowse?.entries[Number(button.dataset.index)];if(row?.kind==='folder'){await loadDriveFolder([...driveBrowse.path,{url:row.url,name:row.name,platform:row.platform}]);}}
 else if(a==='drive-back'){if(driveBrowse?.path.length>1)await loadDriveFolder(driveBrowse.path.slice(0,-1));}
 else if(a==='drive-retry'){if(driveBrowse)await loadDriveFolder(driveBrowse.path);}
 else if(a==='drive-select'){const row=driveBrowse?.entries[Number(button.dataset.index)];if(row?.selectable){driveBrowse.selected={url:row.url,name:row.name,kind:'archive'};paintDriveBrowser();}}
 else if(a==='drive-use-folder'){if(driveBrowse?.canImport)setDriveFolderSelection();}
 else if(a==='start-download'){
   const input=$('#download-url').value.trim(),selected=isDriveFolder(input)?driveBrowse?.selected:null,url=selected?.url||input;
   const box=$('#download-source-info');
   const existing=transfer453(id);
   if(existing){closeDlg();window.queue35.openQueue(existing.id);return}
   if(submitting453.has(id))return;
   submitting453.add(id);button.disabled=true;
   try{
     if(!safeLink(url))throw Error(tr('Indique un lien HTTPS valide.','Enter a valid HTTPS link.'));
     if(isDriveFolder(input)&&(!selected||driveBrowse?.root!==input))throw Error(tr('Choisis la version à télécharger.','Select the version to download.'));
     await request('/api/download',{url,title:$('#download-title').value,catalog_id:id,source_name:selected?.name||''});
     if(button.isConnected)closeDlg();
     await window.queue35.added();
   }catch(e){if(box?.isConnected){box.textContent=e.message;box.setAttribute('role','alert')}}
   finally{submitting453.delete(id);button.disabled=false}
 }
 else if(a==='confirm-download'||a==='cancel-download'){await window.queue35.act(a==='confirm-download'?'confirm':'cancel',id)}
 else if(a==='add-ending'){editDirty=true;const n=document.querySelectorAll('[data-ending]').length+1;$('#ending-checks').innerHTML=endingChecks(n,selectedEndings());if($('#meta-endings').value)$('#meta-endings').value=n;}
 else if(a==='import')$('#zip-input').click();
 else if(a==='go-settings'){if(button.dataset.tab)settingsTab=button.dataset.tab;navigate('settings');}
 else if(a==='save-enhanced'){const fields={rpc:rpcPayload()};document.querySelectorAll('[data-feature]').forEach(el=>fields[el.dataset.feature]=el.checked);const saved=await request('/api/enhanced',fields);revision31++;state.enhanced=saved.enhanced;toast('Réglages enregistrés. Appliqués au prochain lancement.');}
 else if(a==='session-report'){await showReport(id);}
 else if(a==='download-report'){downloadBlob(new Blob([lastReport],{type:'text/plain;charset=utf-8'}),'DokiShelf-diagnostic.txt');}
 else if(a==='layout'){
   const choice=button.dataset.layout;
   if(window.design45?.enabled())await save31('layout45',choice);
   else{await request('/api/appearance',{library_layout:choice});state.appearance.library_layout=choice}
   libraryLayout=choice;render();
 }
 else if(a==='filter'){filter=button.dataset.filter;render();}
 else if(a==='clear-search'){filter='Tous';search='';libraryGroup31='';render();}
 else if(a==='edit')editMod(id);
 else if(a==='close-dialog'){if(activeEdit&&editDirty&&!confirm('Fermer sans enregistrer les modifications ?'))return;closeDlg();}
 else if(a==='cleanup-ingame'){const r=await request('/api/cleanup-ingame',{});await refresh(true);toast((r.cleanup?.removed||0)+' fichier(s) retiré(s).'+(r.cleanup?.pending?' Ferme les mods encore lancés.':''));}
 else if(a==='reset-overrides'){editDirty=true;document.querySelectorAll('[data-feature-override]').forEach(el=>el.value='default');}
 else if(a==='launch')await launch(id);
 else if(a==='change-cover')$('#cover-input').click();
 else if(a==='rescan-logos')await rescanLogos();
 else if(a==='logo-choices')await loadLogoChoices(button);
 else if(a==='choose-logo')await selectLogo(button.dataset.key);
 else if(a==='catalog-logo'){const mid=activeEdit;if(!mid)return;if(!confirm('Utiliser le logo du tableau à la place du logo local ?'))return;await request('/api/catalog-logo',{id:mid});await refresh(false);if(activeEdit===mid)refreshCoverPreview(mid);toast('Logo du catalogue sélectionné.');}
 else if(a==='play45'&&!editDirty){closeDlg();await launch(id);}
 else if(a==='save-edit'||a==='play45'){
  const fields=editFields452(id,true);
  const result=await request('/api/edit',fields);revision31++;Object.assign(getMod(id),result.edited);closeDlg();if(a==='play45')await launch(id);else toast('Mod enregistré.');
 }else if(a==='delete-mod'||a==='uninstall454'){
   const m=getMod(id),remove=a==='delete-mod';
   if(!m||busy||window.queue35.pendingRemoval(id)||!await removePrompt454(m,remove))return;
   if(dialog.open)closeDlg();
   await window.queue35.uninstall(m,remove);
 }else if(a==='open-folder'||a==='mod-folder')await request('/api/folder',id?{id}:{});
 else if(a==='base-zip')$('#base-input').click();
 else if(a==='base-folder'){
  const p=$('#base-path').value.trim();if(!p)throw Error('Indique le dossier de DDLC.');
  busyShow('Copie de DDLC…','Préparation du jeu de base');
  try{await request('/api/base-folder',{path:p});await refresh(true);toast('DDLC de base prêt.');}finally{busyHide();}
 }else if(a==='tier-edit')editTierList();
 else if(a==='tier-up'||a==='tier-down'){
  const i=Number(button.dataset.index),j=i+(a==='tier-up'?-1:1);[editingTiers[i],editingTiers[j]]=[editingTiers[j],editingTiers[i]];renderTierEditor();
 }else if(a==='tier-remove'){
  const i=Number(button.dataset.index);if(state.mods.some(m=>m.tier===editingTiers[i].id)&&!confirm('Les mods de cette ligne retourneront dans « À classer ». Continuer ?'))return;
  editingTiers.splice(i,1);renderTierEditor();
 }else if(a==='tier-add'){
  editingTiers.push({id:'tier-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),name:'Nouveau',color:'#c6a9dc'});renderTierEditor();
 }else if(a==='tier-save'){await request('/api/tiers',{tiers:editingTiers});closeDlg();await refresh(true);toast('Tier list mise à jour.');}
 else if(a==='export-tier'){await exportTier();toast('Image exportée.');}
}
document.addEventListener('click',e=>{
 const nav=e.target.closest('[data-view]');if(nav){navigate(nav.dataset.view);return;}
 const btn=e.target.closest('[data-action]');if(btn&&!btn.disabled){e.preventDefault();action(btn).catch(e=>{busyHide();toast(e.message,true);});}
});
document.addEventListener('input',e=>{
 
 if(e.target.dataset?.detailScore!==undefined){try{const m=detailMean();$('#detail-mean').textContent=m==null?'—':m.toFixed(2);}catch{$('#detail-mean').textContent='—';}}
 if(e.target.id==='download-url'){$('#download-source-info')?.removeAttribute('role');syncDownloadMode()}
 if(e.target.id==='catalog-search'){catalogPage=0;catalogSearch=e.target.value;$('#catalog-results').innerHTML=catalogResults();}
 if(e.target.id==='meta-endings'){const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=100)$('#ending-checks').innerHTML=endingChecks(n,selectedEndings());}
 if(e.target.id==='search'){search=e.target.value;paintLibrary();}
 if(e.target.dataset.tierName!==undefined&&editingTiers)editingTiers[Number(e.target.dataset.tierName)].name=e.target.value;
 if(e.target.dataset.tierColor!==undefined&&editingTiers)editingTiers[Number(e.target.dataset.tierColor)].color=e.target.value;
});
document.addEventListener('change',e=>{const id=e.target.id;if(id==='library-filter'){filter=e.target.value;paintLibrary();}else if(id==='library-sort'){librarySort=e.target.value;paintLibrary();request('/api/appearance',{library_sort:librarySort}).catch(er=>toast(er.message,true));}else if(id==='appearance-animations'){changeAppearance({animations:e.target.checked}).catch(er=>toast(er.message,true));}else if(id==='month-select'){monthlyKey=e.target.value;activity();}else if(['catalog-character','catalog-genre','catalog-status','catalog-sort','catalog-hide'].includes(id)){if(id==='catalog-character')catalogCharacter=e.target.value;if(id==='catalog-genre')catalogGenre=e.target.value;if(id==='catalog-status')catalogStatus=e.target.value;if(id==='catalog-sort')catalogSort=e.target.value;if(id==='catalog-hide')catalogHideInstalled=e.target.checked;catalogPage=0;$('#catalog-results').innerHTML=catalogResults();}});
document.addEventListener('toggle',e=>{if(e.target.id==='library-insights')insightsOpen=e.target.open;},true);
dialog.addEventListener('cancel',e=>{if(activeEdit&&editDirty&&!confirm('Fermer sans enregistrer les modifications ?'))e.preventDefault();});
dialog.addEventListener('close',()=>{
 if(dialog.open)return;
 downloadDialogSerial++;if(explorer)stopExplorer();activeEdit=null;editDirty=false;editingTiers=null;
 if(view==='photos'&&dialog.querySelector('.viewer452'))return;
 if(window.auto452?.updateCard())return;
 render()
});
$('#import-button').addEventListener('click',()=>$('#zip-input').click());
$('#download-zip-input').addEventListener('change',e=>{const files=[...e.target.files],id=pendingDownloadImport;pendingDownloadImport='';e.target.value='';if(!files.length)return;downloadDialogSerial++;closeDlg();importFiles(files,false,id).catch(er=>toast(er.message,true));});
$('#zip-input').addEventListener('change',e=>{importFiles(e.target.files).catch(er=>toast(er.message,true));e.target.value='';});
$('#base-input').addEventListener('change',e=>{importFiles(e.target.files,true).catch(er=>toast(er.message,true));e.target.value='';});
$('#cover-input').addEventListener('change',async e=>{
 const file=e.target.files[0],id=activeEdit;e.target.value='';if(!file||!id)return;
 try{await upload('/api/cover?id='+id,file);await refresh(false);refreshCoverPreview(id);toast('Logo mis à jour.');}
 catch(e){toast(e.message,true);}
});
let quitting36=false;
window.quitDesktop36=async()=>{
 if(quitting36)return;
 quitting36=true;
 try{
   if(window.auto452)await auto452.flush();
   const jobs=await request('/api/downloads');
   const active=r=>['queued','downloading','importing'].includes(r.status);
   if(jobs.downloads.some(active)){
     toast(tr('Mise en pause des transferts et fin des imports…','Pausing transfers and finishing imports…'));
     await request('/api/download-control',{action:'pause_all'});
     const deadline=Date.now()+120000;
     while((await request('/api/downloads')).downloads.some(active)){
       if(Date.now()>deadline)throw Error(tr('Un transfert est encore occupé. Réessaie dans un instant.','A transfer is still busy. Try again shortly.'));
       await new Promise(resolve=>setTimeout(resolve,300))
     }
   }
   await request('/api/quit',{});
   if(!native314())document.body.innerHTML='<div class="empty" style="min-height:100vh"><h2>'+tr('DokiShelf est fermé','DokiShelf is closed')+'</h2></div>';
   window.close()
 }catch(e){quitting36=false;toast(e.message,true)}
};
document.addEventListener('dblclick',e=>{const card=e.target.closest('[data-tier-card]');if(card)editMod(card.dataset.tierCard);});
document.addEventListener('keydown',e=>{const card=e.target.closest('[data-tier-card]');if(card&&e.key==='Enter'){e.preventDefault();editMod(card.dataset.tierCard);}});
document.addEventListener('dragstart',e=>{
 const card=e.target.closest('[data-tier-card]');if(!card)return;
 dragging=card.dataset.tierCard;e.dataTransfer.setData('text/plain',dragging);e.dataTransfer.effectAllowed='move';card.classList.add('dragging');
});
function clearDrag(){dragging=null;document.querySelectorAll('.drag-over,.dragging,.insert-before').forEach(el=>el.classList.remove('drag-over','dragging','insert-before'));}
document.addEventListener('dragend',clearDrag);
let fileDragDepth=0;
document.addEventListener('dragenter',e=>{
 if([...e.dataTransfer.types].includes('Files')&&!busy){e.preventDefault();fileDragDepth++;$('#drop-overlay').hidden=false;}
});
document.addEventListener('dragleave',e=>{
 if([...e.dataTransfer.types].includes('Files')){fileDragDepth=Math.max(0,fileDragDepth-1);if(fileDragDepth===0)$('#drop-overlay').hidden=true;}
});
document.addEventListener('dragover',e=>{
 if([...e.dataTransfer.types].includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';return;}
 const drop=e.target.closest('[data-drop-tier]');if(!drop||!dragging)return;
 e.preventDefault();e.dataTransfer.dropEffect='move';document.querySelectorAll('.drag-over,.insert-before').forEach(el=>el.classList.remove('drag-over','insert-before'));drop.classList.add('drag-over');
 const card=e.target.closest('[data-tier-card]');if(card&&card.dataset.tierCard!==dragging)card.classList.add('insert-before');
});
document.addEventListener('drop',e=>{
 if(e.dataTransfer.files.length){e.preventDefault();fileDragDepth=0;$('#drop-overlay').hidden=true;importFiles(e.dataTransfer.files).catch(er=>toast(er.message,true));return;}
 const drop=e.target.closest('[data-drop-tier]');if(!drop||!dragging){clearDrag();return;}
 e.preventDefault();const id=dragging,card=e.target.closest('[data-tier-card]'),before=card&&card.dataset.tierCard!==id?card.dataset.tierCard:null,tier=drop.dataset.dropTier;clearDrag();if(card?.dataset.tierCard===id)return;move(id,tier,before).catch(er=>toast(er.message,true));
});
let studioTab='organize',studioCollection='',studioCompare=['',''],studioChar='Natsuki',studioYear='',studioMod='',studioRoll='';
const CHAR26=['Natsuki','Sayori','Yuri','Monika','Autres'];
const studioData=()=>state.studio||{};
function s26btn(action,label,id='',attrs='',cls=''){return '<button type="button" class="btn small '+cls+'" data-action="v26-'+action+'" data-id="'+esc(id)+'" '+attrs+'>'+esc(label)+'</button>';}
function s26section(title,body,sub=''){return '<section class="settings-card studio-section"><h2>'+esc(title)+'</h2>'+(sub?'<p class="helper-text">'+esc(sub)+'</p>':'')+body+'</section>';}
function s26mods(id,selected='',list=state.mods){return '<select id="'+id+'" aria-label="Choisir un mod"><option value="">Choisir un mod…</option>'+list.map(m=>'<option value="'+esc(m.id)+'" '+(m.id===selected?'selected':'')+'>'+esc(m.title)+'</option>').join('')+'</select>';}
function s26row(m,extra=''){if(!m)return '';return '<div class="studio-row"><button class="studio-identity" data-action="edit" data-id="'+esc(m.id)+'">'+art(m,'studio-art')+'<span><strong>'+esc(m.title)+'</strong><small>'+esc(m.status)+' · '+esc(formatTime(m.play_seconds||0))+'</small></span></button><div class="studio-actions">'+extra+'</div></div>';}
function s26tier(t){return state.tiers.find(x=>x.id===t)?.name||'À classer';}
function s26bytes(v){return (v/1024**2).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Mo';}
function s26date(t){return new Date(t*1000).toLocaleDateString('fr-FR');}
function s26localdate(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function s26empty(message='Rien pour le moment.'){return '<p class="helper-text studio-empty">'+esc(message)+'</p>';}
function studioOrganization(){
 const d=studioData(),cs=d.collections||[],q=d.queue||[];
 if(!cs.some(c=>c.id===studioCollection))studioCollection=cs[0]?.id||'';
 const c=cs.find(x=>x.id===studioCollection),remaining=state.mods.filter(m=>m.status!=='Terminé');
 return '<div class="studio-columns">'+s26section('Mes collections','<div class="studio-line"><input id="studio-new-collection" maxlength="80" placeholder="Nom de la collection">'+s26btn('collection-create','Créer','','','primary')+'</div>'+
 (cs.length?'<div class="studio-line"><select id="studio-collection">'+cs.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===studioCollection?'selected':'')+'>'+esc(x.name)+' ('+x.mods.length+')</option>').join('')+'</select>'+s26btn('collection-rename','Renommer')+s26btn('collection-remove','Supprimer','','','danger')+'</div>':'')+
 (c?'<div class="studio-line">'+s26mods('studio-collection-mod','',state.mods.filter(m=>!c.mods.includes(m.id)))+s26btn('collection-add','Ajouter')+'</div><div class="studio-rows">'+(c.mods.map(id=>s26row(getMod(id),s26btn('collection-toggle','Retirer',id))).join('')||s26empty('Ajoute des mods à cette collection.'))+'</div>':s26empty('Crée une collection pour regrouper tes mods.')))+
 s26section('À jouer ensuite','<div class="studio-line">'+s26mods('studio-queue-mod','',state.mods.filter(m=>!q.includes(m.id)))+s26btn('queue-add','Ajouter','','','primary')+'</div><div class="studio-rows">'+(q.map((id,i)=>s26row(getMod(id),s26btn('queue-move','↑',id,'data-dir="up" aria-label="Monter"'+(i===0?' disabled':''))+s26btn('queue-move','↓',id,'data-dir="down" aria-label="Descendre"'+(i===q.length-1?' disabled':''))+s26btn('queue-toggle','Retirer',id))).join('')||s26empty('Ta liste d’attente est vide.'))+'</div>')+'</div>'+
 s26section('Roulette des mods','<div class="studio-line">'+s26btn('roll','Tirer un mod au hasard','','','primary')+'<span class="helper-text">'+remaining.length+' mod(s) non terminés</span></div>'+(studioRoll&&getMod(studioRoll)?s26row(getMod(studioRoll),s26btn('queue-toggle',q.includes(studioRoll)?'Retirer de la file':'Ajouter à la file',studioRoll)+s26btn('play','Jouer',studioRoll)):''));
}
function studioComparePanel(){
 const a=getMod(studioCompare[0]),b=getMod(studioCompare[1]);
 const fields=[['Statut',m=>m.status],['Note globale',m=>m.rating==null?'—':m.rating+'/10'],['Tier',m=>s26tier(m.tier)],['Temps joué',m=>formatTime(m.play_seconds||0)],['Fins obtenues',m=>(m.personal?.endings_seen?.length||0)+' / '+(m.metadata?.endings_total||'?')],...Object.entries(detailLabels).map(([k,l])=>[l,m=>m.detail_scores?.[k]==null?'—':m.detail_scores[k]+'/10'])];
 let body='<div class="studio-compare-choices">'+s26mods('studio-compare-a',studioCompare[0])+s26mods('studio-compare-b',studioCompare[1])+'</div>';
 if(a&&b&&a!==b)body+='<div class="studio-comparison"><div class="studio-comparison-head"><span></span><div>'+art(a,'studio-compare-art')+'<strong>'+esc(a.title)+'</strong></div><div>'+art(b,'studio-compare-art')+'<strong>'+esc(b.title)+'</strong></div></div>'+fields.map(([l,f])=>'<div class="studio-comparison-row"><span>'+esc(l)+'</span><strong>'+esc(f(a))+'</strong><strong>'+esc(f(b))+'</strong></div>').join('')+'</div>';
 else body+=s26empty('Sélectionne deux mods différents.');
 return s26section('Comparer deux mods',body)+s26section('Tournoi de tes favoris',studioTournamentPanel(),'Choisis un vainqueur à chaque duel. Le résultat ne modifie pas ta tier list.');
}
function studioTournamentPanel(){
 const t=studioData().tournament||{},remaining=(t.remaining||[]).filter(getMod),winners=(t.winners||[]).filter(getMod),total=remaining.length+winners.length;
 if(!total)return s26btn('tournament-start','Démarrer un tournoi de mods terminés','','','primary');
 if(total===1){const m=getMod(remaining[0]||winners[0]);return s26row(m,'<span class="tag done">Champion</span>')+s26btn('tournament-start','Nouveau tournoi');}
 if(remaining.length<2)return s26btn('tournament-round','Passer au tour suivant','','','primary');
 return '<div class="studio-duel">'+remaining.slice(0,2).map(id=>{const m=getMod(id);return '<button class="studio-duel-card" data-action="v26-tournament-win" data-id="'+id+'">'+art(m,'studio-duel-art')+'<strong>'+esc(m.title)+'</strong><small>Choisir ce mod</small></button>';}).join('')+'</div>'+s26btn('tournament-start','Recommencer');
}
function studioRankings(){
 const d=studioData(),char=studioChar,over=d.character_tiers?.[char]||{},matching=state.mods.filter(m=>{const chars=(m.metadata?.characters||[]).map(x=>x.toLowerCase());return char==='Autres'?!chars.some(x=>CHAR26.slice(0,4).some(c=>c.toLowerCase()===x)):chars.includes(char.toLowerCase());});
 const rank=m=>Object.prototype.hasOwnProperty.call(over,m.id)?over[m.id]:null,rows=[...state.tiers,{id:null,name:'À classer',color:'#9b9ba8'}],top=state.mods.filter(m=>m.rating!=null).sort((a,b)=>b.rating-a.rating).slice(0,10);
 return s26section('Tier list par personnage','<div class="studio-line"><select id="studio-character">'+CHAR26.map(c=>'<option '+(c===char?'selected':'')+'>'+c+'</option>').join('')+'</select><span class="helper-text">'+matching.length+' mod(s) identifié(s). Classement indépendant.</span></div>'+
 rows.map(t=>'<div class="studio-char-tier"><div class="studio-tier-label" style="background:'+color(t.color)+'">'+esc(t.name)+'</div><div class="studio-char-items">'+matching.filter(m=>rank(m)===t.id||t.id===null&&!state.tiers.some(x=>x.id===rank(m))).map(m=>'<div class="studio-char-card">'+art(m,'studio-char-art')+'<strong>'+esc(m.title)+'</strong><select data-studio-tier="'+m.id+'" aria-label="Tier de '+esc(m.title)+'"><option value="">À classer</option>'+state.tiers.map(x=>'<option value="'+esc(x.id)+'" '+(rank(m)===x.id?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></div>').join('')+'</div></div>').join(''))+
 '<div class="studio-columns">'+s26section('Top 10 par note',top.map((m,i)=>s26row(m,'<span class="studio-rank">'+(i+1)+'.</span><strong>'+esc(m.rating)+'/10</strong>')).join('')||s26empty('Note des mods pour créer ton top 10.'))+
 s26section('Historique des classements',(d.history||[]).slice(-50).reverse().map(e=>'<div class="studio-history"><strong>'+esc(e.title)+'</strong><small>'+s26date(e.at)+'</small><span>'+esc(s26tier(e.before?.tier))+' → '+esc(s26tier(e.after?.tier))+' · '+esc(e.before?.rating??'—')+' → '+esc(e.after?.rating??'—')+'/10</span></div>').join('')||s26empty('Les prochains changements de note et de tier apparaîtront ici.'))+'</div>';
}
function studioStats(){
 const d=studioData(),today=new Date();
 const years=Object.keys(d.years||{}).sort().reverse();if(!years.includes(studioYear))studioYear=years[0]||String(today.getFullYear());
 const y=d.years?.[studioYear]||{},longest=[...state.mods].sort((a,b)=>(b.play_seconds||0)-(a.play_seconds||0))[0],hist=(d.history||[]).filter(r=>r.before?.rating!==r.after?.rating&&r.after?.rating!=null).slice(-40),manual=d.manual_sessions||(state.sessions||[]).filter(x=>x.manual);
 const nostalgia=[...state.mods].filter(m=>m.status==='Terminé').sort((a,b)=>(a.personal?.completed_date||'9999').localeCompare(b.personal?.completed_date||'9999')||(a.added||0)-(b.added||0)).slice(0,5);
 return '<div class="studio-columns">'+s26section('Récap annuel','<select id="studio-year">'+(years.length?years:[studioYear]).map(k=>'<option '+(k===studioYear?'selected':'')+'>'+k+'</option>').join('')+'</select><div class="studio-metrics">'+[['Temps',formatTime(y.seconds||0)],['Sessions',y.sessions||0],['Mods joués',y.mods||0],['Terminés',y.completed||0]].map(([l,v])=>'<div><small>'+l+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>')+
 s26section('Records personnels','<div class="studio-metrics"><div><small>Plus longue session</small><strong>'+formatTime(d.longest_session||0)+'</strong></div><div><small>Mod le plus joué</small><strong>'+esc(longest?.title||'—')+'</strong><small>'+formatTime(longest?.play_seconds||0)+'</small></div></div>')+'</div>'+
 s26section('Évolution des notes',hist.length?'<div class="studio-score-bars">'+hist.map(e=>'<div title="'+esc(e.title)+' · '+s26date(e.at)+' · '+e.after.rating+'/10"><i style="height:'+Math.max(3,Number(e.after.rating)*10)+'%"></i><small>'+esc(e.after.rating)+'</small></div>').join('')+'</div>'+hist.slice(-5).reverse().map(e=>'<div class="studio-history"><strong>'+esc(e.title)+'</strong><span>'+esc(e.before.rating??'—')+' → '+esc(e.after.rating)+'/10</span></div>').join(''):s26empty('Évolution à partir des prochaines notes.'))+
 s26section('Souvenirs de lecture',nostalgia.map(m=>s26row(m,'<span class="helper-text">'+esc(m.personal?.completed_date||s26date(m.added||0))+'</span>')).join('')||s26empty('Tes anciens mods terminés apparaîtront ici.'),'Les premiers mods terminés de ta bibliothèque.')+
 s26section('Corriger le temps de jeu','<div class="studio-line">'+s26mods('studio-manual-mod')+'<input id="studio-manual-min" type="number" min="1" max="1440" placeholder="Minutes" aria-label="Minutes"><input type="date" id="studio-manual-date" value="'+s26localdate(today)+'" max="'+s26localdate(today)+'">'+s26btn('manual-time','Ajouter','','','primary')+'</div><div class="studio-rows">'+manual.map(r=>'<div class="studio-row"><div><strong>'+esc(r.title)+'</strong><small>'+s26date(r.started)+' · '+formatTime(r.seconds)+'</small></div>'+s26btn('manual-remove','Supprimer',r.id,'','danger')+'</div>').join('')+'</div>','Ajoute les minutes non comptées. Les sessions manuelles peuvent être supprimées.');
}
function studioTools(){
 const d=studioData(),mod=getMod(studioMod),cache=d.cache||{},dupes=d.duplicates||[],updates=state.mods.filter(m=>m.mod_update?.state==='new');
 const choose='<div class="studio-line">'+s26mods('studio-mod',studioMod)+'</div>';
 const detail=mod?'<div class="studio-mod-preview">'+(mod.banner?'<img class="studio-banner" src="/banner/'+mod.id+'?v='+encodeURIComponent(mod.banner_rev)+'" alt="">':art(mod,'studio-big-art'))+'<div><h3>'+esc(mod.title)+'</h3>'+tierTag(mod)+statusTag(mod)+'</div></div>'+
 '<div class="studio-line">'+s26btn('banner-upload','Importer une bannière',mod.id)+(mod.banner?s26btn('banner-remove','Retirer la bannière',mod.id):'')+'</div>'+
 '<h3>Compatibilité</h3><ul>'+((mod.diagnosis?.messages||[]).map(x=>'<li>'+esc(x)+'</li>').join('')||'<li>Vérification indisponible.</li>')+'</ul><h3>Version du mod</h3><p>Installée : '+esc(mod.mod_update?.local||'Inconnue')+' · Catalogue : '+esc(mod.mod_update?.available||'Inconnue')+'</p>'+
 (safeLink(mod.mod_update?.page)?'<a class="btn small" href="'+safeLink(mod.mod_update.page)+'" target="_blank" rel="noopener noreferrer">Consulter la source ↗</a>':'')+
 s26btn('version-check','Vérifier la page source',mod.id)+'<h3>Stockage</h3>'+(mod.archived?s26btn('restore','Restaurer',mod.id):mod.status==='Terminé'?s26btn('archive','Compresser ce mod',mod.id):'<p class="helper-text">Disponible pour les mods terminés.</p>')+
 '<h3>Captures automatiques</h3><p class="helper-text">Facultatif, Windows uniquement. Capture la fenêtre de jeu active, environ toutes les 10 minutes (100 images max). Aucun envoi en ligne.</p>'+s26btn('capture',mod.capture?'Désactiver':'Activer',mod.id,'data-enabled="'+(!mod.capture)+'"')+
 ((mod.screenshots||[]).length?'<div class="studio-line">'+s26btn('screenshots','Voir les captures ('+mod.screenshots.length+')',mod.id)+'</div>':''):'';
 return s26section('Gestion d’un mod',choose+detail)+s26section('Mises à jour disponibles',updates.map(m=>s26row(m,'<span class="tag done">'+esc(m.mod_update.available)+'</span>'+s26btn('select-mod','Vérifier',m.id))).join('')||s26empty('Aucune version plus récente identifiée.'),'Comparaison des versions disponibles dans les métadonnées du catalogue ; aucun remplacement automatique.')+
 s26section('Doublons possibles',dupes.map(ids=>'<div class="studio-duplicate">'+ids.map(id=>s26row(getMod(id),s26btn('select-mod','Vérifier',id))).join('')+'</div>').join('')||s26empty('Aucun doublon évident.'),'Comparaison du titre et de l’identifiant catalogue. Aucun fichier supprimé automatiquement.')+
 s26section('Sauvegarde globale','<p>Copie ZIP vérifiée de la bibliothèque, des fichiers locaux des mods, des sessions et des sauvegardes qui se trouvent dans ces dossiers.</p>'+s26btn('backup','Créer une sauvegarde ZIP','','','primary')+' '+s26btn('folder','Ouvrir la bibliothèque')+'<div class="studio-line"><label><input id="studio-backup-appdata" type="checkbox"> Inclure aussi AppData/RenPy (tous les jeux Ren’Py)</label></div><p class="helper-text">Le ZIP est créé dans Bibliotheque/backups. Le dossier AppData/RenPy peut contenir les sauvegardes d’autres jeux : coche uniquement si tu souhaites aussi les sauvegarder localement.</p>')+
 s26section('Cache des téléchargements','<p>'+Number(cache.files||0)+' archive(s) · '+s26bytes(cache.bytes||0)+'</p>'+s26btn('cache-clear','Vider le cache','','','danger')+(cache.entries||[]).map((e,i)=>'<div class="studio-row"><div><strong>'+esc(e.title||e.filename||'Archive')+'</strong><small>'+s26bytes(e.bytes)+' · '+(e.complete?'Prête à réimporter':'Reprise possible')+'</small></div>'+s26btn('cache-retry',e.complete?'Réimporter':'Reprendre',String(i))+'</div>').join(''),'Les archives complètes dont l’import échoue restent disponibles pour réessayer. Les téléchargements interrompus reprennent si le serveur le permet.');
}
function studioScreen(){
 const sections=[['organize','Organisation'],['compare','Comparaisons'],['rankings','Classements'],['stats','Statistiques'],['tools','Outils']];
 content.innerHTML='<div class="studio-intro"><div><h2>Mon espace</h2><p>Organise, compare et retrouve tes lectures.</p></div></div>'+tabs('studio',studioTab,sections)+({organize:studioOrganization,compare:studioComparePanel,rankings:studioRankings,stats:studioStats,tools:studioTools}[studioTab]||studioOrganization)();
}
let studioWrites464=Promise.resolve();
function studioRequest(action,id='',extra={}){
 const run=async()=>{
  const result=await request('/api/studio',{action,id,...extra});
  if(result.studioPatch){
    revision31++;
    Object.assign(state.studio??={},result.studioPatch);
    if(action==='collection-create')studioCollection=result.studioPatch.collections.at(-1)?.id||'';
  }
  return result
 };
 const op=studioWrites464.then(run);studioWrites464=op.catch(()=>{});return op
}
async function action26(button){
 const a=button.dataset.action.slice(4),id=button.dataset.id||'',d=studioData();let r;
 if(a==='roll'){const mods=state.mods.filter(m=>m.status!=='Terminé');if(!mods.length)throw Error('Aucun mod non terminé.');studioRoll=mods[Math.floor(Math.random()*mods.length)].id;studioScreen();return;}
 if(a==='play'){await launch(id);return;}
 if(a==='select-mod'){studioMod=id;studioTab='tools';studioScreen();window.scrollTo(0,0);return;}
 if(a==='folder'){await request('/api/folder',{});return;}
 if(a==='cache-retry'){const e=d.cache?.entries?.[Number(id)];if(!e)return;await request('/api/download',{url:e.url,title:e.title||e.filename,catalog_id:e.catalog_id||'',source_name:e.filename});navigate('downloads');await window.queue35.sync();return;}
 if(a==='banner-upload'){
  const f=document.createElement('input');f.type='file';f.accept='image/png,image/jpeg,image/webp';f.onchange=async()=>{try{if(!f.files[0])return;const res=await sessionFetch('/api/banner?id='+id,{method:'POST',body:f.files[0]});const json=await res.json();if(!res.ok)throw Error(json.error);await refresh(true);toast('Bannière enregistrée.');}catch(e){toast(e.message,true);}};f.click();return;
 }
 if(a==='screenshots'){const m=getMod(id);showDlg('<div class="dialog-inner"><div class="dialog-header"><h2>Captures · '+esc(m.title)+'</h2><button class="dialog-x" data-action="close-dialog">×</button></div><p class="helper-text">Ces images peuvent révéler des éléments de l’histoire.</p>'+ (m.screenshots||[]).map(f=>'<a href="/shot/'+id+'/'+f+'?token='+encodeURIComponent(sessionToken)+'" target="_blank" rel="noopener noreferrer"><img class="studio-shot" loading="lazy" src="/shot/'+id+'/'+f+'?token='+encodeURIComponent(sessionToken)+'" alt="Capture du jeu"></a>').join('')+'</div>');return;}
 button.disabled=true;
 try{
  if(a==='collection-create')r=await studioRequest(a,'',{name:$('#studio-new-collection').value});
  else if(a==='collection-rename'){const c=(d.collections||[]).find(x=>x.id===studioCollection),name=prompt('Nouveau nom',c?.name||'');if(name===null)return;r=await studioRequest(a,'',{collection:studioCollection,name});}
  else if(a==='collection-remove'){if(!confirm('Supprimer uniquement cette collection ? Les mods restent installés.'))return;r=await studioRequest(a,'',{collection:studioCollection});studioCollection='';}
  else if(a==='collection-add'||a==='collection-toggle')r=await studioRequest('collection-toggle',a==='collection-add'?$('#studio-collection-mod').value:id,{collection:studioCollection});
  else if(a==='queue-add'||a==='queue-toggle')r=await studioRequest('queue-toggle',a==='queue-add'?$('#studio-queue-mod').value:id);
  else if(a==='queue-move')r=await studioRequest(a,id,{direction:button.dataset.dir});
  else if(a==='manual-time')r=await studioRequest(a,$('#studio-manual-mod').value,{minutes:Number($('#studio-manual-min').value),date:$('#studio-manual-date').value});
  else if(a==='manual-remove'){if(!confirm('Retirer cette session ajoutée manuellement ?'))return;r=await studioRequest(a,id);}
  else if(a==='capture')r=await studioRequest(a,id,{enabled:button.dataset.enabled==='true'});
  else if(a==='version-check'){r=await request('/api/mod-version-check',{id});await refresh(true);toast(r.state==='new'?'Une version plus récente a été détectée.':r.state==='current'?'Version comparée : à jour.':'La page ne fournit pas de version comparable.');return;}
  else if(a==='tournament-start'){
   const ids=state.mods.filter(m=>m.status==='Terminé').map(m=>m.id);if(ids.length<2)throw Error('Il faut deux mods terminés.');
   if((d.tournament?.remaining||[]).length>0&&!confirm('Recommencer le tournoi ?'))return;
   for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}
   r=await studioRequest('tournament','',{remaining:ids,winners:[]});
  }else if(a==='tournament-win'||a==='tournament-round'){
   const t=d.tournament||{},remaining=(t.remaining||[]).filter(getMod),winners=(t.winners||[]).filter(getMod);
   if(a==='tournament-win'){if(!remaining.slice(0,2).includes(id))return;winners.push(id);remaining.splice(0,2);}
   if(remaining.length===1){winners.push(remaining.shift());}
   if(!remaining.length){remaining.push(...winners);winners.length=0;}
   r=await studioRequest('tournament','',{remaining,winners});
  }else if(['archive','restore','backup','cache-clear','banner-remove'].includes(a)){
   const messages={archive:'Créer et vérifier une archive locale, puis retirer les fichiers extraits ? Le mod sera restauré au lancement.',restore:'Restaurer les fichiers extraits du mod ?',backup:'Créer une copie ZIP locale de la bibliothèque ? Cela peut prendre plusieurs minutes et beaucoup de place.', 'cache-clear':'Supprimer les téléchargements mis en cache ? Les mods installés restent intacts.', 'banner-remove':'Retirer uniquement la bannière ?'};
   if(!confirm(messages[a]))return;
   const extra=a==='backup'?{include_renpy:!!$('#studio-backup-appdata')?.checked}:{};busyShow('Opération en cours','Ne ferme pas DokiShelf pendant la vérification des fichiers.');try{r=await studioRequest(a,id,extra);}finally{busyHide();}
  }else return;
  if(r?.studioPatch){
   if(view==='studio')studioScreen();
   else if(view==='library')paintLibrary();
  }else await refresh(true);
  if(a==='backup')toast('Sauvegarde créée : '+r.file);
  else if(a==='archive')toast('Archive vérifiée. Gain estimé : '+s26bytes(r.saved_bytes||0));
  else toast('Enregistré.');
 }finally{button.disabled=false;}
}
document.addEventListener('change',e=>{
 const id=e.target.id,v=e.target.value;
 if(id==='studio-collection'){studioCollection=v;studioScreen();}
 else if(id==='studio-compare-a'){studioCompare[0]=v;studioScreen();}
 else if(id==='studio-compare-b'){studioCompare[1]=v;studioScreen();}
 else if(id==='studio-character'){studioChar=v;studioScreen();}
 else if(id==='studio-year'){studioYear=v;studioScreen();}
 else if(id==='studio-mod'){studioMod=v;studioScreen();}
 else if(e.target.dataset.studioTier){studioRequest('character-tier',e.target.dataset.studioTier,{character:studioChar,tier:v||null}).catch(er=>{if(view==='studio')studioScreen();toast(er.message,true)});}
});


let siteRunning=false;
async function siteInstall(){
 if(siteRunning||!state.catalog?.length||document.hidden||window.dokiInGame40||busy||dragging||dialog.open||batch31||editDirty)return;
 siteRunning=true;
 try{
  const {id,result}=await request('/api/site-next',{});
  if(!id)return;
  await refresh(false);
  const mod=state.catalog.find(m=>m.id===id),fr=document.documentElement.lang==='fr';
  if(!mod)return toast(fr?'Mod absent du catalogue':'Mod missing from catalog',true);
  if(result==='offline')return toast(fr?'Mode hors ligne':'Offline mode',true);
  if(result==='installed'||mod.installed)return toast(mod.title+(fr?' est déjà installé':' is already installed'));
  if(result&&result!=='sources'){
   if(!dialog.open&&!window.dokiInGame40&&!busy&&!dragging&&!editDirty)window.queue35.openQueue(result);
   return
  }
  const btn=document.createElement('button');
  btn.dataset.action='sources453';btn.dataset.id=id;
  await action(btn);
 }catch(e){toast(e.message,true)}
 finally{siteRunning=false}
}
window.addEventListener('focus',()=>setTimeout(siteInstall,100));
document.addEventListener('visibilitychange',siteInstall);
setInterval(siteInstall,2000);
setupEdition();refresh(true).then(siteInstall).catch(e=>{content.innerHTML='<div class="empty"><div><h2>Le lanceur ne répond pas</h2><p>'+esc(e.message)+'</p></div></div>';});
setInterval(()=>{if(document.hidden||window.dokiInGame40)return;if(!busy&&!dragging&&dialog.open&&activeEdit){refresh(false).catch(()=>{});return;}if(!busy&&!dragging&&!dialog.open&&!batch31&&!document.activeElement?.matches('input,textarea,select')&&document.activeElement?.id!=='search'&&!['timeline','vault','saved','care','profile','circle','tonight','cinema','downloads','photos'].includes(view)&&view!=='settings'&&view!=='discover'&&view!=='studio'&&document.activeElement?.id!=='base-path')refresh(false).catch(()=>{});},15000);



