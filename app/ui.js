/* Desktop controller. All work in a trace belongs to a single model snapshot. */
(function(){
'use strict';
const $=id=>document.getElementById(id),M=EZModels,E=EZ,P=EZPlot,{number:fmt}=P;
const esc=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const icons={
 parabola:'M18 2Q-9 12 18 22M6 9H22M6 15H22M13 12l-7-3m7 3-7 3',
 source:'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 lens:'M12 2Q1 11 12 22Q23 11 12 2ZM2 12h20',
 mla:'M3 3h18v18H3z M9 3v18M15 3v18M3 9h18M3 15h18',
 box:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10',
 mirror:'M5 21 21 5M3 12h11V2M5 12l-2-2m11-3 2-2M9 21l3-3m3-3 3-3',
 stop:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 absorber:'M5 3h14v18H5z M5 10l7-7M5 17 19 3M8 21l11-11m-4 11 4-4',
 diffuser:'M2 9h8M2 15h8M10 3v18M13 9l8-6m-8 12 8 6m-8-9h9',
 screen:'M2 4h20v14H2zM8 22h8m-4-4v4M5 11h3l2-4 4 8 2-4h3',
 save:'M4 3h13l4 4v14H3V3ZM8 3v6h8V3M7 21v-8h10v8',
 new:'M5 3h10l4 4v14H5zM14 3v5h5M9 14h6m-3-3v6',
 open:'M3 19V5h7l2 3h9v3M3 19l3-8h16l-3 8Z',examples:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 undo:'M4 5v6h6M5 11a8 8 0 1 1 3 8',redo:'M20 5v6h-6M19 11a8 8 0 1 0-3 8',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3h.01',
 duplicate:'M9 9h12v12H9zM5 15H3V3h12v2',delete:'M3 6h18M9 3h6M5 6l1 15h12l1-15M10 10v7m4-7v7',
 settings:'M3 6h4m5 0h9M3 12h10m5 0h3M3 18h4m5 0h9M7 4h5v4H7zM13 10h5v4h-5zM7 16h5v4H7z',
 rays:'M3 5 21 12 3 19M3 12h18',grid:'M9 3v18m6-18v18M3 9h18M3 15h18',
 labels:'M3 4h10l8 8-9 9-9-9ZM8 8h.1',heat:'M3 4h18v16H3ZM5 17l5-9 4 6 2-3 3 6',
 fit:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
 shot:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 show:'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 off:'M3 3l18 18M3 10l-1 2q4 7 12 6m-6-12q8-3 14 6l-3 4',
 run:'M6 3l15 9-15 9Z',halt:'M5 5h14v14H5z',sweep:'M3 3v17h18M6 15l5-6 4 3 6-8'
};
const icon=k=>'<svg aria-hidden="true" class="ic '+k+'" viewBox="0 0 24 24" fill="'+(['run','halt'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>';
for(let k of ['new','open','save','examples','undo','redo','help','settings','duplicate','delete','run','rays','grid','labels','fit','heat','shot','sweep']){
 const e=$(k);e.innerHTML=icon(k)+e.textContent
}
const parts={source:'光源',lens:'透镜',mla:'微阵列',box:'导光棒',mirror:'平面镜',parabola:'抛物镜',stop:'光阑',diffuser:'扩散片',absorber:'遮光板',screen:'接收器'};
$('parts').innerHTML=Object.entries(parts).map(([k,v])=>'<button title="添加'+v+'" data-add="'+k+'">'+icon(k)+v+'</button>').join('');
const stage=new P.Stage($('view'),select);
const native=window.chrome?.webview;
const post=(cmd,extra={})=>native?.postMessage(JSON.stringify({cmd,...extra}));
let model=M.clone(M.examples[0]),selected=1,det=2,result=null,worker=null,revision=0,scheduled,tab='map',lastBox,dirty=false,history=[],future=[],saving=null,lastSweep=null,toastTimer,active=false,closing=false;
const current=()=>model.objects[selected],sensor=()=>result?.detectors[det];
const pct=v=>fmt(v*100,3)+'%';
const snip=s=>s.length>40?s.slice(0,39)+'…':s;
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3600)}
function setStatus(s,c='#159976'){$('status').textContent=s;$('signal').style.background=c}
function updated(v){
 dirty=v;$('dirty').textContent=dirty?'● 未保存':'';
 post('dirty',{value:dirty});
 try{if(dirty)localStorage.setItem('draft',JSON.stringify(model));else localStorage.removeItem('draft')}catch{}
}
function snapshot(){return JSON.stringify({model,selected,det})}
function change(fn,ins=true){
 const old=snapshot();fn();if(old===snapshot())return;
 history.push(old);if(history.length>75)history.shift();future=[];edited(ins)
}
function edited(ins=true){
 clearTimeout(scheduled);stop();revision++;updated(true);result=null;lastSweep=null;
 scene(ins);outputs();
 setStatus('模型已修改，等待追迹','#dc912b');
 if($('auto').checked)scheduled=setTimeout(run,290)
}
function undo(reverse=false){
 const src=reverse?future:history,dst=reverse?history:future;
 if(!src.length)return;
 dst.push(snapshot());const r=JSON.parse(src.pop());model=r.model;selected=r.selected;det=r.det;edited()
}
function select(i){
 if(!model.objects[i])return;selected=i;if(current().type==='screen'&&current().on)det=i;
 scene();outputs();$('inspector').scrollTop=0
}
function statusName(o){return o.name||M.names[o.type]}
function counts(){
 const count=$('count'),n=model.settings.rays;
 count.innerHTML=Array.from(new Set([10000,50000,100000,200000,500000,1000000,2000000,5000000,n])).sort((a,b)=>a-b).map(x=>'<option value="'+x+'">'+fmt(x,0)+' 条</option>').join('');
 count.value=n
}
function scene(ins=true){
 const os=model.objects;$('title').value=model.name;$('num').textContent=os.length;
 $('undo').disabled=history.length===0;$('redo').disabled=future.length===0;
 $('duplicate').disabled=$('delete').disabled=$('sweep').disabled=!current();
 $('tree').innerHTML=os.map((o,i)=>'<div class="node '+(i===selected?'active ':'')+(o.on?'':'off')+'"><button class="choose" data-i="'+i+'">'+icon(o.type)+'<span>'+esc(statusName(o))+'</span></button><button class="show" data-show="'+i+'" title="'+(o.on?'停用元件':'启用元件')+'">'+icon(o.on?'show':'off')+'</button></div>').join('');
 $('tree').querySelector('.active')?.scrollIntoView({block:'nearest'});
 const ids=os.map((o,i)=>o.type==='screen'&&o.on?i:-1).filter(i=>i>=0);if(!ids.includes(det))det=ids[0]??-1;
 $('detector').innerHTML=ids.map(i=>'<option value="'+i+'">'+esc(statusName(os[i]))+' · '+os[i].nx+' × '+os[i].ny+'</option>').join('')||'<option>无已启用接收器</option>';$('detector').value=det;
 counts();if(ins)inspector();redraw()
}
const fields={
 f:['焦距','mm'],
 w:['宽度','mm'],h:['高度','mm'],d:['通光直径','mm'],r1:['前表面 R₁','mm'],r2:['后表面 R₂','mm'],t:['中心厚度','mm'],n:['折射率',''],loss:['吸收系数','mm⁻¹'],
 fresnel:['菲涅耳反射','check'],black:['侧边吸光','check'],cols:['X 单元数',''],rows:['Y 单元数',''],pitch:['单元节距','mm'],r:['球面半径','mm'],k:['反射率','%'],diffuse:['漫反射占比','%'],outer:['外径','mm'],spread:['散射半角','°'],nx:['X 网格数',''],ny:['Y 网格数',''],cone:['发散半角','°'],power:['光通量','lm'],
 shape:['发光形状',{point:'点光源',disk:'圆形面源',rect:'矩形面源'}],pattern:['角分布',{lambert:'朗伯分布',flat:'均匀立体角',collimated:'平行光'}],
 depth:['最大交互次数',''],rays:['追迹光线数',''],seed:['随机种子',''],paths:['显示光线数','']
};
const spec={source:'power shape w h pattern cone',lens:'d t r1 r2 n loss fresnel black',mla:'pitch cols rows r t n loss fresnel black',screen:'w h nx ny',mirror:'w h k diffuse',box:'w h t n loss fresnel',stop:'d outer',absorber:'w h',diffuser:'w h k spread'};
const desc={source:'出射方向为局部 +Z。光通量指发散锥内的总量，面源在面积上均匀采样。',lens:'位置取前表面顶点。R 为带符号曲率半径，正值表示球心位于 +Z，0 表示平面。',mla:'前表面由方形紧密排列的球面单元组成，背面为平面。位置以各单元顶点所在平面为准。',screen:'双面接收，命中后终止光线。照度按局部网格内的光通量除以网格面积计算。',box:'位置取入口面中心，沿局部 +Z 延伸。所有面均按折射、全反射和菲涅耳规则处理。',stop:'内孔与外径以外均透光，环形部分完全吸收。',mirror:'双面反射。反射能量按漫反射占比随机选择朗伯出射或理想镜面出射。',diffuser:'以入射方向为轴，在指定半角的立体角内均匀散射，仅向透射侧出射。',absorber:'矩形双面吸收。未落在板内的光线继续传播。'};
spec.parabola='d f k diffuse';
desc.parabola='位置为抛物面顶点，开口朝局部 +Z。焦点位于局部 (0, 0, f)，口径为圆形。';
function field(o,k){
 let [l,u]=fields[k],v=o[k];
 if(o.shape==='disk'&&k==='w')l='发光直径';
 if(k==='t'&&o.type==='box')l='导光长度';
 if(k==='k'&&o.type==='diffuser')l='透过率';
 const tag=' data-key="'+k+'" aria-label="'+l+'" ';
 let f=typeof u==='object'?'<select'+tag+'>'+Object.entries(u).map(([a,b])=>'<option value="'+a+'" '+(v===a?'selected':'')+'>'+b+'</option>').join('')+'</select>':u==='check'?'<input type="checkbox" '+tag+(v?'checked':'')+'>':'<input type="number" step="any" '+tag+'value="'+v+'">';
 return '<label class="field"><span>'+l+(typeof u==='string'&&u&&u!=='check'?'<small>'+u+'</small>':'')+'</span>'+f+'</label>'
}
function visibleKeys(o){
 return spec[o.type].split(' ').filter(k=>!(o.type==='source'&&((k==='h'&&o.shape!=='rect')||(k==='w'&&o.shape==='point')||(k==='cone'&&o.pattern==='collimated'))))
}
function triplet(o,prefix){return '<div class="triplet">'+['x','y','z'].map(x=>'<label>'+prefix.toUpperCase()+x.toUpperCase()+'<input type="number" step="any" aria-label="'+prefix+x+'" data-key="'+prefix+x+'" value="'+o[prefix+x]+'"></label>').join('')+'</div>'}
function inspector(){
 const o=current(),el=$('inspector');if(!o){el.innerHTML='<p class="desc">从上方工具栏添加元件。</p>';return}
 el.innerHTML='<label class="field"><span>'+M.names[o.type]+'</span><input type="text" data-key="name" maxlength="60" value="'+esc(o.name)+'"></label><h3>位置 / mm</h3>'+triplet(o,'')+'<h3>旋转 / °</h3>'+triplet(o,'r')+'<h3>参数</h3>'+visibleKeys(o).map(k=>field(o,k)).join('')+'<div class="desc">'+desc[o.type]+'</div>'
}
function addObject(type){
 change(()=>{
  const o=M.object(type),id=model.objects.filter(a=>a.type===type).length+1;
  if(id>1){o.name+=' '+id; if(type==='source')o.x+=(id-1)*8;else o.z+=type==='screen'?(id-1)*20:(id-1)*(o.t||10)*1.6}
  selected=model.objects.push(o)-1;if(type==='screen')det=selected
 });$('inspector').scrollTop=0
}
$('parts').onclick=e=>{let b=e.target.closest('[data-add]');if(b)addObject(b.dataset.add)};
$('tree').onclick=e=>{
 let i=e.target.closest('[data-i]'),s=e.target.closest('[data-show]');
 if(i)select(+i.dataset.i);
 if(s)change(()=>{const o=model.objects[+s.dataset.show];o.on=!o.on})
};
$('inspector').onchange=e=>{
 let input=e.target,k=input.dataset.key;if(!k)return;
 const v=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value;
 if(typeof v==='number'&&!Number.isFinite(v)){input.value=current()[k];return}
 change(()=>current()[k]=v,k==='shape'||k==='pattern')
};
$('duplicate').onclick=()=>change(()=>{
 if(!current())return;const o=M.clone(current());o.name=snip(o.name)+' 副本';o.x+=(o.d||o.outer||o.cols*o.pitch||o.w||5)+2;
 selected=model.objects.push(o)-1
});
$('delete').onclick=()=>change(()=>{
 if(selected<0)return;model.objects.splice(selected,1);if(det>selected)det--;selected=Math.min(selected,model.objects.length-1)
});
$('undo').onclick=()=>undo();$('redo').onclick=()=>undo(true);
$('title').onchange=()=>change(()=>model.name=$('title').value.trim()||'未命名工程',false);
$('count').onchange=()=>change(()=>model.settings.rays=Number($('count').value),false);
$('auto').onchange=()=>{if($('auto').checked&&!result)run()};
function redraw(){stage.update(model,result,selected,$('palette').value,$('curve').value==='sqrt')}
$('views').onclick=e=>{let b=e.target.closest('[data-view]');if(!b)return;stage.setView(b.dataset.view);for(let a of $('views').children)a.classList.toggle('active',a===b)};
for(let k of Object.keys(stage.flags))$(k).onclick=()=>{stage.flags[k]=!stage.flags[k];$(k).classList.toggle('lit',stage.flags[k]);stage.paint()};
$('fit').onclick=()=>stage.fit();
function line(k,v){return '<div class="lineitem"><span>'+k+'</span><b>'+v+'</b></div>'}
let regionBox=null,regionStart=null,regionSource=null;
function plot(){
 const s=sensor();
 if(regionSource!==s){regionBox=regionStart=null;regionSource=s}
 lastBox=P.draw($('plot'),s,tab,$('palette').value,$('curve').value==='sqrt',regionBox);
 const panel=$('roi');panel.hidden=!s||tab!=='map'||!regionBox;
 if(!panel.hidden){
  const a=E.region(s,regionBox);
  panel.innerHTML='<div class="row"><b>选区 · '+fmt(a.w,3)+' × '+fmt(a.h,3)+' mm</b><span class="sp"></span><button id="clearRoi">清除</button></div>'+
   line('选区通量 / 平均照度',fmt(a.sum,4)+' lm / '+fmt(a.avg)+' lx')+line('均匀度 / CV',a.sum?pct(a.uniformity)+' / '+pct(a.cv):'—')+'<div style="font-size:11px">CSV 将导出选区内的 '+a.count+' 个网格</div>';
  $('clearRoi').onclick=()=>{regionBox=null;plot()}
 }
 $('scale').style.display=tab==='map'?'flex':'none';
 $('readout').textContent=s?tab==='map'?'移动鼠标读取网格照度':tab==='cut'?'穿过中心网格的水平与垂直截线':tab==='angle'?'仅计命中光线 · 双面折合 · 每 1° 一环':lastBox?.r80?'80% 包围半径约 '+fmt(lastBox.r80,4)+' mm':'无接收能量':'等待有效结果';
 if(tab==='map'&&s&&!regionBox)$('readout').textContent='移动查看照度 · 拖动框选区域';
 $('csv').title=tab==='angle'?'导出方位平均光强 CSV':regionBox&&tab==='map'?'导出选区照度 CSV':'导出照度矩阵 CSV'
}
new ResizeObserver(plot).observe($('plot'));
function point(e,force){
 const box=lastBox,s=sensor();if(!box||!s||tab!=='map')return null;
 let x=(e.offsetX-box.L)/box.W,y=1-(e.offsetY-box.T)/box.H;
 if(!force&&(x<0||x>1||y<0||y>1))return null;
 return [Math.max(0,Math.min(s.nx-1,Math.floor(s.nx*x))),Math.max(0,Math.min(s.ny-1,Math.floor(s.ny*y)))]
}
$('plot').onpointerdown=e=>{
 if(e.button!==0)return;regionStart=point(e,false);
 if(regionStart)$('plot').setPointerCapture(e.pointerId)
};
$('plot').onpointermove=e=>{
 if(!regionStart)return;
 const end=point(e,true);if(!end)return;
 const [a,b]=regionStart,[c,d]=end;
 regionBox=[Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d)];plot()
};
$('plot').onpointerup=$('plot').onpointercancel=()=>{regionStart=null};
$('plot').onmousemove=e=>{
 let s=sensor();if(!s||!lastBox)return;
 if(tab==='angle'){
  let k=Math.floor((e.offsetX-lastBox.L)*90/lastBox.W),a=lastBox.samples[k];
  if(a)$('readout').textContent=k+'–'+(k+1)+'° · '+fmt(a.cd,3)+' cd · '+fmt(a.flux,5)+' lm';
  return
 }
 if(tab!=='map')return;
 let {L,T,W,H}=lastBox,x=Math.floor((e.offsetX-L)/W*s.nx),y=s.ny-1-Math.floor((e.offsetY-T)/H*s.ny);
 $('readout').textContent=x>=0&&x<s.nx&&y>=0&&y<s.ny?'('+fmt(((x+.5)/s.nx-.5)*s.w)+', '+fmt(((y+.5)/s.ny-.5)*s.h)+') mm   ·   '+fmt(s.flux[x+y*s.nx]/s.cellArea,2)+' lx':'移动鼠标读取网格照度'
};
$('plot').onmouseleave=()=>{if(tab==='map'||tab==='angle')plot()};
$('palette').onchange=$('curve').onchange=()=>{redraw();plot()};
$('tabs').onclick=e=>{let b=e.target.closest('[data-tab]');if(!b)return;tab=b.dataset.tab;for(let a of $('tabs').children)a.classList.toggle('active',a===b);plot()};
$('detector').onchange=()=>{det=Number($('detector').value);outputs()};
function outputs(){
 const r=result,s=sensor();plot();
 for(let id of ['csv','png','stats'])$(id).disabled=!s;
 $('balance').textContent='';$('summary').textContent='';
 if(!s){
  $('info').innerHTML='<p class="desc">追迹完成后显示接收面统计。</p>';
  $('budget').innerHTML='<div style="height:62px" class="muted">等待本次光线追迹</div>';return
 }
 const energy=[['接收',r.received,'#2268e5'],['吸收',r.absorbed,'#eb9940'],['逸出',r.escaped,'#24a79b'],['截断与异常',r.cut+r.invalid,'#ad77d2']];
 $('budget').innerHTML='<div class="bar">'+energy.filter(v=>v[1]>0).map(([k,x,c])=>'<div style="width:'+x/r.power*100+'%;background:'+c+'"></div>').join('')+'</div><div class="keys">'+energy.map(([k,x,c])=>'<div><small><i style="background:'+c+'"></i>'+k+'</small><b>'+fmt(x,3)+' <em>lm</em></b><small>'+pct(x/r.power)+'</small></div>').join('')+'</div>';
 $('balance').textContent=r.invalidRays?'介质冲突':Math.abs(r.error/r.power)<1e-8?'收支闭合':'需检查';$('balance').style.color=r.invalidRays?'#c95125':'#218573';
 $('info').innerHTML='<div class="kpis"><div><span>接收效率</span><strong>'+fmt(s.sum/r.power*100,2)+'</strong><b>%</b></div><div><span>接收光通量</span><strong>'+fmt(s.sum,3)+'</strong><b>lm</b></div></div>'+
 line('平均照度',fmt(s.avg)+' lx')+line('峰值照度',fmt(s.peak)+' lx')+line('均匀度 · 最小 / 平均',s.sum?pct(s.uniformity):'—')+line('变异系数 CV',s.sum?pct(s.cv):'—')+line('质心 X / Y',s.sum?fmt(s.cx,3)+' / '+fmt(s.cy,3)+' mm':'—')+line('RMS 半径',s.sum?fmt(s.rms,4)+' mm':'—')+line('命中光线',fmt(s.hits,0)+' 条')+
 (r.invalidRays?'<div class="warn">检测到不支持的介质交叠或异常离开，请检查位置。</div>':'');
 $('summary').textContent=fmt(r.N,0)+' 条 · '+fmt(r.paths.length,0)+' 条显示 · '+fmt(r.ms/1000,3)+' s'
}

function busy(v){active=v;$('run').classList.toggle('busy',v);$('run').innerHTML=icon(v?'halt':'run')+(v?'停止':'开始追迹');$('progress').style.width=v?'1%':'0'}
function stop(){clearTimeout(scheduled);if(worker){worker.terminate();worker=null}busy(false)}
function calc(mode,options,done){
 stop();const rev=revision;
 const err=msg=>{stop();setStatus(msg,'#d26032');if(mode==='sweep'&&$('sm')){$('sm').textContent=msg;foot.lastChild.textContent='开始扫描'}post('failure',{message:msg})};
 try{E.validate(model)}catch(e){err(e.message);return}
 busy(true);setStatus(mode==='sweep'?'正在扫描参数…':'正在追迹…','#347ef2');
 const receive=e=>{
  if(rev!==revision)return;
  const d=e.data;
  if(d.error){err(d.error);return}
  if(d.progress!=null){$('progress').style.width=d.progress*100+'%';if($('sm')&&mode==='sweep')$('sm').textContent='已完成 '+Math.round(d.progress*100)+'%';return}
  stop();done(d)
 };
 try{
  if(location.protocol==='file:')throw Error('offline preview');
  worker=new Worker('worker.js');
  worker.onerror=e=>err(e.message||'计算线程未加载');
  worker.onmessage=receive;worker.postMessage({model,mode,options})
 }catch{
  scheduled=setTimeout(()=>{try{receive({data:mode==='sweep'?{rows:E.sweep(model,options)}:{result:E.trace(model)}})}catch(e){err(e.message)}},20)
 }
}
function run(){
 calc('trace',{},d=>{
  result=d.result;redraw();outputs();
  const r=result;
  if(r.invalidRays)setStatus('发现 '+r.invalidRays+' 条异常路径，请检查介质是否重叠或光源是否位于内部','#cc5422');
  else if(r.cut/r.power>.001)setStatus('追迹完成 · 截断光通量较大，可增加最大交互次数','#d18927');
  else if(!r.hits)setStatus('追迹完成，没有光线命中接收面','#d18927');
  else setStatus('追迹完成　·　发射 '+fmt(r.power,3)+' lm　·　种子 '+r.seed);
  post('ready',{name:model.name,total:r.N,received:r.received,error:r.error,invalid:r.invalidRays,display:r.paths.length,hits:r.hits})
 })
}
$('run').onclick=()=>{if(active){stop();setStatus('已停止计算','#9b6b27')}else run()};
const dlg=$('dialog'),body=$('dbody'),foot=$('dfoot');
function close(){if(dlg.open)dlg.close()}
function modal(title,content,actions,width=465){
 $('dhead').querySelector('h2').textContent=title;dlg.style.width=width+'px';
 body.innerHTML=content;foot.replaceChildren();
 for(const [name,fn,primary] of actions||[['关闭',close,true]]){
  const b=document.createElement('button');b.textContent=name;b.onclick=fn;if(primary)b.className='primary';foot.appendChild(b)
 }
 if(!dlg.open)dlg.showModal();body.scrollTop=0
}
$('dismiss').onclick=close;
$('settings').onclick=()=>{
 const g=model.settings;
 modal('追迹设置',['rays','depth','seed','paths'].map(k=>field(g,k)).join('')+'<p class="desc">光线数 1 至 1,000 万。最大交互次数 1 至 512。种子为 0 至 4294967295 的整数。显示前 0 至 1500 条光线，显示数量不影响统计。固定种子便于复现。</p><div id="sm" class="warn"></div>',[['取消',close],['应用',()=>{
  let settings={};for(const el of body.querySelectorAll('input'))settings[el.dataset.key]=el.valueAsNumber;
  try{E.validate({...model,settings})}catch(e){$('sm').textContent=e.message;return}
  close();change(()=>model.settings=settings,false)
 },true]])
};
$('stats').onclick=()=>{
 const r=result;if(!r)return;
 modal('追迹明细',line('追迹总数',fmt(r.N,0))+line('发射通量',fmt(r.power,6)+' lm')+line('全部接收器',fmt(r.received,6)+' lm')+line('吸收',fmt(r.absorbed,6)+' lm')+line('逸出',fmt(r.escaped,6)+' lm')+line('达到交互上限',fmt(r.cut,6)+' lm')+line('异常光通量',fmt(r.invalid,6)+' lm')+line('收支残差',r.error.toExponential(3)+' lm')+'<hr>'+line('光线命中接收器',fmt(r.hits,0))+line('表面交互数',fmt(r.interactions,0))+line('反射次数（含全反射）',fmt(r.reflections,0))+line('全反射次数',fmt(r.tir,0))+line('异常光线数',fmt(r.invalidRays,0))+line('随机种子',r.seed)+line('计算耗时',fmt(r.ms,0)+' ms')+'<p class="desc">收支残差 = 发射 − 接收 − 吸收 − 逸出 − 截断 − 异常。接收器在第一次命中时接收全部剩余光通量。</p>')
};
function sweepDialog(){
 const o=current();if(!o)return;if(!o.on||det<0){toast('请选择已启用的元件和接收面');return}
 const cols=['x','y','z','rx','ry','rz',...visibleKeys(o).filter(k=>typeof o[k]==='number'&&!['nx','ny','rows','cols'].includes(k))];
 const opts=cols.map(k=>'<option value="'+k+'" '+(k==='z'?'selected':'')+'>'+esc(fields[k]?.[0]||k.toUpperCase())+' ('+k+')</option>').join('');
 const text='<p>扫描 '+esc(o.name)+'　→　'+esc(model.objects[det].name)+'</p><label class="field"><span>变化参数</span><select id="sf">'+opts+'</select></label><div class="triplet"><label>起始值<input type="number" id="smin" step="any"></label><label>终止值<input type="number" id="smax" step="any"></label><label>采样点数<input type="number" min="2" max="101" value="9" id="steps"></label></div><div class="desc">每点固定 30,000 条光线和相同随机种子。单位与属性面板一致。点击“应用”后按工程设置重新追迹。</div><div id="sm" class="warn"></div><div id="sout"></div>';
 let running=false,rows=null,settings=null;
 function start(){
  if(running&&active){stop();running=false;foot.lastChild.textContent='开始扫描';$('sm').textContent='已停止';setStatus('扫描已停止');return}
  settings={object:selected,detector:det,field:$('sf').value,min:$('smin').valueAsNumber,max:$('smax').valueAsNumber,steps:$('steps').valueAsNumber,rays:30000};
  $('sm').textContent='计算中…';$('sout').replaceChildren();rows=null;
  running=true;foot.lastChild.textContent='停止扫描';
  calc('sweep',settings,d=>{
   running=false;foot.lastChild.textContent='开始扫描';rows=d.rows;lastSweep={rows,settings};$('sm').textContent='';setStatus('扫描完成 · '+rows.length+' 个采样点');
   $('sout').innerHTML='<canvas id="sweepChart"></canvas><table><tr><th>'+esc(settings.field)+'</th><th>接收率</th><th>平均 lx</th><th>RMS mm</th><th>CV</th><th></th></tr>'+rows.map((r,i)=>'<tr><td>'+fmt(r.value,5)+'</td><td>'+pct(r.eff)+'</td><td>'+fmt(r.avg)+'</td><td>'+(r.sum?fmt(r.rms,4):'—')+'</td><td>'+(r.sum?pct(r.cv):'—')+'</td><td><button data-apply="'+i+'">应用</button></td></tr>').join('')+'</table>';
   P.graph($('sweepChart'),[{data:rows.map(r=>[r.value,r.eff*100]),color:'#145dd4',marks:true,name:'接收率'}],settings.min,settings.max,Math.max(1,...rows.map(r=>r.eff*105)),settings.field,'%');
   $('sout').onclick=e=>{const b=e.target.closest('[data-apply]');if(!b)return;let x=rows[Number(b.dataset.apply)].value;close();change(()=>o[settings.field]=x);run()}
  });
  if(!active){running=false;foot.lastChild.textContent='开始扫描'}
 }
 modal('参数扫描',text,[['关闭',close],['导出 CSV',()=>{
  if(!rows){$('sm').textContent='请先完成扫描';return}
  const csv=[settings.field+',flux_lm,efficiency,avg_lx,peak_lx,CV,RMS_mm,cut_lm',...rows.map(r=>[r.value,r.sum,r.eff,r.avg,r.peak,r.sum?r.cv:'',r.sum?r.rms:'',r.cut].join(','))].join('\r\n');
  write('csv','扫描_'+settings.field,csv)
 }],['开始扫描',start,true]],615);
 const range=()=>{const v=o[$('sf').value],a=v?Math.abs(v)*.15:5;$('smin').value=+(v-a).toPrecision(6);$('smax').value=+(v+a).toPrecision(6)};
 $('sf').onchange=range;range();
 for(const el of body.querySelectorAll('input,select'))el.addEventListener('input',()=>{
  if(running&&active){stop();setStatus('已停止上次扫描')}
  running=false;rows=null;$('sout').replaceChildren();$('sm').textContent='';foot.lastChild.textContent='开始扫描'
 });
 dlg.addEventListener('close',()=>{if(running){stop();setStatus('已终止扫描')}},{once:true})
}
$('sweep').onclick=sweepDialog;
$('help').onclick=()=>modal('EZLight 1.0 · 使用指南',
 '<h3>从示例开始</h3><p>从示例库选一个光路，在左侧场景树选中元件。调整参数后按 Enter。拖动旋转，滚轮缩放，右键平移，双击适应窗口。F5 重新追迹，Ctrl+S 保存，Ctrl+Z 撤销。首列眼睛控制元件是否参与仿真。</p>'+
 '<h3>坐标与建模</h3><p>长度用 mm，角度用度，通量用 lm。局部坐标依次绕固定 X、Y、Z 轴旋转，默认沿 +Z 传播。光源在发光锥内归一。透镜以第一面顶点定位，实体沿局部 +Z 延伸。多个接收器会互相遮挡。请让介质分离，光源置于空气中，并留出间隙。</p>'+
 '<h3>结果与收敛</h3><p>显示的是实际追迹的前若干条光线。蓝灰虚线为逸出光线。照度为网格内光通量除以网格面积。均匀度与 CV 使用全网格，包含未命中的单元。RMS 由实际命中点相对光通量质心计算。包围能量以网格中心近似。细网格应增加追迹条数并换种子复核。</p>'+
 '<h3>计算边界</h3><p>非序列正向几何光学，空气折射率 1，实数折射率，非偏振菲涅耳概率分支。关闭菲涅耳仍保留全反射。吸收按路径长度指数衰减。暂不支持嵌套或重叠介质、相干衍射、光谱色散、反向追迹与 .lts 文件。工程用独立的 .ezl 格式。</p>'+
 '<h3>扫描与导出</h3><p>选中任意启用元件，点“参数扫描”。扫描结果可应用或导出。配光页按接收器局部法线统计双面入射角，按 1° 分环，光通量除以环立体角得方位平均光强。仅包含命中该面的光线。配光页导出角分布，其余页的 CSV 输出网格照度，横坐标从左至右递增，纵坐标从上至下递减。PNG 保存当前分析图。</p>',null,610);
function load(v,fromFile=false,mark=false){
 E.validate(v);stop();revision++;model=M.clone(v);history=[];future=[];selected=model.objects.findIndex(o=>['lens','mirror','mla','box','diffuser','parabola'].includes(o.type));if(selected<0)selected=0;
 det=model.objects.findIndex(o=>o.type==='screen'&&o.on);result=null;lastSweep=null;
 if(!fromFile)post('clearpath');
 updated(mark);stage.setView('iso');
 for(let a of $('views').children)a.classList.toggle('active',a.dataset.view==='iso');
 scene();outputs();$('inspector').scrollTop=0;run()
}
function maybe(fn){
 if(!dirty){fn();return}
 modal('当前工程有未保存的修改','<p>继续会放弃当前修改。也可以保存后再继续。</p>',[['取消',close],['放弃修改',()=>{close();fn()}],['保存并继续',()=>{close();save(false,fn)},true]])
}
$('examples').onclick=()=>{
 const explain=['圆形 LED、双凸玻璃透镜和平面接收器','两片 8 × 8 方形阵列与一片聚光镜','平面镜将 +Z 光路转向 +X','观察多次全反射和体吸收','100 lm，距离 100 mm，200 × 200 mm 接收面','圆孔裁光与透射扩散','平行光入射平凸镜，在焦点附近统计光斑','反向 LED 与焦距 15 mm 的反光杯','75° 朗伯光锥，查看方位平均光强分布'];
 modal('打开示例',M.examples.map((ex,i)=>'<button class="example" data-example="'+i+'">'+icon(['lens','mla','mirror','box','source','diffuser','lens','parabola','rays'][i])+'<div><b>'+esc(ex.name)+'</b><span>'+explain[i]+'</span></div></button>').join(''),[['取消',close]],495);
 for(let b of body.querySelectorAll('[data-example]'))b.onclick=()=>{close();maybe(()=>{$('tabs').querySelector(b.dataset.example==='8'?'[data-tab=angle]':'[data-tab=map]').click();load(M.examples[+b.dataset.example])})}
};
$('new').onclick=()=>maybe(()=>load(M.make('未命名工程',[M.object('source'),M.object('screen')])));
function accept(text,fromFile){
 try{let v=JSON.parse(text.replace(/^\uFEFF/,''));E.validate(v);load(v,fromFile);if(fromFile)post('accept')}
 catch(e){toast('无法打开工程 · '+e.message);post('reject')}
}
function write(kind,name,text,as=false){
 const stem=name.replace(/[\\/:*?"<>|]/g,'_').slice(0,75);
 if(native){post('write',{kind,name:stem,text,as});return}
 const a=document.createElement('a');a.download=stem+'.'+kind;
 const url=kind==='png'?text:URL.createObjectURL(new Blob([kind==='csv'?'\ufeff':'',text],{type:'text/plain;charset=utf-8'}));
 a.href=url;a.click();if(kind!=='png')setTimeout(()=>URL.revokeObjectURL(url),500);
 if(kind==='ezl'){updated(false);const cb=saving?.cb;saving=null;cb?.()}
}
function save(as=false,cb=null){
 try{E.validate(model)}catch(e){toast(e.message);return}
 saving={rev:revision,cb};write('ezl',model.name,JSON.stringify(model,null,2),as)
}
$('save').onclick=()=>save();$('as').onclick=()=>save(true);
$('open').onclick=()=>maybe(()=>native?post('open'):$('import').click());
$('import').onchange=async e=>{const f=e.target.files[0];if(f)accept(await f.text(),false);e.target.value=''};
$('csv').onclick=()=>{const s=sensor(),roi=tab==='map'?regionBox:null;if(s)write('csv',model.name+'_'+s.name+(tab==='angle'?'_配光':roi?'_选区照度':'_照度'),tab==='angle'?E.angularCSV(s):E.csv(s,roi))};
$('png').onclick=()=>{const s=sensor();if(s)write('png',model.name+'_'+s.name+'_'+tab,P.image(s,tab,$('palette').value,$('curve').value==='sqrt',regionBox))};
$('shot').onclick=()=>write('png',model.name+'_光路',$('view').toDataURL());
window.addEventListener('keydown',e=>{
 if(dlg.open)return;
 const edit=['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName);
 if(e.ctrlKey){
  const k=e.key.toLowerCase();
  if(k==='s'){e.preventDefault();if(edit)e.target.blur();save(e.shiftKey)}
  if(k==='n'||k==='o'){e.preventDefault();$(k==='n'?'new':'open').click()}
  if(!edit&&(k==='z'||k==='y')){e.preventDefault();undo(k==='y'||e.shiftKey)}
 }
 if(!edit&&e.key==='Delete')$('delete').click();
 if(e.key==='F5'){e.preventDefault();if(edit)e.target.blur();run()}
 if(e.key==='F1'){e.preventDefault();$('help').click()}
 if(edit&&e.key==='Enter')e.target.blur()
});
if(native)native.addEventListener('message',e=>{
 let d=e.data;
 if(d.action==='load'){accept(d.text,true)}
 if(d.action==='result'){
  if(d.ok)toast('已保存 · '+d.path);else if(d.error)toast(d.error);
  if(d.kind==='ezl'&&saving){
   const {rev,cb}=saving;saving=null;
   if(d.ok&&rev===revision){updated(false);cb?.()}
  }
 }
 if(d.action==='error')toast(d.text);
 if(d.action==='closing'){if(dlg.open)close();maybe(()=>post('exit'))}
});
function boot(){
 let old;
 try{old=JSON.parse(localStorage.getItem('draft'));E.validate(old)}catch{old=null}
 scene();outputs();run();post('boot');
 if(old&&!location.search.includes('file')&&!location.search.includes('test')){
  modal('发现未保存的工程','上次编辑的工程 “'+esc(old.name)+'” 可以恢复。',[['忽略',()=>{close();updated(false)}],['恢复工程',()=>{close();load(old,false,true)},true]])
 }
}
window.EZApp={get model(){return model},get result(){return result},get revision(){return revision},load,run,select,accept};
boot();
})();
