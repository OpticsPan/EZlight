/* Non-sequential Monte Carlo transport. Equal-flux photons; the first
   absorbing detector terminates each path. Roulette is used at interfaces. */
(function(root){
'use strict';
const E=root.EZ||require('./engine.js');
const {add,sub,unit,mov,scale,rot,dot,inv,random,prepare,emit,hit,interact,validate}=E;
function describe(s){
 let a=s.flux,lo=Infinity,hi=0,sx=0,sy=0,s2=0,q=0;
 const dx=s.w/s.nx,dy=s.h/s.ny,area=dx*dy*1e-6;
 for(let j=0;j<s.ny;j++)for(let i=0;i<s.nx;i++){
  let v=a[j*s.nx+i],x=(i+.5)*dx-s.w/2,y=(j+.5)*dy-s.h/2;
  lo=Math.min(lo,v);hi=Math.max(hi,v);q+=v;s2+=v*v;sx+=x*v;sy+=y*v
 }
 s.sum=q;s.cellArea=area;s.peak=hi/area;s.min=lo/area;s.avg=q/(s.w*s.h*1e-6);
 s.uniformity=q?lo/area/s.avg:0;s.cv=q?Math.sqrt(Math.max(0,s2*a.length/(q*q)-1)):0;
 s.cx=q?sx/q:0;s.cy=q?sy/q:0;s.rms=s.hits?Math.sqrt(Math.max(0,s.r2/q-(s.mx/q)**2-(s.my/q)**2)):0;
 if(q){s.cx=s.mx/q;s.cy=s.my/q}
 return s
}
function trace(model,progress,opts={}){
 validate(model);
 const g=model.settings,N=opts.rays||g.rays,rng=random(g.seed),list=model.objects.map(prepare).filter(o=>o.on);
 let power=0,detectors={},surfaces=[],sources=[],paths=[],hits=0,interactions=0,tir=0,reflections=0;
 let absorbed=0,escaped=0,cut=0,invalid=0,invalidRays=0;
 for(const o of list){
  if(o.type==='source'){power+=o.power;o.cum=power;sources.push(o);continue}
  surfaces.push(o);
  if(o.type==='screen'){
   let {id,w,h,nx,ny,name}=o;
   detectors[id]={id,w,h,nx,ny,name,flux:new Float64Array(nx*ny),angles:new Float64Array(90),hits:0,mx:0,my:0,r2:0};
  }
 }
 const solids=surfaces.filter(o=>['box','mla','lens'].includes(o.type));
 const weight0=power/N;
 const distance=Math.max(1,...list.map(o=>Math.hypot(...sub(o.p,sources[0].p))));
 let last=Date.now(),start=last;
 const takes=opts.paths===undefined?g.paths:opts.paths,interval=Math.max(1,Math.floor(N/120));
 for(let i=0;i<N;i++){
  if(progress&&i%interval===0&&Date.now()-last>75){progress(i/N);last=Date.now()}
  let src=sources[0];
  if(sources.length>1){let u=power*rng();src=sources.find(o=>o.cum>u)||sources.at(-1)}
  let {p,d}=emit(src,rng),medium=null,weight=weight0;
  for(const glass of solids)if(E.inside(glass,p))throw Error('光源“'+src.name+'”与“'+glass.name+'”相交，请在发光面与实体之间留出空气间隙');
  const path=i<takes?[p]:null;
  let reason='cut',screenId=null;
  for(let depth=0;depth<g.depth;depth++){
   let h=null;
   for(let j=0;j<surfaces.length;j++){
    const o=surfaces[j],h2=hit(o,p,d,h?h.t:Infinity);
    if(h2)h=h2;
   }
   if(!h){
    if(medium){invalid+=weight;invalidRays++;reason='invalid'}
    else{escaped+=weight;reason='escape'}
    if(path)path.push(mov(p,d,Math.max(.16*distance,distance-Math.hypot(...sub(p,src.p)))));
    break
   }
   const o=h.o,n=h.n;
   interactions++;
   p=mov(p,d,h.t);
   if(path)path.push(p);
   if(medium&&medium.loss>0){
    let prev=weight;weight*=Math.exp(-medium.loss*h.t);absorbed+=prev-weight;
    if(weight<=0){reason='absorbed';break}
   }
   if(o.type==='screen'){
    let s=detectors[o.id];
    const col=Math.min(s.nx-1,Math.max(0,Math.floor((h.x/o.w+.5)*s.nx)));
    const row=Math.min(s.ny-1,Math.max(0,Math.floor((h.y/o.h+.5)*s.ny)));
    s.flux[row*s.nx+col]+=weight;s.mx+=weight*h.x;s.my+=weight*h.y;s.r2+=weight*(h.x*h.x+h.y*h.y);
    const angle=Math.acos(Math.min(1,Math.abs(dot(o.m[2],d))))*180/Math.PI;
    s.angles[Math.min(89,Math.floor(angle))]+=weight;
    s.hits++;hits++;screenId=o.id;reason='detected';break
   }
   if(o.type==='stop'||o.type==='absorber'||(h.side&&o.black)){
    absorbed+=weight;reason='absorbed';break
   }
   if(o.type==='mirror'||o.type==='parabola'||o.type==='diffuser'){
    let before=weight;weight*=o.k*.01;absorbed+=before-weight;
    if(weight<=0){reason='absorbed';break}
    if(o.type==='mirror'||o.type==='parabola'){
     d=unit(mov(d,n,-2*dot(d,n)));reflections++;
     if(o.diffuse>0&&rng()<o.diffuse*.01)d=E.direction(n,90,'lambert',rng);
    }else{
     // Uniform solid angle about the transmitted direction, restricted to exit side.
     if(o.spread>0)for(let attempt=0;attempt<100;attempt++){
      const t=E.direction(d,o.spread,'flat',rng);if(dot(t,n)<0){d=t;break}
     }
    }
   }else{
    if(medium&&medium.id!==o.id){invalid+=weight;invalidRays++;reason='invalid';break}
    const outcome=interact(d,n,medium?o.n:1,medium?1:o.n,o.fresnel,rng);
    d=outcome.d;
    if(outcome.tir)tir++;
    if(outcome.reflect)reflections++;else medium=medium?null:o;
   }
  }
  if(reason==='cut')cut+=weight;
  if(path)paths.push({points:path,reason,screenId,source:src.id,weight});
 }
 let received=0;for(const s of Object.values(detectors)){describe(s);received+=s.sum}
 return {N,power,received,absorbed,escaped,cut,invalid,invalidRays,hits,interactions,tir,reflections,
  error:power-received-absorbed-escaped-cut-invalid,ms:Date.now()-start,detectors,paths,seed:g.seed}
}
function region(d,r){
 const [a,b,c,e]=r;
 let sum=0,sum2=0,min=Infinity,max=0;
 for(let j=b;j<=e;j++)for(let i=a;i<=c;i++){
  const v=d.flux[j*d.nx+i];sum+=v;sum2+=v*v;min=Math.min(min,v);max=Math.max(max,v)
 }
 const n=(c-a+1)*(e-b+1);
 return {w:(c-a+1)*d.w/d.nx,h:(e-b+1)*d.h/d.ny,count:n,sum,avg:sum/n/d.cellArea,min:min/d.cellArea,peak:max/d.cellArea,cv:sum?Math.sqrt(Math.max(0,sum2*n/sum**2-1)):null,uniformity:sum?min*n/sum:null}
}
function csv(d,r=null){
 const [left,bottom,right,top]=r||[0,0,d.nx-1,d.ny-1];
 const x=Array.from({length:right-left+1},(_,i)=>((i+left+.5)/d.nx-.5)*d.w);
 const lines=[['y_mm / x_mm (lx)',...x.map(v=>Number(v.toPrecision(11)))].join(',')];
 for(let j=top;j>=bottom;j--){
  const row=[Number((((j+.5)/d.ny-.5)*d.h).toPrecision(11))];
  for(let i=left;i<=right;i++)row.push(Number((d.flux[j*d.nx+i]/d.cellArea).toPrecision(12)));
  lines.push(row.join(','))
 }
 return lines.join('\r\n')+'\r\n'
}
function sweep(model,opts,progress){
 let {object,field,min,max,steps,detector,rays}=opts;
 if(!Number.isInteger(steps)||steps<2||steps>101||!Number.isFinite(min+max)||max<=min||typeof model.objects[object]?.[field]!=='number')throw Error('扫描区间或参数无效');
 const m=JSON.parse(JSON.stringify(model)),rows=[];
 for(let j=0;j<steps;j++){
  const value=min+(max-min)*j/(steps-1);
  m.objects[object][field]=value;
  const r=trace(m,null,{paths:0,rays}),s=r.detectors[detector];
  if(!s)throw Error('需要有效接收器');
  if(r.invalidRays)throw Error('扫描遇到不支持的介质重叠，请缩小扫描范围');
  rows.push({value,sum:s.sum,eff:s.sum/r.power,avg:s.avg,peak:s.peak,cv:s.cv,rms:s.rms,cut:r.cut});
  if(progress)progress((j+1)/steps)
 }
 return rows;
}
function intensity(s){
 const k=Math.PI/180;
 return Array.from(s.angles,(flux,i)=>{
  const omega=2*Math.PI*(Math.cos(k*i)-Math.cos(k*(i+1)));
  return {angle:i+.5,omega,flux,cd:flux/omega}
 })
}
function angularCSV(s){
 return ['theta_deg,solid_angle_sr,received_lm,azimuthal_average_cd',...intensity(s).map(a=>[a.angle,a.omega,a.flux,a.cd].join(','))].join('\r\n')+'\r\n'
}
Object.assign(E,{describe,trace,csv,sweep,intensity,angularCSV,region});
if(typeof module!=='undefined')module.exports=E;
})(globalThis);
