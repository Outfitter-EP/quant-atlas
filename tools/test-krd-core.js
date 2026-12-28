// Numerical tests for assets/krd-core.js. Run: node tools/test-krd-core.js
const KR=require('../assets/krd-core.js');
let failed=0;
const ok=(name,cond,info)=>{ if(!cond) failed++; console.log((cond?'PASS ':'FAIL ')+name+(info!==undefined?'  '+info:'')); };
const near=(a,b,tol)=>Math.abs(a-b)<=tol;
const f=(x,d)=>(+x).toFixed(d===undefined?4:d);
const arr=(a,d)=>a.map(x=>f(x,d)).join(' / ');
const KEYS=[0.25,1,2,3,5,7,10,15,20,30];
const flat=(o)=>KR.mk(Object.assign({cv:{L:0.05,slope:0,curv:0},keys:KEYS},o||{}));
const idx=t=>KEYS.indexOf(t);

// tents add to one everywhere
{
  let worst=0;
  for(const keys of [KEYS,[2,5,10,30],[1,2,3,5,7,10,15,20,30]]) for(let t=0;t<=40;t+=0.07){
    const s=keys.reduce((a,_,k)=>a+KR.weight(keys,k,t),0); worst=Math.max(worst,Math.abs(s-1));
  }
  ok('tents add up to exactly 1 at every maturity, including before the first and after the last key',worst<1e-12,worst);
  ok('weight of the 8y cash flow: 2/3 on 7Y and 1/3 on 10Y',near(KR.weight(KEYS,idx(7),8),2/3,1e-12)&&near(KR.weight(KEYS,idx(10),8),1/3,1e-12));
}

// 10Y zero coupon bond, flat 5% annual
{
  const m=flat(), z=KR.zero(10), r=KR.krd(z,m);
  ok('10Y zero: price 61.3913',near(r.P0,61.3913,1e-4),f(r.P0));
  ok('10Y zero: KRD in the 10Y bucket 9.5238',near(r.krd[idx(10)],10/1.05,1e-5),f(r.krd[idx(10)]));
  ok('10Y zero: all other buckets are zero',r.krd.every((x,k)=>k===idx(10)||Math.abs(x)<1e-9));
  ok('10Y zero: KR01 per $1mm face = 584.68',near(r.kr01[idx(10)]*1e4,584.68,0.01),f(r.kr01[idx(10)]*1e4,2));
  const z12=KR.krd(KR.zero(12),m);
  ok('12Y zero: price 55.6837, duration 11.4286',near(z12.P0,55.6837,1e-4)&&near(z12.effDur,11.4286,1e-4));
  ok('12Y zero is split 0.6 / 0.4 between 10Y and 15Y: 6.857 and 4.571',near(z12.krd[idx(10)],6.857,1e-3)&&near(z12.krd[idx(15)],4.571,1e-3),f(z12.krd[idx(10)],3)+' / '+f(z12.krd[idx(15)],3));
}

// bump size and one-sided differences, 10Y zero
{
  const base={dy:0.01};
  const c=KR.krd(KR.zero(10),flat({...base,diff:'central'})).krd[idx(10)];
  const u=KR.krd(KR.zero(10),flat({...base,diff:'up'})).krd[idx(10)], d=KR.krd(KR.zero(10),flat({...base,diff:'down'})).krd[idx(10)];
  ok('10Y zero, 100bp central: 9.5428',near(c,9.5428,5e-4),f(c));
  ok('10Y zero, 100bp one-sided up: 9.0434',near(u,9.0434,5e-4),f(u));
  ok('10Y zero, 100bp one-sided down: 10.0423',near(d,10.0423,5e-4),f(d));
}

