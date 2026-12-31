/* Orthographic CAD view & photometric plots. The triangles and polylines
   below are for display only. The kernel intersects analytic surfaces. */
(function(G){'use strict';
const E=G.EZ,pi=Math.PI,TAU=2*pi,{sub,add,scale,mov,dot,rot,inv,matrix,prepare,sag}=E;
function ctx(c){
 const box=c.getBoundingClientRect(),dpi=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,box.width),h=Math.max(1,box.height);
 if(c.width!==Math.round(w*dpi)||c.height!==Math.round(h*dpi)){c.width=Math.round(w*dpi);c.height=Math.round(h*dpi)}
 const t=c.getContext('2d');t.setTransform(dpi,0,0,dpi,0,0);t.clearRect(0,0,w,h);
 return {t,w,h}
}
function chain(t,points,color,width=1,fill=null,close=false){
 if(!points.length)return;
 t.beginPath();t.moveTo(...points[0]);for(let i=1;i<points.length;i++)t.lineTo(...points[i]);
 if(close)t.closePath();if(fill){t.fillStyle=fill;t.fill()}
 if(color){t.strokeStyle=color;t.lineWidth=width;t.stroke()}
}
function txt(t,s,x,y,color='#64748b',align='left',font='11px "Segoe UI", "Microsoft YaHei UI",sans-serif'){
 t.fillStyle=color;t.textAlign=align;t.textBaseline='middle';t.font=font;t.fillText(s,x,y)
}
const palettes={
 solar:[[11,21,56],[25,53,141],[19,124,202],[19,190,190],[96,218,129],[232,230,75],[255,150,43],[218,60,45],[145,22,60]],
 fire:[[18,12,42],[61,19,105],[129,37,132],[200,59,107],[245,106,75],[253,178,71],[255,245,180]],
 gray:[[10,15,24],[245,250,255]]
};
function rgb(palette,x){
 const arr=palettes[palette]||palettes.solar,a=Math.max(0,Math.min(.999999,x))*(arr.length-1),i=Math.floor(a),f=a-i;
 return arr[i].map((v,j)=>Math.round(v*(1-f)+arr[i+1][j]*f))
}
function texture(s,palette='solar',sqrt=false){
 let c=document.createElement('canvas');c.width=s.nx;c.height=s.ny;
 const t=c.getContext('2d'),im=t.createImageData(s.nx,s.ny);
 for(let j=0;j<s.ny;j++)for(let i=0;i<s.nx;i++){
  const idx=4*((s.ny-j-1)*s.nx+i),x=s.peak?s.flux[j*s.nx+i]/(s.cellArea*s.peak):0;
  im.data.set(rgb(palette,sqrt?Math.sqrt(x):x),idx);im.data[idx+3]=255
 }
 t.putImageData(im,0,0);return c
}
function number(x,n=2){
 if(!isFinite(x))return '—';if(Math.abs(x)<1e-12)return '0';
 return Math.abs(x)<.001||Math.abs(x)>1e8?x.toExponential(2):Number(x.toFixed(n)).toLocaleString('en-US',{maximumFractionDigits:n})
}
function compact(x){return x>=1e6?number(x/1e6,1)+'M':x>=1e3?number(x/1e3,1)+'k':number(x,2)}
function bounds(o){
 let w=o.w,h=o.h,z=0,z2=o.t||0;
 if(o.type==='source'&&o.shape!=='rect')w=h=o.shape==='point'?.5:o.w;
 if(o.type==='lens'){w=h=o.d;z=Math.min(0,o.e1);z2=Math.max(o.e2,o.t)}
 if(o.type==='parabola'){w=h=o.d;z2=o.d*o.d/(16*o.f)}
 if(o.type==='stop')w=h=o.outer;
 if(o.type==='mla')z=Math.min(0,o.edge);
 let result=[];
 for(let a of [-w/2,w/2])for(let b of [-h/2,h/2])for(let c of [z,z2])result.push(add(o.p,rot(o.m,[a,b,c])));
 return result
}
class Stage{
 constructor(canvas,select){
  this.c=canvas;this.select=select;this.flags={rays:true,grid:true,labels:true,heat:true};this.mode='iso';this.setView('iso');
  let drag=null;
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
   if(e.button>2)return;
   canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,this.yaw,this.pitch,this.dx,this.dy,e.shiftKey||e.button!==0];canvas.style.cursor='grabbing'
  };
  canvas.onpointermove=e=>{
   if(!drag)return;
   let x=e.clientX-drag[0],y=e.clientY-drag[1];
   if(drag[6]){this.dx=drag[4]+x;this.dy=drag[5]+y}
   else{this.yaw=drag[2]+x*.009;this.pitch=Math.max(-pi*.5,Math.min(pi*.5,drag[3]+y*.009))}
   this.paint()
  };
  canvas.onpointerup=e=>{
   if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<4){
    let r=this.hits.slice().reverse().find(q=>e.offsetX>q.x&&e.offsetX<q.x+q.w&&e.offsetY>q.y&&e.offsetY<q.y+q.h);
    if(r)this.select(r.id)
   }
   canvas.style.cursor='grab';drag=null
  };
  canvas.onpointercancel=()=>{drag=null};
  canvas.onwheel=e=>{e.preventDefault();this.zoom=Math.max(.16,Math.min(35,this.zoom*Math.exp(-e.deltaY*.0013)));this.paint()};
  canvas.ondblclick=()=>this.fit();
  new ResizeObserver(()=>this.paint()).observe(canvas)
 }
 fit(){this.dx=this.dy=0;this.zoom=1;this.paint()}
 setView(v){this.mode=v;this.yaw=v==='iso'?.49:v==='xy'?pi/2:0;this.pitch=v==='iso'?.32:v==='xz'?pi/2:0;this.fit()}
 update(model,result,selected,palette,sqrt){
  this.os=model.objects.map(prepare).filter(o=>o.on);this.selected=selected;this.result=result;
  this.images={};if(result)for(let d of Object.values(result.detectors))this.images[d.id]=texture(d,palette,sqrt);
  this.paint()
 }
 paint(){
  if(!this.os)return;
  let {w,h,t}=ctx(this.c);if(w<4||h<4)return;
  const bg=t.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#101e31');bg.addColorStop(1,'#081522');t.fillStyle=bg;t.fillRect(0,0,w,h);
  const sy=Math.sin(this.yaw),cy=Math.cos(this.yaw),sp=Math.sin(this.pitch),cp=Math.cos(this.pitch);
  const right=[sy,0,cy],up=[-cy*sp,cp,sy*sp],view=[cy*cp,sp,-sy*cp];
  const points=this.os.flatMap(bounds);
  if(!points.length)return;
  const min=[],max=[];
  for(let i=0;i<3;i++){min[i]=Math.min(...points.map(p=>p[i]));max[i]=Math.max(...points.map(p=>p[i]))}
  const center=scale(add(min,max),.5),span=Math.max(.01,...sub(max,min)),unit=Math.max(.01,span);
  const X=points.map(p=>dot(right,p)),Y=points.map(p=>dot(up,p));
  const maxX=Math.max(...X),maxY=Math.max(...Y),minX=Math.min(...X),minY=Math.min(...Y);
  const S=Math.max(.001,Math.min((w-82)/Math.max(.0001,maxX-minX),(h-106)/Math.max(.0001,maxY-minY))*this.zoom);
  const ox=w/2+this.dx-(maxX+minX)*.5*S,oy=h/2+this.dy+(maxY+minY)*.5*S+2;
  const P=p=>[ox+S*dot(right,p),oy-S*dot(up,p)];
  const nice=v=>{let j=10**Math.floor(Math.log10(v));return (v/j<2?1:v/j<5?2:5)*j};
  this.hits=[];
  const col='#63dde6',select='#84ebff';
  if(this.flags.grid){
   const floor=min[1]-unit*.06,step=nice(unit/5),q=unit*1.9;
   for(let l=-22;l<=22;l++){
    const xx=Math.round(center[0]/step)*step+l*step,zz=Math.round(center[2]/step)*step+l*step;
    const cc=l%5===0?'#30486083':'#2940555c';
    chain(t,[P([xx,floor,center[2]-q]),P([xx,floor,center[2]+q])],cc,.7);
    chain(t,[P([center[0]-q,floor,zz]),P([center[0]+q,floor,zz])],cc,.7)
   }
   t.setLineDash([6,5]);chain(t,[P([0,0,min[2]-span*.12]),P([0,0,max[2]+span*.15])],'#9ab9d872',1);t.setLineDash([])
  }
  const labels=[],mark=[];
  function loop(fn,n=64){return Array.from({length:n+1},(_,i)=>fn(i*TAU/n))}
  const ring=(pr,r,z)=>loop(a=>pr([r*Math.cos(a),r*Math.sin(a),z]));
  const rect=(pr,a,b,z)=>[[-a,-b,z],[a,-b,z],[a,b,z],[-a,b,z]].map(pr);
  for(const o of this.os.slice().sort((a,b)=>dot(sub(b.p,a.p),view))){
   const pr=v=>P(add(o.p,rot(o.m,v))),id=o.id,sel=this.selected===id;
   const ink=sel?select:col,sw=sel?1.65:1,a=o.w/2,b=o.h/2;
   const wire=(arr,cc=ink,fill=null,wd=sw)=>chain(t,arr,cc,wd,fill,true);
   const grid=(a,b,z,u=8,v=8,c='#89c5e22b')=>{
    for(let i=1;i<u;i++){let x=-a+2*i*a/u;chain(t,[pr([x,-b,z]),pr([x,b,z])],c,.7)}
    for(let i=1;i<v;i++){let y=-b+2*i*b/v;chain(t,[pr([-a,y,z]),pr([a,y,z])],c,.7)}
   };
   let zmid=(o.t||0)/2,mid=pr([0,0,zmid]),verts=bounds(o).map(P);
   labels.push({id,p:mid,top:Math.min(...verts.map(p=>p[1])),name:o.name,sel});
   mark.push({x:mid[0]-10,y:mid[1]-10,w:20,h:20,id});
   if(o.type==='source'){
    const u=Math.max(11,Math.min(30,(a||0)*S*1.4)),grad=t.createRadialGradient(...mid,0,...mid,u*1.9);
    grad.addColorStop(0,'#ffe8a9e6');grad.addColorStop(.35,'#ffc24e55');grad.addColorStop(1,'#fab82e00');
    t.fillStyle=grad;t.fillRect(mid[0]-u*2,mid[1]-u*2,4*u,4*u);
    if(o.shape!=='point')wire(o.shape==='rect'?rect(pr,a,b,0):ring(pr,a,0),'#ffe2a0','#ffbf46c2');
    t.beginPath();t.arc(...mid,3.2,0,TAU);t.fillStyle='#fff3b2';t.fill()
   }else if(o.type==='lens'){
    const r=o.radius,front=ring(pr,r,o.e1),back=ring(pr,r,o.e2);
    for(let j=0;j<64;j++)wire([front[j],front[j+1],back[j+1],back[j]],null,'#51bed324');
    for(let [R,z] of [[o.r1,0],[o.r2,o.t]]){
     const cap=(rho,ang)=>pr([rho*Math.cos(ang),rho*Math.sin(ang),z+sag(R,rho*rho)]);
     const rim=loop(angle=>cap(r,angle));
     wire(rim,ink,'#33d7ef18');
     for(let j=1;j<=4;j++)wire(loop(angle=>cap(r*j/5,angle),44),'#6ce3f345',null,.7);
     for(let i=0;i<12;i++){
      let line=[];for(let j=-20;j<=20;j++)line.push(cap(r*j/20,i*pi/12));
      chain(t,line,i%3===0?'#9bf5ffab':'#5dcdd957',i%3===0?1:.65)
     }
    }
    for(let i=0;i<64;i+=4)chain(t,[front[i],back[i]],'#83eaff8c',.8)
   }else if(o.type==='parabola'){
    const r=o.d/2;
    for(let i=1;i<=9;i++){const rho=i*r/9;wire(ring(pr,rho,rho*rho/(4*o.f)),i===9?ink:'#b1bdd283',i===9?null:'#b4cad009',i===9?1.6:.7)}
    for(let j=0;j<16;j++){
     const points=[];for(let k=-20;k<=20;k++){
      const a=r*k/20;points.push(pr([a*Math.cos(pi*j/16),a*Math.sin(pi*j/16),a*a/(4*o.f)]))
     }
     chain(t,points,'#c0edff8c',.85)
    }
   }else if(o.type==='stop'){
    const rim=ring(pr,o.outer/2,0),hole=ring(pr,o.d/2,0);
    for(let j=0;j<64;j++)wire([rim[j],rim[j+1],hole[j+1],hole[j]],null,'#536884c7');
    wire(rim,'#99aabf');wire(hole,ink)
   }else if(o.type==='box'||o.type==='mla'){
    const r1=rect(pr,a,b,o.edge||0),r2=rect(pr,a,b,o.t);
    wire(r2,ink,'#57cfee1f');wire(r1,ink,'#50d8ef25');
    for(let j=0;j<4;j++){let k=(j+1)%4;wire([r1[j],r1[k],r2[k],r2[j]],'#78d7edbb','#53dbef11',.85)}
    if(o.type==='mla'){
     grid(a,b,o.edge,o.cols,o.rows,'#66f9ff97');
     if(o.rows*o.cols<=1024)for(let v=0;v<o.rows;v++)for(let u=0;u<o.cols;u++){
      const l=o.pitch,x=-a+(u+.5)*l,y=-b+(v+.5)*l;
      for(let k of [0,1]){
       const line=[];for(let i=-4;i<=4;i++){const s=i*l/8;line.push(pr([x+(k?s:0),y+(k?0:s),sag(o.r,s*s)]))}
       chain(t,line,'#9cf3ff94',.65)
      }
     }
    }
   }else{
    let pts=rect(pr,a,b,0),cc=o.type==='screen'?'#91b6ff':o.type==='mirror'?'#e0eefa':o.type==='absorber'?'#acb6c3':'#ac9dfa';
    if(o.type==='screen'&&this.images[id]&&this.flags.heat){
     let x=pts[3],y=pts[2],z=pts[0];
     t.save();t.transform(y[0]-x[0],y[1]-x[1],z[0]-x[0],z[1]-x[1],...x);t.globalAlpha=.82;t.imageSmoothingEnabled=false;t.drawImage(this.images[id],0,0,1,1);t.restore()
    }else wire(pts,null,cc+'35');
    wire(pts,sel?select:cc);
    grid(a,b,0,8,8,'#b2daff38')
   }
  }
  if(this.result&&this.flags.rays){
   t.save();t.globalCompositeOperation='lighter';
   const n=this.result.paths.length,alpha=Math.min(.72,Math.max(.085,4.9/Math.sqrt(n||1)));
   for(let ray of this.result.paths){
    let pts=ray.points.map(P);if(pts.length<2)continue;
    if(ray.reason==='escape')t.setLineDash([3,4]);else t.setLineDash([]);
    t.globalAlpha=alpha*(ray.reason==='escape'?.38:1);
    chain(t,pts,ray.reason==='detected'?'#ffae38':ray.reason==='absorbed'?'#eb6665':'#b8c4d4',.95)
   }
   t.restore()
  }
  if(this.flags.labels){
   const used=[];
   for(let q of labels.sort((a,b)=>a.p[0]-b.p[0])){
    if(q.p[0]<-10||q.p[0]>w+10||q.p[1]<-10||q.p[1]>h+10)continue;
    const name=q.name.length>13?q.name.slice(0,12)+'…':q.name;
    t.font='11px "Microsoft YaHei UI",sans-serif';const L=t.measureText(name).width+18;
    let x=Math.max(8,Math.min(w-L-8,q.p[0]-L/2)),y=Math.max(13,Math.min(h-58,q.top-40));
    for(let j=0;j<15&&used.some(u=>u.x<x+L+3&&x<u.x+u.w+3&&u.y<y+24&&y<u.y+24);j++)y+=25;
    if(y>h-35||used.length>15)continue;
    used.push({id:q.id,x,y,w:L,h:22});
    const color=q.sel?'#7eeafb':'#bfd4e9';
    chain(t,[[x+L/2,y+22],[x+L/2,y+28],q.p],q.sel?'#75eafe96':'#9fb6cc60',.8);
    t.beginPath();t.roundRect(x,y,L,22,5);t.fillStyle=q.sel?'#123e53ee':'#13283dec';t.fill();t.strokeStyle=q.sel?'#53d9eb99':'#6e94ad50';t.lineWidth=1;t.stroke();
    txt(t,name,x+L/2,y+11,color,'center','11px "Microsoft YaHei UI",sans-serif')
   }
   this.hits=mark.concat(used)
  }else this.hits=mark;
  const a=[42,h-41];
  for(let [i,s,c] of [[0,'X','#ef8784'],[1,'Y','#6ddcb7'],[2,'Z','#78b5ff']]){
   if(Math.hypot(right[i],up[i])<.05)continue;
   let b=[a[0]+right[i]*22,a[1]-up[i]*22];chain(t,[a,b],c,1.7);txt(t,s,a[0]+right[i]*31,a[1]-up[i]*31,c,'center','bold 10px Segoe UI')
  }
  const length=nice(88/S),x=w-23,y=h-24;
  chain(t,[[x,y-4],[x,y],[x-length*S,y],[x-length*S,y-4]],'#a2bed6',1.2);txt(t,number(length,4)+' mm',x-length*S/2,y-13,'#b7cde4','center')
 }
}
G.EZPlot={ctx,chain,txt,texture,number,compact,palettes,rgb,Stage};
})(globalThis);
