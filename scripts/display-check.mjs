import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'

// Recreate a mobile graphics interruption with the browser's real WebGL
// loss extension. Check that controls, voices and flight time stay inert.
const engine=process.env.TEST_ENGINE||'chromium'
const {p,errors,base,shot,browser}=await pilot({width:390,height:844,local:true,touch:true,quality:'low'})
const extended=process.argv.includes('--extended')
const dir='display/'+engine
mkdirSync('checks/display',{recursive:true})
const q=()=>p.evaluate(()=>[flight.startCount,flight.time,flight.s.primary,flight.s.p.toArray(),flight.s.u.toArray(),flight.s.fuel])
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?(window.refreshStep=fn,0):raf(fn)})
 let release
 const stall=new Promise(r=>release=r)
 if(extended)await p.route('**/maps/solar.bin',async route=>{await stall;await route.continue()},{times:1})
 await p.goto(base+(extended?'?expedition=home':'?start=earth'),{waitUntil:'domcontentloaded'})
 if(extended){
  await p.waitForFunction(()=>window.view?.maps?.total>0)
  await p.evaluate(()=>{window.handle=view.renderer.getContext().getExtension('WEBGL_lose_context');window.handle.loseContext()})
  const alert=p.locator('#display-error')
  await alert.waitFor()
  release()
  await p.waitForFunction(()=>view.ready)
  assert.ok(await alert.isVisible())
  assert.equal(await p.locator('#expedition').isVisible(),false)
  await p.evaluate(()=>window.handle.restoreContext())
  await p.locator('#expedition').waitFor()
  assert.ok(await p.evaluate(()=>flight.paused))
  await p.evaluate(()=>{controls.exp.close();flight.paused=false})
  console.log('Initial loading resumed safely')
 }
 await p.locator('#boot').waitFor({state:'detached',timeout:120000})
 const render=async()=>{
  const {png,err}=await p.evaluate(()=>{
   view.draw(flight,.017);hud.update(true)
   return {png:view.canvas.toDataURL(),err:view.renderer.getContext().getError()}
  })
  assert.equal(err,0)
  const data=Buffer.from(png.split(',')[1],'base64')
  const stats=await sharp(data).stats()
  assert.ok(stats.channels[2].stdev>10,'No visible scene after restore')
  return data
 }
 await p.evaluate(()=>{flight.course=undefined;hud.update(true);window.loss=()=>view.renderer.getContext().getExtension('WEBGL_lose_context')})
 assert.ok(await p.evaluate(()=>!!window.loss()),'This browser requires the WebGL lose context extension for this test.')
 await render()
 await p.keyboard.down('Space')
 await p.keyboard.down('w')
 assert.equal(await p.evaluate(()=>flight.s.throttle),1)
 for(const name of ['burn','menu','aurora','studio',...(extended?['calendar','galaxy','cinema']:[])]){
  if(name==='menu')await p.evaluate(()=>controls.exp.open('journal'))
  if(name==='aurora'){
   await p.evaluate(()=>{controls.exp.close();controls.action('giant-aurora/jupiter')})
   await render()
  }
  if(name==='studio')await p.evaluate(()=>{controls.action('view/chase');flight.paused=false;controls.action('studio');controls.exp.studio.frame(.03)})
  if(name==='calendar')await p.evaluate(()=>{controls.exp.studio.close();flight.paused=false;controls.action('events/cme')})
  if(name==='galaxy')await p.evaluate(()=>{flight.paused=false;controls.action('galaxy')})
  if(name==='cinema'){
   await p.evaluate(()=>{view.optics.mode='cinema'})
   await p.evaluate(()=>controls.exp.choose('site/finisio'))
   assert.ok(await p.evaluate(()=>flight.d.id.startsWith('mw')))
   await render()
  }
  const before=await q()
  await p.evaluate(()=>{window.handle=window.loss();window.handle.loseContext()})
  const alert=p.locator('#display-error')
  await alert.waitFor()
  const check=await alert.evaluate(el=>{
   const r=el.querySelector('button').getBoundingClientRect()
   return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+3))&&el.matches(':modal')
  })
  assert.ok(check)
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'display-title')
  if(name==='menu')await shot(dir+'-notice')
  await p.keyboard.up('w')
  await p.keyboard.up('Space')
  for(const key of ['Escape','p','Space','v','1','5'])await p.keyboard.press(key)
  await p.evaluate(()=>window.refreshStep(performance.now()))
  assert.deepEqual(await p.evaluate(()=>[flight.paused,controls.keys.size,flight.s.throttle,flight.axes.length(),!!controls.computer.thinking,!!controls.computer.active,!!controls.computer.access.shown]),[true,0,0,0,false,false,false])
  assert.deepEqual(await q(),before)
  assert.ok(await alert.isVisible())
  await p.evaluate(()=>window.handle.restoreContext())
  await alert.waitFor({state:'detached'})
  assert.deepEqual(await p.evaluate(()=>[view.quality,view.optics.mode,flight.paused]),['low','standard',true])
  if(name==='menu')assert.ok(await p.locator('#expedition').isVisible())
  if(name==='studio')assert.deepEqual(await p.evaluate(()=>[controls.exp.studio.active,controls.exp.studio.play]),[true,false])
  if(name==='calendar'||name==='galaxy'){
   assert.deepEqual(await p.evaluate(name=>{
    const pane=name==='calendar'?controls.events:controls.galaxy
    const shown=pane.shown
    pane.close()
    return [shown,flight.paused]
   },name),[true,true])
  }
  const pic=await render()
  await sharp(pic).png().toFile('checks/'+dir+'-'+name+'.png')
  assert.deepEqual(await q(),before)
  console.log(name,'restored with original state')
 }
 const unexpected=errors.filter(e=>!/webgl context lost/i.test(e))
 assert.deepEqual(unexpected,[])
 console.log('PASS held keys released, dialog visible, voice disabled, scene and flight recovered')
}finally{await browser.close()}
