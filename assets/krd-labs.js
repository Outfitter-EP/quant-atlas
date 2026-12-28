/* Key rate duration labs. Needs krd-core.js (KR), labkit.js and site.js. */
const KPT=v=>v.toFixed(1)+'%', KPTS=v=>FS1(v)+' pts', KBP=v=>v.toFixed(0)+' bp', KBPS=v=>(v>=0?'+':'')+v.toFixed(0)+' bp', KYI=v=>v.toFixed(0)+' y', KYH=v=>v.toFixed(1)+' y';
const KSETS={a:[0.5,1,2,3,5,7,10,15,20,30],b:[0.5,2,5,10,30],c:[0.5,2,5,10,20,30],h:[0.5,2,5,10,30]};
const KSCHIP={k:'ks',label:'Key rates',v:'a',opts:[['a','6M 1 2 3 5 7 10 15 20 30'],['b','6M 2 5 10 30'],['c','6M 2 5 10 20 30']]};
const kl=t=>t<1?Math.round(t*12)+'M':t+'Y';
const kmoney=(x,d)=>{const s=Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d||0,maximumFractionDigits:d||0}); return (x<0?'-':'')+s;};

function buildKNav(){
  const steps=ARTICLES.filter(a=>a.cat==='risk'&&a.step);
  document.querySelectorAll('.pathnav').forEach(el=>{
    const cur=+el.dataset.step;
    el.innerHTML='<span class="gl">Key rate path</span>'+steps.map(a=>'<a class="chip'+(a.step===cur?' on':'')+'" href="'+aurl(a)+'">'+a.step+' · '+a.short+'</a>').join('');
  });
  document.querySelectorAll('.nextrow[data-next]').forEach(el=>{
    const a=ARTICLES.find(x=>x.id===el.dataset.next);
    if(a){const l=document.createElement('div'); l.className='eyebrow'; l.textContent='Next step'; el.appendChild(l); el.appendChild(artCard(a));}
  });
}
const curveSl=()=>[sld('L','Curve level',1,10,0.1,5,KPT),sld('slope','Slope: long minus short',-3,4,0.1,0,KPTS),sld('curv','Hump around 3 years',-2,2,0.1,0,KPTS)];
function KM(st,o){
  return KR.mk(Object.assign({cv:{L:(st.L===undefined?5:st.L)/100,slope:(st.slope||0)/100,curv:(st.curv||0)/100},keys:KSETS[st.ks||'a'],dy:(st.dy===undefined?1:st.dy)/1e4},o||{}));
}
function tbl(head,rows,sumRow){
  return '<div class="tbl-wrap"><table class="tbl"><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+
    (sumRow?'<tr class="sum">'+sumRow.map(x=>'<td>'+x+'</td>').join('')+'</tr>':'')+'</tbody></table></div>';
}
const grid=(a,b,s)=>{const o=[]; for(let x=a;x<=b+1e-9;x+=s) o.push(+x.toFixed(6)); return o;};
const barOf=(c,x,y,name,col,extra)=>Object.assign({type:'bar',x,y,name,marker:{color:col},hovertemplate:'%{y:.4f}'},extra||{});

