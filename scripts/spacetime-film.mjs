// Fixed-time native WebGPU recording with the same seven edits as the
// stereo pass. Encode with node --import tsx scripts/spacetime-media.mjs.
// --resume skips completed frames from an interrupted recording.
import {renderCrossings} from './spacetime-capture.mjs'
import {shots,cameraAt} from './spacetime-edits.mjs'
import {mkdir,writeFile,rename,stat} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const width=Number(process.env.W||1600),height=Number(process.env.H||900)
const fps=24,total=20*fps
const folder='checks/paths/film'
const path=index=>folder+'/frames/'+String(index).padStart(4,'0')+'.png'
const resume=process.argv.includes('--resume')
const preview=process.argv.includes('--preview')
const travel=['lyra',null,'lyra',null,'asterion','asterion',null]
await mkdir(folder+'/frames',{recursive:true})
const start=Date.now()
await renderCrossings({width,height},async(_,shoot)=>{
 for(const [number,cut] of shots.entries()){
  const {id,begin,end}=cut
  for(let i=begin*fps;i<end*fps;i++){
   const j=i-begin*fps,count=(end-begin)*fps
   if(preview&&![0,Math.floor(count/2),count-1].includes(j))continue
   const out=path(i)
   if(resume&&existsSync(out)&&(await stat(out)).size>5000){
    const file=await sharp(out).metadata()
    assert.equal(file.width,width);assert.equal(file.height,height)
    continue
   }
   const {u,yaw,pitch,zoom}=cameraAt(cut,j/count)
   const bytes=await shoot({id,u,yaw,pitch,zoom,vehicle:travel[number]||travel[number-1],visible:!!travel[number],dt:1/fps})
   if(j===0||!(i%12)||preview){
    const stats=await sharp(bytes).stats()
    assert.ok(stats.channels[0].stdev+stats.channels[1].stdev>4,id+' missing frame')
    console.log(id,i+1,'of',total,((Date.now()-start)/1000).toFixed(1)+'s')
   }
   await writeFile(out+'.part',bytes)
   await rename(out+'.part',out)
  }
 }
})
