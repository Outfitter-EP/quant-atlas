// Numerical tests for assets/floater-core.js. Run: node tools/test-floater-core.js
const FL=require('../assets/floater-core.js');
let failed=0;
const ok=(name,cond,info)=>{ if(!cond) failed++; console.log((cond?'PASS ':'FAIL ')+name+(info!==undefined?'  '+info:'')); };
const near=(a,b,tol)=>Math.abs(a-b)<=tol;
const f=(x,d)=>(+x).toFixed(d===undefined?4:d);
const flat=(L)=>({L,slope:0,curv:0});

// normal distribution reference values
ok('N(0)',near(FL.cnd(0),0.5,1e-14));
ok('N(1)',near(FL.cnd(1),0.8413447460685429,1e-13));
ok('density at 0',near(FL.npdf(0),0.3989422804014327,1e-14));

// curve and forwards
{
  const cv={L:0.045,slope:0.02,curv:0.01};
  const a=1.5,b=2,fw=FL.fwd(a,b,cv,0);
  ok('forward reproduces growth factor ratio',near(FL.df(a,cv,0)/FL.df(b,cv,0),1+fw*(b-a),1e-13));
  ok('discount factor from zero rate',near(FL.df(7,cv,0),Math.pow(1+FL.zeroRate(7,cv,0),-7),1e-14));
  ok('flat 4% curve: six-month forward',near(FL.fwd(3,3.5,flat(0.04),0),(Math.pow(1.04,0.5)-1)*2,1e-12),f(FL.fwd(3,3.5,flat(0.04),0),6));
  ok('parallel shift moves every zero rate',near(FL.zeroRate(5,cv,0.01)-FL.zeroRate(5,cv,0),0.01,1e-15));
  ok('slope: short end below long end',FL.zeroRate(0,{L:0.04,slope:0.02,curv:0},0)<FL.zeroRate(30,{L:0.04,slope:0.02,curv:0},0));
}

// helper maths: annuity factor and par-bond duration (from the brief)
ok('annuity factor 6.25%, 23y = 12.03',near(FL.annuity(0.0625,23),12.032,0.002),f(FL.annuity(0.0625,23),3));
ok('annuity factor 6.25%, 20y = 11.24',near(FL.annuity(0.0625,20),11.241,0.002),f(FL.annuity(0.0625,20),3));
ok('annuity factor 6.25%, 30y = 13.40',near(FL.annuity(0.0625,30),13.404,0.002),f(FL.annuity(0.0625,30),3));
ok('annuity factor tends to 1/y for long maturity',near(FL.annuity(0.0625,400),16,1e-3),f(FL.annuity(0.0625,400),3));
ok('annuity: perpetuity minus delayed perpetuity',near(FL.annuity(0.05,10),1/0.05-Math.pow(1.05,-10)/0.05,1e-12));
{
  // fixed par bond priced from our discounting: modified duration from a flat yield equals the annuity factor (annual coupons)
  const p=FL.mk({N:23,m:1,cv:flat(0.0625),sd:0,sc:0,tenor:1});
  const c=FL.parCoupon(p), r=FL.fixedPrice(p,c,0);
  ok('flat 6.25% curve: par coupon is the curve rate',near(c,0.0625,1e-12),f(c,8));
  ok('par fixed bond is worth 100',near(r,100,1e-9));
  ok('23y par fixed 6.25%: effective duration about 12.0',near(FL.fixedDur(p,c),12.03,0.01),f(FL.fixedDur(p,c),3));
}

