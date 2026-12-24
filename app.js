/* Acciones de los botones y arranque. */
const share = async o => {
  if(navigator.share){ try{ await navigator.share(o); return; }catch(e){ if(e.name==='AbortError') return; } }
  try{ await navigator.clipboard.writeText([o.text,o.url].filter(Boolean).join('\n')); toast('Copiado: pégalo donde quieras'); }
  catch(e){ sheet(`<h2>Copia el texto</h2><p style="overflow-wrap:anywhere;white-space:pre-line">${esc([o.text,o.url].filter(Boolean).join('\n'))}</p>`); }
};
const mailOk = m => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m||'');
const falta = t => { toast(t); return false; };
const EMO = ['📣','⚠️','✅','⏰','📍','⚽','🏐','🍔','🎟️','🙏','🎱','🧹','🌧️','☀️','💪','❤️','🎉','🏆','👏','😊','💧','🚪','🛍️','✈️'];
let recOk=false;

const A = {
  closeSheet:()=>sheet(''), retry:()=>boot(), goG(e){ go('gestion',e.dataset.v); }, place(e){ placeSheet(e.dataset.v); },
  sport(e){ sport=e.dataset.v; render(); }, tv(e){ tv=e.dataset.v; render(); },
  async formSave(e){ const f=formDef; busy(e,true); const r=await f.save(formVals()); if(r===false) return busy(e,false); if(formDef===f&&e.isConnected) sheet(''); render(); },
  async formDel(){ if(!confirm('¿Seguro?')) return; const f=formDef.del; sheet(''); await f(); render(); },
  chip(e){ e.classList.toggle('on'); drawPrev(); },
  shareLoc(){ const j=J(); share({title:j.title,text:`📍 ${j.title}\n${j.date?fmtDate(j.date)+' a las '+j.start_time+'\n':''}${j.place}. ${j.address}`,url:mapUrl()}); },
  shareSignup(){ const j=J(); share({title:j.title,text:`¡Apúntate a la ${j.title}!${j.date?' Es el '+fmtDate(j.date)+'.':''}`,url:signupUrl()}); },

  /* acceso */
  authMode(e){ authMode=e.dataset.v; renderAuth(); },
  async login(e){
    const u=(val('aUser')||'').trim().toLowerCase(), p=val('aPass'); if(!u||!p) return toast('Pon usuario y contraseña');
    busy(e,true); try{ await q(sb.auth.signInWithPassword({email:u+'@'+CFG.EMAIL_DOMAIN,password:p})); await boot(); }catch(x){} finally{ busy(e,false); }
  },
  async signup(e){
    const name=(val('aName')||'').trim().replace(/\s+/g,' '), mail=(val('aMail')||'').trim().toLowerCase(), u=(val('aUser')||'').trim().toLowerCase(), p=val('aPass')||'';
    if(name.length<3) return toast('Escribe tu nombre y apellidos');
    if(!mailOk(mail)) return toast('Escribe un correo válido');
    if(!/^[a-z0-9._-]{3,20}$/.test(u)) return toast('Usuario: de 3 a 20 letras o números, sin espacios ni tildes');
    if(p.length<6) return toast('La contraseña debe tener al menos 6 caracteres');
    if(p!==val('aPass2')) return toast('Las contraseñas no coinciden');
    busy(e,true);
    try{
      if(!await q(sb.rpc('username_available',{u}))) return toast('Ese nombre de usuario ya existe');
      const r=await q(sb.auth.signUp({email:u+'@'+CFG.EMAIL_DOMAIN,password:p,options:{data:{full_name:name,username:u,contact_email:mail}}}));
      if(!r.session) return renderMsg('Solicitud enviada','Cuando te acepten, entra con tu usuario y contraseña.');
      notify({type:'new_user'},true); await boot();
    }catch(x){} finally{ busy(e,false); }
  },
  forgot(){
    form('He olvidado mi contraseña',[{k:'who',l:'Tu usuario o tu correo',v:(val('aUser')||'').trim()}],async v=>{
      if(!v.who) return falta('Escribe tu usuario o tu correo');
      try{ const r=await fn({type:'reset',who:v.who}); sheet(r.mail===false?'<h2>Todavía no se pueden enviar correos</h2><p>Pídele a un administrador que te ponga una contraseña nueva.</p>':'<h2>Mira tu correo</h2><p>Si hay un usuario registrado con esos datos, le llegará un enlace para cambiar la contraseña. Mira también en «correo no deseado».</p>'); }
      catch(x){ return falta('⚠️ No se ha podido enviar. Inténtalo más tarde'); }
    },{btn:'Enviarme el enlace',note:'Te mandaremos un correo para poner una contraseña nueva.'});
  },
  async newPass(e){
    const p=val('nP')||''; if(p.length<6) return toast('La contraseña debe tener al menos 6 caracteres'); if(p!==val('nP2')) return toast('Las contraseñas no coinciden');
    busy(e,true);
    try{ if(!recOk){ await q(sb.auth.verifyOtp({token_hash:pendingLink.split('=')[1],type:'recovery'})); recOk=true; } await q(sb.auth.updateUser({password:p})); recOk=false; A.leavePublic(); toast('Contraseña cambiada'); }catch(x){} finally{ busy(e,false); }
  },
  async logout(){
    if(outbox.length&&!confirm('Hay cambios sin subir. Si sales ahora se perderán en este móvil. ¿Salir?')) return;
    try{ const s=await curSub(); if(s) await sb.from('push_subscriptions').delete().eq('endpoint',s.endpoint); }catch(e){} try{ await sb.auth.signOut(); }catch(e){}
    if(channel){ sb.removeChannel(channel); channel=null; } if(posCh){ sb.removeChannel(posCh); posCh=null; } locTok=null; D.comparto=false; D.positions=[]; ls(CCH(),'null'); ls(OBX(),'[]'); outbox=[]; offline=false; netBanner(); me=authUser=null; tab='panel'; sub=null; authMode='login'; renderAuth();
  },
  async myPass(){ const p=val('myPass')||''; if(p.length<6) return toast('Mínimo 6 caracteres'); try{ await q(sb.auth.updateUser({password:p})); $('myPass').value=''; toast('Contraseña cambiada'); }catch(e){} },
  async myMail(){ const m=(val('myMail')||'').trim().toLowerCase(); if(!mailOk(m)) return toast('Escribe un correo válido'); try{ await q(sb.rpc('set_my_email',{p_email:m})); me.email=m; toast('Correo guardado'); }catch(e){} },

  /* página pública */
  goPublic(){ pendingLink='#apuntarse'; pubSel.clear(); renderPublic(); $('app').scrollTop=0; },
  leavePublic(){ pendingLink=''; try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){} boot(); },
  pubAct(e){ const k=e.dataset.v, on=!pubSel.has(k); if(on) pubSel.add(k); else pubSel.delete(k); e.classList.toggle('on',on); e.setAttribute('aria-pressed',on); pubExtra(); },
  pubWith(e){ [...$('pubW').children].forEach(b=>b.classList.toggle('on',b===e)); $('pubC').hidden=e.dataset.v==='0'; },
  async pubSend(e){
    const w=!$('pubC').hidden, n=parseInt(val('pC')), det=[...document.querySelectorAll('[data-px]')], vac=det.find(x=>!x.value.trim());
    if(val('pN').trim().length<2||val('pS').trim().length<2) return toast('Escribe tu nombre y apellidos');
    if(!mailOk(val('pE').trim())) return toast('Escribe un correo válido');
    if(!pubSel.size) return toast('Elige a qué te apuntas');
    if(vac){ vac.focus(); return toast('Falta: '+vac.previousElementSibling.textContent.toLowerCase()); }
    if(w&&!(n>0)) return toast('Pon cuántos vienen contigo');
    if(!$('pOk').checked) return toast('Falta aceptar el uso de tus datos');
    if(val('pHp')) return;
    busy(e,true);
    try{
      const mail=val('pE').trim(), id=await q(sb.rpc('apuntarse',{p:{name:val('pN'),surname:val('pS'),email:mail,activities:[...pubSel],detail:det.map(x=>x.dataset.px+': '+x.value.trim()).join('\n'),companions:w?n:0,realidad:val('pR')==='*'?val('pRx'):val('pR'),consent:true}}));
      fn({type:'signup_new',id}).catch(()=>{}); pubSel.clear();
      $('app').innerHTML=`<div class="card" style="text-align:center"><div style="font-size:54px">🎉</div><h2>¡Apuntado!</h2><p>Cuando lo validemos te llegará la confirmación a <b>${esc(mail)}</b>.</p><button class="btn sec" data-act="goPublic">Apuntar a otra persona</button></div>`+hero(); $('app').scrollTop=0;
    }catch(x){ busy(e,false); }
  },

  /* ubicación */
  ubic(){ ubicSheet(); },
  async locOn(e){ if(!$('locOk').checked) return toast('Falta marcar la casilla'); busy(e,true); try{ locTok=await q(sb.rpc('compartir_ubicacion')); D.comparto=true; render(); ubicSheet(); }catch(x){ busy(e,false); } },
  async locOff(){ try{ await q(sb.rpc('dejar_ubicacion')); }catch(x){ return; } locTok=null; D.comparto=false; D.positions=D.positions.filter(p=>p.member_id!==me.member_id); sheet(''); render(); toast('Ya no compartes tu ubicación. Apaga también Traccar'); },
  posSel(e){ const p=find('positions',e.dataset.id); if(!p) return; if(!enMapa(p)){ if(p.lat==null) return toast('Está fuera del colegio'); return sheet(`<h2>${esc(mName(p.member_id))}</h2><p>${hace(minPos(p))}, con ${p.acc||'?'} m de margen.</p><a class="btn" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}" target="_blank" rel="noopener">Ver en Google Maps</a>`); } posSel=posSel===p.member_id?null:p.member_id; if(document.activeElement) document.activeElement.blur(); render(); if(posSel) $('app').scrollTo({top:0,behavior:'smooth'}); },

  /* torneos */
  teamEdit(e){
    const t=find('teams',e.dataset.id)||{}, a=find('team_admin',t.id)||{}, sp=t.sport||sport;
    form(t.id?esc(t.name):`Nuevo equipo de ${SP[sp].n.toLowerCase()}`,[{k:'name',l:'Nombre del equipo',v:t.name},{k:'contact',l:'Persona de contacto',v:a.contact},{k:'phone',l:'Teléfono o correo',v:a.phone},{k:'players',l:'Jugadores',t:'area',v:a.players,rows:3},{k:'paid',l:'Ha pagado',t:'check',v:a.paid,h:'Al marcarlo se suma solo a la cartera.'},{k:'paid_cents',l:'Cuánto (€)',t:'money',v:a.paid_cents||(find('torneos',sp)||{}).fee_cents}],
      async v=>{
        if(!v.name) return falta('Pon el nombre del equipo'); if(v.paid&&!v.paid_cents) return falta('Pon cuánto ha pagado'); const id=t.id||newId();
        await put('teams',{id,sport:sp,name:v.name,grp:t.grp||null,lot:t.lot??Math.random()});
        await put('team_admin',{team_id:id,contact:v.contact,phone:v.phone,players:v.players,paid:v.paid,paid_cents:v.paid?v.paid_cents:0,paid_at:v.paid?a.paid_at||new Date().toISOString():null}); if(!t.id) tv='equipos';
      },{del:t.id?()=>D.matches.some(m=>m.home_id===t.id||m.away_id===t.id)?toast('Ya está en el sorteo. Quita sus partidos o repite el sorteo'):del('teams',t.id):null});
  },
  feeEdit(){ form('Cuota por equipo',[{k:'fee_cents',l:'Euros por equipo',t:'money',v:(find('torneos',sport)||{}).fee_cents}],v=>patch('torneos',sport,v)); },
  drawAsk:()=>drawSheet(), match(e){ matchSheet(e.dataset.id); },
  matchSave(e){
    const m=find('matches',e.dataset.id), st=e.dataset.v, n=i=>{ const x=val(i); return x===undefined||x===''?null:Math.max(0,parseInt(x)||0); }; let p;
    if(st==='prog') p={status:'prog',score_h:null,score_a:null,pen_h:null,pen_a:null};
    else if(st==='live') p={status:'live',score_h:n('mH')??0,score_a:n('mA')??0,pen_h:null,pen_a:null};
    else {
      p={status:'done',score_h:n('mH'),score_a:n('mA'),pen_h:null,pen_a:null}; if(p.score_h===null||p.score_a===null) return toast('Pon el resultado de los dos equipos');
      if(p.score_h===p.score_a){
        if(m.phase==='ko'){ p.pen_h=n('mPH'); p.pen_a=n('mPA'); if(p.pen_h===null||p.pen_a===null||p.pen_h===p.pen_a) return toast(m.sport==='futbol'?'Hay empate: pon quién gana en los penaltis':'Hay empate: pon el desempate'); }
        else if(m.sport==='voley') return toast('En voleibol no puede haber empate');
      }
    }
    const r=applyMatch(m,p); if(r===false) return; sheet(''); render(); toast(st==='done'?(r?'Guardado. El cuadro se ha actualizado':'Resultado guardado'):st==='live'?'Partido en marcha':'Resultado quitado');
  },
  matchData(e){
    const m=find('matches',e.dataset.id), p={court:val('mC'),start_time:val('mT')||null,referee:val('mR').trim()||null};
    if(m.phase!=='ko'){ p.home_id=val('m_home')||null; p.away_id=val('m_away')||null; if(p.home_id===p.away_id) return toast('Son el mismo equipo'); }
    const c=D.matches.find(x=>x.id!==m.id&&x.court===p.court&&x.start_time===p.start_time&&x.status!=='done');
    if(c&&!confirm(`A las ${p.start_time} ya hay otro partido en ${p.court}. ¿Guardar igualmente?`)) return;
    if(applyMatch(m,p)===false) return; sheet(''); render(); toast('Cambios guardados');
  },
  extraMatch(){
    const ts=D.teams.filter(t=>t.sport===sport).sort(byName).map(t=>[t.id,t.name]); if(ts.length<2) return toast('Hacen falta 2 equipos');
    form('Partido suelto',[{k:'home_id',l:'Primer equipo',t:'select',o:ts},{k:'away_id',l:'Segundo equipo',t:'select',o:ts,v:ts[1][0]},{k:'court',l:'Pista',t:'select',o:PISTAS[sport].map(p=>[p,p])},{k:'start_time',l:'Hora',t:'time',v:nowHM()}],
      v=>{ if(v.home_id===v.away_id) return falta('Son el mismo equipo'); put('matches',{id:newId(),sport,phase:'extra',round:1,dur:20,status:'prog',score_h:null,score_a:null,...v}); },{note:'Un amistoso: no cuenta para la clasificación.'});
  },
  matchDel(e){ if(!confirm('¿Borrar el partido?')) return; del('matches',e.dataset.id); sheet(''); render(); },

  /* pasar lista */
  async startList(){
    if(J().date!==today()&&!confirm('Hoy no es el día de la Jornada. ¿Pasar lista igualmente, para probar?')) return;
    const h=nowHM(); D.here=new Set(); D.attendance=activos().map(m=>({member_id:m.id,status:'pending',arrive:null,leave:null,late_min:0,early_min:0,present_min:0,weight:0,amount_cents:0,notified_cents:null}));
    setJ({status:'en_curso',list_start:h,end_time:null}); render(); await write({table:'attendance',kind:'upsert',rows:D.attendance}); toast('¡Empezamos! Cuenta desde las '+h);
  },
  syncList(){ const n=activos().filter(m=>!find('attendance',m.id)); if(!n.length) return toast('Ya están todos en la lista'); n.forEach(m=>setAtt(m.id,{})); toast(plural(n.length,'persona añadida','personas añadidas')); },
  arrive(e){ setAtt(e.dataset.id,{status:'present',arrive:nowHM(),leave:null}); },
  leave(e){ if(confirm(`¿${mName(e.dataset.id)} se va ahora?`)) setAtt(e.dataset.id,{leave:nowHM()}); },
  attEdit(e){
    const id=e.dataset.id, a=find('attendance',id)||{};
    form(esc(mName(id)),[{k:'status',l:'Estado',t:'select',v:a.status,o:[['pending','Sin marcar'],['present','Ha venido'],['absent','No viene']]},{k:'arrive',l:'Hora de llegada',t:'time',v:a.arrive||J().list_start},{k:'leave',l:'Hora en que se fue',t:'time',v:a.leave,h:'Vacío si se queda hasta el final.'}],
      v=>{ setAtt(id,v.status==='present'?v:{status:v.status,arrive:null,leave:null}); });
  },
  endList(){
    form('Terminar la Jornada',[{k:'end_time',l:'Hora de fin',t:'time',v:nowHM()}],async v=>{ await setJ({status:'terminada',end_time:v.end_time||nowHM()}); backup(); go('gestion','reparto'); },
      {btn:'Terminar',note:'Quien siga presente cuenta hasta esta hora. Después podrás revisar las cuentas y repartir.'});
  },
  resume(){ setJ({status:'en_curso',end_time:null}); render(); }, showQr(e){ showQr(e.dataset.v); }, scan(e){ startScan(e.dataset.v); },

  /* caja */
  posCat(e){ posCat=e.dataset.v; render(); }, posAdd(e){ cart[e.dataset.id]=(cart[e.dataset.id]||0)+1; render(); }, posSub(e){ const i=e.dataset.id; if(--cart[i]<=0) delete cart[i]; render(); },
  cobrar(e){
    const tot=cartTotal(), g=toCents(given), ef=e.dataset.v==='efectivo'; if(!tot) return; if(ef&&g&&g<tot) return toast('Falta dinero: '+eur(tot-g));
    const t={id:newId(),items:Object.entries(cart).map(([id,n])=>{ const p=find('products',id); return {id,name:p.name,n,c:p.price_cents}; }),total_cents:tot,pay:e.dataset.v,voided:false,created_by:authUser.id,created_at:new Date().toISOString()};
    D.tickets.push(t); cart={}; given=''; render(); toast(ef&&g>tot?`Cobrado. Vuelta: ${eur(g-tot)}`:'Cobrado '+eur(tot)); write({table:'tickets',kind:'insert',rows:[t]}).then(()=>reload(['tickets']));
  },
  ticket(e){ const t=find('tickets',e.dataset.id); sheet(`<h2>Ticket ${t.num?'nº '+t.num:''}</h2>${t.items.map(i=>`<div class="li"><span class="g">${i.n} × ${esc(i.name)}</span><span class="r">${eur(i.n*i.c)}</span></div>`).join('')}<div class="li"><b class="g">Total${t.pay==='bizum'?' (Bizum)':''}</b><span class="r">${eur(t.total_cents)}</span></div>${manages('caja')?`<button class="btn ${t.voided?'sec':'danger'}" data-act="ticketVoid" data-id="${t.id}">${t.voided?'Recuperar el ticket':'Anular ticket'}</button>`:'<p class="hint">Para anularlo, avisa al responsable de la caja.</p>'}`); },
  ticketVoid(e){ const t=find('tickets',e.dataset.id); patch('tickets',t.id,{voided:!t.voided}); sheet(''); render(); },

  /* apuntados */
  sgF(e){ sgF=e.dataset.v; render(); },
  sgOpen(e){
    const s=find('signups',e.dataset.id), d=sgDet(s), cr=d.filter(x=>SP[x.a]||x.a==='mercadillo');
    sheet(`<h2>${esc(s.name)} ${esc(s.surname)}</h2>${[['Correo',s.email],['Se apunta a',s.activities.map(a=>area(a).name).join(', ')],...d.map(x=>[x.a==='mercadillo'?'Vende':'Equipo de '+area(x.a).name.toLowerCase(),x.t]),['Viene',s.companions?`Con ${s.companions} más`:'Solo'],['Realidad de la Iglesia',s.realidad||'No indica']].map(([a,b])=>`<div class="li"><span class="g det">${a}</span><b style="text-align:right;overflow-wrap:anywhere;max-width:62%">${esc(b)}</b></div>`).join('')}
      ${s.status!=='ok'?`<button class="btn" data-act="sgOk" data-id="${s.id}">Validar y enviar confirmación</button>${cr.length?`<p class="hint">Se creará también ${esc(cr.map(x=>x.a==='mercadillo'?'su puesto del mercadillo':`el equipo «${x.t}»`).join(' y '))}.</p>`:''}`:''}${s.status!=='no'?`<button class="btn danger" data-act="sgNo" data-id="${s.id}">Descartar</button>`:''}`);
  },
  sgOk(e){ sheet(''); validar([find('signups',e.dataset.id)]); }, sgNo(e){ patch('signups',e.dataset.id,{status:'no'}); sheet(''); render(); },
  sgAll(){ const l=D.signups.filter(s=>s.status==='pending'); if(confirm(`¿Validar a los ${l.length} y enviarles el correo de confirmación?`)) validar(l); },
  sgMail(){ mandar(D.signups.filter(s=>s.status==='ok'&&!s.mailed_at).map(s=>s.id)); },
  async sgWipe(){ if(!confirm('Se borrarán los nombres, correos y demás datos de todos los apuntados. No se puede deshacer. ¿Seguir?')) return; for(const st of ['pending','ok','no']) await write({table:'signups',kind:'delete',match:{status:st}}); D.signups=[]; render(); toast('Datos borrados'); },

  /* equipo */
  membAdd(){ form('Añadir a alguien',[{k:'name',l:'Nombre y apellidos'}],v=>{ if(!v.name) return falta('Escribe el nombre'); put('members',{id:newId(),name:v.name,active:true}); }); },
  memb(e){
    const m=find('members',e.dataset.id);
    form(esc(m.name),[{k:'name',l:'Nombre',v:m.name},{k:'active',l:'Sigue en el equipo',t:'check',v:m.active!==false}],v=>{ if(!v.name) return falta('Escribe el nombre'); put('members',{id:m.id,name:v.name,active:v.active}); },
      {extra:D.assignments.filter(a=>a.member_id===m.id).map(a=>`<div class="li"><span class="g">${area(a.area).icon} ${esc(area(a.area).name)}<br><span class="det">${esc(a.role)}</span></span></div>`).join('')});
  },
  bulk(){
    form('Pegar una lista',[{k:'txt',l:'Una persona por línea',t:'area',rows:9,max:8000,ph:'María López\nPedro Ruiz; Barra; Cocinero\nAna Gil; Fútbol sala; Árbitro'}],async v=>{
      const lineas=(v.txt||'').split('\n').map(l=>l.split(';').map(x=>x.trim())).filter(l=>l[0]), nm=[], na=[], mal=new Set(); if(!lineas.length) return falta('La lista está vacía');
      for(const [n,ar,rol,nota] of lineas){
        let m=D.members.concat(nm).find(x=>norm(x.name)===norm(n)); if(!m){ m={id:newId(),name:n,active:true}; nm.push(m); } if(!ar) continue;
        const a=D.areas.find(x=>norm(x.name)===norm(ar)||x.key===norm(ar)); if(!a){ mal.add(ar); continue; }
        const role=a.roles.find(r=>norm(r)===norm(rol))||rol||a.roles[0]; if(D.assignments.concat(na).some(x=>x.member_id===m.id&&x.area===a.key&&x.role===role)) continue;
        na.push({id:newId(),area:a.key,member_id:m.id,role,note:nota||null,is_manager:role==='Encargado',from_time:null,to_time:null});
      }
      D.members.push(...nm); D.assignments.push(...na); if(nm.length) await write({table:'members',kind:'insert',rows:nm}); if(na.length) await write({table:'assignments',kind:'insert',rows:na});
      toast(`Añadidas ${plural(nm.length,'persona')} y ${plural(na.length,'tarea')}${mal.size?'. No conozco: '+[...mal].join(', '):''}`);
    },{btn:'Añadir',note:'También puedes poner la actividad y la tarea, separadas con punto y coma.'});
  },
  user(e){ userSheet(find('profiles',e.dataset.id)); },
  async userPass(e){ const p=val('uP')||''; if(p.length<6) return toast('Mínimo 6 caracteres'); try{ await q(sb.rpc('admin_set_password',{uid:e.dataset.id,new_password:p})); sheet(''); toast('Contraseña cambiada. Díselo a la persona'); }catch(x){} },

  /* tareas */
  asgEdit(e){ asgSheet(e.dataset.id,e.dataset.area); }, areaOn(e){ patch('areas',e.dataset.id,{active:true}); render(); toast('Actividad activada'); },
  areaEdit(e){
    const a=find('areas',e.dataset.id)||{active:true,roles:['Encargado','Ayudante'],icon:'⭐'};
    form(a.key?esc(a.name):'Nueva actividad',[{k:'name',l:'Nombre',v:a.name},{k:'icon',l:'Emoticono',v:a.icon},{k:'roles',l:'Tareas de la lista desplegable',t:'area',v:a.roles.join('\n'),h:'Una por línea. «Otros» sale siempre.',rows:5},{k:'note',l:'Nota',t:'area',v:a.note,rows:2,ph:'Por ejemplo, el premio del bingo'},{k:'public_label',l:'Texto en el formulario de apuntarse',v:a.public_label,h:'Vacío si la gente no puede apuntarse a esto.'},{k:'active',l:'Se hace este año',t:'check',v:a.active}],
      v=>{ if(!v.name) return falta('Pon el nombre'); put('areas',{...a,key:a.key||norm(v.name).replace(/[^a-z0-9]+/g,'-')+'-'+Math.random().toString(36).slice(2,5),sort:a.sort||95,...v,icon:v.icon||'⭐',roles:(v.roles||'Encargado').split('\n').map(x=>x.trim()).filter(Boolean)}); });
  },
  rosario(){ const j=J(); form('Rezo del rosario',[{k:'rosario_time',l:'Hora',t:'time',v:j.rosario_time},{k:'rosario_point',l:'Punto de encuentro',v:j.rosario_point,ph:'p. ej. Junto a la barra'}],v=>setJ(v)); },

  /* dinero */
  prodEdit(e){ const p=find('products',e.dataset.id)||{active:true,cat:'comida',sort:50}; form(p.id?esc(p.name):'Nuevo producto',[{k:'name',l:'Nombre',v:p.name},{k:'price_cents',l:'Precio (€)',t:'money',v:p.price_cents},{k:'cat',l:'Apartado',t:'select',v:p.cat,o:[['comida','Comida'],['bebida','Bebidas'],['cafe','Café y dulces']]},{k:'active',l:'Se vende',t:'check',v:p.active}],v=>{ if(!v.name) return falta('Pon el nombre'); put('products',{id:p.id||newId(),sort:p.sort,...v}); },{del:p.id?()=>del('products',p.id):null}); },
  vendEdit(e){ const x=find('vendors',e.dataset.id)||{}; form(x.id?esc(x.name):'Nuevo puesto',[{k:'name',l:'Nombre',v:x.name},{k:'sells',l:'¿Qué vende?',v:x.sells},{k:'spot',l:'Sitio',v:x.spot,ph:'p. ej. Mesa 3'}],v=>{ if(!v.name) return falta('Pon el nombre'); put('vendors',{id:x.id||newId(),...v}); },{del:x.id?()=>del('vendors',x.id):null}); },
  ingEdit(e){
    const x=find('ingresos',e.dataset.id)||{}, as=D.areas.filter(a=>a.active&&manages(a.key)&&!SIN_INGRESOS.includes(a.key)).sort((a,b)=>a.sort-b.sort).map(a=>[a.key,a.name]);
    form(x.id?'Editar ganancia':'Añadir ganancia',[{k:'area',l:'Actividad',t:'select',v:x.id?x.area||'':(as[0]||[''])[0],o:[...as,...(isAdmin()?[['','Otra']]:[])]},{k:'concept',l:'Concepto',v:x.concept,ph:'p. ej. Cartones del bingo'},{k:'amount_cents',l:'Importe (€)',t:'money',v:x.amount_cents}],
      v=>{ if(!v.amount_cents) return falta('Pon el importe'); put('ingresos',{id:x.id||newId(),...v,concept:v.concept||(v.area?area(v.area).name:'Otra ganancia'),created_at:x.created_at||new Date().toISOString()}); },{del:x.id?()=>del('ingresos',x.id):null});
  },
  gasEdit(e){ const g=find('gastos',e.dataset.id)||{bought:true,qty:1,cat:'comida'}; form(g.id?esc(g.concept):'Nuevo gasto',[{k:'concept',l:'Concepto',v:g.concept},{k:'cat',l:'Tipo',t:'select',v:g.cat,o:Object.entries(CG)},{k:'price_cents',l:'Precio (€)',t:'money',v:g.price_cents},{k:'qty',l:'Cantidad',t:'num',v:g.qty},{k:'unit',l:'Unidad',v:g.unit,ph:'kg, cajas, piezas…'},{k:'bought',l:'Ya está pagado',t:'check',v:g.bought,h:'Si no, queda como previsto y no se resta todavía.'}],v=>{ if(!v.concept) return falta('Pon el concepto'); put('gastos',{id:g.id||newId(),...v}); },{del:g.id?()=>del('gastos',g.id):null}); },
  carEdit(e){ const x=find('cartera',e.dataset.id)||{kind:'prestamo'}; form(x.id?esc(x.concept):'Añadir a la cartera',[{k:'kind',l:'¿Qué es?',t:'select',v:x.kind,o:[['prestamo','Adelanto: hay que devolverlo entero'],['donacion','Donación: no se devuelve']]},{k:'concept',l:'De dónde viene',v:x.concept,ph:'p. ej. Viaje a Seúl, para la bebida'},{k:'amount_cents',l:'Importe (€)',t:'money',v:x.amount_cents},{k:'returned',l:'Ya se ha devuelto',t:'check',v:x.returned,h:'Solo para los adelantos.'}],v=>{ if(!v.concept||!v.amount_cents) return falta('Pon de dónde viene y el importe'); put('cartera',{id:x.id||newId(),...v,returned:v.kind==='prestamo'&&v.returned}); },{del:x.id?()=>del('cartera',x.id):null}); },
  async pay(e){
    const c=M.cuentas(D), j=J(), r=M.calc(D.attendance,j.list_start,j.end_time,c.ganancia,S()); if(!confirm(`Se repartirán ${eur(r.repartido)} y cada uno recibirá un aviso con lo suyo. ¿Seguir?`)) return; busy(e,true);
    D.attendance=D.attendance.map(a=>{ const x=r.rows.find(y=>y.member_id===a.member_id); return {...a,late_min:x.late,early_min:x.early,present_min:x.present,weight:x.w,amount_cents:x.cents}; });
    await write({table:'attendance',kind:'upsert',rows:D.attendance.map(({notified_cents,...a})=>a)}); await setJ({status:'repartida',pot_cents:Math.max(0,c.ganancia),repartido_cents:r.repartido,sobrante_cents:r.sobrante}); backup(); render(); $('app').scrollTop=0; notify({type:'payout'});
  },
  reopen(){ if(!confirm('Se quitará el reparto para corregir las cuentas. Al volver a repartir solo se avisará a quien le cambie la cantidad. ¿Seguir?')) return; setJ({status:'terminada',repartido_cents:0,sobrante_cents:0}); render(); },
  cashAsk(e){ cashSheet(!e.dataset.v&&J().cash&&M.cashTotal(J().cash)); },
  cashSave(){ const c={}; document.querySelectorAll('[data-den]').forEach(i=>{ const n=parseInt(i.value)||0; if(n>0) c[i.dataset.den]=n; }); setJ({cash:c}); cashSheet(true); },
  sharePay(){ share({title:'Reparto',text:`💰 ${J().title}\nRepartido: ${eur(J().repartido_cents)}\n\n`+D.attendance.filter(a=>a.amount_cents).sort((a,b)=>b.amount_cents-a.amount_cents).map(a=>`• ${mName(a.member_id)}: ${eur(a.amount_cents)}`).join('\n')}); },
  excel(e){ excel(e); },

  /* ajustes */
  jorEdit(){
    const j=J();
    form('Datos de la Jornada',[{k:'title',l:'Nombre',v:j.title},{k:'date',l:'Fecha',t:'date',v:j.date},{k:'start_time',l:'Hora de comienzo',t:'time',v:j.start_time},{k:'place',l:'Sitio',v:j.place},{k:'address',l:'Dirección y cómo entrar',t:'area',v:j.address,rows:2},{k:'info',l:'Información para la gente',t:'area',v:j.info,h:'Sale en la página de apuntarse y en el correo de confirmación.'},{k:'signup_open',l:'Inscripciones abiertas',t:'check',v:j.signup_open},{k:'avisar',l:'Avisar al equipo del cambio',t:'check',v:false}],
      async v=>{ if(!v.title||!v.start_time||!v.place) return falta('Faltan el nombre, la hora o el sitio'); const {avisar,...p}=v; p.address=p.address||''; await setJ(p); if(avisar) notify({type:'event_changed'}); });
  },
  setEdit(){
    const s=S();
    form('Reparto del dinero',[{k:'tolerance',l:'Minutos de cortesía',t:'num',v:s.tolerance},{k:'mode',l:'Cómo se reparte',t:'select',v:s.mode,o:[['proporcional','Según el tiempo que ha estado cada uno'],['tramos','Por tramos de tiempo perdido']]},{k:'tramos',l:'Tramos (minutos perdidos = % que cobra)',t:'area',v:s.tramos.map(t=>`${t.upto} = ${t.pct}`).join('\n'),h:'Solo se usa si eliges «Por tramos».'},{k:'step',l:'Redondear hacia abajo a',t:'select',v:s.step,o:[[1,'Sin redondeo'],[10,'0,10 €'],[50,'0,50 €'],[100,'1 €']]},{k:'donaciones_reparto',l:'Repartir también las donaciones',t:'check',v:s.donaciones_reparto,h:'Si no, se quedan en la cartera.'}],
      v=>{ const tr=(v.tramos||'').split('\n').map(l=>l.split('=').map(x=>parseInt(x))).filter(x=>x.length===2&&!x.some(isNaN)).map(([upto,pct])=>({upto,pct:Math.max(0,Math.min(100,pct))})); D.settings={...s,...v,tolerance:Math.max(0,Math.round(v.tolerance)),step:Number(v.step)||50,tramos:tr.length?tr:DEF.tramos}; return write({table:'settings',kind:'update',patch:{data:D.settings},match:{id:1}}); });
  },
  gps(){
    if(!navigator.geolocation) return toast('Este móvil no da la ubicación'); if(!confirm('¿Estás ahora mismo en la puerta de acceso?')) return; toast('Buscando tu posición…');
    navigator.geolocation.getCurrentPosition(p=>{ if(p.coords.accuracy>40) return toast(`Poca precisión (${Math.round(p.coords.accuracy)} m). Sal a cielo abierto y repite`); setJ({lat:+p.coords.latitude.toFixed(6),lng:+p.coords.longitude.toFixed(6)}); render(); toast('Puerta guardada'); },()=>toast('No se ha podido obtener la ubicación'),{enableHighAccuracy:true,timeout:15000});
  },
  locEdit(){
    const j=J(); if(j.loc_mode===undefined) return toast('Falta ejecutar en Supabase el archivo supabase.sql nuevo');
    form('Ubicación del equipo',[{k:'loc_mode',l:'¿Cuándo funciona?',t:'select',v:j.loc_mode,o:[['off','Apagada'],['prueba','Modo prueba, en cualquier sitio'],['on','Durante la Jornada, en el colegio']]},{k:'loc_ver',l:'¿Quién ve a los demás?',t:'select',v:j.loc_ver,o:[['responsables','Administradores y responsables'],['todos','Todo el equipo']]}],
      async v=>{ await setJ(v); await loadPos(); },{note:'Cada persona decide en «Mi panel» si la comparte. Al cambiar el modo se borran las posiciones guardadas.'});
  },
  async backup(e){ busy(e,true); toast(await backup()?'Copia guardada ✅':'⚠️ No se pudo guardar la copia'); busy(e,false); },
  resetAsk(){
    form('Borrar datos de prueba',[{k:'lista',l:'Lista de asistencia y reparto',t:'check'},{k:'tickets',l:'Tickets cobrados',t:'check'},{k:'torneos',l:'Partidos y resultados',t:'check',h:'Los equipos se conservan.'},{k:'ingresos',l:'Bingo y otras ganancias',t:'check'}],async v=>{
      if(!Object.values(v).some(Boolean)) return falta('Marca qué quieres borrar'); if(!confirm('No se puede deshacer. ¿Borrar lo marcado?')) return false; await backup();
      const wipe=async(t,k,vals)=>{ for(const x of vals) await write({table:t,kind:'delete',match:{[k]:x}}); };
      if(v.lista){ await wipe('attendance','status',['pending','present','absent']); D.attendance=[]; D.here=new Set(); await setJ({status:'preparacion',list_start:null,end_time:null,pot_cents:0,repartido_cents:0,sobrante_cents:0,cash:null}); }
      if(v.tickets){ await wipe('tickets','voided',[true,false]); D.tickets=[]; }
      if(v.torneos){ await wipe('matches','sport',['futbol','voley']); D.matches=[]; D.teams.forEach(t=>{ t.grp=null; }); if(D.teams.length) await write({table:'teams',kind:'upsert',rows:D.teams}); }
      if(v.ingresos) for(const x of D.ingresos.slice()) await del('ingresos',x.id);
      toast('Borrado');
    },{btn:'Borrar lo marcado',note:'Antes se guarda una copia de seguridad.'});
  },

  /* avisos */
  annAsk(){
    form('Escribir un aviso',[{k:'title',l:'Título',ph:'Aviso de la Jornada'},{k:'body',l:'Mensaje',t:'area',max:500},{t:'html',v:`<div class="emo">${EMO.map(x=>`<button data-act="emoji" data-v="${x}" aria-label="Añadir ${x}">${x}</button>`).join('')}</div>`},{k:'audience',l:'¿A quién?',t:'select',o:[['all','A todo el equipo'],['admins','Solo a los administradores (para probar)']]}],
      async v=>{ if(!v.body) return falta('Escribe el mensaje'); const a={id:newId(),...v,author:authUser.id,created_at:new Date().toISOString()}; try{ await q(sb.from('announcements').insert(a)); }catch(x){ return false; } D.announcements.push(a); notify({type:'announcement',id:a.id}); },{btn:'Enviar aviso'});
  },
  emoji(e){ const t=$('f_body'), p=t.selectionStart??t.value.length; t.value=t.value.slice(0,p)+e.dataset.v+t.value.slice(p); t.selectionStart=t.selectionEnd=p+e.dataset.v.length; },
  annDel(e){ if(confirm('¿Borrar este aviso?')){ del('announcements',e.dataset.id); render(); } },
  async enablePush(e){
    const s=pushSupport(); if(s!=='ok') return toast(s==='ios'?'Primero añade la app a la pantalla de inicio':'Este navegador no admite avisos'); busy(e,true);
    try{
      if(await Notification.requestPermission()!=='granted') return toast('No has dado permiso. Actívalo en Ajustes del móvil');
      const {key}=await fn({type:'vapid'}), reg=await navigator.serviceWorker.ready; let x=await reg.pushManager.getSubscription(); if(x&&e.dataset.fresh){ await x.unsubscribe(); x=null; }
      if(!x) x=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(key)}); await savePush(x); pushOn=true; render(); toast('🔔 Avisos activados');
    }catch(x){ console.error(x); toast('⚠️ No se pudieron activar los avisos'); } finally{ busy(e,false); }
  },
  testPush(){ notify({type:'test'}); }
};

