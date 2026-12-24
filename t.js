/* Ticket del cliente. Se abre con el QR de la caja (t.html#CLAVE). El QR de la barra es t.html#b=CÓDIGO. */
(function(){
const CFG=window.JORNADA_CONFIG, $=id=>document.getElementById(id), m=$('m');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=k=>{ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } }, set=(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} };
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,()=>(Math.random()*16|0).toString(16));
let tok=null, d=null, sel={}, bar=null, off=false, cam=null, raf=null, pend=null, msg='', prevListo=null, timer=null;

async function rpc(fn,body){
  const c=new AbortController(), t=setTimeout(()=>c.abort(),12000);
  try{
    const r=await fetch(CFG.SUPABASE_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:CFG.SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:c.signal});
    const j=await r.json().catch(()=>null); if(!r.ok){ const e=new Error((j&&j.message)||'Error '+r.status); e.srv=true; throw e; } return j;
  }finally{ clearTimeout(t); }
}
const script=(src,g)=>new Promise((ok,ko)=>{ if(window[g]) return ok(); const s=document.createElement('script'); s.src=src; s.onload=ok; s.onerror=ko; document.head.appendChild(s); });
const quedan=()=>d&&!d.voided?d.items.reduce((s,i)=>s+Math.max(0,i.queda),0):0;
const lista=l=>l.map(i=>i.n+' '+esc(i.name)).join(' · ');
const miUrl=()=>location.href.split('#')[0]+'#'+tok;
const mis=()=>(get('jor-tks')||[]).filter(t=>Date.now()-t.at<864e5*2);

