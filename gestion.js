/* Gestión: lo que ven los administradores y los responsables de cada actividad. */
const SIN_INGRESOS = ['futbol','voley','barra','caja','capilla','mercadillo','organizacion','asistir'];
const GEST=[
  {k:'lista',i:'✅',t:'Pasar lista',d:()=>({preparacion:'Para el día de la Jornada',en_curso:plural(D.here.size,'presente')}[J().status]||'Terminada'),ok:isAdmin,v:vLista},
  {k:'caja',i:'🎟️',t:'Caja de tickets',d:()=>eur(M.cuentas(D).ventas),ok:()=>inArea('caja'),v:vCaja},
  {k:'barra',i:'🔔',t:'Pedidos de la barra',d:()=>D.comandas.filter(c=>c.status==='preparando'||c.status==='lista').length+' en preparación',n:()=>D.comandas.filter(c=>c.status==='nueva').length,ok:()=>PED()&&(inArea('barra')||inArea('caja')),v:()=>vBarra()},
  {k:'apuntados',i:'📝',t:'Apuntados',d:()=>plural(gente(D.signups.filter(s=>s.status==='ok')),'persona'),n:()=>D.signups.filter(s=>s.status==='pending').length,ok:isAdmin,v:vApuntados},
  {k:'equipo',i:'👥',t:'Equipo y usuarios',d:()=>plural(activos().length,'persona'),n:()=>D.profiles.filter(p=>p.status==='pending').length,ok:isAdmin,v:vEquipo},
  {k:'tareas',i:'📋',t:'Actividades y tareas',d:()=>plural(D.assignments.length,'tarea repartida','tareas repartidas'),ok:()=>isAdmin()||mine().some(a=>a.is_manager),v:vTareas},
  {k:'capilla',i:'🙏',t:'Capilla',d:()=>J().rosario_time?'Rosario a las '+J().rosario_time:'Rosario sin hora',ok:()=>inArea('capilla'),v:vCapilla},
  {k:'menu',i:'🍔',t:'Menú y precios',d:()=>plural(D.products.filter(p=>p.active).length,'producto'),ok:()=>manages('barra')||manages('caja'),v:vMenu},
  {k:'mercadillo',i:'🛍️',t:'Mercadillo',d:()=>plural(D.vendors.length,'puesto'),ok:()=>manages('mercadillo'),v:vMercadillo},
  {k:'ingresos',i:'🎱',t:'Bingo y otras ganancias',d:()=>eur(M.cuentas(D).otros),ok:()=>isAdmin()||mine().some(a=>a.is_manager&&!SIN_INGRESOS.includes(a.area)),v:vIngresos},
  {k:'gastos',i:'🧾',t:'Gastos',d:()=>eur(M.cuentas(D).gastos)+' pagados',ok:isAdmin,v:vGastos},
  {k:'cartera',i:'👛',t:'Cartera',d:()=>eur(M.cuentas(D).saldo),ok:isAdmin,v:vCartera},
  {k:'reparto',i:'💰',t:'Reparto del dinero',d:()=>J().status==='repartida'?'Hecho':'Al terminar',ok:isAdmin,v:vReparto},
  {k:'stats',i:'📊',t:'Estadísticas',d:()=>'Y exportar a Excel',ok:isAdmin,v:vStats},
  {k:'ajustes',i:'⚙️',t:'Datos y ajustes',d:()=>J().date?fmtDate(J().date,{day:'numeric',month:'long'}):'Falta la fecha',ok:isAdmin,v:vAjustes}];
const gente = l => l.reduce((t,s)=>t+1+(s.companions||0),0);
const head = (t,b='') => `<div class="pt"><button class="back" data-act="goG" aria-label="Volver a Gestión">‹</button><h2>${t}</h2>${b}</div>`;
const add = (act,t='Añadir') => `<button class="btn sm" data-act="${act}">＋ ${t}</button>`;
const lin = (t,v,s) => `<div class="li"><span class="g">${t}</span><span class="r ${s==='−'?'neg':''}">${s} ${eur(v)}</span></div>`;
const par = (a,b) => `<div class="li"><span class="g">${a}</span><span class="r" style="white-space:normal;max-width:60%">${b}</span></div>`;
function vGestion(){
  return `<div class="pt"><h2>Gestión</h2></div><div class="tiles">${GEST.filter(g=>g.ok()).map(g=>{ const n=g.n?g.n():0; return `<button class="tile" data-act="goG" data-v="${g.k}"><span class="em">${g.i}</span>${n?`<i class="badge">${n}</i>`:''}<b>${g.t}</b>${g.d()}</button>`; }).join('')}</div>`;
}

