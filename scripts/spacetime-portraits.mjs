// Run against the local Vite server. Capture the actual flight shaders,
// transfer and ship lighting on WebGPU, or set WEBGL=1 for compatibility.
import {renderCrossings} from './spacetime-capture.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'

const width=Number(process.env.W||1280),height=Number(process.env.H||720)
const gl=process.env.WEBGL==='1',ship=process.env.SHIP||'lyra',only=process.argv.slice(2)
const folder=process.env.QA_DIR||'checks/portraits-spacetime'
const times=process.env.TIMES?.split(',').map(Number)
const thumb=!!process.env.THUMBS
const show=process.env.HULL!=='0'&&!thumb
// The gallery mixes clear optical diagrams with silhouettes for scale.
const fleet={bridge:'lyra',branes:'lyra',bubbles:'lyra',loop:'lyra',
 torus:'asterion',metric:'asterion',boundary:'asterion',aberration:'asterion',
 ergosphere:'aurora',hypercube:'aurora',branches:'aurora',foam:'aurora'}
await mkdir(folder,{recursive:true})
await renderCrossings({width,height,gl,ship,show},async(entries,shoot)=>{
 for(const {id,hero} of entries){
  if(only.length&&!only.includes(id))continue
  for(const u of times||[hero]){
   const vehicle=process.env.FLEET?fleet[id]:ship
   const bytes=await shoot({id,u,vehicle:vehicle||ship,visible:show&&!!vehicle})
   const png=sharp(bytes),stats=await png.stats()
   assert.ok(stats.channels[0].stdev+stats.channels[1].stdev>4,id+' empty frame')
   const path=folder+'/'+id+(times?'-'+u:'')
   await writeFile(path+'.png',bytes)
   if(thumb)await png.resize(544,306).webp({quality:89}).toFile(path+'.webp')
   console.log(gl?'WebGL 2':'WebGPU',id,u,bytes.length)
  }
 }
})
