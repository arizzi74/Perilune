import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import sharp from 'sharp'
const {browser,p,errors,shot}=await studio({width:+process.env.W||1024,height:+process.env.H||680,touch:!!process.env.MOBILE,quality:process.env.Q||'high'})
const tag=process.env.TAG||'sky'
try{
 for(const id of ['earth','jupiter','saturn','uranus','neptune','kepler16b','trappiste']){
  await p.evaluate(id=>{
   const f=window.flight,g=window.view,hud=window.hud
   f.reset(id);g.rig.update(f,1)
   if(!g.rig.observe(f,id))throw Error('Weather camera failed')
   g.maps.focus(id,g.quality)
   g.rig.weatherSpeed=3600
   if(hud.clean)hud.toggle()
   document.querySelector('#toast').hidden=true
  },id)
  if(id==='earth'||id==='jupiter')await p.waitForFunction(id=>window.view.maps.high.has(id),id)
  let last
  for(const [stage,sec,zoom] of [['globe',0,1],['start',0,.51],['move',9,.51],['halt',1,.51]]){
   const state=await p.evaluate(([sec,zoom,stage])=>{
    const f=window.flight,g=window.view
    const twin=f.constructor.branch(f.snapshot())
    const t0=g.sky.weather.value
    f.paused=stage==='halt'
    g.rig.zoom=zoom
    for(let i=0;i<sec*4;i++){
     if(!f.paused)twin.advance(.25)
     f.advance(.25)
     g.sky.update(f,g.rig.camera,1,false,1,false,false,g.rig.weatherId,g.rig.weatherSpeed)
    }
    g.draw(f,.016);window.hud.update(true)
    return {delta:f.s.p.distanceTo(twin.s.p),time:g.sky.weather.value-t0,url:g.canvas.toDataURL('image/png').split(',')[1]}
   },[sec,zoom,stage])
   const data=Buffer.from(state.url,'base64')
   const rendered=await sharp(data).removeAlpha().raw().toBuffer()
   if(stage==='globe')await shot(tag+'-'+id+'-panel')
   if(stage!=='halt')await fs.writeFile('checks/'+tag+'-'+id+'-'+stage+'.png',data)
   const change=last?last.reduce((t,v,i)=>t+Math.abs(v-rendered[i]),0)/rendered.length:0
   console.log(id,stage,change,state.time,state.delta)
   assert.ok(state.delta<1e-4)
   if(stage==='move'){assert.ok(change>.5);assert.ok(Math.abs(state.time-sec*3600)<.1)}
   if(stage==='halt'){assert.equal(state.time,0);assert.ok(change<.001,'Paused image drift exceeds round-off')}
   last=rendered
  }
  await p.evaluate(()=>{
   const {flight:f,view:g}=window
   f.paused=false;f.setThrottle(.4);g.rig.update(f,.01)
   if(g.rig.weather)throw Error('Weather view failed to release for manual flight')
  })
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