/* ---------- pasar lista ---------- */
function vLista(){
  const j=J(), h=head('Pasar lista'), n=activos().length;
  if(j.status==='preparacion') return h+`<div class="card"><h2>Todo listo para empezar</h2><p class="muted" style="margin:0">Hay ${plural(n,'persona')} en el equipo. El tiempo cuenta desde que pulses el botón, y quien llegue en los primeros <b>${S().tolerance} minutos</b> cuenta como puntual.</p><button class="btn" data-act="startList" ${n?'':'disabled'}>Pasar lista</button>${n?'':'<p class="hint">Primero apunta a la gente en «Equipo y usuarios».</p>'}</div>`;
  const rows=D.attendance.filter(a=>member(a.member_id)).sort((a,b)=>byName(member(a.member_id),member(b.member_id))), end=j.status!=='en_curso', tol=S().tolerance;
  const late=a=>a.arrive?Math.max(0,M.rel(a.arrive,j.list_start)):0, c=f=>rows.filter(f).length, si=a=>a.status==='present';
  const row=a=>{
    const id=a.member_id, l=late(a), inf=a.status==='pending'?['','Sin marcar']:a.status==='absent'?['abs','No viene']:[a.leave?'left':l>tol?'late':'ok',`Llegó a las ${esc(a.arrive||j.list_start)}${l>tol?` · ${minTxt(l)} tarde`:''}${a.leave?` · se fue a las ${esc(a.leave)}`:''}`];
    return `<div class="li"><i class="dot ${inf[0]}"></i><div class="g"><b>${esc(mName(id))}</b><br><span class="det">${inf[1]}</span></div>${end?'':a.status==='pending'?`<button class="ic ll" data-act="arrive" data-id="${id}">Llegó</button>`:si(a)&&!a.leave?`<button class="ic" data-act="leave" data-id="${id}">Se va</button>`:''}${j.status==='repartida'?'':`<button class="ic" data-act="attEdit" data-id="${id}" aria-label="Corregir a ${esc(mName(id))}">✎</button>`}</div>`;
  };
  const p=rows.filter(a=>a.status==='pending'), d=rows.filter(a=>a.status!=='pending');
  return h+`<div class="card"><h2>${end?`Terminada a las ${esc(j.end_time)}`:`En marcha desde las ${esc(j.list_start)}`}</h2><div class="stats"><div><b>${c(si)}</b>han venido</div><div><b>${c(a=>si(a)&&late(a)>tol)}</b>tarde</div><div><b>${c(a=>a.leave)}</b>se fueron</div><div><b>${p.length}</b>faltan</div></div>
    ${end?(j.status==='terminada'?'<button class="btn" data-act="goG" data-v="reparto">Ir al reparto del dinero</button><button class="btn sec" data-act="resume">No ha terminado: reanudar</button>':''):`<button class="btn" data-act="showQr">${I.qr} Mostrar QR de llegada y salida</button>`}</div>
    ${p.length?`<div class="card"><h2>Faltan por llegar</h2>${p.map(row).join('')}</div>`:''}${d.length?`<div class="card"><h2>Ya marcados</h2>${d.map(row).join('')}</div>`:''}
    ${end?'':'<button class="btn sec" data-act="syncList">Añadir a los nuevos del equipo</button><button class="btn sol" data-act="endList">Terminar la Jornada</button>'}`;
}
const setAtt = (id,p) => {
  const a=find('attendance',id)||{member_id:id,status:'pending',arrive:null,leave:null,late_min:0,early_min:0,present_min:0,weight:0,amount_cents:0}, r={...a,...p}, i=D.attendance.indexOf(a);
  if(i>=0) D.attendance[i]=r; else D.attendance.push(r);
  if(r.status==='present'&&!r.leave) D.here.add(id); else D.here.delete(id); render();
  return write({table:'attendance',kind:'upsert',rows:[{member_id:id,status:r.status,arrive:r.arrive||null,leave:r.leave||null}]});
};
/* QR igual que en el coro: el código cambia cada 5 segundos */
let qrT=null, scanS=null, scanR=null;
function stopQr(){ if(qrT){ clearInterval(qrT); qrT=null; } }
function stopScan(){ if(scanR){ cancelAnimationFrame(scanR); scanR=null; } if(scanS){ scanS.getTracks().forEach(t=>t.stop()); scanS=null; } }
async function showQr(k){
  k=k==='out'?'out':'in';
  try{ await loadScript('lib/qrcode.js','qrcode'); }catch(e){ return toast('📴 Sin cobertura: no se puede mostrar el QR'); }
  sheet(`<div class="seg" style="margin-right:50px"><button class="${k==='in'?'on':''}" data-act="showQr" data-v="in">Llegada</button><button class="${k==='out'?'on':''}" data-act="showQr" data-v="out">Salida</button></div><h2>QR de ${k==='in'?'llegada':'salida'}</h2><div class="qr" id="qrB"></div><p class="hint" id="qrI" style="text-align:center">El código cambia cada 5 segundos.</p><p class="hint">Cada uno lo escanea desde <b>Mi panel</b>. A quien no tenga la app, márcalo a mano en la lista.</p>`);
  const box=$('qrB'); let prev=null, run=false;
  const tick=async()=>{
    if(!box.isConnected) return stopQr(); if(run) return; run=true;
    const code=Array.from(crypto.getRandomValues(new Uint8Array(6))).map(b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');
    const {error}=await sb.from('checkin_codes').upsert({kind:k,code,prev,updated_at:new Date().toISOString()}); run=false; const inf=$('qrI'); if(!inf) return;
    if(error){ inf.textContent='📴 Sin cobertura: el QR no funcionará hasta que vuelva.'; return; } prev=code;
    const r=qrcode(0,'M'); r.addData(location.origin+location.pathname+(k==='in'?'#llegada=':'#salida=')+code); r.make(); box.innerHTML=r.createSvgTag({cellSize:6,margin:0,scalable:true}); inf.textContent='El código cambia cada 5 segundos.';
  };
  await tick(); stopQr(); if(box.isConnected) qrT=setInterval(tick,5000);
}
async function startScan(k){
  if(!navigator.onLine) return toast('📴 Necesitas cobertura para fichar');
  if(!navigator.mediaDevices) return toast('Este móvil no deja usar la cámara. Pide que te marquen a mano.');
  try{ await loadScript('lib/jsQR.js','jsQR'); }catch(e){ return toast('📴 Sin cobertura: no se puede abrir el escáner'); }
  sheet(`<h2>Escanea el QR de ${k==='out'?'salida':'llegada'}</h2><div style="border-radius:18px;overflow:hidden;background:#000;aspect-ratio:1;max-width:340px;margin:0 auto"><video id="scV" playsinline muted style="width:100%;height:100%;object-fit:cover"></video></div><p id="scI" class="hint" style="text-align:center">Apunta al QR que enseña quien pasa lista.</p><canvas id="scC" hidden></canvas>`);
  let st; try{ st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}}); }catch(e){ if($('scI')) $('scI').textContent='No se ha podido abrir la cámara. Mira en Ajustes del móvil que la app tenga permiso.'; return; }
  const v=$('scV'), c=$('scC'); if(!v){ st.getTracks().forEach(t=>t.stop()); return; }
  scanS=st; const x=c.getContext('2d',{willReadFrequently:true}); v.srcObject=st; await v.play().catch(()=>{});
  const loop=()=>{
    if(!scanS) return;
    if(v.readyState>=2&&v.videoWidth){
      const w=480, h=Math.round(v.videoHeight*w/v.videoWidth); c.width=w; c.height=h; x.drawImage(v,0,0,w,h);
      const r=jsQR(x.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'}), m=r&&r.data.match(/#(llegada|salida)=([A-Z0-9]{4,12})/i);
      if(m){ if((m[1].toLowerCase()==='salida')===(k==='out')) return fichar(k,m[2]); $('scI').textContent=`Ese es el QR de ${m[1].toLowerCase()}. Pide el de ${k==='out'?'salida':'llegada'}.`; }
    }
    scanR=requestAnimationFrame(loop);
  };
  loop();
}
async function fichar(k,code){
  sheet('<h2>Fichando…</h2>');
  try{ const hm=await q(sb.rpc('fichar',{p_kind:k,p_code:code}),true); sheet(`<div style="text-align:center;padding:10px 0"><div style="font-size:54px">${k==='in'?'✅':'👋'}</div><h2>${k==='in'?'Llegada':'Salida'} apuntada a las ${esc(hm)}</h2><button class="btn" data-act="closeSheet">Hecho</button></div>`); reload(['attendance']); }
  catch(e){ sheet(`<h2>No se ha podido fichar</h2><p class="muted">${esc(isNetErr(e)?'Sin cobertura. Inténtalo otra vez.':traducir(e.message))}</p><button class="btn" data-act="scan" data-v="${k}">Volver a escanear</button>`); }
}

