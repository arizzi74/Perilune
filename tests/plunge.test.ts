import assert from 'node:assert/strict'
import test from 'node:test'
import {forward,G0,LIGHT,v} from '../src/sim/math'
import {Flight} from '../src/sim/flight'
import {Plunge,type HoleId} from '../src/sim/plunge'
import {Craft} from '../src/sim/ship'
import {B,Ephemeris} from '../src/sim/world'

function near(a:number,b:number,tolerance=1e-10){
 assert.ok(Math.abs(a-b)<=tolerance, a+' and '+b+' differ by more than '+tolerance)
}
function insert(id:HoleId){
 const plunge=new Plunge(id),s=new Craft(),e=new Ephemeris()
 const {p,u,q}=plunge.arrival
 s.place(id,p,u,q)
 return {plunge,s,e}
}

test('A plunge needs a valid axis and a clear departure without interrupting an existing flight',()=>{
 assert.throws(()=>new Plunge('quasar',v()),/direction/)
 const f=new Flight('earth-entry')
 const course=f.guidance
 assert.match(f.enterHorizon('quasar'),/clearance/)
 assert.equal(f.guidance,course)
 assert.ok(!f.jump&&!f.plunge)
 const g=new Flight('earth')
 g.navigate('warp','io')
 const jump=g.jump
 assert.match(g.enterHorizon('cygnus'),/engaged/)
 assert.equal(g.jump,jump)
 assert.ok(!g.plunge)
})

