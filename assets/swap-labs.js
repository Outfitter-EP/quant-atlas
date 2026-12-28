/* Swap valuation labs. Needs swap-core.js (SW), labkit.js and site.js. */
const SPC=v=>v.toFixed(1)+'%', SPCS=v=>FS1(v)+' pts', SBP=v=>v.toFixed(0)+' bp', SBPS=v=>(v>=0?'+':'')+v.toFixed(0)+' bp', SYI=v=>v.toFixed(0)+' y', SYH=v=>v.toFixed(2)+' y';
const sm=(x,d)=>{const s=Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d||0,maximumFractionDigits:d||0}); return (x<0?'-':'')+s;};
const spc=(x,d)=>fx(x*100,d===undefined?3:d)+'%';
const sg=(a,b,s)=>{const o=[]; for(let x=a;x<=b+1e-9;x+=s) o.push(+x.toFixed(6)); return o;};

function buildSNav(){
  const steps=ARTICLES.filter(a=>a.cat==='rates'&&a.step);
  document.querySelectorAll('.pathnav').forEach(el=>{
    const cur=+el.dataset.step;
    el.innerHTML='<span class="gl">Swap path</span>'+steps.map(a=>'<a class="chip'+(a.step===cur?' on':'')+'" href="'+aurl(a)+'">'+a.step+' · '+a.short+'</a>').join('');
  });
  document.querySelectorAll('.nextrow[data-next]').forEach(el=>{
    const a=ARTICLES.find(x=>x.id===el.dataset.next);
    if(a){const l=document.createElement('div'); l.className='eyebrow'; l.textContent='Next step'; el.appendChild(l); el.appendChild(artCard(a));}
  });
}
const sCurveSl=(def)=>[sld('L','Curve level',0.5,8,0.1,def||3,SPC),sld('slope','Slope: long minus short',-3,4,0.1,1,SPCS),sld('curv','Hump around 3 years',-2,2,0.1,0,SPCS)];
const sCv=st=>({L:st.L/100,slope:(st.slope||0)/100,curv:(st.curv||0)/100});
function sTbl(head,rows,sumRow){
  return '<div class="tbl-wrap"><table class="tbl"><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+(sumRow?'<tr class="sum">'+sumRow.map(x=>'<td>'+x+'</td>').join('')+'</tr>':'')+'</tbody></table></div>';
}
const sBar=(x,y,name,col,extra)=>Object.assign({type:'bar',x,y,name,marker:{color:col}},extra||{});

/* ---------- 1a: anatomy ---------- */
const SMKT={eur:{n:'EUR: annual 30/360 fixed against 6M Euribor',ff:1,fl:2,fd:'30/360',ld:'Act/360',idx:'6M Euribor'},
  usd:{n:'USD: SOFR OIS, annual both legs',ff:1,fl:1,fd:'Act/360',ld:'Act/360',idx:'compounded SOFR'},
  gbp:{n:'GBP: SONIA OIS, annual both legs',ff:1,fl:1,fd:'Act/365F',ld:'Act/365F',idx:'compounded SONIA'}};
LABSPEC.sanat={
  title:'The two legs of a swap',
  intro:'Pick a market. The fixed leg pays the same amount each time. The floating leg pays a rate that is projected from the curve. The bars below the axis are payments you make.',
  chips:[{k:'mkt',label:'Market convention',v:'eur',opts:[['eur','EUR 6M Euribor'],['usd','USD SOFR'],['gbp','GBP SONIA']]},{k:'side',label:'You',v:'rec',opts:[['rec','Receive fixed'],['pay','Pay fixed']]}],
  sliders:[sld('T','Years to maturity',1,10,1,5,SYI),sld('K','Fixed rate',0,8,0.05,3.2,SPC),sld('N','Notional (millions)',10,500,10,100,v=>v.toFixed(0)+'m')].concat(sCurveSl(3).slice(0,2)),
  plots:[300,260],
  captions:['Cash flows on each payment date. The notional is never exchanged, so only coupons appear.','Net cash flow per date. Dates where only one leg pays show a single bar.'],
  calc:true,
  render(st,c){
    const t=c.t, M=SMKT[st.mkt], cv=SW.mk(sCv(st)), s=st.side==='rec'?1:-1, N=st.N*1e6, K=st.K/100;
    const fx_=[],fl_=[]; for(let i=1;i<=st.T*M.ff;i++) fx_.push({t:i/M.ff,v:s*N*K/M.ff});
    for(let i=1;i<=st.T*M.fl;i++){const a=(i-1)/M.fl,b=i/M.fl; fl_.push({t:b,v:-s*N*SW.fwd(cv,a,b)/M.fl});}
    P2(c,0,[sBar(fx_.map(x=>x.t),fx_.map(x=>x.v/1e6),'Fixed leg',t.c1,{width:M.fl>1?0.12:0.2,hovertemplate:'%{y:.3f}m'}),sBar(fl_.map(x=>x.t),fl_.map(x=>x.v/1e6),'Floating leg (projected)',t.c2,{width:M.fl>1?0.12:0.2,hovertemplate:'%{y:.3f}m'})],'Payment date (years)','Millions',{barmode:'relative'});
    const dates=[...new Set(fx_.map(x=>x.t).concat(fl_.map(x=>x.t)))].sort((a,b)=>a-b);
    const net=dates.map(d=>(fx_.find(x=>x.t===d)||{v:0}).v+(fl_.find(x=>x.t===d)||{v:0}).v);
    P2(c,1,[sBar(dates,net.map(x=>x/1e6),'Net',net.map(x=>x>=0?t.c1:t.c2),{hovertemplate:'%{y:.3f}m'})],'Payment date (years)','Millions',{showlegend:false});
    c.ro(ro('Fixed payments',fx_.length)+ro('Floating payments',fl_.length)+ro('First fixed coupon',sm(fx_[0].v,0)));
    c.calc('<b>'+M.n+'</b><br>Fixed leg: '+(M.ff===1?'annual':'semiannual')+', '+M.fd+'. Floating leg: '+M.idx+', '+M.ld+', '+(M.fl===2?'semiannual':'annual')+'.<br>A receiver is long a fixed bond and short a floating rate note. The notionals cancel. Floating amounts here are projected from the curve and change when the curve moves.');
  }
};