/* ---------- lab 1: the tent ---------- */
LABSPEC.ktent={
  title:'One key rate, one tent',
  intro:'Pick a key rate. Its tent says how much of the move reaches every other maturity. Pick a cash flow date and see which keys carry it.',
  chips:[KSCHIP],
  sliders:[sld('ki','Key rate to move (1 = shortest)',1,10,1,7,F0),sld('bump','Size of the move',5,100,5,50,KBP),sld('ct','Cash flow date',0.5,30,0.5,8,KYH)],
  plots:[300,300],
  captions:['Each line is one tent. The dashed line is the sum of all tents. It is 1 everywhere, so moving every key by the same amount is a parallel shift. Dots show the weights at your cash flow date.',
    'The zero curve before and after the move. Only the neighbourhood of the chosen key lifts.'],
  render(st,c){
    const t=c.t, m=KM(st,{}), keys=m.keys, n=keys.length, k=Math.min(st.ki,n)-1, ts=grid(0,32,0.25);
    const cols=[t.c3,t.c1,t.c2,t.acc,t.c3,t.c1,t.c2,t.acc,t.c3,t.c1];
    const tr=keys.map((_,j)=>({x:ts,y:ts.map(x=>KR.weight(keys,j,x)),name:kl(keys[j]),mode:'lines',line:{color:j===k?t.c1:rg(t.muted,.45),width:j===k?4:1.6},hovertemplate:'%{y:.2f}'}));
    tr.push({x:ts,y:ts.map(x=>keys.reduce((s,_,j)=>s+KR.weight(keys,j,x),0)),name:'Sum of all tents',mode:'lines',line:{color:t.acc,width:2.5,dash:'dash'},hoverinfo:'skip'});
    const w=keys.map((_,j)=>KR.weight(keys,j,st.ct)), act=w.map((v,j)=>[v,j]).filter(a=>a[0]>1e-9);
    tr.push({x:act.map(a=>st.ct),y:act.map(a=>a[0]),name:'Weights at the date',mode:'markers',marker:{size:11,color:t.acc,line:{color:t.surface,width:2}},hovertemplate:'%{y:.3f}'});
    P2(c,0,tr,'Maturity (years)','Weight',{xe:{range:[0,32]},ye:{range:[-0.05,1.15]},showlegend:false,margin:{l:62,r:14,t:12,b:56}});
    const b=st.bump/100, z=ts.map(x=>KR.zrate(x,m)*100), zb=ts.map(x=>z[ts.indexOf(x)]+KR.shift(m,k,st.bump/1e4,x)*100);
    P2(c,1,[{x:ts,y:z,name:'Before',mode:'lines',line:{color:t.muted,width:2.5},hovertemplate:'%{y:.2f}%'},
      {x:ts,y:zb,name:'After',mode:'lines',line:{color:t.c2,width:3.5},hovertemplate:'%{y:.2f}%'},
      {x:[keys[k]],y:[KR.zrate(keys[k],m)*100+b],name:'Key rate',mode:'markers',marker:{size:11,color:t.c1,line:{color:t.surface,width:2}},hoverinfo:'skip'}],
      'Maturity (years)','Zero rate',{ye:{ticksuffix:'%'},xe:{range:[0,32]}});
    c.ro(ro('Key rate',kl(keys[k]))+ro('Move','+'+st.bump+' bp')+ro('Move at '+st.ct+'y',fx(KR.shift(m,k,st.bump/1e4,st.ct)*1e4,1)+' bp'));
    c.calc('Cash flow at <b>'+st.ct+'y</b> is carried by: '+(act.length?act.map(a=>'<b>'+fx(a[0],3)+'</b> × '+kl(keys[a[1]])).join(' + '):'no key')+'<br>Weights add up to <b>'+fx(w.reduce((a,b2)=>a+b2,0),3)+'</b>');
  }
};