/* ---------- caja de tickets ---------- */
let cart={}, given='', posCat='comida', payM='efectivo', payTot=0, posUlt=null;
const cartTotal = () => Object.entries(cart).reduce((t,[id,n])=>t+n*((find('products',id)||{}).price_cents||0),0);
// Ventana de cobro: no deja generar el pedido en efectivo hasta apuntar lo que dan
function paySheet(){
  const tot=payTot=cartTotal(); if(!tot) return sheet('');
  const ef=payM==='efectivo', bil=[500,1000,2000,5000].filter(b=>b>tot).slice(0,3);
  sheet(`<h2>Cobrar</h2><div class="ptot"><span>Total</span><b id="payTot">${eur(tot)}</b></div>
    <div class="seg">${[['efectivo','Efectivo'],['bizum','Bizum']].map(([k,l])=>`<button data-act="payM" data-v="${k}" class="${payM===k?'on':''}">${l}</button>`).join('')}</div>
    ${ef?`<label for="posG">Me dan (€)</label><input id="posG" data-in="given" inputmode="decimal" autocomplete="off" value="${esc(given)}" placeholder="0,00">
    <div class="bil"><button data-act="payN" data-v="${tot}">Justo</button>${bil.map(b=>`<button data-act="payN" data-v="${b}">${b/100} €</button>`).join('')}</div>
    <div class="ptot vu" role="status"><span id="posL">Vuelta</span><b id="posV">–</b></div>`:'<p style="margin:14px 0">Comprueba que el Bizum ha llegado antes de seguir.</p>'}
    <button class="btn sol" id="payOk" data-act="cobrar" data-v="${payM}">${PED()?'Pagado: generar QR del pedido':'Pagado'}</button>
    <button class="btn sec" data-act="closeSheet">Volver al pedido</button><button class="btn danger" data-act="payX">Anular pedido</button>`);
  payUI(); if(ef&&matchMedia('(pointer:fine)').matches) $('posG').focus();
}
function payUI(){ const v=$('posV'); if(!v) return pantCart(); const g=toCents(given), d=g-payTot; $('posL').textContent=g&&d<0?'Faltan':'Vuelta'; v.textContent=g?eur(Math.abs(d)):'–'; v.className=g&&d<0?'neg':''; $('payOk').disabled=!g||d<0; pantCart(); }
function vCaja(){
  Object.keys(cart).forEach(id=>{ if(!find('products',id)) delete cart[id]; }); quitaAgotados(); if($('payTot')&&payTot!==cartTotal()) setTimeout(paySheet); setTimeout(pantCart);
  const tot=cartTotal(), ts=[...D.tickets].sort(desc('created_at')), cats=[['comida','Comida'],['bebida','Bebidas'],['cafe','Café y dulces']];
  const prod=k=>D.products.filter(p=>p.active&&p.price_cents&&p.cat===k).sort((a,b)=>!!a.agotado-!!b.agotado||a.sort-b.sort).map(p=>p.agotado?`<button disabled class="ago"><s>${esc(p.name)}</s><small>Agotado</small></button>`:`<button data-act="posAdd" data-id="${p.id}" class="${cart[p.id]?'on':''}">${esc(p.name)}<small>${eur(p.price_cents)}</small>${cart[p.id]?`<i>${cart[p.id]}</i>`:''}</button>`).join('')||'<p class="muted" style="grid-column:1/-1">Aquí no hay nada con precio. Ponlo en «Menú y precios».</p>';
  // En el móvil se ve una categoría cada vez; en tablet y PC, las tres columnas, y en PC el ticket siempre a la derecha
  return head('Caja de tickets',PRE()?`${pantFijo&&!$('qrNum')?`<button class="btn sm sol" data-act="sigCli">Siguiente cliente</button>`:''}<button class="btn sm sec" data-act="pantAsk">${I.pant} Pantalla</button>`:'')+`<div class="caja"><div class="cprod"><div class="seg">${cats.map(([k,l])=>`<button data-act="posCat" data-v="${k}" class="${posCat===k?'on':''}">${l}</button>`).join('')}</div>
    ${cats.map(([k,l])=>`<section class="cat ${k} ${posCat===k?'on':''}"><h2>${l}</h2><div class="pos">${prod(k)}</div></section>`).join('')}</div>
    <aside class="tkp ${tot?'':'vacio'}"><div class="card tkc"><h2>Ticket</h2><div class="tkl" data-sc="tk">${Object.entries(cart).map(([id,n])=>{ const p=find('products',id); return `<div class="li" data-tk="${id}"><span class="g">${esc(p.name)}</span><button class="ic" data-act="posSub" data-id="${id}" aria-label="Quitar uno">−</button><b style="min-width:22px;text-align:center">${n}</b><button class="ic" data-act="posAdd" data-id="${id}" aria-label="Añadir uno">＋</button><span class="r" style="min-width:62px">${eur(n*p.price_cents)}</span></div>`; }).join('')||'<div class="empty">Pulsa lo que pida el cliente.</div>'}</div></div>
      <div class="cobro"><div class="row"><div class="tot">${eur(tot)}</div><button class="btn sol" data-act="pagar" ${tot?'':'disabled'}>Cobrar</button></div></div></aside>
    <div class="card ult"><h2>Últimos tickets</h2>${PED()?`<div class="row" style="margin:0 0 12px"><button class="btn sec" style="margin:0" data-act="barScan">${I.qr} Escanear</button><input id="cajN" enterkeyhint="go" autocomplete="off" autocapitalize="characters" placeholder="Pedido: A-01" aria-label="Buscar un ticket por su número" style="flex:0 1 48%"></div>`:''}<p class="hint" style="margin-top:-4px">${plural(ts.filter(t=>!t.voided).length,'ticket')} · ${eur(M.cuentas(D).ventas)}</p><div class="ultl">${ts.slice(0,15).map(t=>`<button class="li" data-act="ticket" data-id="${t.id}"><span class="g"><b>${t.num?nP(t.num):'Por subir'}</b> <span class="det">${new Date(t.created_at).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}${t.pay==='bizum'?' · Bizum':''}</span><br><span class="det">${esc(t.items.map(i=>i.n+' '+i.name).join(', '))}</span></span>${t.voided?'<span class="tag abs">Anulado</span>':`${t.cambios&&t.cambios.length?'<span class="tag">Cambiado</span>':''}${PED()?(porPedir(t)?'<span class="tag late">Le queda</span>':'<span class="tag ok">Todo pedido</span>'):''}<span class="r">${eur(t.total_cents)}</span>`}</button>`).join('')||'<p class="muted" style="margin:0">Todavía no se ha cobrado nada.</p>'}</div></div></div>`;
}

