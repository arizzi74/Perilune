import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'

// Pixel and hit-target regression test for the actual interactive map. A
// cold visit must not allocate a separate compatibility renderer per panel.
const touch=!!process.env.MOBILE,gl=!!process.env.GL
if(!gl)process.env.OPTICS='ultra'
process.env.SILENT='1'
const {p,browser,base,errors,shot}=await pilot({width:touch?390:1016,height:touch?844:596,touch,quality:'low',local:!process.env.TEST_BASE})
const tag='webgpu/chart'+(touch?'-phone':'')+(gl?'-gl':'')
const button=async a=>p.locator('[data-gx="'+a+'"]').filter({visible:true}).first()[touch?'tap':'click']()
try{
 p.setDefaultTimeout(220000)
 p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(-440))})
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  const canvas=HTMLCanvasElement.prototype,ctx=canvas.getContext
  window.api=[]
  canvas.getContext=function(name,...args){
   if(['webgpu','webgl2','webgl'].includes(name))window.api.push(name)
   return ctx.call(this,name,...args)
  }
 })
 await p.goto(base+'?renderer='+(gl?'webgl':'webgpu')+'&start=lich&galaxy=all',{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 const plate=p.locator(gl?'.gx-space':'.gx-stage .instrument-image[data-renderer="webgpu"]')
 await plate.waitFor({state:'visible'})
 await p.waitForTimeout(500)
 const pixels=await plate.screenshot()
 const {channels}=await sharp(pixels).stats()
 const info=await p.evaluate(()=>({api,live:window.view?.optics.native,dev:!!window.view}))
 console.log('chart',info,channels.slice(0,3).map(c=>[c.mean.toFixed(2),c.stdev.toFixed(2)]))
 assert.ok(channels.slice(0,3).some(c=>c.stdev>3&&c.mean<245))
 if(!gl)assert.deepEqual(info.api,['webgpu','webgpu'])
 await shot(tag+'-disk')
 if(info.dev){
  const pin=await p.evaluate(()=>{
   const c=controls.galaxy.chart
   window.priorShip=flight.s
   const other=c.labels.find(l=>l.point&&l.point.system.address!==c.selection.system.address)
   if(!other)return
   const r=document.querySelector('.gx-overlay').getBoundingClientRect()
   return {x:r.x+other.x,y:r.y+other.y,address:other.point.system.address}
  })
  if(pin){
   if(touch)await p.touchscreen.tap(pin.x,pin.y)
   else await p.mouse.click(pin.x,pin.y)
   assert.equal(await p.evaluate(()=>controls.galaxy.chart.selection.system.address),pin.address)
   console.log('selected',pin.address)
  }
 }
 await button('orbits')
 await p.waitForTimeout(850)
 await shot(tag+'-system')
 await button('disk')
 await button('close')
 if(info.dev){
  const state=await p.evaluate(async()=>{
   await view.optics.warm(()=>view.draw(flight,.01))
   view.draw(flight,.01)
   return {ok:window.priorShip===flight.s,id:flight.s.primary,api,native:view.optics.native}
  })
  console.log('flight',state)
  assert.ok(state.ok&&state.id==='lich'&&state.native===!gl)
  if(!gl)assert.deepEqual(state.api,['webgpu','webgpu'])
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