// 10Y 5% annual bond (par)
{
  const m=flat(), b=KR.bond(10,0.05,1), r=KR.krd(b,m);
  ok('10Y 5% bond prices at par',near(r.P0,100,1e-9));
  const want={1:0.0454,2:0.0864,3:0.2018,5:0.3715,7:0.6075,10:6.4093};
  const good=Object.keys(want).every(t=>near(r.krd[idx(+t)],want[t],6e-5));
  ok('10Y 5% bond KRDs 0.0454 / 0.0864 / 0.2018 / 0.3715 / 0.6075 / 6.4093',good,arr(Object.keys(want).map(t=>r.krd[idx(+t)])));
  ok('sum of the KRDs = 7.7217',near(r.sumKrd,7.7217,1e-4),f(r.sumKrd));
  ok('sum of the KRDs equals the parallel effective duration',Math.abs(r.gap)<1e-6,r.gap);
  ok('KR01 per $1mm: 4.54 / 8.64 / 20.18 / 37.15 / 60.75 / 640.93, total 772.17',near(r.kr01[idx(10)]*1e4,640.93,0.01)&&near(r.sumKr01*1e4,772.17,0.01),f(r.sumKr01*1e4,2));
  // table: duration contribution per cash flow
  const rs=KR.rows(b,m);
  ok('table: contributions add to the effective duration 7.72173',near(rs.reduce((s,x)=>s+x.contrib,0),7.72173,1e-5),f(rs.reduce((s,x)=>s+x.contrib,0),5));
  ok('table: year 4 contributes 0.15671, year 10 contributes 6.13913',near(rs[3].contrib,0.15671,1e-5)&&near(rs[9].contrib,6.13913,1e-5));
  ok('table: year 4 is split 50/50 between 3Y and 5Y',near(rs[3].w[idx(3)],0.5,1e-12)&&near(rs[3].w[idx(5)],0.5,1e-12));
  const kd=KR.krdFromRows(rs,m.keys);
  ok('table rebuild = bump-and-reprice (every bucket within 1e-5)',kd.every((x,k)=>near(x,r.krd[k],1e-5)),arr(kd.map((x,k)=>x-r.krd[k]),9));
}

// 30Y 5% bond
{
  const m=flat(), r=KR.krd(KR.bond(30,0.05,1),m);
  const want={1:0.0454,2:0.0864,3:0.2018,5:0.3715,7:0.6075,10:1.1970,15:1.7037,20:2.6619,30:8.4974};
  ok('30Y 5% bond KRDs match the reference profile',Object.keys(want).every(t=>near(r.krd[idx(+t)],want[t],6e-5)),arr(Object.keys(want).map(t=>r.krd[idx(+t)])));
  ok('30Y sum 15.3724 = 21 x (1 - 1.05^-30) / 1.05',near(r.sumKrd,15.3724,2e-4)&&near(r.sumKrd,21*(1-Math.pow(1.05,-30))/1.05,2e-5),f(r.sumKrd));
  ok('20Y bucket is larger than the 15Y bucket because its tent is wider',r.krd[idx(20)]>r.krd[idx(15)]);
}

// other conventions for the 10Y bond
{
  const b=KR.bond(10,0.05,1), ks=[1,2,3,5,7,10].map(t=>idx(t));
  const lg=KR.krd(b,flat({interp:'logdf'}));
  ok('log-linear discount factor interpolation: 0.0454 / 0.0864 / 0.1822 / 0.3733 / 0.5833 / 6.4512',[0.0454,0.0864,0.1822,0.3733,0.5833,6.4512].every((w,i)=>near(lg.krd[ks[i]],w,6e-5)),arr(ks.map(k=>lg.krd[k])));
  ok('log-linear DF: sum still equals parallel',Math.abs(lg.gap)<1e-6&&near(lg.sumKrd,7.7217,1e-4));
  const cc=KR.krd(b,flat({comp:'cont'}));
  ok('continuous compounding: every bucket x 1.05, sum 8.1078',[0.0476,0.0907,0.2118,0.3901,0.6378,6.7297].every((w,i)=>near(cc.krd[ks[i]],w,6e-5))&&near(cc.sumKrd,8.1078,1e-4),arr(ks.map(k=>cc.krd[k]))+' sum '+f(cc.sumKrd));
  const z10=KR.krd(KR.zero(10),flat({comp:'cont'}));
  ok('10Y zero in continuous compounding: KRD exactly 10',near(z10.krd[idx(10)],10,1e-5),f(z10.krd[idx(10)]));
  const par=KR.krd(b,flat({mode:'par',keys:[1,2,3,5,7,10,15,20,30]}));
  ok('par-yield key rates, re-bootstrapped: a 10Y par bond has all its risk in the 10Y bucket (7.7217)',near(par.krd[5],7.7217,2e-3)&&par.krd.every((x,k)=>k===5||Math.abs(x)<2e-3),arr(par.krd));
  const pz=KR.krd(KR.zero(10),flat({mode:'par',keys:[1,2,3,5,7,10,15,20,30]}));
  ok('par mode: a 10Y zero has negative short-end buckets',pz.krd[0]<0&&pz.krd[1]<0&&pz.krd[2]<0&&pz.krd[5]>9.5238,arr(pz.krd,3));
  ok('par mode: the sum still equals the parallel duration',Math.abs(pz.gap)<1e-3,pz.gap);
  const one=KR.krd(b,flat({diff:'up'}));
  ok('1bp one-sided up: 7.7180 (sum), error about half the convexity x 1bp',near(one.sumKrd,7.7180,1e-3),f(one.sumKrd));
}

