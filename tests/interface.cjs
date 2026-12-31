/* Local, offline smoke & interaction tests. Usage: node tests/interface.cjs
   Set PLAYWRIGHT_CORE to an installed copy and CHROME_EXE to your local browser. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const path=require('path'),fs=require('fs'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'work','test');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_EXE||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-first-run','--disable-background-networking']});
 let errors=[],report=[];
 try{
  const pg=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  pg.setDefaultTimeout(18000);
  pg.on('pageerror',err=>errors.push(err.stack));
  pg.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await pg.route('**/*',r=>{
   const u=new URL(r.request().url()),file=path.join(root,'app',path.basename(u.pathname));
   return fs.existsSync(file)&&u.hostname==='ezlight.example'?r.fulfill({path:file}):r.abort()
  });
  const log=s=>{console.log('PASS',s);report.push(s)},click=s=>pg.locator(s).click(),idle=()=>pg.waitForFunction(()=>EZApp.result&&!document.querySelector('#run').classList.contains('busy'));
  const snap=s=>pg.screenshot({path:path.join(out,s+'.png')});
  await pg.goto('https://ezlight.example/index.html?test',{waitUntil:'domcontentloaded',timeout:45000});await idle();await snap('overview');
  const ready=await pg.evaluate(()=>({power:EZApp.result.power,hits:EZApp.result.hits,eff:EZApp.result.received/EZApp.result.power}));assert.ok(ready.hits>0&&ready.power===120);
  log('worker startup and first trace');
  for(const [width,height] of [[1040,690],[1100,720],[1280,750],[1366,768],[1440,900],[1920,1080]]){
   await pg.setViewportSize({width,height});await pg.waitForTimeout(100);
   const bad=await pg.evaluate(()=>['body','nav','header','.center','.viewbar','#editor','#tabs','#analysis','.analysisBody','#tree','#inspector'].filter(s=>{const a=document.querySelector(s);return a.scrollWidth>a.clientWidth+2}).map(s=>[s,document.querySelector(s).scrollWidth,document.querySelector(s).clientWidth]));
   if(bad.length)errors.push([width,bad]);
   if(width===1040)await snap('compact')
  }
  log('layout at 6 resolutions');
  await pg.setViewportSize({width:1440,height:900});
  for(let i=0;i<9;i++){
   await click('#examples');await click('[data-example="'+i+'"]');await idle();
   const {m,hits,invalid}=await pg.evaluate(()=>({m:EZApp.model.name,hits:EZApp.result.hits,invalid:EZApp.result.invalidRays}));
   assert.ok(hits>0&&!invalid,m);
   if([1,3,7,8].includes(i))await snap('example'+(i+1));
   if(i===1){
    const rt=await pg.locator('#plot').boundingBox(),x=rt.x+rt.width/2-16,y=rt.y+rt.height/2-5;
    await pg.mouse.move(x-53,y-53);await pg.mouse.down();await pg.mouse.move(x+53,y+53,{steps:8});await pg.mouse.up();
    await pg.locator('#clearRoi').waitFor();
    const check=pg.waitForEvent('download');await click('#csv');
    const csv=fs.readFileSync(await (await check).path(),'utf8').trim().split(/\r?\n/);
    const rows=csv.length-1,columns=csv[0].split(',').length-1;
    assert.ok(rows>12&&rows<50&&Math.abs(rows-columns)<=1);
    const roi=await pg.innerText('#roi'),cells=Number(roi.match(/(\d+) 个网格/)[1]);
    assert.equal(cells,rows*columns);
    const avg=csv.slice(1).flatMap(line=>line.split(',').slice(1).map(Number)).reduce((a,b)=>a+b,0)/cells;
    assert.ok(Math.abs(avg-Number(roi.match(/lm \/ ([0-9,.]+) lx/)[1].replaceAll(',','')))<.006);
    await snap('region');await click('#clearRoi');log('ROI drag and cropped CSV')
   }
   log('example '+m)
  }
  for(const [tab,unit] of [['cut','截线'],['enc','包围'],['map','照度'],['angle','命中']]){
   await click('[data-tab="'+tab+'"]');assert.ok((await pg.innerText('#readout')).includes(unit))
  }
  let dp=pg.waitForEvent('download');await click('#csv');let down=await dp;
  assert.ok(fs.readFileSync(await down.path(),'utf8').includes('azimuthal_average_cd'));
  await click('[data-tab=map]');dp=pg.waitForEvent('download');await click('#png');down=await dp;assert.equal(fs.readFileSync(await down.path()).readUInt32BE(0),0x89504e47);
  log('analysis views, angular CSV, PNG');
  await click('#examples');await click('[data-example="2"]');await idle();
  await click('#sweep');await pg.selectOption('#sf','k');await pg.fill('#smin','80');await pg.fill('#smax','100');await pg.fill('#steps','5');await click('#dfoot .primary');
  await pg.locator('[data-apply="2"]').waitFor();await snap('scan');await click('[data-apply="2"]');await idle();
  assert.equal(await pg.evaluate(()=>EZApp.model.objects[1].k),90);
  assert.ok(Math.abs(await pg.evaluate(()=>EZApp.result.received)-54)<1e-7);log('scan and apply point');
  await click('#undo');await idle();assert.equal(await pg.evaluate(()=>EZApp.model.objects[1].k),97);
  await click('#redo');await idle();assert.equal(await pg.evaluate(()=>EZApp.model.objects[1].k),90);
  log('undo and redo');
  await click('#auto');await click('#duplicate');await click('#delete');
  for(let type of ['lens','mirror','mla','parabola','stop','screen','absorber','source','box','diffuser']){
   await click('[data-add='+type+']');assert.equal(await pg.evaluate(()=>EZApp.model.objects.at(-1).type),type);
   await click('#delete');
  }
  assert.equal(await pg.evaluate(()=>EZApp.model.objects.length),3);
  log('add/remove ten component types and duplicate');
  await click('#auto');await idle();
  await click('[data-show="0"]');await pg.waitForFunction(()=>document.querySelector('#status').innerText.includes('光源'));await click('[data-show="0"]');await idle();
  log('source disabled and restored');
  await click('#settings');await pg.fill('#dbody input[data-key=seed]','222');await click('#dfoot .primary');await idle();
  assert.equal(await pg.evaluate(()=>EZApp.result.seed),222);
  for(let view of ['xy','yz','xz','iso'])await click('[data-view='+view+']');
  for(let el of ['#heat','#grid','#labels','#rays']){await click(el);await click(el)}
  const rect=await pg.locator('#view').boundingBox();await pg.mouse.move(rect.x+200,rect.y+200);await pg.mouse.down();await pg.mouse.move(rect.x+300,rect.y+222);await pg.mouse.up();await pg.mouse.wheel(0,-200);await click('#fit');
  log('settings, orientation, orbit, zoom and overlays');
  dp=pg.waitForEvent('download');await click('#save');down=await dp;const file=await down.path();
  await click('#new');await idle();assert.equal(await pg.evaluate(()=>EZApp.model.objects.length),2);
  await pg.setInputFiles('#import',file);
  await pg.waitForFunction(()=>EZApp.model.objects.length===3&&EZApp.result?.seed===222);
  log('save/new/reopen');
  await pg.selectOption('#count','5000000');
  await pg.waitForFunction(()=>{
   const run=document.querySelector('#run');
   if(!run.classList.contains('busy'))return false;
   run.click();return true
  });
  const stopped=await pg.innerText('#status');
  assert.ok(stopped.includes('停止'),stopped);
  log('cancel trace');
  await pg.selectOption('#count','10000');await idle();await click('#stats');await click('#dismiss');await click('#help');await click('#dismiss');
  assert.ok(!errors.length,JSON.stringify(errors));log('zero JS, layout and navigation errors');
 }catch(err){console.log(errors);throw err}
 finally{fs.writeFileSync(path.join(out,'gui.json'),JSON.stringify({report,errors},null,2));await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
