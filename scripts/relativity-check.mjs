import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const {p,errors,browser,base,shot}=await pilot({width:1250,height:806,local:true,quality:'low'})
mkdirSync('checks/relativity',{recursive:true})
const frame=()=>p.evaluate(()=>{const g=controls.exp.gravity;g.dirty=true;g.frame(.04)})
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?gravity=cygnus',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 console.log('ready')
 const start=await p.evaluate(()=>flight.snapshot())
 for(const [w,h] of [[1250,806],[390,844],[844,390],[320,568]]){
  await p.setViewportSize({width:w,height:h})
  await p.evaluate(()=>controls.exp.gravity.open('kerr','gargantua'))
  await frame()
  await shot('relativity/kerr-'+w)
  if(w===1250){
   await p.locator('#gravity-r-beta').fill('.30')
   await frame()
   await shot('relativity/kerr-boost')
   await p.locator('[data-gravity="bookmark"]').click()
  }
  await p.locator('[data-gravity="mode"]').click()
  await p.locator('#gravity-r-time').fill('.446')
  await frame()
  await shot('relativity/probe-'+w)
  assert.ok(await p.evaluate(()=>controls.exp.gravity.type==='probe'))
  if(w===390||w===1250){
   await p.locator('#gravity-r-time').fill('.77')
   await frame()
   await shot('relativity/redshift-'+w)
   await p.locator('#gravity-r-time').fill('.989')
   await frame()
   await shot('relativity/lost-'+w)
   await p.waitForSelector('#gravity-signal')
  }
  console.log(w)
 }
 await p.locator('[data-gravity=exit]').click()
 assert.deepEqual(await p.evaluate(()=>flight.snapshot()),start)
 assert.ok(await p.evaluate(()=>controls.exp.journal.rows.some(x=>x.kind==='science')))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
