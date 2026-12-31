import {pilot} from './browser.mjs'
import {existsSync} from 'node:fs'
// Deterministic recording of actual WebGL frames with a controlled wall clock.
export async function studio(options={}){
 const run=await pilot({width:1120,height:700,quality:'high',local:true,...options})
 const {p}=run
 await p.addInitScript(()=>{
  const actual=requestAnimationFrame
  window.requestAnimationFrame=callback=>callback.name==='animate'?(window.advanceFrame=callback,0):actual(callback)
 })
 if(!existsSync('public/thumbs/cygnus.webp')||!existsSync('public/thumbs/edmunds.webp')){
  await p.route('**/thumbs/*.webp',r=>!existsSync('public/thumbs/'+r.request().url().split('/').pop())?
   r.fulfill({path:'public/mark.svg',contentType:'image/svg+xml'}):r.continue())
 }
 await p.goto(process.env.STUDIO_URL||'http://127.0.0.1:5178/space/',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&document.querySelector('#boot')===null)
 await p.evaluate(()=>{if(!window.hud.clean)window.hud.toggle()})
 return run
}