/* ---------- 1b: day counts ---------- */
const sDim=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
LABSPEC.sdc={
  title:'Same period, three day counts',
  intro:'One accrual period on 100 million at the same quoted rate. The coupon depends on how the year fraction is counted.',
  chips:[{k:'len',label:'Period length',v:'6',opts:[['3','3 months'],['6','6 months'],['12','12 months']]}],
  sliders:[sld('mo','Start month',1,12,1,1,F0),sld('dd','Start day',1,31,1,15,F0),sld('K','Quoted rate',0,8,0.05,4,SPC),sld('N','Notional (millions)',10,500,10,100,v=>v.toFixed(0)+'m')],
  plots:[280],
  captions:['Coupon in currency for each convention. The differences are real money, so conventions are part of the price.'],
  calc:true,
  render(st,c){
    const t=c.t, y=2027, d1=Math.min(st.dd,sDim(y,st.mo)); let m2=st.mo+(+st.len), y2=y; while(m2>12){m2-=12;y2++;}
    const a=[y,st.mo,d1], b=[y2,m2,Math.min(st.dd,sDim(y2,m2))], N=st.N*1e6, K=st.K/100;
    const dcs=[['act360','Act/360'],['act365','Act/365F'],['30360','30/360']], tau=dcs.map(x=>SW.yearFrac(a,b,x[0])), cp=tau.map(x=>N*K*x);
    P2(c,0,[sBar(dcs.map(x=>x[1]),cp,'Coupon',[t.c1,t.c2,t.c3],{text:cp.map(x=>sm(x,0)),textposition:'outside',cliponaxis:false,hovertemplate:'%{y:,.0f}'})],'Day count','Coupon',{showlegend:false,ye:{range:[Math.min.apply(null,cp)*0.97,Math.max.apply(null,cp)*1.02],tickformat:','}});
    c.ro(ro('Start',a.join('-'))+ro('End',b.join('-'))+ro('Actual days',SW.dayDiff(a,b)));
    c.calc(sTbl(['Convention','Year fraction','Coupon'],dcs.map((x,i)=>[x[1],fx(tau[i],6),sm(cp[i],2)]))+'Spread between the highest and lowest coupon: <b>'+sm(Math.max.apply(null,cp)-Math.min.apply(null,cp),2)+'</b>. 30/360 here is the US rule: day 31 counts as 30.');
  }
};