/* ---------- inicio ---------- */
document.addEventListener('click',e=>{
  if(e.target.closest('#userBtn')) return go('perfil');
  const n=e.target.closest('nav button'); if(n) return go(n.dataset.tab);
  const el=e.target.closest('[data-act]'); if(!el) return; if(el.tagName==='A') e.preventDefault();
  if(el.classList.contains('sheet-bg')&&e.target!==el) return;
  const f=A[el.dataset.act]; if(f) f(el);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') sheet('');
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('g[data-act]')){ e.preventDefault(); A[e.target.dataset.act](e.target); }
  if(e.key==='Enter'&&e.target.id==='aPass'&&authMode==='login') A.login(document.querySelector('[data-act=login]'));
});
document.addEventListener('input',e=>{ if(e.target.dataset.in==='posQ'){ posQ=e.target.value; $('posL').innerHTML=posRows(); } if(e.target.dataset.in==='given'){ given=e.target.value; $('posV').innerHTML=vuelta(toCents(given),cartTotal()); } if($('drawP')) drawPrev(); });
document.addEventListener('change',e=>{ if(e.target.dataset.ch==='pubReal') $('pubR').hidden=e.target.value!=='*'; });
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&me&&me.status==='approved') reload(); });
window.addEventListener('online',()=>flush()); window.addEventListener('offline',()=>{ offline=true; netBanner(); });
setInterval(()=>{ if(outbox.length) flush(); },20000);
setInterval(()=>{ if(tab==='mapa'&&verLoc()&&document.visibilityState==='visible'&&!$('sheet').innerHTML) loadPos().then(posRender); },30000);
const link = h => { if(!h) return; pendingLink=h; if(/^#(apuntarse|recuperar)/.test(h)) boot(); else if(!loading) deepLink(); };
window.addEventListener('hashchange',()=>link(location.hash));
if('serviceWorker' in navigator&&!window.DEMO){
  navigator.serviceWorker.addEventListener('message',e=>{ if(e.data) link(e.data.deepLink); });
  if(location.protocol==='https:') navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
}
if(window.supabase&&(window.DEMO||(CFG.SUPABASE_URL&&CFG.SUPABASE_KEY))){
  sb=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}); boot();
}else renderMsg('Falta configurar','Hay que poner la dirección y la clave de Supabase en el archivo <b>config.js</b>.');
