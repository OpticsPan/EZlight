/* EZLight geometric ray tracer. All distances are mm and all weights are lm.
 * Left out of the kernel deliberately: UI, file handling, proprietary SDKs. */
(function(root){
'use strict';
const eps=1e-7,rad=Math.PI/180,pi=Math.PI,INF=Infinity;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mov=(a,b,t)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const scale=(a,v)=>[a[0]*v,a[1]*v,a[2]*v];
const unit=a=>scale(a,1/Math.sqrt(dot(a,a)));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function matrix(o){
 const x=o.rx*rad,y=o.ry*rad,z=o.rz*rad;
 const a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z);
 return [[e*c,f*c,-d],[e*d*b-f*a,f*d*b+e*a,c*b],[e*d*a+f*b,f*d*a-e*b,c*a]];
}
function rot(m,v){return [m[0][0]*v[0]+m[1][0]*v[1]+m[2][0]*v[2],m[0][1]*v[0]+m[1][1]*v[1]+m[2][1]*v[2],m[0][2]*v[0]+m[1][2]*v[1]+m[2][2]*v[2]]}
const inv=(m,d)=>[dot(d,m[0]),dot(d,m[1]),dot(d,m[2])];
const sag=(r,q)=>r===0?0:q/(r+Math.sign(r)*Math.sqrt(Math.max(0,r*r-q)));
const origin=o=>[o.x,o.y,o.z];
const localToWorld=(o,v)=>add(origin(o),rot(matrix(o),v));
function random(seed){
 let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
}
function validate(model){
 const fail=msg=>{throw Error(msg)};
 if(!model||model.format!=='EZLight'||model.version!==1||typeof model.name!=='string'||model.name.length>100)fail('请选择有效的 EZLight v1 工程。');
 const os=model.objects,g=model.settings;
 if(!Array.isArray(os)||os.length>80||!g)fail('工程需包含设置，元件上限为 80 个。');
 const range=(v,l,h,int=false)=>Number.isFinite(v)&&v>=l&&v<=h&&(!int||Number.isInteger(v));
 if(!range(g.rays,1,1e7,true)||!range(g.seed,0,4294967295,true)||!range(g.depth,1,512,true)||!range(g.paths,0,1500,true))fail('检查追迹条数、种子、最大交互次数及显示光线数。');
 let ns=0,nd=0,cells=0;
 for(let i=0;i<os.length;i++){
  let o=os[i]; if(!o||typeof o.name!=='string'||o.name.length>70||typeof o.on!=='boolean')fail('元件格式无效');
  const err=s=>fail((o.name||'元件 '+(i+1))+' · '+s);
  const check=(k,l=.001,h=1e5,int=false)=>{if(!range(o[k],l,h,int))err(k+' 需要在 '+l+' 至 '+h+' 之间'+(int?'，且为整数':''))};
  for(let k of ['x','y','z','rx','ry','rz'])check(k,-1e6,1e6);
  if(!['lens','box','mla','source','mirror','parabola','screen','diffuser','absorber','stop'].includes(o.type))err('未知元件');
  if(['source','box','screen','mirror','absorber','diffuser'].includes(o.type)){check('w');check('h')}
  if(['lens','mla','box'].includes(o.type)){
   check('t');check('n',1,5);check('loss',0,100);
   if(typeof o.fresnel!=='boolean'||(o.type!=='box'&&typeof o.black!=='boolean'))err('介质属性格式无效');
  }
  if(o.type==='source'){
   check('cone',0,90);check('power',1e-8,1e10);
   if(!['lambert','flat','collimated'].includes(o.pattern)||!['disk','rect','point'].includes(o.shape))err('未知光源分布');
   if(o.on)ns++;
  }
  if(o.type==='screen'){check('nx',3,501,true);check('ny',3,501,true);if(o.on){nd++;cells+=o.nx*o.ny}}
  if(o.type==='mirror'||o.type==='parabola'){check('k',0,100);check('diffuse',0,100)}
  if(o.type==='parabola'){check('f');check('d');if(o.d>100*o.f)err('口径过大，请检查焦距')}
  if(o.type==='diffuser'){check('k',0,100);check('spread',0,90)}
  if(o.type==='stop'){check('d');check('outer');if(o.outer<=o.d)err('外径必须大于通光孔径')}
  if(o.type==='lens'){
   check('d');check('r1',-1e6,1e6);check('r2',-1e6,1e6);
   if([o.r1,o.r2].some(r=>r!==0&&Math.abs(r)<o.d/2))err('曲率半径绝对值必须不小于半口径，平面填 0');
   if(o.t+sag(o.r2,o.d**2/4)-sag(o.r1,o.d**2/4)<.0001)err('边缘厚度不足，请增大中心厚度或减小口径');
  }
  if(o.type==='mla'){
   check('pitch');check('cols',1,100,true);check('rows',1,100,true);check('r',-1e6,1e6);
   if(Math.abs(o.r)<o.pitch/Math.sqrt(2))err('子透镜曲率半径过小，无法覆盖方形单元');
   if(o.t<=sag(o.r,o.pitch**2/2)+.0001)err('阵列厚度小于单元矢高');
  }
 }
 if(!ns||!nd)fail('请至少启用一个光源和一个接收器。');
 if(cells>2000000)fail('接收器网格合计超出 200 万单元。');
 return true
}
function prepare(o,i){
 const q={...o,id:i,m:matrix(o),p:origin(o)};
 if(o.type==='mla'){q.w=o.pitch*o.cols;q.h=o.pitch*o.rows;q.edge=sag(o.r,o.pitch**2/2)}
 if(o.type==='lens'){q.radius=o.d/2;q.e1=sag(o.r1,q.radius**2);q.e2=o.t+sag(o.r2,q.radius**2)}
 return q
}
// Intersection of the ray with the vertex-facing sheet of a spherical cap.
// Compute both sphere roots: the closest root can belong to the wrong sheet.
function cap(p,d,z,r,cx,cy,hw,square,best){
 let dx=p[0]-cx,dy=p[1]-cy,dz=p[2]-z,a;
 if(!r){
  if(Math.abs(d[2])<1e-14)return;
  a=-dz/d[2]; if(a<=eps||a>=best.t)return;
  let x=dx+a*d[0],y=dy+a*d[1];
  if(x*x+y*y<=hw*hw+1e-10){best.t=a;best.n=[0,0,1];best.side=false}
  return;
 }
 let b=dx*d[0]+dy*d[1]+(dz-r)*d[2],c=dx*dx+dy*dy+dz*(dz-2*r),delta=b*b-c;
 if(delta<0)return;
 let s=Math.sqrt(delta),u=-b-(b>=0?s:-s),v=u===0?-b:c/u;
 for(let t of [Math.min(u,v),Math.max(u,v)]){
  if(t<=eps||t>=best.t)continue;
  let nz=dz+t*d[2]-r;
  if(nz*r>1e-8)continue;
  let x=dx+t*d[0],y=dy+t*d[1];
  if(square?(Math.abs(x)>hw+1e-9||Math.abs(y)>hw+1e-9):(x*x+y*y>hw*hw+1e-9))continue;
  best.t=t;best.n=unit([x,y,nz]);best.side=false;return
 }
}
function cell(x,pitch,n){return Math.max(0,Math.min(n-1,Math.floor(x/pitch+n/2)))}
function sagAt(o,x,y){
 let u=x-(cell(x,o.pitch,o.cols)+.5-o.cols/2)*o.pitch,v=y-(cell(y,o.pitch,o.rows)+.5-o.rows/2)*o.pitch;
 return sag(o.r,u*u+v*v)
}
function inside(o,pt){
 const [x,y,z]=inv(o.m,sub(pt,o.p));
 if(o.type==='lens'){
  const r2=x*x+y*y;
  return r2<=o.radius**2 && z>=sag(o.r1,r2)-eps && z<=o.t+sag(o.r2,r2)+eps
 }
 if(o.type==='mla'||o.type==='box'){
  return Math.abs(x)<=o.w/2 && Math.abs(y)<=o.h/2 && z>=(o.type==='mla'?sagAt(o,x,y):0)-eps && z<=o.t+eps
 }
 return false;
}
function arrayFront(o,p,d,h){
 let a=0,b=h.t;
 for(let i=0;i<3;i++){
  const lo=i===0?-o.w/2:i===1?-o.h/2:Math.min(0,o.edge),hi=i===0?o.w/2:i===1?o.h/2:Math.max(0,o.edge);
  if(Math.abs(d[i])<1e-15){if(p[i]<lo||p[i]>hi)return}
  else {let t=(lo-p[i])/d[i],s=(hi-p[i])/d[i];a=Math.max(a,Math.min(t,s));b=Math.min(b,Math.max(t,s))}
 }
 if(a>b+1e-9||b<=eps)return;
 const l=o.pitch;
 let col=cell(p[0]+a*d[0],l,o.cols),row=cell(p[1]+a*d[1],l,o.rows);
 // Traverse cells in entry order. No approximation of the cap by triangles.
 for(let k=0;k<o.rows+o.cols+2;k++){
  if(col<0||col>=o.cols||row<0||row>=o.rows)return;
  const x=(col+.5-o.cols/2)*l,y=(row+.5-o.rows/2)*l;
  cap(p,d,0,o.r,x,y,l/2,true,h);
  const tx=d[0]?(x+Math.sign(d[0])*l/2-p[0])/d[0]:INF,ty=d[1]?(y+Math.sign(d[1])*l/2-p[1])/d[1]:INF;
  if(Math.min(tx,ty)>Math.min(h.t,b)+1e-9)return;
  if(tx<=ty)col+=Math.sign(d[0]);if(ty<=tx)row+=Math.sign(d[1]);
 }
}
function hit(o,world,dir,limit=INF){
 const p=inv(o.m,sub(world,o.p)),d=inv(o.m,dir);
 let h={t:limit,n:null,side:false},q=o.type;
 if(q==='parabola'){
  // Local profile x²+y² = 4 f z. Check both roots for off-axis incidence.
  const a=d[0]*d[0]+d[1]*d[1],b=p[0]*d[0]+p[1]*d[1]-2*o.f*d[2],c=p[0]*p[0]+p[1]*p[1]-4*o.f*p[2];
  const delta=b*b-a*c;
  if(delta<0)return null;
  const u=-b-(b>=0?1:-1)*Math.sqrt(delta);
  for(const t of (a<1e-18?[-c/(2*b)]:[u/a,u?c/u:0])){
   if(!(t>eps&&t<h.t))continue;
   const x=p[0]+t*d[0],y=p[1]+t*d[1];
   if(x*x+y*y>o.d*o.d/4)continue;
   h.t=t;h.n=unit([x,y,-2*o.f])
  }
 }else if(q==='lens'){
  cap(p,d,0,o.r1,0,0,o.radius,false,h);cap(p,d,o.t,o.r2,0,0,o.radius,false,h);
  const a=d[0]**2+d[1]**2,b=p[0]*d[0]+p[1]*d[1],c=p[0]**2+p[1]**2-o.radius**2,disc=b*b-a*c;
  if(a>1e-18&&disc>=0)for(let t of [(-b-Math.sqrt(disc))/a,(-b+Math.sqrt(disc))/a]){
   let z=p[2]+t*d[2];
   if(t>eps&&t<h.t&&z>=o.e1-1e-9&&z<=o.e2+1e-9){h.t=t;h.n=unit([p[0]+t*d[0],p[1]+t*d[1],0]);h.side=true}
  }
 }else if(q==='mla'||q==='box'){
  if(q==='mla')arrayFront(o,p,d,h);
  for(let axis=0;axis<3;axis++){
   if(Math.abs(d[axis])<1e-15)continue;
   for(let sign of [-1,1]){
    if(axis===2&&sign===-1&&q==='mla')continue;
    let u=axis===0?sign*o.w/2:axis===1?sign*o.h/2:sign===1?o.t:0;
    let t=(u-p[axis])/d[axis];
    if(t<=eps||t>=h.t)continue;
    let x=p[0]+t*d[0],y=p[1]+t*d[1],z=p[2]+t*d[2];
    if(Math.abs(x)>o.w/2+1e-9||Math.abs(y)>o.h/2+1e-9||z>o.t+1e-9||z<(q==='mla'?sagAt(o,x,y):0)-1e-9)continue;
    h.t=t;h.n=[0,0,0];h.n[axis]=sign;h.side=axis!==2;
   }
  }
 }else{
  if(Math.abs(d[2])<1e-15)return null;
  let t=-p[2]/d[2];if(t<=eps||t>=h.t)return null;
  let x=p[0]+d[0]*t,y=p[1]+d[1]*t;
  if(q==='stop'){const r2=x*x+y*y;if(r2<o.d**2/4||r2>o.outer**2/4)return null}
  else if(Math.abs(x)>o.w/2||Math.abs(y)>o.h/2)return null;
  h.t=t;h.n=[0,0,1];h.x=x;h.y=y
 }
 if(!h.n)return null;
 h.n=rot(o.m,h.n);if(dot(h.n,dir)>0)h.n=scale(h.n,-1);
 h.o=o;return h
}
function direction(axis,cone,kind,rng){
 if(!cone||kind==='collimated')return axis.slice();
 const a=cone*rad,cs=kind==='lambert'?Math.sqrt(Math.max(0,1-rng()*Math.sin(a)**2)):1-rng()*(1-Math.cos(a));
 const ss=Math.sqrt(Math.max(0,1-cs*cs)),phi=2*pi*rng();
 const e=unit(Math.abs(axis[2])<.96?cross([0,0,1],axis):cross([0,1,0],axis));
 return mov(mov(scale(axis,cs),e,ss*Math.cos(phi)),cross(axis,e),ss*Math.sin(phi))
}
function emit(o,rng){
 let x=0,y=0;
 if(o.shape==='disk'){let r=Math.sqrt(rng())*o.w/2,a=2*pi*rng();x=r*Math.cos(a);y=r*Math.sin(a)}
 if(o.shape==='rect'){x=(rng()-.5)*o.w;y=(rng()-.5)*o.h}
 return {p:add(o.p,rot(o.m,[x,y,0])),d:direction(o.m[2],o.cone,o.pattern,rng)}
}
function fresnel(c,n1,n2){
 let r=n1/n2,q=1-r*r*(1-c*c);
 if(q<=0)return {R:1,tir:true,ct:0};
 let ct=Math.sqrt(q),s=(n1*c-n2*ct)/(n1*c+n2*ct),p=(n2*c-n1*ct)/(n2*c+n1*ct);
 return {R:.5*(s*s+p*p),ct,tir:false}
}
function interact(dir,normal,n1,n2,coat,rand){
 const c=Math.min(1,Math.max(0,-dot(normal,dir))),f=fresnel(c,n1,n2);
 if(f.tir||(coat&&rand()<f.R))return {d:unit(mov(dir,normal,2*c)),reflect:true,tir:f.tir};
 return {d:unit(mov(scale(dir,n1/n2),normal,n1/n2*c-f.ct)),reflect:false,tir:false};
}
const api={dot,add,sub,mov,scale,unit,cross,origin,matrix,rot,inv,sag,sagAt,localToWorld,random,validate,prepare,hit,emit,direction,fresnel,interact,inside};
root.EZ=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
