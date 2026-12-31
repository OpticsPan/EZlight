/* EZLight | Project format v1 */
(function(root) {
'use strict';
const names={source:'光源',lens:'球面透镜',mla:'微透镜阵列',mirror:'反射镜',parabola:'抛物面反射镜',stop:'光阑',diffuser:'扩散片',screen:'接收器',box:'矩形导光体',absorber:'遮光板'};
function object(type,extra={}) {
 const base={type,name:names[type],on:true,x:0,y:0,z:0,rx:0,ry:0,rz:0};
 const p={
  source:{shape:'disk',pattern:'lambert',w:2,h:2,cone:30,power:100},
  lens:{z:30,d:32,r1:25,r2:0,t:8,n:1.517,loss:0,fresnel:true,black:false},
  mla:{z:35,cols:12,rows:12,pitch:1.5,r:3,t:1,n:1.492,loss:0,fresnel:true,black:false},
  mirror:{z:48,w:54,h:54,ry:-45,k:97,diffuse:0},
  parabola:{z:-15,d:54,f:15,k:95,diffuse:0},
  stop:{z:20,d:16,outer:100},
  diffuser:{z:50,w:55,h:55,k:93,spread:12},
  screen:{w:72,h:72,z:110,nx:71,ny:71},
  box:{w:14,h:14,t:70,z:10,n:1.492,loss:0.001,fresnel:true},
  absorber:{w:8,h:40,z:65}
 };
 if(!p[type]) throw Error('未知元件类型');
 return Object.assign(base,p[type],extra);
}
const obj=object;
function make(name,objects,params={}){return {format:'EZLight',version:1,name,settings:{rays:200000,seed:7301,depth:28,paths:96,...params},objects}}
const examples=[
 make('LED 准直与光斑分析',[
 obj('source',{name:'圆形 LED',w:2.4,cone:24,power:120}),
 obj('lens',{name:'双凸准直透镜',d:40,r1:38,r2:-38,t:13,n:1.517,z:35}),
 obj('screen',{name:'照度接收面',w:42,h:42,z:120})]),
 make('复眼阵列匀光',[
 obj('source',{name:'准直方形光束',shape:'rect',pattern:'flat',cone:0.8,w:15.8,h:15.8,power:40}),
 obj('mla',{name:'第一片阵列',z:8,pitch:2,r:4,cols:8,rows:8,t:1.6}),
 obj('mla',{name:'第二片阵列',z:16.65,pitch:2,r:4,cols:8,rows:8,t:1.6}),
 obj('lens',{name:'聚光透镜',z:22,d:28,r1:37,r2:-37,t:7}),
 obj('screen',{name:'匀光面',z:61.4,w:15,h:15,nx:61,ny:61})],{rays:300000,paths:112}),
 make('反射折转光路',[
 obj('source',{w:3,cone:10,power:60}),obj('mirror',{name:'45° 平面镜',z:45,w:42,h:34}),
 obj('screen',{name:'侧向接收面',x:62,z:45,ry:90,w:48,h:48,nx:51,ny:51})]),
 make('矩形全反射导光棒',[
 obj('source',{name:'面光源',shape:'rect',w:4,h:4,cone:52,power:80}),
 obj('box',{name:'PMMA 导光棒',w:12,h:12,z:2,t:85,loss:.0003}),
 obj('screen',{name:'出光面',w:19,h:19,z:89,nx:61,ny:61})],{depth:60,paths:60}),
 make('朗伯点源基准',[
 obj('source',{name:'朗伯点光源',shape:'point',power:100,cone:90}),
 obj('screen',{w:200,h:200,z:100,nx:51,ny:51})],{rays:500000,paths:100}),
 make('光阑与扩散片',[
 obj('source',{shape:'rect',w:20,h:20,cone:0,pattern:'collimated',power:100}),
 obj('stop',{z:15,d:16,outer:45}),obj('diffuser',{z:30,w:32,h:32,spread:13,k:92}),
 obj('screen',{z:100,w:60,h:60,nx:51,ny:51})]),
 make('平凸透镜聚焦',[
 obj('source',{name:'平行圆光束',shape:'disk',w:24,pattern:'collimated',cone:0,power:10}),
 obj('lens',{name:'平凸透镜',d:27,r1:34,r2:0,t:6,z:10,n:1.5168}),
 obj('screen',{name:'近焦斑',z:75,w:3.5,h:3.5,nx:81,ny:81})]),
 make('抛物面反射准直',[
 obj('source',{name:'焦点 LED',shape:'disk',w:1,ry:180,cone:72,power:100}),
 obj('parabola',{name:'抛物面反光杯',d:54,f:15,z:-15,k:95}),
 obj('screen',{name:'准直接收面',z:85,w:58,h:58,nx:61,ny:61})]),
 make('朗伯配光测量',[
 obj('source',{name:'轴向朗伯点源',shape:'point',pattern:'lambert',cone:75,power:150}),
 obj('screen',{name:'大口径测量面',z:100,w:750,h:750,nx:101,ny:101})],{rays:500000})
];
const api={names,object,make,examples,clone:v=>JSON.parse(JSON.stringify(v))};
root.EZModels=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
