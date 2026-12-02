/* theme.js - dark/light mode toggle */
(function(){
  const toggle = document.querySelector('.theme-switch__checkbox');
  if(!toggle)return;
  const emit = (dark)=>window.dispatchEvent(new CustomEvent('themechange',{detail:{dark}}));
  /* storage can throw (blocked site data, some private windows); the toggle still works without it */
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (_) {}
  if(saved==='dark'){document.body.classList.add('dark');toggle.checked=true;}
  emit(document.body.classList.contains('dark'));
  toggle.addEventListener('change',()=>{
    document.body.classList.toggle('dark',toggle.checked);
    try { localStorage.setItem('theme',toggle.checked?'dark':'light'); } catch (_) {}
    emit(toggle.checked);
  });
})();