/* ---------- apuntados ---------- */
let sgF='pending';
const sgDet = s => (s.detail||'').split('\n').map(l=>{ const i=l.indexOf(':'); return {a:l.slice(0,i),t:l.slice(i+1).trim()}; }).filter(x=>x.a&&x.t);
function vApuntados(){
  const c=k=>D.signups.filter(s=>s.status===k), l=c(sgF).sort(desc('created_at')), nm=c('ok').filter(s=>!s.mailed_at).length;
  const cuenta=D.areas.filter(a=>a.public_label).sort((a,b)=>a.sort-b.sort).map(a=>[a,gente(c('ok').filter(s=>s.activities.includes(a.key)))]).filter(x=>x[1]);
  return head('Apuntados')+`<div class="card"><h2>Enlace para apuntarse</h2><p class="muted" style="margin:0;overflow-wrap:anywhere">${esc(signupUrl())}</p><div class="row" style="margin-top:12px"><button class="btn" style="margin:0" data-act="shareSignup">${I.share} Compartir</button><button class="btn sec" style="margin:0" data-act="goPublic">Ver la página</button></div></div>
    <div class="seg">${[['pending','Por validar'],['ok','Validados'],['no','Descartados']].map(([k,t])=>`<button data-act="sgF" data-v="${k}" class="${sgF===k?'on':''}">${t} (${c(k).length})</button>`).join('')}</div>
    ${sgF==='pending'&&l.length>1?`<button class="btn" style="margin:0 0 12px" data-act="sgAll">Validar los ${l.length}</button>`:''}${sgF==='ok'&&nm?`<button class="btn sec" style="margin:0 0 12px" data-act="sgMail">✉️ Enviar ${plural(nm,'correo pendiente','correos pendientes')}</button>`:''}
    <div class="card">${l.map(s=>`<button class="li" data-act="sgOpen" data-id="${s.id}"><span class="g"><b>${esc(s.name)} ${esc(s.surname)}</b>${s.companions?` <span class="tag az">+${s.companions}</span>`:''}<br><span class="det">${esc(s.activities.map(a=>area(a).name).join(', '))}</span></span>${s.mailed_at?'<span class="tag ok">Confirmado</span>':'<span class="muted">›</span>'}</button>`).join('')||'<div class="empty">No hay nadie aquí.</div>'}</div>
    ${cuenta.length?`<div class="card"><h2>Validados, contando acompañantes</h2>${cuenta.map(([a,n])=>`<div class="li"><span class="g">${a.icon} ${esc(a.name)}</span><span class="r">${n}</span></div>`).join('')}</div>`:''}
    ${D.signups.length?'<button class="btn danger" data-act="sgWipe">Borrar los datos de los apuntados</button><p class="hint">Hazlo cuando acabe la Jornada: es lo que se promete en el formulario.</p>':''}`;
}
async function validar(list){
  for(const s of list){
    patch('signups',s.id,{status:'ok'}); const quien=s.name+' '+s.surname;
    for(const x of sgDet(s)){
      if(SP[x.a]&&!D.teams.some(t=>t.sport===x.a&&norm(t.name)===norm(x.t))){ const id=newId(); await put('teams',{id,sport:x.a,name:x.t,grp:null,lot:Math.random()}); await put('team_admin',{team_id:id,contact:quien,phone:s.email,players:null,paid:false,paid_cents:0}); }
      if(x.a==='mercadillo'&&!D.vendors.some(v=>norm(v.name)===norm(quien)||norm(v.owner||'')===norm(quien))) await put('vendors',{id:newId(),name:quien,...(await conResp()?{owner:quien}:{}),sells:x.t,phone:s.email});
    }
  }
  render(); await mandar(list.map(s=>s.id));
}
async function mandar(ids){
  let ok=0; toast('✉️ Enviando la confirmación…');
  for(let i=0;i<ids.length;i+=25){
    const r=await notify({type:'signup_ok',ids:ids.slice(i,i+25)},true);
    if(!r) return toast('Validado, pero el correo no se ha podido enviar');
    if(r.mail===false) return toast('Validado. Falta configurar el correo para enviar la confirmación');
    ok+=r.mailed.length; r.mailed.forEach(id=>{ const s=find('signups',id); if(s) s.mailed_at=new Date().toISOString(); });
  }
  render(); toast(ok===ids.length?`✉️ ${plural(ok,'confirmación enviada','confirmaciones enviadas')}`:`⚠️ Enviados ${ok} de ${ids.length}. Puede que se haya acabado el cupo del mes`);
}

/* ---------- equipo y usuarios ---------- */
function vEquipo(){
  const st=k=>D.profiles.filter(p=>p.status===k).sort((a,b)=>a.full_name.localeCompare(b.full_name,'es')), P=st('pending'), A=st('approved'), R=st('rejected'), act=activos(), ina=D.members.filter(m=>m.active===false).sort(byName);
  const u=p=>`<button class="li" data-act="user" data-id="${p.id}"><span class="g"><b>${esc(p.full_name)}</b><br><span class="det">@${esc(p.username)}${p.status==='approved'?' · '+(p.member_id?esc(mName(p.member_id)):'<span class="neg">sin asociar</span>'):''}</span></span>${p.is_admin?'<span class="tag late">Admin</span>':''}${p.status==='approved'?`<span class="tag ${D.pushN[p.id]?'ok':''}">${D.pushN[p.id]?'Con avisos':'Sin avisos'}</span>`:'<span class="muted">›</span>'}</button>`;
  const m=x=>{ const t=[...new Set(D.assignments.filter(a=>a.member_id===x.id).map(a=>area(a.area).name))]; return `<button class="li" data-act="memb" data-id="${x.id}"><span class="g"><b>${esc(x.name)}</b><br><span class="det">${esc(t.join(', ')||'Sin tareas')}</span></span>${A.some(p=>p.member_id===x.id)?'<span class="tag ok">Usa la app</span>':''}</button>`; };
  return head('Equipo y usuarios',add('membAdd'))+(P.length?`<div class="card" style="border:2px solid var(--rojo)"><h2>Piden acceso</h2>${P.map(u).join('')}</div>`:'')
    +`<div class="card"><h2>El equipo (${act.length})</h2><p class="hint" style="margin-top:-4px">¿Muchos de golpe? <a href="#" data-act="bulk">Pega una lista</a>.</p>${act.map(m).join('')||'<div class="empty">Todavía no hay nadie.</div>'}</div>
    <div class="card"><h2>Usuarios con acceso (${A.length})</h2>${A.map(u).join('')}</div>${ina.length?`<div class="card"><h2>Ya no vienen</h2>${ina.map(m).join('')}</div>`:''}${R.length?`<div class="card"><h2>Sin acceso</h2>${R.map(u).join('')}</div>`:''}`;
}
function userSheet(p){
  const self=p.id===me.id, used=new Set(D.profiles.filter(x=>x.id!==p.id&&x.status==='approved').map(x=>x.member_id)), same=!p.member_id&&activos().find(m=>norm(m.name)===norm(p.full_name)&&!used.has(m.id));
  form(esc(p.full_name),[{k:'member',l:'¿Quién es en el equipo?',t:'select',v:p.member_id||(same?same.id:p.status==='pending'?'*':''),o:[['','— Sin asociar —'],['*',`＋ Añadir a «${p.full_name}» al equipo`],...activos().filter(m=>!used.has(m.id)).map(m=>[m.id,m.name])]},
    ...(self?[]:[{k:'is_admin',l:'Es administrador',t:'check',v:p.is_admin,h:'Puede verlo y cambiarlo todo.'}])],
    async v=>{
      let mid=v.member; if(mid==='*'){ mid=newId(); await put('members',{id:mid,name:p.full_name,active:true}); }
      const was=p.status; await patch('profiles',p.id,{member_id:mid,status:'approved',...(self?{}:{is_admin:v.is_admin})}); if(self) me.member_id=mid; if(was!=='approved') notify({type:'approved',id:p.id},true);
    },
    {note:`@${esc(p.username)}${p.email?' · '+esc(p.email):''}`,btn:p.status==='approved'?'Guardar':'Aceptar',
     extra:p.status==='approved'&&!self?`<label for="uP">Ponerle una contraseña nueva</label><div class="row"><input id="uP" autocomplete="off" autocapitalize="none" placeholder="mínimo 6 caracteres"><button class="btn sm sec" data-act="userPass" data-id="${p.id}">Cambiar</button></div>`:'',
     del:self||p.status==='rejected'?null:()=>patch('profiles',p.id,{status:'rejected',is_admin:false}),delTxt:p.status==='pending'?'Rechazar':'Quitar el acceso'});
}

