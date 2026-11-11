/* Floater article labs: one spec per lab, plus the floater path navigation. Needs floater-core.js, labkit.js and site.js. */
const FREQ_CHIPS={k:'m',label:'Payments per year',v:'2',opts:[['1','Annual'],['2','Semiannual'],['4','Quarterly']]};
const FPT=v=>v.toFixed(1)+'%', FPT2=v=>v.toFixed(2)+'%', FBP=v=>v.toFixed(0)+' bp', FBPS=v=>(v>=0?'+':'')+v.toFixed(0)+' bp', FPTS=v=>FS1(v)+' pts';
const FPOS=v=>v.toFixed(0)+'%', FYI=v=>v.toFixed(0)+' y', FMUL=v=>v.toFixed(2)+' x';

function buildFNav(){
  const steps=ARTICLES.filter(a=>a.cat==='bonds'&&a.step);
  document.querySelectorAll('.pathnav').forEach(el=>{
    const cur=+el.dataset.step;
    el.innerHTML='<span class="gl">Floater path</span>'+steps.map(a=>'<a class="chip'+(a.step===cur?' on':'')+'" href="'+aurl(a)+'">'+a.step+' · '+a.short+'</a>').join('');
  });
  document.querySelectorAll('.nextrow[data-next]').forEach(el=>{
    const a=ARTICLES.find(x=>x.id===el.dataset.next);
    if(a){const l=document.createElement('div'); l.className='eyebrow'; l.textContent='Next step'; el.appendChild(l); el.appendChild(artCard(a));}
  });
}

/* ---------- shared helpers ---------- */
const curveSliders=()=>[sld('L','Long-term rate',1,10,0.1,4,FPT),sld('slope','Slope: long minus short',-3,4,0.1,0,FPTS),sld('curv','Hump around 3 years',-2,2,0.1,0,FPTS)];
// state -> instrument. Labs without a coupon-spread slider describe a plain floater, so the coupon spread equals the discount spread.
function FP(st){
  return FL.mk({N:st.N,m:+(st.m||2),uf:(st.uf||0)/100,cv:{L:st.L/100,slope:(st.slope||0)/100,curv:(st.curv||0)/100},
    sd:(st.sd||0)/1e4,sc:(st.sc===undefined?st.sd||0:st.sc)/1e4,
    cap:st.capOn==='on'?st.cap/100:Infinity,floor:st.flOn==='on'?st.fl/100:-Infinity,mult:st.mult===undefined?1:st.mult,
    tenor:st.tn&&st.tn!=='same'?+st.tn:null,lagDays:st.lag||0,vol:st.mode==='opt'?(st.vol||0)/1e4:0,leak:st.leak==='on'});
}
const fpct=(x,d)=>fx(x*100,d===undefined?2:d)+'%';
function wf(c,i,labels,vals,measures,ytitle,o){
  const t=c.t; o=o||{};
  let lev=0, mn=0, mx=0;
  vals.forEach((y,k)=>{ lev=measures[k]==='relative'?lev+y:y; mn=Math.min(mn,lev); mx=Math.max(mx,lev); });
  const pad=(mx-mn||1)*0.2, rng=[mn<0?mn-pad:mn,mx+pad];
  c.plot(i,[{type:'waterfall',orientation:'v',x:labels,measure:measures,y:vals,text:vals.map((y,k)=>(measures[k]==='relative'&&y>=0?'+':'')+fx(y,2)),textposition:'outside',cliponaxis:false,
    connector:{line:{color:t.line}},increasing:{marker:{color:t.c1}},decreasing:{marker:{color:t.c2}},totals:{marker:{color:t.acc}},hoverinfo:'skip'}],
    L2(t,{margin:{l:62,r:14,t:24,b:56},xaxis:A2(t,'',{tickfont:{color:t.muted,size:10},tickangle:0}),yaxis:A2(t,ytitle,Object.assign({ticksuffix:'',range:rng},o.ye||{})),showlegend:false,hovermode:'closest'}));
}
// light bands behind every capped (or floored) coupon period
function bands(r,col,key){
  const sh=[]; let k=0;
  while(k<r.n){ if(r[key][k]){let j=k; while(j+1<r.n&&r[key][j+1]) j++; sh.push({type:'rect',xref:'x',yref:'paper',x0:r.t[k]-r.P,x1:r.t[j],y0:0,y1:1,fillcolor:rg(col,.14),line:{width:0},layer:'below'}); k=j+1;} else k++; }
  return sh;
}
// the four comparison instruments: plain floater, spread mismatch only, the note with all its features, par fixed bond
function fourInst(p){
  const pf=FL.plainFloater(p), mm=Object.assign({},p,{cap:Infinity,floor:-Infinity,mult:1,vol:0}), cpn=FL.parCoupon(p);
  const priceAt=[dy=>FL.price(pf,{dy}).dirty,dy=>FL.price(mm,{dy}).dirty,dy=>FL.price(p,{dy}).dirty,dy=>FL.fixedPrice(p,cpn,dy)];
  const dur=[FL.effDur(pf),FL.effDur(mm),FL.effDur(p),FL.fixedDur(p,cpn)];
  return {names:['Plain floater','Spread mismatch only','Your note, all features','Fixed bond at par'],priceAt,dur,p0:priceAt.map(f=>f(0)),cpn};
}
function shiftLines(c,i,inst,cols){
  const t=c.t, xs=[]; for(let b=-300;b<=300;b+=25) xs.push(b);
  const dash=['solid','solid','solid','dash'];
  P2(c,i,inst.priceAt.map((f,k)=>({x:xs,y:xs.map(b=>f(b/1e4)),name:inst.names[k],mode:'lines',line:{color:cols[k],width:k===2?3.5:2.5,dash:dash[k]},hovertemplate:'%{y:.2f}'})),
    'Parallel shift of the whole curve (bp)','Full price per 100',{ye:{ticksuffix:''},xe:{ticksuffix:' bp'}});
}

