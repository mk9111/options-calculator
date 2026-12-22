// قراءة جدول الخيارات من صورة منصة Interactive Brokers داخل المتصفح.
// الصورة لا تُرسل إلى أي خادم: ملفات التعرف الضوئي في مجلد ocr.
const ChainReader=(()=>{
const NAMES={bid:'bid',ask:'ask',last:'last',delta:'delta',gamma:'gamma',theta:'theta',vega:'vega',volume:'vol',mark:'mark'};
const cy=w=>(w.bbox.y0+w.bbox.y1)/2,cx=w=>(w.bbox.x0+w.bbox.x1)/2;
const median=a=>a.length?[...a].sort((x,y)=>x-y)[a.length>>1]:0;

// كل عمود له عدد خانات عشرية ثابت في المنصة، فنستعيد الفاصلة إذا ضاعت
function value(text,col){
 let t=text.replace(/[Oo]/g,'0').replace(/[lI|]/g,'1').replace(/[()\s%,=:;]/g,'').replace(/[—–]/g,'-').replace(/\.$/,'');
 const k=/K$/i.test(t),m=/M$/i.test(t);t=t.replace(/[KM]$/i,'').replace(/^[+-]+/,'');
 if(!/^\d*\.?\d+$/.test(t))return null;
 const dot=t.includes('.');let v=+t,fixed=false;
 if(['bid','ask','last'].includes(col)){if(!dot){v/=100;fixed=true}}
 else if(col==='mark'){if(!dot){v/=10**(t.length>5?4:t.length>4?3:2);fixed=true}}
 else if(['delta','gamma','theta','vega'].includes(col)){if(!dot){v=+('0.'+t.slice(-3));fixed=true}if(v>=1)return null}
 else if(col==='iv'){if(!dot&&t.length>2){v/=10;fixed=true}}
 else if(k||m){
  v=Math.round(v*(k?1e3:1e6))}
 return{v,fixed};
}
function lines(words){
 const out=[];
 for(const w of [...words].sort((a,b)=>cy(a)-cy(b))){const l=out[out.length-1];l&&Math.abs(cy(w)-l.y)<(w.bbox.y1-w.bbox.y0)*.7+3?(l.w.push(w),l.y=(l.y*(l.w.length-1)+cy(w))/l.w.length):out.push({y:cy(w),w:[w]})}
 out.forEach(l=>l.w.sort((a,b)=>a.bbox.x0-b.bbox.x0));return out;
}
function header(ls){
 let best=null;
 for(const l of ls){
  const c=[];
  l.w.forEach((w,i)=>{const t=w.text.toLowerCase().replace(/[^a-z%]/g,''),p=(l.w[i+1]?.text||'').toLowerCase();let n=NAMES[t],e=w;
   if(t==='open'||t==='openint'){n='oi';if(/^int/.test(p))e=l.w[i+1]}
   else if(t==='tmv')n='tmv',/%/.test(p)&&(e=l.w[i+1]);
   else if(t==='iv'||t==='iv%'){n=/chn/.test(p)?'x':/cls/.test(p)?'x':'iv';if(/%|chn|cls/.test(p))e=l.w[i+1]}
   else if(t==='ivcls'||t==='ivchng')n='x';
   if(n)c.push({n,x0:w.bbox.x0,x1:e.bbox.x1})});
  if(!best||c.length>best.c.length)best={y:l.y,c};
 }
 return best&&best.c.length>=6?best:null;
}
function parse(words,W){
 words=words.filter(w=>w.text.trim());
 const ls=lines(words),h=header(ls),res={rows:{},call:0};
 const all=ls.map(l=>l.w);
 // الشريط العلوي: القيمة تحت العنوان مباشرة
 const under=(re)=>{for(const l of all)for(let i=0;i<l.length;i++){const s=l.slice(i,i+3).map(w=>w.text).join(' ');if(re.test(s)&&l[i-1]?.text!=='/'){const x=l[i].bbox.x0,y=cy(l[i]);
   const c=words.filter(w=>cy(w)>y+5&&cy(w)<y+W*.03&&Math.abs(w.bbox.x0-x)<W*.02&&/\d/.test(w.text)).sort((a,b)=>cy(a)-cy(b))[0];if(c)return c.text.replace(/[^\d.]/g,'')}}return null};
 const fp=(s,d)=>s?s.includes('.')||s.length<=d?+s:+(s.slice(0,-3)+'.'+s.slice(-3)):null;
 res.ivp=+under(/^52W IV P/i)||null;res.ivr=+under(/^52W IV R/i)||null;res.hv=fp(under(/^Hist Vol(?! C)/i),3);
 res.days=[];for(const l of all)l.forEach((w,i)=>{if(/^days$/i.test(w.text)&&/^\d+$/.test(l[i-1]?.text))res.days.push({d:+l[i-1].text,box:{x0:l[i-1].bbox.x0,x1:w.bbox.x1,y0:w.bbox.y0,y1:w.bbox.y1}})});
 if(!h)return res;
 const seen=new Set();let cut=h.c.length;h.c.some((c,i)=>c.n!=='x'&&seen.has(c.n)?(cut=i,true):(seen.add(c.n),false));
 const L=h.c.slice(0,cut),R=h.c.slice(cut);if(!R.length)return res;
 const z0=L[L.length-1].x1,z1=R[0].x0,mid=(z0+z1)/2;
 const cand=words.filter(w=>cy(w)>h.y+10&&cx(w)>z0&&cx(w)<z1&&/^\d{1,4}(\.\d+)?$/.test(w.text));
 let col=[];for(const a of cand){const g=cand.filter(b=>Math.abs(cx(b)-cx(a))<W*.008);if(g.length>col.length||g.length===col.length&&Math.abs(cx(a)-mid)<Math.abs(cx(col[0])-mid))col=g}
 const sx=median(col.map(cx));col=col.sort((a,b)=>cy(a)-cy(b)).map(w=>({k:+w.text,y:cy(w)}));col.x=sx;if(col.length<2)return res;
 const pitch=median(col.slice(1).map((r,i)=>r.y-col[i].y)),step=median(col.slice(1).map((r,i)=>r.k-col[i].k));
 col.forEach((r,i)=>{const a=col[i-1],b=col[i+1];if(a&&b&&!(r.k>a.k&&r.k<b.k)&&b.k>a.k)r.k=(a.k+b.k)/2;else if(!b&&a&&Math.abs(r.k-a.k)>step*4)r.k=a.k+step;else if(!a&&b&&Math.abs(r.k-b.k)>step*4)r.k=b.k-step});
 res.sx=col.x;res.top=h.y;
 for(const r of col){
  const row=res.rows[r.k]={call:{},put:{}};
  for(const w of words){if(Math.abs(cy(w)-r.y)>pitch*.2)continue;
   const side=cx(w)<z0+(z1-z0)*.2?'call':cx(w)>z1-(z1-z0)*.35?'put':null;if(!side)continue;
   const c=(side==='call'?L:R).reduce((a,b)=>Math.abs(b.x1-w.bbox.x1)<Math.abs(a.x1-w.bbox.x1)?b:a);
   if(Math.abs(c.x1-w.bbox.x1)>W*.022||['x','tmv','gamma','mark'].includes(c.n))continue;
   if(c.n==='theta'&&(c===L[0]||c===R[0]))continue; // عمود مقصوص عند طرف الجدول
   const v=value(w.text,c.n);if(v){row[side][c.n]=v.v;if(v.fixed)(row[side].fix??=[]).push(c.n)}}
 }
 return res;
}
let worker;
async function engine(progress){
 if(!worker)worker=(async()=>{
  if(!self.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='ocr/tesseract.min.js';s.onload=ok;s.onerror=()=>no(Error('load'));document.head.append(s)});
  const base=new URL('ocr',document.baseURI).href,w=await Tesseract.createWorker('eng',1,{workerPath:base+'/worker.min.js',corePath:base,langPath:base,logger:m=>engine.cb?.(m)});
  await w.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});return w})().catch(e=>{worker=null;throw e});
 engine.cb=progress;return worker;
}
async function read(file,progress){
 const w=await engine(progress),img=await createImageBitmap(file),k=Math.min(3,Math.max(1,3000/img.width));
 const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
 const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(img,0,0,c.width,c.height);
 const d=g.getImageData(0,0,c.width,c.height),p=d.data;let sum=0;
 const px=(x,y)=>{const i=(Math.round(y)*c.width+Math.round(x))*4;return[p[i],p[i+1],p[i+2]]};
 for(let i=0;i<p.length;i+=400)sum+=p[i]+p[i+1]+p[i+2];const dark=sum/(p.length/400)/3<110;
 const orig=new Uint8ClampedArray(p);
 for(let i=0;i<p.length;i+=4){let v=.3*p[i]+.59*p[i+1]+.11*p[i+2];if(dark)v=255-v;p[i]=p[i+1]=p[i+2]=v}
 g.putImageData(d,0,0);
 // قد يُسقط التعرف الضوئي الفاصلة (25.1K تصير 251K)، فنبحث عن النقطة في البكسلات: كتلة حبر في أسفل السطر فقط
 const dots=o=>{const t=o.text.replace(/[()]/g,'');if(!/^[-+—–]?\d{2,7}[KM%]?$/i.test(t))return o;
  const{x0,x1,y0,y1}=o.bbox,h=y1-y0,runs=[];let cur=null;
  for(let x=Math.max(0,x0-2);x<=Math.min(c.width-1,x1+2);x++){let top=-1;for(let y=y0;y<=y1;y++)if(p[(y*c.width+x)*4]<150){top=y;break}
   if(top<0)cur=null;else if(cur){cur.top=Math.min(cur.top,top);cur.x1=x}else runs.push(cur={top,x0:x,x1:x})}
  const i=runs.findIndex(q=>q.top>y0+h*.65&&q.x1-q.x0<h*.4);
  // نعدّ الأرقام الواقعة بعد النقطة من عرض الكتل
  if(i<1||i===runs.length-1||runs.filter(q=>q.top>y0+h*.65).length>1)return o;
  const n=runs.slice(0,i).length,all=runs.length-1;return all===t.length?{...o,text:t.slice(0,n)+'.'+t.slice(n)}:o};
 const r=await w.recognize(c),out=parse(r.data.words.map(dots),c.width);
 // التاريخ المختار: خلفيته ملونة بخلاف البقية
 const tint=o=>{let s=0,n=0;for(let x=o.x0;x<o.x1;x+=3)for(const y of [o.y0-6,o.y1+6]){const i=(Math.round(y)*c.width+Math.round(x))*4;s+=Math.max(orig[i],orig[i+1],orig[i+2])-Math.min(orig[i],orig[i+1],orig[i+2]);n++}return s/n};
 const t=out.days.map(x=>[x.d,tint(x.box)]).sort((a,b)=>b[1]-a[1]);out.day=t.length&&t[0][1]>(t[1]?.[1]??0)+6?t[0][0]:null;
 // سعر السهم: شارة داكنة داخل عمود Strike
 if(out.sx){const x=out.sx,W=c.width;let run=0,box=null;
  const dk=(u,y)=>{const i=(y*W+Math.round(u))*4;return orig[i]+orig[i+1]+orig[i+2]<240};
  for(let y=Math.round(out.top+20);y<c.height-40;y++){if(dk(x-W*.0245,y)&&dk(x+W*.0245,y))run++;else{if(run>W*.007&&run<W*.025){box=[y-run,y];break}run=0}}
  if(box&&!dark){const q=document.createElement('canvas'),bw=Math.round(c.width*.052),bh=box[1]-box[0]-4;q.width=bw*2+40;q.height=bh*2+40;const u=q.getContext('2d');u.fillStyle='#fff';u.fillRect(0,0,q.width,q.height);
   const z=u.getImageData(0,0,q.width,q.height);for(let y=20;y<20+bh*2;y++)for(let X=20;X<20+bw*2;X++){const sx=Math.round(x-bw/2+(X-20)/2),sy=Math.round(box[0]+2+(y-20)/2),i=(sy*c.width+sx)*4,j=(y*q.width+X)*4;z.data[j]=z.data[j+1]=z.data[j+2]=255-orig[i]}u.putImageData(z,0,0);
   await w.setParameters({tessedit_pageseg_mode:'7'});const s=(await w.recognize(q)).data.text.replace(/[^\d.]/g,'');await w.setParameters({tessedit_pageseg_mode:'6'});
   if(s)out.stock=s.includes('.')?+s:+s/100}}
 return out;
}
return{read};
})();
