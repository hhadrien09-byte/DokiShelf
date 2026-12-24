'use strict';
/* DokiMatch — catalogue metadata only. The text field is parsed in memory. */
(()=>{
 const t=tr,e=esc,characters=['Sayori','Yuri','Natsuki','Monika'];
 const moods=[
  ['Romance','Une romance','Romance','romance|romantique|romantic|amour|love|dating'],
  ['Comédie','Rire','Something funny','comedie|comedy|laugh|funny|rire|rigoler|drole|humour|humor|amusant|marrant'],
  ['Vie quotidienne','Se détendre','Unwind','vie quotidienne|slice of life|cozy|cosy|chill|detendre|relax|relaxing|gentle|douce|calme|paisible|leger|legere|wholesome'],
  ['Mystère','Une énigme','A mystery','mystere|mystery|mysterieux|enquete|enigme|puzzle'],
  ['Horreur','Frissonner','Get scared','horreur|horror|frissonner|frissons?|peur|scary|scare|creepy'],
  ['Drame','Être ému','Something moving','drama|drame|dramatique|dramatic|emotion|emouvant|emouvante|pleurer|triste|sad|cry|emotional'],
  ['Aventure','S’évader','Adventure','aventure|adventure|evader'],
  ['Action','De l’action','Action','action'],
  ['Thriller','Du suspense','Suspense','thriller|suspense|tension'],
  ['Parodie','Une parodie','A parody','parodie|parody'],
  ['Meta','Méta','Meta','meta']
 ];
 const genre=g=>english()?({'Vie quotidienne':'Slice of life','Comédie':'Comedy','Horreur':'Horror','Drame':'Drama','Mystère':'Mystery','Aventure':'Adventure','Fêtes':'Holidays','Parodie':'Parody','Autre':'Other'})[g]||g:g;
 const minutes=n=>n%60===0?n/60+' h':n+' min';
 const getTime=m=>Number(m.estimate?.high||m.estimate?.minutes)||0;
 const estimate=m=>{
  const lo=Number(m.estimate?.low),hi=getTime(m);
  return !hi?t('Durée inconnue','Length unknown'):'≈ '+(lo>0&&lo<hi?minutes(lo)+' – ':'')+minutes(hi);
 };
 const clear=()=>({mood:'',who:'',time:0,solo:false,omit:[],full:false,wish:false});
 // A finite bilingual vocabulary, with explicit feedback for every constraint.
 function parse(input){
  const q=clear(),s=norm31(input.replace(/\b([dlj])[’']/gi,'$1 ').replace(/(\d)[.,]5\s*(?:heures?|hours?|h)\b/gi,'$1h30'));
  const hour=s.match(/\b(\d{1,2}|one|une?|two|deux|three|trois|four|quatre)\s*(?:heures?|hours?|hrs?|h)\s*(\d{1,2}|et demie|and a half)?\b/);
  const min=s.match(/\b(\d{1,4})\s*(?:m|mn|mins?|minutes?)\b/);
  if(hour){
   const count=Number(hour[1])||({un:1,une:1,one:1,two:2,deux:2,three:3,trois:3,four:4,quatre:4})[hour[1]];
   q.time=count*60+(hour[2]?Number(hour[2])||(/half|demie/.test(hour[2])?30:0):0);
  }else if(min)q.time=Number(min[1]);
  else if(/\b(short|court|courte|rapide|quick|brief)\b/.test(s))q.time=60;
  const hits=[];
  for(const [key,,,pattern] of [...moods,...characters.map(c=>[c,'','',c.toLowerCase()])]){
   const found=new RegExp('(?:^| )('+pattern+')(?= |$)').exec(s);if(!found)continue;
   const before=s.slice(0,found.index).trim();
   if(/(?:^| )(?:pas|sans|ni|sauf|eviter|no|not|without|avoid|except)(?: (?:de|du|la|le|any|genre))?$/.test(before)||/(?:^| )(?:pas d|sans d|eviter l)$/.test(before))q.omit.push(key);
   else hits.push({key,at:found.index});
  }
  hits.sort((a,b)=>a.at-b.at);
  q.who=hits.find(x=>characters.includes(x.key))?.key||'';
  q.mood=hits.find(x=>!characters.includes(x.key))?.key||'';
  q.solo=!!q.who&&/\b(solo|seule|seulement|uniquement|only|alone)\b/.test(s);
  q.full=/\b(complet|complete|finished|full release|sans demo|no demos?)\b/.test(s);
  q.wish=/\b(souhaits?|wishlist|wish list)\b/.test(s);
  return q;
 }
 const list=x=>Array.isArray(x)?x:[];
 const shared=(a,b)=>list(a).filter(x=>list(b).includes(x));
 function source(id){
  if(!id)return null;
  const local=getMod(id);
  return byCat31.get(local?.linked_id||id)||(local?{...local.metadata,id:local.id,title:local.title}:null);
 }
 function rank(q,ref){
  const result=[],authors=list(prefs31().authors);
  const liked=state.catalog.filter(m=>mark(m).fav);
  const rated=state.mods.filter(x=>x.rating!=null&&Number.isFinite(+x.rating)&&(+x.rating>=8||+x.rating<=4)).map(x=>({...x,meta:source(x.id)||{}}));
  const favGenres=new Set(liked.flatMap(m=>list(m.genres)));
  for(const m of state.catalog){
   if(m.id===ref?.id||!eligible31(m)||['Cancelled','Discontinued Demo'].includes(m.status))continue;
   const gs=list(m.genres),cs=list(m.characters),length=getTime(m);
   if(q.mood&&!gs.includes(q.mood)||q.who&&!cs.includes(q.who)||q.solo&&q.who&&cs.length!==1)continue;
   if(q.time&&(!length||length>q.time)||q.wish&&!mark(m).wish||q.full&&m.status!=='Full Release')continue;
   if(q.omit.some(x=>gs.includes(x)||cs.includes(x)))continue;
   if(list(filter3.characters40).some(x=>cs.includes(x))||list(filter3.genres40).some(x=>gs.includes(x)))continue;
   const common=shared(gs,ref?.genres).filter(g=>g!=='Autre'),cast=shared(cs,ref?.characters);
   const team=m.author&&m.author!=='Various Artists'&&ref?.author===m.author;
   if(ref&&!team&&!common.length&&!cast.length)continue;
   const reasons=[];
   let score=0;
   let affinity=0,example=null,weight=0;
   for(const x of rated){
     if(x.linked_id===m.id)continue;
     const a=shared(gs,x.meta.genres).filter(g=>g!=='Autre').length+shared(cs,x.meta.characters).length/Math.max(1,cs.length)+(m.author&&m.author!=='Various Artists'&&m.author===x.meta.author?2:0);
     if(!a)continue;
     affinity+=Math.min(3,a)*(+x.rating-6)/5;
     if(a>weight&&+x.rating>=8){weight=a;example=x}
   }
   score+=Math.max(-2.5,Math.min(3,affinity));
   if(example&&affinity>0)reasons.push(t('Proche de ','Like ')+example.title+' · '+example.rating+'/10');
   if(team){score+=5;reasons.push(t('Même équipe','Same creator')+' · '+m.author)}
   if(common.length){score+=3*common.length;reasons.push(t('Genres en commun','Shared genres')+' · '+common.map(genre).join(', '))}
   if(cast.length){score+=2*cast.length/Math.max(1,cs.length);reasons.push(t('Personnages en commun','Shared characters')+' · '+cast.join(', '))}
   if(q.mood&&!common.includes(q.mood))reasons.push(t('Genre sélectionné','Selected genre')+' · '+genre(q.mood));
   if(q.who){score+=2/cs.length;if(!cast.includes(q.who))reasons.push(t('Personnage référencé','Listed character')+' · '+q.who)}
   if(q.time)reasons.push(t('Durée estimée dans ton budget','Estimated length within your limit'));
   if(authors.includes(m.author)){score+=2;reasons.push(t('Équipe suivie','Followed creator'))}
   const fav=gs.find(g=>favGenres.has(g)&&g!=='Autre'&&liked.some(x=>x.id!==m.id&&x.genres?.includes(g)));
   if(fav){score++;reasons.push(t('Genre de tes favoris','Genre from your favorites')+' · '+genre(fav))}
   if(mark(m).wish){score++;reasons.push(t('Dans tes souhaits','On your wishlist'))}
   if(m.status==='Full Release'){score+=.4;reasons.push(t('Version complète référencée','Listed as a full release'))}
   if(!reasons.length)reasons.push(t('À découvrir dans le catalogue','Discover from the catalog'));
   result.push({m,reasons,score});
  }
  return result.sort((a,b)=>b.score-a.score||rank3(b.m)-rank3(a.m)||a.m.title.localeCompare(b.m.title));
 }
 const btn=(k,label,cls='')=>'<button type="button" class="btn '+cls+'" data-match="'+k+'">'+label+'</button>';
 function open(id=''){
  let ref=source(id),q=clear(),rows=[],index=0,start=null,typed=false;
  pop3('DokiMatch',`<section class="match41" translate="no">
    <form class="criteria41" autocomplete="off">
     <label for="phrase41">${t('De quoi as-tu envie ?','What are you in the mood for?')}</label>
     <div class="phrase41"><input id="phrase41" maxlength="180" placeholder="${t('Rire avec Yuri en 2 h','A funny mod with Yuri in 2 h')}"><button class="btn primary" type="submit" aria-label="${t('Lire ma demande','Apply request')}">→</button></div>
     <small>${t('Mots-clés locaux · Essaie « romance sans horreur »','Local keywords · Try “romance without horror”')}</small>
     <div id="options41"></div>
     <div id="feedback41" role="status"></div>
     ${btn('reset',t('Tout effacer','Clear all'))} ${btn('draw',t('Surprends-moi','Surprise me'))}
    </form>
    <div class="stack41">
     <div id="seed41"></div>
     <div id="deck41" aria-live="polite" aria-atomic="true"></div>
     <div class="turn41">${btn('prev','← '+t('Retour','Back'))}<output id="count41"></output>${btn('next',t('Suivant','Next')+' →')}</div>
    </div>
   </section>
   <div class="note41">${t('Catalogue local · Les durées sont estimées, le filtre utilise la borne haute. Les exclusions par genre et personnage dépendent des tags disponibles.','Local catalog · Lengths are estimates. Time limits use the upper bound. Genre and character exclusions depend on available tags.')}</div>`);
  dialog.setAttribute('aria-label','DokiMatch');
  const panel=dialogBody.querySelector('.match41'),$=s=>panel.querySelector(s),phrase=$('#phrase41'),deck=$('#deck41');
  const control=k=>$('[data-match="'+k+'"]');
  function options(){
   const select=(key,label,entries)=>`<label>${label}<select data-option="${key}">${entries.map(([v,l])=>`<option value="${e(v)}" ${v===q[key]?'selected':''}>${e(l)}</option>`).join('')}</select></label>`;
   const check=(key,label)=>`<label><input type="checkbox" data-option="${key}" ${q[key]?'checked':''}>${label}</label>`;
   const times=[...new Set([60,120,240,480,960,q.time])].filter(Boolean).sort((a,b)=>a-b);
   $('#options41').innerHTML=select('mood',t('Ambiance','Mood'),[['',t('Au choix','Any mood')],...moods.map(([k,a,b])=>[k,t(a,b)])])+
    select('time',t('Temps disponible','Time available'),[[0,t('Sans limite','No limit')],...times.map(n=>[n,'≤ '+minutes(n)])])+
    select('who',t('Personnage','Character'),[['',t('Peu importe','Anyone')],...characters.map(c=>[c,c])])+
    '<div class="checks41">'+check('solo',t('Seul personnage référencé','Only listed character'))+check('full',t('Versions complètes','Full releases'))+check('wish',t('Mes souhaits','My wishlist'))+'</div>';
  }
  function page(){
   const row=rows[index];
   control('prev').disabled=index===0;control('next').disabled=index>=rows.length-1;
   $('#count41').textContent=rows.length?(index+1)+' / '+rows.length:'0';
   if(!row){
    deck.innerHTML='<div class="empty41"><h3>'+t('Aucune carte à présenter','No cards to show')+'</h3><p>'+t('Essaie un autre genre ou élargis la durée. Les mods installés, connus ou écartés ne sont pas proposés.','Try another genre or allow more time. Installed, known and excluded mods are skipped.')+'</p>'+btn('resetCard',t('Recommencer','Start over'))+'</div>';return;
   }
   const {m,reasons}=row;
   const status=(english()?m.status:releaseNames[m.status])||t('Statut inconnu','Unknown status');
   deck.innerHTML=`<article data-pick="${e(m.id)}">
    <div class="cover41" aria-hidden="true">${catalogArtwork(m,'art41')}</div>
    <div class="info41"><small>${e(status)} · ${e(estimate(m))}</small>
    <h3>${e(m.title)}</h3>
    <p>${e([m.author,...list(m.genres).map(genre)].filter(Boolean).join(' · '))}</p>
    <ul>${reasons.slice(0,3).map(r=>'<li>'+e(r)+'</li>').join('')}</ul></div>
    <div class="actions41">${btn('open',t('Voir la fiche','View mod'),'primary')}${toggle3(m,'wish',true)}${toggle3(m,'fav')}${toggle3(m,'compare')}${btn('similar',t('Similaires','Similar'))}</div>
    </article>`;
  }
  function refresh(){
   const solo=$('[data-option=solo]');solo.disabled=!q.who;if(!q.who)solo.checked=q.solo=false;
   $('#seed41').innerHTML=ref?'<span>'+t('Comme','Like')+' <b>'+e(ref.title)+'</b></span>'+btn('drop',t('Retirer','Remove')):'';
   const ignored=typed&&!(q.mood||q.who||q.time||q.full||q.wish||q.omit.length);
   const feedback=[typed?(ignored?t('Aucun mot-clé reconnu.','No recognized keywords.'):t('Seuls les critères affichés sont appliqués.','Only the shown criteria apply.')):'',q.omit.length?t('Exclus','Excluded')+' · '+q.omit.map(genre).join(', '):''];
   $('#feedback41').textContent=feedback.filter(Boolean).join(' ');
   rows=rank(q,ref);index=0;page();
  }
  function turn(delta){
   if(!rows[index+delta])return;
   index+=delta;page();
   if(document.activeElement?.disabled)control(delta>0?'prev':'next').focus();
  }
  // The shared list buttons confirm a save through aria-pressed. Preserve the
  // current order while flipping cards, except for removed wishlist entries.
  new MutationObserver(changes=>{
   if(!deck.isConnected)return;
   const button=changes.find(c=>c.target.dataset.do==='wish')?.target;
   if(!button||!deck.contains(button))return;
   const id=rows[index]?.m.id,active=button===document.activeElement;
   if(!id)return;
   if(q.wish&&!mark(rows[index].m).wish){
    rows.splice(index,1);index=Math.max(0,Math.min(index,rows.length-1));
   }else{
    const updated=rank(q,ref).find(r=>r.m.id===id);
    if(updated)rows[index]=updated;
   }
   page();
   if(active)(deck.querySelector('[data-do=wish]')||control('resetCard'))?.focus({preventScroll:true});
  }).observe(deck,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
  $('form').onsubmit=ev=>{
   ev.preventDefault();q=parse(phrase.value);typed=!!phrase.value.trim();options();refresh();
  };
  panel.onchange=ev=>{
   const el=ev.target,key=el.dataset.option;if(!key)return;
   q[key]=el.type==='checkbox'?el.checked:key==='time'?Number(el.value):el.value;
   refresh();
  };
  panel.onclick=ev=>{
   const b=ev.target.closest('button');if(!b)return;
   const key=b.dataset.match;
   if(key==='draw'&&rows.length>1){index=(index+1+Math.floor(Math.random()*(rows.length-1)))%rows.length;page()}
   if(key==='next'||key==='prev')turn(key==='next'?1:-1);
   if(key==='reset'||key==='resetCard'){ref=null;typed=false;q=clear();phrase.value='';options();refresh();phrase.focus()}
   if(key==='similar'||key==='drop'){ref=key==='similar'?rows[index].m:null;refresh();(control('drop')||phrase).focus()}
   if(key==='open')showCatalogInfo(rows[index].m);
  };
  panel.onkeydown=ev=>{
   if(ev.target.matches('input,select')||ev.altKey||ev.ctrlKey||ev.metaKey)return;
   if(['ArrowRight','ArrowLeft'].includes(ev.key)){ev.preventDefault();turn(ev.key==='ArrowRight'?1:-1)}
  };
  deck.onpointerdown=ev=>{start=!ev.target.closest('button')&&ev.isPrimary?{x:ev.clientX,y:ev.clientY}:null};
  deck.onpointercancel=()=>{start=null};
  deck.onpointerup=ev=>{
   if(!start)return;
   const dx=ev.clientX-start.x,dy=ev.clientY-start.y;start=null;
   if(Math.abs(dx)>60&&Math.abs(dx)>2*Math.abs(dy))turn(dx<0?1:-1);
  };
  options();refresh();phrase.focus();
 }
 window.match41={open};
})();