/* ---------- actividades y tareas ---------- */
function vTareas(){
  const l=D.areas.filter(a=>a.active&&a.key!=='asistir'&&manages(a.key)).sort((a,b)=>a.sort-b.sort), off=D.areas.filter(a=>!a.active).sort((a,b)=>a.sort-b.sort);
  return head('Actividades y tareas',isAdmin()?add('areaEdit','Actividad'):'')+l.map(a=>{
    const t=D.assignments.filter(x=>x.area===a.key).sort((x,y)=>y.is_manager-x.is_manager||x.role.localeCompare(y.role));
    return `<div class="card"><div class="row"><h2 style="margin:0">${a.icon} ${esc(a.name)}</h2>${isAdmin()?`<button class="ic" style="flex:0 0 auto" data-act="areaEdit" data-id="${a.key}" aria-label="Editar ${esc(a.name)}">✎</button>`:''}<button class="btn sm sec" data-act="asgEdit" data-area="${a.key}" aria-label="Asignar a alguien a ${esc(a.name)}">＋</button></div>${a.note?`<p class="hint">${esc(a.note)}</p>`:''}${t.map(x=>`<button class="li" data-act="asgEdit" data-id="${x.id}" data-area="${a.key}"><span class="g"><b>${esc(mName(x.member_id))}</b><br><span class="det">${esc(x.role)}${x.note?': '+esc(x.note):''}${turno(x)?' · '+turno(x):''}</span></span>${x.is_manager?'<span class="tag az">Responsable</span>':''}</button>`).join('')||'<p class="muted" style="margin:6px 0 0">Falta asignar gente.</p>'}</div>`; }).join('')
   +(isAdmin()&&off.length?`<div class="card"><h2>Sin usar este año</h2><p class="hint" style="margin-top:-4px">Estaban en el Excel del año pasado. Toca una para activarla.</p><div class="chips" style="margin-top:10px">${off.map(a=>`<button class="chip" data-act="areaOn" data-id="${a.key}">${a.icon} ${esc(a.name)}</button>`).join('')}</div></div>`:'');
}
function asgSheet(id,ak){
  const x=find('assignments',id)||{area:ak}, a=area(ak), adm=isAdmin();
  if(x.is_manager&&!adm) return toast('Solo un administrador puede cambiar a los responsables');
  if(!activos().length) return toast('Primero añade gente en «Equipo y usuarios»');
  form(`${a.icon} ${esc(a.name)}`,[{k:'member_id',l:'Persona',t:'select',v:x.member_id,o:[['','Elige…'],...activos().map(m=>[m.id,m.name])]},
    {k:'role',l:'¿Qué hará?',t:'select',v:x.role,o:[...new Set([...a.roles,'Otros',...(x.role?[x.role]:[])])].map(r=>[r,r])},{k:'note',l:'Detalle',v:x.note,ph:'Si eliges «Otros», escribe aquí qué hará'},
    {t:'html',v:'<div class="row">'},{k:'from_time',l:'Desde',t:'time',v:x.from_time},{k:'to_time',l:'Hasta',t:'time',v:x.to_time},{t:'html',v:'</div>'},
    ...(adm?[{k:'is_manager',l:'Es responsable de esta actividad',t:'check',v:x.is_manager,h:'Podrá gestionarla desde su móvil.'}]:[])],
    v=>{ if(!v.member_id){ toast('Elige a la persona'); return false; } if(v.role==='Otros'&&!v.note){ toast('Escribe qué hará'); return false; } put('assignments',{id:x.id||newId(),area:ak,is_manager:false,...v}); },
    {note:'Deja las horas vacías si está todo el día.',del:id?()=>del('assignments',id):null,delTxt:'Quitar',after:()=>{ const r=$('f_role'), c=$('f_is_manager'); if(c&&!id){ const f=()=>{ c.checked=r.value==='Encargado'; }; r.onchange=f; f(); } }});
}

/* ---------- capilla, menú, mercadillo ---------- */
function vCapilla(){
  const j=J(), l=D.signups.filter(s=>s.activities.includes('capilla')&&s.status==='ok');
  return head('Capilla')+`<div class="card"><h2>Rezo del rosario</h2>${par('Hora',esc(j.rosario_time||'Por fijar'))}${par('Punto de encuentro',esc(j.rosario_point||'Por fijar'))}${isAdmin()?'<button class="btn sec" data-act="rosario">Cambiar hora y punto</button>':''}<p class="hint">Unos 10 minutos antes, a todo el equipo de la capilla le llega un aviso para ir a buscar a los asistentes.</p></div>
  <div class="card"><h2>Equipo</h2>${people('capilla')}</div><div class="card"><h2>Asistentes (${gente(l)})</h2>${l.map(s=>`<div class="li"><span class="g"><b>${esc(s.name)} ${esc(s.surname)}</b></span>${s.companions?`<span class="tag az">+${s.companions}</span>`:''}</div>`).join('')||'<p class="muted" style="margin:0">Todavía no hay nadie apuntado.</p>'}</div>`;
}
function vMenu(){
  return head('Menú y precios',add('prodEdit'))+(puedeAgotar()?'<button class="btn sec" style="margin:0 0 12px" data-act="agotaVer">Se ha agotado algo</button>':'')+[['comida','Comida'],['bebida','Bebidas'],['cafe','Café y dulces']].map(([c,t])=>`<div class="card"><h2>${t}</h2>${D.products.filter(p=>p.cat===c).sort((a,b)=>a.sort-b.sort).map(p=>`<button class="li" data-act="prodEdit" data-id="${p.id}"><span class="g ${p.active?'':'fuera'}">${esc(p.name)}</span>${p.active?p.agotado?'<span class="tag abs">Agotado</span>':'':'<span class="tag">No se vende</span>'}<span class="r">${p.price_cents?eur(p.price_cents):'<span class="tag abs">Sin precio</span>'}</span></button>`).join('')||'<p class="muted" style="margin:0">Nada todavía.</p>'}</div>`).join('');
}
// El campo del responsable solo aparece si ya se ha ejecutado el supabase.sql que lo trae
let hayResp=false;
async function conResp(){ if(!hayResp) hayResp=D.vendors.some(v=>v.owner!==undefined); if(!hayResp) try{ const {error}=await sb.from('vendors').select('owner').limit(1); hayResp=!error; }catch(e){} return hayResp; }
function vMercadillo(){
  return head('Mercadillo',add('vendEdit','Puesto'))+`<div class="card">${[...D.vendors].sort(byName).map(v=>`<button class="li" data-act="vendEdit" data-id="${v.id}"><span class="g"><b>${esc(v.name)}</b><br>${v.owner&&norm(v.owner)!==norm(v.name)?`<span class="det">Responsable: ${esc(v.owner)}</span><br>`:''}<span class="det">${esc(v.sells||'Sin indicar qué vende')}${v.spot?' · '+esc(v.spot):''}</span></span></button>`).join('')||'<div class="empty">Todavía no hay puestos.</div>'}</div><p class="hint">Lo que gana cada puesto es suyo, así que no entra en las cuentas.</p>`;
}

