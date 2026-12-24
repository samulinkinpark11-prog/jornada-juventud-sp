/* Pedidos: el QR que da la caja, la pantalla de la barra y el QR impreso de la barra. */
const PED = () => !!J().bar_code;                      // false hasta que se ejecute el supabase.sql con los pedidos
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
async function refCom(){ if(outbox.length||!me) return; await loadCom(); if(!loading&&tab==='gestion'&&!$('sheet').innerHTML){ if(editing()) later=true; else render(); } }
let actx=null;
function pitar(){ try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); [0,.18].forEach(t=>{ const o=actx.createOscillator(), g=actx.createGain(); o.frequency.value=880; g.gain.value=.25; o.connect(g); g.connect(actx.destination); o.start(actx.currentTime+t); o.stop(actx.currentTime+t+.12); }); }catch(e){} if(navigator.vibrate) navigator.vibrate(200); }
let lock=null;
async function despierta(){ if(!enBarra()||lock||!navigator.wakeLock) return; try{ lock=await navigator.wakeLock.request('screen'); lock.addEventListener('release',()=>{ lock=null; }); }catch(e){} }

function crearComanda(t,items,ya){
  const id=newId(), at=new Date().toISOString(); D.comandas.push({id,ticket_id:t.id,num:t.num,items,status:ya?'entregada':'nueva',source:'barra',created_at:at,ready_at:null,done_at:ya?at:null}); if(comVistas) comVistas.add(id);
  return write({kind:'rpc',table:'comandas',fn:'pedir_equipo',args:{p_ticket:t.id,p_items:items.map(i=>({id:i.id,n:i.n})),p_id:id,p_ya:!!ya}});
}
function estadoComanda(id,st){
  const c=find('comandas',id); if(!c) return; c.status=st; if(st==='lista') c.ready_at=new Date().toISOString(); if(st==='nueva') c.ready_at=null; c.done_at=st==='entregada'?new Date().toISOString():null;
  render(); return write({kind:'rpc',table:'comandas',fn:'comanda_estado',args:{p_id:id,p_status:st}});
}

/* ---------- caja: el QR del cliente ---------- */
let qrTicket=null;
async function ticketQr(t,extra=''){
  try{ await loadScript('lib/qrcode.js','qrcode'); }catch(e){ return toast('📴 No se ha podido cargar el QR'); }
  sheet(`<div style="text-align:center"><div class="det" style="font-size:16px">Pedido</div><div class="nped" id="qrNum">${t.num||'…'}</div>${extra}</div><div class="qr" id="qrTk"></div>
    <p style="text-align:center;margin:6px 0"><b>Que lo escanee con la cámara de su móvil.</b></p><p class="hint" style="text-align:center">Si no tiene cobertura, que le haga una foto: también vale en la barra.</p>
    ${porPedir(t)?`<button class="btn sec" data-act="pick" data-id="${t.id}">No tiene móvil: pedir yo a la barra</button>`:'<p class="hint" style="text-align:center">Ya lo ha pedido todo.</p>'}<button class="btn" data-act="closeSheet">Siguiente cliente</button>`);
  const r=qrcode(0,'M'); r.addData(tkUrl(t)); r.make(); $('qrTk').innerHTML=r.createSvgTag({cellSize:6,margin:0,scalable:true}); qrTicket=t.id;
}

