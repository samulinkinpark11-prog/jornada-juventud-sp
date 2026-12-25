/* Arranque: escucha de botones, enlaces y conexión. */
/* ---------- inicio ---------- */
document.addEventListener('click',e=>{
  if(e.target.closest('#userBtn')) return go('perfil');
  const n=e.target.closest('nav button'); if(n) return go(n.dataset.tab);
  const el=e.target.closest('[data-act]'); if(!el) return; if(el.tagName==='A') e.preventDefault();
  if(el.classList.contains('sheet-bg')&&e.target!==el) return;
  const f=A[el.dataset.act]; if(f) f(el);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('qrNum')) sheet('');
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('g[data-act]')){ e.preventDefault(); A[e.target.dataset.act](e.target); }
  if(e.key==='Enter'&&e.target.id==='aPass'&&authMode==='login') A.login(document.querySelector('[data-act=login]'));
});
document.addEventListener('change',e=>{ if(e.target.dataset.in==='edtP'&&e.target.value){ edt.n[e.target.value]=1; edtSheet(); } });
document.addEventListener('input',e=>{ if(e.target.dataset.in==='given'){ given=e.target.value; payUI(); } if($('drawP')) drawPrev(); });
document.addEventListener('change',e=>{ if(e.target.dataset.ch==='pubReal') $('pubR').hidden=e.target.value!=='*'; });
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&me&&me.status==='approved') reload(); });
window.addEventListener('online',()=>flush()); window.addEventListener('offline',()=>{ offline=true; netBanner(); });
setInterval(()=>{ if(outbox.length) flush(); },20000);
const link = h => { if(!h||h.startsWith('#pantalla=')) return; pendingLink=h; if(/^#(apuntarse|recuperar)/.test(h)) boot(); else if(!loading) deepLink(); };
window.addEventListener('hashchange',()=>link(location.hash));
if('serviceWorker' in navigator&&!window.DEMO){
  navigator.serviceWorker.addEventListener('message',e=>{ if(e.data) link(e.data.deepLink); });
  if(location.protocol==='https:') navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
}
if(window.supabase&&(window.DEMO||(CFG.SUPABASE_URL&&CFG.SUPABASE_KEY))){
  sb=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}); boot();
}else renderMsg('Falta configurar','Hay que poner la dirección y la clave de Supabase en el archivo <b>config.js</b>.');
