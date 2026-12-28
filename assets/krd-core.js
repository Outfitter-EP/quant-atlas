/* Key rate duration maths: curve, tent shifts, bump-and-reprice, instruments, par-curve re-bootstrap, scenarios, hedging.
   Pure functions in one namespace, KR. Tested by tools/test-krd-core.js.
   An instrument is a list of cash flows {t, cf}. A market m holds the base zero curve and the method choices:
     cv     zero curve: long-end level L, slope (long minus short), curv (hump near 3 years), all decimals
     zf     optional function t -> zero rate that replaces cv (annual compounding)
     comp   'annual' or 'cont': the basis in which the zero rates are bumped
     interp 'tent' (linear on the zero rate) or 'logdf' (linear on the log discount factor) between key rates
     mode   'zero' bumps zero rates, 'par' bumps annual par yields and re-bootstraps the curve
     keys   key tenors in years
     dy     bump size as a decimal (0.0001 = 1 bp)
     diff   'central', 'up' or 'down' differences
   Prices are per 100 face unless a notional is built into the cash flows. */
const KR=(function(){
  const zr=(t,cv)=>{const x=Math.max(t,0); return cv.L-cv.slope*Math.exp(-x/4)+cv.curv*(x/3)*Math.exp(1-x/3);};
  function mk(o){
    return Object.assign({cv:{L:0.05,slope:0,curv:0},zf:null,comp:'annual',interp:'tent',mode:'zero',keys:[1,2,3,5,7,10,15,20,30],dy:0.0001,diff:'central'},o||{});
  }
  const zrate=(t,m)=>m.zf?m.zf(Math.max(t,0)):zr(t,m.cv);

  /* ---- key rate shift functions (tents) ---- */
  // weight of key k at maturity t. Flat at 1 before the first key and after the last key, so all tents add to 1 everywhere.
  function weight(keys,k,t){
    const n=keys.length, tk=keys[k];
    if(k===0&&t<=tk) return 1;
    if(k===n-1&&t>=tk) return 1;
    if(k>0&&t>=keys[k-1]&&t<=tk) return (t-keys[k-1])/(tk-keys[k-1]);
    if(k<n-1&&t>=tk&&t<=keys[k+1]) return (keys[k+1]-t)/(keys[k+1]-tk);
    return 0;
  }
  // the shift (in the bumped basis) that bumping key k by dy puts on maturity t. k=null means a parallel shift.
  function shift(m,k,dy,t){
    if(k===null||k===undefined) return dy;
    const w=m.wf?m.wf(m.keys,k,t):weight(m.keys,k,t);   // m.wf lets a test plug in a deliberately wrong tent
    if(m.mode==='zero'&&m.interp==='logdf'&&w>0&&t>m.keys[0]&&t<m.keys[m.keys.length-1]) return dy*w*m.keys[k]/t;
    return dy*w;
  }

  /* ---- discount factors ---- */
  function parGrid(m,N){
    const c=[]; let s=0;
    for(let n=1;n<=N;n++){const d=Math.pow(1+zrate(n,m),-n); s+=d; c.push((1-d)/s);}
    return c;
  }
  function bootstrap(c){
    const D=[]; let s=0;
    for(let i=0;i<c.length;i++){const d=(1-c[i]*s)/(1+c[i]); D.push(d); s+=d;}
    return D;
  }
  // returns df(t) for the base curve (spec null) or with a bump spec {k, dy}
  function mkDF(m,maxT,spec){
    const k=spec?spec.k:null, dy=spec?spec.dy:0;
    if(m.mode==='par'){
      const N=Math.max(30,Math.ceil(maxT)+1), c=parGrid(m,N).map((v,i)=>spec?v+((k===null||k===undefined)?dy:dy*weight(m.keys,k,i+1)):v), D=bootstrap(c);
      return t=>{
        if(t<=0) return 1;
        const n0=Math.floor(t), d0=n0===0?1:D[n0-1];
        if(Math.abs(t-n0)<1e-12) return d0;
        const d1=D[n0]; return Math.exp(Math.log(d0)+(t-n0)*(Math.log(d1)-Math.log(d0)));
      };
    }
    return t=>{
      if(t<=0) return 1;
      const b=spec?shift(m,k,dy,t):0, z=zrate(t,m);
      return m.comp==='annual'?Math.pow(1+z+b,-t):Math.exp(-(Math.log(1+z)+b)*t);
    };
  }
  const maxTime=cfs=>cfs.reduce((a,x)=>Math.max(a,x.t),0);
  function price(cfs,m,spec){const df=mkDF(m,maxTime(cfs),spec); return cfs.reduce((s,x)=>s+x.cf*df(x.t),0);}

  /* ---- key rate duration ---- */
  // KR01 (currency per 1 bp) from bumped prices. P0 is the base price.
  function kr01From(P0,Pup,Pdn,m){
    const dy=m.dy;
    if(m.diff==='up') return (P0-Pup)/dy*1e-4;
    if(m.diff==='down') return (Pdn-P0)/dy*1e-4;
    return (Pdn-Pup)/(2*dy)*1e-4;
  }
  function krd(cfs,m){
    const P0=price(cfs,m,null), dy=m.dy;
    const one=k=>{const up=price(cfs,m,{k,dy}), dn=price(cfs,m,{k,dy:-dy}); return kr01From(P0,up,dn,m);};
    const kr01=m.keys.map((_,k)=>one(k)), par=one(null), sum=kr01.reduce((a,b)=>a+b,0);
    const toD=x=>P0?x*1e4/P0:0;
    return {P0,keys:m.keys,kr01,krd:kr01.map(toD),dv01:par,effDur:toD(par),sumKr01:sum,sumKrd:toD(sum),gap:toD(sum)-toD(par)};
  }
  // step-by-step table (zero mode, tent interpolation): per cash flow, its share of duration and how the tents split it
  function rows(cfs,m){
    const P0=price(cfs,m,null), df=mkDF(m,maxTime(cfs),null);
    return cfs.map(x=>{
      const z=zrate(x.t,m), D=df(x.t), pv=x.cf*D, dd=m.comp==='annual'?x.t/(1+z):x.t, contrib=P0?dd*pv/P0:0;
      return {t:x.t,cf:x.cf,z,df:D,pv,contrib,w:m.keys.map((_,k)=>weight(m.keys,k,x.t))};
    });
  }
  // KRD per key rebuilt from the table: sum over cash flows of tent weight times duration contribution
  function krdFromRows(rs,keys){return keys.map((_,k)=>rs.reduce((s,r)=>s+r.w[k]*r.contrib,0));}

  /* ---- instruments (cash flows) ---- */
  const zero=(T,face)=>[{t:T,cf:face===undefined?100:face}];
  function bond(T,c,f,face){
    face=face===undefined?100:face; f=f||1; const n=Math.round(T*f), out=[];
    for(let i=1;i<=n;i++) out.push({t:i/f,cf:face*c/f+(i===n?face:0)});
    return out;
  }
  // receiver swap: fixed leg minus floating leg, both paying f times a year. If the next coupon is already fixed (justFixed)
  // the floating leg is one known payment at the first date, otherwise it is worth N today. Single curve.
  function swap(T,c,N,justFixed,m,f){
    f=f||1; const out=bond(T,c,f,N);
    if(justFixed){const d=mkDF(m,1,null)(1/f); out.push({t:1/f,cf:-N/d});} else out.push({t:0,cf:-N});   // known first floating payment = N x (1 + period rate), worth N at the previous reset
    return out;
  }
  // floating rate note whose next payment is in tau years (its rate for this period was set at the last reset at today's 1y rate)
  function frn(tau,m,face){face=face===undefined?100:face; return [{t:tau,cf:face*(1+zrate(1,m))}];}
  const scale=(cfs,a)=>cfs.map(x=>({t:x.t,cf:x.cf*a}));
  const combine=(...lists)=>[].concat(...lists);
  // coupon that makes a bond of maturity T paying f times a year worth par on the base curve
  function parRate(T,m,f){
    f=f||1; let s=0; const df=mkDF(m,T,null), n=Math.round(T*f);
    for(let i=1;i<=n;i++) s+=df(i/f)/f;
    return (1-df(T))/s;
  }

  /* ---- scenarios ---- */
  // price after moving every key rate by dys[k] (decimals). Tents interpolate the move across maturities.
  function scenarioPrice(cfs,m,dys){
    const df0=mkDF(m,maxTime(cfs),null);
    if(m.mode==='par'){
      const N=Math.max(30,Math.ceil(maxTime(cfs))+1), c=parGrid(m,N).map((v,i)=>v+dys.reduce((s,d,k)=>s+d*weight(m.keys,k,i+1),0)), D=bootstrap(c);
      return cfs.reduce((s,x)=>{const t=x.t; if(t<=0) return s+x.cf; const n0=Math.floor(t), d0=n0===0?1:D[n0-1]; if(Math.abs(t-n0)<1e-12) return s+x.cf*d0; const d1=D[n0]; return s+x.cf*Math.exp(Math.log(d0)+(t-n0)*(Math.log(d1)-Math.log(d0)));},0);
    }
    return cfs.reduce((s,x)=>{
      if(x.t<=0) return s+x.cf;
      const b=dys.reduce((a,d,k)=>a+shift(m,k,d,x.t),0), z=zrate(x.t,m);
      return s+x.cf*(m.comp==='annual'?Math.pow(1+z+b,-x.t):Math.exp(-(Math.log(1+z)+b)*x.t));
    },0);
  }

  /* ---- hedging: choose hedge amounts so the KR01 profile of position plus hedges is as close to zero as possible ---- */
  function solve(A,b){
    const n=b.length, M=A.map((r,i)=>r.concat([b[i]]));
    for(let i=0;i<n;i++){
      let p=i; for(let r=i+1;r<n;r++) if(Math.abs(M[r][i])>Math.abs(M[p][i])) p=r;
      [M[i],M[p]]=[M[p],M[i]];
      if(Math.abs(M[i][i])<1e-14) continue;
      for(let r=0;r<n;r++){ if(r===i) continue; const f=M[r][i]/M[i][i]; for(let c=i;c<=n;c++) M[r][c]-=f*M[i][c]; }
    }
    return M.map((r,i)=>Math.abs(r[i])<1e-14?0:r[n]/r[i]);
  }
  // pos: KR01 vector of the position. H: list of KR01 vectors, one per hedge instrument (per unit of that instrument).
  function hedge(pos,H){
    const K=pos.length, J=H.length;
    const AtA=Array.from({length:J},(_,a)=>Array.from({length:J},(_,b)=>{let s=0; for(let k=0;k<K;k++) s+=H[a][k]*H[b][k]; return s;}));
    const Atb=H.map(h=>{let s=0; for(let k=0;k<K;k++) s-=h[k]*pos[k]; return s;});
    const x=solve(AtA,Atb);
    const resid=pos.map((p,k)=>p+x.reduce((s,xj,j)=>s+xj*H[j][k],0));
    return {x,resid};
  }

  return {zr,zrate,mk,weight,shift,parGrid,bootstrap,mkDF,price,krd,rows,krdFromRows,zero,bond,swap,frn,scale,combine,parRate,scenarioPrice,solve,hedge};
})();
if(typeof module!=='undefined'&&module.exports){module.exports=KR;}
