// Fixed playback interval for deterministic WebGL footage. Requires Vite on port
// 5178 with HMR disabled. "preview" samples each scene before a full recording.
// Set TAKES="sunrise aurora" to capture just those clips.
import {studio} from './studio.mjs'
import {encodeCapture} from './encode-capture.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const width=1280,height=720,fps=24,out='checks/core/clips'
const preview=process.argv.includes('preview')
const requested=process.env.TAKES?.split(/\s+/)
const times={sunrise:6,aurora:6,jump:5,plunge:6,kerr:6}
const slate=Object.entries(times).filter(([id])=>!requested||requested.includes(id))
assert.ok(slate.length)
await fs.mkdir(out,{recursive:true})
const {p,browser,errors}=await studio({width,height,quality:'high'})
try{
 await p.evaluate(async fps=>{
  const {scenicPass}=await import('/space/src/expedition/optics/routes.ts')
  const {flight:f,view:g,controls:c}=window
  const dt=1/fps,rig=g.rig,lab=c.exp.gravity
  const advance=sec=>{for(let left=sec;left>1e-8;left-=.1)f.advance(Math.min(left,.1))}
  function frame(take,b,elapsed){
   if(take==='sunrise'){
    advance(elapsed*10)
    rig.yaw=.20-.26*b
    rig.pitch=.16-.13*b
    rig.zoom=1.38-.42*b
   }
   if(take==='aurora'){
    advance(elapsed*19)
    rig.yaw=-.14+.49*b
    rig.pitch=-.10+.17*b
    rig.zoom=.86+.42*b
   }
   if(take==='jump'){
    if(b*5>=.58&&!window.didJump){
     f.navigate('warp','saturn');window.didJump=true
     if(!f.jump)throw Error('Jump unavailable')
    }
    advance(elapsed)
   }
   if(take==='plunge'){
    // Ease from the close view of the hull through a wider overview,
    // reaching the horizon with about a second of the take remaining.
    // Only the rate at which the existing replay is sampled changes.
    const u=Math.max(0,(b-.115)/.885)
    const target=1.6+16.0875*b+21.9*u*u*(3-2*u)
    advance(target-f.falling.age)
   }
   if(take==='kerr'){
    lab.moment=7*b;lab.inc=31-46*b;lab.speed=.04+.19*b
    lab.orbit=29-14*b;lab.zoom=1.44-.76*b
    lab.dirty=true;lab.frame(dt)
   }else g.draw(f,dt)
  }
  window.prime=take=>{
   f.reset(take==='plunge'?'cygnus':'earth',take==='jump'?'starship':'pl01')
   if(!hud.clean)hud.toggle()
   g.optics.mode='cinema';g.quality='high';rig.change('chase')
   if(take==='kerr'){
    lab.open('kerr','gargantua')
    lab.playing=false;lab.spin=.985
   }else if(take==='plunge'||take==='sunrise'||take==='aurora'){
    if(take==='plunge')f.enterHorizon('cygnus')
    else f.navigate('warp','earth',undefined,undefined,scenicPass(f.e,take))
    if(!f.jump)throw Error('Injection unavailable')
    for(let i=0;i<64&&f.jump;i++)f.advance(.08)
    advance(take==='plunge'?1.6:take==='aurora'?3:1.75)
   }else window.didJump=false
   frame(take,0,0)
  }
  window.expose=({take,k,count,gap=1,write=true})=>{
   frame(take,k/(count-1),k?dt*gap:0)
   if(!write)return
   const png=g.canvas.toDataURL('image/png').split(',')[1],error=g.renderer.getContext().getError()
   if(error)throw Error('WebGL '+error)
   return {png,w:g.canvas.width,h:g.canvas.height,at:take==='plunge'?f.falling?.radiusRs:f.d.id}
  }
 },fps)
 for(const [take,duration] of slate){
  const count=duration*fps
  await p.evaluate(take=>window.prime(take),take)
  await p.waitForTimeout(700)
  const folder=path.join(out,take+(preview?'-samples':'-frames'))
  await fs.mkdir(folder,{recursive:true})
  const start=Date.now()
  let prev=0
  for(let k=0;k<count;k++){
   if(preview&&k%Math.floor(count/5)!==0&&k!==count-1)continue
   const file=path.join(folder,String(k).padStart(4,'0')+'.png')
   const write=preview||!process.env.RESUME||!(await fs.stat(file).catch(()=>false))
   const shot=await p.evaluate(data=>window.expose(data),{take,k,count,gap:k-prev,write})
   prev=k
   if(write){
    if(take==='plunge'&&k===count-1)assert.ok(shot.at>0&&shot.at<1,'Take must enter the horizon')
    assert.deepEqual([shot.w,shot.h],[width,height])
    const image=Buffer.from(shot.png,'base64')
    if(k%24===0){
     const {channels}=await sharp(image).resize(180,102).stats()
     assert.ok(channels.slice(0,3).some(c=>c.stdev>3&&c.mean<245),take+' frame '+k)
    }
    await fs.writeFile(file,image)
   }
   if(preview||k%12===0||k===count-1)console.log(take,k,count,shot?.at,Math.round((Date.now()-start)/1000)+'s')
  }
  if(!preview)await encodeCapture({width,height,fps,total:count,folder,video:out+'/'+take+'.mp4'})
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
