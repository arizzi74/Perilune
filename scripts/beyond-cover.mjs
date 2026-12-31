// Alternate camera for the playable film's first still. Leave the left of
// the image open for the responsive title and play control.
import {strict as assert} from 'node:assert'
import {mkdir,rename,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

process.env.SILENT='1'
process.env.OPTICS='ultra'
const target='checks/atlas10'
const publish=process.argv.includes('--publish')
await mkdir(target,{recursive:true})
const {p,browser,base,errors}=await pilot({width:1920,height:1080,quality:'high',local:!process.env.TEST_BASE})
try{
 p.setDefaultTimeout(360000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=f=>f.name==='animate'?0:raf(f)
 })
 const url=new URL(base)
 url.search='renderer=webgpu&quality=high&deep=andromeda&vehicle=aurora'
 await p.goto(url.href,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:200})
 const data=await p.evaluate(async()=>{
  const rig=view.rig
  flight.setThrottle(.44)
  for(let i=0;i<12;i++)flight.advance(.05)
  rig.change('chase')
  rig.update(flight,.05)
  rig.pitch=-.048;rig.yaw=.04
  view.cameraEffect=cam=>{
   const span=Math.max(flight.s.spec.length,flight.s.spec.beam)*.97
   const range=span/Math.tan(cam.fov*Math.PI/360)
   cam.rotateZ(-.05)
   cam.position.set(-.518*span*cam.aspect,.33*span,range).applyQuaternion(cam.quaternion)
   cam.updateMatrixWorld()
  }
  view.optics.photograph=true
  await view.optics.warm(()=>view.draw(flight,.06),250000)
  if(!view.optics.native||view.optics.holdingFrame)throw Error('Missing native image')
  return view.optics.output.toDataURL('image/png').split(',')[1]
 })
 const frame=Buffer.from(data,'base64')
 const meta=await sharp(frame).metadata()
 assert.deepEqual([meta.width,meta.height],[1920,1080])
 await writeFile(target+'/beyond-cover.png',frame)
 assert.deepEqual(errors,[])
 if(publish){
  const dst='public/beyond-posters/andromeda.webp'
  await sharp(frame).webp({quality:95,effort:6}).toFile(dst+'.tmp')
  await rename(dst+'.tmp',dst)
 }
 console.log('Saved the native 1920 × 1080 cover'+(publish?' for publication.':'.'))
}finally{await browser.close()}