function abrir(h){
  const b=h.match(/^#b=([A-Z0-9]+)$/), t=h.match(/^#([A-HJ-NP-Z2-9]{12})$/); parar(); msg='';
  if(b){ bar={c:b[1],at:Date.now()}; const l=mis(); if(!tok){ const con=l.filter(x=>x.q!==0); tok=((con.length?con:l).slice(-1)[0]||{}).tok||null; } if(!tok) return sinTicket(); }
  else if(t){ if(tok!==t[1]){ tok=t[1]; sel={}; d=null; prevListo=null; } } else if(!tok){ tok=(mis().slice(-1)[0]||{}).tok||null; if(!tok) return sinTicket(); }
  try{ history.replaceState(null,'','#'+tok); }catch(e){}
  d=d||get('jor-tk-'+tok); if(d) pinta(); cargar(true);
}
function sinTicket(){ m.innerHTML='<div class="card" style="margin-top:14px"><h2>Primero, tu ticket</h2><p>Escanea el QR que te enseñan en la <b>caja</b> al pagar.</p><p class="s">Si ya pagaste, enseña en la barra la imagen o la foto de tu QR, o di tu número de pedido.</p></div>'; }
async function cargar(prim){
  try{
    const r=await rpc('ticket_ver',{p_token:tok}); off=false;
    if(!r){ if(prim) m.innerHTML='<div class="card" style="margin-top:14px"><h2>Todavía no encontramos este pedido</h2><p>Si acabas de pagar, puede que la caja se haya quedado sin cobertura un momento. Espera un poco o enseña este QR en la barra.</p><div class="qr" id="q"></div><button class="b" data-a="re">Volver a mirar</button></div>'; qr(); return; }
    d=r; set('jor-tk-'+tok,d); const l=mis().filter(t=>t.tok!==tok); l.push({tok,num:d.num,at:Date.now(),q:quedan()}); set('jor-tks',l);
    Object.keys(sel).forEach(k=>{ const i=d.items.find(x=>x.id===k); sel[k]=Math.min(sel[k],i?i.queda:0); });
    const li=d.comandas.filter(c=>c.status==='lista').length; if(prevListo!==null&&li>prevListo&&navigator.vibrate) navigator.vibrate([200,100,200]); prevListo=li;
    if(!cam) pinta(); if(prim) autoImagen();
  }catch(e){ off=true; if(d){ if(!cam) pinta(); } else { m.innerHTML='<div class="card av" style="margin-top:14px"><h2>No hay cobertura</h2><p>No pasa nada: <b>enseña este QR en la barra</b> y te lo hacen ellos.</p></div><div class="card"><div class="qr" id="q"></div><button class="b" data-a="re">Volver a probar</button></div>'; qr(); } }
  finally{ clearTimeout(timer); const act=d&&d.comandas.some(c=>c.status!=='entregada'); timer=setTimeout(()=>{ if(document.visibilityState==='visible') cargar(); },act?7000:45000); }
}
async function qr(){ const e=$('q'); if(!e||e.innerHTML) return; try{ await script('lib/qrcode.js','qrcode'); const r=qrcode(0,'M'); r.addData(miUrl()); r.make(); e.innerHTML=r.createSvgTag({cellSize:6,margin:0,scalable:true}); }catch(x){ e.innerHTML='<p class="s">El QR no se ha podido cargar. Di tu número de pedido.</p>'; } }

function pinta(){
  const q=d.items.filter(i=>i.queda>0), act=d.comandas.filter(c=>c.status!=='entregada').sort((a,b)=>(a.status!=='lista')-(b.status!=='lista')), hechas=d.comandas.filter(c=>c.status==='entregada');
  q.forEach(i=>{ if(sel[i.id]===undefined) sel[i.id]=i.queda; }); const tot=q.reduce((s,i)=>s+(sel[i.id]||0),0), luego=quedan()-tot;
  const barOk=bar&&Date.now()-bar.at<600000;
  m.innerHTML=`<div class="top"><div class="p">Tu número de pedido</div><div class="n">${d.num}</div></div>
    ${msg?`<div class="card av" role="alert"><b>${esc(msg)}</b></div>`:''}${off?'<div class="card av"><b>Sin cobertura.</b> Enseña tu QR en la barra y te lo hacen ellos.</div>':''}
    ${d.voided?'<div class="card av"><h2>Este ticket está anulado</h2><p>Si es un error, pregunta en la caja.</p></div>':''}
    ${act.map(c=>c.status==='lista'?`<div class="card listo" role="status"><h2>¡Tu pedido está listo!</h2><p>Recógelo en la barra y di tu número, el <b>${d.num}</b>.</p><p>${lista(c.items)}</p></div>`:`<div class="card" role="status"><h2>${c.status==='preparando'?'En preparación':'Pedido recibido'}</h2><p>${lista(c.items)}</p><p class="s">${c.status==='preparando'?`Estate atento: te avisarán por el número ${d.num}.`:`Ya lo tienen en la barra. Tu número es el ${d.num}.`}</p></div>`).join('')}
    ${q.length&&!d.voided?`<div class="card"><h2>¿Qué quieres ahora?</h2><p class="s">Lo que quites se queda guardado para más tarde.</p>${q.map(i=>`<div class="li"><span class="g"><b>${esc(i.name)}</b><br><span class="s">${i.queda<i.n?`Te quedan ${i.queda} de ${i.n}`:`Has pagado ${i.n}`}</span></span><button class="m" data-a="n" data-i="${esc(i.id)}" data-v="-1" aria-label="Quitar uno">−</button><b class="c">${sel[i.id]}</b><button class="m" data-a="n" data-i="${esc(i.id)}" data-v="1" aria-label="Añadir uno">+</button></div>`).join('')}
      ${luego?`<p class="s" style="margin-top:8px">Guardas ${luego} para más tarde.</p>`:''}<button class="b" data-a="${barOk?'env':'cam'}" ${tot?'':'disabled'}>${barOk?'Enviar a la barra':'Pedir en la barra'}</button><p class="s" style="margin:8px 0 0">${barOk?'Ya has escaneado el QR de la barra.':'Cuando estés en la barra: se abre la cámara y apuntas a su QR.'}</p></div>`:''}
    ${!q.length&&!act.length&&!d.voided?'<div class="card"><h2>Ya lo has recogido todo</h2><p>¡Que aproveche! Si quieres algo más, pasa por la caja.</p></div>':''}
    ${quedan()||act.length?`<div class="card" style="text-align:center"><h2>Tu QR</h2><p class="s">Si te quedas sin cobertura o sin internet, enséñalo en la barra.</p><div class="qr" id="q"></div><button class="b y" data-a="img">Guardar imagen</button></div>`:''}
    ${hechas.length?`<div class="card"><h2>Ya recogido</h2>${hechas.map(c=>`<p>${lista(c.items)}</p>`).join('')}</div>`:''}
    ${mis().filter(t=>t.tok!==tok&&t.q).map(t=>`<button class="b x" data-a="otro" data-v="${t.tok}">Ver mi otro pedido, el ${t.num}</button>`).join('')}`;
  qr();
}

/* ---------- cámara: leer el QR de la barra ---------- */
function parar(){ if(raf) cancelAnimationFrame(raf); raf=null; if(cam) cam.getTracks().forEach(t=>t.stop()); cam=null; }
async function camara(){
  const ayuda='También puedes abrir la <b>cámara normal</b> del móvil y apuntar al QR de la barra.';
  m.innerHTML=`<div class="top"><div class="p">Pedido</div><div class="n">${d.num}</div></div><div class="card"><h2>Apunta al QR de la barra</h2><video id="v" playsinline muted></video><p class="s" id="ci" style="margin-top:10px">${ayuda}</p><button class="b x" data-a="vol">Volver</button></div>`;
  try{ await script('lib/jsQR.js','jsQR'); cam=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}}); }catch(e){ if($('ci')) $('ci').innerHTML='No se ha podido abrir la cámara aquí. '+ayuda+' O enseña tu QR en la barra.'; return; }
  const v=$('v'); if(!v) return parar(); v.srcObject=cam; await v.play().catch(()=>{}); const c=document.createElement('canvas'), x=c.getContext('2d',{willReadFrequently:true});
  const loop=()=>{ if(!cam) return;
    if(v.readyState>=2&&v.videoWidth){ const w=480,h=Math.round(v.videoHeight*w/v.videoWidth); c.width=w; c.height=h; x.drawImage(v,0,0,w,h); const r=jsQR(x.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'}), k=r&&r.data.match(/#b=([A-Z0-9]+)$/);
      if(k){ if(navigator.vibrate) navigator.vibrate(80); bar={c:k[1],at:Date.now()}; parar(); return enviar(); } if(r) $('ci').textContent='Ese no es el QR de la barra.'; }
    raf=requestAnimationFrame(loop); };
  loop();
}
async function enviar(){
  const items=d.items.filter(i=>i.queda>0&&sel[i.id]>0).map(i=>({id:i.id,n:sel[i.id]})), k=JSON.stringify(items);
  if(!pend||pend.k!==k) pend={k,id:uuid()};                       // si se reintenta, es la misma comanda y no se duplica
  m.innerHTML='<div class="card" style="margin-top:14px"><h2>Enviando tu pedido…</h2></div>'; msg='';
  try{ await rpc('pedir',{p_token:tok,p_bar:bar.c,p_items:items,p_id:pend.id}); pend=null; bar=null; sel={}; off=false; }
  catch(e){ if(e.srv){ pend=null; if(/QR de la barra/.test(e.message)) bar=null; msg=e.message; } else { off=true; msg='No se ha podido enviar. Prueba otra vez o enseña tu QR en la barra.'; } }
  const keep=off; await cargar(); if(keep&&d){ pinta(); } scrollTo(0,0);
}

