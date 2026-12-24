'use strict';
(()=>{
let filter='all', cap=30, shown=[], locked=false;
const categories=()=>({all:tr('Tout','All'),unread:tr('Non lu','Unread'),updates:tr('Mises à jour','Updates'),news:tr('Catalogue','Catalog')});
const iso=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return s26localdate(d)};
const format=day=>new Date(day+'T12:00:00').toLocaleDateString(english()?'en-GB':'fr-FR',{month:'short',day:'numeric',year:'numeric'});
const followed=m=>!!(m&&(mark(m).fav||mark(m).wish||mods31(m.id).length));
function collect(){
 const today=iso(),list=[],opt=prefs31().alerts318||{},lead=opt.lead==='off'?-1:Number(opt.lead??1);
 const read=new Set(Array.isArray(opt.read)?opt.read:[]);
 const add=(category,key,id,title,text,date='')=>list.push({category,key,id,title,text,date,read:key.startsWith('app/')?!!update3?.seen:read.has(key)});
 if(journal3.invite13===true)add('community','invite13','','DokiShelf Discord',tr('Découvre des mods, propose tes idées et trouve de l’aide sur notre serveur anglophone.','Find your next mod, suggest a feature or get help from the community.'));
 if(update3?.available)add('updates','app/'+update3.version,'','DokiShelf '+update3.version,tr('Mise à jour du lanceur','Launcher update'));
 for(const m of state.mods){
  const u=m.mod_update;
  if(u?.state==='new')add('updates','v/'+m.id+'/'+u.available,m.id,m.title,tr('Version disponible','Version available')+' · '+(u.local||'?')+' → '+u.available)
 }
 for(const n of journal3.news||[]){
  const m=card31(n.id);
  if(!m||opt.followOnly&&!followed(m))continue;
  const history=journal3.history?.[n.id]||[],idx=history.findLastIndex(h=>h.at<=n.at);
  const old=history[idx-1]?.value,now=history[idx]?.value;
  let text=n.new?tr('Nouvelle fiche','New listing'):tr('Fiche modifiée','Listing changed');
  if(old&&now){
   const delta=now.map((v,i)=>v!==old[i]?[tr('Version','Version'),tr('Statut','Status'),tr('Sortie','Release')][i]+' · '+(i===1?releaseNames[v]||v:v||'—'):'').filter(Boolean);
   if(delta.length)text=delta.join(' / ')
  }
  add('news','n/'+n.id+'/'+n.at,n.id,m.title,text,s26localdate(new Date(n.at*1000)))
 }
 return list;
}
window.badge318=function(){
 const bell=$('#bell');if(!bell||!state.catalog)return;
 const count=collect().filter(x=>!x.read).length;
 bell.classList.toggle('dot3',count>0);bell.dataset.count=count>99?'99+':String(count);
 bell.title=tr('Notifications','Notifications')+' · '+count+tr(' non lues',' unread');bell.setAttribute('aria-label',bell.title)
};
function panel(){
 const items=collect(),unread=items.filter(x=>!x.read).length;
 const filtered=items.filter(x=>filter==='all'||filter==='unread'&&!x.read||x.category===filter);
 shown=filtered.slice(0,cap);
 const opt=prefs31().alerts318||{};
 const tabs=Object.entries(categories()).map(([k,t])=>`<button class="btn small" data-inbox="filter" data-key="${k}" aria-pressed="${filter===k}">${t}</button>`).join('');
 const rows=shown.map((x,i)=>x.key==='invite13'?'<article class="notice318 invite13"><div><strong>'+x.title+'</strong><span>'+x.text+'</span><a href="https://discord.gg/T9FUtDyJav" target="_blank" rel="noopener noreferrer" data-inbox="invite">'+tr('Rejoindre le serveur','Join the server')+' ↗</a></div><button class="btn small" data-inbox="dismiss" aria-label="'+tr('Masquer cette invitation','Dismiss invitation')+'">×</button></article>':`<article class="notice318 ${x.read?'read318':''}"><button data-inbox="open" data-n="${i}"><small>${categories()[x.category]}${x.date?' · '+esc(format(x.date)):''}</small><strong>${esc(x.title)}</strong><span>${esc(x.text)}</span></button><button class="btn small" data-inbox="read" data-n="${i}" aria-label="${x.read?tr('Marquer comme non lu','Mark unread'):tr('Marquer comme lu','Mark read')} · ${esc(x.title)}">${x.read?tr('Non lu','Unread'):tr('Lu','Read')}</button></article>`).join('');
 const html=`<div class="inbox318"><div class="row3">${tabs}</div><div class="row3"><strong>${unread} ${tr(unread===1?'non lue':'non lues','unread')}</strong>${unread?'<button class="btn small" data-inbox="all">'+tr('Tout marquer comme lu','Mark all read')+'</button>':''}</div>
 <details><summary>${tr('Réglages des alertes','Alert preferences')}</summary><label><input id="follow318" type="checkbox" ${opt.followOnly?'checked':''}> ${tr('Catalogue limité à mes favoris, souhaits et jeux installés','Only catalog alerts for my favorites, wishlist and installed games')}</label></details>
 <div class="notices318">${rows||'<p>'+tr('Aucune alerte dans cette catégorie.','Nothing here yet.')+'</p>'}${filtered.length>cap?'<button class="btn" data-inbox="more">'+tr('Voir la suite','Show more')+'</button>':''}</div></div>`;
 pop3('Notifications',html)
}
window.inbox318=()=>{filter='all';cap=30;panel()};
async function commit(change){
 await save31('alerts318',{...prefs31().alerts318,...change});
 window.badge318()
}
async function setRead(keys,on){
 if(on&&keys.includes('invite13')){
  await patch3('invite13',false);
  if(keys.length===1)return;
 }
 if(update3?.available&&keys.includes('app/'+update3.version))update3.seen=on;
 const list=collect(),old=prefs31().alerts318?.read,seen=new Set(Array.isArray(old)?old:[]);
 for(const k of keys)on?seen.add(k):seen.delete(k);
 const active=new Set(list.map(x=>x.key));
 await commit({read:[...seen].filter(k=>active.has(k)).slice(-1000)})
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-inbox]');if(!b||locked)return;
 locked=true;
 try{
  const k=b.dataset.inbox,item=shown[Number(b.dataset.n)],scroller=$('.notices318'),top=scroller?.scrollTop||0;

  if(k==='invite'||k==='dismiss')await setRead(['invite13'],true);
  if(k==='filter'){filter=b.dataset.key;cap=30}
  if(k==='more')cap+=30;
  if(k==='all')await setRead(collect().map(x=>x.key),true);
  if(k==='read')await setRead([item.key],!item.read);
  if(k==='open'){
   if(!item.read)await setRead([item.key],true);
   if(!item.id){pop3('DokiShelf',button3('fetch3',tr('Télécharger','Download')+' '+esc(update3.version)));return}
   const m=card31(item.id);
   if(!m){panel();return}
   if(getMod(item.id))editMod(item.id);else showCatalogInfo(m);
   return
  }
  if(!$('.inbox318'))return;
  panel();
  if(k!=='filter')$('.notices318').scrollTop=top;
  const selector=k==='read'?'[data-inbox="read"][data-n="'+b.dataset.n+'"]':'[data-inbox="filter"][data-key="'+filter+'"]';
  $(selector)?.focus({preventScroll:true})
 }catch(err){toast(err.message,true)}finally{locked=false}
});
document.addEventListener('change',async e=>{
 const el=e.target;
 if(el.id!=='follow318')return;
 try{
  await commit({followOnly:el.checked});
  if(!$('.inbox318'))return;
  panel();$('.inbox318 details').open=true;$('#'+el.id)?.focus()
 }catch(err){toast(err.message,true)}
});
if(state.catalog)window.badge318();
let last=iso();
setInterval(()=>{if(last!==iso()){last=iso();window.badge318();if($('.inbox318'))panel()}},30000);
})();
