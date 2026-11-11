/* Floater maths: curve, forwards, floating-rate note pricing with cap, floor and multiplier,
   effective / static / spread duration, duration decomposition, Bachelier caplets, discount margin.
   Pure functions in one namespace, FL. Tested by tools/test-floater-core.js.
   Conventions: rates are decimals, zero rates are annually compounded, notional 100, cash flows per 100.
   Projection curve (zero curve, shifted) gives the coupon sizes. Discount curve is the same curve plus a discount spread.
   The coupon of the current period is already fixed. It equals today's forward over one index tenor and does not move when the curve moves. */
const FL=(function(){
  function cnd(x){
    const a=Math.abs(x); let c;
    if(a>37) c=0;
    else {
      const e=Math.exp(-a*a/2);
      if(a<7.07106781186547){
        let b=3.52624965998911E-02*a+0.700383064443688;
        b=b*a+6.37396220353165; b=b*a+33.912866078383; b=b*a+112.079291497871;
        b=b*a+221.213596169931; b=b*a+220.206867912376;
        c=e*b;
        b=8.83883476483184E-02*a+1.75566716318264;
        b=b*a+16.064177579207; b=b*a+86.7807322029461; b=b*a+296.564248779674;
        b=b*a+637.333633378831; b=b*a+793.826512519948; b=b*a+440.413735824752;
        c=c/b;
      } else {
        let b=a+0.65; b=a+4/b; b=a+3/b; b=a+2/b; b=a+1/b;
        c=e/b/2.506628274631;
      }
    }
    return x>0?1-c:c;
  }
  function npdf(x){return Math.exp(-0.5*x*x)/2.5066282746310002;}
  const clamp=(x,fl,cp)=>Math.min(cp,Math.max(fl,x));

  /* ---- curve ---- */
  // zero rate at t: long-end level L, slope = long minus short, curv = hump near 3 years. dy is a parallel shift.
  function zeroRate(t,cv,dy){
    const tt=Math.max(t,0);
    return cv.L-cv.slope*Math.exp(-tt/4)+cv.curv*(tt/3)*Math.exp(1-tt/3)+(dy||0);
  }
  // discount factor of the bare curve (no spread)
  function df(t,cv,dy){
    const r=Math.max(zeroRate(t,cv,dy),-0.5);
    return Math.pow(1+r,-t);
  }
  // simple forward rate over [a,b], annualised, implied by the curve
  function fwd(a,b,cv,dy){return (df(a,cv,dy)/df(b,cv,dy)-1)/(b-a);}
  // Discount factors with a discount margin: each period is discounted at (forward + margin), simple rate for that period.
  // With zero margin this is the bare curve. A floater that pays forward + margin is then worth exactly 100 on a reset date.
  function discF(p,S,dy,spr){
    const out=[]; let pt=0, pd=1, pz=1;
    for(let k=0;k<S.n;k++){
      const tk=S.t[k], dz=df(tk,p.cv,dy), f=(pz/dz-1)/(tk-pt), D=pd/(1+(f+spr)*(tk-pt));
      out.push(D); pt=tk; pd=D; pz=dz;
    }
    return out;
  }

  /* ---- instrument ---- */
  function mk(o){
    return Object.assign({N:30,m:2,uf:0,cv:{L:0.04,slope:0,curv:0},sd:0.01,sc:0.01,cap:Infinity,floor:-Infinity,mult:1,tenor:null,lagDays:0,vol:0,leak:false},o||{});
  }
  function sched(p){
    const P=1/p.m, n=Math.max(1,Math.round(p.N*p.m)), u=Math.min(Math.max(p.uf,0),0.999)*P, t=[];
    for(let k=1;k<=n;k++) t.push(k*P-u);
    return {P,n,u,t};
  }
  // leak = the mistake of building the forwards from the curve that already contains the discount (credit) spread
  function baseFix(p){return fwd(0,p.tenor||1/p.m,p.cv,0)+(p.leak?p.sd:0);}
  // expected value of clamp(R, floor, cap) for R normal(mu, sg). Cap and floor are options on the coupon rate (Bachelier).
  function expCoupon(mu,sg,fl,cp){
    if(sg<1e-12) return clamp(mu,fl,cp);
    let e=mu;
    if(isFinite(cp)){const d=(mu-cp)/sg; e-=(mu-cp)*cnd(d)+sg*npdf(d);}
    if(isFinite(fl)){const d=(fl-mu)/sg; e+=(fl-mu)*cnd(d)+sg*npdf(d);}
    return e;
  }
  /* Value of the note. o: dy parallel shift of the curve, dsd shift of the discount spread, frozen = keep coupons at base-curve values
     (the mistake of shifting only the discount curve). Returns dirty price and per-period detail. */
  function price(p,o){
    o=o||{};
    const dy=o.dy||0, dsd=o.dsd||0, dyP=o.frozen?0:dy, S=sched(p), tn=p.tenor||S.P, lag=p.lagDays/365, lk=p.leak?p.sd:0, fix=baseFix(p);
    const DF=discF(p,S,dy,p.sd+dsd);
    const out={t:S.t,P:S.P,n:S.n,u:S.u,F:[],raw:[],rate:[],capped:[],floored:[],fixed:[],cpn:[],dfs:[],pv:[],dirty:0};
    let dirty=0, pvCap=0, nCap=0, nFl=0;
    for(let k=0;k<S.n;k++){
      const tk=S.t[k], sk=tk-S.P, fk=sk-lag;
      const isFixed=(k===0)||fk<=1e-9;
      const F=isFixed?fix:fwd(fk,fk+tn,p.cv,dyP)+lk;
      const raw=p.mult*F+p.sc;
      const er=(isFixed||p.vol<=0)?clamp(raw,p.floor,p.cap):expCoupon(raw,Math.abs(p.mult)*p.vol*Math.sqrt(fk),p.floor,p.cap);
      const cap=isFinite(p.cap)&&raw>=p.cap-1e-12, fl=isFinite(p.floor)&&raw<=p.floor+1e-12;
      const amt=er*S.P*100, D=DF[k], pv=(amt+(k===S.n-1?100:0))*D;
      out.F.push(F); out.raw.push(raw); out.rate.push(er); out.capped.push(cap); out.floored.push(fl); out.fixed.push(isFixed); out.cpn.push(amt); out.dfs.push(D); out.pv.push(pv);
      dirty+=pv; if(cap){pvCap+=amt*D; nCap++;} if(fl) nFl++;
    }
    out.dirty=dirty; out.accrued=out.cpn[0]*S.u/S.P; out.clean=dirty-out.accrued;
    out.nCapped=nCap; out.nFloored=nFl; out.yearsCapped=nCap*S.P; out.capShare=dirty?pvCap/dirty:0;
    return out;
  }

  /* ---- durations ---- */
  // effective duration: shift the whole curve (coupons and discounting) up and down
  function effDur(p,dyb,o){
    dyb=dyb||0.0001; o=o||{};
    const P0=price(p,o).dirty, up=price(p,Object.assign({},o,{dy:dyb})).dirty, dn=price(p,Object.assign({},o,{dy:-dyb})).dirty;
    return (dn-up)/(2*P0*dyb);
  }
  // the mistake: coupons held at today's values, only discounting moves
  function staticDur(p,dyb){return effDur(p,dyb,{frozen:true});}
  // spread duration: only the discount (credit) spread moves
  function spreadDur(p,ds){
    ds=ds||0.0001;
    const P0=price(p).dirty, up=price(p,{dsd:ds}).dirty, dn=price(p,{dsd:-ds}).dirty;
    return (dn-up)/(2*P0*ds);
  }
  // modified duration from a flat yield (compounded m times a year) on the projected cash flows, which are held fixed
  function modDur(p){
    const r=price(p), m=p.m, P0=r.dirty, cf=r.cpn.map((a,k)=>a+(k===r.n-1?100:0));
    const f=y=>cf.reduce((s,c,k)=>s+c*Math.pow(1+y/m,-m*r.t[k]),0);
    let lo=-0.5*m+0.001, hi=2;
    for(let i=0;i<200;i++){const mid=(lo+hi)/2; if(f(mid)>P0) lo=mid; else hi=mid;}
    const y=(lo+hi)/2;
    const num=cf.reduce((s,c,k)=>s+c*r.t[k]*Math.pow(1+y/m,-m*r.t[k]-1),0);
    return {y,mod:num/P0};
  }

  /* ---- decomposition: note = par floater (index + discount spread) + fixed gap stream + rest (cap, floor, multiplier) ---- */
  function plainFloater(p){return Object.assign({},p,{sc:p.sd,cap:Infinity,floor:-Infinity,mult:1,vol:0});}
  function decomp(p,dyb){
    dyb=dyb||0.0001;
    const pf=plainFloater(p), gap=p.sc-p.sd, S=sched(p);
    const gapPV=dy=>discF(p,S,dy,p.sd).reduce((s,D)=>s+D*gap*S.P*100,0);
    const V=dy=>{const tot=price(p,{dy}).dirty, a=price(pf,{dy}).dirty, g=gapPV(dy); return {tot,pf:a,gap:g,rest:tot-a-g};};
    const b=V(0), u=V(dyb), d=V(-dyb), c=k=>(d[k]-u[k])/(2*b.tot*dyb);
    return {price:b,dur:{pf:c('pf'),gap:c('gap'),rest:c('rest'),total:c('tot')},gapDur:b.gap?(d.gap-u.gap)/(2*b.gap*dyb):0};
  }

  /* ---- comparison instruments ---- */
  function discSum(p){const S=sched(p), D=discF(p,S,0,p.sd); return {s:D.reduce((a,b)=>a+b,0),Dn:D[S.n-1],S};}
  // coupon rate that makes a fixed bond with the same schedule worth 100 clean
  function parCoupon(p){const d=discSum(p); const A=100*(1-d.Dn)/(d.s-d.S.u/d.S.P); return A/(100*d.S.P);}
  function fixedPrice(p,c,dy){
    const S=sched(p), D=discF(p,S,dy||0,p.sd); let s=0;
    for(let k=0;k<S.n;k++) s+=(c*S.P*100+(k===S.n-1?100:0))*D[k];
    return s;
  }
  function fixedDur(p,c,dyb){
    dyb=dyb||0.0001;
    return (fixedPrice(p,c,-dyb)-fixedPrice(p,c,dyb))/(2*fixedPrice(p,c,0)*dyb);
  }

  /* ---- calibration: discount spread so that the clean price equals the target ---- */
  function solveDM(p,target){
    target=target===undefined?100:target;
    const f=x=>price(Object.assign({},p,{sd:x})).clean-target;
    let lo=-0.04, hi=0.5;
    if(f(lo)<0) return lo; if(f(hi)>0) return hi;
    for(let i=0;i<120;i++){const mid=(lo+hi)/2; if(f(mid)>0) lo=mid; else hi=mid;}
    return (lo+hi)/2;
  }

  /* ---- helper maths ---- */
  function annuity(y,n){return Math.abs(y)<1e-12?n:(1-Math.pow(1+y,-n))/y;}
  function parModDur(y,n){return annuity(y,n);}   // annual coupons, bond priced at par: modified duration equals the annuity factor

  /* ---- everything the labs read out ---- */
  function analysis(p,dyb){
    dyb=dyb||0.0001;
    const r=price(p), md=modDur(p);
    const eff=effDur(p,dyb), st=staticDur(p,dyb), sp=spreadDur(p);
    return {r,price:r.dirty,clean:r.clean,accrued:r.accrued,eff,static:st,mod:md.mod,yld:md.y,spread:sp,dv01:eff*r.dirty/10000,
      nCapped:r.nCapped,nFloored:r.nFloored,yearsCapped:r.yearsCapped,capShare:r.capShare,nTotal:r.n,
      toReset:Math.max(r.t[0],0)};
  }
  // remove one possible cause at a time and see how much duration disappears
  function causes(p,dyb){
    dyb=dyb||0.0001;
    const base=effDur(p,dyb), list=[];
    const add=(key,label,active,q)=>{ if(active){const d=effDur(q,dyb); list.push({key,label,without:d,drop:base-d});} };
    add('cap','Cap on the coupon',isFinite(p.cap),Object.assign({},p,{cap:Infinity}));
    add('floor','Floor on the coupon',isFinite(p.floor),Object.assign({},p,{floor:-Infinity}));
    add('gap','Coupon spread differs from the discount spread',Math.abs(p.sc-p.sd)>1e-6,Object.assign({},p,{sc:p.sd}));
    add('mult','Multiplier other than 1',Math.abs(p.mult-1)>1e-9,Object.assign({},p,{mult:1}));
    add('tenor','Index tenor longer than the payment period',p.tenor&&p.tenor>1/p.m+1e-9,Object.assign({},p,{tenor:null}));
    add('lag','Fixing lag',p.lagDays>0,Object.assign({},p,{lagDays:0}));
    add('leak','Credit spread leaking into the forwards',!!p.leak,Object.assign({},p,{leak:false}));
    return {base,list};
  }

  return {cnd,npdf,clamp,zeroRate,df,fwd,discF,mk,sched,baseFix,expCoupon,price,effDur,staticDur,spreadDur,modDur,plainFloater,decomp,parCoupon,fixedPrice,fixedDur,solveDM,annuity,parModDur,analysis,causes};
})();
if(typeof module!=='undefined'&&module.exports){module.exports=FL;}
