// Run against Vite on port 5178. FAULT=none, partial, or full runs one case.
// By default all cases run and the two repaired images are compared.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

process.env.OPTICS='ultra'
process.env.SILENT='1'
const modes=['none','partial','full']
const faults=process.env.FAULT?[process.env.FAULT]:modes
assert.ok(faults.every(mode=>modes.includes(mode)),'Unknown FAULT')
const control=process.env.CONTROL!=='0',hardware=process.env.HARDWARE==='1'
// RETINA=1 exercises the full-size single-pass MSAA path in High
// graphics, at the exact pixel dimensions of the reported ascent image.
const retina=process.env.RETINA==='1',pixelRatio=retina?2:1
const width=retina?2654:855,height=retina?1490:490,folder='checks/webgpu/starship'+(retina?'-retina':'')
const {browser,p,base,errors}=await pilot({width:width/pixelRatio,height:height/pixelRatio,pixelRatio,
 local:true,hardware,quality:retina?'high':'auto'})
const results=new Map()

// Stay clear of the limb and hull. On ascent, the expanding plume covers
// the whole lower right of the frame even when Earth has no colour at all.
function surface({pixels,projection,volume},other=pixels){
 const [ex,ey,ez,c,lx,ly,lz,flatten,rx,ry,rz,,ux,uy,uz]=projection
 let count=0,black=0,error=0
 for(let row=0;row<height;row+=3){
  const y=1-2*(row+.5)/height
  for(let col=0;col<width;col+=3){
   if(col>width*.24&&(!volume||col<width*.76))continue
   const x=2*(col+.5)/width-1
   const dx=lx+x*rx+y*ux,dy=(ly+x*ry+y*uy)*flatten,dz=lz+x*rz+y*uz
   const along=-(ex*dx+ey*dy+ez*dz)
   if(along<=0||along*along-(dx*dx+dy*dy+dz*dz)*c<.00015)continue
   const i=(row*width+col)*3
   black+=Number(Math.max(pixels[i],pixels[i+1],pixels[i+2])<=6)
   error+=Math.abs(pixels[i]-other[i])+Math.abs(pixels[i+1]-other[i+1])+Math.abs(pixels[i+2]-other[i+2])
   count++
  }
 }
 assert.ok(count>width*height*.02,'Too few visible Earth samples')
 return {black:black/count,mae:error/(3*count)}
}