/* ---------- 2a: single curve valuation ---------- */
function sInst(st,o){
  const cv=SW.mk(sCv(st)); return Object.assign({T:st.T,f:+(st.f||1),K:st.K/100,N:1e8,disc:cv,proj:cv},o||{});
}
LABSPEC.sval={
  title:'Value a swap, leg by leg',
  intro:'One curve for forwards and discounting. Every number in the table comes from the curve.',
  chips:[{k:'f',label:'Payments per year',v:'1',opts:[['1','Annual'],['2','Semiannual']]},{k:'side',label:'You',v:'rec',opts:[['rec','Receive fixed'],['pay','Pay fixed']]}],
  sliders:[sld('T','Years to maturity',1,15,1,5,SYI),sld('K','Fixed rate',0,8,0.05,3.5,SPC)].concat(sCurveSl(3)),
  plots:[280,280],
  captions:['Present value of each payment. Teal: fixed leg. Pink: floating leg.','Running total of the two legs. They end at the leg values. The gap between the lines is the swap value.'],
  calc:true,
  render(st,c){
    const t=c.t, o=sInst(st), v=SW.value(o), xs=v.rows.map(r=>r.t), s=st.side==='rec'?1:-1, N=o.N;
    P2(c,0,[sBar(xs,v.rows.map(r=>r.xpv/1e6),'Fixed leg PV',t.c1,{hovertemplate:'%{y:.3f}m'}),sBar(xs,v.rows.map(r=>r.fpv/1e6),'Floating leg PV',t.c2,{hovertemplate:'%{y:.3f}m'})],'Payment date (years)','Millions',{barmode:'group'});
    let cf=0,cl=0; const cfx=v.rows.map(r=>(cf+=r.xpv)/1e6), cfl=v.rows.map(r=>(cl+=r.fpv)/1e6);
    P2(c,1,[{x:xs,y:cfx,name:'Fixed leg',mode:'lines+markers',line:{color:t.c1,width:3}},{x:xs,y:cfl,name:'Floating leg',mode:'lines+markers',line:{color:t.c2,width:3}}],'Payment date (years)','Running total, millions');
    const val=s*v.rec;
    c.ro(ro('Annuity',fx(v.A,4))+ro('Par rate',spc(v.par))+ro('Swap value',sm(val,0)));
    c.calc(sTbl(['Date','Forward','Discount factor','Fixed PV','Floating PV'],v.rows.map(r=>[fx(r.t,o.f===1?0:1),spc(r.F,3),fx(r.D,5),sm(r.xpv,0),sm(r.fpv,0)]),['Total','','Annuity '+fx(v.A,4),sm(v.pvFix,0),sm(v.pvFlt,0)])+
      'Fixed leg = N × K × annuity = <b>'+sm(v.pvFix,0)+'</b><br>Floating leg = N × (1 − DF(T)) = '+sm(N*(1-o.disc.df(o.T)),0)+' (same as the sum, single curve)<br>Par rate = (1 − DF(T)) ÷ annuity = <b>'+spc(v.par,4)+'</b><br>Value for the receiver = N × (K − par) × annuity = <b>'+sm(v.rec,0)+'</b>');
  }
};

/* ---------- 2b: value against rate and shift ---------- */
LABSPEC.sline={
  title:'Swap value against the fixed rate and against the curve',
  intro:'Two ways to move the value. Change the fixed rate and it moves in a straight line. Shift the whole curve and it moves almost in a straight line.',
  chips:[{k:'side',label:'You',v:'rec',opts:[['rec','Receive fixed'],['pay','Pay fixed']]}],
  sliders:[sld('T','Years to maturity',1,30,1,10,SYI),sld('K','Fixed rate',0,8,0.05,3.5,SPC)].concat(sCurveSl(3)),
  plots:[280,280,260],
  captions:['Value against the fixed rate. It crosses zero at the par rate. The slope is the annuity.','Value against a parallel shift of the curve, with your fixed rate unchanged.','The forward rate of each year (bars) and the par rate (line). The par rate is a weighted average of the forwards, with the discount weights.'],
  render(st,c){
    const t=c.t, s=st.side==='rec'?1:-1, o=sInst(st), v=SW.value(o), cvp=sCv(st);
    const ks=sg(0,8,0.25), val=k=>s*SW.value(Object.assign({},o,{K:k/100})).rec/1e6;
    P2(c,0,[{x:ks,y:ks.map(val),name:'Value',mode:'lines',line:{color:t.c1,width:3.5}},{x:[st.K],y:[val(st.K)],name:'Your rate',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}}},
      {x:[v.par*100],y:[0],name:'Par rate',mode:'markers',marker:{size:11,color:t.c2,line:{color:t.surface,width:2}}}],'Fixed rate','Value, millions',{xe:{ticksuffix:'%'}});
    const sh=sg(-200,200,20), at=b=>{const cc=SW.mk(Object.assign({},cvp,{b:b/1e4})); return s*SW.value(Object.assign({},o,{disc:cc,proj:cc})).rec/1e6;};
    P2(c,1,[{x:sh,y:sh.map(at),name:'Value',mode:'lines',line:{color:t.c3,width:3.5}},{x:[0],y:[at(0)],name:'Now',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}}}],'Parallel shift of the curve (bp)','Value, millions',{xe:{ticksuffix:' bp'}});
    const w=v.rows.map(r=>r.tau*r.D/v.A);
    P2(c,2,[sBar(v.rows.map(r=>r.t),v.rows.map(r=>r.F*100),'Forward',rg(t.c1,.7),{hovertemplate:'%{y:.3f}%',customdata:w}),{x:[0,o.T+0.5],y:[v.par*100,v.par*100],name:'Par rate',mode:'lines',line:{color:t.c2,width:3,dash:'dash'},hoverinfo:'skip'}],'Year','Rate',{ye:{ticksuffix:'%'},barmode:'group'});
    c.ro(ro('Par rate',spc(v.par))+ro('Annuity',fx(v.A,4))+ro('Value',sm(s*v.rec,0))+ro('Per 1 bp of fixed rate',sm(o.N*v.A*1e-4,0)));
  }
};