// bullet vs barbell
{
  const m=flat(), bullet=KR.zero(10), P=100/Math.pow(1.05,10);
  const Pb2=100/1.05**2, Pb30=100/1.05**30, w2=5/7, w30=2/7;
  const bar=KR.combine(KR.scale(KR.zero(2),w2*P/Pb2),KR.scale(KR.zero(30),w30*P/Pb30));
  const rb=KR.krd(bar,m);
  ok('barbell: value equals the bullet',near(rb.P0,P,1e-9));
  ok('barbell KRD 2Y = 1.3605 and 30Y = 8.1633, sum 9.5238',near(rb.krd[idx(2)],1.3605,2e-4)&&near(rb.krd[idx(30)],8.1633,2e-4)&&near(rb.sumKrd,9.5238,2e-4),arr([rb.krd[idx(2)],rb.krd[idx(30)],rb.sumKrd]));
  const dys=KEYS.map(()=>0); dys[idx(2)]=-0.001; dys[idx(30)]=0.001;
  const firstOrder=-(rb.krd[idx(2)]*dys[idx(2)]+rb.krd[idx(30)]*dys[idx(30)])*100;
  ok('2s30s steepener: first-order loss on the barbell about -0.680%',near(firstOrder,-0.680,0.002),f(firstOrder,3)+'%');
  const exact=(KR.scenarioPrice(bar,m,dys)/rb.P0-1)*100, exB=(KR.scenarioPrice(bullet,m,dys)/KR.price(bullet,m,null)-1)*100;
  ok('exact repricing of the steepener: bullet unchanged, barbell loses about 0.68%',Math.abs(exB)<1e-9&&near(exact,-0.68,0.03),f(exB,4)+' / '+f(exact,3));
}

// swap
{
  const m=flat(), N=1e8;
  const after=KR.krd(KR.swap(10,0.05,N,true,m),m), before=KR.krd(KR.swap(10,0.05,N,false,m),m);
  const kr=r=>r.kr01.map(x=>x);
  ok('receiver swap after the first fixing: price near zero',Math.abs(after.P0)<1e-6,f(after.P0,6));
  ok('KR01 $/bp: 1Y -9,070.30 / 2Y 863.84 / 3Y 2,017.58 / 5Y 3,715.09 / 7Y 6,074.79 / 10Y 64,092.55',near(after.kr01[idx(1)],-9070.30,0.02)&&near(after.kr01[idx(2)],863.84,0.01)&&near(after.kr01[idx(3)],2017.58,0.01)&&near(after.kr01[idx(5)],3715.09,0.01)&&near(after.kr01[idx(7)],6074.79,0.01)&&near(after.kr01[idx(10)],64092.55,0.02),arr([1,2,3,5,7,10].map(t=>after.kr01[idx(t)]),2));
  ok('swap total DV01 $67,693.54',near(after.dv01,67693.54,0.02),f(after.dv01,2));
  ok('before the fixing the swap carries the whole fixed bond: 1Y +453.51, total 77,217.35',near(before.kr01[idx(1)],453.51,0.01)&&near(before.dv01,77217.35,0.02),f(before.kr01[idx(1)],2)+' / '+f(before.dv01,2));
  ok('swap KR01s add up to the DV01',near(after.sumKr01,after.dv01,0.05));
}