/* ---------- dinero ---------- */
function vIngresos(){
  return head('Otras ganancias',add('ingEdit'))+`<div class="card">${[...D.ingresos].sort(desc('created_at')).map(x=>`<button class="li" data-act="ingEdit" data-id="${x.id}"><span class="g"><b>${esc(x.concept)}</b><br><span class="det">${x.area?area(x.area).icon+' '+esc(area(x.area).name):'Otra'}</span></span><span class="r">${eur(x.amount_cents)}</span></button>`).join('')||'<div class="empty">Apunta aquí lo que se recauda con el bingo y las demás actividades.</div>'}</div><p class="hint">La barra y las cuotas de los equipos se suman solas. El premio del bingo se apunta en Gastos.</p>`;
}
const CG={comida:'Comida',bebida:'Bebida',colegio:'Colegio',otros:'Otros'};
function vGastos(){
  const c=M.cuentas(D);
  return head('Gastos',add('gasEdit'))+`<div class="tiles"><div class="num az"><span>Ya pagado</span><b>${eur(c.gastos)}</b></div><div class="num"><span>Previsto</span><b>${eur(c.previstos)}</b></div></div>`
  +Object.entries(CG).map(([k,t])=>{ const l=D.gastos.filter(g=>g.cat===k).sort((a,b)=>a.concept.localeCompare(b.concept,'es')); return l.length?`<div class="card"><h2>${t}</h2>${l.map(g=>`<button class="li" data-act="gasEdit" data-id="${g.id}"><span class="g"><b>${esc(g.concept)}</b><br><span class="det">${eur(g.price_cents)}${Number(g.qty)!==1||g.unit?` × ${Number(g.qty).toLocaleString('es-ES')} ${esc(g.unit||'')}`:''}</span></span>${g.bought?'':'<span class="tag late">Previsto</span>'}<span class="r">${eur(M.gastoTotal(g))}</span></button>`).join('')}</div>`:''; }).join('')
  +'<p class="hint">Los del Excel del año pasado están como «previstos». Cuando compres algo, ábrelo, corrige precio y cantidad y márcalo como pagado.</p>';
}
function vCartera(){
  const c=M.cuentas(D), l=k=>D.cartera.filter(x=>x.kind===k).map(x=>`<button class="li" data-act="carEdit" data-id="${x.id}"><span class="g"><b>${esc(x.concept)}</b></span>${x.returned?'<span class="tag ok">Devuelto</span>':''}<span class="r">${eur(x.amount_cents)}</span></button>`).join('');
  return head('Cartera',add('carEdit'))+`<div class="num az" style="margin-bottom:12px"><span>Dinero disponible ahora</span><b style="font-size:34px" ${c.saldo<0?'class="neg"':''}>${eur(c.saldo)}</b></div>
  <div class="card"><h2>De dónde sale</h2>${lin('Adelantos por devolver',c.prestamos,'＋')}${lin('Donaciones',c.donaciones,'＋')}${lin('Equipos que han pagado',c.equipos,'＋')}${lin('Caja de tickets',c.ventas,'＋')}${lin('Bingo y otras',c.otros,'＋')}${lin('Gastos pagados',c.gastos,'−')}</div>
  <div class="card"><h2>Adelantos (se devuelven enteros)</h2>${l('prestamo')||'<p class="muted" style="margin:0">Por ejemplo, lo que adelanta el viaje a Seúl para la bebida.</p>'}</div>
  <div class="card"><h2>Donaciones</h2>${l('donacion')||'<p class="muted" style="margin:0">Por ejemplo, las de la parroquia para la comida.</p>'}</div>`;
}
function vReparto(){
  const j=J(), c=M.cuentas(D), h=head('Reparto del dinero'), dr=S().donaciones_reparto;
  const cuentas=`<div class="card"><h2>Las cuentas</h2>${lin('Caja de tickets',c.ventas,'＋')}${lin('Cuotas de los equipos',c.equipos,'＋')}${lin('Bingo y otras',c.otros,'＋')}${dr?lin('Donaciones',c.donaciones,'＋'):''}${lin('Gastos pagados',c.gastos,'−')}<div class="li"><b class="g">Ganancia para repartir</b><span class="r ${c.ganancia<0?'neg':''}" style="font-size:20px">${eur(c.ganancia)}</span></div>
    ${c.prestamos?`<p class="hint">Aparte, hay que devolver ${eur(c.prestamos)} de adelantos. Ya están en la cartera, no salen de la ganancia.</p>`:''}${c.donaciones&&!dr?`<p class="hint">Las donaciones (${eur(c.donaciones)}) no se reparten: se quedan en la cartera. Se cambia en Datos y ajustes.</p>`:''}</div>`;
  if(j.status==='preparacion'||j.status==='en_curso') return h+cuentas+`<div class="card"><p class="muted" style="margin:0">Se podrá repartir cuando pulses «Terminar la Jornada» en Pasar lista.</p></div>`;
  const done=j.status==='repartida', p=done?null:M.calc(D.attendance,j.list_start,j.end_time,c.ganancia,S());
  const rows=(done?D.attendance.map(a=>({member_id:a.member_id,present:a.present_min,cents:a.amount_cents})):[...p.rows]).sort((a,b)=>b.cents-a.cents||mName(a.member_id).localeCompare(mName(b.member_id),'es'));
  const tabla=`<div class="card"><h2>${done?'Lo que ha ganado cada uno':'Así quedaría'}</h2><table><tr><th>Persona</th><th class="n">Tiempo</th><th class="n">Le toca</th></tr>${rows.map(x=>`<tr><td>${esc(mName(x.member_id))}</td><td class="n">${x.present?minTxt(x.present):'No vino'}</td><td class="n"><b>${eur(x.cents)}</b></td></tr>`).join('')}</table><p class="hint">Por el redondeo sobran ${eur(done?j.sobrante_cents:p.sobrante)}, que se quedan en la cartera.</p></div>`;
  if(done) return h+`<div class="num az" style="margin-bottom:12px"><span>Repartido</span><b style="font-size:32px">${eur(j.repartido_cents)}</b></div>${Math.max(0,c.ganancia)!==j.pot_cents?`<div class="card" style="border:2px solid var(--rojo)"><b>Las cuentas han cambiado después de repartir.</b><p class="hint">Se repartió sobre ${eur(j.pot_cents)} y ahora la ganancia es ${eur(c.ganancia)}. Reabre el reparto para recalcularlo.</p></div>`:''}${tabla}
    <button class="btn" data-act="cashAsk">💶 Qué billetes dar a cada uno</button><button class="btn sec" data-act="sharePay">${I.share} Compartir el reparto</button><button class="btn sec" data-act="reopen">Reabrir para corregir</button>`;
  const w=[], np=D.attendance.filter(a=>a.status==='pending').length, tp=D.teams.filter(t=>!(find('team_admin',t.id)||{}).paid).length;
  if(c.previstos) w.push(`Hay ${eur(c.previstos)} en gastos «previstos» que no se están restando. Márcalos como pagados o bórralos.`);
  if(np) w.push(np===1?'1 persona sin marcar en la lista: cuenta como que no vino.':`${np} personas sin marcar en la lista: cuentan como que no vinieron.`);
  if(tp) w.push(`${plural(tp,'equipo')} sin pagar.`);
  return h+(w.length?`<div class="card" style="background:var(--warnb);border:0"><h2>Antes de repartir, revisa</h2>${w.map(x=>`<p style="margin:6px 0">${x}</p>`).join('')}</div>`:'')+cuentas+tabla+`<button class="btn" data-act="pay" ${p.repartido?'':'disabled'}>Las cuentas están bien: repartir ${eur(p.repartido)}</button><p class="hint" style="text-align:center">Cada uno lo verá en «Mi panel» y recibirá un aviso.</p>`;
}
function cashSheet(plan){
  const c=J().cash||{}, ppl=D.attendance.filter(a=>a.amount_cents>0).map(a=>({name:mName(a.member_id),cents:a.amount_cents})), dt=d=>d>=100?d/100+' €':d+' cts';
  if(!plan) return sheet(`<h2>Cuenta el dinero</h2><p class="hint" style="margin-top:-4px">Pon cuántos billetes y monedas hay para repartir.</p><div class="cash">${M.DENOMS.map(d=>`<label><span>${dt(d)}</span><input inputmode="numeric" data-den="${d}" value="${c[d]||''}" placeholder="0"></label>`).join('')}</div><button class="btn" data-act="cashSave">Ver qué dar a cada uno</button>`);
  const p=M.planCash(ppl,c), pz=g=>M.DENOMS.filter(d=>g[d]).map(d=>`<span class="pz">${g[d]} × ${dt(d)}</span>`).join('')||'<span class="muted">–</span>';
  sheet(`<h2>Qué dar a cada uno</h2><p class="hint" style="margin-top:-4px">${p.falta?`<span class="neg">No hay cambio para cuadrarlo exacto: faltan ${eur(p.falta)}. Cambiad algún billete y volved a contar.</span>`:'Sale exacto. Prepara un sobre por persona.'}</p>${p.out.map(x=>`<div class="li" style="display:block"><div class="row"><b>${esc(x.name)}</b><span class="r">${eur(x.cents)}</span></div>${pz(x.got)}${x.falta?`<div class="neg">Le faltan ${eur(x.falta)}</div>`:''}</div>`).join('')}<div class="li" style="display:block"><b>Se queda en la caja: ${eur(M.cashTotal(p.stock))}</b><br>${pz(p.stock)}</div><button class="btn sec" data-act="cashAsk" data-v="1">Volver a contar</button>`);
}