/* ---------- lab 1: two curves, two jobs ---------- */
LABSPEC.fcurves={
  title:'Two curves, two jobs',
  intro:'The zero curve sets the size of each floating coupon through its forward rates. The discount curve sets what each payment is worth today.',
  chips:[FREQ_CHIPS],
  sliders:[sld('N','Years to maturity',1,30,1,10,FYI)].concat(curveSliders(),[sld('sc','Coupon spread (sizes the coupon)',0,400,5,100,FBP),sld('sd','Discount spread (values the payments)',0,400,5,100,FBP),sld('shift','Shift the whole curve',-300,300,10,100,FBPS)]),
  plots:[330,320],
  captions:['Zero curve (teal), the six-month forwards read from it (amber), and the rate used for discounting (purple). Forwards carry no credit spread. Dotted lines: the same curves after the shift.',
    'Annual coupon rate paid at each date. A fixed bond pays the same coupon every time. The line shows the coupon that makes it worth par at the current discount rates. A floater pays the forward plus its spread, and its coupons move when the curve moves (dots).'],
  render(st,c){
    const t=c.t, p=FP(st), sh=st.shift/1e4, S=FL.sched(p);
    const ts=[]; for(let x=0.05;x<=30.001;x+=0.25) ts.push(x);
    const z=x=>FL.zeroRate(x,p.cv,0)*100, zs=x=>FL.zeroRate(x,p.cv,sh)*100, f6=x=>FL.fwd(x,x+0.5,p.cv,0)*100, f6s=x=>FL.fwd(x,x+0.5,p.cv,sh)*100;
    const D=FL.discF(p,S,0,p.sd), dr=S.t.map((tk,k)=>(Math.pow(D[k],-1/tk)-1)*100);
    const tr=[
      {x:ts,y:ts.map(z),name:'Zero curve',mode:'lines',line:{color:t.c1,width:3},hovertemplate:'%{y:.2f}%'},
      {x:ts,y:ts.map(f6),name:'6M forward',mode:'lines',line:{color:t.acc,width:3},hovertemplate:'%{y:.2f}%'},
      {x:S.t,y:dr,name:'Discount curve',mode:'lines',line:{color:t.c3,width:2.5,dash:'dash'},hovertemplate:'%{y:.2f}%'}];
    if(st.shift!==0) tr.push({x:ts,y:ts.map(zs),name:'Zero, shifted',mode:'lines',line:{color:t.c1,width:1.5,dash:'dot'},hoverinfo:'skip'},{x:ts,y:ts.map(f6s),name:'Forward, shifted',mode:'lines',line:{color:t.acc,width:1.5,dash:'dot'},hoverinfo:'skip'});
    P2(c,0,tr,'Years from today','Rate',{ye:{ticksuffix:'%'},xe:{range:[0,30]}});
    const r0=FL.price(p), r1=FL.price(p,{dy:sh}), cpn=FL.parCoupon(p)*100;
    const xs=r0.t;
    const bars=[{type:'bar',x:xs,y:r0.rate.map(v=>v*100),name:'Floater coupon today',marker:{color:rg(t.acc,.75)},hovertemplate:'%{y:.2f}%'},
      {x:xs,y:xs.map(()=>cpn),name:'Fixed bond coupon',mode:'lines',line:{color:t.c2,width:3,dash:'dash'},hovertemplate:'%{y:.2f}%'}];
    if(st.shift!==0) bars.push({x:xs,y:r1.rate.map(v=>v*100),name:'Floater coupon after shift',mode:'markers',marker:{size:7,color:t.ink,line:{color:t.surface,width:1}},hovertemplate:'%{y:.2f}%'});
    P2(c,1,bars,'Payment date (years from today)','Coupon, annual rate',{ye:{ticksuffix:'%'},xe:{range:[0,Math.min(30,st.N)+0.3]},bargap:0.12});
    const dfv=D[D.length-1];
    c.ro(ro('Current coupon',fpct(r0.rate[0]))+ro('Par fixed coupon',fx(cpn)+'%')+ro('Forward 5y to 5.5y',fx(FL.fwd(5,5.5,p.cv,0)*100)+'%')+ro('Discount factor at maturity',fx(dfv,4))+ro('Price',fx(r0.dirty,3)));
  }
};

