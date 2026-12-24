'use strict';
(()=>{
 const defaults=()=>({q:'',game:'',period:'',from:'',to:'',status:'',min:'',max:'',notes:false});
 let filters=defaults(),page=0;
 const limit=20;
 const locale=()=>english()?'en-GB':'fr-FR';
 const pad=n=>String(n).padStart(2,'0');
 const iso=d=>d?[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-'):'';
 const dateOf=v=>Number.isFinite(v)&&v>0&&v<8640000000000?new Date(v*1000):null;
 const clock=d=>d?pad(d.getHours())+':'+pad(d.getMinutes()):'—';
 const statuses=()=>({starting:tr('Démarrage','Starting'),running:tr('En jeu','Running'),finished:tr('Terminée','Finished'),interrupted:tr('Interrompue','Interrupted'),crash:tr('Erreur','Crash'),unknown:tr('Inconnu','Unknown')});
 const note=id=>prefs31().sessionNotes319?.['s'+id]||'';
 const action=(key,label,id='')=>`<button class="btn" data-tl="${key}" data-sid="${esc(id)}">${esc(label)}</button>`;
 const titleOf=r=>String(r.title||tr('Titre inconnu','Unknown title'));
 function normalize(row){
   const start=dateOf(row.started),end=dateOf(row.ended);
   return {id:String(row.id),mid:String(row.mod_id||''),title:titleOf(row),search:norm31(titleOf(row)),
     start,end,day:iso(start),secs:Number.isFinite(row.seconds)?Math.max(0,Math.floor(row.seconds)):0,
     status:Object.hasOwn(statuses(),row.status)?row.status:'unknown'}
 }
 function bounds(f){
   const today=new Date(),start=new Date(today);
   if(f.period==='custom')return [f.from,f.to];
   if(!f.period)return ['',''];
   if(f.period==='month')start.setDate(1);
   if(f.period==='year')start.setMonth(0,1);
   if(f.period==='7'||f.period==='30')start.setDate(start.getDate()-Number(f.period)+1);
   return [iso(start),iso(today)]
 }
 function apply(rows,f){
   const [from,to]=bounds(f),terms=norm31(f.q).split(' ').filter(Boolean);
   return rows.filter(r=>(!f.game||r.mid===f.game)&&(!f.status||r.status===f.status)&&
      (!from||r.day>=from)&&(!to||r.day&&r.day<=to)&&
      (!f.min||r.secs>=Number(f.min)*60)&&(!f.max||r.secs<=Number(f.max)*60)&&
      (!f.notes||note(r.id))&&terms.every(t=>r.search.includes(t)))
 }
 function csvCell(value){
   let s=String(value??'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
   if(/^[=+\-@＝＋－＠]/.test(s.normalize('NFKC').replace(/[\s\p{Cf}]/gu,'')))s="'"+s;
   return '"'+s.replaceAll('"','""')+'"'
 }
 function csv(rows){
   const fields=[tr('Titre','Title'),tr('Début UTC','Start UTC'),tr('Fin UTC','End UTC'),tr('Durée (secondes)','Duration (seconds)'),tr('Statut','Status')];
   return '\ufeff'+[fields,...rows.map(r=>[r.title,r.start?.toISOString(),r.end?.toISOString(),r.secs,statuses()[r.status]])]
      .map(row=>row.map(csvCell).join(english()?',':';')).join('\r\n')+'\r\n'
 }
 function toolbar(rows){
   const games=new Map();
   for(const r of rows)if(r.mid&&!games.has(r.mid))games.set(r.mid,r.title);
   const options=[...games].sort((a,b)=>a[1].localeCompare(b[1],locale()));
   const seen=new Set(),dupes=new Set();
   for(const [,title] of options){if(seen.has(title))dupes.add(title);seen.add(title)}
   const input=(key,label,type='search',attributes='')=>`<label>${label}<input type="${type}" data-filter="${key}" value="${esc(filters[key])}" ${attributes}></label>`;
   const select=(key,label,values)=>`<label>${label}<select data-filter="${key}">${values.map(([id,text])=>`<option value="${esc(id)}" ${id===filters[key]?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
   const all=tr('Tous','All');
   return `<div class="tl-filters">
      ${input('q',tr('Rechercher un titre','Search titles'))}
      ${select('game','Mod',[['',all],...options.map(([id,name])=>[id,dupes.has(name)?name+' · '+id.slice(0,6):name])])}
      ${select('period',tr('Période','Period'),[['',tr('Tout le journal','All time')],['today',tr('Aujourd’hui','Today')],['7',tr('7 derniers jours','Last 7 days')],['30',tr('30 derniers jours','Last 30 days')],['month',tr('Ce mois','This month')],['year',tr('Cette année','This year')],['custom',tr('Dates précises','Custom dates')]])}
      ${select('status',tr('Statut','Status'),[['',all],...Object.entries(statuses())])}
      <div class="tl-dates" ${filters.period==='custom'?'':'hidden'}>${input('from',tr('Du','From'),'date')}${input('to',tr('Au inclus','Through'),'date')}</div>
      ${input('min',tr('Durée min. (min)','Min. duration (min)'),'number','min="0" step="1"')}
      ${input('max',tr('Durée max. (min)','Max. duration (min)'),'number','min="0" step="1"')}
      <label class="tl-check"><input type="checkbox" data-filter="notes" ${filters.notes?'checked':''}>${tr('Avec note privée','With private note')}</label>
      ${action('clear',tr('Réinitialiser','Reset'))}
   </div>`
 }
 function stats(rows,total){
   const duration=rows.reduce((n,r)=>n+r.secs,0),days=new Set(rows.map(r=>r.day).filter(Boolean)).size;
   const list=[[rows.length+' / '+total,'Sessions'],[formatTime(duration),tr('Temps de jeu','Play time')],[days,tr('Jours actifs','Active days')],[rows.length?formatTime(Math.round(duration/rows.length)):'—',tr('Durée moyenne','Average length')]];
   return `<dl class="tl-stats">${list.map(([n,t])=>`<div><dt>${t}</dt><dd>${n}</dd></div>`).join('')}</dl>`
 }
 function renderRows(rows){
    let day=null;
    return rows.map(r=>{
      const header=day===r.day?'':`<h3>${r.start?r.start.toLocaleDateString(locale(),{dateStyle:'full'}):tr('Date inconnue','Unknown date')}</h3>`;
      day=r.day;
      const end=r.end?(iso(r.end)===r.day?clock(r.end):r.end.toLocaleString(locale(),{dateStyle:'short',timeStyle:'short'})):'';
      const hasNote=!!note(r.id);
      return header+`<article class="tl-entry">
       <div class="tl-hours">${clock(r.start)}${end?' – '+esc(end):''}</div>
       <div class="tl-title"><strong translate="no">${esc(r.title)}</strong><small class="tl-state tl-${r.status}">${statuses()[r.status]}</small></div>
       <span>${formatTime(r.secs)}</span>
       ${action('note',hasNote?tr('Lire ma note','View note'):tr('Ajouter une note','Add note'),r.id)}
      </article>`
    }).join('')
 }
 function editNote(r,done){
   const old=note(r.id);
   pop3(r.title,`<div class="tl-editor"><p>${esc(r.start?.toLocaleString(locale())||'—')} · ${formatTime(r.secs)}</p>
    <label>${tr('Note privée de cette session','Private session note')}<textarea maxlength="1500" rows="7" translate="no">${esc(old)}</textarea></label>
    <small>${tr('Conservée dans ce profil et ses sauvegardes. Exclue du CSV.','Stored in this profile and its backups. Excluded from CSV.')}</small>
    <div>${old?action('erase',tr('Supprimer la note','Delete note')):''}${action('save',tr('Enregistrer','Save'))}</div></div>`);
   const editor=dialogBody.querySelector('.tl-editor'),field=editor.querySelector('textarea');
   field.focus();
   editor.onclick=async e=>{
     const b=e.target.closest('[data-tl]');if(!b||editor.dataset.pending)return;
     const erase=b.dataset.tl==='erase';
     const value=erase?'':field.value.trim();
     if(!value&&old&&!confirm(tr('Effacer cette note ?','Delete this note?')))return;
     const updated={...(prefs31().sessionNotes319||{})},key='s'+r.id;
     if(value)updated[key]=value;else delete updated[key];
     editor.dataset.pending='1';field.disabled=true;
     try{
       await save31('sessionNotes319',updated);
       if(editor.isConnected&&dialog.open)closeDlg();
       done();toast(tr('Journal mis à jour','Journal updated'))
     }catch(error){toast(error.message,true)}
     finally{delete editor.dataset.pending;field.disabled=false}
   }
 }
 window.timeline319=async()=>{
    const shell=document.createElement('section');shell.className='tl319';
    shell.innerHTML=`<p role="status">${tr('Ouverture du journal…','Opening journal…')}</p>`;
    content.replaceChildren(shell);
    let rows;
    try{
       const data=await request('/api/timeline');
       if(!shell.isConnected)return;
       rows=data.sessions.map(normalize)
    }catch(error){
       if(!shell.isConnected)return;
       shell.innerHTML=`<p role="alert">${esc(error.message)}</p>${action('refresh',tr('Réessayer','Retry'))}`;
       shell.querySelector('button').onclick=window.timeline319;return
    }
    let filtered=[];
    function build(){
       shell.innerHTML=`<header><div><h2>${tr('Journal des sessions','Session journal')}</h2><p>${tr('Dates locales de début de session. Le CSV reprend toutes les sessions filtrées, sans les notes.','Local session start dates. The CSV includes all filtered sessions without notes.')}</p></div>
       <div>${action('refresh',tr('Actualiser','Refresh'))}${action('csv',tr('Exporter CSV','Export CSV'))}</div></header>
       ${toolbar(rows)}<div class="tl-results"></div>`;
       paint()
    }
    function paint(){
       let error='';
       if(filters.period==='custom'&&filters.from&&filters.to&&filters.from>filters.to)error=tr('La date de début doit précéder la fin.','Start date must not follow end date.');
       if([filters.min,filters.max].some(x=>Number(x)<0)||filters.max&&Number(filters.min)>Number(filters.max))error=tr('Vérifie les durées minimale et maximale.','Check minimum and maximum durations.');
       filtered=error?[]:apply(rows,filters);
       const pages=Math.max(1,Math.ceil(filtered.length/limit));page=Math.min(pages-1,Math.max(page,0));
       const start=page*limit;
       shell.querySelector('[data-tl=csv]').disabled=!filtered.length;
       const block=shell.querySelector('.tl-results');
       block.innerHTML=`<div aria-live="polite">${error?`<p role="alert">${error}</p>`:stats(filtered,rows.length)}</div>`+
       (filtered.length?`<div class="tl-pages"><span>${start+1}–${Math.min(start+limit,filtered.length)} / ${filtered.length}</span>${action('prev',tr('Précédente','Previous'))}<strong>${page+1} / ${pages}</strong>${action('next',tr('Suivante','Next'))}</div>
       <div class="tl-list">${renderRows(filtered.slice(start,start+limit))}</div>`:error?'':`<p>${rows.length?tr('Aucune session ne correspond à ces filtres.','No sessions match these filters.'):tr('Ta première session apparaîtra ici après un lancement depuis la bibliothèque.','Your first session will appear here when you launch a mod from your library.')}</p>`);
       if(filtered.length){
         block.querySelector('[data-tl=prev]').disabled=!page;
         block.querySelector('[data-tl=next]').disabled=page===pages-1
       }
    }
    shell.oninput=e=>{
       const el=e.target,k=el.dataset.filter;
       if(!k)return;
       filters[k]=el.type==='checkbox'?el.checked:el.value;
       if(k==='period')shell.querySelector('.tl-dates').hidden=el.value!=='custom';
       page=0;paint()
    };
    shell.onclick=e=>{
       const b=e.target.closest('[data-tl]');if(!b)return;
       const k=b.dataset.tl;
       if(k==='clear'){filters=defaults();page=0;build();shell.querySelector('input').focus()}
       if(k==='refresh')window.timeline319();
       if(k==='csv'&&filtered.length)downloadBlob(new Blob([csv(filtered)],{type:'text/csv;charset=utf-8'}),'DokiShelf-sessions-'+iso(new Date())+'.csv');
       if(k==='note')editNote(rows.find(r=>r.id===b.dataset.sid),()=>{if(shell.isConnected)paint()});
       if(k==='next'||k==='prev'){
         page+=k==='next'?1:-1;paint();
         const bar=shell.querySelector('.tl-pages');(bar.querySelector(`[data-tl="${k}"]:enabled`)||bar.querySelector(':enabled'))?.focus();bar.scrollIntoView({block:'nearest'})
       }
    };
    build()
 }
})();