/* ---------- estadísticas ---------- */
function vendido(){ const v={}; D.tickets.filter(t=>!t.voided).forEach(t=>t.items.forEach(i=>{ const x=v[i.name]=v[i.name]||{name:i.name,n:0,c:0}; x.n+=i.n; x.c+=i.n*i.c; })); return Object.values(v).sort((a,b)=>b.n-a.n); }
function vStats(){
  const c=M.cuentas(D), v=vendido(), mx=v.length?v[0].n:1, ok=D.signups.filter(s=>s.status==='ok'), rl={}; ok.forEach(s=>{ const k=s.realidad||'Sin indicar'; rl[k]=(rl[k]||0)+1+s.companions; });
  const num=(t,x,az)=>`<div class="num ${az||''}"><span>${t}</span><b>${x}</b></div>`;
  return head('Estadísticas')+`<button class="btn" style="margin:0 0 12px" data-act="excel">Exportar a Excel</button><div class="tiles">${num('Ganancia',eur(c.ganancia),'az')}${num('Ingresos',eur(c.ingresos))}${num('Gastos',eur(c.gastos))}${num('Repartido',eur(J().repartido_cents))}${num('Han trabajado',D.attendance.filter(a=>a.status==='present').length)}${num('Apuntados',gente(ok))}</div>
  <div class="card"><h2>Lo más vendido</h2>${v.map(x=>`<div style="padding:8px 0"><div class="row"><span>${esc(x.name)}</span><span style="flex:0 0 auto"><b>${x.n}</b> <span class="det">${eur(x.c)}</span></span></div><div style="height:8px;border-radius:4px;background:var(--azul2);width:${Math.max(3,100*x.n/mx)}%;margin-top:4px"></div></div>`).join('')||'<p class="muted" style="margin:0">Todavía no hay ventas.</p>'}</div>
  <div class="card"><h2>Por persona</h2>${[...D.attendance].sort((a,b)=>b.amount_cents-a.amount_cents).map(a=>`<div class="li"><span class="g"><b>${esc(mName(a.member_id))}</b><br><span class="det">${a.present_min?minTxt(a.present_min):a.status==='present'?'Ha venido':'No vino'}</span></span><span class="r">${eur(a.amount_cents)}</span></div>`).join('')||'<p class="muted" style="margin:0">Aparecerá al pasar lista.</p>'}</div>
  ${ok.length?`<div class="card"><h2>De dónde vienen los apuntados</h2>${Object.entries(rl).sort((a,b)=>b[1]-a[1]).map(([k,n])=>par(esc(k),n)).join('')}</div>`:''}`;
}
async function excel(el){
  busy(el,true);
  try{
    await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js','XLSX');
    const X=window.XLSX, wb=X.utils.book_new(), e=c=>Math.round(c||0)/100, c=M.cuentas(D), j=J(), tn=id=>(team(id)||{}).name||'';
    const hoja=(n,h,rows,money=[])=>{ const ws=X.utils.aoa_to_sheet([h,...rows]); money.forEach(k=>rows.forEach((_,i)=>{ const z=ws[X.utils.encode_cell({r:i+1,c:k})]; if(z) z.z='#,##0.00 "€"'; })); ws['!cols']=h.map((t,k)=>({wch:Math.min(45,Math.max(String(t).length,...rows.map(r=>String(r[k]??'').length))+3)})); X.utils.book_append_sheet(wb,ws,n); };
    hoja('Resumen',['Concepto','Importe'],[['Caja de tickets',e(c.ventas)],['Cuotas de equipos',e(c.equipos)],['Bingo y otras',e(c.otros)],['Gastos pagados',-e(c.gastos)],['Ganancia para repartir',e(c.ganancia)],['Repartido',e(j.repartido_cents)],['Donaciones',e(c.donaciones)],['Adelantos por devolver',e(c.prestamos)],['Cartera antes de repartir',e(c.saldo)]],[1]);
    hoja('Reparto',['Persona','Llegó','Se fue','Minutos','Min. tarde','Min. antes','% del día','Ha ganado'],[...D.attendance].sort((a,b)=>b.amount_cents-a.amount_cents).map(a=>{ const p=a.status==='present'; return [mName(a.member_id),p?a.arrive||j.list_start:'No vino',p?a.leave||j.end_time||'':'',a.present_min,a.late_min,a.early_min,Math.round(Number(a.weight)*100),e(a.amount_cents)]; }),[7]);
    hoja('Tareas',['Actividad','Persona','Tarea','Detalle','Desde','Hasta','Responsable'],D.assignments.map(a=>[area(a.area).name,mName(a.member_id),a.role,a.note||'',a.from_time||'',a.to_time||'',a.is_manager?'Sí':'']));
    hoja('Gastos',['Tipo','Concepto','Precio','Cantidad','Unidad','Total','Estado'],D.gastos.map(g=>[CG[g.cat],g.concept,e(g.price_cents),Number(g.qty),g.unit||'',e(M.gastoTotal(g)),g.bought?'Pagado':'Previsto']),[2,5]);
    hoja('Cartera',['Tipo','Concepto','Importe','Devuelto'],D.cartera.map(x=>[x.kind==='prestamo'?'Adelanto':'Donación',x.concept,e(x.amount_cents),x.returned?'Sí':'']),[2]);
    hoja('Ventas',['Producto','Unidades','Importe'],vendido().map(x=>[x.name,x.n,e(x.c)]),[2]);
    hoja('Tickets',['Nº','Hora','Productos','Pago','Importe','Anulado','Sin recoger','Cambios'],D.tickets.map(t=>[t.num?nP(t.num):'',new Date(t.created_at).toLocaleString('es-ES'),t.items.map(i=>i.n+' '+i.name).join(', '),t.pay,e(t.total_cents),t.voided?'Sí':'',PED()?porPedir(t):'',(t.cambios||[]).map(c=>`${hora(c.at)}: ${eur(c.dif)} (antes: ${c.antes.map(i=>i.n+' '+i.name).join(', ')})`).join(' | ')]),[4]);
    hoja('Otras ganancias',['Actividad','Concepto','Importe'],D.ingresos.map(x=>[x.area?area(x.area).name:'',x.concept,e(x.amount_cents)]),[2]);
    hoja('Equipos',['Deporte','Equipo','Grupo','Contacto','Teléfono o correo','Pagado','Importe'],D.teams.map(t=>{ const a=find('team_admin',t.id)||{}; return [SP[t.sport].n,t.name,t.grp||'',a.contact||'',a.phone||'',a.paid?'Sí':'No',e(a.paid?a.paid_cents:0)]; }),[6]);
    hoja('Partidos',['Deporte','Fase','Hora','Pista','Equipo 1','Equipo 2','Resultado','Árbitro'],[...D.matches].sort(mSort).map(m=>[SP[m.sport].n,mInfo(m),m.start_time||'',m.court||'',tn(m.home_id),tn(m.away_id),m.score_h!=null?`${m.score_h}-${m.score_a}${m.pen_h!=null?` (${m.pen_h}-${m.pen_a})`:''}`:'',m.referee||'']));
    hoja('Mercadillo',['Puesto','Responsable','Vende','Sitio'],D.vendors.map(v=>[v.name,v.owner||'',v.sells||'',v.spot||'']));
    const name=`jornada-${j.date||today()}.xlsx`, f=new File([X.write(wb,{bookType:'xlsx',type:'array'})],name,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){ try{ await navigator.share({files:[f],title:name}); }catch(x){} }
    else { const a=document.createElement('a'); a.href=URL.createObjectURL(f); a.download=name; document.body.appendChild(a); a.click(); a.remove(); }
    toast('Excel listo ✅');
  }catch(x){ console.error(x); toast('⚠️ No se pudo crear el Excel. Comprueba la conexión'); } finally{ busy(el,false); }
}

