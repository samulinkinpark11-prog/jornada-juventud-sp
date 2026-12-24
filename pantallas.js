/* Lo que ve todo el equipo: Mi panel, Mapa, Torneos, Avisos, Perfil. Y la página pública «Apúntate». */

/* ---------- navegación ---------- */
const canGestion = () => isAdmin() || mine().some(a=>a.is_manager) || inArea('caja') || inArea('capilla');
function render(){
  if(!me||me.status!=='approved'||pendingLink.startsWith('#apuntarse')) return;
  chrome(true);
  const pend=isAdmin()?D.profiles.filter(p=>p.status==='pending').length+D.signups.filter(s=>s.status==='pending').length:0;
  if(tab==='avisos') markRead(); const un=unread();
  document.querySelector('nav').innerHTML=[['panel','Mi panel'],['mapa','Mapa'],['torneos','Torneos'],...(canGestion()?[['gestion','Gestión',pend]]:[]),['avisos','Avisos',un]]
    .map(([k,l,n])=>`<button data-tab="${k}" class="${tab===k?'on':''}" ${tab===k?'aria-current="page"':''}><span>${I[k]}${n?`<i class="badge">${n}</i>`:''}</span>${l}</button>`).join('');
  $('userBtn').classList.toggle('on',tab==='perfil');
  $('ttl').textContent=J().title||'Jornada de Juventud';
  $('sub').textContent = J().status==='en_curso'?`En marcha desde las ${J().list_start}`:`Hola, ${(me.full_name||'').split(' ')[0]}`;
  if(loading){ $('app').innerHTML='<div class="empty">Cargando…</div>'; return; }
  const views={panel:vPanel,mapa:vMapa,torneos:vTorneos,avisos:vAvisos,perfil:vPerfil,gestion:()=>{ const x=GEST.find(g=>g.k===sub); return x&&x.ok()?x.v():vGestion(); }};
  $('app').innerHTML=(views[tab]||vPanel)();
}
const go = (t,s) => { tab=t; sub=s||null; sheet(''); render(); $('app').scrollTop=0; };
function deepLink(){
  const h=pendingLink; if(!h||!me||loading) return; pendingLink='';
  try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){}
  let m=h.match(/^#(llegada|salida)=([A-Z0-9]+)/i); if(m) return fichar(m[1].toLowerCase()==='salida'?'out':'in',m[2]);
  m=(h.match(/^#ir=(.*)/)||[])[1]; if(!m) return;
  if(['avisos','mapa','torneos'].includes(m)) go(m);
  else if(['apuntados','equipo','capilla'].includes(m)&&canGestion()) go('gestion',m);
  else if(m==='usuarios'&&isAdmin()) go('gestion','equipo');
  else go('panel');
}

/* ---------- MI PANEL ---------- */
const dias = d => Math.round((new Date(d+'T12:00:00')-new Date(today()+'T12:00:00'))/86400000);
function hero(){
  const j=J(), n=j.date?dias(j.date):null;
  const falta=n===null?'Fecha por confirmar':n>1?`Faltan ${n} días`:n===1?'¡Es mañana!':n===0?'¡Es hoy!':'Ya se ha celebrado';
  return `<section class="hero"><svg class="pista" viewBox="0 0 200 240" fill="none" stroke="#fff" stroke-width="4" aria-hidden="true"><rect x="4" y="4" width="192" height="232"/><path d="M4 120h192"/><circle cx="100" cy="120" r="32"/><path d="M52 4a48 48 0 0 0 96 0M52 236a48 48 0 0 1 96 0"/></svg>
    <span class="falta">${falta}</span><h2>${esc(j.title)}</h2>
    <div class="cu">${j.date?fmtDate(j.date)+', a las '+esc(j.start_time):'Empieza a las '+esc(j.start_time)}</div>
    <div class="si"><b>${esc(j.place)}</b><br>${esc(j.address)}</div>
    <div class="row"><button class="btn" data-act="shareLoc">${I.share} Compartir ubicación</button><a class="btn alt" style="flex:0 1 38%" href="${mapUrl()}" target="_blank" rel="noopener">Cómo llegar</a></div></section>`;
}
function seul(){
  const n=dias('2027-08-03'), fin=dias('2027-08-08');
  return `<section class="seul"><img src="${window.SEUL_IMG||'jmj-seul-2027.png'}" alt="JMJ Seúl 2027"><div><q>El que quiera ser el primero de entre vosotros, que se ponga al servicio de los demás</q>
    <div class="cam">Nos ponemos camino a Seúl</div><div>${n>0?`Faltan <b>${n}</b> ${n===1?'día':'días'} · del 3 al 8 de agosto de 2027`:fin>=0?'<b>¡Ya estamos en Seúl!</b>':'¡Ya hemos estado!'}</div></div></section>`;
}
const turno = x => x.from_time||x.to_time ? `${x.from_time?'de '+x.from_time:'hasta'}${x.to_time?(x.from_time?' a ':' ')+x.to_time:' en adelante'}` : '';
function vPanel(){
  const j=J(), a=me.member_id&&find('attendance',me.member_id), as=mine().slice().sort((x,y)=>(x.from_time||'').localeCompare(y.from_time||''));
  let f='';
  if(!me.member_id) f=`<div class="card"><h2>Falta un paso</h2><p class="muted" style="margin:0">${isAdmin()?'Asocia tu usuario a tu nombre en Gestión → Equipo y usuarios, para poder fichar y cobrar tu parte.':'Un administrador tiene que asociarte a tu nombre de la lista.'}</p></div>`;
  else if(j.status==='en_curso'){
    const p=a&&a.status==='present';
    f=`<div class="card"><h2>${p?(a.leave?`Te fuiste a las ${esc(a.leave)}`:`Has llegado a las ${esc(a.arrive||j.list_start)}`):'Ficha tu llegada'}</h2>
      <p class="muted" style="margin:0">${p?(a.leave?'¡Gracias por tu ayuda!':'Si te vas antes de que termine, ficha la salida.'):'Escanea el QR que enseña quien pasa lista.'}</p>
      ${p&&a.leave?'':`<button class="btn ${p?'sec':'sol'}" data-act="scan" data-v="${p?'out':'in'}">${I.qr} Escanear QR de ${p?'salida':'llegada'}</button>`}</div>`;
  }
  else if(j.status==='terminada') f='<div class="card"><h2>Se están haciendo las cuentas</h2><p class="muted" style="margin:0">Cuando se reparta verás aquí lo que has ganado.</p></div>';
  else if(j.status==='repartida'&&a) f=`<section class="gano"><div>Has ganado en la Jornada</div><div class="v">${eur(a.amount_cents)}</div><div>${a.present_min?`Has trabajado ${minTxt(a.present_min)}${a.late_min?` · llegaste ${minTxt(a.late_min)} tarde`:''}${a.early_min?` · te fuiste ${minTxt(a.early_min)} antes`:''}`:'No consta tu asistencia'}</div></section>`;
  return hero()+f+`<div class="card"><h2>Lo que me toca</h2>${as.length?as.map(x=>`<div class="li"><span style="font-size:25px">${area(x.area).icon}</span><div class="g"><b>${esc(x.role)}${x.note?': '+esc(x.note):''}</b><br><span class="det">${esc(area(x.area).name)}${turno(x)?' · '+turno(x):''}</span></div>${x.is_manager?'<span class="tag az">Responsable</span>':''}</div>`).join(''):'<p class="muted" style="margin:0">Todavía no tienes ninguna tarea asignada.</p>'}</div>`
   +ubicCard()+seul()+(pushOn?'':`<div class="card"><h2>Activa los avisos</h2>${pushBody()}</div>`);
}

/* ---------- MAPA ---------- */
// Posiciones medidas sobre el plano del Excel, con la misma orientación: [nombre, x, y, ancho, alto, giro, deporte]
const Z = [['Pabellón',534,210,250,160,-39.5,'futbol'],['F1',855,300,229,117,49,'futbol'],['F2',806,437,242,116,49,'futbol'],['F3',704,517,229,116,49,'futbol'],['V1',718,127,110,52,-40.3,'voley'],['V2',762,183,110,52,-40.3,'voley'],['V3',709,275,110,52,49,'voley'],['Baloncesto',606,359,168,91,-40.3,'basket']];
function vMapa(){
  const live = c => D.matches.find(m=>m.court===c&&m.status==='live');
  const lbl = (x,y,t,lv,c='#0F1E3F') => { const w=t.length*12.5+28+(lv?20:0); return `<g transform="translate(${x} ${y})" pointer-events="none"><rect x="${-w/2}" y="-18" width="${w}" height="36" rx="18" fill="#fff"/>${lv?`<g class="vivo"><circle cx="${-w/2+18}" r="7" fill="#E4303D"/></g>`:''}<text x="${lv?10:0}" y="8" text-anchor="middle" font-size="23" fill="${c}">${t}</text></g>`; };
  const court = ([k,x,y,w,h,r,s]) => {
    const lv=live(k), free=k==='F2'&&!D.matches.some(m=>m.court==='F2'), c=free?'#8FA6CC':{futbol:'#1E63E0',voley:'#0E8C86',basket:'#C7672A'}[s], a=-w/2, b=-h/2;
    const lines = s==='voley'?`<path d="M0 ${b}v${h}M${-w/6} ${b}v${h}M${w/6} ${b}v${h}"/>`:s==='basket'?`<path d="M0 ${b}v${h}M${a} -14h30v28h-30M${-a} -14h-30v28h30"/><circle r="13"/>`:`<path d="M0 ${b}v${h}"/><circle r="${h*.13}"/><path d="M${a} ${-h*.3}a${h*.3} ${h*.3} 0 0 1 0 ${h*.6}M${-a} ${-h*.3}a${h*.3} ${h*.3} 0 0 0 0 ${h*.6}"/>`;
    const bg = k==='Pabellón'?`<rect x="${a-9}" y="${b-9}" width="${w+18}" height="${h+18}" rx="6" fill="#fff" stroke="#B6C3DA" stroke-width="3"/>`:'';
    return `<g class="z" data-act="place" data-v="${k}" role="button" tabindex="0" aria-label="${k}"><g transform="translate(${x} ${y}) rotate(${r})">${bg}<rect x="${a}" y="${b}" width="${w}" height="${h}" rx="3" fill="${c}"/><g fill="none" stroke="#fff" stroke-width="2.5" opacity=".75"><rect x="${a+4}" y="${b+4}" width="${w-8}" height="${h-8}"/>${lines}</g></g>${lbl(x,y,free?'F2 libre':k==='Baloncesto'?'Basket':k,lv)}</g>`;
  };
  const lives=D.matches.filter(m=>m.status==='live').sort(mSort), n=k=>whoNow(k).length;
  const gente=k=>n(k)?plural(n(k),'persona')+(J().status==='en_curso'?' ahora':''):'Sin gente asignada';
  const chip=(k,i,t,d)=>`<button class="tile" data-act="place" data-v="${k}"><span class="em">${i}</span><b>${t}</b>${d}</button>`;
  return `<div class="pt"><h2>Mapa del colegio</h2></div><p class="hint" style="margin:-6px 0 10px">Toca una pista o la barra para ver qué pasa allí.</p>
  <div class="mapa"><svg viewBox="236 -6 764 890" role="group" aria-label="Plano del colegio">
    <path d="M806 -6L1000 218V-6zM1000 596L842 772 890 822 836 884H1000z" fill="#D3DBE8"/>
    <g font-size="19" fill="#5E6C89"><text transform="translate(842 14) rotate(49)">C/ Esperanza de Triana</text><text transform="translate(906 850) rotate(-49)">C/ Evangelista</text></g>
    <path d="M500 380L690 200 645 150 790 0 980 345 772 636 885 772 832 840 520 480z" fill="#EBC6C1"/>
    <path d="M888 432L990 342 1000 356V560L858 742 772 638z" fill="#A9C9AC"/><text transform="translate(886 582) rotate(-41)" font-size="19" fill="#355C3B" text-anchor="middle">Pádel (ajeno)</text>
    <path d="M262 470A135 135 0 1 1 372 655L352 580A60 60 0 1 0 322 500z" fill="#E3C3A4"/><text x="352" y="546" font-size="19" fill="#6B4C30" text-anchor="middle">Teatro</text>
    <path d="M430 762L560 640 700 780 596 884H400z" fill="#D9DEE8"/>
    <g class="z" data-act="place" data-v="vestuario" role="button" tabindex="0" aria-label="Vestuario"><rect x="-58" y="-30" width="116" height="60" rx="4" fill="#7B4FC0" transform="translate(673 68) rotate(-40)"/>${lbl(676,64,'Vestuario')}</g>
    <g class="z" data-act="place" data-v="barra" role="button" tabindex="0" aria-label="Barra"><ellipse rx="143" ry="70" fill="#FFC62E" stroke="#fff" stroke-width="4" transform="translate(414 392) rotate(37.6)"/>${lbl(376,356,'🍔 Barra')}</g>
    ${Z.map(court).join('')}
    <g class="z" data-act="place" data-v="caja" role="button" tabindex="0" aria-label="Caja de tickets">${lbl(446,428,'🎟️ Caja')}</g>
    <g class="z" data-act="place" data-v="entrada" role="button" tabindex="0" aria-label="Entrada"><circle cx="847" cy="822" r="24" fill="#0A3FA8" stroke="#fff" stroke-width="4"/><path d="M847 834v-22M838 821l9-10 9 10" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${lbl(700,846,'Entrada: puerta azul',0,'#0A3FA8')}</g>
    ${posPins()}
  </svg></div>${posList()}
  <div class="tiles">${chip('barra','🍔','Barra',gente('barra'))}${chip('caja','🎟️','Caja de tickets',gente('caja'))}${chip('capilla','🙏','Capilla',J().rosario_time?'Rosario a las '+J().rosario_time:'Hora del rosario por fijar')}${chip('menu','📋','Menú y precios',plural(D.products.filter(p=>p.active&&p.price_cents).length,'producto'))}</div>
  <div class="card"><h2>Jugándose ahora</h2>${lives.map(mRow).join('')||'<p class="muted" style="margin:0">No hay ningún partido en marcha.</p>'}</div>`;
}
const mSort = (a,b) => (a.start_time||'99').localeCompare(b.start_time||'99') || (a.court||'').localeCompare(b.court||'');
function whoNow(k){
  const n=nowHM(), live=J().status==='en_curso';
  return D.assignments.filter(a=>a.area===k && (!live||((!a.from_time||a.from_time<=n)&&(!a.to_time||n<a.to_time)))).map(a=>({...a,here:D.here.has(a.member_id)}));
}
function people(k){
  const l=whoNow(k), live=J().status==='en_curso'; if(!l.length) return '<p class="muted" style="margin:0">No hay nadie asignado.</p>';
  return l.sort((a,b)=>b.is_manager-a.is_manager).map(a=>`<div class="li">${live?`<i class="dot ${a.here?'ok':''}"></i>`:''}<div class="g"><b>${esc(mName(a.member_id))}</b><br><span class="det">${esc(a.role)}${a.note?': '+esc(a.note):''}${turno(a)?' · '+turno(a):''}</span></div>${live?`<span class="tag ${a.here?'ok':''}">${a.here?'Está aquí':'No está'}</span>`:a.is_manager?'<span class="tag az">Responsable</span>':''}</div>`).join('');
}
const pista = c => c==='Pabellón'?'Pabellón':'Pista '+esc(c||'por decidir');
function courtSheet(k){
  const s=Object.keys(PISTAS).find(x=>PISTAS[x].includes(k)), ms=D.matches.filter(m=>m.court===k).sort(mSort), lv=ms.find(m=>m.status==='live');
  const n=nowHM(), hoy=J().date===today(), sched=!lv&&hoy&&ms.find(m=>m.status==='prog'&&m.start_time&&m.start_time<=n&&n<T.hhmm(T.toMin(m.start_time)+m.dur));
  const cur=lv||sched, next=ms.filter(m=>m.status==='prog'&&m!==cur), done=ms.filter(m=>m.status==='done');
  sheet(`<h2>${SP[s].i} ${pista(k)}</h2><p class="muted" style="margin:-6px 0 12px">${SP[s].n}${k==='F2'&&!ms.length?'. Se deja libre para que no se crucen los balones':''}${k==='V3'&&!ms.length?'. Para calentar y entrenar':''}</p>
    ${cur?`<div class="card" style="background:var(--cielo);border:0"><span class="tag ${lv?'abs':'late'}">${lv?'Jugándose ahora':'Toca ahora, según el horario'}</span><div class="vs"><b>${tName(cur,'home')}</b><span class="m">${lv&&cur.score_h!=null?cur.score_h+' - '+cur.score_a:'–'}</span><b>${tName(cur,'away')}</b></div><div class="det" style="text-align:center">${esc(cur.start_time||'')}${cur.referee?' · Árbitro: '+esc(cur.referee):''}</div>${manages(s)?`<button class="btn" data-act="match" data-id="${cur.id}">Apuntar resultado</button>`:''}</div>`:'<p>Ahora mismo no hay partido en esta pista.</p>'}
    ${next.length?`<h3>Después</h3>${next.map(mRow).join('')}`:''}${done.length?`<h3>Ya jugados</h3>${done.map(mRow).join('')}`:''}
    <h3>Quién lleva el ${SP[s].n.toLowerCase()}</h3>${people(s)}`);
}
function placeSheet(k){
  if(PISTAS.futbol.includes(k)||PISTAS.voley.includes(k)) return courtSheet(k);
  const j=J();
  if(k==='menu') return sheet(`<h2>📋 Menú y precios</h2>${[['comida','Comida'],['bebida','Bebidas'],['cafe','Café y dulces']].map(([c,t])=>{ const l=D.products.filter(p=>p.cat===c&&p.active&&p.price_cents).sort((a,b)=>a.sort-b.sort); return l.length?`<h3>${t}</h3>${l.map(p=>`<div class="li"><span class="g">${esc(p.name)}</span><span class="r">${eur(p.price_cents)}</span></div>`).join('')}`:''; }).join('')||'<p class="muted">Todavía no hay platos.</p>'}`);
  if(k==='Baloncesto') return sheet('<h2>🏀 Pista de baloncesto</h2><p>Libre para juegos con los niños y tiros a canasta.</p>');
  if(k==='vestuario') return sheet('<h2>🚿 Vestuario y WC</h2><p>Aquí os podéis cambiar y usar los baños.</p>');
  if(k==='entrada') return sheet(`<h2>🚪 Entrada: puerta azul</h2><p>${esc(j.address)}</p><button class="btn" data-act="shareLoc">${I.share} Compartir ubicación</button><a class="btn sec" href="${mapUrl()}" target="_blank" rel="noopener">Cómo llegar</a>`);
  if(k==='capilla') return sheet(`<h2>🙏 Capilla</h2><p>${j.rosario_time?`Rezo del rosario a las <b>${esc(j.rosario_time)}</b>.`:'La hora del rosario está por fijar.'}${j.rosario_point?` Punto de encuentro: <b>${esc(j.rosario_point)}</b>.`:''}</p><h3>Quién se encarga</h3>${people('capilla')}`);
  const a=area(k);
  sheet(`<h2>${a.icon} ${esc(a.name)}</h2><h3>${j.status==='en_curso'?'Quién está ahora':'Quién se encarga'}</h3>${people(k)}${k==='barra'?'<button class="btn sec" data-act="place" data-v="menu">Ver menú y precios</button>':''}`);
}

/* ---------- UBICACIÓN DEL EQUIPO (la manda la app Traccar Client) ---------- */
const TR = 'org.traccar.client://', PXM = 6.195;     // píxeles del plano por metro, medido con coordenadas reales
const verLoc = () => (J().loc_mode||'off')!=='off' && (isAdmin() || J().loc_ver==='todos' || mine().some(a=>a.is_manager));
const enPlano = p => ({x:847+(p.lng-J().lng)*111320*Math.cos(J().lat*Math.PI/180)*PXM, y:822-(p.lat-J().lat)*111320*PXM});
const LUG = [...Z.map(z=>[z[0].length<3?'la pista '+z[0]:z[0]==='Pabellón'?'el pabellón':'la pista de baloncesto',z[1],z[2]]),['el vestuario',673,68],['la barra',414,392],['la entrada',847,822],['el teatro',340,560]];
const cercaDe = p => { const c=enPlano(p); return LUG.map(l=>[l[0],Math.hypot(l[1]-c.x,l[2]-c.y)]).sort((a,b)=>a[1]-b[1])[0][0]; };
const minPos = p => Math.max(0,Math.round((Date.now()-new Date(p.at))/60000)), hace = m => m<1?'ahora mismo':m<60?`hace ${m} min`:`hace ${Math.floor(m/60)} h`;
let posSel=null, posQ='';
const posOrd = () => D.positions.filter(p=>member(p.member_id)).sort((a,b)=>mName(a.member_id).localeCompare(mName(b.member_id),'es'));
const enMapa = p => { if(p.lat==null) return false; const c=enPlano(p); return c.x>236&&c.x<1000&&c.y>-6&&c.y<884; };
function posPins(){
  if(!verLoc()) return '';
  return posOrd().filter(enMapa).sort((a,b)=>(a.member_id===posSel)-(b.member_id===posSel)).map(p=>{
    const c=enPlano(p), s=p.member_id===posSel, viejo=minPos(p)>10, n=mName(p.member_id), ini=n.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase(), nom=esc(n.split(' ').slice(0,2).join(' ')), w=nom.length*11.5+24, tx=Math.max(240+w/2,Math.min(996-w/2,c.x));
    return `<g class="z" data-act="posSel" data-id="${p.member_id}" role="button" tabindex="0" aria-label="${esc(n)}">${s?`<circle cx="${c.x}" cy="${c.y}" r="${Math.min(150,Math.max(30,(p.acc||0)*PXM))}" fill="#E4303D" opacity=".18"/>`:''}<circle cx="${c.x}" cy="${c.y}" r="${s?24:19}" fill="${viejo?'#7C879E':'#E4303D'}" stroke="#fff" stroke-width="4"/><text x="${c.x}" y="${c.y+6}" text-anchor="middle" font-size="17" fill="#fff">${esc(ini)}</text>${s?`<g transform="translate(${tx} ${c.y<60?c.y+48:c.y-44})"><rect x="${-w/2}" y="-17" width="${w}" height="34" rx="17" fill="#0F1E3F"/><text y="7" text-anchor="middle" font-size="20" fill="#fff">${nom}</text></g>`:''}</g>`; }).join('');
}
const posRow = p => { const m=minPos(p), sitio=p.outside?(p.lat!=null?'Fuera del colegio':'Fuera del colegio (no se guarda dónde)'):('Cerca de '+cercaDe(p)).replace('de el ','del ');
  return `<button class="li" data-act="posSel" data-id="${p.member_id}"><i class="dot ${m<=10?'abs':''}"></i><span class="g"><b>${esc(mName(p.member_id))}</b><br><span class="det">${sitio}${p.batt!=null?` · batería ${p.batt}%`:''}</span></span><span class="tag ${m<=3?'ok':m<=10?'late':''}">${hace(m)}</span></button>`; };
const posRows = () => { const l=posOrd().filter(p=>norm(mName(p.member_id)).includes(norm(posQ))); return l.map(posRow).join('')||`<p class="muted" style="margin:10px 0 0">${D.positions.length?'Nadie con ese nombre está compartiendo su ubicación.':'Todavía no ha llegado ninguna posición.'}</p>`; };
function posList(){
  if(!verLoc()) return '';
  return `<div class="card"><h2>Dónde está cada uno</h2>${J().loc_mode==='prueba'?'<p class="hint" style="margin:-4px 0 8px">Modo prueba: también guarda la posición fuera del colegio.</p>':''}<input data-in="posQ" type="search" placeholder="Buscar a alguien" aria-label="Buscar a alguien" value="${esc(posQ)}"><div id="posL">${posRows()}</div><p class="hint">En gris, quien lleva más de 10 minutos sin mandar su posición. Dentro de los edificios puede fallar bastante.</p></div>`;
}
function ubicCard(){
  if((J().loc_mode||'off')==='off'||!me.member_id||J().status==='terminada'||J().status==='repartida') return '';
  const p=find('positions',me.member_id);
  return `<div class="card"><h2>Mi ubicación en el mapa</h2><p class="muted" style="margin:0">${D.comparto?(p?`La estás compartiendo. Última posición: ${hace(minPos(p))}.`:'Todavía no ha llegado tu posición. Repasa los pasos.'):`Para que ${J().loc_ver==='todos'?'el equipo':'los responsables'} puedan encontrarte si hace falta. Es voluntario.`}</p><button class="btn ${D.comparto?'sec':''}" data-act="ubic">${D.comparto?'Ver los pasos o dejar de compartir':'Compartir mi ubicación'}</button></div>`;
}
let locTok=null;
function ubicSheet(){
  const st=(n,t,x)=>`<h3>${n}. ${t}</h3>${x}`, a=(u,t,c='')=>`<a class="btn ${c}" href="${esc(u)}">${t}</a>`, ios=/iPhone|iPad|iPod/.test(navigator.userAgent), and=/Android/.test(navigator.userAgent);
  const tienda=`${and?'':a('https://apps.apple.com/app/traccar-client/id843156974','Abrir en la App Store','sec')}${ios?'':a('https://play.google.com/store/apps/details?id=org.traccar.client','Abrir en Google Play','sec')}`;
  if(!D.comparto||!locTok) return sheet(`<h2>Compartir mi ubicación</h2><p>Se usa otra app gratuita, <b>Traccar Client</b>, que manda tu posición aunque el móvil esté bloqueado.</p>
    <div class="card" style="background:var(--fondo);border:0"><p style="margin:0">• La ven ${J().loc_ver==='todos'?'todas las personas del equipo':'los administradores y los responsables'}.<br>• Solo se guarda tu última posición, no el recorrido.<br>${J().loc_mode==='prueba'?'• <b>Ahora está en modo prueba:</b> se guarda estés donde estés, también fuera del colegio.':'• Solo funciona mientras dura la Jornada. Si sales del colegio no se guarda dónde estás.'}<br>• Se borra al terminar, y puedes dejarlo cuando quieras.<br>• Gasta más batería: trae un cargador.</p></div>
    <label class="check"><input type="checkbox" id="locOk"><span>Acepto compartir mi ubicación. Si soy menor de edad, mis padres están de acuerdo.</span></label><button class="btn" data-act="locOn">Continuar</button>${D.comparto?'<button class="btn danger" data-act="locOff">Dejar de compartir</button>':''}`);
  const cfg=TR+'config?'+new URLSearchParams({url:CFG.SUPABASE_URL+'/functions/v1/notify',id:locTok,accuracy:'highest',interval:'60',distance:'15',heartbeat:'300',buffer:'false',stop_detection:'false',wakelock:'true'}).toString();
  sheet(`<h2>Tres pasos en este móvil</h2>${st(1,'Instala Traccar Client',tienda+'<p class="hint">Ábrela una vez y vuelve aquí.</p>')}
    ${st(2,'Configúrala',a(cfg,'Configurar Traccar')+'<p class="hint">Se abre Traccar y pregunta si cambia la configuración: di que sí. No tienes que escribir nada.</p>')}
    ${st(3,'Enciéndela',a(TR+'action/start','Empezar a compartir','sol')+`<p class="hint">Cuando pida permiso de ubicación, elige <b>${ios?'«Permitir al usar la app» y después «Cambiar a permitir siempre»':'«Permitir siempre»'}</b>, con la ubicación exacta activada.${ios?'':' Si pide quitar el ahorro de batería, acepta.'} Si el botón no la enciende, activa «Seguimiento continuo» dentro de Traccar.</p>`)}
    <h3>Para dejarlo</h3>${a(TR+'action/stop','Apagar Traccar','sec')}<button class="btn danger" data-act="locOff">Dejar de compartir y borrar mi posición</button>`);
}

/* ---------- TORNEOS ---------- */
let sport='futbol', tv='partidos';
const team = id => find('teams',id), tName = (m,s) => { const t=team(m[s+'_id']); return t?esc(t.name):`<span class="fuera">${esc(T.srcLabel(m[s+'_src'])||'Por decidir')}</span>`; };
const mInfo = m => m.phase==='grupo'?'Grupo '+m.grp:m.phase==='extra'?'Amistoso':({2:'Final',3:'Tercer puesto',4:'Semifinal'}[m.round]||T.roundName(m.round));
function mRow(m){
  const w=T.winner(m), sc=x=>m['score_'+x]==null?'':m['score_'+x]+(m['pen_'+x]!=null?` <small class="det">(${m['pen_'+x]})</small>`:'');
  const e=(s,x)=>`<span class="e ${w?(w===m[s+'_id']?'w':'x'):''}">${tName(m,s)}</span><span class="s">${sc(x)}</span>`;
  return `<button class="par" data-act="match" data-id="${m.id}"><span class="h">${esc(m.start_time||'--:--')}<small>${esc(m.court||'')}</small></span>${e('home','h')}${e('away','a')}</button>`;
}
function vTorneos(){
  const s=sport, ts=D.teams.filter(t=>t.sport===s).sort(byName), all=D.matches.filter(m=>m.sport===s), ms=all.filter(m=>m.phase!=='extra'), adm=manages(s);
  const champ=ms.length?T.champion(ts,ms):null, out=T.eliminated(ts,ms), gs=[...new Set(ts.map(t=>t.grp).filter(Boolean))].sort();
  let h=`<div class="seg">${Object.keys(SP).map(k=>`<button data-act="sport" data-v="${k}" class="${k===s?'on':''}">${SP[k].i} ${SP[k].n}</button>`).join('')}</div>`;
  if(champ&&team(champ)) h+=`<section class="gano"><div>Campeón de ${SP[s].n.toLowerCase()}</div><div class="v">🏆 ${esc(team(champ).name)}</div></section>`;
  if(adm) h+=`<div class="row" style="margin-bottom:12px"><button class="btn ${ms.length?'sec':'sol'}" style="margin:0" data-act="drawAsk">🎲 ${ms.length?'Repetir sorteo':'Hacer el sorteo'}</button><button class="btn sec" style="margin:0" data-act="teamEdit">＋ Equipo</button></div>`;
  h+=`<div class="seg">${[['partidos','Partidos'],['grupos','Grupos'],['cuadro','Cuadro'],['equipos','Equipos']].map(([k,l])=>`<button data-act="tv" data-v="${k}" class="${k===tv?'on':''}">${l}</button>`).join('')}</div>`;
  if(tv==='equipos'){
    const paid=ts.filter(t=>(find('team_admin',t.id)||{}).paid).length;
    return h+`<div class="card"><h2>${plural(ts.length,'equipo')}</h2>${adm?`<p class="hint" style="margin-top:-4px">Han pagado ${paid} de ${ts.length}. Cuota: ${eur((find('torneos',s)||{}).fee_cents)} por equipo. <a href="#" data-act="feeEdit">Cambiar</a></p>`:''}${ts.map(t=>{
      const a=find('team_admin',t.id)||{}, tag=out.has(t.id)?'<span class="tag">Eliminado</span>':t.id===champ?'<span class="tag late">Campeón</span>':'';
      return adm?`<button class="li" data-act="teamEdit" data-id="${t.id}"><span class="g"><b>${esc(t.name)}</b><br><span class="det">${esc(a.contact||'Sin contacto')}${gs.length&&!t.grp?' · fuera del sorteo':''}</span></span>${tag}<span class="tag ${a.paid?'ok':'abs'}">${a.paid?'Pagado':'Sin pagar'}</span></button>`:`<div class="li"><span class="g"><b>${esc(t.name)}</b></span>${tag}</div>`; }).join('')||'<div class="empty">Todavía no hay equipos.</div>'}</div>`;
  }
  if(!all.length) return h+`<div class="card empty">Aún no se ha hecho el sorteo.${adm?'<br>Apunta los equipos y pulsa «Hacer el sorteo»: la app crea los enfrentamientos, las pistas y las horas.':''}</div>`;
  if(tv==='grupos') return h+(gs.map(g=>{
    const pasa=i=>ms.some(m=>m.home_src===(i+1)+g||m.away_src===(i+1)+g);
    return `<div class="card"><h2>Grupo ${g}</h2><div class="scroll"><table><tr><th>Equipo</th><th class="n">PJ</th><th class="n">G</th>${s==='futbol'?'<th class="n">E</th>':''}<th class="n">P</th><th class="n">Dif.</th><th class="n">Pts</th></tr>${T.standings(ts,ms,g).map((x,i)=>`<tr class="${pasa(i)?'pasa':''}"><td>${esc(x.name)}</td><td class="n">${x.pj}</td><td class="n">${x.g}</td>${s==='futbol'?`<td class="n">${x.e}</td>`:''}<td class="n">${x.p}</td><td class="n">${x.gf-x.gc>0?'+':''}${x.gf-x.gc}</td><td class="n"><b>${x.pts}</b></td></tr>`).join('')}</table></div></div>`; }).join('')
    ||'<div class="card empty">Este torneo es de eliminatorias directas, sin grupos.</div>')+(gs.length?`<p class="hint">En verde, los puestos que se clasifican. Desempate: diferencia de ${SP[s].u}, ${SP[s].u} a favor, partido entre ellos y sorteo.</p>`:'');
  if(tv==='cuadro'){
    const ko=ms.filter(m=>m.phase==='ko'), rs=[...new Set(ko.filter(m=>m.round!==3).map(m=>m.round))].sort((a,b)=>b-a), third=ko.find(m=>m.round===3);
    const box=m=>{ const w=T.winner(m), l=(x,k)=>`<div class="${w&&w===m[x+'_id']?'w':''}"><span>${tName(m,x)}</span><span>${m['score_'+k]??''}${m['pen_'+k]!=null?` (${m['pen_'+k]})`:''}</span></div>`; return `<button class="kb" data-act="match" data-id="${m.id}"><small>${esc(m.start_time||'')} · ${esc(m.court||'')}</small>${l('home','h')}${l('away','a')}</button>`; };
    return h+(ko.length?`<div class="card"><div class="cuadro">${rs.map(r=>`<div><h3>${T.roundName(r)}</h3>${ko.filter(m=>m.round===r).sort((a,b)=>a.slot.localeCompare(b.slot,'es',{numeric:true})).map(box).join('')}${r===2&&third?`<h3>Tercer puesto</h3>${box(third)}`:''}</div>`).join('')}</div></div>`:'<div class="card empty">Este torneo se decide por la clasificación, sin eliminatorias.</div>');
  }
  const card=(t,l,x='')=>l.length?`<div class="card" ${x}><h2>${t}</h2>${l.map(mRow).join('')}</div>`:'';
  return h+card('Jugándose ahora',all.filter(m=>m.status==='live').sort(mSort),'style="border:2px solid var(--rojo)"')+card('Próximos partidos',all.filter(m=>m.status==='prog').sort(mSort))+card('Resultados',all.filter(m=>m.status==='done').sort((a,b)=>mSort(b,a)))+(adm?'<button class="btn sec" data-act="extraMatch">＋ Partido suelto</button>':'');
}
function matchSheet(id){
  const m=find('matches',id); if(!m) return; const adm=manages(m.sport), des=m.sport==='futbol'?'Penaltis':'Desempate';
  const cab=`<h2>${mInfo(m)}</h2><div class="vs"><b>${tName(m,'home')}</b><span class="m">${m.score_h!=null?m.score_h+' - '+m.score_a:'–'}</span><b>${tName(m,'away')}</b></div><p class="muted" style="text-align:center;margin:0">${m.status==='live'?'<span class="tag abs">Jugándose ahora</span> ':''}${esc(m.start_time||'')} · ${pista(m.court)}${m.referee?' · Árbitro: '+esc(m.referee):''}${m.pen_h!=null?`<br>${des}: ${m.pen_h} - ${m.pen_a}`:''}</p>`;
  if(!adm) return sheet(cab);
  const refs=[...new Set(D.assignments.filter(a=>a.area===m.sport).sort((a,b)=>/rbitro/.test(b.role)-/rbitro/.test(a.role)).map(a=>mName(a.member_id)))];
  const n=(i,v,l)=>`<div><label for="${i}">${l}</label><input id="${i}" inputmode="numeric" value="${v??''}" style="text-align:center;font-size:24px;font-weight:700"></div>`;
  sheet(cab+(m.home_id&&m.away_id?`<div class="row" style="align-items:flex-end">${n('mH',m.score_h,tName(m,'home'))}${n('mA',m.score_a,tName(m,'away'))}</div>
      ${m.phase==='ko'?`<p class="hint">Si acaba en empate, apunta también ${m.sport==='futbol'?'los penaltis':'el desempate'}:</p><div class="row">${n('mPH',m.pen_h,des)}${n('mPA',m.pen_a,des)}</div>`:''}
      <button class="btn" data-act="matchSave" data-id="${id}" data-v="done">Guardar resultado final</button>${m.status!=='done'?`<button class="btn sol" data-act="matchSave" data-id="${id}" data-v="live">${m.status==='live'?'Actualizar marcador':'Empieza ahora'}</button>`:''}`
    :'<p class="hint" style="text-align:center">Los equipos saldrán solos cuando acaben los partidos anteriores.</p>')
    +`<details style="margin-top:12px"><summary><b>Cambiar pista, hora o árbitro</b></summary>
      <div class="row"><div><label for="mC">Pista</label><select id="mC">${PISTAS[m.sport].map(c=>`<option ${c===m.court?'selected':''}>${c}</option>`).join('')}</select></div><div><label for="mT">Hora</label><input type="time" id="mT" value="${esc(m.start_time||'')}"></div></div>
      <label for="mR">Árbitro</label><input id="mR" list="refs" value="${esc(m.referee||'')}" autocomplete="off"><datalist id="refs">${refs.map(r=>`<option value="${esc(r)}">`).join('')}</datalist>
      ${m.phase!=='ko'?['home','away'].map(s=>`<label for="m_${s}">${s==='home'?'Primer':'Segundo'} equipo</label><select id="m_${s}">${D.teams.filter(t=>t.sport===m.sport&&(m.phase!=='grupo'||t.grp===m.grp)).sort(byName).map(t=>`<option value="${t.id}" ${t.id===m[s+'_id']?'selected':''}>${esc(t.name)}</option>`).join('')}</select>`).join(''):''}
      <button class="btn sec" data-act="matchData" data-id="${id}">Guardar cambios</button></details>
      ${m.status!=='prog'?`<button class="btn danger" data-act="matchSave" data-id="${id}" data-v="prog">Quitar el resultado</button>`:''}${m.phase==='extra'?`<button class="btn danger" data-act="matchDel" data-id="${id}">Borrar partido</button>`:''}`);
}
function applyMatch(m,p){   // guarda y hace avanzar el cuadro
  const ts=D.teams.filter(t=>t.sport===m.sport), ms=D.matches.filter(x=>x.sport===m.sport).map(x=>x.id===m.id?{...x,...p}:x), ch=T.resolve(ts,ms), w=ch.filter(c=>c.wiped).length;
  if(w&&!confirm(`Este cambio altera ${w===1?'un partido posterior que ya tenía':w+' partidos posteriores que ya tenían'} resultado, y ese resultado se borrará. ¿Seguir?`)) return false;
  patch('matches',m.id,p); ch.forEach(c=>patch('matches',c.id,c.patch)); return ch.length;
}
function drawSheet(){
  const ts=D.teams.filter(t=>t.sport===sport), n=ts.length; if(n<2) return toast('Hacen falta al menos 2 equipos');
  const old=(find('torneos',sport)||{}).config||{}, c=Object.assign({format:'grupos',groups:n<6?1:n<12?2:n<20?4:Math.ceil(n/5),advance:n<4?0:2,third:n>=6,start:'10:00',dur:20,gap:5,courts:DEFP[sport],pauseFrom:'',pauseTo:''},old.courts?old:{});
  form(`Sorteo de ${SP[sport].n.toLowerCase()}`,[
    {k:'format',l:'Tipo de torneo',t:'select',v:c.format,o:[['grupos','Grupos y después eliminatorias'],['ko','Eliminatorias directas']]},
    {k:'groups',l:'Número de grupos',t:'num',v:c.groups},
    {k:'advance',l:'¿Cuántos pasan de cada grupo?',t:'num',v:c.advance,h:'Pon 0 si gana el primero de la clasificación, sin eliminatorias.'},
    {k:'third',l:'Jugar el tercer puesto',t:'check',v:c.third},
    {k:'start',l:'Hora del primer partido',t:'time',v:c.start},{k:'dur',l:'Minutos por partido',t:'num',v:c.dur},{k:'gap',l:'Minutos entre partidos',t:'num',v:c.gap},
    {t:'html',v:`<label>Pistas que se usan</label><div class="chips">${PISTAS[sport].map(p=>`<button class="chip ${c.courts.includes(p)?'on':''}" data-act="chip" data-court="${p}">${p}</button>`).join('')}</div><p class="hint">${sport==='futbol'?'La F2 se deja libre para que no se crucen los balones. La final se juega en el pabellón.':'La V3 queda libre para calentar.'}</p>`},
    {k:'pauseFrom',l:'Parar desde (comida, rosario…)',t:'time',v:c.pauseFrom},{k:'pauseTo',l:'Parar hasta',t:'time',v:c.pauseTo},
    {t:'html',v:'<div id="drawP" class="card" style="background:var(--cielo);border:0;margin:14px 0 0"></div>'}],
    async v=>{
      const cfg=drawCfg(v), prev=D.matches.filter(m=>m.sport===sport&&m.phase!=='extra'); if(!cfg.courts.length){ toast('Elige al menos una pista'); return false; }
      if(prev.length&&!confirm(prev.some(m=>m.score_h!=null)?'Ya hay resultados apuntados y se borrarán. ¿Repetir el sorteo?':'Se borrará el sorteo anterior. ¿Repetirlo?')) return false;
      const d=T.draw(ts,cfg), rows=d.matches.map(m=>({id:newId(),sport,phase:m.phase,grp:m.grp||null,round:m.round,slot:m.slot||null,home_id:m.home_id||null,away_id:m.away_id||null,home_src:m.home_src||null,away_src:m.away_src||null,score_h:null,score_a:null,pen_h:null,pen_a:null,court:m.court,start_time:m.start_time,dur:m.dur,status:'prog',referee:null}));
      const nt=ts.map(t=>({...t,grp:d.groups[t.id]||null})), sp=sport; T.resolve(nt,rows).forEach(c=>Object.assign(rows.find(r=>r.id===c.id),c.patch));
      D.matches=D.matches.filter(m=>m.sport!==sp||m.phase==='extra').concat(rows); D.teams=D.teams.filter(t=>t.sport!==sp).concat(nt); tv='partidos';
      for(const ph of ['grupo','ko']) await write({table:'matches',kind:'delete',match:{sport:sp,phase:ph}});
      await write({table:'teams',kind:'upsert',rows:nt}); await write({table:'matches',kind:'insert',rows}); await patch('torneos',sp,{config:cfg,drawn_at:new Date().toISOString()}); toast('🎲 ¡Sorteo hecho!');
    },{btn:'🎲 Sortear',note:`Hay ${plural(n,'equipo')}.`,after:drawPrev});
}
const drawCfg = v => ({...v,groups:Math.max(1,Math.round(v.groups)||1),advance:Math.max(0,Math.round(v.advance)||0),dur:Math.max(5,Math.round(v.dur)||20),gap:Math.max(0,Math.round(v.gap)||0),start:v.start||'10:00',courts:[...document.querySelectorAll('[data-court].on')].map(e=>e.dataset.court)});
function drawPrev(){
  const e=$('drawP'); if(!e) return; const c=drawCfg(formVals()), ts=D.teams.filter(t=>t.sport===sport); if(!c.courts.length){ e.textContent='Elige al menos una pista.'; return; }
  const ko=c.format==='ko'; ['groups','advance'].forEach(k=>{ $('f_'+k).parentElement.hidden=ko; });
  const d=T.draw(ts,c).matches, g=Math.max(1,Math.min(c.groups,Math.floor(ts.length/2))), last=Math.max(...d.map(m=>{ const t=T.toMin(m.start_time); return (t<T.toMin(c.start)?t+1440:t)+c.dur; }));
  e.innerHTML=`<b>${plural(d.length,'partido')}</b>${ko?'':` en ${plural(g,'grupo')}`}. Acabaría hacia las <b>${T.hhmm(last)}</b>.${last>1260?'<br><span class="neg">Es muy tarde: usa más pistas, más grupos o partidos más cortos.</span>':''}`;
}

/* ---------- AVISOS Y PERFIL ---------- */
const seenK = () => 'jor-seen-'+authUser.id, unread = () => { const s=Number(ls(seenK()))||0; return D.announcements.filter(x=>+new Date(x.created_at)>s&&x.author!==authUser.id).length; };
function markRead(){ const l=Math.max(0,...D.announcements.map(x=>+new Date(x.created_at))); if(l) ls(seenK(),String(l)); }
function vAvisos(){
  return `<div class="pt"><h2>Avisos</h2>${isAdmin()?add('annAsk','Escribir'):''}</div><div class="card">${[...D.announcements].sort(desc('created_at')).map(x=>`<div class="li" style="align-items:flex-start"><div class="g"><b>${esc(x.title||'Aviso de la Jornada')}</b>${x.audience==='admins'?' <span class="tag late">Solo admin</span>':''}<div style="white-space:pre-line;margin:3px 0">${esc(x.body)}</div><span class="det">${new Date(x.created_at).toLocaleString('es-ES',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</span></div>${isAdmin()?`<button class="ic no" data-act="annDel" data-id="${x.id}" aria-label="Borrar aviso">✕</button>`:''}</div>`).join('')||'<div class="empty">Todavía no hay avisos.</div>'}</div>`;
}
function vPerfil(){
  return `<div class="pt"><h2>Mi perfil</h2></div><div class="card"><h2>${esc(me.full_name)}</h2><p class="muted" style="margin:0">@${esc(me.username)}${isAdmin()?' · Administrador':''}${me.member_id?' · En el equipo como '+esc(mName(me.member_id)):''}</p></div>
  <div class="card"><h2>Notificaciones en este móvil</h2>${pushBody()}</div>
  <div class="card"><h2>Mi correo</h2><p class="hint" style="margin-top:-4px">Para recuperar la contraseña si la olvidas.</p><div class="row" style="margin-top:10px"><input id="myMail" type="email" autocapitalize="none" value="${esc(me.email||'')}" aria-label="Mi correo"><button class="btn sm" data-act="myMail">Guardar</button></div></div>
  <div class="card"><h2>Cambiar mi contraseña</h2><div class="row"><input id="myPass" type="password" autocomplete="new-password" placeholder="mínimo 6 caracteres" aria-label="Contraseña nueva"><button class="btn sm" data-act="myPass">Cambiar</button></div></div>
  <button class="btn sec" data-act="logout">Cerrar sesión</button><p class="hint" style="text-align:center">Jornada SP ${VERSION}</p>`;
}

/* ---------- PÁGINA PÚBLICA «APÚNTATE» ---------- */
let pub=null; const pubSel=new Set();
const REAL = ['Camino Neocatecumenal','Hermandad o cofradía','Hakuna','Salesianos','Scouts','Cáritas','Parroquia de San Pablo','Otra parroquia'];
async function renderPublic(){
  chrome(false); sheet(''); $('app').innerHTML='<div class="empty">Cargando…</div>';
  try{ pub=await q(sb.rpc('jornada_publica'),true); }catch(e){ return renderMsg('Sin conexión','No se ha podido cargar la página. Comprueba la cobertura.'); }
  D.jornada={...D.jornada,...pub}; $('sub').textContent='Parroquia de San Pablo'; $('ttl').textContent=pub.title;
  $('app').innerHTML=hero()+(pub.info?`<div class="card" style="white-space:pre-line">${esc(pub.info)}</div>`:'')+(!pub.signup_open?'<div class="card"><h2>Inscripciones cerradas</h2><p class="muted" style="margin:0">Ya no se admiten más apuntes desde aquí.</p></div>':`<div class="card"><h2>Apúntate</h2>
    <label for="pN">Nombre</label><input id="pN" autocomplete="given-name" maxlength="60"><label for="pS">Apellidos</label><input id="pS" autocomplete="family-name" maxlength="80">
    <label for="pE">Correo</label><input id="pE" type="email" inputmode="email" autocapitalize="none" autocomplete="email"><p class="hint">Ahí te llegará la confirmación.</p>
    <label>¿A qué te apuntas? <span class="det">Puedes elegir varias</span></label><div class="chips">${pub.options.map(o=>`<button class="chip" data-act="pubAct" data-v="${esc(o.key)}" aria-pressed="false">${o.icon} ${esc(o.label)}</button>`).join('')}</div><div id="pubX"></div>
    <label>¿Vienes con alguien?</label><div class="seg" id="pubW" style="margin:0"><button class="on" data-act="pubWith" data-v="0">No, vengo solo</button><button data-act="pubWith" data-v="1">Sí, con más gente</button></div><div id="pubC" hidden><label for="pC">¿Cuántos sois sin contarte a ti?</label><input id="pC" inputmode="numeric" placeholder="p. ej. 3"></div>
    <label for="pR">¿Perteneces a alguna realidad de la Iglesia?</label><select id="pR" data-ch="pubReal"><option value="">Ninguna o prefiero no decirlo</option>${REAL.map(r=>`<option>${r}</option>`).join('')}<option value="*">Otra</option></select><div id="pubR" hidden><label for="pRx">¿Cuál?</label><input id="pRx" maxlength="120"></div>
    <input id="pHp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">
    <label class="check"><input type="checkbox" id="pOk"><span>Acepto que la Parroquia de San Pablo use estos datos, incluida la realidad de la Iglesia si la indico, solo para organizar la Jornada. Se borrarán cuando termine. Si tengo menos de 14 años, lo rellena mi padre, madre o tutor.</span></label>
    <button class="btn" data-act="pubSend">Apuntarme</button></div>`)+`<button class="btn sec" data-act="leavePublic">Soy del equipo: entrar con mi usuario</button>`;
}
function pubExtra(){
  const old=Object.fromEntries([...document.querySelectorAll('[data-px]')].map(e=>[e.dataset.px,e.value]));
  $('pubX').innerHTML=[['futbol','Nombre de tu equipo de fútbol sala'],['voley','Nombre de tu equipo de voleibol'],['mercadillo','¿Qué vas a vender?']].filter(([k])=>pubSel.has(k)).map(([k,l])=>`<label for="px_${k}">${l}</label><input id="px_${k}" data-px="${k}" maxlength="90" value="${esc(old[k]||'')}">`).join('');
}
