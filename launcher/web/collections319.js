'use strict';
(() => {
 const T=tr,E=esc,empty={name:'',status:'',rating:'',minutes:'',character:'',fav:'',recent:'',tags:[]};
 const rules=()=>Object.fromEntries(Object.entries(prefs31().smart319||{}).filter(([id,r])=>/^smart:[a-z0-9-]+$/i.test(id)&&typeof r?.name==='string'));
 const split=s=>String(s||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);
 const lower=s=>String(s).normalize('NFC').toLowerCase();
 const tags=m=>split(mark(m)?.tags);
 function test(m,r){
  if(!r)return false;
  if(r.status&&m.status!==r.status)return false;
  if(r.rating!==''&&r.rating!=null&&(m.rating==null||Number(m.rating)<Number(r.rating)))return false;
  if(r.minutes&&!(Number(m.estimate?.minutes)>0&&Number(m.estimate.minutes)<=Number(r.minutes)))return false;
  if(r.fav&&!!mark(m)?.fav!==(r.fav==='yes'))return false;
  if(r.character&&!focused31(m,r.character,'','solo'))return false;
  if(Array.isArray(r.tags)&&r.tags.length){
   const set=new Set(tags(m).map(lower));
   if(!r.tags.every(t=>set.has(lower(t))))return false;
  }
  if(r.recent){
   const started=Number(m.last_session319)||0;
   if(r.recent==='never')return !(m.running||m.play_seconds>0||started);
   if(!started)return false;
   const days=(Date.now()/1000-started)/86400;
   if(r.recent==='old')return days>30;
   return days>=0&&days<=Number(r.recent);
  }
  return true;
 }
 window.groups319=()=>Object.fromEntries(Object.entries(rules()).map(([k,r])=>[k,r.name]));
 window.match319=(m,key)=>test(m,prefs31().smart319?.[key]);
 window.editor319=(key='')=>{
  const all=rules(),current=Object.hasOwn(all,key)?key:'',r={...empty,...all[current]};
  if(!Array.isArray(r.tags))r.tags=[];
  const mods=state.mods||[],available=new Map();
  for(const tag of [...r.tags,...mods.flatMap(tags)])available.set(lower(tag),tag);
  const title=current?T('Modifier la collection','Edit collection'):T('Collection intelligente','Smart collection');
  const field=(label,control)=>`<label class="s319-field"><span>${label}</span>${control}</label>`;
  const select=(k,obj,value=r[k])=>`<select name="${k}">${Object.entries(obj).map(([v,n])=>`<option value="${E(v)}" ${value===v?'selected':''}>${E(n)}</option>`).join('')}</select>`;
  const any=T('Tous','Any'),input=(name,lo,hi,step,hint)=>`<input type="number" name="${name}" min="${lo}" max="${hi}" step="${step}" placeholder="${E(hint)}" value="${E(r[name])}">`;
  const choose=Object.keys(all).length?field(T('Gérer mes collections','Manage collections'),select('pick',{'':T('＋ Nouvelle collection','＋ New collection'),...groups319()},current)):'';
  const checks=[...available.values()].sort((a,b)=>a.localeCompare(b)).map(t=>`<label><input type="checkbox" name="tags" value="${E(t)}" ${r.tags.map(lower).includes(lower(t))?'checked':''}>${E(t)}</label>`).join('');
  pop3(title,`<form id="smartEditor319" translate="no">
   ${choose}
   ${field(T('Nom de la collection','Collection name'),`<input name="name" type="text" required maxlength="70" value="${E(r.name)}" placeholder="${T('Ex. Mes soirées avec Yuri','e.g. Evenings with Yuri')}">`)}
   <p>${T('Chaque mod doit remplir tous les critères choisis. La liste évolue avec ta bibliothèque.','Mods must match every chosen rule. The list updates with your library.')}</p>
   <div class="s319-grid">
   ${field(T('Statut','Status'),select('status',{'':any,'À faire':T('À faire','Backlog'),'En cours':T('En cours','In progress'),'Terminé':T('Terminé','Completed')}))}
   ${field(T('Favoris','Favorites'),select('fav',{'':any,yes:T('Favoris seulement','Favorites only'),no:T('Exclure les favoris','Exclude favorites')}))}
   ${field(T('Note minimale sur 10','Minimum rating out of 10'),input('rating',0,10,'any',T('Sans minimum','No minimum')))}
   ${field(T('Durée max. estimée (min)','Max estimated length (min)'),input('minutes',1,100000,1,T('Sans limite','No limit')))}
   ${field(T('Personnage exclusif','Exclusive focus'),select('character',{'':any,Monika:'Monika',Natsuki:'Natsuki',Sayori:'Sayori',Yuri:'Yuri'}))}
   ${field(T('Dernière session','Last session'),select('recent',{'':any,never:T('Jamais lancé','Never played'),'7':T('7 derniers jours','Last 7 days'),'30':T('30 derniers jours','Last 30 days'),old:T('Plus de 30 jours','Over 30 days')}))}
   </div>
   ${checks?`<fieldset><legend>${T('Tags requis','Required tags')}</legend><div class="s319-tags">${checks}</div></fieldset>`:`<small>${T('Ajoute des tags aux mods pour filtrer par tag.','Tag mods in your library to filter by tag.')}</small>`}
   <section aria-live="polite" class="s319-preview"></section>
   <p role="alert" hidden></p>
   <div class="s319-actions">${current?`<button type="button" class="btn danger" name="removeGroup">${T('Supprimer','Delete')}</button>`:''}
   <button type="button" class="btn" name="resetRules">${T('Effacer les critères','Clear rules')}</button>
   <button type="submit" class="btn primary">${T('Enregistrer','Save')}</button></div>
  </form>`);
  const root=document.getElementById('smartEditor319'),get=k=>root.elements.namedItem(k);
  root.closest('dialog')?.setAttribute('aria-label',title);
  const errors=root.querySelector('[role=alert]');
  function data(){
   const f=new FormData(root);
   return Object.fromEntries(Object.keys(empty).map(k=>[k,k==='tags'?f.getAll(k):String(f.get(k)||'').trim()]));
  }
  function preview(){
   errors.hidden=true;
   const rule=data(),hits=mods.filter(m=>test(m,rule));
   root.querySelector('.s319-preview').innerHTML=`<strong>${T('Aperçu','Preview')} · ${hits.length} / ${mods.length}</strong><p>${hits.length?hits.slice(0,5).map(m=>E(m.title)).join(' · ')+(hits.length>5?' …':''):T('Aucun mod correspondant. Tu peux conserver ces critères pour plus tard.','No matches. You can save the rules for future imports.')}</p>`;
  }
  let pending=false;
  async function commit(remove){
   if(pending)return;
   const rule=data(),next=rules(),id=current||'smart:'+crypto.randomUUID();
   function fail(msg){errors.textContent=msg;errors.hidden=false;get('name').focus()}
   if(remove){
    if(!current||!confirm(T('Supprimer cette collection ? Tous les mods restent installés.','Delete this collection? All mods stay installed.')))return;
    delete next[id];
   }else{
    if(!rule.name)return fail(T('Indique un nom.','Enter a name.'));
    if(Object.entries(next).some(([k,v])=>k!==id&&lower(v.name)===lower(rule.name)))return fail(T('Ce nom est déjà utilisé.','That name is already in use.'));
    next[id]=rule;
   }
   pending=true;root.inert=true;
   try{
    await save31('smart319',next);
    if(remove){if(libraryGroup31===id)libraryGroup31=''}
    else{libraryGroup31=id;filter='Tous';search=''}
    if(root.isConnected&&root.closest('dialog')?.open)closeDlg();
    render();
   }catch(e){fail(e.message)}
   finally{root.inert=false;pending=false}
  }
  const initial=JSON.stringify(data());
  root.oninput=preview;
  root.onsubmit=e=>{e.preventDefault();commit(false)};
  if(get('pick'))get('pick').onchange=e=>{
   const before=initial,after=JSON.stringify(data());
   if(before!==after&&!confirm(T('Changer de collection sans enregistrer ?','Switch collections without saving?'))){get('pick').value=current;return}
   window.editor319(e.target.value);
  };
  if(current)get('removeGroup').onclick=()=>commit(true);
  get('resetRules').onclick=()=>{
   for(const key of Object.keys(empty))if(!['name','tags'].includes(key))get(key).value='';
   root.querySelectorAll('[name=tags]').forEach(x=>x.checked=false);
   preview();
  };
  preview();get('name').focus();
 };
})();

