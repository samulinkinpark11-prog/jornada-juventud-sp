/* Pedidos: el QR que da la caja, la pantalla de la barra y el QR impreso de la barra. */
const PED = () => !!J().bar_code;                      // false hasta que se ejecute el supabase.sql con los pedidos
const PRE = () => J().pantallas!==undefined;            // con el supabase.sql de las pantallas
// Agotado (con el supabase.sql que lo trae)
const AGO = () => D.products.some(p=>p.agotado!==undefined);
const seVende = p => p.active&&p.price_cents&&!p.agotado;
const puedeAgotar = () => AGO()&&(inArea('barra')||manages('caja'));
// Si se agota algo que ya estaba marcado en la caja, se quita del ticket antes de cobrar
function quitaAgotados(){ const l=Object.keys(cart).map(id=>find('products',id)).filter(p=>p&&p.agotado); l.forEach(p=>delete cart[p.id]); if(l.length) toast(`Se ha agotado: ${l.map(p=>p.name).join(', ')}. Lo he quitado del ticket`); return l.length; }
// Lo que ya está pagado y aún no se ha entregado
const pagadas = id => D.tickets.filter(t=>!t.voided).reduce((s,t)=>s+t.items.filter(i=>i.id===id).reduce((a,i)=>a+i.n,0)-comDe(t.id).filter(c=>c.status==='entregada').reduce((a,c)=>a+c.items.filter(i=>i.id===id).reduce((x,i)=>x+i.n,0),0),0);
function agotaSheet(){
  const y=$('sheet').querySelector('.sheet')?.scrollTop||0;
  sheet(`<h2>¿Qué se ha agotado?</h2><p class="muted" style="margin:0">Se quita al momento de la caja y del menú. Si vuelve a haber, púlsalo otra vez.</p>${[['comida','Comida'],['bebida','Bebidas'],['cafe','Café y dulces']].map(([c,t])=>{ const l=D.products.filter(p=>p.cat===c&&p.active&&p.price_cents).sort((a,b)=>a.sort-b.sort); return l.length?`<h3>${t}</h3>${l.map(p=>{ const n=pagadas(p.id); return `<div class="li"><span class="g"><b class="${p.agotado?'fuera':''}">${esc(p.name)}</b>${p.agotado?' <span class="tag abs">Agotado</span>':''}${n>0?`<br><span class="det">${n===1?'1 ya pagado':n+' ya pagados'} sin entregar</span>`:''}</span><button class="btn sm ${p.agotado?'':'sec'}" data-act="agotar" data-id="${p.id}" aria-label="${p.agotado?'Vuelve a haber':'Agotar'}: ${esc(p.name)}">${p.agotado?'Vuelve a haber':'Agotar'}</button></div>`; }).join('')}`:''; }).join('')||'<p class="muted">Todavía no hay nada a la venta.</p>'}`);
  const s=$('sheet').querySelector('.sheet'); if(s) s.scrollTop=y;
}
const tkUrl = t => location.origin+location.pathname.replace(/[^/]*$/,'')+'t.html#'+t.token;
const barUrl = () => location.origin+location.pathname.replace(/[^/]*$/,'')+'t.html#b='+J().bar_code;
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');
const comDe = id => D.comandas.filter(c=>c.ticket_id===id&&c.status!=='devuelta').sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
const queda = t => t.items.map(i=>({...i,queda:i.n-comDe(t.id).reduce((s,c)=>s+c.items.filter(x=>x.id===i.id).reduce((a,x)=>a+x.n,0),0)}));
const porPedir = t => t.voided?0:queda(t).reduce((s,i)=>s+Math.max(0,i.queda),0);
const vez = c => comDe(c.ticket_id).findIndex(x=>x.id===c.id)+1;
const lista = its => its.map(i=>`${i.n} ${esc(i.name)}`).join(' · ');
const hora = s => new Date(s).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
const minDe = s => Math.max(0,Math.floor((Date.now()-new Date(s))/60000));

/* ---------- datos: van aparte, para que la app funcione igual aunque esto falle ---------- */
let comCh=null, comT=null, comVistas=null;
async function loadCom(){
  if(!PED()||!(inArea('barra')||inArea('caja'))){ D.comandas=[]; return; }
  try{ D.comandas=await fetchAll('comandas'); subCom(); }catch(e){ if(!isNetErr(e)) console.warn(e); return; }
  const nuevas=D.comandas.filter(c=>c.status==='nueva').map(c=>c.id);
  if(comVistas&&enBarra()&&nuevas.some(i=>!comVistas.has(i))) pitar();
  comVistas=new Set(D.comandas.map(c=>c.id));
}
function subCom(){
  if(comCh) return;
  comCh=sb.channel('comandas').on('postgres_changes',{event:'*',schema:'public',table:'comandas'},()=>{ clearTimeout(comT); comT=setTimeout(refCom,300); });
  comCh.subscribe();
}
const enBarra = () => tab==='gestion'&&sub==='barra';
async function refCom(){ if(outbox.length||!me) return; await loadCom(); if(esPant){ if(!loading) renderPant(); } else if(!loading&&tab==='gestion'&&!$('sheet').innerHTML){ if(editing()) later=true; else render(); } }
let actx=null;
function pitar(){ try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); [0,.18].forEach(t=>{ const o=actx.createOscillator(), g=actx.createGain(); o.frequency.value=880; g.gain.value=.25; o.connect(g); g.connect(actx.destination); o.start(actx.currentTime+t); o.stop(actx.currentTime+t+.12); }); }catch(e){} if(navigator.vibrate) navigator.vibrate(200); }
let lock=null;
async function despierta(){ if(!(enBarra()||esPant)||lock||!navigator.wakeLock) return; try{ lock=await navigator.wakeLock.request('screen'); lock.addEventListener('release',()=>{ lock=null; }); }catch(e){} }