/* ---------- lab 2: step by step on a bond ---------- */
LABSPEC.kstep={
  title:'Key rate durations of a bond, step by step',
  intro:'Every number below comes from the same bond. Read the tables from top to bottom.',
  chips:[{k:'f',label:'Coupons per year',v:'1',opts:[['1','Annual'],['2','Semiannual']]},KSCHIP],
  sliders:[sld('T','Years to maturity',1,30,1,10,KYI),sld('cp','Coupon',0,10,0.5,5,KPT)].concat(curveSl(),[sld('dy','Size of the bump',1,50,1,1,KBP)]),
  plots:[290,290,290],
  captions:['Step 1. The cash flows (grey) and what they are worth today (teal).',
    'Step 2. Each cash flow carries a share of the duration. The long dates carry most. Dotted lines mark the key rates.',
    'Step 3. Those shares are handed to the nearest keys. The bars are the key rate durations. They add up to the parallel duration.'],
  calc:true,
  render(st,c){
    const t=c.t, f=+st.f, m=KM(st), keys=m.keys, cfs=KR.bond(st.T,st.cp/100,f), r=KR.krd(cfs,m), rs=KR.rows(cfs,m), dy=m.dy;
    const xs=rs.map(x=>x.t);
    P2(c,0,[barOf(c,xs,rs.map(x=>x.cf),'Cash flow',rg(t.muted,.55),{hovertemplate:'%{y:.2f}'}),barOf(c,xs,rs.map(x=>x.pv),'Present value',t.c1,{hovertemplate:'%{y:.2f}'})],
      'Payment date (years)','Per 100 face',{barmode:'overlay',xe:{range:[0,st.T+0.7]}});
    P2(c,1,[barOf(c,xs,rs.map(x=>x.contrib),'Share of duration',t.acc,{hovertemplate:'%{y:.3f} years'})],'Payment date (years)','Years of duration',
      {showlegend:false,xe:{range:[0,st.T+0.7]},shapes:keys.filter(k=>k<=st.T+0.7).map(k=>vl(k,rg(t.muted,.6)))});
    P2(c,2,[barOf(c,keys.map(kl),r.krd,'KRD',t.c1,{text:r.krd.map(x=>fx(x,2)),textposition:'outside',cliponaxis:false})],'Key rate','Years of duration',
      {showlegend:false,xe:{type:'category'},ye:{range:[Math.min(0,Math.min.apply(null,r.krd))*1.2,Math.max.apply(null,r.krd)*1.18]}});
    const t1=tbl(['Date','Cash flow','Zero rate','Discount factor','Present value','Share of duration'],rs.map(x=>[fx(x.t,f===1?0:1),fx(x.cf,2),fx(x.z*100,2)+'%',fx(x.df,6),fx(x.pv,4),fx(x.contrib,5)]),
      ['Total','','','',fx(r.P0,4),fx(rs.reduce((s,x)=>s+x.contrib,0),5)]);
    const used=keys.map((_,j)=>rs.some(x=>x.w[j]>1e-9));
    const ukeys=keys.map((k,j)=>j).filter(j=>used[j]);
    const t1b=tbl(['Date','Share'].concat(ukeys.map(j=>kl(keys[j]))),rs.map(x=>[fx(x.t,f===1?0:1),fx(x.contrib,5)].concat(ukeys.map(j=>x.w[j]>1e-9?(x.w[j]>0.9999?fx(x.contrib,5):fx(x.w[j],3)+' × '+fx(x.contrib,4)+' = <b>'+fx(x.w[j]*x.contrib,5)+'</b>'):'.'))),
      ['KRD',fx(rs.reduce((a,x)=>a+x.contrib,0),5)].concat(ukeys.map(j=>fx(KR.krdFromRows(rs,keys)[j],5))));
    const rows2=keys.map((k,j)=>{
      const up=KR.price(cfs,m,{k:j,dy}), dn=KR.price(cfs,m,{k:j,dy:-dy}), kd=KR.krdFromRows(rs,keys)[j];
      return [kl(k),fx(dn,4),fx(up,4),fx(r.krd[j],4),fx(kd,4),fx(r.kr01[j]*1e4,2)];
    });
    const t2=tbl(['Key rate','Price, key down','Price, key up','KRD by repricing','KRD from table 1','KR01 per 1m face'],rows2,['Sum','','',fx(r.sumKrd,4),fx(KR.krdFromRows(rs,keys).reduce((a,b)=>a+b,0),4),fx(r.sumKr01*1e4,2)]);
    c.ro(ro('Price',fx(r.P0,3))+ro('Parallel duration',fx(r.effDur,4))+ro('Sum of KRDs',fx(r.sumKrd,4)));
    c.calc('<b>Table 1.</b> Share of duration = date × present value ÷ (1 + zero rate) ÷ price. Split it between the two nearest keys by the tent weights, in table 1b.'+t1+
      '<b>Table 1b.</b> Where each share goes. Weight × share = the part given to that key. A dot means the key gets nothing from that date. Each column adds up to that key\'s KRD.'+t1b+
      '<b>Table 2.</b> KRD = (price with key down − price with key up) ÷ (2 × price × '+fx(st.dy,0)+' bp). KR01 is the money change for 1 bp on a 1 million face.'+t2+
      'Both ways give the same KRD. The repricing way needs no formula. The table way shows where each number comes from.');
  }
};