// plain par floater: worth 100 on a reset date and duration of about the time to the next reset
for(const cv of [flat(0.04),{L:0.05,slope:0.03,curv:0.01},{L:0.03,slope:-0.01,curv:-0.01}]) for(const m of [1,2,4]) for(const N of [1,5,30]){
  const p=FL.mk({N,m,cv,sd:0.012,sc:0.012,uf:0});
  const r=FL.price(p).dirty;
  if(!near(r,100,1e-8)){ ok('plain floater = 100',false,'m='+m+' N='+N+' got '+r); }
}
ok('plain floater is exactly 100 on a reset date (sloped curve, all frequencies, 1 to 30y)',true);
{
  const p=FL.mk({N:30,m:2,cv:flat(0.04),sd:0.01,sc:0.01});
  const D=FL.effDur(p), t1=0.5, r=FL.fwd(0,0.5,flat(0.04),0)+0.01, th=t1/(1+r*t1)*Math.pow(1.04,t1-1);   // a shift of the annual zero rate moves the 6M simple forward by (1+z)^(t-1)
  ok('plain floater duration is below the time to next reset',D<=t1,f(D)+' vs '+t1);
  ok('plain floater duration = t/(1+r t) x (1+z)^(t-1) for one period',near(D,th,2e-4),f(D)+' vs '+f(th));
  const Ds=[0,0.25,0.5,0.75,0.95].map(uf=>FL.effDur(FL.mk({N:30,m:2,cv:flat(0.04),sd:0.01,sc:0.01,uf})));
  ok('sawtooth: duration falls from about 0.5 to about 0 across the coupon period',Ds.every((d,i)=>i===0||d<Ds[i-1])&&Ds[0]>0.45&&Ds[4]<0.05,Ds.map(x=>f(x,3)).join(', '));
  const avg=Ds.slice(0,4).reduce((a,b)=>a+b,0)/4;
  ok('average over the period is about 0.25',near(avg,0.25,0.06),f(avg,3));
  const mid=FL.effDur(FL.mk({N:30,m:2,cv:flat(0.04),sd:0.01,sc:0.01,uf:0.5}));
  ok('mid-period duration is about 0.25',near(mid,0.25,0.02),f(mid,3));
  const a=FL.analysis(p);
  ok('static duration of a 30y floater looks like a bond',a.static>12,f(a.static,2));
  ok('mistake is about 30 times the right answer',a.static/a.eff>25,f(a.static/a.eff,1)+'x');
  ok('modified duration (frozen coupons) also looks like a bond',a.mod>12,f(a.mod,2));
  ok('spread duration of the floater is bond-like',a.spread>12&&near(a.spread,a.static,2),f(a.spread,2));
  // shift size
  const d1=FL.effDur(p,0.0001), d10=FL.effDur(p,0.001), d50=FL.effDur(p,0.005);
  ok('effective duration stable for 1, 10 and 50 bp shifts (plain floater)',near(d1,d10,0.01)&&near(d1,d50,0.05),f(d1,3)+', '+f(d10,3)+', '+f(d50,3));
  // DV01
  ok('DV01 = duration x price / 10000',near(a.dv01,a.eff*a.price/1e4,1e-12));
}

// sign and finite-difference check of the effective duration formula
{
  const p=FL.mk({N:10,m:2,cv:{L:0.045,slope:0.02,curv:0},sd:0.008,sc:0.012,cap:0.07});
  const P0=FL.price(p).dirty, h=1e-5;
  const d=-(FL.price(p,{dy:h}).dirty-FL.price(p,{dy:-h}).dirty)/(2*h)/P0;
  ok('effective duration = -dP/dy / P',near(d,FL.effDur(p,h),1e-9),f(d,6));
}

// decomposition: note = par floater + gap stream + rest
{
  const cases=[{sc:0.005,sd:0},{sc:0.0065,sd:0},{sc:0.02,sd:0},{sc:0.015,sd:0.01},{sc:0.005,sd:0.01},{sc:0.01,sd:0.01}];
  let allSum=true,allZero=true;
  for(const c of cases){
    const p=FL.mk({N:30,m:2,cv:{L:0.04,slope:0.01,curv:0},uf:0.3,...c}), d=FL.decomp(p), tot=FL.price(p).dirty;
    if(!near(d.price.pf+d.price.gap+d.price.rest,tot,1e-9)||!near(d.dur.pf+d.dur.gap+d.dur.rest,FL.effDur(p),1e-9)) allSum=false;
    if(Math.abs(d.price.rest)>1e-7||Math.abs(d.dur.rest)>1e-9) allZero=false;
  }
  ok('price and duration pieces add up to the total',allSum);
  ok('without cap, floor or multiplier the rest term is zero',allZero);
  const p=FL.mk({N:30,m:2,cv:{L:0.04,slope:0,curv:0},uf:0,sc:0.005,sd:0}), d=FL.decomp(p);
  ok('gap 0.5%, discount 4% flat: PV of gap about 8.7 per 100',near(d.price.gap,8.73,0.1),f(d.price.gap,2));
  ok('gap stream duration about 12 (30y annuity)',d.gapDur>11.4&&d.gapDur<12.4,f(d.gapDur,2));
  ok('gap contribution about 0.95',near(d.dur.gap,0.956,0.03),f(d.dur.gap,3));
  const mid=FL.effDur(FL.mk({N:30,m:2,cv:flat(0.04),uf:0.5,sc:0.005,sd:0}));
  ok('gap 0.5% valued mid-period: total about 1.1 to 1.2',mid>1.05&&mid<1.25,f(mid,3));
  const e65=FL.effDur(FL.mk({N:30,m:2,cv:flat(0.04),uf:0.5,sc:0.0065,sd:0}));
  ok('gap 0.65% valued mid-period: about 1.4',e65>1.3&&e65<1.5,f(e65,3));
  const e200=FL.effDur(FL.mk({N:30,m:2,cv:flat(0.04),uf:0.5,sc:0.02,sd:0}));
  ok('gap 2% valued mid-period: about 3.3',e200>3.1&&e200<3.7,f(e200,3));
  // lower discount spread, same coupon spread: bigger gap, bigger duration
  const hiSd=FL.effDur(FL.mk({N:30,m:2,cv:flat(0.04),sc:0.015,sd:0.012})), loSd=FL.effDur(FL.mk({N:30,m:2,cv:flat(0.04),sc:0.015,sd:0.006}));
  ok('lower discount spread means larger gap and larger duration',loSd>hiSd,f(loSd,3)+' > '+f(hiSd,3));
  // price above 100 when coupon spread is above discount spread
  ok('coupon spread above discount spread: price above 100',FL.price(FL.mk({sc:0.015,sd:0.01})).dirty>100);
  ok('coupon spread below discount spread: price below 100',FL.price(FL.mk({sc:0.005,sd:0.01})).dirty<100);
  // duration grows with maturity then levels off
  const dm=[2,5,10,20,30,40].map(N=>FL.effDur(FL.mk({N,m:2,cv:flat(0.04),sc:0.015,sd:0.01})));
  ok('duration with a gap grows with maturity',dm.every((x,i)=>i===0||x>dm[i-1]),dm.map(x=>f(x,2)).join(', '));
}

