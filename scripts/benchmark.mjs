import {pilot} from './browser.mjs'
// Local benchmark. Each pass blocks until its GPU work completes. No game
// state is sent to the server and no benchmark branch ships with the app.
const {browser,p,errors}=await pilot({width:393,height:852,touch:true,quality:process.env.Q||'auto',local:true})
try{
 await p.addInitScript(()=>{
  const actual=requestAnimationFrame
  window.requestAnimationFrame=callback=>callback.name==='animate'?(window.advanceFrame=callback,0):actual(callback)
 })
 await p.goto('http://127.0.0.1:5178/space/',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&document.querySelector('#boot')===null)
 await p.evaluate(()=>{window.view.maps.focus('earth',window.view.quality);window.view.rig.update(window.flight,1)})
 await p.waitForTimeout(1400)
 const run=async mode=>console.log(mode,await p.evaluate(mode=>{
   const {view:g,flight:f}=window
   const c=g.rig.camera,renderer=g.renderer,ctx=renderer.getContext()
   const buf=new Uint8Array(4)
   const start=performance.now()
   if(['prime','all','reduced'].includes(mode))g.draw(f,.016)
   if(mode==='sky'||mode==='low-sky'||mode==='stars'){
    g.sky.update(f,c,g.ratio,mode==='low-sky',1,mode!=='low-sky')
    if(mode==='stars')for(const m of g.sky.planets.values())m.visible=false
    renderer.clear()
    renderer.render(g.sky.scene,c)
   }
   if(mode==='ship'||mode==='lit'){
    const original=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=mode!=='lit'
    renderer.clear()
    renderer.render(g.scene,c)
    renderer.shadowMap.autoUpdate=original
   }
   if(mode==='shrink'){
    g.budget=.55;g.resize()
   }
   ctx.readPixels(0,0,1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,buf)
   return [Math.round(performance.now()-start),renderer.info.render.calls,renderer.info.render.triangles,renderer.domElement.width]
 },mode))
 for(const m of (process.env.PASSES||'prime all sky low-sky stars ship lit shrink reduced').split(' '))await run(m)
 console.log('errors',errors.length)
}finally{await browser.close()}
