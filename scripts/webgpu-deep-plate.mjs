// Dev-server regression. Freeze only the RAF driver so that each exposure
// and cache invalidation can be inspected on a slow software GPU.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

process.env.SILENT='1'
process.env.OPTICS='ultra'
const folder='checks/webgpu/beyond'
await mkdir(folder,{recursive:true})
const {p,browser,base,errors}=await pilot({width:720,height:414,quality:'high',local:!process.env.TEST_BASE})
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a)
try{
 p.setDefaultTimeout(300000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=f=>f.name==='animate'?0:raf(f)
 })
 log('Deep exposure')
 await p.goto(base+'?renderer=webgpu&deep=andromeda&vehicle=aurora',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:200})
 await p.evaluate(async()=>{
  const rig=view.rig
  rig.change('target')
  await view.optics.warm(()=>view.draw(flight,0),200000)
  if(!view.optics.native)throw Error('WebGPU unavailable')
  view.optics.extra.draw.skyDetail.reset()
 })
 async function take(id,action){
  const [values,pixels]=await p.evaluate(async ({action,keep})=>{
   const g=view.optics.extra
   if(action==='pan')view.rig.yaw+=.15
   if(action==='exposure')flight.s.deep.gain*=.5
   if(action==='burn'){flight.s.throttle=.2;flight.advance(.25)}
   if(action==='resize')view.size(714,408,1)
   if(action==='photo')view.optics.photograph=true
   if(action==='ship'){
    view.rig.change('chase')
    await view.optics.warm(()=>view.draw(flight,0),220000)
    if(!view.optics.native||!g.draw.surfaces.includes('physical'))throw Error('Missing native hull')
    g.draw.skyDetail.reset()
   }
   if(action==='return'){
    view.optics.photograph=false
    flight.reset('earth','aurora')
    await view.optics.warm(()=>view.draw(flight,0),220000)
   }
   const start=performance.now()
   view.draw(flight,0)
   if(!view.optics.native||view.optics.holdingFrame)throw Error('Incomplete WebGPU frame')
   const shot=keep?view.optics.output.toDataURL('image/png').split(',')[1]:''
   await g.device.queue.onSubmittedWorkDone()
   return [{status:g.draw.skyDetail.status,draws:g.draw.draws,ms:Math.round(performance.now()-start),
    surfaces:g.draw.surfaces,extent:g.film.detail&&[g.film.detail.layer.width,g.film.detail.layer.height]},shot]
  },{action,keep:!!id})
  if(id){
   const data=Buffer.from(pixels,'base64')
   await writeFile(folder+'/'+id+'.png',data)
   const {channels}=await sharp(data).stats()
   assert.ok(channels.slice(0,3).every(c=>c.max>75&&c.stdev>3),id+' was too dark')
  }
  log(id||'…',values.status,values.draws,values.ms+'ms',values.extent||'')
  return values
 }
 const start=await take('telescope')
 assert.equal(start.status,'settling')
 assert.deepEqual(start.surfaces.filter(id=>!['deep-field','deep-galaxy'].includes(id)),[])
 let frame=start
 for(let i=0;i<20&&frame.status!=='sharp';i++)frame=await take()
 assert.equal(frame.status,'sharp')
 assert.deepEqual(frame.extent,[1440,828])
 const held=await take('telescope-sharp')
 assert.equal(held.draws,0)
 const burn=await take('telescope-burn','burn')
 assert.equal(burn.status,'sharp')
 assert.equal(burn.draws,0)
 const buffers=await Promise.all(['telescope','telescope-sharp','telescope-burn'].map(k=>sharp(folder+'/'+k+'.png').removeAlpha().raw().toBuffer()))
 const diff=(a,b)=>a.reduce((s,n,i)=>s+Math.abs(n-b[i]),0)/a.length
 const change=diff(buffers[0],buffers[1])
 log('Detail change',change,'stability',diff(buffers[1],buffers[2]))
 assert.ok(change>.002&&change<10)
 assert.ok(diff(buffers[1],buffers[2])<.01)
 for(const a of ['pan','exposure','resize','ship']){
  const next=await take('telescope-'+a,a)
  assert.equal(next.status,'settling')
  assert.ok(next.draws>0)
 }
 assert.equal((await take('telescope-photo','photo')).status,'fixed')
 const earth=await take('telescope-return','return')
 assert.equal(earth.status,'live')
 assert.ok(!earth.surfaces.includes('deep-field'))
 assert.deepEqual(errors,[])
 log('Native sky detail, invalidation and Earth return passed')
}finally{await browser.close()}