/* ---------- imagen del pedido ---------- */
async function imagen(){
  await script('lib/qrcode.js','qrcode'); const r=qrcode(0,'M'); r.addData(miUrl()); r.make(); const n=r.getModuleCount(), W=1080, its=d.items, H=1330+its.length*58, c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'), f=(s,w)=>`${w} ${s}px -apple-system,Roboto,'Segoe UI',sans-serif`;
  x.fillStyle='#fff'; x.fillRect(0,0,W,H); x.fillStyle='#0A3FA8'; x.fillRect(0,0,W,380); x.fillStyle='#fff'; x.textAlign='center'; x.font=f(46,600); x.fillText('Pedido número',W/2,84); x.font=f(260,800); x.fillText(d.num,W/2,320);
  const s=Math.floor(700/n), q=s*n, ox=(W-q)/2, oy=430; x.fillStyle='#0F1E3F'; for(let i=0;i<n;i++) for(let j=0;j<n;j++) if(r.isDark(i,j)) x.fillRect(ox+j*s,oy+i*s,s,s);
  let y=oy+q+76; x.font=f(40,700); its.forEach(i=>{ x.fillText(`${i.n} × ${i.name}`,W/2,y); y+=58; }); x.fillStyle='#55648A'; x.font=f(32,500); x.fillText('Enseña este QR en la barra si no tienes cobertura.',W/2,y+16);
  return new Promise(ok=>c.toBlob(b=>ok(new File([b],`pedido-${d.num}.png`,{type:'image/png'})),'image/png'));
}
const baja=f=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(f); a.download=f.name; document.body.appendChild(a); a.click(); a.remove(); };
async function autoImagen(){   // en Android se descarga sola la primera vez; el iPhone no deja, y para eso está el botón
  if(!/Android/i.test(navigator.userAgent)||get('jor-img-'+tok)||!quedan()) return; try{ const f=await imagen(); set('jor-img-'+tok,1); baja(f); }catch(e){}
}
async function guardar(){
  try{ const f=await imagen(); if(!/Android/i.test(navigator.userAgent)&&navigator.canShare&&navigator.canShare({files:[f]})){ try{ await navigator.share({files:[f]}); return; }catch(e){ if(e.name==='AbortError') return; } } baja(f); }
  catch(e){ msg='No se ha podido crear la imagen. Haz una captura de pantalla de tu QR.'; pinta(); }
}
document.addEventListener('click',e=>{ const b=e.target.closest('[data-a]'); if(!b) return; const a=b.dataset.a;
  if(a==='n'){ const i=d.items.find(x=>x.id===b.dataset.i); sel[i.id]=Math.max(0,Math.min(i.queda,sel[i.id]+Number(b.dataset.v))); const y=scrollY; pinta(); scrollTo(0,y); }
  else if(a==='cam') camara(); else if(a==='env') enviar(); else if(a==='vol'){ parar(); pinta(); } else if(a==='img') guardar(); else if(a==='re') cargar(true); else if(a==='otro') abrir('#'+b.dataset.v); });
addEventListener('hashchange',()=>abrir(location.hash)); document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&tok&&!cam) cargar(); else if(document.visibilityState!=='visible'&&cam){ parar(); pinta(); } });
abrir(location.hash);
})();