function crearComanda(t,items,ya){
  const id=newId(), at=new Date().toISOString(); D.comandas.push({id,ticket_id:t.id,num:t.num,items,status:ya?'entregada':'nueva',source:'barra',created_at:at,ready_at:null,done_at:ya?at:null}); if(comVistas) comVistas.add(id); emite({com:D.comandas});
  return write({kind:'rpc',table:'comandas',fn:'pedir_equipo',args:{p_ticket:t.id,p_items:items.map(i=>({id:i.id,n:i.n})),p_id:id,p_ya:!!ya}});
}
function estadoComanda(id,st){
  const c=find('comandas',id); if(!c) return; c.status=st; const ya=new Date().toISOString(); if(st==='preparando') c.prep_at=c.prep_at||ya; c.ready_at=st==='lista'?ya:null; setTimeout(pantToque,600); c.done_at=st==='entregada'?new Date().toISOString():null;
  emite({com:D.comandas}); render(); return write({kind:'rpc',table:'comandas',fn:'comanda_estado',args:{p_id:id,p_status:st}});
}

/* ---------- caja: el QR del cliente ---------- */
let qrTicket=null;
async function ticketQr(t,vu=0){
  const extra=vu>0?`<p style="margin:0;font-size:18px">Vuelta: <b>${eur(vu)}</b></p>`:'';
  try{ await loadScript('lib/qrcode.js','qrcode'); }catch(e){ pantEspera=false; pantCart(); return toast('📴 No se ha podido cargar el QR'); }
  sheet(`<div style="text-align:center"><div class="det" style="font-size:16px">Pedido</div><div class="nped" id="qrNum">${nP(t.num)}</div>${extra}</div><div class="qr" id="qrTk"></div>
    <p style="text-align:center;margin:6px 0"><b>Que lo escanee con la cámara de su móvil.</b></p><p class="hint" style="text-align:center">Si no tiene cobertura, que le haga una foto: también vale en la barra.</p>
    ${porPedir(t)?`<button class="btn sec" data-act="pick" data-id="${t.id}">No tiene móvil: pedir yo a la barra</button>`:'<p class="hint" style="text-align:center">Ya lo ha pedido todo.</p>'}<button class="btn" data-act="sigCli">Siguiente cliente</button>`);
  const r=qrcode(0,'M'); r.addData(tkUrl(t)); r.make(); $('qrTk').innerHTML=r.createSvgTag({cellSize:6,margin:0,scalable:true}); qrTicket=t.id; pantEspera=false; pantQr(t,vu); pantFijo=pantUlt!=='null'&&pantUlt!=='';
}

/* ---------- barra ---------- */
function pickSheet(t){
  if(t.voided) return sheet(`<div style="text-align:center"><div class="nped">${t.num?nP(t.num):''}</div><h2 class="neg">Ticket anulado</h2><p>No se le puede servir nada.</p></div>`);
  const q=queda(t), cs=comDe(t.id), act=cs.filter(c=>c.status!=='entregada');
  if(!porPedir(t)) return sheet(`<div style="text-align:center"><div class="nped">${t.num?nP(t.num):''}</div><h2 class="${act.length?'':'neg'}">${act.length?'Ya está todo pedido':'Ya entregado'}</h2></div>${cs.map(c=>`<div class="li"><span class="g">${lista(c.items)}<br><span class="det">${{nueva:'Recibido, sin empezar',preparando:'En preparación',lista:'Avisado para recoger',entregada:'Entregado a las '+hora(c.done_at||c.created_at)}[c.status]}</span></span>${c.status!=='entregada'?`<button class="ic ll" data-act="com" data-id="${c.id}" data-v="entregada">Listo</button>`:''}</div>`).join('')}`);
  sheet(`<div style="text-align:center"><div class="det" style="font-size:16px">Pedido</div><div class="nped">${nP(t.num)}</div></div>
    ${q.filter(i=>i.queda>0).map(i=>`<div class="li"><span class="g"><b>${esc(i.name)}</b></span><b style="font-size:20px">${i.queda}</b></div>`).join('')}
    <button class="btn" data-act="pickOk" data-id="${t.id}">Mandar a preparar</button><button class="btn sec" data-act="pickOk" data-id="${t.id}" data-ya="1">Se lo doy ahora mismo</button><p class="hint">Va el pedido entero. Si hay algo agotado o equivocado, se cambia en la caja con su número.</p>`);
}
async function abrirTicket(f,que){
  let t=D.tickets.find(f);
  if(!t){ try{ await loadT('tickets'); await loadCom(); t=D.tickets.find(f); }catch(e){} } else await loadCom();
  if(!t) return sheet(`<h2>No encuentro ese pedido</h2><p>${que}</p>${navigator.onLine?'':'<p class="hint">Este móvil está sin cobertura y puede que aún no lo conozca.</p>'}<button class="btn" data-act="barScan">Escanear otra vez</button>`);
  if(tab==='gestion'&&sub==='caja') return A.ticket({dataset:{id:t.id}});
  pickSheet(t);
}

