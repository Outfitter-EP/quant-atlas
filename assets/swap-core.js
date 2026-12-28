/* Swap valuation maths: curves, two-leg valuation, floating leg between resets, OIS compounding, day counts,
   bootstrapping (OIS and projection), quote bumps. Namespace SW. Tested by tools/test-swap-core.js.
   A curve is an object with df(t), the discount factor to time t in years.
   Schedules in the helpers are idealised: equal periods of 1/f years, no calendars, no payment lag. */
const SW=(function(){
  /* ---- parametric continuous zero curve used by the labs ---- */
  const rr=(t,c)=>{const x=Math.max(t,0); return c.L-c.slope*Math.exp(-x/4)+c.curv*(x/3)*Math.exp(1-x/3)+(c.b||0);};
  const mk=c=>({c,df:t=>t<=0?1:Math.exp(-rr(t,c)*t),z:t=>rr(t,c)});
  // curve through nodes. mode 'zero': straight line on the continuous zero rate. mode 'logdf': straight line on ln DF (flat forwards).
  function nodes(ts,dfs,mode){
    const lz=ts.map((t,i)=>-Math.log(dfs[i])/t), ld=dfs.map(Math.log), n=ts.length;
    const df=t=>{
      if(t<=0) return 1;
      if(mode==='logdf'){
        if(t<=ts[0]) return Math.exp(ld[0]*t/ts[0]);
        if(t>=ts[n-1]) return Math.exp(ld[n-1]+(ld[n-1]-(n>1?ld[n-2]:0))/(ts[n-1]-(n>1?ts[n-2]:0))*(t-ts[n-1]));
        let j=0; while(ts[j+1]<t) j++;
        return Math.exp(ld[j]+(ld[j+1]-ld[j])*(t-ts[j])/(ts[j+1]-ts[j]));
      }
      let z; if(t<=ts[0]) z=lz[0]; else if(t>=ts[n-1]) z=lz[n-1]; else {let j=0; while(ts[j+1]<t) j++; z=lz[j]+(lz[j+1]-lz[j])*(t-ts[j])/(ts[j+1]-ts[j]);}
      return Math.exp(-z*t);
    };
    return {ts,dfs,mode,df};
  }
  const fromZeros=(ts,zs,mode)=>nodes(ts,ts.map((t,i)=>Math.exp(-zs[i]*t)),mode||'zero');
  const fwd=(P,a,b)=>(P.df(a)/P.df(b)-1)/(b-a);                     // simple forward rate between a and b
  const inst=(P,t,h)=>{h=h||1e-4; return -(Math.log(P.df(t+h))-Math.log(P.df(Math.max(t-h,0))))/(t+h-Math.max(t-h,0));};   // instantaneous forward

  /* ---- two-leg valuation ----
     o: {T years, f payments per year, K fixed rate, N notional, disc curve, proj curve, spr floating spread in bp}
     Returns rows, annuity A, PV of each leg, the par fixed rate, and receiver and payer values. */
  function value(o){
    const f=o.f||1, n=Math.round(o.T*f), tau=1/f, N=o.N===undefined?1:o.N, spr=(o.spr||0)/1e4, K=o.K, rows=[];
    let A=0, flt=0;
    for(let i=1;i<=n;i++){
      const t=i*tau, F=fwd(o.proj,t-tau,t), D=o.disc.df(t), fc=N*(F+spr)*tau;
      A+=tau*D; flt+=fc*D;
      rows.push({t,tau,F,D,P:o.proj.df(t),fc,fpv:fc*D,xc:N*K*tau,xpv:N*K*tau*D});
    }
    const fix=N*K*A;
    return {rows,A,pvFix:fix,pvFlt:flt,par:flt/(N*A),rec:fix-flt,pay:flt-fix};
  }
  const parRate=(T,f,disc,proj,spr)=>value({T,f,K:0,N:1,disc,proj:proj||disc,spr}).par;
  // forward starting swap rate from a to b, annual or f times a year, single curve
  function fwdSwap(a,b,f,disc,proj){
    f=f||1; proj=proj||disc; let A=0, s=0;
    for(let t=a+1/f;t<=b+1e-9;t+=1/f){A+=disc.df(t)/f; s+=fwd(proj,t-1/f,t)*disc.df(t)/f;}
    return s/A;
  }

  /* ---- the floating leg between resets (single curve, static curve, forwards come true) ----
     In the period that began at the last reset (time a) and pays at b, the coupon was fixed at L at time a.
     Value at time t of that coupon plus notional, per 1 of notional: (1 + L tau) DF(b) / DF(t). Clean = dirty minus accrued. */
  function floaterAt(t,f,curve,shock){
    const tau=1/f, a=Math.floor(t*f+1e-12)/f, b=a+tau, L=fwd(curve,a,b)+(shock||0)/1e4;
    const dirty=(1+L*tau)*curve.df(b)/curve.df(t);
    return {a,b,L,dirty,accrued:L*(t-a),clean:dirty-L*(t-a)};
  }

  /* ---- overnight compounding ---- */
  function compound(rates,days,D,T){
    let g=1; rates.forEach((r,i)=>{g*=1+r*days[i]/D;});
    const tot=days.reduce((a,b)=>a+b,0);
    return {growth:g,rate:(g-1)*D/(T||tot),simple:rates.reduce((s,r,i)=>s+r*days[i],0)/tot};
  }

  /* ---- day counts. Dates are [year, month, day] ---- */
  const utc=d=>Date.UTC(d[0],d[1]-1,d[2]);
  const dayDiff=(a,b)=>Math.round((utc(b)-utc(a))/864e5);
  function yearFrac(a,b,dc){
    if(dc==='act360') return dayDiff(a,b)/360;
    if(dc==='act365') return dayDiff(a,b)/365;
    let d1=a[2], d2=b[2];                                              // 30/360 US ("30U")
    if(d1===31) d1=30;
    if(d2===31&&d1>=30) d2=30;
    return (360*(b[0]-a[0])+30*(b[1]-a[1])+(d2-d1))/360;
  }

  /* ---- bootstrapping with annual periods ---- */
  // linear interpolation of pillar quotes to every year, flat beyond the ends
  function interpQ(piv,q,N){
    const out=[];
    for(let n=1;n<=N;n++){
      if(n<=piv[0]) out.push(q[0]); else if(n>=piv[piv.length-1]) out.push(q[q.length-1]);
      else {let j=0; while(piv[j+1]<n) j++; out.push(q[j]+(q[j+1]-q[j])*(n-piv[j])/(piv[j+1]-piv[j]));}
    }
    return out;
  }
  // OIS par rates (annual, single curve) to discount factors DF(1..N)
  function bootOIS(S){const D=[]; let s=0; for(let i=0;i<S.length;i++){const d=(1-S[i]*s)/(1+S[i]); D.push(d); s+=d;} return D;}
  // annual IRS par rates to projection discount factors P(1..N), given the OIS discount factors
  function bootProj(S,D){
    const P=[1]; let known=0, A=0;
    for(let n=1;n<=S.length;n++){
      const d=D[n-1]; A+=d;
      const Pn=P[n-1]*d/(S[n-1]*A-known+d);
      known+=(P[n-1]/Pn-1)*d; P.push(Pn);
    }
    return P.slice(1);
  }
  // par quotes implied by a pair of curves
  function quotesFrom(ois,proj,N){
    const o=[], s=[]; let A=0, fl=0;
    for(let n=1;n<=N;n++){
      const d=ois.df(n); A+=d; fl+=fwd(proj,n-1,n)*d;
      o.push((1-d)/A); s.push(fl/A);
    }
    return {ois:o,irs:s};
  }
  // curves from pillar quotes. q: {piv, ois:[], irs:[], N, mode}
  function build(q){
    const N=q.N||30, ts=[]; for(let n=1;n<=N;n++) ts.push(n);
    const So=interpQ(q.piv,q.ois,N), Si=interpQ(q.piv,q.irs,N), Do=bootOIS(So), Pp=bootProj(Si,Do);
    const ois=nodes(ts,Do,q.mode||'zero'), proj=nodes(ts,Pp,q.mode||'zero');
    return {ois,proj,So,Si};
  }
  // value of a swap from quotes. sw: {T, K (default: par), N, type:'ois'|'irs', f:1}
  function priceQ(q,sw){
    const c=build(q), proj=sw.type==='ois'?c.ois:c.proj, K=sw.K===undefined?parRate(sw.T,1,c.ois,proj):sw.K;
    return Object.assign(value({T:sw.T,f:1,K,N:sw.N===undefined?1:sw.N,disc:c.ois,proj}),{K,curves:c});
  }
  // change in receiver value for +1 bp in each quote. Returns {ois:[], irs:[]} per pillar. The fixed rate stays at its base value.
  function kr01(q,sw){
    const base=priceQ(q,sw), K=base.K, bp=1e-4, out={ois:[],irs:[],base:base.rec,K};
    const run=(key,j)=>{const q2=Object.assign({},q); q2[key]=q[key].slice(); q2[key][j]+=bp; return priceQ(q2,Object.assign({},sw,{K})).rec-base.rec;};
    q.piv.forEach((_,j)=>{out.ois.push(run('ois',j)); out.irs.push(sw.type==='ois'?0:run('irs',j));});
    return out;
  }
  return {rr,mk,nodes,fromZeros,fwd,inst,value,parRate,fwdSwap,floaterAt,compound,dayDiff,yearFrac,interpQ,bootOIS,bootProj,quotesFrom,build,priceQ,kr01};
})();
if(typeof module!=='undefined'&&module.exports){module.exports=SW;}
