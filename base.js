/* JORNADA DE JUVENTUD SP · base: datos, guardado sin cobertura, acceso. Viene de la app del coro. */
const CFG = window.JORNADA_CONFIG || {}, VERSION = 'v2.2.1', T = window.Torneo, M = window.Dinero;
const DEF = { tolerance:10, step:50, mode:'proporcional', donaciones_reparto:false, tramos:[{upto:10,pct:100},{upto:60,pct:90},{upto:180,pct:70},{upto:9999,pct:50}] };
const PK = {attendance:'member_id', team_admin:'team_id', torneos:'sport', areas:'key'};
const LISTS = ['members','areas','assignments','attendance','torneos','teams','team_admin','matches','products','tickets','gastos','cartera','ingresos','vendors','signups','announcements'];
let sb=null, authUser=null, me=null, tab='panel', sub=null, loading=true, booting=false, offline=false;
let D = Object.assign({comandas:[], jornada:{}, settings:{...DEF}, profiles:[], here:new Set(), pushN:{}}, Object.fromEntries(LISTS.map(t=>[t,[]])));
// Ventana para el público: #pantalla=barra o #pantalla=caja-1
const PANT = (location.hash.match(/^#pantalla=(barra|caja)(?:-(\d))?(?:&k=(\w+))?$/)||[]).slice(1), esPant = PANT.length>0, PKEY = PANT[2]||'';      // con clave, sin usuario
// Número de pedido: #A-01 … #A-100, #B-01 … (por dentro sigue siendo 1, 2, 3…)
const nP = n => { n=Number(n); if(!n) return '…'; let k=Math.floor((n-1)/100), l=''; do{ l=String.fromCharCode(65+k%26)+l; k=Math.floor(k/26)-1; }while(k>=0); return '#'+l+'-'+String((n-1)%100+1).padStart(2,'0'); };
let pendingLink = esPant ? '' : location.hash || '';

/* ---------- utilidades ---------- */
const $ = id => document.getElementById(id), val = id => ($(id)||{}).value;
const pad = n => String(n).padStart(2,'0');
const nowHM = () => { const d=new Date(); return pad(d.getHours())+':'+pad(d.getMinutes()); };
const today = () => { const d=new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur = c => ((c||0)/100).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
const eurIn = c => c ? (c/100).toFixed(2).replace('.',',') : '';
const toCents = v => { let s=String(v||'').replace(/\s|€/g,''); if(s.includes(',')) s=s.replace(/\./g,'').replace(',','.'); const n=parseFloat(s); return isNaN(n)?0:Math.round(n*100); };
const numIn = v => { const n=parseFloat(String(v||'').replace(/\s/g,'').replace(',','.')); return isNaN(n)?0:n; };
const fmtDate = (d,o) => d ? new Date(d+'T12:00:00').toLocaleDateString('es-ES',o||{weekday:'long',day:'numeric',month:'long'}) : 'Fecha por confirmar';
const minTxt = m => m>=60 ? Math.floor(m/60)+' h'+(m%60?' '+(m%60)+' min':'') : m+' min';
const plural = (n,a,b) => n+' '+(n===1?a:(b||a+'s'));
const byName = (a,b) => (a.name||'').localeCompare(b.name||'','es');
const desc = k => (a,b) => String(b[k]||'').localeCompare(String(a[k]||''));
const norm = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const newId = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,()=>(Math.random()*16|0).toString(16));
const J = () => D.jornada || {}, S = () => D.settings;
const pk = t => PK[t]||'id', find = (t,id) => (D[t]||[]).find(r=>r[pk(t)]===id);
const member = id => find('members',id), mName = id => (member(id)||{}).name||'?', area = k => find('areas',k)||{name:k,icon:'⭐',roles:[]};
const activos = () => D.members.filter(m=>m.active!==false).sort(byName);
const isAdmin = () => !!(me && me.is_admin && me.status==='approved');
const mine = () => me && me.member_id ? D.assignments.filter(a=>a.member_id===me.member_id) : [];
const manages = k => isAdmin() || mine().some(a=>a.area===k && a.is_manager), inArea = k => isAdmin() || mine().some(a=>a.area===k);
const mapUrl = () => `https://www.google.com/maps/search/?api=1&query=${J().lat},${J().lng}`;
const signupUrl = () => location.origin + location.pathname.replace(/index\.html$/,'') + 'apuntate.html';
const SP = {futbol:{n:'Fútbol sala',i:'⚽',u:'goles'}, voley:{n:'Voleibol',i:'🏐',u:'puntos'}};
const PISTAS = {futbol:['Pabellón','F1','F2','F3'], voley:['V1','V2','V3']}, DEFP = {futbol:['Pabellón','F1','F3'], voley:['V1','V2']};
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  panel:svg('<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>'),
  mapa:svg('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'),
  torneos:svg('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3"/>'),
  gestion:svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  avisos:svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'),
  qr:svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'),
  pant:svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  share:svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>')
};
function toast(t){ const e=$('toast'); e.textContent=t; e.classList.add('on'); clearTimeout(toast.t); toast.t=setTimeout(()=>e.classList.remove('on'),2800); }
function sheet(html){
  stopScan(); stopQr();
  $('sheet').innerHTML = html ? `<div class="sheet-bg" data-act="closeSheet"><div class="sheet" role="dialog" aria-modal="true"><button class="sheet-x" data-act="closeSheet" aria-label="Cerrar">✕</button>${html}</div></div>` : '';
  if(!html) pantCart();
}
function busy(el,on){ if(el) el.disabled=on; }
function traducir(m){
  m=String(m||'');
  if(/Invalid login credentials/i.test(m)) return 'Usuario o contraseña incorrectos';
  if(/already (been )?registered/i.test(m)) return 'Ese nombre de usuario ya existe';
  if(/Password should be at least/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres';
  if(/different from the old/i.test(m)) return 'Tiene que ser distinta de la anterior';
  if(/fetch|NetworkError|Load failed/i.test(m)) return 'Sin conexión. Inténtalo de nuevo';
  if(/Email not confirmed/i.test(m)) return 'Falta desactivar «Confirm email» en Supabase';
  if(/rate limit/i.test(m)) return 'Demasiados intentos, espera un poco';
  if(/row-level security|permission denied/i.test(m)) return 'No tienes permiso para cambiar esto';
  if(/expired|invalid.*(token|otp|link)/i.test(m)) return 'El enlace ha caducado. Pide otro';
  return m;
}
const isNetErr = e => !navigator.onLine || /fetch|network|load failed|timeout|offline/i.test(String(e&&(e.message||e)));
async function q(p,silent){ const {data,error}=await p; if(error){ console.error(error); if(!silent) toast('⚠️ '+traducir(error.message)); throw error; } return data; }
async function fn(body){ const {data,error}=await sb.functions.invoke('notify',{body}); if(error) throw error; return data; }
async function notify(body,quiet){
  try{ const d=await fn(body); if(!quiet&&d&&typeof d.sent==='number') toast(d.sent?`📣 Aviso enviado a ${plural(d.sent,'móvil','móviles')}`:'📣 Nadie tiene los avisos activados todavía'); return d; }
  catch(e){ console.warn('notify',e); if(!quiet) toast(isNetErr(e)?'📴 El aviso no se ha enviado: no hay conexión con el servidor':'⚠️ No se pudo enviar el aviso'); return null; }
}
function loadScript(src,g){ return new Promise((ok,ko)=>{ if(window[g]) return ok(); const s=document.createElement('script'); s.src=src; s.onload=ok; s.onerror=()=>ko(new Error('sin cobertura')); document.head.appendChild(s); }); }

/* ---------- formularios ---------- */
// campos: {k, l, t:'text|num|money|time|date|select|check|area|email|html', v, o:[[valor,texto]], ph, h}
let formDef=null;
function form(title, fields, save, o={}){
  formDef={fields,save,del:o.del};
  const f = x => {
    if(x.t==='html') return x.v;
    const id='f_'+x.k, a=`id="${id}"`;
    if(x.t==='check') return `<label class="check"><input type="checkbox" ${a} ${x.v?'checked':''}><span>${x.l}${x.h?`<br><span class="det">${x.h}</span>`:''}</span></label>`;
    let c;
    if(x.t==='select') c=`<select ${a}>${x.o.map(([v,t])=>`<option value="${esc(v)}" ${String(v)===String(x.v??'')?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
    else if(x.t==='area') c=`<textarea ${a} rows="${x.rows||4}" placeholder="${esc(x.ph||'')}" maxlength="${x.max||1000}">${esc(x.v||'')}</textarea>`;
    else c=`<input ${a} type="${{time:'time',date:'date',email:'email'}[x.t]||'text'}" ${x.t==='money'||x.t==='num'?'inputmode="decimal"':''} value="${esc(x.t==='money'?eurIn(x.v):x.t==='num'?String(x.v??'').replace('.',','):x.v??'')}" placeholder="${esc(x.ph||(x.t==='money'?'0,00':''))}" autocomplete="off">`;
    return `<div><label for="${id}">${x.l}</label>${c}${x.h?`<p class="hint">${x.h}</p>`:''}</div>`;
  };
  sheet(`<h2>${title}</h2>${o.note?`<p class="hint" style="margin-top:-4px">${o.note}</p>`:''}${fields.map(f).join('')}<button class="btn" data-act="formSave">${o.btn||'Guardar'}</button>${o.extra||''}${o.del?`<button class="btn danger" data-act="formDel">${o.delTxt||'Borrar'}</button>`:''}`);
  if(o.after) o.after();
}
function formVals(){
  const v={};
  formDef.fields.forEach(x=>{ const e=x.k&&$('f_'+x.k); if(!e) return; v[x.k]= x.t==='check'?e.checked: x.t==='money'?toCents(e.value): x.t==='num'?numIn(e.value): (e.value.trim()||null); });
  return v;
}

/* ---------- guardar (con cola sin cobertura, como en el coro) ---------- */
const OBX = () => 'jor-outbox-'+(authUser?authUser.id:''), CCH = () => 'jor-cache-'+(authUser?authUser.id:'');
let outbox=[], flushing=false;
const ls = (k,v) => { try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k,v); }catch(e){ return null; } };
function saveOutbox(){ ls(OBX(),JSON.stringify(outbox)); netBanner(); }
function saveCache(){ if(me&&me.status==='approved') ls(CCH(),JSON.stringify({me,D:{...D,here:[...D.here]}})); }
function readCache(){ try{ const c=JSON.parse(ls(CCH())||'null'); if(c) c.D.here=new Set(c.D.here||[]); return c; }catch(e){ return null; } }
function netBanner(){ const n=outbox.length; $('net').hidden=!(n||offline); $('net').textContent = n?`📴 Sin cobertura · ${plural(n,'cambio')} por subir`:'📴 Sin cobertura · viendo lo guardado en el móvil'; }
function runOp(o){
  if(o.kind==='rpc') return sb.rpc(o.fn,o.args);
  const t=sb.from(o.table);
  if(o.kind==='upsert') return t.upsert(o.rows);
  if(o.kind==='insert') return t.insert(o.rows);
  let x=o.kind==='update'?t.update(o.patch):t.delete();
  Object.entries(o.match).forEach(([k,v])=>{ x=x.eq(k,v); });
  return x;
}
async function write(op){
  op=JSON.parse(JSON.stringify(op));      // copia: lo que se guarda no cambia aunque sigamos tocando la pantalla
  if(outbox.length){ outbox.push(op); saveOutbox(); saveCache(); flush(); return true; }
  try{ const {error}=await runOp(op); if(error) throw error; if(offline){ offline=false; netBanner(); } saveCache(); return true; }
  catch(e){
    if(isNetErr(e)){ outbox.push(op); offline=true; saveOutbox(); saveCache(); toast('📴 Guardado en el móvil: se subirá al volver la cobertura'); return true; }
    console.error(e); toast('⚠️ '+traducir(e.message)); if(op.table==='comandas') loadCom().then(render); else reload([op.table]); return false;
  }
}
async function flush(){
  if(flushing||!outbox.length||!navigator.onLine) return;
  flushing=true; let n=0, bad=0;
  try{
    while(outbox.length){
      try{ const {error}=await runOp(outbox[0]); if(error) throw error; n++; }
      catch(e){ if(isNetErr(e)) break; console.warn('descartado',outbox[0],e); if(!/duplicate key/i.test(e.message||'')) bad++; }
      outbox.shift(); saveOutbox();
    }
    if(!outbox.length){ offline=false; netBanner(); toast(bad?`⚠️ ${plural(bad,'cambio')} sin guardar: revísalo`:`✅ ${plural(n,'cambio')} subido${n===1?'':'s'}`); await loadAll(); render(); }
  }catch(e){} finally{ flushing=false; }
}
function put(t,row){ const k=pk(t), i=D[t].findIndex(r=>r[k]===row[k]); if(i>=0) D[t][i]={...D[t][i],...row}; else D[t].push(row); return write({table:t,kind:'upsert',rows:[i>=0?D[t][i]:row]}); }
function patch(t,id,p){ const r=find(t,id); if(r) Object.assign(r,p); return write({table:t,kind:'update',patch:p,match:{[pk(t)]:id}}); }
function del(t,id){ D[t]=D[t].filter(r=>r[pk(t)]!==id); return write({table:t,kind:'delete',match:{[pk(t)]:id}}); }
const setJ = p => { Object.assign(D.jornada,p); return write({table:'jornada',kind:'update',patch:p,match:{id:1}}); };

/* ---------- cargar ---------- */
async function fetchAll(t){ const out=[]; for(let i=0;;i+=1000){ const d=await q(sb.from(t).select('*').order(pk(t)).range(i,i+999),true); out.push(...d); if(d.length<1000) return out; } }
async function loadT(t){
  if(t==='jornada') D.jornada=(await q(sb.from('jornada').select('*').eq('id',1).maybeSingle(),true))||{};
  else if(t==='settings'){ const r=await q(sb.from('settings').select('data').eq('id',1).maybeSingle(),true); D.settings=Object.assign({...DEF},(r&&r.data)||{}); }
  else if(t==='profiles') D.profiles=isAdmin()?await fetchAll('profiles'):[me];
  else if(LISTS.includes(t)) D[t]=await fetchAll(t);
  if(t==='attendance'||t==='jornada'){ try{ D.here=new Set(await q(sb.rpc('presentes'),true)||[]); }catch(e){} }
}
async function loadAll(){
  await Promise.all(['jornada','settings','profiles',...LISTS].map(loadT));
  if(isAdmin()){ try{ const r=await q(sb.rpc('push_counts'),true)||[]; D.pushN={}; r.forEach(x=>{ D.pushN[x.user_id]=Number(x.n); }); }catch(e){} }
  await loadCom(); offline=false; netBanner(); saveCache();
}
let dirty=new Set(), rT=null, later=false;
const editing = () => { const a=document.activeElement; return !!(a&&a.matches('main input,main select,main textarea')); };
function reload(ts){
  (ts||['profiles','jornada','settings',...LISTS]).forEach(t=>dirty.add(t)); clearTimeout(rT);
  rT=setTimeout(async()=>{
    if(!navigator.onLine||!me) return;
    if(outbox.length){ await flush(); return; }
    const l=[...dirty]; dirty=new Set();
    try{
      if(l.includes('profiles')){ const a=isAdmin(), st=me.status; await refreshMe(); if(!me||me.status!==st||isAdmin()!==a) return boot(); }
      await Promise.all(l.map(loadT)); if(l.includes('jornada')||l.includes('assignments')) await loadCom(); saveCache(); if(editing()) later=true; else render();
    }catch(e){}
  },700);
}
document.addEventListener('focusout',()=>setTimeout(()=>{ if(later&&!editing()){ later=false; render(); } },250));
async function refreshMe(){ me=await q(sb.from('profiles').select('*').eq('id',authUser.id).maybeSingle(),true).catch(()=>me); }
let channel=null;
function subscribe(){
  if(channel) return; channel=sb.channel('jornada');
  ['profiles','jornada','settings',...LISTS].forEach(t=>channel.on('postgres_changes',{event:'*',schema:'public',table:t},()=>reload([t])));
  channel.subscribe();
}

/* ---------- arranque y acceso ---------- */
async function boot(){
  if(PKEY) return iniciaPub();
  if(pendingLink.startsWith('#apuntarse')) return renderPublic();
  if(pendingLink.startsWith('#recuperar=')) return renderNewPass();
  if(booting) return; booting=true;
  try{
    const {data:{session}}=await sb.auth.getSession(); authUser=session?session.user:null;
    if(!authUser){ me=null; return renderAuth(); }
    try{ outbox=JSON.parse(ls(OBX())||'[]')||[]; }catch(e){ outbox=[]; }
    await refreshMe(); if(!me){ const c=readCache(); if(c){ me=c.me; offline=true; } }
    if(!me) return renderMsg('No encontramos tu perfil','Vuelve a intentarlo en un momento.');
    if(me.status==='pending') return renderMsg('Solicitud enviada',`Hola, ${esc(me.full_name)}. Un administrador tiene que aceptarte. Vuelve a entrar más tarde.`);
    if(me.status==='rejected') return renderMsg('Sin acceso','Tu solicitud no ha sido aceptada. Habla con un administrador.');
    loading=true; render();
    if(outbox.length) await flush();
    try{ await loadAll(); }catch(e){ const c=readCache(); if(!c) throw e; Object.assign(D,c.D); offline=true; netBanner(); }
    await checkPush(); loading=false; subscribe(); render(); deepLink();
  }catch(e){ console.error(e); renderMsg('Sin conexión','No se ha podido conectar. Comprueba la cobertura.'); }
  finally{ booting=false; }
}
let authMode='login';
function chrome(on){ document.querySelector('nav').hidden=!on; $('userBtn').hidden=!on; if(!on) $('sub').textContent='Parroquia de San Pablo'; }
function renderAuth(){
  chrome(false); const L=authMode==='login';
  $('app').innerHTML=`<div class="card"><div class="seg"><button data-act="authMode" data-v="login" class="${L?'on':''}">Entrar</button><button data-act="authMode" data-v="signup" class="${L?'':'on'}">Registrarme</button></div>
  ${L?`<label for="aUser">Nombre de usuario</label><input id="aUser" autocapitalize="none" autocorrect="off" autocomplete="username" spellcheck="false">
    <label for="aPass">Contraseña</label><input id="aPass" type="password" autocomplete="current-password">
    <button class="btn" data-act="login">Entrar</button><button class="btn sec" data-act="forgot">He olvidado mi contraseña</button>`
  :`<p class="hint" style="margin:0">Para quienes van a trabajar en la Jornada.</p>
    <label for="aName">Nombre y apellidos</label><input id="aName" autocomplete="name">
    <label for="aMail">Correo</label><input id="aMail" type="email" autocapitalize="none" autocomplete="email"><p class="hint">Solo para recuperar la contraseña si la olvidas.</p>
    <label for="aUser">Nombre de usuario</label><input id="aUser" autocapitalize="none" autocorrect="off" autocomplete="username" spellcheck="false" placeholder="sin espacios, p. ej. maria.lopez">
    <label for="aPass">Contraseña (mínimo 6 caracteres)</label><input id="aPass" type="password" autocomplete="new-password">
    <label for="aPass2">Repite la contraseña</label><input id="aPass2" type="password" autocomplete="new-password">
    <button class="btn" data-act="signup">Enviar solicitud</button><p class="hint">Un administrador la revisará. Cuando te acepte podrás entrar.</p>`}</div>
  <div class="card"><h2>¿Vienes a pasar el día?</h2><p class="muted" style="margin:0">Para asistir, jugar o vender en el mercadillo no hace falta usuario.</p><button class="btn sol" data-act="goPublic">Apuntarme a la Jornada</button></div>`;
}
function renderMsg(t,x){ chrome(false); $('app').innerHTML=`<div class="card" style="text-align:center"><h2>${t}</h2><p class="muted">${x}</p><button class="btn" data-act="retry">Volver a comprobar</button>${authUser?'<button class="btn sec" data-act="logout">Salir</button>':''}</div>`; }
function renderNewPass(){
  chrome(false);
  $('app').innerHTML=`<div class="card"><h2>Pon tu contraseña nueva</h2><label for="nP">Contraseña nueva (mínimo 6 caracteres)</label><input id="nP" type="password" autocomplete="new-password"><label for="nP2">Repítela</label><input id="nP2" type="password" autocomplete="new-password"><button class="btn" data-act="newPass">Guardar y entrar</button><button class="btn sec" data-act="leavePublic">Cancelar</button></div>`;
}

/* ---------- avisos al móvil ---------- */
let pushOn=false;
function pushSupport(){
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent), st=navigator.standalone||matchMedia('(display-mode: standalone)').matches;
  if(ios&&!st) return 'ios';
  return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window?'ok':'no';
}
const b64 = b => { const s=atob((b+'='.repeat((4-b.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')); return Uint8Array.from([...s].map(c=>c.charCodeAt(0))); };
async function curSub(){ try{ const r=await navigator.serviceWorker.getRegistration(); return r&&r.pushManager?await r.pushManager.getSubscription():null; }catch(e){ return null; } }
async function savePush(s){ const j=s.toJSON(); await q(sb.rpc('claim_push',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth}),true); }
async function checkPush(){ pushOn=false; try{ if(pushSupport()!=='ok'||Notification.permission!=='granted') return; const s=await curSub(); if(!s) return; await savePush(s); pushOn=true; }catch(e){} }
function pushBody(){
  const s=pushSupport();
  if(pushOn) return `<p class="muted" style="margin:0">Activadas. Te avisaremos de los cambios, la hora de empezar y lo que ganes.</p><div class="row" style="margin-top:12px"><button class="btn sec" style="margin:0" data-act="testPush">Probar</button><button class="btn sec" style="margin:0" data-act="enablePush" data-fresh="1">Reactivar</button></div>`;
  if(s==='ios') return '<p class="muted" style="margin:0">En iPhone, primero instala la app: botón <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>. Ábrela desde el icono y activa aquí los avisos.</p>';
  if(s==='no') return '<p class="muted" style="margin:0">Este navegador no admite avisos. Prueba con Chrome en Android o instalando la app en iPhone.</p>';
  return '<p class="muted" style="margin:0">Cambios de última hora, la hora de empezar y lo que ganes.</p><button class="btn" data-act="enablePush">Activar avisos en este móvil</button>';
}