for(const id of ['quasar','cygnus'] as const){
 const b=B[id]
 test(id+' plunge starts off the disk, facing inward, with zero angular momentum and unit energy',()=>{
  const {plunge,s}=insert(id)
  const n=s.p.clone().normalize()
  near(n.dot(b.pole),Math.sin(.32))
  near(n.dot(s.u.clone().normalize()),-1)
  near(n.dot(forward(s.q)),-1)
  near(s.p.length()/b.r,plunge.startRs)
  near((s.u.length()/LIGHT)**2+1-b.r/s.p.length(),1)
  assert.ok(plunge.toHorizon>0&&!plunge.crossed&&!plunge.hullLost)
  assert.equal(plunge.properTime,0)
  const custom=new Plunge(id,v(0,7,0))
  near(custom.arrival.p.y/b.r,plunge.startRs)
  near(forward(custom.arrival.q).y,-1)
 })

 test(id+' crosses at finite observer time, with stellar and supermassive tides on opposite sides of hull failure',()=>{
  const {plunge,s,e}=insert(id)
  e.at(153.875)
  const r0=s.p.length()
  const crossing=2*(r0**1.5-b.r**1.5)/(3*Math.sqrt(2*b.mu))
  const total=2*r0**1.5/(3*Math.sqrt(2*b.mu))
  near(plunge.toHorizon/crossing,1)
  assert.equal(plunge.tick(s,e,plunge.horizonAge),false)
  assert.ok(plunge.crossed)
  assert.equal(plunge.toHorizon,0)
  near(plunge.properTime/crossing,1)
  near(e.time,153.875+crossing,1e-8)
  near(plunge.remaining,4*b.mu/(3*LIGHT**3))
  near(s.p.length()/b.r,1)
  near(s.u.length()/LIGHT,1)
  near(plunge.tideMS2*b.r**3/(40*b.mu),1)
  assert.equal(plunge.hullLost,id==='cygnus')
  assert.ok(plunge.rate>0)
  assert.equal(plunge.tick(s,e,100),true)
  near((plunge.properTime+plunge.remaining)/total,1)
  near(plunge.radiusRs,plunge.endRs)
  assert.ok(plunge.toHorizon<0&&plunge.remaining>0)
  assert.ok(plunge.hullLost&&plunge.tideMS2>9*G0)
  assert.equal(plunge.rate,0)
  const endTime=e.time
  assert.ok(plunge.tick(s,e,1))
  assert.equal(e.time,endTime)
 })

 test(id+' tracks the analytic geodesic across frame rates while the pilot looks around',()=>{
  const {plunge,s,e}=insert(id)
  const original=plunge.arrival.p.clone(),n=original.clone().normalize()
  const prop=s.prop
  s.q.setFromAxisAngle(v(1),.7)
  const look=s.q.clone()
  let prev=plunge.remaining,broken=false
  for(let i=1;i<=60*plunge.duration;i++){
   const before=plunge.rate
   plunge.tick(s,e,1/60)
   const x=s.p.length()/b.r
   // The proper radial derivative is dr/dτ. This is not the speed read
   // by a local observer, so this check also applies inside the horizon.
   near(s.u.dot(n)*Math.sqrt(x)/LIGHT,-1)
   near(s.p.clone().normalize().dot(n),1)
   near((plunge.properTime+2*s.p.length()**1.5/(3*Math.sqrt(2*b.mu)))/
    (2*original.length()**1.5/(3*Math.sqrt(2*b.mu))),1)
   const dt=prev-plunge.remaining
   assert.ok(dt>0&&Number.isFinite(plunge.tideMS2))
   if(!plunge.done)near(60*dt/((before+plunge.rate)*.5),1,.0001)
   assert.equal(plunge.crossed,i>=60*plunge.horizonAge)
   if(!broken&&plunge.hullLost){
    broken=true
    assert.equal(plunge.crossed,id==='quasar')
    near(s.p.length()/Math.cbrt(2*b.mu*20/(9*G0)),1,.02)
   }
   prev=plunge.remaining
  }
  assert.ok(broken&&plunge.done)
  assert.ok(s.q.equals(look))
  assert.ok(plunge.arrival.p.equals(original))
  assert.equal(s.prop,prop)
  assert.equal(s.load,0)
  assert.equal(e.time,plunge.properTime)
 })

 test(id+' horizon course can abort before the jump, then becomes one-way with a pause-safe clock',()=>{
  const local=new Flight(id)
  local.enterHorizon(id)
  assert.ok(local.plunge&&local.jump&&!local.falling)
  local.advance(.35)
  local.cancel()
  assert.ok(!local.plunge&&!local.jump&&!local.falling)
  near(local.d.r/(b.r+b.orbit),1,1e-5)
  assert.equal(local.s.destroyed,'')

  const f=new Flight('earth')
  f.enterHorizon(id)
  const path=f.plunge
  assert.ok(path)
  for(let i=0;i<20&&f.jump&&!f.jump.crossed;i++)f.advance(.15)
  assert.equal(f.falling,path)
  near(f.d.r/b.r,path.startRs)
  near(f.s.forward.dot(f.d.n),-1)
  f.cancel()
  for(let i=0;i<20&&f.jump;i++)f.advance(.15)
  assert.equal(f.falling,path)
  assert.ok(!f.jump)
  near(f.d.r/b.r,path.radiusRs)
  const fuel=f.s.prop
  f.navigate('warp','earth')
  f.setThrottle(.8)
  f.cancel()
  assert.ok(!f.jump&&f.falling===path)
  assert.equal(f.s.throttle,0)
  for(const speed of [.25,.5,1,2,4]){
   f.setPlayback(speed)
   const age:number=path.age
   f.paused=true;f.advance(.25)
   assert.equal(path.age,age)
   f.paused=false;f.advance(.25)
   near(path.age,age+speed*.25)
  }
  let inside=false,observer=false
  for(let i=0;i<500&&!path.done;i++){
   f.advance(.125)
   near(f.d.r/b.r,path.radiusRs)
   if(path.crossed&&!path.done)inside=true
   if(path.hullLost&&!path.done)observer=true
   if(!path.done)assert.equal(f.s.destroyed,'')
  }
  assert.ok(inside&&observer&&path.done)
  assert.equal(f.s.prop,fuel)
  assert.ok(f.s.destroyed&&f.paused&&f.falling===path)
  f.reset('earth')
  assert.ok(!f.s.destroyed&&!f.paused&&!f.plunge&&!f.falling&&!f.jump)
  assert.equal(f.playback,1)
 })
}