/* ---------- lab 2: why the effects cancel ---------- */
LABSPEC.fcancel={
  title:'Why a floater has almost no rate duration',
  intro:'A plain floater pays the index plus the same spread it is discounted with. Move the curve and watch the two effects fight each other.',
  chips:[FREQ_CHIPS],
  sliders:[sld('N','Years to maturity',1,30,1,10,FYI),sld('shift','Shift the whole curve',-300,300,10,100,FBPS),sld('uf','Position in the coupon period',0,95,5,0,FPOS),sld('lag','Fixing lag',0,90,5,0,v=>v.toFixed(0)+' days')]
    .concat(curveSliders(),[sld('sd','Spread (coupon and discount)',0,400,5,100,FBP)]),
  plots:[310,310,310],
  captions:['Price change for the shift you chose. Discounting alone pushes the price one way. Re-projecting the coupons pushes it back.',
    'Price against a parallel shift. The floater is nearly flat. The fixed bond has the slope of its duration. The dashed line is the mistake: shift only the discounting and keep the coupons frozen.',
    'Effective duration of the same floater at every point in its coupon period. It starts near the time to the next reset and falls to zero as the reset arrives. The dot is where you are now.'],
  render(st,c){
    const t=c.t, p=FP(st), sh=st.shift/1e4, P0=FL.price(p).dirty;
    const fr=FL.price(p,{dy:sh,frozen:true}).dirty, full=FL.price(p,{dy:sh}).dirty, cpn=FL.parCoupon(p), fixedChg=FL.fixedPrice(p,cpn,sh)-FL.fixedPrice(p,cpn,0);
    wf(c,0,['Discounting<br>only','Coupons<br>re-projected','Net<br>change'],[fr-P0,full-fr,full-P0],['relative','relative','total'],'Price change per 100');
    const xs=[]; for(let b=-300;b<=300;b+=20) xs.push(b);
    P2(c,1,[
      {x:xs,y:xs.map(b=>FL.price(p,{dy:b/1e4}).dirty),name:'Floater',mode:'lines',line:{color:t.c1,width:3.5},hovertemplate:'%{y:.2f}'},
      {x:xs,y:xs.map(b=>FL.fixedPrice(p,cpn,b/1e4)),name:'Fixed bond at par',mode:'lines',line:{color:t.c2,width:2.5},hovertemplate:'%{y:.2f}'},
      {x:xs,y:xs.map(b=>FL.price(p,{dy:b/1e4,frozen:true}).dirty),name:'Floater, coupons frozen',mode:'lines',line:{color:t.c3,width:2.5,dash:'dash'},hovertemplate:'%{y:.2f}'},
      {x:[st.shift],y:[full],name:'Chosen shift',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}},hoverinfo:'skip'}
    ],'Parallel shift of the whole curve (bp)','Full price per 100',{ye:{ticksuffix:''},xe:{ticksuffix:' bp'}});
    const us=[]; for(let u=0;u<=99;u+=3) us.push(u);
    const durAt=u=>FL.effDur(FP(Object.assign({},st,{uf:u})));
    const P=1/p.m;
    P2(c,2,[
      {x:us,y:us.map(durAt),name:'Effective duration',mode:'lines',line:{color:t.c1,width:3.5},hovertemplate:'%{y:.3f} y'},
      {x:us,y:us.map(u=>P*(1-u/100)),name:'Time to next reset',mode:'lines',line:{color:t.muted,width:2,dash:'dash'},hovertemplate:'%{y:.3f} y'},
      {x:[st.uf],y:[FL.effDur(p)],name:'Now',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}},hoverinfo:'skip'}
    ],'Position in the coupon period (%)','Duration (years)',{ye:{ticksuffix:''},xe:{ticksuffix:'%'}});
    const a=FL.analysis(p), t1=FL.sched(p).t[0];
    c.ro(ro('Price',fx(P0,3))+ro('Effective duration',fx(a.eff,3)+' y',t.c1)+ro('Time to next reset',fx(t1,3)+' y')+ro('Frozen-coupon duration',fx(a.static,2)+' y',t.c3)+ro('Fixed bond duration',fx(FL.fixedDur(p,cpn),2)+' y')+ro('Floater DV01',fx(a.dv01,4)));
  }
};

