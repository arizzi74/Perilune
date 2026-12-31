// Capture the original game art in the pilot guide with the local Vite server running.
import assert from 'node:assert/strict'
import {studio} from './studio.mjs'
const touch=!!process.env.MOBILE
const {browser,p,errors,shot}=await studio({width:+process.env.W||(touch?402:1440),height:+process.env.H||(touch?874:900),quality:process.env.Q||'auto',touch})
try{
 await p.addStyleTag({content:'#restore,#toast{display:none!important}'})
 await p.evaluate(()=>{window.flight.course=undefined})
 const scenes=process.argv.slice(2)
 for(const scene of (scenes.length?scenes:['gargantua','miller','mann','edmunds','miller-sea','mann-ice','edmunds-valley','edmunds-disk'])){
  const [id,mode]=scene.split('-')
  const info=await p.evaluate(async ({id,mode,ui})=>{
   const {flight:f,view:g,hud:h}=window
   if(h.clean===ui)h.toggle()
   f.reset(id)
   if(['sea','ice','valley','disk'].includes(mode)){
    f.navigate('land',id)
    for(let i=0;i<50000&&f.ap;i++)f.advance(1/60)
    if(!f.s.onGround)throw Error('Did not arrive at '+id)
    if(mode==='sea')for(let i=0;i<245;i++)f.advance(.1)
   }
   g.rig.update(f,1)
   if(mode==='disk')g.rig.change('target',true)
   if(mode==='clouds')g.rig.observe(f,id)
   g.rig.update(f,1)
   g.maps.focus(f.d.id,g.quality)
   g.ground.update(f,g.maps.tileFiltering)
   if(f.d.alt<f.d.b.atmos*1.3)await g.maps.prepareClouds()
   return [id,f.phase,Math.round(f.time),f.d.alt.toFixed(2)]
  },{id,mode,ui:!!process.env.HUD})
  if(id!=='gargantua')await p.waitForFunction(()=>window.view.maps.high.has(window.flight.s.primary))
  await p.waitForFunction(()=>!window.view.ground.requested||['lunar','stone'].every(key=>window.view.ground.uniform[key].value.image?.complete))
  await p.evaluate(()=>{window.view.draw(window.flight,1);window.hud.update(true)})
  const name=(process.env.TAG||'frontier-')+scene
  await shot(name)
  console.log(name,info)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
