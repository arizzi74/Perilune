import {studio} from './studio.mjs'
import {mkdirSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {fps,take,takes,endCard} from './liftoff-timeline.mjs'

// Real scene captures from the flight code. Run against Vite on port 5178.
// --sample produces representative stills. With no option the script can be
// resumed and recovers after an interrupted export without duplicating frames.
const sample=process.argv.includes('--sample'),quality=process.env.Q||'high'
const width=+(process.env.W||(sample?704:1280)),height=width*9/16
const root=process.env.OUT||'checks/liftoff/'+(sample?'stills':'frames')
mkdirSync(root,{recursive:true})
const ids=process.env.TAKES?.split(/[, ]+/)
const numbers=process.env.FRAMES?.split(/[, ]+/).map(Number)
const frames=Array.from({length:endCard},(_,i)=>i).filter(frame=>{
 const shot=take(frame),seq=takes.find(s=>s.id===shot.id)
 const count=takes[takes.indexOf(seq)+1].start-seq.start
 return (!ids||ids.includes(shot.id))&&(!numbers?(sample?[0,Math.floor(count*.53),count-1].includes(frame-seq.start):true):numbers.includes(frame))
})
const prefix=i=>root+'/'+String(i).padStart(4,'0')
const done=i=>existsSync(prefix(i)+'.png')&&existsSync(prefix(i)+'.json')
if(!frames.some(i=>!done(i)))process.exit(0)
process.env.SILENT='1'
const {p,browser,errors}=await studio({width,height,quality})
try{
 await p.evaluate(async ({quality,mode,width,height,fps})=>{
  const {LaunchPhysics}=await import('./src/expedition/ascent/physics.ts')
  const {LaunchScene}=await import('./src/expedition/ascent/scene.ts')
  const {elements}=await import('./src/sim/orbit.ts')
  const {B}=await import('./src/sim/world.ts')
  view.quality=quality;view.tilesAllowed=false
  view.optics.mode=mode;view.optics.glow=true;view.optics.metering=true
  view.renderer.setPixelRatio(1);view.renderer.setSize(width,height,false);view.ratio=1
  const scene=new LaunchScene(view)
  await view.maps.prepareClouds()
  let flight,lens,clip
  window.drawTake=({camera,id,zoom,tilt,yaw,frame,time,epoch})=>{
   if(!flight||epoch!==flight.epoch||flight.time>time+.01){
    flight=new LaunchPhysics(epoch);scene.bind(flight)
   }
   const a=flight
   if(a.time<time)a.advance(time-a.time)
   if(a.stage==='failed')throw Error(a.error)
   const {rig}=scene
   if(camera!==lens||clip!==id){
    if(view.optics.film)view.optics.film.start=-1
    rig.select(camera);lens=camera;clip=id
   }
   rig.zoom=zoom;rig.yaw=yaw;rig.tilt=tilt
   scene.flight.clock=frame/fps
   scene.draw(a,1/fps,a.time)
   const {pe,ap}=elements(B.earth,a.p,a.u)
   const data={id,frame,t:a.time,stage:a.stage,alt:a.alt,speed:a.u.length(),air:a.airspeed,
    mach:a.mach,q:a.dynamicPressure,load:a.load,peakQ:a.peakQ,maxG:a.peakLoad,prop:a.prop,
    hot:a.hotAt,split:a.separatedAt,throttle:a.throttle,booster:a.booster.throttle,
    camera:rig.lens,pe,ap,quality,optics:view.optics.status}
   const image=view.canvas.toDataURL('image/png').split(',')[1]
   if(!image||view.renderer.getContext().isContextLost())throw Error('Missing canvas')
   return {data,image}
  }
 },{quality,mode:process.env.OPTICS||'cinema',width,height,fps})
 const t0=Date.now()
 let count=0
 for(const i of frames){
  if(done(i))continue
  const shot=take(i)
  const {image,data}=await p.evaluate(shot=>window.drawTake(shot),shot)
  if(errors.length)throw Error(errors.join('\n'))
  const name=prefix(i)
  writeFileSync(name+'.part',Buffer.from(image,'base64'))
  renameSync(name+'.part',name+'.png')
  writeFileSync(name+'.json',JSON.stringify(data)+'\n')
  count++
  if(sample||count<=4||count%12===0||i===frames.at(-1))console.log(i,data.id,data.stage,data.camera,
   data.t.toFixed(2)+'s',Math.round(data.alt/1000)+' km',data.optics,((Date.now()-t0)/1000/count).toFixed(2)+' s/frame')
 }
}finally{await browser.close()}