/* ---------- lab 3: spread gap ---------- */
function calibSd(st,set){const p=FP(st), dm=Math.round(FL.solveDM(p,100)*1e4); set('sd',Math.max(-100,Math.min(400,dm)));}
LABSPEC.fgap={
  title:'Spread mismatch: floater = par floater + fixed gap stream',
  intro:'Split the note in two. One part is a par floater that pays index plus the discount spread. The other part is a fixed stream equal to the gap between the two spreads.',
  chips:[FREQ_CHIPS],
  sliders:[sld('N','Years to maturity',1,30,1,30,FYI),sld('sc','Coupon spread (what it pays)',-100,400,5,150,FBP),sld('sd','Discount spread (what the market asks)',-100,400,5,100,FBP),sld('uf','Position in the coupon period',0,95,5,50,FPOS),
    sld('L','Long-term rate',1,10,0.1,4,FPT),sld('slope','Slope: long minus short',-3,4,0.1,0,FPTS)],
  buttons:[{label:'Plain par floater',fn:(st,set)=>{set('sc',100);set('sd',100);}},{label:'Gap 50 bp',fn:(st,set)=>{set('sc',150);set('sd',100);}},{label:'Gap 65 bp',fn:(st,set)=>{set('sc',165);set('sd',100);}},{label:'Gap 200 bp',fn:(st,set)=>{set('sc',300);set('sd',100);}},{label:'Calibrate discount spread to par',fn:calibSd}],
  plots:[310,290,300,300],
  captions:['The price in two pieces. The axis starts near 100 so the small gap piece is visible.',
    'The same split for rate duration. The reset part is the floater\'s own small duration. The gap part is the fixed stream, worth its present value times the duration of an annuity.',
    'Duration against the size of the gap (coupon spread minus discount spread). A positive gap adds duration. A negative gap, a note priced below par, subtracts it.',
    'Duration against maturity for three gap sizes and yours. The gap stream gets longer, so duration climbs and then flattens.'],
  calc:true,
  render(st,c){
    const t=c.t, p=FP(st), d=FL.decomp(p), a=FL.analysis(p), gap=st.sc-st.sd;
    const lo=Math.min(d.price.pf,d.price.tot)-Math.max(4,Math.abs(d.price.gap)*0.6), hi=Math.max(d.price.pf,d.price.tot)+Math.max(4,Math.abs(d.price.gap)*0.5);
    wf(c,0,['Par<br>floater','Gap<br>stream','Price'],[d.price.pf,d.price.gap,d.price.tot],['absolute','relative','total'],'Full price per 100',{ye:{range:[lo,hi]}});
    wf(c,1,['Reset<br>part','Gap<br>stream','Total<br>duration'],[d.dur.pf,d.dur.gap,d.dur.total],['relative','relative','total'],'Duration (years)');
    const gs=[]; for(let g=-150;g<=300;g+=10) gs.push(g);
    const durGap=g=>FL.effDur(Object.assign({},p,{sc:p.sd+g/1e4}));
    P2(c,2,[
      {x:gs,y:gs.map(durGap),name:'Effective duration',mode:'lines',line:{color:t.c1,width:3.5},hovertemplate:'gap %{x} bp: %{y:.2f} y'},
      {x:[gap],y:[a.eff],name:'Your note',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}},hoverinfo:'skip'}
    ],'Gap: coupon spread minus discount spread (bp)','Duration (years)',{ye:{ticksuffix:''},xe:{ticksuffix:' bp'},shapes:[hl(0,t.line,'solid')]});
    const ns=[]; for(let n=1;n<=40;n++) ns.push(n);
    const durN=(n,g)=>FL.effDur(Object.assign({},p,{N:n,sc:p.sd+g/1e4}));
    const lines=[[0,'Gap 0 bp',t.muted],[50,'Gap 50 bp',t.c1],[200,'Gap 200 bp',t.c2]];
    const tr=lines.map(l=>({x:ns,y:ns.map(n=>durN(n,l[0])),name:l[1],mode:'lines',line:{color:l[2],width:2.5},hovertemplate:'%{y:.2f} y'}));
    tr.push({x:ns,y:ns.map(n=>durN(n,gap)),name:'Your gap ('+gap+' bp)',mode:'lines',line:{color:t.acc,width:3.5,dash:'dot'},hovertemplate:'%{y:.2f} y'});
    P2(c,3,tr,'Years to maturity','Duration (years)',{ye:{ticksuffix:''}});
    const dm=FL.solveDM(p,100);
    c.ro(ro('Price',fx(a.price,2))+ro('Effective duration',fx(a.eff,2)+' y',t.c1)+ro('PV of gap',fx(d.price.gap,2))+ro('Gap stream duration',fx(d.gapDur,1)+' y')+ro('Spread duration',fx(a.spread,1)+' y',t.c3)+ro('DV01',fx(a.dv01,3))+ro('Discount margin to par',fx(dm*1e4,0)+' bp'));
    c.calc('Duration ≈ (PV of gap ÷ price) × gap stream duration + reset part<br>'+
      '= (<b>'+fx(d.price.gap,2)+'</b> ÷ '+fx(a.price,2)+') × <b>'+fx(d.gapDur,1)+'</b> + <b>'+fx(d.dur.pf,2)+'</b> = <b>'+fx(d.dur.gap+d.dur.pf,2)+'</b> years (direct reprice: '+fx(a.eff,2)+')<br>'+
      'Rate duration is small. Spread duration ('+fx(a.spread,1)+' y) is a different number: it measures how the price reacts to the credit spread and it is large for a long floater.');
  }
};

