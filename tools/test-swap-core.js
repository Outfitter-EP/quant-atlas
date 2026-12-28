// Numerical tests for assets/swap-core.js. Run: node tools/test-swap-core.js
const SW=require('../assets/swap-core.js');
let failed=0;
const ok=(n,c,i)=>{if(!c)failed++; console.log((c?'PASS ':'FAIL ')+n+(i!==undefined?'  '+i:''));};
const near=(a,b,t)=>Math.abs(a-b)<=t;
const f=(x,d)=>(+x).toFixed(d===undefined?6:d);
const fz=(ts,zs)=>SW.fromZeros(ts,zs,'zero');

// Case 1: flat 4% annual, 5Y, receiver at 5%
{
  const c=SW.mk({L:Math.log(1.04),slope:0,curv:0}), v=SW.value({T:5,f:1,K:0.05,N:1e8,disc:c,proj:c});
}
{
  const c=SW.mk({L:Math.log(1.04),slope:0,curv:0}), v=SW.value({T:5,f:1,K:0.05,N:1e8,disc:c,proj:c});
  ok('Case 1: annuity 4.4518223, DF(5) 0.8219271',near(v.A,4.4518223,1e-6)&&near(c.df(5),0.8219271,1e-7),f(v.A)+' / '+f(c.df(5),7));
  ok('Case 1: par rate 4.0000% exactly',near(v.par,0.04,1e-12),f(v.par,10));
  ok('Case 1: receiver at 5% = 4,451,822.33, payer the negative',near(v.rec,4451822.33,0.05)&&near(v.pay,-v.rec,1e-6),f(v.rec,2));
  const up=SW.mk({L:Math.log(1.04+1e-4),slope:0,curv:0}), vu=SW.value({T:5,f:1,K:0.04,N:1e8,disc:up,proj:up}), v0=SW.value({T:5,f:1,K:0.04,N:1e8,disc:c,proj:c});
  ok('Case 1: DV01 of the par receiver about 44,506 (first order N x A x 1bp = 44,518; the annuity itself falls when rates rise)',near(v0.rec-vu.rec,44506,12)&&vu.rec<0,f(v0.rec-vu.rec,1));
  ok('single curve: floating leg = N(1 - DF(T))',near(v.pvFlt,1e8*(1-c.df(5)),1e-4));
}

// Case 2: upward sloping single curve
{
  const c=fz([1,2,3],[0.03,0.035,0.04]), v=SW.value({T:3,f:1,K:0.035,N:1e7,disc:c,proj:c});
  ok('Case 2: DFs 0.97044553 / 0.93239382 / 0.88692044',near(c.df(1),0.97044553,1e-8)&&near(c.df(2),0.93239382,1e-8)&&near(c.df(3),0.88692044,1e-8));
  ok('Case 2: forwards 3.04545% / 4.08108% / 5.12711%',near(v.rows[0].F,0.0304545,1e-7)&&near(v.rows[1].F,0.0408108,1e-7)&&near(v.rows[2].F,0.0512711,1e-7));
  ok('Case 2: annuity 2.78975979 and floating PV per unit 0.11307956',near(v.A,2.78975979,1e-7)&&near(v.pvFlt/1e7,0.11307956,1e-7),f(v.A,8)+' / '+f(v.pvFlt/1e7,8));
  ok('Case 2: par rate 4.05338%',near(v.par,0.0405338,2e-7),f(v.par*100,5));
  ok('Case 2: payer at 3.5% worth about 154,380',near(v.pay,154380,15),f(v.pay,0));
  const w=v.rows.map(r=>r.tau*r.D/v.A);
  ok('Case 2: weights 0.34786 / 0.33422 / 0.31792',near(w[0],0.34786,1e-5)&&near(w[1],0.33422,1e-5)&&near(w[2],0.31792,1e-5));
  ok('Case 2: par rate is the weighted average of the forwards',near(v.par,w.reduce((s,x,i)=>s+x*v.rows[i].F,0),1e-12));
  ok('Case 2: 1y to 3y forward swap 4.5910%, 2y par 3.5529%',near(SW.fwdSwap(1,3,1,c)*100,4.5910,1e-3)&&near(SW.parRate(2,1,c)*100,3.5529,1e-3),f(SW.fwdSwap(1,3,1,c)*100,4)+' / '+f(SW.parRate(2,1,c)*100,4));
}