/* ---------- 3a: floating leg between resets ---------- */
LABSPEC.sfloat={
  title:'What is the floating leg worth between resets?',
  intro:'The sawtooth: a floating rate note is worth 1 right after a reset, then drifts up as interest accrues, then drops back at the next reset when the coupon is paid.',
  chips:[{k:'f',label:'Payments per year',v:'1',opts:[['1','Annual'],['2','Semiannual'],['4','Quarterly']]}],
  sliders:[sld('t','Valuation time',0,3,0.05,0.4,SYH),sld('shock','Coupon fixed above the forward',-150,150,10,0,SBPS)].concat(sCurveSl(3).slice(0,2)),
  plots:[300,260],
  captions:['Dirty value (coupon accrued included) and clean value of a floater over three years. The dot is your valuation time.','At your time: clean value, accrued interest, and the dirty value that a pricer gives. The swap floating leg uses the dirty value.'],
  calc:true,
  render(st,c){
    const t=c.t, f=+st.f, cv=SW.mk(sCv(st)), ts=sg(0,2.999,0.01), at=SW.floaterAt(st.t,f,cv,st.shock);
    const ev=x=>SW.floaterAt(x,f,cv,st.shock), br=(a)=>{const xs=[],d=[],cl=[]; for(let i=0;i<=3*f;i++){const a0=i/f,b0=(i+1)/f; if(a0>=3) break; sg(a0,b0-0.001,0.01).forEach(x=>{xs.push(x);const r=ev(x);d.push(r.dirty);cl.push(r.clean);}); xs.push(null);d.push(null);cl.push(null);} return {xs,d,cl};}, B=br();
    P2(c,0,[{x:B.xs,y:B.d,name:'Dirty',mode:'lines',line:{color:t.c1,width:3},connectgaps:false},{x:B.xs,y:B.cl,name:'Clean',mode:'lines',line:{color:t.c3,width:2.5,dash:'dash'},connectgaps:false},
      {x:[st.t],y:[at.dirty],name:'Now',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}}}],'Valuation time (years)','Value per 1 of notional',{ye:{tickformat:'.3f'}});
    P2(c,1,[sBar(['Clean','Accrued','Dirty'],[at.clean,at.accrued,at.dirty],'Value',[t.c3,t.acc,t.c1],{text:[at.clean,at.accrued,at.dirty].map(x=>fx(x,4)),textposition:'outside',cliponaxis:false,hoverinfo:'skip'})],'','Per 1 of notional',{showlegend:false,shapes:[hl(1,t.muted)],ye:{range:[0,Math.max(1.12,at.dirty*1.08)]}});
    const T=3, fl=at.dirty-cv.df(T)/cv.df(st.t), naive=1-cv.df(T)/cv.df(st.t);
    c.ro(ro('Known coupon rate',spc(at.L,3))+ro('Next payment',fx(at.b,2)+' y')+ro('Dirty',fx(at.dirty,5)));
    c.calc('Floater = (1 + coupon × period) × DF(next date) ÷ DF(now) = <b>'+fx(at.dirty,5)+'</b><br>Floating leg of a swap (no notional at the end) = floater − notional PV = <b>'+fx(fl,5)+'</b><br>The shortcut "1 − DF(T)" would give <b>'+fx(naive,5)+'</b>. They differ by <b>'+fx(fl-naive,5)+'</b>, which is exactly the part of the first coupon that is already known.');
  }
};