// calibration
{
  const p=FL.mk({N:30,m:2,cv:{L:0.04,slope:0.01,curv:0},sc:0.013,sd:0.002});
  const dm=FL.solveDM(p,100);
  ok('plain coupon spread is its own discount margin at a reset date',near(dm,0.013,1e-9),f(dm*1e4,4)+' bp');
  const q=FL.mk({...p,sd:dm});
  ok('calibrated clean price is 100',near(FL.price(q).clean,100,1e-8));
  const p2=FL.mk({...p,uf:0.4}), dm2=FL.solveDM(p2,100);
  ok('calibration mid-period: within 3 bp of the coupon spread',Math.abs(dm2-0.013)<0.0003,f(dm2*1e4,2)+' bp');
  // calibrate then re-value with that fixed spread after a shift
  const sh=FL.price(q,{dy:0.01}).dirty;
  ok('after a +100bp shift a plain floater stays near 100',Math.abs(FL.price(FL.mk({...q,sc:dm}),{dy:0.01}).dirty-100)<1.0,f(FL.price(FL.mk({...q,sc:dm}),{dy:0.01}).dirty,3));
}

// cap
{
  const cv={L:0.053,slope:0.03,curv:0};
  const base={N:30,m:2,cv,sc:0.01,cap:0.0625};
  const dm=FL.solveDM(FL.mk(base),100), p=FL.mk({...base,sd:dm}), a=FL.analysis(p);
  ok('preset: about 23 of 30 years capped',a.yearsCapped>22&&a.yearsCapped<25,f(a.yearsCapped,1)+' years, '+a.nCapped+' of '+a.nTotal+' coupons');
  ok('capped note: duration like a long bond (9 to 12)',a.eff>9&&a.eff<12,f(a.eff,2));
  const nc=FL.analysis(FL.mk({...base,sd:base.sc,cap:Infinity}));
  ok('ignoring the cap: price 100 and duration under 0.6',near(nc.price,100,1e-8)&&nc.eff<0.6,f(nc.price,3)+', '+f(nc.eff,3));
  ok('ignoring the cap hides more than 15x of the rate risk',a.eff/nc.eff>15,f(a.eff/nc.eff,1)+'x');
  ok('cap lowers the calibrated discount margin below the coupon spread',dm<base.sc,f(dm*1e4,1)+' bp');
  // capped coupons do not move when rates move
  const up=FL.price(p,{dy:0.01}), bs=FL.price(p), dn=FL.price(p,{dy:-0.01});
  let same=true, moved=true;
  for(let k=0;k<bs.n;k++){ if(bs.capped[k]&&up.capped[k]&&(Math.abs(up.rate[k]-bs.rate[k])>1e-12)) same=false; if(!bs.capped[k]&&!bs.fixed[k]&&!(up.rate[k]>bs.rate[k]&&dn.rate[k]<bs.rate[k])) moved=false; }
  ok('capped coupons stay at the cap in the shifted scenarios',same);
  ok('uncapped projected coupons move up with rates and down when rates fall',moved);
  // negative convexity: concave price against shift
  const cx=FL.price(p,{dy:0.01}).dirty+FL.price(p,{dy:-0.01}).dirty-2*FL.price(p).dirty;
  ok('capped floater has negative convexity (price is concave in rates)',cx<0,f(cx,3));
  const fp=FL.mk({...p,cap:Infinity,sc:dm}), fx=FL.price(fp,{dy:0.01}).dirty+FL.price(fp,{dy:-0.01}).dirty-2*FL.price(fp).dirty;
  ok('the same note without a cap is nearly flat in rates',Math.abs(fx)<0.5,f(fx,3));
  // all coupons capped: it is a fixed bond with the cap as coupon
  const all=FL.mk({N:10,m:2,cv,sc:0.01,sd:0.012,cap:0.0}); // cap far below every coupon
  const fixed=FL.fixedPrice(all,0,0), fixedD=FL.fixedDur(all,0);
  ok('all coupons capped: price equals the fixed bond with the cap coupon',near(FL.price(all).dirty,fixed,1e-8),f(FL.price(all).dirty,4)+' vs '+f(fixed,4));
  ok('all coupons capped: duration equals the fixed bond duration',near(FL.effDur(all),fixedD,1e-6),f(FL.effDur(all),4)+' vs '+f(fixedD,4));
  // share of capped coupons falls as the cap rises
  const sh=[0.04,0.05,0.06,0.07,0.08,0.1].map(c=>FL.price(FL.mk({...base,sd:dm,cap:c})).nCapped);
  ok('number of capped coupons falls as the cap rises',sh.every((x,i)=>i===0||x<=sh[i-1]),sh.join(', '));
  // duration vs share capped rises
  const dd=[0.1,0.08,0.07,0.0625,0.055,0.05].map(c=>FL.effDur(FL.mk({...base,sd:dm,cap:c})));
  ok('duration rises as more coupons are capped',dd.every((x,i)=>i===0||x>=dd[i-1]-1e-9),dd.map(x=>f(x,2)).join(', '));
}