/* ---------- lab 3: four instruments ---------- */
LABSPEC.kinst={
  title:'Key rate risk of four instruments',
  intro:'All are on the same curve and sized at 100 million. The bars are KR01: money lost if that key rate rises 1 bp (gained if it falls).',
  chips:[{k:'f',label:'Coupons per year',v:'1',opts:[['1','Annual'],['2','Semiannual']]},{k:'ins',label:'Instrument',v:'bond',opts:[['zero','Zero coupon bond'],['bond','Coupon bond'],['swap','Receiver swap'],['frn','Floating rate note']]},
    {k:'fixd',label:'Swap fixing',v:'now',opts:[['now','Rate just fixed'],['before','Fixing due today']]}],
  sliders:[sld('T','Years to maturity',1,30,1,10,KYI),sld('cp','Coupon or fixed rate',0,10,0.5,5,KPT),sld('tau','Time to next reset (floater)',0.1,1,0.05,1,v=>v.toFixed(2)+' y')].concat(curveSl()),
  plots:[310,260],
  captions:['KR01 in money for 100 million. Teal loses when that rate rises. Pink gains when it rises.','The cash flows of the instrument. Pink flows are paid out.'],
  calc:true,
  render(st,c){
    const t=c.t, base={L:st.L,slope:st.slope,curv:st.curv,ks:'a'}, m=KM(base), N=100;
    let cfs, note;
    if(st.ins==='zero'){cfs=KR.zero(st.T,N); note='A zero coupon bond pays once. All its risk sits at its maturity and is shared by the two nearest keys.';}
    else if(st.ins==='bond'){cfs=KR.bond(st.T,st.cp/100,+st.f,N); note='A coupon bond is a bundle of zeros. The last payment is the biggest and carries most of the risk.';}
    else if(st.ins==='swap'){cfs=KR.swap(st.T,st.cp/100,N,st.fixd==='now',m,+st.f); note=st.fixd==='now'?'The floating leg is worth par after the fixing, plus its first coupon paid at the next payment date. That first coupon is known, so the floating leg acts like a zero at that date. Receiving fixed and paying that zero gives a negative bar at the first payment date: 1Y with annual payments, 6M with semiannual.':'The floating leg is worth par today. It has no rate risk, so the swap has the key rate profile of the fixed bond.';}
    else {cfs=KR.frn(st.tau,m,N); note='A floating note is a single payment at the next reset. It has risk only up to that date. After the reset the risk jumps back out to 1 year.';}
    cfs=KR.scale(cfs,1e6);
    const r=KR.krd(cfs,m), kr=r.kr01, keys=m.keys;
    P2(c,0,[{type:'bar',name:'KR01',x:keys.map(kl),y:kr,marker:{color:kr.map(v=>v>=0?t.c1:t.c2)},text:kr.map(v=>kmoney(v)),textposition:'outside',cliponaxis:false,hovertemplate:'%{y:,.0f} per bp'}],'Key rate','Money per bp',
      {showlegend:false,xe:{type:'category'},ye:{range:[Math.min(0,Math.min.apply(null,kr))*1.25,Math.max.apply(null,kr)*1.2],tickformat:','}});
    const ct=cfs.map(x=>x.t);
    P2(c,1,[{type:'bar',name:'Cash flow',x:ct,y:cfs.map(x=>x.cf/1e6),marker:{color:cfs.map(x=>x.cf>=0?t.c1:t.c2)},hovertemplate:'%{y:.2f}m'}],'Date (years)','Cash flow, millions',{showlegend:false,xe:{range:[-0.3,Math.max.apply(null,ct)+0.6]}});
    c.ro(ro('Value today',fx(r.P0/1e6,3)+'m')+ro('Total per bp',kmoney(r.dv01))+ro('Sum of KR01',kmoney(r.sumKr01)));
    c.calc(note+'<br>Value today <b>'+fx(r.P0/1e6,3)+'m</b>. KR01 total <b>'+kmoney(r.dv01)+'</b> per bp. In years of duration this is '+fx(r.effDur,3)+(st.ins==='swap'?'. Swaps are quoted in KR01, because the value is near zero and a percentage would blow up.':'.'));
  }
};