/* ---------- 3b: OIS compounding ---------- */
LABSPEC.sois={
  title:'Overnight compounding in arrears',
  intro:'An OIS floating coupon is the daily overnight rate compounded over the period. Fridays count for 3 days. Move the rate and add a one day spike.',
  chips:[{k:'D',label:'Day basis',v:'360',opts:[['360','360 (SOFR, €STR)'],['365','365 (SONIA)']]},{k:'meth',label:'Method',v:'plain',opts:[['plain','Plain compounding'],['shift','Observation shift, 2 days']]}],
  sliders:[sld('base','Overnight rate',0,8,0.05,4.3,v=>v.toFixed(2)+'%'),sld('spike','One day spike',0,300,10,0,SBP),sld('sd','Spike on business day',1,60,1,20,F0),sld('B','Business days in the period',5,60,5,20,F0)],
  plots:[260,260],
  captions:['Overnight rate for each business day. The wiggle is illustrative. Fridays apply for 3 calendar days.','Rate earned so far in the period. Compounded rate (teal) against the plain day-weighted average (pink).'],
  calc:true,
  render(st,c){
    const t=c.t, B=st.B, D=+st.D, rates=[],days=[];
    for(let i=0;i<B;i++){rates.push(st.base/100+0.0006*Math.sin(i*1.3)+(i+1===st.sd?st.spike/1e4:0)); days.push(i%5===4?3:1);}
    const used=st.meth==='shift'?rates.map((_,i)=>rates[Math.max(i-2,0)]):rates;
    P2(c,0,[sBar(sg(1,B,1),used.map(x=>x*100),'Overnight rate',used.map((_,i)=>i+1===st.sd&&st.spike>0&&st.meth==='plain'?t.c2:t.c1),{hovertemplate:'%{y:.3f}%'})],'Business day','Rate',{showlegend:false,ye:{ticksuffix:'%'}});
    const cum=[],sim=[]; for(let i=1;i<=B;i++){const r=SW.compound(used.slice(0,i),days.slice(0,i),D); cum.push(r.rate*100); sim.push(r.simple*100);}
    P2(c,1,[{x:sg(1,B,1),y:cum,name:'Compounded',mode:'lines',line:{color:t.c1,width:3}},{x:sg(1,B,1),y:sim,name:'Day-weighted average',mode:'lines',line:{color:t.c2,width:2.5,dash:'dash'}}],'Business day','Rate to date',{ye:{ticksuffix:'%',tickformat:'.3f'}});
    const r=SW.compound(used,days,D), cal=days.reduce((a,b)=>a+b,0);
    c.ro(ro('Compounded',spc(r.rate,4))+ro('Average',spc(r.simple,4))+ro('Difference',fx((r.rate-r.simple)*1e4,2)+' bp'));
    c.calc('Coupon rate = [ Π (1 + rate × days ÷ '+D+') − 1 ] × '+D+' ÷ '+cal+' calendar days = <b>'+spc(r.rate,4)+'</b><br>Coupon on 100m = <b>'+sm(1e8*r.rate*cal/D,0)+'</b><br>With an observation shift each day uses the rate fixed 2 business days earlier, but keeps its own day weight, so the full coupon is known 2 days before the period ends.');
  }
};

/* ---------- 4a: two curves ---------- */
function sTwo(st){
  const cv=sCv(st), o=SW.mk(cv), p=SW.mk(Object.assign({},cv,{b:st.basis/1e4}));
  return {o,p};
}
LABSPEC.smulti={
  title:'Two curves: forwards from one, discounting from the other',
  intro:'The projection curve (for example 6M Euribor) sits above the discount curve (€STR OIS) by a basis. Use the switch to see what changes.',
  chips:[{k:'f',label:'Payments per year',v:'1',opts:[['1','Annual'],['2','Semiannual']]}],
  sliders:[sld('T','Years to maturity',1,15,1,5,SYI),sld('K','Fixed rate',0,8,0.05,3.5,SPC),sld('basis','Projection minus OIS',0,100,5,30,SBP)].concat(sCurveSl(3)),
  plots:[290,280,260],
  captions:['Zero curves. Teal: OIS discount curve. Purple: projection curve. Amber: the forward rate read from the projection curve.','Floating leg value as a share of notional. Telescoping shortcut: 1 − DF. Two curve: the real sum.','Receiver value in the three set-ups on the same swap.'],
  calc:true,
  render(st,c){
    const t=c.t, cs=sTwo(st), f=+st.f, base=sInst(st,{disc:cs.o,proj:cs.p}), two=SW.value(base), pOnly=SW.value(Object.assign({},base,{disc:cs.p,proj:cs.p})), oOnly=SW.value(Object.assign({},base,{disc:cs.o,proj:cs.o}));
    const ts=sg(0.1,15,0.25);
    P2(c,0,[{x:ts,y:ts.map(x=>cs.o.z(x)*100),name:'OIS',mode:'lines',line:{color:t.c1,width:3}},{x:ts,y:ts.map(x=>cs.p.z(x)*100),name:'Projection',mode:'lines',line:{color:t.c3,width:3}},
      {x:ts,y:ts.map(x=>SW.fwd(cs.p,x,x+0.5)*100),name:'6M forward (projection)',mode:'lines',line:{color:t.acc,width:2.5}}],'Maturity (years)','Rate',{ye:{ticksuffix:'%'},xe:{range:[0,15]}});
    const N=base.N, bars=[[ '1 − DF(T)\n(shortcut)',1-cs.o.df(st.T)],['Two curves',two.pvFlt/N]];
    P2(c,1,[sBar(['Shortcut 1 − DF','Two curves'],[ (1-cs.o.df(st.T)),two.pvFlt/N ],'Floating leg',[t.muted,t.c2],{text:[(1-cs.o.df(st.T)),two.pvFlt/N].map(x=>fx(x,4)),textposition:'outside',cliponaxis:false,hoverinfo:'skip'})],'','Share of notional',{showlegend:false,ye:{range:[0,Math.max(two.pvFlt/N,1-cs.o.df(st.T))*1.2]}});
    const names=['Projection only','OIS only','Two curves'], rec=[pOnly.rec,oOnly.rec,two.rec];
    P2(c,2,[sBar(names,rec.map(x=>x/1e6),'Receiver value',[t.muted,t.c1,t.c2],{text:rec.map(x=>sm(x/1e6,3)+'m'),textposition:'outside',cliponaxis:false,hoverinfo:'skip'})],'','Millions',{showlegend:false,xe:{tickfont:{size:10,color:t.muted}}});
    c.ro(ro('Par rate, two curves',spc(two.par,4))+ro('Par, projection only',spc(pOnly.par,4))+ro('Par, OIS only',spc(oOnly.par,4)));
    c.calc('Floating leg = Σ forward × period × DF<sub>OIS</sub> = <b>'+sm(two.pvFlt,0)+'</b><br>Annuity on the OIS curve = <b>'+fx(two.A,5)+'</b>, on the projection curve = '+fx(pOnly.A,5)+'<br>Par rate = floating leg ÷ (N × OIS annuity) = <b>'+spc(two.par,4)+'</b><br>With a flat curve the forward rate does not depend on the discounting, so the par rate matches. Add slope and it does not.');
  }
};