/* ---------- datos y ajustes ---------- */
function vAjustes(){
  const j=J(), s=S();
  return head('Datos y ajustes')+`<div class="card"><h2>La Jornada</h2>${par('Fecha',j.date?fmtDate(j.date):'<span class="neg">Sin poner</span>')}${par('Empieza',esc(j.start_time))}${par('Sitio',esc(j.place))}${par('Inscripciones',j.signup_open?'Abiertas':'Cerradas')}<button class="btn" data-act="jorEdit">Cambiar datos</button></div>
  <div class="card"><h2>Puerta de acceso</h2><p class="muted" style="margin:0">Adonde lleva «Compartir ubicación». Está situada a partir del plano: compruébala en el mapa.</p><div class="row" style="margin-top:12px"><a class="btn sec" style="margin:0" href="${mapUrl()}" target="_blank" rel="noopener">Ver en el mapa</a><button class="btn sec" style="margin:0" data-act="gps">Estoy en la puerta</button></div></div>
  <div class="card"><h2>Reparto</h2>${par('Cortesía',s.tolerance+' min')}${par('Se reparte',s.mode==='tramos'?'Por tramos':'Según el tiempo')}${par('Redondeo',s.step>1?eur(s.step):'Sin redondeo')}${par('Donaciones',s.donaciones_reparto?'Se reparten':'Se quedan en la cartera')}<button class="btn sec" data-act="setEdit">Cambiar</button></div>
  <div class="card"><h2>Copia de seguridad</h2><button class="btn sec" style="margin:0" data-act="backup">Guardar una copia ahora</button><p class="hint">También se guarda sola al terminar y al repartir.</p></div>
  <div class="card"><h2>Volver a empezar</h2><p class="muted" style="margin:0">Para después de hacer pruebas. No toca el equipo, las tareas ni el menú.</p><button class="btn danger" data-act="resetAsk">Borrar datos de prueba…</button></div>`;
}
async function backup(){ try{ const data={fecha:new Date().toISOString(),version:VERSION}; ['jornada','settings','profiles','comandas',...LISTS.filter(t=>t!=='signups')].forEach(t=>{ data[t]=D[t]; }); await q(sb.from('backups').insert({data}),true); return true; }catch(e){ return false; } }
