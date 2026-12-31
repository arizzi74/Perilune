import {pilot} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const mobile=process.env.MOBILE==='1'
const output='checks/optics/'+(process.env.OPTICS||'standard')+(mobile?'-phone':'')
mkdirSync(output,{recursive:true})
const {p,errors,browser,base}=await pilot({width:mobile?390:1016,height:mobile?844:596,touch:mobile,local:true,quality:'high'})
const mode=process.env.OPTICS||'standard'
const scenes=(process.env.OPTICS_SCENES||'earth earth:starship io:galactica moon:apollo jupiter jupiter-storm gargantua lich mw24w3 site-alps site-city site-ocean site-mars site-io sunview').split(' ')
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?start=earth'+(mode==='ultra'?'&renderer=webgpu':''),{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(async mode=>{
  hud.update(true)
  if(!hud.clean)hud.toggle()
  // Test rendering independently of asynchronous trajectory forecasts.
  // Auto-entry on reset can otherwise leave a worker loading when the next
  // unrelated optical scene takes over. Route checks run in their own test.
  flight.course=undefined
  window.placeTestSite=(await import('/space/src/expedition/sites.ts')).placeSite
  if('optics' in view)view.optics.mode=mode
  window.drawOptics=()=>{
   view.draw(flight,.017)
   return view.optics.output.toDataURL()
  }
 },mode)
 if(mode==='ultra')await p.waitForFunction(()=>view.optics.ultraReady,null,{polling:100,timeout:60000})
 for(const label of scenes){
  await p.evaluate(async label=>{
   const [key,vehicle='pl01']=label.split(':')
   if(key.startsWith('site-'))window.placeTestSite(flight,key.slice(5),vehicle)
   else flight.reset(key==='sunview'?'earth':key,vehicle)
   if(flight.d.b.atmos>0&&flight.d.alt<flight.d.b.atmos*1.3){
    await view.maps.prepareClouds()
    if(view.maps.droplets.value.image.depth!==96)throw Error('Missing atmospheric density field for '+key)
   }
   view.rig.change('chase')
   view.cameraEffect=key==='sunview'?cam=>{
    cam.lookAt(cam.position.clone().addScaledVector(flight.e.sunDir('earth'),50))
    cam.rotateY(-.31)
   }:undefined
   await view.optics.warm(()=>view.draw(flight,.017))
   if(!view.optics.ultraReady)view.draw(flight,.017)
  },label)
  await p.waitForTimeout(330)
  const {png,info}=await p.evaluate(async()=>{
   await view.optics.warm(()=>view.draw(flight,.017))
   const png=window.drawOptics()
   if(view.optics.native)return {png,info:{err:0,valid:!view.optics.extra.status,
    ultra:true,enabled:view.optics.active,frames:view.optics.extra.frames,draws:view.optics.extra.draw.draws}}
   const gl=view.renderer.getContext()
   const info={err:gl.getError(),textures:view.renderer.info.memory.textures,
    ultra:view.optics?.output?.id==='optical-image',enabled:view.optics?.active,reflections:view.scene.environment?.isRenderTargetTexture,valid:!view.renderer.getRenderTarget()}
   return {png,info}
  })
  const file=output+'/'+label.replace(':','-')+'.png'
  writeFileSync(file,Buffer.from(png.split(',')[1],'base64'))
  const {channels}=await sharp(file).stats()
  console.log(label,channels.slice(0,3).map(c=>c.mean.toFixed(1)),info)
  assert.ok(channels.slice(0,3).some(c=>c.stdev>3&&c.mean<230),label+' empty image')
  assert.equal(info.err,0);assert.ok(info.valid)
  if(['cinema','ultra'].includes(mode))assert.ok(info.enabled)
  if(mode==='ultra')assert.ok(info.ultra)
 }
 if(mode==='ultra'){
  await p.evaluate(()=>view.optics.extra.device.destroy())
  await p.waitForFunction(()=>view.optics.mode==='cinema'&&!document.querySelector('#optical-image'))
  await p.evaluate(()=>view.draw(flight,.017))
  assert.equal(await p.evaluate(()=>view.renderer.getContext().isContextLost()),false)
  console.log('Device loss returned to WebGL without a reload')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
