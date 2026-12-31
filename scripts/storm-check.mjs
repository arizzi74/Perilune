// Render the first discharge as a pilot would see it, with a simulation
// tick before the first camera update. No service or model calls.
import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const tag=process.env.TAG||'storm'
const {browser,p,errors,shot}=await studio({width:+process.env.W||360,height:+process.env.H||738,touch:true,quality:process.env.Q||'low'})
try{
 const bodies=await p.evaluate(async()=>{
  await view.maps.prepareClouds()
  controls.action('scenario')
  const ids=Array.from(document.querySelector('#probe-picker').options,x=>x.value)
  controls.action('close')
  return ids
 })
 assert.equal(bodies.length,19)
 const targets=process.argv.length>2?process.argv.slice(2):bodies
 const frame=async id=>p.evaluate(id=>{
  flight.reset(id+'-storm')
  for(let i=0;i<57;i++){
   flight.advance(.05)
   view.rig.update(flight,.05)
  }
  view.draw(flight,.001);hud.update(true)
  document.querySelector('#toast').hidden=true
  return {flash:view.sky.storm,wind:flight.d.wind,chute:flight.s.chuteStage,pressure:flight.d.air.pressure}
 },id)
 for(const id of targets){
  assert.ok(bodies.includes(id),id)
  const state=await frame(id)
  assert.ok(state.flash>.5&&state.chute===2&&Number.isFinite(state.wind),id)
  const path=tag+'-'+id
  await shot(path)
  const {channels}=await sharp('checks/'+path+'.png').stats()
  assert.ok(channels.slice(0,3).some(c=>c.max>180&&c.stdev>6),id+' features missing')
  console.log(id,state.flash.toFixed(2),Math.round(state.wind),'m/s',(state.pressure/100000).toFixed(1),'bar')
 }
 await p.evaluate(()=>{
  if(hud.clean)hud.toggle()
  controls.action('storm/neptune')
  controls.action('lightning')
 })
 assert.equal(await p.locator('#probe-picker').inputValue(),'neptune')
 assert.equal(await p.locator('[data-action="lightning"]').getAttribute('aria-checked'),'false')
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('perilune.settings')).lightning),false)
 await shot(tag+'-settings')
 await p.evaluate(()=>{controls.action('close');if(!hud.clean)hud.toggle()})
 assert.equal((await frame('neptune')).flash,0)
 await shot(tag+'-off')
 await p.evaluate(()=>controls.action('lightning'))
 assert.ok((await frame('neptune')).flash>.5)
 await p.emulateMedia({reducedMotion:'reduce'})
 assert.equal((await frame('neptune')).flash,0)
 await p.emulateMedia({reducedMotion:'no-preference'})
 for(const [id,bar] of [['uranus',200],['neptune',400],['jupiter',890]]){
  const depth=await p.evaluate(([id,bar])=>{
   flight.reset(id+'-storm')
   for(let i=0;i<8000&&flight.ap&&flight.d.air.pressure<bar*1e5;i++)flight.advance(.15)
   view.draw(flight,1);hud.update(true)
   document.querySelector('#toast').hidden=true
   return [flight.d.air.pressure,flight.s.chuteStage,flight.s.destroyed]
  },[id,bar])
  assert.ok(depth[0]>=bar*1e5&&!depth[1]&&!depth[2],id)
  await shot(tag+'-'+id+'-deep')
 }
 await p.evaluate(()=>{
  if(hud.clean)hud.toggle()
  controls.action('record')
 })
 await p.locator('#plot-value').selectOption({label:'Wind (+ east)'})
 const line=await p.locator('#plot-line').getAttribute('d')
 assert.ok(line.startsWith('M')&&line.includes('L')&&!line.includes('NaN'))
 await shot(tag+'-wind')
 const plot=await p.locator('#panel').evaluate(el=>el.scrollWidth-el.clientWidth)
 assert.ok(plot<=2)
 assert.deepEqual(errors,[])
 console.log('PASS',targets.length,'storm cameras, wind chart, flash preference, reduced motion and deep layers')
}finally{await browser.close()}