/* ---------- 4b: 3D surface ---------- */
LABSPEC.ssurf={
  title:'When does the discount curve change the par rate?',
  intro:'Height: par rate with two curves minus par rate if you discount with the projection curve. It is zero on a flat curve and grows with slope and basis.',
  chips:[{k:'f',label:'Payments per year',v:'1',opts:[['1','Annual'],['2','Semiannual']]}],
  sliders:[sld('T','Years to maturity',2,30,1,10,SYI),sld('L','Curve level',0.5,8,0.1,3,SPC),sld('curv','Hump around 3 years',-2,2,0.1,0,SPCS)],
  plots:[440],
  captions:['Drag to rotate. The front edge, a basis of zero, has no difference: both curves are the same. Along the back edge a steep slope matters most.'],
  render(st,c){
    const t=c.t, xs=sg(0,100,10), ys=sg(-2,4,0.5), f=+st.f;
    const z=ys.map(sl=>xs.map(b=>{const cv=sCv({L:st.L,slope:sl,curv:st.curv}), o=SW.mk(cv), p=SW.mk(Object.assign({},cv,{b:b/1e4})); return (SW.parRate(st.T,f,o,p)-SW.parRate(st.T,f,p,p))*1e4;}));
    c.plot(0,[{type:'surface',x:xs,y:ys,z,colorscale:cscale(t),showscale:false,hovertemplate:'basis %{x:.0f} bp<br>slope %{y:.1f} pts<br>difference %{z:.2f} bp<extra></extra>'}],scene(t,'Basis (bp)','Slope (pts)','Par difference (bp)'));
    const cv=sCv({L:st.L,slope:1,curv:st.curv}), o=SW.mk(cv), p=SW.mk(Object.assign({},cv,{b:0.003}));
    c.ro(ro('Slope 1 pt, basis 30 bp',fx((SW.parRate(st.T,f,o,p)-SW.parRate(st.T,f,p,p))*1e4,2)+' bp'));
  }
};

/* ---------- 5a: bootstrapping step by step ---------- */
const SPIV=[1,2,3,5,7,10,15,20,30];
function sQuotes(st,N){
  const cv=sCv(st), o=SW.mk(cv), p=SW.mk(Object.assign({},cv,{b:(st.basis||0)/1e4}));
  return {o,p,q:SW.quotesFrom(o,p,N||30)};
}
LABSPEC.sboot={
  title:'Bootstrap the curves one year at a time',
  intro:'Each par swap quote adds one new discount factor. Start with the OIS curve, then use it to find the projection curve. Move the slider to solve more years.',
  chips:[{k:'cur',label:'Curve',v:'ois',opts:[['ois','1. OIS discount curve'],['irs','2. Projection curve (annual IRS)']]}],
  sliders:[sld('n','Years solved',1,10,1,3,SYI),sld('basis','Projection minus OIS',0,100,5,30,SBP)].concat(sCurveSl(3)),
  plots:[290],
  captions:['Par quotes (grey dots) and the zero rates found so far (line).'],
  calc:true,
  render(st,c){
    const t=c.t, N=10, Q=sQuotes(st,N), So=Q.q.ois, Si=Q.q.irs, D=SW.bootOIS(So), P=SW.bootProj(Si,D), n=st.n, ois=st.cur==='ois';
    const ys=(ois?D:P).slice(0,n).map((d,i)=>(Math.pow(1/d,1/(i+1))-1)*100), q=(ois?So:Si).map(x=>x*100);
    P2(c,0,[{x:sg(1,N,1),y:q,name:'Par quotes',mode:'markers',marker:{size:9,color:t.muted}},{x:sg(1,n,1),y:ys,name:'Zero rate found',mode:'lines+markers',line:{color:ois?t.c1:t.c3,width:3.5},marker:{size:9,color:ois?t.c1:t.c3}}],'Maturity (years)','Rate',{ye:{ticksuffix:'%',tickformat:'.2f'},xe:{range:[0.5,N+0.5]}});
    let rows=[]; let sA=0;
    if(ois){ for(let i=0;i<n;i++){const d=D[i]; rows.push([i+1,spc(So[i],3),fx(sA,5),fx(d,6)]); sA+=d;}
      c.calc(sTbl(['Year n','OIS par rate S','Σ earlier DF','DF(n) = (1 − S × Σ) ÷ (1 + S)'],rows)+'Each row solves one equation: the swap at its par rate is worth zero, so S × (Σ DF) = 1 − DF(n).');
    } else {
      let A=0, known=0; for(let i=0;i<n;i++){const d=D[i]; A+=d; const prev=i?P[i-1]:1, F=prev/P[i]-1; rows.push([i+1,spc(Si[i],3),fx(A,5),fx(known,5),fx(P[i],6),spc(F,3)]); known+=F*d;}
      c.calc(sTbl(['Year n','IRS par rate','OIS annuity','Floating PV so far','Projection DF','Forward'],rows)+'The OIS discount factors are fixed first. Each IRS quote then fixes one more forward: S × annuity = floating PV so far + (P(n−1) ÷ P(n) − 1) × DF<sub>OIS</sub>(n).');
    }
    c.ro(ro('Quotes',ois?'OIS':'annual IRS')+ro('Solved',n+' of '+N));
  }
};

