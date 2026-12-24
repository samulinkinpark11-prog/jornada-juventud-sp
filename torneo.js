/* Lógica del torneo: sorteo, calendario, clasificación y cuadro. Sin pantallas ni base de datos. */
(function(root){
const L = 'ABCDEFGHIJKLMNOP';
const toMin = hm => { const [h,m] = String(hm||'0:0').split(':').map(Number); return h*60+m; };
const hhmm = t => String(Math.floor(t/60)%24).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
function shuffle(a, rnd){ a = a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor((rnd||Math.random)()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }

// Todos contra todos por jornadas (método del círculo)
function roundRobin(ids){
  const t = ids.slice(); if(t.length%2) t.push(null); const n = t.length, out = [];
  for(let r=0;r<n-1;r++){ for(let i=0;i<n/2;i++){ const a=t[i], b=t[n-1-i]; if(a&&b) out.push(r%2?{round:r+1,home:b,away:a}:{round:r+1,home:a,away:b}); } t.splice(1,0,t.pop()); }
  return out;
}
function seedOrder(P){ let o=[1]; while(o.length<P){ const s=o.length*2+1; o=o.flatMap(x=>[x,s-x]); } return o; }

// Cuadro eliminatorio a partir de los clasificados ordenados por méritos
function bracket(sources, third){
  const Q = sources.length; if(Q<2) return [];
  let P=2; while(P<Q) P*=2;
  const o = seedOrder(P); let pairs=[];
  for(let i=0;i<P;i+=2) pairs.push([sources[o[i]-1]||null, sources[o[i+1]-1]||null]);
  // En la primera ronda se evita que se crucen dos del mismo grupo, si se puede
  const g = s => s && /^\d+[A-P]$/.test(s) ? s.slice(-1) : null, same = p => p[0]&&p[1]&&g(p[0])&&g(p[0])===g(p[1]);
  pairs.forEach((p,i)=>{ if(!same(p)) return; for(let j=pairs.length-1;j>=0;j--){ const q=pairs[j]; if(j===i||!q[0]||!q[1]) continue; const a=[p[0],q[1]], b=[q[0],p[1]]; if(!same(a)&&!same(b)){ pairs[i]=a; pairs[j]=b; break; } } });
  const ms=[]; let R=P, cur=pairs;
  while(true){
    const next=[]; let n=0;
    cur.forEach(p=>{ if(p[0]&&p[1]){ const slot='R'+R+'-'+(++n); ms.push({slot,round:R,home_src:p[0],away_src:p[1]}); next.push('W:'+slot); } else next.push(p[0]||p[1]); });
    if(next.length===1) break;
    cur=[]; for(let i=0;i<next.length;i+=2) cur.push([next[i],next[i+1]]);
    R/=2;
  }
  if(third){ const semis=ms.filter(m=>m.round===4); if(semis.length===2) ms.splice(ms.length-1,0,{slot:'R3-1',round:3,home_src:'L:'+semis[0].slot,away_src:'L:'+semis[1].slot}); }
  return ms;
}

// Sorteo completo. cfg: {format:'grupos'|'ko', groups, advance, third, start, dur, gap, courts[], pauseFrom, pauseTo}
function draw(teams, cfg, rnd){
  const ids = shuffle(teams.map(t=>t.id), rnd), grp={}, ms=[]; let src=[];
  if(cfg.format==='ko'){ src = ids.map(i=>'T:'+i); }
  else {
    const G = Math.max(1, Math.min(Number(cfg.groups)||1, Math.floor(ids.length/2)||1)), gs=Array.from({length:G},()=>[]);
    ids.forEach((id,i)=>{ const r=Math.floor(i/G), k=r%2?G-1-i%G:i%G; gs[k].push(id); grp[id]=L[k]; });
    gs.forEach((g,k)=>roundRobin(g).forEach(x=>ms.push({phase:'grupo',grp:L[k],round:x.round,home_id:x.home,away_id:x.away})));
    const adv = Math.max(0, Number(cfg.advance)||0);
    for(let p=1;p<=adv;p++) gs.forEach((g,k)=>{ if(g.length>=p) src.push(p+L[k]); });
  }
  bracket(src, cfg.third).forEach(m=>ms.push({phase:'ko',grp:null,...m}));
  schedule(ms, cfg);
  return {groups:grp, matches:ms};
}

// Reparte pistas y horas: nadie juega dos partidos a la vez y se deja descanso cuando se puede
function schedule(ms, cfg){
  const courts = cfg.courts&&cfg.courts.length?cfg.courts:['Pista'], step=(Number(cfg.dur)||20)+(Number(cfg.gap)||0);
  const last={}, end={}; let left=ms.slice(), t=toMin(cfg.start||'10:00'), k=0, guard=0;
  const pF=cfg.pauseFrom&&cfg.pauseTo?toMin(cfg.pauseFrom):null, pT=pF===null?null:toMin(cfg.pauseTo);
  const groupsLeft = g => left.some(m=>m.phase==='grupo'&&m.grp===g) ;
  const slotOf={}; ms.forEach(m=>{ if(m.slot) slotOf[m.slot]=m; });
  const ready = m => m.phase==='grupo' || [m.home_src,m.away_src].every(s=> s[0]==='T' ? true : /^[WL]:/.test(s) ? end[s.slice(2)]!==undefined && end[s.slice(2)]<k : !groupsLeft(s.slice(-1)) && !Object.entries(end).some(([key,v])=>key.startsWith('g'+s.slice(-1))&&v>=k));
  while(left.length && guard++<2000){
    if(pF!==null && t<pT && t+(Number(cfg.dur)||20)>pF){ t=pT; }
    const busy=new Set(); let free=courts.slice(); const picked=[];
    const cand = left.filter(ready).sort((a,b)=>{ const rest=m=>m.phase==='grupo'?Math.max(last[m.home_id]??-9,last[m.away_id]??-9):-9;
      const ra=rest(a)===k-1?1:0, rb=rest(b)===k-1?1:0; return ra-rb || (a.phase==='grupo'?0:1)-(b.phase==='grupo'?0:1) || (a.phase==='grupo'?a.round-b.round:b.round-a.round) || rest(a)-rest(b); });
    for(const m of cand){
      if(!free.length) break;
      if(m.phase==='grupo' && (busy.has(m.home_id)||busy.has(m.away_id))) continue;
      if(m.round===2 && m.phase==='ko' && left.some(x=>x.slot==='R3-1')) continue;        // el 3.er puesto, antes de la final
      const c = free.shift();                                                                // la primera pista es la principal (final)
      m.court=c; m.start_time=hhmm(t); m.dur=Number(cfg.dur)||20; picked.push(m);
      if(m.phase==='grupo'){ busy.add(m.home_id); busy.add(m.away_id); }
    }
    picked.forEach(m=>{ left=left.filter(x=>x!==m); if(m.phase==='grupo'){ last[m.home_id]=last[m.away_id]=k; end['g'+m.grp+'|'+m.home_id+m.away_id]=k; } else end[m.slot]=k; });
    k++; t+=step;
  }
  return ms;
}

const played = m => m.status==='done' && m.score_h!=null && m.score_a!=null;
function winner(m){ if(!played(m)) return null; if(m.score_h!==m.score_a) return m.score_h>m.score_a?m.home_id:m.away_id; if(m.pen_h!=null&&m.pen_a!=null&&m.pen_h!==m.pen_a) return m.pen_h>m.pen_a?m.home_id:m.away_id; return null; }
const loser = m => { const w=winner(m); return w?(w===m.home_id?m.away_id:m.home_id):null; };

// Clasificación: puntos, diferencia, goles a favor, enfrentamiento directo y sorteo
function standings(teams, matches, g){
  const T={}; teams.filter(t=>t.grp===g).forEach(t=>T[t.id]={id:t.id,name:t.name,lot:t.lot||0,pj:0,g:0,e:0,p:0,gf:0,gc:0,pts:0});
  const ms=matches.filter(m=>m.phase==='grupo'&&m.grp===g&&played(m)&&T[m.home_id]&&T[m.away_id]);
  ms.forEach(m=>{ const h=T[m.home_id],a=T[m.away_id]; h.pj++;a.pj++; h.gf+=m.score_h;h.gc+=m.score_a;a.gf+=m.score_a;a.gc+=m.score_h;
    if(m.score_h>m.score_a){h.g++;h.pts+=3;a.p++;} else if(m.score_h<m.score_a){a.g++;a.pts+=3;h.p++;} else {h.e++;a.e++;h.pts++;a.pts++;} });
  const base=(x,y)=>y.pts-x.pts||(y.gf-y.gc)-(x.gf-x.gc)||y.gf-x.gf;
  const h2h=(x,y)=>{ let d=0; ms.forEach(m=>{ if(m.home_id===x.id&&m.away_id===y.id) d+=m.score_a-m.score_h; if(m.home_id===y.id&&m.away_id===x.id) d+=m.score_h-m.score_a; }); return d; };
  const rows=Object.values(T).sort(base), out=[];
  for(let i=0;i<rows.length;){ let j=i+1; while(j<rows.length&&!base(rows[i],rows[j])) j++; const tie=rows.slice(i,j);
    tie.sort(tie.length===2?(x,y)=>h2h(x,y)||x.lot-y.lot:(x,y)=>x.lot-y.lot); out.push(...tie); i=j; }
  return out;
}
const groupDone = (ms,g) => { const x=ms.filter(m=>m.phase==='grupo'&&m.grp===g); return x.length>0&&x.every(played); };

// Rellena el cuadro según los resultados. Devuelve solo los cambios: [{id, patch, wiped}]
function resolve(teams, matches){
  const ms=matches.map(m=>({...m})), by={}; ms.forEach(m=>{ if(m.slot) by[m.slot]=m; }); const ch={};
  const from = s => { if(!s) return undefined; if(s[0]==='T') return s.slice(2); if(s.startsWith('W:')) return by[s.slice(2)]?winner(by[s.slice(2)]):null; if(s.startsWith('L:')) return by[s.slice(2)]?loser(by[s.slice(2)]):null;
    const g=s.slice(-1); return groupDone(ms,g)?(standings(teams,ms,g)[Number(s.slice(0,-1))-1]||{}).id||null:null; };
  ms.filter(m=>m.phase==='ko').sort((a,b)=>b.round-a.round||(a.round===3)-(b.round===3)).forEach(m=>{
    const patch={}; [['home_src','home_id'],['away_src','away_id']].forEach(([s,i])=>{ const v=from(m[s]); if(v!==undefined&&(v||null)!==(m[i]||null)) patch[i]=v||null; });
    if(!Object.keys(patch).length) return;
    const wiped = m.status!=='prog'||m.score_h!=null;
    if(wiped) Object.assign(patch,{status:'prog',score_h:null,score_a:null,pen_h:null,pen_a:null});
    Object.assign(m,patch); ch[m.id]={id:m.id,patch,wiped};
  });
  return Object.values(ch);
}
// Equipos que ya no pueden ganar el torneo
function eliminated(teams, matches){
  const out=new Set(), ko=matches.filter(m=>m.phase==='ko'); ko.filter(m=>m.slot!=='R3-1').forEach(m=>{ const l=loser(m); if(l) out.add(l); });
  const gs=[...new Set(teams.map(t=>t.grp).filter(Boolean))];
  if(ko.length) gs.forEach(g=>{ if(!groupDone(matches,g)) return; standings(teams,matches,g).forEach((r,i)=>{ if(!ko.some(m=>m.home_src===(i+1)+g||m.away_src===(i+1)+g)) out.add(r.id); }); });
  return out;
}
function champion(teams, matches){
  const f=matches.find(m=>m.slot==='R2-1'); if(f) return winner(f);
  const gs=[...new Set(teams.map(t=>t.grp).filter(Boolean))]; return gs.length===1&&groupDone(matches,gs[0])?standings(teams,matches,gs[0])[0].id:null;
}
const roundName = r => ({2:'Final',3:'Tercer puesto',4:'Semifinales',8:'Cuartos de final',16:'Octavos de final',32:'Dieciseisavos'}[r]||'Ronda de '+r);
function srcLabel(s){ if(!s) return 'Por decidir'; if(s[0]==='T') return ''; const n={R16:'octavos',R8:'cuartos',R4:'semifinal',R32:'dieciseisavos'}; if(/^[WL]:/.test(s)){ const [r,i]=s.slice(2).split('-'); return (s[0]==='W'?'Ganador ':'Perdedor ')+(n[r]||r)+' '+i; } return s.slice(0,-1)+'.º del grupo '+s.slice(-1); }
const api={draw,schedule,bracket,roundRobin,standings,resolve,eliminated,champion,winner,loser,played,groupDone,roundName,srcLabel,toMin,hhmm,shuffle};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.Torneo=api;
})(typeof window!=='undefined'?window:globalThis);