// floating rate note
{
  const m=flat(), a=KR.krd(KR.frn(1,m),m), b=KR.krd(KR.frn(0.75,m),m);
  ok('FRN just reset: price 100, KRD 1Y = 0.9524, nothing else',near(a.P0,100,1e-9)&&near(a.krd[idx(1)],0.9524,1e-4)&&a.krd.every((x,k)=>k===idx(1)||Math.abs(x)<1e-9));
  ok('FRN 0.75y from next reset: price 101.227, KRD 3M 0.2381 and 1Y 0.4762',near(b.P0,101.227,1e-3)&&near(b.krd[idx(0.25)],0.2381,1e-4)&&near(b.krd[idx(1)],0.4762,1e-4),f(b.P0,3)+' / '+f(b.krd[idx(0.25)])+' / '+f(b.krd[idx(1)]));
  ok('FRN duration = tau/(1+z)',near(b.effDur,0.75/1.05,1e-6));
}

// CFA three-zero portfolio on a non-flat curve
{
  const pts=[[2,0.01],[5,0.02],[10,0.03]];
  const zf=t=>t<=2?0.01:(t>=10?0.03:(()=>{for(let i=0;i<2;i++){const [a,za]=pts[i],[b,zb]=pts[i+1]; if(t>=a&&t<=b) return za+(zb-za)*(t-a)/(b-a);}})());
  const m=KR.mk({zf,keys:[2,5,10]});
  const book=KR.combine(KR.zero(2,100),KR.zero(5,100),KR.zero(10,100));
  const p2=100/1.01**2, p5=100/1.02**5, p10=100/1.03**10;
  const r=KR.krd(book,m);
  ok('CFA example: values 98.03 / 90.57 / 74.40, total 263.0',near(p2,98.03,0.005)&&near(p5,90.57,0.005)&&near(p10,74.41,0.02)&&near(r.P0,263.0,0.05),f(r.P0,2));
  ok('CFA example: KRD 0.738 / 1.688 / 2.747, sum 5.173',near(r.krd[0],0.738,2e-3)&&near(r.krd[1],1.688,2e-3)&&near(r.krd[2],2.747,2e-3)&&near(r.sumKrd,5.173,4e-3),arr(r.krd,3)+' sum '+f(r.sumKrd,3));
}

// sum identity on random instruments, curves and key sets
{
  let seed=7; const rnd=()=>(seed=(seed*1664525+1013904223)%4294967296)/4294967296;
  let worstTent=0, worstLog=0, worstCont=0, worstPar=0, n=0;
  const keySets=[[2,5,10,30],[1,2,3,5,7,10,15,20,30],[0.25,1,2,5,10,20,30],[5,30]];
  for(let i=0;i<60;i++){
    const cv={L:0.01+rnd()*0.08,slope:(rnd()-0.5)*0.04,curv:(rnd()-0.5)*0.02}, T=1+Math.floor(rnd()*30), c=rnd()*0.08, fr=rnd()<0.5?1:2, keys=keySets[i%4];
    const cfs=KR.bond(T,c,fr);
    for(const [o,key] of [[{},'t'],[{interp:'logdf'},'l'],[{comp:'cont'},'c']]){
      const g=Math.abs(KR.krd(cfs,KR.mk({cv,keys,dy:1e-6,...o})).gap);
      if(key==='t') worstTent=Math.max(worstTent,g); else if(key==='l') worstLog=Math.max(worstLog,g); else worstCont=Math.max(worstCont,g);
    }
    const parKeys=keys.filter(k=>k>=1);
    if(parKeys.length>=2){ worstPar=Math.max(worstPar,Math.abs(KR.krd(KR.bond(T,c,1),KR.mk({cv,keys:parKeys,mode:'par',dy:1e-6})).gap)); }
    n++;
  }
  ok('sum of KRDs = parallel duration, zero-rate tents, '+n+' random bonds and curves',worstTent<1e-6,worstTent);
  ok('sum of KRDs = parallel duration, log-linear DF interpolation',worstLog<1e-6,worstLog);
  ok('sum of KRDs = parallel duration, continuous compounding',worstCont<1e-6,worstCont);
  ok('sum of KRDs = parallel duration, par-curve re-bootstrap (second-order difference only)',worstPar<1e-5,worstPar);
  // a broken tent definition (no flat ends) fails the check
  const wf=(keys,k,t)=>(t<keys[0]||t>keys[keys.length-1])?0:KR.weight(keys,k,t);
  const bad=KR.krd(KR.bond(30,0.05,1),KR.mk({keys:[2,5,10,30],wf}));
  ok('sanity: tents that drop to zero beyond the end keys break the sum check',Math.abs(bad.gap)>0.02,f(bad.gap,3));
}

