// Rebuild the atlas plates from the actual flight renderer. Use the dev
// server with Vite's WebGPU shader library already compiled on port 5178.
import {pilot} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
process.env.OPTICS='ultra'
process.env.SILENT='1'
const output='public/beyond'
await mkdir(output,{recursive:true})
const {p,errors,browser,base}=await pilot({width:512,height:512,local:true,quality:'high'})
try{
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?renderer=webgpu&deep=andromeda&vehicle=aurora',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{timeout:180000})
 const ids=await p.evaluate(async()=>{
  const {galaxies}=await import('/space/src/expedition/deep/model.ts')
  return [...galaxies.map(g=>g.id),'midpoint','void','choir']
 })
 for(const id of ids){
  const shot=await p.evaluate(async id=>{
   const {deepPreset}=await import('/space/src/expedition/deep/model.ts')
   const {startDeep}=await import('/space/src/expedition/deep/flight.ts')
   const {view,flight}=window
   startDeep(flight,deepPreset(id))
   if(id==='choir')flight.s.deep.answer=flight.time-21
   view.rig.update(flight,1);view.rig.change('target')
   view.rig.zoom=id==='midpoint'?.89:id==='choir'?1:.87
   view.cameraEffect=cam=>{
    if(id==='andromeda')cam.rotateZ(.69)
    cam.updateMatrixWorld()
   }
   const draw=()=>view.draw(flight,1/60)
   draw()
   await view.optics.warm(draw,150000)
   if(!view.optics.native)throw new Error('WebGPU capture unavailable '+view.optics.status)
   draw()
   return view.optics.output.toDataURL('image/png')
  },id)
  const data=await sharp(Buffer.from(shot.split(',')[1],'base64')).resize(256).webp({quality:93,effort:6}).toBuffer()
  await writeFile(output+'/'+id+'.webp',data)
  console.log(id,data.length)
 }
 if(errors.length)throw Error(errors.join('\n'))
}finally{await browser.close()}
