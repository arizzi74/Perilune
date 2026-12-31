// Native flight, adapter fallback and device-loss recovery. Defaults to a
// private no-HMR Vite server on :5181; TEST_BASE selects another existing base.
import {pilot} from './browser.mjs'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import sharp from 'sharp'

process.env.OPTICS='ultra'
delete process.env.TEST_ENGINE
const local='http://127.0.0.1:5181/space/'
let server
if(!process.env.TEST_BASE){
 server=await createServer({server:{host:'127.0.0.1',port:5181,strictPort:true,hmr:false},clearScreen:false})
 await server.listen()
 process.env.TEST_BASE=local
}
const base=process.env.TEST_BASE
const flightURL=new URL(base)
flightURL.searchParams.set('renderer','webgpu')

async function openFlight(page){
 const response=await page.goto(flightURL.href,{waitUntil:'domcontentloaded'})
 assert.equal(response?.status(),200)
 await page.waitForSelector('#talk',{state:'visible'})
 await page.waitForSelector('#boot',{state:'detached'})
 await page.waitForFunction(()=>document.querySelector('#elapsed')?.textContent!=='00:00:00')
}

async function state(page,selector){
 return page.evaluate(selector=>{
  const source=document.querySelector('#space'),output=document.querySelector('#optical-image')
  const canvas=document.querySelector(selector),rect=canvas?.getBoundingClientRect()
  const calls=window.__webgpuContextCalls||[]
  const sourceWebGL=calls.some(c=>c.id==='space'&&/^webgl/.test(c.name)&&c.ok)
  const sourceWebGPU=calls.some(c=>c.id==='space'&&c.name==='webgpu'&&c.ok)
  const outputWebGL=calls.some(c=>c.id==='optical-image'&&/^webgl/.test(c.name)&&c.ok)
  const outputWebGPU=calls.some(c=>c.id==='optical-image'&&c.name==='webgpu'&&c.ok)
  const view=window.view
  return {
   rect:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null,
   canvasWidth:canvas?.width||0,canvasHeight:canvas?.height||0,
   hud:!!document.querySelector('#talk')&&!document.querySelector('#talk').hidden,
   elapsed:document.querySelector('#elapsed')?.textContent,
   sourcePresent:!!source,sourceWebGL,sourceWebGPU,
   outputPresent:!!output,outputHidden:output?.hidden??true,outputWebGPU,outputWebGL,
   marker:output?.dataset.renderer||'',dev:!!view,
   native:view?.optics.native??!!outputWebGPU,mode:view?.optics.mode||'',
   contextCalls:calls.map(({name,id,ok})=>({name,id,ok}))
  }
 },selector)
}

async function pixels(page,rect){
 if(!rect)return {bright:0,peak:0}
 const image=await page.screenshot()
 const left=Math.max(0,Math.floor(rect.x)),top=Math.max(0,Math.floor(rect.y))
 const width=Math.max(1,Math.min(Math.ceil(rect.width),Math.floor(page.viewportSize().width-left)))
 const height=Math.max(1,Math.min(Math.ceil(rect.height),Math.floor(page.viewportSize().height-top)))
 const {data}=await sharp(image).extract({left,top,width,height}).resize(32,32,{fit:'fill'}).raw().toBuffer({resolveWithObject:true})
 let bright=0,peak=0
 for(let i=0;i<data.length;i+=3){const value=data[i]+data[i+1]+data[i+2];if(value>18)bright++;peak=Math.max(peak,value)}
 return {bright,peak}
}

