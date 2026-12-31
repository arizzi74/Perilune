// Build the four time-window images from this game's renderer. No remote
// imagery or fonts are needed. Run with the local Vite server available.
import {studio} from './studio.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {browser,p,errors}=await studio({width:672,height:504,quality:'high'})
try{
 await p.evaluate(()=>{
  const atlas=window.echoAtlas=document.createElement('canvas')
  atlas.width=1344;atlas.height=1008
 })
 const worlds=['earth','miller','mann','edmunds']
 for(const [index,id] of worlds.entries()){
  await p.evaluate(async id=>{
   const {flight:f,view:v}=window
   f.reset(id);v.rig.update(f,1)
   if(id!=='earth'){
    f.navigate('land',id)
    for(let i=0;i<50000&&f.ap;i++)f.advance(1/60)
    if(!f.s.onGround)throw Error('No landing on '+id)
    if(id==='miller')for(let i=0;i<245;i++)f.advance(.1)
   }
   v.rig.update(f,1)
   if(id==='mann')v.rig.iceSky=true
   if(id==='earth'){v.rig.pitch=-.09;v.rig.zoom=1.04}
   if(id==='edmunds'){v.rig.zoom=1.25;v.rig.yaw=.58}
   v.rig.update(f,1)
   v.maps.focus(id,v.quality)
   v.ground.update(f,v.maps.tileFiltering)
   if(id!=='earth')await v.maps.prepareClouds()
  },id)
  await p.waitForFunction(id=>window.view.maps.high.has(id),id)
  await p.waitForFunction(()=>!window.view.ground.requested||['lunar','stone'].every(key=>window.view.ground.uniform[key].value.image?.complete))
  await p.evaluate(index=>{
   const {flight,view,echoAtlas}=window
   view.draw(flight,1)
   echoAtlas.getContext('2d').drawImage(view.canvas,(index%2)*672,Math.floor(index/2)*504,672,504)
  },index)
  console.log('Captured',id)
 }
 const pixels=await p.evaluate(()=>window.echoAtlas.toDataURL('image/webp',.94))
 assert.match(pixels,/^data:image\/webp;base64,/)
 assert.deepEqual(errors,[])
 await writeFile('checks/echoes.webp',Buffer.from(pixels.split(',')[1],'base64'))
}finally{await browser.close()}