try{
 p.setDefaultTimeout(retina?400000:180000)
 await p.addInitScript(()=>{
  const fault=new URLSearchParams(location.search).get('earth-test')
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  if(!navigator.gpu)return
  const proto=GPUDevice.prototype,create=proto.createShaderModule
  const queue=GPUQueue.prototype,write=queue.writeBuffer
  const test=window.earthTest={enabled:true,projection:[],shaders:[]}
  proto.createShaderModule=function(descriptor){
   const label=descriptor.label
   if(label!=='earth fragment'&&label!=='earth-air fragment')return create.call(this,descriptor)
   test.shaders.push(label)
   if(fault==='none')return create.call(this,descriptor)
   const main=descriptor.code.match(/fn pv_main\(\) \{([\s\S]+?)\n\}/)?.[1]
   const hit=main?.match(/\bvar (hit(?:_\d+)?): bool;/)?.[1]
   const distance=main?.match(/\bvar (dist(?:_\d+)?): f32;/)?.[1]
   if(!hit||!distance)throw Error('Missing Earth ray variables in '+label)
   const bounds=label==='earth fragment'?`${distance}<.107`:'pv_fragCoord.y<gpuViewportSize.y*.38'
   const mask=fault==='full'?hit:`${hit} && ${bounds}`
   // Lose a region underneath the haze on entry. The final-pass case
   // also covers a failure in the atmospheric scattering itself.
   const code=label==='earth-air fragment'&&fault==='partial'
    ?descriptor.code.replace(/let (\w+) = (earth\([^;]+\));/,`let $1 = select($2,vec3f(0.),${mask});`)
    :descriptor.code.replace(/(pv_fragColor = vec4<f32>\([^;]+\);)(?=\s+return;\s+\})/,
     `$1\n    if (${mask}) { pv_fragColor = vec4f(0.,0.,0.,pv_fragColor.a); }`)
   if(code===descriptor.code)throw Error('Missing Earth colour output in '+label)
   return create.call(this,{...descriptor,code})
  }
  queue.writeBuffer=function(buffer,offset,data,...rest){
   if(buffer.label==='Earth projection'){
    test.projection=Array.from(data)
    if(!test.enabled)data=new Float32Array(data.length)
   }
   return write.call(this,buffer,offset,data,...rest)
  }
 })
 await mkdir(folder,{recursive:true})
 for(const fault of faults){
  const url=new URL(base)
  url.search=new URLSearchParams({renderer:'webgpu',start:'earth',vehicle:'starship','earth-test':fault})
  await p.goto(url.href,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
  await p.evaluate(async ({width,height})=>{
   const [{LaunchScene},{LaunchPhysics},{windows}]=await Promise.all([
    import('/space/src/expedition/ascent/scene.ts'),import('/space/src/expedition/ascent/physics.ts'),
    import('/space/src/expedition/ascent/mission.ts')])
   const {view,flight,hud,earthTest}=window
   if(!hud.clean)hud.toggle()
   view.canvas.width=width;view.canvas.height=height;view.ratio=devicePixelRatio
   view.cameraEffect=undefined
   view.tilesAllowed=false
   const ascent=new LaunchScene(view)
   const launch=new LaunchPhysics(windows.day.hours*3600)
   ascent.bind(launch);launch.advance(290.5-launch.time)
   ascent.rig.select('chase')
   Object.assign(ascent.rig,{tilt:.36,yaw:4.15,zoom:.76})
   await view.maps.prepareClouds()
   window.prepareEntry=()=>{
    ascent.dispose()
    flight.reset('earth-entry','starship')
    for(let i=0;i<10000&&flight.ap&&flight.d.alt>79000;i++)flight.advance(1/30)
    if(flight.s.vehicle!=='starship'||flight.d.alt<78000||flight.d.alt>79000||flight.d.vr>=0)throw Error('Missed Starship entry corridor')
    view.rig.change('chase')
    view.rig.camera.aspect=width/height
   }
   window.take=async (scene,enabled)=>{
    const state=scene==='ascent'?launch:flight
    const draw=scene==='ascent'?()=>ascent.draw(launch,1/30,launch.time):()=>view.draw(flight,1)
    earthTest.enabled=enabled
    await view.optics.warm(draw,90000)
    const native=view.optics.extra
    if(!native)throw Error('Native WebGPU unavailable')
    native.film.reset()
    const frames=native.frames
    draw()
    const output=view.optics.output
    if(output.hidden||native.frames<=frames)throw Error('Native WebGPU frame missing')
    const image=output.toDataURL()
    await native.device.queue.onSubmittedWorkDone()
    const earth=view.sky.planets.get('earth').material
    const adapter=native.device.adapterInfo
    return {image,projection:earthTest.projection,volume:earth.defines.VOLUME,variant:native.draw.surfaces,
     shaders:earthTest.shaders,alt:state.alt??state.d.alt,
     msaa:native.film.local.samples,transient:native.film.transient,
     adapter:adapter&&{description:adapter.description,isFallbackAdapter:adapter.isFallbackAdapter}}
   }
  },{width,height})
  await p.waitForFunction(()=>view.maps.values.earth.value.image.width>=2048&&
   (!view.maps.allowTiles||view.maps.values.clouds.value.image.width>=4096),null,{polling:100})

  const capture=async (scene,enabled)=>{
   const {image,...frame}=await p.evaluate(([scene,enabled])=>window.take(scene,enabled),[scene,enabled])
   assert.ok(frame.projection[3]>0,'Expected Earth recovery projection')
   const entry=scene==='entry',shader=entry?'earth-air':'earth'
   assert.equal(frame.volume,+entry)
   if(retina&&frame.transient)assert.equal(frame.msaa,4)
   assert.ok(frame.variant.includes(shader)&&frame.shaders.includes(shader+' fragment'),'Expected '+shader+' draw')
   if(hardware)assert.ok(frame.adapter?.isFallbackAdapter===false&&!/swiftshader|llvmpipe/i.test(frame.adapter.description??''))
   const png=Buffer.from(image.split(',')[1],'base64')
   await writeFile(`${folder}/${scene}-${fault}${enabled?'':'-control'}.png`,png)
   const {data:pixels,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true})
   assert.deepEqual([info.width,info.height,info.channels],[width,height,3])
   return {...frame,pixels}
  }
  for(const scene of ['ascent','entry']){
   if(scene==='entry')await p.evaluate(()=>window.prepareEntry())
   const raw=control?await capture(scene,false):undefined
   const restored=await capture(scene,true)
   const normal=surface(restored)
   assert.ok(normal.black<.02,`${scene}/${fault} has black Earth pixels: ${normal.black}`)
   if(raw){
    const baseline=surface(raw,restored.pixels)
    if(fault==='none')assert.ok(baseline.mae<2,`${scene} healthy Earth changed: ${baseline.mae}`)
    if(fault==='partial')assert.ok(baseline.black>.04&&baseline.black<.9,`${scene} partial fault coverage: ${baseline.black}`)
    if(fault==='full')assert.ok(baseline.black>.8,`${scene} full fault coverage: ${baseline.black}`)
    console.log(scene,fault,Math.round(restored.alt),'m',JSON.stringify({normal,control:baseline}))
   }else console.log(scene,fault,Math.round(restored.alt),'m',JSON.stringify(normal))
   results.set(`${scene}/${fault}`,restored)
  }
 }
 for(const scene of ['ascent','entry']){
  const partial=results.get(`${scene}/partial`),full=results.get(`${scene}/full`)
  if(!partial||!full)continue
  const {mae}=surface(partial,full.pixels)
  assert.ok(mae<2.5,`${scene} partial and full repairs diverged: ${mae}`)
  console.log(scene,'partial/full mean RGB difference',mae.toFixed(3))
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
