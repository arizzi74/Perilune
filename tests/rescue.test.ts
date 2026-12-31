import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {vehicleIds,vehicles} from '../src/sim/vehicles'
import {v} from '../src/sim/math'
import {configure,emergency} from '../src/expedition/survival'
import {beginRescue,dockRescue,rescueGap,boardRescue,endRescue,rescueHatch,rescuePort,standOff,rescueAttitude} from '../src/expedition/fleet/rescue'

test('independent RCS rescues every hull despite total power and engine loss',()=>{
 for(const vehicle of vehicleIds){
  const f=new Flight('earth',vehicle)
  const {s}=f,h=configure(s,true)!
  emergency(f,'engine');emergency(f,'power');emergency(f,'avionics')
  h.battery=0;s.prop=0
  beginRescue(f)
  assert.ok(Math.abs(rescueGap(s)-standOff)<1e-8)
  const t=s.rescue!
  assert.ok(t);assert.equal(t.crew,h.crew)
  assert.ok(v(0,0,-1).applyQuaternion(rescueAttitude).distanceTo(v(0,-1))<1e-8)
  f.setThrottle(1);f.setRate(500)
  assert.equal(f.rate,1)
  assert.match(f.navigate('warp','mars'),/rescue/)
  boardRescue(f)
  assert.equal(f.s,s)
  dockRescue(f);boardRescue(f,true)
  assert.equal(f.s,s)
  for(let n=0;n<125&&s.rescue!.status==='closing';n++){
   f.axes.y=1;f.translation.z=1
   f.advance(.333)
  }
  assert.ok(f.time>26&&f.time<40)
  assert.ok(Math.abs(rescueGap(s))<1e-7)
  assert.ok(t.prop>0&&t.prop<vehicles.dragon.propellant)
  assert.equal(t.status,'latched')
  assert.equal(s.prop,0)
  assert.equal(s.throttle,0)
  assert.equal(h.battery,0)
  h.exposure=34;h.danger=11;h.storm=140;h.oxygen=.33
  const time=f.time,p=s.p.clone()
  boardRescue(f)
  assert.equal(f.time,time)
  assert.equal(f.s.vehicle,'dragon')
  assert.equal(f.s.prop,t.prop)
  assert.equal(f.s.rescued!.vehicle,vehicle)
  assert.equal(f.s.rescued!.crew,h.crew)
  const cabin=f.s.services!
  assert.ok(cabin.enabled&&cabin.battery>0&&cabin.oxygen===cabin.supply)
  assert.equal(cabin.crew,Math.min(h.crew,6))
  for(const key of ['age','exposure','danger','count','next','storm'] as const)assert.equal(cabin[key],h[key])
  assert.equal(cabin.health[0],1);assert.equal(h.health[0],0)
  f.advance(.5)
  assert.ok(v().fromArray(f.s.rescued!.abandoned!.p).distanceTo(p)>1000)
  assert.ok(cabin.oxygen<cabin.supply)
 }
})

test('drill cancellation preserves the damaged craft, including during closure',()=>{
 const f=new Flight('moon','galactica')
 const {s}=f,h=configure(s,true)!
 emergency(f,'hull')
 beginRescue(f)
 assert.ok(!f.canDeployLander)
 dockRescue(f)
 for(let i=0;i<20;i++)f.advance(.5)
 assert.ok(h.pressure<101.3)
 endRescue(f)
 assert.equal(s.rescue,undefined)
 assert.equal(f.s,s)
 assert.equal(s.services,h)
 assert.equal(h.health[2],0)
 assert.equal(h.count,1)
 assert.equal(f.s.rescued,undefined)
 f.setThrottle(.4);beginRescue(f)
 assert.equal(s.rescue,undefined)
})

test('saves resume independently before, during and after a rescue transfer',()=>{
 const f=new Flight('mars','starship')
 configure(f.s,true);beginRescue(f)
 assert.ok(Math.abs(rescueHatch(f.s).distanceTo(rescuePort(f.s))-standOff)<1e-8)
 const snap=f.snapshot(),branch=Flight.branch(snap)
 dockRescue(branch);branch.advance(.3)
 assert.equal(snap.body.rescue!.status,'standby')
 assert.notDeepEqual(branch.s.rescue!.p,snap.body.rescue!.p)
 assert.deepEqual(snap.body.rescue!.p,f.s.rescue!.p)
 const a=new Flight()
 assert.ok(a.resumeSnapshot(JSON.parse(JSON.stringify(branch.snapshot()))))
 assert.ok(a.paused)
 a.paused=false
 for(let i=0;i<82;i++)a.advance(.5)
 assert.equal(a.s.rescue!.status,'latched')
 boardRescue(f,true)
 assert.equal(f.s.rescued!.eva,true)
 assert.equal(f.s.services!.crew,6)
 const post=f.snapshot(),again=Flight.branch(post)
 again.advance(.2)
 assert.notDeepEqual(post.body.rescued!.abandoned!.p,again.s.rescued!.abandoned!.p)
 assert.deepEqual(post.body.rescued!.abandoned!.p,f.s.rescued!.abandoned!.p)
 assert.equal(branch.s.rescue!.status,'closing')
})

test('Resuming a rescue keeps a previously docked capsule above the updated Lyra hull',()=>{
 const f=new Flight('earth','lyra')
 beginRescue(f)
 const snap=f.snapshot()
 const old=snap.body.rescue!
 old.status='latched'
 old.p=[0,15.2+1.08+vehicles.dragon.length*.5,-56]
 const restored=Flight.branch(snap)
 assert.ok(rescueHatch(restored.s).y>17)
 assert.ok(rescueGap(restored.s)<1e-8)
 assert.ok(old.p[1]<restored.s.rescue!.p[1])
 old.status='closing'
 assert.ok(rescueHatch(Flight.branch(snap).s).y>17)
})

test('rescue initiation preserves survival preference and will not replace a grounded flight',()=>{
 const f=new Flight()
 f.s.onGround=true
 assert.match(beginRescue(f),/clear orbit/)
 assert.equal(f.s.rescue,undefined)
 f.s.onGround=false
 beginRescue(f);boardRescue(f,true)
 assert.equal(f.s.services!.enabled,false)
 assert.equal(f.s.rescued!.crew,2)
})
