// Exercise the spatial field in an offline context. Only modules are
// imported from local Vite. No game rendering, output or capture devices.
import assert from 'node:assert/strict'
import {pilot} from '../scripts/browser.mjs'

const {browser,p,base,errors}=await pilot({width:390,height:844,touch:true,local:true})
try{
 await p.route('**/favicon.ico',r=>r.fulfill({status:204}))
 await p.goto(base+'licenses.txt')
 await p.setContent('<!doctype html><link rel=icon href=data:,><title>Sand pressure test</title>')
 const sample=await p.evaluate(async()=>{
  const [{ImperialAudio},{Flight},{stagePort,stageWormsign},{Q,v,seeded}]=await Promise.all([
   import('/space/src/ui/imperial-audio.ts'),import('/space/src/sim/flight.ts'),
   import('/space/src/imperium/approach.ts'),import('/space/src/sim/math.ts')
  ])
  const rate=32000,audio=new OfflineAudioContext(2,rate*44,rate)
  let frame=0
  const fps=25,ctx=new Proxy(audio,{get(target,key){
   if(key==='currentTime')return frame/fps
   const x=Reflect.get(target,key,target)
   return typeof x==='function'?x.bind(target):x
  }})
  const noise=ctx.createBuffer(1,3*rate,rate),data=noise.getChannelData(0),rand=seeded(88)
  for(let i=0;i<data.length;i++)data[i]=rand()*2-1
  const master=ctx.createGain();master.gain.value=.57;master.connect(ctx.destination)
  const cabin=new ImperialAudio(ctx,noise,master)
  const until=(end,tick)=>{for(;frame<end*fps;frame++)tick()}
  const f=new Flight()
  if(!stageWormsign(f,'ixian'))throw Error('Missing approach')
  const cockpit=()=>cabin.update('ixian',0,true,f,0,f.port.frame)
  until(31,()=>{cockpit();f.advance(1/fps)})
  cabin.fade()
  until(32,()=>{})
  // Keep the source still. Turn the head 180 degrees in the ruins'
  // local chart. At the same instant the central district is quiet.
  stagePort(f,'arrakis','ixian','day','ruins')
  const port=f.port
  port.p.set(port.district.x,f.s.spec.gearHeight,0)
  port.u.setScalar(0);port.landed=true
  f.e.at(27.5);port.write(f.s,f.e);port.measure(f)
  const eye=v(90,1.67,734),surface={observer:eye,survey:{offset:port.district.x}}
  const head=port.frame.clone(),wear=()=>cabin.update('ixian',0,true,f,0,head,surface)
  until(33.5,wear)
  head.multiply(new Q().setFromAxisAngle(v(0,1),Math.PI))
  until(35,wear)
  until(36,()=>cabin.update('ixian',0,false,f,0,head,surface))
  eye.set(3080,1.67,-780)
  until(37,wear)
  eye.set(90,1.67,734);surface.travelling=true
  until(38,wear)
  surface.travelling=false
  f.d.air.sound=0
  until(39,wear)
  // Breaking contact cuts the collapse entirely. A change to the hangar
  // with no simulation must neither inherit nor retrigger a pressure peak.
  stageWormsign(f,'ixian')
  f.port.hunt.age=16.5
  until(40,cockpit)
  f.port.liftoff();f.advance(.1)
  if(f.port.hunt)throw Error('Failed to escape')
  until(41,cockpit)
  until(42,()=>cabin.update('ixian',0,true))
  cabin.fade()
  const out=await audio.startRendering()
  let peak=0
  const rms=(a,b,only=-1,high=false)=>{
   let sum=0,n=0
   for(let c=0;c<2;c++)if(only<0||only===c){
    const channel=out.getChannelData(c)
    for(let i=Math.round(a*rate);i<Math.round(b*rate);i++){
     const x=channel[i]
     peak=Math.max(peak,Math.abs(x))
     sum+=(high?x-channel[i-1]:x)**2;n++
    }
   }
   return Math.sqrt(sum/n)
  }
  rms(0,44)
  return {peak,first:rms(.4,2),breach:rms(5,8),dive:rms(11.5,12.5),charge:rms(16,18.3),
   collapse:rms(19.2,22.4),hiss:rms(19.2,22.4,-1,true),sealed:rms(24,25,-1,true),
   ended:rms(31.5,32),right:rms(32.6,33.5,1)-rms(32.6,33.5,0),left:rms(34,35,0)-rms(34,35,1),
   mono:Math.abs(rms(35.6,36,0)-rms(35.6,36,1)),near:rms(32.6,35),far:rms(36.5,37),away:rms(37.5,38),
   airless:rms(38.5,39),threat:rms(39.5,40),escape:rms(40.65,41),preview:rms(41.55,42),silent:rms(42.5,44)}
 })
 console.log('Sand pressure',Object.fromEntries(Object.entries(sample).map(([k,v])=>[k,+v.toFixed(5)])))
 assert.ok(sample.peak<.45)
 assert.ok(sample.first>.0008&&sample.breach>sample.first*1.35)
 assert.ok(sample.dive<sample.breach&&sample.charge>sample.dive)
 assert.ok(sample.collapse>.015&&sample.collapse<.08)
 assert.ok(sample.hiss>sample.sealed*2)
 assert.ok(sample.left>.002&&sample.right>.002&&sample.mono<.0004)
 for(const key of ['far','away','airless'])assert.ok(sample[key]<sample.near*.25,key)
 assert.ok(sample.escape<sample.threat*.5)
 for(const key of ['ended','preview','silent'])assert.ok(sample[key]<.0001,key)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