/* ---------- lab 4: annuity helper ---------- */
LABSPEC.fannuity={
  title:'Annuity factor and the duration of a par bond',
  intro:'The present value of 1 paid each year for n years is the annuity factor. A bond priced at par has a modified duration equal to it.',
  sliders:[sld('y','Yield',0.5,15,0.25,6.25,FPT2),sld('n','Years',1,40,1,23,FYI)],
  plots:[290,290],
  captions:['Present value of 1 paid at the end of each year. The teal bars are the first n years, which make the annuity. The grey bars are the payments after year n, which together make the perpetuity that starts after year n.',
    'Annuity factor against the number of years. It rises with maturity and levels off at 1 ÷ yield, the value of a perpetuity. The dot is your choice.'],
  calc:true,
  render(st,c){
    const t=c.t, y=st.y/100, n=st.n, A=FL.annuity(y,n);
    const ys=[]; for(let k=1;k<=60;k++) ys.push(k);
    P2(c,0,[
      {type:'bar',x:ys.filter(k=>k<=n),y:ys.filter(k=>k<=n).map(k=>Math.pow(1+y,-k)),name:'Years 1 to n (annuity)',marker:{color:rg(t.c1,.85)},hovertemplate:'year %{x}: %{y:.3f}'},
      {type:'bar',x:ys.filter(k=>k>n),y:ys.filter(k=>k>n).map(k=>Math.pow(1+y,-k)),name:'After year n (delayed perpetuity)',marker:{color:rg(t.muted,.35)},hovertemplate:'year %{x}: %{y:.3f}'}
    ],'Year','Present value of 1',{ye:{ticksuffix:''},bargap:0.1});
    const ns=[]; for(let k=1;k<=60;k++) ns.push(k);
    P2(c,1,[
      {x:ns,y:ns.map(k=>FL.annuity(y,k)),name:'Annuity factor',mode:'lines',line:{color:t.c1,width:3.5},hovertemplate:'%{x} y: %{y:.2f}'},
      {x:ns,y:ns.map(()=>1/y),name:'Perpetuity 1 ÷ y',mode:'lines',line:{color:t.c2,width:2,dash:'dash'},hoverinfo:'skip'},
      {x:[n],y:[A],name:'Your choice',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}},hoverinfo:'skip'}
    ],'Years','Annuity factor = par bond duration',{ye:{ticksuffix:''}});
    c.ro(ro('Annuity factor',fx(A,2))+ro('Perpetuity 1 ÷ y',fx(1/y,2))+ro('Share of perpetuity reached',fx(A*y*100,0)+'%'));
    c.calc('(1 − (1 + y)<sup>−n</sup>) ÷ y = (1 − <b>'+fx(Math.pow(1+y,-n),4)+'</b>) ÷ '+fx(y,4)+' = <b>'+fx(A,3)+'</b><br>'+
      '1 ÷ y − (1 + y)<sup>−n</sup> ÷ y = '+fx(1/y,3)+' − '+fx(Math.pow(1+y,-n)/y,3)+' = <b>'+fx(A,3)+'</b> (perpetuity minus the perpetuity that starts after year n)<br>'+
      'Check: 6.25% and 23 years gives 12.03, 20 years gives 11.24, 30 years gives 13.40.');
  }
};

