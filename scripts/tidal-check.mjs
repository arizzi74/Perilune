import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const mobile=process.env.MOBILE==='1'
const {p,errors,browser,base,shot}=await pilot({width:mobile?390:1190,height:mobile?844:770,local:true,quality:'low'})
mkdirSync('checks/tides',{recursive:true})
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?start=cygnus',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 console.log('ready')
 const ships=process.env.ALL?['pl01','starship','galactica','nuclear','shuttle','eagle','soyuz','dragon','apollo','modular']:['pl01','galactica']
 for(const id of ships){
  await p.evaluate(id=>{
   const f=flight
   f.reset('cygnus',id)
   f.enterHorizon('cygnus')
   for(let i=0;i<80&&f.jump;i++)f.advance(.14)
   if(!f.falling)throw Error('Missing fall '+id)
   f.paused=true
  },id)
  const times=id==='pl01'?[.75,2.4,4.7,8,11,15,19,24]:[.6,10,26]
  for(const time of times){
   const info=await p.evaluate(time=>{
    const f=flight,a=f.falling
    f.paused=false
    while(a.age<time-.00001)f.advance(Math.min(.13,time-a.age))
    f.paused=true;hud.update(true)
    const start=performance.now()
    view.draw(f,.06)
    const obj=view.fragments.object
    return {visible:!!obj?.visible,vertices:obj?.geometry.attributes.position.count,dt:Math.round(performance.now()-start),g:a.tideMS2/9.81}
   },time)
   if(time===10||time===11){console.log(id,info);assert.ok(info.visible&&info.vertices>100)}
   await shot('tides/'+(mobile?'phone-':'')+id+'-'+time)
  }
  await p.evaluate(()=>{
   flight.reset('earth')
   hud.update(true);view.draw(flight,.045)
   if(view.fragments.object||!view.fleet.group.matrixAutoUpdate)throw Error('Stale debris')
  })
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