// analytic table equals bump-and-reprice for random instruments
{
  const m=KR.mk({cv:{L:0.04,slope:0.02,curv:0.01},keys:[0.25,1,2,5,10,30]});
  const b=KR.bond(17,0.06,2), r=KR.krd(b,m), rs=KR.rows(b,m), kd=KR.krdFromRows(rs,m.keys);
  ok('table rebuild matches bump-and-reprice on a sloped curve, semiannual bond',kd.every((x,k)=>near(x,r.krd[k],1e-5)),arr(kd.map((x,k)=>x-r.krd[k]),8));
}

// hedging with par bonds at the key maturities
{
  const m=KR.mk({keys:[2,5,10,30]});
  const pos=KR.bond(10,0.08,1), H=[2,5,10,30].map(T=>KR.bond(T,KR.parRate(T,m),1));
  const kp=KR.krd(pos,m).kr01, kh=H.map(h=>KR.krd(h,m).kr01);
  const h=KR.hedge(kp,kh);
  ok('four hedge bonds, four keys: the hedged KR01 profile is zero in every bucket',h.resid.every(x=>Math.abs(x)<1e-9),arr(h.resid,9));
  ok('hedge amounts: short the 10Y, small other positions',h.x[2]<0);
  const two=KR.hedge(kp,[kh[1],kh[3]]);
  ok('two hedge bonds leave a residual in the other buckets',Math.abs(two.resid[2])>1e-4,arr(two.resid,5));
}

// 6 month key: a floater 0.75 years from reset splits between 6M and 1Y, and a 0.1 year one sits on 6M
{
  const m=KR.mk({keys:[0.5,1,2,3,5,7,10,15,20,30]}), a=KR.krd(KR.frn(0.75,m),m), b=KR.krd(KR.frn(0.1,m),m), bd=KR.krd(KR.bond(10,0.05,1),m);
  ok('6M key: FRN at 0.75y splits 50/50 between 6M and 1Y',near(a.krd[0],a.krd[1],1e-9)&&near(a.sumKrd,a.effDur,1e-6)&&a.krd[0]>0,f(a.krd[0])+' / '+f(a.krd[1]));
  ok('6M key: FRN at 0.1y is all on 6M',b.krd.every((x,k)=>k===0||Math.abs(x)<1e-12)&&near(b.krd[0],0.1/1.05,1e-5));
  ok('6M key leaves the 10Y 5% bond buckets unchanged (1Y 0.0454, 10Y 6.4093)',near(bd.krd[1],0.0454,6e-5)&&near(bd.krd[6],6.4093,6e-5)&&near(bd.krd[0],0,1e-12));
}

// semiannual receiver swap: the known floating payment is at 6M
{
  const m=KR.mk({keys:[0.5,1,2,3,5,7,10,15,20,30]}), r=KR.krd(KR.scale(KR.swap(10,KR.parRate(10,m,2),1,true,m,2),1e8),m), p=KR.krd(KR.scale(KR.swap(10,0.05,1,true,m,1),1e8),m);
  ok('semiannual swap: price near zero, negative 6M bar, sum of KR01 = DV01',Math.abs(r.P0)<1e-4&&r.kr01[0]<0&&near(r.sumKr01,r.dv01,0.05),f(r.P0,6)+' / '+f(r.kr01[0],1));
  ok('annual swap with the 6M key: 6M bar is zero, 1Y bar negative',Math.abs(p.kr01[0])<1e-6&&p.kr01[1]<0);
}

console.log(failed?('\n'+failed+' FAILED'):'\nall tests passed');
process.exit(failed?1:0);