// floor works the other way
{
  const p=FL.mk({N:10,m:2,cv:flat(0.01),sc:0.005,sd:0.005,floor:0.04});
  const r=FL.price(p);
  ok('floor in the money: all coupons floored',r.nFloored===r.n);
  const fixed=FL.mk({...p,floor:0.04,cap:0.04});
  ok('floor in the money: duration is bond-like',FL.effDur(p)>4,f(FL.effDur(p),2));
}

// Bachelier cap and floor on the coupon
{
  // numerical check of E[clamp(R)] for R ~ N(mu, sg)
  function num(mu,sg,fl,cp){
    let s=0, h=sg/400; for(let x=mu-8*sg;x<=mu+8*sg;x+=h) s+=Math.min(cp,Math.max(fl,x))*FL.npdf((x-mu)/sg)/sg*h; return s;
  }
  for(const [mu,sg,fl,cp] of [[0.06,0.01,-Infinity,0.0625],[0.05,0.015,0.03,0.07],[0.02,0.01,0.03,Infinity],[0.065,0.004,0.03,0.0625]]){
    ok('E[clamp] closed form vs integration mu='+mu+' sg='+sg+' floor='+fl+' cap='+cp,near(FL.expCoupon(mu,sg,fl,cp),num(mu,sg,Math.max(fl,-1),Math.min(cp,1)),2e-6),f(FL.expCoupon(mu,sg,fl,cp),6)+' vs '+f(num(mu,sg,Math.max(fl,-1),Math.min(cp,1)),6));
  }
  ok('cap and floor at the same level: coupon is that level',near(FL.expCoupon(0.05,0.01,0.04,0.04),0.04,1e-12));
  ok('zero volatility is the deterministic clamp',FL.expCoupon(0.07,0,0.01,0.0625)===0.0625);
  const base={N:30,m:2,cv:{L:0.053,slope:0.03,curv:0},sc:0.01,sd:0.0085,cap:0.0625};
  const det=FL.price(FL.mk(base)).dirty, v0=FL.price(FL.mk({...base,vol:1e-9})).dirty, vh=FL.price(FL.mk({...base,vol:0.008})).dirty;
  ok('option model with vol near zero matches the deterministic price',near(det,v0,1e-4),f(det,4)+' vs '+f(v0,4));
  ok('with a cap, volatility lowers the value (the holder is short the cap)',vh<det,f(vh,3)+' < '+f(det,3));
  const dDet=FL.effDur(FL.mk(base)), dOpt=FL.effDur(FL.mk({...base,vol:0.008}));
  ok('option duration is lower than the deterministic one (smooth cap delta)',dOpt<dDet,f(dOpt,2)+' < '+f(dDet,2));
  const volUp=[0.001,0.004,0.008,0.012].map(v=>FL.price(FL.mk({...base,vol:v})).dirty);
  ok('price falls as volatility rises',volUp.every((x,i)=>i===0||x<volUp[i-1]),volUp.map(x=>f(x,2)).join(', '));
}

