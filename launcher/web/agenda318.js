'use strict';
(() => {
 const T=tr,E=esc,locale=()=>english()?'en-GB':'fr-FR';
 const pad=n=>String(n).padStart(2,'0');
 const iso=d=>[d.getFullYear().toString().padStart(4,'0'),pad(d.getMonth()+1),pad(d.getDate())].join('-');
 const now=()=>iso(new Date()),parse=d=>new Date(d+'T12:00:00');
 const valid=d=>typeof d==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(d)&&iso(parse(d))===d;
 const dayName=d=>parse(d).toLocaleDateString(locale(),{dateStyle:'full'});
 const order=(a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,locale());
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function records(){
  const rows=new Map();
  for(const m of state.catalog||[])rows.set(m.id,{m,id:m.id,title:m.title,source:'catalog-info',alias:[]});
  for(const m of state.mods||[]){
   const link=rows.get(m.linked_id);
   if(link){link.alias.push(m.title);link.installed=true}
   else rows.set(m.id,{m,id:m.id,title:m.title,installed:true,source:'edit',alias:[]});
  }
  return [...rows.values()];
 }
 window.plans318=()=>records().map(({id,title,m})=>({id,title,date:mark(m)?.date})).filter(x=>valid(x.date)).sort(order);
 // RFC 5545. Fold on UTF-8 boundaries. The continuation space counts as one octet.
 function calendarFile(events){
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
  const encode=s=>String(s).replace(/\\/g,'\\\\').replace(/\r\n|[\r\n]/g,'\\n').replace(/[,;]/g,'\\$&').replace(/[\x00-\x1f\x7f]/g,'');
  const utf8=new TextEncoder();
  function fold(line){
   let width=0,out='';
   for(const c of line){let n=utf8.encode(c).length;if(width+n>75){out+='\r\n ';width=1}out+=c;width+=n}
   return out;
  }
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DokiShelf//Reading calendar 3.1//EN','CALSCALE:GREGORIAN'];
  for(const e of events){
   lines.push('BEGIN:VEVENT','UID:'+e.type+'-'+encodeURIComponent(e.id)+'@dokishelf.local','DTSTAMP:'+stamp,
   'DTSTART;VALUE=DATE:'+e.date.replaceAll('-',''),'DURATION:P1D','TRANSP:TRANSPARENT',
   'SUMMARY:'+encode((e.type==='plan'?T('Lecture','Reading'):T('Sortie','Release'))+' · '+e.title),'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Blob([lines.map(fold).join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'});
 }
 let selected=now();
 let pending='';
 window.upcoming318=()=>{
  const today=now(),next=plans318().filter(x=>x.date>=today).slice(0,3);
  if(!next.length)return '';
  return heading3(T('Prochaines lectures','Next reads'),go31('calendar',T('Calendrier','Calendar')+ic('next')))+
   '<div class="next318">'+next.map(p=>{
    const installed=getMod(p.id)||mods31(p.id)[0];
    const date=p.date===today?T('Aujourd’hui','Today'):parse(p.date).toLocaleDateString(locale(),{weekday:'short',day:'numeric',month:'short'});
    return `<article><button data-schedule318="${E(p.id)}"><small>${E(date)}</small><strong>${E(p.title)}</strong></button><button class="btn" data-action="${installed?'launch':'catalog-info'}" data-id="${E(installed?.id||p.id)}">${installed?installed.running?T('Reprendre','Resume'):T('Jouer','Play'):T('Fiche','Details')}</button></article>`
   }).join('')+'</div>';
 };
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-schedule318]');if(!b)return;
  const m=card31(b.dataset.schedule318);if(!m)return;
  const open=()=>{pending=m.id;selected=valid(mark(m).date)?mark(m).date:now();navigate('calendar')};
  if(dialog.open){dialog.addEventListener('close',open,{once:true});closeDlg()}else open()
 });
 window.agenda318=()=>{
  const root=document.createElement('section');root.id='ag318';root.setAttribute('translate','no');
  content.replaceChildren(root);
  let rows=records(),byId=new Map(rows.map(r=>[r.id,r])),editId='',busy=false;
  const releases=[],unknown=[];
  for(const r of rows){
   const info=r.m.sheet_info||r.m.catalog_info||{};
   if(valid(info.release_date))releases.push({...r,type:'release',date:info.release_date});
   else if(['Future','TBD'].includes(info.release_label)||r.m.status==='In Development')unknown.push(r);
  }
  releases.sort(order);
  const plans=()=>plans318().map(e=>({...byId.get(e.id),...e,type:'plan'}));
  const btn=(act,label,value='',extra='')=>`<button type="button" class="btn" data-ag="${act}" data-key="${E(value)}" ${extra}>${label}</button>`;
  const link=r=>`<button class="ag-link" data-action="${r.source}" data-id="${E(r.id)}">${E(r.title)}</button>`;
  const q=s=>root.querySelector(s);
  function changeMonth(n){
   const d=parse(selected),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);
   d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));
   goto(iso(d));
  }
  function goto(d){if(!valid(d))return;selected=d;paint();q('[data-ag="day"][aria-pressed=true]')?.focus({preventScroll:true})}
  function eventRow(r){
   return `<div class="ag-row"><span class="ag-${r.type}">${r.type==='plan'?T('Lecture','Reading'):T('Sortie','Release')}</span>${link(r)}${btn('plan',r.type==='plan'?T('Modifier','Edit'):T('Planifier','Plan'),r.id)}</div>`;
  }
  function paint(){
   const month=selected.slice(0,7),d=parse(selected),first=parse(month+'-01'),n=new Date(d.getFullYear(),d.getMonth()+1,0).getDate(),offset=(first.getDay()+6)%7;
   const all=plans(),pub=releases.filter(x=>x.date.startsWith(month)),personal=all.filter(x=>x.date.startsWith(month)),events=[...personal,...pub].sort(order),today=now();
   const title=d.toLocaleDateString(locale(),{month:'long',year:'numeric'});
   const weekdays=Array.from({length:7},(_,i)=>new Date(2024,0,i+1).toLocaleDateString(locale(),{weekday:'short'}));
   const days=Array.from({length:n},(_,i)=>{
    const date=month+'-'+pad(i+1),p=personal.filter(x=>x.date===date).length,r=pub.filter(x=>x.date===date).length;
    const label=dayName(date)+' · '+T('Lectures','Readings')+' '+p+' · '+T('Sorties','Releases')+' '+r;
    return `<button class="ag-day" data-ag="day" data-key="${date}" aria-label="${E(label)}" aria-pressed="${date===selected}" tabindex="${date===selected?0:-1}" ${date===today?'aria-current="date"':''} ${!i?'style="grid-column:'+(offset+1)+'"':''}><b>${i+1}</b><span>${p?'<i class="ag-plan">'+p+'</i>':''}${r?'<i class="ag-release">'+r+'</i>':''}</span></button>`;
   }).join('');
   const dayEvents=events.filter(x=>x.date===selected);
   const monthly=events.map(x=>`<div class="ag-item">${btn('jump',x.date.slice(8),x.date,'aria-label="'+E(dayName(x.date))+'"')}${eventRow(x)}</div>`).join('');
   const future=releases.filter(x=>x.date>=today),past=releases.filter(x=>x.date<today).reverse();
   const next=future[0];
   const archive=(title,count,group)=>`<details data-period="${group}" class="ag-panel"><summary>${title} · ${count}</summary><div></div></details>`;
   root.innerHTML=`
    <div class="ag-head"><h2 aria-live="polite">${E(title)}</h2><div class="ag-actions">${btn('prev','‹','','aria-label="'+T('Mois précédent','Previous month')+'"')}${btn('today',T('Aujourd’hui','Today'))}${btn('next','›','','aria-label="'+T('Mois suivant','Next month')+'"')}<input type="month" aria-label="${T('Aller au mois','Go to month')}" value="${month}" min="1000-01" max="9999-12"></div></div>
    <div class="ag-split"><div class="ag-panel">
     <div class="ag-grid" role="group" aria-label="${E(title)}">${weekdays.map(x=>'<small>'+x+'</small>').join('')}${days}</div>
     <div class="ag-key"><span class="ag-plan">${T('Lectures','Readings')} · ${personal.length}</span><span class="ag-release">${T('Sorties','Releases')} · ${pub.length}</span></div>
    </div><aside class="ag-panel"><h3 aria-live="polite">${dayName(selected)}</h3>
     ${dayEvents.map(eventRow).join('')||'<p>'+T('Journée libre. Choisis une lecture dans ta bibliothèque ou le catalogue.','A free day. Choose a read from your library or the catalog.')+'</p>'}
     <div class="ag-actions">${btn('search','＋ '+T('Planifier une lecture','Plan a reading'))}</div>
     <div id="ag-editor"></div>
     ${next?'<hr><small>'+T('Prochaine sortie datée','Next dated release')+'</small>'+btn('jump',E(next.title)+' · '+next.date,next.date):''}
    </aside></div>
    <details class="ag-panel" ${events.length?'open':''}><summary>${T('Ce mois-ci','This month')} · ${events.length}</summary>${monthly||'<p>'+T('Aucune date. Choisis un jour pour planifier une lecture.','No dates. Choose a day to plan a reading.')+'</p>'}${pub.length?btn('icsRelease',T('Exporter les sorties du mois (.ics)','Export monthly releases (.ics)')):''}</details>
    <details class="ag-panel"><summary>${T('Toutes mes lectures','All my reading plans')} · ${all.length}</summary>
    ${all.length?btn('icsPlan',T('Exporter mes lectures (.ics)','Export my plans (.ics)')):'<p>'+T('Aucune lecture programmée.','No readings scheduled.')+'</p>'}
    ${all.map(x=>'<div class="ag-item">'+btn('jump',x.date,x.date)+eventRow(x)+'</div>').join('')}</details>
    ${archive(T('Toutes les sorties à venir','Upcoming releases'),future.length,'future')}
    ${archive(T('Historique des sorties','Release history'),past.length,'past')}
    <details class="ag-panel"><summary>${T('Sorties à confirmer','Release dates pending')} · ${unknown.length}</summary>
    ${unknown.map(x=>'<div class="ag-row">'+link(x)+btn('plan',T('Planifier','Plan'),x.id)+'</div>').join('')||'<p>'+T('Aucune annonce en attente.','No pending announcements.')+'</p>'}</details>`;
  }
  root.addEventListener('toggle',e=>{
   const box=e.target;
   if(!box.open||!box.dataset.period||box.querySelector('.ag-item'))return;
   const today=now(),items=box.dataset.period==='future'?releases.filter(x=>x.date>=today):releases.filter(x=>x.date<today).reverse();
   let index=0;
   const more=()=>{
    const parent=box.querySelector('div');
    parent.querySelector('.ag-more')?.remove();
    const part=items.slice(index,index+30);
    parent.insertAdjacentHTML('beforeend',part.map(x=>'<div class="ag-item">'+btn('jump',x.date,x.date)+eventRow(x)+'</div>').join('')||'<p>'+T('Aucune sortie datée.','No dated releases.')+'</p>');
    index+=part.length;
    if(index<items.length){
     const b=document.createElement('button');b.className='btn ag-more';b.textContent=T('Afficher la suite','Show more');b.onclick=more;parent.append(b)
    }
   };more()
  },true);
  function editor(id){
   const r=byId.get(id),box=q('#ag-editor');editId=id;
   if(!r){
    box.innerHTML=`<label>${T('Titre ou auteur','Title or author')}<input type="search" autocomplete="off"></label><div id="ag-found"></div>`;
    q('#ag-editor input').focus();search('');return;
   }
   const date=mark(r.m)?.date;
   box.innerHTML=`<form><strong>${E(r.title)}</strong><label>${T('Ma date de lecture','My reading date')}<input type="date" required min="1000-01-01" max="9999-12-31" value="${valid(date)?date:selected}"></label>
    <div class="ag-actions"><button class="btn primary" type="submit">${T('Enregistrer','Save')}</button>${valid(date)?btn('remove',T('Supprimer ma date','Remove my date')):''}${btn('cancel',T('Annuler','Cancel'))}</div></form>`;
   q('input[type=date]').focus();
  }
  function search(s){
   const query=norm31(s);
   const results=rows.map(x=>({...x,rank:scoreSearch31(x.m,query)||(x.alias.some(t=>norm31(t).includes(query))?4:0)})).filter(x=>x.rank).sort((a,b)=>b.rank-a.rank||Number(b.installed||0)-Number(a.installed||0));
   q('#ag-found').innerHTML=`<small role="status">${Math.min(12,results.length)} / ${results.length} ${T('résultats','results')}</small>`+results.slice(0,12).map(x=>btn('plan',E(x.title)+'<small>'+E([x.installed?T('Installé','Installed'):T('Catalogue','Catalog'),x.m.author||x.m.metadata?.author,mark(x.m)?.date].filter(Boolean).join(' · '))+'</small>',x.id)).join('');
  }
  async function save(date){
   if(busy||!byId.has(editId)||date&&!valid(date))return;
   busy=true;root.inert=true;
   try{await patch3('date',date,editId);if(!root.isConnected)return;goto(date||selected);toast(date?T('Lecture programmée.','Reading scheduled.'):T('Date retirée.','Date removed.'))}
   catch(e){toast(e.message,true)}
   finally{root.inert=false;busy=false}
  }
  root.onchange=e=>{if(e.target.type==='month')goto(e.target.value+'-01')};
  root.oninput=e=>{if(e.target.type==='search')search(e.target.value)};
  root.onsubmit=e=>{e.preventDefault();save(q('input[type=date]').value)};
  root.onkeydown=e=>{
   if(!e.target.matches('[data-ag=day]'))return;
   const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
   if(delta){e.preventDefault();const d=parse(selected);d.setDate(d.getDate()+delta);goto(iso(d))}
   if(['PageUp','PageDown'].includes(e.key)){e.preventDefault();changeMonth(e.key==='PageUp'?-1:1)}
  };
  root.onclick=e=>{
   const b=e.target.closest('[data-ag]');if(!b)return;
   const {ag,key}=b.dataset;
   if(ag==='prev'||ag==='next')changeMonth(ag==='prev'?-1:1);
   if(ag==='today')goto(now());
   if(ag==='jump'||ag==='day'){goto(key);if(ag==='jump')root.scrollIntoView({block:'start'})}
   if(ag==='plan'||ag==='search'){editor(key);q('#ag-editor').scrollIntoView({block:'nearest'})}
   if(ag==='cancel'){q('#ag-editor').replaceChildren();q('[data-ag=search]').focus()}
   if(ag==='remove'&&confirm(T('Retirer uniquement la date de lecture ?','Remove the reading date only?')))save('');
   if(ag==='icsPlan')downloadBlob(calendarFile(plans()),'DokiShelf-plans.ics');
   if(ag==='icsRelease')downloadBlob(calendarFile(releases.filter(x=>x.date.startsWith(selected.slice(0,7)))),'DokiShelf-'+selected.slice(0,7)+'.ics');
  };
  paint();
  if(pending&&byId.has(pending)){editor(pending);q('#ag-editor').scrollIntoView({block:'nearest'})}
  pending='';
 };
})();

