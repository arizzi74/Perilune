import {pilot} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const mobile=process.env.MOBILE==='1'
const output='checks/limb/'+(process.env.OPTICS||'standard')+(mobile?'-phone':'')
mkdirSync(output,{recursive:true})
const {p,errors,browser,base}=await pilot({width:mobile?390:1024,height:mobile?844:584,touch:mobile,local:true,quality:'low'})
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?start=earth',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(async mode=>{
  hud.update(true)
  if(!hud.clean)hud.toggle()
  const {scenicPass,magneticLatitude}=await import('/space/src/expedition/optics/routes.ts')
  window.magneticLatitude=magneticLatitude
  view.optics.mode=mode
  if(mode==='cinema')view.quality='high'
  window.jumpScenic=id=>{
   flight.reset('earth')
   flight.navigate('warp','earth',undefined,undefined,scenicPass(flight.e,id))
   if(!flight.jump)throw Error('Jump not available')
   for(let j=0;j<175&&flight.jump;j++)flight.advance(.07)
   view.rig.change('chase')
   view.draw(flight,.017)
  }
 },process.env.OPTICS||'standard')
 for(const mode of (process.env.PASSES||'aurora polar sunrise').split(' ')){
  await p.evaluate(mode=>window.jumpScenic(mode),mode)
  await p.waitForTimeout(470)
  const ages=(process.env.AGES||(mode==='sunrise'?'0 12 27 68':'0 42 160 270')).split(' ').map(Number)
  let prior=0
  for(const time of ages){
   const {png,lat,err,night}=await p.evaluate(age=>{
    for(let i=0;i<age*10;i++)flight.advance(.1)
    view.draw(flight,.033)
    return {png:view.canvas.toDataURL(),lat:magneticLatitude(flight.e,flight.d.n),err:view.renderer.getContext().getError(),night:view.sky.visibility}
   },time-prior)
   prior=time
   const buf=Buffer.from(png.split(',')[1],'base64')
   const file=output+'/'+mode+'-'+time+'.png'
   writeFileSync(file,buf)
   const {channels}=await sharp(buf).stats()
   console.log(mode,time,lat.toFixed(2),night.toFixed(2),channels.slice(0,3).map(c=>c.mean.toFixed(1)))
   assert.ok(channels.slice(0,3).some(c=>c.stdev>3&&c.mean<230))
   assert.equal(err,0)
  }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
