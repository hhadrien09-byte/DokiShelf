'use strict';
// A postcard is data only. Author names and descriptions never become commands or URLs.
const circleLocal31=(()=>{
 const format='DokiShelf.Circle.1';
 const kinds=['profile','collection','review','club','submission','report'];
 const label=k=>({
   profile:tr('Profil','Profile'),collection:'Collection',review:tr('Avis et vote','Review & vote'),
   club:tr('Défi de lecture','Reading challenge'),submission:tr('Proposition de mod','Mod submission'),
   report:tr('Signalement','Issue report'),mine:tr('Mes cartes','My cards'),
   inbox:tr('Reçues','Received'),creators:tr('Équipes','Creators')
 })[k];
 let page='mine',pending=null,author='',draft='',writing=false;
 const own=()=>prefs31().circleCards||[],inbox=()=>prefs31().circleInbox||[];
 const cat=id=>byCat31.get(id);
 const txt=(v,n,min=1)=>typeof v==='string'&&v.trim().length>=min&&v.length<=n&&!/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(v);
 function valid(card){
   const check=ok=>{if(!ok)throw Error(tr('Format de carte invalide ou incompatible.','Invalid or unsupported card format.'))};
   const shape=(obj,keys)=>{check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k)))};
   check(card&&kinds.includes(card.kind));
   const extra={profile:['favorites','ratings'],review:['mod','score','spoilers'],collection:['name','items'],club:['name','items','deadline'],submission:['name','team','page'],report:['mod','category']};
   shape(card,['format','kind','alias','text',...extra[card.kind]]);
   check(card.format===format&&txt(card.alias,48)&&!card.alias.includes('\n')&&txt(card.text,1600,['submission','report'].includes(card.kind)?1:0));
   const key=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(id)&&!['constructor','prototype','__proto__'].includes(id);
   const score=v=>Number.isFinite(v)&&v>=0&&v<=10;
   const items=(arr,min)=>check(Array.isArray(arr)&&arr.length>=min&&arr.length<=80&&new Set(arr).size===arr.length&&arr.every(key));
   if('name' in card)check(txt(card.name,150));
   if('mod' in card)check(key(card.mod));
   if('items' in card)items(card.items,1);
   if(card.kind==='profile'){
     items(card.favorites,0);check(Array.isArray(card.ratings)&&card.ratings.length<=80);
     for(const r of card.ratings){shape(r,['mod','score']);check(score(r.score))}
     items(card.ratings.map(r=>r.mod),0)
   }
   if(card.kind==='review')check(score(card.score)&&typeof card.spoilers==='boolean');
   if(card.kind==='club')check(typeof card.deadline==='string'&&/^\d{4}-\d\d-\d\d$/.test(card.deadline)&&Number.isFinite(Date.parse(card.deadline))&&new Date(card.deadline).toISOString().slice(0,10)===card.deadline);
   if(card.kind==='submission'){
     check(txt(card.team,120)&&txt(card.page,600)&&/^https:\/\/[^/\s?#]+(?:[/#?]|$)/.test(card.page)&&!/\s/.test(card.page));
     const u=new URL(card.page);check(u.protocol==='https:'&&u.hostname.includes('.')&&!u.username&&!u.password&&!u.port)
   }
   if(card.kind==='report')check(['link','metadata','other'].includes(card.category));
   check(new TextEncoder().encode(JSON.stringify(card,null,2)).length<=65536);
   return card
 }
 const title=id=>cat(id)?.title||id;
 const items=ids=>ids.map(id=>cat(id)?btn31('info',esc(title(id)),id):`<span>${esc(id)}</span>`).join('');
 const ratings=()=>{
    const seen=new Map();
    for(const m of state.mods)if(m.linked_id&&Number.isFinite(m.rating))seen.set(m.linked_id,m.rating);
    return [...seen].map(([mod,score])=>({mod,score}))
 };
 const fav=()=>state.catalog.filter(m=>mark(m).fav).map(m=>m.id);
 const stamp=(k,who)=>`<div class="cir-stamp"><b>${esc(label(k))}</b><span translate="no">${esc(who)}</span></div>`;
 const titleOf=c=>c.name||(c.mod?title(c.mod):c.alias);
 function body(c){
   let more='';
   if(c.kind==='profile'){
      const mine=new Set(fav()),local=new Map(ratings().map(r=>[r.mod,r.score]));
      const shared=c.favorites.filter(id=>mine.has(id)),common=c.ratings.filter(r=>local.has(r.mod));
      more=`<p>${tr('Favoris communs','Shared favorites')} · ${shared.length} / ${c.favorites.length}</p><div class="cir-links">${items(shared)}</div>
       <details><summary>${tr('Tous les favoris partagés','All shared favorites')} · ${c.favorites.length}</summary><div class="cir-links">${items(c.favorites)}</div></details>
       <details><summary>${tr('Notes en commun','Rated by both')} · ${common.length}</summary>
       ${c.ratings.map(r=>`<p>${esc(title(r.mod))} · ${r.score} / 10 · ${tr('Moi','Me')} ${local.get(r.mod)??'—'}</p>`).join('')}</details>`
   }else if(c.kind==='club'||c.kind==='collection'){
     if(c.kind==='club'){
       const done=c.items.filter(id=>state.mods.some(m=>m.linked_id===id&&m.status==='Terminé')).length;
       more=`<p>${tr('Échéance','Deadline')} · ${esc(c.deadline)} · ${done} / ${c.items.length} ${tr('terminés','finished')}</p><progress value="${done}" max="${c.items.length}"></progress>`
     }
     more+=`<div class="cir-links">${items(c.items)}</div>`
   }else if(c.kind==='submission')more=`<p>${esc(c.team)}</p><code>${esc(c.page)}</code>`;
   else if(c.kind==='report')more=`<p>${esc(categories()[c.category])}</p>`+items([c.mod]);
   else more=`<b>${c.score} / 10</b> ${items([c.mod])}`;
   const note=`<p class="cir-text" translate="no">${esc(c.text)}</p>`;
   return stamp(c.kind,c.alias)+`<h3 translate="no">${esc(titleOf(c))}</h3>`+(c.spoilers?`<details><summary>${tr('Afficher les spoilers','Reveal spoilers')}</summary>${note}</details>`:note)+more
 }
 function categories(){return {link:tr('Lien indisponible','Broken link'),metadata:tr('Fiche incorrecte','Incorrect details'),other:tr('Autre','Other')}}
 function picker(key,rows,selected=''){
   return `<select id="cir-${key}">${rows.map(([id,text])=>`<option value="${esc(id)}" ${selected===id?'selected':''}>${esc(text)}</option>`).join('')}</select>`
 }
 const btn=(k,text,id='',cls='')=>btn31('cir-'+k,text,id,cls);
 function compose(kind,id){
   if(!kinds.includes(kind))return;
   const field=(title,html)=>`<label>${title}${html}</label>`;
   const input=(key,n,type='text')=>`<input id="cir-${key}" type="${type}" maxlength="${n}" autocomplete="off">`;
   const check=(key,text)=>`<label class="cir-check"><input id="cir-${key}" type="checkbox">${text}</label>`;
   const rows=state.catalog.map(m=>[m.id,m.title]).sort((a,b)=>a[1].localeCompare(b[1]));
   let extra='';
   if(kind==='profile')extra=check('fav',tr('Inclure mes favoris du catalogue','Include catalog favorites')+' · '+fav().length)+check('rated',tr('Inclure mes notes liées au catalogue','Include catalog ratings')+' · '+ratings().length)+`<small>${tr('80 titres maximum par liste. Les notes privées écrites restent exclues.','Maximum 80 per list. Private written notes stay excluded.')}</small>`;
   if(['collection','club','submission'].includes(kind))extra+=field(tr('Titre','Title'),input('name',150));
   if(['review','report'].includes(kind))extra+=field('Mod',picker('mod',rows,id));
   if(kind==='review')extra+=field(tr('Note sur 10','Score out of 10'),picker('score',Array.from({length:11},(_,n)=>[String(n),n+' / 10']),'8'))+check('spoilers',tr('Contient des spoilers','Contains spoilers'));
   if(kind==='report')extra+=field(tr('Problème','Issue'),picker('category',Object.entries(categories())));
   if(kind==='submission')extra+=field(tr('Équipe','Team'),input('team',120))+field(tr('Page publique HTTPS (texte uniquement)','Public HTTPS page (plain text only)'),input('page',600,'url'));
   if(kind==='club')extra+=field(tr('Échéance','Deadline'),input('deadline',10,'date'));
   if(['club','collection'].includes(kind)){
      const collections=state.studio?.collections||[];
      extra+=field(tr('Sélection initiale','Starting selection'),picker('seed',[['','—'],['fav',tr('Favoris','Favorites')],...collections.map(c=>[c.id,c.name])]))+
        field(tr('Filtrer les titres','Filter titles'),input('filter',90,'search'))+`<div id="cir-list">${rows.map(([i,t])=>`<label class="cir-check"><input type="checkbox" value="${esc(i)}">${esc(t)}</label>`).join('')}</div><small id="cir-count" role="status">0 / 80</small>`
   }
   draft=kind;
   pop3(label(kind),`<div class="cir-form"><p>${tr('Brouillon local. Aucun envoi automatique.','Local draft. Nothing is sent automatically.')}</p>${field(tr('Pseudonyme public','Public alias'),input('alias',48))}${extra}
   ${field(tr('Message à partager','Message to share'),'<textarea id="cir-text" rows="3" maxlength="1600"></textarea>')}
   ${btn('preview',tr('Prévisualiser','Preview'),'','primary')}</div>`);
   const get=k=>dialogBody.querySelector('#cir-'+k);
   if(get('seed')){
     const boxes=[...get('list').querySelectorAll('input')];
     const count=()=>get('count').textContent=boxes.filter(b=>b.checked).length+' / 80';
     get('list').onchange=count;
     get('filter').oninput=e=>boxes.forEach(b=>b.parentElement.hidden=!norm31(b.parentElement.textContent).includes(norm31(e.target.value)));
     get('seed').onchange=e=>{
       const c=state.studio?.collections?.find(x=>x.id===e.target.value);
       const selected=new Set(e.target.value==='fav'?fav():state.mods.filter(x=>c?.mods.includes(x.id)).map(x=>x.linked_id));
       boxes.forEach(b=>b.checked=selected.has(b.value));count()
     }
   }
   get('alias').focus()
 }
 function readForm(){
   const el=k=>dialogBody.querySelector('#cir-'+k),val=k=>el(k).value.trim();
   const c={format,kind:draft,alias:val('alias'),text:val('text')};
   for(const k of ['name','deadline','mod','team','page','category'])if(el(k))c[k]=val(k);
   if(!c.alias)throw Error(tr('Indique ton pseudonyme.','Enter your alias.'));
   if(el('list'))c.items=[...el('list').querySelectorAll('input:checked')].map(b=>b.value);
   if(el('fav')){c.favorites=el('fav').checked?fav():[];c.ratings=el('rated').checked?ratings():[]}
   if(el('score')){c.score=+val('score');c.spoilers=el('spoilers').checked}
   return valid(c)
 }
 function preview(card,mode){
   pending={card:valid(card),mode};
   const file=mode==='export',receive=mode==='import';
   const html=`<div class="cir-preview"><p>${receive?tr('Contenu externe non authentifié. Aucun fichier de jeu ne sera installé.','Unverified external content. No game files will be installed.'):tr('Voici toutes les données de cette carte. Vérifie le texte et les titres avant de continuer.','This is everything in this card. Check the message and titles before continuing.')}</p>
   <article class="cir-card">${body(card)}</article>
   <details><summary>JSON · ${tr('contenu exact','exact contents')}</summary><pre>${esc(JSON.stringify(card,null,2))}</pre></details>
   <div class="cir-links">${mode==='draft'?btn('back',tr('Modifier','Edit')):''}${btn('confirm',file?tr('Télécharger le JSON','Download JSON'):receive?tr('Importer dans Reçues','Import to Received'):tr('Conserver sur cet appareil','Save on this device'),'','primary')}</div></div>`;
   if(mode==='draft'){
     const form=dialogBody.querySelector('.cir-form');
     form.hidden=true;form.insertAdjacentHTML('afterend',html);
     dialogBody.querySelector('[data-cmd=cir-confirm]').focus()
   }else pop3(tr('Aperçu de la carte','Card preview'),html)
 }
 async function receive(file){
   if(!file||file.size>65536||!/\.json$/i.test(file.name))throw Error(tr('Choisis un JSON de 64 Kio maximum.','Choose a JSON file up to 64 KiB.'));
   let c;
   try{c=valid(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())))}
   catch{throw Error(tr('Carte non reconnue. Vérifie le fichier et sa version.','Unknown card. Check the file and its version.'))}
   if(view==='circle'&&!dialog.open)preview(c,'import')
 }
 function creators(){
   const following=prefs31().authors||[],names=[...new Set(state.catalog.map(x=>x.author).filter(Boolean))].sort((a,b)=>Number(following.includes(b))-Number(following.includes(a))||a.localeCompare(b));
   if(!names.includes(author))author=names[0];
   if(!author)return '';
   const rows=state.catalog.filter(m=>m.author===author);
   const tags=[...new Set(rows.flatMap(r=>r.genres||[]))].slice(0,8);
   return `<section class="cir-card"><label>${tr('Équipe du catalogue','Catalog team')}${picker('creator',names.map(n=>[n,(following.includes(n)?'✓ ':'')+n]),author)}</label>
   <h2 translate="no">${esc(author)}</h2><p>${esc(tags.join(' · '))}</p>
   <div class="cir-links">${btn('follow',following.includes(author)?tr('Ne plus suivre','Unfollow'):tr('Suivre cette équipe','Follow team'),'','primary')}${btn31('author',tr('Parcourir les fiches','Browse listings'),rows[0].id)}</div>
   <h3>${rows.length} ${tr('titres au catalogue','catalog titles')}</h3><div class="cir-links">${items(rows.map(r=>r.id))}</div>
   </section>`
 }
 function tally(){
   const votes=new Map();
   for(const c of [...own(),...inbox()])if(c.kind==='review'){
     const map=votes.get(c.mod)||new Map();
     if(!map.has(c.alias.toLowerCase()))map.set(c.alias.toLowerCase(),c.score);
     votes.set(c.mod,map)
   }
   if(!votes.size)return '';
   return `<details class="cir-card"><summary>${tr('Votes locaux · un avis par pseudonyme et titre, sans identité vérifiée','Local votes · one review per alias and title, no identity verification')}</summary>
   ${[...votes].map(([mid,v])=>`<p>${esc(title(mid))} · ${([...v.values()].reduce((a,b)=>a+b,0)/v.size).toFixed(1)} / 10 · ${v.size} ${tr('avis','reviews')}</p>`).join('')}</details>`
 }
 function render(){
    const which=page==='mine'?'circleCards':'circleInbox',records=prefs31()[which]||[];
    const heading=tr('Le courrier du club','Club mail');
    const empty=page==='mine'?tr('Commence par un avis, une collection ou un défi. Chaque carte reste privée jusqu’à son export.','Start with a review, collection or challenge. Cards stay private until you export them.'):tr('Ouvre la carte JSON d’un ami pour comparer vos lectures ou rejoindre son défi.','Open a friend’s JSON card to compare favorites or join a challenge.');
    content.innerHTML=`<div class="cir-wrap">
     <header class="cir-heading"><div><h2>${heading}</h2><p>${tr('Échanges par fichiers JSON. Aucun compte, aucun envoi automatique.','Exchange JSON files. No account or automatic uploads.')}</p></div>
     <div class="cir-links">${btn('file',tr('Importer une carte','Import card'))}<input type="file" id="cir-file" accept=".json,application/json" hidden>${btn('create',tr('Écrire une carte','Write a card'),'','primary')}</div></header>
     <div class="cir-links">${['mine','inbox','creators'].map(k=>btn('page',esc(label(k))+' · '+(k==='mine'?own().length:k==='inbox'?inbox().length:prefs31().authors?.length||0),k,page===k?'cir-active':'')).join('')}</div>
     ${page==='creators'?creators():tally()+`<div class="cir-grid">${records.length?records.map((c,i)=>`<article class="cir-card">${body(c)}<footer class="cir-links">${page==='mine'?btn('export',tr('Aperçu et export','Preview & export'),i):''}${btn('remove',tr('Retirer','Remove'),i)}</footer></article>`).join(''):`<div class="cir-card cir-empty"><h3>${esc(label(page))}</h3><p>${empty}</p><div class="cir-links">${page==='mine'?kinds.map(k=>btn('new',esc(label(k)),k)).join(''):btn('file',tr('Choisir un fichier','Choose file'))}</div></div>`}</div>`}
    </div>`;
    const input=content.querySelector('#cir-file');
    input.onchange=()=>{const file=input.files[0];input.value='';if(file)receive(file).catch(e=>toast(e.message,true))};
    const selector=content.querySelector('#cir-creator');
    if(selector)selector.onchange=()=>{author=selector.value;render();content.querySelector('#cir-creator').focus()}
 }
 async function confirmAction(){
   if(writing||!pending)return;
   writing=true;
   try{
     const {card,mode}=pending;
     valid(card);
     if(mode==='export'){
       const url=URL.createObjectURL(new Blob([JSON.stringify(card,null,2)],{type:'application/json'}));
       const a=document.createElement('a');
       a.href=url;a.download='DokiShelf-'+card.kind+'.json';document.body.append(a);a.click();a.remove();
       setTimeout(()=>URL.revokeObjectURL(url),20000)
     }else{
       const imported=mode==='import',key=imported?'circleInbox':'circleCards',old=prefs31()[key]||[];
       if(old.length>=100)throw Error(tr('100 cartes maximum. Retire une ancienne carte.','Limit of 100 cards. Remove an older card.'));
       if(old.some(row=>JSON.stringify(row)===JSON.stringify(card)))throw Error(tr('Carte déjà présente.','Card already saved.'));
       await save31(key,[card,...old]);page=imported?'inbox':'mine'
     }
     pending=null;closeDlg();
     if(view==='circle')render();
     if(mode!=='export')toast(tr('Carte conservée localement.','Card saved locally.'))
   }finally{writing=false}
 }
 async function action(k,id){
   if(k==='report'){compose('report',id);return true}
   if(!k.startsWith('cir-'))return false;
   switch(k.slice(4)){
    case 'page':if(['mine','inbox','creators'].includes(id)){page=id;render()}break;
    case 'file':content.querySelector('#cir-file').click();break;
    case 'create':pop3(tr('Choisir une carte','Choose card type'),`<div class="cir-links">${kinds.map(kind=>btn('new',label(kind),kind)).join('')}</div>`);break;
    case 'new':compose(id);break;
    case 'preview':preview(readForm(),'draft');break;
    case 'back':dialogBody.querySelector('.cir-preview').remove();dialogBody.querySelector('.cir-form').hidden=false;pending=null;break;
    case 'confirm':await confirmAction();break;
    case 'export':preview(own()[Number(id)],'export');break;
    case 'remove':{
     const key=page==='mine'?'circleCards':'circleInbox',rows=prefs31()[key]||[];
     if(rows[Number(id)]&&confirm(tr('Retirer cette carte locale ?','Remove this local card?'))){await save31(key,rows.filter((_,i)=>i!==Number(id)));render()}break
    }
    case 'follow':{
      const names=prefs31().authors||[];
      await save31('authors',names.includes(author)?names.filter(a=>a!==author):[...names,author]);
      syncEdition();render();break
    }
   }
   return true
 }
 return {render,action}
})();
function circle31(){circleLocal31.render()}
async function circleAction31(k,id,b){return circleLocal31.action(k,id,b)}

