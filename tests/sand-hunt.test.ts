import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {stagePort,stageWormsign,leavePort} from '../src/imperium/approach'
import {safeStop} from '../src/expedition/roam'
import {GroundNoise,escapeLimit,sandLoss,swallowedAt,huntDuration,SandHunt} from '../src/imperium/hunt'
import {burrowPhase,callBreach,stalk,wander,wormSound} from '../src/imperium/worm-path'
import {centreline} from '../src/view/imperium/worm-body'
import {huntCamera} from '../src/imperium/hunt-camera'
import {PerspectiveCamera,Vector3} from 'three'
import {v} from '../src/sim/math'
import {districts} from '../src/imperium/districts'

const run=(f:Flight,duration:number,step=.166)=>{
 for(let t=0;t<duration-1e-8;t+=step)f.advance(Math.min(step,duration-t))
}
test('Field landings stay quiet until there is repeated activity. Safe pads never attract a hunter',()=>{
 for(const id of ['arrakis','qelso','caladan','ishia','ix'] as const){
  const f=new Flight()
  stagePort(f,id)
  const p=f.port!
  p.p.set(0,f.s.spec.gearHeight,0);p.landed=p.moving=true;p.write(f.s,f.e)
  assert.ok(!p.canHunt&&!p.makeNoise()&&!p.hunt)
  assert.equal(p.startThumper(),id==='arrakis')
  p.p.set(-203,0,1499);p.p.y=p.ground(p.p.x,p.p.z)+f.s.spec.gearHeight
  p.write(f.s,f.e);p.measure(f)
  run(f,25,.5)
  assert.equal(p.hunt,undefined)
  const habitable=id==='arrakis'||id==='qelso'
  assert.equal(p.canHunt,habitable)
  assert.equal(p.makeNoise(.25),false)
  run(f,2.1)
  assert.equal(p.noise.level,0)
  for(let i=0;i<9;i++){
   assert.equal(p.makeNoise(.1),false)
   run(f,.36,.12)
  }
  assert.equal(p.makeNoise(.1),habitable)
  assert.equal(p.makeNoise(),false)
 }
})
test('Ground noise decays after a pause independently of the input and animation rates',()=>{
 for(const n of [1,2,7,30,120]){
  const noise=new GroundNoise()
  assert.equal(noise.add(NaN,0),false)
  assert.equal(noise.add(.96,.5),false)
  for(let i=0;i<n;i++)noise.quiet(.5+(i+1)*1.6/n,1.6/n)
  assert.ok(Math.abs(noise.level-.68)<1e-7)
  assert.ok(noise.add(.32,2.1))
  noise.reset()
  assert.equal(noise.level,0)
 }
})

test('All local hulls can escape up to commitment. Holding until engulfment ends the flight only after the dive',()=>{
 for(const ship of ['ornithopter','ixian','lighter'] as const){
  const f=new Flight()
  stageWormsign(f,ship)
  const p=f.port!,h=p.hunt!
  assert.ok(!safeStop(f)&&h)
  const fuel=f.s.prop
  f.paused=true;run(f,1)
  assert.equal(h.age,0);f.paused=false
  run(f,escapeLimit-.09)
  assert.equal(f.s.prop,fuel)
  p.liftoff()
  run(f,3.8)
  assert.ok(!p.hunt&&!p.landed&&!f.s.destroyed&&f.d.height>22)
  assert.ok(f.s.prop<fuel)

  stageWormsign(f,ship)
  const q=f.port!,r=q.hunt!,xy=q.p.clone()
  run(f,escapeLimit+.05)
  assert.ok(r.committed)
  q.liftoff();q.power(1);f.axes.x=1;f.translation.y=1
  assert.ok(!q.transfer('palace'))
  leavePort(f)
  assert.equal(f.port,q)
  f.navigate('launch','arrakis')
  run(f,swallowedAt-escapeLimit)
  assert.ok(r.consumed&&!r.finished&&!f.s.destroyed)
  assert.ok(q.landed&&q.p.distanceTo(xy)<1e-6)
  run(f,huntDuration-swallowedAt+.2)
  assert.equal(f.s.destroyed,sandLoss)
  assert.equal(f.result,sandLoss)
  assert.equal(f.paused,true)

  assert.ok(f.restartHunt(true))
  assert.equal(f.s.vehicle,ship)
  assert.equal(f.port?.hunt?.age,0)
  assert.ok(f.port!.p.distanceTo(xy)<.003)
  run(f,32,.5)
  assert.ok(f.restartHunt(false))
  assert.ok(f.port!.canHunt&&!f.port!.hunt&&safeStop(f))
  assert.equal(f.s.prop,fuel)
  assert.equal(f.s.vehicle,ship)
  assert.equal(f.paused,false)
  assert.ok(f.port!.p.distanceTo(xy)<.004)
 }
})
test('The threat and return position survive recentering far from the landing chart',()=>{
 const f=new Flight()
 stageWormsign(f,'ornithopter','day',false)
 const p=f.port!
 p.p.set(-171000,11,24500);p.yaw=p.field.recenter(p.p,p.u,p.yaw)
 p.p.y=p.ground(p.p.x,p.p.z)+f.s.spec.gearHeight
 p.write(f.s,f.e);p.measure(f)
 const before=f.s.p.clone()
 assert.ok(p.remote&&p.canHunt&&p.makeNoise())
 assert.equal(p.hunt?.x,0)
 assert.equal(p.hunt?.z,0)
 run(f,31.2,.5)
 assert.ok(f.restartHunt(false))
 assert.ok(f.port?.remote&&f.port?.canHunt)
 assert.ok(f.s.p.distanceTo(before)<.01)
})