/* ---------- 5b: interpolation ---------- */
LABSPEC.sinterp={
  title:'Interpolation shapes the forwards',
  intro:'Only a few swap rates are quoted. Everything in between is interpolated. Two choices give the same node values and different forwards.',
  chips:[],
  sliders:[sld('pj','Bump which pillar (1 = 1Y)',1,9,1,5,F0),sld('bump','Bump size',0,50,5,25,SBP)].concat(sCurveSl(3)),
  plots:[290,260],
  captions:['Instantaneous forward rate from the same quotes. Straight line on the zero rate (teal) gives a saw tooth. Straight line on log discount factors (pink) gives flat steps.','Change in the forward curve caused by the bump at one pillar. It shows which dates a quote moves.'],
  render(st,c){
    const t=c.t, N=30, Q=sQuotes(Object.assign({},st,{basis:0}),N), piv=SPIV, qs=piv.map(p=>Q.q.ois[p-1]);
    const bumpq=qs.map((x,j)=>x+(j===st.pj-1?st.bump/1e4:0)), ts=sg(0.05,12,0.05);
    const cur=(q,m)=>SW.build({piv,ois:q,irs:q,N,mode:m}).ois;
    const A0=cur(qs,'zero'), A1=cur(bumpq,'zero'), B0=cur(qs,'logdf'), B1=cur(bumpq,'logdf'), fw=(C,x)=>SW.inst(C,x,0.01)*100;
    P2(c,0,[{x:ts,y:ts.map(x=>fw(A0,x)),name:'Linear on zero rate',mode:'lines',line:{color:t.c1,width:3}},{x:ts,y:ts.map(x=>fw(B0,x)),name:'Linear on log DF',mode:'lines',line:{color:t.c2,width:3}}],'Maturity (years)','Instantaneous forward',{ye:{ticksuffix:'%',tickformat:'.2f'},xe:{range:[0,12]}});
    P2(c,1,[{x:ts,y:ts.map(x=>(fw(A1,x)-fw(A0,x))*100),name:'Linear on zero rate',mode:'lines',line:{color:t.c1,width:3}},{x:ts,y:ts.map(x=>(fw(B1,x)-fw(B0,x))*100),name:'Linear on log DF',mode:'lines',line:{color:t.c2,width:3}}],'Maturity (years)','Forward change (bp)',{xe:{range:[0,12]}});
    c.ro(ro('Pillar',piv[st.pj-1]+'Y')+ro('Quote',spc(qs[st.pj-1],3)));
  }
};

