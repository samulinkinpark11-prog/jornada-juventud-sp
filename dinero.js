/* Cuentas y reparto. Mismo cálculo que en la app del coro. */
(function(root){
const toMin = hm => { const [h,m] = String(hm).split(':').map(Number); return h*60+m; };
const rel = (hm,s) => { let d=toMin(hm)-toMin(s); if(d<-720) d+=1440; if(d>720) d-=1440; return d; };
const durOf = (s,e) => { let d=toMin(e)-toMin(s); if(d<=0) d+=1440; return d; };
const gastoTotal = g => Math.round((g.price_cents||0)*(Number(g.qty)||0));
function cuentas(D){
  const sum=(a,f)=>(a||[]).reduce((t,x)=>t+(f(x)||0),0);
  const c={ ventas:sum(D.tickets,t=>t.voided?0:t.total_cents), equipos:sum(D.team_admin,t=>t.paid?t.paid_cents:0), otros:sum(D.ingresos,i=>i.amount_cents),
    gastos:sum(D.gastos,g=>g.bought?gastoTotal(g):0), previstos:sum(D.gastos,g=>g.bought?0:gastoTotal(g)),
    donaciones:sum(D.cartera,x=>x.kind==='donacion'?x.amount_cents:0), prestamos:sum(D.cartera,x=>x.kind==='prestamo'&&!x.returned?x.amount_cents:0) };
  c.ingresos=c.ventas+c.equipos+c.otros;
  c.saldo=c.donaciones+c.prestamos+c.ingresos-c.gastos;                                   // dinero que debe haber en la cartera
  c.ganancia=c.ingresos-c.gastos+(D.settings&&D.settings.donaciones_reparto?c.donaciones:0);
  return c;
}
function calc(rows, start, end, pot, st){
  const dur=durOf(start,end), tol=Number(st.tolerance)||0, step=Math.max(1,Number(st.step)||1);
  const out=rows.map(a=>{ const r={member_id:a.member_id,status:a.status,late:0,early:0,present:0,w:0};
    if(a.status==='present'){ let ar=a.arrive?rel(a.arrive,start):0; ar=Math.max(0,Math.min(dur,ar)); if(ar<=tol) ar=0;
      let lv=a.leave?rel(a.leave,start):dur; lv=Math.min(dur,lv); if(dur-lv<=tol) lv=dur; if(lv<ar) lv=ar;
      r.late=ar; r.early=dur-lv; r.present=lv-ar;
      if(r.present>0){ if(st.mode==='tramos'){ const miss=r.late+r.early, t=[...(st.tramos||[])].sort((x,y)=>x.upto-y.upto).find(t=>miss<=Number(t.upto)); r.w=(t?Number(t.pct):0)/100; } else r.w=r.present/dur; } }
    return r; });
  const sum=out.reduce((t,r)=>t+r.w,0), p=Math.max(0,pot||0);
  out.forEach(r=>{ r.cents=sum?Math.floor(p*r.w/sum/step+1e-9)*step:0; });
  const repartido=out.reduce((t,r)=>t+r.cents,0);
  return {rows:out,dur,pot:p,repartido,sobrante:p-repartido};
}
/* Billetes y monedas */
const DENOMS=[50000,20000,10000,5000,2000,1000,500,200,100,50,20,10,5,2,1];
const cashTotal=c=>DENOMS.reduce((t,d)=>t+d*(Number((c||{})[d])||0),0);
function payWith(amount, stock){
  const items=[]; DENOMS.forEach(d=>{ let n=Math.min(stock[d]||0,Math.floor(amount/d)),k=1; while(n>0){ const t=Math.min(k,n); items.push([d,t]); n-=t; k*=2; } });
  const INF=1e9, dp=new Int32Array(amount+1).fill(INF); dp[0]=0; const take=items.map(()=>new Uint8Array(amount+1));
  items.forEach(([d,k],i)=>{ const v=d*k; for(let x=amount;x>=v;x--){ const c=dp[x-v]+k; if(c<dp[x]){ dp[x]=c; take[i][x]=1; } } });
  let best=amount; while(best>0&&dp[best]>=INF) best--; const got={}; let x=best;
  for(let i=items.length-1;i>=0&&x>0;i--) if(take[i][x]){ const [d,k]=items[i]; got[d]=(got[d]||0)+k; x-=d*k; }
  return {got,paid:best};
}
function planCash(people, cash){   // people: [{name,cents}]
  const copy=()=>Object.fromEntries(Object.entries(cash||{}).map(([k,v])=>[k,Number(v)]));
  const run=order=>{ const stock=copy(), out=order.map(p=>{ const r=payWith(p.cents,stock); Object.entries(r.got).forEach(([d,n])=>stock[d]-=n); return {...p,got:r.got,falta:p.cents-r.paid}; }); return {out,stock,falta:out.reduce((t,p)=>t+p.falta,0)}; };
  const fair=()=>{ const stock=copy(), ps=people.map(p=>({...p,got:{},rest:p.cents})), RES=200;
    DENOMS.forEach(d=>{ while((stock[d]||0)>0){ const p=ps.filter(x=>x.rest===d||x.rest>=d+RES).sort((a,b)=>b.rest-a.rest)[0]; if(!p) break; p.got[d]=(p.got[d]||0)+1; p.rest-=d; stock[d]--; } });
    [...ps].sort((a,b)=>b.rest-a.rest).forEach(p=>{ if(!p.rest) return; const r=payWith(p.rest,stock); Object.entries(r.got).forEach(([d,n])=>{ stock[d]-=n; p.got[d]=(p.got[d]||0)+n; }); p.rest-=r.paid; });
    const out=ps.map(p=>({name:p.name,cents:p.cents,got:p.got,falta:p.rest})); return {out,stock,falta:out.reduce((t,p)=>t+p.falta,0)}; };
  const desc=[...people].sort((a,b)=>b.cents-a.cents); let best=fair();
  if(best.falta){ const a=run(desc); if(a.falta<best.falta) best=a; } if(best.falta){ const a=run([...desc].reverse()); if(a.falta<best.falta) best=a; }
  best.out.sort((a,b)=>a.name.localeCompare(b.name,'es')); return best;
}
const api={cuentas,calc,gastoTotal,DENOMS,cashTotal,payWith,planCash,rel,durOf};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.Dinero=api;
})(typeof window!=='undefined'?window:globalThis);