test('The long approach, hidden charge, vertical ambush and retreat stay coupled to the sound field',()=>{
 const d=156
 assert.ok(stalk(0,d).z>1700)
 assert.ok(stalk(7,d).height>206)
 assert.ok(stalk(14,d).height< -d*.6)
 assert.ok(stalk(16.6,d).z>100)
 const t=20.25,a=stalk(t,d)
 assert.ok(a.height>0&&Math.hypot(a.x,a.z)<.1&&a.open===1)
 assert.equal(a.pitch,Math.PI*.5)
 assert.equal(stalk(25,d).swallow,1)
 assert.ok(stalk(30.9,d).height< -d)
 const path=Array.from({length:49},()=>new Vector3())
 const h=new SandHunt(80,34,d,.71)
 let last=v()
 for(let n=0;n<310;n++){
  const t=h.age=n*.1,b=stalk(t,d)
  const pt=centreline(path,b,0,t)
  if(n>0)assert.ok(Math.hypot(last.x-pt.x,last.z-pt.z)<43,'wake jumps at '+t)
  last=pt.clone()
  for(let i=1;i<path.length;i++){
   const k=path[i]
   assert.ok(Math.abs(k.distanceTo(path[i-1])-.13*d)<1e-6)
   if(i<8&&t>18.6&&t<22.08)assert.ok(Math.hypot(pt.x-k.x,pt.z-k.z)<.2)
  }
  const s=wormSound('arrakis',n,80,0,34,-1,undefined,false,false,h)
  if(t>0&&t<30.7){
   assert.ok(s.rumble>0)
   assert.ok(Math.abs(Math.hypot(b.x,b.z)-Math.sqrt(Math.abs(s.distance**2-(.34*Math.max(0,b.height))**2)))<.001)
  }
 }
})
test('Ambient breaches and the protected thumper encounter share the sound and local chart for all three sites',()=>{
 for(const district of districts){
  assert.ok(Math.abs(burrowPhase(41.8,district.id)-burrowPhase(41.8+44,district.id))<1e-7)
  const crest=callBreach(15)
  assert.equal(crest.x,20);assert.equal(crest.z,350)
  assert.deepEqual(callBreach(2,true),crest)
  const audio=wormSound('arrakis',63,district.x+20,2,-12,15,district.id)
  assert.ok(audio.roar>.25&&audio.dirZ>.99&&Math.abs(audio.side)<.001)
 }
 assert.ok(wander(10.7).height>65)
 assert.ok(wander(22).height< -80)
 assert.equal(wormSound('earth',0,0,0,0,15).rumble,0)
 assert.equal(wormSound('arrakis',11,0,0,0,-1,'shield',false,true).rumble,0)
})
test('The cinematic camera shows the approaching mouth and keeps the hull in frame on phone and desktop',()=>{
 const f=new Flight()
 stageWormsign(f)
 const p=f.port!,h=p.hunt!,cam=new PerspectiveCamera()
 for(const aspect of [390/844,1,16/9,2.2]){
  cam.aspect=aspect
  for(const time of [0,2,5,7.6,10,11,13,14.4,15.2,16.3,17.4,18,19.5,20.6,22.2,24,28.6]){
   h.age=time
   huntCamera(cam,p,false)
   const centre=v().project(cam)
   assert.ok(Number.isFinite(centre.x+centre.y))
   if(time<20)assert.ok(Math.abs(centre.x)<.94&&Math.abs(centre.y)<.92,'hull clipped '+time+' '+aspect+' '+centre.toArray())
   if(time>=5&&time<9){
    const b=stalk(time,h.diameter)
    const mouth=v(b.x,b.height,b.z).applyQuaternion(p.horizon).project(cam)
    assert.ok(Math.abs(mouth.x)<.93&&Math.abs(mouth.y)<.95,'mouth clipped '+time+' '+aspect+' '+mouth.toArray())
   }
  }
 }
})