// multiplier, index tenor, fixing lag, leak
{
  const base={N:20,m:2,cv:{L:0.04,slope:0.01,curv:0},sc:0.0,sd:0.0};
  const d1=FL.effDur(FL.mk({...base,mult:1})), d2=FL.effDur(FL.mk({...base,mult:2,sc:-0.04})), dn=FL.effDur(FL.mk({...base,mult:-1,sc:0.08}));
  ok('plain floater: short duration',d1<0.6,f(d1,3));
  ok('leveraged floater (2 x index): negative duration',d2<0,f(d2,2));
  ok('inverse floater (-1 x index): large positive duration',dn>10,f(dn,2));
  // with a fixing lag the next coupon is already known during the last days before a reset, so the duration stays high longer
  const lag0=FL.effDur(FL.mk({...base,uf:0.9})), lag90=FL.effDur(FL.mk({...base,uf:0.9,lagDays:90}));
  ok('a fixing lag keeps duration up just before a reset',lag0<0.1&&lag90>0.3,f(lag0,3)+' -> '+f(lag90,3));
  const lagAvg=l=>[0,0.2,0.4,0.6,0.8].reduce((s,uf)=>s+FL.effDur(FL.mk({...base,uf,lagDays:l})),0)/5;
  ok('a fixing lag raises the average duration over the period',lagAvg(90)>lagAvg(0)+0.1,f(lagAvg(0),3)+' -> '+f(lagAvg(90),3));
  const t6=FL.price(FL.mk({...base,sc:0.01,sd:0.01})).dirty, t12=FL.price(FL.mk({...base,sc:0.01,sd:0.01,tenor:1})).dirty;
  ok('index tenor longer than the payment period breaks par on a sloped curve',Math.abs(t12-t6)>0.05,f(t6,3)+' vs '+f(t12,3));
  const noLeak=FL.price(FL.mk({N:20,sc:0.01,sd:0.01})), leak=FL.price(FL.mk({N:20,sc:0.01,sd:0.01,leak:true}));
  ok('credit spread leaking into forwards pushes the price above 100',leak.dirty>noLeak.dirty+5,f(noLeak.dirty,2)+' -> '+f(leak.dirty,2));
  ok('leak: duration rises',FL.effDur(FL.mk({N:20,sc:0.01,sd:0.01,leak:true}))>FL.effDur(FL.mk({N:20,sc:0.01,sd:0.01}))+0.3);
}

// spread duration by finite difference and cause ranking
{
  const p=FL.mk({N:15,m:2,cv:{L:0.04,slope:0.01,curv:0},sc:0.012,sd:0.01});
  const P0=FL.price(p).dirty, h=1e-5, d=-(FL.price(p,{dsd:h}).dirty-FL.price(p,{dsd:-h}).dirty)/(2*h)/P0;
  ok('spread duration = -dP/ds / P',near(d,FL.spreadDur(p,h),1e-9),f(d,5));
  const q=FL.mk({N:30,m:2,cv:{L:0.053,slope:0.03,curv:0},sc:0.015,sd:0.008,cap:0.0625,mult:1,lagDays:30});
  const c=FL.causes(q);
  ok('cause list finds the cap first',c.list.length>=3&&c.list.slice().sort((a,b)=>b.drop-a.drop)[0].key==='cap',c.list.map(x=>x.key+':'+f(x.drop,2)).join(' '));
  const cap=c.list.find(x=>x.key==='cap'), gp=c.list.find(x=>x.key==='gap');
  ok('removing the cap or the gap lowers the duration',cap.drop>1&&gp.drop>0.5,f(cap.drop,2)+', '+f(gp.drop,2));
  ok('every cause reports a finite duration without it',c.list.every(x=>isFinite(x.without)));
}

console.log(failed?('\n'+failed+' FAILED'):'\nall tests passed');
process.exit(failed?1:0);
