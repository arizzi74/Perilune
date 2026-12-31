import {pilot} from './browser.mjs'
const touch=!!process.env.MOBILE,width=Number(process.env.W||1280),height=Number(process.env.H||720)
const {browser,p,errors,shot}=await pilot({width,height,touch,quality:process.env.Q||'auto',local:true})
try{
 // Avoid queueing 60 redundant full-resolution frames in a software GPU.
 await p.addInitScript(()=>{
  const actual=requestAnimationFrame
  window.requestAnimationFrame=callback=>callback.name==='animate'?(window.advanceFrame=callback,0):actual(callback)
 })
 await p.goto('http://127.0.0.1:5178/space/',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&document.querySelector('#boot')===null)
 console.log('ready')
 for(let item of process.argv.slice(2)){
  const [scenario,mode='chase',zoom='1',setting='',angle='0']=item.split(':')
  await p.evaluate(([sc,mode,zoom,setting,angle,hide])=>{
   const f=window.flight,g=window.view,hud=window.hud
   f.reset(sc)
   if(setting==='ground'){
    f.navigate('land',f.d.id)
    for(let i=0;i<6000&&f.ap;i++)f.advance(.1)
   }else if(setting==='splash'){
    f.navigate('entry','earth')
    for(let i=0;i<6000&&f.ap;i++)f.advance(.1)
   }else if(setting==='warp'){
    f.navigate('warp','io')
    for(let i=0;i<30&&f.ap;i++)f.advance(.1)
   }else if(setting.startsWith('alt')){
    const altitude=Number(setting.slice(3))
    if(sc==='kepler16b')f.navigate('entry',sc)
    for(let i=0;i<32000&&f.ap&&f.d.alt>altitude;i++)f.advance(.025)
   }else if(setting.startsWith('hover')){
    f.navigate('land',f.d.id)
    for(let i=0;i<32000&&f.ap&&f.d.height>Number(setting.slice(5));i++)f.advance(.025)
   }else if(setting==='jets'){
    f.translation.set(1,-1,0);f.setAttitude('hold');f.axes.set(1,0,0);f.advance(.139)
   }else if(setting==='fire'){f.setThrottle(.78);f.advance(.2)}
   g.rig.update(f,1)
   g.rig.change(mode);g.rig.zoom=Number(zoom);g.rig.yaw=Number(angle)
   g.rig.update(f,1)
   g.maps.focus(f.d.id==='sun'?'io':f.d.id,g.quality)
   if(!!hide!==hud.clean)hud.toggle()
   g.sky.tiles.last=-10000;g.sky.tiles.update(f,g.quality!=='low')
   g.ground.update(f)
   document.querySelector('#toast').hidden=true
  },[scenario,mode,zoom,setting,angle,process.env.CLEAN])
  if(process.env.RUN)await p.evaluate(process.env.RUN)
  await p.evaluate(()=>{if(window.flight.d.b.atmos>0&&window.flight.d.alt<window.flight.d.b.atmos*1.3)return window.view.maps.prepareClouds()})
  await p.waitForFunction(()=>!window.view.sky.tiles.pending&&(!['earth','moon','io','jupiter','europa','ganymede','callisto','draugr','poltergeist','phobetor'].includes(window.flight.s.primary)||window.view.maps.high.has(window.flight.s.primary)),null,{timeout:13000}).catch(()=>{})
  await p.waitForFunction(()=>!window.view.ground.requested||['lunar','stone'].every(key=>window.view.ground.uniform[key].value.image?.complete),null,{timeout:5500}).catch(()=>{})
  await p.waitForTimeout(140)
  const data=await p.evaluate(()=>{
   const {view,flight,hud,controls}=window
   if(view.renderer.info.render.frame<1)view.draw(flight,1)
   view.draw(flight,1);hud.update(true)
   if(flight.s.destroyed)controls.panels.show('ended')
   return [flight.d.alt,flight.d.height,flight.s.heat,flight.phase,view.renderer.info.render.calls,view.renderer.info.render.triangles]
  })
  console.log(item,data)
  await p.waitForTimeout(80)
  await shot((process.env.TAG||'still-')+item.replaceAll(':','-'))
 }
 if(errors.length){console.log(errors.length,'errors');process.exitCode=1}
}finally{await browser.close()}
