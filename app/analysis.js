/* Detector plots in the local x/y frame. Row zero is the bottom row. */
(function(P){
'use strict';
const {ctx,chain,txt,number:num,compact:short,texture,rgb}=P;
function graph(canvas,series,xlo,xhi,yhi,xlabel,ylabel){
 const {t,w,h}=ctx(canvas),L=46,B=h-34,W=w-L-14,H=B-29;
 yhi=yhi||1;
 const X=x=>L+W*(x-xlo)/(xhi-xlo),Y=y=>B-H*y/yhi;
 for(let j=0;j<=4;j++){
  let y=B-H*j/4,x=L+W*j/4;
  chain(t,[[L,y],[L+W,y]],'#dfe7f0',.9);
  txt(t,short(yhi*j/4),L-5,y,'#61758d','right');
  txt(t,num(xlo+(xhi-xlo)*j/4,2),x,B+13,'#61758d','center')
 }
 chain(t,[[L,B-H],[L,B],[L+W,B]],'#9db0c5',1);
 for(let [i,s] of series.entries()){
  chain(t,s.data.map(([x,y])=>[X(x),Y(y)]),s.color,1.7);
  if(s.marks)for(let [x,y] of s.data){t.beginPath();t.arc(X(x),Y(y),2.8,0,2*Math.PI);t.fillStyle=s.color;t.fill()}
  txt(t,s.name,L+W-3-i*60,12,s.color,'right')
 }
 txt(t,ylabel,L,12);txt(t,xlabel,L+W/2,h-5,'#50647a','center');
 return {L,T:B-H,W,H,X,Y}
}
function draw(canvas,s,tab,palette,sqrt,roi=null){
 let {w,h,t}=ctx(canvas);if(w<5||h<5||!s)return null;
 if(tab==='map'){
  const W0=w-95,H0=h-48,k=Math.min(W0/s.w,H0/s.h);
  const W=k*s.w,H=k*s.h,L=30+(W0-W)/2,T=18+(H0-H)/2;
  const tx=texture(s,palette,sqrt);
  t.imageSmoothingEnabled=false;t.drawImage(tx,L,T,W,H);
  if(roi){
   const [a,b,c,e]=roi,x=L+a*W/s.nx,y=T+(s.ny-1-e)*H/s.ny,rw=(c-a+1)*W/s.nx,rh=(e-b+1)*H/s.ny;
   t.save();t.strokeStyle='#11213d';t.lineWidth=2.3;t.strokeRect(x,y,rw,rh);
   t.strokeStyle='#fff';t.lineWidth=1.3;t.setLineDash([5,2]);t.strokeRect(x,y,rw,rh);t.restore()
  }
  for(let j=0;j<=4;j++){
   let x=L+j*W/4,y=T+j*H/4;
   if(W>115||j%2===0)txt(t,num((j/4-.5)*s.w,2),x,T+H+11,'#60748c','center');
   if(H>90||j%2===0)txt(t,num((.5-j/4)*s.h,2),L-5,y,'#60748c','right')
  }
  txt(t,'X / mm',L+W/2,h-6,'#60748c','center');txt(t,'Y / mm',L,7);
  const x=w-54,hh=h-50,y0=20;
  txt(t,'lx',x+5,8,'#556d89','center');
  for(let i=0;i<Math.ceil(hh);i++){
   t.fillStyle='rgb('+rgb(palette,1-i/hh).join(',')+')';t.fillRect(x,y0+i,9,1.8)
  }
  for(let i=0;i<=4;i++){
   let q=1-i/4;
   txt(t,short(s.peak*(sqrt?q*q:q)),x+14,y0+hh*i/4,'#52677f','left','10px Segoe UI')
  }
  return {L,T,W,H}
 }
 if(tab==='angle'){
  const samples=EZ.intensity(s),peak=Math.max(...samples.map(a=>a.cd));
  const line=samples.map(a=>[a.angle,a.cd]);
  const box=graph(canvas,[{data:line,color:'#1e69cf',name:'方位平均'}],0,90,peak*1.04,'入射极角 / °','光强 / cd');
  return {...box,samples,peak}
 }
 if(tab==='cut'){
  let a=[],b=[],r=Math.max(s.w,s.h)/2,peak=0;
  for(let x=0;x<s.nx;x++){
   const v=s.flux[Math.floor(s.ny/2)*s.nx+x]/s.cellArea;a.push([(x+.5)*s.w/s.nx-s.w/2,v]);peak=Math.max(peak,v)
  }
  for(let y=0;y<s.ny;y++){
   const v=s.flux[y*s.nx+Math.floor(s.nx/2)]/s.cellArea;b.push([(y+.5)*s.h/s.ny-s.h/2,v]);peak=Math.max(peak,v)
  }
  return graph(canvas,[{data:a,color:'#1d66e5',name:'X 截线'},{data:b,color:'#e88228',name:'Y 截线'}],-r,r,peak*1.04,'位置 / mm','照度 / lx')
 }
 let data=[[0,0]],sum=0,R=Math.hypot(Math.abs(s.cx)+s.w/2,Math.abs(s.cy)+s.h/2),bins=new Float64Array(100);
 for(let j=0;j<s.ny;j++)for(let i=0;i<s.nx;i++){
  const r=Math.hypot(((i+.5)/s.nx-.5)*s.w-s.cx,((j+.5)/s.ny-.5)*s.h-s.cy);
  bins[Math.min(99,Math.floor(r/R*100))]+=s.flux[j*s.nx+i]
 }
 for(let i=0;i<100;i++){sum+=bins[i];data.push([R*(i+1)/100,s.sum?sum*100/s.sum:0])}
 const box=graph(canvas,[{data,color:'#2564d8',name:'累计占比'}],0,R,100,'质心半径 / mm','占比 / %');
 return {...box,r80:data.find(x=>x[1]>=80)?.[0]}
}
function image(s,tab,palette,sqrt,roi=null){
 const out=document.createElement('canvas');
 // Lay out the export independently of the size of the on-screen plot.
 out.getBoundingClientRect=()=>({width:720,height:580});draw(out,s,tab,palette,sqrt,roi);
 const frame=document.createElement('canvas'),dpi=2;frame.width=760*dpi;frame.height=690*dpi;
 const t=frame.getContext('2d');t.scale(dpi,dpi);t.fillStyle='white';t.fillRect(0,0,760,690);
 txt(t,'EZLight    /    '+s.name.slice(0,28)+'    ·    '+({map:'照度分布',cut:'中心截线',enc:'包围能量',angle:'接收光强 · 方位平均，双面折合'})[tab],22,27,'#173452','left','600 17px Microsoft YaHei UI');
 t.drawImage(out,16,54,720,580);
 if(roi&&tab==='map'){
  const a=EZ.region(s,roi);
  txt(t,'选区 '+num(a.w,3)+' × '+num(a.h,3)+' mm   ·   平均 '+num(a.avg)+' lx   ·   均匀度 '+(a.sum?num(a.uniformity*100)+'%':'—')+'   ·   CV '+(a.sum?num(a.cv*100)+'%':'—'),24,641,'#1759cc','left','13px Microsoft YaHei UI')
 }
 txt(t,'接收光通量 '+num(s.sum,4)+' lm       平均照度 '+num(s.avg)+' lx       峰值照度 '+num(s.peak)+' lx       网格 '+s.nx+' × '+s.ny,24,664,'#445a71','left','13px Microsoft YaHei UI');
 return frame.toDataURL()
}
Object.assign(P,{draw,graph,image})
})(EZPlot);
