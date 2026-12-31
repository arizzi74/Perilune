import assert from 'node:assert/strict'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const timeout=240000
const target=new URL(process.env.TEST_BASE??'http://127.0.0.1:5178/space/')
assert.ok(['127.0.0.1','localhost','[::1]'].includes(target.hostname),'Use a local Vite server with development handles')
target.pathname=target.pathname.replace(/\/?$/,'/')
process.env.TEST_BASE=target.href
process.env.TEST_ENGINE='chromium'
process.env.OPTICS='ultra'
process.env.SILENT='1'

const {p,browser,context,errors}=await pilot({width:336,height:208,quality:'low'})
try{
 p.setDefaultTimeout(timeout)
 await context.routeWebSocket('**/api/**',socket=>socket.close())
 await context.route('**/*',route=>{
  const url=new URL(route.request().url())
  return url.origin===target.origin&&!url.pathname.includes('/api/')
   ?route.continue():route.fulfill({status:200,body:'{}',contentType:'application/json'})
 })
 await p.addInitScript(()=>{
  const state=window.recoveryTest={blockWebGL:true,requests:[]}
  const getContext=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   if(type==='webgpu'||type==='webgl2'){
    const blocked=type==='webgl2'&&state.blockWebGL
    state.requests.push({type,blocked,canvas:this.id})
    if(blocked)return null
   }
   return getContext.call(this,type,...args)
  }
  // Step the production frame callback by hand so the ship's state and the
  // failed fallback attempts can be compared at deterministic boundaries.
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?(state.frame=fn,0):raf.call(window,fn)
 })
 target.searchParams.set('renderer','webgpu')
 target.searchParams.set('start','earth')
 const response=await p.goto(target.href,{waitUntil:'domcontentloaded',timeout})
 assert.equal(response?.status(),200)
 await p.locator('#boot').waitFor({state:'detached'})
 await p.waitForFunction(()=>window.recoveryTest.frame&&window.view?.optics.native,null,{polling:100,timeout})
 assert.deepEqual(await p.evaluate(()=>recoveryTest.requests),[{type:'webgpu',blocked:false,canvas:'optical-image'}])
 assert.equal(await p.locator('#optical-image:not([hidden])').count(),1)
 assert.equal(await p.evaluate(()=>flight.paused),false)
 assert.deepEqual(errors,[])
 console.log('Native flight displayed without opening WebGL 2')

 const step=()=>p.evaluate(()=>recoveryTest.frame(performance.now()))
 const snapshot=()=>p.evaluate(()=>({
  sameFlight:flight===recoveryTest.flight,sameShip:flight.s===recoveryTest.ship,
  serial:flight.startCount,time:flight.time,primary:flight.s.primary,
  position:flight.s.p.toArray(),velocity:flight.s.u.toArray(),propellant:flight.s.prop
 }))

 await p.keyboard.down('Space')
 await p.keyboard.down('w')
 assert.equal(await p.evaluate(()=>flight.s.throttle),1)
 await p.evaluate(()=>{
  recoveryTest.flight=flight;recoveryTest.ship=flight.s
  const device=view.optics.extra.device
  void device.lost.then(info=>{recoveryTest.lossReason=info.reason})
  device.destroy()
 })
 await p.waitForFunction(()=>recoveryTest.lossReason&&!view.optics.ultraReady,null,{polling:100,timeout})
 assert.equal(await p.evaluate(()=>recoveryTest.lossReason),'destroyed')
 await step()
 const alert=p.getByRole('alertdialog',{name:'Display interrupted'})
 await alert.waitFor({state:'visible'})
 assert.match(await alert.innerText(),/Flight is paused\. WebGL 2 could not open this view/)
 assert.equal(await alert.evaluate(dialog=>dialog.matches(':modal')&&document.activeElement?.id==='display-title'),true)
 assert.equal(await p.locator('#optical-image').count(),0)
 assert.equal(await p.evaluate(()=>[...recoveryTest.requests].filter(r=>r.type==='webgl2').every(r=>r.blocked&&r.canvas==='space')),true)
 const attempts=await p.evaluate(()=>recoveryTest.requests.length)
 assert.ok(attempts>1,'The compatibility renderer did not attempt to open WebGL 2')
 const blocked=await snapshot()
 assert.ok(blocked.sameFlight&&blocked.sameShip)
 const failureErrors=[...errors]
 assert.ok(failureErrors.length<=1&&failureErrors.every(message=>/THREE\.WebGLRenderer: Error creating WebGL context/.test(message)))

 await p.keyboard.up('w')
 await p.keyboard.up('Space')
 for(const key of ['Escape','p','Space','w'])await p.keyboard.press(key)
 for(let i=0;i<5;i++)await step()
 assert.equal(await alert.isVisible(),true)
 assert.deepEqual(await p.evaluate(()=>[flight.paused,controls.keys.size,flight.s.throttle,flight.axes.length()]),[true,0,0,0])
 assert.equal(await p.evaluate(()=>recoveryTest.requests.length),attempts)
 assert.deepEqual(errors,failureErrors)
 assert.deepEqual(await snapshot(),blocked)
 console.log('Device loss displayed a modal alert, stopped input and avoided repeat initialization attempts')

 await p.evaluate(()=>{recoveryTest.blockWebGL=false})
 await alert.getByRole('button',{name:'Retry display'}).click()
 await alert.waitFor({state:'detached'})
 const recovered=await p.evaluate(()=>{
  recoveryTest.frame(performance.now())
  const gl=view.gl?.getContext()
  return {webgl2:gl instanceof WebGL2RenderingContext,err:gl?.getError(),
   status:view.optics.status,paused:flight.paused,png:view.canvas.toDataURL()}
 })
 assert.ok(recovered.webgl2&&recovered.paused)
 assert.equal(recovered.err,0)
 assert.match(recovered.status,/WebGL 2/)
 assert.deepEqual(await snapshot(),blocked)
 const {channels}=await sharp(Buffer.from(recovered.png.split(',')[1],'base64')).stats()
 assert.ok(channels.slice(0,3).some(c=>c.stdev>3),'The recovered WebGL 2 canvas was visually empty')

 await p.keyboard.press('p')
 assert.equal(await p.evaluate(()=>flight.paused),false)
 await p.keyboard.down('Space')
 await p.keyboard.down('w')
 await step()
 assert.deepEqual(await p.evaluate(()=>[flight.s.throttle,flight.axes.x]),[1,-1])
 await p.keyboard.up('w')
 await p.keyboard.up('Space')
 assert.equal(await p.evaluate(()=>flight.s.throttle),0)
 assert.ok((await snapshot()).time>blocked.time)
 assert.deepEqual(errors,failureErrors)
 console.log('Retry drew the original flight in WebGL 2 while paused; resume, steering and throttle worked')
}finally{await browser.close()}
