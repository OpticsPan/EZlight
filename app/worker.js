'use strict';
importScripts('engine.js','trace.js');
self.onmessage=e=>{
 try{
  const {model,options,mode}=e.data;
  const notify=f=>postMessage({progress:f});
  if(mode==='sweep')postMessage({rows:EZ.sweep(model,options,notify)});
  else {
   const result=EZ.trace(model,notify,options);
   postMessage({result},Object.values(result.detectors).map(x=>x.flux.buffer));
  }
 }catch(err){postMessage({error:err.message})}
};