/* ---------- lab 4: bullet against barbell ---------- */
LABSPEC.kbb={
  title:'Bullet against barbell',
  intro:'Same value and same total duration. Different key rate profiles. Move the curve at the 2, 10 and 30 year keys and see who wins.',
  sliders:[sld('Tb','Bullet maturity',6,15,1,10,KYI),sld('Ts','Barbell short leg',1,5,1,2,KYI),sld('Tl','Barbell long leg',16,30,1,30,KYI),
    sld('s2','Move the 2Y key',-100,100,5,-10,KBPS),sld('s10','Move the 10Y key',-100,100,5,0,KBPS),sld('s30','Move the 30Y key',-100,100,5,10,KBPS)],
  buttons:[{label:'Parallel +50',fn:(st,set)=>{set('s2',50);set('s10',50);set('s30',50);}},{label:'Steepener',fn:(st,set)=>{set('s2',-10);set('s10',0);set('s30',10);}},
    {label:'Flattener',fn:(st,set)=>{set('s2',10);set('s10',0);set('s30',-10);}},{label:'Belly up',fn:(st,set)=>{set('s2',0);set('s10',25);set('s30',0);}}],
  plots:[290,290,280],
  captions:['Key rate durations of the two portfolios. Both add up to the same total.','Value change for the move you chose, by full repricing.','Value change as the 2s30s curve steepens or flattens by the same amount at both ends. The bullet does not care. The barbell loses when the curve steepens and gains when it flattens. The bend in the line is convexity.'],
  calc:true,
  render(st,c){
    const t=c.t, m=KR.mk({keys:KSETS.a,dy:1e-4}), keys=m.keys;
    const bul=KR.zero(st.Tb,100), Pb=KR.price(bul,m,null), Db=KR.krd(bul,m).effDur;
    const zs=KR.zero(st.Ts,100), zl=KR.zero(st.Tl,100), Ps=KR.price(zs,m,null), Pl=KR.price(zl,m,null), Ds=KR.krd(zs,m).effDur, Dl=KR.krd(zl,m).effDur;
    const ws=(Dl-Db)/(Dl-Ds), wl=1-ws;
    const bar=KR.combine(KR.scale(zs,ws*Pb/Ps/1),KR.scale(zl,wl*Pb/Pl/1)), rb=KR.krd(bul,m), rr=KR.krd(bar,m);
    P2(c,0,[barOf(c,keys.map(kl),rb.krd,'Bullet',t.c1),barOf(c,keys.map(kl),rr.krd,'Barbell',t.c2)],'Key rate','Years of duration',{barmode:'group',xe:{type:'category'}});
    const dys=keys.map(k=>k===2?st.s2/1e4:k===10?st.s10/1e4:k===30?st.s30/1e4:0);
    const pl=cf=>(KR.scenarioPrice(cf,m,dys)/KR.price(cf,m,null)-1)*100;
    const pb=pl(bul), pr=pl(bar);
    const fo=r=>-r.krd.reduce((s,d,j)=>s+d*dys[j],0)*100;
    P2(c,1,[{type:'bar',x:['Bullet','Barbell'],y:[pb,pr],marker:{color:[t.c1,t.c2]},text:[fx(pb,3)+'%',fx(pr,3)+'%'],textposition:'outside',cliponaxis:false,hoverinfo:'skip'}],'','Value change',
      {showlegend:false,ye:{ticksuffix:'%',range:[Math.min(0,pb,pr)*1.4-0.3,Math.max(0,pb,pr)*1.4+0.3]}});
    const xs=grid(-60,60,5), sc=x=>keys.map(k=>k===2?-x/1e4:k===30?x/1e4:0);
    P2(c,2,[{x:xs,y:xs.map(x=>(KR.scenarioPrice(bul,m,sc(x))/Pb-1)*100),name:'Bullet',mode:'lines',line:{color:t.c1,width:3}},
      {x:xs,y:xs.map(x=>(KR.scenarioPrice(bar,m,sc(x))/Pb-1)*100),name:'Barbell',mode:'lines',line:{color:t.c2,width:3}}],'2s30s steepening (bp at each end)','Value change',{xe:{ticksuffix:' bp'},ye:{ticksuffix:'%'}});
    c.ro(ro('Barbell mix',fx(ws*100,1)+'% '+st.Ts+'Y, '+fx(wl*100,1)+'% '+st.Tl+'Y')+ro('Total duration',fx(rb.effDur,3)+' vs '+fx(rr.effDur,3)));
    c.calc('First order from the key rate durations: bullet <b>'+fx(fo(rb),3)+'%</b>, barbell <b>'+fx(fo(rr),3)+'%</b><br>Full repricing: bullet <b>'+fx(pb,3)+'%</b>, barbell <b>'+fx(pr,3)+'%</b><br>The gap between the two lines is convexity. The key rate durations are first order only.');
  }
};

