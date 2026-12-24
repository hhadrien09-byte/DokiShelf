'use strict';
(() => {
 const T=tr,E=esc, D=document;
 const tabs=()=>({profile:T('Profil','Profile'),notebook:T('Carnet','Notebook'),stats:T('Statistiques','Statistics')});
 const extras=()=>({rewind:T('Bilan annuel','Year in review'),capsules:'Capsules',routes:'Routes',elo:T('Duels Elo','Elo duels')});
 const drafts=new Map();
 let month=-1,editing='',page='profile',mid='',year=new Date().getFullYear(),slide=0,autoplay=false,timer,duel=[],pending=false;
 const prefs=(key,fallback={})=>prefs31()['mem'+key]??fallback;
 const list=key=>{let v=prefs(key,[]);return Array.isArray(v)?v.filter(x=>x&&typeof x==='object'):[]};
 const save=async(key,value)=>{
  if(new Blob([JSON.stringify(value)]).size>490000)throw Error(T('Espace rempli. Exporte une copie avant de réduire tes entrées.','Storage full. Export a copy before trimming entries.'));
  await save31('mem'+key,value);
 };
 const id=()=>crypto.randomUUID(), mods=()=>state.mods||[], mod=key=>mods().find(m=>m.id===key);
 const done=m=>m.status==='Terminé',secs=m=>Math.max(0,+m.play_seconds||0);
 const total=(xs,f)=>xs.reduce((a,x)=>a+f(x),0);
 const fmt=n=>!n?'0 min':n<60?Math.round(n)+' s':(n>=3600?Math.floor(n/3600)+' h ':'')+Math.floor(n%3600/60)+' min';
 const local=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const today=()=>local(new Date());
 const date=s=>new Date(s).toLocaleDateString(english()?'en-GB':'fr-FR',{year:'numeric',month:'short',day:'numeric'});
 const button=(act,txt,value='',primary=false)=>`<button type="button" class="btn${primary?' primary':''}" data-mem="${act}" data-key="${E(value)}">${txt}</button>`;
 const submit=txt=>`<button class="btn primary" type="submit">${txt}</button>`;
 const row=(a,b)=>`<div class="me-row"><span>${a}</span><b>${b}</b></div>`;
 const card=(title,body,hint='')=>`<section class="me-card"><h3>${title}</h3>${hint?`<p>${hint}</p>`:''}${body}</section>`;
 const field=(l,c)=>`<label class="me-field"><span>${l}</span>${c}</label>`;
 const opt=(key,label,current)=>`<option value="${E(key)}"${String(current)===String(key)?' selected':''}>${E(label)}</option>`;
 const select=(k,xs,v)=>`<select name="${k}">${xs.map(([key,label])=>opt(key,label,v)).join('')}</select>`;
 const pick=(k,all='',value=mid,xs=mods())=>field('Mod',select(k,[...(all?[['',all]]:[]),...xs.map(m=>[m.id,m.title])],value));
 const empty=()=>`<p>${T('Importe un mod dans ta bibliothèque pour commencer.','Import a mod into your library to get started.')}</p>`;
 const metric=(title,val)=>`<div><small>${title}</small><strong>${E(val)}</strong></div>`;
 const grid=items=>`<div class="me-grid">${items.join('')}</div>`;
 const form=(k,html)=>`<form data-form="${k}">${html}</form>`;
 const nick=()=>prefs('Identity').nick||state.vault_profile?.name||T('Mon profil','My profile');
 const safeText=x=>`<span translate="no">${E(x)}</span>`;
 const rated=xs=>xs.filter(m=>typeof m.rating==='number').sort((a,b)=>b.rating-a.rating);
 const abandoned=()=>mods().filter(m=>!done(m)&&prefs('Stops')[m.id]);
 function best(xs,k,byTime=false){
  const groups=new Map();
  for(const m of xs){
   const value=m.metadata?.[k],labels=Array.isArray(value)?value:[value];
   for(const label of new Set(labels)){
    if(typeof label!=='string'||!label.trim()||(byTime?!secs(m):typeof m.rating!=='number'))continue;
    let v=groups.get(label)||{name:label,count:0,value:0};v.count++;v.value+=byTime?secs(m):m.rating;groups.set(label,v);
   }
  }
  return [...groups.values()].map(v=>({...v,score:byTime?v.value:v.value/v.count})).sort((a,b)=>b.score-a.score||b.count-a.count)[0];
 }
 function globalStats(){
  const all=mods(),finished=all.filter(done),timed=finished.filter(secs),first=best(all,'genres'),n=all.length;
  return {played:fmt(total(all,secs)),count:finished.length,rate:n?Math.round(100*finished.length/n)+'%':'—',avg:timed.length?fmt(total(timed,secs)/timed.length):'—',genre:first?.name||'—'};
 }
 function profileData(){
  const g=globalStats(),identity=prefs('Identity');
  const metrics=[[T('Temps de jeu','Playtime'),g.played],[T('Terminés','Completed'),g.count],[T('Complétion','Completion'),g.rate],[T('Genre favori','Favorite genre'),g.genre]];
  return {name:nick(),motto:identity.motto||'',metrics};
 }
 function profile(){
  const p=profileData();
  const edit=form('identity',field(T('Pseudonyme','Name'),`<input type="text" name="nick" required maxlength="36" value="${E(p.name)}">`)+field(T('Signature','Signature'),`<input type="text" name="motto" maxlength="80" value="${E(p.motto)}">`)+submit(T('Sauvegarde auto','Autosave')));
  const picks=rated(mods()).filter(m=>!window.reading43?.hidden(m)).slice(0,4);
  return `<section class="me-pass"><div>${window.play40?.avatar()||''}<h2>${safeText(p.name)}</h2>${p.motto?'<p>'+safeText(p.motto)+'</p>':''}</div>
    <div class="me-metrics">${p.metrics.map(x=>metric(...x)).join('')}</div></section>
    <details class="identity43"><summary>${T('Modifier ou exporter mon profil','Edit or export profile')}</summary>
    <div class="me-grid">${edit}<section>${window.play40?.portrait()||''}<div class="me-line">${button('png',T('Exporter en PNG','Export PNG'))}${button('json',T('Exporter en JSON','Export JSON'))}</div></section></div></details>`+
    (picks.length?`<section class="picks43"><h3>${T('Mes meilleures notes','My highest ratings')}</h3>${picks.map(m=>`<button data-action="edit" data-id="${E(m.id)}">${art(m,'mini31')}<strong>${safeText(m.title)}</strong><span>${m.rating}/10</span></button>`).join('')}</section>`:'');
 }
 function yearData(){
  let years=state.studio?.years||{},days=Object.entries(state.studio?.days||{}).filter(([d,n])=>d.startsWith(year+'-')&&n>0).sort();
  const y=years[year]||{},months=Array(12).fill(0);
  for(const [d,n] of days)months[Number(d.slice(5,7))-1]+=n;
  const max=Math.max(...months);
  return {days,months,rows:[[T('Temps de jeu','Playtime'),fmt(y.seconds||0)],[T('Jours actifs','Active days'),days.length],['Sessions',y.sessions||0],[T('Mods joués','Mods played'),y.mods||0],[T('Fins de lecture','Completions'),y.completed||0],[T('Mois le plus actif','Most active month'),max?new Date(year,months.indexOf(max),1).toLocaleDateString(english()?'en':'fr',{month:'long'}):'—']]};
 }
 function period(){
  const ys=Array.from(new Set([new Date().getFullYear(),...Object.keys(state.studio?.years||{}).map(Number)])).sort((a,b)=>b-a);
  return `<div class="me-line">${field(T('Année','Year'),select('year',ys.map(y=>[y,y]),year))}</div>`;
 }
 function rewind(){
  let data=yearData(),[title,val]=data.rows[slide];
  return period()+`<section class="me-rewind" style="--me-turn:${slide*19}deg"><small>DokiShelf Rewind · ${year}</small><div class="me-big" aria-live="${autoplay?'off':'polite'}"><strong>${E(val)}</strong><h2>${title}</h2></div>
  <div class="me-pages">${data.rows.map(([l],i)=>`<button aria-label="${E(l)}" aria-pressed="${slide===i}" data-mem="slide" data-key="${i}">${i+1}</button>`).join('')}</div></section>
  <div class="me-line">${button('auto',autoplay?T('Pause','Pause'):T('Lire le récap','Play recap'),'',true)}${button('png',T('Exporter le récap PNG','Export recap PNG'))}${button('json',T('Exporter en JSON','Export JSON'))}</div>`+
   card(T('Mon année','My year'),`<div class="me-metrics">${data.rows.map(x=>metric(...x)).join('')}</div>`,T('Les sessions datées et les dates de fin alimentent ce récap.','This recap uses dated sessions and completion dates.'));
 }
 function artwork(){
  const data=page==='rewind'?{name:'Rewind '+year,motto:nick(),metrics:yearData().rows}:profileData();
  const canvas=D.createElement('canvas');canvas.width=1440;canvas.height=920;const c=canvas.getContext('2d');
  const gradient=c.createLinearGradient(0,0,1440,920);
  gradient.addColorStop(0,'#2c2142');gradient.addColorStop(1,'#563053');c.fillStyle=gradient;c.fillRect(0,0,1440,920);
  c.fillStyle='#ffb3cb';c.fillRect(89,0,70,164);c.fillStyle='#352341';c.beginPath();c.moveTo(89,164);c.lineTo(124,130);c.lineTo(159,164);c.fill();
  function line(text,x,y,size,color,width=1190){
   c.fillStyle=color;c.font='600 '+size+'px "Segoe UI",sans-serif';
   let value=String(text);if(c.measureText(value).width>width){while(value.length&&c.measureText(value+'…').width>width)value=value.slice(0,-1);value+='…'}
   c.fillText(value,x,y);
  }
  line('DokiShelf',190,105,47,'#ffd3e3');line(data.name,90,286,94,'#fff7fa');line(data.motto,94,356,38,'#f5d6e5');
  for(const [i,[label,value]] of data.metrics.entries()){
   const x=94+i%2*668,y=454+Math.floor(i/2)*145;
   c.fillStyle='#ffffff36';c.fillRect(x,y-44,587,2);
   line(label,x,y,30,'#f9bdd3',580);line(value,x,y+69,54,'#ffffff',574);
  }
  return canvas;
 }
 function stats(){
  const g=globalStats(),all=mods(),y=yearData(),time=state.studio?.days||{},now=new Date(),stop=prefs('Stops'),paused=abandoned();
  const months=y.months.map((_,i)=>[i,new Date(year,i,1).toLocaleDateString(english()?'en':'fr',{month:'long'})]);
  if(month===-1)month=y.days.length?Number(y.days.at(-1)[0].slice(5,7))-1:year===now.getFullYear()?now.getMonth():0;
  if(!(month>=0&&month<12))month=0;
  const recent=Array.from({length:new Date(year,month+1,0).getDate()},(_,i)=>local(new Date(year,month,i+1)));
  const monthPicker=field(T('Mois du graphique','Chart month'),select('month',months,month));
  const monthLabels=months.map(([,name])=>`<small>${E(name.slice(0,3))}</small>`).join('');
  const max=Math.max(1,...recent.map(d=>time[d]||0));
  const graph=y.months[month]?recent.map(d=>`<i style="height:${Math.max(2,100*(time[d]||0)/max)}%" title="${d} · ${fmt(time[d])}"></i>`).join(''):'<p>'+T('Aucune session ce mois-ci.','No sessions this month.')+'</p>';
  let map='',start=new Date(year,0,1),offset=(start.getDay()+6)%7;
  for(let i=0;i<offset;i++)map+='<i></i>';
  for(let d=start;d.getFullYear()===year;d=new Date(year,d.getMonth(),d.getDate()+1)){
   const k=local(d),n=Number(time[k])||0;
   map+=`<i style="--me-tint:${n?Math.min(100,30+Math.round(n/160)):7}%" title="${k} · ${fmt(n)}"></i>`;
  }
  const scores=([label,k,t])=>{let v=best(all,k,t);return row(label,v?safeText(v.name)+' · '+(t?fmt(v.score):v.score.toFixed(1)+'/10')+' ('+v.count+')':'—')};
  const firsts=Object.keys(state.studio?.years||{}).sort().map(k=>[k,best(all.filter(m=>m.personal?.completed_date?.startsWith(k+'-')),'genres')]).filter(([,v])=>v).map(([k,v])=>row(E(k),safeText(v.name)+' · '+v.score.toFixed(1)+'/10')).join('');
  const unknown=all.filter(m=>!done(m)&&!stop[m.id]&&!m.estimate?.minutes).length;
  const remaining=all.filter(m=>!done(m)&&!stop[m.id]&&m.estimate?.minutes);
  const longest=y.days.slice().sort((a,b)=>b[1]-a[1])[0];
  const sessions=(state.sessions||[]).filter(r=>r.seconds>0&&local(new Date(r.started*1000)).startsWith(year+'-'));
  const ranks=xs=>xs.map(m=>row(safeText(m.title),m.rating+'/10')).join('')||'—';
  const history=xs=>xs.map(r=>row(date(r.started*1000)+' · '+safeText(mod(r.mod_id)?.title||r.title),fmt(r.seconds))).join('')||'—';
  const reasons=new Map();
  for(const m of paused){let reason=stop[m.id];reasons.set(reason,(reasons.get(reason)||0)+1)}
  const active=all.filter(m=>!done(m));
  const why={pace:T('Rythme','Pacing'),story:T('Scénario','Story'),tech:T('Technique','Technical issue'),time:T('Manque de temps','Lack of time'),other:T('Autre','Other')};
  return period()+card(T('Mes jours de lecture','My reading days'),`<div class="me-months" aria-hidden="true">${monthLabels}</div><div class="me-heat" aria-hidden="true">${map}</div><details><summary>${y.days.length} ${T('jours actifs','active days')}</summary>${y.days.map(([k,n])=>row(E(k),fmt(n))).join('')}</details><div class="me-line">${monthPicker}<strong>${fmt(y.months[month])}</strong></div><div class="me-chart" aria-hidden="true">${graph}</div>`+row(recent[0],recent.at(-1))+row(T('Record du jour','Best day'),longest?E(longest[0])+' · '+fmt(longest[1]):'—')+row(T('Session record, toutes années','Longest session, all years'),fmt(state.studio?.longest_session)),T('Une case par jour, du lundi au dimanche. Les barres détaillent la durée par jour du mois choisi.','One square per day, Monday to Sunday. Bars show daily time for the selected month.'))+
  grid([card(T('Sessions les plus longues','Longest sessions'),history(sessions.slice().sort((a,b)=>b.seconds-a.seconds).slice(0,5)),T('Parmi les 250 sessions récentes.','From the latest 250 sessions.')),card(T('Chronologie','Timeline'),`<details><summary>${sessions.length} sessions</summary>${history(sessions.slice().sort((a,b)=>a.started-b.started))}</details>`,T('Parmi les 250 sessions récentes.','From the latest 250 sessions.'))])+
  '<h2>'+T('Toute la bibliothèque','Entire library')+'</h2>'+
  grid([card(T('Progression','Progress'),row(T('Taux de complétion','Completion rate'),g.rate)+row(T('Durée moyenne des mods terminés','Mean playtime of completed mods'),g.avg)+row(T('Temps restant estimé','Estimated time left'),remaining.length?fmt(total(remaining,m=>Math.max(0,m.estimate.minutes*60-secs(m)))):'—')+row(T('Durées inconnues','Unknown durations'),unknown),T('Moyenne des durées enregistrées non nulles. Les abandons sont exclus du temps restant.','Average of nonzero recorded times. Time left excludes dropped mods.')),
  card(T('Affinités','Preferences'),[[T('Personnage le plus joué','Most played character'),'characters',true],[T('Personnage le mieux noté','Highest rated character'),'characters'],[T('Auteur favori','Favorite developer'),'author'],[T('Genre favori','Favorite genre'),'genres']].map(scores).join(''),T('Chaque mod compte pour chaque personnage ou genre associé. Notes moyennes et effectifs entre parenthèses.','Each mod counts for every listed character and genre. Mean ratings with sample sizes in parentheses.')),
  card(T('Mes meilleures expériences','Best experiences'),ranks(rated(all).slice(0,10))),
  card(T('Mes goûts au fil du temps','How my tastes changed'),firsts||'—',T('Genre le mieux noté selon l’année de fin et les notes actuelles.','Highest-rated genre by year of completion, using current ratings.'))])+
  card(T('Abandons déclarés','Reported drops'),[...reasons.entries()].map(([key,n])=>row(E(why[key]),n)).join('')+paused.map(m=>row(safeText(m.title),button('resume',T('Reprendre','Resume'),m.id))).join('')+(active.length?form('stop',pick('mod','',mid,active)+field(T('Motif','Reason'),select('reason',Object.entries(why)))+submit(T('Marquer comme abandonné','Mark dropped'))):'—'),T('Ce repère personnel ne change ni le statut ni les sauvegardes.','This personal flag leaves status and saves unchanged.'));
 }

 function notes(capsule){
  const key=capsule?'Capsules':'Notes',entries=list(key),shown=entries.filter(n=>!mid||n.mod===mid);
  const active=!capsule&&entries.find(n=>n.id===editing);
  return pick('filter',T('Tous les mods','All mods'))+grid([
   card(capsule?T('Lettre à mon futur moi','Letter to my future self'):active?T('Modifier une page','Edit entry'):T('Nouvelle page','New page'),
    form('write',pick('mod',T('Sans mod','No mod'),active?active.mod:mid)+(capsule?field(T('À partir du','Open on'),`<input type="date" name="when" required min="${today()}">`):field(T('Rubrique','Category'),select('kind',kinds(),active?.kind)))+
    field(T('Texte privé','Private text'),'<textarea required name="body" maxlength="4000" rows="6">'+E(active?.body||'')+'</textarea>')+submit(capsule?T('Sceller','Seal'):active?T('Enregistrer','Save'):T('Ajouter','Add'))+(active?button('cancelEdit',T('Annuler','Cancel')):'')),
    capsule?T('Masqué jusqu’à la date locale choisie, sans chiffrement.','Hidden until the selected local date. Stored unencrypted.'):T('Tes pages restent dans ton profil.','Your entries stay in your profile.')),
   card(T('Archives personnelles','Personal archive'),shown.map(n=>{
    const locked=capsule&&n.when>today();
    return `<article class="me-page"><small>${safeText(mod(n.mod)?.title||n.title)} · ${capsule?E(n.when):E(Object.fromEntries(kinds())[n.kind])} · ${date(n.at)}${Number.isFinite(n.playSeconds)?' · '+T('En jeu','In game')+' '+fmt(n.playSeconds):''}</small>
    ${locked?'<p>'+T('Lettre scellée','Sealed letter')+'</p>':`<details><summary>${T('Lire','Read')}</summary><p translate="no">${E(n.body)}</p></details>`}
    <div class="me-line">${capsule?'':button('edit',T('Modifier','Edit'),n.id)}${button('remove',T('Supprimer','Delete'),n.id)}</div></article>`;
   }).join('')||'—' )])+button('private',T('Exporter ces archives privées en JSON','Export these private entries as JSON'));
 }
 const kinds=()=>[['journal',T('Journal','Diary')],['quote',T('Citation','Quote')],['poem',T('Poème','Poem')],['theory',T('Théorie','Theory')]];
 function routes(){
  if(!mod(mid))return empty();
  const nodes=list('Tree').filter(n=>n.mod===mid);
  function branch(parent,depth=0){
   const kids=nodes.filter(n=>n.parent===parent);
   if(!kids.length||depth>32)return '';
   return '<ul>'+kids.map(n=>`<li><div class="me-line"><label><input type="checkbox" name="visited" value="${E(n.id)}" ${n.seen?'checked':''}> ${safeText(n.text)}</label>${n.ending?'<small>'+T('Fin','Ending')+'</small>':''}${nodes.some(child=>child.parent===n.id)?'':button('trim',T('Retirer','Remove'),n.id)}</div>${branch(n.id,depth+1)}</li>`).join('')+'</ul>';
  }
  return pick('filter')+card(T('Mon arbre de choix','My decision tree'),form('node',field(T('Depuis','From'),select('parent',[['',T('Début','Start')],...nodes.filter(n=>!n.ending).map(n=>[n.id,n.text])]))+
   field(T('Choix ou étape','Choice or step'),'<input type="text" name="text" required maxlength="110">')+`<label><input name="ending" type="checkbox"> ${T('Fin','Ending')}</label>`+submit(T('Ajouter','Add')))+
   `<div class="me-tree">${branch('')}</div>`+row(T('Étapes vues','Steps seen'),nodes.filter(n=>n.seen).length+' / '+nodes.length),
   T('Suivi manuel. Coche les étapes rencontrées. Retire les feuilles avant leurs parents.','Manual tracking. Check steps you have seen. Remove leaves before their parents.'));
 }
 function elo(){
  const all=mods().filter(done),league=prefs('League'),scores=league.scores||{};
  if(all.length<2)return card(T('Tournoi Elo','Elo tournament'),T('Termine au moins deux mods pour commencer.','Complete at least two mods to start.'));
  if(!duel.every(k=>all.some(m=>m.id===k))||duel.length!==2){
   const order=all.slice().sort((a,b)=>(scores[a.id]?.n||0)-(scores[b.id]?.n||0)||Math.abs(1000-(scores[a.id]?.v||1000))-Math.abs(1000-(scores[b.id]?.v||1000)));
   let a=order[0],b=order.slice(1).sort((a,b)=>(scores[a.id]?.n||0)-(scores[b.id]?.n||0))[Math.floor(Math.random()*Math.min(3,all.length-1))];
   duel=[a.id,b.id];
  }
  return card(T('Quelle histoire gardes-tu en mémoire ?','Which story stays with you?'),grid(duel.map(k=>button('vote',safeText(mod(k).title),k)))+
   '<div class="me-line">'+button('skip',T('Autre duel','Another duel'))+button('undo',T('Annuler le dernier vote','Undo last vote'))+'</div>',
   T('Mods terminés uniquement. Chaque duel ajuste les scores Elo à partir de 1 000, avec un facteur K de 32. Tes notes restent intactes.','Completed mods only. Elo starts at 1,000 with a K factor of 32. Ratings stay unchanged.'))+
   card(T('Classement','Leaderboard'),all.slice().sort((a,b)=>(scores[b.id]?.v??1000)-(scores[a.id]?.v??1000)).map(m=>row(safeText(m.title),Math.round(scores[m.id]?.v??1000)+' · '+(scores[m.id]?.n||0)+' '+T('duels','duels'))).join(''));
 }
 function redraw(focus){
  clearTimeout(timer);
  if(!D.getElementById('mem31'))return;
  const root=D.getElementById('mem31');
  root.innerHTML=`<nav class="me-line" aria-label="${T('Espace lecteur','Reader space')}">${Object.entries({...tabs(),...(extras()[page]?{[page]:extras()[page]}:{})}).map(([k,l])=>`<button class="btn" type="button" data-mem="tab" data-key="${k}" aria-pressed="${page===k}">${l}</button>`).join('')}</nav>`+
   (page==='stats'?'<div class="me-line">'+button('tab',extras().rewind,'rewind')+button('tab',extras().elo,'elo')+'</div>':page==='notebook'?'<div class="me-line">'+button('tab','Capsules','capsules')+button('tab','Routes','routes')+'</div>':'')+
   ({profile,rewind,stats,notebook:()=>notes(false),capsules:()=>notes(true),routes,elo})[page]();
  const draft=drafts.get(page);
  if(draft){
   const f=root.querySelector('form[data-form=write]');
   if(f)for(const [k,v] of Object.entries(draft))if(f.elements.namedItem(k))f.elements.namedItem(k).value=v;
  }
  if(focus)root.querySelector(focus)?.focus({preventScroll:focus!=='[name=body]'});
  if(page==='rewind'&&autoplay)timer=setTimeout(()=>{const active=root.contains(D.activeElement);if(slide<5)slide++;else autoplay=false;redraw(active?'[data-mem=auto]':undefined)},3600);
 }
 function move(tab,key){
  page=Object.hasOwn({...tabs(),...extras()},tab)?tab:'profile';mid=key||'';
  if(page==='routes'&&!mod(mid))mid=mods()[0]?.id||'';
  autoplay=false;slide=0;duel=[];
 }
 async function act(a,k,f={}){
  const logKey=page==='capsules'?'Capsules':'Notes';
  if(a==='tab')move(k,['routes','notebook','capsules'].includes(page)?mid:'');
  if(a==='month')month=Number(k);
  if(a==='year'){month=-1;year=Number(k);slide=0;autoplay=false}
  if(a==='slide'){slide=Number(k);autoplay=false}
  if(a==='auto'){autoplay=!autoplay;if(slide===5&&autoplay)slide=0}
  if(a==='filter')mid=k;
  if(a==='identity'){
   if(!f.nick.trim())throw Error(T('Indique ton pseudonyme.','Enter your pen name.'));
   await save('Identity',{nick:f.nick.trim(),motto:f.motto.trim()});
  }

  if(a==='stop'||a==='resume'){
   const stops={...prefs('Stops')};if(a==='resume')delete stops[k];else stops[f.mod]=f.reason;
   await save('Stops',stops);
  }
  if(a==='edit'||a==='cancelEdit'){
   if(drafts.has(page)&&!confirm(T('Ignorer le brouillon en cours ?','Discard the current draft?')))return;
   drafts.delete(page);editing=a==='edit'?k:'';
  }
  if(a==='write'){
   if(!f.body.trim())throw Error(T('Texte requis.','Enter some text.'));
   const entries=list(logKey),newRow={...f,title:mod(f.mod)?.title||''};
   if(page==='notebook'&&editing){
    if(!entries.some(n=>n.id===editing))throw Error(T('Page introuvable.','Entry not found.'));
    await save(logKey,entries.map(n=>n.id===editing?{...n,...newRow,edited:Date.now()}:n));editing='';
   }else await save(logKey,[{...newRow,id:id(),at:Date.now()},...entries]);
   drafts.delete(page);mid=f.mod;
  }
  if(a==='remove'&&confirm(T('Supprimer cette page ?','Delete this entry?'))){await save(logKey,list(logKey).filter(n=>n.id!==k));if(editing===k){editing='';drafts.delete(page)}}
  if(a==='node'){
   let n=f.parent;
   for(let i=0;n;i++){if(i>=32)throw Error(T('Profondeur maximale atteinte.','Maximum depth reached.'));n=list('Tree').find(x=>x.id===n)?.parent}
   if(!f.text.trim())throw Error(T('Indique une étape.','Enter a step.'));
   await save('Tree',[...list('Tree'),{id:id(),mod:mid,parent:f.parent,text:f.text,ending:!!f.ending,seen:false}]);
  }
  if(a==='visited'||a==='trim')await save('Tree',a==='trim'?list('Tree').filter(n=>n.id!==k):list('Tree').map(n=>n.id===k?{...n,seen:!n.seen}:n));
  if(a==='skip'){
   const alternate=mods().filter(m=>done(m)&&!duel.includes(m.id));
   duel=alternate.length?[duel[1],alternate[Math.floor(Math.random()*alternate.length)].id]:[...duel].reverse();
  }
  if(a==='vote'){
   const scores={...prefs('League').scores},other=duel.find(x=>x!==k),win=scores[k]||{v:1000,n:0},lost=scores[other]||{v:1000,n:0};
   const delta=32*(1-1/(1+10**((lost.v-win.v)/400)));
   scores[k]={v:win.v+delta,n:win.n+1};scores[other]={v:lost.v-delta,n:lost.n+1};
   await save('League',{scores,previous:{[k]:win,[other]:lost}});duel=[];
  }
  if(a==='undo'){
   const league=prefs('League');
   if(!league.previous)throw Error(T('Aucun vote à annuler.','No vote to undo.'));
   await save('League',{scores:{...league.scores,...league.previous}});duel=[];
  }
  if(a==='png'){
   const filename='DokiShelf-'+page+'.png';
   artwork().toBlob(blob=>blob?downloadBlob(blob,filename):toast(T('Export impossible.','Export failed.'),true),'image/png');return;
  }
  if(a==='private'||a==='json'){
   if(a==='private'&&!confirm(T('Exporter toutes les pages de cette rubrique, même les lettres scellées, en texte clair ?','Export every entry in this section including sealed letters as plain text?')))return;
   const data=a==='private'?list(logKey):page==='rewind'?{year,name:nick(),metrics:yearData().rows}:profileData();
   downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'DokiShelf-'+page+'.json');return;
  }
  redraw(a==='tab'?'[aria-pressed=true]':a==='auto'?'[data-mem=auto]':a==='edit'?'[name=body]':['year','month','filter'].includes(a)?'[name='+a+']':undefined);
 }
 async function run(...args){
  if(pending)return;
  pending=true;
  try{await act(...args)}catch(e){toast(e.message,true)}finally{pending=false}
 }
 window.memoriesView=(tab='profile',modId='')=>{
  move(tab,modId);
  content.innerHTML='<div id="mem31" translate="no"></div>';
  const root=D.getElementById('mem31');
  root.onclick=e=>{const b=e.target.closest('[data-mem]');if(b)run(b.dataset.mem,b.dataset.key)};
  root.onchange=e=>{const f=e.target;if(['visited','filter','year','month'].includes(f.name))run(f.name,f.value)};
  root.oninput=e=>{const f=e.target.form;if(f?.dataset.form==='write')drafts.set(page,Object.fromEntries(new FormData(f)))};
  root.onsubmit=e=>{e.preventDefault();run(e.target.dataset.form,'',Object.fromEntries(new FormData(e.target)))};
  redraw();
 };
})();

