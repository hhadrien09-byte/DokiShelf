'use strict';
(()=>{
 let expanded=false;
 function mount(){
   if(!document.documentElement.classList.contains('design45'))return;
   const bar=content.querySelector('.clean-library-toolbar'),tools=content.querySelector('.lib31');
   if(!bar||!tools||bar.classList.contains('shelfBar45'))return;
   const summary=content.querySelector('.library-summary');
   if(summary)content.querySelector('.library-result-heading')?.append(summary);
   bar.classList.add('shelfBar45');
   const sort=bar.querySelector('#library-sort'),manage=bar.querySelector('.manage-button');
   const collections=tools.querySelector('#smart31');
   if(collections)bar.insertBefore(collections,sort);
   if(manage)tools.append(manage);
   const more=document.createElement('button');
   more.type='button';more.className='btn shelfMore45';
   more.innerHTML='<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" aria-hidden="true"><path d="M2 6h4m4 0h8M2 14h8m4 0h4"/><circle cx="8" cy="6" r="2"/><circle cx="12" cy="14" r="2"/></svg>';
   more.title=tr('Options de la bibliothèque','Library options');
   more.setAttribute('aria-label',more.title);
   more.setAttribute('aria-controls','shelfTools45');
   tools.id='shelfTools45';
   const refresh=()=>{
     more.setAttribute('aria-expanded',String(expanded));
     tools.hidden=!expanded;
     more.classList.toggle('hasFilter45',!!tools.querySelector('[data-s40=hide][aria-pressed=true]'));
   };
   more.onclick=()=>{expanded=!expanded;refresh()};
   tools.addEventListener('keydown',e=>{
     if(e.key==='Escape'&&!dialog.open){e.preventDefault();e.stopPropagation();expanded=false;refresh();more.focus()}
   });
   bar.append(more);
   if(batch31)expanded=true;
   refresh();
 }
 window.library45={mount};
})();