/* ---------- lab 5: choices that change the numbers ---------- */
const KINSTS={z10:['10 year zero coupon bond',f=>KR.zero(10)],b10:['10 year 5% bond',f=>KR.bond(10,0.05,f)],b30:['30 year 5% bond',f=>KR.bond(30,0.05,f)]};
LABSPEC.kchoice={
  title:'Same bond, different conventions',
  intro:'Key rate durations are a method, not a fact. Change one choice and watch the bars move. The sum stays equal to the parallel duration for every choice here.',
  chips:[{k:'ins',label:'Instrument',v:'b10',opts:[['z10','10Y zero'],['b10','10Y 5% bond'],['b30','30Y 5% bond']]},
    {k:'f',label:'Coupons per year',v:'1',opts:[['1','Annual'],['2','Semiannual']]},
    {k:'mode',label:'What is bumped',v:'zero',opts:[['zero','Zero rates'],['par','Par yields, rebuilt curve']]},
    {k:'comp',label:'Compounding',v:'annual',opts:[['annual','Annual'],['cont','Continuous']]},
    {k:'interp',label:'Between keys',v:'tent',opts:[['tent','Straight line on the zero rate'],['logdf','Straight line on log discount factor']]},
    {k:'diff',label:'Difference',v:'central',opts:[['central','Up and down'],['up','Up only']]}],
  sliders:[sld('dy','Size of the bump',1,200,1,1,KBP)],
  plots:[300,290],
  captions:['Teal: the default (zero rates, annual, straight line, up and down, 1 bp). Pink: your choices.','Total of the key rate durations against the size of the bump. The up and down version barely moves. One sided versions are off by half the convexity times the bump.'],
  calc:true,
  render(st,c){
    const t=c.t, inst=KINSTS[st.ins], cfs=inst[1](+st.f), keys=KSETS.a;
    const ref=KR.krd(cfs,KR.mk({keys,dy:1e-4})), mm=KR.mk({keys,dy:st.dy/1e4,mode:st.mode,comp:st.comp,interp:st.interp,diff:st.diff}), r=KR.krd(cfs,mm);
    P2(c,0,[barOf(c,keys.map(kl),ref.krd,'Default',t.c1),barOf(c,keys.map(kl),r.krd,'Your choices',t.c2)],'Key rate','Years of duration',{barmode:'group',xe:{type:'category'}});
    const xs=[1,2,5,10,25,50,100,150,200], S=d=>xs.map(x=>KR.krd(cfs,KR.mk({keys,dy:x/1e4,mode:st.mode,comp:st.comp,interp:st.interp,diff:d})).sumKrd);
    P2(c,1,[{x:xs,y:S('central'),name:'Up and down',mode:'lines+markers',line:{color:t.c1,width:3},marker:{size:6}},{x:xs,y:S('up'),name:'Up only',mode:'lines+markers',line:{color:t.c2,width:3},marker:{size:6}},
      {x:xs,y:S('down'),name:'Down only',mode:'lines+markers',line:{color:t.c3,width:2.5,dash:'dash'},marker:{size:6}}],'Size of the bump (bp)','Sum of the KRDs',{xe:{ticksuffix:' bp'}});
    c.ro(ro('Sum of KRDs',fx(r.sumKrd,4))+ro('Parallel duration',fx(r.effDur,4))+ro('Gap',fx(r.gap,4)));
    const bigK=r.krd.reduce((a,b,j)=>Math.abs(b)>Math.abs(r.krd[a])?j:a,0);
    c.calc(inst[0]+'. Largest bucket: <b>'+kl(keys[bigK])+'</b> with <b>'+fx(r.krd[bigK],4)+'</b> years.'+(st.mode==='par'?'<br>The 6M key shows 0 here: par yields sit on whole years, so a 6 month move has no par point to act on. With par yields the bond itself is near par at its own maturity, so it loads on one key only. A zero coupon bond is not, and its short keys turn negative.':'')+(st.comp==='cont'?'<br>Continuous compounding drops the 1 + zero rate in the denominator. Every number is bigger by that factor.':'')+(st.interp==='logdf'?'<br>Straight lines on log discount factors move the bump weights between keys, so the middle keys change. The total does not.':''));
  }
};