/* ---------- 6a: risk by curve ---------- */
function sQ(st){
  const cv=sCv(st), o=SW.mk(cv), p=SW.mk(Object.assign({},cv,{b:(st.basis||0)/1e4})), q=SW.quotesFrom(o,p,30);
  return {piv:SPIV,ois:SPIV.map(x=>q.ois[x-1]),irs:SPIV.map(x=>q.irs[x-1]),N:30,mode:'zero'};
}
LABSPEC.srisk={
  title:'Where does the swap risk sit?',
  intro:'Each bar is the gain or loss of a receiver swap at par if one market quote rises 1 bp. Teal: OIS quotes (the discount curve). Pink: swap quotes (the projection curve).',
  chips:[{k:'type',label:'Swap',v:'irs',opts:[['irs','Fixed vs 12M floating (needs both curves)'],['ois','OIS swap (one curve)']]}],
  sliders:[sld('T','Years to maturity',1,30,1,7,SYI),sld('basis','Projection minus OIS',0,80,5,30,SBP)].concat(sCurveSl(3)),
  plots:[310],
  captions:['Money change per 1 bp rise in each quote, for 100 million. A receiver loses when rates rise. A maturity between two pillars splits its risk between them.'],
  calc:true,
  render(st,c){
    const t=c.t, q=sQ(st), sw={T:st.T,type:st.type,N:1e8}, k=SW.kr01(q,sw), lab=SPIV.map(x=>x+'Y');
    const so=k.ois.reduce((a,b)=>a+b,0), si=k.irs.reduce((a,b)=>a+b,0);
    P2(c,0,[sBar(lab,k.ois,'OIS quotes (discounting)',t.c1,{hovertemplate:'%{y:,.0f}'}),sBar(lab,k.irs,'Swap quotes (projection)',t.c2,{hovertemplate:'%{y:,.0f}'})],'Quote pillar','Money per bp',{barmode:'group',xe:{type:'category'},ye:{tickformat:','}});
    c.ro(ro('OIS quotes total',sm(so,0))+ro('Swap quotes total',sm(si,0))+ro('Whole curve, 1 bp',sm(so+si,0)));
    c.calc((st.type==='ois'?'An OIS swap uses one curve, so all risk sits on the OIS quotes and is close to the annuity times 1 bp.':'A swap against a floating rate with a basis has two sets of bars. The projection bars are large. For a swap at par the discount bars are close to zero, because the net cash flows are close to zero. They grow if the fixed rate is off the par rate.')+'<br>Fixed rate: the par rate, <b>'+spc(k.K,4)+'</b>.');
  }
};

/* ---------- 6b: roll-down ---------- */
LABSPEC.sroll={
  title:'Roll-down: what time alone does to a swap',
  intro:'A receiver swap at par ages. If the curve stays put, the swap becomes a shorter swap priced on a lower point of the curve. On an upward sloping curve that is a gain.',
  sliders:[sld('T','Original maturity',2,15,1,10,SYI),sld('h','Time passed',1,14,1,1,SYI)].concat(sCurveSl(3)),
  plots:[290,260],
  captions:['Par swap rates today (teal) and the forward swap rates for swaps that start after the time passed (pink). The pink line is where the market expects the swap rates to be, if forwards come true.','Mark to market gain from roll-down on 100 million, if the curve does not move, for every time passed.'],
  calc:true,
  render(st,c){
    const t=c.t, h=Math.min(st.h,st.T-1), cv=SW.mk(sCv(st)), N=1e8, K=SW.parRate(st.T,1,cv), Ts=sg(1,15,1);
    P2(c,0,[{x:Ts,y:Ts.map(x=>SW.parRate(x,1,cv)*100),name:'Par swap rate today',mode:'lines+markers',line:{color:t.c1,width:3},marker:{size:6}},{x:Ts,y:Ts.map(x=>SW.fwdSwap(h,h+x,1,cv)*100),name:'Forward swap rate, starting after '+h+'y',mode:'lines+markers',line:{color:t.c2,width:3},marker:{size:6}}],'Swap tenor (years)','Rate',{ye:{ticksuffix:'%',tickformat:'.2f'}});
    const gain=hh=>{const rem=st.T-hh, S=SW.parRate(rem,1,cv); let A=0; for(let i=1;i<=rem;i++) A+=cv.df(i); return N*(K-S)*A;};
    const hs=sg(1,st.T-1,1);
    P2(c,1,[sBar(hs,hs.map(gain).map(x=>x/1e3),'Roll-down gain',hs.map(x=>x===h?t.acc:t.c1),{hovertemplate:'%{y:,.0f}k'})],'Time passed (years)','Thousands',{showlegend:false});
    const rem=st.T-h, S=SW.parRate(rem,1,cv), Sf=SW.fwdSwap(h,st.T,1,cv);
    c.ro(ro('Your swap rate',spc(K,3))+ro('Swap rate for '+rem+'y today',spc(S,3))+ro('Roll-down gain',sm(gain(h),0)));
    c.calc('After '+h+' year'+(h>1?'s':'')+', your swap has '+rem+' years left. If the curve does not move, the market rate for that swap is <b>'+spc(S,3)+'</b> and your fixed rate is <b>'+spc(K,3)+'</b>. Gain = N × (K − new par rate) × annuity = <b>'+sm(gain(h),0)+'</b>.<br>If the forwards come true instead, the market rate then is <b>'+spc(Sf,3)+'</b>, and you gain nothing beyond the carry. The roll-down gain is a bet that the curve stays put.');
  }
};

initLabs(); buildSNav(); renderLabs(); onThemeChange(renderLabs);
