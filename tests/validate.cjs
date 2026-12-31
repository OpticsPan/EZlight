/* Independent reference values for analytic optics and integration tests. Node 18+. */
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
const M=require('../app/models'),E=require('../app/trace'),o=M.object,pi=Math.PI,rad=pi/180;
const folder=path.join(__dirname,'..','work','test');fs.mkdirSync(folder,{recursive:true});
const out={tests:[],convergence:[],examples:[]};
function check(name,value,target,limit,unit=''){
 const error=Math.abs(value-target);assert.ok(error<=limit,name+': '+value+' vs '+target+' (tol '+limit+')');
 out.tests.push({name,value,target,limit,unit,error});console.log('PASS',name,value.toPrecision(9),unit)
}
const yes=(name,v)=>check(name,+!!v,1,0);
function trace(m,n,paths=0){
 const r=E.trace(m,null,{rays:n,paths});
 assert.ok(Math.abs(r.error)/r.power<1e-8);assert.ok(!r.invalidRays);
 for(let s of Object.values(r.detectors)){
  assert.ok(Math.abs(s.sum-s.avg*s.w*s.h*1e-6)<1e-7);
  assert.ok(Math.abs(E.intensity(s).reduce((a,b)=>a+b.cd*b.omega,0)-s.sum)<1e-6)
 }
 return r;
}
const point=o('source',{w:1,power:100,pattern:'collimated',shape:'point'});
const screen=o('screen',{w:20,h:20,nx:21,ny:21,z:90});
const model=(...items)=>M.make('validation',items);
const plane=trace(model(point,screen),1000);
check('平行点束整体通量',plane.received,100,1e-9,'lm');
check('接收器平均照度',plane.detectors[1].avg,250000,1e-6,'lx');
check('中心网格照度',plane.detectors[1].peak,100/(.020/21)**2,1e-4,'lx');
check('法向单界面菲涅耳反射率',E.fresnel(1,1,1.5).R,.04,1e-14);
for(let degrees of [5,30,55,82]){
 const a=rad*degrees,d=[Math.sin(a),0,Math.cos(a)];
 const ray=E.interact(d,[0,0,-1],1,1.5,false,()=>.5);
 check('斯涅尔定律 '+degrees+'°',Math.asin(ray.d[0])/rad,Math.asin(Math.sin(a)/1.5)/rad,1e-10,'°')
}
yes('玻璃至空气 45° 全反射',E.interact([Math.SQRT1_2,0,Math.SQRT1_2],[0,0,-1],1.5,1,false,()=>.5).tir);
const slab=o('box',{z:10,w:30,h:30,n:1.5,t:30,loss:.04,fresnel:false});
check('平板 Beer–Lambert 衰减',trace(model(point,slab,screen),5000).received,100*Math.exp(-1.2),1e-8,'lm');
const plate={...slab,loss:0,fresnel:true};
check('平行玻璃板含多次内反射',trace(model(point,plate,screen),300000).received,100*.96/1.04,.18,'lm');
const tilted=o('source',{power:100,shape:'point',pattern:'collimated',ry:20});
const plate2={...slab,w:120,loss:0};
let trans=trace(model(tilted,plate2,{...screen,w:100}),10,1);
check('斜入射平板光线截距',trans.detectors[2].cx,60*Math.tan(20*rad)+30*Math.tan(Math.asin(Math.sin(20*rad)/1.5)),1e-8,'mm');
check('45° 折转镜效率',trace(M.examples[2],25000).received/60,.97,1e-11);
const par=M.clone(M.examples[7]);par.objects[0].shape='point';
const beam=trace(par,25000,20);
check('抛物面焦点出射通量',beam.received,95,1e-8,'lm');
check('抛物面轴向准直',beam.detectors[2].angles[0],95,1e-7,'lm');
const h0=E.hit(E.prepare(o('lens',{z:10,d:20,r1:30,t:7}),0),[6,0,0],[0,0,1]);
check('球面交点矢高',h0.t,10+30-Math.sqrt(864),1e-10,'mm');
const mla=E.prepare(o('mla',{pitch:2,rows:5,cols:5,r:6,z:10}),0);
const ha=E.hit(mla,[2.2,2.3,0],[0,0,1]);
check('微透镜阵列非中心单元求交',ha.t,10+6-Math.sqrt(36-.13),1e-10,'mm');
const rand=E.random(3119);let maxerr=0;
for(let j=0;j<1500;j++){
 const p=[8*rand()-4,8*rand()-4,9.95],d=E.unit([rand()-.5,rand()-.5,.3+rand()]),h=E.hit(mla,p,d);
 assert.ok(h);
 const f=t=>{let x=p[0]+t*d[0],y=p[1]+t*d[1];x-=2*Math.round(x/2);y-=2*Math.round(y/2);return p[2]+t*d[2]-16+Math.sqrt(36-x*x-y*y)};
 let lo=0,hi=1;
 for(let k=0;k<52;k++){let mid=(lo+hi)/2;if(f(mid)<0)lo=mid;else hi=mid}
 maxerr=Math.max(maxerr,Math.abs((lo+hi)/2-h.t))
}
check('1500 条斜光线阵列求交与独立二分解的最大差',maxerr,0,2e-10,'mm');
const stop=trace(model({...point,shape:'disk',w:20},o('stop',{z:20,outer:40,d:10}),{...screen,w:50,h:50}),200000);
check('均匀圆光束过圆孔',stop.received,25,.4,'lm');
const lambert=M.examples[4],reference=100*4/pi*Math.atan(1/Math.sqrt(2))/Math.sqrt(2);
for(const N of [5000,50000,500000,2000000]){
 const r=trace(lambert,N);
 out.convergence.push({N,actual_lm:r.received,reference_lm:reference,relative_error:r.received/reference-1});
 if(N===2000000)check('朗伯点源平行正方形解析积分',r.received,reference,.15,'lm')
}
const lis=trace(M.examples[8],1000000).detectors[1];
let ang=E.intensity(lis),sum2=0,norm=0;
for(let i=0;i<75;i+=5){
 const solid=2*pi*(Math.cos(i*rad)-Math.cos((i+5)*rad));
 const theory=150*(Math.sin((i+5)*rad)**2-Math.sin(i*rad)**2)/Math.sin(75*rad)**2/solid;
 const observed=ang.slice(i,i+5).reduce((s,k)=>s+k.flux,0)/solid;
 sum2+=(observed-theory)**2;norm+=theory**2
}
check('朗伯配光 5° 环带归一化 L2 误差',Math.sqrt(sum2/norm),0,.018);
const both=trace(model({...screen,z:50},point,{...screen,z:40}),5000);
check('非序列最近接收面优先',both.detectors[2].sum,100,1e-8,'lm');
check('后方接收器遮挡',both.detectors[0].sum,0,0,'lm');
const pair=trace(model(point,{...point,power:50,x:3},screen),20000);
check('双光源总通量',pair.received,150,1e-7,'lm');
check('双光源权重质心',pair.detectors[2].cx,1,.05,'mm');
const a=trace(M.examples[0],15000,0),b=trace(M.examples[0],15000,70);
assert.deepEqual(a.detectors[2].flux,b.detectors[2].flux);
yes('固定种子与视图数量独立',true);
const rows=E.sweep(M.examples[2],{object:1,field:'k',min:80,max:100,steps:5,detector:2,rays:2000});
check('参数扫描反射率',Math.max(...rows.map(x=>Math.abs(x.eff-x.value*.01))),0,1e-10);
assert.throws(()=>E.validate(model(point,o('lens',{d:80,r1:8}),screen)));
yes('无效几何拒绝',true);
assert.throws(()=>trace(model({...point,z:12},slab,screen),1),/间隙/);
yes('光源置于实体内部时阻止追迹',true);
const uniform={nx:3,ny:3,cellArea:1e-6,w:3,h:3,flux:[0,1,1,0,1,1,0,1,1]};
check('框选区域去除暗边均匀度',E.region(uniform,[1,0,2,2]).uniformity,1,1e-12);
check('框选区域照度',E.region(uniform,[1,0,2,2]).avg,1e6,1e-8,'lx');
assert.equal(E.csv(uniform,[1,0,2,2]).trim().split('\r\n')[0],'y_mm / x_mm (lx),0,1');
for(const [i,v] of M.examples.entries()){
 let file=path.join(__dirname,'..','examples','0'+(i+1)+' '+v.name+'.ezl');
 const onDisk=JSON.parse(fs.readFileSync(file,'utf8'));
 assert.deepEqual(onDisk,v);
 let r=trace(onDisk,v.settings.rays,12);assert.ok(r.received>0);
 const s=Object.values(r.detectors)[0];
 const csv=E.csv(s).trim().split('\r\n').slice(1);
 const value=csv.reduce((sum,row)=>sum+row.split(',').slice(1).reduce((v,t)=>v+Number(t),0)*s.cellArea,0);
 assert.ok(Math.abs(value-s.sum)<1e-6);assert.equal(csv.length,s.ny);
 out.examples.push({name:v.name,N:r.N,power_lm:r.power,received_lm:r.received,efficiency:r.received/r.power,absorption:r.absorbed,escaped:r.escaped,cut:r.cut,invalid:r.invalid,residual:r.error,average_lx:s.avg,peak_lx:s.peak,rms_mm:s.rms,ms:r.ms});
}
fs.writeFileSync(path.join(folder,'validation.json'),JSON.stringify(out,null,2));
console.log('All checks passed',out.tests.length,'and',out.examples.length,'examples');
