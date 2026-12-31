// Feed every physics tick to the real Earth guidance program and draw the
// transitions where major assets enter or leave the scene. The standing
// RAF is held so a software GPU can exercise this as a short regression.
import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
const engine=process.env.TEST_ENGINE||'chromium',quality=process.env.QUALITY||'low'
const {browser,p,base,errors,shot}=await pilot({local:true,quality,width:390,height:844,touch:true})
mkdirSync('checks/practice',{recursive:true})
const ground=[],log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a)
const stages=[410000,140000,95000,58000,33000,19800,12900,10100,8880,8450,7250,6650,5500,4900,4610,3720,3110,2940,2410,1900,1580,1060,933,890,550,179,93,67,31,9,1,0]
try{
 p.setDefaultTimeout(155000)
 p.on('request',r=>{if(/\/maps\/(?:lunar|stone)\.webp/.test(r.url()))ground.push(r.url())})
 p.on('console',m=>{if(m.text().startsWith('Recovery'))log(m.text())})
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?burn=entry',{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 await p.locator('#burn-planner[data-state=warning]').waitFor()
 await p.locator('#bn-entry input').check()
 const button=p.locator('[data-burn=execute]')
 await button.tap();await button.tap()
 await p.locator('#burn-planner').waitFor({state:'hidden'})
 for(const stop of stages){
  const stats=await p.evaluate(({stop,dt})=>{
   const {flight:f,view,hud,controls}=window
   const c=view.renderer.getContext(),stats=[]
   for(let i=0;i<4700;i++){
    if(f.d.height<=stop||f.s.onGround)break
    if(!f.ap||f.s.destroyed)throw Error('Recovery interrupted '+f.result)
    f.advance(dt)
   }
   for(let j=0;j<2;j++){
    controls.exp.tick(.05)
    view.draw(f,.05)
    hud.update(true)
    if(!j)console.log('Recovery '+stop+' '+Math.round(f.time)+' s, '+Math.round(f.d.height)+' m, canopy '+f.s.chuteStage)
    const rgba=new Uint8Array(4)
    c.readPixels(185,431,1,1,c.RGBA,c.UNSIGNED_BYTE,rgba)
    const info=view.renderer.info
    if(c.isContextLost()||c.getError())throw Error('GPU error at '+stop)
    stats.push([info.render.calls,info.render.triangles,info.memory.geometries,info.memory.textures])
   }
   return {stats:stats[1],result:f.result,ground:view.ground.requested,water:f.d.water,fuel:f.s.prop}
  },{stop,dt:Number(process.env.DELTA||.14)})
  log(stop,stats.stats,stats.result||'',stats.ground?'terrain':'sea')
  if([58000,8450,4610,2410,890,31,0].includes(stop))await shot('practice/recovery-'+engine+'-'+stop)
  if(!stop){assert.equal(stats.result,'Ocean splashdown');assert.equal(stats.water,true)}
 }
 assert.deepEqual(ground,[])
 assert.deepEqual(errors,[])
 log('PASS recovery rendering and open-water map usage')
}finally{await browser.close()}