/* ---------- lab 6: hedging ---------- */
const KHP={frn:['Floater, 0.75y to reset',f=>KR.frn(0.75,KR.mk({}),100)],z12:['12 year zero coupon bond',f=>KR.zero(12,100)],b10:['10 year 5% bond',f=>KR.bond(10,0.05,f,100)],b30:['30 year 5% bond',f=>KR.bond(30,0.05,f,100)]};
const KHS={one:[10],two:[2,30],four:[0.5,2,5,10,30]};
const KSC=[['Parallel +50',[50,50,50,50,50]],['Steepener',[-25,-25,-8,8,25]],['Flattener',[25,25,8,-8,-25]],['Belly +30',[0,0,30,30,0]],['Short rally',[-40,-40,0,0,0]]];
LABSPEC.khedge={
  title:'Hedge by matching key rates',
  intro:'You hold 100 million of the instrument. Hedge with par bonds at the key maturities, chosen so every KR01 bar of the position and the hedge cancel.',
  chips:[{k:'f',label:'Coupons per year (position and par hedges)',v:'1',opts:[['1','Annual'],['2','Semiannual']]},{k:'pos',label:'Position and hedge bonds',v:'z12',opts:[['z12','12Y zero'],['b10','10Y bond'],['b30','30Y bond'],['frn','Floater']]},
    {k:'ht',label:'Hedge instrument type',v:'par',opts:[['par','Par bonds (pay coupons)'],['zero','Zero coupon bonds']]},
    {k:'hs',label:'Hedge maturities',v:'four',opts:[['one','10Y only'],['two','2Y and 30Y'],['four','6M 2Y 5Y 10Y 30Y']]}],
  sliders:[sld('s05','Move the 6M key',-100,100,5,-25,KBPS),sld('s2','Move the 2Y key',-100,100,5,-25,KBPS),sld('s5','Move the 5Y key',-100,100,5,-8,KBPS),sld('s10','Move the 10Y key',-100,100,5,8,KBPS),sld('s30','Move the 30Y key',-100,100,5,25,KBPS)],
  buttons:KSC.map(s=>({label:s[0],fn:(st,set)=>{set('s05',s[1][0]);set('s2',s[1][1]);set('s5',s[1][2]);set('s10',s[1][3]);set('s30',s[1][4]);}})),
  plots:[300,290],
  captions:['KR01 per bp for 100 million: money lost if that key rate rises 1 bp. Position (teal), hedge (amber), remainder after hedging (pink).','Value change under five curve moves, with and without the hedge, by full repricing.'],
  calc:true,
  render(st,c){
    const t=c.t, keys=KSETS.h, m=KR.mk({keys,dy:1e-4}), fq=+st.f, pos=KR.scale(KHP[st.pos][1](fq),1e6), kp=KR.krd(pos,m).kr01;
    const hed=KHS[st.hs].map(T=>(T<1||st.ht==='zero')?KR.zero(T,100):KR.bond(T,KR.parRate(T,m,fq),fq,100)), kh=hed.map(h=>KR.krd(h,m).kr01), h=KR.hedge(kp,kh);
    const hv=keys.map((_,j)=>h.x.reduce((s,x,i)=>s+x*kh[i][j],0));
    P2(c,0,[barOf(c,keys.map(kl),kp,'Position',t.c1,{hovertemplate:'%{y:,.0f}'}),barOf(c,keys.map(kl),hv,'Hedge',t.acc,{hovertemplate:'%{y:,.0f}'}),barOf(c,keys.map(kl),h.resid,'After hedging',t.c2,{hovertemplate:'%{y:,.0f}'})],
      'Key rate','Money per bp',{barmode:'group',xe:{type:'category'},ye:{tickformat:','}});
    const pnl=sh=>{
      const d=sh.map(x=>x/1e4), p0=KR.price(pos,m,null), up=KR.scenarioPrice(pos,m,d)-p0;
      const hp=h.x.reduce((s,x,i)=>s+x*(KR.scenarioPrice(hed[i],m,d)-KR.price(hed[i],m,null)),0);
      return [up,up+hp];
    };
    const sc=KSC.map(s=>pnl(s[1])), cur=pnl([st.s05,st.s2,st.s5,st.s10,st.s30]);
    const names=KSC.map(s=>s[0]).concat(['Your move']), all=sc.concat([cur]);
    P2(c,1,[barOf(c,names,all.map(a=>a[0]),'Unhedged',t.c1,{hovertemplate:'%{y:,.0f}'}),barOf(c,names,all.map(a=>a[1]),'Hedged',t.c2,{hovertemplate:'%{y:,.0f}'})],'','Value change',{barmode:'group',margin:{l:70,r:14,t:38,b:90},xe:{type:'category',tickfont:{size:10,color:t.muted}},ye:{tickformat:'.2s'}});
    c.ro(ro('Position per bp',kmoney(kp.reduce((a,b)=>a+b,0)))+ro('Left after hedge',kmoney(h.resid.reduce((a,b)=>a+Math.abs(b),0))+' abs'));
    c.calc((st.ht==='zero'?'Zero coupon hedges have no coupons, so each one adds a bar only at its own key.<br>':'Par bonds pay coupons, so each one also adds small bars at the shorter keys.<br>')+'Hedge face amount (negative = sell): '+KHS[st.hs].map((T,i)=>'<b>'+kl(T)+' '+fx(h.x[i]*100/1e6,1)+'m</b>').join(', ')+'<br>Your move: unhedged <b>'+kmoney(cur[0])+'</b>, hedged <b>'+kmoney(cur[1])+'</b>.<br>'+
      (st.hs==='four'?'With one hedge per key the first order risk is zero. What remains is convexity and moves between the keys.':'Fewer hedges than keys leave some key bars open. Those bars are the curve risk you still carry.'));
  }
};

initLabs(); buildKNav(); renderLabs(); onThemeChange(renderLabs);