async function verifyFlight(){
 const {p,browser,errors}=await pilot({width:576,height:340,touch:true,quality:'low'})
 try{
  p.setDefaultTimeout(240000)
  // Keep the instrumentation passive: it records app requests and never asks
  // a canvas for a context itself, so startup assertions reflect app behavior.
  await p.addInitScript(()=>{
   const proto=HTMLCanvasElement.prototype,original=proto.getContext
   window.__webgpuContextCalls=[]
   if(window.GPUCanvasContext){
    const gpu=GPUCanvasContext.prototype,configure=gpu.configure
    gpu.configure=function(config){
     const result=configure.call(this,config)
     if(this.canvas.id==='optical-image')window.__testFlightDevice=config.device
     return result
    }
   }
   proto.getContext=function(name,...args){
    const result=original.call(this,name,...args)
    if(['webgpu','webgl','webgl2'].includes(name))window.__webgpuContextCalls.push({name,id:this.id,ok:!!result})
    return result
   }
  })
  await openFlight(p)
  await p.waitForFunction(()=>document.querySelector('#optical-image')&&!document.querySelector('#optical-image').hidden)
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const desktop=await state(p,'#optical-image');desktop.pixels=await pixels(p,desktop.rect)
  console.log(JSON.stringify({label:'small desktop native',result:desktop}))
  assert.ok(desktop.hud&&desktop.elapsed,'desktop keeps HUD and elapsed time')
  assert.ok(desktop.outputPresent&&!desktop.outputHidden&&desktop.outputWebGPU&&!desktop.outputWebGL,'native output uses a WebGPU context')
  assert.equal(desktop.sourceWebGPU,false,'flight source canvas does not request WebGPU')
  assert.equal(desktop.sourceWebGL,false,'native startup creates no WebGL context')
  assert.deepEqual(desktop.contextCalls.map(c=>c.name),['webgpu'],'only native output requests a GPU context at startup')
  assert.ok(desktop.pixels.peak>18&&desktop.pixels.bright>4,'desktop native output is not dark')

  // The same native flight resizes into a narrow mobile viewport.
  await p.setViewportSize({width:360,height:640})
  await p.waitForTimeout(500)
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const mobile=await state(p,'#optical-image');mobile.pixels=await pixels(p,mobile.rect)
  console.log(JSON.stringify({label:'small mobile native',result:mobile}))
  assert.ok(mobile.outputPresent&&!mobile.outputHidden&&mobile.outputWebGPU&&mobile.hud)
  assert.equal(mobile.canvasWidth,360);assert.equal(mobile.canvasHeight,640)
  assert.ok(mobile.pixels.peak>18&&mobile.pixels.bright>4,'mobile native output is not dark')

  // Capture the real configured device in the test browser. No app globals
  // are required to exercise recovery on an optimized production release.
  {
   const before=await p.evaluate(()=>{
    const view=window.view
    window.__webgpuCheck={canvas:document.querySelector('#space'),camera:view?.rig.camera,ship:view?.ship,flight:window.flight}
    return {elapsed:document.querySelector('#elapsed').textContent,place:document.querySelector('#location-name').textContent,
     preferred:JSON.parse(localStorage.getItem('perilune.settings')||'{}').optics}
   })
   await p.evaluate(()=>window.__testFlightDevice.destroy())
   await p.waitForFunction(previous=>window.__webgpuContextCalls?.some(c=>c.name==='webgl2'&&c.id==='space'&&c.ok)&&
    !document.querySelector('#optical-image')&&document.querySelector('#elapsed').textContent>previous,before.elapsed)
   await p.waitForTimeout(300)
   const recovered=await state(p,'#space');recovered.pixels=await pixels(p,recovered.rect)
   const continuity=await p.evaluate(()=>({
    canvas:window.__webgpuCheck.canvas===document.querySelector('#space'),
    place:document.querySelector('#location-name').textContent,
    preferred:JSON.parse(localStorage.getItem('perilune.settings')||'{}').optics,
    camera:window.__webgpuCheck.camera===window.view?.rig.camera,
    ship:window.__webgpuCheck.ship===window.view?.ship,
    flight:window.__webgpuCheck.flight===window.flight,
    firstWebGL:window.__webgpuContextCalls.find(c=>c.name==='webgl2')?.id||null,
    webglContext:window.__webgpuContextCalls.some(c=>c.name==='webgl2'&&c.id==='space'&&c.ok),
    pose:!window.view||Number.isFinite(window.view.rig.camera.position.x+window.view.rig.camera.position.y+window.view.rig.camera.position.z)
   }))
   console.log(JSON.stringify({label:'device-loss recovery',recovered,continuity}))
   assert.ok(recovered.hud&&recovered.sourceWebGL&&recovered.pixels.peak>18&&recovered.pixels.bright>4)
   assert.ok(continuity.canvas&&continuity.webglContext&&continuity.place===before.place)
   assert.equal(continuity.preferred,before.preferred,'device loss should not rewrite a graphics preference')
   if(desktop.dev)assert.ok(continuity.camera&&continuity.ship&&continuity.flight&&continuity.pose,'camera, ship and flight state continue after fallback creates WebGL2')
   assert.equal(continuity.firstWebGL,'space','recovery creates the WebGL context on the original flight canvas')
  }

  await p.addInitScript(()=>Object.defineProperty(navigator,'gpu',{configurable:true,value:undefined}))
  await openFlight(p)
  await p.waitForFunction(()=>window.__webgpuContextCalls?.some(c=>c.name==='webgl2'&&c.id==='space'&&c.ok))
  const fallback=await state(p,'#space');fallback.pixels=await pixels(p,fallback.rect)
  console.log(JSON.stringify({label:'adapter unavailable WebGL fallback',result:fallback}))
  assert.ok(fallback.hud&&fallback.elapsed&&fallback.sourceWebGL&&!fallback.outputPresent&&!fallback.outputWebGPU&&!fallback.native)
  assert.ok(fallback.pixels.peak>18&&fallback.pixels.bright>4,'adapter fallback has visible WebGL output and HUD')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}

try{
 await verifyFlight()
}finally{if(server)await server.close()}