// Case 3: flat curves with a 50 bp basis
{
  const ois=fz([1,2,3],[0.03,0.03,0.03]), proj=fz([1,2,3],[0.035,0.035,0.035]), v=SW.value({T:3,f:1,K:0.04,N:1e8,disc:ois,proj}), vs=SW.value({T:3,f:1,K:0.04,N:1e8,disc:proj,proj});
  ok('Case 3: forwards 3.56197%, A_OIS 2.82614125',near(v.rows[0].F,0.0356197,1e-7)&&near(v.A,2.82614125,1e-7),f(v.A,8));
  ok('Case 3: floating PV per unit 0.1006663, not 1 - DF_OIS(3) = 0.0860688',near(v.pvFlt/1e8,0.1006663,2e-7)&&near(1-ois.df(3),0.0860688,1e-7),f(v.pvFlt/1e8,7));
  ok('Case 3: par rate 3.56197% in both set-ups',near(v.par,0.0356197,1e-7)&&near(vs.par,0.0356197,1e-7));
  ok('Case 3: receiver at 4%: 1,237,934 with OIS discounting, 1,225,749 with projection discounting',near(v.rec,1237934,5)&&near(vs.rec,1225749,5),f(v.rec,0)+' / '+f(vs.rec,0));
}

// Case 4: sloped curves, discounting moves the par rate
{
  const ois=fz([1,2,3],[0.03,0.033,0.036]), proj=fz([1,2,3],[0.033,0.036,0.039]), v=SW.value({T:3,f:1,K:0.04,N:1,disc:ois,proj}), vs=SW.value({T:3,f:1,K:0.04,N:1,disc:proj,proj}), vo=SW.value({T:3,f:1,K:0.04,N:1,disc:ois,proj:ois});
  ok('Case 4: forwards 3.35505% / 3.97705% / 4.60279%, A_OIS 2.8042050',near(v.rows[0].F,0.0335505,1e-7)&&near(v.rows[1].F,0.0397705,1e-7)&&near(v.rows[2].F,0.0460279,1e-7)&&near(v.A,2.8042050,5e-6),f(v.A,7));
  ok('Case 4: multi-curve par 3.9621%, projection-only par 3.9609%, OIS par 3.6506%',near(v.par*100,3.9621,1e-3)&&near(vs.par*100,3.9609,1e-3)&&near(vo.par*100,3.6506,1e-3),f(v.par*100,4)+' / '+f(vs.par*100,4)+' / '+f(vo.par*100,4));
  ok('Case 4: floating PV per unit 0.1111052',near(v.pvFlt,0.1111052,2e-6),f(v.pvFlt,7));
}

// Case 5: floating leg between resets, OIS compounding
{
  const c=SW.mk({L:0.04,slope:0,curv:0}), D=t=>Math.exp(-0.04*t);
  const dirty=1.05*D(0.75), fl=dirty-D(2.75);
  ok('Case 5a: floater = 1.05 x e^(-0.04 x 0.75) = 1.0189678; floating leg without notional 0.1231337 against the naive 0.1041659',near(dirty,1.0189678,1e-7)&&near(fl,0.1231337,1e-7)&&near(1-D(2.75),0.1041659,1e-7),f(dirty,7)+' / '+f(fl,7));
  const r=SW.compound([0.043,0.0432,0.0431,0.0433,0.0435],[1,1,1,1,3],360,7);
  ok('Case 5b: compounded 4.3313% against simple average 4.3300%',near(r.rate*100,4.3313,1e-3)&&near(r.simple*100,4.3300,1e-9),f(r.rate*100,4)+' / '+f(r.simple*100,4));
  const a=SW.floaterAt(0,1,c,0), b=SW.floaterAt(0.999999,1,c,0);
  ok('floater after a reset with the forward coming true: dirty value 1 at the reset, back to about 1 + accrued just before the next',near(a.dirty,1,1e-9)&&b.dirty>1.03,f(b.dirty,5));
}

