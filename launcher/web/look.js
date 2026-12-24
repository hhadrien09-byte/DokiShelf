'use strict';
let audio31,musicTimer31,preview31,frameId31;
const motion31=()=>state.appearance?.animations!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&Number(opt31().strength??65)>0;
function applyLook31(cfg,a=opt31()){
 const r=document.documentElement,s=r.style;r.dataset.theme='default';r.dataset.light='no';r.style.colorScheme='dark';
 r.dataset.density=a.density||'normal';r.dataset.font=a.font||'default';r.dataset.blur=a.blur?'on':'off';
 r.dataset.period='day';
 s.setProperty('--width31',Math.min(340,Math.max(145,Number(a.width)||204))+'px');
 s.setProperty('--intensity31',Number(a.strength??65)/100);
 const wall=prefs31().wallpaper;
 if(typeof wall==='string'&&/^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/.test(wall))s.setProperty('--wall31','url("'+wall+'")');else s.removeProperty('--wall31')
}
// Keep independent random positions and phases for the lifetime of the window.
// Rebuilding the home screen should not send every flake back to the top.
const snowField419=Array.from({length:96},()=>{
 const depth=Math.random()**1.45;
 return {x:Math.random()*100,size:1.55+depth*3.1,alpha:.4+depth*.57,
   fall:15-8*depth+Math.random()*3,sway:2.6+Math.random()*4.4,
   drift:Math.random()*44-14,wind:4+Math.random()*13,
   y:Math.random(),phase:Math.random()};
});
function snowfall419(strength){
 const count=Math.ceil(Math.max(0,Math.min(100,strength))*.96);
 const now=performance.now()/1000;
 return '<aside class="weather31 snow" aria-hidden="true">'+snowField419.slice(0,count).map(f=>{
   const style={left:f.x+'%',width:f.size+'px',height:f.size+'px',opacity:f.alpha,
    '--wind':f.wind+'px','--drift':f.drift+'px',
    'animation-duration':f.fall+'s,'+f.sway+'s',
    'animation-delay':-(now%f.fall+f.y*f.fall)+'s,'+-(now%(2*f.sway)+f.phase*f.sway*2)+'s'};
   return '<i style="'+Object.entries(style).map(([k,v])=>k+':'+v).join(';')+'"></i>'
 }).join('')+'</aside>'
}
function weather31(){
 if(!motion31()||!['petals','rain','snow','lights'].includes(opt31().weather))return '';
 const kind=opt31().weather;
 if(kind==='snow')return snowfall419(Number(opt31().strength??65));
 return '<aside class="weather31 '+kind+'" aria-hidden="true">'+Array.from({length:Math.ceil(Number(opt31().strength??65)*.4)},(_,i)=>'<i style="left:'+(i*37%100)+'%;animation-delay:-'+((i*3.13)%7)+'s;animation-duration:'+(kind==='rain'?.6+i%4*.1:5+i%5)+'s"></i>').join('')+'</aside>'
}
function lookSettings31(){
 const a=opt31(),check=(k,t)=>`<label class="t31"><input type="checkbox" data-look="${k}" ${a[k]?'checked':''}>${t}</label>`;
 return `<details id="design31" class="settings-card design31"><summary>${tr('Effets et disposition','Effects and layout')}</summary>
 <div class="row3">${field31('density',tr('Densité','Density'),{normal:tr('Confort','Comfort'),compact:'Compact',wide:tr('Immersif','Immersive')},a.density,'data-look="density"')}${field31('font',tr('Typographie','Typeface'),{default:'Segoe UI',book:'Georgia',round:'Trebuchet MS',easy:'Verdana'},a.font,'data-look="font"')}<label>${tr('Largeur des affiches','Poster width')}<input type="range" min="145" max="340" value="${Number(a.width)||204}" data-look="width"></label>${check('blur',tr('Flou derrière les logos','Blur behind logos'))}</div>
 <div class="row3">${field31('weather',tr('Ambiance','Atmosphere'),{off:tr('Aucune','None'),petals:tr('Pétales','Petals'),rain:tr('Pluie','Rain'),snow:tr('Neige','Snow'),lights:tr('Lucioles','Fireflies')},a.weather,'data-look="weather"')}<label>${tr('Intensité','Intensity')}<input type="range" min="0" max="100" data-look="strength" value="${Number(a.strength??65)}"></label>${check('sounds',tr('Sons des boutons','Button sounds'))}${check('music',tr('Mélodie douce','Ambient keys'))}<label>Volume<input type="range" data-look="volume" max="100" value="${Number(a.volume??20)}"></label></div>
 <div class="row3">${btn31('saveLook',tr('Sauvegarde auto','Autosave'),'','auto452')}${btn31('resetLook',tr('Réinitialiser','Reset'))}${btn31('wallpaper',tr('Mon image','My image'))}${btn31('noWall',tr('Retirer le fond','Remove background'))}${btn31('widgets',tr('Accueil','Home'))}${btn31('sidebar',tr('Menu','Menu'))}</div></details>`
}
function readLook31(){
 const a={...opt31()};
 for(const el of document.querySelectorAll('[data-look]'))a[el.dataset.look]=el.type==='checkbox'?el.checked:el.value;
 return a
}
function setupLook31(){
 document.addEventListener('input',e=>{if(e.target.dataset.look)applyLook31(state.appearance,preview31=readLook31());
 if(e.target.matches('[data-frame31]'))framePreview31()});
 document.addEventListener('click',e=>{
 if(e.target.closest('[data-view]')&&preview31){applyLook31(state.appearance);preview31=null}
 if(e.target.closest('button')&&opt31().sounds)note31(660,.075);
 if(opt31().music&&!musicTimer31)playMusic31()
 });
 const observer=new MutationObserver(()=>{cancelAnimationFrame(frameId31);frameId31=requestAnimationFrame(()=>{
 document.querySelectorAll('.paper3 img:not([data-art]),.mod-cover img:not([data-art]),.jacket31 img:not([data-art]),.row-art img:not([data-art])').forEach(img=>{
 img.dataset.art='ok';let src=img.getAttribute('src');if(/^\/(cover|catalog-art)\/[a-f0-9]{32}(\?v=[a-zA-Z0-9.%_-]+)?$/.test(src))img.parentElement.style.setProperty('--art31','url("'+src+'")');
 let id=img.closest('[data-id]')?.dataset.id;const o=prefs31().frames?.[id];if(o)fit31(img,o)
 })
 })});
 observer.observe(document.querySelector('#app'),{subtree:true,childList:true});
 setInterval(()=>{if(opt31().cycle||opt31().rotate?.length)applyLook31(state.appearance)},60000)
}
function note31(f,t){
 if(document.hidden||state.mods.some(m=>m.running))return;
 try{audio31??=new AudioContext();if(audio31.state==='suspended')audio31.resume();
 let o=audio31.createOscillator(),g=audio31.createGain(),now=audio31.currentTime;o.type='sine';o.frequency.value=f;
 g.gain.setValueAtTime(.00001,now);g.gain.linearRampToValueAtTime(Number(opt31().volume??20)/1500,now+.03);
 g.gain.exponentialRampToValueAtTime(.00001,now+t);o.connect(g);g.connect(audio31.destination);o.start();o.stop(now+t+.05)}catch{}
}
function playMusic31(){
 clearInterval(musicTimer31);musicTimer31=null;if(!opt31().music)return;
 let i=0;const tune=[293.66,440,554.37,659,493.88,440,329.63,0,246.94,369.99,493.88,587.33,440,329.63,293.66,0];
 musicTimer31=setInterval(()=>{if(window.dokiInGame40||document.hidden||!opt31().music)return;let n=tune[i++%tune.length];if(n)note31(n,2.4)},750)
}
function fit31(img,o){img.style.objectPosition=Number(o.x)+'% '+Number(o.y)+'%';img.style.transform='scale('+(Math.min(150,Math.max(40,Number(o.zoom)||100))/100)+')'}
function framePreview31(){const img=$('#test31 img');if(img)fit31(img,frameValues31())}
function frameValues31(){return Object.fromEntries([...document.querySelectorAll('[data-frame31]')].map(el=>[el.dataset.frame31,Number(el.value)]))}
function arrange31(key,order,hidden){
 const labels=key==='widgets'?{agenda:tr('Prochaines lectures','Next reads'),best:tr('Pour toi','Picks'),ongoing:tr('En cours','Ongoing'),recent:tr('Sorties','Recent'),daily:tr('Suggestion du jour','Daily pick'),progress:tr('Semaine','Week'),pins:tr('Épinglés','Pinned'),wish:tr('Souhaits','Wishlist'),waiting:tr('À lire','Unread'),updates:tr('Mises à jour','Updates')}:names;
 pop3(key==='widgets'?tr('Mon accueil','My home'):tr('Menu','Menu'),`<div class="arrange31">${order.map(k=>`<div class="row3" data-item="${k}"><label><input type="checkbox" ${hidden.includes(k)?'':'checked'}>${esc(labels[k])}</label>${btn31('up','↑',k)}${btn31('down','↓',k)}</div>`).join('')}</div>${key==='widgets'?field31('goal31',tr('Objectif en jours de lecture','Reading days goal'),Object.fromEntries([1,2,3,4,5,6,7].map(x=>[x,x])),String(opt31().goal||3)):''}${btn31('arrange',tr('Enregistrer','Save'),key,'primary')}`)
}
function choose31(accept,fn){
 const input=document.createElement('input');input.type='file';input.accept=accept;input.onchange=()=>{if(input.files[0])fn(input.files[0]).catch(e=>toast(e.message,true))};input.click()
}
async function lookAction31(k,id,b){
 let a=opt31();
 if(k==='widgets'||k==='sidebar')arrange31(k,k==='widgets'?widgetOrder31():navOrder31(),(k==='widgets'?a.hideWidgets:(a.hidden||(window.design45?.enabled()?['vault','studio']:[])))||[]);
 else if(k==='up'||k==='down'){const row=b.closest('[data-item]');if(k==='up')row.previousElementSibling?.before(row);else row.nextElementSibling?.after(row)}
 else if(k==='arrange'){
  const elements=[...dialog.querySelectorAll('[data-item]')],order=elements.map(e=>e.dataset.item),hidden=elements.filter(e=>!e.querySelector('input').checked).map(e=>e.dataset.item);
  await save31('look',{...a,...(id==='widgets'?{widgets:order,hideWidgets:hidden,goal:Number($('#goal31').value)}:{order,hidden})});closeDlg();render()
 }
 else if(k==='saveLook'||k==='resetLook'){
 const x=k==='saveLook'?readLook31():{};await save31('look',x);applyLook31(state.appearance);playMusic31();preview31=null;settings();$('#design31').open=true;toast('✓')
 }
 else if(k==='wallpaper')choose31('image/png,image/jpeg,image/webp',async file=>{
 if(file.size>15000000)throw Error('15 MB max');const bmp=await createImageBitmap(file),canvas=document.createElement('canvas'),s=Math.min(1,1500/bmp.width,900/bmp.height);canvas.width=bmp.width*s;canvas.height=bmp.height*s;canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close();
 await save31('wallpaper',canvas.toDataURL('image/webp',.7));applyLook31(state.appearance);navigate('home')
 })
 else if(k==='noWall'){await save31('wallpaper',null);applyLook31(state.appearance);toast('✓')}
 else if(k==='frame'){
 if(editDirty&&!confirm(tr('Quitter sans enregistrer ?','Discard changes?')))return true;
 closeDlg();const m=getMod(id),o=prefs31().frames?.[id]||{};
 pop3(m.title,'<div id="test31">'+art(m,'jacket31')+'</div><div class="row3">'+['x','y','zoom'].map((k,i)=>`<label>${k}<input type="range" data-frame31="${k}" min="${i===2?40:0}" max="${i===2?150:100}" value="${Number(o[k]??(i===2?100:50))}"></label>`).join('')+'</div>'+btn31('saveFrame',tr('Enregistrer','Save'),id,'primary'));framePreview31()
 }
 else if(k==='saveFrame'){await save31('frames',{...prefs31().frames,[id]:frameValues31()});closeDlg();render()}
 else return false;
 return true
}
