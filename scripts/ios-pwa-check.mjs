// Run with npm run dev. TEST_ENGINE=webkit checks the same layout in WebKit.
// The Linux browsers simulate iOS viewport measurements and the audio API.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const width=402,screenHeight=874,topInset=62
const {p,base,browser,errors}=await pilot({local:true,touch:true,width,height:screenHeight,quality:'low'})
try{
 await p.addInitScript(()=>{
  // Keep the instrument checks independent of 3D frame rate in CI.
  const raf=requestAnimationFrame.bind(window)
  window.requestAnimationFrame=callback=>callback.name==='animate'?0:raf(callback)
  window.locks=[]
  Object.defineProperties(navigator,{
   wakeLock:{configurable:true,value:{async request(type){
    const lock=Object.assign(new EventTarget(),{type,released:false,async release(){
     this.released=true
     this.dispatchEvent(new Event('release'))
    }})
    window.locks.push(lock)
    return lock
   }}},
   userAgent:{configurable:true,value:'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15'},
   standalone:{configurable:true,value:true},
   audioSession:{configurable:true,value:{type:'auto'}}
  })
  // Reproduce the legacy Home Screen viewport split while leaving the
  // production CSS formula in place.
  document.addEventListener('DOMContentLoaded',()=>{
   const style=Array.from(document.querySelectorAll('style')).find(el=>el.textContent.includes('--flight-height:100dvh'))
   style.textContent=style.textContent.replaceAll('100dvh','812px').replaceAll('100lvh','874px')
   document.documentElement.style.setProperty('--status-inset','62px')
  },{once:true})
 })
 await p.goto(base+'?renderer=webgl',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
 assert.equal(await p.locator('meta[name=apple-mobile-web-app-status-bar-style]').count(),0)
 assert.equal(await p.locator('html').getAttribute('class'),'ios-standalone')

 assert.deepEqual(await p.evaluate(async()=>{
  const state=()=>locks.map(l=>[l.type,l.released])
  const result=[state()]
  for(const value of ['hidden','visible','visible']){
   Object.defineProperty(document,'visibilityState',{configurable:true,value})
   document.dispatchEvent(new Event('visibilitychange'))
   await Promise.resolve()
   result.push(state())
  }
  delete document.visibilityState
  await locks.at(-1).release()
  window.dispatchEvent(new Event('pointerup'))
  await Promise.resolve()
  result.push(state())
  return result
 }),[
  [['screen',false]],[['screen',true]],
  [['screen',true],['screen',false]],[['screen',true],['screen',false]],
  [['screen',true],['screen',true],['screen',false]]
 ])
 const rect=selector=>p.locator(selector).boundingBox()
 const bar=await rect('#pwa-status-area')
 assert.deepEqual(bar,{x:0,y:0,width,height:topInset})
 assert.equal(await p.locator('#pwa-status-area').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(4, 9, 15)')
 assert.ok((await rect('#top')).y>=topInset+36)
 for(const layer of ['#space','#viewport','#hud','#shading']){
  assert.equal((await rect(layer)).height,screenHeight,layer+' covers the full screen')
 }
 let command=await rect('#command')
 assert.ok(command.y+command.height<=screenHeight&&screenHeight-command.y-command.height<40)
 assert.equal(await p.evaluate(()=>document.documentElement.scrollHeight),screenHeight)

 // The Spacetime dialog lives outside the flight HUD. Its toolbar,
 // title and leave button must clear the same legacy iOS blur.
 await p.evaluate(()=>window.controls.spacetime.open('bridge',new URLSearchParams('pilot=1')))
 const toolbar='.stx-top'
 const checkToolbar=async minimum=>{
  const bar=await rect(toolbar)
  const leave=await rect('.stx-leave')
  assert.ok(bar.y>=minimum&&bar.y<=minimum+5,'Spacetime toolbar at '+bar.y)
  assert.ok(leave.y>=minimum&&leave.x+leave.width<=p.viewportSize().width)
  assert.ok((await rect('.stx-intro')).y>=bar.y+bar.height)
 }
 await checkToolbar(topInset+36)
 await p.evaluate(()=>{
  document.documentElement.style.setProperty('--status-inset','0px')
  document.documentElement.style.setProperty('--flight-height','100dvh')
 })
 await p.setViewportSize({width:screenHeight,height:width})
 await checkToolbar(12)
 await p.setViewportSize({width,height:screenHeight-topInset})
 await checkToolbar(16)
 await p.locator('.stx-leave').tap()
 await p.locator('#spacetime').waitFor({state:'hidden'})
 await p.evaluate(()=>document.documentElement.style.removeProperty('--flight-height'))

 // A fresh install gives the page a viewport below the native status bar.
 // Neither the backing strip nor the layout should reserve that inset twice.
 await p.setViewportSize({width,height:screenHeight-topInset})
 await p.evaluate(()=>document.documentElement.style.setProperty('--status-inset','0px'))
 assert.equal((await rect('#space')).height,screenHeight-topInset)
 assert.equal((await rect('#viewport')).height,screenHeight-topInset)
 assert.equal((await rect('#top')).y,12)
 assert.equal((await rect('#pwa-status-area')).height,12)
 await p.waitForFunction(()=>Math.abs(window.view.rig.camera.aspect-402/812)<.001)
 assert.equal(await p.evaluate(()=>navigator.audioSession.type),'auto')

 const tap=action=>p.locator('[data-action="'+action+'"]').filter({visible:true}).first().tap()
 await tap('settings')
 await tap('sounds')
 await p.waitForFunction(()=>navigator.audioSession.type==='playback'&&window.controls.sound.ctx?.state==='running')
 await p.evaluate(()=>{
  Object.defineProperty(window.controls.computer.access,'valid',{get:()=>true})
  navigator.mediaDevices.getUserMedia=async()=>{
   window.requestedAudioMode=navigator.audioSession.type
   throw new DOMException('Denied by test','NotAllowedError')
  }
 })
 if(await p.locator('#panel').isVisible())await tap('close')
 await tap('talk')
 await p.waitForFunction(()=>window.requestedAudioMode)
 assert.equal(await p.evaluate(()=>window.requestedAudioMode),'play-and-record')
 await p.waitForFunction(()=>navigator.audioSession.type==='playback')
 assert.deepEqual(errors,[])
 console.log('Home Screen viewport, screen wake lock, header clearance, sound playback and denied microphone recovery passed.')
}finally{await browser.close()}
