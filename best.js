// تاب "أفضل عقد": يدمج الصور المقروءة، يدقق الأرقام، ثم يرتب العقود.
{
const {$,num,pos,bs,implied,f,msg,set,wild,change,RATE}=Calc,KEY='opt-chain-v1';
// عزل الأرقام حتى لا ينقلب ترتيبها داخل النص العربي
const ltr=x=>'\u2066'+x+'\u2069',usd=v=>ltr(Calc.usd(v)),pct=(v,d)=>ltr(Calc.pct(v,d));
const COLS=[['bid','Bid',2],['ask','Ask',2],['delta','Delta',3],['theta','Theta',3],['vega','Vega',3],['vol','Volume',0],['oi','Open Int',0],['iv','IV %',1]];
let chain=null; // {day, at, rows:{strike:{call,put}}}
try{chain=JSON.parse(localStorage.getItem(KEY))}catch{}
const keep=()=>{try{chain?localStorage.setItem(KEY,JSON.stringify(chain)):localStorage.removeItem(KEY)}catch{}};
const med=a=>a.length?[...a].sort((x,y)=>x-y)[a.length>>1]:null;
// سعر الأمر على مضاعفات 0.05 إذا كانت أسعار العقد كذلك
const tick=(o,m)=>[o.bid,o.ask].every(v=>Math.abs(v*20-Math.round(v*20))<1e-6)?Math.floor(m*20+1e-6)/20:m;
const strikes=()=>Object.keys(chain.rows).map(Number).sort((a,b)=>a-b);
const side=()=>$('call').checked?'call':'put';
const mid=o=>o.bid>=0&&o.ask>0&&o.ask>=o.bid?(o.bid+o.ask)/2:null;

// سعر السهم من تعادل Put وCall، للتحقق من القراءة أو لتعويضها
function parity(rows,t){return med(Object.entries(rows).map(([k,r])=>{const c=mid(r.call),p=mid(r.put);return c&&p?c-p+k*Math.exp(-RATE*t):null}).filter(Boolean))}

function audit(){
 const S=num('stock',pos),D=num('days',pos);
 for(const c of [true,false]){const n=c?'call':'put',L=strikes().map(k=>({k,o:chain.rows[k][n]}));
  L.forEach(x=>{const m=mid(x.o);x.iv=S&&D&&m?implied(m,c,S,x.k,D/365,RATE,0):null});
  L.forEach((x,i)=>{const o=x.o,near=med(L.slice(Math.max(0,i-2),i+3).filter(y=>y!==x&&y.iv).map(y=>y.iv));o.flag=[];o.est=[];
   ['bid','ask'].forEach(q=>o[q]==null&&o.flag.push(q));
   if(mid(o)===null){if(!o.flag.length)o.flag.push('bid','ask');return}
   if(near&&(!x.iv||Math.abs(x.iv-near)>.07))o.flag.push('bid','ask');
   if(o.iv!=null&&x.iv&&Math.abs(o.iv/100-x.iv)>.07)o.flag.push('iv');
   const v=x.iv||near;if(!v||!S||!D)return;
   // القيم التي لم تُقرأ أو تخالف النموذج كثيرًا تُستبدل بالقيمة المحسوبة
   const g=bs(c,S,x.k,D/365,v,RATE,0),fill=(q,val,bad)=>{if(o[q]==null||!o.man?.[q]&&bad(o[q])){o[q]=val;o.est.push(q)}};
   fill('delta',+Math.abs(g.delta).toFixed(3),y=>Math.abs(y-Math.abs(g.delta))>.08);
   fill('theta',+Math.abs(g.theta).toFixed(3),y=>Math.abs(y/g.theta)<.5||Math.abs(y/g.theta)>1.8);
   if(o.iv==null)fill('iv',+(v*100).toFixed(1),()=>false);
  })}
}

const lamp=(v,g,y)=>v===null?null:g(v)?0:y(v)?1:2;
function score(k,o,S,D){
 const m=mid(o);if(m===null||!m)return null;
 const c=side()==='call',iv=o.iv/100,be=c?k+m:k-m,need=(c?be-S:S-be)/S,sig=iv*Math.sqrt(D/365);
 const sp=(o.ask-o.bid)/m*100,th=o.theta/m*100,d=o.delta;
 const L={delta:d<.3?2:d<.45||d>.7?1:0,spread:lamp(sp,v=>v<5,v=>v<=10),oi:o.oi==null?null:lamp(o.oi,v=>v>1000,v=>v>=300),theta:lamp(th,v=>v<1,v=>v<=2),vol:o.vol==null?null:lamp(o.vol,v=>v>500,v=>v>=100)};
 const clamp=v=>Math.max(0,Math.min(1,v));
 const P=[[30,L.delta===0?1-.8*Math.abs(d-.575):L.delta===1?(d<.45?.45+(d-.3)*2:.6):0],[20,L.spread===0?1-sp*.06:L.spread===1?.4:0],[15,L.oi===null?null:[1,.5,0][L.oi]],
  [15,L.theta===0?1-th*.3:L.theta===1?.4:0],[15,clamp(1-need/sig/1.2)],[5,L.vol===null?null:[1,.5,.1][L.vol]]].filter(x=>x[1]!==null);
 const pts=P.reduce((a,[w,v])=>a+w*v,0)/P.reduce((a,[w])=>a+w,0)*100;
 const later=(D>30)?[.05,0,-.05].map(x=>(bs(c,S*(1+x),k,(D-30)/365,iv,RATE,0).price-m)*100):null;
 return{k,o,m,be,need:need*100,sp,th,L,pts,cost:m*100,max:o.ask*100,later,itm:S===k?'عند المال ATM':(c?S>k:S<k)?'داخل المال ITM':'خارج المال OTM',red:Object.entries(L).filter(([n,v])=>v===2&&n!=='vol').length>0};
}
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const bdi=x=>{const e=document.createElement('bdi');e.textContent=x;return e};
const mix=(p,...a)=>{p.append(...a.map(x=>typeof x==='string'&&/^[-+$\d.]/.test(x)?bdi(x):x));return p};
const light=(i,n,v)=>{const l=el('li',['good','mid','bad'][i]),s=el('span');mix(s,n+' ',v||'');l.append(s);return l};

function reason(x,top){
 const a=[],L=x.L,c=side()==='call';
 a.push(L.delta===0?`Delta ${f(x.o.delta)} في النطاق المفضل، فيتحرك العقد جيدًا مع السهم`:x.o.delta>.7?`Delta ${f(x.o.delta)} عالية، فهو قريب من حركة السهم لكنه أغلى`:`Delta ${f(x.o.delta)} أقل من المفضل، فاحتمال نجاحه أضعف`);
 a.push(L.spread===0?`السبريد ضيق (${pct(x.sp)})`:`السبريد متوسط (${pct(x.sp)})`);
 if(L.oi!==null)a.push(L.oi===0?`العقود المفتوحة كثيرة (${x.o.oi.toLocaleString('en-US')})`:'العقود المفتوحة متوسطة');
 a.push(`يفقد نحو ${pct(x.th)} من سعره يوميًا`);
 let t='';if(top!==x){const d=x.cost-top.cost,n=x.need-top.need;
  t=d<0?`أرخص من الأول بنحو ${usd(-d)}، لكنه يحتاج حركة ${n>0?'أكبر':'مقاربة'} (${pct(Math.abs(x.need))} بدل ${pct(Math.abs(top.need))}).`:`أغلى من الأول بنحو ${usd(d)}، ${n<0?`مقابل نقطة تعادل أقرب (${pct(Math.abs(x.need))} بدل ${pct(Math.abs(top.need))})`:'دون ميزة واضحة في نقطة التعادل'}.`}
 return[a.join('، ')+'.',t];
}
function card(x,i,top,cap,D){
 const c=side()==='call',e=el('article','pick'),h=el('div','head');
 h.append(mix(el('h3'),['الأول: ','الثاني: ','الثالث: '][i],bdi(`${c?'Call':'Put'} ${x.k}`)),mix(el('p','verdict '+(x.pts>=75?'good':x.pts>=55?'mid':'bad')),bdi(`${Math.round(x.pts)}/100`)),el('p','hint',x.itm));e.append(h);
 const dl=el('dl');[['تكلفة العقد',usd(x.cost)],['من رأس المال',pct(x.cost/cap*100)],['أمر الشراء Limit',usd(tick(x.o,x.m))],['نقطة التعادل',usd(x.be)],['الحركة المطلوبة',(c?'+':'-')+pct(Math.abs(x.need))]].forEach(([a,b])=>{const d=el('div'),v=el('dd');v.append(bdi(b));d.append(el('dt','',a),v);dl.append(d)});e.append(dl);
 const [r,t]=reason(x,top),w=el('div','why'),p=el('p');p.append(el('b','','السبب: '),r);w.append(p);if(t)w.append(el('p','',t));e.append(w);
 const u=el('ul','lights');u.append(light(x.L.delta,'Delta',f(x.o.delta)),light(x.L.spread,'السبريد',pct(x.sp)),x.L.oi===null?light(1,'العقود المفتوحة غير متوفرة'):light(x.L.oi,'العقود المفتوحة',x.o.oi.toLocaleString('en-US')),light(x.L.theta,'التآكل اليومي',pct(x.th)));if(x.L.vol!==null)u.append(light(x.L.vol,'حجم اليوم',x.o.vol.toLocaleString('en-US')));e.append(u);
 if(x.later){const s=el('p','hint'),g=c?x.later:[...x.later].reverse(),z=v=>ltr((v>0?'+':'')+Calc.usd(v));mix(s,'بعد 30 يومًا للعقد الواحد: إذا تحرك السهم 5% معك ',bdi(z(g[0])),'، إذا بقي مكانه ',bdi(z(g[1])),'، إذا تحرك 5% ضدك ',bdi(z(g[2])),'.');s.style.marginBottom='12px';e.append(s)}
 const b=el('button','','افتح هذا العقد في الحاسبة');b.type='button';b.onclick=()=>{$('strike').value=x.k;$('prem').value=x.m.toFixed(2);$('bid').value=x.o.bid.toFixed(2);$('ask').value=x.o.ask.toFixed(2);$('iv').value=x.o.iv;change();$('tab-value').click();scrollTo(0,0)};e.append(b);return e;
}
function rank(){
 const cap=num('cap',pos),risk=num('risk',v=>v>0&&v<=100);
 set('capT',cap&&risk?`أقصى تكلفة للعقد الواحد: ${usd(cap*risk/100)}.`:'أدخل رأس المال وحد الصفقة.');
 $('empty').hidden=!!chain;$('found').hidden=$('rev').hidden=!chain;if(!chain)return;
 $('picks').replaceChildren();$('chainL').replaceChildren();$('chainT').replaceChildren();
 const S=num('stock',pos),D=num('days',pos);audit();
 const flags=strikes().reduce((n,k)=>n+chain.rows[k][side()].flag.length,0);set('revT',flags?`راجع الأرقام المقروءة (${flags} تحتاج مراجعة)`:'راجع الأرقام المقروءة');
 document.querySelectorAll('#gb input').forEach(e=>{const o=chain.rows[e.dataset.k]?.[side()];if(o){e.classList.toggle('flag',o.flag.includes(e.dataset.c));if(e!==document.activeElement)e.value=o[e.dataset.c]??''}});
 if(!S||!D||!cap||!risk){$('call3').className='verdict mid';return set('call3','أكمل سعر السهم والأيام المتبقية ورأس المال ليظهر الترشيح.')}
 const all=strikes().filter(k=>{const o=chain.rows[k][side()];return !o.flag.some(q=>q==='bid'||q==='ask')}).map(k=>score(k,chain.rows[k][side()],S,D)).filter(Boolean);
 if(!all.length){$('call3').className='verdict mid';return set('call3','لا توجد أسعار Bid وAsk بعد. أضف صورة الجدول التي تظهر فيها.')}
 const fit=all.filter(x=>!x.red),ok=fit.filter(x=>x.max<=cap*risk/100).sort((a,b)=>b.pts-a.pts),top=ok.slice(0,3);
 // حالة السلسلة كلها
 const iv=num('ivp',v=>v>=0&&v<=100),hi=num('p2',pos)??70,lo=num('p1',pos)??30,hv=num('hv',pos),E=$('earn').value,U=$('chainL'),N=[];
 const dl=D>=60&&D<=100?0:D>=45?1:2;U.append(light(dl,'المدة',ltr(D)+' يوم'));
 if(D<60)N.push('المدة أقل من 60 يومًا، والتآكل الزمني يتسارع كلما اقترب الانتهاء.');else if(D>100)N.push('المدة أكثر من 100 يوم، فالعقد أغلى وأبطأ حركة.');
 let wait=dl===2;
 if(iv!==null){const q=iv<lo?0:iv<=hi?1:2;U.append(light(q,'IV Percentile',pct(iv,0)));if(q===2){wait=true;const v=top[0]?.o.vega;N.push('العقود غالية نسبيًا: IV مرتفع مقارنة بالسنة الماضية.'+(v?` كل انخفاض 5 نقاط في IV يخسّر العقد الأول نحو ${usd(v*500)}.`:''))}}
 else U.append(light(1,'IV Percentile غير مدخل'));
 if(E){const [y,m,d]=E.split('-').map(Number),n=new Date(),left=Math.round((Date.UTC(y,m-1,d)-Date.UTC(n.getFullYear(),n.getMonth(),n.getDate()))/864e5),out=Math.max(0,D-30);
  if(left<0){U.append(light(1,'موعد الأرباح قديم'));N.push('موعد الأرباح المدخل مضى. أدخل الموعد القادم.')}
  else if(left<=out){wait=true;U.append(light(2,'الأرباح بعد',ltr(left)+' يوم'));N.push('إعلان الأرباح قبل موعد الخروج المقترح (قبل الانتهاء بنحو 30 يومًا). غالبًا ينخفض IV بعد الإعلان، فقد تخسر حتى لو تحرك السهم معك.')}
  else U.append(light(0,'الأرباح بعد',ltr(left)+' يوم'))}
 else U.append(light(1,'موعد الأرباح غير مدخل'));
 if(top[0]&&hv&&wild(top[0].o.iv,hv))N.push('HV أعلى من IV بكثير، فلا تعتبره دليلًا على أن العقود رخيصة.');
 if(top.some(x=>x.L.oi===null))N.push('عمود Open Int ناقص. أضف صورة ثانية بعد تمرير الجدول يمينًا.');
 const over=fit.length-ok.length;if(over)N.push(`استُبعدت عقود جيدة لأن سعرها فوق حد الصفقة: ${over}. ارفع الحد إذا أردت رؤيتها.`);
 if(top.length>1)N.push('العقود الثلاثة بدائل، فاختر واحدًا منها ولا تشترها معًا.');
 $('chainT').append(...N.map(x=>el('p','hint',x)));
 const good=top.length&&top[0].pts>=55;$('call3').className='verdict '+(!good?'bad':wait||!E||iv===null?'mid':'good');
 set('call3',!good?'لا يوجد عقد مناسب ضمن شروطك. جرّب تاريخ انتهاء آخر أو ارفع حد الصفقة.':wait?'الحكم: انتظر أو ادخل بحذر. هذه أفضل العقود المتاحة:':!E||iv===null?'ترشيح مبدئي: أكمل البيانات الناقصة.':'العقود مناسبة حسب المعايير:');
 if(good)$('picks').append(...top.map((x,i)=>card(x,i,top[0],cap,D)));
}
function grid(){
 if(!chain)return;const tr=el('tr');['Strike',...COLS.map(c=>c[1])].forEach(x=>tr.append(el('th','',x)));$('gh').replaceChildren(tr);
 $('gb').replaceChildren(...strikes().map(k=>{const r=el('tr'),h=el('th','',k);h.scope='row';r.append(h);COLS.forEach(([c,n])=>{const d=el('td'),i=el('input');i.inputMode='decimal';i.autocomplete='off';i.dataset.k=k;i.dataset.c=c;i.setAttribute('aria-label',`${n} ${k}`);
  i.oninput=()=>{const o=chain.rows[k][side()],v=parseFloat(i.value.replace(/[٠-٩]/g,q=>'٠١٢٣٤٥٦٧٨٩'.indexOf(q)).replace(/[٫,]/g,'.'));o[c]=v>=0?v:null;(o.man??={})[c]=true;rank();keep()};d.append(i);r.append(d)});return r}));
}
function merge(o){
 const n=Object.keys(o.rows);let fresh=!chain||o.day&&chain.day&&o.day!==chain.day;
 if(!fresh){const d=n.filter(k=>chain.rows[k]).map(k=>{const a=chain.rows[k].call.vega,b=o.rows[k].call.vega;return a&&b?Math.abs(a/b-1):null}).filter(x=>x!==null);if(!d.length||med(d)>.2)fresh=true}
 if(fresh)chain={day:o.day,rows:{}};chain.day=o.day||chain.day;
 for(const k of n){const t=chain.rows[k]??={call:{},put:{}};for(const s of ['call','put']){const {fix,...v}=o.rows[k][s];Object.assign(t[s],v)}}
 return fresh;
}
let working=false;
async function load(files){
 files=[...files].filter(x=>x.type.startsWith('image/'));if(!files.length||working)return;working=true;
 $('busy').hidden=false;$('pickShot').disabled=true;msg('msg6','');let err='',stock=null,fresh=false;
 for(let i=0;i<files.length;i++){
  const say=(t,v)=>{set('busyT',(files.length>1?`صورة ${i+1} من ${files.length}: `:'')+t);$('busyP').value=v};say('تجهيز أداة القراءة…',0);
  try{const o=await ChainReader.read(files[i],m=>m.status==='recognizing text'?say('قراءة الأرقام…',m.progress):say('تجهيز أداة القراءة…',m.progress||0));
   if(!Object.keys(o.rows).length){err='لم أجد جدول الخيارات في إحدى الصور. صوّر الجدول كاملًا مع صف العناوين Bid وAsk وعمود Strike.';continue}
   if(merge(o)){fresh=true;stock=null}stock=o.stock||stock;
   if(o.day)$('days').value=o.day;else if(fresh&&!chain.day)$('days').value='';
   if(o.ivp)$('ivp').value=o.ivp;if(o.hv)$('hv').value=o.hv;
  }catch(e){console.error(e);err='تعذرت قراءة الصورة. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.'}
 }
 if(chain){const D=num('days',pos)||60,est=parity(chain.rows,D/365);
  if(stock&&est&&Math.abs(stock/est-1)>.04)stock=null;
  if(stock)$('stock').value=stock;else if(est){$('stock').value=est.toFixed(2);err=err||'سعر السهم تقديري من أسعار العقود، فقارنه بالمنصة.'}
  else if(fresh){$('stock').value='';err=err||'لم أجد سعر السهم. أدخله يدويًا.'}
  if(!$('days').value)err=err||'لم أعرف تاريخ الانتهاء المختار. أدخل الأيام المتبقية.';
  grid();change();keep();if(document.querySelector('#gb .flag'))$('rev').open=true;
  if(!Object.values(chain.rows).some(r=>mid(r.call)||mid(r.put)))err='هذه الصورة لا تحتوي على Bid وAsk. أضف الصورة الأولى للجدول أيضًا.';
 }
 msg('msg6',err);$('busy').hidden=true;$('pickShot').disabled=false;working=false;
}
$('pickShot').onclick=()=>$('shot').click();$('openShot').onclick=()=>{$('tab-best').click();$('shot').click()};
$('shot').onchange=e=>{const l=[...e.target.files];e.target.value='';load(l)};
const dz=$('drop');dz.ondragover=e=>{e.preventDefault();dz.classList.add('over')};dz.ondragleave=()=>dz.classList.remove('over');dz.ondrop=e=>{e.preventDefault();dz.classList.remove('over');load(e.dataTransfer.files)};
addEventListener('paste',e=>{const l=[...e.clipboardData.files];if(l.some(x=>x.type.startsWith('image/'))){e.preventDefault();$('tab-best').click();load(l)}});
$('wipe').onclick=()=>{chain=null;keep();msg('msg6','');rank()};
addEventListener('calc',rank);grid();rank();
}