/* ---------- cambiar un ticket ya cobrado ---------- */
let edt=null;
const entregado = (t,id) => comDe(t.id).filter(c=>c.status==='entregada').reduce((s,c)=>s+c.items.filter(i=>i.id===id).reduce((a,i)=>a+i.n,0),0);
const edtPrecio = (t,id) => (t.items.find(i=>i.id===id)||{c:(find('products',id)||{}).price_cents||0}).c;
const edtTotal = t => Object.entries(edt.n).reduce((s,[id,n])=>s+n*edtPrecio(t,id),0);
function edtSheet(){
  const t=find('tickets',edt.id), y=$('sheet').querySelector('.sheet')?.scrollTop||0, ids=Object.keys(edt.n), d=edtTotal(t)-edt.total, igual=ids.every(id=>edt.n[id]===(edt.base.find(b=>b.id===id)||{n:0}).n);
  const otros=D.products.filter(p=>seVende(p)&&!ids.includes(p.id));
  sheet(`<h2>Cambiar el pedido ${nP(t.num)}</h2>${ids.map(id=>{ const i=t.items.find(x=>x.id===id), p=find('products',id), dado=entregado(t,id), ago=p&&p.agotado, n=edt.n[id]; return `<div class="li"><span class="g"><b class="${n?'':'fuera'}">${esc(i?i.name:p.name)}</b>${ago?' <span class="tag abs">Agotado</span>':''}<br><span class="det">${eur(edtPrecio(t,id))}${dado?` · ${dado===1?'1 ya entregado':dado+' ya entregados'}`:''}</span></span><button class="ic" data-act="edtN" data-id="${id}" data-v="-1" ${n<=dado?'disabled':''} aria-label="Quitar uno">−</button><b style="min-width:26px;text-align:center;font-size:20px">${n}</b><button class="ic" data-act="edtN" data-id="${id}" data-v="1" ${ago&&n>=(i?i.n:0)?'disabled':''} aria-label="Añadir uno">＋</button></div>`; }).join('')}
    ${otros.length?`<label for="edtP">Añadir otra cosa</label><select id="edtP" data-in="edtP"><option value="">Elige…</option>${[['comida','Comida'],['bebida','Bebidas'],['cafe','Café y dulces']].map(([c,l])=>{ const o=otros.filter(p=>p.cat===c).sort((a,b)=>a.sort-b.sort); return o.length?`<optgroup label="${l}">${o.map(p=>`<option value="${p.id}">${esc(p.name)} · ${eur(p.price_cents)}</option>`).join('')}</optgroup>`:''; }).join('')}</select>`:''}
    <div class="ptot vu" role="status"><span>${d<0?'Hay que devolver':d>0?'Hay que cobrar':'Diferencia'}</span><b>${eur(Math.abs(d))}</b></div>
    <button class="btn sol" id="edtOk" data-act="edtOk" ${igual?'disabled':''}>${d>0?`Cobrados ${eur(d)}: guardar el cambio`:ids.some(id=>edt.n[id])?'Guardar el cambio':'Devolver todo y anular'}</button><button class="btn sec" data-act="ticket" data-id="${t.id}">Dejarlo como estaba</button>`);
  const s=$('sheet').querySelector('.sheet'); if(s) s.scrollTop=y;
}
async function scanTicket(){
  if(!navigator.mediaDevices) return toast('Este aparato no deja usar la cámara. Escribe el número.');
  try{ await loadScript('lib/jsQR.js','jsQR'); }catch(e){ return toast('📴 No se ha podido abrir el escáner'); }
  sheet(`<h2>Escanea el QR del cliente</h2><div style="border-radius:18px;overflow:hidden;background:#000;aspect-ratio:1;max-width:340px;margin:0 auto"><video id="scV" playsinline muted style="width:100%;height:100%;object-fit:cover"></video></div><p id="scI" class="hint" style="text-align:center">Vale el del móvil, la imagen guardada o la foto.</p><canvas id="scC" hidden></canvas>`);
  let st; try{ st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}}); }catch(e){ if($('scI')) $('scI').textContent='No se ha podido abrir la cámara. Da permiso en los ajustes, o escribe el número del pedido.'; return; }
  const v=$('scV'), c=$('scC'); if(!v){ st.getTracks().forEach(t=>t.stop()); return; }
  scanS=st; const x=c.getContext('2d',{willReadFrequently:true}); v.srcObject=st; await v.play().catch(()=>{});
  const loop=()=>{ if(!scanS) return;
    if(v.readyState>=2&&v.videoWidth){ const w=640,h=Math.round(v.videoHeight*w/v.videoWidth); c.width=w; c.height=h; x.drawImage(v,0,0,w,h); const r=jsQR(x.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'}), m=r&&r.data.match(/([A-HJ-NP-Z2-9]{12})$/);
      if(m){ if(/#b=/.test(r.data)) $('scI').textContent='Ese es el QR de la barra. Hace falta el del cliente.'; else { if(navigator.vibrate) navigator.vibrate(80); sheet('<h2>Buscando…</h2>'); return abrirTicket(t=>t.token===m[1],'Puede ser un QR de otra cosa.'); } } }
    scanR=requestAnimationFrame(loop); };
  loop();
}
function vBarra(){
  const by=(f,k)=>D.comandas.filter(f).sort((a,b)=>String(a[k]||a.created_at).localeCompare(String(b[k]||b.created_at))), N=by(c=>c.status==='nueva','created_at'), P=by(c=>c.status==='preparando'||c.status==='lista','prep_at'), E=by(c=>c.status==='entregada','done_at').reverse();
  const tot={}; [...N,...P].forEach(c=>c.items.forEach(i=>{ tot[i.name]=(tot[i.name]||0)+i.n; })); despierta();
  const hace=s=>{ const m=minDe(s); return m<1?'ahora mismo':'hace '+m+' min'; };
  const cab=c=>`<div class="cnum">${nP(c.num)}${vez(c)>1?`<small>${vez(c)}.ª vez</small>`:''}</div>`, its=c=>`<div class="cits">${c.editada_at?'<span class="tag late">Cambiado en caja</span>':''}${c.items.map(i=>`<div><b>${i.n}</b> ${esc(i.name)}</div>`).join('')}</div>`;
  const mas=c=>`<button class="ic" data-act="comOp" data-id="${c.id}" aria-label="Más opciones del pedido ${nP(c.num)}">⋯</button>`;
  const nueva=c=>`<div class="com">${cab(c)}<div class="g">${its(c)}<span class="det ${minDe(c.created_at)>=10?'neg':''}">Recibido ${hace(c.created_at)}</span></div><div class="cbt"><button class="btn sm sol" data-act="com" data-id="${c.id}" data-v="${PRE()?'preparando':'entregada'}">${PRE()?'Preparar':'Listo'}</button>${mas(c)}</div></div>`;
  const prep=c=>`<div class="com gr">${cab(c)}<div class="g">${its(c)}<span class="det">${c.status==='lista'?'<b>Avisado</b> '+hace(c.ready_at||c.created_at):'En preparación, '+hace(c.prep_at||c.created_at)}</span></div><div class="cbt"><button class="btn sm" data-act="com" data-id="${c.id}" data-v="entregada">Listo</button><button class="ic" data-act="com" data-id="${c.id}" data-v="lista" aria-label="Avisar en la pantalla de que recojan el ${nP(c.num)}">Avisar</button>${mas(c)}</div></div>`;
  const nh=N.length+P.length;
  // En el móvil va todo seguido; en PC, tres columnas: recibidos, en preparación y resumen
  return head('Pedidos de la barra',PRE()?`<button class="btn sm sec" data-act="pantBar">${I.pant} Pantalla</button>`:'')+`<div class="bar"><div class="row bsc"><button class="btn sol" style="margin:0" data-act="barScan">${I.qr} Escanear</button><input id="barN" data-in="barN" enterkeyhint="go" autocomplete="off" autocapitalize="characters" placeholder="Pedido: A-01" aria-label="Número de pedido" style="flex:0 1 42%"></div>
    ${puedeAgotar()?(l=>`<button class="btn sec bag" data-act="agotaVer">${l.length?'Agotado: '+l.map(p=>esc(p.name)).join(', '):'Se ha agotado algo'}</button>`)(D.products.filter(p=>p.active&&p.agotado)):''}
    <div class="card brec"><h2>Recibidos (${N.length})</h2><div class="bl" data-sc="rec">${N.map(nueva).join('')||'<div class="empty">No hay pedidos nuevos.</div>'}</div></div>
    <div class="card cantar bpre"><h2>En preparación (${P.length})</h2><div class="bl" data-sc="pre">${P.map(prep).join('')||'<div class="empty" style="color:inherit">Nada en marcha.</div>'}</div>${P.length?'<p style="margin:12px 0 0;font-size:14px">Pulsa «Listo» cuando ya se lo haya llevado. Con «Avisar» su número parpadea en la pantalla.</p>':''}</div>
    <div class="blat"><div class="tott ${nh>1?'':'uno'}"><h2>Por hacer en total</h2>${Object.entries(tot).sort((a,b)=>b[1]-a[1]).map(([n,x])=>`<span><b>${x}</b> ${esc(n)}</span>`).join('')||'<div class="empty">Nada pendiente.</div>'}</div>
    <details class="card bent ${E.length?'':'uno'}" ${innerWidth>=1000||document.querySelector('.bent[open]')?'open':''}><summary><b>Entregados (${E.length})</b></summary><div class="bl" data-sc="ent">${E.slice(0,30).map(c=>`<div class="li"><b style="min-width:44px;font-size:19px">${nP(c.num)}</b><span class="g">${lista(c.items)}<br><span class="det">${hora(c.done_at||c.created_at)}</span></span><button class="ic" data-act="com" data-id="${c.id}" data-v="${PRE()?'preparando':'lista'}">Deshacer</button></div>`).join('')||'<div class="empty">Todavía ninguno.</div>'}</div></details></div>
    <button class="btn sec bqr" data-act="barQr">QR de la barra para imprimir</button></div>`;
}

/* ---------- pantallas para el público ---------- */
// En el mismo PC las ventanas se hablan directamente (va al instante y sin internet); en otro aparato, por la base de datos
const canal = window.BroadcastChannel ? new BroadcastChannel('jornada') : null;
const emite = m => { if(canal&&!esPant) try{ canal.postMessage(JSON.parse(JSON.stringify(m))); }catch(e){} };
const miCaja = () => Number(ls('jor-caja'))||0;
let pantUlt='null', pantCola=Promise.resolve(), pantT=null, pantEspera=false, pantFijo=false;      // pantFijo: el QR no se quita hasta «Siguiente cliente» o el pedido siguiente
// Cada ventana solo limpia lo que ha puesto ella: puede haber otra de la app abierta en el mismo PC
const pantMia = v => { try{ if(v===undefined) return sessionStorage.getItem('jor-pviva'); sessionStorage.setItem('jor-pviva',v); }catch(e){} };
function pantCaja(d){
  const j=JSON.stringify(d||null); if(esPant||j===pantUlt) return; const caja=miCaja(); if(!caja||!PRE()||!me) return;
  pantUlt=j; pantMia(d?'1':''); const at=new Date().toISOString(); emite({caja,d,at});
  clearTimeout(pantT); pantT=setTimeout(()=>{ pantCola=pantCola.then(()=>sb.from('caja_pantalla').upsert({caja,data:d||null,at})).then(pantToque).catch(()=>{}); },d&&!d.cart?0:250);   // al teclear solo se guarda lo último
}
// Lo que ve el cliente mientras pide y paga. El QR del pedido tiene preferencia
function pantCart(){
  if(esPant||pantEspera||pantFijo) return;
  if(pantUlt==='null'&&pantMia()) pantUlt='';      // se recargó la caja a medias: hay que limpiar la pantalla
  const l=Object.entries(cart).map(([id,n])=>{ const p=find('products',id); return p&&{id,name:p.name,n,c:p.price_cents}; }).filter(Boolean);
  pantCaja(l.length?{cart:l,total:cartTotal(),...($('payTot')?{pay:payM,given:payM==='efectivo'?toCents(given)||0:0}:{})}:null);
}
const pantQr = (t,vu) => pantCaja({token:t.token,num:t.num||null,total:t.total_cents,...(vu>0?{vu}:{})});
// Manda la pantalla a la tele. Con Chrome o Edge en un PC se coloca sola en la segunda pantalla
let pantW=null, pantQ='';
const pantVuelta = () => { try{ return sessionStorage.getItem('jor-vuelta')==='1'&&!window.opener; }catch(e){ return false; } };
const abrePant = (q,s) => { pantQ=q; pantW=window.open((location.origin==='null'?location.href.split('#')[0]:location.pathname)+'#pantalla='+q,'pant-'+q,s?`popup,left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}`:'popup,width=1100,height=700'); if(!pantW) toast('El navegador ha bloqueado la ventana. Permite las ventanas emergentes y pulsa otra vez'); return pantW; };
const comoTele = `<ol class="pasos"><li>En el PC pulsa <b>Windows + K</b> y elige la tele. Si la tele pregunta, acepta. Con un cable HDMI, sáltate este paso.</li><li>Pulsa <b>Windows + P</b> y elige <b>Extender</b>, no «Duplicar».</li></ol>`;
// Un móvil o una tablet no puede tener una segunda pantalla: solo duplicar la suya
const iOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1), esMovil = () => iOS()||/Android/.test(navigator.userAgent);
async function proyecta(q){
  pantQ=q; let sd=null;
  if(esMovil()){ const v=q.split('-')[0]; return sheet(`<h2>Desde un móvil, solo se puede duplicar</h2><p>La tele enseña lo mismo que este móvil. Por eso, mientras proyecta, ${v==='caja'?'hay que cobrar desde otro aparato puesto en la caja '+miCaja():'los pedidos se llevan desde otro aparato'}.</p><ol class="pasos"><li>Pulsa abajo <b>Usar este móvil de pantalla</b>.</li><li>${iOS()?'Abre el <b>Centro de control</b>, pulsa <b>Duplicar pantalla</b> y elige la tele.':'Baja los ajustes rápidos, pulsa <b>Smart View</b> o <b>Enviar pantalla</b> y elige la tele.'}</li><li>Pon el móvil <b>tumbado</b>, para que llene la tele.</li></ol><p class="hint">Lo más cómodo es un PC conectado a la tele: ahí se cobra y se proyecta a la vez.</p><button class="btn" data-act="pantEste" data-v="${v}">Usar este móvil de pantalla</button><button class="btn sec" data-act="closeSheet">Cancelar</button>`); }
  if(window.getScreenDetails){ try{ sd=await window.getScreenDetails(); }catch(e){} }
  if(!sd){ if(abrePant(q)) sheet(`<h2>Pantalla abierta</h2><p>Lleva la ventana a la tele y pulsa allí «Pantalla completa».</p><p class="hint">Con Chrome o Edge en un PC, y dando permiso para gestionar ventanas, se coloca sola en la tele.</p><button class="btn" data-act="closeSheet">Hecho</button>`); return; }
  const otra=sd.screens.find(s=>s!==sd.currentScreen&&!s.isPrimary)||sd.screens.find(s=>s!==sd.currentScreen);
  if(!otra) return sheet(`<h2>No encuentro la tele</h2><p>El PC solo tiene una pantalla ahora mismo. Conéctala así:</p>${comoTele}<button class="btn sol" data-act="pantOtra">Ya está: proyectar</button><button class="btn sec" data-act="pantAqui">Abrir en una ventana aquí</button>`);
  if(abrePant(q,otra)) sheet(`<h2>Ya está en la tele</h2><p>Pulsa el botón para que ocupe toda la pantalla.</p><button class="btn sol" data-act="pantTele">Pantalla completa en la tele</button><button class="btn sec" data-act="closeSheet">Hecho</button>`);
}
let pcaja={d:null,at:''}, vistas=null, fuera=[], pantSolo=false, pantIni=false;
async function leeCaja(){ try{ const r=await q(sb.from('caja_pantalla').select('*').eq('caja',Number(PANT[1])||1).maybeSingle(),true); if(r&&new Date(r.at)>new Date(pcaja.at||0)) pcaja={d:r.data,at:r.at}; }catch(e){} renderPant(); }
function iniciaPant(){
  addEventListener('message',e=>{ if(e.source===window.opener&&e.origin===location.origin&&e.data&&e.data.full) A.pantFull(); });      // orden de «Pantalla completa» desde el PC
  document.addEventListener('fullscreenchange',()=>{ pantSolo=!!document.fullscreenElement; renderPant(); });
  pantIni=true; document.body.classList.add('pant'); document.title=PANT[0]==='barra'?'Pantalla de la barra':'Pantalla de la caja '+(PANT[1]||1);
  if(canal&&!PKEY) canal.onmessage=e=>{ const m=e.data||{}; if(PANT[0]==='barra'&&m.com){ D.comandas=m.com; renderPant(); } if(PANT[0]==='caja'&&m.caja===(Number(PANT[1])||1)&&new Date(m.at)>=new Date(pcaja.at||0)){ pcaja={d:m.d,at:m.at}; renderPant(); } };
  if(PANT[0]==='caja'&&!PKEY){ sb.channel('caja-pantalla').on('postgres_changes',{event:'*',schema:'public',table:'caja_pantalla'},()=>leeCaja()).subscribe(); setInterval(leeCaja,5000); leeCaja(); }
}
/* Pantalla en una tablet o un móvil: se abre con un enlace con clave, sin usuario. Pregunta cada poco y, además, la caja le da un toque cuando cambia algo */
let pubN=0, pubIni=false;
async function leePub(){
  const n=++pubN, caja=PANT[0]==='caja'; let r;
  try{ r=await q(sb.rpc('pantalla_ver',{p_clave:PKEY,p_caja:caja?Number(PANT[1])||1:null}),true); offline=false; }catch(e){ offline=true; if(!loading) renderPant(); return; }
  if(n<pubN&&!loading) return;
  if(!r){ loading=true; pantHtml=''; document.body.classList.remove('pant'); return renderMsg('Este enlace ya no vale','Pide en la caja o en la barra que te enseñen otra vez el QR de la pantalla.'); }
  D.jornada={...D.jornada,title:r.title,pantallas:true}; if(r.products) D.products=r.products; if(r.comandas) D.comandas=r.comandas;
  if(caja&&(!pcaja.at||!r.at||new Date(r.at)>=new Date(pcaja.at))) pcaja={d:r.data||null,at:r.at||''};
  if(loading) document.body.classList.add('pant'); loading=false; renderPant();
}
function iniciaPub(){
  if(pubIni) return leePub(); pubIni=true;
  loading=true; chrome(false); $('app').innerHTML='<div class="empty">Cargando…</div>'; leePub(); setInterval(()=>{ if(document.visibilityState==='visible') leePub(); },2500);
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') leePub(); });
  try{ sb.channel('pant-'+PKEY).on('broadcast',{event:'x'},()=>leePub()).subscribe(); }catch(e){}
}
let pantCh=null;
function pantToque(){ const k=J().pant_code; if(!k) return; try{ if(!pantCh||pantCh.k!==k){ const c=sb.channel('pant-'+k); c.subscribe(); pantCh={k,c}; } pantCh.c.send({type:'broadcast',event:'x',payload:{}}); }catch(e){} }
const pantLink = v => location.origin+location.pathname.replace(/[^/]*$/,'')+'#pantalla='+(v==='caja'?'caja-'+miCaja():'barra')+(J().pant_code?'&k='+J().pant_code:'');
const pantDonde = (v,no) => `<h3>¿Dónde la quieres ver?</h3><button class="btn" data-act="pantOpen" data-v="${v}" ${no?'disabled':''}>En una tele o un monitor</button><button class="btn" data-act="pantTab" data-v="${v}" ${no?'disabled':''}>En una tablet o un móvil</button><button class="btn sec" data-act="pantEste" data-v="${v}" ${no?'disabled':''}>En este mismo aparato</button>`;
let pantHtml='';
// Encoge la letra de las listas largas hasta que quepan enteras
function ajustaPant(){ document.querySelectorAll('.pant .fit').forEach(e=>{ e.style.fontSize=''; let f=parseFloat(getComputedStyle(e).fontSize); while(f>11&&e.scrollHeight>e.clientHeight+1){ f-=1; e.style.fontSize=f+'px'; } }); }
if(esPant) addEventListener('resize',()=>ajustaPant());
function renderPant(){
  if(loading){ return; } const barra=PANT[0]==='barra';
  if(!PKEY&&(!PRE()||!(inArea('caja')||(barra&&inArea('barra'))))){ chrome(false); $('app').innerHTML=`<div class="card"><h2>Esta pantalla no se puede abrir</h2><p>${PRE()?'Entra con un usuario que esté en la barra o en la caja.':'Falta ejecutar en Supabase el archivo supabase.sql nuevo.'}</p><button class="btn sec" data-act="logout">Cambiar de usuario</button></div>`; return; }
  if(!pantIni) iniciaPant(); despierta(); let h;
  if(barra){
    const st=Object.fromEntries(D.comandas.map(c=>[c.id,c.status]));
    if(vistas) D.comandas.forEach(c=>{ if(c.status==='entregada'&&vistas[c.id]&&vistas[c.id]!=='entregada'&&!fuera.some(f=>f.id===c.id)){ fuera.push({id:c.id,num:c.num}); setTimeout(()=>{ fuera=fuera.filter(f=>f.id!==c.id); renderPant(); },10000); } if(c.status==='lista'&&vistas[c.id]!=='lista') pitar(); });
    vistas=st; fuera=fuera.filter(f=>st[f.id]==='entregada');
    const l=(f,k)=>D.comandas.filter(f).sort((a,b)=>String(a[k]||a.created_at).localeCompare(String(b[k]||b.created_at))), n=(a,c='')=>a.map(x=>`<b class="${c}">${nP(x.num)}</b>`).join('');
    const N=l(c=>c.status==='nueva','created_at'), P=l(c=>c.status==='preparando','prep_at'), L=l(c=>c.status==='lista','ready_at');
    h=`<div class="pb"><section class="p1"><h2>Recibidos</h2><div class="nn">${n(N)}</div></section><section class="p2"><h2>En preparación</h2><div class="nn">${n(L,'av')}${n(P)}</div>${L.length?'<p>Si tu número parpadea, ven a recogerlo.</p>':''}</section>${fuera.length?`<section class="p3" role="status"><h2>Entregado</h2><div class="nn">${n(fuera)}</div></section>`:''}</div>`;
  } else {
    const filas=l=>l.map(i=>`<div><span><b>${i.n}</b> × ${esc(i.name)}</span><b>${eur(i.n*i.c)}</b></div>`).join('');
    const d=pcaja.d, cats=[['comida','Comida'],['bebida','Bebidas'],['cafe','Café y dulces']];
    const carta=cats.map(([c,t])=>{ const l=D.products.filter(p=>p.cat===c&&seVende(p)).sort((a,b)=>a.sort-b.sort); return l.length?`<section><h2>${t}</h2>${l.map(p=>`<div><span>${esc(p.name)}</span><b>${eur(p.price_cents)}</b></div>`).join('')}</section>`:''; }).join('');
    if(d&&d.cart){
      const ped=`<div class="fit">${filas(d.cart)}</div>`, dif=(d.given||0)-d.total;
      h=d.pay?`<div class="pp"><section class="tu"><h2>Tu pedido</h2>${ped}</section><section class="pg"><div><span>Total</span><b class="gr">${eur(d.total)}</b></div>${d.pay==='bizum'?'<p>Pago por Bizum</p>':`<div><span>Entregas</span><b>${d.given?eur(d.given):'–'}</b></div><div class="vt"><span>${d.given&&dif<0?'Faltan':'Te devolvemos'}</span><b class="gr">${d.given?eur(Math.abs(dif)):'–'}</b></div>`}</section></div>`
        :`<div class="pp"><section class="ct"><div class="fit">${carta}</div></section><section class="tu"><h2>Tu pedido</h2>${ped}<div class="st"><span>Total</span><b>${eur(d.total)}</b></div><p>¿Está todo bien? Si falta o sobra algo, dilo ahora.</p></section></div>`;
    }
    else if(d&&window.qrcode){ const r=qrcode(0,'M'); r.addData(tkUrl(d)); r.make(); h=`<div class="pc"><div class="q">${r.createSvgTag({cellSize:6,margin:0,scalable:true})}</div><div class="t"><p>Tu pedido es el</p><b class="n">${nP(d.num)}</b><p class="tt">${d.vu?`Tu vuelta: ${eur(d.vu)}`:`Total: ${eur(d.total)}`}</p><h2>Escanea el QR con la cámara de tu móvil</h2><p>¿Sin cobertura? Hazle una foto.</p></div></div>`; }
    else { if(d) loadScript('lib/qrcode.js','qrcode').then(renderPant).catch(()=>{}); h=`<div class="pm"><h1>${esc(J().title)}</h1><div class="cc">${carta}</div></div>`; }
  }
  if(!pantSolo) h+='<button class="btn sol full" data-act="pantFull">Pantalla completa</button>'+(pantVuelta()?'<button class="btn sec sale" data-act="pantSale">Volver a la app</button>':'');
  if(offline||!navigator.onLine) h+='<div class="sinr">Sin conexión</div>';
  if(h!==pantHtml||!$('app').firstChild){ pantHtml=h; $('app').innerHTML=h; ajustaPant(); }
}

async function barQrCanvas(){
  await loadScript('lib/qrcode.js','qrcode'); const r=qrcode(0,'M'); r.addData(barUrl()); r.make(); const n=r.getModuleCount(), W=1240, H=1754, c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'), f=(s,w)=>`${w||800} ${s}px 'Bricolage Grotesque',sans-serif`;
  x.fillStyle='#fff'; x.fillRect(0,0,W,H); x.fillStyle='#0A3FA8'; x.fillRect(0,0,W,330); x.textAlign='center'; x.fillStyle='#fff'; x.font=f(120); x.fillText('PIDE AQUÍ',W/2,170); x.font=f(50,600); x.fillText('Con el ticket que te dieron en caja',W/2,262);
  const s=Math.floor(860/n), q=s*n, ox=(W-q)/2, oy=400; x.fillStyle='#0F1E3F'; for(let i=0;i<n;i++) for(let j=0;j<n;j++) if(r.isDark(i,j)) x.fillRect(ox+j*s,oy+i*s,s,s);
  x.textAlign='left'; x.font=f(46,600); ['1.  Abre tu ticket y elige lo que quieres','2.  Pulsa «Pedir en la barra» y apunta a este QR','3.  Espera a que cantemos tu número'].forEach((t,i)=>x.fillText(t,110,oy+q+110+i*76)); x.fillStyle='#55648A'; x.font=f(36,600); x.fillText('¿Sin cobertura? Enséñanos tu QR y lo hacemos nosotros.',110,oy+q+360);
  return c;
}

Object.assign(A,{
  com(e){ sheet(''); estadoComanda(e.dataset.id,e.dataset.v); },
  comOp(e){ const c=find('comandas',e.dataset.id); sheet(`<div style="text-align:center"><div class="nped">${nP(c.num)}</div><p>${lista(c.items)}</p></div><button class="btn" data-act="com" data-id="${c.id}" data-v="entregada">Listo, ya se lo ha llevado</button><button class="btn danger" data-act="comBack" data-id="${c.id}">Quitar de la barra</button><p class="hint">Solo si ha entrado por error: para pedirlo otra vez tendrá que volver a escanear el QR de la barra. Si no queda algo de lo que lleva, mándalo a la caja con su número: allí se lo cambian o le devuelven el dinero.</p>`); },
  comBack(e){ if(confirm('¿Quitar este pedido de la barra? El cliente tendrá que volver a pedirlo.')) A.com({dataset:{id:e.dataset.id,v:'devuelta'}}); },
  async tkEdit(e){ const id=e.dataset.id; e.disabled=true; try{ await loadT('tickets'); await loadCom(); }catch(x){ return toast('📴 Para cambiar un ticket hace falta conexión'); } const t=find('tickets',id); if(!t||t.voided) return A.closeSheet(); edt={id,op:newId(),total:t.total_cents,base:t.items.map(i=>({id:i.id,n:i.n})),n:Object.fromEntries(t.items.map(i=>[i.id,i.n]))}; edtSheet(); },
  edtN(e){ const t=find('tickets',edt.id), id=e.dataset.id; edt.n[id]=Math.min(99,Math.max(entregado(t,id),edt.n[id]+Number(e.dataset.v))); edtSheet(); },
  async edtOk(e){
    const x=edt, t=find('tickets',x.id), d=edtTotal(t)-x.total, enBar=comDe(t.id).some(c=>c.status!=='entregada'), nada=!Object.values(x.n).some(Boolean); e.disabled=true;
    try{ await q(sb.rpc('editar_ticket',{p_id:x.id,p_antes:x.base,p_items:Object.entries(x.n).map(([id,n])=>({id,n})),p_op:x.op})); }
    catch(err){ if($('edtOk')) $('edtOk').disabled=false; return toast(isNetErr(err)?'📴 Sin conexión. Pulsa otra vez cuando vuelva: no se cobrará ni devolverá dos veces':err.message); }
    try{ await loadT('tickets'); await loadCom(); saveCache(); }catch(err){}
    render(); const por=t.pay==='bizum'?' por Bizum, que es como pagó':' en efectivo';
    sheet(`<div style="text-align:center"><div class="det" style="font-size:16px">Pedido</div><div class="nped">${nP(t.num)}</div><h2>${nada?'Ticket anulado':'Pedido cambiado'}</h2>${d<0?`<p style="font-size:20px;margin:8px 0">Devuélvele <b style="font-size:30px">${eur(-d)}</b>${por}.</p>`:d>0?`<p>Has cobrado ${eur(d)} más.</p>`:'<p>No hay diferencia de dinero.</p>'}${nada?'':`<p class="hint">${enBar?'La barra ya ve el pedido corregido. ':''}Su número y su QR siguen siendo los mismos.</p>`}</div>${!nada&&porPedir(find('tickets',t.id)||t)&&comDe(t.id).length?`<button class="btn sol" data-act="pick" data-id="${t.id}">Mandar lo nuevo a la barra</button>`:''}${nada?'':`<button class="btn sec" data-act="tkQr" data-id="${t.id}">Enseñar su QR</button>`}<button class="btn" data-act="closeSheet">Hecho</button>`);
  },
  barScan(){ scanTicket(); }, agotaVer(){ agotaSheet(); },
  agotar(e){ const p=find('products',e.dataset.id); if(!p) return; p.agotado=!p.agotado; const env=write({kind:'rpc',table:'products',fn:'marcar_agotado',args:{p_id:p.id,p_agotado:p.agotado}}); render(); agotaSheet(); toast(p.agotado?p.name+': agotado, ya no se vende':p.name+' vuelve a la venta'); return env; },
  pick(e){ pickSheet(find('tickets',e.dataset.id)); },
  pickOk(e){ const t=find('tickets',e.dataset.id), its=queda(t).filter(i=>i.queda>0).map(i=>({id:i.id,name:i.name,n:i.queda})), ya=!!e.dataset.ya; pantFijo=false; sheet(''); if(!its.length) return toast('Ya está todo pedido'); crearComanda(t,its,ya); render(); toast(ya?`Pedido ${t.num?nP(t.num):''} entregado`:`Pedido ${t.num?nP(t.num):''} enviado a preparar`); },
  async pantTab(e){
    const v=e.dataset.v; try{ await loadScript('lib/qrcode.js','qrcode'); }catch(x){ return toast('📴 No se ha podido cargar el QR'); }
    sheet(`<h2>${v==='caja'?'Pantalla de la caja '+miCaja():'Pantalla de la barra'}</h2><div class="qr" id="qrPant"></div><ol class="pasos"><li>Escanea este QR con la cámara de la tablet o del móvil.</li><li>Allí, pulsa <b>Pantalla completa</b>.</li></ol><p class="hint">${J().pant_code?'No hace falta usuario. ':'Pedirá entrar con un usuario del equipo. '}Los dos aparatos necesitan internet, pero no tienen que estar en la misma wifi. No le enseñes este QR al público.</p><button class="btn sec" data-act="pantEnv" data-v="${v}">Enviar el enlace</button>${isAdmin()&&J().pant_code?'<button class="btn sec" data-act="pantNueva" data-v="'+v+'">Anular los enlaces de antes</button>':''}<button class="btn" data-act="closeSheet">Hecho</button>`);
    const c=qrcode(0,'M'); c.addData(pantLink(v)); c.make(); $('qrPant').innerHTML=c.createSvgTag({cellSize:6,margin:0,scalable:true});
  },
  pantEnv(e){ share({title:'Pantalla',url:pantLink(e.dataset.v)}); },
  pantNueva(e){ if(!confirm('Las tablets y móviles que estén de pantalla dejarán de funcionar hasta que escaneen el QR nuevo. ¿Seguir?')) return; setJ({pant_code:newToken()}); A.pantTab(e); },
  pantEste(e){ try{ sessionStorage.setItem('jor-vuelta','1'); }catch(x){} location.hash=pantLink(e.dataset.v).split('#')[1]; location.reload(); },
  pantSale(){ try{ sessionStorage.removeItem('jor-vuelta'); history.replaceState(null,'',location.pathname); }catch(x){} location.reload(); },
  sigCli(){ pantFijo=false; sheet(''); render(); },
  async pantFull(){ pitar(); const e=document.documentElement; pantSolo=true; if(e.requestFullscreen) try{ await e.requestFullscreen(); }catch(x){ pantSolo=false; } renderPant(); },
  pantTele(){ if(!pantW||pantW.closed) return toast('La ventana de la tele se ha cerrado. Ábrela otra vez'); try{ pantW.postMessage({full:1},{targetOrigin:location.origin==='null'?'*':location.origin,delegate:'fullscreen'}); sheet(''); }catch(x){ toast('Pulsa «Pantalla completa» en la propia tele'); } },
  pantOtra(){ proyecta(pantQ); }, pantAqui(){ sheet(''); abrePant(pantQ); },
  pantBar(){ sheet(`<h2>Pantalla para el público</h2><p>Enseña los números: recibidos, en preparación y entregados. No sale lo que ha pedido cada uno.</p>${pantDonde('barra')}`); },
  pantAsk(){ const c=miCaja(); sheet(`<h2>Pantalla del cliente</h2><p>El cliente ve la carta y lo que va pidiendo, luego lo que entrega y la vuelta, y al final el QR con su número.</p><label>¿Qué caja es esta?</label><div class="seg">${[1,2,3].map(n=>`<button data-act="pantCajaN" data-v="${n}" class="${c===n?'on':''}">Caja ${n}</button>`).join('')}</div>${pantDonde('caja',!c)}${c?'<button class="btn sec" data-act="pantCajaN" data-v="0">Dejar de usar la pantalla aquí</button>':''}`); },
  pantCajaN(e){ ls('jor-caja',e.dataset.v); A.pantAsk(); },
  pantOpen(e){ const v=e.dataset.v; sheet(''); return proyecta(v==='caja'?'caja-'+miCaja():'barra'); },
  tkQr(e){ ticketQr(find('tickets',e.dataset.id)); },
  async barQr(){ let c; try{ c=await barQrCanvas(); }catch(x){ return toast('⚠️ No se ha podido crear el cartel'); } const u=c.toDataURL('image/png'); sheet(`<h2>QR de la barra</h2><p class="hint" style="margin-top:-4px">Es siempre el mismo. Imprime dos o tres copias en A4 y ponlas donde se pide.</p><img src="${u}" alt="Cartel con el QR de la barra" style="width:100%;max-width:300px;display:block;margin:0 auto;border:1px solid var(--line);border-radius:10px"><button class="btn" data-act="barQrSave">Guardar o compartir el cartel</button>`); },
  async barQrSave(){ const c=await barQrCanvas(); c.toBlob(async b=>{ const f=new File([b],'qr-de-la-barra.png',{type:'image/png'}); if(navigator.canShare&&navigator.canShare({files:[f]})){ try{ await navigator.share({files:[f]}); }catch(x){} return; } const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=f.name; a.click(); }); }
});
// Escribir el número y pulsar Intro. También sirve para un lector de QR por USB, que «teclea» el código.
document.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.id==='posG'){ e.preventDefault(); return $('payOk').disabled?toast('Apunta cuánto te dan'):$('payOk').click(); } if(e.key!=='Enter'||(e.target.id!=='barN'&&e.target.id!=='cajN')) return; const v=e.target.value.trim().toUpperCase(), m=v.match(/([A-HJ-NP-Z2-9]{12})$/); e.target.value=''; e.target.blur(); if(!v) return;
  if(m) return abrirTicket(t=>t.token===m[1],'Puede ser un QR de otra cosa.'); const nm=v.match(/^#?\s*([A-Z]{1,2})?\s*[-– ]?\s*(\d{1,4})$/);
  if(nm){ const f=t=>{ if(!t.num) return false; const [l,x]=nP(t.num).slice(1).split('-'); return Number(x)===Number(nm[2])&&(!nm[1]||l===nm[1]); };      // sin letra: el más reciente con ese número
    const mejor=()=>D.tickets.filter(f).sort((a,b)=>b.num-a.num)[0], ab=()=>{ const m=mejor(); return abrirTicket(t=>m&&t.id===m.id,`No hay ningún pedido ${esc(v)}.`); };
    return loadT('tickets').catch(()=>{}).then(ab); }
  toast('Escribe el pedido, por ejemplo A-34, o escanea su QR'); });
setInterval(()=>{ if(me&&(enBarra()||PANT[0]==='barra')&&document.visibilityState==='visible'){ despierta(); refCom(); } },esPant?8000:15000);
// La caja y su pantalla repasan la carta cada poco, por si se pierde un aviso de «Agotado»
setInterval(async()=>{ if(!me||loading||outbox.length||!AGO()||document.visibilityState!=='visible'||!(PANT[0]==='caja'||(tab==='gestion'&&sub==='caja'))) return; const a=JSON.stringify(D.products); try{ await loadT('products'); }catch(e){ return; } if(a===JSON.stringify(D.products)) return; if(esPant) renderPant(); else if(editing()) later=true; else render(); },10000);
