(() => {
  'use strict';
  const header=document.querySelector('.site-header'), toggle=document.querySelector('#site-menu-toggle');
  const support=header.querySelector('.feedback-global');
  if(support){support.id='site-support';toggle.setAttribute('aria-controls','site-navigation site-support');}
  function closeMenu(focus=false){header.classList.remove('menu-open');toggle.setAttribute('aria-expanded','false');if(focus)toggle.focus();}
  toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';header.classList.toggle('menu-open',open);toggle.setAttribute('aria-expanded',String(open));});
  header.addEventListener('click',event=>{if(event.target.closest('.nav-button,.brand,.feedback-global button,[data-teacher-help]'))closeMenu();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&header.classList.contains('menu-open')){event.preventDefault();closeMenu(true);}});
  document.addEventListener('click',event=>{if(!header.contains(event.target))closeMenu();});
  matchMedia('(max-width:900px)').addEventListener('change',()=>closeMenu());
  const input=document.querySelector('#text-input'),notice=document.querySelector('#text-work-status');
  const hasText=()=>Boolean(input.value.trim() || window.HKELE_WEB_GUIDE_CONTEXT?.read().hasPreviousText);
  const protect=event=>{if(hasText()){event.preventDefault();event.returnValue='';}};
  let listening=false;
  function update(){const active=hasText();notice.hidden=!active;if(active===listening)return;listening=active;window[active?'addEventListener':'removeEventListener']('beforeunload',protect);}
  input.addEventListener('input',update);
  document.querySelector('#clear-text').addEventListener('click',update);
  document.querySelector('#return-checked').addEventListener('click',update);
  document.addEventListener('click',event=>{if(event.target.closest('[data-start-onboarding]'))queueMicrotask(update);});
  update();
})();
