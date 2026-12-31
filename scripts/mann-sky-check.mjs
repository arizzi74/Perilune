import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
const tag=process.env.TAG||'mann-sky'
const {browser,p,errors,shot}=await studio({width:980,height:590,quality:process.env.Q||'high',touch:true})
try{
 await p.addStyleTag({content:'#toast{display:none!important}'})
 await p.evaluate(async()=>{
  const {flight:f,hud:h,view:v}=window
  f.reset('mann');v.maps.focus('mann',v.quality)
  await v.maps.prepareClouds()
  f.navigate('land','mann')
  for(let i=0;i<50000&&f.ap;i++)f.advance(1/60)
  if(!f.s.onGround)throw Error('Failed landing')
  if(h.clean)h.toggle()
  v.rig.update(f,1)
  v.ground.update(f,v.maps.tileFiltering)
 })
 await p.waitForFunction(()=>window.view.maps.high.has('mann'))
 await p.waitForFunction(()=>!window.view.ground.requested||['lunar','stone'].every(key=>window.view.ground.uniform[key].value.image?.complete))
 const frame=async()=>p.evaluate(()=>{
  const {hud:h,view:v,flight:f}=window
  v.rig.update(f,1);v.draw(f,1);h.update(true)
  return [v.rig.iceSky,h.clean]
 })
 for(const box of (process.argv.slice(2).length?process.argv.slice(2):['980x590','390x844','320x568','846x390'])){
  const [width,height]=box.split('x').map(Number)
  await p.setViewportSize({width,height})
  await p.evaluate(()=>view.resize())
  assert.deepEqual(await frame(),[false,false])
  await shot(tag+'-'+width)
  await p.locator('#ice-look').tap()
  assert.deepEqual(await frame(),[true,true])
  await shot(tag+'-v-'+width)
  await p.locator('#restore').tap()
  assert.deepEqual(await frame(),[false,false])
  console.log('Sky OK',width,height)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