/* ---------- lab 5: cap, floor and multiplier ---------- */
const CAPREAL=(st,set)=>{set('N',30);set('L',5.3);set('slope',3);set('sc',100);set('cap',6.25);set('capOn','on');set('flOn','off');set('mult',1);set('mode','det');calibSd(st,set);};
LABSPEC.fcap={
  title:'Capped floater: a floater with a fixed bond hidden inside',
  intro:'The coupon is the smaller of the cap and index plus spread. Wherever the cap bites, that coupon is fixed in every rate scenario.',
  chips:[{k:'capOn',label:'Cap',v:'on',opts:[['on','On'],['off','Off']]},{k:'flOn',label:'Floor',v:'off',opts:[['on','On'],['off','Off']]},
    {k:'mode',label:'Value the cap with',v:'det',opts:[['det','Fixed forwards'],['opt','Option model']]},{k:'dyb',label:'Shift for duration',v:'1',opts:[['1','1 bp'],['10','10 bp'],['25','25 bp'],['50','50 bp']]}],
  sliders:[sld('N','Years to maturity',5,30,1,30,FYI),sld('L','Long-term rate',1,10,0.1,5.3,FPT),sld('slope','Slope: long minus short',-3,4,0.1,3,FPTS),
    sld('sc','Coupon spread',-100,400,5,100,FBP),sld('sd','Discount spread',-100,400,5,85,FBP),sld('cap','Cap level',1,12,0.05,6.25,FPT2),sld('fl','Floor level',0,8,0.05,1,FPT2),
    sld('mult','Multiplier on the index',-1,3,0.25,1,FMUL),sld('vol','Normal volatility (option model)',10,200,5,80,v=>v.toFixed(0)+' bp'),sld('shift','Scenario shift for the charts',25,300,25,100,FBP)],
  buttons:[{label:'Real case: 30y, cap 6.25%, calibrated',fn:CAPREAL},{label:'Calibrate discount spread to par',fn:calibSd},{label:'Switch the cap off, plain floater',fn:(st,set)=>{set('capOn','off');set('flOn','off');set('mult',1);set('sd',st.sc);}}],
  plots:[320,300,330,310,280],
  captions:['Coupon rate each period before and after the cap. Shaded periods are capped. Today\'s forwards plus the spread cross the cap and stay above it.',
    'The coupon paid if rates are down, unchanged or up by the scenario shift. When rates rise, every capped coupon stays at the cap and only the uncapped ones move. When rates fall, capped coupons drop below the cap. That asymmetry is the negative convexity.',
    'Price against a parallel shift. The capped note falls like a fixed bond when rates rise and gains little when rates fall, because coupons drop below the cap. That is negative convexity.',
    'Effective duration as the cap moves, plotted against the share of coupons that end up capped. More capped coupons means more fixed-bond behaviour.',
    'The same note measured with larger shifts. With a cap the measured duration falls as the shift grows, because the price curve bends. A plain floater gives the same answer for every shift size.'],
  calc:true,
  render(st,c){
    const t=c.t, p=FP(st), dyb=+st.dyb/1e4, sh=st.shift/1e4, r=FL.price(p), up=FL.price(p,{dy:sh}), dn=FL.price(p,{dy:-sh});
    const raw=r.raw.map(v=>v*100), paid=r.rate.map(v=>v*100);
    const tr=[{x:r.t,y:raw,name:'Index + spread, no cap',mode:'lines',line:{color:t.acc,width:2.5,dash:'dot'},hovertemplate:'%{y:.2f}%'},
      {x:r.t,y:paid,name:'Coupon paid',mode:'lines',line:{color:t.c1,width:3.5},hovertemplate:'%{y:.2f}%'}];
    let shapes=bands(r,t.acc,'capped').concat(bands(r,t.c3,'floored'));
    if(st.capOn==='on') shapes.push(hl(st.cap,t.c2,'dash'));
    if(st.flOn==='on') shapes.push(hl(st.fl,t.c3,'dash'));
    P2(c,0,tr,'Payment date (years from today)','Coupon, annual rate',{ye:{ticksuffix:'%'},xe:{range:[0,st.N+0.3]},shapes});
    const many=r.n>24;
    const sc3=[['Rates down',dn,t.c2],['Today',r,t.muted],['Rates up',up,t.c1]];
    const tr2=sc3.map(s=>many?{x:r.t,y:s[1].rate.map(v=>v*100),name:s[0],mode:'lines',line:{color:s[2],width:s[0]==='Today'?3:2,shape:'hv'},hovertemplate:'%{y:.2f}%'}:
      {type:'bar',x:r.t,y:s[1].rate.map(v=>v*100),name:s[0],marker:{color:rg(s[2],.8)},hovertemplate:'%{y:.2f}%'});
    P2(c,1,tr2,'Payment date (years from today)','Coupon, annual rate',{ye:{ticksuffix:'%'},xe:{range:[0,st.N+0.3]},bargap:0.15});
    const inst=fourInst(p);
    shiftLines(c,2,inst,[t.muted,t.c3,t.c1,t.c2]);
    const caps=[]; for(let k=3;k<=12.001;k+=0.25) caps.push(k);
    const pts=caps.map(k=>{const q=Object.assign({},p,{cap:k/100}), rr=FL.price(q); return {share:rr.n?rr.nCapped/rr.n*100:0,d:FL.effDur(q,dyb)};});
    const cur=r.n?r.nCapped/r.n*100:0;
    P2(c,3,[{x:pts.map(o=>o.share),y:pts.map(o=>o.d),name:'Duration as the cap moves',mode:'lines',line:{color:t.c1,width:3.5},hovertemplate:'%{x:.0f}% capped: %{y:.2f} y'},
      {x:[cur],y:[FL.effDur(p,dyb)],name:'Your cap',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}},hoverinfo:'skip'}],
      'Share of coupons that are capped (%)','Effective duration (years)',{ye:{ticksuffix:''},xe:{ticksuffix:'%',range:[0,100]}});
    const sz=[1,2,5,10,15,20,30,40,50,75,100], pf0=FL.plainFloater(p);
    P2(c,4,[{x:sz,y:sz.map(b=>FL.effDur(p,b/1e4)),name:'Your note',mode:'lines+markers',line:{color:t.c1,width:3.5},marker:{size:6},hovertemplate:'%{x} bp: %{y:.2f} y'},
      {x:sz,y:sz.map(b=>FL.effDur(pf0,b/1e4)),name:'Plain floater',mode:'lines',line:{color:t.muted,width:2.5,dash:'dash'},hovertemplate:'%{x} bp: %{y:.2f} y'}],
      'Size of the shift used to measure duration (bp)','Effective duration (years)',{ye:{ticksuffix:''},xe:{ticksuffix:' bp'}});
    const a=FL.analysis(p,dyb), dm=FL.solveDM(p,100);
    c.ro(ro('Price',fx(a.price,2))+ro('Effective duration',fx(a.eff,2)+' y',t.c1)+ro('Modified duration',fx(a.mod,2)+' y')+ro('Frozen-coupon duration',fx(a.static,2)+' y',t.c3)+ro('DV01',fx(a.dv01,3))+
      ro('Capped coupons',a.nCapped+' of '+a.nTotal+' ('+fx(a.yearsCapped,1)+' y)')+ro('PV of capped coupons, % of price',fx(a.capShare*100,0)+'%')+ro('Discount margin to par',fx(dm*1e4,0)+' bp'));
    // what happens if the cap is ignored at calibration and at revaluation
    const ign=Object.assign({},p,{cap:Infinity,floor:-Infinity,mult:1,vol:0,sd:p.sc}), ai=FL.analysis(ign,dyb);
    const withCap=Object.assign({},p,{sd:FL.solveDM(p,100)}), aw=FL.analysis(withCap,dyb);
    c.calc('Cap ignored (calibrate and revalue as a plain floater): price <b>'+fx(ai.price,2)+'</b>, duration <b>'+fx(ai.eff,2)+'</b> y<br>'+
      'Cap modelled and calibrated to par (discount margin '+fx(FL.solveDM(p,100)*1e4,0)+' bp): price <b>'+fx(aw.price,2)+'</b>, duration <b>'+fx(aw.eff,2)+'</b> y<br>'+
      'Ignoring the cap hides about <b>'+fx(ai.eff>0?aw.eff/ai.eff:0,0)+' times</b> the rate risk. The price looks the same at 100 either way, which is why the mistake is easy to miss.');
  }
};