// day counts
{
  const a=[2027,1,15], b=[2027,7,15];
  ok('181 days: Act/360 0.502778, Act/365F 0.495890, 30/360 0.5',near(SW.yearFrac(a,b,'act360'),181/360,1e-12)&&near(SW.yearFrac(a,b,'act365'),181/365,1e-12)&&SW.yearFrac(a,b,'30360')===0.5);
  ok('coupon on 100m at 4%: 2,011,111.11 / 1,983,561.64 / 2,000,000',near(1e8*0.04*SW.yearFrac(a,b,'act360'),2011111.11,0.01)&&near(1e8*0.04*SW.yearFrac(a,b,'act365'),1983561.64,0.01));
  ok('30/360 US treats the 31st like the 30th',SW.yearFrac([2027,1,31],[2027,3,31],'30360')===60/360);
}

// bootstrapping recovers the curves
{
  const ois=SW.mk({L:0.035,slope:0.01,curv:0.003}), proj=SW.mk({L:0.035,slope:0.01,curv:0.003,b:0.004}), N=12;
  const q=SW.quotesFrom(ois,proj,N), piv=[]; for(let n=1;n<=N;n++) piv.push(n);
  const c=SW.build({piv,ois:q.ois,irs:q.irs,N,mode:'zero'});
  let w=0; for(let n=1;n<=N;n++) w=Math.max(w,Math.abs(c.ois.df(n)-ois.df(n)),Math.abs(c.proj.df(n)-proj.df(n)));
  ok('bootstrap from annual par quotes recovers both curves at every node',w<1e-12,w);
  const v=SW.priceQ({piv,ois:q.ois,irs:q.irs,N,mode:'zero'},{T:7,type:'irs'});
  ok('a spot-starting swap at its par rate is worth zero',near(v.rec,0,1e-12)&&near(v.K,q.irs[6],1e-12),f(v.K*100,5));
  const so=SW.priceQ({piv,ois:q.ois,irs:q.irs,N,mode:'zero'},{T:7,type:'ois'});
  ok('an OIS swap uses one curve and its par rate is the OIS quote',near(so.K,q.ois[6],1e-12));
  ok('OIS swap: floating leg = 1 - DF(T)',near(so.pvFlt,1-c.ois.df(7),1e-12));
  // KR01 with quotes at every year: a par swap has all its risk at its own maturity
  const kk=SW.kr01({piv,ois:q.ois,irs:q.irs,N,mode:'zero'},{T:7,type:'irs',N:1e8});
  const big=kk.irs.reduce((a,x,j)=>Math.abs(x)>Math.abs(kk.irs[a])?j:a,0);
  ok('par IRS KR01: projection-curve bump at 7Y is the big one; every other IRS bucket is zero',big===6&&kk.irs.every((x,j)=>j===6||Math.abs(x)<1e-6),kk.irs.map(x=>f(x,0)).join(' '));
  ok('par IRS: discount-curve risk is small against projection risk',kk.ois.reduce((a,x)=>a+Math.abs(x),0)<0.05*Math.abs(kk.irs[6]),kk.ois.map(x=>f(x,0)).join(' '));
  const ko=SW.kr01({piv,ois:q.ois,irs:q.irs,N,mode:'zero'},{T:7,type:'ois',N:1e8});
  ok('par OIS swap: all risk at 7Y, about the annuity times 1 bp times notional',near(ko.ois[6],-1e8*1e-4*SW.value({T:7,f:1,K:0,N:1,disc:c.ois,proj:c.ois}).A,2000)&&ko.ois.every((x,j)=>j===6||Math.abs(x)<1e-3),ko.ois.map(x=>f(x,0)).join(' '));
}

// interpolation
{
  const ts=[1,2,3,5], dfs=ts.map(t=>Math.exp(-0.03*t)), z=SW.nodes(ts,dfs,'zero'), l=SW.nodes(ts,dfs,'logdf');
  ok('both interpolations hit the nodes',ts.every((t,i)=>near(z.df(t),dfs[i],1e-12)&&near(l.df(t),dfs[i],1e-12)));
  const d=SW.nodes([1,2,4],[0.97,0.93,0.85],'logdf'), fw=(a,b)=>Math.log(d.df(a)/d.df(b))/(b-a);
  ok('log-linear DF has flat forwards between nodes',near(fw(2.2,2.4),fw(2.8,3.4),1e-12));
}

console.log(failed?('\n'+failed+' FAILED'):'\nall tests passed');
process.exit(failed?1:0);
