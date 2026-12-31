// Start the local Vite server, then run node scripts/mann-film.mjs pilot for
// six stills. Omit pilot to capture both shots and encode a silent MP4.
// Requires ffmpeg with libx264. FIRST_FRAME can resume a stopped capture.
import {studio} from './studio.mjs'
import {encodeCapture} from './encode-capture.mjs'
import {mkdir,stat,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const width=960,height=540,fps=20,cut=4*fps,total=9*fps
const folder='checks/mann-film',video='checks/mann-sky.mp4'
const pilot=process.argv.includes('pilot')
const first=Number(process.env.FIRST_FRAME||0)
assert.ok(Number.isInteger(first)&&first>=0&&first<=total)
const samples=new Set([0,Math.floor(cut/2),cut-1,cut,Math.floor((cut+total)/2),total-1])
const pathFor=i=>folder+'/'+(pilot?'pilot-':'')+String(i).padStart(4,'0')+'.png'
await mkdir(folder,{recursive:true})
if(!pilot)for(let i=0;i<first;i++)assert.ok((await stat(pathFor(i))).size>10000)

if(first<total){
 const {browser,p,errors}=await studio({width,height,quality:process.env.Q||'auto',touch:true})
 try{
  await p.evaluate(async ({width,height,cut,total,fps})=>{
   const {flight:f,view:g,controls}=window
   const rig=g.rig
   f.course=undefined
   f.reset('mann')
   f.navigate('land','mann')
   // Advance the actual guided descent, including canopy deployment.
   const advanceTo=altitude=>{
    for(let i=0;f.ap&&f.d.alt>altitude&&i<50000;i++)f.advance(1/60)
   }
   advanceTo(2410)
   if(f.s.chuteStage!==2||f.s.onGround)throw Error('Mann main canopies did not open')
   f.setRate(20)
   g.maps.focus('mann',g.quality)
   await g.maps.prepareClouds()
   g.ground.update(f,g.maps.tileFiltering)
   rig.update(f,1)
   rig.change('chase')
   const dt=1/fps
   window.mannFrame=(index,capture)=>{
    const ground=index>=cut
    const start=ground?cut:0
    const x=(index-start)/((ground?total:cut)-start-1)
    const t=.18*x+.82*x*x*(3-2*x)
    if(index===cut){
     f.setTimeAuto()
     advanceTo(0)
     if(!f.s.onGround||f.s.destroyed)throw Error('Guided landing failed')
     f.setRate(14)
     controls.action('ice-sky')
     if(!rig.iceSky)throw Error('Cloud camera unavailable')
    }else if(index>0){
     for(let step=0;step<3;step++)f.advance(dt/3)
    }
    if(f.s.destroyed||f.d.id!=='mann'||(!ground&&f.s.chuteStage!==2))throw Error('Unexpected flight state')
    rig.yaw=ground?.26-.32*t:-.27+.42*t
    rig.pitch=ground?-.307+.362*t:.112-.246*t
    rig.zoom=ground?.87+.31*t:.918+.13*t
    if(index===start)rig.update(f,1)
    if(!capture){
     rig.update(f,dt)
     g.sky.weather.update(f,1)
     return
    }
    const before=performance.now()
    g.draw(f,dt)
    if(g.canvas.width!==width||g.canvas.height!==height)throw Error('Unexpected canvas size')
    const image=g.canvas.toDataURL('image/png').split(',')[1]
    return {image,ms:Math.round(performance.now()-before),alt:Math.round(f.d.alt),phase:f.phase,seconds:Math.round(f.time)}
   }
  },{width,height,cut,total,fps})
  await p.waitForFunction(()=>view.maps.high.has('mann')&&['lunar','stone'].every(key=>view.ground.uniform[key].value.image?.complete))
  const begin=Date.now()
  let rendered=0
  for(let i=0;i<total;i++){
   const capture=pilot?samples.has(i):i>=first
   const frame=await p.evaluate(([i,capture])=>window.mannFrame(i,capture),[i,capture])
   assert.deepEqual(errors,[])
   if(!capture)continue
   const bytes=Buffer.from(frame.image,'base64')
   assert.ok(bytes.length>10000)
   await writeFile(pathFor(i),bytes)
   rendered++
   if(pilot||i%10===0||i===cut-1||i===total-1){
    const sec=(Date.now()-begin)/1000
    const eta=Math.round((total-i-1)*sec/rendered)
    console.log(i,frame.phase,frame.alt+' m',frame.seconds+' s MET',frame.ms+' ms/frame',Math.round(sec)+' s elapsed',pilot?'':eta+' s remaining')
   }
  }
  assert.ok(await p.evaluate(()=>flight.s.onGround&&view.rig.iceSky))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
if(!pilot)await encodeCapture({width,height,folder,total,fps,video})