/* ---------- lab 6: diagnostic ---------- */
LABSPEC.fdiag={
  title:'Why is my floater duration high? Diagnostic panel',
  intro:'Set up the note you are looking at. The panel removes one feature at a time and shows how much duration disappears, then lists what looks suspicious.',
  chips:[FREQ_CHIPS,{k:'tn',label:'Index tenor',v:'same',opts:[['same','Same as payment'],['1','12 months'],['0.25','3 months']]},
    {k:'capOn',label:'Cap',v:'on',opts:[['on','On'],['off','Off']]},{k:'leak',label:'Credit spread inside the forwards',v:'off',opts:[['off','No'],['on','Yes (mistake)']]}],
  sliders:[sld('N','Years to maturity',1,30,1,30,FYI),sld('uf','Position in the coupon period',0,95,5,50,FPOS),sld('L','Long-term rate',1,10,0.1,5.3,FPT),sld('slope','Slope: long minus short',-3,4,0.1,3,FPTS),
    sld('sc','Coupon spread',-100,400,5,100,FBP),sld('sd','Discount spread',-100,400,5,100,FBP),sld('cap','Cap level',1,12,0.05,6.25,FPT2),sld('mult','Multiplier on the index',-1,3,0.25,1,FMUL),sld('lag','Fixing lag',0,90,5,0,v=>v.toFixed(0)+' days')],
  buttons:[{label:'Plain floater',fn:(st,set)=>{set('capOn','off');set('mult',1);set('lag',0);set('tn','same');set('leak','off');set('sc',100);set('sd',100);}},{label:'Spread mismatch',fn:(st,set)=>{set('capOn','off');set('mult',1);set('lag',0);set('tn','same');set('leak','off');set('sc',150);set('sd',100);}},
    {label:'Capped note',fn:(st,set)=>{set('capOn','on');set('mult',1);set('lag',0);set('tn','same');set('leak','off');set('sc',100);set('sd',85);}},{label:'2 x index leveraged',fn:(st,set)=>{set('capOn','off');set('mult',2);set('sc',-400);set('lag',0);set('tn','same');set('leak','off');calibSd(st,set);}}],
  plots:[300,300,330],
  captions:['Duration of your note, then how it changes when each feature is removed. A bar to the right means the feature adds that much duration. A bar to the left means removing it would raise duration. Each bar changes one input only, so features that interact can give surprising bars.',
    'Effective duration of four instruments built on your inputs.',
    'Price against a parallel shift for the same four instruments. The slopes at zero are the durations.'],
  calc:true,
  render(st,c){
    const t=c.t, p=FP(st), a=FL.analysis(p), cz=FL.causes(p), d=FL.decomp(p), inst=fourInst(p);
    const L=cz.list.slice().sort((x,y)=>y.drop-x.drop);
    const lay=L2(t,{margin:{l:150,r:20,t:20,b:50},xaxis:A2(t,'Duration removed by switching the feature off (years)',{ticksuffix:''}),yaxis:A2(t,'',{ticksuffix:'',autorange:'reversed',tickfont:{color:t.ink,size:10}}),showlegend:false,hovermode:'closest'});
    if(L.length){
      c.plot(0,[{type:'bar',orientation:'h',y:L.map(x=>x.label),x:L.map(x=>x.drop),marker:{color:L.map(x=>x.drop>=0?t.c1:t.c2)},text:L.map(x=>fx(x.drop,2)),textposition:'outside',cliponaxis:false,hoverinfo:'skip'}],Object.assign(lay,{bargap:0.45}));
    } else {
      c.plot(0,[{type:'bar',orientation:'h',y:['Nothing special switched on'],x:[0],marker:{color:t.muted},hoverinfo:'skip'}],Object.assign(lay,{bargap:0.45}));
    }
    c.plot(1,[{type:'bar',x:['Plain<br>floater','Spread<br>mismatch','Your<br>note','Fixed<br>bond'],y:inst.dur,marker:{color:[t.muted,t.c3,t.c1,t.c2]},text:inst.dur.map(v=>fx(v,2)),textposition:'outside',cliponaxis:false,hoverinfo:'skip'}],
      L2(t,{margin:{l:62,r:14,t:26,b:56},xaxis:A2(t,'',{tickfont:{color:t.muted,size:10},tickangle:0}),yaxis:A2(t,'Duration (years)',{ticksuffix:''}),showlegend:false,hovermode:'closest'}));
    shiftLines(c,2,inst,[t.muted,t.c3,t.c1,t.c2]);
    const flags=[]; const fl=(ok,name,txt)=>flags.push('<div style="margin:5px 0"><span class="ro" style="display:inline-block;min-width:4.6em;text-align:center;color:'+(ok?'var(--c1)':'var(--c2)')+'"><b style="color:'+(ok?'var(--c1)':'var(--c2)')+'">'+(ok?'OK':'CHECK')+'</b></span> <b>'+name+'.</b> '+txt+'</div>');
    const gapBp=st.sc-st.sd;
    fl(Math.abs(gapBp)<10,'Spread mismatch',Math.abs(gapBp)<10?'Coupon and discount spread agree within 10 bp.':'Coupon spread is '+fx(gapBp,0)+' bp '+(gapBp>0?'above':'below')+' the discount spread. The gap stream carries '+fx(d.dur.gap,2)+' years of duration and the price is '+fx(a.price,1)+'.');
    const capOn=isFinite(p.cap);
    fl(!capOn||a.nCapped===0,'Cap',!capOn?'No cap in the model.':(a.nCapped===0?'Cap is set but no coupon reaches it on today\'s forwards.':a.nCapped+' of '+a.nTotal+' coupons are capped ('+fx(a.yearsCapped,1)+' years). Each one is a fixed coupon.'));
    fl(Math.abs(p.mult-1)<1e-9,'Multiplier',Math.abs(p.mult-1)<1e-9?'Multiplier is 1.':'Multiplier '+fx(p.mult,2)+' makes the coupon move '+fx(p.mult,2)+' times as much as the index. Leveraged floaters can have negative duration and inverse floaters large positive duration.');
    fl(!(p.tenor&&p.tenor>1/p.m+1e-9),'Index tenor',p.tenor&&p.tenor>1/p.m+1e-9?'The index tenor is longer than the payment period. The coupon follows a longer-dated rate.':'Index tenor equals the payment period.');
    fl(p.lagDays===0,'Fixing lag',p.lagDays===0?'No lag.':'A lag of '+p.lagDays+' days means the next coupon is already known in the last '+p.lagDays+' days before each reset.');
    fl(!p.leak,'Forward curve',p.leak?'The credit spread has been added to the forwards. The coupons then include it twice and the price jumps above par.':'Forwards come from the risk-free projection curve only.');
    const meas=a.static>a.eff*3&&a.eff<1.5;
    fl(!meas,'Which duration is reported',meas?'Effective duration is '+fx(a.eff,2)+' y but the frozen-coupon, modified and spread measures are '+fx(a.static,1)+', '+fx(a.mod,1)+' and '+fx(a.spread,1)+' y. If a report shows a number near those, it is not effective duration.':'Effective '+fx(a.eff,2)+' y, modified '+fx(a.mod,2)+' y, spread '+fx(a.spread,2)+' y.');
    const top=L.length?L[0]:null;
    c.ro(ro('Price',fx(a.price,2))+ro('Effective duration',fx(a.eff,2)+' y',t.c1)+ro('Modified',fx(a.mod,2)+' y')+ro('Frozen coupons',fx(a.static,2)+' y',t.c3)+ro('Spread duration',fx(a.spread,2)+' y')+ro('DV01',fx(a.dv01,3))+ro('Time to next reset',fx(a.toReset,2)+' y'));
    c.calc(flags.join('')+'<div style="margin-top:6px">'+(top&&top.drop>0.05?'Largest single cause: <b>'+top.label+'</b>, worth '+fx(top.drop,2)+' years.':'Nothing here adds more than a few hundredths of a year. Duration is about the time to the next reset.')+'</div>');
  }
};

initLabs(); buildFNav(); renderLabs(); onThemeChange(renderLabs);