/* ---------- barra ---------- */
let pick=null;
function pickSheet(t){
  if(t.voided) return sheet(`<div style="text-align:center"><div class="nped">${t.num||''}</div><h2 class="neg">Ticket anulado</h2><p>No se le puede servir nada.</p></div>`);
  const q=queda(t), cs=comDe(t.id), act=cs.filter(c=>c.status!=='entregada');
  if(!porPedir(t)) return sheet(`<div style="text-align:center"><div class="nped">${t.num||''}</div><h2 class="${act.length?'':'neg'}">${act.length?'Ya está todo pedido':'Ya entregado'}</h2></div>${cs.map(c=>`<div class="li"><span class="g">${lista(c.items)}<br><span class="det">${{nueva:'Por preparar',lista:'Listo para recoger',entregada:'Entregado a las '+hora(c.done_at||c.created_at)}[c.status]}</span></span>${c.status!=='entregada'?`<button class="ic ll" data-act="com" data-id="${c.id}" data-v="entregada">Entregado</button>`:''}</div>`).join('')}`);
  if(!pick||pick.id!==t.id) pick={id:t.id,n:Object.fromEntries(q.map(i=>[i.id,Math.max(0,i.queda)]))};
  const tot=Object.values(pick.n).reduce((a,b)=>a+b,0), luego=porPedir(t)-tot;
  sheet(`<div style="text-align:center"><div class="det" style="font-size:16px">Pedido</div><div class="nped">${t.num||'…'}</div></div>
    <p class="muted" style="margin:0 0 4px">¿Lo quiere todo? Quita lo que deje para más tarde.</p>
    ${q.filter(i=>i.queda>0).map(i=>`<div class="li"><span class="g"><b>${esc(i.name)}</b><br><span class="det">${i.queda<i.n?`Quedan ${i.queda} de ${i.n}`:`Pagó ${i.n}`}</span></span><button class="ic" data-act="pickN" data-id="${i.id}" data-v="-1" aria-label="Quitar uno">−</button><b style="min-width:26px;text-align:center;font-size:20px">${pick.n[i.id]}</b><button class="ic" data-act="pickN" data-id="${i.id}" data-v="1" aria-label="Añadir uno">＋</button></div>`).join('')}
    ${luego?`<p class="hint">Deja ${plural(luego,'cosa')} para más tarde. Su QR le sigue valiendo.</p>`:''}
    <button class="btn" data-act="pickOk" ${tot?'':'disabled'}>Mandar a preparar</button><button class="btn sec" data-act="pickOk" data-ya="1" ${tot?'':'disabled'}>Se lo doy ahora mismo</button>`);
}
async function abrirTicket(f,que){
  let t=D.tickets.find(f);
  if(!t){ try{ await loadT('tickets'); await loadCom(); t=D.tickets.find(f); }catch(e){} } else await loadCom();
  if(!t) return sheet(`<h2>No encuentro ese pedido</h2><p>${que}</p>${navigator.onLine?'':'<p class="hint">Este móvil está sin cobertura y puede que aún no lo conozca.</p>'}<button class="btn" data-act="barScan">Escanear otra vez</button>`);
  pick=null; pickSheet(t);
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
  const by=(k,f)=>D.comandas.filter(c=>c.status===k).sort((a,b)=>String(a[f]||a.created_at).localeCompare(String(b[f]||b.created_at))), N=by('nueva','created_at'), L=by('lista','ready_at'), E=by('entregada','done_at').reverse();
  const tot={}; N.forEach(c=>c.items.forEach(i=>{ tot[i.name]=(tot[i.name]||0)+i.n; })); despierta();
  const cab=c=>`<div class="cnum">${c.num??'…'}${vez(c)>1?`<small>${vez(c)}.ª vez</small>`:''}</div>`, its=c=>`<div class="cits">${c.items.map(i=>`<div><b>${i.n}</b> ${esc(i.name)}</div>`).join('')}</div>`;
  return head('Pedidos de la barra')+`<div class="row" style="margin-bottom:12px"><button class="btn sol" style="margin:0" data-act="barScan">${I.qr} Escanear</button><input id="barN" data-in="barN" enterkeyhint="go" autocomplete="off" placeholder="Nº de pedido" aria-label="Número de pedido" style="flex:0 1 42%"></div>
    ${L.length?`<div class="card cantar"><h2>Para cantar (${L.length})</h2>${L.map(c=>`<div class="com gr">${cab(c)}<div class="g">${its(c)}<span class="det">Listo ${minDe(c.ready_at||c.created_at)<1?'ahora mismo':'hace '+minDe(c.ready_at||c.created_at)+' min'}</span></div><button class="btn sm" data-act="com" data-id="${c.id}" data-v="entregada">Entregado</button></div>`).join('')}</div>`:''}
    <div class="card"><h2>Por preparar (${N.length})</h2>${N.length>1?`<p class="tott">En total: ${Object.entries(tot).sort((a,b)=>b[1]-a[1]).map(([n,x])=>`<b>${x}</b> ${esc(n)}`).join(' · ')}</p>`:''}${N.map(c=>{ const m=minDe(c.created_at); return `<div class="com">${cab(c)}<div class="g">${its(c)}<span class="det ${m>=15?'neg':''}">${m<1?'Acaba de entrar':'Hace '+m+' min'}</span></div><div class="cbt"><button class="btn sm sol" data-act="com" data-id="${c.id}" data-v="lista">Listo</button><button class="ic" data-act="comOp" data-id="${c.id}" aria-label="Más opciones del pedido ${c.num}">⋯</button></div></div>`; }).join('')||'<div class="empty">No hay nada pendiente.</div>'}</div>
    ${E.length?`<details class="card"><summary><b>Entregados (${E.length})</b></summary>${E.slice(0,30).map(c=>`<div class="li"><b style="min-width:44px;font-size:19px">${c.num??'…'}</b><span class="g">${lista(c.items)}<br><span class="det">${hora(c.done_at||c.created_at)}</span></span><button class="ic" data-act="com" data-id="${c.id}" data-v="lista">Deshacer</button></div>`).join('')}</details>`:''}
    <button class="btn sec" data-act="barQr">QR de la barra para imprimir</button>`;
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
  comOp(e){ const c=find('comandas',e.dataset.id); sheet(`<div style="text-align:center"><div class="nped">${c.num??'…'}</div><p>${lista(c.items)}</p></div><button class="btn" data-act="com" data-id="${c.id}" data-v="entregada">Ya está entregado</button><button class="btn danger" data-act="comBack" data-id="${c.id}">Devolver al ticket</button><p class="hint">Si lo devuelves, sale de la lista y el cliente podrá pedirlo más tarde.</p>`); },
  comBack(e){ if(confirm('¿Quitarlo de la lista y devolverlo a su ticket?')) A.com({dataset:{id:e.dataset.id,v:'devuelta'}}); },
  barScan(){ scanTicket(); },
  pick(e){ pick=null; pickSheet(find('tickets',e.dataset.id)); },
  pickN(e){ const t=find('tickets',pick.id), i=queda(t).find(x=>x.id===e.dataset.id); pick.n[i.id]=Math.max(0,Math.min(i.queda,pick.n[i.id]+Number(e.dataset.v))); pickSheet(t); },
  pickOk(e){ const t=find('tickets',pick.id), its=t.items.filter(i=>pick.n[i.id]>0).map(i=>({id:i.id,name:i.name,n:pick.n[i.id]})), ya=!!e.dataset.ya; pick=null; sheet(''); crearComanda(t,its,ya); render(); toast(ya?`Pedido ${t.num||''} entregado`:`Pedido ${t.num||''} enviado a preparar`); },
  tkQr(e){ ticketQr(find('tickets',e.dataset.id)); },
  async barQr(){ let c; try{ c=await barQrCanvas(); }catch(x){ return toast('⚠️ No se ha podido crear el cartel'); } const u=c.toDataURL('image/png'); sheet(`<h2>QR de la barra</h2><p class="hint" style="margin-top:-4px">Es siempre el mismo. Imprime dos o tres copias en A4 y ponlas donde se pide.</p><img src="${u}" alt="Cartel con el QR de la barra" style="width:100%;max-width:300px;display:block;margin:0 auto;border:1px solid var(--line);border-radius:10px"><button class="btn" data-act="barQrSave">Guardar o compartir el cartel</button>`); },
  async barQrSave(){ const c=await barQrCanvas(); c.toBlob(async b=>{ const f=new File([b],'qr-de-la-barra.png',{type:'image/png'}); if(navigator.canShare&&navigator.canShare({files:[f]})){ try{ await navigator.share({files:[f]}); }catch(x){} return; } const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=f.name; a.click(); }); }
});
// Escribir el número y pulsar Intro. También sirve para un lector de QR por USB, que «teclea» el código.
document.addEventListener('keydown',e=>{ if(e.key!=='Enter'||e.target.id!=='barN') return; const v=e.target.value.trim().toUpperCase(), m=v.match(/([A-HJ-NP-Z2-9]{12})$/); e.target.value=''; e.target.blur(); if(!v) return;
  if(m) return abrirTicket(t=>t.token===m[1],'Puede ser un QR de otra cosa.'); if(/^\d+$/.test(v)) return abrirTicket(t=>Number(t.num)===Number(v),`No hay ningún pedido con el número ${esc(v)}.`); toast('Escribe solo el número'); });
setInterval(()=>{ if(me&&enBarra()&&document.visibilityState==='visible'){ despierta(); refCom(); } },15000);
